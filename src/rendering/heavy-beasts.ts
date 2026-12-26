import { BEAST_BODIES, type BoneName, type V3 } from '../data/presentation/beast-bodies';
import type { BeastAct, BeastPose, Carriage } from './beast-pose';
import { type Affine, Skeleton } from './beast-skeleton';

/**
 * How Mimic's gorilla and bear carry themselves and fight (owner brief 25/12/2026: the way the real animals do it, never a boxer in a fur coat). Their feet are
 * put on the floor first and the legs bent to reach them, so a foot that carries weight stays where it is while the body moves over it. Blows are whole-body
 * keyframes timed to the moment the fight says they land. Signs are those of `beast-pose.ts`.
 */
export type HeavyKind = 'gorilla' | 'bear';
type Limb = 'nf' | 'ff' | 'nh' | 'fh';
type Angles = Partial<Record<BoneName, number>>;
const LIMBS = ['nf', 'ff', 'nh', 'fh'] as const;

const clamp = (k: number) => Math.min(1, Math.max(0, k));
const ease = (k: number) => clamp(k) ** 2 * (3 - 2 * clamp(k));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const TAU = Math.PI * 2;

/** Where the sole meets the floor when it stands square: knuckles or forepaw, and hind foot. */
const SOLE: Readonly<Record<HeavyKind, Readonly<Record<'f' | 'h', V3>>>> = {
  gorilla: { f: [0.58, 0.02, 0.45], h: [-0.4, 0.02, 0.31] },
  bear: { f: [0.5, 0.0, 0.34], h: [-0.56, 0.0, 0.31] },
};

const skeletons = new Map<HeavyKind, Skeleton>();
const skeletonOf = (kind: HeavyKind): Skeleton => {
  let s = skeletons.get(kind);
  if (!s) {
    s = new Skeleton(BEAST_BODIES[kind]);
    skeletons.set(kind, s);
  }
  return s;
};

