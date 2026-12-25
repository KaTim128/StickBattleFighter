import type { Graphics } from 'pixi.js';
import { INK, inkStroke, paintFace, SHADOW, SOFT_CAST, SUN, seeded, shade, vivid } from './painted-light';
import { ISO_T, iso } from './projection';

/**
 * Drawing helpers for the 2.5D look (TD-045, owner-approved mockups): bevelled blocks lit from
 * the top-left, soft floor shadows and ambient occlusion where things meet the floor.
 * Coordinates are WORLD metres relative to an anchor (the node's own position), so a drawing
 * can be built once and moved by its node.
 */
const LIGHT_TOP = 1.1;
/** The +y face (towards the viewer, left on screen) catches the light from the top-left. */
const LIGHT_LEFT = 0.93;
/** The +x face (right on screen) is in shade. */
const LIGHT_RIGHT = 0.58;

export { shade };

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
  const colour = vivid(look.colour);
  const left = [pt(x0, y1, z0), pt(x1, y1, z0), pt(x1, y1, z1), pt(x0, y1, z1)];
  const right = [pt(x1, y0, z0), pt(x1, y1, z0), pt(x1, y1, z1), pt(x1, y0, z1)];
  g.poly(flat(left)).fill({ color: shade(colour, LIGHT_LEFT), alpha: a });
  g.poly(flat(right)).fill({ color: shade(colour, LIGHT_RIGHT), alpha: a });
  const [c0, c1, c2, c3] = [pt(x0, y0, z1), pt(x1, y0, z1), pt(x1, y1, z1), pt(x0, y1, z1)];
  const topColour = look.top === undefined ? shade(colour, LIGHT_TOP) : vivid(look.top);
  const edgeA = Math.min(1, (look.edge ?? 0.45) * 1.7) * a;
  // Glass and other see-through things: just their faces and a bright rim.
  if (a <= 0.6) {
    g.poly(flat([c0, c1, c2, c3])).fill({ color: topColour, alpha: a });
    if (edgeA > 0) {
      for (const f of [left, right, [c0, c1, c2, c3]])
        g.poly(flat(f)).stroke({ width: 0.018, color: INK.colour, alpha: edgeA * 0.6 });
      g.moveTo(c3.x, c3.y)
        .lineTo(c2.x, c2.y)
        .lineTo(c1.x, c1.y)
        .stroke({ width: 0.02, color: SUN, alpha: 0.6 * a });
    }
    return g;
  }
  const h = z1 - z0;
  const bold = Math.min(INK.weight, 0.01 + Math.min(h, x1 - x0, y1 - y0) * 0.1);
  if (h > 0.06) {
    surface(g, x0, y0, x1, y1, z0, z1, a, look.colour);
    paintFace(g, face.left(y1), x0, x1, z0, z1, false, a);
    paintFace(g, (u, v) => pt(x1, y1 + y0 - u, v), y0, y1, z0, z1, true, a);
    // Light bounced off the floor warms the foot of the shaded side.
    g.poly(flat([pt(x1, y0, z0), pt(x1, y1, z0), pt(x1, y1, z0 + h * 0.3), pt(x1, y0, z0 + h * 0.3)])).fill({
      color: 0xffa860,
      alpha: 0.05 * a,
    });
    if (!look.noAo && h > 0.12 && z0 === 0) {
      // Where it stands on the floor no light gets in.
      const ao = Math.min(0.07, h * 0.2);
      for (const f of [
        [pt(x0, y1, 0), pt(x1, y1, 0), pt(x1, y1, ao), pt(x0, y1, ao)],
        [pt(x1, y0, 0), pt(x1, y1, 0), pt(x1, y1, ao), pt(x1, y0, ao)],
      ])
        g.poly(flat(f)).fill({ color: SHADOW, alpha: 0.3 * a });
    }
  }
  g.poly(flat([c0, c1, c2, c3])).fill({ color: topColour, alpha: a });
  topLight(g, x0, y0, x1, y1, z1, a);
  if (edgeA <= 0) return g;
  // Contours, heaviest on the floor and away from the sun; then the sun along the near top edges and down the near corner.
  inkStroke(g, pt(x0, y1, z0), pt(x1, y1, z0), bold * 1.2, edgeA, 0.5, 0.9);
  inkStroke(g, pt(x1, y1, z0), pt(x1, y0, z0), bold * 1.2, edgeA, 0.9, 0.5);
  inkStroke(g, pt(x1, y0, z0), pt(x1, y0, z1), bold * 0.9, edgeA, 0.8, 0.5);
  inkStroke(g, pt(x0, y1, z0), pt(x0, y1, z1), bold * 0.6, 0.85 * edgeA, 0.8, 0.5);
  inkStroke(g, c0, c1, bold * 0.5, 0.75 * edgeA, 0.5, 0.8);
  inkStroke(g, c3, c0, bold * 0.45, 0.65 * edgeA, 0.5, 0.5);
  const thin = Math.min(0.02, 0.008 + Math.min(h, x1 - x0) * 0.03);
  g.moveTo(c3.x, c3.y)
    .lineTo(c2.x, c2.y)
    .stroke({ width: thin, color: SUN, alpha: 0.62 * a, cap: 'round' });
  g.moveTo(c2.x, c2.y)
    .lineTo(c1.x, c1.y)
    .stroke({ width: thin, color: SUN, alpha: 0.4 * a, cap: 'round' });
  if (h > 0.06) {
    const foot = pt(x1, y1, z0 + h * 0.35);
    g.moveTo(foot.x, foot.y)
      .lineTo(c2.x, c2.y)
      .stroke({ width: thin * 0.8, color: SUN, alpha: 0.3 * a, cap: 'round' });
  }
  return g;
}

