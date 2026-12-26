import { Container, Graphics } from 'pixi.js';
import type { ArenaLayout } from '../data/arenas/arena-layout';
import { BRIDGE, COURTYARD, DRILL_GROUND, POND } from '../data/arenas/shaolin-garden';
import { BLOSSOM, drawBamboo, drawBlossomTree, drawTrainedPine, leafMass, MAPLE } from './foliage';
import { isoBlock, shade, withMaterial } from './iso-draw';
import { iso, isoBounds } from './projection';
import { growFracture, identityMap, paintFractures, seeded } from './ruined-detail';
import {
  drawGardenWall,
  drawMoonGate,
  drawPagoda,
  drawSideHall,
  drawTemple,
  GREEN_TILE,
  GREY_TILE,
  redLantern,
} from './shaolin-buildings';

/**
 * THE SHAOLIN TRAINING GARDEN'S LOOK (owner, 26/12/2026): a mountain monastery in warm morning light. Layered misty mountains, a temple hall with a double
 * green roof, side halls and pagodas, a waterfall over rocks into a koi pond, bamboo behind a moon gate, blossom trees and a courtyard of weathered stone.
 * Everything that stands still is painted once; the koi, the water, the incense smoke and a few drifting petals are the only things that move. Nothing here
 * is read by the simulation.
 */
export interface ShaolinView {
  /** Sky, mountains and the forest below: view space, behind everything. */
  readonly backdrop: Container;
  /** Stone, earth, paths, the pond's water and its fish: floor metres, inside the floor layer. */
  readonly floor: Container;
  /** Grass and flowers: view space, over the floor and under the actors. */
  readonly decor: Container;
  /** Temple, walls, rocks, waterfall and bamboo along the back: view space, behind the actors. */
  readonly back: Container;
  /** The low stone edge along the open sides: view space, over the actors. */
  readonly front: Container;
  /** Drifting petals and smoke: view space, over everything. */
  readonly air: Container;
  readonly moving: readonly Container[];
  update(dtS: number): void;
}

type P = { x: number; y: number };
const flat = (ps: readonly P[]): number[] => ps.flatMap((p) => [p.x, p.y]);

/** Where the water comes down: on the west side, into the northern pool. */
const FALL = { y0: 15, y1: 17.4, topM: 5.2 } as const;
const PETALS = 26;
const KOI = 13;

