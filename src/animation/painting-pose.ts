import { deg, limb } from './pose-track';
import { blendPose, type Pose } from './skeleton';

/** How far above the floor the middle of the page hangs, and half the height the brush covers, metres. */
const PAGE_MID_M = 1.15;
const PAGE_HALF_M = 0.85;

/**
 * Kurojin painting (owner, 25/12/2026): the whole body works at the page. It stretches up on its toes for the high strokes, sinks into its knees for the low ones,
 * leans in to reach the far side and eases off the near one; the eyes never leave the tip. The arms are laid on the brush by the view, which knows where the tip
 * is. `x` and `up` are how far ahead of the feet and above the floor the tip is, `k` how far it is into painting at all.
 */
export function paintingPose(pose: Pose, x: number, up: number, k: number): Pose {
  const high = Math.max(-1, Math.min(1, (up - PAGE_MID_M) / PAGE_HALF_M));
  const far = Math.max(-1, Math.min(1, (x - 1.6) / 0.5));
  const low = Math.max(0, -high);
  const tall = Math.max(0, high);
  const at: Pose = {
    ...pose,
    lean: deg(-12 - 13 * far - 14 * low + 7 * tall),
    head: deg(-4 + 16 * high),
    legFront: limb(34 + 16 * low + 6 * far, -30 - 42 * low + 18 * tall),
    legBack: limb(-22 - 10 * far - 6 * low, -14 - 26 * low + 8 * tall),
    hips: 0.03 * tall - 0.05 * low,
  };
  return blendPose(pose, at, k);
}
