import type { Graphics } from 'pixi.js';
import { isoBlock, shade } from './iso-draw';
import { iso } from './projection';

/**
 * The neighbourhood far below the penthouse (owner, 10/12/2026: "the outside of the house should be like streets and having a playground ... it should fit
 * the house theme"): a ring road with kerbs, pavements, a centre line and zebra crossings, parked cars and street lamps, a children's playground on the west
 * side (swings, slide, seesaw, roundabout, sandpit), homes with pitched roofs to the south, shops with awnings to the east and a tree-lined park to the north.
 * Pure decoration drawn once in the skyline: no bodies, no colliders. Soft, light colours so the fight stays the brightest thing on screen; deterministic.
 */
/** How far the street scene reaches from the building's walls. */
export const SCENE_REACH_M = 17;
const PAVE_M = 2;
const ROAD_FAR_M = 7.5;
const OUTER_M = 9;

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

/** Swings: an A-frame beam with two hanging seats. */
function swings(g: Graphics, x: number, y: number, z: number): void {
  for (const px of [x - 1.6, x + 1.6])
    isoBlock(g, px - 0.07, y - 0.5, px + 0.07, y + 0.5, z, z + 2.3, { colour: 0xd9534f, edge: 0 });
  isoBlock(g, x - 1.7, y - 0.07, x + 1.7, y + 0.07, z + 2.3, z + 2.45, { colour: 0xd9534f, edge: 0.2 });
  for (const sx of [x - 0.7, x + 0.7]) {
    for (const rx of [sx - 0.2, sx + 0.2]) {
      const a = iso(rx, y, z + 2.3);
      const b = iso(rx, y + 0.35, z + 0.55);
      g.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ width: 0.04, color: 0x5d6671 });
    }
    isoBlock(g, sx - 0.25, y + 0.2, sx + 0.25, y + 0.5, z + 0.45, z + 0.55, { colour: 0xf2c94c, edge: 0.3 });
  }
}

/** A slide: a platform with a ladder and a sloped chute. */
function slide(g: Graphics, x: number, y: number, z: number): void {
  isoBlock(g, x - 0.5, y - 0.5, x + 0.5, y + 0.5, z, z + 1.6, { colour: 0x4f9ad6, edge: 0.3 });
  isoBlock(g, x - 0.55, y - 0.55, x + 0.55, y + 0.55, z + 1.6, z + 1.7, { colour: 0xf2c94c, edge: 0.3 });
  const hw = 0.38;
  quad(
    g,
    [
      iso(x - hw, y + 0.5, z + 1.6),
      iso(x + hw, y + 0.5, z + 1.6),
      iso(x + hw, y + 3.1, z + 0.08),
      iso(x - hw, y + 3.1, z + 0.08),
    ],
    0xf2994a,
  );
  for (const sx of [-hw, hw]) {
    const a = iso(x + sx, y + 0.5, z + 1.9);
    const b = iso(x + sx, y + 3.1, z + 0.35);
    g.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ width: 0.07, color: 0xd9534f });
  }
  for (let i = 0; i < 4; i++) {
    const a = iso(x - 0.3, y - 0.5, z + 0.3 + i * 0.35);
    const b = iso(x + 0.3, y - 0.5, z + 0.3 + i * 0.35);
    g.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ width: 0.05, color: 0xffffff });
  }
}

/** A seesaw: a tilted plank on a pivot with two handles. */
function seesaw(g: Graphics, x: number, y: number, z: number): void {
  isoBlock(g, x - 0.12, y - 0.3, x + 0.12, y + 0.3, z, z + 0.55, { colour: 0x4d5560, edge: 0 });
  const half = 1.7;
  quad(
    g,
    [
      iso(x - half, y - 0.25, z + 0.35),
      iso(x + half, y - 0.25, z + 0.95),
      iso(x + half, y + 0.25, z + 0.95),
      iso(x - half, y + 0.25, z + 0.35),
    ],
    0x5bb55f,
  );
  for (const [hx, hz] of [
    [-half + 0.3, 0.35],
    [half - 0.3, 0.95],
  ] as const) {
    const a = iso(x + hx, y, z + hz + 0.02);
    const b = iso(x + hx, y, z + hz + 0.5);
    g.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ width: 0.07, color: 0xd9534f });
  }
}

