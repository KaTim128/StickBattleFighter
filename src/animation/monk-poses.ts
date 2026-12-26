import type { CastShape } from './ability-poses';
import { deg, ease, limb } from './pose-track';
import { type BoneLengths, blendPose, legIk, type Pose } from './skeleton';
import { wristTo } from './wield';

/**
 * How the Spiritual Monk and his jade spirits hold themselves (owner, 26/12/2026). He sits cross-legged in the air inside his barrier with both hands
 * lifted in mudras, and only comes down onto his feet, into a tiger's crouch, while the barrier is broken (`sage`). The knight carries a two-handed greatsword at his shoulder, and
 * the guardian sinks behind two tower shields.
 */
const TAU = Math.PI * 2;

/** Folded legs: a knee out to each side, the shins crossed in front of him. */
export const FOLDED = {
  legFront: limb(82, -158),
  legBack: limb(-82, 158),
  toes: 1.25,
} satisfies Partial<Pose>;

/** At rest: he breathes, and each hand slowly draws its own small circle, as if it held the strings of something far away. */
export function lotusIdle(timeS: number): Pose {
  const breath = Math.sin(timeS * TAU * 0.22);
  const near = timeS * TAU * 0.31;
  const far = near * 0.83 + 2.1;
  return {
    lean: deg(breath * 1.1),
    head: deg(3 + breath * 1.4),
    armFront: limb(24 + Math.sin(near) * 6, 58 + Math.cos(near) * 9),
    armBack: limb(2 + Math.sin(far) * 5, 106 + Math.cos(far) * 9),
    ...FOLDED,
  };
}

/** On the move he tips into the way he drifts and the hands trail; the legs stay folded. */
export function lotusGlide(phase: number, speed: number): Pose {
  const sway = Math.sin(phase * TAU);
  return {
    lean: deg(-6 - speed * 9 + sway * 1.2),
    head: deg(4 + speed * 4),
    armFront: limb(18 - speed * 12 + sway * 4, 60 - speed * 14),
    armBack: limb(-14 - speed * 14 + sway * 4, 92 - speed * 30),
    ...FOLDED,
  };
}

/** Carried higher: hands pressed down as he rises, opening as he sinks. */
export function lotusAir(rise: number): Pose {
  return {
    lean: deg(-2 - rise * 5),
    head: deg(4 - rise * 8),
    armFront: limb(46 - rise * 28, 52 - rise * 24),
    armBack: limb(4 - rise * 22, 74 - rise * 34),
    ...FOLDED,
  };
}

/** Brought down to his feet: a crouching tiger, weight on the back leg, the leading claw high and the other low before the ribs. */
export function sageIdle(timeS: number, bones: BoneLengths): Pose {
  const breath = Math.sin(timeS * TAU * 0.5);
  const drop = 0.7 - breath * 0.01;
  return {
    lean: deg(-10 - breath),
    head: deg(7),
    armFront: limb(54 + breath * 3, 58 - breath * 4),
    armBack: limb(10 - breath * 3, 94 + breath * 3),
    legFront: legIk(0.3, drop, bones.thigh, bones.shin),
    legBack: legIk(-0.24, drop, bones.thigh, bones.shin),
  };
}

/** Both fists on one hilt, the blade pointing `towards` (0 down, 90 ahead, 180 up, past it back over the shoulder). */
const armed = <T extends Pick<Pose, 'armFront' | 'armBack'>>(
  pose: T,
  towards: number,
): T & Pick<Pose, 'wristFront' | 'wristBack'> => ({
  ...pose,
  wristFront: wristTo(pose.armFront, towards),
  wristBack: wristTo(pose.armBack, towards),
});

/** The knight: broad and heavy on both feet, both fists at the shoulder, the blade standing up out of them. The point sinks and lifts with his breath. */
export function greatswordIdle(timeS: number, bones: BoneLengths): Pose {
  const breath = Math.sin(timeS * TAU * 0.3);
  const drop = 0.76 - breath * 0.01;
  return armed(
    {
      lean: deg(-6 - breath * 1.4),
      head: deg(4),
      armFront: limb(34 + breath * 2, 104 - breath * 2),
      armBack: limb(14, 118),
      legFront: legIk(0.33, drop, bones.thigh, bones.shin),
      legBack: legIk(-0.31, drop, bones.thigh, bones.shin),
    },
    149 + breath * 3,
  );
}

