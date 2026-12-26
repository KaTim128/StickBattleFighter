import type { CastShape } from './ability-poses';
import { deg, ease, limb } from './pose-track';
import { type BoneLengths, blendPose, legIk, type Pose } from './skeleton';
import { wristTo } from './wield';

/**
 * How the Spiritual Monk and his jade spirits hold themselves (owner, 26/12/2026). He fights on his feet in a tiger's crouch (`sage`), and only in his
 * ultimate sits cross-legged in the air inside his bubble with both hands lifted in mudras. The Monkey King stands on bent legs with his staff planted beside
 * him and one hand shading his eyes, and the guardian sinks behind two tower shields.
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

/** On his feet: a crouching tiger, weight on the back leg, the leading claw high and the other low before the ribs. */
export function sageIdle(timeS: number, bones: BoneLengths): Pose {
  const breath = Math.sin(timeS * TAU * 0.5);
  const drop = 0.65 - breath * 0.012;
  return {
    lean: deg(-10 - breath),
    head: deg(7),
    armFront: limb(54 + breath * 3, 58 - breath * 4),
    armBack: limb(10 - breath * 3, 94 + breath * 3),
    legFront: legIk(0.36, drop, bones.thigh, bones.shin),
    legBack: legIk(-0.3, drop, bones.thigh, bones.shin),
  };
}

/** Both fists on one shaft, pointing `towards` (0 down, 90 ahead, 180 up, past it back over the shoulder). */
const armed = <T extends Pick<Pose, 'armFront' | 'armBack'>>(
  pose: T,
  towards: number,
): T & Pick<Pose, 'wristFront' | 'wristBack'> => ({
  ...pose,
  wristFront: wristTo(pose.armFront, towards),
  wristBack: wristTo(pose.armBack, towards),
});

/**
 * The Monkey King: weight on one bent leg and the other foot light, the staff upright in his leading hand. The free hand rests at his hip, and every few
 * breaths comes up to shade his eyes while he leans out and looks about.
 */
export function monkeyKingIdle(timeS: number, bones: BoneLengths): Pose {
  const breath = Math.sin(timeS * TAU * 0.42);
  const bounce = Math.abs(Math.sin(timeS * TAU * 0.42));
  const look = ease((Math.sin(timeS * TAU * 0.13) - 0.1) / 0.35);
  const drop = 0.71 + bounce * 0.016;
  const pose = {
    lean: deg(-9 - look * 9 - breath),
    head: deg(6 + look * 5 + Math.sin(timeS * TAU * 0.5) * 5 * look),
    armFront: limb(52 + breath * 2, 62 - breath * 2),
    armBack: limb(-34 + look * 122, 84 + look * 50),
    legFront: legIk(0.33, drop - 0.02 * bounce, bones.thigh, bones.shin),
    legBack: legIk(-0.21, drop, bones.thigh, bones.shin),
  };
  return { ...pose, wristFront: wristTo(pose.armFront, 174 + breath * 2) };
}

