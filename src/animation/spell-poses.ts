import { deg, ease, limb, sampleTrack, type Track } from './pose-track';
import type { Pose } from './skeleton';

/**
 * Casts played as whole sequences of key poses: the Sorcerer's, and the ink monster's.
 *
 * The Sorcerer's (owner, 24/12/2026: a different body and hands for every spell, and never standing still while shots leave him). Each is its own
 * sequence of key poses through the wind-up and the release; a volley's release has one gesture for every shot, at the moment that shot leaves.
 */
const PLANTED: Partial<Pose> = { legFront: limb(36, -40), legBack: limb(-34, -24) };
const DEEP: Partial<Pose> = { legFront: limb(46, -58), legBack: limb(-40, -36) };
const LIGHT: Partial<Pose> = { legFront: limb(18, -22), legBack: limb(-14, -18) };
const LUNGE: Partial<Pose> = { legFront: limb(46, -42), legBack: limb(-44, -10) };

/** Shares of the release at which each shot leaves: `count` shots, this share of it apart. */
const shots = (count: number, gap: number): number[] => Array.from({ length: count }, (_, i) => i * gap);

/** Triple Orb: near hand, far hand, then both together (0.3 s apart in a 0.7 s release). */
const TRIAD_AT = shots(3, 0.3 / 0.7);
const TRIAD_NEAR: Partial<Pose> = {
  ...PLANTED,
  lean: deg(-14),
  head: deg(8),
  armFront: limb(94, 6),
  armBack: limb(140, 56),
};
const TRIAD_FAR: Partial<Pose> = {
  ...PLANTED,
  lean: deg(-8),
  head: deg(4),
  armFront: limb(58, 96),
  armBack: limb(98, 8),
};
const TRIAD_BOTH: Partial<Pose> = {
  ...LUNGE,
  lean: deg(-22),
  head: deg(14),
  armFront: limb(100, 6),
  armBack: limb(84, 10),
};

/** The ink monster squatting on its haunches, and braced wide against its own breath. */
const HAUNCHES: Partial<Pose> = { legFront: limb(58, -100), legBack: limb(-24, -88), hips: -0.12 };
const BRACED: Partial<Pose> = { legFront: limb(60, -72), legBack: limb(-54, -12), hips: -0.08 };
const SMASH: Partial<Pose> = { ...BRACED, lean: deg(-66), head: deg(36), armFront: limb(40, 4), armBack: limb(30, 8) };
const HEAVED: Partial<Pose> = {
  lean: deg(24),
  head: deg(-24),
  armFront: limb(176, 18),
  armBack: limb(-170, 24),
  legFront: limb(16, -10),
  legBack: limb(-14, -8),
  hips: 0.05,
};
const FILLED: Partial<Pose> = {
  ...HAUNCHES,
  lean: deg(30),
  head: deg(-30),
  armFront: limb(-64, 50),
  armBack: limb(-96, 40),
};
const POURING: Partial<Pose> = {
  ...BRACED,
  lean: deg(-40),
  head: deg(22),
  armFront: limb(-46, 34),
  armBack: limb(-84, 26),
};

