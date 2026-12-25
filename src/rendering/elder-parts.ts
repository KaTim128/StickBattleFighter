/**
 * Mimic as himself (owner, 25/12/2026, from his reference picture, drawn as a stickman): a bent, bald old man with long drooping brows, sunken eyes, gold rings
 * and a thin beard, in a loose white robe with wide sleeves, a dark sash, very wide purple trousers gathered at the ankle, white socks and sandals.
 */
import type { Graphics } from 'pixi.js';
import type { Point } from '../animation/skeleton';
import type { Skel } from './premium-model';

export interface ElderClothes {
  readonly robe: number;
  readonly robeShade: number;
  readonly trousers: number;
  readonly trousersShade: number;
  readonly trousersLit: number;
  readonly sash: number;
  readonly hair: number;
  readonly hairShade: number;
  readonly gold: number;
  readonly sock: number;
  readonly sandal: number;
  readonly strap: number;
}

export interface ElderDraw {
  readonly wear: ElderClothes;
  readonly skin: number;
  readonly skinShade: number;
  readonly outline: number;
  /** Width unit of the model, outline width, head radius (metres). */
  readonly w: number;
  readonly ow: number;
  readonly headRadius: number;
  readonly t: number;
  /** 0 standing → 1 running: how far cloth and hair trail. */
  readonly motion: number;
}

const between = (a: Point, b: Point, k: number): Point => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
const darker = (colour: number, k: number): number => {
  const ch = (shift: number) => Math.round(((colour >> shift) & 255) * (1 - k)) << shift;
  return ch(16) | ch(8) | ch(0);
};

/** Unit vector along a limb and the one across it. */
function along(a: Point, b: Point) {
  const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const ux = (b.x - a.x) / l;
  const uy = (b.y - a.y) / l;
  return { ux, uy, nx: -uy, ny: ux, l };
}

/** A smooth closed outline through the points, drawn once in the outline colour and once filled. */
function cloth(g: Graphics, pts: readonly Point[], fill: number, outline: number, ow: number): void {
  const path = () => {
    const n = pts.length;
    const mid = (i: number) => between(pts[i % n]!, pts[(i + 1) % n]!, 0.5);
    const first = mid(0);
    g.moveTo(first.x, first.y);
    for (let i = 1; i <= n; i++) {
      const p = pts[i % n]!;
      const m = mid(i);
      g.quadraticCurveTo(p.x, p.y, m.x, m.y);
    }
    return g.closePath();
  };
  path().stroke({ width: ow * 1.5, color: outline, join: 'round' });
  path().fill(fill);
}

function fold(g: Graphics, a: Point, c: Point, b: Point, width: number, colour: number, alpha = 0.7): void {
  g.moveTo(a.x, a.y).quadraticCurveTo(c.x, c.y, b.x, b.y).stroke({ width, color: colour, alpha, cap: 'round' });
}

/** One leg of the trousers, very wide and gathered at the ankle, over a white sock and a strapped sandal. */
export function drawElderLeg(g: Graphics, leg: readonly Point[], far: boolean, d: ElderDraw): void {
  const [hip, knee, ankle] = leg as [Point, Point, Point];
  const { w, wear } = d;
  const dim = far ? 0.3 : 0;
  const shin = along(knee, ankle);
  // The foot keeps the angle of the shin, so it plants and lifts with it.
  const fx = shin.uy;
  const fy = -shin.ux;
  const at = (f: number, down: number): Point => ({
    x: ankle.x + fx * f * w + shin.ux * down * w,
    y: ankle.y + fy * f * w + shin.uy * down * w,
  });
  const sole = [at(-0.5, 0.42), at(1.45, 0.42), at(1.5, 0.62), at(-0.5, 0.62)];
  g.poly(sole.flatMap((p) => [p.x, p.y]))
    .fill(darker(wear.sandal, dim))
    .stroke({ width: d.ow * 0.7, color: d.outline, join: 'round' });
  cloth(
    g,
    [at(-0.42, -0.5), at(0.42, -0.5), at(0.6, 0.02), at(1.38, 0.2), at(1.36, 0.46), at(-0.46, 0.46)],
    darker(wear.sock, dim),
    d.outline,
    d.ow * 0.7,
  );
  fold(g, at(0.02, 0.42), at(0.2, 0.0), at(0.95, 0.2), w * 0.2, darker(wear.strap, dim), 1);
  fold(g, at(0.62, 0.42), at(0.62, 0.15), at(0.95, 0.2), w * 0.16, darker(wear.strap, dim), 1);

  const thigh = along(hip, knee);
  const hem = between(knee, ankle, 0.8);
  const swing = Math.sin(d.t * 2 + (far ? 1 : 0)) * 0.05 * w;
  const side = (p: Point, u: ReturnType<typeof along>, n: number, down = 0): Point => ({
    x: p.x + u.nx * n * w + u.ux * down * w + swing,
    y: p.y + u.ny * n * w + u.uy * down * w,
  });
  // Across is toward the back on `+`: the cloth balloons most below the knee, then is drawn in at the hem.
  const low = between(knee, ankle, 0.5);
  cloth(
    g,
    [
      side(hip, thigh, 1.0, -0.4),
      side(hip, thigh, -1.0, -0.4),
      side(knee, thigh, -1.55, -0.3),
      side(low, shin, -1.7),
      side(hem, shin, -0.95, 0.2),
      side(hem, shin, 0.95, 0.2),
      side(low, shin, 1.75),
      side(knee, thigh, 1.5, -0.3),
    ],
    darker(wear.trousers, dim),
    d.outline,
    d.ow,
  );
  // Deep pleats in shadow and one lit fold down the front.
  fold(
    g,
    side(hip, thigh, 0.35, 0.2),
    side(knee, thigh, 0.75),
    side(hem, shin, 0.45, -0.1),
    w * 0.42,
    darker(wear.trousersShade, dim),
    0.85,
  );
  fold(g, side(hip, thigh, -0.1, 0.4), side(knee, thigh, -0.2), side(hem, shin, -0.1, -0.1), w * 0.12, d.outline, 0.6);
  if (!far)
    fold(
      g,
      side(hip, thigh, -0.62, 0.6),
      side(knee, thigh, -1.0),
      side(hem, shin, -0.6, -0.4),
      w * 0.3,
      wear.trousersLit,
      0.75,
    );
}

