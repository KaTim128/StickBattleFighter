/**
 * The Sorcerer's clothes (owner, 24/12/2026, from his reference): a long torn midnight cloak that flows behind him, gilt-edged fronts, a wine-red sash, teal
 * stones, and a deep round hood with an empty dark inside (the head stays featureless).
 */
import type { Graphics } from 'pixi.js';
import type { Point } from '../animation/skeleton';
import type { Skel } from './premium-model';

export interface MageRobe {
  readonly cloth: number;
  readonly inside: number;
  readonly trim: number;
  readonly sash: number;
  readonly gem: number;
}

export interface MageDraw {
  readonly robe: MageRobe;
  readonly outline: number;
  /** Width unit of the model, outline width, head radius (metres). */
  readonly w: number;
  readonly ow: number;
  readonly headRadius: number;
  readonly t: number;
  /** 0 standing → 1 running: how far the cloth trails. */
  readonly motion: number;
}

const between = (a: Point, b: Point, k: number): Point => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });

/** The cloak behind him: from the shoulders out and down to a torn hem that lifts and ripples, edged in gold. */
export function drawMageCloakBack(g: Graphics, s: Skel, d: MageDraw): void {
  const H = Math.max(0.3, Math.hypot(s.neck.x - s.pelvis.x, s.neck.y - s.pelvis.y));
  const ankle = Math.max(s.legFront[2]!.y, s.legBack[2]!.y);
  const hem = ankle - 0.08 * H;
  const trail = d.motion * 0.55 * H;
  const wave = (i: number) => Math.sin(d.t * 2.8 + i * 1.6) * 0.045 * H * (0.6 + d.motion);
  const ax = s.neck.x;
  const ay = s.neck.y;
  const back = 0.78 * H + trail;
  const ahead = 0.42 * H - trail * 0.25;
  const hemPoints: Point[] = [];
  const n = 8;
  for (let k = 0; k <= n * 2; k++) {
    const f = k / (n * 2);
    const tear = k % 2 === 1 ? -(0.11 + 0.06 * Math.sin(k * 2.1)) * H : 0;
    hemPoints.push({
      x: ax + ahead - (ahead + back) * f + wave(k * 0.5),
      y: hem + tear + wave(k) - trail * 0.5 * f,
    });
  }
  const outline: number[] = [ax + 0.16 * H, ay + 0.02 * H, ax + 0.34 * H, ay + 0.45 * H];
  for (const p of hemPoints) outline.push(p.x, p.y);
  outline.push(ax - back * 0.7 + wave(5), ay + 0.5 * H, ax - 0.3 * H, ay + 0.03 * H, ax - 0.08 * H, ay - 0.1 * H);
  g.poly(outline).stroke({ width: d.ow * 0.9, color: d.outline, join: 'round' });
  g.poly(outline).fill(d.robe.cloth);
  g.poly([
    ax,
    ay + 0.1 * H,
    ax + ahead * 0.7,
    hem - 0.25 * H,
    ax - back * 0.45 + wave(2),
    hem - 0.2 * H - trail * 0.3,
  ]).fill(d.robe.inside);
  // Folds, then the gilt hem following every tear.
  for (const f of [0.3, 0.55, 0.8]) {
    const end = hemPoints[Math.round(f * n * 2)]!;
    g.moveTo(ax - 0.12 * H, ay + 0.12 * H)
      .quadraticCurveTo(ax - back * f * 0.5, ay + 0.7 * H, end.x, end.y - 0.04 * H)
      .stroke({ width: d.w * 0.14, color: d.outline, alpha: 0.5, cap: 'round' });
  }
  g.moveTo(hemPoints[0]!.x, hemPoints[0]!.y);
  for (const p of hemPoints.slice(1)) g.lineTo(p.x, p.y);
  g.stroke({ width: d.w * 0.14, color: d.robe.trim, alpha: 0.95, join: 'round' });
}