function mix(a: number, b: number, t: number): number {
  const ch = (s: number): number => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

/** Warm sky, five ranges of mountains fading into the mist, far temple roofs, and the forest that falls away below the garden. */
function buildBackdrop(w: number, h: number): Container {
  const root = new Container();
  root.label = 'shaolin-backdrop';
  const g = new Graphics();
  root.addChild(g);
  const r = seeded(608);
  const b = isoBounds(-26, -26, w + 26, h + 26, -2, 22);
  const wide = b.maxX - b.minX;
  const horizon = iso(0, 0, 0).y + 7;
  const sky = [0x9cc4d6, 0xb9d3d8, 0xdadfd0, 0xf3e6c4, 0xf6dfb4];
  const bands = 40;
  for (let i = 0; i < bands; i++) {
    const t = (i / (bands - 1)) * (sky.length - 1);
    const k = Math.min(sky.length - 2, Math.floor(t));
    const y = b.minY + ((horizon - b.minY) * i) / bands;
    g.rect(b.minX, y, wide, (horizon - b.minY) / bands + 0.05).fill(mix(sky[k]!, sky[k + 1]!, t - k));
  }
  // The sun low behind the peaks, with soft shafts.
  const sun = { x: b.minX + wide * 0.64, y: b.minY + (horizon - b.minY) * 0.42 };
  for (let i = 0; i < 9; i++) g.circle(sun.x, sun.y, 2 + i * 1.7).fill({ color: 0xfff0c0, alpha: 0.07 });
  g.circle(sun.x, sun.y, 1.3).fill({ color: 0xfffbe6, alpha: 0.9 });
  // Peaks: steep, narrow and rounded like the karst mountains, paler the further they are.
  const range = (base: number, height: number, step: number, colour: number, mist: number): void => {
    const pts: P[] = [{ x: b.minX, y: base }];
    const peaks: P[] = [];
    let x = b.minX - r() * step;
    while (x < b.maxX + step) {
      const wd = step * (0.7 + r() * 0.8);
      const ht = height * (0.35 + r() * 0.65);
      const top = { x: x + wd * (0.4 + r() * 0.2), y: base - ht };
      pts.push(
        { x, y: base - ht * 0.12 },
        { x: x + wd * 0.2, y: base - ht * (0.45 + r() * 0.12) },
        { x: x + wd * 0.32, y: base - ht * 0.86 },
        top,
        { x: x + wd * 0.64, y: base - ht * (0.8 + r() * 0.08) },
        { x: x + wd * 0.82, y: base - ht * (0.36 + r() * 0.14) },
      );
      peaks.push(top);
      x += wd * 0.86;
    }
    pts.push({ x: b.maxX, y: base });
    g.poly(flat(pts)).fill(colour);
    // Rock faces turned from the sun, and trees clinging to the ledges.
    for (const p of peaks) {
      const ht = base - p.y;
      for (let i = 0; i < 5; i++) {
        const sx = p.x - step * (0.02 + i * 0.045);
        const sy = p.y + ht * (0.12 + i * 0.12);
        g.poly([sx, sy, sx - step * 0.05, sy + ht * 0.3, sx - step * 0.015, sy + ht * 0.34]).fill({
          color: shade(colour, 0.8),
          alpha: 0.5,
        });
      }
      for (let i = 0; i < 12; i++) {
        const k = r();
        const tx = p.x + (r() - 0.5) * step * 0.62 * (0.25 + k);
        g.ellipse(tx, p.y + ht * (0.05 + k * 0.7), 0.3 + r() * 0.5, 0.18 + r() * 0.22).fill({
          color: mix(colour, 0x3d6a48, 0.35),
          alpha: 0.7,
        });
      }
    }
    for (let i = 0; i < 7; i++)
      g.rect(b.minX, base - height * 0.42 + (i * height * 0.42) / 7, wide, (height * 0.42) / 7 + 0.05).fill({
        color: 0xf4ead0,
        alpha: mist * (i / 7),
      });
  };
  range(horizon - 3, 13, 13, 0xa9c0c2, 0.55);
  range(horizon + 1, 11, 11, 0x8fafaa, 0.5);
  range(horizon + 6, 10, 9.5, 0x769c8c, 0.45);
  // The slopes round the garden: forest, crown over crown, darkening as it comes near and sinking into mist again below.
  const metre = iso(1, 0);
  const crown = (x: number, y: number, s: number, tone: number): void => {
    // How far outside the garden it stands: nothing is seen under its floor, and what no fight comes near is drawn in broad strokes.
    const [across, along] = [x / metre.x, y / metre.y];
    const [fx, fy] = [(along + across) / 2, (along - across) / 2];
    const out = Math.max(-fx, fx - w, -fy, fy - h);
    if (out < -3) return;
    const near = out < 17;
    g.ellipse(x + s * 0.1, y + s * 0.3, s * 1.05, s * 0.72).fill(shade(tone, 0.5));
    // Clumps of foliage, sunlit toward the upper left, each edged with loose leaves. What shares a colour is one shape: there are some two thousand crowns.
    const clumps: number[][][] = [[], [], [], []];
    const loose: number[][][] = [[], [], [], []];
    for (let i = 0; i < (near ? 9 : 5); i++) {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * 0.72;
      const [cx, cy] = [x + Math.cos(a) * s * d, y + Math.sin(a) * s * d * 0.66];
      const light = (-Math.cos(a) * 0.16 - Math.sin(a) * 0.24) * d + (r() - 0.5) * 0.12;
      const tier = light < -0.1 ? 0 : light < 0 ? 1 : light < 0.1 ? 2 : 3;
      const k = s * (0.24 + r() * 0.16) * (near ? 1 : 1.3);
      clumps[tier]!.push(
        [-1, 0.1, -0.7, -0.5, -0.15, -0.72, 0.5, -0.56, 1, 0.05, 0.6, 0.5, 0, 0.42, -0.55, 0.56].map(
          (v, j) => (j % 2 ? cy : cx) + v * k,
        ),
      );
      for (let j = 0; near && j < 2; j++) {
        const [lx, ly] = [cx + (r() - 0.5) * k * 2, cy - r() * k * 0.8];
        const turn = r() * 6.3;
        const [c, n] = [Math.cos(turn) * (0.3 + r() * 0.16), Math.sin(turn) * (0.3 + r() * 0.16)];
        loose[tier]!.push([
          lx,
          ly,
          lx + c * 0.5 - n * 0.2,
          ly + n * 0.5 + c * 0.2,
          lx + c,
          ly + n,
          lx + c * 0.5 + n * 0.2,
          ly + n * 0.5 - c * 0.2,
        ]);
      }
    }
    for (const [tier, light] of [0.74, 0.84, 0.94, 1.05].entries())
      for (const [shapes, k] of [
        [clumps[tier]!, 1],
        [loose[tier]!, 1.22],
      ] as const) {
        for (const q of shapes) g.poly(q);
        if (shapes.length) g.fill(shade(tone, light * k));
      }
  };
  const rows = 44;
  g.rect(b.minX, horizon + 4, wide, b.maxY - horizon - 4).fill(0x52784f);
  for (let i = 0; i < rows; i++) {
    const t = i / (rows - 1);
    const y = horizon + 3 + (b.maxY - horizon - 3) * t;
    for (let x = b.minX + r() * 2; x < b.maxX; x += 1.5 + r() * 1.1) {
      const tone = [0x4c7340, 0x42693a, 0x587f45, 0x638a4a, 0xa0633a, 0xc98399][
        r() < 0.96 ? Math.floor(r() * 4) : 4 + Math.floor(r() * 2)
      ]!;
      const far = Math.max(0, 0.62 - t * 1.5);
      const low = Math.max(0, (t - 0.55) * 0.75);
      crown(x, y + r() * 0.9, 1 + r() * 0.75, mix(tone, 0xdfe2cc, Math.min(0.65, far + low)));
    }
  }
  for (let i = 0; i < 9; i++)
    g.rect(b.minX, horizon + 2.5 + i * 0.75, wide, 0.8).fill({ color: 0xf6ecd0, alpha: 0.32 * (1 - i / 9) });
  // Roofs of the monastery further up the valley, half lost in the haze.
  for (const [x, y, s] of [
    [b.minX + wide * 0.22, horizon + 5.6, 1],
    [b.minX + wide * 0.3, horizon + 3.6, 0.7],
    [b.minX + wide * 0.8, horizon + 6.4, 1.1],
    [b.minX + wide * 0.73, horizon + 3.8, 0.75],
  ] as const) {
    for (let i = 0; i < 3; i++) {
      const half = (2.6 - i * 0.55) * s;
      const top = y - i * 1.35 * s;
      g.rect(x - half * 0.62, top - 0.2 * s, half * 1.24, 1 * s).fill(0xc08a70);
      g.poly([
        x - half * 1.15,
        top - 0.42 * s,
        x - half * 0.8,
        top - 0.12 * s,
        x + half * 0.8,
        top - 0.12 * s,
        x + half * 1.15,
        top - 0.42 * s,
        x + half * 0.45,
        top - 0.95 * s,
        x - half * 0.45,
        top - 0.95 * s,
      ]).fill(0x7f9d8c);
    }
  }
  return root;
}

/** Whether a floor point lies in the pond. */
function inPond(x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = POND.length - 2; i < POND.length; j = i, i += 2) {
    const [xi, yi, xj, yj] = [POND[i]!, POND[i + 1]!, POND[j]!, POND[j + 1]!];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** A soft closed curve through the given points. */
function smooth(g: Graphics, pts: readonly number[], grow = 1, cx = 0, cy = 0): Graphics {
  const at = (i: number): P => {
    const k = ((i % (pts.length / 2)) + pts.length / 2) % (pts.length / 2);
    return { x: cx + (pts[k * 2]! - cx) * grow, y: cy + (pts[k * 2 + 1]! - cy) * grow };
  };
  const n = pts.length / 2;
  const half = (i: number): P => ({ x: (at(i).x + at(i + 1).x) / 2, y: (at(i).y + at(i + 1).y) / 2 });
  const s = half(-1);
  g.moveTo(s.x, s.y);
  for (let i = 0; i < n; i++) {
    const m = half(i);
    g.quadraticCurveTo(at(i).x, at(i).y, m.x, m.y);
  }
  return g.closePath();
}

const slab = (g: Graphics, r: () => number, x: number, y: number, rx: number, ry: number, colour: number): void => {
  const pts: number[] = [];
  const n = 8;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 0.86 + r() * 0.2;
    pts.push(x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k);
  }
  smooth(
    g,
    pts.map((v, i) => v + (i % 2 ? 0.09 : 0.09)),
  ).fill({ color: 0x1f2a16, alpha: 0.4 });
  smooth(g, pts)
    .fill(colour)
    .stroke({ width: 0.04, color: shade(colour, 0.6) });
  smooth(g, pts, 0.72, x - 0.05, y - 0.05).fill({ color: 0xfff6dc, alpha: 0.14 });
};

function buildFloor(w: number, h: number): Graphics {
  const g = new Graphics();
  const r = seeded(1912);
  // Lawn: broad soft patches, moss and mown light.
  for (let i = 0; i < 190; i++) {
    const [x, y, s] = [r() * w, r() * h, 0.6 + r() * 1.9];
    if (x < s || y < s || x > w - s || y > h - s) continue;
    g.ellipse(x, y, s, s * (0.6 + r() * 0.4)).fill({
      color: [0x587a38, 0x86a553, 0x9db35d, 0x4d7034][Math.floor(r() * 4)]!,
      alpha: 0.2,
    });
  }
  // The paved approach from the temple steps, and the stepping stones to the bridge and the training ground.
  const pave = (x0: number, y0: number, x1: number, y1: number, s: number): void => {
    g.rect(x0, y0, x1 - x0, y1 - y0).fill(0x8b8678);
    for (let y = y0, row = 0; y < y1 - 0.05; y += s, row++)
      for (let x = x0 - (row % 2 ? s * 0.7 : 0); x < x1 - 0.05; x += s * 1.4) {
        const [a, b] = [Math.max(x0, x), Math.min(x1, x + s * 1.4)];
        if (b - a < 0.1) continue;
        g.rect(a + 0.03, y + 0.03, b - a - 0.06, Math.min(s, y1 - y) - 0.06).fill(shade(0xb0aa9b, 0.86 + r() * 0.24));
      }
  };
  pave(31, 0, 39, COURTYARD.y0, 0.8);
  for (let i = 0; i < 5; i++) slab(g, r, 11.2 + i * 0.86, 22.5 + (i % 2 ? 0.28 : -0.28), 0.46, 0.5, 0xb3ad9d);
  for (let i = 0; i < 9; i++) slab(g, r, 20 + i * 1.05 + r() * 0.2, 41.8 + Math.sin(i) * 0.5, 0.44, 0.36, 0xaea897);
  for (let i = 0; i < 8; i++) slab(g, r, 43 + i * 1.05, 41.6 + Math.cos(i * 0.9) * 0.5, 0.44, 0.36, 0xaea897);

  // The training ground: beaten earth with a stone kerb, scuffed by years of feet.
  const d = DRILL_GROUND;
  g.roundRect(d.x0 - 0.18, d.y0 - 0.18, d.x1 - d.x0 + 0.36, d.y1 - d.y0 + 0.36, 0.7).fill(0x8f897b);
  g.roundRect(d.x0, d.y0, d.x1 - d.x0, d.y1 - d.y0, 0.6).fill(0xb8986a);
  for (let i = 0; i < 90; i++) {
    const s = 0.3 + r() * 1.1;
    const [x, y] = [d.x0 + s + r() * (d.x1 - d.x0 - 2 * s), d.y0 + s + r() * (d.y1 - d.y0 - 2 * s)];
    g.ellipse(x, y, s, s * 0.6).fill({ color: r() < 0.5 ? 0x93754c : 0xd6ba8a, alpha: 0.2 });
  }
  for (let i = 0; i < 60; i++) {
    const [x, y, a] = [d.x0 + 0.8 + r() * 10, d.y0 + 0.8 + r() * 27, r() * 6.3];
    g.moveTo(x, y)
      .lineTo(x + Math.cos(a) * 0.5, y + Math.sin(a) * 0.5)
      .stroke({ width: 0.05, color: 0x7d613c, alpha: 0.28, cap: 'round' });
  }

  // Courtyard stone: each slab its own tone, some split in two, worn pale where people stand, moss in the joints near the garden.
  const c = COURTYARD;
  const tile = 2;
  for (let y = c.y0; y < c.y1; y += tile)
    for (let x = c.x0; x < c.x1; x += tile) {
      const tone = [0xb1ac9f, 0xa49f93, 0xbcb6a6, 0x9c988e, 0xaaa79f][Math.floor(r() * 5)]!;
      g.rect(x + 0.03, y + 0.03, tile - 0.06, tile - 0.06).fill(tone);
      g.rect(x + 0.03, y + 0.03, tile - 0.06, 0.05).fill({ color: 0xfff3d2, alpha: 0.32 });
      g.rect(x + 0.03, y + 0.03, 0.05, tile - 0.06).fill({ color: 0xfff3d2, alpha: 0.22 });
      g.rect(x + 0.03, y + tile - 0.09, tile - 0.06, 0.06).fill({ color: 0x3a372f, alpha: 0.24 });
      if (r() < 0.3)
        g.moveTo(x + 1, y + 0.04)
          .lineTo(x + 1, y + tile - 0.04)
          .stroke({ width: 0.035, color: 0x5d5a51, alpha: 0.8 });
      for (let i = 0; i < 5; i++)
        g.ellipse(x + 0.3 + r() * 1.4, y + 0.3 + r() * 1.4, 0.05 + r() * 0.2, 0.04 + r() * 0.1).fill({
          color: r() < 0.6 ? 0x6e6a60 : 0xd8d2c0,
          alpha: 0.16,
        });
      const edge = Math.min(x - c.x0, y - c.y0, c.x1 - x - tile, c.y1 - y - tile);
      if (r() < (edge < 1 ? 0.55 : 0.1))
        for (let i = 0; i < 6; i++)
          g.ellipse(x + (r() < 0.5 ? r() * tile : 0.02), y + r() * 0.12, 0.05 + r() * 0.12, 0.03 + r() * 0.05).fill({
            color: r() < 0.5 ? 0x6c8a45 : 0x577a3a,
            alpha: 0.75,
          });
    }
  const cracks: Parameters<typeof growFracture>[1] = [];
  for (let i = 0; i < 26; i++)
    growFracture(r, cracks, c, c.x0 + r() * 40, c.y0 + r() * 28, r() * 6.3, 4 + Math.floor(r() * 5), 0.4, 0.03);
  paintFractures(g, identityMap, cracks);
  // A darker border course with a key pattern cut into it.
  const border = (k: number, width: number, colour: number, alpha = 1): Graphics =>
    g.rect(c.x0 + k, c.y0 + k, c.x1 - c.x0 - 2 * k, c.y1 - c.y0 - 2 * k).stroke({ width, color: colour, alpha });
  border(0.35, 0.7, 0x77736a);
  border(0.02, 0.05, 0x3f3c36);
  border(0.7, 0.05, 0x3f3c36, 0.8);
  const key = (x: number, y: number, ax: P, ay: P): void => {
    const p = (u: number, v: number): P => ({ x: x + ax.x * u + ay.x * v, y: y + ax.y * u + ay.y * v });
    const s = [p(0, 0.5), p(0, 0), p(0.5, 0), p(0.5, 0.34), p(0.2, 0.34), p(0.2, 0.2), p(0.34, 0.2)];
    g.moveTo(s[0]!.x, s[0]!.y);
    for (const q of s.slice(1)) g.lineTo(q.x, q.y);
    g.stroke({ width: 0.05, color: 0xc7c0ad, alpha: 0.55 });
  };
  for (let x = c.x0 + 0.8; x < c.x1 - 1; x += 0.72)
    for (const y of [c.y0 + 0.12, c.y1 - 0.58]) key(x, y, { x: 1, y: 0 }, { x: 0, y: 1 });
  for (let y = c.y0 + 0.8; y < c.y1 - 1; y += 0.72)
    for (const x of [c.x0 + 0.12, c.x1 - 0.58]) key(x, y, { x: 0, y: 1 }, { x: 1, y: 0 });
  // The great ring at its heart: the two halves of balance inside eight trigrams, worn almost smooth.
  const m = { x: (c.x0 + c.x1) / 2, y: (c.y0 + c.y1) / 2 };
  g.circle(m.x, m.y, 5.2).fill({ color: 0x8f8a7e, alpha: 0.9 }).stroke({ width: 0.14, color: 0x5c584f });
  g.circle(m.x, m.y, 5).stroke({ width: 0.05, color: 0xe2dbc6, alpha: 0.6 });
  g.circle(m.x, m.y, 3).stroke({ width: 0.12, color: 0x5c584f });
  const signs = [7, 3, 5, 1, 0, 6, 2, 4];
  signs.forEach((bits, i) => {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const [ux, uy] = [Math.cos(a), Math.sin(a)];
    for (let k = 0; k < 3; k++) {
      const rr = 3.5 + k * 0.45;
      for (const [s0, s1] of (bits >> k) & 1
        ? [[-0.8, 0.8]]
        : [
            [-0.8, -0.14],
            [0.14, 0.8],
          ])
        g.moveTo(m.x + ux * rr - uy * s0!, m.y + uy * rr + ux * s0!)
          .lineTo(m.x + ux * rr - uy * s1!, m.y + uy * rr + ux * s1!)
          .stroke({ width: 0.2, color: 0x55524a, alpha: 0.85 });
    }
  });
  const R = 2.75;
  g.circle(m.x, m.y, R).fill(0xc9c3b2);
  const dark: P[] = [];
  const sweep = (cy: number, radius: number, a0: number, a1: number): void => {
    for (let i = 0; i <= 32; i++) {
      const a = a0 + ((a1 - a0) * i) / 32;
      dark.push({ x: m.x + Math.cos(a) * radius, y: cy + Math.sin(a) * radius });
    }
  };
  sweep(m.y, R, -Math.PI / 2, Math.PI / 2);
  sweep(m.y + R / 2, R / 2, Math.PI / 2, Math.PI * 1.5);
  sweep(m.y - R / 2, R / 2, Math.PI / 2, -Math.PI / 2);
  g.poly(flat(dark)).fill(0x68645b);
  g.circle(m.x, m.y - R / 2, 0.36).fill(0x68645b);
  g.circle(m.x, m.y + R / 2, 0.36).fill(0xc9c3b2);
  for (let i = 0; i < 40; i++) {
    const [a, rr] = [r() * 6.3, Math.sqrt(r()) * 5];
    g.ellipse(m.x + Math.cos(a) * rr, m.y + Math.sin(a) * rr, 0.1 + r() * 0.5, 0.06 + r() * 0.2).fill({
      color: r() < 0.5 ? 0xded7c2 : 0x716d62,
      alpha: 0.18,
    });
  }
  // Generations of stamping have left shallow hollows in two rows of slabs, as in the monks' own training hall.
  for (let i = 0; i < 12; i++)
    for (const y of [12.2, 31.8]) {
      const x = c.x0 + 9 + i * 2 + (r() - 0.5) * 0.3;
      g.ellipse(x, y, 0.42, 0.3).fill({ color: 0x4e4a41, alpha: 0.2 });
      g.ellipse(x + 0.05, y + 0.05, 0.3, 0.2).fill({ color: 0x4e4a41, alpha: 0.18 });
      g.ellipse(x + 0.1, y + 0.18, 0.28, 0.08).fill({ color: 0xfff3d2, alpha: 0.2 });
    }

  // Raked gravel round the southern rocks.
  for (const [x, y, s] of [
    [31.6, 40.6, 2.5],
    [60.6, 40.4, 2.7],
  ] as const) {
    g.ellipse(x, y, s + 0.14, s * 0.92 + 0.14).fill(0x8a8577);
    g.ellipse(x, y, s, s * 0.92).fill(0xd8d2bf);
    for (let k = 0.95; k > 0.3; k -= 0.09)
      g.ellipse(x, y, s * k, s * 0.92 * k).stroke({ width: 0.05, color: 0xa39d8a, alpha: 0.8 });
  }

  // The pond: a rim of stones, deep green water that lightens over the shallows, and a reflection of the sky.
  const [px, py] = [5.4, 22];
  smooth(g, POND, 1.05, px, py).fill({ color: 0x3a4a26, alpha: 0.55 });
  smooth(g, POND).fill(0x4d8078);
  smooth(g, POND, 0.94, px, py).fill(0x3b7170);
  smooth(g, POND, 0.86, px, py).fill(0x2c6064);
  smooth(g, POND, 0.72, px, py).fill(0x235157);
  for (let i = 0; i < 60; i++) {
    const [x, y] = [0.6 + r() * 9.4, 11.6 + r() * 20.8];
    if (inPond(x, y) && inPond(x + 0.5, y))
      g.ellipse(x, y, 0.2 + r() * 0.7, 0.05 + r() * 0.08).fill({ color: r() < 0.6 ? 0x9fd3cc : 0x17393f, alpha: 0.16 });
  }
  for (let i = 0; i < POND.length; i += 2) {
    const [x0, y0] = [POND[i]!, POND[i + 1]!];
    const [x1, y1] = [POND[(i + 2) % POND.length]!, POND[(i + 3) % POND.length]!];
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / 0.62));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const s = 0.26 + r() * 0.2;
      slab(g, r, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, s, s * 0.85, [0x9b978b, 0x87847a, 0xada898][k % 3]!);
    }
  }
  // Lily pads, some in flower.
  for (const [x, y, s] of [
    [3, 14.2, 0.42],
    [3.7, 13.7, 0.32],
    [8.2, 16.4, 0.38],
    [7.6, 15.8, 0.28],
    [2.6, 29.8, 0.44],
    [3.5, 30.4, 0.34],
    [8, 28.6, 0.4],
    [7.2, 29.3, 0.3],
    [2.4, 26.4, 0.3],
  ] as const) {
    const a = r() * 6.3;
    g.ellipse(x + 0.06, y + 0.07, s, s).fill({ color: 0x0f2a2c, alpha: 0.4 });
    g.moveTo(x, y)
      .arc(x, y, s, a, a + Math.PI * 1.82)
      .closePath()
      .fill(0x5f9348)
      .stroke({ width: 0.03, color: 0x3c6a34 });
    for (let k = 1; k < 6; k++)
      g.moveTo(x, y)
        .lineTo(x + Math.cos(a + k * 0.95) * s * 0.85, y + Math.sin(a + k * 0.95) * s * 0.85)
        .stroke({ width: 0.018, color: 0x8dbb66, alpha: 0.7 });
    if (s > 0.37)
      for (let k = 0; k < 8; k++) {
        const q = (k / 8) * Math.PI * 2;
        g.ellipse(x + Math.cos(q) * 0.1, y + Math.sin(q) * 0.1, 0.08, 0.05).fill(k % 2 ? 0xf8d4de : 0xeda5ba);
      }
  }
  // The bridge deck.
  const br = BRIDGE;
  g.rect(br.x0 - 0.1, br.y0 + 0.1, br.x1 - br.x0 + 0.2, br.y1 - br.y0 + 0.25).fill({ color: 0x0c2427, alpha: 0.45 });
  pave(br.x0, br.y0, br.x1, br.y1, 0.75);

  // Fallen petals and leaves, thickest under the trees.
  const litter = (x: number, y: number, tones: readonly number[]): void => {
    const s = 0.05 + r() * 0.05;
    g.ellipse(x, y, s, s * 0.6).fill({ color: tones[Math.floor(r() * tones.length)]!, alpha: 0.9 });
  };
  for (const [x, y] of [
    [8.6, 5.2],
    [58, 3.4],
  ] as const)
    for (let i = 0; i < 150; i++) {
      const [a, s] = [r() * 6.3, Math.sqrt(r()) * 3.6];
      const [lx, ly] = [x + Math.cos(a) * s, y + Math.sin(a) * s];
      if (lx > 0 && ly > 0) litter(lx, ly, BLOSSOM);
    }
  for (let i = 0; i < 150; i++) litter(r() * w, r() * h, i % 3 ? [0xb9873c, 0xa8692f, 0x7f8f3e] : BLOSSOM);
  return g;
}

