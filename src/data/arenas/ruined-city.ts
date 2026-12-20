import type { PropPlacement } from '../objects/props';
import type { ArenaLayout, FloorZone, WallRect } from './arena-layout';

/**
 * THE RUINED CITY (owner, 20/12/2026): the Zombie Survival arena. A large, open, daytime street of an abandoned city slowly taken back by nature: a wide
 * avenue crossed by two side streets, tall ruined buildings along the back (north and west) with low collapsed shells to the south and east, wrecked and
 * overturned cars, road blocks, rubble, broken street lights, trees, bushes and weeds growing through the cracked road. In the north-east a broken office
 * building has lost its upper floor: its slab is an elevated deck (1.4 m) reached by two rubble stairs, with a broken railing along its edge.
 * `src/rendering/ruined-city-view.ts` draws the buildings, sky and weathering; everything that blocks is a prop or a wall here.
 */
export const RUINED_CITY_WIDTH_M = 96;
export const RUINED_CITY_HEIGHT_M = 60;

/** The avenue (east-west) and the side streets (north-south): the open ground between the city blocks. */
export const AVENUE = { y0: 22, y1: 38 } as const;
export const CROSS_STREET = { x0: 40, x1: 58 } as const;
export const WEST_STREET = { x0: 12, x1: 24 } as const;

/** Height of the broken office's slab above the street, metres: four rubble steps of 0.35 m (a heavy fighter's step is 0.4 m). */
export const DECK_HEIGHT_M = 1.4;
export const DECK_STEP_M = 0.35;
export const DECK = { x0: 68, y0: 6, x1: 92, y1: 18 } as const;

const CONCRETE = 0x9a968c;
const RUBBLE_TINT = 0x8f8b81;
const SLAB_TINT = 0xa5a094;

/** A step of the rubble stair: a slab of `level` × 0.35 m. */
const step = (x0: number, y0: number, x1: number, y1: number, level: number): PropPlacement => ({
  kind: 'platform',
  x: (x0 + x1) / 2,
  y: (y0 + y1) / 2,
  w: x1 - x0,
  d: y1 - y0,
  h: level * DECK_STEP_M,
  tint: level === 4 ? SLAB_TINT : RUBBLE_TINT,
});

/** A slab of the broken floor. */
const slab = (x0: number, y0: number, x1: number, y1: number, h: number): PropPlacement => ({
  kind: 'platform',
  x: (x0 + x1) / 2,
  y: (y0 + y1) / 2,
  w: x1 - x0,
  d: y1 - y0,
  h,
  tint: SLAB_TINT,
});

