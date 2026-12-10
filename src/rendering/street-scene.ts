import type { Graphics } from 'pixi.js';
import { isoBlock, shade } from './iso-draw';
import { iso } from './projection';

/**
 * The neighbourhood round the penthouse's three-storey block (owner, 10/12/2026 and 11/12/2026): the building stands in its own open grounds with a front
 * garden, a stone walkway from the door to a gate, and a driveway to a parking pad; a road runs past the east side only, with pavements, kerbs, a centre
 * line, a crossing, lamps and parked cars. Homes face the front street to the south, shops stand beyond the road, and trees are planted only where their
 * crowns clear the buildings. Pure decoration drawn once in the skyline: no bodies, no colliders. Soft, light colours so the fight stays the brightest thing
 * on screen; deterministic.
 */
/** How far the street scene reaches from the building's walls. */
export const SCENE_REACH_M = 26;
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

/** The two-storey block the penthouse sits on: pale walls, a band of windows per floor on the two faces the camera sees, a door and a canopy on the south face. */
function towerBody(g: Graphics, w: number, h: number, z: number): void {
  const wall = 0xece7dc;
  isoBlock(g, 0, 0, w, h, z, -0.2, { colour: wall, top: wall, edge: 0.25 });
  const glass = 0xaed0e6;
  const doorX = w * 0.5;
  for (let i = 0; i < 2; i++) {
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
  // The lot (owner, 12/12/2026): the two-storey penthouse stands in open grounds ringed by a road on all four sides. The south is the front garden, with a
  // stone walkway from the door to the pavement, and a driveway leaves the east road to a parking pad beside the building. Houses and shops stand beyond the ring road.
  const GAP = 8;
  const ROAD = 5.5;
  const ring = { x0: -GAP - ROAD, y0: -GAP - ROAD, x1: w + GAP + ROAD, y1: h + GAP + ROAD };
  const inner = { x0: -GAP, y0: -GAP, x1: w + GAP, y1: h + GAP };
  const doorX = w / 2;
  const roadX0 = inner.x1;
  const driveY0 = h + 2.5;
  const driveY1 = h + 6;

  // ---- Ground: lawn everywhere, the ring road with its pavements and kerbs, the apron round the building, the walkway and the driveway.
  flat(g, -R, -R, w + R, h + R, z, GRASS);
  for (let i = 0; i < 12; i++) {
    const a = -R + (i * (w + 2 * R)) / 12;
    flat(g, a, -R, a + (w + 2 * R) / 24, h + R, z, GRASS_DARK, 0.28);
  }
  flat(g, ring.x0 - 2, ring.y0 - 2, ring.x1 + 2, ring.y1 + 2, z, PAVEMENT);
  flat(g, ring.x0, ring.y0, ring.x1, ring.y1, z, ASPHALT);
  flat(g, inner.x0 - 1.5, inner.y0 - 1.5, inner.x1 + 1.5, inner.y1 + 1.5, z, PAVEMENT);
  flat(g, inner.x0, inner.y0, inner.x1, inner.y1, z, GRASS);
  for (const k of [ring.x0, ring.x1 - 0.18]) flat(g, k, ring.y0, k + 0.18, ring.y1, z, KERB);
  for (const k of [ring.y0, ring.y1 - 0.18]) flat(g, ring.x0, k, ring.x1, k + 0.18, z, KERB);
  // The dashed centre line round the ring and a zebra crossing on the east and south legs.
  const mid = ROAD / 2;
  for (let u = ring.x0 + 1; u < ring.x1 - 1; u += 2.4)
    for (const y of [ring.y0 + mid, ring.y1 - mid])
      flat(g, u, y - 0.08, Math.min(ring.x1 - 1, u + 1.2), y + 0.08, z, LINE);
  for (let u = ring.y0 + ROAD + 1; u < ring.y1 - ROAD - 1; u += 2.4)
    for (const x of [ring.x0 + mid, ring.x1 - mid])
      flat(g, x - 0.08, u, x + 0.08, Math.min(ring.y1 - 1, u + 1.2), z, LINE);
  for (let i = -3; i <= 3; i++) {
    flat(g, ring.x1 - ROAD, h * 0.5 + i * 0.9 - 0.3, ring.x1, h * 0.5 + i * 0.9 + 0.3, z, 0xffffff, 0.92);
    flat(g, w * 0.5 + 6 + i * 0.9 - 0.3, ring.y1 - ROAD, w * 0.5 + 6 + i * 0.9 + 0.3, ring.y1, z, 0xffffff, 0.92);
  }
  flat(g, -PAVE_M, -PAVE_M, w + PAVE_M, h + PAVE_M, z, PAVEMENT);
  // The driveway meets the east road at a dropped kerb and widens into the parking pad.
  flat(g, w - 6.5, driveY0, roadX0 + 0.2, driveY1, z, 0xc4c3bd);
  flat(g, w - 6.5, driveY0, w - 6.5 + 0.12, driveY1, z, KERB);
  // The walkway: stone slabs from the door, across the front garden, to the pavement.
  flat(g, doorX - 1.1, h, doorX + 1.1, inner.y1 + 1.5, z, 0xe6dfcb);
  for (let y = h + 1; y < inner.y1 + 1.5; y += 1.6) flat(g, doorX - 1.1, y, doorX + 1.1, y + 0.08, z, 0xc9c1a8);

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
    if (solid.some((q) => q.x > box.x0 - 3 && q.x < box.x1 + 3 && q.y > box.y0 - 3 && q.y < box.y1 + 3)) return;
    add(x + y, () => tree(g, x, y, z, size, tone));
  };

  add(-1000, () => towerBody(g, w, h, z));

  // ---- Garden: trees on the lawns, kept well clear of the tower (owner, 12/12/2026: nothing may overlap or stick into the building).
  for (const [tx, ty, size, tone] of [
    [-6, 2, 1.2, 0x6fb35a],
    [-6, 8, 1.1, 0x78bb62],
    [-6, 14, 1.2, 0x6fb35a],
    [-6, 20, 1.1, 0x78bb62],
    [-4, h + 5, 1.1, 0x6fb35a],
    [doorX - 8, h + 5, 1.2, 0x78bb62],
    [doorX + 8, h + 5.5, 1.1, 0x6fb35a],
    [3, -6, 1.2, 0x6fb35a],
    [11, -6.5, 1.1, 0x78bb62],
    [19, -6, 1.2, 0x6fb35a],
    [w + 5, -6, 1.1, 0x78bb62],
    [w + 5.5, h * 0.5, 1.1, 0x6fb35a],
  ] as const)
    plant(tx, ty, size, tone);

  // ---- Street lamps along the inner pavement of the ring, and parked cars: one on the pad, three on the road.
  for (let y = -GAP; y <= h + GAP; y += 9) add(inner.x1 - 0.8 + y, () => lamp(g, inner.x1 - 0.8, y, z));
  for (let x = -GAP + 4; x <= w + GAP - 4; x += 9) add(x + inner.y1 - 0.8, () => lamp(g, x, inner.y1 - 0.8, z));
  add(w - 3 + h + 4.2, () => car(g, w - 3, h + 4.25, z, true, 0x4f9ad6));
  add(ring.x1 - 1.4 + 2, () => car(g, ring.x1 - 1.4, 2, z, false, 0xd9534f));
  add(roadX0 + 1.4 + h - 3, () => car(g, roadX0 + 1.4, h - 3, z, false, 0xf2c94c));
  add(w + 4 + ring.y1 - 1.3, () => car(g, w + 4, ring.y1 - 1.4, z, true, 0x6bbf72));

  // ---- Neighbours beyond the ring road: homes to the south, west and north, shops to the east. All stand on the ground.
  const walls = [0xf5e6cf, 0xe8f0dc, 0xf3dcd2, 0xdbe8f0, 0xf7efc9];
  const roofs = [0xc86a50, 0x6f8fb0, 0xa6624a, 0x7a9a6a, 0xb8745a];
  const homes: [number, number][] = [];
  for (let x = ring.x0 - 2; x < ring.x1 - 6; x += 9) homes.push([x, ring.y1 + 3]);
  for (let x = ring.x0 - 2; x < ring.x1 - 6; x += 9) homes.push([x, ring.y0 - 8]);
  for (let y = ring.y0 + 2; y < ring.y1 - 6; y += 9) homes.push([ring.x0 - 10.5, y]);
  homes.forEach(([x0, y0], i) => {
    const x1 = x0 + 7.6;
    const y1 = y0 + 5;
    block(x0, y0, x1, y1, z + 5.5);
    add(x1 + y1, () => house(g, x0, y0, x1, y1, z, walls[i % walls.length]!, roofs[i % roofs.length]!));
  });
  const shopWalls = [0xf6e3c4, 0xdde9f2, 0xf2d6d6, 0xe3efd9];
  const awnings = [0xd9534f, 0x4f9ad6, 0x5bb55f, 0xf2994a];
  for (let i = 0, y = ring.y0 + 2; y < ring.y1 - 6; y += 7.5, i++) {
    const y0 = y;
    const x0 = ring.x1 + 3;
    block(x0, y0, x0 + 3.5, y0 + 6.4, z + 4.5);
    add(x0 + 3.5 + y0 + 6, () =>
      shop(g, x0, y0, x0 + 3.5, y0 + 6.4, z, shopWalls[i % shopWalls.length]!, awnings[i % awnings.length]!),
    );
  }

  items.sort((a, b) => a.depth - b.depth);
  for (const it of items) it.draw();
}
