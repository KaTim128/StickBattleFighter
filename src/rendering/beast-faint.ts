import type { BeastKind } from '../abilities/ability-def';
import { curveAt } from '../animation/curve';
import { BEAST_BODIES, type BoneName } from '../data/presentation/beast-bodies';
import type { BeastPose, Carriage } from './beast-pose';

/**
 * How an animal passes out (owner, 25/12/2026: "the animals that get knocked down or knocked out should have a faint animation, not a default side animal"): it
 * sways, its forelegs give, the hindquarters follow, it topples and the head comes down last. Run backwards it is how it gathers itself up again.
 */

/** The moments of a faint, 0 to 1: swaying, on its knees, toppled, the small rebound off the floor, and lying still. */
const AT = [0, 0.24, 0.46, 0.72, 0.84, 1] as const;
/** One number at each of those moments; it always starts from 0, the pose it was struck in. */
type Track = readonly [number, number, number, number, number];

interface Faint {
  readonly body: Partial<Record<keyof Carriage, Track>>;
  readonly bones: Partial<Record<BoneName, Track>>;
  readonly sway: Partial<Record<BoneName, Track>>;
  /** How far the middle of its body has come down, 0 to 1, and how high that lies once it is on the floor, metres. */
  readonly sunk: Track;
  readonly liesM: number;
}

const both = (limb: 'f' | 'h', upper: Track, lower: Track, lag = 0.8): Partial<Record<BoneName, Track>> => {
  const less = (t: Track) => t.map((v) => v * lag) as unknown as Track;
  return { [`n${limb}1`]: upper, [`n${limb}2`]: lower, [`f${limb}1`]: less(upper), [`f${limb}2`]: less(lower) };
};

/** Struck senseless: it staggers with its head swinging, the legs fold, and it crashes over onto its side, where it lies stretched out with all four limp. */
const ONTO_ITS_SIDE: Omit<Faint, 'liesM'> = {
  sunk: [0.06, 0.42, 1, 0.9, 1],
  body: {
    pitch: [-0.1, 0.22, 0.04, 0, 0],
    roll: [-0.16, 0.3, 1.72, 1.5, 1.6],
    turn: [0.06, -0.12, 0.4, 0.5, 0.5],
    forward: [-0.06, 0.02, 0.05, 0.05, 0.05],
  },
  bones: {
    nf1: [-0.15, 0.7, -0.7, -0.15, -0.3],
    nf2: [0.1, 1.5, 0.3, -0.1, 0],
    ff1: [0.35, 0.5, -0.3, -0.5, -0.55],
    ff2: [0.2, 1.3, 0.1, -0.1, -0.05],
    nh1: [0.2, -0.5, 1.0, 0.7, 0.8],
    nh2: [0.1, 1, 0.3, 0.35, 0.35],
    fh1: [-0.2, -0.3, 0.8, 1.15, 1.1],
    fh2: [0.2, 0.8, 0.2, 0.2, 0.2],
    chest: [-0.05, 0.12, 0.03, -0.04, -0.02],
    head: [-0.35, 0.45, -0.3, 0.15, 0.1],
    jaw: [0.5, 0.3, 0.9, 0.6, 0.6],
    tail1: [0.3, -0.2, 0.3, 0.1, 0.1],
  },
  sway: {
    nf1: [0, 0, 0.4, -0.35, -0.3],
    nh1: [0, 0, 0.4, -0.3, -0.25],
    head: [0.45, -0.4, 0.45, -0.35, -0.3],
    chest: [0.08, -0.1, 0.08, -0.05, -0.04],
    tail1: [0.3, -0.4, 0.5, -0.1, -0.08],
    tail2: [0.3, -0.4, 0.6, -0.05, 0],
    tail3: [0.3, -0.3, 0.6, 0.15, 0.2],
  },
};