const PROPS: readonly PropPlacement[] = [
  // ---- The broken office's slab: the deck (one piece is lower where the floor collapsed) and its two rubble stairs.
  slab(68, 6, 80, 18, DECK_HEIGHT_M),
  slab(80, 6, 92, 14, DECK_HEIGHT_M),
  slab(80, 14, 87, 18, DECK_HEIGHT_M - DECK_STEP_M),
  // West stair (up the screen's left): 0.35, 0.7, 1.05 then the slab.
  step(65, 10.5, 66, 14.5, 1),
  step(66, 10.5, 67, 14.5, 2),
  step(67, 10.5, 68, 14.5, 3),
  // North-west stair against the back wall.
  step(62.5, 6, 64.5, 8.5, 1),
  step(64.5, 6, 66.5, 8.5, 2),
  step(66.5, 6, 68, 8.5, 3),
  // Broken railing along the deck's south edge, with gaps where it fell, and a few along the open side.
  { kind: 'railing', x: 70.4, y: 18.1, elevationM: DECK_HEIGHT_M },
  { kind: 'railing', x: 74.4, y: 18.1, elevationM: DECK_HEIGHT_M },
  { kind: 'railing', x: 78.6, y: 18.1, elevationM: DECK_HEIGHT_M },
  { kind: 'railing', x: 90.9, y: 14.1, elevationM: DECK_HEIGHT_M },
  // Rubble and wreckage round the building's foot.
  { kind: 'rubble-pile', x: 76, y: 20.4 },
  { kind: 'rubble-pile', x: 88.5, y: 19.6, rotated: true },
  { kind: 'overturned-car', x: 62, y: 18.5, rotated: true },
  { kind: 'pillar', x: 94.2, y: 8 },
  { kind: 'column-stub', x: 82.5, y: 11 },
  { kind: 'bin', x: 84.5, y: 16.4 },
  { kind: 'crate', x: 71, y: 8.5 },
  { kind: 'barrel', x: 72.2, y: 8.2 },

  // ---- North pavement, west street and the plaza before the deck: trees, bushes and light poles.
  { kind: 'tree', x: 30, y: 20.5 },
  { kind: 'tree', x: 5.5, y: 20.6 },
  { kind: 'dead-tree', x: 36, y: 21 },
  { kind: 'dead-tree', x: 44.5, y: 4.5 },
  { kind: 'tree', x: 54, y: 5 },
  { kind: 'tree', x: 20.5, y: 3.5 },
  { kind: 'bush', x: 25.2, y: 20.8 },
  { kind: 'bush', x: 11.4, y: 21 },
  { kind: 'bush', x: 41.2, y: 20.2 },
  { kind: 'bush', x: 57, y: 12 },
  { kind: 'bush', x: 15, y: 9 },
  { kind: 'bush', x: 61, y: 21 },
  { kind: 'street-lamp', x: 26, y: 20.6 },
  { kind: 'street-lamp', x: 60, y: 21.2 },
  { kind: 'street-lamp', x: 10.8, y: 20.6 },
  { kind: 'sign-stand', x: 38.5, y: 20.6 },
  { kind: 'bin', x: 24.8, y: 18 },
  { kind: 'crate', x: 47, y: 12 },
  { kind: 'crate', x: 48.1, y: 12.5 },
  { kind: 'barrel', x: 50.5, y: 14 },
  { kind: 'rubble', x: 52, y: 8 },

  // ---- The avenue: wrecks and road blocks leave the middle open and give cover along the edges.
  { kind: 'parked-car', x: 20, y: 24.6, rotated: true, tint: 0x8a8576 },
  { kind: 'parked-car', x: 31, y: 36.6, rotated: true, tint: 0x7a5a48 },
  { kind: 'overturned-car', x: 66, y: 36, rotated: true },
  { kind: 'parked-car', x: 78, y: 24.6, rotated: true, tint: 0x5f6b55 },
  { kind: 'road-barrier', x: 33, y: 26.5 },
  { kind: 'road-barrier', x: 35, y: 26.5 },
  { kind: 'road-barrier', x: 62.5, y: 30.6, rotated: true },
  { kind: 'road-barrier', x: 62.5, y: 32.6, rotated: true },
  { kind: 'rubble-pile', x: 14, y: 30 },
  { kind: 'rubble-pile', x: 86, y: 31 },
  { kind: 'rubble', x: 70, y: 28 },
  { kind: 'rubble', x: 27, y: 33 },
  { kind: 'dead-tree', x: 52, y: 29 },
  { kind: 'bush', x: 52, y: 31.3 },
  { kind: 'crate', x: 74, y: 33 },
  { kind: 'barrel', x: 75.3, y: 33.4 },
  { kind: 'barrel', x: 89, y: 26 },
  { kind: 'sign-stand', x: 68, y: 22.8 },

  // ---- The south side: low collapsed shells give the street its far edge, with trees pushing through the pavement.
  { kind: 'tree', x: 36, y: 40 },
  { kind: 'tree', x: 20, y: 40.5 },
  { kind: 'tree', x: 60, y: 40 },
  { kind: 'tree', x: 80.5, y: 40.2 },
  { kind: 'bush', x: 44, y: 41 },
  { kind: 'bush', x: 55.5, y: 41 },
  { kind: 'bush', x: 28, y: 40 },
  { kind: 'bush', x: 74, y: 40.6 },
  { kind: 'dead-tree', x: 8, y: 40.5 },
  { kind: 'street-lamp', x: 40.6, y: 39.6 },
  { kind: 'street-lamp', x: 58, y: 39.6 },
  { kind: 'street-lamp', x: 10, y: 39.6 },
  { kind: 'overturned-car', x: 48, y: 45, rotated: false },
  { kind: 'parked-car', x: 49, y: 53, rotated: true, tint: 0x8c7c52 },
  { kind: 'rubble-pile', x: 52, y: 49 },
  { kind: 'bin', x: 41.4, y: 40 },
  { kind: 'barrel', x: 56.5, y: 47 },
  { kind: 'crate', x: 43, y: 50 },
  { kind: 'road-barrier', x: 18, y: 46 },
  { kind: 'rubble', x: 17, y: 52 },
  { kind: 'bush', x: 17.5, y: 48 },
];

/**
 * City blocks that stand on the arena's back sides are drawn by the arena view (tall, ruined) and only collide here (`hidden`); the low shells on the south
 * and east are ordinary interior walls, so they fade away when they would hide a fighter.
 */