/** A clipped, rounded shrub at screen point (x, y): a dark heart under dense leaves. */
function bush(g: Graphics, x: number, y: number, s: number, r: () => number): void {
  g.ellipse(x + s * 0.05, y + s * 0.02, s * 0.5, s * 0.36).fill(0x24421f);
  leafMass(g, x, y, s * 0.5, s * 0.36, 110, 0.17, r, 0.02, true);
  leafMass(g, x - s * 0.08, y - s * 0.12, s * 0.38, s * 0.24, 80, 0.16, r, 0.04, true);
}

/** Grass, flowers and low shrubs that anyone can walk over. */
function buildDecor(w: number, h: number): Graphics {
  const g = new Graphics();
  g.label = 'shaolin-decor';
  const r = seeded(77);
  const lawn = (x: number, y: number): boolean =>
    !(x > COURTYARD.x0 - 0.3 && x < COURTYARD.x1 + 0.3 && y > COURTYARD.y0 - 0.3 && y < COURTYARD.y1 + 0.3) &&
    !(x > DRILL_GROUND.x0 - 0.4 && y > DRILL_GROUND.y0 - 0.4 && y < DRILL_GROUND.y1 + 0.4) &&
    !(x > 30.6 && x < 39.4 && y < 8) &&
    !(x < 11 && y > 11 && y < 33) &&
    Math.hypot(x - 31.6, y - 40.6) > 2.8 &&
    Math.hypot(x - 60.6, y - 40.4) > 3;
  const spots: P[] = [];
  for (let i = 0; i < 900 && spots.length < 330; i++) {
    const p = { x: 0.3 + r() * (w - 0.6), y: 0.3 + r() * (h - 0.6) };
    if (lawn(p.x, p.y)) spots.push(p);
  }
  spots.sort((a, b) => a.x + a.y - b.x - b.y);
  for (const s of spots) {
    const p = iso(s.x, s.y);
    const tone = [0x5f8a3c, 0x78a047, 0x4d7534, 0x93b255][Math.floor(r() * 4)]!;
    for (let k = -2; k <= 2; k++)
      g.moveTo(p.x + k * 0.035, p.y)
        .quadraticCurveTo(p.x + k * 0.05, p.y - 0.1, p.x + k * 0.085, p.y - 0.14 - r() * 0.12)
        .stroke({ width: 0.025, color: k < 0 ? shade(tone, 1.25) : tone, cap: 'round' });
    if (r() < 0.16) {
      const c = [0xf6e27a, 0xf4f0e2, 0xe58aa6, 0xb58ad6][Math.floor(r() * 4)]!;
      for (let k = 0; k < 3; k++) {
        const [fx, fy] = [p.x + (r() - 0.5) * 0.3, p.y - 0.14 - r() * 0.14];
        g.circle(fx, fy, 0.045).fill(c);
        g.circle(fx, fy, 0.018).fill(0xe2a02c);
      }
    }
  }
  // Clipped shrubs at the foot of the walls, a hand's breadth out of everyone's way.
  for (const [x, y, s] of [
    [2.4, 0.5, 1.3],
    [4.4, 0.45, 1],
    [13.6, 0.5, 1.2],
    [15.4, 0.45, 0.9],
    [21, 0.5, 1.2],
    [23.2, 0.4, 0.9],
    [47.5, 0.5, 1.1],
    [49.6, 0.45, 1.3],
    [55, 0.4, 1],
    [65, 0.5, 1.2],
    [0.5, 8.6, 1.2],
    [0.45, 34.8, 1.2],
    [0.5, 37.4, 1],
    [0.5, 40.6, 1.3],
  ] as const) {
    const p = iso(x, y);
    g.ellipse(p.x + 0.1, p.y + 0.06, s * 0.6, s * 0.24).fill({ color: 0x1c2b12, alpha: 0.35 });
    bush(g, p.x, p.y - s * 0.28, s, r);
  }
  return g;
}

