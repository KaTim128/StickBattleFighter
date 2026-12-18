import { describe, expect, it } from 'vitest';
import { BUILT_IN_LIBRARY } from '../../../src/characters/library';
import { loadCharacter } from '../../../src/characters/load';
import { BOSS_PROFILES } from '../../../src/data/modes/boss-profiles';
import {
  BOSS_OVERRIDES,
  BOSS_RULES,
  BOSS_TRAIT_OVERRIDES,
  BOSS_TRAITS,
  bossRulesFor,
  bossTraitsFor,
} from '../../../src/data/modes/boss-rules';
import { bossDef, bossHealthFactor } from '../../../src/modes/boss/boss';

describe('boss definition', () => {
  const base = loadCharacter('rampage', BUILT_IN_LIBRARY).def;
  const boss = bossDef(base);
  const R = bossRulesFor('rampage');

  it('is larger by one uniform scale, slower, tougher, with longer cooldowns, and keeps every ability', () => {
    expect(boss.sizeScale).toBeCloseTo((base.sizeScale ?? 1) * R.sizeMultiplier, 10);
    expect(boss.body.footRadiusM).toBeCloseTo(base.body.footRadiusM * R.sizeMultiplier, 10);
    expect(boss.movement.maxSpeedMps).toBeCloseTo(base.movement.maxSpeedMps * R.speedMultiplier, 10);
    expect(boss.stats.maxHp).toBe(Math.round(base.stats.maxHp * R.healthMultiplier));
    for (const slot of ['a1', 'a2', 'a3', 'a4', 'ult'] as const)
      expect(boss.abilities![slot].cooldownS).toBeCloseTo(base.abilities![slot].cooldownS * R.cooldownMultiplier, 10);
    expect(Object.keys(boss.abilities!)).toEqual(Object.keys(base.abilities!));
    expect(boss.bones).toEqual(base.bones); // proportions untouched: one uniform scale, no stretching
  });

  it('never changes the fighter it was made from', () => {
    const again = loadCharacter('rampage', BUILT_IN_LIBRARY).def;
    expect(base.stats.maxHp).toBe(again.stats.maxHp);
    expect(base.sizeScale).toBe(again.sizeScale);
    expect(base.abilities!.a1.cooldownS).toBe(again.abilities!.a1.cooldownS);
  });

  it('works for every playable fighter', () => {
    for (const c of Object.values(BUILT_IN_LIBRARY.characters)) {
      if (c.characterType !== 'fighter' || c.template === undefined) continue;
      const d = loadCharacter(c.id, BUILT_IN_LIBRARY).def;
      const b = bossDef(d);
      expect(b.stats.maxHp).toBeGreaterThan(d.stats.maxHp);
      expect(b.movement.maxSpeedMps).toBeLessThan(d.movement.maxSpeedMps);
    }
  });

  it('a boss with its own figures uses them, and a 0 inherits its profile figure (owner, 17/12/2026)', () => {
    const fromProfile = bossRulesFor('rampage').sizeMultiplier;
    const saved = BOSS_OVERRIDES.rampage;
    BOSS_OVERRIDES.rampage = { healthMultiplier: 7, sizeMultiplier: 0 };
    const rules = bossRulesFor('rampage');
    expect(rules.healthMultiplier).toBe(7);
    expect(rules.sizeMultiplier).toBe(fromProfile);
    expect(bossDef(base).stats.maxHp).toBe(Math.round(base.stats.maxHp * 7));
    expect(bossRulesFor('inferno').healthMultiplier).toBe(BOSS_RULES.healthMultiplier);
    if (saved) BOSS_OVERRIDES.rampage = saved;
    else delete BOSS_OVERRIDES.rampage;
  });
});

describe('playable boss rules (owner, 18/12/2026)', () => {
  const base = loadCharacter('inferno', BUILT_IN_LIBRARY).def;

  it('health grows with every opponent beyond the first', () => {
    const rules = bossRulesFor('inferno');
    expect(bossHealthFactor(rules, 1)).toBe(rules.healthMultiplier);
    expect(bossHealthFactor(rules, 2)).toBeCloseTo(rules.healthMultiplier * (1 + BOSS_TRAITS.extraFoeHealth), 10);
    expect(bossDef(base, rules, 2).stats.maxHp).toBeGreaterThan(bossDef(base, rules, 1).stats.maxHp);
  });

  it('a boss turns, brakes and dodges worse than the fighter it was made from', () => {
    const b = bossDef(base);
    expect(b.movement.accelMps2).toBeCloseTo(base.movement.accelMps2 * BOSS_TRAITS.agility, 10);
    expect(b.movement.decelMps2).toBeCloseTo(base.movement.decelMps2 * BOSS_TRAITS.agility, 10);
    expect(b.stats.avoid).toBeCloseTo((base.stats.avoid ?? 1) * BOSS_TRAITS.agility, 10);
  });
});

describe('every boss is different (owner, 18/12/2026)', () => {
  const fighters = Object.values(BUILT_IN_LIBRARY.characters).filter(
    (c) => c.characterType === 'fighter' && c.template !== undefined && c.id !== 'base-stickman',
  );

  it('every playable fighter has a profile with its own signature strength and weakness', () => {
    for (const c of fighters) {
      const p = BOSS_PROFILES[c.id];
      expect(p, c.id).toBeDefined();
      expect(p!.strength.length, c.id).toBeGreaterThan(10);
      expect(p!.weakness.length, c.id).toBeGreaterThan(10);
    }
    const texts = fighters.map((c) => BOSS_PROFILES[c.id]!.strength);
    expect(new Set(texts).size).toBe(texts.length);
  });

  it('no two bosses play the same: their figures all differ', () => {
    const key = (id: string) => JSON.stringify([bossRulesFor(id), bossTraitsFor(id)]);
    const keys = fighters.map((c) => key(c.id));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('every boss stays a boss: tougher, slower, never pushed or stunned more than a normal fighter', () => {
    for (const c of fighters) {
      const r = bossRulesFor(c.id);
      const t = bossTraitsFor(c.id);
      expect(r.healthMultiplier, c.id).toBeGreaterThan(1);
      expect(r.speedMultiplier, c.id).toBeLessThan(1);
      expect(r.cooldownMultiplier, c.id).toBeGreaterThan(1);
      for (const v of [t.knockbackTaken, t.stunTaken, t.pace, t.agility]) expect(v, c.id).toBeLessThanOrEqual(1);
      expect(t.whiffRecoveryS, c.id).toBeGreaterThan(0);
    }
  });

  it("the administrator's own figure for one boss replaces its profile", () => {
    expect(bossTraitsFor('goliath').knockbackTaken).toBeCloseTo(BOSS_TRAITS.knockbackTaken * 0.6, 2);
    BOSS_TRAIT_OVERRIDES.goliath = { knockbackTaken: 0.9 };
    expect(bossTraitsFor('goliath').knockbackTaken).toBe(0.9);
    delete BOSS_TRAIT_OVERRIDES.goliath;
  });
});