/** What the knight's arms do over any step he takes: the sword rides at the shoulder and dips as each foot lands. */
export function greatswordArms(phase: number, effort: number): Partial<Pose> {
  const beat = Math.sin(phase * TAU * 2);
  const armFront = limb(36 + beat * 2 - effort * 6, 102 + effort * 8);
  const armBack = limb(16 + beat * 2, 116);
  const towards = 152 + beat * (3 + effort * 3) + effort * 26;
  return { armFront, armBack, wristFront: wristTo(armFront, towards), wristBack: wristTo(armBack, towards) };
}

/** The guardian: as low and wide as he can go, one shield out before him and the other held back to cover the flank. */
export function bulwarkIdle(timeS: number, bones: BoneLengths): Pose {
  const breath = Math.sin(timeS * TAU * 0.36);
  const drop = 0.6 - breath * 0.01;
  return {
    lean: deg(-12 - breath),
    head: deg(9),
    armFront: limb(62 + breath * 2, 40),
    armBack: limb(-44 - breath * 2, 30),
    legFront: legIk(0.36, drop, bones.thigh, bones.shin),
    legBack: legIk(-0.36, drop, bones.thigh, bones.shin),
  };
}

export const bulwarkArms = (phase: number): Pick<Pose, 'armFront' | 'armBack'> => {
  const beat = Math.sin(phase * TAU);
  return { armFront: limb(64 + beat * 4, 38), armBack: limb(-40 + beat * 4, 32) };
};

/** The celestial as it climbs out of the formation (`k` 0..1): hunched over its hilt, then unfolding to its full height with the sword flung up. */
export function celestialRise(base: Pose, k: number): Pose {
  const hunched: Pose = armed(
    {
      ...base,
      lean: deg(-46),
      head: deg(24),
      armFront: limb(56, 30),
      armBack: limb(44, 40),
      legFront: limb(70, -110),
      legBack: limb(-20, -76),
    },
    12,
  );
  const flung: Pose = armed(
    { ...base, lean: deg(9), head: deg(-10), armFront: limb(150, 22), armBack: limb(-64, 40), twist: 0.3 },
    168,
  );
  return k < 0.62 ? blendPose(hunched, flung, ease((k - 0.12) / 0.5)) : blendPose(flung, base, ease((k - 0.72) / 0.28));
}

const DEEP = { legFront: limb(52, -72), legBack: limb(-36, -46) };
const WIDE = { legFront: limb(30, -20), legBack: limb(-32, -14) };