/** The robe: loose over a rounded, bent back, crossed at the chest, and tied with a dark sash. */
export function drawElderRobe(g: Graphics, s: Skel, d: ElderDraw): void {
  const { w, wear } = d;
  const p = s.pelvis;
  const c = s.chest;
  const n = s.neck;
  const off = (q: Point, x: number, y: number): Point => ({ x: q.x + x * w, y: q.y + y * w });
  const mid = between(p, c, 0.5);
  cloth(
    g,
    [
      off(p, 1.35, 0.35),
      off(p, -1.5, 0.35),
      off(mid, -2.35, 0.3),
      off(c, -2.55, 0.2),
      off(c, -1.85, -1.25),
      off(n, -0.6, -0.55),
      off(n, 0.65, -0.1),
      off(c, 1.45, 0.3),
      off(mid, 1.6, 0.2),
    ],
    wear.robe,
    d.outline,
    d.ow,
  );
  // Shade under the bent back and in the gathers over the sash.
  fold(g, off(c, -2.15, 0.5), off(mid, -2.0, 0.7), off(p, -1.15, -0.1), w * 0.55, wear.robeShade, 0.9);
  fold(g, off(p, -0.6, -0.35), off(p, 0.3, -0.85), off(p, 1.1, -0.45), w * 0.42, wear.robeShade, 0.9);
  for (const x of [-1.25, -0.55])
    fold(g, off(c, x, 0.2), off(mid, x - 0.1, 0), off(p, x * 0.75, -0.3), w * 0.09, d.outline, 0.45);
  // Crossed collar: the near front laid over the far one.
  const cross = off(between(p, c, 0.38), 0.35, 0);
  g.poly([n.x - 0.15 * w, n.y - 0.1 * w, n.x + 0.75 * w, n.y, cross.x + 0.45 * w, cross.y - 1.1 * w]).fill(d.skinShade);
  for (const [from, bow] of [
    [off(n, 0.75, -0.15), 0.5],
    [off(n, -0.35, -0.35), 0.15],
  ] as const) {
    const ctl = { x: (from.x + cross.x) / 2 + bow * w, y: (from.y + cross.y) / 2 };
    fold(g, from, ctl, cross, w * 0.52, d.outline, 1);
    fold(g, from, ctl, cross, w * 0.34, wear.robe, 1);
  }
  fold(g, off(p, -1.35, -0.1), off(p, 0, 0.4), off(p, 1.25, -0.1), w * 0.95, d.outline, 1);
  fold(g, off(p, -1.35, -0.1), off(p, 0, 0.4), off(p, 1.25, -0.1), w * 0.72, wear.sash, 1);
  fold(g, off(p, -1.2, -0.25), off(p, 0, 0.2), off(p, 1.1, -0.25), w * 0.1, wear.trousersLit, 0.8);
}

