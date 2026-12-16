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

function drawPiece(g: Graphics, P: Project, p: CrystalPiece, h: number, alpha: number): void {
  const ux = Math.cos(p.angleRad);
  const uy = Math.sin(p.angleRad);
  const tx = -uy;
  const ty = ux;
  const corner = (a: number, b: number, z: number, shrink = 1): Point =>
    P(
      p.x + ux * a * p.halfD * shrink + tx * b * p.halfW * shrink,
      p.y + uy * a * p.halfD * shrink + ty * b * p.halfW * shrink,
      z,
    );
  const shoulder = h * 0.72;
  // The four footprint corners, the four shoulder corners (slightly drawn in) and the tip, which leans toward the way the arc faces.
  const base = [corner(-1, -1, 0), corner(1, -1, 0), corner(1, 1, 0), corner(-1, 1, 0)];
  const top = [
    corner(-1, -1, shoulder, 0.88),
    corner(1, -1, shoulder, 0.88),
    corner(1, 1, shoulder, 0.88),
    corner(-1, 1, shoulder, 0.88),
  ];
  const tip = P(p.x + ux * p.halfD * 0.25, p.y + uy * p.halfD * 0.25, h);
  // Side faces turned toward the camera (world +y is the lower half of the screen), nearest drawn last; light comes from the upper left.
  const shade = (nx: number): number => (nx < -0.3 ? LIT : nx > 0.3 ? DARK : BODY);
  const faces: { idx: [number, number]; ny: number; tone: number }[] = [
    { idx: [0, 1], ny: -ux, tone: shade(uy) },
    { idx: [1, 2], ny: uy, tone: shade(ux) },
    { idx: [2, 3], ny: ux, tone: shade(-uy) },
    { idx: [3, 0], ny: -uy, tone: shade(-ux) },
  ];
  const seen = faces.filter((q) => q.ny > 0.001).sort((a, b) => a.ny - b.ny);
  g.poly(flat(base)).fill({ color: OUT, alpha: alpha * 0.9 });
  for (const f of seen) {
    const [a, b] = f.idx;
    g.poly(flat([base[a]!, base[b]!, top[b]!, top[a]!])).fill({ color: f.tone, alpha: alpha * 0.95 });
    g.poly(flat([base[a]!, base[b]!, top[b]!, top[a]!])).stroke({ width: 0.03, color: OUT, alpha });
  }
  for (const f of seen) {
    const [a, b] = f.idx;
    const tone = f.tone === LIT ? CORE : f.tone === DARK ? BODY : LIT;
    g.poly(flat([top[a]!, top[b]!, tip])).fill({ color: tone, alpha: alpha * 0.92 });
    g.poly(flat([top[a]!, top[b]!, tip])).stroke({ width: 0.025, color: OUT, alpha: alpha * 0.9 });
  }
  // A bright inner seam up the middle of the lit face.
  const mid = P(p.x, p.y, shoulder * 0.9);
  const low = P(p.x, p.y, h * 0.1);
  g.moveTo(low.x, low.y)
    .lineTo(mid.x, mid.y)
    .stroke({ width: 0.04, color: CORE, alpha: alpha * 0.5 });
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
    drawPiece(g, P, p, Math.max(0.04, FULL_M * rise * p.heightK), alpha);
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