/** Over the body: the gilt fronts, the sash with its hanging end, and two stones at the shoulders with one at the breast. */
export function drawMageRobeFront(g: Graphics, fire: Graphics, s: Skel, d: MageDraw): void {
  const w = d.w;
  const collar = between(s.chest, s.neck, 0.7);
  const waist = between(s.pelvis, s.chest, 0.12);
  for (const side of [-1, 1]) {
    const a = { x: collar.x + side * w * 0.95, y: collar.y };
    const b = { x: s.chest.x + side * w * 0.55, y: s.chest.y + w * 0.3 };
    const c = { x: waist.x + side * w * 0.3, y: waist.y };
    for (const [width, colour] of [
      [0.55, d.outline],
      [0.38, d.robe.cloth],
      [0.11, d.robe.trim],
    ] as const)
      g.moveTo(a.x, a.y)
        .quadraticCurveTo(b.x, b.y, c.x, c.y)
        .stroke({ width: w * width, color: colour, cap: 'round' });
  }
  for (const [width, colour] of [
    [0.72, d.outline],
    [0.52, d.robe.sash],
  ] as const)
    g.moveTo(waist.x - w * 1.15, waist.y - w * 0.12)
      .quadraticCurveTo(waist.x, waist.y + w * 0.25, waist.x + w * 1.15, waist.y - w * 0.12)
      .stroke({ width: w * width, color: colour, cap: 'round' });
  const sway = Math.sin(d.t * 3.1) * w * 0.25 - d.motion * w * 1.6;
  const tail = { x: waist.x + w * 0.55 + sway, y: waist.y + w * 3.2 };
  for (const [width, colour] of [
    [0.55, d.outline],
    [0.36, d.robe.sash],
  ] as const)
    g.moveTo(waist.x + w * 0.45, waist.y)
      .quadraticCurveTo(waist.x + w * 0.9, waist.y + w * 1.6, tail.x, tail.y)
      .stroke({ width: w * width, color: colour, cap: 'round' });
  g.circle(tail.x, tail.y, w * 0.2).fill(d.robe.trim);
  const stones: [Point, number][] = [
    [{ x: collar.x + w * 0.95, y: collar.y + w * 0.15 }, 0.34],
    [{ x: collar.x - w * 0.95, y: collar.y + w * 0.15 }, 0.34],
    [{ x: s.chest.x + w * 0.15, y: s.chest.y + w * 0.35 }, 0.44],
  ];
  const pulse = 0.8 + 0.2 * Math.sin(d.t * 2.2);
  for (const [p, r] of stones) {
    g.circle(p.x, p.y, w * r * 1.35).fill(d.robe.trim);
    g.circle(p.x, p.y, w * r).fill(d.robe.gem);
    g.circle(p.x - w * r * 0.3, p.y - w * r * 0.3, w * r * 0.3).fill({ color: 0xffffff, alpha: 0.85 });
    fire.circle(p.x, p.y, w * r * 2.2).fill({ color: d.robe.gem, alpha: 0.22 * pulse });
  }
}

