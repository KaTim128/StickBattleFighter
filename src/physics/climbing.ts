/**
 * Jumping onto furniture, ledge grabs and fall damage (owner, 12/11/2026). Pure rules, no
 * renderer or physics: the scene feeds them the fighter's height and the furniture around it.
 *
 * - A fighter can land on any CLIMBABLE prop (its data says so: desks, tables, cabinets,
 *   counters, shelves) whose top it reaches in the air; it then stands on that top.
 * - A top too high to land on is GRABBED only by a real, long jump whose HEAD reaches the platform's edge, about
 *   halfway against its side (owner, 20/11/2026); the fighter then hangs and pulls up with repeated presses of Jump. A
 *   hit while climbing knocks it off. Jumping onto or between platforms never hangs: it lands.
 * - Falling never hurts (owner, 20/11/2026): a landing is only an animation, a knee bend or a firm squat.
 *
 * Owner, 13/11/2026 (traversal, falling and recovery): walking along neighbouring tops steps over a
 * small gap or a small height difference instead of dropping and hanging; every landing reacts to
 * the real drop (a knee bend, or a firm squat).
 */

/** A climbable top: its footprint (axis-aligned, metres) and height. */
export interface ClimbSurface {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  readonly topM: number;
}

export const CLIMBING = {
  /** Below this a landing is only a knee bend; from here, a firm squat that holds briefly. */
  firmDropM: 2,
  /** The firm squat holds the fighter this long at the firm height, up to `firmHoldMaxS` for a long drop. */
  firmHoldMinS: 0.1,
  firmHoldMaxS: 0.26,
  /** Walking on a top, the feet still find a neighbouring top this far out (spans a small gap). */
  gapSupportM: 0.25,
  /** ...and step onto (or down to) a neighbour no more than this much higher or lower without a jump. */
  stepHeightM: 0.4,
  /** Above the floor this high, a fighter no longer bumps into furniture lower than its feet. */
  overFurnitureM: 0.3,
} as const;

/** The highest surface whose footprint holds the point (the floor, 0, when none does). */
export function floorUnder(
  surfaces: readonly ClimbSurface[],
  x: number,
  y: number,
  belowM = Number.POSITIVE_INFINITY,
): number {
  let best = 0;
  for (const s of surfaces) {
    if (x < s.x0 || x > s.x1 || y < s.y0 || y > s.y1) continue;
    if (s.topM > best && s.topM <= belowM) best = s.topM;
  }
  return best;
}

/** Distance from a point to a footprint (0 inside). */
export function distanceTo(s: ClimbSurface, x: number, y: number): number {
  const dx = Math.max(s.x0 - x, 0, x - s.x1);
  const dy = Math.max(s.y0 - y, 0, y - s.y1);
  return Math.hypot(dx, dy);
}

/**
 * What carries a walking fighter, `heightM` up and standing on `floorM`: the highest top under the
 * feet not above them; while on furniture, also a neighbouring top within `gapSupportM` and
 * `stepHeightM` (a small gap or step, so it walks across instead of dropping into the gap).
 */
export function supportUnder(
  surfaces: readonly ClimbSurface[],
  x: number,
  y: number,
  heightM: number,
  floorM: number,
  grounded: boolean,
): number {
  const onFurniture = grounded && floorM > 0;
  let best = 0;
  for (const s of surfaces) {
    const near = distanceTo(s, x, y);
    if (near === 0) {
      if (s.topM <= heightM + 0.02 && s.topM > best) best = s.topM;
      continue;
    }
    if (!onFurniture || near > CLIMBING.gapSupportM) continue;
    if (Math.abs(s.topM - floorM) > CLIMBING.stepHeightM) continue;
    if (s.topM > best) best = s.topM;
  }
  return best;
}

/** How a fighter lands after a drop: a knee bend, or a firm squat (never a collapse, never damage). */
export type LandingKind = 'soft' | 'firm';

export function landingKind(dropM: number): LandingKind {
  return dropM >= CLIMBING.firmDropM ? 'firm' : 'soft';
}

/** Seconds a firm squat holds the fighter (0 for a knee bend): longer for a longer drop, up to the maximum. */
export function firmHoldS(dropM: number): number {
  if (landingKind(dropM) !== 'firm') return 0;
  const k = Math.min(1, (dropM - CLIMBING.firmDropM) / FIRM_RANGE_M);
  return CLIMBING.firmHoldMinS + (CLIMBING.firmHoldMaxS - CLIMBING.firmHoldMinS) * k;
}

/** The drop over which a firm squat grows from its shortest hold to its longest. */
const FIRM_RANGE_M = 0.8;

/**
 * How a landing looks (owner, 10/12/2026): a short or low hop touches down smoothly with no squat at all, the knee bend grows with the
 * drop, and moving forward carries the fighter through it (a running landing barely dips). Only a firm landing (a real drop) squats fully.
 */
export const LANDING = {
  /** A drop under this is a smooth touchdown with no squat. */
  smoothDropM: 0.45,
  /** The deepest knee bend of a soft landing (a firm one is 1). */
  softMaxDip: 0.5,
  /** Forward speed (m/s) at which a soft landing's dip is cut to `runThrough` of its depth. */
  runSpeedMps: 5,
  runThrough: 0.35,
} as const;

/** How deep the landing squat is, 0 (none) to 1 (full), from the drop and the forward speed at touchdown. */
export function landingDip(dropM: number, speedMps: number): number {
  if (landingKind(dropM) === 'firm') return 1;
  if (dropM <= LANDING.smoothDropM) return 0;
  const k = Math.min(1, (dropM - LANDING.smoothDropM) / (CLIMBING.firmDropM - LANDING.smoothDropM));
  const run = Math.min(1, speedMps / LANDING.runSpeedMps);
  return LANDING.softMaxDip * k * (1 - (1 - LANDING.runThrough) * run);
}
