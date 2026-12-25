import type { Graphics } from 'pixi.js';
import { INK, inked, inkStroke, paintFace, seeded } from './graphic-black';
import { ISO_T, iso } from './projection';

/**
 * Drawing helpers for the 2.5D look (TD-045, owner-approved mockups): bevelled blocks lit from
 * the top-left, soft floor shadows and ambient occlusion where things meet the floor.
 * Coordinates are WORLD metres relative to an anchor (the node's own position), so a drawing
 * can be built once and moved by its node.
 */
const LIGHT_TOP = 1;
/** The +y face (towards the viewer, left on screen) catches the light from the top-left. */
const LIGHT_LEFT = 0.86;
/** The +x face (right on screen) is in shade. */
const LIGHT_RIGHT = 0.68;
const EDGE = inked ? INK.colour : 0x241d18;

export function shade(colour: number, k: number): number {
  const r = Math.min(255, Math.round(((colour >> 16) & 255) * k));
  const g = Math.min(255, Math.round(((colour >> 8) & 255) * k));
  const b = Math.min(255, Math.round((colour & 255) * k));
  return (r << 16) | (g << 8) | b;
}

/**
 * Surface material for blocks drawn inside `withMaterial` (owner, 13/11/2026: furniture in the
 * approved premium style): wood shows grain, metal brushed streaks and a specular strip, plastic a
 * soft sheen, fabric a fine weave, stone speckles. Glass, paper and plants stay plain.
 */
export type SurfaceMaterial =
  | 'wood'
  | 'metal'
  | 'glass'
  | 'plastic'
  | 'plant'
  | 'paper'
  | 'fabric'
  | 'stone'
  | 'ceramic';
let material: SurfaceMaterial | null = null;

/** Draw `fn` with every block's surfaces finished as `m` (a prop's own material). */
export function withMaterial<T>(m: SurfaceMaterial | null, fn: () => T): T {
  const before = material;
  material = m;
  try {
    return fn();
  } finally {
    material = before;
  }
}

/** A stable pseudo-random number in [0, 1) for a position (grain and speckles that never flicker). */
const hash = (a: number, b: number): number => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

export interface BlockLook {
  /** Base colour; faces are shaded from it unless given. */
  readonly colour: number;
  readonly top?: number;
  readonly alpha?: number;
  /** Outline alpha (0 = none). */
  readonly edge?: number;
  /** Skip the darker band at the foot of the sides (raised parts like table tops). */
  readonly noAo?: boolean;
}

type P = { x: number; y: number };

const pt = (x: number, y: number, z: number): P => iso(x, y, z);
const flat = (ps: P[]): number[] => ps.flatMap((p) => [p.x, p.y]);

/**
 * A box from (x0, y0, z0) to (x1, y1, z1), relative to the anchor. Draws the two faces the
 * camera sees (+y on the left, +x on the right), then the top, with a bevel highlight along the
 * lit top edges and a touch of ambient occlusion at the base.
 */
