import type { Graphics } from 'pixi.js';

type Point = { x: number; y: number };

/**
 * What Inkmaster's people carry, drawn along the forearm in the world's metre units (x forward, y down): his oversized calligraphy
 * brush, and the ink clones' sword and bow. All black ink and dark lacquered wood with pale highlights, so they read against any floor.
 */

const INK_BLACK = 0x07070a;
const INK_WET = 0x24242c;
const PALE = 0xf2eee3;
const WOOD = 0x3a2416;
const WOOD_LIT = 0x6b4426;
const GOLD = 0xb99347;

/** A unit vector along `from -> to`, then turned `liftRad` radians up the screen (negative y). */
function along(from: Point, to: Point, liftRad: number): { ux: number; uy: number } {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const l = Math.hypot(dx, dy) || 1;
  const c = Math.cos(-liftRad);
  const s = Math.sin(-liftRad);
  const bx = dx / l;
  const by = dy / l;
  return { ux: bx * c - by * s, uy: bx * s + by * c };
}

/**
 * The calligraphy brush, taller than he is: a long dark wooden handle with a gold ferrule and a full black bristle head that flows
 * to a fine point and drips. `wet` (0..1) is how much ink the bristles are carrying; the drops fall as he moves.
 */
export function drawInkBrush(
  g: Graphics,
  rear: Point,
  front: Point,
  o: number,
  t: number,
  wet = 1,
): { tip: Point; inner: Point } {
  // Held in both hands near the middle of the handle, a hand's width of space between them: the line runs rear hand -> front hand,
  // and the handle reaches 0.5 m behind the rear hand and the bristles stand beyond the front hand.
  const dx = front.x - rear.x;
  const dy = front.y - rear.y;
  const dl = Math.hypot(dx, dy) || 1;
  const ux = dx / dl;
  const uy = dy / dl;
  const nx = -uy;
  const ny = ux;
  const hand = front;
  const at = (k: number, side = 0): Point => ({ x: hand.x + ux * k + nx * side, y: hand.y + uy * k + ny * side });
  const butt = at(-0.5 - dl);
  const ferrule = at(0.62);
  // The handle: dark lacquered wood, a pale highlight along its lit side, two gold bands.
  g.moveTo(butt.x, butt.y)
    .lineTo(ferrule.x, ferrule.y)
    .stroke({ width: 0.052 + o * 2, color: INK_BLACK, cap: 'round' });
  g.moveTo(butt.x, butt.y).lineTo(ferrule.x, ferrule.y).stroke({ width: 0.04, color: WOOD, cap: 'round' });
  g.moveTo(at(-0.46, -0.012).x, at(-0.46, -0.012).y)
    .lineTo(at(0.58, -0.012).x, at(0.58, -0.012).y)
    .stroke({ width: 0.011, color: WOOD_LIT, alpha: 0.8, cap: 'round' });
  for (const k of [-0.44 - dl, 0.54]) {
    g.moveTo(at(k, -0.026).x, at(k, -0.026).y)
      .lineTo(at(k, 0.026).x, at(k, 0.026).y)
      .stroke({ width: 0.016, color: GOLD, cap: 'round' });
  }
  // The ferrule: a short gold collar where the bristles begin.
  g.moveTo(at(0.6, 0).x, at(0.6, 0).y)
    .lineTo(at(0.72, 0).x, at(0.72, 0).y)
    .stroke({ width: 0.062 + o * 2, color: INK_BLACK, cap: 'butt' });
  g.moveTo(at(0.6, 0).x, at(0.6, 0).y)
    .lineTo(at(0.72, 0).x, at(0.72, 0).y)
    .stroke({ width: 0.05, color: GOLD, cap: 'butt' });
  // The bristles: a plump, flowing teardrop of black, swaying a little with the clock, ending in a fine point.
  const sway = Math.sin(t * 5.2) * 0.012;
  const len = 0.5;
  const tip = at(0.72 + len, sway * 3);
  const head = [
    at(0.72, -0.04),
    at(0.84, -0.075 + sway),
    at(1.0, -0.05 + sway * 1.4),
    tip,
    at(1.0, 0.052 + sway),
    at(0.84, 0.078),
    at(0.72, 0.04),
  ];
  const flat = head.flatMap((p) => [p.x, p.y]);
  g.poly(flat).fill(INK_BLACK);
  g.poly(flat).stroke({ width: o * 1.4 + 0.004, color: INK_BLACK, join: 'round' });
  // Glints of wet ink along the bristles, and the strands that part at the tip.
  g.moveTo(at(0.78, -0.035).x, at(0.78, -0.035).y)
    .quadraticCurveTo(at(0.94, -0.04).x, at(0.94, -0.04).y, at(1.1, -0.006).x, at(1.1, -0.006).y)
    .stroke({ width: 0.007, color: PALE, alpha: 0.35 + 0.25 * wet, cap: 'round' });
  g.moveTo(at(0.78, 0.03).x, at(0.78, 0.03).y)
    .quadraticCurveTo(at(0.94, 0.04).x, at(0.94, 0.04).y, at(1.14, 0.012).x, at(1.14, 0.012).y)
    .stroke({ width: 0.006, color: INK_WET, alpha: 0.9, cap: 'round' });
  drawInkDrips(g, tip, t);
  // Both gripping hands.
  for (const h of [front, rear]) {
    g.circle(h.x, h.y, 0.046 + o).fill(INK_BLACK);
    g.circle(h.x, h.y, 0.036).fill(0x22222a);
  }
  return { tip, inner: at(0.75) };
}

