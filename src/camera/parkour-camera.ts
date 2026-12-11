import { smoothing } from '../animation/animator';
import type { Point } from './framing';

/**
 * Parkour camera readability (owner, 13/12/2026). Inside the Parkour mode the camera pulls back and looks ahead whenever the player is at a ledge,
 * above a gap, or in the air, so the take-off and the landing platform both stay on screen; it eases back to the normal framing everywhere else.
 *
 * The game's view is a fixed pseudo-isometric projection (`rendering/projection.ts`, about 45° azimuth and 26.6° pitch, shared by every sprite and
 * floor), so a three-quarter azimuth or extra pitch cannot be swapped in per mode without changing the approved rendering architecture. The
 * equivalent readability comes from the pull-back and the look-ahead below, which are pure framing and leave combat cameras untouched.
 */
export const PARKOUR_CAMERA = {
  /** Extra view when fully engaged: 25% more world across the short side (owner range 20–30%). */
  pullback: 0.25,
  /** The camera looks this many seconds of travel ahead of the player... */
  lookAheadS: 0.5,
  /** ...but never further than this, metres. */
  lookAheadMaxM: 3.5,
  /** Seconds the look-ahead velocity takes to follow the player's (smooths a stop and a turn). */
  lookAheadSmoothS: 0.15,
  /** Entering parkour framing settles (95%) in this many seconds (owner range 0.3–0.5 s). */
  blendInS: 0.4,
  /** Leaving it settles in this many seconds. */
  blendOutS: 0.4,
  /** On a pad, this close to an edge counts as "at a ledge" (when another pad is near across it). */
  ledgeProbeM: 2,
  /** Another pad this close to the edge you stand at makes it a gap to read. */
  gapProbeM: 4,
} as const;

/** A pad as the camera sees it: a centred box on the ground plane. */
export interface CameraPad {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly d: number;
}

export type ParkourSituation = 'none' | 'ledge' | 'gap' | 'airborne';

/** How far a point is from a pad's footprint: 0 inside. */
function padDistance(p: CameraPad, x: number, y: number): number {
  return Math.hypot(Math.max(Math.abs(x - p.x) - p.w / 2, 0), Math.max(Math.abs(y - p.y) - p.d / 2, 0));
}

/** How far inside a pad the point stands from its nearest edge (negative outside). */
function insetOf(p: CameraPad, x: number, y: number): number {
  return Math.min(p.w / 2 - Math.abs(x - p.x), p.d / 2 - Math.abs(y - p.y));
}

/** What the player is doing relative to the course: airborne, over the pit, at a ledge with another pad across it, or just walking. */
export function parkourSituation(pads: readonly CameraPad[], at: Point, airborne: boolean): ParkourSituation {
  if (airborne) return 'airborne';
  let under: CameraPad | null = null;
  for (const p of pads) if (padDistance(p, at.x, at.y) === 0) under = p;
  if (!under) return 'gap';
  if (insetOf(under, at.x, at.y) >= PARKOUR_CAMERA.ledgeProbeM) return 'none';
  const edgeM = Math.max(0, insetOf(under, at.x, at.y));
  for (const p of pads) {
    if (p === under) continue;
    if (padDistance(p, at.x, at.y) <= edgeM + PARKOUR_CAMERA.gapProbeM) return 'ledge';
  }
  return 'none';
}

/** One damped step of a 0..1 blend towards `target`: settles (95%) in `settleS` seconds, up or down. */
export function stepBlend(weight: number, target: number, dtS: number, settleS: number): number {
  return weight + (target - weight) * smoothing(3 / settleS, dtS);
}

export interface ParkourCameraAdjust {
  /** 0 = normal framing, 1 = full parkour framing. */
  readonly weight: number;
  /** Multiply the metres shown across the short side by this (1 = unchanged). */
  readonly zoomFactor: number;
  /** World offset (metres) to shift the camera's look-at by, towards where the player is heading. */
  readonly look: Point;
}

/** The parkour camera's state: the damped weight and the smoothed travel velocity. */
export class ParkourCamera {
  private weight = 0;
  private vx = 0;
  private vy = 0;

  update(pads: readonly CameraPad[], at: Point, velocity: Point, airborne: boolean, dtS: number): ParkourCameraAdjust {
    const engaged = parkourSituation(pads, at, airborne) !== 'none';
    this.weight = stepBlend(
      this.weight,
      engaged ? 1 : 0,
      dtS,
      engaged ? PARKOUR_CAMERA.blendInS : PARKOUR_CAMERA.blendOutS,
    );
    const k = smoothing(1 / PARKOUR_CAMERA.lookAheadSmoothS, dtS);
    this.vx += (velocity.x - this.vx) * k;
    this.vy += (velocity.y - this.vy) * k;
    let lx = this.vx * PARKOUR_CAMERA.lookAheadS;
    let ly = this.vy * PARKOUR_CAMERA.lookAheadS;
    const len = Math.hypot(lx, ly);
    if (len > PARKOUR_CAMERA.lookAheadMaxM) {
      lx *= PARKOUR_CAMERA.lookAheadMaxM / len;
      ly *= PARKOUR_CAMERA.lookAheadMaxM / len;
    }
    return {
      weight: this.weight,
      zoomFactor: 1 + PARKOUR_CAMERA.pullback * this.weight,
      look: { x: lx * this.weight, y: ly * this.weight },
    };
  }
}
