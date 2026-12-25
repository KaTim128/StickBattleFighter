import { segmentBox } from '../core/oriented-rect';
import type { ArenaLayout, DoorSpec, FloorZone, WallRect } from '../data/arenas/arena-layout';
import type { PropKindId, PropPlacement } from '../data/objects/props';
import { orientAgainstWalls, wallRects } from './furniture-rules';

/**
 * The House, Fight mode (master spec 6 and 7.4; rebuilt 02/12/2026 after the owner's floor-plan picture of a single-storey flat, and renamed
 * from "House of Nightmare" by the owner): a roomy flat seen as a dolls' house. The outer walls are one low white rim; the inner walls are
 * full-height plaster (2.5 m) that always stand above their solid wooden doors (2.05 m, with a header trim and plaster over each frame).
 * The plan follows the picture: two bedrooms and a dressing room along the north, an en-suite bathroom, a big open living room in the
 * middle, a kitchen and dining area down the east side, a second bathroom, a master bedroom, a laundry, a foyer and a balcony.
 * Walkways are at least 1.6 m wide and every piece of furniture stands clear of walls and of other furniture. The furniture is drawn with
 * the house's own art (and the office's plants); it is real, breakable props. Hide and Seek keeps its own house and its own data.
 *
 *   ┌──── west bed ────┬──── bedroom ────┬─── bath ───┬─ dressing ─┐
 *   │ bed, closets     │ bed, chest      │ tub, wc    │ closets    │
 *   ├──────door────────┴──────door───────┴────door────┴───door─────┤
 *   │ balcony ┊       living room         ┊    dining / kitchen     │
 *   │ chairs  ┊ sofa, rug, armchairs      ┊ table, counters, island │
 *   ├──door───┴───────┬──door──┬──door────┤                         │
 *   │ master bedroom  │ bath   │  foyer   ├──door── laundry ────────┤
 *   └─────────────────┴────────┴──────────┴─────────────────────────┘
 */
const W = 28;
const H = 22;
/** Inner walls: full plaster height; the doors rise to the same height (owner, 17/12/2026). */
const WALL_H = 2.5;
const T = 0.2;
// A bright luxury penthouse palette (owner, 10/12/2026): warm whites, cream, beige, light grey, natural wood and pale marble.
const WHITE = 0xf8f3ea;
const CARPET = 0xece1cb;
const BEDROOM = 0xe9dcc6;
const TILE = 0xf0ede6;
const WOOD = 0xdcbd8c;
const CREAM = 0xf1ead9;
const OAK_DARK = 0xcfc2ab;
const STONE = 0xb5b8b4;

let n = 0;
/** One piece of furniture: its physical kind, the house art it is drawn with, its colour, where it stands and which way it faces. */
function piece(
  kind: PropKindId,
  art: string,
  colour: number,
  x: number,
  y: number,
  extra: Partial<PropPlacement> = {},
): PropPlacement {
  return { kind, x, y, house: { kind: art, colour, id: `${art}-${++n}` }, ...extra };
}
const plant = (x: number, y: number): PropPlacement => ({ kind: 'plant', x, y });

type Gap = readonly [number, number];
/** A wall along x at height y from x0 to x1, with door gaps left open. */
function wallH(y: number, x0: number, x1: number, gaps: readonly Gap[] = []): WallRect[] {
  const out: WallRect[] = [];
  let x = x0;
  for (const [a, b] of [...gaps].sort((p, q) => p[0] - q[0])) {
    if (a > x) out.push({ x0: x, y0: y - T / 2, x1: a, y1: y + T / 2, heightM: WALL_H, colour: WHITE });
    x = b;
  }
  if (x1 > x) out.push({ x0: x, y0: y - T / 2, x1, y1: y + T / 2, heightM: WALL_H, colour: WHITE });
  return out;
}
/** A wall along y at x from y0 to y1, with door gaps left open. */
function wallV(x: number, y0: number, y1: number, gaps: readonly Gap[] = []): WallRect[] {
  const out: WallRect[] = [];
  let y = y0;
  for (const [a, b] of [...gaps].sort((p, q) => p[0] - q[0])) {
    if (a > y) out.push({ x0: x - T / 2, y0: y, x1: x + T / 2, y1: a, heightM: WALL_H, colour: WHITE });
    y = b;
  }
  if (y1 > y) out.push({ x0: x - T / 2, y0: y, x1: x + T / 2, y1, heightM: WALL_H, colour: WHITE });
  return out;
}
/** A solid wooden door filling one of those gaps. */
const doorH = (id: string, y: number, [a, b]: Gap): DoorSpec => ({
  id,
  ...segmentBox(a, y, b, y, T),
  breakStrength: 700,
  wooden: true,
  light: true,
  plain: true, // no mats or arrows on the floor: a clean doorway
  wallHeightM: WALL_H,
  wallColour: WHITE,
});