/** Drops falling from the point of the brush, on a loop. */
export function drawInkDrips(g: Graphics, tip: Point, t: number): void {
  for (let i = 0; i < 2; i++) {
    const p = (t * 0.9 + i * 0.5) % 1;
    g.ellipse(tip.x + 0.01 * i, tip.y + p * p * 0.42, 0.011, 0.016 + p * 0.012).fill({
      color: INK_BLACK,
      alpha: 1 - p,
    });
  }
}

/** How far an ink sword points up from the forearm. */
const INK_SWORD_LIFT_RAD = (30 * Math.PI) / 180;

/** An ink sword: a slim black blade with a pale edge and a wrapped grip. */
export function drawInkSword(g: Graphics, elbow: Point, hand: Point, o: number): { tip: Point; inner: Point } {
  const { ux, uy } = along(elbow, hand, INK_SWORD_LIFT_RAD);
  const nx = -uy;
  const ny = ux;
  const at = (k: number, side = 0): Point => ({ x: hand.x + ux * k + nx * side, y: hand.y + uy * k + ny * side });
  const len = 0.78;
  g.moveTo(at(-0.1).x, at(-0.1).y)
    .lineTo(at(0.05).x, at(0.05).y)
    .stroke({ width: 0.044 + o * 2, color: INK_BLACK, cap: 'round' });
  g.moveTo(at(-0.1).x, at(-0.1).y).lineTo(at(0.05).x, at(0.05).y).stroke({ width: 0.032, color: WOOD, cap: 'round' });
  g.moveTo(at(0.05, -0.07).x, at(0.05, -0.07).y)
    .lineTo(at(0.05, 0.07).x, at(0.05, 0.07).y)
    .stroke({ width: 0.026 + o * 2, color: INK_BLACK, cap: 'round' });
  const blade = [
    at(0.07, -0.026),
    at(0.07 + len * 0.55, -0.032),
    at(0.07 + len, 0),
    at(0.07 + len * 0.55, 0.026),
    at(0.07, 0.024),
  ];
  const flat = blade.flatMap((p) => [p.x, p.y]);
  g.poly(flat).fill(INK_BLACK);
  g.poly(flat).stroke({ width: o * 1.3 + 0.004, color: INK_BLACK, join: 'round' });
  g.moveTo(at(0.09, -0.012).x, at(0.09, -0.012).y)
    .lineTo(at(0.07 + len * 0.9, -0.004).x, at(0.07 + len * 0.9, -0.004).y)
    .stroke({ width: 0.008, color: PALE, alpha: 0.85, cap: 'round' });
  g.circle(hand.x, hand.y, 0.04 + o).fill(INK_BLACK);
  return { tip: at(0.07 + len), inner: at(0.1) };
}