/** How he calls, and how his spirits strike with their own abilities. His legs are folded over whatever is written here (`seated`). */
export const MONK_CASTS: Record<string, CastShape> = {
  // Palms pressed together, head bowed; then the leading hand lifts, slow and open, as if it drew something heavy up out of the ground.
  spectralKnight: {
    windup: { lean: deg(-11), head: deg(16), armFront: limb(30, 104), armBack: limb(22, 112) },
    tremble: deg(1.4),
    release: { lean: deg(6), head: deg(-9), armFront: limb(112, 26), armBack: limb(18, 104) },
    settle: 0.45,
  },
  // The claws cross over his heart and fly apart.
  jadeRepulsion: {
    windup: { lean: deg(-14), head: deg(12), armFront: limb(16, 128), armBack: limb(28, 118), ...DEEP },
    release: { lean: deg(8), head: deg(-6), armFront: limb(94, 10), armBack: limb(-58, 18), ...WIDE },
    settle: 0.45,
  },
  // A hand held up before him: no further.
  guardianIntercept: {
    windup: { lean: deg(5), twist: -0.4, armFront: limb(-22, 124), armBack: limb(24, 100) },
    release: { lean: deg(-9), twist: 0.3, head: deg(4), armFront: limb(90, 6), armBack: limb(8, 118) },
    settle: 0.4,
  },
  // A long breath in as both hands rise, and out as they sink to his knees.
  spiritualSanctuary: {
    windup: { lean: deg(9), head: deg(-14), armFront: limb(104, 48), armBack: limb(88, 60) },
    release: { lean: deg(-5), head: deg(17), armFront: limb(40, 22), armBack: limb(24, 38) },
    settle: 0.35,
  },
  // Two fingers at his brow, then the whole arm thrown out at the mark.
  spiritCommand: {
    windup: { lean: deg(8), head: deg(-4), twist: -0.4, armFront: limb(62, 118), armBack: limb(6, 104) },
    release: { lean: deg(-17), head: deg(9), twist: 0.4, armFront: limb(98, 2), armBack: limb(-30, 118) },
    settle: 0.4,
  },
  // Both hands gather at his lap and climb, shaking, until they stand open over his head.
  celestialGuardian: {
    aim: { lean: deg(-16), head: deg(20), armFront: limb(30, 74), armBack: limb(18, 84) },
    windup: { lean: deg(-2), head: deg(2), armFront: limb(92, 52), armBack: limb(80, 62) },
    tremble: deg(3.5),
    release: { lean: deg(10), head: deg(-16), armFront: limb(156, 16), armBack: limb(144, 26) },
    settle: 0.4,
  },
  // The knight levels his blade beside his ribs and runs behind it; at the end he puts his whole back into the thrust.
  knightCharge: {
    windup: armed(
      { lean: deg(8), head: deg(-2), twist: -0.7, armFront: limb(-34, 112), armBack: limb(-50, 112), ...DEEP },
      90,
    ),
    run: armed({ lean: deg(-30), head: deg(20), twist: -0.4, armFront: limb(-14, 100), armBack: limb(-32, 104) }, 90),
    release: armed(
      { lean: deg(-30), head: deg(20), twist: 0.6, armFront: limb(88, 6), armBack: limb(64, 26), ...DEEP },
      90,
    ),
    after: armed(
      { lean: deg(-32), head: deg(20), twist: 0.7, armFront: limb(90, 4), armBack: limb(66, 24), ...DEEP },
      90,
    ),
    settle: 0.45,
  },
  // Both shields drawn back to his chest, then slammed forward together.
  shieldBash: {
    windup: { lean: deg(8), head: deg(-2), armFront: limb(14, 92), armBack: limb(-8, 104), ...DEEP },
    release: { lean: deg(-26), head: deg(16), armFront: limb(84, 8), armBack: limb(74, 14), ...DEEP },
    settle: 0.5,
  },
  // The giant's blade wound all the way round behind it, then let go level.
  celestialSweep: {
    windup: armed(
      { lean: deg(12), head: deg(-4), twist: -0.9, armFront: limb(-6, 104), armBack: limb(-34, 112), ...WIDE },
      262,
    ),
    release: armed(
      { lean: deg(-22), head: deg(12), twist: 0.9, armFront: limb(92, 8), armBack: limb(64, 34), ...DEEP },
      92,
    ),
    settle: 0.4,
  },
  // Straight up over the crown, and straight down.
  celestialCleave: {
    windup: armed({ lean: deg(18), head: deg(-16), armFront: limb(158, 34), armBack: limb(146, 46), ...WIDE }, 222),
    release: armed({ lean: deg(-34), head: deg(18), armFront: limb(58, 8), armBack: limb(44, 18), ...DEEP }, 46),
    settle: 0.4,
  },
  celestialThrust: {
    windup: armed(
      { lean: deg(12), head: deg(-4), twist: -0.8, armFront: limb(-30, 116), armBack: limb(-50, 116), ...WIDE },
      92,
    ),
    release: armed(
      { lean: deg(-34), head: deg(22), twist: 0.8, armFront: limb(90, 2), armBack: limb(68, 22), ...DEEP },
      90,
    ),
    settle: 0.4,
  },
  // Point down, hilt held high in both fists; then onto one knee with the whole blade in the ground.
  celestialJudgement: {
    windup: armed({ lean: deg(12), head: deg(-14), armFront: limb(140, 40), armBack: limb(128, 50), ...WIDE }, 12),
    tremble: deg(2.5),
    release: armed(
      {
        lean: deg(-32),
        head: deg(24),
        armFront: limb(56, 16),
        armBack: limb(42, 30),
        legFront: limb(76, -96),
        legBack: limb(-8, -84),
      },
      4,
    ),
    settle: 0.3,
    kneels: true,
  },
};
