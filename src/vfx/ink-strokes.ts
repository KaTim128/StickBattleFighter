import type { Graphics } from 'pixi.js';
import { smoothPath } from '../rendering/ink-parts';
import { ISO_T } from '../rendering/projection';

/**
 * Ink as brush strokes, not splashes (owner, 25/12/2026: "not like a splat big ink ... the attacks should be clear and it should feel more stronger and
 * powerful"). Every blow made of ink is a few deliberate strokes: a black body that tapers at both ends, one crisp pale edge on the side it is travelling to, and
 * nothing thrown about at random. `f` is the floor in world metres, `g` the air in screen metres through `P`.
 */
type Point = { x: number; y: number };
type Project = (x: number, y: number, z?: number) => Point;

export const BLACK = 0x050507;
export const INK_LIT = 0x34343f;
export const GREY = 0x6d6d78;
export const PALE = 0xf2eee3;

export type InkMarkKind = 'claw' | 'bite' | 'slam' | 'hit' | 'wake';
export interface InkMark {
  readonly kind: InkMarkKind;
  readonly x: number;
  readonly y: number;
  /** The way the blow goes on the map (unit length). */
  readonly dirX: number;
  readonly dirY: number;
  /** How far it reaches, metres. */
  readonly r: number;
  /** Which hand, or which way round: 1 or -1. */
  readonly side: 1 | -1;
  ageS: number;
}
export const INK_MARK_S: Readonly<Record<InkMarkKind, number>> = {
  claw: 0.42,
  bite: 0.4,
  slam: 0.95,
  hit: 0.34,
  wake: 1.3,
};

const TAU = Math.PI * 2;
export const ease = (k: number): number => k * k * (3 - 2 * k);
export const clamp01 = (k: number): number => Math.max(0, Math.min(1, k));
const out = (k: number): number => 1 - (1 - clamp01(k)) ** 3;
const rand = (n: number): number => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/** A tapered ribbon through points `rawPts` with `rawWidths`, in the layer's own metres. */
export function ribbon(
  g: Graphics,
  rawPts: readonly Point[],
  rawWidths: readonly number[],
  colour: number,
  alpha = 1,
): void {
  if (rawPts.length < 2 || alpha <= 0.01) return;
  const { pts, widths } = smoothPath(rawPts, rawWidths);
  const left: number[] = [];
  const right: number[] = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)]!;
    const b = pts[Math.min(pts.length - 1, i + 1)]!;
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const w = (widths[Math.min(i, widths.length - 1)] ?? 0.05) / 2;
    const [nx, ny] = [(-(b.y - a.y) / l) * w, ((b.x - a.x) / l) * w];
    left.push(pts[i]!.x + nx, pts[i]!.y + ny);
    right.unshift(pts[i]!.x - nx, pts[i]!.y - ny);
  }
  g.poly([...left, ...right]).fill({ color: colour, alpha });
}

/** One brush stroke: thin where the brush lands, a heavy belly, a fine tail; its pale edge lies to one side (`edge` -1 or 1, 0 for none). */
export function brush(g: Graphics, pts: readonly Point[], wide: number, alpha: number, edge: -1 | 0 | 1 = 1): void {
  const n = pts.length - 1;
  if (n < 1 || alpha <= 0.01) return;
  const body = (i: number, k: number): number => wide * k * Math.sin(Math.PI * (0.04 + 0.92 * (i / n) ** 0.8)) ** 0.8;
  if (edge !== 0) {
    const off = (i: number): Point => {
      const [a, b] = [pts[Math.max(0, i - 1)]!, pts[Math.min(n, i + 1)]!];
      const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const d = body(i, 0.16) * edge;
      return { x: pts[i]!.x - ((b.y - a.y) / l) * d, y: pts[i]!.y + ((b.x - a.x) / l) * d };
    };
    ribbon(
      g,
      pts.map((_, i) => off(i)),
      pts.map((_, i) => body(i, 1)),
      PALE,
      alpha,
    );
  }
  ribbon(
    g,
    pts,
    pts.map((_, i) => body(i, 1)),
    BLACK,
    alpha,
  );
}

