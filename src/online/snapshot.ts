import type { BeastSnap } from '../abilities/beast-world';
import type { IllusionSnap } from '../abilities/illusion';
import type { Rift } from '../abilities/rift-world';
import type { ShadeView } from '../abilities/shade-world';
import type { SoulSealView } from '../abilities/soul-seal-world';
import type { WitchView } from '../abilities/witch-world';
import type { PropSnap } from '../environment/arena-props';

/**
 * Fight snapshots and the client-side smoothing that keeps online play from feeling laggy (TD-188). Pure and unit-tested; no DOM, no game engine.
 *  - The server sends ONE small snapshot per tick (20 Hz) with every fighter, and the other players' new control frames.
 *  - The opponent moves on those frames through the shared engine and is corrected smoothly toward each snapshot (TD-190).
 *  - Your own fighter is predicted locally the same frame you press a key; `easeToward` only nudges it to the server's position, never snaps (unless a
 *    knock, teleport or lag spike put it far away).
 */
export interface FighterSnap {
  /** Position on the floor, metres (3 decimals). */
  readonly x: number;
  readonly y: number;
  /** Height above the floor, metres. */
  readonly h: number;
  readonly facing: 1 | -1;
  readonly hp: number;
  readonly stamina: number;
  /** Ultimate meter (TD-192): both screens must agree whether the ultimate is ready, or one plays it and the other refuses. Absent from an older server. */
  readonly meter?: number;
  /** Seconds left of [stun, knockdown, getting up] (2 decimals): every screen holds a hit for exactly as long as the server does. Absent from an older server. */
  readonly cs?: readonly [number, number, number];
  /**
   * Knock-out finisher (owner, 10/12/2026), sent once a fighter has fallen: the character id whose finisher plays on it, or '' for the usual fade. The server alone
   * decides (who finished it, whether that fighter was still standing), so every screen shows the same finisher. Absent until the fighter falls.
   */
  readonly fin?: string;
  /** 1 when the fall he is in (or last had) ends face down; absent for on the back (and from an older server). */
  readonly fd?: 1;
  /** Nerve Lock: seconds left with the regular abilities locked; absent when free. */
  readonly nl?: number;
  /** Puncture Point: the lock holds the ultimate too. */
  readonly nu?: 1;
  /** Dead Arm: how many times longer its cooldowns now are; absent when untouched. */
  readonly da?: number;
  /** Zanei's veil over its eyes: [seconds left, seconds of black, whole length]; absent when it sees. */
  readonly vl?: readonly [number, number, number];
  /** Health left to the Spiritual Monk's bubble; absent while he is on his feet. */
  readonly wd?: number;
  /** He is moving his Monkey King: that one's [stamina, stun, knockdown, getting up]; absent while he moves the monk. */
  readonly kh?: readonly [number, number, number, number];
  /** His jade spirits standing: [which one, x, y, health, seconds left] each. Absent when there is none. */
  readonly sp?: readonly (readonly [number, number, number, number, number])[];
  /** Mimic's animal form; absent when he is not in one (or reshaping back). */
  readonly bs?: BeastSnap;
  /** Mimic's form cooldowns (`AbilityCaster.formCooldowns`); absent when none is running. */
  readonly fc?: readonly number[];
  /** Stolen Persona: [seconds of the copy left, shield health left]; absent when he is himself. */
  readonly pe?: readonly [number, number];
  /** Combat state name (idle, guarding, stunned, knockdown...), for drawing the right pose. */
  readonly state: string;
}

