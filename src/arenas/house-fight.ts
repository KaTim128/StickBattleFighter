import { segmentBox } from '../core/oriented-rect';
import type { ArenaLayout, DoorSpec, WallRect } from '../data/arenas/arena-layout';
import type { HomeArt, PropKindId, PropPlacement } from '../data/objects/props';

/**
 * THE HOUSE (rebuilt from an empty floor 26/12/2026, owner: "completely wipe out and recreate the entire House Arena … a high quality, modern residential
 * house environment"): an open-plan modern home. A row of private rooms runs along the north beside an open kitchen; everything south of it is one living
 * floor with a wide clear middle to fight on. The outer walls, windows, floors and garden are `src/rendering/home-view.ts`, the furniture
 * `src/rendering/home-furniture.ts`; both are only pictures. What a piece weighs, how it breaks and whether it can be thrown stays its physical kind's. Hide
 * and Seek keeps its own house and its own data. Size, starts and door rules are those of the house before it.
 *
 *   ┌─ bedroom ──┬─ bath ─┬─ study ──┬───── kitchen ─────┐
 *   │ bed        │ tub    │ desk     │ fitted run        │
 *   │ wardrobes door basin │ books    │ island, stools    │
 *   ├─────door───┴─door───┴────door──┘                   │
 *   │ books        fireplace                             │
 *   │ sofa, chairs                      round table      │
 *   │              (open floor)                          │
 *   │ piano                                 garden seat  │
 *   └──────────────── entrance ──────────────────────────┘
 */
const W = 28;
const H = 22;
/** Inner walls: full height; the doors rise to the same height (owner, 17/12/2026). */
const WALL_H = 2.5;
const T = 0.2;
const PLASTER = 0xf1e9dc;

/** One piece: its physical kind, what it is drawn as, where it stands, its size (across × deep, before turning) and which way its front looks. */
function piece(
  kind: PropKindId,
  home: HomeArt,
  x: number,
  y: number,
  [w, d, h]: readonly [number, number, number?],
  facing: NonNullable<PropPlacement['facing']> = 's',
): PropPlacement {
  const turned = facing === 'e' || facing === 'w';
  return { kind, home, x, y, w, d, facing, ...(h === undefined ? {} : { h }), ...(turned ? { rotated: true } : {}) };
}
const plant = (home: HomeArt, x: number, y: number, size = 0.6): PropPlacement =>
  piece('plant', home, x, y, [size, size]);
const rug = (home: HomeArt, x: number, y: number, w: number, d: number): PropPlacement =>
  piece('house-rug', home, x, y, [w, d]);

type Gap = readonly [number, number];
/** A wall along x at height y from x0 to x1, with door gaps left open. */
function wallH(y: number, x0: number, x1: number, gaps: readonly Gap[] = []): WallRect[] {
  const out: WallRect[] = [];
  let x = x0;
  for (const [a, b] of [...gaps].sort((p, q) => p[0] - q[0])) {
    if (a > x) out.push({ x0: x, y0: y - T / 2, x1: a, y1: y + T / 2, heightM: WALL_H, colour: PLASTER });
    x = b;
  }
  if (x1 > x) out.push({ x0: x, y0: y - T / 2, x1, y1: y + T / 2, heightM: WALL_H, colour: PLASTER });
  return out;
}
/** A wall along y at x from y0 to y1, with door gaps left open. */
function wallV(x: number, y0: number, y1: number, gaps: readonly Gap[] = []): WallRect[] {
  const out: WallRect[] = [];
  let y = y0;
  for (const [a, b] of [...gaps].sort((p, q) => p[0] - q[0])) {
    if (a > y) out.push({ x0: x - T / 2, y0: y, x1: x + T / 2, y1: a, heightM: WALL_H, colour: PLASTER });
    y = b;
  }
  if (y1 > y) out.push({ x0: x - T / 2, y0: y, x1: x + T / 2, y1, heightM: WALL_H, colour: PLASTER });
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
  wallColour: PLASTER,
});

