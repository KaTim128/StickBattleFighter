/**
 * The Chain Cage's look (owner, 22/12/2026): a dim underground concrete hall with pipes and lamps, a worn floor lit in the middle, a chain-link fence
 * with posts, reinforced corners and a gate on all four sides, and stickman spectators behind it. Built once from plain shapes: nothing moves, nothing
 * collides, nothing is allocated per frame.
 */
import { Container, Graphics } from 'pixi.js';
import type { ArenaLayout } from '../data/arenas/arena-layout';
import { iso } from './projection';

/** The fence's height, metres. */
export const CAGE_HEIGHT_M = 2.6;
/** How far beyond the fence the hall's floor and the spectators reach: the camera frames this much. */
export const CAGE_MARGIN_M = 2.8;
/** The mesh is kept open (diamonds this wide) so it never turns into a solid or flickering sheet at small sizes. */
const MESH_M = 0.75;
/** The two near sides are far fainter than the far ones, so the fence never hides the fight. */
const BACK_MESH_ALPHA = 0.55;
const FRONT_MESH_ALPHA = 0.16;

type At = (u: number, z: number) => { x: number; y: number };

function line(g: Graphics, at: At, u0: number, z0: number, u1: number, z1: number): Graphics {
  const a = at(u0, z0);
  const b = at(u1, z1);
  return g.moveTo(a.x, a.y).lineTo(b.x, b.y);
}

/** One side of the cage from `from` to `to` (floor points). */
function fence(g: Graphics, from: readonly [number, number], to: readonly [number, number], near: boolean): void {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const dx = (to[0] - from[0]) / length;
  const dy = (to[1] - from[1]) / length;
  const at: At = (u, z) => iso(from[0] + dx * u, from[1] + dy * u, z);
  const alpha = near ? FRONT_MESH_ALPHA : BACK_MESH_ALPHA;
  // Diamonds: the two diagonal families, clipped to the panel.
  for (let k = -CAGE_HEIGHT_M; k < length; k += MESH_M) {
    for (const rising of [true, false]) {
      const u0 = Math.max(0, k);
      const u1 = Math.min(length, k + CAGE_HEIGHT_M);
      if (u1 <= u0) continue;
      const z = (u: number) => (rising ? u - k : CAGE_HEIGHT_M - (u - k));
      line(g, at, u0, z(u0), u1, z(u1));
    }
  }
  g.stroke({ width: 0.025, color: 0xaab0ba, alpha });
  const solid = near ? 0.4 : 1;
  for (let u = 0; u <= length + 0.01; u += length / 6) {
    const corner = u < 0.01 || u > length - 0.01;
    line(g, at, u, 0, u, CAGE_HEIGHT_M + (corner ? 0.25 : 0.05)).stroke({
      width: corner ? 0.24 : 0.09,
      color: corner ? 0x3c3e45 : 0x6b6e76,
      alpha: solid,
      cap: 'round',
    });
    if (corner)
      for (const z of [0.25, 1.3, 2.35])
        line(g, at, u, z, u, z + 0.14).stroke({ width: 0.3, color: 0x84878f, alpha: solid });
  }
  line(g, at, 0, CAGE_HEIGHT_M, length, CAGE_HEIGHT_M).stroke({
    width: 0.11,
    color: 0x8c8f96,
    alpha: solid,
    cap: 'round',
  });
  line(g, at, 0, 0.08, length, 0.08).stroke({ width: 0.14, color: 0x3c3e45, alpha: near ? 0.7 : 1 });
}

/** The gate: a framed door set in one of the far sides. */
function gate(g: Graphics, size: number): void {
  const at: At = (u, z) => iso(u, 0, z);
  const x0 = size * 0.42;
  const x1 = size * 0.58;
  for (const u of [x0, x1]) line(g, at, u, 0, u, 2.3).stroke({ width: 0.16, color: 0x9a6a2c, cap: 'round' });
  line(g, at, x0, 2.3, x1, 2.3).stroke({ width: 0.16, color: 0x9a6a2c, cap: 'round' });
  line(g, at, x0, 1.15, x1, 1.15).stroke({ width: 0.08, color: 0x9a6a2c });
  line(g, at, x1 - 0.35, 1.0, x1 - 0.15, 1.0).stroke({ width: 0.1, color: 0xd8d4c4, cap: 'round' });
}

/** One spectator standing at a floor spot; `pose` picks the arms and the height. */
function spectator(g: Graphics, x: number, y: number, pose: number, alpha: number): void {
  const foot = iso(x, y, 0);
  const tall = 1.35 + (pose % 3) * 0.13;
  const colour = [0x8d8894, 0x6f7786, 0x7d6f6a, 0x66707a][pose % 4]!;
  const p = (dx: number, z: number) => ({ x: foot.x + dx, y: foot.y - z });
  const path = (...points: { x: number; y: number }[]) => {
    g.moveTo(points[0]!.x, points[0]!.y);
    for (const q of points.slice(1)) g.lineTo(q.x, q.y);
    g.stroke({ width: 0.11, color: colour, alpha, cap: 'round', join: 'round' });
  };
  const hip = tall * 0.45;
  const shoulder = tall * 0.78;
  path(p(-0.17, 0), p(0, hip), p(0.17, 0));
  path(p(0, hip), p(0, shoulder));
  const arms = pose % 5;
  if (arms === 0)
    path(p(-0.3, tall + 0.2), p(-0.2, shoulder), p(0, shoulder - 0.05), p(0.2, shoulder), p(0.3, tall + 0.2));
  else if (arms === 1) path(p(-0.22, hip), p(0, shoulder), p(0.28, shoulder + 0.05), p(0.3, tall + 0.18));
  else if (arms === 2) path(p(-0.24, shoulder - 0.18), p(0, shoulder - 0.3), p(0.24, shoulder - 0.18));
  else path(p(-0.26, hip + 0.05), p(0, shoulder), p(0.26, hip + 0.05));
  const head = p(0, tall);
  g.circle(head.x, head.y, 0.17).fill({ color: colour, alpha });
}

