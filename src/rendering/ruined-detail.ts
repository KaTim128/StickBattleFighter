import type { Graphics } from 'pixi.js';
import { shade } from './iso-draw';

/**
 * Shared "destroyed and reclaimed" surface detail for the Ruined City (owner, 20/12/2026): branching fractures with dark recessed interiors and lit chipped lips,
 * collapsed holes with exposed layers, rubble and rebar, moss, grass in the cracks, and vines. Used by the ground (`ruined-city-view.ts`) and by the broken
 * platforms (`broken-slab.ts`). Everything is drawn once, deterministic from its seed, and read by nothing in the simulation.
 */

export interface Pt {
  readonly x: number;
  readonly y: number;
}
/** Maps surface coordinates (metres) to drawing coordinates: identity for the floor, a projected top or face for a slab. */
export type Mapper = (u: number, v: number) => Pt;

export const identityMap: Mapper = (u, v) => ({ x: u, y: v });

export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Fracture {
  readonly ax: number;
  readonly ay: number;
  readonly bx: number;
  readonly by: number;
  readonly w: number;
}

export interface Bounds {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

const inside = (b: Bounds, x: number, y: number): boolean => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1;

/**
 * Grows one fracture from (x, y): a wandering main crack whose width tapers, with side cracks that split off at an angle and thin out into hairlines. Segments
 * leave `out`; a walker stops at the bounds.
 */
export function growFracture(
  r: () => number,
  out: Fracture[],
  b: Bounds,
  x: number,
  y: number,
  angle: number,
  steps: number,
  step: number,
  width: number,
  generation = 0,
): void {
  let a = angle;
  let px = x;
  let py = y;
  for (let i = 0; i < steps; i++) {
    a += (r() - 0.5) * 1.3;
    const len = step * (0.5 + r() * 0.9);
    const nx = px + Math.cos(a) * len;
    const ny = py + Math.sin(a) * len;
    if (!inside(b, nx, ny)) return;
    const w = Math.max(0.012, width * (1 - (i / steps) * 0.7));
    out.push({ ax: px, ay: py, bx: nx, by: ny, w });
    // A short zig-zag spur: a crack rarely runs straight.
    if (r() < 0.12 && w > 0.02) {
      const sa = a + (r() < 0.5 ? 1 : -1) * (0.5 + r() * 0.9);
      const sl = step * (0.4 + r() * 0.7);
      const sx = nx + Math.cos(sa) * sl;
      const sy = ny + Math.sin(sa) * sl;
      if (inside(b, sx, sy)) out.push({ ax: nx, ay: ny, bx: sx, by: sy, w: w * 0.45 });
    }
    // A real branch: its own wandering crack, thinner and shorter.
    if (generation < 2 && r() < 0.09) {
      const ba = a + (r() < 0.5 ? 1 : -1) * (0.45 + r() * 0.8);
      growFracture(
        r,
        out,
        b,
        nx,
        ny,
        ba,
        Math.max(2, Math.floor((steps - i) * (0.5 + r() * 0.4))),
        step * 0.8,
        w * 0.6,
        generation + 1,
      );
    }
    px = nx;
    py = ny;
  }
}

const TIERS = 5;

/** Every fracture, drawn as a physical groove: a pale chipped lip, a dark recessed wall, a black core and a lit edge on the far side. */
export function paintFractures(g: Graphics, map: Mapper, fractures: readonly Fracture[], scale = 1): void {
  if (fractures.length === 0) return;
  let wMax = 0;
  for (const f of fractures) wMax = Math.max(wMax, f.w);
  const buckets: Fracture[][] = Array.from({ length: TIERS }, () => []);
  for (const f of fractures) buckets[Math.min(TIERS - 1, Math.floor((f.w / wMax) * TIERS))]!.push(f);
  const pass = (width: (t: number) => number, colour: number, alpha: number, dx = 0, dy = 0): void => {
    for (const [t, list] of buckets.entries()) {
      if (list.length === 0) continue;
      const wt = width((t + 0.5) / TIERS) * wMax * scale;
      for (const f of list) {
        const a = map(f.ax, f.ay);
        const c = map(f.bx, f.by);
        g.moveTo(a.x + dx * wt, a.y + dy * wt).lineTo(c.x + dx * wt, c.y + dy * wt);
      }
      g.stroke({ width: wt, color: colour, alpha, cap: 'round', join: 'round' });
    }
  };
  pass((t) => 0.7 + t * 1.6, 0xe2ddce, 0.26); // the broken, lighter lip around the groove
  pass((t) => 0.5 + t * 1.1, 0x2c2a25, 0.4, 0.3, 0.3); // the shadowed wall of the groove
  pass((t) => 0.22 + t * 0.6, 0x1c1b18, 0.78); // the deep core
  pass((t) => 0.08 + t * 0.2, 0xe6e1d2, 0.3, 0.9, 0.9); // the lit far edge
}

export const MOSS = [0x5f7d3c, 0x6f8c45, 0x4b6a33, 0x7d9650];
export const GRASS = [0x4a7a3a, 0x5f8f45, 0x6f9a4c, 0x7c8f3e, 0x8a9a52];
const CONCRETE_CHIP = [0xb4afa2, 0xa09b8f, 0xc3beb0, 0x8e8a80, 0x77736a];

/** Soft damp moss on concrete: a cluster of overlapping blobs, darker in the middle. */
export function mossPatch(g: Graphics, map: Mapper, u: number, v: number, size: number, r: () => number): void {
  const n = 6 + Math.floor(r() * 8);
  for (let i = 0; i < n; i++) {
    const p = map(u + (r() - 0.5) * size * 1.4, v + (r() - 0.5) * size);
    const rad = size * (0.1 + r() * 0.22);
    g.ellipse(p.x, p.y, rad, rad * 0.7).fill({ color: MOSS[Math.floor(r() * MOSS.length)]!, alpha: 0.16 + r() * 0.2 });
  }
  const c = map(u, v);
  g.ellipse(c.x, c.y, size * 0.5, size * 0.32).fill({ color: 0x2f3d23, alpha: 0.12 });
}

/** A tuft of grass or a weed standing at `p`: curved blades of different lengths, the odd seed head. */
export function tuft(g: Graphics, p: Pt, size: number, r: () => number): void {
  const blades = 5 + Math.floor(r() * 5);
  for (let i = 0; i < blades; i++) {
    const lean = (r() - 0.5) * 0.45 * size;
    const hgt = (0.12 + r() * 0.26) * size;
    g.moveTo(p.x + (i - blades / 2) * 0.028 * size, p.y)
      .quadraticCurveTo(p.x + lean * 0.4, p.y - hgt * 0.6, p.x + lean, p.y - hgt)
      .stroke({ width: 0.02 * size, color: GRASS[Math.floor(r() * GRASS.length)]!, cap: 'round' });
  }
  if (r() < 0.14) g.circle(p.x + 0.04 * size, p.y - 0.22 * size, 0.032 * size).fill(r() < 0.5 ? 0xf2e6a0 : 0xe8b0c0);
}

/** A flat chip or stone lying on a surface: a small polygon with a shaded side, so it reads as a piece, not a speck. */
export function chip(g: Graphics, map: Mapper, u: number, v: number, size: number, r: () => number): void {
  const n = 4 + Math.floor(r() * 2);
  const pts: number[] = [];
  const base = r() * Math.PI;
  for (let i = 0; i < n; i++) {
    const a = base + (i / n) * Math.PI * 2;
    const rad = size * (0.6 + r() * 0.6);
    const p = map(u + Math.cos(a) * rad, v + Math.sin(a) * rad * 0.8);
    pts.push(p.x, p.y);
  }
  const s = map(u + size * 0.25, v + size * 0.3);
  const o = map(u, v);
  const dx = s.x - o.x;
  const dy = s.y - o.y;
  g.poly(pts.map((c, i) => c + (i % 2 === 0 ? dx : dy))).fill({ color: 0x000000, alpha: 0.28 });
  g.poly(pts).fill({ color: CONCRETE_CHIP[Math.floor(r() * CONCRETE_CHIP.length)]!, alpha: 0.95 });
  const hl = map(u - size * 0.2, v - size * 0.2);
  g.circle(hl.x, hl.y, Math.max(0.006, Math.abs(dx) * 0.4)).fill({ color: 0xffffff, alpha: 0.16 });
}

export interface Pit {
  readonly x: number;
  readonly y: number;
  readonly rx: number;
  readonly ry: number;
  readonly seed: number;
}

/** A jagged outline: `n` vertices round (cx, cy) with a ragged radius. */
function ragged(
  map: Mapper,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  n: number,
  jitter: number,
  seed: number,
  grow = 1,
): number[] {
  const r = seeded(seed);
  const out: number[] = [];
  const phase = r() * 6.28;
  for (let i = 0; i < n; i++) {
    const a = phase + (i / n) * Math.PI * 2;
    const k = grow * (1 - jitter / 2 + r() * jitter);
    const p = map(cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k);
    out.push(p.x, p.y);
  }
  return out;
}

/**
 * A collapsed section: the surface has fallen in. A damp stain, a ring of chipped, lifted concrete, the cut face of the slab (pale concrete over dark
 * aggregate over earth), a deep dark hollow, then fallen slabs, stones and bent rebar inside. `depth` 1 is a real hole in the road, 0.35 a hollow filled
 * with rubble that you could still walk across.
 */
export function collapsePit(g: Graphics, map: Mapper, pit: Pit, depth = 1): void {
  const { x, y, rx, ry, seed } = pit;
  const r = seeded(seed);
  const poly = (s: number, jitter: number, n: number, colour: number, alpha: number, dx = 0, dy = 0): void => {
    g.poly(ragged(map, x + dx * rx, y + dy * ry, rx, ry, n, jitter, seed + Math.round(s * 100), s)).fill({
      color: colour,
      alpha,
    });
  };
  poly(1.55, 0.3, 14, 0x2c2a25, 0.13); // damp stain
  poly(1.3, 0.55, 16, 0xcfcabb, 0.5); // lifted, chipped lip of broken concrete
  poly(1.14, 0.4, 15, 0xa7a294, 0.95); // the cut slab, pale
  poly(1.0, 0.35, 14, 0x76726a, 1); // aggregate
  poly(0.86, 0.35, 13, 0x4a463e, 1); // earth and hardcore
  poly(0.66, 0.3, 12, 0x2a2722, 0.55 + 0.45 * depth, 0.05, 0.05); // hollow
  poly(0.38, 0.3, 10, 0x0f0e0b, 0.35 + 0.55 * depth, 0.1, 0.12); // the deepest dark
  // The lit upper-left lip and the shadow it casts inside.
  const lip = ragged(map, x, y, rx, ry, 15, 0.4, seed + 99, 1.0);
  const lit: number[] = [];
  for (let i = 0; i < lip.length; i += 2) if (i / 2 > 8 && i / 2 < 14) lit.push(lip[i]!, lip[i + 1]!);
  if (lit.length >= 4)
    g.poly(lit, false).stroke({ width: 0.05 * Math.max(rx, 0.6), color: 0xefeadb, alpha: 0.45, join: 'round' });
  // Fallen slabs, tilted, and stones.
  const slabs = 2 + Math.floor(rx * 1.4);
  for (let i = 0; i < slabs; i++) {
    const a = r() * 6.28;
    const d = r() * 0.62;
    const cx = x + Math.cos(a) * rx * d;
    const cy = y + Math.sin(a) * ry * d;
    const L = 0.22 + r() * 0.34;
    const W = 0.12 + r() * 0.2;
    const t = r() * Math.PI;
    const c = Math.cos(t);
    const s = Math.sin(t);
    const corner = (lu: number, lv: number): Pt => map(cx + c * lu - s * lv, cy + s * lu + c * lv);
    const q = [corner(-L, -W), corner(L, -W * 0.7), corner(L * 0.9, W), corner(-L * 0.8, W * 0.8)];
    const drop = map(cx + 0.06, cy + 0.08);
    const o = map(cx, cy);
    g.poly(q.flatMap((p) => [p.x + drop.x - o.x, p.y + drop.y - o.y])).fill({ color: 0x000000, alpha: 0.4 });
    g.poly(q.flatMap((p) => [p.x, p.y])).fill({ color: CONCRETE_CHIP[Math.floor(r() * 4)]!, alpha: 1 });
    g.poly(q.flatMap((p) => [p.x, p.y])).stroke({ width: 0.012, color: 0x2a2924, alpha: 0.6 });
  }
  const stones = 6 + Math.floor(rx * 7);
  for (let i = 0; i < stones; i++) {
    const a = r() * 6.28;
    const d = Math.sqrt(r()) * 0.95;
    chip(g, map, x + Math.cos(a) * rx * d, y + Math.sin(a) * ry * d, 0.05 + r() * 0.09, r);
  }
  // Bent, rusted reinforcement bars poking out of the broken edge.
  const bars = 1 + Math.floor(r() * 3);
  for (let i = 0; i < bars; i++) {
    const a = r() * 6.28;
    const p0 = map(x + Math.cos(a) * rx * 0.95, y + Math.sin(a) * ry * 0.95);
    const p1 = map(x + Math.cos(a + 0.2) * rx * 0.5, y + Math.sin(a + 0.2) * ry * 0.5);
    const p2 = map(x + Math.cos(a + 0.5) * rx * 0.35, y + Math.sin(a + 0.5) * ry * 0.35);
    g.moveTo(p0.x, p0.y)
      .quadraticCurveTo(p1.x, p1.y, p2.x, p2.y)
      .stroke({ width: 0.026, color: 0x7a4527, alpha: 0.95, cap: 'round' });
    g.moveTo(p0.x, p0.y).lineTo(p1.x, p1.y).stroke({ width: 0.008, color: 0xc78a52, alpha: 0.7 });
  }
}

const VINE_LEAF = [0x2f5a2d, 0x3d7036, 0x4f8442, 0x66a050, 0x7a9a3a];

/** One pointed vine leaf on a short stalk at screen point (x, y), angled by `a`. */
function vineLeaf(g: Graphics, x: number, y: number, a: number, len: number, colour: number): void {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const sx = x + c * len * 0.25;
  const sy = y + s * len * 0.25;
  const wd = len * 0.3;
  const tx = x + c * len;
  const ty = y + s * len;
  const mx = x + c * len * 0.6;
  const my = y + s * len * 0.6;
  g.moveTo(x, y)
    .lineTo(sx, sy)
    .stroke({ width: len * 0.07, color: shade(colour, 0.6), cap: 'round' });
  g.moveTo(sx, sy)
    .quadraticCurveTo(mx - s * wd, my + c * wd, tx, ty)
    .quadraticCurveTo(mx + s * wd, my - c * wd, sx, sy)
    .fill(colour);
}

/**
 * A creeping vine (owner, 20/12/2026: natural curves, branching, varied thickness, leaves, attached at real points). It grows from (u, v) on a face along `dir`
 * (+1 climbing, -1 hanging) as a smooth, wandering, tapering stem: dark underside stroke then a lighter one, side shoots that branch off and thin out, small curling
 * tendrils, and pointed leaves on short stalks, alternating sides, varied in size and colour. A woody knot marks where it takes hold.
 */
export function growVine(
  g: Graphics,
  at: Mapper,
  u: number,
  v: number,
  length: number,
  dir: 1 | -1,
  r: () => number,
  width = 0.036,
  depth = 2,
): void {
  const n = Math.max(4, Math.round(length / 0.22));
  const pts: Pt[] = [];
  let cu = u;
  let drift = (r() - 0.5) * 0.12;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push(at(cu, v + dir * length * t));
    drift += (r() - 0.5) * 0.08;
    cu += drift * 0.5 + Math.sin(i * 1.1 + u * 3) * 0.04;
  }
  const base = VINE_LEAF[Math.floor(r() * VINE_LEAF.length)]!;
  // The stem, segment by segment, thinning toward the tip.
  for (let i = 0; i < n; i++) {
    const w = width * (1 - (i / n) * 0.7);
    const p0 = pts[i]!;
    const p1 = pts[i + 1]!;
    const mid = { x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 };
    const nx = pts[Math.min(n, i + 2)]!;
    const q = { x: (p1.x + nx.x) / 2, y: (p1.y + nx.y) / 2 };
    g.moveTo(mid.x, mid.y)
      .quadraticCurveTo(p1.x, p1.y, q.x, q.y)
      .stroke({ width: w * 1.3, color: 0x2a3a1e, cap: 'round' });
    g.moveTo(mid.x, mid.y)
      .quadraticCurveTo(p1.x, p1.y, q.x, q.y)
      .stroke({ width: w * 0.75, color: shade(0x4a5a2c, 1 + r() * 0.25), cap: 'round' });
  }
  g.circle(pts[0]!.x, pts[0]!.y, width * 0.9).fill(0x3a2e20);
  // Leaves, alternating sides, and the occasional shoot.
  for (let i = 1; i <= n; i++) {
    const p = pts[i]!;
    const prev = pts[i - 1]!;
    const along = Math.atan2(p.y - prev.y, p.x - prev.x);
    const side = i % 2 ? 1 : -1;
    const size = (0.07 + r() * 0.06) * (1 - (i / n) * 0.35);
    const colour = r() < 0.12 ? 0x8a9a3c : shade(base, 0.85 + r() * 0.4);
    vineLeaf(g, p.x, p.y, along + side * (0.9 + r() * 0.6), size * 1.6, colour);
    if (r() < 0.4) vineLeaf(g, p.x, p.y, along - side * (1 + r() * 0.5), size * 1.3, shade(colour, 1.1));
    if (depth > 0 && i > 1 && i < n - 1 && r() < 0.3) {
      const sub = length * (0.25 + r() * 0.2);
      // A shoot leaves sideways first, then follows the main direction.
      const hu = u + (cu - u) * (i / n) + side * 0.1;
      growVine(g, at, hu, v + dir * length * (i / n), sub, dir, r, width * 0.55, depth - 1);
    }
  }
  // A curling tendril at the tip.
  const tip = pts[n]!;
  g.moveTo(tip.x, tip.y)
    .quadraticCurveTo(tip.x + (r() - 0.5) * 0.12, tip.y + dir * -0.07, tip.x + (r() - 0.5) * 0.05, tip.y + dir * -0.02)
    .stroke({ width: width * 0.3, color: base, cap: 'round' });
}

/** A vine hanging down a face from (u, v). */
export function vineHang(g: Graphics, at: Mapper, u: number, v: number, length: number, r: () => number): void {
  growVine(g, at, u, v, length, -1, r);
}
