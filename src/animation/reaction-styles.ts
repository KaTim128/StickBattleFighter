import type { IdleStyle } from './greybox-motion';
import { deg, ease, limb, mix } from './pose-track';
import { blockPose, type DownFrame, getUpFrame } from './reaction-poses';
import type { Pose } from './skeleton';

/**
 * How each fighter defends, is hurt and gets up, by movement style (TD-427). Pictures only: every timing still comes from the combat rules, and a
 * style without an entry uses the shared poses in `reaction-poses.ts`.
 */
export type Rise = 'crouch' | 'spring' | 'heave' | 'float';

interface Manner {
  /** The guard held while blocking. */
  readonly guard?: Partial<Pose>;
  /** How far a blow throws the body: 1 for an ordinary build, less for the heavy ones. */
  readonly give?: number;
  readonly rise?: Rise;
  /** The quick back-step. */
  readonly dodge?: Partial<Pose>;
}

/** Back on the heels with the chest drawn away: the light, upright fighters. */
const GLIDE: Partial<Pose> = {
  lean: deg(20),
  head: deg(-6),
  armFront: limb(58, 26),
  armBack: limb(-48, 22),
  legFront: limb(30, -12),
  legBack: limb(14, -40),
};
/** A low, wide hop back. */
const HOP: Partial<Pose> = {
  lean: deg(-12),
  head: deg(8),
  armFront: limb(74, 96),
  armBack: limb(-36, 70),
  legFront: limb(64, -96),
  legBack: limb(-28, -58),
};
/** The heavy ones lean out of the way behind a shoulder and hardly lift their feet. */
const SHOULDER: Partial<Pose> = {
  lean: deg(12),
  head: deg(16),
  armFront: limb(48, 126),
  armBack: limb(10, 70),
  legFront: limb(30, -26),
  legBack: limb(-26, -40),
};

