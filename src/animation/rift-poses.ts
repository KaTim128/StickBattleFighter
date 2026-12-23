import type { Limb, Pose } from './skeleton';

/**
 * Riftwalker's own animations (TD-383). Every ability is its own short sequence of key poses, none shared with another fighter or with each
 * other: the trapdoor wheel of Infinite Drop, the crossed-arm descent of Rift Emergence and the uppercut he comes up with, the floor circle of
 * Dimensional Return, the backpedal and lunge of Reverse Dimension, the hopping side thrust of Dimensional Kick and the drawn pane of Dimensional
 * Reflect.
 */
const deg = (d: number): number => (d * Math.PI) / 180;
const limb = (root: number, bend: number): Limb => ({ root: deg(root), bend: deg(bend) });
const ease = (x: number): number => {
  const c = Math.min(1, Math.max(0, x));
  return c * c * (3 - 2 * c);
};

function mix(a: Pose, b: Pose, k: number): Pose {
  const n = (x: number, y: number): number => x + (y - x) * k;
  const l = (x: Limb, y: Limb): Limb => ({ root: n(x.root, y.root), bend: n(x.bend, y.bend) });
  return {
    ...a,
    lean: n(a.lean, b.lean),
    head: n(a.head, b.head),
    armFront: l(a.armFront, b.armFront),
    armBack: l(a.armBack, b.armBack),
    legFront: l(a.legFront, b.legFront),
    legBack: l(a.legBack, b.legBack),
  };
}

/** Key poses at points 0..1 through a phase; null is the fighter's own stance. */
type Track = readonly (readonly [number, Partial<Pose> | null])[];

function sample(base: Pose, track: Track, k: number): Pose {
  const full = (p: Partial<Pose> | null): Pose => (p ? { ...base, ...p } : base);
  let [fromK, from] = track[0]!;
  for (const [toK, to] of track) {
    if (k <= toK) return toK === fromK ? full(to) : mix(full(from), full(to), ease((k - fromK) / (toK - fromK)));
    [fromK, from] = [toK, to];
  }
  return full(from);
}

const DEEP: Partial<Pose> = { legFront: limb(60, -105), legBack: limb(-30, -80) };
const WIDE: Partial<Pose> = { legFront: limb(38, -34), legBack: limb(-38, -18) };
const KNEEL: Partial<Pose> = { legFront: limb(80, -100), legBack: limb(-8, -120) };

/** Forearms crossed in front of the chest, legs together: how he goes into the portal at his feet. */
const CROSSED: Partial<Pose> = {
  lean: deg(-4),
  head: deg(8),
  // The two forearms lie across each other at chest height: one up and back, one up and forward.
  armFront: limb(56, 190),
  armBack: limb(8, 128),
  legFront: limb(6, -5),
  legBack: limb(-6, -5),
};