/** The hood: a mantle over the shoulders and a deep round cowl with a soft point falling back, gilt round its opening. */
export function drawMageHood(g: Graphics, s: Skel, d: MageDraw): void {
  const r = d.headRadius * 1.15;
  const h = s.head;
  const x = (k: number) => h.x + k * r;
  const y = (k: number) => h.y + k * r;
  const c = between(s.chest, s.neck, 0.55);
  g.moveTo(c.x - d.w * 1.9, c.y + d.w * 0.35)
    .quadraticCurveTo(c.x - d.w * 0.9, c.y - d.w * 1.5, c.x, c.y - d.w * 1.1)
    .quadraticCurveTo(c.x + d.w * 0.9, c.y - d.w * 1.5, c.x + d.w * 1.8, c.y + d.w * 0.35)
    .quadraticCurveTo(c.x, c.y + d.w * 1.35, c.x - d.w * 1.9, c.y + d.w * 0.35)
    .fill(d.robe.cloth)
    .stroke({ width: d.ow * 0.35, color: d.outline, join: 'round' });
  g.moveTo(c.x - d.w * 1.9, c.y + d.w * 0.35)
    .quadraticCurveTo(c.x, c.y + d.w * 1.35, c.x + d.w * 1.8, c.y + d.w * 0.35)
    .stroke({ width: d.w * 0.16, color: d.robe.trim, cap: 'round' });
  const droop = Math.sin(d.t * 2.1) * 0.07 - d.motion * 0.25;
  const hood = () =>
    g
      .moveTo(x(-0.9), y(1.15))
      .bezierCurveTo(x(-1.45), y(0.4), x(-1.45), y(-0.75), x(-1.75 + droop), y(-0.55))
      .bezierCurveTo(x(-1.4), y(-1.5), x(-0.3), y(-1.6), x(0.35), y(-1.35))
      .bezierCurveTo(x(1.15), y(-1.05), x(1.4), y(-0.1), x(1.12), y(0.6))
      .quadraticCurveTo(x(0.75), y(1.35), x(-0.9), y(1.15));
  hood().stroke({ width: d.ow * 0.9, color: d.outline, join: 'round' });
  hood().fill(d.robe.cloth);
  // The opening: an empty dark, facing forward, with the gilt lip round it.
  const opening = () => g.ellipse(x(0.42), y(0.02), r * 0.66, r * 0.94);
  opening().fill(d.robe.inside);
  opening().stroke({ width: d.w * 0.2, color: d.robe.trim });
  g.moveTo(x(-0.7), y(-1.15))
    .quadraticCurveTo(x(0.3), y(-1.3), x(0.9), y(-0.75))
    .stroke({ width: d.w * 0.12, color: 0x8cc8ff, alpha: 0.7, cap: 'round' });
}

/**
 * The magic in his hands (owner, 24/12/2026: from both hands and never the face, stronger in the casting hand): a faint aura, two swirls winding round the
 * fingers and motes circling them. It hangs on the hands of the pose it is given, so it goes where they go; the hood stays dark.
 */
export function drawMageHands(fire: Graphics, s: Skel, w: number, t: number, colour: number): void {
  [s.armFront, s.armBack].forEach((arm, n) => {
    const h = arm[arm.length - 1]!;
    const casting = n === 0;
    const k = casting ? 1 : 0.62;
    const way = casting ? 1 : -1;
    const beat = 0.88 + 0.12 * Math.sin(t * 3.4 + n * 2);
    // A light that fades out softly: many faint rings, never one flat disc.
    for (let i = 0; i < 6; i++)
      fire.circle(h.x, h.y, w * (2.7 - i * 0.4) * k * beat).fill({ color: colour, alpha: 0.03 + i * 0.016 });
    for (let i = 0; i < 2; i++) {
      const from = way * t * 3.1 + i * Math.PI;
      const at = (u: number): Point => {
        const d = w * k * (0.7 + 1.35 * u);
        return { x: h.x + Math.cos(from + way * u * 3.2) * d, y: h.y + Math.sin(from + way * u * 3.2) * d * 0.7 };
      };
      let p = at(0);
      for (let j = 1; j <= 8; j++) {
        const q = at(j / 8);
        fire
          .moveTo(p.x, p.y)
          .lineTo(q.x, q.y)
          .stroke({ width: w * k * 0.34 * (1 - j / 9), color: colour, alpha: 0.9, cap: 'round' });
        p = q;
      }
    }
    const motes = casting ? 7 : 4;
    for (let i = 0; i < motes; i++) {
      // Each mote rises off the fingers in its own spiral and goes out.
      const u = (t * 0.55 + i / motes) % 1;
      const a = way * (t * 2.2 + i * 2.4 + u * 3);
      const d = w * k * (0.8 + 1.5 * u);
      fire
        .circle(h.x + Math.cos(a) * d, h.y + Math.sin(a) * d * 0.6 - w * 1.5 * u, w * 0.2 * (1 - u * 0.7))
        .fill({ color: i % 2 ? 0xf0f8ff : colour, alpha: 0.95 * (1 - u) });
    }
    fire.circle(h.x, h.y, w * 0.55 * k * beat).fill({ color: 0xf0f8ff, alpha: 0.75 });
  });
}
