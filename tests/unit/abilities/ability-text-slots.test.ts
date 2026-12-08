import { describe, expect, it } from 'vitest';
import type { AbilityDef } from '../../../src/abilities/ability-def';
import { abilityText, missingSlots } from '../../../src/abilities/ability-text';
import { ABILITY_KITS } from '../../../src/abilities/kits';
import { kitWithOverrides } from '../../../src/characters/overrides';

/**
 * Owner, 08/12/2026: an ability's description must always match its data (the select screen said "5 seconds" after Death Mark's stalk was
 * set to 4). Descriptions are templates; every number in the prose comes from a slot filled from the resolved ability.
 */
const SLOTS = ['a1', 'a2', 'a3', 'a4', 'a5', 'ult'] as const;
const all = Object.entries(ABILITY_KITS).flatMap(([kitId, kit]) =>
  SLOTS.flatMap((s) => (kit[s] ? [{ kitId, def: kit[s] as AbilityDef }] : [])),
);

describe('ability text templates', () => {
  for (const { kitId, def } of all) {
    it(`${kitId}/${def.id}: no bare digits, every slot resolves, nothing printed as undefined`, () => {
      const template = def.description ?? '';
      const bare = template.replace(/\{[^}]*\}/g, '');
      expect(bare, 'a number typed into the prose can go stale; use a {slot}').not.toMatch(/\d/);
      expect(missingSlots(template, def)).toEqual([]);
      const text = abilityText(template, def);
      expect(text).not.toMatch(/[{}]|undefined|NaN/);
    });
  }

  it('the resolved kit shows the filled text', () => {
    const kit = kitWithOverrides('shroud', ABILITY_KITS['shroud-kit']!, {});
    expect(kit.a5?.description).toMatch(/stalk it for \d/);
    expect(kit.a5?.description).not.toContain('{');
  });

  it("changing Death Mark's stalk from 5 to 4 seconds changes the text (owner report)", () => {
    const base = kitWithOverrides('shroud', ABILITY_KITS['shroud-kit']!, {});
    const edited = kitWithOverrides('shroud', ABILITY_KITS['shroud-kit']!, {
      shroud: { abilities: { a5: { 'delivery.stalkS': 4 } } },
    });
    expect(edited.a5?.description).toContain('stalk it for 4 seconds');
    expect(base.a5?.description).not.toBe(edited.a5?.description);
  });

  it('formats: seconds singular, percent from factors', () => {
    expect(abilityText('{a|secs} {b|secs}', { a: 1, b: 0.5 })).toBe('1 second 0.5 seconds');
    expect(abilityText('{f|up}% {f|down}% {f|pct}%', { f: 0.7 })).toBe('-30% 30% 70%');
  });
});
