import type { Graphics } from 'pixi.js';
import { isoBlock, shade } from './iso-draw';
import { iso } from './projection';

/**
 * The neighbourhood round the penthouse's three-storey block (owner, 10/12/2026 and 11/12/2026): the building stands in its own walled grounds with a front
 * garden, a stone walkway from the door to a gate, and a driveway to a parking pad; a road runs past the east side only, with pavements, kerbs, a centre
 * line, a crossing, lamps and parked cars. Homes face the front street to the south, shops stand beyond the road, and trees are planted only where their
 * crowns clear the buildings. Pure decoration drawn once in the skyline: no bodies, no colliders. Soft, light colours so the fight stays the brightest thing
 * on screen; deterministic.
 */
/** How far the street scene reaches from the building's walls. */
export const SCENE_REACH_M = 17;
const PAVE_M = 2;

const ASPHALT = 0x9aa1a8;
const PAVEMENT = 0xdcdad2;
const KERB = 0xf2f0ea;
const GRASS = 0xa9d08a;
const GRASS_DARK = 0x8fbf74;
const LINE = 0xf7f3dc;

type Draw = () => void;
interface Box {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}
interface Item {
  readonly depth: number;
  readonly draw: Draw;
}

/** A flat coloured rectangle on the ground. */
function flat(g: Graphics, x0: number, y0: number, x1: number, y1: number, z: number, colour: number, alpha = 1): void {
  const ps = [iso(x0, y0, z), iso(x1, y0, z), iso(x1, y1, z), iso(x0, y1, z)];
  g.poly(ps.flatMap((p) => [p.x, p.y])).fill({ color: colour, alpha });
}

function quad(g: Graphics, ps: readonly { x: number; y: number }[], colour: number): void {
  g.poly(ps.flatMap((p) => [p.x, p.y])).fill(colour);
}

/** A round tree: a soft shadow, a trunk and two overlapping canopies. */
function tree(g: Graphics, x: number, y: number, z: number, size: number, tone: number): void {
  const base = iso(x, y, z);
  g.ellipse(base.x, base.y, size * 1.1, size * 0.55).fill({ color: 0x40603a, alpha: 0.28 });
  isoBlock(g, x - 0.15 * size, y - 0.15 * size, x + 0.15 * size, y + 0.15 * size, z, z + size * 0.9, {
    colour: 0x8a6a4a,
    edge: 0,
  });
  const top = iso(x, y, z + size * 1.5);
  g.circle(top.x - size * 0.35, top.y + size * 0.25, size * 0.8).fill(shade(tone, 0.85));
  g.circle(top.x + size * 0.4, top.y + size * 0.2, size * 0.75).fill(shade(tone, 0.95));
  g.circle(top.x, top.y - size * 0.25, size * 0.85).fill(tone);
  g.circle(top.x - size * 0.2, top.y - size * 0.45, size * 0.4).fill({ color: 0xffffff, alpha: 0.14 });
}

/** A parked car: body, glass cabin, wheels. */
function car(g: Graphics, x: number, y: number, z: number, alongX: boolean, colour: number): void {
  const [lx, ly] = alongX ? [4.2, 1.9] : [1.9, 4.2];
  const x0 = x - lx / 2;
  const y0 = y - ly / 2;
  isoBlock(g, x0, y0, x0 + lx, y0 + ly, z + 0.25, z + 1.0, { colour, edge: 0.3 });
  const [cx0, cy0, cx1, cy1] = alongX
    ? [x0 + 1.0, y0 + 0.15, x0 + lx - 1.0, y0 + ly - 0.15]
    : [x0 + 0.15, y0 + 1.0, x0 + lx - 0.15, y0 + ly - 1.0];
  isoBlock(g, cx0, cy0, cx1, cy1, z + 1.0, z + 1.65, { colour: 0xcfe6f2, top: shade(colour, 1.1), edge: 0.2 });
  const wheels: [number, number][] = alongX
    ? [
        [x0 + 0.9, y0 + ly],
        [x0 + lx - 0.9, y0 + ly],
      ]
    : [
        [x0 + lx, y0 + 0.9],
        [x0 + lx, y0 + ly - 0.9],
      ];
  for (const [wx, wy] of wheels) {
    const p = iso(wx, wy, z + 0.3);
    g.ellipse(p.x, p.y, 0.45, 0.4).fill(0x33363b);
  }
}