/** One boulder, cut in facets: a lit crown, a mid face and a dark one. */
export function drawBoulder(
  g: Graphics,
  x: number,
  y: number,
  rx: number,
  h: number,
  seed: number,
  tone = 0x8d8d86,
): void {
  const r = seeded(seed);
  const j = (k: number): number => (r() - 0.5) * k * rx;
  const base = rx * 0.34;
  const L = { x: x - rx, y: y - h * 0.18 };
  const Q = { x: x + rx, y: y - h * 0.14 };
  const B = { x: x + j(0.4), y: y + base };
  const T0 = { x: x - rx * 0.66 + j(0.3), y: y - h * (0.72 + r() * 0.16) };
  const T1 = { x: x + rx * 0.1 + j(0.5), y: y - h * (0.95 + r() * 0.12) };
  const T2 = { x: x + rx * 0.7 + j(0.2), y: y - h * (0.62 + r() * 0.16) };
  const C = { x: x + rx * 0.1 + j(0.3), y: y - h * (0.42 + r() * 0.12) };
  g.poly(flat([L, T0, T1, T2, Q, B]))
    .fill(shade(tone, 0.8))
    .stroke({ width: 0.05, color: 0x1f2320, alpha: 0.75, join: 'round' });
  g.poly(flat([L, T0, C, B])).fill(shade(tone, 1.02));
  g.poly(flat([T0, T1, T2, C])).fill(shade(tone, 1.32));
  g.poly(flat([C, T2, Q, B])).fill(shade(tone, 0.6));
  for (let i = 0; i < 4; i++) {
    const [a, b] = [r(), r()];
    const p = { x: L.x + (C.x - L.x) * a, y: T0.y + (B.y - T0.y) * (0.25 + b * 0.5) };
    g.moveTo(p.x, p.y)
      .lineTo(p.x + rx * 0.14, p.y + h * 0.14)
      .stroke({ width: 0.025, color: 0x2a2d29, alpha: 0.35 });
  }
  if (r() < 0.65)
    for (let i = 0; i < 9; i++)
      g.ellipse(T0.x + (T2.x - T0.x) * r(), T0.y + (C.y - T0.y) * r() * 0.7, rx * 0.12, rx * 0.05).fill({
        color: r() < 0.5 ? 0x6f8f42 : 0x587a37,
        alpha: 0.85,
      });
}

