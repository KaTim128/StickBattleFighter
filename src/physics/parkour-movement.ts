import { type ClimbSurface, distanceTo } from './climbing';

/**
 * Parkour movement tuning (owner, 13/12/2026: "Improve Parkour Movement and Camera Readability"). Every value is a named, tunable constant
 * and applies only inside the Parkour mode, so fights keep their balance. Coyote time (0.12 s) is the shared `COYOTE_S` in `movement.ts`.
 */
export const PARKOUR_MOVEMENT = {
  /** A jump pressed this long before touching down still fires on landing. */
  jumpBufferS: 0.1,
  /** Gravity after the apex is this many times the rising gravity: a snappier, more predictable descent (the apex height is unchanged). */
  fallGravityFactor: 1.35,
  /** Horizontal air control is never below this share of ground control (the engine gives the full 1.0 today; a test guards the floor). */
  airControlMin: 0.7,
  /** Feet in the upper share of a platform's edge (its height) are vaulted up onto the top. The owner asked for 15–20%; this is the middle. */
  ledgeVaultFraction: 0.18,
  /** ...but never less than this many metres, so a low platform is still forgiving (a fast fall covers about 0.1 m in one step). */
  ledgeVaultMinM: 0.12,
  /** How close to the platform's edge (beyond the foot radius) a vault may start, metres. */
  ledgeVaultReachM: 0.3,
  /** The fighter must be moving at least this fast towards the platform for a vault, m/s. */
  ledgeVaultApproachMps: 1,
  /** The little upward push a vault gives, m/s, enough to carry the feet over the edge. */
  ledgeVaultPopMps: 2.2,
} as const;

/** One step of the jump buffer: a press while a jump is impossible is remembered for `jumpBufferS`, and fires the moment a jump becomes possible. */
export function stepJumpBuffer(
  bufferS: number,
  pressed: boolean,
  canJump: boolean,
  stepS: number,
): { bufferS: number; fire: boolean } {
  const held = pressed ? PARKOUR_MOVEMENT.jumpBufferS : Math.max(0, bufferS - stepS);
  if (held > 0 && canJump) return { bufferS: 0, fire: true };
  return { bufferS: held, fire: false };
}

/**
 * The top a falling or rising fighter should be vaulted onto: its feet are in the upper `ledgeVaultFraction` of a platform's edge, it is right
 * at that edge and moving into it. Null when no platform qualifies.
 */
export function ledgeVaultTop(
  surfaces: readonly ClimbSurface[],
  at: { x: number; y: number; heightM: number },
  velocity: { x: number; y: number },
  footRadiusM: number,
): number | null {
  const speed = Math.hypot(velocity.x, velocity.y);
  if (speed < PARKOUR_MOVEMENT.ledgeVaultApproachMps) return null;
  let best: number | null = null;
  for (const s of surfaces) {
    const windowM = Math.max(PARKOUR_MOVEMENT.ledgeVaultMinM, s.topM * PARKOUR_MOVEMENT.ledgeVaultFraction);
    if (at.heightM >= s.topM || at.heightM < s.topM - windowM) continue;
    const gap = distanceTo(s, at.x, at.y);
    if (gap === 0 || gap > footRadiusM + PARKOUR_MOVEMENT.ledgeVaultReachM) continue;
    // Towards the platform: the nearest point of its footprint lies ahead of the velocity.
    const nx = Math.min(s.x1, Math.max(s.x0, at.x)) - at.x;
    const ny = Math.min(s.y1, Math.max(s.y0, at.y)) - at.y;
    if ((nx * velocity.x + ny * velocity.y) / (gap * speed) < 0.5) continue;
    if (best === null || s.topM > best) best = s.topM;
  }
  return best;
}