export function isoBlock(
  g: Graphics,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  z0: number,
  z1: number,
  look: BlockLook,
): Graphics {
  const a = look.alpha ?? 1;
  const edgeA = (look.edge ?? 0.45) * a;
  const left = [pt(x0, y1, z0), pt(x1, y1, z0), pt(x1, y1, z1), pt(x0, y1, z1)];
  const right = [pt(x1, y0, z0), pt(x1, y1, z0), pt(x1, y1, z1), pt(x1, y0, z1)];
  const top = [pt(x0, y0, z1), pt(x1, y0, z1), pt(x1, y1, z1), pt(x0, y1, z1)];
  g.poly(flat(left)).fill({ color: shade(look.colour, LIGHT_LEFT), alpha: a });
  g.poly(flat(right)).fill({ color: shade(look.colour, LIGHT_RIGHT), alpha: a });
  const h = z1 - z0;
  if (inked && a > 0.6) {
    inkedBlock(g, x0, y0, x1, y1, z0, z1, look, a);
    return g;
  }
  if (a > 0.6 && h > 0.06) {
    // Premium finish: light falls off down each side, the lit top of each side catches a sheen.
    for (const [face, dark, sheen] of [
      [left, 0.1, 0.08],
      [right, 0.08, 0.04],
    ] as const) {
      const [b0, b1, t1, t0] = face as [P, P, P, P];
      const at = (k: number): [P, P] => [
        { x: b0.x + (t0.x - b0.x) * k, y: b0.y + (t0.y - b0.y) * k },
        { x: b1.x + (t1.x - b1.x) * k, y: b1.y + (t1.y - b1.y) * k },
      ];
      const [m0, m1] = at(0.4);
      g.poly(flat([b0, b1, m1, m0])).fill({ color: 0x000000, alpha: dark * a });
      const [u0, u1] = at(0.88);
      g.poly(flat([u0, u1, t1, t0])).fill({ color: 0xffffff, alpha: sheen * a });
    }
    surface(g, x0, y0, x1, y1, z0, z1, a, look.colour);
  }
  if (edgeA > 0) {
    g.poly(flat(left)).stroke({ width: 0.022, color: EDGE, alpha: edgeA });
    g.poly(flat(right)).stroke({ width: 0.022, color: EDGE, alpha: edgeA });
  }
  // The near vertical corner (where the two visible sides meet) catches the light.
  if (h > 0.06)
    g.moveTo(pt(x1, y1, z0).x, pt(x1, y1, z0).y)
      .lineTo(pt(x1, y1, z1).x, pt(x1, y1, z1).y)
      .stroke({ width: 0.014, color: 0xffffff, alpha: 0.28 * a });
  if (!look.noAo && h > 0.12 && z0 === 0) {
    // Ambient occlusion: the sides darken just above the floor.
    const ao = Math.min(0.22, h * 0.35);
    g.poly(flat([pt(x0, y1, 0), pt(x1, y1, 0), pt(x1, y1, ao), pt(x0, y1, ao)])).fill({
      color: 0x000000,
      alpha: 0.14 * a,
    });
    g.poly(flat([pt(x1, y0, 0), pt(x1, y1, 0), pt(x1, y1, ao), pt(x1, y0, ao)])).fill({
      color: 0x000000,
      alpha: 0.14 * a,
    });
  }
  g.poly(flat(top)).fill({ color: look.top ?? shade(look.colour, LIGHT_TOP * 1.06), alpha: a });
  if (edgeA > 0) g.poly(flat(top)).stroke({ width: 0.018, color: EDGE, alpha: edgeA });
  // Bevel: light catches the top's front edges.
  const [t0, t1, t2, t3] = top as [P, P, P, P];
  g.moveTo(t3.x, t3.y)
    .lineTo(t2.x, t2.y)
    .lineTo(t1.x, t1.y)
    .stroke({ width: 0.02, color: 0xffffff, alpha: 0.35 * a });
  g.moveTo(t0.x, t0.y)
    .lineTo(t3.x, t3.y)
    .stroke({ width: 0.015, color: 0xffffff, alpha: 0.18 * a });
  return g;
}

/**
 * The inked finish (TD-413): painted tones on the two sides, the right one in heavy shadow, and brush strokes only where an artist would press: under an
 * overhang, along the floor, down the corner away from the light and part of the way along the top.
 */
