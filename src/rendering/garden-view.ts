import { Container, Graphics } from 'pixi.js';
import type { ArenaLayout } from '../data/arenas/arena-layout';
import { isoBlock, shade } from './iso-draw';
import { ISO_C, ISO_T, iso, isoBounds } from './projection';

/**
 * The evening garden round a house arena (owner, 02/12/2026: a peaceful early evening, a sunset sky, a landscaped garden with grass, plants,
 * trees, flowers and soft lamps). Pure decoration drawn once behind everything: it has no bodies and no colliders, so it never touches
 * gameplay. Trees stand only behind the house (north and west), so nothing tall ever hides the fight; the front (south and east) has
 * lawn, a patio, flower beds, low shrubs and garden lamps. Deterministic: the same house always gets the same garden.
 */
const MARGIN_M = 13;

/** Small deterministic random generator. */
function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

const flat = (pts: readonly { x: number; y: number }[]): number[] => pts.flatMap((p) => [p.x, p.y]);
/** A flat rectangle on the ground, in world metres. */
function groundRect(g: Graphics, x0: number, y0: number, x1: number, y1: number): Graphics {
  return g.poly(flat([iso(x0, y0), iso(x1, y0), iso(x1, y1), iso(x0, y1)]));
}
/** A flat disc on the ground (an ellipse on screen). */
function groundDisc(g: Graphics, x: number, y: number, r: number): Graphics {
  const c = iso(x, y);
  const rx = r * ISO_C * Math.SQRT2;
  return g.ellipse(c.x, c.y, rx, rx * ISO_T);
}

/** The dusk sky: violet overhead to a warm amber at the horizon, a low sun glow and a few soft pink clouds. */
function sky(arena: ArenaLayout): Graphics {
  const b = isoBounds(
    -MARGIN_M - 20,
    -MARGIN_M - 20,
    arena.widthM + MARGIN_M + 20,
    arena.heightM + MARGIN_M + 20,
    0,
    14,
  );
  const g = new Graphics();
  const stops = [0x2b2f5e, 0x4a3f78, 0x8a4f80, 0xc4607a, 0xe9805f, 0xf6a766, 0xffc783];
  const bands = 28;
  const h = (b.maxY - b.minY) / bands;
  for (let i = 0; i < bands; i++) {
    const t = (i / (bands - 1)) * (stops.length - 1);
    const k = Math.min(stops.length - 2, Math.floor(t));
    const f = t - k;
    const a = stops[k]!;
    const c = stops[k + 1]!;
    const mix = (s: number) => Math.round(((a >> s) & 255) * (1 - f) + ((c >> s) & 255) * f);
    g.rect(b.minX, b.minY + i * h, b.maxX - b.minX, h + 0.05).fill((mix(16) << 16) | (mix(8) << 8) | mix(0));
  }
  // The low sun, off to the right, with a soft halo.
  const sun = { x: b.maxX - (b.maxX - b.minX) * 0.22, y: b.maxY - (b.maxY - b.minY) * 0.18 };
  for (const [r, a] of [
    [16, 0.05],
    [11, 0.07],
    [7, 0.1],
    [4, 0.18],
  ] as const)
    g.circle(sun.x, sun.y, r).fill({ color: 0xffe3a0, alpha: a });
  g.circle(sun.x, sun.y, 2.2).fill({ color: 0xfff4cf, alpha: 0.9 });
  // Soft clouds.
  const r = rng(11);
  for (let i = 0; i < 7; i++) {
    const cx = b.minX + r() * (b.maxX - b.minX);
    const cy = b.minY + (0.15 + r() * 0.5) * (b.maxY - b.minY);
    for (let k = 0; k < 4; k++)
      g.ellipse(cx + k * 2.4, cy + (k % 2) * 0.4, 3.6 - k * 0.3, 0.7).fill({ color: 0xffb7a0, alpha: 0.28 });
  }
  return g;
}

/** A garden lamp: a short post, a warm bulb and its pool of light on the lawn. */
function lamp(ground: Graphics, post: Graphics, x: number, y: number): void {
  for (const [r, a] of [
    [1.7, 0.05],
    [1.1, 0.08],
    [0.6, 0.12],
  ] as const)
    groundDisc(ground, x, y, r).fill({ color: 0xffd58a, alpha: a });
  const base = iso(x, y);
  post.rect(base.x - 0.025, base.y - 0.85, 0.05, 0.85).fill(0x3a3a3a);
  post.circle(base.x, base.y - 0.9, 0.09).fill(0xfff0c0);
  post.circle(base.x, base.y - 0.9, 0.2).fill({ color: 0xffd58a, alpha: 0.35 });
}