/** How far ahead of its ends the bow's middle stands, and half its length, metres; `draw` (0..1) bends it deeper and brings its ends together. */
const BOW = { bellyM: 0.155, halfM: 0.5 } as const;
export interface BowBend {
  readonly long: number;
  readonly wide: number;
  /** Midway between its ends. */
  readonly middle: Point;
}
export function bowBend(grip: Point, angle: number, draw: number): BowBend {
  const long = 1 + 0.55 * draw;
  const back = BOW.bellyM * long;
  return {
    long,
    wide: 1 - 0.14 * draw,
    middle: { x: grip.x - Math.cos(angle) * back, y: grip.y - Math.sin(angle) * back },
  };
}

/**
 * The ink archer's bow, held by its middle at `grip` and aimed along `angle`: the string, straight from end to end at rest and drawn to the fingers at
 * `nock` while they have it, and the arrow on it, its head past the bow. The bow itself is a solid model when `stringOnly`.
 */
export function drawInkBow(
  g: Graphics,
  grip: Point,
  angle: number,
  o: number,
  draw: number,
  nock: Point | null,
  stringOnly = false,
): void {
  const { middle, long, wide } = bowBend(grip, angle, draw);
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const at = (x: number, y: number): Point => ({ x: middle.x + c * x - s * y, y: middle.y + s * x + c * y });
  const half = BOW.halfM * wide;
  const [top, bottom] = [at(-0.02 * long, -half), at(-0.02 * long, half)];
  if (!stringOnly) {
    const belly = at(BOW.bellyM * 2 * long, 0);
    for (const [width, color] of [
      [0.044 + o * 2, INK_BLACK],
      [0.03, WOOD],
    ] as const)
      g.moveTo(top.x, top.y)
        .quadraticCurveTo(belly.x, belly.y, bottom.x, bottom.y)
        .stroke({ width, color, cap: 'round' });
    g.circle(grip.x, grip.y, 0.04 + o).fill(INK_BLACK);
  }
  const string = nock ?? at(-0.02 * long, 0);
  g.moveTo(top.x, top.y)
    .lineTo(string.x, string.y)
    .lineTo(bottom.x, bottom.y)
    .stroke({ width: 0.009, color: PALE, alpha: 0.95, cap: 'round', join: 'round' });
  if (!nock) return;
  const tip = { x: grip.x + c * 0.16, y: grip.y + s * 0.16 };
  const [dx, dy] = [tip.x - nock.x, tip.y - nock.y];
  const l = Math.hypot(dx, dy) || 1;
  const [ux, uy] = [dx / l, dy / l];
  g.moveTo(nock.x, nock.y).lineTo(tip.x, tip.y).stroke({ width: 0.026, color: PALE, alpha: 0.55, cap: 'round' });
  g.moveTo(nock.x, nock.y).lineTo(tip.x, tip.y).stroke({ width: 0.018, color: INK_BLACK, cap: 'round' });
  g.poly([
    tip.x - uy * 0.034,
    tip.y + ux * 0.034,
    tip.x + ux * 0.09,
    tip.y + uy * 0.09,
    tip.x + uy * 0.034,
    tip.y - ux * 0.034,
  ])
    .fill(INK_BLACK)
    .stroke({ width: 0.006, color: PALE, alpha: 0.6 });
  // Two feathers just ahead of the fingers.
  for (const side of [-1, 1])
    g.moveTo(nock.x + ux * 0.13, nock.y + uy * 0.13)
      .lineTo(nock.x + ux * 0.05 - uy * 0.035 * side, nock.y + uy * 0.05 + ux * 0.035 * side)
      .stroke({ width: 0.014, color: PALE, alpha: 0.8, cap: 'round' });
}

/**
 * The Ink Spear: the brush grown into a long spear. `form` (0..1) is how far the change has gone: the dark lacquered shaft stretches
 * out past the front hand, the bristles harden into a long leaf-shaped blade of black ink with a pale edge, and a red tassel and
 * wisps of living ink stream from the socket. Held the way the brush is, along the line from the rear hand to the front hand.
 */
