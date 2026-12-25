import type { Limb, Pose } from './skeleton';
import { blendPose } from './skeleton';

/**
 * Carrying a grown weapon (Prismor's crystal swords, longsword and hammer; owner, 25/12/2026: "proper grip positioning, realistic swinging arcs"). A pose
 * says how far each hand turns its weapon up from the line of the forearm (`wristFront`, `wristBack`), so a blade can be cocked back, lead the hand
 * through the cut and trail after it instead of being an extension of the arm. Pure.
 */
const deg = (d: number): number => (d * Math.PI) / 180;

/** What a hand does with a weapon when the pose does not say. */
export const WRIST_REST_RAD = deg(62);

/** The wrist that points the weapon in this hand along `towards` degrees: 0 = down along the body, 90 = straight ahead of it, 180 = up, more = back over the shoulder. */
export const wristTo = (arm: Limb, towards: number): number => deg(towards) - arm.root - arm.bend;

const arm = (root: number, bend: number): Limb => ({ root: deg(root), bend: deg(bend) });

/** How each weapon is carried between blows. The rear hand of a two-handed weapon is put on its hilt afterwards (`secondHand`). */
const READY = {
  blades: { armFront: arm(26, 62), armBack: arm(-30, 74), points: [128, 104] },
  longsword: { armFront: arm(30, 56), armBack: arm(12, 70), points: [146, 146] },
} as const;

export type Wielded = keyof typeof READY;
export const isWielded = (kind: string | null | undefined): kind is Wielded => !!kind && kind in READY;

/** The stance or stride `base` with the arms carrying a weapon grown `form` (0..1): on guard, still moving a little with the step. */
export function wieldPose(base: Pose, kind: Wielded, form: number): Pose {
  const { armFront, armBack, points } = READY[kind];
  const held: Pose = {
    ...base,
    armFront,
    armBack,
    wristFront: wristTo(armFront, points[0]),
    wristBack: wristTo(armBack, points[1]),
  };
  const guard = blendPose(base, held, 0.8 * Math.min(1, form));
  return { ...guard, wristFront: held.wristFront!, wristBack: held.wristBack! };
}

/** Shard Blade's heavy, by how far through the blow he is (0..1): the swords run together into the hammer (1 = fully grown) and part again at the end. */
export function hammerForm(k: number): number {
  const s = (a: number, b: number): number => {
    const x = Math.min(1, Math.max(0, (k - a) / (b - a)));
    return x * x * (3 - 2 * x);
  };
  return s(0.02, 0.2) * (1 - s(0.82, 0.98));
}

/** A two-handed weapon: how far behind the leading hand the other one holds it, and how firmly (0..1); null when each hand has its own. */
export function secondHand(
  kind: string | null | undefined,
  form: number,
  hammer: number,
): { gapM: number; k: number } | null {
  if (kind === 'longsword') return { gapM: 0.24, k: Math.min(1, form * 1.6) };
  return hammer > 0.01 ? { gapM: 0.32, k: Math.min(1, hammer * 1.8) } : null;
}
