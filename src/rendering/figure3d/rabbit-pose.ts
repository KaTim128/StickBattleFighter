import type { Graphics } from 'pixi.js';
import { FIGURE_BONES } from './figure-pose';

/**
 * Magix's rabbit (owner, 25/12/2026: "an actual bunny", not a stickman with ears): a small animal on four legs that sits, breathes and hops. It hangs on
 * the same bone list as every 3D body, using only the bones named here, so one mesh and one file format draw both.
 */
type Bone = (typeof FIGURE_BONES)[number];
type P = readonly [number, number, number];

/** Where each part turns, and what carries it. Modelled sitting on the floor (y = 0), facing +x, its near side at +z. */
export const RABBIT_JOINTS: Readonly<Partial<Record<Bone, { readonly at: P; readonly on: Bone | null }>>> = {
  pelvis: { at: [-0.14, 0.25, 0], on: null },
  chest: { at: [0, 0.27, 0], on: 'pelvis' },
  head: { at: [0.23, 0.42, 0], on: 'chest' },
  uaN: { at: [0.17, 0.2, 0.075], on: 'chest' },
  uaF: { at: [0.17, 0.2, -0.075], on: 'chest' },
  thN: { at: [-0.15, 0.2, 0.11], on: 'pelvis' },
  thF: { at: [-0.15, 0.2, -0.11], on: 'pelvis' },
  ftN: { at: [-0.22, 0.045, 0.125], on: 'thN' },
  ftF: { at: [-0.22, 0.045, -0.125], on: 'thF' },
  wgN: { at: [0.24, 0.585, 0.045], on: 'head' },
  wgF: { at: [0.24, 0.585, -0.045], on: 'head' },
};
const ORDER = Object.keys(RABBIT_JOINTS) as Bone[];

const HOPS_PER_S = 2.7;
/** The share of a hop spent off the floor. */
const AIR = 0.62;
/** Drawn a little larger than life so it is seen among the fighters. */
const SIZE = 1.3;
/** The figure stands this far above the floor line, to clear a fighter's ankles; the rabbit's paws come back down. */
const DROP_M = 0.055;

/** How far each part is turned (radians, nose up positive) and how high the body is off the floor, `t` seconds in, moving at `motion` (0..1) of its pace. */
export function rabbitGait(t: number, motion: number): { rise: number; turn: Partial<Record<Bone, number>> } {
  const u = (t * HOPS_PER_S) % 1;
  const air = Math.min(1, u / AIR);
  const down = u > AIR ? Math.sin(((u - AIR) / (1 - AIR)) * Math.PI) : 0;
  const m = Math.min(1, motion * 1.4);
  const still = 1 - m;
  const breath = Math.sin(t * 5) * 0.02 * still;
  // One ear flicks now and then while it sits.
  const flick = Math.max(0, Math.sin(t * 2.3) - 0.8) * 1.6 * still;
  // Kicked out behind at the start of the hop, swung through under the body to land ahead of it.
  const hind = u > AIR ? 0.75 * (1 - (u - AIR) / (1 - AIR)) : -1.05 + 1.8 * air ** 1.3;
  const fore = u > AIR ? 0.5 - 0.95 * ((u - AIR) / (1 - AIR)) : -0.45 + 1.25 * Math.sin(air * Math.PI * 0.62);
  const pitch = u > AIR ? -0.22 + 0.5 * ((u - AIR) / (1 - AIR)) : 0.28 * Math.cos(air * Math.PI) - 0.02;
  const ears = 0.55 + 0.35 * Math.cos(u * Math.PI * 2);
  return {
    rise: m * (0.27 * Math.sin(air * Math.PI) * (u < AIR ? 1 : 0) - 0.03 * down),
    turn: {
      pelvis: m * pitch,
      chest: m * (-0.12 * down + 0.1 * Math.sin(air * Math.PI)) + breath,
      head: -0.75 * m * pitch - breath + 0.05 * Math.sin(t * 1.3) * still,
      uaN: m * fore,
      uaF: m * (fore * 0.85 - 0.08),
      thN: m * hind,
      thF: m * (hind * 0.92 - 0.06),
      ftN: m * hind * -0.55,
      ftF: m * hind * -0.5,
      wgN: m * ears + flick,
      wgF: m * ears * 0.85,
    },
  };
}

/** Bowled over, on its back, and still, seconds after the blow. */
const OVER_S = 0.34;
const KICK_S = 1.15;

/**
 * Knocked out (owner, 26/12/2026: not lying there stiff): the blow throws it up and over backwards with its paws flung out, it lands on its back, bounces once, kicks a hind
 * leg a couple of times and goes limp, ears spread on the floor and nose to the sky. `s`: seconds since the blow.
 */