export interface CageView {
  /** The hall, its far spectators and the far sides: behind everything that stands in the ring. */
  readonly back: Container;
  /** Stains and the centre light, in floor metres. */
  readonly floor: Container;
  /** The near sides and their spectators: over the fighters, and faint. */
  readonly front: Container;
}

export function buildCage(arena: ArenaLayout): CageView {
  const size = arena.widthM;
  const out = CAGE_MARGIN_M;

  const back = new Container();
  back.label = 'cage-back';
  const hall = new Graphics();
  const quad = (points: readonly (readonly [number, number, number])[]) =>
    points.flatMap(([x, y, z]) => {
      const q = iso(x, y, z);
      return [q.x, q.y];
    });
  // The hall floor round the cage, then its two far walls with pipes and lamps.
  hall
    .poly(
      quad([
        [-out, -out, 0],
        [size + out, -out, 0],
        [size + out, size + out, 0],
        [-out, size + out, 0],
      ]),
    )
    .fill(0x1b191c);
  hall
    .poly(
      quad([
        [-out, -out, 0],
        [size + out, -out, 0],
        [size + out, -out, 4],
        [-out, -out, 4],
      ]),
    )
    .fill(0x262329);
  hall
    .poly(
      quad([
        [-out, -out, 0],
        [-out, size + out, 0],
        [-out, size + out, 4],
        [-out, -out, 4],
      ]),
    )
    .fill(0x1f1d22);
  for (const [z, colour] of [
    [3.5, 0x57453a],
    [3.1, 0x3d4a4e],
  ] as const) {
    const a = iso(-out, size + out, z);
    const b = iso(-out, -out, z);
    const c = iso(size + out, -out, z);
    hall.moveTo(a.x, a.y).lineTo(b.x, b.y).lineTo(c.x, c.y).stroke({ width: 0.16, color: colour });
  }
  for (let u = 2; u < size; u += 4.6) {
    for (const lamp of [iso(u, -out, 2.5), iso(-out, u, 2.5)]) {
      hall.circle(lamp.x, lamp.y, 0.55).fill({ color: 0xffb45e, alpha: 0.1 });
      hall.circle(lamp.x, lamp.y, 0.14).fill({ color: 0xffd9a0, alpha: 0.9 });
    }
  }
  back.addChild(hall);

  const crowd = new Graphics();
  // Two loose rows behind each far side, uneven on purpose.
  for (let i = 0; i < 18; i++) {
    const u = 0.6 + i * ((size - 1.2) / 17) + ((i * 7) % 5) * 0.08;
    const depth = i % 2 === 0 ? 1.1 : 2.2;
    spectator(crowd, u, -depth, i, 0.75);
    spectator(crowd, -depth, u, i + 3, 0.7);
  }
  back.addChild(crowd);
  const far = new Graphics();
  fence(far, [0, 0], [size, 0], false);
  fence(far, [0, 0], [0, size], false);
  gate(far, size);
  back.addChild(far);

  const floor = new Container();
  floor.label = 'cage-floor';
  const worn = new Graphics();
  // Concrete slabs, scuffs and stains: a fixed scatter, the same every time.
  for (let u = 3; u < size; u += 3) worn.moveTo(u, 0).lineTo(u, size).moveTo(0, u).lineTo(size, u);
  worn.stroke({ width: 0.03, color: 0x2e2c2b, alpha: 0.7 });
  for (let i = 0; i < 46; i++) {
    const x = ((i * 7.31) % 1) * 2 + ((i * 5.77) % (size - 2));
    const y = ((i * 3.19) % 1) * 2 + ((i * 9.43) % (size - 2));
    worn
      .ellipse(x, y, 0.15 + (i % 5) * 0.14, 0.1 + (i % 3) * 0.09)
      .fill({ color: i % 4 === 0 ? 0x5a1f1c : 0x2b2927, alpha: 0.28 });
  }
  // The lamps above pick out the middle; the corners stay dim.
  for (const [r, a] of [
    [8.2, 0.05],
    [6, 0.05],
    [4, 0.06],
    [2.2, 0.05],
  ] as const)
    worn.circle(size / 2, size / 2, r).fill({ color: 0xffe2b0, alpha: a });
  floor.addChild(worn);

  const front = new Container();
  front.label = 'cage-front';
  const near = new Graphics();
  for (let i = 0; i < 9; i++) {
    const u = 1 + i * ((size - 2) / 8);
    spectator(near, u, size + 1.9, i + 1, 0.38);
    spectator(near, size + 1.9, u, i + 2, 0.38);
  }
  fence(near, [0, size], [size, size], true);
  fence(near, [size, 0], [size, size], true);
  front.addChild(near);
  return { back, floor, front };
}
