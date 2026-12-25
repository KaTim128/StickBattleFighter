import type { Graphics } from 'pixi.js';
import type { CrystalPiece, CrystalWall, CrystalWallWorld } from '../abilities/crystal-wall-world';

type Point = { x: number; y: number };
type Project = (x: number, y: number, z?: number) => Point;
/** Hands a depth-sorted layer for a solid at this floor spot (so fighters in front of it are drawn over it). */
export type CrystalLayer = (at: { x: number; y: number }, bias?: number) => Graphics;

/**
 * Prismor's Crystal Wall, drawn from the world's state every frame (owner, 16/12/2026): a curved row of tall faceted crystal prisms, each its own
 * depth-sorted solid so a fighter walking in front of the arc is drawn over it and one behind is hidden by it. Each block is a crystal column with
 * a lit face, a shaded face and a pointed tip that follows the block's own turn round the arc. It grows out of the floor over `riseS`, glows steadily
 * while it stands, and flickers over its last half second so its end is never a surprise.
 */
const OUT = 0x120d38;
const BODY = 0x6f64ff;
const LIT = 0xb9b0ff;
const DARK = 0x3a2fa8;
const GLOW = 0x4aa8ff;
const CORE = 0xe9e2ff;
const FULL_M = 1.9;
const WARN_S = 0.5;

const ease = (k: number): number => 1 - (1 - Math.min(1, Math.max(0, k))) ** 3;
const flat = (pts: Point[]): number[] => pts.flatMap((p) => [p.x, p.y]);

const mix = (c0: number, c1: number, k: number): number => {
  const r = ((c0 >> 16) & 255) + (((c1 >> 16) & 255) - ((c0 >> 16) & 255)) * k;
  const gr = ((c0 >> 8) & 255) + (((c1 >> 8) & 255) - ((c0 >> 8) & 255)) * k;
  const bl = (c0 & 255) + ((c1 & 255) - (c0 & 255)) * k;
  return (Math.round(r) << 16) | (Math.round(gr) << 8) | Math.round(bl);
};
/** A facet's colour from how squarely it faces the light (0 = away, 1 = toward): deep indigo, violet-blue, pale lilac, near white. */
const facetTone = (k: number): number => (k < 0.5 ? mix(DARK, BODY, k * 2) : mix(BODY, LIT, (k - 0.5) * 2));
const SIDES = 6;
const LIGHT = { x: -0.6, y: -0.8 };

interface Crystal {
  x: number;
  y: number;
  /** Footprint half sizes along the piece's own two directions, and the direction itself. */
  rd: number;
  rw: number;
  angle: number;
  h: number;
  /** The tip's sideways lean, in metres along the piece's width direction. */
  lean: number;
}

/** One faceted hexagonal crystal: shaded side facets, a darker lower band, a pointed multi-facet tip, an inner glow and bright edge lines. */
function drawCrystal(g: Graphics, P: Project, c: Crystal, alpha: number, t: number): void {
  const ux = Math.cos(c.angle);
  const uy = Math.sin(c.angle);
  const tx = -uy;
  const ty = ux;
  const ring = (k: number, z: number, scale: number): Point => {
    const th = (k / SIDES) * Math.PI * 2;
    const a = Math.cos(th) * c.rd * scale;
    const b = Math.sin(th) * c.rw * scale;
    return P(c.x + ux * a + tx * b, c.y + uy * a + ty * b, z);
  };
  const shoulderZ = c.h * 0.68;
  const tip = P(c.x + tx * c.lean, c.y + ty * c.lean, c.h);
  const base = Array.from({ length: SIDES }, (_, k) => ring(k, 0, 1));
  const top = Array.from({ length: SIDES }, (_, k) => ring(k, shoulderZ, 0.78));
  const area = (poly: Point[]): number => {
    let s = 0;
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i]!;
      const q = poly[(i + 1) % poly.length]!;
      s += p.x * q.y - q.x * p.y;
    }
    return s;
  };
  g.poly(flat(base)).fill({ color: OUT, alpha: alpha * 0.85 });
  const faces: { k: number; depth: number; lit: number }[] = [];
  for (let k = 0; k < SIDES; k++) {
    const th = ((k + 0.5) / SIDES) * Math.PI * 2;
    const nx = (ux * Math.cos(th)) / c.rd + (tx * Math.sin(th)) / c.rw;
    const ny = (uy * Math.cos(th)) / c.rd + (ty * Math.sin(th)) / c.rw;
    const len = Math.hypot(nx, ny) || 1;
    const lit = 0.5 - 0.5 * ((nx / len) * LIGHT.x + (ny / len) * LIGHT.y);
    const k2 = (k + 1) % SIDES;
    if (area([base[k]!, base[k2]!, top[k2]!, top[k]!]) > 0) faces.push({ k, depth: ny / len, lit });
  }
  faces.sort((p, q) => p.depth - q.depth);
  for (const f of faces) {
    const k2 = (f.k + 1) % SIDES;
    const quad = flat([base[f.k]!, base[k2]!, top[k2]!, top[f.k]!]);
    g.poly(quad).fill({ color: facetTone(f.lit), alpha: alpha * 0.93 });
    // The lower third sits in shade: a darker band that makes the crystal read as having depth.
    const lowA = {
      x: base[f.k]!.x + (top[f.k]!.x - base[f.k]!.x) * 0.3,
      y: base[f.k]!.y + (top[f.k]!.y - base[f.k]!.y) * 0.3,
    };
    const lowB = {
      x: base[k2]!.x + (top[k2]!.x - base[k2]!.x) * 0.3,
      y: base[k2]!.y + (top[k2]!.y - base[k2]!.y) * 0.3,
    };
    g.poly(flat([base[f.k]!, base[k2]!, lowB, lowA])).fill({ color: OUT, alpha: alpha * 0.28 });
    g.poly(quad).stroke({ width: 0.025, color: OUT, alpha: alpha * 0.8 });
  }
  for (const f of faces) {
    const k2 = (f.k + 1) % SIDES;
    const tri = flat([top[f.k]!, top[k2]!, tip]);
    g.poly(tri).fill({ color: facetTone(Math.min(1, f.lit + 0.22)), alpha: alpha * 0.95 });
    g.poly(tri).stroke({ width: 0.022, color: OUT, alpha: alpha * 0.75 });
  }
  // A bright edge down the lit side and a translucent glowing core: the crystal looks lit from inside.
  const lead = faces[faces.length - 1];
  if (lead) {
    const k2 = (lead.k + 1) % SIDES;
    g.moveTo(base[lead.k]!.x, base[lead.k]!.y)
      .lineTo(top[lead.k]!.x, top[lead.k]!.y)
      .lineTo(tip.x, tip.y)
      .stroke({ width: 0.04, color: CORE, alpha: alpha * 0.55 });
    g.moveTo(base[k2]!.x, base[k2]!.y)
      .lineTo(top[k2]!.x, top[k2]!.y)
      .stroke({ width: 0.025, color: CORE, alpha: alpha * 0.3 });
  }
  const c0 = P(c.x, c.y, c.h * 0.08);
  const c1 = P(c.x, c.y, shoulderZ * 0.95);
  g.moveTo(c0.x, c0.y)
    .lineTo(c1.x, c1.y)
    .stroke({ width: 0.11, color: GLOW, alpha: alpha * 0.22 });
  g.moveTo(c0.x, c0.y)
    .lineTo(c1.x, c1.y)
    .stroke({ width: 0.035, color: CORE, alpha: alpha * 0.5 });
  // Now and then a sharp glint crosses the tip.
  const glint = Math.max(0, Math.sin(t * 2.2 + c.x * 5 + c.y * 3) - 0.6) / 0.4;
  const [far, thin] = [0.16 * glint, 0.022 * glint];
  if (glint > 0)
    g.poly([
      tip.x - far,
      tip.y,
      tip.x - thin,
      tip.y - thin,
      tip.x,
      tip.y - far,
      tip.x + thin,
      tip.y - thin,
      tip.x + far,
      tip.y,
      tip.x + thin,
      tip.y + thin,
      tip.x,
      tip.y + far,
      tip.x - thin,
      tip.y + thin,
    ]).fill({ color: 0xffffff, alpha });
}