/** The same door in a wall that runs north to south. */
const doorV = (id: string, x: number, [a, b]: Gap): DoorSpec => ({
  ...doorH(id, 0, [a, b]),
  ...segmentBox(x, a, x, b, T),
});

/** The south wall of the private rooms, and the walls between them. */
const SOUTH = 6.4;
const BED_E = 8.4;
const BATH_E = 12.4;
const STUDY_E = 18;

// Door gaps (1.2 m wide).
const G_MASTER: Gap = [5.8, 7];
const G_BATH: Gap = [9.6, 10.8];
const G_STUDY: Gap = [16.2, 17.4];
const G_EN_SUITE: Gap = [3.4, 4.6];

const WALL_PIECES: WallRect[] = [
  ...wallH(SOUTH, 0, STUDY_E, [G_MASTER, G_BATH, G_STUDY]),
  ...wallV(BED_E, 0, SOUTH, [G_EN_SUITE]),
  ...wallV(BATH_E, 0, SOUTH),
  ...wallV(STUDY_E, 0, SOUTH),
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
  doorH('door-master', SOUTH, G_MASTER),
  doorH('door-bath', SOUTH, G_BATH),
  doorH('door-study', SOUTH, G_STUDY),
  doorV('door-en-suite', BED_E, G_EN_SUITE),
];

/** The fitted kitchen along the north wall, west to east. */
const RUN: readonly HomeArt[] = ['counter-coffee', 'sink', 'hob', 'counter', 'counter-plain', 'counter-plain'];
const UNIT = 1.18;

