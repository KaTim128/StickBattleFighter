import { afterEach, describe, expect, it } from 'vitest';
import { BUILT_IN_LIBRARY } from '../../../src/characters/library';
import { loadCharacter } from '../../../src/characters/load';
import {
  clashBreakdown,
  clashDamage,
  clashFactor,
  tappingMitigation,
  winChance,
} from '../../../src/combat/clash-model';
import { simulateClashes } from '../../../src/combat/clash-sim';
import { CLASH_MODEL } from '../../../src/data/combat/clash-model';

/** The earlier formula, spelled out: nothing about it may change until an administrator sets a new value. */
const legacy = (d: { multipliers: { clashPower: number; clashParry?: number }; body: { massKg: number } }) =>
  d.multipliers.clashPower *
  Math.min(1.12, Math.max(0.92, (d.body.massKg / 80) ** 0.2)) *
  (1 + (d.multipliers.clashParry ?? 0));

const mutable = CLASH_MODEL as unknown as {
  strengthPerPower: number;
  durabilityPerDefence: number;
  style: Record<string, number>;
  probability: { diminishing: number; randomness: number; minP: number; maxP: number };
  tapping: { maxReduction: number; noTapExtra: number; minTaps: number; fullTaps: number };
};
const saved = JSON.stringify({
  s: mutable.strengthPerPower,
  d: mutable.durabilityPerDefence,
  style: mutable.style,
  p: mutable.probability,
  t: mutable.tapping,
});
afterEach(() => {
  const o = JSON.parse(saved);
  mutable.strengthPerPower = o.s;
  mutable.durabilityPerDefence = o.d;
  Object.assign(mutable.style, o.style);
  Object.assign(mutable.probability, o.p);
  Object.assign(mutable.tapping, o.t);
});

const fighter = (
  over: Partial<{ style: string; power: number; mass: number; fists: number; kicks: number; mod: number }> = {},
) => ({
  combatStyle: over.style ?? 'street',
  power: over.power ?? 1,
  defence: 1,
  multipliers: {
    clashPower: 1,
    heavyFists: over.fists,
    powerfulKicks: over.kicks,
    clashModifier: over.mod,
  },
  body: { massKg: over.mass ?? 80 },
});

describe('clash breakdown', () => {
  it('reproduces the earlier formula for every built-in fighter, so no fighter changes by default', () => {
    for (const c of Object.values(BUILT_IN_LIBRARY.characters)) {
      if (c.characterType !== 'fighter' || c.template === undefined) continue;
      const def = loadCharacter(c.id, BUILT_IN_LIBRARY).def;
      expect(clashFactor(def)).toBeCloseTo(legacy(def), 10);
    }
  });

  it('every line adds up to exactly the factor the game uses', () => {
    mutable.style.boxing = 0.1;
    mutable.strengthPerPower = 0.2;
    const f = fighter({ style: 'boxing', power: 1.5, mass: 100, fists: 0.3, mod: 0.05 });
    const b = clashBreakdown(f);
    expect(b.lines.reduce((s, l) => s + l.points, 0)).toBeCloseTo(b.final, 12);
    expect(clashFactor(f)).toBe(b.final);
    expect(b.lines.map((l) => l.key)).toEqual([
      'base',
      'weight',
      'parry',
      'style',
      'strength',
      'durability',
      'traits',
      'modifier',
    ]);
  });

  it('a style or trait the fighter does not have adds nothing', () => {
    mutable.style.judo = 0.3;
    const b = clashBreakdown(fighter({ style: 'boxing' }));
    expect(b.lines.find((l) => l.key === 'style')?.points).toBe(0);
    expect(b.lines.find((l) => l.key === 'traits')?.points).toBe(0);
  });

  it('styles differ, and traits count by the kind of clash', () => {
    mutable.style.taekwondo = 0.1;
    mutable.style.karate = 0.05;
    expect(clashFactor(fighter({ style: 'taekwondo' }))).toBeGreaterThan(clashFactor(fighter({ style: 'karate' })));
    const kicker = fighter({ kicks: 0.4 });
    expect(clashFactor(kicker, 'kick')).toBeGreaterThan(clashFactor(kicker, 'punch'));
    const puncher = fighter({ fists: 0.4 });
    expect(clashFactor(puncher, 'punch')).toBeGreaterThan(clashFactor(puncher, 'kick'));
  });

  it('stays above zero however negative the contributions', () => {
    expect(clashFactor(fighter({ mod: -50 }))).toBeGreaterThan(0);
  });
});

describe('win chance', () => {
  it('adds up to 100% and is plain A / (A + B) by default', () => {
    const w = winChance(1.25, 1);
    expect(w.a + w.b).toBeCloseTo(1, 12);
    expect(w.a).toBeCloseTo(1.25 / 2.25, 12);
  });
  it('randomness softens an edge but never flips it; limits cap it', () => {
    mutable.probability.randomness = 0.5;
    const w = winChance(2, 1);
    expect(w.a).toBeGreaterThan(0.5);
    expect(w.a).toBeLessThan(2 / 3);
    mutable.probability.randomness = 0;
    mutable.probability.maxP = 0.6;
    expect(winChance(10, 1).a).toBe(0.6);
    expect(winChance(10, 1).b).toBeCloseTo(0.4, 12);
  });
  it('diminishing returns flatten the edge', () => {
    mutable.probability.diminishing = 0.5;
    expect(winChance(4, 1).a).toBeLessThan(0.8);
  });
});

describe('tapping and damage', () => {
  it('a loser who taps takes less than one who does not, by the formula base x (1 - mitigation)', () => {
    expect(tappingMitigation(0)).toBeCloseTo(-mutable.tapping.noTapExtra, 12);
    expect(tappingMitigation(999)).toBeCloseTo(mutable.tapping.maxReduction, 12);
    expect(clashDamage(0.5, 40)).toBeLessThan(clashDamage(0.5, 0));
    expect(clashDamage(0.5, 0) / clashDamage(0.5, 40)).toBeCloseTo(
      (1 + mutable.tapping.noTapExtra) / (1 - mutable.tapping.maxReduction),
      10,
    );
  });
  it('the administrator can switch the effect off', () => {
    mutable.tapping.maxReduction = 0;
    mutable.tapping.noTapExtra = 0;
    expect(clashDamage(0.5, 0)).toBe(clashDamage(0.5, 99));
  });
});

describe('clash simulation', () => {
  it('is repeatable, uses the real clash and leaves the numbers alone', () => {
    const strong = { factor: 1.25, tapRate: 8 };
    const weak = { factor: 1, tapRate: 8 };
    const before = JSON.stringify(CLASH_MODEL);
    const r = simulateClashes(strong, weak, 60, 7);
    expect(JSON.stringify(CLASH_MODEL)).toBe(before);
    expect(simulateClashes(strong, weak, 60, 7)).toEqual(r);
    expect(r.winsA + r.winsB + r.stalemates).toBe(60);
    expect(r.winsA).toBeGreaterThan(r.winsB);
    expect(r.avgDamage).toBeGreaterThan(0);
    expect(r.tappingEffect).toBeGreaterThan(0);
  });
  it('an equal pair is close: small gaps, no side far ahead', () => {
    const e = { factor: 1, tapRate: 8 };
    const r = simulateClashes(e, e, 200, 3);
    expect(r.avgGap).toBeLessThan(0.1);
    expect(Math.abs(r.winsA - r.winsB)).toBeLessThan(r.winsA + r.winsB + r.stalemates);
    expect(r.outcomes.dominant).toBe(0);
  });
});