/** An arc round (x, y) from angle `a0` over `span`, as points of whatever layer `at` maps to. */
const arc = (a0: number, span: number, n: number, at: (a: number, u: number) => Point): Point[] =>
  Array.from({ length: n + 1 }, (_, i) => at(a0 + (span * i) / n, i / n));

/** A brush circle on the floor, `k` of the way round, `gone` faded from its tail: heavy where the brush lands, dry where it lifts. */
export function floorCircle(
  f: Graphics,
  x: number,
  y: number,
  r: number,
  wide: number,
  a0: number,
  k: number,
  alpha: number,
): void {
  if (k <= 0.02 || alpha <= 0.01) return;
  const n = Math.max(4, Math.round(40 * k));
  const at = (a: number, u: number): Point => {
    const rr = r * (1 - 0.05 * u);
    return { x: x + Math.cos(a) * rr, y: y + Math.sin(a) * rr };
  };
  const pts = arc(a0, TAU * 0.96 * k, n, at);
  const w = pts.map((_, i) => {
    const u = (i / n) * k;
    return wide * Math.min(1, 0.25 + u * 9) * (1 - 0.72 * u);
  });
  ribbon(
    f,
    pts,
    w.map((v) => v * 1.3),
    PALE,
    0.75 * alpha,
  );
  ribbon(f, pts, w, BLACK, alpha);
  // Two dry hairs of the brush running beside the thinning end of the stroke.
  for (const off of [0.62, 0.86]) {
    const hair = pts.slice(Math.floor(n * 0.45)).map((p) => ({
      x: x + (p.x - x) * (1 - (wide / r) * off),
      y: y + (p.y - y) * (1 - (wide / r) * off),
    }));
    ribbon(
      f,
      hair,
      hair.map((_, i) => wide * 0.1 * Math.sin(Math.PI * Math.min(1, 0.1 + i / hair.length))),
      BLACK,
      0.8 * alpha,
    );
  }
}

/** A blade of ink standing out of the floor at (x, y), leaning along (ox, oy): `tall` metres. */
function blade(
  g: Graphics,
  P: Project,
  x: number,
  y: number,
  ox: number,
  oy: number,
  tall: number,
  wide: number,
): void {
  const at = (u: number): Point => P(x + ox * tall * 0.55 * u * u, y + oy * tall * 0.55 * u * u, tall * u);
  const [foot, mid, tip] = [at(0), at(0.55), at(1)];
  const [dx, dy] = [tip.x - foot.x, tip.y - foot.y];
  const l = Math.hypot(dx, dy) || 1;
  const [nx, ny] = [(-dy / l) * wide, (dx / l) * wide];
  const shape = (k: number): number[] => [
    foot.x + nx * k,
    foot.y + ny * k,
    mid.x + nx * 0.62 * k,
    mid.y + ny * 0.62 * k,
    tip.x,
    tip.y,
    mid.x - nx * 0.62 * k,
    mid.y - ny * 0.62 * k,
    foot.x - nx * k,
    foot.y - ny * k,
  ];
  g.poly(shape(1)).fill(BLACK).stroke({ width: 0.026, color: PALE, alpha: 0.9, join: 'round' });
  // One lit face up the side the light is on.
  g.poly([foot.x - nx * 0.7, foot.y - ny * 0.7, mid.x - nx * 0.45, mid.y - ny * 0.45, tip.x, tip.y, mid.x, mid.y]).fill(
    INK_LIT,
  );
}