/** Everything along the two back sides, furthest first. */
function buildBack(w: number, h: number): { root: Container; fall: Graphics } {
  const root = new Container();
  root.label = 'shaolin-back';
  const r = seeded(2024);
  const g = new Graphics();
  // Ground under the buildings, running back into the trees.
  g.poly(flat([iso(-7, -13), iso(w + 1, -13), iso(w + 1, 0), iso(0, 0), iso(0, h + 1), iso(-7, h + 1)])).fill(0x64863f);
  const tree = (x: number, y: number, s: number, tones: readonly number[] | null): void => {
    const p = iso(x, y);
    const t = new Graphics();
    if (tones) drawBlossomTree(t, s, 90 + Math.round(x * 7 + y * 3), tones);
    else {
      t.moveTo(0, 0)
        .lineTo(0.1, -s * 0.5)
        .stroke({ width: 0.3, color: 0x53402e });
      leafMass(t, 0, -s * 0.55, s * 0.42, s * 0.28, 130, 0.34, r, 0.02, true);
      leafMass(t, -s * 0.06, -s * 0.78, s * 0.32, s * 0.24, 120, 0.32, r, 0.05, true);
    }
    t.position.set(p.x, p.y);
    root.addChild(t);
  };
  root.addChild(g);
  for (let i = 0; i < 9; i++) tree(5 + i * 7.6, -12.6, 5.4 + r() * 1.4, i % 4 === 2 ? BLOSSOM : null);
  for (let i = 0; i < 6; i++) tree(-6.4, 27 + i * 3.2, 5 + r(), i % 3 === 1 ? MAPLE : null);
  const b = new Graphics();
  root.addChild(b);
  // North, from the far end: a pagoda behind each side hall, then the halls, the temple, and the wall in front of them.
  drawPagoda(b, 18.6, -9.4, 2, 5, GREY_TILE);
  drawPagoda(b, 60, -10, 1.9, 5, GREY_TILE);
  drawSideHall(b, 3.4, 13.6, -7.6, -3.4, GREY_TILE);
  drawTemple(b, 35);
  drawSideHall(b, 51.4, 64.6, -7.6, -3.4, GREY_TILE);
  drawGardenWall(b, 'x', 0, 22.6);
  drawGardenWall(b, 'x', 47.4, w + 0.4);
  // West: the pagoda above the bamboo, the bamboo itself, then rocks and water, and the wall with its moon gate.
  drawPagoda(b, -6.6, 32, 1.7, 4, GREEN_TILE);
  const grove = (y0: number, y1: number, n: number, tall: number): void => {
    for (let i = 0; i < n; i++) {
      const y = y0 + ((y1 - y0) * (i + 0.5)) / n;
      const p = iso(-1.6 - ((i * 7) % 5) * 0.55, y + (r() - 0.5));
      drawBamboo(b, p.x, p.y, tall, 1.5, 7, r);
    }
  };
  grove(-1, 11, 10, 5.2);
  grove(20, 44.5, 19, 5.4);
  drawGardenWall(b, 'y', 0, 9.4, false);
  // The cliff: boulders piled up toward the lip of the fall.
  const cliff = new Graphics();
  root.addChild(cliff);
  const rock = (x: number, y: number, z: number, rx: number, rh: number, seed: number): void => {
    const p = iso(x, y, z);
    drawBoulder(cliff, p.x, p.y, rx, rh, seed, [0x8a8c86, 0x9a978c, 0x7c807b][seed % 3]!);
  };
  let n = 0;
  for (const [x, z] of [
    [-3.2, 3.4],
    [-2.6, 2.1],
    [-1.8, 1],
    [-0.9, 0],
  ] as const)
    for (let y = 10.6; y < 21.6; y += 1.55) {
      const middle = 1 - Math.abs(y - 16.2) / 6;
      if (z > 0 && middle * 4.6 < z) continue;
      rock(x + r() * 0.4, y + (r() - 0.5) * 0.5, z, 1.15 + r() * 0.45, 1.7 + r() * 0.9, 300 + n++);
    }
  for (const [x, y, z, s] of [
    [-3, 12.8, 4, 1.1],
    [-2.8, 19.6, 3.4, 1],
    [-1.4, 20.8, 1.4, 0.8],
    [-1.2, 11.2, 1.6, 0.9],
  ] as const) {
    const p = iso(x, y, z);
    drawTrainedPine(cliff, p.x, p.y, s * 1.7, 40 + y);
  }
  // The rock face behind the water, wet and dark, and the water's own body.
  const lip = (y: number, z: number): P => iso(-0.35, y, z);
  cliff
    .poly(
      flat([
        lip(FALL.y0 - 0.2, 0),
        lip(FALL.y1 + 0.2, 0),
        lip(FALL.y1 + 0.1, FALL.topM),
        lip(FALL.y0 - 0.1, FALL.topM),
      ]),
    )
    .fill(0x35474a);
  cliff.poly(flat([lip(FALL.y0, 0), lip(FALL.y1, 0), lip(FALL.y1, FALL.topM), lip(FALL.y0, FALL.topM)])).fill({
    color: 0xa9d2d6,
    alpha: 0.85,
  });
  const fall = new Graphics();
  fall.label = 'shaolin-fall';
  root.addChild(fall);
  const near = new Graphics();
  root.addChild(near);
  for (const [x, y, z, rx, rh, seed] of [
    [-0.5, 14.3, 3.9, 0.8, 1.4, 601],
    [-0.5, 18.2, 3.7, 0.9, 1.5, 602],
    [-0.3, 14.1, 0, 0.85, 2.4, 603],
    [-0.3, 18.5, 0, 0.95, 2.6, 604],
    [-0.4, 14.4, 2.1, 0.7, 1.6, 607],
    [-0.4, 18.3, 2.1, 0.75, 1.6, 608],
  ] as const) {
    const p = iso(x, y, z);
    drawBoulder(near, p.x, p.y, rx, rh, seed, 0x858881);
  }
  drawMoonGate(near, 20.6, 24.4);
  drawGardenWall(near, 'y', 24.9, h + 0.4, false);
  for (const y of [28.5, 34, 39.5]) {
    const p = iso(0.05, y, 2.55);
    redLantern(near, p.x, p.y, 0.9);
  }
  // Shrubs at the foot of the temple terrace.
  for (const x of [24.8, 26.6, 28.4, 41.6, 43.4, 45.2]) {
    const p = iso(x, -1.2);
    bush(near, p.x, p.y - 0.25, 1.25, r);
  }
  return { root, fall };
}

