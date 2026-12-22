/**
 * X-Ray Precision (Dr. Puncture, owner 22/12/2026): one weak point glows on a side of the body at a time, and moves on every few moments. A tap attack
 * that reaches the body from that side strikes it. The order is fixed, so every screen of an online match lights the same side.
 */
const SIDES_RAD = [0.4, 2.5, 4.6, 1.4, 3.6, 5.6] as const;

/** The side of the body that is lit, `elapsedS` into the effect (floor radians). */
export function weakPointAngle(elapsedS: number, shiftS: number): number {
  return SIDES_RAD[Math.floor(Math.max(0, elapsedS) / shiftS) % SIDES_RAD.length]!;
}

/** Whether a blow coming from (`fromX`, `fromY`), measured from the target, reaches the lit side. */
export function onWeakPoint(fromX: number, fromY: number, angleRad: number, arcRad: number): boolean {
  const d = Math.hypot(fromX, fromY);
  if (d === 0) return false;
  return (fromX * Math.cos(angleRad) + fromY * Math.sin(angleRad)) / d >= Math.cos(arcRad);
}