export function drawInkMark(f: Graphics, g: Graphics, P: Project, m: InkMark): void {
  const k = clamp01(m.ageS / INK_MARK_S[m.kind]);
  const ahead = Math.atan2(m.dirY, m.dirX);
  switch (m.kind) {
    case 'claw': {
      // Three great parallel cuts following the claw round, the middle one the longest.
      const sweep = out(k * 3.2);
      const fade = 1 - ease(clamp01((k - 0.4) / 0.6));
      for (const i of [-1, 0, 1]) {
        const span = (i === 0 ? 2.5 : 2.1) * m.side;
        const a0 = ahead - span * 0.55 + i * 0.09;
        const tail = Math.max(0, k - 0.45) * 1.2;
        const pts = arc(a0 + span * tail * 0.6, span * Math.max(0.05, sweep - tail * 0.6), 16, (a, u) => {
          const r = m.r * (0.86 + 0.14 * Math.sin(u * Math.PI)) + i * 0.1;
          return P(m.x + Math.cos(a) * r, m.y + Math.sin(a) * r, 1.15 - i * 0.36 - 0.35 * (u - 0.5));
        });
        brush(g, pts, (i === 0 ? 0.27 : 0.2) * (0.55 + 0.45 * fade), fade, m.side > 0 ? -1 : 1);
      }
      return;
    }
    case 'bite': {
      // Two rows of fangs that slam shut on the spot, then a short hard ring as they meet.
      const c = P(m.x, m.y, 1.15);
      const shut = out(k * 3.4);
      const fade = 1 - ease(clamp01((k - 0.5) / 0.5));
      const gap = 0.62 * (1 - shut) + 0.02;
      const w = m.r;
      for (const s of [-1, 1]) {
        const y = c.y + s * gap;
        const gum = arc(0, 1, 10, (_a, u) => ({
          x: c.x + (u - 0.5) * 2 * w,
          y: y + s * (0.3 - 0.24 * (2 * u - 1) ** 2),
        }));
        for (let i = 0; i < 5; i++) {
          const u = (i + 0.5) / 5;
          const x = c.x + (u - 0.5) * 1.7 * w;
          const root = y + s * (0.27 - 0.24 * (2 * u - 1) ** 2);
          const long = (i === 0 || i === 4 ? 0.3 : i === 2 ? 0.2 : 0.4) * (0.6 + w * 0.5);
          g.poly([x - 0.085, root, x + 0.085, root, x + 0.01, root - s * long])
            .fill({ color: PALE, alpha: fade })
            .stroke({ width: 0.024, color: BLACK, alpha: fade, join: 'round' });
        }
        brush(g, gum, 0.2, fade, 0);
      }
      if (shut > 0.92)
        g.ellipse(c.x, c.y, w * (1 + 0.7 * k), w * (0.42 + 0.3 * k)).stroke({
          width: 0.07 * fade,
          color: BLACK,
          alpha: fade,
        });
      return;
    }
    case 'slam': {
      // The brush circle races out over the floor and stops at the edge of the blow; ink blades burst up behind it, and sink again.
      const grow = out(k * 2.6);
      const fade = 1 - ease(clamp01((k - 0.55) / 0.45));
      const r = m.r * (0.25 + 0.75 * grow);
      f.circle(m.x, m.y, r).fill({ color: BLACK, alpha: 0.16 * fade });
      floorCircle(f, m.x, m.y, r, 0.34, ahead + 2.2, 1, fade);
      for (let i = 0; i < 9; i++) {
        const a = ahead + ((i + 0.35 * rand(i)) / 9) * TAU;
        const far = m.r * (0.55 + 0.3 * rand(i + 4)) * grow;
        const bend = a + (rand(i + 9) - 0.5) * 0.35;
        ribbon(
          f,
          [
            { x: m.x + Math.cos(a) * 0.35, y: m.y + Math.sin(a) * 0.35 },
            { x: m.x + Math.cos(bend) * far * 0.55, y: m.y + Math.sin(bend) * far * 0.55 },
            { x: m.x + Math.cos(a) * far, y: m.y + Math.sin(a) * far },
          ],
          [0.16, 0.09, 0.01],
          BLACK,
          fade,
        );
      }
      const n = Math.round(9 + m.r * 2.4);
      const order = Array.from({ length: n }, (_, i) => ahead + ((i + 0.4 * rand(i + 20)) / n) * TAU).sort(
        (a, b) => Math.cos(a) + Math.sin(a) - Math.cos(b) - Math.sin(b),
      );
      order.forEach((a, i) => {
        const inner = i % 3 === 1;
        const rr = m.r * (inner ? 0.52 : 0.86);
        const u = clamp01((k - (inner ? 0.06 : 0.16)) / 0.14);
        const down = 1 - ease(clamp01((k - 0.56) / 0.34));
        const tall = (inner ? 0.85 : 1.15) * (0.75 + 0.45 * rand(i + 40)) * out(u) * down;
        if (tall > 0.05)
          blade(g, P, m.x + Math.cos(a) * rr, m.y + Math.sin(a) * rr, Math.cos(a), Math.sin(a), tall, 0.13);
      });
      return;
    }
    case 'wake': {
      // The Masterpiece is finished: one great brush circle sweeps round the beast, and blades of ink salute it.
      const fade = 1 - ease(clamp01((k - 0.6) / 0.4));
      floorCircle(f, m.x, m.y, m.r, 0.42, ahead, out(k * 2.2), fade);
      floorCircle(f, m.x, m.y, m.r * 1.35 * out(k * 1.6), 0.12, ahead + 3, 1, fade * 0.8);
      for (let i = 0; i < 7; i++) {
        const a = ahead + (i / 7) * TAU;
        const tall = 1.3 * out((k - 0.05 - i * 0.03) / 0.15) * (1 - ease(clamp01((k - 0.5) / 0.3)));
        if (tall > 0.05)
          blade(
            g,
            P,
            m.x + Math.cos(a) * m.r * 0.8,
            m.y + Math.sin(a) * m.r * 0.8,
            Math.cos(a),
            Math.sin(a),
            tall,
            0.13,
          );
      }
      return;
    }
    default: {
      // Any other blow of ink: two crossed strokes and a thin ring, gone in a moment.
      const c = P(m.x, m.y, 1.05);
      const fade = 1 - ease(clamp01((k - 0.35) / 0.65));
      const drawn = out(k * 3.4);
      const size = 0.42 + 0.3 * m.r;
      for (const s of [1, -1]) {
        const a = (s > 0 ? -0.55 : 0.85) + (m.side > 0 ? 0 : 0.35);
        const [ux, uy] = [Math.cos(a), Math.sin(a) * 0.9];
        const pts = arc(0, 1, 8, (_a, u) => {
          const d = (u * drawn - 0.5) * 2 * size * (s > 0 ? 1.15 : 0.8);
          const bow = Math.sin(u * Math.PI) * 0.16 * size;
          return { x: c.x + ux * d - uy * bow, y: c.y + uy * d + ux * bow };
        });
        brush(g, pts, (s > 0 ? 0.2 : 0.13) * (0.7 + 0.3 * m.r) * (0.4 + 0.6 * fade), fade, 1);
      }
      g.ellipse(c.x, c.y, size * (0.4 + 0.9 * out(k * 1.6)), size * (0.4 + 0.9 * out(k * 1.6)) * 0.8).stroke({
        width: 0.045 * fade,
        color: PALE,
        alpha: 0.9 * fade,
      });
    }
  }
}