/** The low edge of the open south and east sides: a stone kerb with carved posts and greenery beyond it. */
function buildFront(w: number, h: number): Graphics {
  const g = new Graphics();
  g.label = 'shaolin-front';
  const r = seeded(515);
  withMaterial('stone', () => {
    isoBlock(g, -0.5, h, w + 0.5, h + 0.5, 0, 0.32, { colour: 0xa7a192, edge: 0.5 });
    isoBlock(g, w, -0.5, w + 0.5, h, 0, 0.32, { colour: 0xa7a192, edge: 0.5 });
    for (let x = 0; x <= w; x += 4)
      isoBlock(g, x - 0.22, h + 0.04, x + 0.22, h + 0.46, 0.32, 0.72, { colour: 0xbab4a4 });
    for (let y = 0; y < h; y += 4)
      isoBlock(g, w + 0.04, y - 0.22, w + 0.46, y + 0.22, 0.32, 0.72, { colour: 0xbab4a4 });
  });
  for (let x = 1.5; x < w; x += 1.6 + r() * 1.5) {
    const p = iso(x, h + 1.3 + r() * 0.5);
    bush(g, p.x, p.y - 0.05, 1.2 + r() * 0.7, r);
  }
  for (let y = 1.5; y < h; y += 1.6 + r() * 1.5) {
    const p = iso(w + 1.3 + r() * 0.5, y);
    bush(g, p.x, p.y - 0.05, 1.2 + r() * 0.7, r);
  }
  return g;
}