/** A rounded shrub: stacked discs, dark at the base and lit on the top left. */
function shrub(g: Graphics, x: number, y: number, r: number, colour: number): void {
  const parts: [number, number, number, number][] = [
    [0, 0.15, r, 0.78],
    [-0.12 * r, 0.4 * r + 0.15, r * 0.85, 1],
    [0.15 * r, 0.3 * r + 0.1, r * 0.8, 0.92],
  ];
  for (const [dx, z, rr, k] of parts) {
    const c = iso(x + dx, y, z);
    g.circle(c.x, c.y, rr * 0.8).fill(shade(colour, k));
  }
  const top = iso(x - 0.2 * r, y - 0.1 * r, r * 0.8);
  g.circle(top.x, top.y, r * 0.35).fill({ color: shade(colour, 1.25), alpha: 0.6 });
}

/** A tree: a trunk and a rounded canopy of overlapping discs, in the muted greens of the evening. */
function tree(g: Graphics, x: number, y: number, scale: number, colour: number): void {
  const foot = iso(x, y);
  g.ellipse(foot.x + 0.3, foot.y + 0.1, 1.1 * scale, 0.4 * scale).fill({ color: 0x1b2a1a, alpha: 0.3 });
  g.rect(foot.x - 0.13 * scale, foot.y - 2.4 * scale, 0.26 * scale, 2.4 * scale).fill(0x5a4030);
  const lobes: [number, number, number, number][] = [
    [0, 3.0, 1.5, 0.8],
    [-1.0, 3.5, 1.3, 0.92],
    [1.0, 3.6, 1.3, 0.86],
    [0, 4.4, 1.35, 1],
    [-0.5, 3.9, 1.1, 1.08],
  ];
  for (const [dx, z, r, k] of lobes)
    g.circle(foot.x + dx * scale, foot.y - z * scale, r * scale).fill(shade(colour, k));
  g.circle(foot.x - 0.6 * scale, foot.y - 4.6 * scale, 0.7 * scale).fill({ color: 0xf2d68a, alpha: 0.18 }); // the low sun catching the leaves
}

