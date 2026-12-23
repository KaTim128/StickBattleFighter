import { armIk, type BoneLengths, blendPose, type Limb, type Pose } from './skeleton';

/**
 * Riftwalker's own defence, reactions, falls and match-end poses (TD-383): a dimensional martial artist, compact and balanced. His stances and gaits are
 * in greybox-motion.ts and his strikes in clips.ts; the scene swaps these in for the shared reaction poses for his movement style only.
 */
const deg = (d: number): number => (d * Math.PI) / 180;
const limb = (root: number, bend: number): Limb => ({ root: deg(root), bend: deg(bend) });
const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
const ease = (x: number): number => {
  const c = clamp01(x);
  return c * c * (3 - 2 * c);
};

/** Defence: elbows in, the lead forearm turned upright like a door being shut, the rear palm by the jaw, knees soft. */
export function riftBlockPose(base: Pose): Pose {
  return {
    ...base,
    lean: deg(3),
    head: deg(6),
    armFront: limb(46, 116),
    armBack: limb(18, 138),
    legFront: limb(36, -52),
    legBack: limb(-30, -34),
  };
}

/** Hit: he rides it, turning the shoulders away with the rear hand reaching back to keep his balance. */
export function riftFlinchPose(base: Pose): Pose {
  return { ...base, lean: deg(20), head: deg(-14), armFront: limb(58, 72), armBack: limb(-84, 26) };
}

/**
 * His dodges, by where the step goes against where he faces (`forward` 1 ahead, -1 behind, near 0 to the side): a long low lunge, a gliding back-step
 * with both palms out, or a twisting sidestep that takes the body off the line.
 */
export function riftDodgePose(base: Pose, forward: number): Pose {
  if (forward > 0.5)
    return {
      ...base,
      lean: deg(-38),
      head: deg(24),
      armFront: limb(104, 16),
      armBack: limb(-88, 8),
      legFront: limb(68, -76),
      legBack: limb(-52, -10),
    };
  if (forward < -0.5)
    return {
      ...base,
      lean: deg(18),
      head: deg(-10),
      armFront: limb(94, 14),
      armBack: limb(46, 62),
      legFront: limb(54, -20),
      legBack: limb(-18, -88),
    };
  return {
    ...base,
    lean: deg(-6),
    head: deg(4),
    armFront: limb(-34, 96),
    armBack: limb(108, 58),
    legFront: limb(12, -92),
    legBack: limb(-40, -18),
  };
}

/** Falling: upright and composed, one palm toward the floor, one knee drawn. */
export function riftFallPose(base: Pose): Pose {
  return {
    ...base,
    lean: deg(-4),
    head: deg(12),
    armFront: limb(70, 16),
    armBack: limb(-112, -18),
    legFront: limb(58, -92),
    legBack: limb(-8, -30),
  };
}

/** Landing: low on one bent leg with the other out to the side and a hand near the floor. */
export function riftLandPose(base: Pose): Pose {
  return {
    ...base,
    lean: deg(-30),
    head: deg(22),
    armFront: limb(48, 8),
    armBack: limb(-78, 12),
    legFront: limb(76, -122),
    legBack: limb(-48, -36),
  };
}

/** Knocked off his feet: while in the air one arm sweeps round to brace; on the floor one knee stays up. `downS` seconds since the blow. */
export function riftDownPose(pose: Pose, downS: number, face: 'up' | 'down'): Pose {
  const air = downS < 0.45 ? Math.sin((downS / 0.45) * Math.PI) : 0;
  const lying = ease((downS - 0.45) / 0.3);
  let out = blendPose(pose, { ...pose, armFront: limb(150, 24), legFront: limb(84, -96) }, air);
  if (face === 'up') out = blendPose(out, { ...out, legFront: limb(58, -110), armFront: limb(34, 66) }, lying);
  return out;
}

/** Rising (progress 0..1): a hand planted, legs sweeping under him, up into a low crouch before the stance. */
export function riftRisePose(pose: Pose, progress: number): Pose {
  const sweep = Math.sin(clamp01(progress / 0.7) * Math.PI);
  return blendPose(pose, { ...pose, armBack: limb(-66, 4), legFront: limb(104, -20), legBack: limb(-20, -112) }, sweep);
}

/** Defeat: before he goes down he drops to one knee, reaching for a door that does not open. `0..1` of the way into the kneel. */
export function riftDefeatPose(pose: Pose, amount: number): Pose {
  return blendPose(
    pose,
    {
      ...pose,
      lean: deg(-24),
      head: deg(30),
      armFront: limb(96, 10),
      armBack: limb(6, 22),
      legFront: limb(82, -100),
      legBack: limb(0, -112),
    },
    ease(amount),
  );
}

/** Seconds a knocked-out Riftwalker spends on one knee before he falls. */
export const RIFT_KNEEL_S = 0.55;

/**
 * Victory: he draws a small door open beside him with one hand, then stands easy, side on, arms folding. `atS` seconds since the match was won.
 */
export function riftVictoryPose(base: Pose, bones: BoneLengths, atS: number): Pose {
  const circle = atS * Math.PI * 2.4;
  const reach: Pose = {
    ...base,
    lean: deg(2),
    head: deg(-4),
    armFront: armIk(0.62 + Math.cos(circle) * 0.14, -0.06 + Math.sin(circle) * 0.14, bones.upperArm, bones.foreArm),
    armBack: limb(-34, 18),
    legFront: limb(18, -10),
    legBack: limb(-20, -8),
  };
  const folded: Pose = {
    ...reach,
    lean: deg(4 + Math.sin(atS * 2) * 1.2),
    head: deg(-6),
    armFront: limb(30, 118),
    armBack: limb(22, 124),
  };
  return blendPose(blendPose(base, reach, ease(atS / 0.35)), folded, ease((atS - 1.3) / 0.5));
}