/** On the move the staff lies back over his shoulder, or trails level behind him at a run; the free arm swings. */
export function monkeyKingArms(phase: number, run: 0 | 1): Partial<Pose> {
  const beat = Math.sin(phase * TAU);
  const armFront = run ? limb(-20 - beat * 6, 34) : limb(40 + beat * 5, 104);
  const armBack = run ? limb(-beat * 52 + 6, 82) : limb(-beat * 30, 48);
  return { armFront, armBack, wristFront: wristTo(armFront, run ? 262 + beat * 4 : 218 + beat * 5) };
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

const DEEP = { legFront: limb(52, -72), legBack: limb(-36, -46) };
const LUNGE = { legFront: limb(66, -72), legBack: limb(-52, -4) };
const WIDE = { legFront: limb(30, -20), legBack: limb(-32, -14) };

/** How he calls, and how his spirits strike with their own abilities. In the bubble his legs are folded over whatever is written here (`seated`). */
export const MONK_CASTS: Record<string, CastShape> = {
  // Palms pressed together, head bowed; then the leading hand lifts, slow and open, as if it drew something heavy up out of the ground.
  jadeMonkeyKing: {
    windup: { lean: deg(-11), head: deg(16), armFront: limb(30, 104), armBack: limb(22, 112) },
    tremble: deg(1.4),
    release: { lean: deg(6), head: deg(-9), armFront: limb(112, 26), armBack: limb(18, 104) },
    settle: 0.45,
  },
  // The hands cross over his heart and fly apart.
  jadeRepulsion: {
    windup: { lean: deg(-14), head: deg(12), armFront: limb(16, 128), armBack: limb(28, 118), ...DEEP },
    release: { lean: deg(8), head: deg(-6), armFront: limb(94, 10), armBack: limb(-58, 18), ...WIDE },
    settle: 0.45,
  },
  // The open hand drawn back beside his ribs, then the whole shoulder goes through the palm.
  jadePalm: {
    windup: { lean: deg(7), head: deg(-3), twist: -0.6, armFront: limb(-30, 128), armBack: limb(52, 74), ...DEEP },
    release: { lean: deg(-16), head: deg(10), twist: 0.6, armFront: limb(94, 3), armBack: limb(-34, 124), ...DEEP },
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
  // Sunk behind the staff with its end on the mark; then it leaves his hands for as far as it has to go.
  reachingStaff: {
    windup: armed(
      { lean: deg(12), head: deg(-4), twist: -0.8, armFront: limb(-26, 112), armBack: limb(-52, 108), ...DEEP },
      90,
    ),
    release: armed(
      { lean: deg(-26), head: deg(16), twist: 0.7, armFront: limb(90, 4), armBack: limb(62, 34), ...LUNGE },
      90,
    ),
    settle: 0.3,
  },
  // Down on his heels, then over: tucked small round the staff all the way across.
  cloudSomersault: {
    windup: armed(
      {
        lean: deg(-30),
        head: deg(20),
        armFront: limb(-14, 70),
        armBack: limb(-36, 84),
        legFront: limb(84, -128),
        legBack: limb(18, -112),
      },
      262,
    ),
    run: armed(
      {
        lean: deg(-46),
        head: deg(-20),
        armFront: limb(70, 40),
        armBack: limb(44, 66),
        legFront: limb(112, -138),
        legBack: limb(84, -132),
      },
      96,
    ),
    release: armed(
      { lean: deg(-20), head: deg(12), twist: 0.8, armFront: limb(96, 10), armBack: limb(68, 40), ...LUNGE },
      84,
    ),
    after: armed(
      { lean: deg(-20), head: deg(12), twist: 0.8, armFront: limb(96, 10), armBack: limb(68, 40), ...LUNGE },
      84,
    ),
    settle: 0.5,
  },
  // Coiled right round, then let go: the staff at full length carries him about with it.
  staffCyclone: {
    windup: armed(
      { lean: deg(6), head: deg(-2), twist: -1, armFront: limb(-6, 100), armBack: limb(-36, 112), ...DEEP },
      258,
    ),
    release: armed(
      { lean: deg(-10), head: deg(4), twist: 0.5, armFront: limb(92, 6), armBack: limb(64, 32), ...WIDE },
      92,
    ),
    settle: 0.35,
  },
  // The end planted in the floor ahead, up over the top of it, and down again behind a staff grown as thick as a pillar.
  pillarSlam: {
    windup: armed(
      {
        lean: deg(-26),
        head: deg(16),
        armFront: limb(76, 26),
        armBack: limb(52, 54),
        legFront: limb(70, -116),
        legBack: limb(-20, -84),
      },
      34,
    ),
    air: armed(
      {
        lean: deg(12),
        head: deg(-10),
        armFront: limb(152, 38),
        armBack: limb(138, 54),
        legFront: limb(98, -128),
        legBack: limb(26, -118),
      },
      232,
    ),
    release: armed(
      {
        lean: deg(-40),
        head: deg(22),
        armFront: limb(60, 8),
        armBack: limb(40, 26),
        legFront: limb(76, -96),
        legBack: limb(-34, -58),
      },
      90,
    ),
    settle: 0.4,
  },
  // Both shields drawn back to his chest, then slammed forward together.
  shieldBash: {
    windup: { lean: deg(8), head: deg(-2), armFront: limb(14, 92), armBack: limb(-8, 104), ...DEEP },
    release: { lean: deg(-26), head: deg(16), armFront: limb(84, 8), armBack: limb(74, 14), ...DEEP },
    settle: 0.5,
  },
};