/** The whole evening scene round the house. Added behind the arena's floor and walls. */
export function buildGarden(arena: ArenaLayout): Container {
  const w = arena.widthM;
  const h = arena.heightM;
  const root = new Container();
  root.label = 'garden';
  root.addChild(sky(arena));

  const ground = new Graphics();
  // The lawn, mown in two alternating tones, and a soft dark edge so the plot reads as a garden, not a floor.
  groundRect(ground, -MARGIN_M, -MARGIN_M, w + MARGIN_M, h + MARGIN_M).fill(0x56774a);
  for (let x = -MARGIN_M; x < w + MARGIN_M; x += 2) {
    if (Math.floor((x + MARGIN_M) / 2) % 2 === 0)
      groundRect(ground, x, -MARGIN_M, Math.min(x + 1, w + MARGIN_M), h + MARGIN_M).fill({
        color: 0x4d6e43,
        alpha: 0.55,
      });
  }
  // A warm light spilling out of the windows onto the lawn at the back, and the evening shade at the far edge.
  groundRect(ground, -MARGIN_M, -MARGIN_M, w + MARGIN_M, -MARGIN_M + 2.5).fill({ color: 0x2b3f33, alpha: 0.35 });
  // The patio hugging the house.
  groundRect(ground, -2.2, -2.2, w + 2.2, h + 2.2).fill(0xcdbb9f);
  groundRect(ground, -2.2, -2.2, w + 2.2, h + 2.2).stroke({ width: 0.06, color: 0xa8967c, alpha: 0.7 });
  for (let x = -2.2; x <= w + 2.2; x += 1.4)
    ground
      .moveTo(iso(x, -2.2).x, iso(x, -2.2).y)
      .lineTo(iso(x, h + 2.2).x, iso(x, h + 2.2).y)
      .stroke({ width: 0.02, color: 0xb9a78d, alpha: 0.5 });
  // Stepping stones from the front of the house to the garden gate.
  const gateX = w * 0.62;
  for (let y = h + 2.8; y < h + MARGIN_M - 1.5; y += 1.25)
    groundDisc(ground, gateX + ((y * 7) % 3) * 0.08, y, 0.42)
      .fill(0xc9bda9)
      .stroke({ width: 0.03, color: 0x9d9078 });
  root.addChild(ground);

  const decor = new Graphics();
  const lamps = new Graphics();
  const r = rng(7);
  // Flower beds along the patio's outer edge, each a strip of dark soil with a scatter of flowers and leaves.
  const palette = [0xe8806a, 0xf2c14e, 0xb48ad6, 0xf4eadb, 0xe56b8a, 0xf0a04b];
  const beds: [number, number, number, number][] = [
    [-5, -2.4, w + 5, -4.2],
    [-5.2, -2.4, -3.4, h + 5],
    [-2.4, h + 2.6, w * 0.5, h + 4.3],
    [w * 0.75, h + 2.6, w + 3, h + 4.3],
    [w + 2.6, -2, w + 4.3, h * 0.6],
  ];
  for (const [bx0, by0, bx1, by1] of beds) {
    const x0 = Math.min(bx0, bx1);
    const x1 = Math.max(bx0, bx1);
    const y0 = Math.min(by0, by1);
    const y1 = Math.max(by0, by1);
    groundRect(decor, x0, y0, x1, y1).fill(0x4a3a2c);
    const count = Math.round((x1 - x0) * (y1 - y0) * 3.2);
    for (let i = 0; i < count; i++) {
      const fx = x0 + r() * (x1 - x0);
      const fy = y0 + r() * (y1 - y0);
      const p = iso(fx, fy, 0.12 + r() * 0.2);
      decor.ellipse(p.x - 0.03, p.y + 0.05, 0.07, 0.04).fill(0x3f6b3a); // a leaf
      decor.circle(p.x, p.y, 0.06 + r() * 0.025).fill(palette[Math.floor(r() * palette.length)]!);
    }
  }
  // Low shrubs and hedges: along the front and sides only (low, so nothing hides the fight).
  const shrubs: [number, number, number][] = [
    [-6.5, h * 0.3, 0.7],
    [-6.5, h * 0.75, 0.8],
    [w * 0.2, h + 6, 0.6],
    [w * 0.45, h + 7.5, 0.7],
    [w * 0.8, h + 6.5, 0.65],
    [w + 6.5, h * 0.2, 0.7],
    [w + 6.5, h * 0.7, 0.8],
    [w + 5.5, h + 5, 0.7],
  ];
  for (const [sx, sy, sr] of shrubs) shrub(decor, sx, sy, sr, 0x4f7a47);
  // A garden hedge along the far edge, so the lawn ends in green rather than in the sky.
  const hedge = new Graphics();
  const hm = MARGIN_M - 0.8;
  for (const [x0, y0, x1, y1] of [
    [-hm, -hm, w + hm, -hm + 0.8],
    [-hm, -hm, -hm + 0.8, h + hm],
    [w + hm - 0.8, -hm, w + hm, h + hm],
    [-hm, h + hm - 0.8, w + hm, h + hm],
  ] as const) {
    isoBlock(hedge, x0, y0, x1, y1, 0, 1.0, { colour: 0x3f6a3a, top: 0x5d8a52, edge: 0x2b4a2a });
  }
  // Trees only behind the house (north and west), plus two small ones far at the front corners.
  const trees: [number, number, number, number][] = [
    [-5.5, 2, 1.0, 0x4f7a47],
    [-6.2, 9, 1.2, 0x5b8450],
    [-5.2, 16, 1.0, 0x4a7343],
    [-6, 22, 0.9, 0x557d4b],
    [4, -5.5, 1.1, 0x587f4d],
    [11, -6.2, 1.25, 0x4a7343],
    [18, -5.4, 1.0, 0x5b8450],
    [25, -6, 1.2, 0x4f7a47],
    [31, -5, 0.95, 0x557d4b],
  ];
  trees.sort((a, b) => a[0] + a[1] - (b[0] + b[1]));
  const trunks = new Graphics();
  for (const [tx, ty, ts, tc] of trees) tree(trunks, tx, ty, ts, tc);
  // Garden lamps along the patio and the path.
  for (const [lx, ly] of [
    [-3.2, 5],
    [-3.2, 17],
    [w * 0.3, -3.4],
    [w * 0.75, -3.4],
    [gateX - 1.4, h + 5],
    [gateX + 1.4, h + 8.5],
    [w + 3.4, 6],
    [w + 3.4, 16],
  ] as const)
    lamp(ground, lamps, lx, ly);
  root.addChild(decor);
  root.addChild(hedge);
  root.addChild(trunks);
  root.addChild(lamps);
  return root;
}
