/**
 * The Chain Cage's look (owner, 22 and 23/12/2026): an underground fight club. A two-storey concrete and steel hall with chains, pipes and lamps, an
 * upper floor, the boss's private room above the ring, a crowd that cheers (`cage-crowd.ts`), a worn floor lit in the middle, and a chain-link fence
 * with posts, reinforced corners and a gate on all four sides. All of it is scenery: nothing collides. Built once from plain shapes; only the crowd
 * moves, by their transforms, and nothing is allocated per frame.
 */
import { Container, Graphics, GraphicsContext } from 'pixi.js';
import type { ArenaLayout } from '../data/arenas/arena-layout';
import {
  BOSS_ROOM,
  CAGE_MARGIN_M,
  type CrowdPose,
  crowdPose,
  crowdSpots,
  GALLERY_Z_M,
  nextHype,
  outerSpots,
  type Spot,
  scatter,
} from './cage-crowd';
import { chain, type P3, quad, seg } from './cage-draw';
import { drawDecks, drawHall, drawOuterFloor, drawRails } from './cage-surroundings';
import { iso } from './projection';

export { CAGE_MARGIN_M };

/** The fence's height, metres. */
export const CAGE_HEIGHT_M = 2.6;
/** The hall's far walls, metres: the camera frames this high. */
export const CAGE_WALL_M = 6.6;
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

/** The boss's private room, high in the upper right: a steel box braced off the wall, red-lit behind a long window. */
function bossRoom(g: Graphics): void {
  const o = CAGE_MARGIN_M;
  const { fromM: a, toM: b, edgeM, topM: top } = BOSS_ROOM;
  const f = -edgeM;
  const z = GALLERY_Z_M;
  const face = (u0: number, z0: number, u1: number, z1: number): number[] =>
    quad([
      [u0, f, z0],
      [u1, f, z0],
      [u1, f, z1],
      [u0, f, z1],
    ]);
  // Heavy braces back to the wall, so it is plainly held up.
  for (const u of [a + 0.3, (a + b) / 2, b - 0.3]) {
    seg(g, [u, -o, z - 1.6], [u, f - 0.15, z - 0.35], 0.22, 0x45474e);
    seg(g, [u, -o, z - 0.35], [u, f - 0.15, z - 0.35], 0.22, 0x45474e);
  }
  // Floor slab, side, roof and the front wall.
  g.poly(face(a, z - 0.4, b, z)).fill(0x4d4a50);
  g.poly(
    quad([
      [a, -o, z - 0.4],
      [a, f, z - 0.4],
      [a, f, top],
      [a, -o, top],
    ]),
  ).fill(0x17151a);
  g.poly(
    quad([
      [a, -o, top],
      [b, -o, top],
      [b, f, top],
      [a, f, top],
    ]),
  ).fill(0x3f4047);
  g.poly(face(a, z, b, top)).fill(0x222026);
  // The window: dark, with a low red glow.
  const w0 = a + 0.45;
  const w1 = b - 0.45;
  const sill = z + 0.55;
  const head = top - 0.55;
  g.poly(face(w0, sill, w1, head)).fill(0x3a0c0e);
  g.poly(face(w0, sill, w1, sill + 1.5)).fill({ color: 0xc2271f, alpha: 0.3 });
  g.poly(face(w0, sill, w1, sill + 0.8)).fill({ color: 0xf0452a, alpha: 0.3 });
  // Inside: the boss in a high-backed chair with a lit cigar, a guard at either shoulder with folded arms.
  const mid = (w0 + w1) / 2;
  const at = (u: number, h: number) => iso(u, f, h);
  g.poly(face(mid - 0.55, sill, mid + 0.55, sill + 1.45)).fill(0x3b0f12);
  for (const [u, tall, wide] of [
    [mid - 1.55, 1.55, 0.3],
    [mid + 1.55, 1.55, 0.3],
    [mid, 1.2, 0.42],
  ] as const) {
    const base = at(u, sill);
    const neck = at(u, sill + tall - 0.3);
    g.poly([
      base.x - wide,
      base.y,
      base.x + wide,
      base.y,
      neck.x + wide * 1.15,
      neck.y,
      neck.x - wide * 1.15,
      neck.y,
    ]).fill(0x050405);
    const skull = at(u, sill + tall);
    g.circle(skull.x, skull.y, 0.24).fill(0x050405);
    // Eyes catching the light.
    for (const dx of [-0.08, 0.08]) g.circle(skull.x + dx, skull.y - 0.02, 0.032).fill(0xff5a3c);
  }
  const cigar = at(mid + 0.4, sill + 0.75);
  g.circle(cigar.x, cigar.y, 0.05).fill(0xffb45e);
  g.circle(cigar.x, cigar.y, 0.16).fill({ color: 0xff8a3c, alpha: 0.25 });
  // Window frame and bars.
  for (let u = w0; u <= w1 + 0.01; u += (w1 - w0) / 4) seg(g, [u, f, sill], [u, f, head], 0.08, 0x5b5e66);
  for (const h of [sill, head]) seg(g, [w0, f, h], [w1, f, h], 0.14, 0x6d7078);
  // Hazard stripes under the floor, a rusted trim round the top, a vent and two red lamps.
  for (let u = a; u < b - 0.3; u += 0.6)
    g.poly(
      quad([
        [u, f, z - 0.38],
        [u + 0.3, f, z - 0.38],
        [u + 0.5, f, z - 0.02],
        [u + 0.2, f, z - 0.02],
      ]),
    ).fill(0xc9962c);
  seg(g, [a, f, top], [b, f, top], 0.2, 0x7a4a2c);
  for (let k = 0; k < 4; k++)
    seg(g, [a + 0.5 + k * 0.22, f, top - 0.42], [a + 0.5 + k * 0.22, f, top - 0.14], 0.08, 0x55575e);
  for (const u of [a + 0.2, b - 0.2]) {
    const lamp = at(u, head);
    g.circle(lamp.x, lamp.y, 0.5).fill({ color: 0xff3b2a, alpha: 0.12 });
    g.circle(lamp.x, lamp.y, 0.11).fill(0xff5a3c);
  }
}