interface Koi {
  readonly node: Graphics;
  /** Its own oval: middle, reach, pace, start and direction. */
  readonly cx: number;
  readonly cy: number;
  readonly rx: number;
  readonly ry: number;
  readonly pace: number;
  readonly phase: number;
}

function koiFish(seed: number): Graphics {
  const r = seeded(seed);
  const g = new Graphics();
  const k = 0.75 + r() * 0.5;
  const [body, patch] = (
    [
      [0xf3ede0, 0xe2562c],
      [0xe8642e, 0xf6e6cf],
      [0xf0a03c, 0xf6e6cf],
      [0xf3ede0, 0x2c2a2a],
      [0xd9452b, 0xf3ede0],
    ] as const
  )[Math.floor(r() * 5)]!;
  g.ellipse(0.05, 0.09, 0.34 * k, 0.11 * k).fill({ color: 0x0c2427, alpha: 0.35 });
  g.moveTo(-0.26 * k, 0)
    .quadraticCurveTo(-0.44 * k, -0.02, -0.56 * k, -0.13 * k)
    .quadraticCurveTo(-0.47 * k, 0, -0.56 * k, 0.13 * k)
    .quadraticCurveTo(-0.44 * k, 0.02, -0.26 * k, 0)
    .fill({ color: body, alpha: 0.85 });
  for (const s of [-1, 1])
    g.moveTo(0.12 * k, s * 0.07 * k)
      .quadraticCurveTo(0.04 * k, s * 0.2 * k, -0.06 * k, s * 0.17 * k)
      .lineTo(0.02 * k, s * 0.07 * k)
      .fill({ color: body, alpha: 0.7 });
  g.moveTo(0.36 * k, 0)
    .quadraticCurveTo(0.2 * k, -0.13 * k, -0.3 * k, -0.02 * k)
    .lineTo(-0.3 * k, 0.02 * k)
    .quadraticCurveTo(0.2 * k, 0.13 * k, 0.36 * k, 0)
    .fill(body);
  g.ellipse(0.17 * k, 0, 0.1 * k, 0.065 * k).fill(patch);
  g.ellipse(-0.08 * k, 0.01, 0.09 * k, 0.045 * k).fill(patch);
  g.ellipse(0.05 * k, -0.03 * k, 0.2 * k, 0.018 * k).fill({ color: 0xffffff, alpha: 0.35 });
  return g;
}