function inkedBlock(
  g: Graphics,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  z0: number,
  z1: number,
  look: BlockLook,
  a: number,
): void {
  const h = z1 - z0;
  const rng = seeded(x0, y0, z0, x1, z1);
  const bold = Math.min(INK.weight, 0.012 + Math.min(h, x1 - x0, y1 - y0) * 0.12);
  if (h > 0.06) {
    surface(g, x0, y0, x1, y1, z0, z1, a, look.colour);
    paintFace(g, face.left(y1), x0, x1, z0, z1, false, a);
    paintFace(g, (u, v) => pt(x1, y1 + y0 - u, v), y0, y1, z0, z1, true, a);
  }
  const [c0, c1, c2, c3] = [pt(x0, y0, z1), pt(x1, y0, z1), pt(x1, y1, z1), pt(x0, y1, z1)];
  g.poly(flat([c0, c1, c2, c3])).fill({ color: look.top ?? shade(look.colour, LIGHT_TOP * 1.08), alpha: a });
  // The top falls away a little toward its far corner.
  g.poly(flat([c0, c1, pt(x1, y0 + (y1 - y0) * 0.4, z1)])).fill({ color: INK.colour, alpha: 0.07 * a });
  if ((look.edge ?? 0.45) <= 0) return;
  // Floor line and underside, then the shadowed outer edge, then broken strokes on the lit ones.
  inkStroke(g, pt(x0, y1, z0), pt(x1, y1, z0), bold * 1.25, a, 0.35, 0.9);
  inkStroke(g, pt(x1, y1, z0), pt(x1, y0, z0), bold * 1.25, a, 0.9, 0.3);
  inkStroke(g, pt(x1, y0, z0), pt(x1, y0, z1), bold * 0.9, a, 0.7, 0.3);
  inkStroke(g, pt(x0, y1, z0), pt(x0, y1, z1), bold * 0.6, 0.9 * a, 0.7, 0.2);
  inkStroke(g, c1, c2, bold * 0.7, 0.95 * a, 0.3, 0.7);
  inkStroke(g, c2, c3, bold * 0.6, 0.9 * a, 0.8, 0.15);
  const gone = 0.35 + rng() * 0.4;
  inkStroke(g, c0, { x: c0.x + (c1.x - c0.x) * gone, y: c0.y + (c1.y - c0.y) * gone }, bold * 0.4, 0.8 * a);
  inkStroke(
    g,
    c3,
    { x: c3.x + (c0.x - c3.x) * (1 - gone * 0.5), y: c3.y + (c0.y - c3.y) * (1 - gone * 0.5) },
    bold * 0.4,
    0.8 * a,
  );
}

