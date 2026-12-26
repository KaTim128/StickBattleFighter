import { Container, Graphics, type GraphicsContext } from 'pixi.js';
import type { ArenaLayout } from '../data/arenas/arena-layout';
import { drawBush, drawLeafyTree } from './foliage';
import { BLACK, BRASS, OAK, WALNUT } from './home-furniture';
import { face, faceQuad, isoBlock, shade, withMaterial } from './iso-draw';
import { iso, isoBounds } from './projection';
import { seeded } from './ruined-detail';

/**
 * THE HOUSE'S LOOK (owner, 26/12/2026: "a high quality, modern residential house environment"): wide oak boards and veined marble, warm plaster, slatted oak and
 * black-framed glass from floor to ceiling, a fitted kitchen, and outside it a stone terrace, a pool and a planted garden in low sun. Everything is painted once
 * and stands still; nothing here is read by the simulation. What stands on the floor is `home-furniture.ts`.
 */
export interface HomeView {
  /** Garden, terrace and pool: view space, behind everything. */
  readonly backdrop: Container;
  /** Boards, stone, tiles and the sun on them: floor metres, inside the floor layer. */
  readonly floor: Container;
  /** The two tall outer walls with their windows and fitted units: view space, behind the actors. */
  readonly back: Container;
  /** The cut edge of the two near walls: view space, over the actors. */
  readonly front: Container;
}

type P = { x: number; y: number };
const flat = (ps: readonly P[]): number[] => ps.flatMap((p) => [p.x, p.y]);
type At = (u: number, v: number) => P;

const PLASTER = 0xf1e9dc;
const FRAME = 0x2b2b2e;
export const HOME_WALL_M = 2.9;
const WALL_T = 0.3;
const RIM_M = 0.26;

/** Panes along each tall wall, metres, floor to head. */
const NORTH_GLASS = [
  [3.5, 7.9],
  [13.4, 17.4],
] as const;
const WEST_GLASS = [
  [7.6, 14.7],
  [15.6, 18.9],
] as const;
/** A clerestory over the bath and the bed. */
const NORTH_HIGH = [[9.2, 11.8]] as const;
const HEAD_M = 2.6;

const KITCHEN = { x0: 18.1, x1: 28, y1: 7.2 } as const;
const BATH = { x0: 8.5, x1: 12.3, y1: 6.3 } as const;