// Door gaps (1.2 m wide).
const G_BED_A: Gap = [12.6, 13.8];
const G_BATH_A: Gap = [20.4, 21.6];
const G_BED_W: Gap = [6.0, 7.2];
const G_MASTER: Gap = [7.0, 8.2];

// Fewer rooms, fewer doors (owner, 02/12/2026): the bathroom and dressing room are one en-suite, the balcony, the south middle (the old second bathroom and
// foyer) and the laundry are open to the living room and kitchen, so only four rooms keep a door: two bedrooms, the master bedroom and the en-suite.
/** The master bedroom's east wall: its plants stand outside it, on the living room's wooden floor. */
const MASTER_E = 9.6;

const WALL_PIECES: WallRect[] = [
  // The north row: the west bedroom, the bedroom and the en-suite (bathroom and dressing room together).
  ...wallV(9, 0, 8),
  ...wallV(18, 0, 6.5),
  ...wallH(6.5, 9, W, [G_BED_A, G_BATH_A]),
  ...wallH(8, 0, 9, [G_BED_W]),
  // The master bedroom, south-west: the only room in the south.
  ...wallH(15.5, 0, MASTER_E, [G_MASTER]),
  ...wallV(MASTER_E, 15.5, H),
];

/**
 * Walls that meet another wall's centre line are carried half a wall thickness through it, so every corner and T-junction is one solid block (no notch, no
 * free end showing beside the wall it meets). Ends at the outer rim and ends at doorways are left alone.
 */
function joinCorners(walls: readonly WallRect[]): WallRect[] {
  const horizontal = (w: WallRect) => w.x1 - w.x0 >= w.y1 - w.y0;
  const cx = (w: WallRect) => (w.x0 + w.x1) / 2;
  const cy = (w: WallRect) => (w.y0 + w.y1) / 2;
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
  return walls.map((w) => {
    let { x0, y0, x1, y1 } = w;
    for (const o of walls) {
      if (o === w || horizontal(o) === horizontal(w)) continue;
      if (horizontal(w)) {
        // o is a vertical wall: does w end on its centre line, with o's span covering w's centre line?
        if (cy(w) < o.y0 - 1e-6 || cy(w) > o.y1 + 1e-6) continue;
        if (near(w.x0, cx(o))) x0 = cx(o) - T / 2;
        if (near(w.x1, cx(o))) x1 = cx(o) + T / 2;
      } else {
        if (cx(w) < o.x0 - 1e-6 || cx(w) > o.x1 + 1e-6) continue;
        if (near(w.y0, cy(o))) y0 = cy(o) - T / 2;
        if (near(w.y1, cy(o))) y1 = cy(o) + T / 2;
      }
    }
    return { ...w, x0, y0, x1, y1 };
  });
}

const WALLS: WallRect[] = joinCorners(WALL_PIECES);

const DOORS: DoorSpec[] = [
  doorH('door-bedroom', 6.5, G_BED_A),
  doorH('door-bath', 6.5, G_BATH_A),
  doorH('door-west-bedroom', 8, G_BED_W),
  doorH('door-master', 15.5, G_MASTER),
];

