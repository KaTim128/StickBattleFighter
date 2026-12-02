import type { ArenaLayout, DoorSpec, FloorZone, WallRect } from '../data/arenas/arena-layout';
import type { PropKindId, PropPlacement } from '../data/objects/props';

/**
 * House of Nightmare, Fight mode (master spec 6 and 7.4; redesigned 01/12/2026 after the owner's cut-away apartment image): a bright
 * open-plan flat seen as a dolls' house. The outer walls are cut down to one low white rim, the inner walls are low white partitions, the
 * floors are warm wood, and the rooms are the ones in the picture: a living area with an L-shaped sofa, a dining table and a kitchen bar with
 * stools, a glass-walled study, a bedroom, and a second living area with plants along the edge. The furniture is drawn with the house's own
 * art (and the office's plants and glass partitions) and is real, breakable props. Hide and Seek keeps its own dark house and its own data.
 *
 *   ┌──────── living (oak) ────────┬────────── bedroom (red wood) ───┐
 *   │ sofa  rug  armchair          │ bed, nightstands, wardrobe      │
 *   │                              ├──door──        ──arch──────────┤
 *   │              ┌ glass study ┐ │                                  │
 *   ├──────────────┤ desk, lamp  │ │   living 2: sofa, rug, plants    │
 *   │ dining table └─────────────┘ │                                  │
 *   │ kitchen bar, stools          │                                  │
 *   └──────────────────────────────┴──────────────────────────────────┘
 */
const W = 20;
const H = 14;
/** Inner partitions are cut at chest height so the whole flat shows. */
const WALL_H = 1.15;
const WHITE = 0xf6f4f0;
const OAK = 0xd4a870;
const RED_WOOD = 0x9c4f30;
const CREAM = 0xddd5c6;
const GREY = 0x98a1ab;
const TEAL = 0x2f6f73;

let n = 0;
/** One piece of furniture: its physical kind, where it stands, what it looks like (the house's art kind and colour), and which way it faces. */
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
/** A pane of the glass study wall (`rotated`: it runs north to south). */
const glass = (x: number, y: number, rotated = false): PropPlacement => ({ kind: 'glass-partition', x, y, w: 1.7, ...(rotated ? { rotated: true } : {}) });

const PROPS: PropPlacement[] = [
  // ---- Living area, west: an L of two sofas round a rug and a low table, two armchairs, a lamp. ----
  piece('house-rug', 'rug', 0x8a6a52, 3.7, 4.3, { w: 4.6, d: 3.3 }),
  piece('house-sofa', 'sofa', CREAM, 3.7, 1.55, { facing: 's' }),
  piece('house-sofa', 'sofa', CREAM, 1.4, 4.4, { facing: 'e', rotated: true }),
  piece('house-small-table', 'coffee-table', 0x5a4636, 3.9, 4.3, { w: 1.3, d: 0.8 }),
  piece('house-armchair', 'armchair', TEAL, 6.4, 4.3, { facing: 'w' }),
  piece('house-armchair', 'armchair', TEAL, 3.9, 6.9, { facing: 'n' }),
  piece('house-lamp', 'floor-lamp', 0xe2cf9a, 6.9, 1.0),
  plant(0.7, 0.7),
  plant(0.7, 7.6),
  // ---- Dining and the kitchen bar, south-west. ----
  piece('house-table', 'dining-table', 0x6a4a35, 3.8, 11.2, { w: 2.3, d: 1.2 }),
  piece('house-chair', 'chair', GREY, 3.0, 10.3, { facing: 's' }),
  piece('house-chair', 'chair', GREY, 4.6, 10.3, { facing: 's' }),
  piece('house-chair', 'chair', GREY, 3.0, 12.1, { facing: 'n' }),
  piece('house-chair', 'chair', GREY, 4.6, 12.1, { facing: 'n' }),
  piece('house-counter', 'counter', 0xe9e6e0, 7.1, 13.35, { facing: 'n' }),
  piece('house-counter', 'counter', 0xe9e6e0, 8.3, 13.35, { facing: 'n' }),
  piece('house-counter', 'counter', 0xe9e6e0, 9.5, 13.35, { facing: 'n' }),
  piece('house-counter', 'counter', 0x3b4048, 7.8, 11.6, { w: 1.3, d: 0.8, facing: 's' }),
  piece('house-counter', 'counter', 0x3b4048, 9.1, 11.6, { w: 1.3, d: 0.8, facing: 's' }),
  piece('house-chair', 'chair', 0x2a2d33, 7.7, 10.7, { facing: 's' }),
  piece('house-chair', 'chair', 0x2a2d33, 8.5, 10.7, { facing: 's' }),
  piece('house-chair', 'chair', 0x2a2d33, 9.3, 10.7, { facing: 's' }),
  plant(0.7, 13.2),
  // ---- The glass study, centre: panes on three sides, open to the south. ----
  glass(8.85, 6.6),
  glass(10.55, 6.6),
  glass(8.0, 7.55, true),
  glass(8.0, 9.25, true),
  glass(11.4, 7.55, true),
  glass(11.4, 9.25, true),
  piece('house-table', 'desk', 0x9a7550, 10.0, 7.5, { w: 1.5, d: 0.8 }),
  piece('house-chair', 'chair', 0x8d4b3a, 10.0, 8.4, { facing: 'n' }),
  piece('house-lamp', 'floor-lamp', 0xe2cf9a, 8.6, 7.1),
  plant(7.3, 9.4),
  // ---- The bedroom, north-east. ----
  piece('house-rug', 'rug', 0xb9b2a4, 16.5, 2.8, { w: 4.2, d: 3.2 }),
  piece('house-storage', 'bed', 0xd8d4cc, 16.5, 1.3, { w: 2.2, d: 2.3, h: 0.6, facing: 's' }),
  piece('house-small-table', 'nightstand', 0x7c5a3c, 15.05, 1.0, { w: 0.55, d: 0.5 }),
  piece('house-small-table', 'nightstand', 0x7c5a3c, 18.1, 1.0, { w: 0.55, d: 0.5 }),
  // Against the north wall, well clear of the partitions (a tall wardrobe beside a low wall looked like it passed through it).
  piece('house-storage', 'wardrobe', 0xc9c3b8, 13.6, 0.75, { w: 1.8, d: 0.7, facing: 's' }),
  plant(19.4, 0.8),
  // ---- Living area 2, east: a second L-shaped sofa round a rug, an armchair, and a planter strip along the edge. ----
  piece('house-rug', 'rug', 0x7a8a8c, 16.2, 10.4, { w: 4.4, d: 3.2 }),
  piece('house-sofa', 'sofa', CREAM, 16.0, 13.0, { facing: 'n' }),
  piece('house-sofa', 'sofa', CREAM, 19.3, 10.4, { facing: 'w', rotated: true }),
  piece('house-small-table', 'coffee-table', 0x4a3a2e, 16.2, 10.6, { w: 1.2, d: 0.8 }),
  piece('house-armchair', 'armchair', GREY, 13.3, 10.6, { facing: 'e' }),
  plant(19.4, 6.7),
  plant(19.4, 7.7),
  plant(19.4, 13.3),
  plant(12.7, 13.3),
];

