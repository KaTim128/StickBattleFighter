import type { BoneLengths, Point, SolvedSkeleton } from '../../animation/skeleton';
import { footFrame } from '../foot-frame';

/** The bones a fighter's body hangs on, in the order of the baked files (`scripts/models/person.mjs`). N is the near side, F the far. */
export const FIGURE_BONES = [
  'pelvis',
  'chest',
  'head',
  'uaN',
  'faN',
  'haN',
  'uaF',
  'faF',
  'haF',
  'thN',
  'shN',
  'ftN',
  'thF',
  'shF',
  'ftF',
  'clA',
  'clB',
  'cape',
  'lua',
  'lfa',
  'lha',
  'luaF',
  'lfaF',
  'lhaF',
  'wgN',
  'wgF',
  'jaw',
  'hair',
] as const;

/** How far the body is turned toward the viewer from a pure side view, and how far down the camera looks. */
export const FIGURE_VIEW = { turnRad: 0.6, pitchRad: 0.32 } as const;
const CT = Math.cos(FIGURE_VIEW.turnRad);
const ST = Math.sin(FIGURE_VIEW.turnRad);
const CP = Math.cos(FIGURE_VIEW.pitchRad);
const SP = Math.sin(FIGURE_VIEW.pitchRad);

/** Half the width between the shoulders and between the hips, metres (the same numbers the bodies are modelled with). */
const SHOULDER = 0.175;
const HIP = 0.085;
/** How far below the shoulders a second pair of arms is modelled. */
const LOWER_ARMS_M = 0.17;
/** The chest opens toward the viewer by this much, and follows the fists round: this much turn for each metre the near fist is ahead of the far one. */
const OPEN = 0.4;
const TWIST = 0.5;
const MAX_TWIST = 0.55;

type V = [number, number, number];

/** How a winged body holds its wings: how far open (0 folded, 1 spread) and how far they are lifted from their modelled rest, radians. */
export interface WingPose {
  readonly spread: number;
  readonly lift: number;
}

/** What moves on a body besides its skeleton. */
export interface PartPose {
  readonly wings: WingPose;
  /** How far a hinged jaw has dropped, and how far long hair or ribbons have swung back, radians. */
  readonly jaw: number;
  readonly hair: number;
  /** How far the shoulders round forward over the spine, radians; the hips tuck under by a part of it. */
  readonly stoop: number;
  /** Metres a great belly holds the arms out to the sides, so that a hand hanging beside it is never lost inside it. */
  readonly girth?: number;
  /** The head tossed back (positive) or bowed, radians, taking its jaw and hair along. */
  readonly nod?: number;
  readonly tail?: TailPose;
}
/** A tail in three parts, each turned where it joins the last: lifted and swept to the side, radians. It hangs on the bones of the second near arm, which nothing with a tail has. */
export interface TailPose {
  readonly lift: readonly [number, number, number];
  readonly sweep: readonly [number, number, number];
}
/** Where a tail's parts join, metres behind the hips and up from them. */
export const TAIL_AT = [
  [-0.08, 0.03],
  [-0.42, -0.1],
  [-0.7, -0.36],
] as const;
const RESTING: PartPose = { wings: { spread: 0.3, lift: 0 }, jaw: 0, hair: 0, stoop: 0 };
/** Where the jaw hinges and where hair is tied, in head radii from the middle of the head. */
export const JAW_AT = [0.1, -0.3] as const;
export const HAIR_AT = [-0.45, 0.85] as const;

/** Body space (x forward, y up, z toward the near side) → the figure's own drawing plane (x forward, y DOWN) plus depth toward the viewer. */
export function toDrawing(p: Readonly<V>): { x: number; y: number; depth: number } {
  const near = p[0] * ST + p[2] * CT;
  return { x: p[0] * CT - p[2] * ST, y: -(p[1] * CP - near * SP), depth: near * CP + p[1] * SP };
}

/** The body-space point `z` metres to the near side that is drawn exactly on `at`. */
function through(at: Point, z: number): V {
  const x = (at.x + z * ST) / CT;
  return [x, (-at.y + (x * ST + z * CT) * SP) / CP, z];
}

/** Where a point fixed to a bone is drawn, given as it was modelled. */
export function drawnAt(bones: Float32Array, name: (typeof FIGURE_BONES)[number], p: V): Point {
  const m = bones.subarray(FIGURE_BONES.indexOf(name) * 12);
  const row = (r: number): number => m[r * 4]! * p[0] + m[r * 4 + 1]! * p[1] + m[r * 4 + 2]! * p[2] + m[r * 4 + 3]!;
  const [x, y, z] = [row(0), row(1), row(2)];
  return { x: x * CT - z * ST, y: -(y * CP) + (x * ST + z * CT) * SP };
}

