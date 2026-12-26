import type { HandShape } from '../../animation/hands';
import type { BoneLengths } from '../../animation/skeleton';
import { FIGURE_BONES } from './figure-pose';
import RIG from './hand-rig.json';

/**
 * The fingers of a figure. Each hand is modelled open and flat, hanging with its thumb to the front and its palm to the body, and has five bones of its own:
 * the first two fingers and the last two each fold at the knuckles and again at the middle joint, and the thumb swings. `hand-rig.json` holds where the joints
 * are; the modelling scripts read the same file.
 */
export interface HandPose {
  /** Turned about the forearm: + brings the palm down (radians). */
  readonly roll: number;
  /** Bent back at the wrist. */
  readonly wrist: number;
  /** The first two fingers, then the last two: folded at the knuckles, and at the middle joint. */
  readonly fingers: readonly [number, number, number, number];
  /** Where the thumb points: toward its own side, up the forearm, and out of the back of the hand. */
  readonly thumb: readonly [number, number, number];
  /** Drawn back along the forearm, metres, so that a handle runs through the closed fingers. */
  readonly back: number;
  /** Fingers drawn together (1) or fanned out as they are modelled (0). */
  readonly together: number;
}

const deg = (d: number): number => (d * Math.PI) / 180;
const hand = (
  roll: number,
  wrist: number,
  fingers: readonly [number, number, number, number],
  thumb: readonly [number, number, number],
  back = 0,
  together = 0,
): HandPose => ({
  roll: deg(roll),
  wrist: deg(wrist),
  fingers: fingers.map(deg) as [number, number, number, number],
  thumb,
  back,
  together,
});
const ACROSS = [-0.42, -0.62, -0.66] as const;

/** Palms face inwards, to the body and to each other (owner, 26/12/2026); only a push at the opponent and a hand held under something turn. */
export const HAND_POSES: Readonly<Record<HandShape, HandPose>> = {
  fist: hand(8, 0, [84, 98, 88, 102], ACROSS, 0, 1),
  grip: hand(4, 0, [70, 88, 74, 92], ACROSS, 0.026, 1),
  chop: hand(0, 6, [2, 3, 3, 5], [0.12, -0.95, -0.3], 0, 1),
  palm: hand(62, 68, [10, 16, 14, 22], [0.7, -0.62, -0.35]),
  open: hand(4, 6, [6, 16, 12, 24], [0.86, -0.42, -0.3]),
  cup: hand(-52, 14, [16, 30, 20, 38], [0.86, -0.4, -0.3]),
  claw: hand(16, 10, [12, 72, 16, 78], [0.78, -0.52, -0.42]),
  point: hand(4, 0, [2, 3, 90, 102], [-0.3, -0.7, -0.62]),
  loose: hand(0, 0, [26, 34, 36, 44], [0.32, -0.88, -0.36]),
};

/** One hand's pose as plain numbers, so that it can be eased from one shape to the next without making anything new. */
export const HAND_NUMBERS = 11;
export function handNumbers(p: HandPose, out: Float32Array): void {
  out[0] = p.roll;
  out[1] = p.wrist;
  out.set(p.fingers, 2);
  out.set(p.thumb, 6);
  out[9] = p.back;
  out[10] = p.together;
}

/** How quickly fingers close or open: nearly all the way in a tenth of a second. */
const EASE_PER_S = 26;
const wanted = new Float32Array(HAND_NUMBERS);
/** Move `now` toward `shape`; `dtS` null puts it there at once. */
export function easeHand(now: Float32Array, shape: HandShape, dtS: number | null): void {
  handNumbers(HAND_POSES[shape], wanted);
  const k = dtS === null ? 1 : 1 - Math.exp(-EASE_PER_S * dtS);
  for (let i = 0; i < HAND_NUMBERS; i++) now[i]! += (wanted[i]! - now[i]!) * k;
}