/** Everything in this bright home is clean and well kept: no stains, no bald rugs, no aged colours (those belong to the Hide and Seek house). */
const cleanRugs = (props: PropPlacement[]): PropPlacement[] =>
  props.map((p) => (p.house ? { ...p, house: { ...p.house, clean: true } } : p));

const PROPS: PropPlacement[] = [
  // ---- The bedroom (north, middle): bed, nightstands, a chest at its foot, a wardrobe, a reading chair. ----
  piece('house-rug', 'rug', 0xe6dfd2, 13.5, 3.3, { w: 4.4, d: 3.4 }),
  piece('house-storage', 'bed', 0xf3efe6, 13.5, 1.4, { w: 2.2, d: 2.3, h: 0.6, facing: 's' }),
  piece('house-small-table', 'nightstand', 0xb08a5e, 11.9, 0.7, { w: 0.55, d: 0.5 }),
  piece('house-small-table', 'nightstand', 0xb08a5e, 15.1, 0.7, { w: 0.55, d: 0.5 }),
  piece('house-chest', 'chest', 0xcdb28a, 13.5, 3.5, { w: 1.3, d: 0.6 }),
  piece('house-storage', 'wardrobe', 0xe2dccf, 16.8, 0.65, { w: 1.4, d: 0.7, facing: 's' }),
  piece('house-armchair', 'armchair', STONE, 10.9, 4.3, { facing: 'e' }),
  plant(9.7, 5.0),
  // ---- The west bedroom: bed, nightstands, a closet along the west wall, a dresser. ----
  piece('house-rug', 'rug', 0xe0d8c8, 4.6, 3.3, { w: 4.0, d: 3.0 }),
  piece('house-storage', 'bed', 0xf3efe6, 4.6, 1.4, { w: 2.2, d: 2.3, h: 0.6, facing: 's' }),
  piece('house-small-table', 'nightstand', 0xb08a5e, 2.9, 0.7, { w: 0.55, d: 0.5 }),
  piece('house-small-table', 'nightstand', 0xb08a5e, 6.3, 0.7, { w: 0.55, d: 0.5 }),
  piece('house-storage', 'wardrobe', 0xe2dccf, 0.6, 3.5, { w: 1.4, d: 0.7, rotated: true, facing: 'e' }),
  piece('house-storage', 'wardrobe', 0xe2dccf, 0.6, 5.2, { w: 1.4, d: 0.7, rotated: true, facing: 'e' }),
  piece('house-storage', 'cupboard', 0xd8cfbf, 8.0, 3.4, { w: 1.2, d: 0.6, rotated: true, facing: 'w' }),
  plant(8.3, 6.3),
  // ---- The en-suite bathroom (north-east): tub, toilet, vanity. ----
  piece('house-storage', 'bathtub', 0xe8ecef, 21.0, 1.2, { w: 2.2, d: 1.0, h: 0.55, facing: 's' }),
  // The basin's mirror hangs on the wall behind it (the house art draws it on the north side), so basins and toilets stand against north walls.
  piece('house-chair', 'toilet', 0xf0f2f3, 22.8, 0.4, { facing: 's' }),
  piece('house-counter', 'basin', 0xefe6d6, 19.2, 0.4, { w: 1.2, d: 0.6, facing: 's' }),
  plant(22.8, 4.6),
  // ---- The dressing room (north-east corner): wardrobes and a bench. ----
  piece('house-storage', 'wardrobe', 0xe2dccf, 24.6, 0.65, { w: 1.4, d: 0.7, facing: 's' }),
  piece('house-storage', 'wardrobe', 0xe2dccf, 26.4, 0.65, { w: 1.4, d: 0.7, facing: 's' }),
  piece('house-storage', 'wardrobe', 0xe2dccf, 27.3, 3.3, { w: 1.4, d: 0.7, rotated: true, facing: 'w' }),
  piece('house-chest', 'chest', 0xb39266, 25.4, 3.6, { w: 1.2, d: 0.6 }),
  // ---- The living room (middle): a sofa and low table on a rug, two armchairs, a lamp and plants, with the floor in front left open. ----
  piece('house-rug', 'rug', 0xe3d9c6, 14.2, 10.9, { w: 5.0, d: 3.2 }),
  piece('house-sofa', 'sofa', CREAM, 14.2, 9.4, { facing: 's' }),
  piece('house-small-table', 'coffee-table', 0xe8e3d9, 14.2, 11.3, { w: 1.3, d: 0.8 }),
  piece('house-armchair', 'armchair', STONE, 10.9, 11.0, { facing: 'e' }),
  piece('house-armchair', 'armchair', OAK_DARK, 17.5, 11.0, { facing: 'w' }),
  piece('house-lamp', 'floor-lamp', 0xe2cf9a, 11.0, 8.9),
  plant(5.2, 13.6),
  plant(19.4, 8.0),
  // ---- The kitchen and dining area (east): a table with four chairs, a counter run along the east wall, an island with stools. ----
  piece('house-table', 'dining-table', 0xece7de, 23.2, 9.6, { w: 1.6, d: 1.6 }),
  piece('house-chair', 'chair', 0xefe6d6, 21.9, 9.6, { facing: 'e' }),
  piece('house-chair', 'chair', 0xefe6d6, 24.5, 9.6, { facing: 'w' }),
  piece('house-chair', 'chair', 0xefe6d6, 23.2, 8.1, { facing: 's' }),
  piece('house-chair', 'chair', 0xefe6d6, 23.2, 11.1, { facing: 'n' }),
  piece('house-storage', 'fridge', 0xd6d9dc, 27.4, 9.4, { w: 0.9, d: 0.8, rotated: true, facing: 'w' }),
  piece('house-counter', 'counter', 0xefe6d6, 27.4, 11.0, { rotated: true, facing: 'w' }),
  piece('house-counter', 'sink', 0xefe6d6, 27.4, 12.2, { rotated: true, facing: 'w' }),
  piece('house-counter', 'stove', 0x9a9a98, 27.4, 13.4, { rotated: true, facing: 'w' }),
  piece('house-counter', 'counter', 0xefe6d6, 27.4, 14.6, { rotated: true, facing: 'w' }),
  piece('house-counter', 'counter', 0xefe6d6, 27.4, 15.8, { rotated: true, facing: 'w' }),
  piece('house-counter', 'counter', 0xd8d3c8, 24.5, 14.2, { w: 1.2, d: 0.8, facing: 's' }),
  piece('house-counter', 'counter', 0xd8d3c8, 25.7, 14.2, { w: 1.2, d: 0.8, facing: 's' }),
  piece('house-chair', 'chair', 0xb08a5e, 24.2, 15.3, { facing: 'n' }),
  piece('house-chair', 'chair', 0xb08a5e, 25.0, 15.3, { facing: 'n' }),
  piece('house-chair', 'chair', 0xb08a5e, 25.8, 15.3, { facing: 'n' }),
  plant(20.6, 16.8),
  // ---- The balcony (west): two loungers, a small table and plants. ----
  piece('house-chest', 'bench', 0xd9d6cf, 1.4, 10.4, { w: 1.5, d: 0.6 }),
  piece('house-chest', 'bench', 0xd9d6cf, 1.4, 13.5, { w: 1.5, d: 0.6 }),
  piece('house-small-table', 'garden-table', 0xd5d3cc, 2.2, 12.0, { w: 0.7, d: 0.7 }),
  plant(0.6, 12.0),
  plant(3.9, 10.2),
  plant(3.9, 13.8),
  // ---- The master bedroom (south-west): a big bed, nightstands, a chest, closets, a rug. ----
  piece('house-rug', 'rug', 0xe6dfd2, 5.5, 19.6, { w: 4.6, d: 3.4 }),
  piece('house-storage', 'bed', 0xf3efe6, 5.5, 20.7, { w: 2.4, d: 2.5, h: 0.6, facing: 'n' }),
  piece('house-small-table', 'nightstand', 0xb08a5e, 3.7, 21.5, { w: 0.55, d: 0.5 }),
  piece('house-small-table', 'nightstand', 0xb08a5e, 7.3, 21.5, { w: 0.55, d: 0.5 }),
  piece('house-chest', 'chest', 0xb39266, 5.5, 18.2, { w: 1.3, d: 0.6, facing: 'n' }),
  piece('house-storage', 'wardrobe', 0xe2dccf, 0.6, 17.8, { w: 1.4, d: 0.7, rotated: true, facing: 'e' }),
  piece('house-storage', 'wardrobe', 0xe2dccf, 0.6, 19.6, { w: 1.4, d: 0.7, rotated: true, facing: 'e' }),
  plant(10.2, 21.3),
  plant(10.2, 16.3),
  // ---- The south middle (the old second bathroom, now open to the living room): a rug and a console. ----
  piece('house-rug', 'rug', 0xe3d9c6, 14.0, 19.4, { w: 4.2, d: 2.8 }),
  piece('house-counter', 'counter', 0xefe6d6, 14.0, 21.5, { w: 1.6, d: 0.7, facing: 'n' }),
  // ---- The foyer (south, open to the living room). ----
  piece('house-chest', 'bench', 0xb39266, 18.5, 21.3, { w: 1.3, d: 0.6 }),
  plant(19.3, 19.6),
  plant(17.7, 16.4),
  // ---- The laundry (south-east): a washer and dryer, a counter and a shelf. ----
  piece('house-storage', 'cupboard', 0xd6d9dc, 21.3, 21.4, { w: 0.9, d: 0.8, facing: 'n' }),
  piece('house-storage', 'cupboard', 0xd6d9dc, 22.4, 21.4, { w: 0.9, d: 0.8, facing: 'n' }),
  piece('house-counter', 'counter', 0xefe6d6, 27.0, 21.4, { facing: 'n' }),
  piece('house-storage', 'shelf', 0xd8cfbf, 25.0, 21.6, { w: 1.4, d: 0.5, facing: 'n' }),
  piece('house-chest', 'chest', 0xcdb28a, 27.0, 18.6, { w: 1.0, d: 0.6 }),
];

