import type { AbilityDef, AbilityKit } from '../../abilities/ability-def';
import type { FighterDef } from '../../data/fighters/fighter-def';
import { type BossRules, type BossTraits, bossRulesFor, bossTraitsFor } from '../../data/modes/boss-rules';

/**
 * A fighter as a boss (owner request 17/12/2026): larger by one uniform scale (so the proportions are kept), slower, tougher, with longer ability
 * cooldowns. A pure copy: the fighter's own definition and the library are untouched. Summoned minions are never passed through this, so they stay normal size.
 * Owner, 18/12/2026 (players may be the boss): heavier to steer (acceleration, braking and dodging by `traits.agility`), and its health grows with the number
 * of opponents (`foes`), so it is a fair fight against one hero or two.
 */
export function bossDef(
  def: FighterDef,
  rules: BossRules = bossRulesFor(def.id),
  foes = 1,
  traits: BossTraits = bossTraitsFor(def.id),
): FighterDef {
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
    movement: {
      ...def.movement,
      maxSpeedMps: def.movement.maxSpeedMps * rules.speedMultiplier,
      accelMps2: def.movement.accelMps2 * traits.agility,
      decelMps2: def.movement.decelMps2 * traits.agility,
    },
    stats: {
      ...def.stats,
      maxHp: Math.round(def.stats.maxHp * bossHealthFactor(rules, foes, traits)),
      avoid: (def.stats.avoid ?? 1) * traits.agility,
    },
    multipliers: {
      ...def.multipliers,
      punchDamage: def.multipliers.punchDamage * rules.damageMultiplier,
      kickDamage: def.multipliers.kickDamage * rules.damageMultiplier,
      aerialDamage: def.multipliers.aerialDamage * rules.damageMultiplier,
    },
    abilities,
  };
}

/** The boss's health multiplier against this many opponents: the Boss Battle multiplier, and `extraFoeHealth` more for each opponent beyond the first. */
export function bossHealthFactor(
  rules: BossRules,
  foes: number,
  traits: Pick<BossTraits, 'extraFoeHealth'> = bossTraitsFor(''),
): number {
  return rules.healthMultiplier * (1 + traits.extraFoeHealth * Math.max(0, Math.floor(foes) - 1));
}
