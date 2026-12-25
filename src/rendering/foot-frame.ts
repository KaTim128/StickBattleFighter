import type { Point } from '../animation/skeleton';

/** A shin more upright than this (radians from vertical) keeps the foot flat on the floor; past it the foot turns with the shin. */
export const FOOT_FLAT_RAD = 0.6;

/** How far a loose foot droops from square to its shin. */
const FOOT_HANG_RAD = 0.7;

/**
 * The frame a boot or foot is drawn in (owner, 20/12/2026: running feet turned into long rectangles). The foot used to be laid out along the screen's x axis while its
 * top and sole were offset along the shin, so a shin swung back to the horizontal squashed the whole boot into a flat bar and flipped the toe backwards. Now the foot is
 * built in a frame that turns with the shin once it leans beyond `FOOT_FLAT_RAD`: `down` runs from ankle toward the sole, `fwd` from heel toward toe, so the boot keeps its
 * shape in every stride, jump and kick. An upright shin gives exactly the old flat foot.
 * @param ux unit shin direction (knee to ankle), x
 * @param uy unit shin direction, y
 * @param hang 0 = standing on it, 1 = hanging loose in the air with the toe down
 */
export function footFrame(ankle: Point, ux: number, uy: number, hang = 0): (fwd: number, down: number) => Point {
  const theta = Math.atan2(ux, uy);
  const flat = Math.sign(theta) * Math.max(0, Math.abs(theta) - FOOT_FLAT_RAD);
  const t = flat + (theta - FOOT_HANG_RAD - flat) * hang;
  const dx = Math.sin(t);
  const dy = Math.cos(t);
  const fx = dy;
  const fy = -dx;
  return (a, b) => ({ x: ankle.x + fx * a + dx * b, y: ankle.y + fy * a + dy * b });
}