export function rabbitFaint(s: number): { rise: number; turn: Partial<Record<Bone, number>> } {
  const k = Math.min(1, s / OVER_S);
  const over = k * k * (3 - 2 * k);
  const after = Math.max(0, s - OVER_S);
  const bounce = Math.abs(Math.sin((Math.min(after, 0.44) / 0.22) * Math.PI)) * 0.1 * Math.exp(-after * 6);
  const flung = Math.sin(k * Math.PI);
  const limp = 1 - Math.exp(-after * 3);
  const kick = after < KICK_S ? Math.sin(after * 17) * 0.45 * (1 - after / KICK_S) : 0;
  return {
    rise: 0.42 * flung + bounce - 0.02 * over,
    turn: {
      pelvis: Math.PI * over + bounce * 0.8,
      chest: -0.5 * over + 0.25 * flung,
      head: -0.95 * over + 0.5 * flung + bounce,
      uaN: 0.9 * flung + limp * 0.75 + kick * 0.3,
      uaF: -0.6 * flung - limp * 0.35 + kick * 0.2,
      thN: -0.9 * flung - limp * 0.55 + kick,
      thF: 0.5 * flung + limp * 0.3 - kick * 0.35,
      ftN: 0.5 * flung + limp * 0.5 - kick * 0.6,
      ftF: 0.3 * flung + limp * 0.35,
      wgN: 0.9 * flung + 0.12 * limp + bounce,
      wgF: 0.6 * flung - 0.3 * limp,
    },
  };
}

/** Bone transforms (3 rows of 4 numbers each) for this moment of its hop, or `faintS` seconds into being knocked out. */
export function poseRabbit(t: number, motion: number, out: Float32Array, faintS?: number): void {
  const { rise, turn } = faintS === undefined ? rabbitGait(t, motion) : rabbitFaint(faintS);
  out.fill(0);
  /** Each posed part: its angle and where its joint has got to. */
  const posed = new Map<Bone, { a: number; x: number; y: number }>();
  for (const bone of ORDER) {
    const { at, on } = RABBIT_JOINTS[bone]!;
    const from = on ? posed.get(on)! : { a: 0, x: 0, y: rise };
    const rest = on ? RABBIT_JOINTS[on]!.at : ([0, 0, 0] as const);
    const [dx, dy] = [at[0] - rest[0], at[1] - rest[1]];
    const [c, s] = [Math.cos(from.a), Math.sin(from.a)];
    const a = from.a + (turn[bone] ?? 0);
    const x = from.x + dx * c - dy * s;
    const y = from.y + dx * s + dy * c;
    posed.set(bone, { a, x, y });
    const [ca, sa] = [Math.cos(a) * SIZE, Math.sin(a) * SIZE];
    const o = FIGURE_BONES.indexOf(bone) * 12;
    out[o] = ca;
    out[o + 1] = -sa;
    out[o + 3] = x * SIZE - ca * at[0] + sa * at[1];
    out[o + 4] = sa;
    out[o + 5] = ca;
    out[o + 7] = y * SIZE - DROP_M - sa * at[0] - ca * at[1];
    out[o + 10] = SIZE;
  }
}

const flat = new Float32Array(FIGURE_BONES.length * 12);

/** The same rabbit drawn flat, from the side, for screens that keep the simple look. */
export function drawRabbit(
  g: Graphics,
  t: number,
  motion: number,
  fur: number,
  shade: number,
  line: number,
  faintS?: number,
): void {
  poseRabbit(t, motion, flat, faintS);
  const at = (bone: Bone, x: number, y: number) => {
    const o = FIGURE_BONES.indexOf(bone) * 12;
    return {
      x: flat[o]! * x + flat[o + 1]! * y + flat[o + 3]!,
      y: -(flat[o + 4]! * x + flat[o + 5]! * y + flat[o + 7]!),
    };
  };
  const limb = (bone: Bone, points: readonly (readonly [number, number])[], width: number, colour: number): void => {
    for (const [w, c] of [
      [width + 0.05, line],
      [width, colour],
    ] as const) {
      points.forEach(([x, y], i) => {
        const p = at(bone, x, y);
        if (i === 0) g.moveTo(p.x, p.y);
        else g.lineTo(p.x, p.y);
      });
      g.stroke({ width: w, color: c, cap: 'round', join: 'round' });
    }
  };
  const ball = (bone: Bone, x: number, y: number, r: number, colour: number, edge = true): void => {
    const p = at(bone, x, y);
    g.circle(p.x, p.y, r).fill(colour);
    if (edge) g.stroke({ width: 0.03, color: line });
  };
  for (const [ear, colour] of [
    ['wgF', shade],
    ['wgN', fur],
  ] as const)
    limb(
      ear,
      [
        [0.24, 0.6],
        [0.2, 0.86],
      ],
      0.085,
      colour,
    );
  limb('uaF', [[0.17, 0.2] as const, [0.19, 0.035] as const], 0.07, shade);
  limb('ftF', [[-0.22, 0.04] as const, [-0.04, 0.03] as const], 0.07, shade);
  ball('pelvis', -0.37, 0.25, 0.09, 0xffffff);
  limb('pelvis', [[-0.16, 0.24] as const, [0.08, 0.27] as const], 0.4, fur);
  limb('uaN', [[0.17, 0.2] as const, [0.19, 0.035] as const], 0.07, fur);
  ball('thN', -0.15, 0.19, 0.17, fur);
  limb('ftN', [[-0.22, 0.04] as const, [-0.04, 0.03] as const], 0.07, fur);
  ball('head', 0.27, 0.47, 0.18, fur);
  ball('head', 0.33, 0.51, 0.025, 0x16161c, false);
  ball('head', 0.415, 0.46, 0.022, 0xf2a6b6, false);
}