/** A roundabout: a coloured disc with four spokes and a hub. */
function roundabout(g: Graphics, x: number, y: number, z: number): void {
  const c = iso(x, y, z + 0.25);
  const r = 1.4;
  g.ellipse(c.x, c.y + 0.25, r * 1.1, r * 0.58).fill({ color: 0x40603a, alpha: 0.22 });
  g.ellipse(c.x, c.y, r, r * 0.5).fill(0x4f9ad6);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    g.moveTo(c.x, c.y)
      .lineTo(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r * 0.5)
      .stroke({ width: 0.12, color: 0xf2c94c });
  }
  g.circle(c.x, c.y, 0.2).fill(0xd9534f);
}

/** A sandpit: a wooden frame round pale sand with a bucket. */
function sandpit(g: Graphics, x0: number, y0: number, x1: number, y1: number, z: number): void {
  flat(g, x0, y0, x1, y1, z + 0.05, 0xf0dca0);
  const t = 0.18;
  for (const [a, b, c, d] of [
    [x0 - t, y0 - t, x1 + t, y0],
    [x0 - t, y1, x1 + t, y1 + t],
    [x0 - t, y0, x0, y1],
    [x1, y0, x1 + t, y1],
  ] as const)
    isoBlock(g, a, b, c, d, z, z + 0.3, { colour: 0xb98a5c, edge: 0.3 });
  const p = iso((x0 + x1) / 2, (y0 + y1) / 2, z + 0.05);
  g.ellipse(p.x, p.y, 0.3, 0.16).fill(0xe05a47);
  g.ellipse(p.x - 0.7, p.y + 0.15, 0.5, 0.25).fill({ color: 0xe0c880, alpha: 0.8 });
}

/** A low fence rail round a rectangle, with a gap in the east side for the gate. */
function fence(g: Graphics, x0: number, y0: number, x1: number, y1: number, z: number, gateY: number): void {
  const rail = { colour: 0xf4f1e8, edge: 0.2 } as const;
  isoBlock(g, x0, y0, x1, y0 + 0.12, z, z + 0.7, rail);
  isoBlock(g, x0, y0, x0 + 0.12, y1, z, z + 0.7, rail);
  isoBlock(g, x1 - 0.12, y0, x1, gateY - 1, z, z + 0.7, rail);
  isoBlock(g, x1 - 0.12, gateY + 1, x1, y1, z, z + 0.7, rail);
  isoBlock(g, x0, y1 - 0.12, x1, y1, z, z + 0.7, rail);
}

/** A hedge: a dark green, rounded-looking block. */
function hedge(g: Graphics, x0: number, y0: number, x1: number, y1: number, z: number): void {
  isoBlock(g, x0, y0, x1, y1, z, z + 0.9, { colour: 0x5f9a56, top: 0x74b268, edge: 0.15 });
}

/** The tower the penthouse sits on: pale walls with bands of windows on the two faces the camera sees, and a canopy over the street door. */
function towerBody(g: Graphics, w: number, h: number, z: number): void {
  const wall = 0xece7dc;
  isoBlock(g, 0, 0, w, h, z, -0.2, { colour: wall, top: wall, edge: 0.25 });
  const glass = 0xaed0e6;
  for (let zz = z + 1.4; zz < -2.2; zz += 2.6) {
    for (let x = 1.2; x < w - 1.6; x += 2.4)
      isoBlock(g, x, h, x + 1.5, h + 0.02, zz, zz + 1.5, { colour: glass, top: glass, edge: 0.15 });
    for (let y = 1.2; y < h - 1.6; y += 2.4)
      isoBlock(g, w, y, w + 0.02, y + 1.5, zz, zz + 1.5, {
        colour: shade(glass, 0.85),
        top: shade(glass, 0.85),
        edge: 0.15,
      });
  }
  const doorX = w * 0.5;
  isoBlock(g, doorX - 1.3, h, doorX + 1.3, h + 0.02, z, z + 2.4, { colour: 0x8a6a4a, edge: 0.2 });
  isoBlock(g, doorX - 2.2, h, doorX + 2.2, h + 1.2, z + 2.6, z + 2.8, { colour: 0x4f9ad6, edge: 0.3 });
}