const PROPS: PropPlacement[] = [
  // ---- The main bedroom: the bed's head against the slatted west wall, wardrobes on the north, a chair in the window. ----
  rug('rug-bed', 3.9, 3.5, 4.4, 3.7),
  piece('house-storage', 'bed', 1.22, 3.5, [2.2, 2.4, 0.6], 'e'),
  piece('house-small-table', 'nightstand', 0.35, 1.95, [0.5, 0.5, 0.5], 'e'),
  piece('house-small-table', 'nightstand', 0.35, 5.05, [0.5, 0.5, 0.5], 'e'),
  piece('house-chest', 'bench', 2.75, 3.5, [1.4, 0.5, 0.46], 'e'),
  piece('house-storage', 'wardrobe', 1, 0.34, [1.4, 0.66, 2.2]),
  piece('house-storage', 'wardrobe', 2.42, 0.34, [1.4, 0.66, 2.2]),
  piece('house-armchair', 'tub-chair', 6.9, 1.4, [0.95, 0.95, 0.8]),
  piece('house-lamp', 'arc-lamp', 7.85, 0.4, [0.5, 0.5]),
  plant('monstera', 7.8, 2.3),
  plant('fig', 0.4, 5.85),
  // ---- The en-suite. ----
  piece('house-storage', 'bath', 10.2, 0.75, [1.9, 0.95, 0.58]),
  piece('house-counter', 'vanity', 8.9, 2.2, [1.4, 0.55, 0.85], 'e'),
  piece('house-chair', 'toilet', 11.85, 0.42, [0.5, 0.66, 0.8]),
  piece('house-small-table', 'pouf', 11.75, 4.5, [0.5, 0.5, 0.42]),
  plant('snake-plant', 8.95, 5.85),
  // ---- The study: a desk in the window, books along the west wall and a chair to read in. ----
  rug('rug-hall', 15.4, 3.8, 3.4, 2.3),
  piece('house-storage', 'bookcase', 12.84, 1.2, [1.3, 0.42, 2.1], 'e'),
  piece('house-storage', 'bookcase', 12.84, 2.52, [1.3, 0.42, 2.1], 'e'),
  piece('house-chest', 'desk', 15.4, 0.5, [1.6, 0.75, 0.75]),
  piece('house-chair', 'office-chair', 15.4, 1.4, [0.55, 0.55, 0.9], 'n'),
  piece('house-armchair', 'tub-chair', 13.35, 5.3, [0.95, 0.95, 0.8], 'e'),
  piece('house-small-table', 'side-table', 13.05, 4.35, [0.45, 0.45, 0.5]),
  plant('monstera', 17.45, 0.45),
  plant('fig', 17.45, 4.1),
  // ---- The kitchen: cold store and ovens, the fitted run, and a stone island with three stools. ----
  piece('house-storage', 'fridge', 18.78, 0.37, [0.95, 0.72, 2.1]),
  piece('house-storage', 'oven-tower', 19.77, 0.35, [0.95, 0.68, 2.1]),
  ...RUN.map((art, i) => piece('house-counter', art, 20.35 + UNIT * (i + 0.5), 0.34, [UNIT, 0.66, 0.92])),
  plant('snake-plant', 27.71, 0.32, 0.5),
  ...(['island', 'island-sink', 'island-bowl'] as const).map((art, i) =>
    piece('house-counter', art, 21.8 + 1.2 * i, 3.6, [1.2, 1.1, 0.94]),
  ),
  ...[21.85, 23, 24.15].map((x) => piece('house-chair', 'bar-stool', x, 4.55, [0.46, 0.46, 0.76], 'n')),
  // ---- The dining table under the kitchen's light. ----
  rug('rug-dining', 23.6, 11, 4.2, 4.2),
  piece('house-table', 'dining-table', 23.6, 11, [1.7, 1.7, 0.76]),
  piece('house-chair', 'dining-chair', 23.6, 9.72, [0.52, 0.52, 0.5], 's'),
  piece('house-chair', 'dining-chair', 22.32, 11, [0.52, 0.52, 0.5], 'e'),
  piece('house-chair', 'dining-chair', 24.88, 11, [0.52, 0.52, 0.5], 'w'),
  piece('house-chair', 'dining-chair', 23.6, 12.28, [0.52, 0.52, 0.5], 'n'),
  plant('fig', 27.5, 8.4),
  piece('house-chest', 'console', 27.7, 11, [1.7, 0.48, 0.72], 'w'),
  plant('monstera', 27.5, 13.4),
  // ---- The living room: a deep sofa under the west windows, two chairs, a stone table and a wall of books. ----
  rug('rug-living', 3.3, 11.2, 4.8, 4.2),
  piece('house-sofa', 'sofa-right', 0.65, 10.2, [1.1, 1.1, 0.8], 'e'),
  piece('house-sofa', 'sofa', 0.65, 11.31, [1.1, 1.1, 0.8], 'e'),
  piece('house-sofa', 'sofa-left', 0.65, 12.42, [1.1, 1.1, 0.8], 'e'),
  piece('house-chest', 'ottoman', 1.78, 10.2, [1.1, 1.1, 0.46], 'e'),
  piece('house-table', 'coffee-table', 3, 12, [1.1, 1.1, 0.4]),
  piece('house-armchair', 'tub-chair', 3.6, 8.9, [0.98, 0.98, 0.8]),
  piece('house-armchair', 'tub-chair', 5.4, 11.7, [0.98, 0.98, 0.8], 'w'),
  piece('house-lamp', 'arc-lamp', 0.4, 13.45, [0.5, 0.5]),
  piece('house-storage', 'bookcase', 1.3, 6.84, [1.3, 0.42, 2.1]),
  piece('house-storage', 'bookcase', 2.62, 6.84, [1.3, 0.42, 2.1]),
  plant('fig', 0.4, 8.2),
  piece('house-small-table', 'floor-vase', 8.6, 6.95, [0.45, 0.45, 0.62]),
  // ---- The piano corner. ----
  rug('rug-hall', 2.7, 18.8, 3.8, 4.2),
  piece('house-table', 'piano', 2.6, 18.2, [1.55, 1.9, 0.98]),
  piece('house-chest', 'piano-stool', 2.6, 19.62, [0.72, 0.42, 0.5]),
  plant('olive', 0.6, 15.6, 0.66),
  plant('monstera', 0.45, 21.4),
  plant('fig', 5.3, 21.5),
  // ---- The entrance. ----
  rug('rug-hall', 13.9, 20.2, 3.8, 1.9),
  piece('house-chest', 'console', 13.9, 21.7, [1.7, 0.48, 0.72], 'n'),
  plant('snake-plant', 12.5, 21.65),
  plant('snake-plant', 15.3, 21.65),
  // ---- The garden seat, south-east: an olive tree, two chairs and a lamp. ----
  rug('rug-bed', 24.8, 18.8, 4, 3.2),
  plant('olive', 27.2, 20.9, 0.8),
  piece('house-armchair', 'tub-chair', 23.6, 18.2, [0.98, 0.98, 0.8], 'e'),
  piece('house-armchair', 'tub-chair', 26.3, 18.2, [0.98, 0.98, 0.8], 'w'),
  piece('house-small-table', 'side-table', 24.95, 17.7, [0.5, 0.5, 0.5]),
  piece('house-small-table', 'pouf', 24.95, 19.7, [0.6, 0.6, 0.42]),
  piece('house-lamp', 'arc-lamp', 27.4, 17, [0.5, 0.5]),
  plant('monstera', 20.8, 21.4),
];