/** A street lamp: a slim post, an arm and a warm lamp head. */
function lamp(g: Graphics, x: number, y: number, z: number): void {
  isoBlock(g, x - 0.08, y - 0.08, x + 0.08, y + 0.08, z, z + 4.4, { colour: 0x5d6671, edge: 0 });
  isoBlock(g, x - 0.35, y - 0.1, x + 0.1, y + 0.1, z + 4.3, z + 4.45, { colour: 0x5d6671, edge: 0 });
  const head = iso(x - 0.35, y, z + 4.3);
  g.circle(head.x, head.y, 0.7).fill({ color: 0xfff2b0, alpha: 0.35 });
  g.circle(head.x, head.y, 0.28).fill(0xfff8d2);
}

/** A bench with a back rest. */
function bench(g: Graphics, x: number, y: number, z: number): void {
  isoBlock(g, x - 0.8, y - 0.3, x + 0.8, y + 0.3, z + 0.35, z + 0.5, { colour: 0xb98a5c, edge: 0.25 });
  isoBlock(g, x - 0.8, y - 0.3, x + 0.8, y - 0.2, z + 0.5, z + 1.0, { colour: 0xb98a5c, edge: 0.25 });
  for (const sx of [-0.65, 0.65])
    isoBlock(g, x + sx - 0.05, y - 0.2, x + sx + 0.05, y + 0.2, z, z + 0.35, { colour: 0x4d5560, edge: 0 });
}

/** A house: walls with windows and a door on the faces the camera sees, a pitched roof along x. */
function house(
  g: Graphics,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  z: number,
  wall: number,
  roof: number,
): void {
  const h = 3.4;
  isoBlock(g, x0, y0, x1, y1, z, z + h, { colour: wall, edge: 0.3 });
  const glass = 0xbfdcec;
  const door = 0x9a6a46;
  // South face: a door and windows.
  const n = Math.max(2, Math.floor((x1 - x0) / 2.2));
  for (let i = 0; i < n; i++) {
    const cx = x0 + ((i + 0.5) * (x1 - x0)) / n;
    const isDoor = i === Math.floor(n / 2);
    isoBlock(g, cx - 0.4, y1, cx + 0.4, y1 + 0.02, z, z + (isDoor ? 2.0 : 0), { colour: door, edge: 0 });
    if (!isDoor) {
      isoBlock(g, cx - 0.55, y1, cx + 0.55, y1 + 0.02, z + 1.0, z + 2.3, { colour: glass, edge: 0.2 });
      isoBlock(g, cx - 0.55, y1, cx + 0.55, y1 + 0.02, z + 3.3 - 0.1, z + 3.3, { colour: shade(wall, 0.9), edge: 0 });
    }
  }
  // East face: two windows.
  for (const cy of [y0 + (y1 - y0) * 0.3, y0 + (y1 - y0) * 0.7])
    isoBlock(g, x1, cy - 0.5, x1 + 0.02, cy + 0.5, z + 1.0, z + 2.3, { colour: shade(glass, 0.85), edge: 0.2 });
  // The pitched roof: the far slope, the near slope, then the east gable.
  const ym = (y0 + y1) / 2;
  const top = z + h + 1.8;
  const eave = 0.35;
  quad(
    g,
    [
      iso(x0 - eave, y0 - eave, z + h),
      iso(x1 + eave, y0 - eave, z + h),
      iso(x1 + eave, ym, top),
      iso(x0 - eave, ym, top),
    ],
    shade(roof, 0.8),
  );
  quad(
    g,
    [
      iso(x0 - eave, ym, top),
      iso(x1 + eave, ym, top),
      iso(x1 + eave, y1 + eave, z + h),
      iso(x0 - eave, y1 + eave, z + h),
    ],
    shade(roof, 1.0),
  );
  quad(
    g,
    [iso(x1 + eave, y0 - eave, z + h), iso(x1 + eave, y1 + eave, z + h), iso(x1 + eave, ym, top)],
    shade(roof, 0.65),
  );
}