/** Shared shapes for the whole crowd (tinted per person): a body standing on (0, 0), and one arm hanging from its shoulder. */
function crowdShapes(): { body: GraphicsContext; arm: GraphicsContext } {
  const pen = { width: 0.12, color: 0xffffff, cap: 'round', join: 'round' } as const;
  const body = new GraphicsContext()
    .moveTo(-0.17, 0)
    .lineTo(0, -0.62)
    .lineTo(0.17, 0)
    .stroke(pen)
    .moveTo(0, -0.62)
    .lineTo(0, -1.14)
    .stroke({ ...pen, width: 0.17 })
    .circle(0, -1.39, 0.18)
    .fill(0xffffff);
  const arm = new GraphicsContext()
    .moveTo(0, 0)
    .lineTo(0.13, 0.25)
    .lineTo(0.14, 0.52)
    .stroke({ ...pen, width: 0.1 });
  return { body, arm };
}

const CROWD_COLOURS = [0x8a7a9c, 0x5f7598, 0x93695a, 0x4f7280, 0x8d6844, 0x7d5682] as const;

interface Spectator {
  readonly seed: number;
  readonly root: Container;
  readonly left: Graphics;
  readonly right: Graphics;
  readonly footY: number;
}

function spectator(spot: Spot, shapes: { body: GraphicsContext; arm: GraphicsContext }): Spectator {
  const foot = iso(spot.x, spot.y, spot.z);
  const root = new Container();
  root.label = `spectator-${spot.stand}`;
  const body = new Graphics(shapes.body);
  const left = new Graphics(shapes.arm);
  const right = new Graphics(shapes.arm);
  left.position.set(-0.03, -1.1);
  right.position.set(0.03, -1.1);
  left.scale.x = -1;
  root.addChild(body, left, right);
  root.position.set(foot.x, foot.y);
  root.scale.set(0.92 + scatter(spot.seed + 41) * 0.22);
  const tint = CROWD_COLOURS[Math.floor(scatter(spot.seed + 43) * CROWD_COLOURS.length)]!;
  body.tint = left.tint = right.tint = tint;
  root.alpha = { back: 0.85, gallery: 0.9, catwalk: 0.6, near: 0.42 }[spot.stand];
  return { seed: spot.seed, root, left, right, footY: foot.y };
}

