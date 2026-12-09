import { describe, expect, it } from 'vitest';
import { ABILITY_KITS } from '../../../src/abilities/kits';
import { kitWithOverrides } from '../../../src/characters/overrides';
import { abilitySettings, settingLabel } from '../../../src/config/ability-settings';
import { NECRO_KIT } from '../../../src/data/abilities/necro';

const allAbilities = Object.values(ABILITY_KITS).flatMap((k) =>
  Object.values(k as unknown as Record<string, unknown>).filter(
    (d): d is (typeof NECRO_KIT)['a1'] => !!d && typeof d === 'object' && 'delivery' in d && 'id' in d,
  ),
);

describe('per-ability admin settings (owner, 09/12/2026)', () => {
  it('Soul Drain raises one skeleton per 50 HP by default and the setting is editable', () => {
    expect(NECRO_KIT.a1.payload.soulSkeletons!.perHp).toBe(50);
    const s = abilitySettings(NECRO_KIT.a1).find((x) => x.path === 'payload.soulSkeletons.perHp');
    expect(s?.named).toBe(true);
    expect(s?.spec.label).toMatch(/per HP drained/);
    expect(s?.value).toBe(50);
  });

  it('a saved change reaches the ability, its description and the review label at once', () => {
    const kit = kitWithOverrides('necro', NECRO_KIT, {
      necro: { abilities: { a1: { 'payload.soulSkeletons.perHp': 25 } } },
    });
    expect(kit.a1.payload.soulSkeletons!.perHp).toBe(25);
    expect(kit.a1.description).toContain('For every 25 health');
    expect(settingLabel(kit.a1, 'payload.soulSkeletons.perHp')).toMatch(/per HP drained/);
    // The shared kit is not touched.
    expect(NECRO_KIT.a1.payload.soulSkeletons!.perHp).toBe(50);
  });

  it('every ability of every kit lists its own mechanics with sane labels and limits', () => {
    expect(allAbilities.length).toBeGreaterThan(100);
    for (const def of allAbilities) {
      const settings = abilitySettings(def);
      expect(settings.length, `${def.id} has mechanics to tune`).toBeGreaterThan(0);
      for (const m of settings) {
        expect(m.spec.label, `${def.id} ${m.path}`).not.toMatch(/undefined|NaN/);
        expect(m.spec.label.length).toBeGreaterThan(2);
        if (typeof m.value === 'number') {
          expect(m.spec.min).toBeLessThan(m.spec.max);
          expect(m.spec.step).toBeGreaterThan(0);
          // The current value always fits its own limits, so the field never shows an invalid built-in value.
          expect(m.value, `${def.id} ${m.path}`).toBeGreaterThanOrEqual(m.spec.min);
          expect(m.value, `${def.id} ${m.path}`).toBeLessThanOrEqual(m.spec.max);
        }
      }
    }
  });

  it('abilities with their own mechanics use their own wording, not a shared guess', () => {
    const geargrind = allAbilities.find((a) => a.id === 'mechanicalUpgrade')!;
    const labels = abilitySettings(geargrind).map((m) => m.spec.label);
    expect(labels).toContain('Back launchers');
    expect(labels.some((l) => /Foe spared after a rocket/.test(l))).toBe(true);
  });
});