const CASTS: Record<string, { windup: Track; release: Track }> = {
  // Infinite Drop: the arms part, one to the ceiling and one to the floor, then roll over each other like a wheel as the loop takes hold.
  infiniteDrop: {
    windup: [
      [0, null],
      [0.45, { lean: deg(-6), head: deg(10), armFront: limb(70, 100), armBack: limb(60, 110), ...DEEP }],
      [1, { lean: deg(8), head: deg(-16), armFront: limb(176, 4), armBack: limb(8, 10), ...WIDE }],
    ],
    release: [
      [0, { lean: deg(8), head: deg(-16), armFront: limb(176, 4), armBack: limb(8, 10), ...WIDE }],
      [0.2, { lean: deg(-4), armFront: limb(92, 20), armBack: limb(-92, -20), ...WIDE }],
      [0.4, { lean: deg(-10), head: deg(10), armFront: limb(8, 10), armBack: limb(176, 4), ...WIDE }],
      [0.6, { lean: deg(-4), armFront: limb(-92, -20), armBack: limb(92, 20), ...WIDE }],
      [0.75, { lean: deg(8), head: deg(-12), armFront: limb(170, 10), armBack: limb(10, 20), ...WIDE }],
      [1, null],
    ],
  },
  // Dimensional Return: down on one knee, the hand sweeps a ring on the floor from front to back, and he rises out of it.
  dimensionalReturn: {
    windup: [
      [0, null],
      [0.5, { lean: deg(-30), head: deg(22), armFront: limb(70, 6), armBack: limb(-70, 50), ...KNEEL }],
      [1, { lean: deg(-44), head: deg(30), armFront: limb(34, 0), armBack: limb(-100, 20), ...KNEEL }],
    ],
    release: [
      [0, { lean: deg(-44), head: deg(30), armFront: limb(34, 0), armBack: limb(-100, 20), ...KNEEL }],
      [0.3, { lean: deg(-30), head: deg(26), armFront: limb(-14, 8), armBack: limb(-120, 30), ...KNEEL }],
      [0.6, { lean: deg(6), head: deg(-8), armFront: limb(30, 120), armBack: limb(-20, 30) }],
      [1, null],
    ],
  },
  // Reverse Dimension: a glance back over the shoulder and a flick of the rear hand to tear the doorway open behind him.
  reverseDimension: {
    windup: [
      [0, null],
      [0.55, { lean: deg(-12), head: deg(-28), armFront: limb(50, 110), armBack: limb(-120, -20), ...DEEP }],
      [1, { lean: deg(14), head: deg(-18), armFront: limb(75, 70), armBack: limb(-80, -40), ...DEEP }],
    ],
    release: [
      [0, { lean: deg(14), head: deg(-18), armFront: limb(75, 70), armBack: limb(-80, -40), ...DEEP }],
      [1, null],
    ],
  },
  // Dimensional Kick: a skip onto the rear foot, the knee drawn across the body, then a long flat side thrust held out with the body laid back.
  dimensionalKick: {
    windup: [
      [0, null],
      [0.4, { lean: deg(-14), armFront: limb(50, 100), armBack: limb(20, 120), ...DEEP }],
      [
        1,
        { lean: deg(24), head: deg(-14), armFront: limb(20, 130), armBack: limb(-50, 70), legFront: limb(100, -135) },
      ],
    ],
    release: [
      [
        0,
        { lean: deg(24), head: deg(-14), armFront: limb(20, 130), armBack: limb(-50, 70), legFront: limb(100, -135) },
      ],
      [
        0.14,
        {
          lean: deg(48),
          head: deg(-34),
          armFront: limb(60, 20),
          armBack: limb(-120, -10),
          legFront: limb(96, 0),
          legBack: limb(-22, -6),
        },
      ],
      [
        0.55,
        {
          lean: deg(44),
          head: deg(-30),
          armFront: limb(56, 30),
          armBack: limb(-112, -6),
          legFront: limb(94, -2),
          legBack: limb(-20, -8),
        },
      ],
      [0.75, { lean: deg(14), armFront: limb(40, 100), armBack: limb(-30, 60), legFront: limb(80, -120) }],
      [1, null],
    ],
  },
  // Dimensional Reflect: both hands meet overhead, draw the two halves of a pane apart and down, then one palm holds it while the other aims the exit.
  dimensionalReflect: {
    windup: [
      [0, null],
      [0.4, { lean: deg(4), head: deg(-18), armFront: limb(168, 26), armBack: limb(160, 40) }],
      [1, { lean: deg(2), armFront: limb(118, 6), armBack: limb(-118, -6), ...WIDE }],
    ],
    release: [
      [0, { lean: deg(2), armFront: limb(118, 6), armBack: limb(-118, -6), ...WIDE }],
      [0.25, { lean: deg(-10), head: deg(8), armFront: limb(94, 0), armBack: limb(-64, -10), ...WIDE }],
      [0.7, { lean: deg(-10), head: deg(8), armFront: limb(94, 0), armBack: limb(-64, -10), ...WIDE }],
      [1, null],
    ],
  },
  // Rift Emergence: the forearms fold across his chest as the portal opens under his feet, and stay there all the way down (`riftDivePose`).
  riftEmergence: {
    windup: [
      [0, null],
      [1, CROSSED],
    ],
    release: [
      [0, CROSSED],
      [1, CROSSED],
    ],
  },
};