export interface CageView {
  /** The hall, the upper floor, the boss room, the far crowd and the far sides: behind everything that stands in the ring. */
  readonly back: Container;
  /** Stains and the centre light, in floor metres. */
  readonly floor: Container;
  /** The near sides and their spectators: over the fighters, and faint. */
  readonly front: Container;
  /** Moves the crowd; `shake` is how hard the camera is shaking from what just happened in the ring. */
  update(dtS: number, shake?: number): void;
  /** Frees the crowd's shared shapes (after the world has been destroyed). */
  destroy(): void;
}

export function buildCage(arena: ArenaLayout): CageView {
  const size = arena.widthM;
  const shapes = crowdShapes();
  const spots = [...crowdSpots(size), ...outerSpots(size)];
  const people: Spectator[] = [];
  /** One stand's people, those further from the viewer first. */
  const seat = (stand: Spot['stand']): Container => {
    const group = new Container();
    group.label = `cage-crowd-${stand}`;
    for (const spot of spots.filter((s) => s.stand === stand).sort((a, b) => a.x + a.y - (b.x + b.y))) {
      const one = spectator(spot, shapes);
      people.push(one);
      group.addChild(one.root);
    }
    return group;
  };
  const drawn = (draw: (g: Graphics) => void): Graphics => {
    const g = new Graphics();
    draw(g);
    return g;
  };

  const back = new Container();
  back.label = 'cage-back';
  back.addChild(
    drawn((g) => {
      drawHall(g, size);
      drawOuterFloor(g, size);
      drawDecks(g, size);
      // Chains from the roof, clear of the people.
      for (const [x, y, long] of [
        [3.2, -2.6, 1.3],
        [8.4, -2.6, 0.9],
        [-2.6, 5.1, 1.2],
        [-2.6, 11.6, 0.8],
      ] as const)
        chain(g, x, y, CAGE_WALL_M, long);
    }),
    seat('catwalk'),
    seat('gallery'),
    drawn((g) => {
      drawRails(g, size);
      bossRoom(g);
      for (const x of [BOSS_ROOM.fromM - 0.1, BOSS_ROOM.toM + 0.1]) chain(g, x, -BOSS_ROOM.edgeM, CAGE_WALL_M, 2.4);
    }),
    seat('back'),
    drawn((g) => {
      fence(g, [0, 0], [size, 0], false);
      fence(g, [0, 0], [0, size], false);
      gate(g, size);
    }),
  );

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
    [9, 0.03],
    [8, 0.035],
    [7, 0.035],
    [6, 0.04],
    [5, 0.04],
    [4, 0.045],
    [3, 0.045],
    [2, 0.04],
  ] as const)
    worn.circle(size / 2, size / 2, r).fill({ color: 0xffc67a, alpha: a });
  floor.addChild(worn);

  const front = new Container();
  front.label = 'cage-front';
  front.addChild(
    drawn((g) => {
      fence(g, [0, size], [size, size], true);
      fence(g, [size, 0], [size, size], true);
    }),
    seat('near'),
  );

  let time = 0;
  let hype = 0;
  const pose: CrowdPose = { armL: 0, armR: 0, jump: 0, sway: 0 };
  const update = (dtS: number, shake = 0): void => {
    time += dtS;
    hype = nextHype(hype, shake, dtS);
    for (const p of people) {
      crowdPose(p.seed, time, hype, pose);
      p.root.y = p.footY - pose.jump;
      p.root.skew.x = pose.sway;
      p.left.rotation = pose.armL;
      p.right.rotation = -pose.armR;
    }
  };
  update(0);
  const destroy = (): void => {
    shapes.body.destroy();
    shapes.arm.destroy();
  };
  return { back, floor, front, update, destroy };
}