/** How far down the drawing the floor lies under the point drawn at `x`, on the body's middle plane: what is nearer the viewer stands lower. */
export const floorAt = (x: number): number => (x / CT) * ST * SP;

/** The point on the body's middle plane drawn at `at`, moved `z` to the near side: its drawing shifts as a real shoulder's would. */
function beside(at: Point, z: number): V {
  const p = through(at, 0);
  return [p[0], p[1], z];
}

/** Where on the drawing plane a rigid thing lies. Angles as drawn: 0 points forward (+x), y runs DOWN. */
export interface Lay {
  readonly x: number;
  readonly y: number;
  /** The way its own +x points, radians. */
  readonly angle: number;
  /** Size along its length and across it. */
  readonly long?: number;
  readonly wide?: number;
  /** Turned about its own length, so its upper side shows, and about its own upright, so it faces toward the viewer. */
  readonly roll?: number;
  readonly yaw?: number;
  /** How far toward the viewer, metres (see `depthBeside`). */
  readonly depth?: number;
}

/** The transform (3 rows of 4) that draws a thing modelled lying along +x exactly along `at` on the drawing plane. */
export function layFlat(at: Lay, out: Float32Array, slot: number): void {
  const { long = 1, wide = 1, roll = 0, yaw = 0, depth = 0 } = at;
  const [ca, sa] = [Math.cos(at.angle), -Math.sin(at.angle)];
  const [cr, sr] = [Math.cos(roll), Math.sin(roll)];
  const [cy, sy] = [Math.cos(yaw), Math.sin(yaw)];
  // Its own axes as seen: rolled, turned to the viewer, then swung round on the drawing plane.
  const seen = (x: number, y: number, z: number): V => {
    const [y1, z1] = [y * cr - z * sr, y * sr + z * cr];
    const [x2, z2] = [x * cy - z1 * sy, x * sy + z1 * cy];
    return [x2 * ca - y1 * sa, x2 * sa + y1 * ca, z2];
  };
  const body = ([x, y, z]: V): V => [
    CT * x - SP * ST * y + CP * ST * z,
    CP * y + SP * z,
    -ST * x - SP * CT * y + CP * CT * z,
  ];
  const [ax, ay, az] = [body(seen(long, 0, 0)), body(seen(0, wide, 0)), body(seen(0, 0, wide))];
  const o = body([at.x, -at.y, depth]);
  for (let r = 0; r < 3; r++) out.set([ax[r]!, ay[r]!, az[r]!, o[r]!], slot * 12 + r * 4);
}

/** Shrink the near hand to `k` of its size where it is, so that a modelled hand put over it covers it. */
export function shrinkHand(hand: Point, k: number, out: Float32Array): void {
  const to = through(hand, 0.12);
  const at = FIGURE_BONES.indexOf('haN') * 12;
  for (let r = 0; r < 3; r++) {
    const row = at + r * 4;
    for (let c = 0; c < 3; c++) out[row + c]! *= k;
    out[row + 3] = to[r]! + (out[row + 3]! - to[r]!) * k;
  }
}

/** How near the viewer a thing worn `z` metres to the near side of the body is, at this drawn point. */
export const depthBeside = (at: Point, z: number): number => toDrawing(through(at, z)).depth;

const mix = (a: V, b: V, t: number): V => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

/**
 * Bone transforms (3 rows of 4 numbers each) for a solved skeleton. The fists are drawn exactly on the skeleton's own fist points and the feet almost
 * so; shoulders and hips spread to either side as a body turned a little toward the viewer.
 */
