import { Container, Graphics } from 'pixi.js';
import type { ArenaLayout } from '../data/arenas/arena-layout';
import { isoBlock, shade } from './iso-draw';
import { isoBounds } from './projection';
import { drawStreetScene, SCENE_REACH_M } from './street-scene';

/**
 * The daytime city round a penthouse arena (owner, 10/12/2026: bright natural daylight, a city skyline beyond floor-to-ceiling glass). Pure decoration drawn
 * once behind everything: no bodies, no colliders, so it never touches gameplay. Tall towers stand only behind the building (north and west), where they
 * can never hide the fight; the front (south and east) shows low roofs far below, softened by haze. Deterministic: the same arena always gets the same city.
 */
const MARGIN_M = SCENE_REACH_M;
/** Towers on the far side of the glass are 14 to 46 m tall; roofs below the penthouse sit this far under the floor. */
const BELOW_M = -0.6;
/** The ground slab reaches this far north and west so the far towers stand on it, not in the sky. */
const TOWER_REACH_M = -48;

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

/** A clear morning sky: deep blue overhead fading to a pale, hazy horizon, a high sun with a soft halo and a few white clouds. */
function sky(arena: ArenaLayout): Graphics {
  const b = isoBounds(
    -MARGIN_M - 14,
    -MARGIN_M - 14,
    arena.widthM + MARGIN_M + 14,
    arena.heightM + MARGIN_M + 14,
    BELOW_M - 6,
    50,
  );
  const g = new Graphics();
  const stops = [0x4f9ee6, 0x77b6ee, 0xa3d0f4, 0xcce5f8, 0xe9f3fb];
  const bands = 24;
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
  const sun = { x: b.minX + (b.maxX - b.minX) * 0.16, y: b.minY + (b.maxY - b.minY) * 0.16 };
  for (const [r, a] of [
    [20, 0.05],
    [13, 0.07],
    [8, 0.12],
    [4.5, 0.25],
  ] as const)
    g.circle(sun.x, sun.y, r).fill({ color: 0xfffbe8, alpha: a });
  g.circle(sun.x, sun.y, 2.6).fill({ color: 0xffffff, alpha: 0.95 });
  const r = rng(11);
  for (let i = 0; i < 8; i++) {
    const cx = b.minX + r() * (b.maxX - b.minX);
    const cy = b.minY + (0.1 + r() * 0.45) * (b.maxY - b.minY);
    for (let k = 0; k < 5; k++)
      g.ellipse(cx + k * 2.2, cy + (k % 2) * 0.5, 3.8 - k * 0.4, 0.8).fill({ color: 0xffffff, alpha: 0.55 });
  }
  return g;
}

/** One tower: three tones for its two faces and roof, a grid of window rows and a lit edge toward the sun. */
function tower(
  g: Graphics,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  z0: number,
  z1: number,
  tone: number,
): void {
  isoBlock(g, x0, y0, x1, y1, z0, z1, { colour: tone, top: shade(tone, 1.18), edge: 0.25 });
  // Window bands on the two visible faces (the south and east ones).
  const bands = Math.floor((z1 - z0) / 2.4);
  for (let i = 1; i < bands; i++) {
    const z = z0 + i * 2.4;
    isoBlock(g, x0, y1, x1, y1 + 0.01, z, z + 0.7, { colour: shade(tone, 0.8), top: shade(tone, 0.8), edge: 0 });
    isoBlock(g, x1, y0, x1 + 0.01, y1, z, z + 0.7, { colour: shade(tone, 0.72), top: shade(tone, 0.72), edge: 0 });
  }
}

/** The whole daytime scene round the penthouse. Added behind the arena's floor and walls. */
export function buildSkyline(arena: ArenaLayout): Container {
  const w = arena.widthM;
  const h = arena.heightM;
  const root = new Container();
  root.label = 'skyline';
  root.addChild(sky(arena));

  const g = new Graphics();
  const r = rng(23);
  const tones = [0xb9c9d8, 0xc7d3de, 0xaebfcf, 0xd5dde4, 0xc2cbd4];
  // Far, tall, pale towers behind the north and west walls (the haze lightens the distant ones). Each row is its own strip of ground
  // (owner, 12/12/2026: buildings must not overlap): the rows are DEPTH_M deep with a gap between them, and a west tower starts beyond its
  // row's north strip, so no two towers ever share ground.
  const DEPTH_M = 5;
  const rowsAt = [-40, -32, -24];
  rowsAt.forEach((d, row) => {
    const haze = 1 + row * -0.06;
    for (const alongNorth of [true, false]) {
      let u = alongNorth ? d : d + DEPTH_M + 0.8;
      const end = (alongNorth ? w : h) + MARGIN_M + 6;
      while (u < end) {
        const span = 4 + r() * 6;
        const height = 14 + r() * 32;
        const tone = shade(tones[Math.floor(r() * tones.length)]!, haze);
        const depth = DEPTH_M - r();
        if (alongNorth) tower(g, u, d, u + span, d + depth, BELOW_M - 5, height, tone);
        else tower(g, d, u, d + depth, u + span, BELOW_M - 5, height, tone);
        u += span + 0.8 + r() * 1.4;
      }
    }
  });
  // The streets far below: a ring road, pavements, a playground, homes and shops (street-scene.ts), on a pale slab.
  const street = shade(0xdfe3e6, 1.0);
  isoBlock(g, TOWER_REACH_M, TOWER_REACH_M, w + MARGIN_M, h + MARGIN_M, BELOW_M - 6, BELOW_M - 5, {
    colour: street,
    top: street,
    edge: 0,
  });
  drawStreetScene(g, w, h, BELOW_M - 5);
  // Low pale blocks beyond the south and east edges so the lawn never ends against bare sky.
  for (const [x0, y0, x1, y1] of [
    [-MARGIN_M, h + MARGIN_M, w + MARGIN_M, h + MARGIN_M + 7],
    [w + MARGIN_M, -MARGIN_M, w + MARGIN_M + 7, h + MARGIN_M + 7],
  ] as const) {
    const alongX = x1 - x0 > y1 - y0;
    for (let u = alongX ? x0 : y0; u < (alongX ? x1 : y1); ) {
      const span = 3 + r() * 3;
      const end = Math.min(alongX ? x1 : y1, u + span);
      const tone = shade(tones[Math.floor(r() * tones.length)]!, 0.97);
      const top = BELOW_M - 4 + r() * 3;
      if (alongX) isoBlock(g, u, y0, end, y1, BELOW_M - 5, top, { colour: tone, top: shade(tone, 1.04), edge: 0.2 });
      else isoBlock(g, x0, u, x1, end, BELOW_M - 5, top, { colour: tone, top: shade(tone, 1.04), edge: 0.2 });
      u = end + 0.5;
    }
  }
  root.addChild(g);
  return root;
}
