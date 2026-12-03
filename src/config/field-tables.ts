import type { OverrideSlot } from '../characters/overrides';

/**
 * The editable fields of a fighter, in screen order, with labels and limits: shared by the fighter settings screen (`src/app/fighter-settings.ts`)
 * and by the configuration review (`config-diff.ts`), so a changed value is named the same way in both.
 * Each row is `[path, label, min, max, step]`.
 */

/** Every ability the settings can edit, in screen order: the four equipped abilities, the alternate fifth, then the ultimate. */
export const ABILITY_SLOTS: readonly OverrideSlot[] = ['a1', 'a2', 'a3', 'a4', 'a5', 'ult'];
export const SLOT_TITLE: Readonly<Record<OverrideSlot, string>> = {
  a1: 'Ability 1',
  a2: 'Ability 2',
  a3: 'Ability 3',
  a4: 'Ability 4',
  a5: 'Ability 5',
  ult: 'Ultimate',
};

/** Stats shown in the Stats tab: path, label, limits. */
export const STAT_FIELDS: readonly [string, string, number, number, number][] = [
  ['maxHp', 'Health (HP)', 1, 100000, 10],
  ['maxStamina', 'Stamina', 1, 10000, 1],
  ['staminaRegenPerS', 'Stamina regen per second', 0, 1000, 1],
  ['power', 'Power (damage multiplier)', 0, 100, 0.05],
  ['defence', 'Defence (damage taken divider)', 0.01, 100, 0.05],
  ['critChance', 'Critical hit chance (0 to 1)', 0, 1, 0.01],
  ['critMultiplier', 'Critical hit multiplier', 1, 10, 0.1],
  ['knockbackResistance', 'Knockback resistance (0 to 1)', 0, 1, 0.05],
  ['movement.maxSpeedMps', 'Top speed (m/s)', 0.1, 50, 0.1],
  ['movement.accelMps2', 'Acceleration (m/s²)', 0.1, 500, 1],
  ['movement.jumpSpeedMps', 'Jump speed (m/s)', 0, 50, 0.1],
  ['body.massKg', 'Body mass (kg)', 1, 1000, 1],
  ['objects.maxLiftKg', 'Heaviest object it can lift (kg)', 0, 1000, 1],
  ['objects.throwPower', 'Throw power', 0, 10, 0.05],
];

/** Melee move fields in Move Config. */
export const MOVE_FIELDS: readonly [string, string, number, number, number][] = [
  ['damage', 'Damage', 0, 10000, 1],
  ['startupS', 'Wind-up (s)', 0, 5, 0.01],
  ['activeS', 'Active (s)', 0, 5, 0.01],
  ['recoveryS', 'Recovery (s)', 0, 5, 0.01],
  ['knockbackMps', 'Knockback (m/s)', 0, 100, 0.1],
  ['lungeMps', 'Lunge (m/s)', 0, 50, 0.1],
  ['moveFactor', 'Movement while attacking (0 to 1)', 0, 1, 0.05],
];

/** Ability fields every ability shows (its effects and timing), whether it uses them yet or not. */
export const ABILITY_FIELDS: readonly [string, string, number, number, number][] = [
  ['staminaCost', 'Stamina cost', 0, 10000, 1],
  ['cooldownS', 'Cooldown (s)', 0, 600, 0.1],
  ['castS', 'Wind-up (s)', 0, 10, 0.05],
  ['recoveryS', 'Recovery (s)', 0, 10, 0.05],
  ['aimRangeM', 'Aim range (m)', 0, 100, 0.5],
  ['moveFactor', 'Movement while casting (0 to 1)', 0, 1, 0.05],
  ['payload.damage', 'Damage', 0, 10000, 1],
  ['payload.knockbackMps', 'Knockback (m/s)', 0, 100, 0.1],
  ['payload.stunS', 'Effect: stun (s)', 0, 30, 0.1],
  ['payload.blindS', 'Effect: blind (s)', 0, 30, 0.1],
  ['payload.burn.dps', 'Effect: burn damage per second', 0, 1000, 1],
  ['payload.burn.durationS', 'Effect: burn duration (s)', 0, 60, 0.1],
  ['payload.lifesteal', 'Effect: life steal (share of damage)', 0, 5, 0.05],
];

export const AI_FIELDS: readonly [string, string, number, number, number][] = [
  ['aggression', 'AI aggression (0 to 1)', 0, 1, 0.05],
  ['attackEveryS', 'AI pause between attack strings (s)', 0.1, 20, 0.1],
];

export const words = (s: string): string => s.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase());