const CASTS: Record<string, { windup: Track; release: Track }> = {
  // The ink monster's Ground Slam: it gathers itself low, heaves both fists up to its full height, and brings all of it down; then it drags itself up off them.
  monsterSlam: {
    windup: [
      [0, null],
      [0.3, { ...HAUNCHES, lean: deg(-34), head: deg(18), armFront: limb(8, 30), armBack: limb(-34, 30) }],
      [0.72, HEAVED],
      [1, { ...HEAVED, lean: deg(30), head: deg(-28) }],
    ],
    release: [
      [0, { ...HEAVED, lean: deg(30), head: deg(-28) }],
      [0.1, SMASH],
      [0.45, { ...SMASH, lean: deg(-60), head: deg(28) }],
      [0.75, { ...HAUNCHES, lean: deg(-38), head: deg(10), armFront: limb(24, 34), armBack: limb(-20, 34) }],
      [1, null],
    ],
  },
  // Ink Breath: the claws sweep out and back as its chest fills, then the neck is thrown forward and it braces against the stream, claws dug in behind it.
  monsterBreath: {
    windup: [
      [0, null],
      [0.35, { ...HAUNCHES, lean: deg(-30), head: deg(16), armFront: limb(56, 60), armBack: limb(30, 70) }],
      [0.85, FILLED],
      [1, { ...FILLED, lean: deg(35), head: deg(-34) }],
    ],
    release: [
      [0, { ...FILLED, lean: deg(35), head: deg(-34) }],
      [0.14, POURING],
      [0.75, { ...POURING, lean: deg(-35), armFront: limb(-38, 40) }],
      [1, null],
    ],
  },
  // Arcane Bolt: the hand scoops the power up from the hip, is drawn back past the ear, and snaps out flat from the shoulder.
  arcaneBolt: {
    windup: [
      [0, null],
      [0.4, { ...PLANTED, lean: deg(-6), head: deg(10), armFront: limb(18, 40), armBack: limb(50, 40) }],
      [0.85, { ...PLANTED, lean: deg(11), head: deg(-2), armFront: limb(58, 128), armBack: limb(84, 14) }],
      [1, { ...PLANTED, lean: deg(12), head: deg(-3), armFront: limb(52, 136), armBack: limb(88, 10) }],
    ],
    release: [
      [0, { ...PLANTED, lean: deg(12), head: deg(-3), armFront: limb(52, 136), armBack: limb(88, 10) }],
      [0.14, { ...LUNGE, lean: deg(-20), head: deg(12), armFront: limb(98, 2), armBack: limb(-46, 30) }],
      [0.5, { ...LUNGE, lean: deg(-17), head: deg(10), armFront: limb(104, 8), armBack: limb(-38, 34) }],
      [1, null],
    ],
  },
  // Triple Orb: the hands lift the three orbs between them and roll over each other, then throw near, far and both.
  tripleOrb: {
    windup: [
      [0, null],
      [0.35, { ...LIGHT, lean: deg(-4), head: deg(8), armFront: limb(50, 60), armBack: limb(74, 70) }],
      [0.7, { ...LIGHT, lean: deg(4), head: deg(-4), armFront: limb(104, 66), armBack: limb(70, 84) }],
      [1, { ...PLANTED, lean: deg(8), head: deg(-4), armFront: limb(84, 96), armBack: limb(116, 60) }],
    ],
    release: [
      [0, { ...PLANTED, lean: deg(8), head: deg(-4), armFront: limb(84, 96), armBack: limb(116, 60) }],
      [TRIAD_AT[0]! + 0.09, TRIAD_NEAR],
      [TRIAD_AT[1]! - 0.1, { ...TRIAD_NEAR, lean: deg(2), armBack: limb(104, 96) }],
      [TRIAD_AT[1]! + 0.07, TRIAD_FAR],
      [TRIAD_AT[2]! - 0.1, { ...PLANTED, lean: deg(6), head: deg(0), armFront: limb(70, 104), armBack: limb(80, 98) }],
      [TRIAD_AT[2]! + 0.05, TRIAD_BOTH],
      [1, null],
    ],
  },
  // Charged Cataclysm: the hands close round the sphere at the hip and are forced apart as it grows; the whole body heaves it away.
  chargedCataclysm: {
    windup: [
      [0, null],
      [0.18, { ...PLANTED, lean: deg(-8), head: deg(14), armFront: limb(92, 20), armBack: limb(-60, 30) }],
      [0.4, { ...DEEP, lean: deg(4), head: deg(12), armFront: limb(48, 78), armBack: limb(28, 104) }],
      [1, { ...DEEP, lean: deg(13), head: deg(4), armFront: limb(56, 52), armBack: limb(6, 78) }],
    ],
    release: [
      [0, { ...DEEP, lean: deg(13), head: deg(4), armFront: limb(56, 52), armBack: limb(6, 78) }],
      [0.16, { ...LUNGE, lean: deg(-30), head: deg(18), armFront: limb(100, 4), armBack: limb(88, 6) }],
      [0.6, { ...LUNGE, lean: deg(-26), head: deg(16), armFront: limb(92, 10), armBack: limb(78, 16) }],
      [1, null],
    ],
  },
  // Mystic Barrage: one hand goes up and stirs the stars into a ring, the other folds behind his back; then a flick of the wrist for each.
  mysticBarrage: {
    windup: [
      [0, null],
      [0.35, { ...LIGHT, lean: deg(-2), head: deg(2), armFront: limb(112, 40), armBack: limb(-44, 96) }],
      [0.7, { ...LIGHT, lean: deg(5), head: deg(-8), armFront: limb(166, -14), armBack: limb(-46, 100) }],
      [1, { ...LIGHT, lean: deg(6), head: deg(-8), armFront: limb(150, 30), armBack: limb(-46, 100) }],
    ],
    release: [[0, null]],
  },
  // Arcane Rift: the near hand draws the whole circle on the air while the far one holds its middle; then both brace behind it.
  arcaneRift: {
    windup: [
      [0, null],
      [0.2, { ...PLANTED, lean: deg(-4), head: deg(8), armFront: limb(40, 20), armBack: limb(72, 30) }],
      [0.45, { ...PLANTED, lean: deg(-10), head: deg(6), armFront: limb(94, 0), armBack: limb(76, 34) }],
      [0.7, { ...PLANTED, lean: deg(3), head: deg(-4), armFront: limb(142, 6), armBack: limb(80, 36) }],
      [1, { ...DEEP, lean: deg(6), head: deg(2), armFront: limb(104, 72), armBack: limb(70, 80) }],
    ],
    release: [
      [0, { ...DEEP, lean: deg(6), head: deg(2), armFront: limb(104, 72), armBack: limb(70, 80) }],
      [0.2, { ...LUNGE, lean: deg(-16), head: deg(10), armFront: limb(104, 10), armBack: limb(72, 16) }],
      [0.75, { ...LUNGE, lean: deg(-14), head: deg(10), armFront: limb(100, 14), armBack: limb(74, 20) }],
      [1, null],
    ],
  },
  // Celestial Annihilation: arms opened to the sky while it forms, then dragged down with it and pressed together, then thrown from the chest.
  celestialAnnihilation: {
    windup: [
      [0, null],
      [0.16, { ...LIGHT, lean: deg(-10), head: deg(12), armFront: limb(30, 20), armBack: limb(-30, 20) }],
      [0.36, { lean: deg(13), head: deg(-26), armFront: limb(158, 10), armBack: limb(-160, 10), ...LIGHT }],
      [0.55, { lean: deg(15), head: deg(-28), armFront: limb(168, 12), armBack: limb(-170, 12), ...LIGHT }],
      [0.86, { lean: deg(-4), head: deg(6), armFront: limb(82, 74), armBack: limb(60, 96), ...LIGHT }],
      [1, { lean: deg(7), head: deg(2), armFront: limb(60, 104), armBack: limb(44, 118), ...LIGHT }],
    ],
    release: [
      [0, { lean: deg(7), head: deg(2), armFront: limb(60, 104), armBack: limb(44, 118), ...LIGHT }],
      [0.13, { ...LUNGE, lean: deg(-30), head: deg(16), armFront: limb(98, 2), armBack: limb(84, 4) }],
      [0.5, { ...LUNGE, lean: deg(-26), head: deg(14), armFront: limb(94, 6), armBack: limb(80, 8) }],
      [1, null],
    ],
  },
};