/** 3 rows of 4: `out = a · b`. */
function times(a: Float32Array, b: Float32Array, out: Float32Array): void {
  for (let r = 0; r < 3; r++) {
    const [x, y, z, w] = [a[r * 4]!, a[r * 4 + 1]!, a[r * 4 + 2]!, a[r * 4 + 3]!];
    for (let c = 0; c < 4; c++) out[r * 4 + c] = x * b[c]! + y * b[4 + c]! + z * b[8 + c]! + (c === 3 ? w : 0);
  }
}
const spun = new Float32Array(12);
/** A turn `r` (9 numbers, by rows) about the point (x, y, z), then a step up of `up`. */
function about(r: readonly number[], x: number, y: number, z: number, up = 0): Float32Array {
  for (let i = 0; i < 3; i++) {
    const [a, b, c] = [r[i * 3]!, r[i * 3 + 1]!, r[i * 3 + 2]!];
    spun[i * 4] = a;
    spun[i * 4 + 1] = b;
    spun[i * 4 + 2] = c;
    spun[i * 4 + 3] = (i === 0 ? x : i === 1 ? y + up : z) - a * x - b * y - c * z;
  }
  return spun;
}
/** The way fingers fold: a turn about x by `a`, after one of `close` across the palm. */
const fold = (a: number, close = 0): readonly number[] => {
  const [c, s, k, t] = [Math.cos(a), Math.sin(a), Math.cos(close), Math.sin(close)];
  return [k, -t, 0, c * t, c * k, -s, s * t, s * k, c];
};
/** The shortest turn that takes the unit vector `a` to `b`. */
function swing(a: readonly number[], b: readonly number[]): readonly number[] {
  const [vx, vy, vz] = [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
  const c = a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
  const h = 1 / Math.max(1e-3, 1 + c);
  return [
    c + h * vx * vx,
    h * vx * vy - vz,
    h * vx * vz + vy,
    h * vx * vy + vz,
    c + h * vy * vy,
    h * vy * vz - vx,
    h * vx * vz - vy,
    h * vy * vz + vx,
    c + h * vz * vz,
  ];
}
const unit = (x: number, y: number, z: number): readonly number[] => {
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
};

const SIDES = [
  { k: 'N', side: 1 },
  { k: 'F', side: -1 },
] as const;
const SLOTS = SIDES.map(({ k }) => {
  const at = (name: string): number => FIGURE_BONES.indexOf(`${name}${k}` as (typeof FIGURE_BONES)[number]) * 12;
  return { ha: at('ha'), f1: at('f1'), f2: at('f2'), g1: at('g1'), g2: at('g2'), tm: at('tm') };
});
/** Half the width between the wrists as they are modelled. */
const WRIST_Z = 0.187;
/** How far each pair of fingers turns to lie beside the other, radians. */
const CLOSE = 0.13;

/** Turn and close the hands of a posed figure: `hands` are the near and the far one's numbers, `size` how large its hands were modelled. */
export function poseHands(
  hands: readonly [Float32Array, Float32Array],
  rest: BoneLengths,
  size: number,
  out: Float32Array,
): void {
  const wristY = rest.thigh + rest.shin + rest.spine - rest.upperArm - rest.foreArm;
  for (const [i, { side }] of SIDES.entries()) {
    const slot = SLOTS[i]!;
    const h = hands[i]!;
    const z = WRIST_Z * side;
    const at = (o: number): Float32Array => out.subarray(o, o + 12);
    const put = (from: number, turn: Float32Array, to: number): void => {
      times(at(from), turn, scratch);
      out.set(scratch, to);
    };
    // Bent back at the wrist, then turned with the forearm.
    const [cr, sr] = [Math.cos(h[0]! * side), Math.sin(h[0]! * side)];
    const [cw, sw] = [Math.cos(-h[1]! * side), Math.sin(-h[1]! * side)];
    put(slot.ha, about([cr, sr * sw, sr * cw, 0, cw, -sw, -sr, cr * sw, cr * cw], 0, wristY, z, h[9]! * size), slot.ha);
    const knuckle = wristY - RIG.knuckleM * size;
    const joint = knuckle - RIG.jointM * size;
    put(slot.ha, about(fold(h[2]! * side, -CLOSE * h[10]!), 0, knuckle, z), slot.f1);
    put(slot.f1, about(fold(h[3]! * side), 0, joint, z), slot.f2);
    put(slot.ha, about(fold(h[4]! * side, CLOSE * h[10]!), 0, knuckle, z), slot.g1);
    put(slot.g1, about(fold(h[5]! * side), 0, joint, z), slot.g2);
    const [tx, ty, tz] = RIG.thumbAt as [number, number, number];
    const [dx, dy, dz] = RIG.thumbDir as [number, number, number];
    put(
      slot.ha,
      about(
        swing(unit(dx, dy, dz * side), unit(h[6]!, h[7]!, h[8]! * side)),
        tx * size,
        wristY + ty * size,
        z + tz * size * side,
      ),
      slot.tm,
    );
  }
}
const scratch = new Float32Array(12);