export function poseBones(s: SolvedSkeleton, bones: BoneLengths, out: Float32Array, parts: PartPose = RESTING): void {
  const { wings, nod = 0, girth = 0 } = parts;
  // `bones` are the ones the body was MODELLED with: a fighter with longer limbs stretches it, joint to joint.
  const hipY = bones.thigh + bones.shin;
  const chestY = hipY + bones.spine;
  let slot = 0;
  /** `to = origin + X·(p − rest)`, with the bone's own axes `ax`, `ay`, `az`. */
  const put = (rest: V, origin: V, ax: V, ay: V, az: V): void => {
    for (let r = 0; r < 3; r++) {
      const o = slot * 12 + r * 4;
      const [a, b, c] = [ax[r]!, ay[r]!, az[r]!];
      out[o] = a;
      out[o + 1] = b;
      out[o + 2] = c;
      out[o + 3] = origin[r]! - a * rest[0] - b * rest[1] - c * rest[2];
    }
    slot++;
  };
  /** A frame whose up is `up` (kept at its own length `k`), its forward as near `fwd` as it can be. */
  const frame = (rest: V, origin: V, up: V, k: number, fwd: V): void => {
    const l = Math.hypot(...up) || 1;
    const y: V = [up[0] / l, up[1] / l, up[2] / l];
    const d = fwd[0] * y[0] + fwd[1] * y[1] + fwd[2] * y[2];
    let x: V = [fwd[0] - y[0] * d, fwd[1] - y[1] * d, fwd[2] - y[2] * d];
    const m = Math.hypot(...x) || 1;
    x = [x[0] / m, x[1] / m, x[2] / m];
    const z: V = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
    put(rest, origin, x, [y[0] * k, y[1] * k, y[2] * k], z);
  };

  const pelvis = through(s.pelvis, 0);
  const chest = through(s.chest, 0);
  const head = through(s.head, 0);
  const spine: V = [chest[0] - pelvis[0], chest[1] - pelvis[1], 0];
  const spineK = Math.hypot(...spine) / bones.spine;
  const reach = s.armFront[2].x - s.armBack[2].x;
  const twist = Math.max(-MAX_TWIST, Math.min(MAX_TWIST, reach * TWIST - OPEN));
  const chestFwd: V = [Math.cos(twist), 0, -Math.sin(twist)];
  const bend = (a: number): V => [
    spine[0] * Math.cos(a) - spine[1] * Math.sin(a),
    spine[0] * Math.sin(a) + spine[1] * Math.cos(a),
    0,
  ];
  // Up is negative y: a positive turn of the up line carries the shoulders forward.
  frame([0, hipY, 0], pelvis, bend(-parts.stoop * 0.6), spineK, [Math.cos(twist * 0.3), 0, -Math.sin(twist * 0.3)]);
  frame([0, chestY, 0], chest, bend(parts.stoop), spineK, chestFwd);
  // The head stays level however far the body leans, as it always has (owner, 25/12/2026): he keeps his face to his opponent through every kick and swing.
  frame([0, chestY + bones.neck + bones.headRadius, 0], head, [-Math.sin(nod), Math.cos(nod), 0], 1, [
    Math.cos(nod),
    Math.sin(nod),
    0,
  ]);

  const arm = (limb: readonly [Point, Point, Point], side: 1 | -1, drop = 0): void => {
    // The shoulders are carried round with the chest.
    const w = SHOULDER * side;
    const root = drop > 0 ? through(limb[0], 0) : chest;
    const shoulder: V = [root[0] + Math.sin(twist) * w, root[1], Math.cos(twist) * w];
    const hand = through(limb[2], w * 0.72 + girth * side);
    const out = w * 1.16 + girth * 0.6 * side;
    const elbow = mix(beside(limb[1], out), through(limb[1], out), 0.5);
    const z = (SHOULDER + 0.012) * side;
    const top = chestY - drop;
    const elbowY = top - bones.upperArm;
    const up1: V = [shoulder[0] - elbow[0], shoulder[1] - elbow[1], shoulder[2] - elbow[2]];
    const up2: V = [elbow[0] - hand[0], elbow[1] - hand[1], elbow[2] - hand[2]];
    // The front of an arm is the side it folds toward, so the elbow points the right way however it is raised.
    const f1 = armFront(up1);
    const f2 = armFront(up2);
    frame([0, top, w], shoulder, up1, Math.hypot(...up1) / bones.upperArm, f1);
    frame([0, elbowY, z], elbow, up2, Math.hypot(...up2) / bones.foreArm, f2);
    frame([0, elbowY - bones.foreArm, z], hand, up2, 1, f2);
  };
  arm(s.armFront, 1);
  arm(s.armBack, -1);

  const leg = (limb: readonly [Point, Point, Point], side: 1 | -1): void => {
    const w = HIP * side;
    const hip: V = [pelvis[0], pelvis[1], w];
    const knee = mix(beside(limb[1], w * 1.1), through(limb[1], w * 1.1), 0.35);
    const ankle = mix(beside(limb[2], w), through(limb[2], w), 0.35);
    const up1: V = [hip[0] - knee[0], hip[1] - knee[1], hip[2] - knee[2]];
    const up2: V = [knee[0] - ankle[0], knee[1] - ankle[1], knee[2] - ankle[2]];
    frame([0, hipY, w], hip, up1, Math.hypot(...up1) / bones.thigh, armFront(up1));
    frame([0, bones.shin, w], knee, up2, Math.hypot(...up2) / bones.shin, armFront(up2));
    // The boot stays flat until the shin leans far, exactly as in the 2D figure.
    const [k, a] = [limb[1], limb[2]];
    const l = Math.hypot(a.x - k.x, a.y - k.y) || 1;
    const at = footFrame({ x: 0, y: 0 }, (a.x - k.x) / l, (a.y - k.y) / l, s.toes);
    const toe = at(1, 0);
    frame([0, 0, w], ankle, [toe.y, toe.x, 0], 1, [toe.x, -toe.y, 0]);
  };
  leg(s.legFront, 1);
  leg(s.legBack, -1);

  // Cloth hangs from the waist: its front is pushed out by whichever leg is ahead, its back by the one behind, and it never folds up past the hip.
  const reachOf = (limb: readonly [Point, Point, Point]): number => limb[1].x + limb[2].x;
  const [ahead, behind] = reachOf(s.legFront) >= reachOf(s.legBack) ? [s.legFront, s.legBack] : [s.legBack, s.legFront];
  for (const limb of [ahead, behind]) {
    const to = mix(through(limb[1], 0), through(limb[2], 0), limb === ahead ? 0.08 : 0.5);
    const down: V = [pelvis[0] - to[0], Math.max(0.2, pelvis[1] - to[1]), 0];
    const k = Math.max(
      0.7,
      Math.min(1.08, Math.hypot(...down) / (bones.thigh + bones.shin * (limb === ahead ? 0.08 : 0.5))),
    );
    frame([0, hipY, 0], pelvis, down, k, armFront(down));
  }
  // A cape falls straight from the shoulders and leans a little with the back.
  const back: V = [spine[0] * 0.4, spine[1] * 0.4 + bones.spine * 0.6, 0];
  frame([0, chestY, 0], chest, back, 1, chestFwd);
  // A second pair of arms, unused by a body that has none.
  arm(s.armFront2 ?? s.armFront, 1, LOWER_ARMS_M);
  arm(s.armBack2 ?? s.armBack, -1, LOWER_ARMS_M);
  // Wings turn about their roots between the shoulder blades: folded they hang down the back, spread they rise and reach out.
  for (const side of [1, -1] as const) {
    const lift = wings.lift + (side > 0 ? 0 : 0.12);
    const open = Math.max(0, wings.spread);
    const [cl, sl] = [Math.cos(lift), Math.sin(lift)];
    const k = 0.8 + 0.35 * open;
    const y = chestY - 0.03;
    const w = 0.06 * side;
    const f = chestFwd;
    const at = (x: number, up: number, z: number): V => [
      f[0] * x - f[2] * z + (spine[0] / bones.spine / spineK) * up,
      up,
      f[2] * x + f[0] * z,
    ];
    const root = at(-0.1, -0.03, w);
    put(
      [-0.1, y, w],
      [chest[0] + root[0], chest[1] + root[1], root[2]],
      at(cl * k, sl * k, 0),
      at(-sl * k, cl * k, 0),
      at(0, 0, 0.7 + 0.5 * open),
    );
  }
  // A jaw and hanging hair turn about their own points on the level head.
  const headY = chestY + bones.neck + bones.headRadius;
  for (const [[ax, ay], turn] of [
    [JAW_AT, -parts.jaw],
    [HAIR_AT, -parts.hair],
  ] as const) {
    const [x, y] = [ax * bones.headRadius, ay * bones.headRadius];
    const [c, sn] = [Math.cos(turn + nod), Math.sin(turn + nod)];
    const [cn, nn] = [Math.cos(nod), Math.sin(nod)];
    const at: V = [head[0] + x * cn - y * nn, head[1] + x * nn + y * cn, 0];
    put([x, headY + y, 0], at, [c, sn, 0], [-sn, c, 0], [0, 0, 1]);
  }
  if (parts.tail) hangTail(parts.tail, hipY, out);
}