/** The barrage: eight flicks 0.12 s apart in a 1 s release, high and low in turn, the body rocking with them. */
const FLICK_GAP = 0.12;
const FLICKS = 8;

function barrageRelease(base: Pose, k: number): Pose {
  const n = Math.min(FLICKS - 1, Math.floor(k / FLICK_GAP));
  const u = Math.min(1, (k - n * FLICK_GAP) / FLICK_GAP);
  const high = n % 2 === 0;
  // Out fast, back slowly, ready for the next.
  const out = u < 0.3 ? ease(u / 0.3) : 1 - ease((u - 0.3) / 0.7);
  const flick: Pose = {
    ...base,
    ...LIGHT,
    lean: deg(3 - 11 * out),
    head: deg(-2 + 8 * out),
    armFront: limb(high ? 142 - 34 * out : 118 - 36 * out, (high ? 58 : 66) * (1 - out) + 2),
    armBack: limb(-46 + 6 * out, 100),
  };
  const end = FLICK_GAP * FLICKS;
  return k < end
    ? flick
    : sampleTrack(
        base,
        [
          [0, flick],
          [1, null],
        ],
        (k - end) / (1 - end),
      );
}

export function isSpellCast(abilityId: string): boolean {
  return abilityId in CASTS;
}

/** The body through one of these casts, or null when the ability has no sequence. */
export function spellCastPose(
  base: Pose,
  abilityId: string,
  phase: 'windup' | 'recovery',
  progress: number,
): Pose | null {
  const cast = CASTS[abilityId];
  if (!cast) return null;
  if (phase === 'recovery' && abilityId === 'mysticBarrage') return barrageRelease(base, progress);
  const pose = sampleTrack(base, phase === 'windup' ? cast.windup : cast.release, progress);
  if (abilityId !== 'chargedCataclysm' || phase !== 'windup') return pose;
  // Holding it is an effort: the arms and the back shake more as it grows.
  const shake = Math.sin(progress * 95) * 0.035 * progress * progress;
  return {
    ...pose,
    lean: pose.lean + shake * 0.6,
    armFront: { ...pose.armFront, root: pose.armFront.root + shake },
    armBack: { ...pose.armBack, root: pose.armBack.root - shake },
  };
}