/** A shop: a flat roof with a parapet, a striped awning and a shop window on the face the camera sees. */
function shop(
  g: Graphics,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  z: number,
  wall: number,
  awning: number,
): void {
  const h = 4.2;
  isoBlock(g, x0, y0, x1, y1, z, z + h, { colour: wall, edge: 0.3 });
  isoBlock(g, x0, y0, x1, y1, z + h, z + h + 0.3, { colour: shade(wall, 0.92), edge: 0.2 });
  isoBlock(g, x0 + 0.4, y1, x1 - 0.4, y1 + 0.02, z + 0.4, z + 2.0, { colour: 0xcfe6f2, edge: 0.2 });
  const stripes = Math.max(3, Math.round((x1 - x0) / 0.8));
  const w = (x1 - x0) / stripes;
  for (let i = 0; i < stripes; i++) {
    const a = x0 + i * w;
    quad(
      g,
      [iso(a, y1, z + 2.9), iso(a + w, y1, z + 2.9), iso(a + w, y1 + 1.0, z + 2.5), iso(a, y1 + 1.0, z + 2.5)],
      i % 2 ? 0xffffff : awning,
    );
  }
  isoBlock(g, x1, y0 + 1, x1 + 0.02, y1 - 1, z + 0.6, z + 1.8, { colour: shade(0xcfe6f2, 0.85), edge: 0.2 });
}

/** A hedge: a dark green, rounded-looking block. */
function hedge(g: Graphics, x0: number, y0: number, x1: number, y1: number, z: number): void {
  isoBlock(g, x0, y0, x1, y1, z, z + 0.9, { colour: 0x5f9a56, top: 0x74b268, edge: 0.15 });
}

/** The three-storey block the penthouse sits on: pale walls, a band of windows per floor on the two faces the camera sees, a door and a canopy on the south face. */
function towerBody(g: Graphics, w: number, h: number, z: number): void {
  const wall = 0xece7dc;
  isoBlock(g, 0, 0, w, h, z, -0.2, { colour: wall, top: wall, edge: 0.25 });
  const glass = 0xaed0e6;
  const doorX = w * 0.5;
  for (let i = 0; i < 3; i++) {
    const zz = z + 0.8 + i * 2.7;
    for (let x = 1.2; x < w - 1.6; x += 2.4) {
      if (i === 0 && Math.abs(x + 0.75 - doorX) < 2.4) continue;
      isoBlock(g, x, h, x + 1.5, h + 0.02, zz, zz + 1.5, { colour: glass, top: glass, edge: 0.15 });
    }
    for (let y = 1.2; y < h - 1.6; y += 2.4)
      isoBlock(g, w, y, w + 0.02, y + 1.5, zz, zz + 1.5, {
        colour: shade(glass, 0.85),
        top: shade(glass, 0.85),
        edge: 0.15,
      });
  }
  isoBlock(g, doorX - 1.1, h, doorX + 1.1, h + 0.02, z, z + 2.3, { colour: 0x8a6a4a, edge: 0.2 });
  isoBlock(g, doorX - 2.0, h, doorX + 2.0, h + 1.2, z + 2.5, z + 2.65, { colour: 0x4f9ad6, edge: 0.3 });
}

/**
 * Draws the neighbourhood for a building from (0, 0) to (w, h), standing on the ground at height `z`. Everything is painted onto `g`, back to front.
 */