/** A wide sleeve from the shoulder to the middle of the forearm, its mouth hanging open below the arm. */
export function drawElderSleeve(g: Graphics, arm: readonly Point[], far: boolean, d: ElderDraw): void {
  const [sh, el, hand] = arm as [Point, Point, Point];
  const { w, wear } = d;
  const upper = along(sh, el);
  const cuff = between(el, hand, 0.5);
  // It hangs with gravity whatever the arm does, and streams back as he goes.
  const drop = 1.75 * w;
  const stream = -d.motion * 1.3 * w + Math.sin(d.t * 2.3 + (far ? 1.4 : 0)) * 0.06 * w;
  const base = darker(wear.robe, far ? 0.16 : 0);
  const out = (p: Point, k: number): Point => ({ x: p.x + upper.nx * k * w, y: p.y + upper.ny * k * w });
  cloth(
    g,
    [
      { x: sh.x - upper.ux * 0.5 * w, y: sh.y - upper.uy * 0.5 * w - 0.25 * w },
      out(sh, -0.8),
      out(el, -0.72),
      { x: cuff.x, y: cuff.y - 0.6 * w },
      { x: cuff.x + 0.25 * w, y: cuff.y + 0.25 * w },
      { x: cuff.x + stream, y: cuff.y + drop },
      { x: el.x + stream * 0.8 - 0.3 * w, y: el.y + drop * 0.85 },
      out(el, 0.85),
      out(sh, 0.85),
    ],
    base,
    d.outline,
    d.ow,
  );
  g.poly([
    cuff.x + 0.12 * w,
    cuff.y - 0.3 * w,
    cuff.x + 0.18 * w,
    cuff.y + 0.5 * w,
    cuff.x + stream * 0.95,
    cuff.y + drop * 0.86,
    cuff.x - 0.35 * w + stream * 0.4,
    cuff.y + 0.5 * w,
  ]).fill(darker(wear.robeShade, far ? 0.25 : 0.1));
  fold(
    g,
    out(sh, 0.1),
    out(el, 0.35),
    { x: cuff.x + stream * 0.6 - 0.35 * w, y: cuff.y + drop * 0.5 },
    w * 0.1,
    d.outline,
    0.45,
  );
  fold(
    g,
    out(sh, 0.45),
    out(el, 0.75),
    { x: el.x + stream * 0.6, y: el.y + drop * 0.6 },
    w * 0.3,
    wear.robeShade,
    far ? 0.6 : 0.85,
  );
}