export function isRiftCast(abilityId: string): boolean {
  return abilityId in CASTS;
}

export function riftCastPose(
  base: Pose,
  abilityId: string,
  phase: 'windup' | 'recovery',
  progress: number,
): Pose | null {
  const c = CASTS[abilityId];
  return c ? sample(base, phase === 'windup' ? c.windup : c.release, progress) : null;
}

/** Stepping backwards into the doorway: short careful back steps, guard up, eyes on the fight. `timeS` = seconds walking. */
export function riftBackpedalPose(base: Pose, timeS: number): Pose {
  const s = Math.sin(timeS * 13);
  const lift = Math.max(0, Math.cos(timeS * 13));
  return {
    ...base,
    lean: deg(10),
    head: deg(-6),
    armFront: limb(64 + s * 8, 104),
    armBack: limb(34 - s * 8, 128),
    legFront: limb(12 - s * 34, -18 - 60 * lift),
    legBack: limb(-12 + s * 34, -18 - 60 * Math.max(0, -Math.cos(timeS * 13))),
  };
}

/** Out of the exit with everything behind one fist: wound right round, then a falling lunge. `untilS` = seconds until it lands. */
export function riftBackPunchPose(base: Pose, untilS: number): Pose {
  const coil: Pose = {
    ...base,
    lean: deg(20),
    head: deg(-14),
    armFront: limb(96, 20),
    armBack: limb(-105, 80),
    ...DEEP,
  };
  const lunge: Pose = {
    ...base,
    lean: deg(-38),
    head: deg(22),
    armFront: limb(-70, 60),
    armBack: limb(94, 0),
    legFront: limb(56, -52),
    legBack: limb(-48, -4),
  };
  if (untilS > 0.09) return mix(base, coil, ease((0.3 - untilS) / 0.14));
  if (untilS > 0) return mix(coil, lunge, ease(1 - untilS / 0.09));
  return mix(lunge, base, ease((-untilS - 0.14) / 0.2));
}

/** Arriving out of his own portal: a low landing that unfolds into his stance. `timeS` = seconds since he stepped out. */
export function riftArrivePose(base: Pose, timeS: number): Pose {
  const low: Pose = {
    ...base,
    lean: deg(-32),
    head: deg(26),
    armFront: limb(30, 20),
    armBack: limb(-110, 10),
    ...KNEEL,
  };
  return mix(low, base, ease((timeS - 0.1) / 0.32));
}

/** Into the portal at his feet: arms crossing over his chest, then held so until he is gone. `k` = how far through, 0..1. */
export function riftDivePose(base: Pose, k: number): Pose {
  return mix(base, { ...base, ...CROSSED }, ease(k / 0.25));
}

/** Out of the exit: from the crossed arms into `blow` as `k` goes from 0 to 1. */
export function riftFromPortalPose(base: Pose, blow: Pose, k: number): Pose {
  return mix({ ...base, ...CROSSED }, blow, ease(k));
}

/** Out of the exit fist first: coiled low in the portal, then the whole body driving up behind the punch. `untilS` = seconds until it lands. */
export function riftUppercutPose(base: Pose, untilS: number): Pose {
  const coil: Pose = {
    ...base,
    lean: deg(-22),
    head: deg(16),
    armFront: limb(-20, 100),
    armBack: limb(40, 120),
    ...DEEP,
  };
  const drive: Pose = {
    ...base,
    lean: deg(10),
    head: deg(-24),
    armFront: limb(174, 8),
    armBack: limb(-36, 70),
    legFront: limb(34, -60),
    legBack: limb(-14, -8),
  };
  if (untilS > 0) return mix(coil, drive, ease(1 - untilS / 0.12));
  return mix(drive, base, ease((-untilS - 0.14) / 0.14));
}
