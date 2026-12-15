/**
 * How far a blow can throw a fighter (owner, 15/12/2026: knocked-down fighters must not fly across the map).
 *
 * One rule for every source (melee, abilities, landings, many blows summed): the speed a fighter can be knocked away at is capped, so the slide that
 * follows (`flightDecelMps2` while the shove lasts, `settleDecelMps2` after) never covers more than about `maxSlideM` metres on open floor. A fighter who is
 * already down (knocked down or getting up) takes only a small extra shove from further blows, so a combo does not carry him along the floor.
 */
export const KNOCKBACK = {
  /** The fastest a knock-back sends a fighter, m/s (about 8.7 m of slide on open floor with the deceleration below). */
  maxSpeedMps: 13,
  /** Longest slide the cap is meant to give, metres (`knockSlideM(maxSpeedMps)` is checked against it by a test). */
  maxSlideM: 9,
  /** How long a heavy knock-back keeps its gentler deceleration, seconds. */
  flightS: 0.8,
  /** Deceleration while that flight lasts, m/s². */
  flightDecelMps2: 9,
  /** Deceleration of a light knock-back or a stunned slide, and after the flight, m/s². */
  settleDecelMps2: 14,
  /** Knock-back at or above this counts as heavy (it starts the flight and smashes doors). */
  heavyMps: 6,
  /** A blow on a fighter who is already down shoves him only this fraction as hard. */
  downedScale: 0.35,
} as const;

/** The speed after a knock-back is limited to the cap, direction kept. */
export function capKnockVelocity(vx: number, vy: number): { x: number; y: number } {
  const len = Math.hypot(vx, vy);
  if (len <= KNOCKBACK.maxSpeedMps) return { x: vx, y: vy };
  const k = KNOCKBACK.maxSpeedMps / len;
  return { x: vx * k, y: vy * k };
}

/** How far a body sliding at `speedMps` travels before it stops on open floor, metres (same deceleration the scene applies). */
export function knockSlideM(speedMps: number): number {
  const flightS = Math.min(KNOCKBACK.flightS, speedMps / KNOCKBACK.flightDecelMps2);
  let dist = speedMps * flightS - 0.5 * KNOCKBACK.flightDecelMps2 * flightS * flightS;
  const left = Math.max(0, speedMps - KNOCKBACK.flightDecelMps2 * flightS);
  dist += (left * left) / (2 * KNOCKBACK.settleDecelMps2);
  return dist;
}
