import { describe, expect, it } from 'vitest';
import { ABILITY_KITS } from '../../../src/abilities/kits';
import { kitWithOverrides } from '../../../src/characters/overrides';
import { checkConfig } from '../../../src/config/config-check';
import { describeChanges } from '../../../src/config/config-diff';
import { cleanConfig, emptyConfig, type GameConfig } from '../../../src/config/game-config';

/** Owner, 13/12/2026: "Allow Ability Activation While Knocked Down" is saved per ability. */
const kit = ABILITY_KITS['shroud-kit']!;
const config = (abilities: Record<string, Record<string, unknown>>): GameConfig =>
  cleanConfig({ ...emptyConfig(), fighters: { shroud: { abilities } } });

describe('Allow Ability Activation While Knocked Down', () => {
  it('is off by default for every ability of every kit except the one the owner named', () => {
    const on: string[] = [];
    for (const [kitId, k] of Object.entries(ABILITY_KITS))
      for (const def of Object.values(k)) if (def.survivesKnockdown) on.push(`${kitId}:${def.id}`);
    expect(on.sort()).toEqual(['crazella-kit:exBoyfriend']);
  });

  it('is stored per ability, survives cleaning and reaches only that ability of the resolved kit', () => {
    const c = config({ a2: { survivesKnockdown: true } });
    expect(c.fighters.shroud?.abilities?.a2).toEqual({ survivesKnockdown: true });
    const resolved = kitWithOverrides('shroud', kit, { shroud: { abilities: { a2: { survivesKnockdown: true } } } });
    expect(resolved.a2.survivesKnockdown).toBe(true);
    expect(resolved.a1.survivesKnockdown).toBeUndefined();
    expect(resolved.ult.survivesKnockdown).toBeUndefined();
  });

  it('can be turned off for an ability that has it on, and shows in the review with its own label', () => {
    const stacey = ABILITY_KITS['crazella-kit']!;
    const off = kitWithOverrides('crazella', stacey, {
      crazella: { abilities: { ult: { survivesKnockdown: false } } },
    });
    expect(off.ult.survivesKnockdown).toBe(false);
    const rows = describeChanges(emptyConfig(), config({ a2: { survivesKnockdown: true } }));
    expect(rows.map((r) => r.field)).toEqual(['Allow Ability Activation While Knocked Down']);
    expect(checkConfig(config({ a2: { survivesKnockdown: true } }))).toEqual([]);
  });
});