function drawPiece(g: Graphics, P: Project, p: CrystalPiece, h: number, alpha: number, t: number): void {
  const seed = Math.sin(p.x * 12.9898 + p.y * 78.233) * 43758.5453;
  const r = seed - Math.floor(seed);
  // A main crystal, and a shorter shard over each joint with its neighbours, so no daylight shows through the wall (owner, 26/12/2026).
  const sideX = -Math.sin(p.angleRad);
  const sideY = Math.cos(p.angleRad);
  const shards: Crystal[] = [
    {
      x: p.x + sideX * p.halfW * 0.86,
      y: p.y + sideY * p.halfW * 0.86,
      rd: p.halfD * 0.62,
      rw: p.halfW * 0.5,
      angle: p.angleRad + 0.3,
      h: h * (0.66 + 0.12 * r),
      lean: p.halfW * 0.1,
    },
    {
      x: p.x - sideX * p.halfW * 0.86,
      y: p.y - sideY * p.halfW * 0.86,
      rd: p.halfD * 0.62,
      rw: p.halfW * 0.5,
      angle: p.angleRad - 0.4,
      h: h * (0.62 + 0.12 * (1 - r)),
      lean: -p.halfW * 0.12,
    },
  ];
  // The shards lie toward the back of the cluster (drawn first) so the tall crystal stands in front.
  for (const s of shards) drawCrystal(g, P, s, alpha, t);
  drawCrystal(
    g,
    P,
    { x: p.x, y: p.y, rd: p.halfD * 0.95, rw: p.halfW * 1.08, angle: p.angleRad, h, lean: (r - 0.5) * p.halfW * 0.5 },
    alpha,
    t,
  );
}

function drawWall(f: Graphics, P: Project, layer: CrystalLayer, w: CrystalWall, t: number): void {
  const d = w.spec;
  const rise = ease(w.ageS / d.riseS);
  const left = d.lifeS - w.ageS;
  const warn = left < WARN_S ? 0.55 + 0.45 * Math.sin(t * 40) : 1;
  const alpha = Math.max(0.2, Math.min(1, warn));
  // A pale glow on the floor along the whole arc: where the wall stands, and what it covers.
  for (const p of w.pieces) {
    f.ellipse(p.x, p.y, p.halfW * 1.15, p.halfD * 1.5).fill({ color: GLOW, alpha: 0.16 * rise * alpha });
    f.ellipse(p.x, p.y, p.halfW * 1.15, p.halfD * 1.5).stroke({ width: 0.03, color: LIT, alpha: 0.28 * rise * alpha });
  }
  for (const p of w.pieces) {
    const g = layer({ x: p.x, y: p.y });
    drawPiece(g, P, p, Math.max(0.04, FULL_M * rise * p.heightK), alpha, t);
  }
}

/** Draw Prismor's crystal walls: floor glow into `f`, the crystal blocks into depth-sorted layers from `layer`. */
export function drawCrystalWalls(
  f: Graphics,
  P: Project,
  world: CrystalWallWorld,
  t: number,
  layer: CrystalLayer,
): void {
  for (const w of world.walls) drawWall(f, P, layer, w, t);
}