type Fitted = NonNullable<ArenaLayout['wallArt']>[number];
/** Something built into an inner wall's visible side. */
const fitted = (
  finish: string,
  face: Fitted['face'],
  at: number,
  [u0, u1]: Gap,
  z: readonly [number, number],
): Fitted => ({ kind: 'fitted', finish, face, at, u0, u1, z0: z[0], z1: z[1] });
const light = (face: Fitted['face'], at: number, u: number): Fitted => fitted('sconce', face, at, [u, u], [1.4, 1.8]);

export const HOUSE_FIGHT: ArenaLayout = {
  id: 'house',
  name: 'The House',
  // Every fighting arena has the shared background music and room ambience (owner, 02/12/2026), like the Office and the Colosseum.
  ambience: 'office-empty',
  music: 'japanese-boss',
  widthM: W,
  heightM: H,
  wallThicknessM: 0.5,
  props: PROPS,
  // The open floor in the middle of the living space.
  playerStart: { x: 12.0, y: 13.5 },
  dummyStart: { x: 16.6, y: 13.5 },
  squadStarts: {
    player: { x: 11.8, y: 12.8 },
    ally: { x: 11.8, y: 14.4 },
    foe: { x: 16.8, y: 12.8 },
    foe2: { x: 16.8, y: 14.4 },
  },
  look: {
    background: 0x6f9350,
    floor: 0xb68b5e,
    floorLines: null,
    floorLineSpacingM: 0.5,
    wall: PLASTER,
    wallEdge: 0xffffff,
    cutawayM: 0.85,
    modernHome: true,
    light: {
      glow: 0xffd9a0,
      middle: 0.8,
      grain: 'wood',
      pools: [
        { at: [0.48, 0.42], reachM: 6, colour: 0xffb45e, power: 0.5 },
        { at: [0.84, 0.3], reachM: 5, colour: 0xffd9a0, power: 0.4 },
      ],
      key: [1.07, 1.045, 0.98],
      fill: [0.98, 0.96, 0.97],
      edge: [0.86, 0.8, 0.84],
    },
  },
  wallArt: [
    // The living side of the long wall: art over the reading corner, lights by every door, and the fire between the bath and the study.
    fitted('dunes', 'south', SOUTH, [3.75, 5.35], [1.05, 2.05]),
    light('south', SOUTH, 7.4),
    light('south', SOUTH, 9.25),
    fitted('fireplace', 'south', SOUTH, [10.95, 16.05], [0.02, 2.48]),
    light('south', SOUTH, 17.7),
    // The en-suite's mirror over the basins, the study's shelves, and the kitchen's end wall.
    fitted('mirror', 'east', BED_E, [1.65, 2.75], [1.1, 1.95]),
    fitted('shelves', 'east', BATH_E, [3.5, 6], [1.25, 2]),
    fitted('garden', 'east', STUDY_E, [2, 3.5], [1.05, 2]),
    light('east', STUDY_E, 1.45),
    light('east', STUDY_E, 4.05),
  ],
  greybox: false,
  interiorWalls: WALLS,
  doors: DOORS,
};
