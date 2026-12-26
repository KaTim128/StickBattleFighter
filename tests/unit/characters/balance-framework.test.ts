import { describe, expect, it } from 'vitest';
import type { AbilityDef } from '../../../src/abilities/ability-def';
import { ABILITY_KITS } from '../../../src/abilities/kits';
import { BUILT_IN_LIBRARY } from '../../../src/characters/library';
import { loadCharacter } from '../../../src/characters/load';

/** docs/design/BALANCE_FRAMEWORK.md rules 3 and 4: control budget and survivability. */
const FIGHTERS = Object.values(BUILT_IN_LIBRARY.characters).filter(
  (c) => c.template !== undefined && c.capabilities.isPlayable && c.characterType === 'fighter' && c.abilityKit,
);

/** Seconds of enemy control one cast can deliver (a slow counts half, a wobble half). */
function controlSeconds(a: AbilityDef): number {
  const p = a.payload;
  const d = a.delivery;
  let s = (p.stunS ?? 0) + (p.blindS ?? 0) + (p.mute?.durationS ?? 0);
  s += (p.slow?.durationS ?? 0) * 0.5 + (p.disrupt?.durationS ?? 0) * 0.5;
  if (d.type === 'legTrap') s += d.holdS;
  if (d.type === 'lift') s += d.liftS;
  if (d.type === 'grab') s += d.liftS;
  return s;
}

describe('balance framework (docs/design/BALANCE_FRAMEWORK.md)', () => {
  const rows = FIGHTERS.map((c) => {
    const kit = ABILITY_KITS[c.abilityKit!]!;
    const abilities = [kit.a1, kit.a2, kit.a3, kit.a4, kit.a5!];
    const control = abilities.reduce((s, a) => s + controlSeconds(a) / a.cooldownS, 0);
    const def = loadCharacter(c.id).def;
    // Mimic's animals have health of their own (owner, 25/12/2026): about two forms fit in a fight, at the five's mean health.
    const forms = [kit.a1, kit.a2, kit.a3, kit.a4, kit.a5!].flatMap((a) =>
      a.delivery.type === 'shift' ? [a.delivery.hp] : [],
    );
    const spare = forms.length ? (2 * forms.reduce((s, hp) => s + hp, 0)) / forms.length : 0;
    return { id: c.id, control, ehp: def.stats.maxHp * def.stats.defence + spare };
  });

  it('control: no kit can keep an opponent controlled for more than 1.0 control seconds per cooldown second (summed over its abilities, so overlaps count twice)', () => {
    for (const r of rows) expect(r.control, `${r.id} control ${r.control.toFixed(2)}`).toBeLessThanOrEqual(1);
  });

  it('survivability: effective health (max HP times defence) is within 40 % of the roster mean (tanks and glass cannons are allowed, not extremes; widened from 35 % when the owner raised Titan HP to 1200 on 30/11/2026)', () => {
    // The owner set the Spiritual Monk's 600 HP and his bubble's 100 himself (26/12/2026): his staying power is his Monkey King's 800, so he is not measured here.
    const measured = rows.filter((r) => r.id !== 'spiritualmonk');
    const mean = measured.reduce((s, r) => s + r.ehp, 0) / measured.length;
    for (const r of measured)
      expect(
        Math.abs(r.ehp - mean) / mean,
        `${r.id} ehp ${r.ehp.toFixed(0)} vs ${mean.toFixed(0)}`,
      ).toBeLessThanOrEqual(0.4);
  });
});