/** The warning before the ink beast's slam: the brush draws the circle round the ground it will strike, `k` of the way through. */
export function drawInkWarning(f: Graphics, x: number, y: number, r: number, k: number): void {
  f.circle(x, y, r).fill({ color: BLACK, alpha: 0.1 + 0.16 * k });
  f.circle(x, y, r * ease(k)).fill({ color: BLACK, alpha: 0.16 });
  floorCircle(f, x, y, r, 0.24, -2.4, clamp01(k * 1.15), 0.95);
}

/**
 * The ink beast's breath: one tight black beam with a crisp pale edge and a white-hot line through its heart, two strokes winding round it, and a small brush
 * circle spinning where it strikes. It rises out of the throat (`from`, on the screen) and its first `lipM` metres are drawn on `inside`, which lies behind the
 * beast's head, so the jaws and teeth close round it and it really comes from inside the mouth. `w` is its full width.
 */
export function drawInkBeam(
  g: Graphics,
  inside: Graphics,
  from: Point,
  lipM: number,
  end: Point,
  w: number,
  amount: number,
  t: number,
): void {
  const [dx, dy] = [end.x - from.x, end.y - from.y];
  const len = Math.hypot(dx, dy) || 1;
  const [ux, uy] = [dx / len, dy / len];
  /** The point `d` metres along it, `side` metres off its middle. */
  const at = (d: number, side: number): Point => ({ x: from.x + ux * d - uy * side, y: from.y + uy * d + ux * side });
  // Narrow in the throat, full width a little way past the lips.
  const half = (d: number): number =>
    (w / 2) * amount * (0.08 + 0.26 * clamp01(d / lipM) + 0.66 * ease(clamp01((d - lipM) / 0.9)));
  const stream = (to: Graphics, d0: number, d1: number): void => {
    const n = Math.max(3, Math.round((d1 - d0) * 3));
    const spots = Array.from({ length: n + 1 }, (_, i) => d0 + ((d1 - d0) * i) / n);
    const line = (side: number, k: number, colour: number, add = 0): void =>
      ribbon(
        to,
        spots.map((d) => at(d, side * half(d))),
        spots.map((d) => half(d) * 2 * k * (1 + 0.05 * Math.sin(d * 3 - t * 30)) + add),
        colour,
        amount,
      );
    const wind = (near: boolean): void => {
      for (const off of [0, Math.PI]) {
        const steps = Math.max(4, Math.round((d1 - d0) * 7));
        let run: Point[] = [];
        const flush = (): void => {
          if (run.length > 1) brush(to, run, w * 0.2 * amount, 1, near ? 1 : 0);
          run = [];
        };
        for (let i = 0; i <= steps; i++) {
          const d = d0 + ((d1 - d0) * i) / steps;
          const turn = d * 2.6 - t * 15 + off;
          if (Math.sin(turn) > 0 === near) run.push(at(d, Math.cos(turn) * half(d) * 1.35));
          else flush();
        }
        flush();
      }
    };
    // The strokes begin to wind round it once it is out of the mouth.
    if (to === g) wind(false);
    line(0, 1, PALE, 0.07);
    line(0, 1, BLACK);
    line(-0.32, 0.26, INK_LIT);
    line(0.1, 0.15, PALE);
    if (to === g) wind(true);
  };
  const lip = Math.min(lipM, len * 0.6);
  stream(inside, 0, lip + 0.12);
  stream(g, lip, len);
  // Quick bright dashes running down it, so its speed can be read.
  for (let i = 0; i < 4; i++) {
    const d = lip + (len - lip) * ((t * 2.6 + i / 4) % 1);
    const on = Math.min(len, d + len * 0.12);
    ribbon(g, [at(d, w * 0.24), at((d + on) / 2, w * 0.24), at(on, w * 0.24)], [0.005, 0.05, 0.005], GREY, amount);
  }
  // Where it strikes: strokes thrown back off it and a circle spinning round the spot.
  const spin = t * 9;
  const ring = arc(spin, TAU * 0.8, 18, (a) => ({
    x: end.x + Math.cos(a) * w * 0.62,
    y: end.y + Math.sin(a) * w * 0.62 * Math.max(ISO_T, 0.7),
  }));
  brush(g, ring, w * 0.2, amount, 1);
  for (let i = 0; i < 5; i++) {
    const beat = (t * 5 + i * 0.37) % 1;
    const a = Math.atan2(-uy, -ux) + (i - 2) * 0.62;
    const [vx, vy] = [Math.cos(a), Math.sin(a)];
    const [near, far] = [w * (0.35 + 0.5 * beat), w * (0.8 + 0.9 * beat)];
    brush(
      g,
      [near, (near + far) / 2, far].map((d) => ({ x: end.x + vx * d, y: end.y + vy * d })),
      w * 0.17 * (1 - beat),
      amount,
      1,
    );
  }
  g.circle(end.x, end.y, w * 0.2).fill({ color: PALE, alpha: amount });
}