/** Each part of the tail turned about its joint, carried by the part before it and the first one by the hips. */
function hangTail(tail: TailPose, hipY: number, out: Float32Array): void {
  let from = 0;
  for (const [i, [x, up]] of TAIL_AT.entries()) {
    const slot = FIGURE_BONES.indexOf('lua') + i;
    const [cl, sl] = [Math.cos(-tail.lift[i]!), Math.sin(-tail.lift[i]!)];
    const [cs, ss] = [Math.cos(tail.sweep[i]!), Math.sin(tail.sweep[i]!)];
    // Lifted in the upright plane, then swept round.
    const turn = [cs * cl, -cs * sl, ss, sl, cl, 0, -ss * cl, ss * sl, cs];
    const at = [x, hipY + up, 0];
    for (let r = 0; r < 3; r++) {
      const m = out.subarray(from * 12 + r * 4, from * 12 + r * 4 + 4);
      const row = [0, 1, 2].map((c) => m[0]! * turn[c]! + m[1]! * turn[c + 3]! + m[2]! * turn[c + 6]!);
      const o = m[0]! * at[0]! + m[1]! * at[1]! + m[2]! * at[2]! + m[3]!;
      out.set([...row, o - row[0]! * at[0]! - row[1]! * at[1]! - row[2]! * at[2]!], slot * 12 + r * 4);
    }
    from = slot;
  }
}

/** The forward side of a limb whose own up is `up`: a quarter turn in the plane it swings in. */
function armFront(up: V): V {
  return [up[1], -up[0], 0];
}
