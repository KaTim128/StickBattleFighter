import type { Graphics } from 'pixi.js';

/**
 * KENSHIRO'S SAYA (owner, 23/12/2026: "always visibly attached to his waist ... Currently the Saya disappears whenever Kenshiro attacks").
 * The scabbard is part of what he wears, not part of the sword: it hangs from the hip in every pose and follows the waist's lean, while the
 * sword is either in it or in his hands.
 */
export interface Point {
  readonly x: number;
  readonly y: number;
}

/** Where the scabbard's mouth is and the unit line of the handle that leaves it (forward and up); the scabbard runs the other way. */
export interface SayaFrame {
  readonly mouth: Point;
  readonly dir: Point;
}

/** The line of the handle when the body stands upright. */
const UPRIGHT: Point = { x: 0.88, y: -0.475 };
/** How much of the body's lean the waist takes with it. */
const WAIST_LEAN_SHARE = 0.5;
/** The scabbard's tip stays this far above the floor, however low he crouches, metres. */
const FLOOR_GAP_M = 0.05;

export function sayaFrame(pelvis: Point, chest: Point, lengthM: number): SayaFrame {
  const lean = Math.atan2(chest.x - pelvis.x, pelvis.y - chest.y) * WAIST_LEAN_SHARE;
  const c = Math.cos(lean);
  const s = Math.sin(lean);
  const turn = (p: Point): Point => ({ x: p.x * c - p.y * s, y: p.x * s + p.y * c });
  const offset = turn({ x: 0.13, y: -0.04 });
  const mouth = { x: pelvis.x + offset.x, y: pelvis.y + offset.y };
  let dir = turn(UPRIGHT);
  // The tip is at mouth - dir × length: crouched or kneeling, the scabbard lies flatter instead of going through the floor.
  const lowest = -FLOOR_GAP_M;
  if (mouth.y - dir.y * lengthM > lowest) {
    const y = Math.min(1, Math.max(-1, (mouth.y - lowest) / lengthM));
    dir = { x: Math.sqrt(1 - y * y), y };
  }
  return { mouth, dir };
}

/**
 * The scabbard itself: glossy black lacquer with the sword's slight curve, a silver mouth and end cap, the knob the cord passes through and
 * the black cord tied round it with its loose loop.
 */
export function drawSaya(g: Graphics, frame: SayaFrame, lengthM: number, o: number, clockS: number): void {
  const { mouth, dir } = frame;
  // The side of the scabbard that faces up.
  const up = dir.x >= 0 ? { x: dir.y, y: -dir.x } : { x: -dir.y, y: dir.x };
  /** A point `back` metres down the scabbard from its mouth, `side` metres above its line. */
  const at = (back: number, side = 0): Point => {
    const t = back / lengthM;
    const bow = -lengthM * 0.035 * 4 * t * (1 - t);
    return { x: mouth.x - dir.x * back + up.x * (side + bow), y: mouth.y - dir.y * back + up.y * (side + bow) };
  };
  const run = (from: number, to: number, side: number, width: number, color: number) => {
    const start = at(from, side);
    g.moveTo(start.x, start.y);
    for (let k = 1; k <= 8; k++) {
      const p = at(from + ((to - from) * k) / 8, side);
      g.lineTo(p.x, p.y);
    }
    g.stroke({ width, color, cap: 'round', join: 'round' });
  };
  run(0, lengthM, 0, 0.056 + o * 2, 0x000000);
  run(0, lengthM, 0, 0.046, 0x14121a);
  run(0.07, lengthM * 0.9, 0.011, 0.008, 0x9a97a8);
  run(0, 0.045, 0, 0.056, 0xc9ced8); // koiguchi
  run(lengthM - 0.05, lengthM, 0, 0.052, 0xaeb3be); // kojiri
  // The cord: three turns round the scabbard at the knob, then a loop hanging loose that sways a little.
  const knob = at(0.15, -0.028);
  g.circle(knob.x, knob.y, 0.022).fill(0x2b2832);
  for (let k = 0; k < 3; k++) {
    const a = at(0.165 + k * 0.022, 0.026);
    const b = at(0.18 + k * 0.022, -0.026);
    g.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ width: 0.014, color: 0x4a4656, cap: 'round' });
  }
  const sway = Math.sin(clockS * 2.1) * 0.012;
  const end = at(0.3, -0.02);
  g.moveTo(knob.x, knob.y)
    .quadraticCurveTo(knob.x - 0.02 + sway, knob.y + 0.16, end.x, end.y)
    .stroke({ width: 0.018, color: 0x000000, cap: 'round' });
  g.moveTo(knob.x, knob.y)
    .quadraticCurveTo(knob.x - 0.02 + sway, knob.y + 0.16, end.x, end.y)
    .stroke({ width: 0.01, color: 0x4a4656, cap: 'round' });
}