// One floor per room (owner, 02/12/2026: no mismatched patterns or seams): the living room, the old balcony corner and the south middle are ONE honey-wood
// floor (a single L-shaped zone, so the planks run unbroken), the kitchen, dining area and laundry are one tile floor, the en-suite is one tile floor, and
// each bedroom has its own carpet. Zones never overlap.
const ZONES: FloorZone[] = [
  {
    x0: 0,
    y0: 8,
    x1: 20,
    y1: H,
    polygon: [0, 8, 20, 8, 20, H, MASTER_E, H, MASTER_E, 15.5, 0, 15.5],
    floor: WOOD,
    lines: 0xc7a068,
    lineSpacingM: 0.5,
    planks: true,
  },
  { x0: 0, y0: 0, x1: 9, y1: 8, floor: BEDROOM, lines: null, lineSpacingM: 1 },
  { x0: 9, y0: 0, x1: 18, y1: 6.5, floor: BEDROOM, lines: null, lineSpacingM: 1 },
  { x0: 0, y0: 15.5, x1: MASTER_E, y1: H, floor: BEDROOM, lines: null, lineSpacingM: 1 },
  { x0: 18, y0: 0, x1: W, y1: 6.5, floor: TILE, lines: 0xd8d2c4, lineSpacingM: 0.9 },
  { x0: 20, y0: 6.5, x1: W, y1: H, floor: TILE, lines: 0xd8d2c4, lineSpacingM: 0.9 },
];