/** A floor point seen from inside a bone's own frame (forward and height). */
function inside(m: Affine, fw: number, z: number, side: number): [number, number] {
  const [a, b, c, d, e, f, g, h, i] = [m[0]!, m[1]!, m[2]!, m[4]!, m[5]!, m[6]!, m[8]!, m[9]!, m[10]!];
  const [x, y, s] = [fw - m[3]!, z - m[7]!, side - m[11]!];
  const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  return [
    ((e * i - f * h) * x + (c * h - b * i) * y + (b * f - c * e) * s) / det,
    ((f * g - d * i) * x + (a * i - c * g) * y + (c * d - a * f) * s) / det,
  ];
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** A leg never quite locks straight. */
const LONGEST = 0.985;

/** The two joint angles that put a limb's sole at (fw, z) in its parent's frame. */
function reach(kind: HeavyKind, limb: Limb, fw: number, z: number): [number, number] {
  const { bones } = BEAST_BODIES[kind];
  const root = bones.find((b) => b.name === `${limb}1`)!.pivot;
  const joint = bones.find((b) => b.name === `${limb}2`)!.pivot;
  const sole = SOLE[kind][limb[1] as 'f' | 'h'];
  const [ux, uz] = [joint[0] - root[0], joint[1] - root[1]];
  const [lx, lz] = [sole[0] - joint[0], sole[1] - joint[1]];
  const [upper, lower] = [Math.hypot(ux, uz), Math.hypot(lx, lz)];
  const [tx, tz] = [fw - root[0], z - root[1]];
  const far = Math.min((upper + lower) * LONGEST, Math.max(Math.abs(upper - lower) + 0.05, Math.hypot(tx, tz)));
  const open = Math.acos(Math.max(-1, Math.min(1, (far * far - upper * upper - lower * lower) / (2 * upper * lower))));
  // An elbow folds the forearm forward, a knee folds the shin back.
  const bend = limb[1] === 'f' ? open : -open;
  const second = wrap(Math.atan2(lz, lx) - Math.atan2(uz, ux) - bend);
  const [c, s] = [Math.cos(second), Math.sin(second)];
  const first = wrap(Math.atan2(uz - s * lx + c * lz, ux + c * lx + s * lz) - Math.atan2(tz, tx));
  return [first, second];
}

/** Where a sole goes, in the animal's own frame. */
interface Footing {
  readonly fw: number;
  readonly z: number;
}

/** Bends the legs so each sole is where it was put, given how the body is carried; `free` lets a limb do as the pose says instead (0 to 1). */
function stand(
  kind: HeavyKind,
  pose: BeastPose,
  feet: Readonly<Record<Limb, Footing>>,
  free: Partial<Record<Limb, number>>,
): void {
  const s = skeletonOf(kind);
  s.bend(pose);
  const b = pose.bones as Angles;
  for (const limb of LIMBS) {
    const loose = free[limb] ?? 0;
    if (loose >= 1) continue;
    const side = SOLE[kind][limb[1] as 'f' | 'h'][2] * (limb[0] === 'n' ? 1 : -1);
    const { fw, z } = feet[limb];
    const [x, y] = inside(s.bones[limb[1] === 'f' ? 'chest' : 'body']!, fw, z, side);
    const [first, second] = reach(kind, limb, x, y);
    const [upper, lower] = [`${limb}1`, `${limb}2`] as [BoneName, BoneName];
    b[upper] = mix(first, b[upper] ?? 0, loose);
    b[lower] = mix(second, b[lower] ?? 0, loose);
  }
}

const square = (kind: HeavyKind): Record<Limb, Footing> => {
  const at = (l: 'f' | 'h') => ({ fw: SOLE[kind][l][0], z: SOLE[kind][l][1] });
  return { nf: at('f'), ff: at('f'), nh: at('h'), fh: at('h') };
};
const still = (): Carriage => ({ rear: 0, pitch: 0, roll: 0, turn: 0, forward: 0, up: 0, squash: 0, stretch: 0 });

/* ---- Moving ---- */

interface Gait {
  /** Ground covered by one full stride, metres, and the share of it each foot spends on the floor. */
  readonly strideM: number;
  readonly down: number;
  readonly liftM: number;
  /** When in the stride each foot comes down (0 to 1). */
  readonly at: Readonly<Record<Limb, number>>;
}

/**
 * A walking gorilla sets the hind foot down just before the opposite knuckles; a bear paces, the two legs of a side close together, so it rolls. Both bound at a
 * run: the forelegs take the landing one after the other, then the hind legs come through and drive.
 */
const GAITS: Readonly<Record<HeavyKind, Readonly<Record<'walk' | 'run', Gait>>>> = {
  gorilla: {
    walk: { strideM: 1.15, down: 0.63, liftM: 0.11, at: { nh: 0, ff: 0.12, fh: 0.5, nf: 0.62 } },
    run: { strideM: 2.9, down: 0.27, liftM: 0.26, at: { nf: 0, ff: 0.1, nh: 0.46, fh: 0.55 } },
  },
  bear: {
    walk: { strideM: 1.2, down: 0.65, liftM: 0.09, at: { nh: 0, nf: 0.16, fh: 0.5, ff: 0.66 } },
    run: { strideM: 2.7, down: 0.29, liftM: 0.2, at: { nf: 0, ff: 0.13, nh: 0.48, fh: 0.6 } },
  },
};

/** Stride phase gained per metre covered, radians: the feet keep pace with the floor. */
export const heavyStridePerM = (kind: HeavyKind, run: boolean): number =>
  TAU / GAITS[kind][run ? 'run' : 'walk'].strideM;

const share = (x: number) => x - Math.floor(x);

function going(kind: HeavyKind, run: boolean, stride: number, t: number): BeastPose {
  const g = GAITS[kind][run ? 'run' : 'walk'];
  const u = share(stride / TAU);
  const body = still();
  const bones: Angles = {};
  const sway: Angles = {};
  const wave = (at: number) => Math.cos((u - at) * TAU);
  const bear = kind === 'bear';
  if (run) {
    // Nose down as the forelegs take the weight, haunches down as the hind legs drive; off the floor in between.
    const landing = wave(0.16);
    body.pitch = (bear ? 0.1 : 0.12) * landing;
    body.up = 0.05 + 0.05 * Math.cos((u - 0.4) * TAU * 2);
    body.squash = 0.05 * Math.max(0, landing);
    body.stretch = 0.06 * wave(0.86);
    bones.chest = (bear ? 0.12 : 0.08) * wave(0.72);
    bones.head = -0.16 * landing + (bear ? 0.1 : -0.04);
    sway.chest = 0.05 * wave(0.05);
  } else {
    // The shoulders roll over whichever forefoot carries them and the hips follow; the head nods against it.
    const over = Math.sin((u - g.at.nf - 0.1) * TAU);
    body.roll = (bear ? 0.06 : 0.035) * over;
    body.up = 0.012 * Math.cos(u * TAU * 2);
    bones.chest = 0.02 * Math.cos((u - 0.1) * TAU * 2);
    bones.head = -0.035 * Math.cos((u - 0.18) * TAU * 2) + (bear ? 0.14 : 0);
    sway.chest = (bear ? -0.05 : -0.08) * over;
    sway.head = (bear ? 0.13 : 0.07) * over + 0.03 * Math.sin(t * 0.8);
  }
  const pose: BeastPose = { bones, sway, body };
  const feet = square(kind);
  const half = (g.strideM * g.down) / 2;
  for (const limb of LIMBS) {
    const v = share(u - g.at[limb]);
    // Reaching well ahead with the forelegs, driving well behind with the hind ones.
    const home = feet[limb].fw + (limb[1] === 'f' ? 0.02 : run ? 0.06 : -0.04);
    const swing = (v - g.down) / (1 - g.down);
    feet[limb] =
      v < g.down
        ? { fw: home + half - (v / g.down) * half * 2, z: feet[limb].z }
        : { fw: home - half + ease(swing) * half * 2, z: feet[limb].z + g.liftM * Math.sin(swing * Math.PI) };
  }
  stand(kind, pose, feet, {});
  return pose;
}

function waiting(kind: HeavyKind, t: number): BeastPose {
  const bear = kind === 'bear';
  const breath = Math.sin(t * (bear ? 1.6 : 1.9));
  // His weight goes slowly from one side to the other, and his head after it.
  const lean = Math.sin(t * 0.85);
  const body = still();
  body.squash = breath * 0.01;
  body.roll = lean * 0.022;
  const bones: Angles = { chest: breath * 0.016 + (bear ? 0.02 : 0), head: -breath * 0.024 + (bear ? 0.12 : 0) };
  const sway: Angles = { chest: lean * 0.03, head: Math.sin(t * 0.85 - 0.7) * (bear ? 0.16 : 0.1) };
  const free: Partial<Record<Limb, number>> = {};
  if (!bear && t % 7 < 1.4) {
    // Every so often he heaves his shoulders up and drums on his chest.
    const drum = Math.sin(((t % 7) / 1.4) * Math.PI);
    const beat = Math.sin(t * 26) * 0.16;
    body.rear = -0.42 * drum;
    Object.assign(bones, { nf1: -0.75 + beat, nf2: -0.95, ff1: -0.6 - beat, ff2: -1.05, head: 0.24 * drum });
    free.nf = ease(drum * 1.6);
    free.ff = ease(drum * 1.6);
  }
  const pose: BeastPose = { bones, sway, body };
  stand(kind, pose, square(kind), free);
  return pose;
}

/* ---- Blows ---- */

/** An arm against the room, not the body: 0 hangs, -1.57 points ahead, -3 straight up; how far the elbow is folded; and out to its side (+) or across him (-). */
type Arm = readonly [swing: number, elbow: number, out: number];

/** One moment of a blow. Whatever is left out is at rest. */
interface Key {
  readonly rear?: number;
  readonly squash?: number;
  readonly forward?: number;
  readonly roll?: number;
  readonly chest?: number;
  readonly head?: number;
  /** The trunk wrung round: + draws the striking shoulder back. */
  readonly wring?: number;
  readonly arm: Arm;
  /** 1: the striking arm is off the floor. */
  readonly free: number;
  /** The other arm, when it leaves the floor too. */
  readonly off?: Arm;
  readonly offFree?: number;
  /** The far hind foot steps in, metres. */
  readonly step?: number;
  readonly gape?: number;
}

/** Drawn back, the blow landing, right through, and down again; and how far into the wind-up it is fully drawn. */
interface Blow {
  /** Gathered low before the big ones are drawn back. */
  readonly gather?: Key;
  readonly drawn: Key;
  readonly lands: Key;
  readonly through: Key;
  /** Shares of the move after the blow lands: following through, then holding the weight before settling. */
  readonly throughFor: number;
  readonly holdFor: number;
}

const HANG: Arm = [0, 0.1, 0];
const REST: Key = { arm: HANG, free: 0 };

/** The gorilla's two-fisted slam. */
const SLAM: Blow = {
  gather: {
    rear: 0.03,
    squash: 0.24,
    forward: -0.2,
    head: -0.06,
    arm: [0.1, 0.5, 0.35],
    off: [0.1, 0.5, 0.35],
    offFree: 1,
    free: 1,
    gape: 0.3,
  },
  drawn: {
    rear: -0.92,
    squash: 0,
    forward: -0.14,
    head: -0.1,
    arm: [-3.05, 0.55, 0.2],
    off: [-3.05, 0.55, 0.2],
    offFree: 1,
    free: 1,
    gape: 1.1,
  },
  lands: {
    rear: -0.14,
    squash: 0.2,
    forward: 0.5,
    chest: 0.3,
    head: 0.12,
    arm: [-1.45, 0.04, -0.06],
    off: [-1.45, 0.04, -0.06],
    offFree: 1,
    free: 1,
    step: 0.36,
    gape: 1,
  },
  through: {
    rear: -0.05,
    squash: 0.27,
    forward: 0.52,
    chest: 0.32,
    head: 0.16,
    arm: [-1.0, 0.12, 0],
    off: [-1.0, 0.12, 0],
    offFree: 1,
    free: 1,
    step: 0.36,
    gape: 0.6,
  },
  throughFor: 0.08,
  holdFor: 0.14,
};

const BLOWS: Readonly<Record<HeavyKind, Readonly<Record<'tap' | 'sweep' | 'down', Blow>>>> = {
  gorilla: {
    // A straight punch: the fist hauled back beside his head as he comes up off his knuckles, then driven out with the whole shoulder behind it.
    tap: {
      drawn: {
        rear: -0.27,
        squash: 0.1,
        forward: -0.14,
        wring: 0.55,
        roll: 0.07,
        arm: [-0.55, 2.0, 0.55],
        off: [-0.75, 1.0, 0.2],
        offFree: 0.6,
        free: 1,
        gape: 0.4,
      },
      lands: {
        rear: -0.25,
        squash: 0.04,
        forward: 0.46,
        chest: 0.14,
        wring: -0.42,
        roll: -0.07,
        arm: [-1.69, 0.02, 0.02],
        off: [0.15, 0.8, 0.35],
        offFree: 0.6,
        free: 1,
        step: 0.4,
        gape: 0.9,
      },
      through: {
        rear: -0.24,
        squash: 0.08,
        forward: 0.52,
        chest: 0.2,
        wring: -0.45,
        roll: -0.1,
        head: 0.05,
        arm: [-1.4, 0.15, -0.18],
        off: [0.1, 0.6, 0.3],
        offFree: 0.3,
        free: 1,
        step: 0.42,
        gape: 0.6,
      },
      throughFor: 0.14,
      holdFor: 0.08,
    },
    // Sunk on his haunches and wrung right round, then the whole of him unwinds behind one straight arm.
    sweep: {
      gather: {
        rear: 0.02,
        squash: 0.17,
        forward: -0.18,
        wring: 0.3,
        head: -0.06,
        arm: [0.15, 0.4, 0.3],
        free: 1,
        gape: 0.2,
      },
      drawn: {
        rear: -0.26,
        squash: 0.16,
        forward: -0.24,
        chest: 0.04,
        wring: 0.78,
        roll: 0.13,
        arm: [-1.0, 0.5, 1.5],
        free: 1,
        gape: 0.5,
      },
      lands: {
        rear: -0.34,
        squash: 0.03,
        forward: 0.4,
        chest: 0.12,
        wring: -0.22,
        roll: -0.08,
        arm: [-1.42, 0.08, 0.12],
        off: [0.25, 0.5, 0.3],
        offFree: 0.8,
        free: 1,
        step: 0.42,
        gape: 1,
      },
      through: {
        rear: -0.12,
        squash: 0.12,
        forward: 0.46,
        chest: 0.2,
        wring: -0.58,
        roll: -0.17,
        head: 0.08,
        arm: [-0.84, 0.24, -0.52],
        off: [0.2, 0.5, 0.35],
        offFree: 0.4,
        free: 1,
        step: 0.46,
        gape: 0.8,
      },
      throughFor: 0.15,
      holdFor: 0.05,
    },
    // Someone right under him: reared to his full height with both fists locked high over his head, then all of him thrown down behind them.
    down: SLAM,
  },
  bear: {
    // Low and quick off the shoulder: the paw comes up out to the side and rakes across his face, his weight going with it.
    tap: {
      drawn: {
        rear: -0.12,
        squash: 0.05,
        forward: -0.07,
        chest: 0.02,
        wring: 0.34,
        roll: 0.09,
        head: 0.04,
        arm: [-0.8, 1.15, 0.95],
        free: 1,
        gape: 0.3,
      },
      lands: {
        rear: -0.18,
        squash: 0.03,
        forward: 0.22,
        chest: 0.05,
        wring: -0.16,
        roll: -0.05,
        head: 0.1,
        arm: [-1.4, 0.3, 0.15],
        free: 1,
        step: 0.2,
        gape: 0.7,
      },
      through: {
        rear: -0.06,
        squash: 0.07,
        forward: 0.27,
        chest: 0.1,
        wring: -0.34,
        roll: -0.13,
        head: 0.12,
        arm: [-0.72, 0.42, -0.4],
        free: 1,
        step: 0.24,
        gape: 0.5,
      },
      throughFor: 0.2,
      holdFor: 0.02,
    },
    // Heaved up onto his hind legs with the paw hauled back over his shoulder, then all of it thrown down and across.
    sweep: {
      gather: {
        rear: 0.03,
        squash: 0.13,
        forward: -0.16,
        wring: 0.16,
        head: 0.06,
        arm: [-0.2, 0.5, 0.2],
        free: 0.6,
        gape: 0.3,
      },
      drawn: {
        rear: -0.72,
        squash: 0.02,
        forward: -0.1,
        wring: 0.62,
        roll: 0.09,
        head: 0.1,
        arm: [-2.35, 0.95, 0.95],
        off: [-0.55, 0.95, 0.15],
        offFree: 1,
        free: 1,
        gape: 1,
      },
      lands: {
        rear: -0.46,
        squash: 0.03,
        forward: 0.32,
        chest: 0.12,
        wring: -0.2,
        roll: -0.08,
        head: 0.12,
        arm: [-1.45, 0.2, 0.1],
        off: [-0.3, 0.8, 0.2],
        offFree: 1,
        free: 1,
        step: 0.36,
        gape: 1,
      },
      through: {
        rear: -0.08,
        squash: 0.12,
        forward: 0.46,
        chest: 0.2,
        wring: -0.5,
        roll: -0.17,
        head: 0.1,
        arm: [-0.66, 0.34, -0.46],
        off: [0, 0.4, 0.1],
        offFree: 0.2,
        free: 1,
        step: 0.44,
        gape: 0.7,
      },
      throughFor: 0.17,
      holdFor: 0.05,
    },
    down: {
      gather: {
        rear: 0.03,
        squash: 0.13,
        forward: -0.16,
        wring: 0.12,
        head: 0.06,
        arm: [-0.3, 0.6, 0.2],
        free: 0.6,
        gape: 0.3,
      },
      drawn: {
        rear: -0.84,
        squash: 0.02,
        forward: -0.14,
        wring: 0.4,
        roll: 0.05,
        head: 0.16,
        arm: [-2.9, 0.7, 0.35],
        off: [-0.75, 1.05, 0.15],
        offFree: 1,
        free: 1,
        gape: 1.1,
      },
      lands: {
        rear: -0.42,
        squash: 0.03,
        forward: 0.28,
        chest: 0.12,
        wring: -0.12,
        roll: -0.05,
        head: 0.16,
        arm: [-1.4, 0.24, 0.1],
        off: [-0.35, 0.7, 0.15],
        offFree: 1,
        free: 1,
        step: 0.34,
        gape: 1,
      },
      through: {
        rear: 0,
        squash: 0.15,
        forward: 0.38,
        chest: 0.2,
        wring: -0.34,
        roll: -0.09,
        head: 0.14,
        arm: [-0.5, 0.4, -0.35],
        free: 1,
        step: 0.4,
        gape: 0.7,
      },
      throughFor: 0.15,
      holdFor: 0.06,
    },
  },
};

const lerpArm = (a: Arm, b: Arm, k: number): Arm => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
const between = (a: Key, b: Key, k: number): Key => {
  const n = (name: Exclude<keyof Key, 'arm' | 'off'>) => mix(a[name] ?? 0, b[name] ?? 0, k);
  return {
    rear: n('rear'),
    squash: n('squash'),
    forward: n('forward'),
    roll: n('roll'),
    chest: n('chest'),
    head: n('head'),
    wring: n('wring'),
    free: n('free'),
    offFree: n('offFree'),
    step: n('step'),
    gape: n('gape'),
    arm: lerpArm(a.arm, b.arm, k),
    off: lerpArm(a.off ?? HANG, b.off ?? HANG, k),
  };
};

/** Where the body is, `k` of the way through a move that lands at `hit`: it slows into the draw, gathers speed into the blow and spends it after. */
function moment(blow: Blow, k: number, hit: number): Key {
  const { gather, drawn, lands, through, throughFor, holdFor } = blow;
  const [low, back] = gather ? [hit * 0.3, hit * 0.68] : [0, hit * 0.52];
  if (gather && k < low) return between(REST, gather, ease(k / low));
  if (k < back) return between(gather ?? REST, drawn, ease((k - low) / (back - low)));
  if (k < hit) return between(drawn, lands, ((k - back) / (hit - back)) ** 2);
  const over = Math.min(hit + throughFor, 0.8);
  if (k < over) return between(lands, through, 1 - (1 - (k - hit) / (over - hit)) ** 2);
  const settle = Math.min(over + holdFor, 0.9);
  if (k < settle) return between(through, through, 0);
  return between(through, REST, ease((k - settle) / (1 - settle)));
}

/** How long a pose takes to catch up with what is asked of it (`beast-frame.ts` eases every pose), as lead time on the blow. */
const EARLY = 0.85;
/** How much of the tipping back is made up by standing up out of the hips. */
const OVER_HIPS = 0.85;

/** Rearing tips the whole body back about its heels; standing up keeps the hips over the feet instead of sitting down behind them. */
function overHips(kind: HeavyKind, body: Carriage): void {
  const { rearOn, bones: joints } = BEAST_BODIES[kind];
  const hip = joints.find((b) => b.name === 'nh1')!.pivot;
  const [hx, hz] = [hip[0] - rearOn[0], hip[1] - rearOn[1]];
  const [c, sn] = [Math.cos(body.rear), Math.sin(body.rear)];
  body.forward += OVER_HIPS * (hx - (hx * c + hz * sn));
  body.up += OVER_HIPS * (hz - (hz * c - hx * sn));
}

/**
 * Up on his hind legs with what he holds: heaved from the floor to over his head (`lift` 0 to 1), carried there on a rolling two-legged walk, and flung
 * forward as it leaves him (`thrown`, 1 falling to 0).
 */
function holding(kind: HeavyKind, a: BeastAct, lift: number, thrown: number): BeastPose {
  const up = ease(lift);
  const fling = ease(thrown);
  const walking = a.anim === 'walk' || a.anim === 'run';
  const u = share(a.stride / TAU);
  const breath = Math.sin(a.t * 1.9);
  const body = still();
  body.rear = mix(-0.25, -0.72, up) + 0.45 * fling;
  body.squash = 0.24 * (1 - up) + 0.1 * fling + breath * 0.008;
  body.forward = 0.1 * (1 - up) + 0.3 * fling;
  body.roll = walking ? 0.09 * Math.sin(u * TAU) : 0.015 * Math.sin(a.t * 0.85);
  overHips(kind, body);
  const chest = 0.28 * (1 - up) + 0.24 * fling + breath * 0.012;
  const trunk = body.rear + chest;
  // Reaching down for it, then pressed up overhead with the elbows a little bent; a throw carries both arms through and down.
  const swing = mix(mix(-0.9, -2.62, up), -1.0, fling);
  const elbow = mix(mix(0.25, 0.5, up), 0.08, fling);
  const bones: Angles = { chest, head: -trunk * 0.8 };
  const sway: Angles = {};
  for (const limb of ['nf', 'ff'] as const) {
    bones[`${limb}1`] = swing - trunk;
    bones[`${limb}2`] = -elbow;
    sway[`${limb}1`] = 0.22 * (limb === 'nf' ? 1 : -1);
  }
  const pose: BeastPose = { bones, sway, body };
  const feet = square(kind);
  if (walking)
    for (const [limb, at] of [
      ['nh', 0],
      ['fh', 0.5],
    ] as const) {
      const v = share(u - at);
      const half = 0.24;
      feet[limb] =
        v < 0.6
          ? { fw: feet[limb].fw + half - (v / 0.6) * half * 2, z: feet[limb].z }
          : {
              fw: feet[limb].fw - half + ease((v - 0.6) / 0.4) * half * 2,
              z: feet[limb].z + 0.12 * Math.sin(((v - 0.6) / 0.4) * Math.PI),
            };
    }
  stand(kind, pose, feet, { nf: 1, ff: 1 });
  return pose;
}

function striking(kind: HeavyKind, a: BeastAct, gape: { k: number }): BeastPose {
  const heavy = a.anim === 'strike';
  const hit = (a.hit ?? (heavy ? 0.45 : 0.27)) * EARLY;
  const q = moment(BLOWS[kind][heavy ? (a.close ? 'down' : 'sweep') : 'tap'], clamp(a.k), hit);
  const body = still();
  for (const n of ['rear', 'squash', 'forward', 'roll'] as const) body[n] = q[n]!;
  overHips(kind, body);
  // The arms are aimed against the room, so whatever the trunk is doing is taken back out of them.
  const trunk = body.rear + body.pitch + q.chest!;
  const bones: Angles = { chest: q.chest!, head: q.head! - (body.rear + q.chest!) * 0.8 };
  const sway: Angles = { chest: q.wring!, head: -q.wring! * 0.75 };
  const aim = (limb: 'nf' | 'ff', arm: Arm, free: number) => {
    bones[`${limb}1`] = arm[0] - trunk;
    bones[`${limb}2`] = -arm[1];
    sway[`${limb}1`] = arm[2] * free * (limb === 'nf' ? 1 : -1);
  };
  aim('nf', q.arm, q.free);
  aim('ff', q.off!, q.offFree!);
  const pose: BeastPose = { bones, sway, body };
  const feet = square(kind);
  const step = q.step!;
  // He steps in with the hind foot across from the blow, and the propping hand goes with him.
  feet.fh = { fw: feet.fh.fw + step, z: feet.fh.z };
  feet.nh = { fw: feet.nh.fw + step * 0.25, z: feet.nh.z };
  feet.ff = { fw: feet.ff.fw + step * 0.7, z: feet.ff.z };
  feet.nf = { fw: feet.nf.fw + step * 0.6, z: feet.nf.z };
  stand(kind, pose, feet, { nf: q.free, ff: q.offFree! });
  gape.k = Math.max(gape.k, q.gape!);
  return pose;
}

/** A gorilla or bear standing, going or striking; `gape` is widened by a roar. Null for anything they do as the other animals do. */
export function heavyPose(kind: HeavyKind, a: BeastAct, gape: { k: number }): BeastPose | null {
  if (a.anim === 'idle' || a.anim === 'walk' || a.anim === 'run') {
    if (a.carry !== undefined) return holding(kind, a, a.carry, 0);
    if (a.thrown) return holding(kind, a, 1, a.thrown);
  }
  if (a.anim === 'idle') return waiting(kind, a.t);
  if (a.anim === 'walk' || a.anim === 'run') return going(kind, a.anim === 'run', a.stride, a.t);
  if (a.anim === 'swipe' || a.anim === 'strike') return striking(kind, a, gape);
  return null;
}
