import { DEFENCE, dodgeCooldownFor } from '../combat/combatant';
import type { FighterDef } from '../data/fighters/fighter-def';
import { finalDefence, finalMaxSpeedMps, finalPower } from './final-stats';

/**
 * Fighter ratings (owner, 12/11/2026: "view each fighter's HP, Speed, Power, Stamina, Defence and
 * Avoidance"; "no fighter should be objectively stronger than another when considering their
 * combined stats"). Each rating turns a fighter's real numbers into 0–100 on a fixed scale, so the
 * menu can show them and the balance test can compare them:
 * - HP: maximum health.
 * - Speed: top running speed.
 * - Power: outgoing damage (power × the punch and kick multipliers).
 * - Stamina: pool × regeneration (how many abilities and dodges it can afford).
 * - Defence: damage taken (defence), plus a little for shrugging off knockback.
 * - Avoidance: how often it can dodge (lighter fighters dodge again sooner) and its hit-stun
 *   resistance.
 * They read the base layer of the one stat pipeline (`final-stats.ts`, TD-074), so what the menu shows
 * is what combat starts from.
 * Balance rule (checked by tests): every playable fighter's six ratings add up to the same total,
 * within a small tolerance; each fighter spends that budget differently.
 */
export interface FighterRatings {
  readonly hp: number;
  readonly speed: number;
  readonly power: number;
  readonly stamina: number;
  readonly defence: number;
  readonly avoidance: number;
}

export const RATING_KEYS = ['hp', 'speed', 'power', 'stamina', 'defence', 'avoidance'] as const;
export const RATING_LABELS: Readonly<Record<(typeof RATING_KEYS)[number], string>> = {
  hp: 'HP',
  speed: 'Speed',
  power: 'Power',
  stamina: 'Stamina',
  defence: 'Defence',
  avoidance: 'Avoidance',
};

/** The scale a fighter's stat budget is measured on: 0 to 100. */
export const BUDGET_CAP = 100;
/** A full bar on the selection screen (owner, 23/12/2026): above anything a fighter reaches, so no bar reads as maxed out. */
export const RATING_BAR_MAX = 150;
/** How much of its bar a shown rating fills, percent. */
export const ratingBarPercent = (shown: number): number => Math.min(100, (shown / RATING_BAR_MAX) * 100);

/**
 * The six ratings: linear between a low and a high mark (0 to 100). The budget keeps them capped at `BUDGET_CAP`; screens pass no cap, so a fighter beyond
 * the high mark shows their real figure.
 */
export function fighterRatings(def: FighterDef, cap: number = BUDGET_CAP): FighterRatings {
  const scale = (v: number, lo: number, hi: number): number => Math.max(0, Math.min(cap, ((v - lo) / (hi - lo)) * 100));
  const s = def.stats;
  const m = def.multipliers;
  const dodgeCycleS = DEFENCE.dodgeDurationS + dodgeCooldownFor(s.massKg ?? 70);
  return {
    hp: scale(s.maxHp, 700, 1500),
    speed: scale(finalMaxSpeedMps(def, false), 3.5, 5.7),
    power: scale(finalPower(def) * ((m.punchDamage + m.kickDamage) / 2), 0.7, 1.5),
    stamina: scale((s.maxStamina / 100) * (s.staminaRegenPerS / 30), 0.6, 1.4),
    defence: scale(finalDefence(def) * (1 + s.knockbackResistance * 0.3), 0.7, 1.5),
    avoidance: scale(1 / dodgeCycleS + (s.hitStunResistance ?? 0) * 0.5, 0.6, 2.2),
  };
}

/** The lowest value a stat bar shows (owner, 16/12/2026). Display only: the ratings, the stats and every calculation keep their real values. */
export const MIN_DISPLAYED_RATING = 10;

/** A rating as the selection screen shows it: rounded, and never below `MIN_DISPLAYED_RATING`. */
export function displayedRating(value: number): number {
  return Math.max(MIN_DISPLAYED_RATING, Math.round(value));
}

/** The six ratings added up: the fighter's overall stat budget (equal for every fighter). */
export function ratingTotal(r: FighterRatings): number {
  return RATING_KEYS.reduce((a, k) => a + r[k], 0);
}
