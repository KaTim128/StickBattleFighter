/**
 * Parkour's jump shadow (owner, 13/12/2026): a dark, high-contrast blob directly beneath the airborne player, drawn on the surface below the feet
 * (a platform top, or the pit floor), so the horizontal alignment of a jump can be judged. It replaces the old landing marker; no landing is predicted.
 * Units are the figure's own (the view scales them), so the radii are about a fighter's footprint.
 */
export const BLOB_SHADOW = {
  /** Half-width and half-depth of the blob when the feet are on the surface. */
  radiusX: 0.46,
  radiusY: 0.2,
  /** How fast it shrinks with height above the surface: scale = 1 / (1 + height * shrinkPerM), never below `minScale`. */
  shrinkPerM: 0.18,
  minScale: 0.6,
  /** Opacity of the core and of the soft ring around it (a strong core, so it reads on light and dark platforms alike). */
  coreAlpha: 0.78,
  ringAlpha: 0.32,
  /** The ring is this much wider than the core. */
  ringGrow: 1.35,
  /** Shown only while the feet are this far above the surface or more, so a standing player keeps the ordinary soft shadow. */
  minHeightM: 0.05,
} as const;

/** The blob's size for feet `heightM` above the surface below, or null when it should not be shown. */
export function blobShadowSize(heightM: number): { rx: number; ry: number } | null {
  if (heightM < BLOB_SHADOW.minHeightM) return null;
  const k = Math.max(BLOB_SHADOW.minScale, 1 / (1 + heightM * BLOB_SHADOW.shrinkPerM));
  return { rx: BLOB_SHADOW.radiusX * k, ry: BLOB_SHADOW.radiusY * k };
}