export interface FightSnapshot {
  /** The server tick this was taken on. */
  readonly tick: number;
  /** Simulation seconds since the fight began. */
  readonly timeS: number;
  /** In fight-seat order (p1 first): 2 fighters in a Duel, 4 in a 2 vs 2. */
  readonly fighters: readonly FighterSnap[];
  /** The last input number the server applied for each seat (the client drops its older pending inputs). */
  readonly acked: readonly number[];
  /** Illusion Surgery's illusions under way (TD-381); absent when there is none. */
  readonly ill?: readonly IllusionSnap[];
  /** Necro's Soul Tether symbols, fighters named by seat number. */
  readonly seals?: readonly SoulSealView[];
  readonly witch?: readonly WitchView[];
  /** Zanei's statue, feint, clones, tornadoes, zone and spikes, named the same way. */
  readonly shades?: readonly ShadeView[];
  /** Riftwalker's portals under way (TD-383), fighters named by fight seat; absent when there is none. */
  readonly rift?: readonly Rift[];
  /**
   * Tag Team only, in fight-seat order: which member of each side's team is in the arena, and each member's health (the bench rests and a KO is replaced by
   * the server alone, so every phone shows the same team strips).
   */
  readonly team?: { readonly active: readonly number[]; readonly hp: readonly (readonly number[])[] };
  /**
   * The furniture that changed since the last snapshot sent (and, once every `PROP_KEYFRAME_TICKS`, every piece that is not where and as it started, so a
   * phone that joined late or lost a message catches up). Only pieces that changed are listed: the arena starts identical everywhere.
   */
  readonly props?: readonly PropSnap[];
  /** Every door (by id) and every breakable wall section (by interior-wall index) that is down: sent whenever the list changes, and on each keyframe. */
  readonly broken?: { readonly doors: readonly string[]; readonly walls: readonly number[] };
}

/** Every this many ticks (2 s) the server repeats all the furniture that has changed since the start. */
export const PROP_KEYFRAME_TICKS = 40;

const round = (v: number, places: number): number => {
  const m = 10 ** places;
  return Math.round(v * m) / m;
};

export function roundSnap(f: FighterSnap): FighterSnap {
  return {
    ...f,
    x: round(f.x, 3),
    y: round(f.y, 3),
    h: round(f.h, 3),
    hp: round(f.hp, 1),
    stamina: round(f.stamina, 1),
    ...(f.meter === undefined ? {} : { meter: round(f.meter, 1) }),
    ...(f.cs === undefined ? {} : { cs: [round(f.cs[0], 2), round(f.cs[1], 2), round(f.cs[2], 2)] as const }),
  };
}

/**
 * The newest snapshot (TD-190: the opponent now moves on its relayed controls through the shared engine, so the client needs only the newest server state
 * to correct against, not a history to interpolate).
 */
export class SnapshotBuffer {
  private newest: FightSnapshot | null = null;

  /** Keep `s` if it is newer than what we have; a late or duplicate snapshot is ignored. */
  push(s: FightSnapshot): void {
    if (this.newest && s.tick <= this.newest.tick) return;
    this.newest = s;
  }

  get latest(): FightSnapshot | null {
    return this.newest;
  }
}

/** A prediction error larger than this is a real displacement (knockback, teleport, a long stall): follow it at once. */
export const SNAP_DISTANCE_M = 2.5;
/** How fast the local fighter eases toward the server's (per second); about 90 % of an error is gone in 0.25 s. */
const EASE_RATE = 9;
/**
 * The server's copy of you is always one network trip behind where you are (you predict, it confirms), so a gap this small is NOT an error and is left alone:
 * pulling you back to it would feel like rubber. Only the part of a gap beyond this is eased away.
 */
export const LAG_DEADZONE_M = 0.7;

/**
 * Where to draw your own fighter: the locally predicted position, nudged toward the server's. Small gaps are ignored, larger ones are removed smoothly (never a
 * jolt); a big one (knockback, teleport) is taken at once.
 */
export function easeToward(
  predicted: { readonly x: number; readonly y: number },
  server: { readonly x: number; readonly y: number },
  dtS: number,
  deadzoneM = 0,
  snapM = SNAP_DISTANCE_M,
): { x: number; y: number } {
  const dx = server.x - predicted.x;
  const dy = server.y - predicted.y;
  const dist = Math.hypot(dx, dy);
  if (dist > Math.max(snapM, deadzoneM + 1.2)) return { x: server.x, y: server.y };
  if (dist <= deadzoneM) return { x: predicted.x, y: predicted.y };
  const k = (1 - Math.exp(-EASE_RATE * Math.max(0, dtS))) * ((dist - deadzoneM) / dist);
  return { x: predicted.x + dx * k, y: predicted.y + dy * k };
}

/** The dead zone for a measured round trip: how far your fighter runs while the server's copy catches up, plus a little slack. Never below the old fixed one. */
export function lagDeadzoneM(rttS: number): number {
  const RUN_MPS = 6;
  return Math.min(2.4, Math.max(LAG_DEADZONE_M, 0.4 + rttS * RUN_MPS));
}