const WALLS: readonly WallRect[] = [
  // Tall buildings behind the street (collision only: `ruined-city-view.ts` draws them).
  { x0: 0, y0: 0, x1: 12, y1: 19, hidden: true },
  { x0: 24, y0: 0, x1: 40, y1: 19, hidden: true },
  { x0: 0, y0: 41, x1: 10, y1: 60, colour: 0x8a8378, heightM: 2.6 },
  // Low collapsed shells to the south and east.
  { x0: 24, y0: 54, x1: 40, y1: 60, colour: 0x857d72, heightM: 2.4 },
  { x0: 58, y0: 52, x1: 96, y1: 60, colour: 0x8a8378, heightM: 2.6 },
  { x0: 90, y0: 41, x1: 96, y1: 52, colour: 0x857d72, heightM: 2.4 },
  { x0: 12, y0: 54, x1: 24, y1: 60, colour: 0x8a8378, heightM: 2.2 },
];

/** The tall blocks the view draws: footprint, height and the look of each (metres). */
export const RUINED_BLOCKS: readonly {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  readonly heightM: number;
}[] = [
  { x0: 0, y0: 0, x1: 12, y1: 19, heightM: 17 },
  { x0: 24, y0: 0, x1: 40, y1: 19, heightM: 22 },
  { x0: 58, y0: -6, x1: 98, y1: 0, heightM: 20 },
];

const ZONES: readonly FloorZone[] = [
  // The base ground is cracked asphalt; pavements, the plaza and the overgrown patches lie over it.
  { x0: 0, y0: 0, x1: RUINED_CITY_WIDTH_M, y1: RUINED_CITY_HEIGHT_M, floor: 0x6c6e70, lines: null, lineSpacingM: 1 },
  // North and south pavements along the avenue: they stop short of the side streets, which run through to the road.
  ...[
    [0, 12],
    [24, 40],
    [58, RUINED_CITY_WIDTH_M],
  ].flatMap(([a, b]) => [
    { x0: a!, y0: 19, x1: b!, y1: AVENUE.y0, floor: 0x9b978c, lines: 0x827e74, lineSpacingM: 1.5 },
    { x0: a!, y0: AVENUE.y1, x1: b!, y1: 41, floor: 0x9b978c, lines: 0x827e74, lineSpacingM: 1.5 },
  ]),
  { x0: 24, y0: 0, x1: 40, y1: 19, floor: 0x9b978c, lines: 0x827e74, lineSpacingM: 1.5 },
  { x0: 58, y0: 0, x1: RUINED_CITY_WIDTH_M, y1: 19, floor: 0x948f84, lines: 0x7b776c, lineSpacingM: 2 },
  {
    x0: CROSS_STREET.x1,
    y0: 41,
    x1: RUINED_CITY_WIDTH_M,
    y1: RUINED_CITY_HEIGHT_M,
    floor: 0x948f84,
    lines: 0x7b776c,
    lineSpacingM: 2,
  },
  { x0: 0, y0: 41, x1: CROSS_STREET.x0, y1: RUINED_CITY_HEIGHT_M, floor: 0x948f84, lines: 0x7b776c, lineSpacingM: 2 },
  // Overgrown patches: the grass has pushed up through the pavement.
  { x0: 3, y0: 19.6, x1: 10, y1: 21.4, floor: 0x6f8248, lines: null, lineSpacingM: 1 },
  { x0: 27, y0: 19.6, x1: 34, y1: 21.6, floor: 0x72864a, lines: null, lineSpacingM: 1 },
  { x0: 42, y0: 2, x1: 49, y1: 8, floor: 0x6e8149, lines: null, lineSpacingM: 1 },
  { x0: 59, y0: 20, x1: 66, y1: 22, floor: 0x72864a, lines: null, lineSpacingM: 1 },
  { x0: 13, y0: 39, x1: 22, y1: 41, floor: 0x6f8248, lines: null, lineSpacingM: 1 },
  { x0: 44, y0: 40, x1: 56, y1: 44, floor: 0x70844a, lines: null, lineSpacingM: 1 },
  { x0: 76, y0: 39, x1: 86, y1: 41, floor: 0x72864a, lines: null, lineSpacingM: 1 },
];

export const RUINED_CITY: ArenaLayout = {
  id: 'ruined-city',
  name: 'Ruined City',
  widthM: RUINED_CITY_WIDTH_M,
  heightM: RUINED_CITY_HEIGHT_M,
  wallThicknessM: 0.5,
  props: PROPS,
  interiorWalls: WALLS,
  // The player starts at the crossroads; the parked opponent slot is out of the way.
  playerStart: { x: 49, y: 30 },
  dummyStart: { x: 49, y: 8 },
  fightStartGapM: 12,
  look: {
    background: 0xc9d1d4,
    floor: 0x6c6e70,
    floorLines: null,
    floorLineSpacingM: 2,
    wall: CONCRETE,
    wallEdge: 0xb9b4a6,
    ruinedCity: true,
  },
  floorZones: ZONES,
  ambience: 'ruined-day',
  music: 'japanese-boss',
  greybox: false,
};