/**
 * Draws the neighbourhood for a building from (0, 0) to (w, h), standing on the ground at height `z`. Everything is painted onto `g`, back to front.
 */
export function drawStreetScene(g: Graphics, w: number, h: number, z: number): void {
  const R = SCENE_REACH_M;
  // ---- Ground: lawn everywhere, then the pavement ring, the road and the inner pavement.
  flat(g, -R, -R, w + R, h + R, z, GRASS);
  for (let i = 0; i < 12; i++) {
    const a = -R + (i * (w + 2 * R)) / 12;
    flat(g, a, -R, a + (w + 2 * R) / 24, h + R, z, GRASS_DARK, 0.28);
  }
  flat(g, -OUTER_M, -OUTER_M, w + OUTER_M, h + OUTER_M, z, PAVEMENT);
  flat(g, -ROAD_FAR_M, -ROAD_FAR_M, w + ROAD_FAR_M, h + ROAD_FAR_M, z, ASPHALT);
  flat(g, -PAVE_M, -PAVE_M, w + PAVE_M, h + PAVE_M, z, PAVEMENT);
  // Kerbs: a pale line along both edges of the road.
  for (const d of [PAVE_M, ROAD_FAR_M]) {
    const k = 0.18;
    const o = d === PAVE_M ? 0 : k;
    flat(g, -d - o, -d - o, w + d + o, -d - o + k, z, KERB);
    flat(g, -d - o, h + d + o - k, w + d + o, h + d + o, z, KERB);
    flat(g, -d - o, -d - o, -d - o + k, h + d + o, z, KERB);
    flat(g, w + d + o - k, -d - o, w + d + o, h + d + o, z, KERB);
  }
  // Centre line: yellow-white dashes along the middle of the road, and edge lines.
  const mid = (PAVE_M + ROAD_FAR_M) / 2;
  const dash = (a: number, b: number, fixed: number, alongX: boolean): void => {
    for (let u = a; u < b; u += 2.4) {
      if (alongX) flat(g, u, fixed - 0.08, Math.min(b, u + 1.2), fixed + 0.08, z, LINE);
      else flat(g, fixed - 0.08, u, fixed + 0.08, Math.min(b, u + 1.2), z, LINE);
    }
  };
  dash(-mid, w + mid, -mid, true);
  dash(-mid, w + mid, h + mid, true);
  dash(-mid, h + mid, -mid, false);
  dash(-mid, h + mid, w + mid, false);
  // Zebra crossings on the south and west roads, and a stop line before each.
  const zebra = (centre: number, alongX: boolean, near: number): void => {
    for (let i = -4; i <= 4; i++) {
      const c = centre + i * 0.9;
      if (alongX) flat(g, c - 0.3, near, c + 0.3, near + (ROAD_FAR_M - PAVE_M), z, 0xffffff, 0.92);
      else flat(g, near, c - 0.3, near + (ROAD_FAR_M - PAVE_M), c + 0.3, z, 0xffffff, 0.92);
    }
  };
  zebra(w * 0.62, true, h + PAVE_M);
  zebra(h * 0.38, false, -ROAD_FAR_M);

  // ---- The playground on the west side.
  const px0 = -16.5;
  const px1 = -9.8;
  const py0 = 2.5;
  const py1 = 19.5;
  const gateY = 13;
  flat(g, px0, py0, px1, py1, z, 0xc9926d);
  flat(g, px0 + 0.4, py0 + 0.4, px1 - 0.4, py1 - 0.4, z, 0xd9a47e);
  // A paved path from the gate across the pavement to the road.
  flat(g, px1, gateY - 0.8, -ROAD_FAR_M, gateY + 0.8, z, 0xece4cf);
  flat(g, -OUTER_M, gateY - 0.8, -ROAD_FAR_M, gateY + 0.8, z, 0xece4cf);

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
  add(px0 + py0, () => fence(g, px0, py0, px1, py1, z, gateY));
  add(-13.6 + 5.5, () => swings(g, -13.6, 5.5, z));
  add(-11.8 + 16.8, () => seesaw(g, -11.8, 16.8, z));
  add(-15.2 + 8.2, () => slide(g, -15.2, 8.2, z));
  add(-12 + 9.8, () => roundabout(g, -12, 9.8, z));
  add(-16.2 + 15.5, () => sandpit(g, -16, 15.5, -14, 18.5, z));
  add(-10.6 + 3.6, () => bench(g, -10.6, 3.6, z));
  add(-10.6 + 18.4, () => bench(g, -10.6, 18.4, z));

  // ---- Street lamps along the inner kerb.
  for (let y = 3; y <= h; y += 8) add(-1.2 + y, () => lamp(g, -1.2, y, z));
  for (let x = 2; x <= w; x += 9) add(x + h + 1.2, () => lamp(g, x, h + 1.2, z));
  for (let y = 2; y <= h; y += 7) add(w + 1.2 + y, () => lamp(g, w + 1.2, y, z));

  // ---- Cars parked on the road beside the kerb.
  for (const [cx, colour] of [
    [-2, 0xd9534f],
    [10, 0xf2c94c],
    [20, 0x4f9ad6],
    [32, 0xf4f1e8],
  ] as const)
    add(cx + h + 3.8, () => car(g, cx, h + 3.8, z, true, colour));
  for (const [cy, colour] of [
    [4, 0x5bb55f],
    [16, 0xd9534f],
  ] as const)
    add(w + 3.8 + cy, () => car(g, w + 3.8, cy, z, false, colour));
  add(-3.6 + 24, () => car(g, -3.6, 24, z, false, 0xf4f1e8));

  // ---- Homes to the south: a row of houses with gardens.
  const walls = [0xf5e6cf, 0xe8f0dc, 0xf3dcd2, 0xdbe8f0, 0xf7efc9];
  const roofs = [0xc86a50, 0x6f8fb0, 0xa6624a, 0x7a9a6a, 0xb8745a];
  for (let i = 0, x = -10; x < w + 6; x += 9, i++) {
    const y0 = h + 10.5;
    const y1 = y0 + 5.5;
    block(x, y0, x + 7.6, y1, z + 5.5);
    add(x + 8 + y1, () => {
      hedge(g, x - 0.4, h + 9.2, x + 8.4, h + 9.5, z);
      house(g, x, y0, x + 7.6, y1, z, walls[i % walls.length]!, roofs[i % roofs.length]!);
    });
  }

  // ---- Shops to the east, with awnings.
  const shopWalls = [0xf6e3c4, 0xdde9f2, 0xf2d6d6, 0xe3efd9];
  const awnings = [0xd9534f, 0x4f9ad6, 0x5bb55f, 0xf2994a];
  for (let i = 0, y = -2; y < h + 8; y += 7.5, i++) {
    const y0 = y;
    block(w + 11.5, y0, w + 16.5, y0 + 6.4, z + 4.5);
    add(w + 16.5 + y0 + 6, () => {
      shop(g, w + 11.5, y0, w + 16.5, y0 + 6.4, z, shopWalls[i % shopWalls.length]!, awnings[i % awnings.length]!);
    });
  }

  // ---- Trees: a park to the north and a few in the open lawn; each is planted only where its crown clears every building.
  flat(g, -OUTER_M, -13.4, w + OUTER_M, -12.4, z, 0xece4cf);
  for (let x = -10; x < w + 10; x += 5.5) {
    plant(x, -11, 1.1 + ((x * 7) % 3) * 0.08, 0x6fb35a);
    plant(x + 2.5, -15.5, 1.3, 0x78bb62);
  }
  add(w / 2 - 12.8, () => bench(g, w / 2, -12.9, z));
  plant(-15.8, 3.6, 1.1, 0x78bb62);
  for (const [tx, ty] of [
    [-12, -9.4],
    [w + 12.5, -8],
    [w + 13, h + 10],
    [-13, h + 10],
    [w + 14, -2],
    [w + 14, 6],
    [w + 14, 14],
    [-6, -13],
    [w + 4, -14],
    [w / 2 + 9, -14.5],
    [w / 2 - 9, -14.5],
  ] as const)
    plant(tx, ty, 1.1, 0x6fb35a);

  items.sort((a, b) => a.depth - b.depth);
  for (const it of items) it.draw();
}