export function drawInkSpear(
  g: Graphics,
  rear: Point,
  front: Point,
  o: number,
  t: number,
  form: number,
): { tip: Point; inner: Point } {
  const dx = front.x - rear.x;
  const dy = front.y - rear.y;
  const dl = Math.hypot(dx, dy) || 1;
  const ux = dx / dl;
  const uy = dy / dl;
  const nx = -uy;
  const ny = ux;
  const at = (k: number, side = 0): Point => ({ x: front.x + ux * k + nx * side, y: front.y + uy * k + ny * side });
  const reach = 0.62 + 0.85 * form; // the shaft grows
  const butt = at(-0.5 - dl);
  const socket = at(reach);
  // The shaft: dark lacquered wood with a pale lit edge and gold bands.
  g.moveTo(butt.x, butt.y)
    .lineTo(socket.x, socket.y)
    .stroke({ width: 0.056 + o * 2, color: INK_BLACK, cap: 'round' });
  g.moveTo(butt.x, butt.y).lineTo(socket.x, socket.y).stroke({ width: 0.042, color: WOOD, cap: 'round' });
  g.moveTo(at(-0.46, -0.013).x, at(-0.46, -0.013).y)
    .lineTo(at(reach - 0.04, -0.013).x, at(reach - 0.04, -0.013).y)
    .stroke({ width: 0.011, color: WOOD_LIT, alpha: 0.8, cap: 'round' });
  for (const k of [-0.44 - dl, reach * 0.5, reach - 0.08]) {
    g.moveTo(at(k, -0.028).x, at(k, -0.028).y)
      .lineTo(at(k, 0.028).x, at(k, 0.028).y)
      .stroke({ width: 0.016, color: GOLD, cap: 'round' });
  }
  // The blade: a long leaf of black ink with a pale cutting edge, flowing like a brush stroke that has set hard.
  const bl = 0.3 + 0.35 * form;
  const wob = Math.sin(t * 6) * 0.008;
  const tip = at(reach + bl, wob);
  const blade = [
    at(reach, -0.03),
    at(reach + bl * 0.3, -0.085 - wob),
    at(reach + bl * 0.7, -0.05),
    tip,
    at(reach + bl * 0.7, 0.05),
    at(reach + bl * 0.3, 0.088 + wob),
    at(reach, 0.03),
  ];
  const flat = blade.flatMap((p) => [p.x, p.y]);
  g.poly(flat).fill(INK_BLACK);
  g.poly(flat).stroke({ width: o * 1.4 + 0.004, color: INK_BLACK, join: 'round' });
  g.moveTo(at(reach + 0.02, -0.02).x, at(reach + 0.02, -0.02).y)
    .lineTo(tip.x, tip.y)
    .stroke({ width: 0.009, color: PALE, alpha: 0.85, cap: 'round' });
  g.moveTo(at(reach + 0.02, 0.02).x, at(reach + 0.02, 0.02).y)
    .lineTo(tip.x, tip.y)
    .stroke({ width: 0.006, color: INK_WET, alpha: 0.9, cap: 'round' });
  // A red tassel at the socket, and living wisps of ink streaming back from the blade.
  for (let i = 0; i < 3; i++) {
    const s = Math.sin(t * 7 + i * 1.3) * 0.03;
    g.moveTo(socket.x, socket.y)
      .quadraticCurveTo(
        at(reach - 0.1, (i - 1) * 0.05 + s).x,
        at(reach - 0.1, (i - 1) * 0.05 + s).y,
        at(reach - 0.2, (i - 1) * 0.07 + s * 2).x,
        at(reach - 0.2, (i - 1) * 0.07 + s * 2).y,
      )
      .stroke({ width: 0.012, color: 0xb01c24, alpha: 0.9, cap: 'round' });
  }
  for (let i = 0; i < 5; i++) {
    const p = (t * 1.4 + i * 0.2) % 1;
    const w = at(reach + 0.1 + (0.5 - p) * bl, (i % 2 ? 1 : -1) * (0.07 + p * 0.1));
    g.circle(w.x, w.y + p * 0.08, 0.012 * (1 - p)).fill({ color: INK_BLACK, alpha: (1 - p) * form });
  }
  for (const h of [front, rear]) {
    g.circle(h.x, h.y, 0.046 + o).fill(INK_BLACK);
    g.circle(h.x, h.y, 0.036).fill(0x22222a);
  }
  return { tip, inner: at(0.75) };
}