/** Material detail on a block's two visible sides and top (inside `withMaterial`). */
function surface(
  g: Graphics,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  z0: number,
  z1: number,
  a: number,
  colour: number,
): void {
  const m = material;
  if (!m || m === 'glass' || m === 'plant' || m === 'paper') return;
  const w = x1 - x0;
  const d = y1 - y0;
  const h = z1 - z0;
  const line = (p: P, q: P, width: number, colour: number, alpha: number) =>
    g
      .moveTo(p.x, p.y)
      .lineTo(q.x, q.y)
      .stroke({ width, color: colour, alpha: alpha * a, cap: 'round' });
  // Shared finish (owner 19/12/2026: every prop looks like the barrels): panel seams like stave joints,
  // a dark trim line at the foot and head of each side, and a soft sheen on the lit edge.
  // Dark surfaces (the night street, the training hall) need a bright edge on each seam to read at all.
  const dark = ((colour >> 16) & 255) * 0.3 + ((colour >> 8) & 255) * 0.55 + (colour & 255) * 0.15 < 70;
  if (h > 0.2) {
    const seams = Math.max(0, Math.min(60, Math.round(w / (w > 1.6 ? 1.2 : 0.24)) - 1));
    for (let i = 1; i <= seams; i++) {
      const x = x0 + (w * i) / (seams + 1);
      line(pt(x, y1, z0 + 0.03), pt(x, y1, z1 - 0.03), 0.008, 0x000000, 0.2);
      line(pt(x + 0.012, y1, z0 + 0.03), pt(x + 0.012, y1, z1 - 0.03), 0.006, 0xffffff, dark ? 0.24 : 0.08);
    }
    const dseams = Math.max(0, Math.min(60, Math.round(d / (d > 1.6 ? 1.2 : 0.24)) - 1));
    for (let i = 1; i <= dseams; i++) {
      const y = y0 + (d * i) / (dseams + 1);
      line(pt(x1, y, z0 + 0.03), pt(x1, y, z1 - 0.03), 0.008, 0x000000, 0.16);
    }
    for (const zt of [z0 + 0.035, z1 - 0.035]) {
      line(pt(x0, y1, zt), pt(x1, y1, zt), 0.012, 0x000000, 0.22);
      if (dark) line(pt(x0, y1, zt + 0.014), pt(x1, y1, zt + 0.014), 0.008, 0xffffff, 0.2);
      line(pt(x1, y0, zt), pt(x1, y1, zt), 0.01, 0x000000, 0.18);
    }
  }
  if (m === 'wood') {
    // Grain running along each face, gently wavy, with the odd knot.
    const rows = Math.max(2, Math.round(h / 0.09));
    for (let i = 1; i < rows; i++) {
      const z = z0 + (h * i) / rows + (hash(i, x0) - 0.5) * 0.03;
      const wob = (hash(i, y0) - 0.5) * 0.025;
      line(pt(x0 + 0.02, y1, z), pt((x0 + x1) / 2, y1, z + wob), 0.006, 0x3a2412, 0.22);
      line(pt((x0 + x1) / 2, y1, z + wob), pt(x1 - 0.02, y1, z - wob * 0.5), 0.006, 0x3a2412, 0.22);
      if (d > 0.12) line(pt(x1, y0 + 0.02, z), pt(x1, y1 - 0.02, z + wob), 0.005, 0x3a2412, 0.18);
    }
    if (w > 0.3 && d > 0.2)
      for (let i = 1; i < 5; i++) {
        const y = y0 + (d * i) / 5;
        line(pt(x0 + 0.03, y, z1), pt(x1 - 0.03, y + (hash(i, z1) - 0.5) * 0.04, z1), 0.005, 0x3a2412, 0.16);
      }
  } else if (inked && m !== 'fabric' && m !== 'stone') {
    // Painted metal and plastic have no shine: their scuffs come with the inked faces.
  } else if (m === 'metal') {
    // Brushed streaks down the sides and a specular strip near the lit edge.
    const n = Math.max(3, Math.round(w / 0.06));
    for (let i = 1; i < n; i++) {
      const x = x0 + (w * i) / n;
      line(pt(x, y1, z0 + 0.02), pt(x, y1, z1 - 0.02), 0.004, 0xffffff, 0.06 + 0.05 * hash(i, x0));
    }
    const sx = x0 + w * 0.18;
    line(pt(sx, y1, z0 + h * 0.08), pt(sx, y1, z1 - h * 0.06), Math.min(0.03, w * 0.08), 0xffffff, 0.16);
  } else if (m === 'plastic' || m === 'ceramic') {
    // A soft glossy sheen across the upper part of the lit side.
    const zs = z0 + h * 0.7;
    line(pt(x0 + w * 0.12, y1, zs), pt(x1 - w * 0.25, y1, zs + h * 0.08), Math.min(0.05, h * 0.18), 0xffffff, 0.12);
  } else if (m === 'fabric') {
    // A fine weave: faint crossing threads.
    const n = Math.max(3, Math.round(w / 0.05));
    for (let i = 1; i < n; i++) {
      const x = x0 + (w * i) / n;
      line(pt(x, y1, z0 + 0.02), pt(x, y1, z1 - 0.02), 0.003, 0x000000, 0.07);
    }
    const r = Math.max(3, Math.round(h / 0.05));
    for (let i = 1; i < r; i++) {
      const z = z0 + (h * i) / r;
      line(pt(x0 + 0.02, y1, z), pt(x1 - 0.02, y1, z), 0.003, 0xffffff, 0.05);
    }
  } else if (m === 'stone') {
    for (let i = 0; i < 14; i++) {
      const u = hash(i, x0 + y0);
      const v = hash(i + 7, z1);
      const p = pt(x0 + w * u, y1, z0 + h * v);
      g.circle(p.x, p.y, 0.008).fill({ color: i % 2 ? 0xffffff : 0x000000, alpha: 0.12 * a });
    }
  }
}