const MANNERS: Partial<Record<IdleStyle, Manner>> = {
  // Forearms crossed like a gate.
  heavyweight: {
    guard: { lean: deg(-8), head: deg(18), armFront: limb(74, 88), armBack: limb(88, 104) },
    give: 0.55,
    rise: 'heave',
    dodge: SHOULDER,
  },
  // Chin tucked right behind both fists.
  bruiser: {
    guard: { lean: deg(-16), head: deg(26), armFront: limb(50, 140), armBack: limb(38, 148) },
    give: 0.6,
    rise: 'heave',
    dodge: SHOULDER,
  },
  fourarm: {
    guard: {
      lean: deg(-6),
      head: deg(18),
      armFront: limb(84, 104),
      armBack: limb(70, 118),
      armFront2: limb(44, 96),
      armBack2: limb(30, 110),
    },
    give: 0.6,
    rise: 'heave',
    dodge: SHOULDER,
  },
  // Too far gone to guard well: the arms only come up halfway.
  rotting: {
    guard: { lean: deg(-18), head: deg(20), armFront: limb(56, 74), armBack: limb(28, 60) },
    give: 0.7,
    rise: 'heave',
    dodge: SHOULDER,
  },
  mechanic: {
    guard: { lean: deg(-10), head: deg(20), armFront: limb(92, 84), armBack: limb(52, 128) },
    give: 0.8,
    rise: 'heave',
  },
  // An open palm pushed out to hold the blow off.
  mage: {
    guard: { lean: deg(8), head: deg(6), armFront: limb(92, 12), armBack: limb(34, 104) },
    rise: 'float',
    dodge: GLIDE,
  },
  sorcerer: {
    guard: { lean: deg(6), head: deg(4), armFront: limb(96, 8), armBack: limb(82, 26) },
    rise: 'float',
    dodge: GLIDE,
  },
  // Banded gauntlets crossed before the hood.
  binder: {
    guard: { lean: deg(-6), head: deg(16), armFront: limb(74, 116), armBack: limb(60, 124) },
    give: 0.7,
    rise: 'heave',
    dodge: SHOULDER,
  },
  // Seated: both palms set against the barrier from inside.
  lotus: {
    guard: { lean: deg(-6), head: deg(10), armFront: limb(98, 6), armBack: limb(84, 18) },
    rise: 'float',
    dodge: { lean: deg(17), head: deg(-4), armFront: limb(70, 20), armBack: limb(-60, -24) },
  },
  // The greatsword raised across the body, flat to the blow.
  greatsword: {
    guard: {
      lean: deg(-4),
      head: deg(10),
      armFront: limb(96, 40),
      armBack: limb(70, 70),
      wristFront: deg(60),
      wristBack: deg(60),
    },
    give: 0.4,
    rise: 'heave',
  },
  // The staff whirled in one hand before him like a wheel, the other palm behind it.
  monkeyking: {
    guard: {
      lean: deg(-10),
      head: deg(10),
      armFront: limb(88, 16),
      armBack: limb(46, 92),
      wristFront: 0,
      wristBack: 0,
    },
    give: 0.5,
    rise: 'spring',
    dodge: SHOULDER,
  },
  // Both shields brought together before him.
  bulwark: {
    guard: { lean: deg(-14), head: deg(16), armFront: limb(72, 30), armBack: limb(58, 34) },
    give: 0.35,
    rise: 'heave',
  },
  psychic: {
    guard: { lean: deg(12), head: deg(2), armFront: limb(104, 14), armBack: limb(88, 20) },
    rise: 'float',
    dodge: GLIDE,
  },
  aerial: {
    guard: { lean: deg(8), head: deg(10), armFront: limb(70, 106), armBack: limb(92, 88) },
    rise: 'float',
    dodge: GLIDE,
  },
  // The cape arm swept across the face.
  vampire: {
    guard: { lean: deg(4), head: deg(16), armFront: limb(98, 104), armBack: limb(-24, 40) },
    rise: 'float',
    dodge: GLIDE,
  },
  temporal: { guard: { lean: deg(6), head: deg(4), armFront: limb(98, 24), armBack: limb(14, 92) }, dodge: GLIDE },
  magician: { guard: { lean: deg(14), head: deg(2), armFront: limb(76, 60), armBack: limb(-34, 96) }, dodge: GLIDE },
  crystal: { guard: { lean: deg(-4), head: deg(16), armFront: limb(82, 96), armBack: limb(74, 84) }, give: 0.8 },
  // Traditional guards: the rising block, the low elbow frame, the long crossed wrists.
  kungfu: {
    guard: { lean: deg(-4), head: deg(8), armFront: limb(108, 62), armBack: limb(34, 106) },
    rise: 'spring',
    dodge: HOP,
  },
  silat: {
    guard: { lean: deg(-18), head: deg(16), armFront: limb(78, 74), armBack: limb(24, 122), legFront: limb(52, -62) },
    rise: 'spring',
    dodge: HOP,
  },
  karate: {
    guard: { lean: deg(-4), head: deg(10), armFront: limb(94, 78), armBack: limb(8, 118) },
    rise: 'spring',
    dodge: HOP,
  },
  storm: {
    guard: { lean: deg(-8), head: deg(14), armFront: limb(86, 90), armBack: limb(40, 124) },
    rise: 'spring',
    dodge: HOP,
  },
  sonic: { guard: { lean: deg(-6), head: deg(16), armFront: limb(66, 126), armBack: limb(70, 116) }, dodge: HOP },
  stalker: {
    guard: { lean: deg(-32), head: deg(24), armFront: limb(86, 112), armBack: limb(18, 116) },
    rise: 'spring',
  },
  gunslinger: {
    guard: { lean: deg(12), head: deg(12), armFront: limb(64, 122), armBack: limb(-26, 72) },
    dodge: HOP,
  },
  // Pompoms up and a knee drawn in behind them.
  cheer: {
    guard: { lean: deg(6), head: deg(16), armFront: limb(74, 112), armBack: limb(62, 122), legFront: limb(72, -104) },
    rise: 'spring',
    dodge: HOP,
  },
  // Bound forearms crossed low before the face, folded right down behind them.
  shade: {
    guard: {
      lean: deg(-26),
      head: deg(20),
      armFront: limb(78, 108),
      armBack: limb(62, 122),
      legFront: limb(74, -100),
      legBack: limb(-30, -62),
    },
    rise: 'spring',
    dodge: HOP,
  },
  tide: { guard: { lean: deg(2), head: deg(6), armFront: limb(100, 58), armBack: limb(48, 42) }, dodge: GLIDE },
  pyro: { guard: { lean: deg(-10), head: deg(22), armFront: limb(84, 112), armBack: limb(56, 130) } },
  hunter: {
    guard: { lean: deg(-16), head: deg(16), armFront: limb(70, 92), armBack: limb(36, 108), legFront: limb(48, -58) },
    give: 0.8,
  },
  acupuncture: { guard: { lean: deg(10), head: deg(4), armFront: limb(88, 66), armBack: limb(-18, 98) } },
};

const DAZED: Partial<Pose> = {
  lean: deg(-16),
  head: deg(24),
  armFront: limb(22, 34),
  armBack: limb(-6, 40),
  legFront: limb(34, -52),
  legBack: limb(-12, -44),
};
/** Where a blow throws the body: the head snapped back, or folded over the stomach. */
const STRUCK: readonly Partial<Pose>[] = [
  {
    lean: deg(22),
    head: deg(-30),
    armFront: limb(48, 40),
    armBack: limb(-44, 46),
    legFront: limb(30, -20),
    legBack: limb(-22, -34),
  },
  {
    lean: deg(-38),
    head: deg(30),
    armFront: limb(24, 98),
    armBack: limb(10, 108),
    legFront: limb(36, -58),
    legBack: limb(-20, -50),
  },
];

/** The guard this fighter holds. */
export function guardPose(base: Pose, style: IdleStyle): Pose {
  const guard = MANNERS[style]?.guard;
  return guard ? { ...base, ...guard } : blockPose(base);
}