/** Sun on a flat top: it falls away toward the far corner, and polished tops hold a slanting band of sky. */
function topLight(g: Graphics, x0: number, y0: number, x1: number, y1: number, z: number, a: number): void {
  const [w, d] = [x1 - x0, y1 - y0];
  if (w * d < 0.015) return;
  for (const k of [0.75, 0.5, 0.28])
    g.poly(flat([pt(x1 - w * k, y0, z), pt(x1, y0, z), pt(x1, y0 + d * k, z)])).fill({
      color: SHADOW,
      alpha: 0.05 * a,
    });
  for (const k of [0.8, 0.45])
    g.poly(flat([pt(x0, y1 - d * k, z), pt(x0, y1, z), pt(x0 + w * k, y1, z)])).fill({ color: SUN, alpha: 0.07 * a });
  const gloss =
    material === 'metal' || material === 'ceramic' || material === 'glass'
      ? 0.2
      : material === 'plastic'
        ? 0.13
        : material === 'wood'
          ? 0.08
          : 0;
  if (gloss > 0 && w * d > 0.05)
    for (const [from, to, k] of [
      [0.22, 0.4, 1],
      [0.46, 0.51, 0.8],
    ] as const)
      g.poly(
        flat([
          pt(x0 + w * from, y0, z),
          pt(x0 + w * to, y0, z),
          pt(x0 + w * to * 0.72, y1, z),
          pt(x0 + w * from * 0.5, y1, z),
        ]),
      ).fill({
        color: 0xffffff,
        alpha: gloss * k * a,
      });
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
    // Boards differ a little in colour, as cut wood does.
    if (h > 0.2)
      for (let i = 0; i < rows; i += 2) {
        const [z, up] = [z0 + (h * i) / rows, z0 + (h * (i + 1)) / rows];
        const warm = hash(i, w) > 0.5;
        g.poly(flat([pt(x0, y1, z), pt(x1, y1, z), pt(x1, y1, up), pt(x0, y1, up)])).fill({
          color: warm ? 0xc9752a : 0x3a1c0c,
          alpha: 0.09 * a,
        });
      }
    for (let i = 1; i < rows; i++) {
      const z = z0 + (h * i) / rows + (hash(i, x0) - 0.5) * 0.03;
      const wob = (hash(i, y0) - 0.5) * 0.025;
      line(pt(x0 + 0.02, y1, z), pt((x0 + x1) / 2, y1, z + wob), 0.007, 0x33180a, 0.34);
      line(pt((x0 + x1) / 2, y1, z + wob), pt(x1 - 0.02, y1, z - wob * 0.5), 0.007, 0x33180a, 0.34);
      if (d > 0.12) line(pt(x1, y0 + 0.02, z), pt(x1, y1 - 0.02, z + wob), 0.006, 0x33180a, 0.3);
    }
    if (w > 0.3 && d > 0.2)
      for (let i = 1; i < 5; i++) {
        const y = y0 + (d * i) / 5;
        line(pt(x0 + 0.03, y, z1), pt(x1 - 0.03, y + (hash(i, z1) - 0.5) * 0.04, z1), 0.006, 0x33180a, 0.26);
      }
  } else if (m === 'metal') {
    // Brushed streaks down the sides and a specular strip near the lit edge.
    const n = Math.max(3, Math.round(w / 0.06));
    for (let i = 1; i < n; i++) {
      const x = x0 + (w * i) / n;
      line(pt(x, y1, z0 + 0.02), pt(x, y1, z1 - 0.02), 0.004, 0xffffff, 0.06 + 0.05 * hash(i, x0));
    }
    // It mirrors the bright sky in upright bands, the dark horizon between them.
    for (const [u, wide, colour, alpha] of [
      [0.16, 0.1, 0xffffff, 0.3],
      [0.27, 0.035, 0xffffff, 0.22],
      [0.5, 0.16, SHADOW, 0.16],
      [0.78, 0.07, 0xdcebff, 0.18],
    ] as const)
      line(pt(x0 + w * u, y1, z0 + 0.02), pt(x0 + w * u, y1, z1 - 0.02), Math.min(0.12, w * wide), colour, alpha);
    line(pt(x1, y0 + d * 0.3, z0 + 0.02), pt(x1, y0 + d * 0.3, z1 - 0.02), Math.min(0.06, d * 0.08), 0xbcd4ff, 0.2);
  } else if (m === 'plastic' || m === 'ceramic') {
    // A soft glossy sheen across the upper part of the lit side.
    const zs = z0 + h * 0.7;
    line(pt(x0 + w * 0.12, y1, zs), pt(x1 - w * 0.25, y1, zs + h * 0.08), Math.min(0.07, h * 0.2), 0xffffff, 0.24);
    line(
      pt(x0 + w * 0.12, y1, zs - h * 0.16),
      pt(x0 + w * 0.42, y1, zs - h * 0.13),
      Math.min(0.025, h * 0.07),
      0xffffff,
      0.18,
    );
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

/** A soft drop shadow for a footprint: light from the top-left, so it falls down and to the right, darkest where the thing touches the floor. */
export function isoShadow(g: Graphics, x0: number, y0: number, x1: number, y1: number, heightM: number): Graphics {
  const reach = Math.min(1.1, 0.14 + heightM * 0.42);
  for (const [k, alpha] of SOFT_CAST) {
    const grow = reach * k;
    g.poly(
      flat([
        pt(x0, y0, 0),
        pt(x1 + grow * 0.7, y0 + grow * 0.1, 0),
        pt(x1 + grow, y0 + grow * 0.35, 0),
        pt(x1 + grow, y1 + grow * 0.75, 0),
        pt(x1 + grow * 0.75, y1 + grow, 0),
        pt(x0 + grow * 0.35, y1 + grow, 0),
        pt(x0 + grow * 0.1, y1 + grow * 0.7, 0),
        pt(x0, y1, 0),
      ]),
    ).fill({ color: SHADOW, alpha });
  }
  for (const near of [0.07, 0.035])
    g.poly(
      flat([
        pt(x0 - near, y0 - near, 0),
        pt(x1 + near, y0 - near, 0),
        pt(x1 + near, y1 + near, 0),
        pt(x0 - near, y1 + near, 0),
      ]),
    ).fill({
      color: SHADOW,
      alpha: 0.2,
    });
  return g;
}

/** A soft cast shadow for a round object (vase, pot, post): a long ellipse that falls down and to the right like the box shadow. */
export function isoRoundShadow(g: Graphics, radiusM: number, heightM: number): Graphics {
  const reach = Math.min(1.1, 0.14 + heightM * 0.42);
  const c = pt(0, 0, 0);
  for (const [k, alpha] of SOFT_CAST) {
    const grow = reach * k;
    g.ellipse(c.x + grow * 0.6, c.y + grow * 0.35, radiusM + grow * 0.7, (radiusM + grow * 0.25) * ISO_T).fill({
      color: SHADOW,
      alpha,
    });
  }
  for (const near of [0.07, 0.035])
    g.ellipse(c.x, c.y, radiusM + near, (radiusM + near) * ISO_T).fill({ color: SHADOW, alpha: 0.2 });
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
  // Round light: the sun left of the middle, turning into shade on the right with a little sky at the very edge.
  const lit = (k: number): number =>
    0.5 + 0.68 * Math.max(0, 1 - ((k + 0.38) / 1.25) ** 2) + 0.14 * Math.max(0, (k - 0.8) / 0.2);
  colour = vivid(colour);
  g.ellipse(b.x + 0.04, b.y + 0.02, rx * 1.25, ry * 1.25).fill({ color: 0x0a0806, alpha: 0.18 * alpha });
  g.ellipse(b.x, b.y, rx, ry).fill({ color: shade(colour, 0.6), alpha });
  // Shared barrel finish: curved bands lit from the upper left, a dark seam between neighbours,
  // trim rings near the foot and rim, and a bright rim.
  const bands = Math.max(8, Math.min(16, Math.round(r / 0.022)));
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
    ]).fill({ color: shade(colour, lit((s0 + s1) / 2)), alpha });
    if (i % 2 === 1)
      g.moveTo(b.x + rx * s0, t.y + arc(s0))
        .lineTo(b.x + rx * s0, b.y + arc(s0))
        .stroke({ width: 0.006, color: SHADOW, alpha: 0.12 * alpha });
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
  const arcY = (k: number): number => ry * Math.sqrt(Math.max(0, 1 - k * k));
  const side = (k: number, up: number): P => ({ x: b.x + rx * k, y: b.y + arcY(k) + (t.y - b.y) * up });
  if (alpha > 0.6) {
    // Shade gathers at its foot; a glint runs down the sunny side, brighter on polished things.
    for (const up of [0.4, 0.24, 0.1]) {
      const band: P[] = [];
      for (let i = 0; i <= 10; i++) band.push(side(-1 + i / 5, 0));
      for (let i = 10; i >= 0; i--) band.push(side(-1 + i / 5, up));
      g.poly(flat(band)).fill({ color: SHADOW, alpha: 0.1 });
    }
    const gloss =
      material === 'metal' || material === 'ceramic' || material === 'glass'
        ? 0.42
        : material === 'plastic'
          ? 0.3
          : 0.14;
    const [g0, g1] = [side(-0.5, 0.12), side(-0.5, 0.9)];
    g.moveTo(g0.x, g0.y)
      .lineTo(g1.x, g1.y)
      .stroke({ width: rx * 0.16, color: 0xffffff, alpha: gloss, cap: 'round' });
  }
  const bold = Math.min(INK.weight, 0.008 + r * 0.07);
  const edge = 0.75 * alpha;
  for (let i = 0; i < 8; i++) {
    const [k0, k1] = [-1 + i / 4, -1 + (i + 1) / 4];
    inkStroke(g, side(k0, 0), side(k1, 0), bold * (0.5 + i * 0.1), edge, 0.8, 0.9);
  }
  inkStroke(g, side(1, 0), side(1, 1), bold, edge, 0.8, 0.5);
  inkStroke(g, side(-1, 0), side(-1, 1), bold * 0.5, edge * 0.85, 0.6, 0.4);
  g.ellipse(t.x, t.y, rx, ry)
    .fill({ color: shade(colour, LIGHT_TOP), alpha })
    .stroke({ width: bold * 0.5, color: INK.colour, alpha: edge * 0.7 });
  g.ellipse(t.x - rx * 0.16, t.y + ry * 0.1, rx * 0.66, ry * 0.62).fill({ color: SUN, alpha: 0.12 * alpha });
  // The near rim catches the sun.
  g.moveTo(t.x - rx * 0.94, t.y + ry * 0.34);
  for (let i = 1; i <= 8; i++) {
    const k = -0.94 + (i / 8) * 1.5;
    g.lineTo(t.x + rx * k, t.y + arcY(k));
  }
  g.stroke({ width: Math.min(0.018, 0.006 + r * 0.05), color: SUN, alpha: 0.55 * alpha, cap: 'round' });
  return g;
}
