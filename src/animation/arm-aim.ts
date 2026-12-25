import type { BoneLengths, Limb, Pose } from './skeleton';
import { solveSkeleton } from './skeleton';

/**
 * Pointing an arm at a spot. Angles in a pose hang from the torso, so where a hand ends up depends on how the body leans, kneels and turns: these work back
 * from the shoulder as it stands in that very pose, so a fist or a barrel lies on the line it is meant to. Spots are in the rig's own metres from the feet,
 * x the way he faces and y down the screen. Pure.
 */
export interface Spot {
  readonly x: number;
  readonly y: number;
}

export type ArmName = 'armFront' | 'armBack';

/** Where a shoulder stands in this pose. */
export function shoulderOf(pose: Pose, bones: BoneLengths, arm: ArmName): Spot {
  return solveSkeleton(pose, bones)[arm][0];
}

/** The limb that puts the hand on `at`, the elbow folding when it is nearer than a straight arm; past that the arm lies dead straight toward it. */
export function limbTo(pose: Pose, bones: BoneLengths, arm: ArmName, at: Spot): Limb {
  const from = shoulderOf(pose, bones, arm);
  const [u, w] = [bones.upperArm, bones.foreArm];
  const [dx, dy] = [at.x - from.x, at.y - from.y];
  const d = Math.max(Math.abs(u - w) + 1e-3, Math.hypot(dx, dy));
  const bend = d >= u + w ? 0 : Math.acos(Math.max(-1, Math.min(1, (d * d - u * u - w * w) / (2 * u * w))));
  const off = Math.atan2(w * Math.sin(bend), u + w * Math.cos(bend));
  return { root: Math.atan2(dx, dy) - pose.lean - off, bend };
}

/** The pose with one arm brought `k` (0..1) of the way to putting its hand on `at`. */
export function armTo(pose: Pose, bones: BoneLengths, arm: ArmName, at: Spot, k: number): Pose {
  if (k <= 0) return pose;
  const to = limbTo(pose, bones, arm, at);
  const was = pose[arm];
  const turn = Math.atan2(Math.sin(to.root - was.root), Math.cos(to.root - was.root));
  const e = Math.min(1, k);
  return { ...pose, [arm]: { root: was.root + turn * e, bend: was.bend + (to.bend - was.bend) * e } };
}
