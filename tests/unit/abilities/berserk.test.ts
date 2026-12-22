import { describe, expect, it } from 'vitest';
import {
  AWAKENING_CAP,
  BERSERKER_AWAKENING,
  BERSERKER_RAGE,
  berserkFactors,
  tierAt,
  tierText,
} from '../../../src/abilities/berserk';

describe('berserker tiers', () => {
  it('Rage follows the owner table at and around every boundary', () => {
    const at = (h: number) => tierAt(BERSERKER_RAGE, h);
    expect(at(1)).toMatchObject({ damage: 0, attackSpeed: 0 });
    expect(at(0.75)).toMatchObject({ damage: 0, attackSpeed: 0 });
    expect(at(0.7499)).toMatchObject({ damage: 0.1, attackSpeed: 0.08 });
    expect(at(0.5)).toMatchObject({ damage: 0.1, attackSpeed: 0.08 });
    expect(at(0.4999)).toMatchObject({ damage: 0.25, attackSpeed: 0.18 });
    expect(at(0.25)).toMatchObject({ damage: 0.25, attackSpeed: 0.18 });
    expect(at(0.2499)).toMatchObject({ damage: 0.4, attackSpeed: 0.3 });
    expect(at(0.1)).toMatchObject({ damage: 0.4, attackSpeed: 0.3 });
    expect(at(0.0999)).toMatchObject({ damage: 0.55, attackSpeed: 0.4 });
    expect(at(0)).toMatchObject({ damage: 0.55, attackSpeed: 0.4 });
  });

  it('Awakening follows the owner table and never exceeds 50% damage and 30% speed', () => {
    const at = (h: number) => tierAt(BERSERKER_AWAKENING, h);
    expect(at(1)).toMatchObject({ damage: 0.1, attackSpeed: 0.1 });
    expect(at(0.6)).toMatchObject({ damage: 0.2, attackSpeed: 0.15 });
    expect(at(0.3)).toMatchObject({ damage: 0.3, attackSpeed: 0.2 });
    expect(at(0.15)).toMatchObject({ damage: 0.4, attackSpeed: 0.25 });
    expect(at(0.05)).toMatchObject({ damage: 0.5, attackSpeed: 0.3 });
    for (const t of BERSERKER_AWAKENING) {
      expect(t.damage).toBeLessThanOrEqual(AWAKENING_CAP.damage);
      expect(t.attackSpeed).toBeLessThanOrEqual(AWAKENING_CAP.attackSpeed);
    }
  });

  it('the cap holds even for a table that asks for more, and sources add instead of multiplying', () => {
    const greedy = [{ minHpFrac: -1, damage: 0.9, attackSpeed: 0.9 }];
    expect(berserkFactors(0.5, undefined, greedy)).toEqual({ damage: 1.5, attackSpeed: 1.3 });
    const both = berserkFactors(0.05, BERSERKER_RAGE, BERSERKER_AWAKENING);
    expect(both.damage).toBeCloseTo(2.05, 6);
    expect(both.attackSpeed).toBeCloseTo(1.7, 6);
  });

  it('with no source there is no bonus, and the text is built from the numbers', () => {
    expect(berserkFactors(0.01)).toEqual({ damage: 1, attackSpeed: 1 });
    expect(tierText(BERSERKER_RAGE)).toContain('below 10% health: +55% damage and +40% attack speed');
  });
});
