import type { AbilityDef, AbilityKit } from '../../abilities/ability-def';
import type { FighterDef } from '../../data/fighters/fighter-def';
import { type BossRules, bossRulesFor } from '../../data/modes/boss-rules';

/**
 * A fighter as a boss (owner request 17/12/2026): larger by one uniform scale (so the proportions are kept), slower, tougher, with longer ability
 * cooldowns. A pure copy: the fighter's own definition and the library are untouched. Summoned minions are never passed through this, so they stay normal size.
 */
export function bossDef(def: FighterDef, rules: BossRules = bossRulesFor(def.id)): FighterDef {
  const abilities: AbilityKit | null = def.abilities
    ? (Object.fromEntries(
        Object.entries(def.abilities).map(([slot, a]) => [
          slot,
          a && typeof a === 'object' && 'cooldownS' in a
            ? ({
                ...(a as AbilityDef),
                cooldownS: (a as AbilityDef).cooldownS * rules.cooldownMultiplier,
              } as AbilityDef)
            : a,
        ]),
      ) as unknown as AbilityKit)
    : null;
  const size = rules.sizeMultiplier;
  return {
    ...def,
    sizeScale: (def.sizeScale ?? 1) * size,
    body: { footRadiusM: def.body.footRadiusM * size, massKg: def.body.massKg * size ** 2 },
    movement: { ...def.movement, maxSpeedMps: def.movement.maxSpeedMps * rules.speedMultiplier },
    stats: { ...def.stats, maxHp: Math.round(def.stats.maxHp * rules.healthMultiplier) },
    multipliers: {
      ...def.multipliers,
      punchDamage: def.multipliers.punchDamage * rules.damageMultiplier,
      kickDamage: def.multipliers.kickDamage * rules.damageMultiplier,
      aerialDamage: def.multipliers.aerialDamage * rules.damageMultiplier,
    },
    abilities,
  };
}