/** The inner partitions: the bedroom's two walls, in the same low white. */
const WALLS: WallRect[] = [
  // Bedroom west wall, with the door gap at y 2.1 to 3.3.
  { x0: 11.9, y0: 0, x1: 12.1, y1: 2.1, heightM: WALL_H, colour: WHITE },
  { x0: 11.9, y0: 3.3, x1: 12.1, y1: 5.7, heightM: WALL_H, colour: WHITE },
  // Bedroom south wall, with an open archway at x 15.6 to 17.0.
  { x0: 12.1, y0: 5.5, x1: 15.6, y1: 5.7, heightM: WALL_H, colour: WHITE },
  { x0: 17.0, y0: 5.5, x1: 20, y1: 5.7, heightM: WALL_H, colour: WHITE },
];

const DOORS: DoorSpec[] = [{ id: 'bedroom-door', x0: 11.9, y0: 2.1, x1: 12.1, y1: 3.3, breakStrength: 600 }];

const ZONES: FloorZone[] = [
  { x0: 0, y0: 0, x1: 11.9, y1: H, floor: OAK, lines: 0xb98e57, lineSpacingM: 0.5, planks: true },
  { x0: 11.9, y0: 0, x1: W, y1: H, floor: RED_WOOD, lines: 0x82402a, lineSpacingM: 0.5, planks: true },
  // The study floor is the pale wood of the picture's glass room.
  { x0: 8.0, y0: 6.6, x1: 11.4, y1: 10.2, floor: 0xe6c796, lines: 0xc9a672, lineSpacingM: 0.4, planks: true },
  // The kitchen is tiled.
  { x0: 6.3, y0: 10.2, x1: 11.9, y1: H, floor: 0xd9dcde, lines: 0xbfc3c6, lineSpacingM: 0.9 },
];

export const HOUSE_FIGHT: ArenaLayout = {
  id: 'house',
  name: 'House of Nightmare',
  widthM: W,
  heightM: H,
  wallThicknessM: 0.5,
  props: PROPS,
  playerStart: { x: 13.8, y: 8.0 },
  dummyStart: { x: 17.6, y: 8.0 },
  // 2 vs 2: the open middle of the east living area, a pair a side.
  squadStarts: { player: { x: 13.4, y: 7.4 }, ally: { x: 13.4, y: 8.9 }, foe: { x: 17.6, y: 7.4 }, foe2: { x: 17.6, y: 8.9 } },
  look: {
    background: 0xdde2e8,
    floor: OAK,
    floorLines: null,
    floorLineSpacingM: 0.5,
    wall: WHITE,
    wallEdge: 0xffffff,
    cutawayM: 0.85,
  },
  greybox: true,
  floorZones: ZONES,
  interiorWalls: WALLS,
  doors: DOORS,
};