/** Hurt: thrown by the blow in the first tenth of a second, then swaying on loose knees until the daze ends. `blow` counts the hits taken. */
export function hurtPose(base: Pose, style: IdleStyle, blow: number, ageS: number): Pose {
  const give = MANNERS[style]?.give ?? 1;
  const struck = mix(base, { ...base, ...STRUCK[blow % STRUCK.length]! }, give);
  const sway = Math.sin(ageS * 5.2) * ease(ageS / 0.5);
  const dazed = mix(base, { ...base, ...DAZED }, 0.5 + 0.5 * give);
  dazed.lean += deg(6) * sway;
  dazed.head += deg(9) * Math.sin(ageS * 5.2 - 0.8) * ease(ageS / 0.5);
  dazed.armFront.root += deg(8) * sway;
  dazed.armBack.root -= deg(8) * sway;
  return mix(struck, dazed, ease((ageS - 0.12) / 0.3));
}

/** The quick dodge in this fighter's own manner; null uses the shared back-step. */
export function dodgeManner(base: Pose, style: IdleStyle): Pose | null {
  const dodge = MANNERS[style]?.dodge;
  return dodge ? { ...base, ...dodge } : null;
}

const DOWN = deg(86);
/** Knees over the chest, hands by the ears: loaded for the kick-up. */
const COILED: Partial<Pose> = {
  lean: deg(-34),
  head: deg(20),
  armFront: limb(150, 60),
  armBack: limb(160, 50),
  legFront: limb(128, -96),
  legBack: limb(118, -104),
};
const WHIPPED: Partial<Pose> = {
  lean: deg(26),
  head: deg(-16),
  armFront: limb(140, 20),
  armBack: limb(154, 16),
  legFront: limb(16, -46),
  legBack: limb(-6, -58),
};
/** One knee down, a hand pushing on the other thigh. */
const KNEELING: Partial<Pose> = {
  lean: deg(-34),
  head: deg(26),
  armFront: limb(40, 34),
  armBack: limb(4, 26),
  legFront: limb(80, -92),
  legBack: limb(-6, -112),
};
const HANGING: Partial<Pose> = {
  lean: deg(10),
  head: deg(18),
  armFront: limb(-14, 12),
  armBack: limb(-34, 14),
  legFront: limb(6, -14),
  legBack: limb(-10, -20),
};

/** Getting up (progress 0..1) in this fighter's manner. It starts from the shared lying pose and ends in the stance, as the shared one does. */
export function riseFrame(base: Pose, progress: number, face: 'up' | 'down', style: IdleStyle): DownFrame {
  const rise = MANNERS[style]?.rise ?? 'crouch';
  const shared = getUpFrame(base, progress, face);
  // The kick-up only works from the back.
  if (rise === 'crouch' || (rise === 'spring' && face === 'down')) return shared;
  const p = Math.min(1, Math.max(0, progress));
  const sign = face === 'down' ? -1 : 1;
  const lying = getUpFrame(base, 0, face).pose;
  const key = (part: Partial<Pose>): Pose => ({ ...base, ...part });
  if (rise === 'spring') {
    if (p < 0.4)
      return { pose: mix(lying, key(COILED), ease(p / 0.4)), tiltRad: DOWN + deg(16) * ease(p / 0.4), liftM: 0 };
    const k = (p - 0.4) / 0.35;
    if (k < 1)
      return {
        pose: mix(key(COILED), key(WHIPPED), ease(k * 1.8)),
        tiltRad: (DOWN + deg(16)) * (1 - ease(k)),
        liftM: 0.42 * Math.sin(Math.PI * k),
      };
    return { pose: mix(key(WHIPPED), base, ease((p - 0.75) / 0.25)), tiltRad: 0, liftM: 0 };
  }
  if (rise === 'float') {
    const up = ease(p / 0.7);
    return {
      pose: p < 0.7 ? mix(lying, key(HANGING), up) : mix(key(HANGING), base, ease((p - 0.7) / 0.3)),
      tiltRad: sign * DOWN * (1 - up),
      liftM: 0.45 * Math.sin(Math.PI * p),
    };
  }
  // Heave: the shared push off the floor, then a long moment on one knee before the weight comes up.
  if (p < 0.35) return getUpFrame(base, (p / 0.35) * 0.45, face);
  if (p < 0.55) {
    const k = ease((p - 0.35) / 0.2);
    const from = getUpFrame(base, 0.45, face);
    return { pose: mix(from.pose, key(KNEELING), k), tiltRad: from.tiltRad * (1 - k), liftM: 0 };
  }
  const push = key(KNEELING);
  push.lean -= deg(6) * Math.sin(Math.PI * ease((p - 0.55) / 0.2));
  return { pose: mix(push, base, ease((p - 0.72) / 0.28)), tiltRad: 0, liftM: 0 };
}
