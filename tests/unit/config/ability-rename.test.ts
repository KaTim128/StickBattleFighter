import { describe, expect, it } from 'vitest';
import { ABILITY_KITS } from '../../../src/abilities/kits';
import { kitWithOverrides } from '../../../src/characters/overrides';
import { checkConfig } from '../../../src/config/config-check';
import { describeChanges } from '../../../src/config/config-diff';
import { cleanConfig, emptyConfig, type GameConfig } from '../../../src/config/game-config';

/** Owner, 08/12/2026: "In admin panel, allow to change the name of the ability". */
const kit = ABILITY_KITS['shroud-kit']!;
const config = (abilities: Record<string, Record<string, unknown>>): GameConfig =>
  cleanConfig({ ...emptyConfig(), fighters: { shroud: { abilities } } });

describe('ability rename (name and label overrides)', () => {
  it('the name and label come back from cleaning, trimmed and tidied', () => {
    const c = config({ a1: { name: '  Dark   Slash ', label: 'SLASH' } });
    expect(c.fighters.shroud?.abilities?.a1).toEqual({ name: 'Dark Slash', label: 'SLASH' });
  });

  it('text is kept only for name and label, within their limits; empty or over-long text is dropped', () => {
    const c = config({ a1: { name: 'x'.repeat(41), label: 'THIRTEEN LTRS', description: 'sneaky', cooldownS: 3 } });
    expect(c.fighters.shroud?.abilities?.a1).toEqual({ cooldownS: 3 });
    expect(config({ a2: { name: '   ' } }).fighters.shroud?.abilities).toBeUndefined();
  });

  it('the resolved kit carries the new name and label, and nothing else about the ability changes', () => {
    const renamed = kitWithOverrides('shroud', kit, {
      shroud: { abilities: { a1: { name: 'Dark Slash', label: 'SLASH' } } },
    });
    expect(renamed.a1.name).toBe('Dark Slash');
    expect(renamed.a1.label).toBe('SLASH');
    expect(renamed.a1.id).toBe(kit.a1.id); // the id (loadout, sounds, lore key) never changes
    expect(renamed.a1.cooldownS).toBe(kit.a1.cooldownS);
    expect(renamed.a2.name).toBe(kit.a2.name);
  });

  it('a text value in a number field is ignored when the kit is built', () => {
    const odd = kitWithOverrides('shroud', kit, {
      shroud: { abilities: { a1: { cooldownS: 'free' as unknown as number } } },
    });
    expect(odd.a1.cooldownS).toBe(kit.a1.cooldownS);
  });

  it('the review lists a rename as an ability name change, and a renamed config still passes the checks', () => {
    const c = config({ a1: { name: 'Dark Slash' } });
    const rows = describeChanges(emptyConfig(), c);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.field).toBe('Ability name');
    expect(rows[0]!.to).toBe('Dark Slash');
    expect(checkConfig(c)).toEqual([]);
  });
});
