import type { AbilityDef, Delivery } from '../abilities/ability-def';

/**
 * When is it safe to commit to an ability? (Owner brief, 24/12/2026: no blind casting; a long wind-up such as Kahrok's horn needs a safe opening.)
 * Every ability is described by the same few facts from its data, and every controller asks the same question: how likely is a foe to reach me before this
 * goes off? It uses only what a player can see: where the foe is, how it moves, whether it is swinging, down or stuck in a recovery.
 */
export interface MoveTiming {
  /** Seconds from starting it until it goes off (for a channel, until it has done its work): a hit in this time costs the ability. */
  readonly exposedS: number;
  /** A hit in that time really does break it. If not, only the damage taken counts. */
  readonly breakable: boolean;
  /** It has to land on somebody. A summon, a buff or a wall does not, so it is as good with the foe on the floor or far away. */
  readonly needsTarget: boolean;
  /** It is itself the answer to a blow (a parry, a barrier, a teleport away): danger is the reason to use it. */
  readonly answersThreat: boolean;
  /** How far it reaches all round the caster, metres; absent when it is aimed. */
  readonly aroundM?: number;
}

const SETUPS: ReadonlySet<Delivery['type']> = new Set([
  'summon',
  'bull',
  'buff',
  'command',
  'barrier',
  'drone',
  'pylons',
  'repair',
  'arsenal',
  'groundWall',
  'crystalWall',
  'rewindTime',
  'timeStop',
  'illusion',
  'persona',
  'parry',
  'shift',
  'unshift',
  'shadowExecution',
]);
const ANSWERS: ReadonlySet<Delivery['type']> = new Set([
  'parry',
  'barrier',
  'groundWall',
  'crystalWall',
  'rewindTime',
  'timeStop',
  'teleport',
  'shadowStep',
  'riftMirror',
  'riftHome',
  'riftEmerge',
  'shadowFeint',
]);
/** How much of a channel must run before it was worth starting, seconds. */
const CHANNEL_WORTH_S = 0.8;

export function timingOf(def: AbilityDef, channelled: boolean): MoveTiming {
  const d = def.delivery;
  // Changing shape: only a blow that floors him breaks it, and staying a frail old man is the greater danger.
  if (d.type === 'shift')
    return { exposedS: def.castS + d.morphS, breakable: false, needsTarget: false, answersThreat: false };
  if (d.type === 'beastMove')
    return {
      exposedS: def.castS + d.windupS,
      breakable: def.momentum !== true,
      needsTarget: true,
      // A hop out of reach is the answer to a blow, not something a blow spoils.
      answersThreat: d.hop !== undefined,
    };
  // The painting is only worth starting if there is time to finish it.
  if (d.type === 'masterpiece')
    return { exposedS: def.castS + d.drawS, breakable: channelled, needsTarget: false, answersThreat: false };
  return {
    exposedS: def.castS + (channelled ? CHANNEL_WORTH_S : 0),
    breakable: def.interruptible || channelled,
    needsTarget: !SETUPS.has(d.type),
    answersThreat: ANSWERS.has(d.type),
    ...(d.type === 'nova' && !d.atTarget ? { aroundM: d.radiusM } : {}),
  };
}

/** One foe that could spoil it, as seen on screen. */
export interface Threat {
  readonly distM: number;
  /** Swinging or casting right now. */
  readonly striking: boolean;
  /** Something of its is already on the way here (a stream of fire, a cast that reaches this far). */
  readonly incoming: boolean;
  /** Seconds before it can act again (knocked down, stunned, recovering), as far as can be judged. */
  readonly busyS: number;
}

/** What a player expects of any foe: how fast it comes, how far it strikes and how long its quickest blow takes. */
const RUSH_MPS = 5.5;
const STRIKE_REACH_M = 1.6;
const QUICK_BLOW_S = 0.3;
/** Out here a swing already under way is meant for somebody else, or for the air: its thrower is committed for a moment. */
const SWING_REACH_M = 2.6;
const COMMITTED_S = 0.35;

/** Seconds until this foe could land a blow here. */
export function soonestBlowS(t: Threat): number {
  if (t.incoming) return Math.min(0.2, t.busyS + 0.2);
  const walk = Math.max(0, t.distM - STRIKE_REACH_M) / RUSH_MPS;
  if (t.busyS > 0) return t.busyS + walk + QUICK_BLOW_S;
  if (t.striking) return t.distM <= SWING_REACH_M ? 0.1 : COMMITTED_S + walk + QUICK_BLOW_S;
  return walk + QUICK_BLOW_S;
}

/** The risk (0 to 1) of being hit before the ability has gone off, with the soonest of these foes. */
export function castRisk(m: MoveTiming, threats: readonly Threat[]): number {
  if (m.answersThreat || m.exposedS <= 0) return 0;
  let soonest = Number.POSITIVE_INFINITY;
  for (const t of threats) soonest = Math.min(soonest, soonestBlowS(t));
  const p = Math.min(1, Math.max(0, (m.exposedS - soonest) / Math.max(0.35, m.exposedS * 0.6)));
  return m.breakable ? p : p * 0.35;
}

/**
 * The most risk a fighter of this skill accepts (0 skill never thinks about it). An ultimate is guarded more jealously; a quick blow at arm's length is
 * worth a trade; something kept back for a long while is let go at worse odds, but never into a blow already falling.
 */
export function riskAccepted(skill: number, o: { ult: boolean; trade: boolean; waited: boolean }): number {
  if (skill <= 0) return Number.POSITIVE_INFINITY;
  return Math.min(
    1.15 - 0.75 * skill + (o.ult ? -0.1 : 0) + (o.trade ? 0.3 : 0) + (o.waited ? 0.3 : 0),
    1.2 - 0.3 * skill,
  );
}