export function buildShaolin(arena: ArenaLayout): ShaolinView {
  const { widthM: w, heightM: h } = arena;
  const backdrop = buildBackdrop(w, h);
  const floor = new Container();
  floor.label = 'shaolin-floor';
  floor.addChild(buildFloor(w, h));
  const decor = new Container();
  decor.addChild(buildDecor(w, h));
  const { root: back, fall } = buildBack(w, h);
  const front = new Container();
  front.addChild(buildFront(w, h));
  const air = new Container();
  air.label = 'shaolin-air';

  // The pond's life, under the bridge deck: fish first, then the light on the water over them.
  const r = seeded(33);
  const life = new Container();
  life.label = 'shaolin-koi';
  const koi: Koi[] = [];
  for (let i = 0; i < KOI; i++) {
    const south = i % 2 === 1;
    const node = koiFish(700 + i);
    life.addChild(node);
    koi.push({
      node,
      cx: 5 + (r() - 0.5) * 1.6,
      cy: (south ? 28 : 16.4) + (r() - 0.5) * 1.2,
      rx: 1.1 + r() * 1.7,
      ry: 0.8 + r() * 1.3,
      pace: (0.16 + r() * 0.16) * (r() < 0.5 ? -1 : 1),
      phase: r() * Math.PI * 2,
    });
  }
  const water = new Graphics();
  water.label = 'shaolin-water';
  floor.addChild(life, water);

  const petals = Array.from({ length: PETALS }, () => ({
    x: r(),
    y: r(),
    fall: 0.35 + r() * 0.35,
    sway: 0.5 + r() * 0.8,
    phase: r() * 6.3,
    tone: r() < 0.7 ? BLOSSOM[2 + Math.floor(r() * 3)]! : 0xc79a45,
  }));
  const drift = new Graphics();
  air.addChild(drift);
  const smoke = new Graphics();
  air.addChild(smoke);
  const burners = arena.props.filter((p) => p.kind === 'incense-burner').map((p) => iso(p.x, p.y, 1.45));
  const box = isoBounds(0, 0, w, h, 0, 4);
  let clockS = 0;

  function update(dtS: number): void {
    clockS += Math.min(dtS, 0.1);
    for (const k of koi) {
      const a = k.phase + clockS * k.pace;
      k.node.position.set(k.cx + Math.cos(a) * k.rx, k.cy + Math.sin(a) * k.ry);
      const heading = Math.atan2(Math.cos(a) * k.ry * k.pace, -Math.sin(a) * k.rx * k.pace);
      k.node.rotation = heading + Math.sin(clockS * 5 + k.phase * 3) * 0.1;
    }
    water.clear();
    // Slow glints, and rings spreading from the foot of the fall.
    for (let i = 0; i < 16; i++) {
      const t = (clockS * 0.09 + i * 0.137) % 1;
      const x = 2.4 + ((i * 2.9) % 5.8) + Math.sin(clockS * 0.4 + i) * 0.25;
      const y = (i % 2 ? 25.6 : 13.6) + ((i * 1.7) % 5.6);
      const reach = 0.3 + 0.5 * Math.sin(t * Math.PI);
      water
        .moveTo(x - reach, y)
        .quadraticCurveTo(x, y - 0.09, x + reach, y)
        .stroke({ width: 0.035, color: 0xd9f4ee, alpha: 0.42 * Math.sin(t * Math.PI), cap: 'round' });
    }
    for (let i = 0; i < 4; i++) {
      const t = (clockS * 0.45 + i / 4) % 1;
      water
        .ellipse(1.5, (FALL.y0 + FALL.y1) / 2, 0.4 + t * 2, 0.8 + t * 1.7)
        .stroke({ width: 0.06 * (1 - t) + 0.015, color: 0xe8fbf6, alpha: 0.5 * (1 - t) });
    }
    // The fall: bright threads sliding down, and spray where it lands.
    fall.clear();
    const at = (y: number, z: number): P => iso(-0.34, y, z);
    for (let i = 0; i < 13; i++) {
      const y = FALL.y0 + 0.1 + ((FALL.y1 - FALL.y0 - 0.2) * i) / 12;
      const t = (clockS * (0.75 + (i % 4) * 0.13) + i * 0.37) % 1;
      for (const k of [0, 0.5]) {
        const s = (t + k) % 1;
        const [a, b] = [at(y, FALL.topM * (1 - s)), at(y, Math.max(0, FALL.topM * (1 - s) - 1.1))];
        fall.moveTo(a.x, a.y).lineTo(b.x, b.y);
      }
      fall.stroke({ width: 0.07 + (i % 3) * 0.03, color: i % 3 ? 0xffffff : 0x6fb2bd, alpha: 0.62, cap: 'round' });
    }
    for (let i = 0; i < 9; i++) {
      const t = (clockS * 0.8 + i * 0.311) % 1;
      const p = at(FALL.y0 + ((i * 0.77) % (FALL.y1 - FALL.y0)), 0.1);
      fall.circle(p.x + 0.35 + Math.sin(i * 9) * 0.3, p.y + 0.1 - t * 0.55, 0.12 + t * 0.32).fill({
        color: 0xf2fffc,
        alpha: 0.3 * (1 - t),
      });
    }
    smoke.clear();
    for (const p of burners)
      for (let i = 0; i < 7; i++) {
        const t = (clockS * 0.16 + i / 7) % 1;
        smoke.circle(p.x + Math.sin(t * 5 + clockS * 0.5) * 0.24 * t, p.y - t * 2.2, 0.06 + t * 0.26).fill({
          color: 0xf3efe6,
          alpha: 0.24 * (1 - t) * Math.min(1, t * 6),
        });
      }
    drift.clear();
    for (const q of petals) {
      const y = (q.y + (clockS * q.fall) / (box.maxY - box.minY)) % 1;
      const x = (q.x + (clockS * 0.28) / (box.maxX - box.minX)) % 1;
      const px = box.minX + x * (box.maxX - box.minX) + Math.sin(clockS * 1.1 + q.phase) * q.sway;
      const py = box.minY + y * (box.maxY - box.minY);
      const turn = Math.cos(clockS * 2.1 + q.phase);
      drift.ellipse(px, py, 0.085, 0.02 + 0.045 * Math.abs(turn)).fill({ color: q.tone, alpha: 0.9 });
    }
  }
  update(0);
  return { backdrop, floor, decor, back, front, air, moving: [life, water, fall], update };
}