const FAINTS: Readonly<Record<BeastKind, Faint>> = {
  panther: { ...ONTO_ITS_SIDE, liesM: 0.2 },
  bear: { ...ONTO_ITS_SIDE, liesM: 0.34 },
  // Reels upright on his heels with his arms swinging, then goes over backward like a felled tree and lies spread out on his back.
  gorilla: {
    liesM: 0.3,
    sunk: [-0.04, -0.02, 0.9, 0.85, 1],
    body: {
      rear: [-0.45, -0.95, -2.3, -2.1, -2.25],
      roll: [0.1, -0.12, 0.1, 0.12, 0.1],
      turn: [0.05, -0.1, -0.35, -0.4, -0.4],
      forward: [0, 0.05, 0.35, 0.35, 0.35],
    },
    bones: {
      nf1: [0.5, -0.8, -1.9, -1.5, -1.6],
      ff1: [-0.2, -1.1, -2.3, -2.1, -2.15],
      nf2: [-0.2, -0.3, -0.5, -0.1, -0.15],
      ff2: [-0.2, -0.3, -0.4, -0.2, -0.2],
      nh1: [0.3, 0.3, -0.6, 0.2, 0.1],
      nh2: [0, 0.4, 0.5, 0.3, 0.35],
      fh1: [0.2, 0.2, -0.9, -0.5, -0.55],
      fh2: [0, 0.5, 0.7, 0.9, 0.9],
      head: [-0.3, -0.5, 0.3, -0.35, -0.25],
      jaw: [0.5, 0.5, 0.9, 0.6, 0.6],
    },
    sway: {
      nf1: [0.3, 0.5, 0.7, 0.9, 0.9],
      ff1: [-0.2, -0.4, -0.6, -0.8, -0.8],
      head: [-0.35, 0.3, 0.2, -0.4, -0.35],
      nh1: [0, 0, 0.2, 0.3, 0.3],
    },
  },
  // Its legs splay, it thrashes once and rolls right over, pale belly up.
  crocodile: {
    liesM: 0.24,
    sunk: [0.5, 0.9, 0.7, 1, 1],
    body: { roll: [-0.25, 0.35, 2.5, 2.95, 2.8], turn: [0.1, -0.1, 0.1, 0.12, 0.12] },
    bones: {
      ...both('f', [-0.3, -0.5, 0.3, 0.6, 0.5], [0.1, 0.1, 0.6, 0.8, 0.8]),
      ...both('h', [0.3, 0.5, 0.2, -0.2, -0.1], [0.1, 0.1, 0.5, 0.7, 0.7]),
      head: [-0.3, 0.1, -0.1, 0.05, 0.02],
      jaw: [0.9, 0.3, 0.9, 0.4, 0.5],
    },
    sway: {
      head: [0.2, -0.3, 0.2, -0.12, -0.1],
      tail1: [0.35, -0.4, 0.4, -0.1, -0.15],
      tail2: [0.4, -0.5, 0.5, -0.2, -0.25],
      tail3: [0.4, -0.6, 0.6, -0.3, -0.35],
    },
  },
  // Its wings stop: it drops with them trailing above it, hits, and they flop open one after the other.
  eagle: {
    liesM: 0.16,
    sunk: [0.3, 0.92, 0.86, 1, 1],
    body: {
      pitch: [-0.3, 0.35, 0.12, 0.05, 0.06],
      roll: [0.3, 0.7, 0.05, 0.22, 0.18],
      turn: [0.3, 0.7, 0.8, 0.8, 0.8],
    },
    bones: {
      nw1: [1.1, 1.3, 0.2, -0.3, -0.24],
      nw2: [0.4, 0.8, 0.5, -0.05, -0.08],
      fw1: [0.9, 1.0, 0.5, 0.02, 0.08],
      fw2: [0.3, 0.7, 0.4, -0.1, -0.05],
      nf1: [0.3, 0.6, 0.9, 1, 1],
      ff1: [0.2, 0.5, 0.8, 0.9, 0.9],
      head: [-0.4, 0.2, -0.1, 0.55, 0.48],
      jaw: [0.8, 0.5, 0.6, 0.35, 0.3],
      tail1: [0.2, 0.3, 0.1, 0.02, 0.04],
    },
    sway: { nw1: [0.2, 0.3, 0.25, 0.2, 0.2], fw1: [0.1, 0.2, 0.35, 0.3, 0.3], head: [0.2, -0.2, 0.2, -0.35, -0.3] },
  },
};

const read = (t: Track, k: number): number => curveAt(AT, [0, ...t], k);
const all = <K extends string>(from: Partial<Record<K, Track>>, k: number): Partial<Record<K, number>> => {
  const out: Partial<Record<K, number>> = {};
  for (const name in from) out[name] = read(from[name]!, k);
  return out;
};

/** The animal `k` of the way into its faint; `breath` (-1 to 1) lifts its flank a little while it is only stunned. */
export function faintPose(kind: BeastKind, k: number, breath: number): BeastPose {
  const f = FAINTS[kind];
  const rig = BEAST_BODIES[kind];
  const bones = all(f.bones, k);
  bones.jaw = (bones.jaw ?? 0) * rig.gape;
  bones.chest = (bones.chest ?? 0) + breath * 0.025 * k;
  return {
    bones,
    sway: all(f.sway, k),
    body: {
      ...{ rear: 0, pitch: 0, roll: 0, turn: 0, forward: 0, squash: 0, stretch: 0 },
      ...all(f.body, k),
      up: -(rig.centre[1] - f.liesM) * read(f.sunk, k),
    },
  };
}