export const HOUSE_FIGHT: ArenaLayout = {
  id: 'house',
  name: 'The House',
  // Every fighting arena has the shared background music and room ambience (owner, 02/12/2026), like the Office and the Colosseum.
  ambience: 'office-empty',
  music: 'japanese-boss',
  widthM: W,
  heightM: H,
  wallThicknessM: 0.5,
  // Furniture is turned by rule, never by hand: back to the wall, front into the room (src/arenas/furniture-rules.ts).
  props: orientAgainstWalls(cleanRugs(PROPS), wallRects({ widthM: W, heightM: H, interiorWalls: WALLS })),
  // The open floor in the south half of the living room.
  playerStart: { x: 12.0, y: 13.5 },
  dummyStart: { x: 16.6, y: 13.5 },
  squadStarts: {
    player: { x: 11.8, y: 12.8 },
    ally: { x: 11.8, y: 14.4 },
    foe: { x: 16.8, y: 12.8 },
    foe2: { x: 16.8, y: 14.4 },
  },
  look: {
    background: 0xcfe5f6,
    floor: CARPET,
    floorLines: null,
    floorLineSpacingM: 0.5,
    wall: WHITE,
    wallEdge: 0xffffff,
    cutawayM: 0.85,
    daylight: true,
    light: {
      glow: 0xffd9a0,
      middle: 0.8,
      grain: 'wood',
      pools: [{ at: [0.5, 0.45], reachM: 7, colour: 0xffd08a, power: 0.5 }],
      key: [1.07, 1.045, 0.98],
      fill: [0.98, 0.96, 0.97],
      edge: [0.86, 0.8, 0.84],
    },
  },
  // Floor-to-ceiling glass on the garden side (the north and west walls): the bedrooms, the dressing room and the balcony.
  glass: {
    heightM: WALL_H,
    north: [
      [0.8, 8.2],
      [9.8, 17.2],
      [24.2, 27.2],
    ],
    west: [
      [0.8, 7.2],
      [8.4, 14.0],
      [16.2, 21.2],
    ],
  },
  // Framed pictures and brass wall lights on the living room's walls and the bedrooms' (owner, 10/12/2026), clear of every door and window.
  wallArt: [
    {
      face: 'south',
      at: 6.5,
      u0: 15.4,
      u1: 17.8,
      z0: 1.0,
      z1: 2.05,
      kind: 'canvas',
      palette: [0xefe8da, 0xd2a65f, 0x7f9fb3],
    },
    { face: 'south', at: 6.5, u0: 14.7, u1: 14.7, z0: 1.35, z1: 1.95, kind: 'sconce' },
    { face: 'south', at: 6.5, u0: 18.5, u1: 18.5, z0: 1.35, z1: 1.95, kind: 'sconce' },
    {
      face: 'south',
      at: 6.5,
      u0: 10.0,
      u1: 11.5,
      z0: 1.15,
      z1: 2.0,
      kind: 'canvas',
      palette: [0xe6ddcc, 0xb9c4a8, 0xc58f6e],
    },
    {
      face: 'south',
      at: 6.5,
      u0: 24.0,
      u1: 26.2,
      z0: 1.1,
      z1: 2.05,
      kind: 'canvas',
      palette: [0xf2ece0, 0x9db4c4, 0xcfa56a],
    },
    { face: 'south', at: 6.5, u0: 27.0, u1: 27.0, z0: 1.35, z1: 1.95, kind: 'sconce' },
    {
      face: 'south',
      at: 8,
      u0: 1.6,
      u1: 3.8,
      z0: 1.05,
      z1: 2.0,
      kind: 'canvas',
      palette: [0xece3d3, 0xc7ad82, 0x8da0a8],
    },
    {
      face: 'east',
      at: 9.6,
      u0: 17.6,
      u1: 19.6,
      z0: 1.05,
      z1: 2.0,
      kind: 'canvas',
      palette: [0xeee6d6, 0xd9b27a, 0xa3b7a0],
    },
    {
      face: 'east',
      at: 9,
      u0: 1.5,
      u1: 3.0,
      z0: 1.15,
      z1: 2.0,
      kind: 'canvas',
      palette: [0xf0e9db, 0xb8a98c, 0x92a8b8],
    },
  ],
  greybox: true,
  floorZones: ZONES,
  interiorWalls: WALLS,
  doors: DOORS,
};