function mix(a: number, b: number, t: number): number {
  const ch = (s: number): number => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

function buildBackdrop(w: number, h: number): Container {
  const root = new Container();
  root.label = 'home-backdrop';
  const g = new Graphics();
  root.addChild(g);
  const r = seeded(77);
  const b = isoBounds(-24, -24, w + 24, h + 24, 0, 14);
  g.rect(b.minX, b.minY, b.maxX - b.minX, b.maxY - b.minY).fill(0x6f9350);
  const ground = (x0: number, y0: number, x1: number, y1: number, colour: number, alpha = 1): Graphics =>
    g.poly(flat([iso(x0, y0), iso(x1, y0), iso(x1, y1), iso(x0, y1)])).fill({ color: colour, alpha });
  // Mown lawn: broad stripes, then tufts.
  for (let i = -24; i < w + 24; i += 2.4) ground(i, -24, i + 1.2, h + 24, 0x7ba058, 0.55);
  for (let i = 0; i < 900; i++) {
    const p = iso(-15 + r() * (w + 30), -15 + r() * (h + 30));
    g.moveTo(p.x, p.y)
      .lineTo(p.x + (r() - 0.5) * 0.12, p.y - 0.12 - r() * 0.08)
      .stroke({ width: 0.03, color: r() < 0.5 ? 0x8fb566 : 0x557a3c, alpha: 0.7 });
  }
  // The terrace: big pale slabs right round the house.
  const [tx0, ty0, tx1, ty1] = [-9.6, -4.2, w + 3, h + 3];
  ground(tx0 - 0.1, ty0 - 0.1, tx1 + 0.18, ty1 + 0.18, 0x4b5b35, 0.6);
  ground(tx0, ty0, tx1, ty1, 0xcfc5b3);
  for (let x = tx0; x < tx1 - 0.1; x += 1.2)
    for (let y = ty0; y < ty1 - 0.1; y += 1.2) {
      if (x > 0 && x < w - 1.2 && y > 0 && y < h - 1.2) continue;
      ground(x + 0.03, y + 0.03, Math.min(tx1, x + 1.17), Math.min(ty1, y + 1.17), mix(0xd9cfbd, 0xc2b6a2, r()));
    }
  // The pool along the west side.
  const pool = { x0: -7.6, y0: 5.4, x1: -2.8, y1: 17.4 };
  ground(pool.x0 - 0.35, pool.y0 - 0.35, pool.x1 + 0.35, pool.y1 + 0.35, 0xeae3d5);
  ground(pool.x0, pool.y0, pool.x1, pool.y1, 0x2f8fa6);
  for (let i = 0; i < 8; i++) {
    const k = i * 0.22;
    ground(pool.x0 + k, pool.y0 + k, pool.x1, pool.y1, 0x56b9c6, 0.13);
  }
  ground(pool.x0, pool.y0, pool.x1, pool.y0 + 0.35, 0x1c6478, 0.55);
  ground(pool.x0, pool.y0, pool.x0 + 0.3, pool.y1, 0x1c6478, 0.45);
  for (let i = 0; i < 70; i++) {
    const [x, y] = [pool.x0 + 0.5 + r() * 3.7, pool.y0 + 0.5 + r() * 10.8];
    const p = iso(x, y);
    const l = 0.2 + r() * 0.35;
    g.moveTo(p.x - l, p.y)
      .bezierCurveTo(p.x - l * 0.3, p.y - 0.09, p.x + l * 0.3, p.y + 0.09, p.x + l, p.y)
      .stroke({ width: 0.03, color: 0xe6fbfb, alpha: 0.5 });
  }
  // Sun loungers beside it.
  for (const y of [7.6, 9.6, 12.8]) {
    isoBlock(g, -2.1, y, -0.9, y + 0.75, 0.16, 0.26, { colour: OAK });
    isoBlock(g, -2.05, y + 0.05, -1.25, y + 0.7, 0.26, 0.38, { colour: 0xf4eee2 });
    isoBlock(g, -1.25, y + 0.05, -0.95, y + 0.7, 0.26, 0.72, { colour: 0xf4eee2 });
  }
  // Beds, hedges and trees, the farthest first.
  // Three trees and four bushes are drawn, and planted again and again: a tree is over a thousand leaves, too many to keep one of each.
  const grown = (draw: (q: Graphics) => void): GraphicsContext => {
    const q = new Graphics();
    draw(q);
    const { context } = q;
    root.once('destroyed', () => context.destroy());
    return context;
  };
  const trees = [11, 47, 83].map((seed) => grown((q) => drawLeafyTree(q, 6, seed)));
  const bushes = [false, true].map((turned) =>
    [5, 23].map((seed) => grown((q) => drawBush(q, turned ? 1.2 : 1.9, turned ? 1.9 : 1.2, 1.1, seed))),
  );
  const planting: { x: number; y: number; plant: GraphicsContext; scale: number }[] = [];
  const hedge = (x: number, y: number, wd: number, d: number): void => {
    const plant = bushes[wd < d ? 1 : 0]![planting.length % 2]!;
    planting.push({ x: x + wd / 2, y: y + d / 2, plant, scale: 1 });
  };
  for (let x = -8; x < w + 6; x += 1.9) hedge(x, -5.9, 1.9, 1.2);
  for (let y = -4.6; y < h + 6; y += 1.9) hedge(-11.3, y, 1.2, 1.9);
  for (let x = -8; x < w + 4; x += 2.1) hedge(x, h + 3.6, 1.9, 1.1);
  for (let y = -3; y < h + 2; y += 2.1) hedge(w + 3.6, y, 1.1, 1.9);
  const tree = (x: number, y: number, size: number): void => {
    planting.push({ x, y, plant: trees[planting.length % 3]!, scale: size / 6 });
  };
  for (const [x, y, s] of [
    [-13, -9, 6.4],
    [-6, -10, 7],
    [2, -9.5, 6.2],
    [10, -10, 7.2],
    [18, -9.4, 6.4],
    [26, -10, 7],
    [33, -9, 6],
    [-14.5, -1, 6.6],
    [-15, 7, 7],
    [-14.4, 15, 6.4],
    [-15, 23, 7],
    [-3.4, 1.2, 3.6],
    [-4, 20.4, 4],
    [6, 28.6, 5.4],
    [20, 29, 5.8],
    [34.6, 6, 5.6],
    [34.8, 17, 5.2],
  ] as const)
    tree(x, y, s);
  planting.sort((p, q) => p.x + p.y - q.x - q.y);
  for (const p of planting) {
    const o = iso(p.x, p.y);
    for (const [k, a] of [
      [1.7, 0.07],
      [1.3, 0.09],
      [0.9, 0.12],
    ] as const)
      g.ellipse(o.x + 0.45, o.y + 0.2, k, k * 0.48).fill({ color: 0x1d2c14, alpha: a });
    const one = new Graphics(p.plant);
    one.scale.set(p.scale);
    one.position.set(o.x, o.y);
    root.addChild(one);
  }
  return root;
}

function buildFloor(w: number, h: number): Container {
  const root = new Container();
  root.label = 'home-floor';
  const g = new Graphics();
  root.addChild(g);
  const r = seeded(2612);
  // Wide oak boards, each its own tone, bevelled along its edges.
  g.rect(0, 0, w, h).fill(0x8f6a45);
  const deep = 0.27;
  for (let y = 0, row = 0; y < h - 0.01; y += deep, row++) {
    let x = -((row * 1.37) % 2.6);
    while (x < w) {
      const long = 2 + r() * 0.9;
      const [x0, x1, y1] = [Math.max(0, x), Math.min(w, x + long), Math.min(h, y + deep)];
      x += long;
      const inKitchen = x0 >= KITCHEN.x0 && y1 <= KITCHEN.y1;
      const inBath = x0 >= BATH.x0 && x1 <= BATH.x1 && y1 <= BATH.y1;
      if (x1 <= x0 || inKitchen || inBath) continue;
      const tone = mix(0xb68b5e, [0xc9a274, 0xa67b50, 0xbf9566][Math.floor(r() * 3)]!, r());
      g.rect(x0 + 0.008, y + 0.008, x1 - x0 - 0.016, y1 - y - 0.016).fill(tone);
      g.rect(x0 + 0.01, y + 0.01, x1 - x0 - 0.02, 0.014).fill({ color: 0xffe7c2, alpha: 0.32 });
      // Grain: two long lazy lines, now and then a knot.
      for (const k of [0.32, 0.68]) {
        const gy = y + deep * k + (r() - 0.5) * 0.04;
        g.moveTo(x0 + 0.08, gy)
          .bezierCurveTo(x0 + (x1 - x0) * 0.3, gy - 0.035, x0 + (x1 - x0) * 0.6, gy + 0.035, x1 - 0.08, gy)
          .stroke({ width: 0.011, color: 0x7a5534, alpha: 0.3 });
      }
      if (r() < 0.12) g.ellipse(x0 + (x1 - x0) * r(), y + deep / 2, 0.05, 0.024).fill({ color: 0x5f3f26, alpha: 0.45 });
    }
  }
  // Marble under the kitchen: big slabs with soft veins; the bath in smaller honed stone.
  const slabs = (x0: number, y0: number, x1: number, y1: number, size: number, tone: number, joint: number): void => {
    g.rect(x0, y0, x1 - x0, y1 - y0).fill(joint);
    for (let x = x0; x < x1 - 0.02; x += size)
      for (let y = y0; y < y1 - 0.02; y += size) {
        const [a, b] = [Math.min(x1, x + size), Math.min(y1, y + size)];
        g.rect(x + 0.012, y + 0.012, a - x - 0.024, b - y - 0.024).fill(mix(tone, 0xffffff, r() * 0.22));
        for (let i = 0; i < 2; i++) {
          const [px, py] = [x + 0.05 + r() * (a - x - 0.1), y + 0.03];
          g.moveTo(px, py)
            .bezierCurveTo(
              px + (r() - 0.5) * 0.4,
              y + size * 0.4,
              px + (r() - 0.5) * 0.7,
              y + size * 0.6,
              Math.min(a - 0.04, Math.max(x + 0.04, px + (r() - 0.5) * 0.8)),
              b - 0.03,
            )
            .stroke({ width: 0.012 + r() * 0.012, color: 0xa99b88, alpha: 0.28 });
        }
      }
  };
  slabs(KITCHEN.x0, 0, KITCHEN.x1, KITCHEN.y1, 1.2, 0xe9e2d6, 0xb9ac99);
  slabs(BATH.x0, 0, BATH.x1, BATH.y1, 0.6, 0xc9c2b5, 0x978d7e);
  g.rect(KITCHEN.x0, KITCHEN.y1 - 0.02, KITCHEN.x1 - KITCHEN.x0, 0.045).fill(BRASS);

  // Sun through the panes, broken by their bars, and the bright panes themselves lying in the polish.
  const sun = new Graphics();
  sun.blendMode = 'add';
  const bays = (a: number, b: number): [number, number][] => {
    const n = Math.max(1, Math.round((b - a) / 1.45));
    return Array.from({ length: n }, (_, i) => [a + ((b - a) * i) / n + 0.06, a + ((b - a) * (i + 1)) / n - 0.06]);
  };
  for (const [a, b] of WEST_GLASS)
    for (const [u0, u1] of bays(a, b))
      for (const [far, alpha] of [
        [5.6, 0.075],
        [4.2, 0.06],
        [2.6, 0.05],
      ] as const)
        sun.poly([0, u0, 0, u1, far, u1 + far * 0.42, far, u0 + far * 0.42]).fill({ color: 0xffcf86, alpha });
  for (const [a, b] of NORTH_GLASS)
    for (const [u0, u1] of bays(a, b))
      for (const [far, alpha] of [
        [2.6, 0.05],
        [1.5, 0.05],
      ] as const)
        sun.poly([u0, 0, u1, 0, u1 + far * 0.4, far, u0 + far * 0.4, far]).fill({ color: 0xffdca6, alpha });
  root.addChild(sun);
  return root;
}

/** One tall wall: plaster above and between its panes, a shadow gap at its foot, and glass in thin black frames. */
function tallWall(
  g: Graphics,
  at: At,
  length: number,
  panes: readonly (readonly [number, number])[],
  high: readonly (readonly [number, number])[],
  tone: number,
): void {
  const plaster = shade(PLASTER, tone);
  const solid = (u0: number, v0: number, u1: number, v1: number): void => {
    faceQuad(g, at, u0, v0, u1, v1).fill(plaster);
  };
  const holes = [...panes.map((p) => [...p, 0] as const), ...high.map((p) => [...p, 1.75] as const)].sort(
    (p, q) => p[0] - q[0],
  );
  let u = 0;
  for (const [a, b, sill] of holes) {
    if (a > u) solid(u, 0, a, HOME_WALL_M);
    solid(a, HEAD_M, b, HOME_WALL_M);
    if (sill) solid(a, 0, b, sill);
    u = b;
  }
  solid(u, 0, length, HOME_WALL_M);
  // Light washes down from the ceiling line and the corners close up.
  for (const [v, a] of [
    [HOME_WALL_M - 0.5, 0.1],
    [HOME_WALL_M - 0.25, 0.12],
  ] as const)
    for (let i = 0, s = 0; i <= holes.length; s = holes[i]?.[1] ?? length, i++) {
      const e = holes[i]?.[0] ?? length;
      if (e > s) faceQuad(g, at, s, v, e, HOME_WALL_M).fill({ color: 0xfff1d2, alpha: a });
    }
  for (const [a, b, sill] of holes) {
    faceQuad(g, at, a, sill, b, HEAD_M).fill({ color: 0xcfe7ee, alpha: 0.16 });
    // The sky lying across the glass.
    for (let s = a + 0.3; s < b - 0.6; s += 1.9)
      g.poly(
        flat([
          at(s, sill + 0.05),
          at(s + 0.35, sill + 0.05),
          at(Math.min(b, s + 1), HEAD_M - 0.05),
          at(Math.min(b, s + 0.6), HEAD_M - 0.05),
        ]),
      ).fill({ color: 0xffffff, alpha: 0.14 });
    const n = Math.max(1, Math.round((b - a) / 1.45));
    for (let i = 0; i <= n; i++) {
      const m = a + ((b - a) * i) / n;
      faceQuad(g, at, m - 0.035, sill, m + 0.035, HEAD_M).fill(FRAME);
      faceQuad(g, at, m - 0.035, sill, m - 0.018, HEAD_M).fill({ color: 0xffffff, alpha: 0.18 });
    }
    faceQuad(g, at, a - 0.035, sill, b + 0.035, sill + 0.07).fill(FRAME);
    faceQuad(g, at, a - 0.035, HEAD_M - 0.07, b + 0.035, HEAD_M).fill(FRAME);
    if (sill) continue;
    // Linen drawn back at both ends, hanging in folds.
    for (const [s, e] of [
      [a - 0.32, a + 0.3],
      [b - 0.3, b + 0.32],
    ] as const) {
      const folds = 7;
      for (let i = 0; i < folds; i++) {
        const [f0, f1] = [s + ((e - s) * i) / folds, s + ((e - s) * (i + 1)) / folds];
        g.poly(flat([at(f0, HEAD_M + 0.08), at(f1, HEAD_M + 0.08), at(f1 + 0.01, 0.03), at(f0 - 0.01, 0.03)])).fill(
          shade(0xf3ecdf, (i % 2 ? 0.86 : 1.02) * tone),
        );
      }
      faceQuad(g, at, s - 0.05, HEAD_M + 0.07, e + 0.05, HEAD_M + 0.1).fill(BRASS);
    }
  }
  // Oak skirting, and the dark line where wall meets floor.
  for (let i = 0, s = 0; i <= holes.length; s = holes[i]?.[1] ?? length, i++) {
    const e = holes[i]?.[0] ?? length;
    if (e <= s) continue;
    faceQuad(g, at, s, 0, e, 0.1).fill(shade(0xfaf5ec, tone));
    faceQuad(g, at, s, 0.1, e, 0.115).fill({ color: 0x4a3a2a, alpha: 0.35 });
  }
  faceQuad(g, at, 0, 0, length, 0.02).fill({ color: 0x1c120a, alpha: 0.6 });
}

type Quad = (u0: number, u1: number, z0: number, z1: number, colour: number, alpha?: number) => void;

const slatted = (quad: Quad, u0: number, u1: number, z0: number, z1: number, tone = OAK): void => {
  quad(u0, u1, z0, z1, 0x33231a);
  for (let u = u0 + 0.01; u < u1 - 0.03; u += 0.085) {
    quad(u, Math.min(u1, u + 0.055), z0, z1, tone);
    quad(u, u + 0.014, z0, z1, 0xffe2b4, 0.4);
  }
};

const picture = (quad: Quad, u0: number, u1: number, z0: number, z1: number, tones: readonly number[]): void => {
  quad(u0 + 0.05, u1 + 0.07, z0 - 0.08, z1 - 0.04, 0x1c120a, 0.22);
  quad(u0 - 0.03, u1 + 0.03, z0 - 0.03, z1 + 0.03, BLACK);
  quad(u0, u1, z0, z1, 0xfbf7ee);
  const [w, h, m] = [u1 - u0, z1 - z0, Math.min(u1 - u0, z1 - z0) * 0.12];
  quad(u0 + m, u1 - m, z0 + m, z1 - m, tones[0]!);
  // A quiet abstract: stacked fields and a low sun built of short steps.
  quad(u0 + m, u1 - m, z0 + m, z0 + h * 0.4, tones[1]!);
  quad(u0 + m, u0 + w * 0.6, z0 + m, z0 + h * 0.27, tones[2]!);
  const [cx, cz, k] = [u0 + w * 0.64, z0 + h * 0.6, Math.min(w, h) * 0.17];
  for (let i = -6; i <= 6; i++) {
    const half = Math.sqrt(Math.max(0, 1 - (i / 6.5) ** 2)) * k;
    quad(cx - half, cx + half, cz + (i / 6.5) * k, cz + ((i + 1.06) / 6.5) * k, tones[3]!);
  }
};

/** What is built into the living side of an inner wall: `quad` cuts each shape where one block of the wall ends and the next begins. */
export function paintHomeWall(quad: Quad, finish: string, u0: number, u1: number, z0: number, z1: number): void {
  switch (finish) {
    case 'fireplace': {
      // Book-matched stone to the ceiling, a long fire set into it, a television above, oak slats at both sides with a thread of light behind them.
      const side = 0.75;
      slatted(quad, u0, u0 + side, z0, z1, 0x9a7048);
      slatted(quad, u1 - side, u1, z0, z1, 0x9a7048);
      const [a, b] = [u0 + side, u1 - side];
      const n = 4;
      const s = (b - a) / n;
      for (let i = 0; i < n; i++) {
        quad(a + s * i, a + s * (i + 1), z0, z1, i % 2 ? 0xbdb2a2 : 0xc6bcad);
        for (let k = 0; k < 9; k++) {
          const z = z0 + ((z1 - z0) * (k + 0.4)) / 9;
          const slip = Math.sin(k * 2.1) * s * 0.18;
          const [v0, v1] =
            i % 2 ? [a + s * i, a + s * (i + 0.62) + slip] : [a + s * (i + 0.38) - slip, a + s * (i + 1)];
          quad(v0, v1, z, z + 0.022, k % 3 ? 0xddd5c8 : 0x8f8271, 0.75);
        }
        quad(a + s * i - 0.006, a + s * i + 0.006, z0, z1, 0x6d6252, 0.7);
      }
      for (const e of [a, b]) {
        quad(e - 0.14, e + 0.14, z0, z1, 0xffd38a, 0.18);
        quad(e - 0.03, e + 0.03, z0, z1, 0xffe9bd, 0.9);
      }
      const [f0, f1] = [a + 0.45, b - 0.45];
      quad(f0 - 0.09, f1 + 0.09, 0.3, 0.86, 0x2d2723);
      quad(f0, f1, 0.36, 0.8, 0x130c08);
      quad(f0, f1, 0.36, 0.56, 0xb8480f, 0.55);
      for (let u = f0 + 0.05; u < f1 - 0.08; u += 0.085) {
        const t = 0.13 + 0.13 * Math.abs(Math.sin(u * 7.3)) + 0.05 * Math.sin(u * 17);
        quad(u, u + 0.075, 0.39, 0.42 + t, 0xe8701a, 0.85);
        quad(u + 0.014, u + 0.06, 0.39, 0.41 + t * 0.66, 0xffb234, 0.95);
        quad(u + 0.026, u + 0.048, 0.39, 0.4 + t * 0.36, 0xfff0b0);
      }
      quad(f0, f1, 0.36, 0.395, 0x5a4a3c);
      quad(f0 - 0.6, f1 + 0.6, 0.14, 0.24, 0x4c423a);
      quad(f0 - 0.6, f1 + 0.6, 0.225, 0.24, 0xffc98a, 0.8);
      const [t0, t1] = [(u0 + u1) / 2 - 0.92, (u0 + u1) / 2 + 0.92];
      quad(t0 + 0.05, t1 + 0.07, 1.12, 2.12, 0x1c120a, 0.35);
      quad(t0, t1, 1.18, 2.2, 0x141417);
      quad(t0 + 0.03, t1 - 0.03, 1.21, 2.17, 0x23343d);
      quad(t0 + 0.03, t1 - 0.03, 1.21, 1.5, 0x3c5a5f);
      quad(t0 + 0.03, t0 + 0.9, 1.4, 1.62, 0x55777a);
      quad(t0 + 0.7, t1 - 0.03, 1.46, 1.72, 0x47666c);
      quad(t0 + 1.2, t0 + 1.42, 1.84, 2.04, 0xf4c98a);
      return;
    }
    case 'slats':
      slatted(quad, u0, u1, z0, z1);
      return;
    case 'shelves':
      for (const z of [z0, (z0 + z1) / 2]) {
        quad(u0, u1, z - 0.1, z - 0.02, 0x1c120a, 0.22);
        quad(u0, u1, z, z + 0.05, WALNUT);
        quad(u0, u1, z + 0.035, z + 0.05, 0xffe2b4, 0.35);
        let u = u0 + 0.12;
        for (const [wd, ht, c] of [
          [0.05, 0.24, 0xb5633c],
          [0.04, 0.28, 0x3f5568],
          [0.06, 0.22, 0xe4d9c2],
          [0.04, 0.26, 0x7d8c70],
          [0.22, 0, 0],
          [0.16, 0.18, 0xd9c7a8],
          [0.2, 0, 0],
          [0.12, 0.3, 0x5a5650],
        ] as const) {
          if (u + wd > u1 - 0.08) break;
          if (ht) quad(u, u + wd, z + 0.05, z + 0.05 + ht, c);
          u += wd + 0.012;
        }
      }
      return;
    case 'mirror': {
      quad(u0 - 0.12, u1 + 0.12, z0 - 0.12, z1 + 0.12, 0xffe2b0, 0.35);
      quad(u0 - 0.02, u1 + 0.02, z0 - 0.02, z1 + 0.02, BRASS);
      quad(u0, u1, z0, z1, 0xbfd3d6);
      const s = (u1 - u0) / 6;
      quad(u0 + s, u0 + s * 1.8, z0, z1, 0xffffff, 0.35);
      quad(u0 + s * 2.2, u0 + s * 2.5, z0, z1, 0xffffff, 0.3);
      return;
    }
    case 'tiles':
      quad(u0, u1, z0, z1, 0x8fa39a);
      for (let z = z0, row = 0; z < z1 - 0.01; z += 0.13, row++)
        for (let u = u0 - (row % 2) * 0.16; u < u1; u += 0.32)
          quad(
            Math.max(u0, u + 0.01),
            Math.min(u1, u + 0.31),
            z + 0.01,
            Math.min(z1, z + 0.12),
            [0xa9bbb1, 0x9db0a6, 0xb5c5bb][Math.abs(Math.round(u * 7 + row * 5)) % 3]!,
          );
      return;
    case 'sconce': {
      const m = (u0 + u1) / 2;
      quad(m - 0.32, m + 0.32, z0 - 0.5, z1 + 0.5, 0xffdf9e, 0.12);
      quad(m - 0.18, m + 0.18, z0 - 0.25, z1 + 0.25, 0xffe8b8, 0.2);
      quad(m - 0.05, m + 0.05, z0, z1, BRASS);
      quad(m - 0.028, m + 0.028, z0 + 0.04, z1 - 0.04, 0xfffbea);
      return;
    }
    case 'dunes':
      picture(quad, u0, u1, z0, z1, [0xe9d6b8, 0xc07a4b, 0x7f4a36, 0xe2a24e]);
      return;
    case 'lake':
      picture(quad, u0, u1, z0, z1, [0xdfe3da, 0x6f8f95, 0x3f5568, 0xe7c48a]);
      return;
    default:
      picture(quad, u0, u1, z0, z1, [0xe6e3d2, 0x8f9f7c, 0x55694f, 0xd98a55]);
  }
}

function buildBack(w: number, h: number): Container {
  const root = new Container();
  root.label = 'home-back';
  const g = new Graphics();
  root.addChild(g);
  // The walls' cut tops show their thickness.
  const [north, west]: [At, At] = [face.left(0), face.right(0)];
  tallWall(g, north, w, NORTH_GLASS, NORTH_HIGH, 1);
  tallWall(g, west, h, WEST_GLASS, [], 0.9);
  const cap = (pts: readonly P[]): void => {
    g.poly(flat(pts)).fill(0x3a332c).stroke({ width: 0.02, color: 0x1c1712, alpha: 0.7 });
  };
  const z = HOME_WALL_M;
  cap([iso(-WALL_T, -WALL_T, z), iso(w, -WALL_T, z), iso(w, 0, z), iso(0, 0, z), iso(0, h, z), iso(-WALL_T, h, z)]);
  // The two free ends.
  g.poly(flat([iso(-WALL_T, h, 0), iso(0, h, 0), iso(0, h, z), iso(-WALL_T, h, z)])).fill(shade(PLASTER, 0.86));
  g.poly(flat([iso(w, -WALL_T, 0), iso(w, 0, 0), iso(w, 0, z), iso(w, -WALL_T, z)])).fill(shade(PLASTER, 0.72));
  const quadOn =
    (at: At): Quad =>
    (u0, u1, z0, z1, colour, alpha = 1) => {
      faceQuad(g, at, u0, z0, u1, z1).fill({ color: colour, alpha });
    };
  const [n, e] = [quadOn(north), quadOn(west)];
  // The bedroom's slatted headboard wall with its two lights, pictures over the books, and the bath's tiled splash.
  slatted(e, 1.4, 5.6, 0.1, 2.35);
  for (const y of [1.75, 5.05]) paintHomeWall(e, 'sconce', y, y, 1.35, 1.75);
  paintHomeWall(n, 'tiles', 8.5, 12.3, 0.1, 1.55);
  paintHomeWall(e, 'lake', 19.6, 21.4, 1.1, 2.15);
  // The kitchen: a tiled splashback under a line of light, oak cupboards over the worktop and a hood over the hob.
  paintHomeWall(n, 'tiles', 20.35, 27.45, 0.92, 1.5);
  n(20.35, 27.45, 1.36, 1.5, 0xffe6b0, 0.4);
  withMaterial('wood', () => {
    for (const [x0, x1] of [
      [20.35, 21.45],
      [21.45, 22.6],
      [23.9, 25.1],
      [25.1, 26.3],
      [26.3, 27.45],
    ] as const) {
      isoBlock(g, x0, 0, x1, 0.36, 1.5, 2.5, { colour: OAK, noAo: true, edge: 0.3 });
      const at = face.left(0.36);
      faceQuad(g, at, (x0 + x1) / 2 - 0.008, 1.52, (x0 + x1) / 2 + 0.008, 2.48).fill({ color: 0x231a14, alpha: 0.6 });
      faceQuad(g, at, x0, 1.5, x1, 1.53).fill({ color: 0xffe6b0, alpha: 0.85 });
    }
  });
  withMaterial('metal', () => {
    isoBlock(g, 22.7, 0, 23.8, 0.46, 1.62, 1.78, { colour: 0xb9bcc0, noAo: true });
    isoBlock(g, 23, 0, 23.5, 0.3, 1.78, 2.9, { colour: 0xb9bcc0, noAo: true });
  });
  faceQuad(g, face.left(0.46), 22.8, 1.62, 23.7, 1.65).fill({ color: 0xfff0c4, alpha: 0.9 });
  // Its own cabinet over the fridge and the ovens closes the run up to the wall's head.
  isoBlock(g, 18.25, 0, 20.35, 0.6, 2.16, 2.5, { colour: 0xe9e1d2, noAo: true, edge: 0.3 });
  return root;
}

function buildFront(w: number, h: number): Container {
  const root = new Container();
  root.label = 'home-front';
  const g = new Graphics();
  root.addChild(g);
  const t = WALL_T;
  // The near walls are cut down to a low rim, dark along the cut, so nothing ever stands before the fight.
  withMaterial('stone', () => {
    isoBlock(g, w, -t, w + t, h, 0, RIM_M, { colour: PLASTER, top: 0x3a332c, edge: 0.35 });
    isoBlock(g, -t, h, w + t, h + t, 0, RIM_M, { colour: PLASTER, top: 0x3a332c, edge: 0.35 });
  });
  return root;
}

export function buildHome(arena: ArenaLayout): HomeView {
  const { widthM: w, heightM: h } = arena;
  return { backdrop: buildBackdrop(w, h), floor: buildFloor(w, h), back: buildBack(w, h), front: buildFront(w, h) };
}