/** The head: a high bald skull, a lined brow, dark sunken eyes, long brows hanging past the chin, a thin beard, and gold at the ear and nose. */
export function drawElderHead(g: Graphics, s: Skel, d: ElderDraw): void {
  const r = d.headRadius;
  const { wear, outline } = d;
  const at = (x: number, y: number): Point => ({ x: s.head.x + x * r, y: s.head.y + y * r });
  const line = (a: Point, c: Point, b: Point, width: number, colour: number, alpha = 1) =>
    fold(g, a, c, b, width * r, colour, alpha);
  const blow = -d.motion * 0.7 + Math.sin(d.t * 1.9) * 0.05;
  // Beard first, from under the chin down the front of the robe.
  const tip = at(0.62 + blow, 2.75);
  cloth(
    g,
    [at(0.08, 0.72), at(0.98, 0.72), at(0.95 + blow * 0.4, 1.7), tip, tip, at(0.35 + blow * 0.5, 1.75)],
    wear.hair,
    outline,
    d.ow * 0.7,
  );
  for (const x of [0.32, 0.55, 0.76])
    line(at(x, 1.0), at(x + 0.05 + blow * 0.4, 1.7), at(0.58 + blow * 0.85, 2.4), 0.06, wear.hairShade, 0.9);

  const skull = [
    at(-0.62, 0.55),
    at(-1.02, 0.0),
    at(-1.05, -0.95),
    at(-0.1, -1.5),
    at(0.95, -1.15),
    at(1.1, -0.2),
    at(1.02, 0.55),
    at(0.72, 1.08),
    at(0.1, 1.02),
  ];
  cloth(g, skull, d.skin, outline, d.ow);
  // Shade down the back of the skull and in the hollow of the cheek; light on the crown.
  line(at(-0.72, -0.85), at(-0.88, -0.2), at(-0.45, 0.5), 0.34, d.skinShade, 0.55);
  line(at(0.12, 0.28), at(0.26, 0.6), at(0.28, 0.88), 0.2, d.skinShade, 0.7);
  g.ellipse(at(0.12, -0.92).x, at(0.12, -0.92).y, r * 0.42, r * 0.17).fill({ color: 0xfff2dc, alpha: 0.4 });
  for (const [y, half] of [
    [-0.62, 0.4],
    [-0.46, 0.46],
  ] as const)
    line(at(0.45 - half, y), at(0.45, y - 0.1), at(0.45 + half, y), 0.045, outline, 0.55);

  // The near ear, ringed with gold.
  g.ellipse(at(-0.5, 0.08).x, at(-0.5, 0.08).y, r * 0.2, r * 0.36)
    .fill(d.skin)
    .stroke({ width: d.ow * 0.6, color: outline });
  line(at(-0.55, -0.08), at(-0.38, 0.08), at(-0.52, 0.24), 0.06, d.skinShade);
  for (const [x, y] of [
    [-0.66, -0.12],
    [-0.69, 0.06],
  ] as const)
    g.circle(at(x, y).x, at(x, y).y, r * 0.075).fill(wear.gold);
  g.circle(at(-0.52, 0.56).x, at(-0.52, 0.56).y, r * 0.14).stroke({ width: r * 0.085, color: wear.gold });

  // Dark hollows with a dull glint in each.
  for (const [x, wide] of [
    [0.2, 0.25],
    [0.84, 0.18],
  ] as const) {
    g.ellipse(at(x, -0.06).x, at(x, -0.06).y, r * wide, r * 0.17).fill(0x1c1714);
    g.circle(at(x + 0.06, -0.04).x, at(x + 0.06, -0.04).y, r * 0.05).fill(0xc9b89a);
    line(at(x - wide, 0.16), at(x, 0.26), at(x + wide, 0.14), 0.05, outline, 0.6);
  }
  // A long nose with a ring, and a mouth turned down.
  line(at(0.56, -0.05), at(0.66, 0.2), at(0.72, 0.36), 0.09, d.skinShade);
  line(at(0.46, 0.4), at(0.66, 0.52), at(0.84, 0.38), 0.07, outline, 0.85);
  g.circle(at(0.68, 0.53).x, at(0.68, 0.53).y, r * 0.09).stroke({ width: r * 0.065, color: wear.gold });
  line(at(0.4, 0.82), at(0.64, 0.68), at(0.88, 0.8), 0.07, outline, 0.9);
  // The brows, out from the bridge of the nose and hanging down each side.
  for (const [x0, x1, end] of [
    [0.44, -0.12, 1.5],
    [0.64, 1.12, 1.35],
  ] as const) {
    const from = at(x0, -0.24);
    const over = at(x1, -0.52);
    const down = at(x1 + blow * 0.5, end);
    for (const [width, colour] of [
      [0.29, outline],
      [0.19, wear.hair],
    ] as const)
      g.moveTo(from.x, from.y)
        .quadraticCurveTo(at((x0 + x1) / 2, -0.46).x, over.y, at(x1, -0.02).x, at(x1, -0.02).y)
        .quadraticCurveTo(at(x1, 0.7).x, at(x1, 0.7).y, down.x, down.y)
        .stroke({ width: width * r, color: colour, cap: 'round', join: 'round' });
    line(at(x1, 0.1), at(x1, 0.7), at(x1 + blow * 0.4, end - 0.25), 0.05, wear.hairShade, 0.9);
  }
}

/** His staff: a gnarled length of dark wood with a great knot at the top, planted before him or swung. */
export function drawGnarledStaff(g: Graphics, top: Point, tip: Point, o: number): void {
  const u = along(tip, top);
  const at = (k: number, side: number): Point => ({
    x: tip.x + u.ux * u.l * k + u.nx * side,
    y: tip.y + u.uy * u.l * k + u.ny * side,
  });
  const wood = 0x54483a;
  const shaft = [
    at(0, 0.02),
    at(0.35, 0.028),
    at(0.7, 0.03),
    at(0.92, 0.055),
    at(0.92, -0.04),
    at(0.66, -0.024),
    at(0.4, -0.032),
    at(0, -0.018),
  ];
  cloth(g, shaft, wood, 0x120c07, o);
  const knot = [
    at(0.84, 0.06),
    at(0.9, 0.105),
    at(1.02, 0.085),
    at(1.05, 0),
    at(1.02, -0.07),
    at(0.93, -0.062),
    at(0.82, 0),
  ];
  cloth(g, knot, 0x63533f, 0x120c07, o);
  for (const side of [-0.03, 0.01, 0.05])
    fold(g, at(1.01, side), at(0.94, side * 1.35), at(0.87, side * 0.8), 0.009, 0x241a10, 0.9);
  fold(g, at(0.8, 0.008), at(0.55, -0.012), at(0.3, 0.008), 0.01, 0x241a10, 0.85);
  fold(g, at(0.5, 0.016), at(0.4, 0.004), at(0.12, 0.012), 0.01, 0x7d6b52, 0.8);
}