/** How far a shadow reaches and how dark it is: one hard-edged shape of ink, or three soft ones without the inked look. */
const castTones = (reach: number): readonly (readonly [number, number])[] =>
  inked
    ? [[reach * 0.62, INK.castAlpha]]
    : [
        [reach, 0.07],
        [reach * 0.6, 0.08],
        [reach * 0.25, 0.1],
      ];

/** A soft drop shadow for a footprint: light from the top-left, so it falls down and to the right. */
export function isoShadow(g: Graphics, x0: number, y0: number, x1: number, y1: number, heightM: number): Graphics {
  const reach = Math.min(0.9, 0.12 + heightM * 0.35);
  for (const [grow, alpha] of castTones(reach)) {
    g.poly(
      flat([
        pt(x0, y0, 0),
        pt(x1 + grow, y0 + grow * 0.3, 0),
        pt(x1 + grow, y1 + grow, 0),
        pt(x0 + grow * 0.3, y1 + grow, 0),
        pt(x0, y1, 0),
      ]),
    ).fill({ color: inked ? INK.colour : 0x1a120a, alpha });
  }
  return g;
}

/** A soft cast shadow for a round object (vase, pot, post): a long ellipse that falls down and to the right like the box shadow. */
export function isoRoundShadow(g: Graphics, radiusM: number, heightM: number): Graphics {
  const reach = Math.min(0.9, 0.12 + heightM * 0.35);
  const c = pt(0, 0, 0);
  for (const [grow, alpha] of castTones(reach))
    g.ellipse(c.x + grow * 0.6, c.y + grow * 0.35, radiusM + grow * 0.7, (radiusM + grow * 0.25) * ISO_T).fill({
      color: inked ? INK.colour : 0x1a120a,
      alpha,
    });
  return g;
}

/** A point on a face, for drawing details (screens, drawers, books). */
export const face = {
  /** The +y face (left on screen): u along x, v up. */
  left: (y1: number) => (u: number, v: number) => pt(u, y1, v),
  /** The +x face (right on screen): u along y, v up. */
  right: (x1: number) => (u: number, v: number) => pt(x1, u, v),
  /** The top at height z: u along x, v along y. */
  top: (z: number) => (u: number, v: number) => pt(u, v, z),
};

/** A quad on a face from (u0, v0) to (u1, v1). */
export function faceQuad(
  g: Graphics,
  at: (u: number, v: number) => P,
  u0: number,
  v0: number,
  u1: number,
  v1: number,
): Graphics {
  return g.poly(flat([at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)]));
}