export function drawStreetScene(g: Graphics, w: number, h: number, z: number): void {
  const R = SCENE_REACH_M;
  // The lot (owner, 11/12/2026): the penthouse stands in its own walled grounds. A road runs past the EAST side only; the south is the front garden, with a
  // stone walkway from the door to a gate, and a driveway leaves the road at the south-east corner to a parking pad beside the building.
  const lot = { x0: -9, y0: -9, x1: w + 3.5, y1: h + 9 };
  const roadX0 = w + 5.5;
  const roadX1 = w + 11;
  const doorX = w / 2;
  const driveY0 = h + 2.5;
  const driveY1 = h + 6;

  // ---- Ground: lawn everywhere, then the apron round the building, the road, its pavements, the walkway and the driveway.
  flat(g, -R, -R, w + R, h + R, z, GRASS);
  for (let i = 0; i < 12; i++) {
    const a = -R + (i * (w + 2 * R)) / 12;
    flat(g, a, -R, a + (w + 2 * R) / 24, h + R, z, GRASS_DARK, 0.28);
  }
  flat(g, -PAVE_M, -PAVE_M, w + PAVE_M, h + PAVE_M, z, PAVEMENT);
  // The road, running north to south beside the property, with a pavement and a kerb on each side.
  flat(g, w + 3.5, -R, w + 12.5, h + R, z, PAVEMENT);
  flat(g, roadX0, -R, roadX1, h + R, z, ASPHALT);
  for (const kx of [roadX0, roadX1 - 0.18]) flat(g, kx, -R, kx + 0.18, h + R, z, KERB);
  for (let u = -R; u < h + R; u += 2.4)
    flat(g, (roadX0 + roadX1) / 2 - 0.08, u, (roadX0 + roadX1) / 2 + 0.08, Math.min(h + R, u + 1.2), z, LINE);
  for (let i = -4; i <= 4; i++) {
    const c = h + 12 + i * 0.9;
    flat(g, roadX0, c - 0.3, roadX1, c + 0.3, z, 0xffffff, 0.92);
  }
  // The driveway meets the road at a dropped kerb and widens into the parking pad.
  flat(g, w - 6.5, driveY0, roadX0 + 0.2, driveY1, z, 0xc4c3bd);
  flat(g, w - 6.5, driveY0, w - 6.5 + 0.12, driveY1, z, KERB);
  // The walkway: stone slabs from the door, across the front garden, to the gate.
  flat(g, doorX - 1.1, h, doorX + 1.1, lot.y1 + 1.8, z, 0xe6dfcb);
  for (let y = h + 1; y < lot.y1 + 1.8; y += 1.6) flat(g, doorX - 1.1, y, doorX + 1.1, y + 0.08, z, 0xc9c1a8);
  // The pavement outside the front gate.
  flat(g, -R, lot.y1, w + 3.5, lot.y1 + 1.8, z, PAVEMENT);

  const items: Item[] = [];
  const add = (depth: number, draw: Draw): number => items.push({ depth, draw });
  /** Sample points over every building's walls and roof, so a tree is only planted where its crown cannot overlap one (owner, 11/12/2026). */
  const solid: { x: number; y: number }[] = [];
  const block = (x0: number, y0: number, x1: number, y1: number, zHigh: number): void => {
    for (let zz = z; zz <= zHigh; zz += 1) {
      for (let x = x0; x <= x1; x += 1) solid.push(iso(x, y0, zz), iso(x, y1, zz));
      for (let y = y0; y <= y1; y += 1) solid.push(iso(x0, y, zz), iso(x1, y, zz));
    }
  };
  block(0, 0, w, h, 3.5);
  const plant = (x: number, y: number, size: number, tone: number): void => {
    const base = iso(x, y, z);
    const crown = iso(x, y, z + size * 1.5);
    const box: Box = {
      x0: base.x - size * 1.3,
      x1: base.x + size * 1.3,
      y0: crown.y - size * 1.4,
      y1: base.y + size * 0.4,
    };
    if (solid.some((q) => q.x > box.x0 - 0.6 && q.x < box.x1 + 0.6 && q.y > box.y0 - 0.6 && q.y < box.y1 + 0.6)) return;
    add(x + y, () => tree(g, x, y, z, size, tone));
  };

  add(-1000, () => towerBody(g, w, h, z));

  // ---- The property wall: low and white, with a gate in the south and the driveway's opening in the east.
  const wallL = { colour: 0xf4f1e8, edge: 0.2 } as const;
  const pillar = { colour: 0xdedad0, edge: 0.25 } as const;
  const rails: [number, number, number, number][] = [
    [lot.x0, lot.y0, lot.x0 + 0.2, lot.y1],
    [lot.x0, lot.y0, lot.x1, lot.y0 + 0.2],
    [lot.x1 - 0.2, lot.y0, lot.x1, driveY0],
    [lot.x1 - 0.2, driveY1, lot.x1, lot.y1],
    [lot.x0, lot.y1 - 0.2, doorX - 1.8, lot.y1],
    [doorX + 1.8, lot.y1 - 0.2, lot.x1, lot.y1],
  ];
  for (const [x0, y0, x1, y1] of rails) add(x1 + y1 - 0.5, () => isoBlock(g, x0, y0, x1, y1, z, z + 0.7, wallL));
  for (const [px, py] of [
    [doorX - 1.9, lot.y1 - 0.1],
    [doorX + 1.9, lot.y1 - 0.1],
    [lot.x1 - 0.1, driveY0],
    [lot.x1 - 0.1, driveY1],
  ] as const)
    add(px + py, () => isoBlock(g, px - 0.25, py - 0.25, px + 0.25, py + 0.25, z, z + 1.1, pillar));

  // ---- Garden: hedges along the walkway, benches, beds and trees on the lawns, all clear of the tower.
  add(doorX - 1.9 + h + 5, () => hedge(g, doorX - 3.4, h + 2, doorX - 1.9, h + 7.5, z));
  add(doorX + 3.4 + h + 7.5, () => hedge(g, doorX + 1.9, h + 2, doorX + 3.4, h + 7.5, z));
  add(-6 + 10, () => bench(g, -6, 10, z));
  add(-6 + 16, () => bench(g, -6, 16, z));
  add(w + 1 - 4, () => bench(g, w + 1.2, -4, z));
  for (const [tx, ty, size, tone] of [
    [-7.5, 2, 1.2, 0x6fb35a],
    [-7.5, 8, 1.1, 0x78bb62],
    [-7.5, 14, 1.2, 0x6fb35a],
    [-7.5, 20, 1.1, 0x78bb62],
    [-4, h + 6, 1.1, 0x6fb35a],
    [doorX - 8, h + 6, 1.2, 0x78bb62],
    [doorX + 8, h + 6.5, 1.1, 0x6fb35a],
    [3, -7, 1.2, 0x6fb35a],
    [11, -7.5, 1.1, 0x78bb62],
    [19, -7, 1.2, 0x6fb35a],
    [w + 0.5, -7, 1.1, 0x78bb62],
  ] as const)
    plant(tx, ty, size, tone);

  // ---- Street lamps along the near pavement and the apron, and parked cars: one on the pad, two on the road.
  for (let y = -8; y <= h + 14; y += 9) add(w + 4.6 + y, () => lamp(g, w + 4.6, y, z));
  add(w - 3 + h + 4.2, () => car(g, w - 3, h + 4.25, z, true, 0x4f9ad6));
  add(roadX1 - 1.3 + 2, () => car(g, roadX1 - 1.4, 2, z, false, 0xd9534f));
  add(roadX0 + 1.4 + h - 3, () => car(g, roadX0 + 1.4, h - 3, z, false, 0xf2c94c));

  // ---- Neighbours: homes across the front street to the south, shops beyond the road to the east.
  const walls = [0xf5e6cf, 0xe8f0dc, 0xf3dcd2, 0xdbe8f0, 0xf7efc9];
  const roofs = [0xc86a50, 0x6f8fb0, 0xa6624a, 0x7a9a6a, 0xb8745a];
  for (let i = 0, x = -9; x < w + 3; x += 9, i++) {
    const y0 = h + 11.5;
    const y1 = y0 + 5;
    block(x, y0, x + 7.6, y1, z + 5.5);
    add(x + 8 + y1, () => house(g, x, y0, x + 7.6, y1, z, walls[i % walls.length]!, roofs[i % roofs.length]!));
  }
  const shopWalls = [0xf6e3c4, 0xdde9f2, 0xf2d6d6, 0xe3efd9];
  const awnings = [0xd9534f, 0x4f9ad6, 0x5bb55f, 0xf2994a];
  for (let i = 0, y = -4; y < h + 8; y += 7.5, i++) {
    const y0 = y;
    block(w + 13.5, y0, w + 17, y0 + 6.4, z + 4.5);
    add(w + 17 + y0 + 6, () =>
      shop(g, w + 13.5, y0, w + 17, y0 + 6.4, z, shopWalls[i % shopWalls.length]!, awnings[i % awnings.length]!),
    );
  }
  for (const [tx, ty] of [
    [-13, -9],
    [-13, h + 2],
    [w + 13, -9],
  ] as const)
    plant(tx, ty, 1.1, 0x6fb35a);

  items.sort((a, b) => a.depth - b.depth);
  for (const it of items) it.draw();
}
