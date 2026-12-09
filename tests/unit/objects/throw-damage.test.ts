import { describe, expect, it } from 'vitest';
import { PROP_KINDS } from '../../../src/data/objects/props';
import {
  THROW_CATEGORIES,
  THROW_PROPS,
  type ThrowBody,
  throwDamage,
  throwKnocksDown,
  validateThrowTuning,
} from '../../../src/data/objects/throw-damage';

/** Owner, 08/12/2026: small furniture 10-30 (supersedes 40-70), medium 100-150, big 170-250; every item has its own base, min and max inside its category. */
const body = (kind: string): ThrowBody => {
  const k = PROP_KINDS[kind as keyof typeof PROP_KINDS];
  return { kind, massKg: k.massKg, w: k.w, d: k.d, h: k.h };
};
const NORMAL = { speedMps: 10, power: 1 };

describe('thrown object damage', () => {
  it('every prop kind has an entry, and the numbers are valid', () => {
    expect(Object.keys(THROW_PROPS).sort()).toEqual(Object.keys(PROP_KINDS).sort());
    expect(validateThrowTuning()).toEqual([]);
  });

  it('stays inside the category ranges at any speed and power', () => {
    for (const [kind, p] of Object.entries(THROW_PROPS)) {
      const cat = THROW_CATEGORIES[p.category];
      for (const speedMps of [2, 7, 10, 14, 40]) {
        for (const power of [0.5, 1, 2, 5]) {
          const d = throwDamage(body(kind), { speedMps, power });
          expect(d, `${kind} at ${speedMps} m/s x${power}`).toBeGreaterThanOrEqual(cat.min);
          expect(d, `${kind} at ${speedMps} m/s x${power}`).toBeLessThanOrEqual(cat.max);
          expect(d).toBeGreaterThanOrEqual(p.min);
          expect(d).toBeLessThanOrEqual(p.max);
        }
      }
    }
  });

  it('a mug stings, a chair floors you, a column crushes', () => {
    expect(throwDamage(body('coffee-cup'), NORMAL)).toBeLessThanOrEqual(30);
    const chair = throwDamage(body('office-chair'), NORMAL);
    expect(chair).toBeGreaterThanOrEqual(100);
    expect(chair).toBeLessThanOrEqual(150);
    expect(throwDamage(body('column-piece'), NORMAL)).toBeGreaterThanOrEqual(170);
  });

  it("a harder, faster throw does a little more, and never beyond the item's own maximum", () => {
    const soft = throwDamage(body('desk'), { speedMps: 5, power: 0.8 });
    const hard = throwDamage(body('desk'), { speedMps: 14, power: 1.5 });
    expect(hard).toBeGreaterThan(soft);
    expect(hard).toBeLessThanOrEqual(THROW_PROPS.desk!.max);
  });
});

describe('big furniture knockdown (owner, 09/12/2026)', () => {
  it('big furniture knocks down a target only if it weighs at least 60% of the target', () => {
    // Stone block 160 kg: knocks down a 64 kg stickman (needs 38 kg) and a 160 kg giant (needs 96 kg), but not a 300 kg one (needs 180 kg).
    expect(throwKnocksDown('stone-block', 160, 64, 8)).toBe(true);
    expect(throwKnocksDown('stone-block', 160, 160, 8)).toBe(true);
    expect(throwKnocksDown('stone-block', 160, 300, 8)).toBe(false);
    expect(throwKnocksDown('stone-block', 160, 266, 8)).toBe(true); // 60% of 266 = 159.6
  });
  it('everything else keeps the plain heavy-object rule', () => {
    expect(throwKnocksDown('office-chair', 12, 64, 8)).toBe(true);
    expect(throwKnocksDown('coffee-cup', 0.3, 64, 8)).toBe(false);
  });
});