/** An upright cylinder (bins, pots, bottles) with a lit side and an elliptical top. */
export function isoCylinder(
  g: Graphics,
  cx: number,
  cy: number,
  z0: number,
  r: number,
  h: number,
  colour: number,
  alpha = 1,
): Graphics {
  const b = pt(cx, cy, z0);
  const t = pt(cx, cy, z0 + h);
  // A floor circle of radius r projects to an ellipse r wide and r·T tall.
  const rx = r;
  const ry = r * ISO_T;
  const lit = (k: number): number =>
    inked
      ? k < 0.3
        ? 1.02 - 0.12 * Math.abs(k + 0.4)
        : 0.5
      : Math.min(1.12, Math.max(0.5, 0.62 + 0.5 * (1 - ((k + 0.45) / 1.45) ** 2)));
  g.ellipse(b.x + 0.04, b.y + 0.02, rx * 1.25, ry * 1.25).fill({ color: 0x0a0806, alpha: 0.18 * alpha });
  g.ellipse(b.x, b.y, rx, ry).fill({ color: shade(colour, 0.6), alpha });
  // Shared barrel finish: curved bands lit from the upper left, a dark seam between neighbours,
  // trim rings near the foot and rim, and a bright rim.
  const bands = Math.max(5, Math.min(9, Math.round(r / 0.04)));
  for (let i = 0; i < bands; i++) {
    const s0 = Math.sin(-Math.PI / 2 + (Math.PI * i) / bands);
    const s1 = Math.sin(-Math.PI / 2 + (Math.PI * (i + 1)) / bands);
    const arc = (s: number): number => ry * Math.sqrt(Math.max(0, 1 - s * s));
    g.poly([
      b.x + rx * s0,
      t.y + arc(s0),
      b.x + rx * s1,
      t.y + arc(s1),
      b.x + rx * s1,
      b.y + arc(s1),
      b.x + rx * s0,
      b.y + arc(s0),
    ]).fill({ color: shade(colour, lit((s0 + s1) / 2) * (0.96 + (0.08 * ((i * 7) % 3)) / 2)), alpha });
    if (i > 0)
      g.moveTo(b.x + rx * s0, t.y + arc(s0))
        .lineTo(b.x + rx * s0, b.y + arc(s0))
        .stroke({ width: 0.008, color: 0x000000, alpha: 0.18 * alpha });
  }
  if (h > 0.12 && alpha > 0.6)
    for (const k of [0.06, 0.94]) {
      const y = b.y + (t.y - b.y) * k;
      // Front half only: the back half of a ring would show through the solid body.
      g.moveTo(b.x - rx, y);
      for (let i = 1; i <= 12; i++) {
        const a = (Math.PI * i) / 12;
        g.lineTo(b.x - rx * Math.cos(a), y + ry * Math.sin(a));
      }
      g.stroke({ width: 0.012, color: 0x000000, alpha: 0.22 * alpha });
    }
  if (inked && alpha > 0.6) {
    // Ink down the side away from the light with hatching at its edge, a heavy line on the floor and a lighter one round the rim.
    const rng = seeded(cx, cy, r, h);
    const arcY = (s: number): number => ry * Math.sqrt(Math.max(0, 1 - s * s));
    const side = (s: number, k: number): P => ({ x: b.x + rx * s, y: b.y + arcY(s) + (t.y - b.y) * k });
    g.poly(flat([side(0.62, 0), side(0.82, 0), side(1, 0), side(1, 1), side(0.86, 0.96), side(0.74, 0.4)])).fill({
      color: INK.colour,
      alpha: 0.75,
    });
    if (h > 0.12)
      for (let i = 0; i < Math.min(9, h / 0.06); i++) {
        const k = 0.05 + (i * 0.06) / h;
        if (k < 0.9) inkStroke(g, side(0.72, k), side(0.28 + rng() * 0.2, k + 0.05), 0.011, 0.8, 1, 0.1);
      }
    const bold = Math.min(INK.weight, 0.01 + r * 0.09);
    for (let i = 0; i < 8; i++) {
      const [s0, s1] = [-1 + i / 4, -1 + (i + 1) / 4];
      inkStroke(g, side(s0, 0), side(s1, 0), bold * (0.5 + i * 0.1), 1, 0.8, 0.9);
      inkStroke(g, side(s0, 1), side(s1, 1), bold * (0.25 + i * 0.07), 0.9, 0.8, 0.9);
    }
    inkStroke(g, side(1, 0), side(1, 1), bold, 1, 0.8, 0.3);
    inkStroke(g, side(-1, 0), side(-1, 1), bold * 0.5, 0.9, 0.5, 0.2);
    g.ellipse(t.x, t.y, rx, ry).fill({ color: shade(colour, 1.08), alpha });
    return g;
  }
  g.moveTo(b.x - rx, b.y)
    .lineTo(t.x - rx, t.y)
    .moveTo(b.x + rx, b.y)
    .lineTo(t.x + rx, t.y)
    .stroke({ width: 0.018, color: EDGE, alpha: 0.5 * alpha });
  g.ellipse(t.x, t.y, rx, ry)
    .fill({ color: shade(colour, 1.1), alpha })
    .stroke({ width: 0.018, color: EDGE, alpha: 0.55 * alpha });
  g.ellipse(t.x - rx * 0.12, t.y - ry * 0.08, rx * 0.7, ry * 0.7).stroke({
    width: 0.01,
    color: 0xffffff,
    alpha: 0.22 * alpha,
  });
  return g;
}
