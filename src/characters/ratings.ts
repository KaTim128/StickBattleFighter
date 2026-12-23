import { DEFENCE, dodgeCooldownFor } from '../combat/combatant';
import type { FighterDef } from '../data/fighters/fighter-def';
import { finalDefence, finalMaxSpeedMps, finalPower } from './final-stats';

/**
 * Fighter ratings (owner, 12/11/2026: "view each fighter's HP, Speed, Power, Stamina, Defence and
 * Avoidance"; "no fighter should be objectively stronger than another when considering their
 * combined stats"). Each rating turns a fighter's real numbers into a figure from 10 to 90 out of 100 (owner, 23/12/2026), so the menu can show them
 * and the balance test can compare them:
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

/** Every stat bar is out of this (owner, 23/12/2026). */
export const RATING_BAR_MAX = 100;
/** The range a rating can take. Neither end is ever reached by the curve below, so nothing reads as empty or full. */
export const RATING_MIN = 10;
export const RATING_MAX = 90;
/** How much of its bar a shown rating fills, percent. */
export const ratingBarPercent = (shown: number): number => Math.min(100, (shown / RATING_BAR_MAX) * 100);

/** Scores between these are shown as they are. */
const LOW_KNEE = 25;
const HIGH_KNEE = 70;
/** How slowly the curve closes on each end: the larger, the more real strength one more point of rating takes. */
const LOW_SPREAD = 15;
const HIGH_SPREAD = 40;

/**
 * A raw score (the linear place of a real number between a stat's two marks, which may fall outside 0 to 100) as a rating. Order is kept: a stronger
 * number never rates lower. Above the high knee each further point is worth less and less, `90 - 20 * e^-((score - 70) / 40)`, so 75 takes a score of 82,
 * 85 takes 125, 89 takes 190, and 90 is out of reach. Below the low knee the mirror curve closes on 10.
 */
export function ratingFromScore(score: number): number {
  if (score > HIGH_KNEE) return RATING_MAX - (RATING_MAX - HIGH_KNEE) * Math.exp(-(score - HIGH_KNEE) / HIGH_SPREAD);
  if (score < LOW_KNEE) return RATING_MIN + (LOW_KNEE - RATING_MIN) * Math.exp((score - LOW_KNEE) / LOW_SPREAD);
  return score;
}

/** The six ratings: each real number placed between a low and a high mark, then put on the 10-to-90 curve. */
export function fighterRatings(def: FighterDef): FighterRatings {
  const scale = (v: number, lo: number, hi: number): number => ratingFromScore(((v - lo) / (hi - lo)) * 100);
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

/** A rating as a screen shows it: a whole number inside the range. */
export function displayedRating(value: number): number {
  return Math.min(RATING_MAX, Math.max(RATING_MIN, Math.round(value)));
}

/** The six ratings added up: the fighter's overall stat budget (equal for every fighter). */
export function ratingTotal(r: FighterRatings): number {
  return RATING_KEYS.reduce((a, k) => a + r[k], 0);
}
