import type { PropPlacement } from '../objects/props';
import type { ArenaLayout, FloorZone } from './arena-layout';

/**
 * THE RUINED CITY (owner, 20/12/2026, reworked the same day): the Zombie Survival arena. A wide, open, daytime city square of an abandoned city slowly taken
 * back by nature: a broad avenue crossing a broad cross street in the middle, with wide paved ground on every side, no alleys. Tall ruined buildings stand
 * OUTSIDE the walls along the back (north and west), so they give the city its depth but can never be walked on, hide a fighter or block the camera; low
 * collapsed-building ruins (solid props) close the south and east. The open ground is dressed with wrecked and overturned cars, tyres, barrels, rubble, road blocks, broken street
 * lights, trees, bushes and weeds. Five broken-structure platforms (a collapsed office deck, a raised road section, a rubble stair, a rooftop fragment and a
 * broken slab) give different heights; only these can be climbed. `src/rendering/ruined-city-view.ts` draws the buildings, sky and weathering.
 */
export const RUINED_CITY_WIDTH_M = 112;
export const RUINED_CITY_HEIGHT_M = 72;

/** The avenue (east-west) and the cross street (north-south): the road ground; everything else is wide paving. */
export const AVENUE = { y0: 26, y1: 46 } as const;
export const CROSS_STREET = { x0: 46, x1: 66 } as const;

/** Height of the broken office's slab above the street, metres: four rubble steps of 0.35 m (a heavy fighter's step is 0.4 m). */
export const DECK_HEIGHT_M = 1.4;
export const DECK_STEP_M = 0.35;
export const DECK = { x0: 84, y0: 6, x1: 104, y1: 21 } as const;

const CONCRETE = 0x9a968c;
const RUBBLE_TINT = 0x7a766c;
const SLAB_TINT = 0x8b877b;
const ROAD_TINT = 0x5d5f63;

/** A step of a rubble stair: a slab of `level` × 0.35 m. */
const step = (x0: number, y0: number, x1: number, y1: number, level: number): PropPlacement => ({
  kind: 'platform',
  x: (x0 + x1) / 2,
  y: (y0 + y1) / 2,
  w: x1 - x0,
  d: y1 - y0,
  h: level * DECK_STEP_M,
  tint: RUBBLE_TINT,
  broken: true,
});

/** A slab of broken floor or road at height `h`. */
const slab = (x0: number, y0: number, x1: number, y1: number, h: number, tint = SLAB_TINT): PropPlacement => ({
  kind: 'platform',
  x: (x0 + x1) / 2,
  y: (y0 + y1) / 2,
  w: x1 - x0,
  d: y1 - y0,
  h,
  tint,
  broken: true,
});

const PROPS: readonly PropPlacement[] = [
  // ---- A. The collapsed office deck (north-east): a 1.4 m slab, a west stair, a south-east stair and a broken railing.
  slab(84, 6, 104, 21, DECK_HEIGHT_M),
  slab(98, 15, 104, 21, DECK_HEIGHT_M - DECK_STEP_M), // the floor has collapsed here
  step(81, 9, 82, 15, 1),
  step(82, 9, 83, 15, 2),
  step(83, 9, 84, 15, 3),
  step(92, 23, 96, 24, 1),
  step(92, 22, 96, 23, 2),
  step(92, 21, 96, 22, 3),
  { kind: 'railing', x: 87, y: 21.1, elevationM: DECK_HEIGHT_M },
  { kind: 'railing', x: 90.4, y: 21.1, elevationM: DECK_HEIGHT_M },
  { kind: 'railing', x: 100.5, y: 14.1, elevationM: DECK_HEIGHT_M },
  { kind: 'crate', x: 88, y: 9 },
  { kind: 'barrel', x: 89.2, y: 8.6 },
  { kind: 'tyre-stack', x: 101, y: 9 },
  { kind: 'column-stub', x: 94, y: 12 },
  { kind: 'rubble-pile', x: 86, y: 24.5 },
  { kind: 'rubble-pile', x: 100, y: 24, rotated: true },
  { kind: 'bin', x: 79, y: 22 },

  // ---- B. A raised road section (south-west): a broken stretch of carriageway at 0.7 m, with two ramps of rubble.
  slab(6, 54, 32, 66, 0.7, ROAD_TINT),
  step(32, 58, 34, 64, 1),
  step(14, 52, 22, 54, 1),
  { kind: 'road-barrier', x: 10, y: 55.2 },
  { kind: 'road-barrier', x: 12.2, y: 55.2 },
  { kind: 'wrecked-trailer', x: 22, y: 60 },
  { kind: 'tyre', x: 27.5, y: 57.5 },
  { kind: 'tyre', x: 28.6, y: 58.4 },
  { kind: 'barrel', x: 15, y: 62 },
  { kind: 'ruined-lamp', x: 7.2, y: 64.5 },

  // ---- C. A collapsed concrete stair (west): broken floors that settled at 0.35, 0.7 and 1.05 m.
  step(8, 14, 12, 24, 1),
  step(12, 14, 16, 24, 2),
  slab(16, 14, 22, 24, 1.05),
  step(12, 24, 16, 25, 1),
  { kind: 'rubble-pile', x: 6.5, y: 28 },
  { kind: 'rubble', x: 24.5, y: 19 },
  { kind: 'pillar', x: 19, y: 12 },
  { kind: 'bush', x: 6, y: 12 },

  // ---- D. A rooftop fragment (south-east): a 1.05 m slab with a short stair.
  step(79, 56, 80, 60, 1),
  step(80, 56, 81, 60, 2),
  slab(81, 52, 100, 64, 1.05),
  { kind: 'crate', x: 95, y: 55 },
  { kind: 'barrel', x: 96.2, y: 55.4 },
  { kind: 'tyre-upright', x: 91, y: 62.6 },
  { kind: 'rubble-pile', x: 76, y: 52.5 },
  { kind: 'bush', x: 102, y: 60 },

  // ---- E. A broken slab (north centre) at 0.7 m with a rubble step.
  slab(40, 5, 58, 11, 0.7),
  step(46, 11, 54, 12, 1),
  { kind: 'dead-tree', x: 38, y: 8 },
  { kind: 'column-stub', x: 56, y: 8 },

  // ---- The paved ground north of the avenue: trees, bushes, light poles and scattered wrecks, with the middle left open.
  { kind: 'tree', x: 10, y: 5 },
  { kind: 'tree', x: 30, y: 4.5 },
  { kind: 'tree', x: 70, y: 5 },
  { kind: 'dead-tree', x: 112 - 4, y: 4 },
  { kind: 'tree', x: 26, y: 22 },
  { kind: 'dead-tree', x: 34, y: 14 },
  { kind: 'tree', x: 74, y: 18 },
  { kind: 'dead-tree', x: 69, y: 18 },
  { kind: 'bush', x: 28.5, y: 22.5 },
  { kind: 'bush', x: 36, y: 6 },
  { kind: 'bush', x: 66, y: 8 },
  { kind: 'bush', x: 75, y: 21 },
  { kind: 'bush', x: 43, y: 19 },
  { kind: 'bush', x: 3, y: 23 },
  { kind: 'ruined-lamp', x: 30, y: 24.4, rotated: true },
  { kind: 'ruined-lamp', x: 44, y: 24.4, rotated: true },
  { kind: 'ruined-lamp', x: 68, y: 24.4, rotated: true },
  { kind: 'ruined-lamp', x: 78, y: 24.4, rotated: true },
  { kind: 'ruined-sign', x: 39, y: 24.4 },
  { kind: 'fallen-lamp', x: 52, y: 27.2 },
  { kind: 'fallen-lamp', x: 88.5, y: 45.2 },
  { kind: 'fallen-lamp', x: 20, y: 45.2 },
  { kind: 'wrecked-car', x: 34, y: 17, tint: 0x8a8576 },
  { kind: 'wrecked-truck', x: 70, y: 13, tint: 0x5f6b55 },
  { kind: 'wrecked-trailer', x: 26, y: 10, rotated: true },
  { kind: 'crate', x: 61, y: 14 },
  { kind: 'crate', x: 62.1, y: 14.5 },
  { kind: 'barrel', x: 36.5, y: 12 },
  { kind: 'barrel', x: 72, y: 24 },
  { kind: 'tyre', x: 50, y: 17 },
  { kind: 'tyre-stack', x: 31.5, y: 11 },
  { kind: 'tyre-upright', x: 66, y: 21 },
  { kind: 'rubble', x: 54, y: 20 },
  { kind: 'rubble-pile', x: 45, y: 14 },
  { kind: 'bin', x: 29, y: 20 },

  // ---- The avenue and the crossing: wrecks and road blocks at the edges and corners leave the middle wide open.
  { kind: 'wrecked-car', x: 18, y: 28.6, rotated: true, tint: 0x8a8576 },
  { kind: 'wrecked-car', x: 36, y: 43.4, rotated: true, tint: 0x7a5a48 },
  { kind: 'wrecked-trailer', x: 78, y: 32, rotated: true },
  { kind: 'wrecked-truck', x: 94, y: 28.6, tint: 0x7a6a4a },
  { kind: 'wrecked-car', x: 82, y: 43.6, rotated: true, tint: 0x8c7c52 },
  { kind: 'road-barrier', x: 29, y: 31 },
  { kind: 'road-barrier', x: 31, y: 31 },
  { kind: 'road-barrier', x: 69.5, y: 38, rotated: true },
  { kind: 'road-barrier', x: 69.5, y: 40, rotated: true },
  { kind: 'rubble-pile', x: 12, y: 36 },
  { kind: 'rubble-pile', x: 100, y: 38 },
  { kind: 'rubble', x: 74, y: 28 },
  { kind: 'rubble', x: 24, y: 41 },
  { kind: 'tyre', x: 21, y: 31 },
  { kind: 'tyre', x: 22.2, y: 31.9 },
  { kind: 'tyre-stack', x: 90, y: 41 },
  { kind: 'tyre-upright', x: 40, y: 28 },
  { kind: 'barrel', x: 88, y: 31 },
  { kind: 'barrel', x: 89.2, y: 31.5 },
  { kind: 'crate', x: 14, y: 42 },
  { kind: 'bin', x: 44, y: 44.8 },
  { kind: 'dead-tree', x: 43, y: 23.4 },
  { kind: 'bush', x: 33, y: 23 },
  { kind: 'ruined-sign', x: 71, y: 47.4 },
  { kind: 'ruined-sign', x: 96, y: 47.4 },

  // ---- The paved ground south of the avenue.
  { kind: 'tree', x: 20, y: 50 },
  { kind: 'tree', x: 44, y: 52 },
  { kind: 'tree', x: 72, y: 50 },
  { kind: 'tree', x: 108, y: 48 },
  { kind: 'dead-tree', x: 6, y: 48 },
  { kind: 'dead-tree', x: 69, y: 56 },
  { kind: 'dead-tree', x: 106, y: 66 },
  { kind: 'bush', x: 22.5, y: 51 },
  { kind: 'bush', x: 42, y: 53.8 },
  { kind: 'bush', x: 74, y: 51 },
  { kind: 'bush', x: 68, y: 62 },
  { kind: 'bush', x: 40, y: 60 },
  { kind: 'ruined-lamp', x: 36, y: 47.6 },
  { kind: 'ruined-lamp', x: 67.6, y: 47.6 },
  { kind: 'ruined-lamp', x: 84, y: 47.6 },
  { kind: 'ruined-lamp', x: 12, y: 47.6 },
  { kind: 'wrecked-trailer', x: 52, y: 62 },
  { kind: 'wrecked-car', x: 66, y: 58, rotated: true, tint: 0x7a5a48 },
  { kind: 'rubble-pile', x: 48, y: 56 },
  { kind: 'rubble-pile', x: 38, y: 66 },
  { kind: 'rubble', x: 70, y: 64 },
  { kind: 'tyre', x: 55, y: 53 },
  { kind: 'tyre-stack', x: 41, y: 63 },
  { kind: 'tyre-upright', x: 78, y: 62, rotated: true },
  { kind: 'barrel', x: 62.5, y: 52 },
  { kind: 'barrel', x: 63.7, y: 52.4 },
  { kind: 'crate', x: 30, y: 49 },
  { kind: 'crate', x: 31.1, y: 49.5 },
  { kind: 'bin', x: 24, y: 47.8 },
  { kind: 'road-barrier', x: 52, y: 49.6 },
];

/** The tall city blocks on the back sides stand outside the arena, drawn by the arena view (`RUINED_BLOCKS`). */
/**
 * The five collapsed buildings along the south and east edges: footprint (metres) of each. They are solid props, cut into pieces of at most 8 m along their
 * length so that when one covers a fighter only that piece fades, not the whole ruin.
 */
const WRECK_FOOTPRINTS: readonly (readonly [number, number, number, number])[] = [
  [0, 66, 24, 72],
  [44, 67, 70, 72],
  [90, 66, 112, 72],
  [106, 22, 112, 36],
  [106, 50, 112, 62],
];
const WRECKS: readonly PropPlacement[] = WRECK_FOOTPRINTS.flatMap(([x0, y0, x1, y1]) => {
  const alongX = x1 - x0 >= y1 - y0;
  const length = alongX ? x1 - x0 : y1 - y0;
  const pieces = Math.ceil(length / 8);
  return Array.from({ length: pieces }, (_, i) => {
    const a0 = (length * i) / pieces;
    const a1 = (length * (i + 1)) / pieces;
    const px0 = alongX ? x0 + a0 : x0;
    const px1 = alongX ? x0 + a1 : x1;
    const py0 = alongX ? y0 : y0 + a0;
    const py1 = alongX ? y1 : y0 + a1;
    return {
      kind: 'collapsed-building' as const,
      x: (px0 + px1) / 2,
      y: (py0 + py1) / 2,
      w: px1 - px0,
      d: py1 - py0,
      h: 2.4,
    };
  });
});

/** The tall blocks the view draws outside the walls: footprint, height and the look of each (metres). They are scenery only. */
export const RUINED_BLOCKS: readonly {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  readonly heightM: number;
}[] = [
  // The back (north).
  { x0: -10, y0: -9, x1: 30, y1: 0, heightM: 19 },
  { x0: 30, y0: -9, x1: 60, y1: 0, heightM: 24 },
  { x0: 60, y0: -9, x1: 90, y1: 0, heightM: 17 },
  { x0: 90, y0: -9, x1: 122, y1: 0, heightM: 21 },
  // The left (west).
  { x0: -9, y0: 0, x1: 0, y1: 26, heightM: 18 },
  { x0: -9, y0: 26, x1: 0, y1: 50, heightM: 22 },
  { x0: -9, y0: 50, x1: 0, y1: 78, heightM: 16 },
];

const ZONES: readonly FloorZone[] = [
  // The base ground is cracked asphalt; the wide paving, the plaza and the overgrown patches lie over it.
  { x0: 0, y0: 0, x1: RUINED_CITY_WIDTH_M, y1: RUINED_CITY_HEIGHT_M, floor: 0x656a74, lines: null, lineSpacingM: 1 },
  // Paving on every side of the crossing: four wide blocks the roads run between.
  ...[
    [0, 0, CROSS_STREET.x0, AVENUE.y0],
    [CROSS_STREET.x1, 0, RUINED_CITY_WIDTH_M, AVENUE.y0],
    [0, AVENUE.y1, CROSS_STREET.x0, RUINED_CITY_HEIGHT_M],
    [CROSS_STREET.x1, AVENUE.y1, RUINED_CITY_WIDTH_M, RUINED_CITY_HEIGHT_M],
  ].map(([x0, y0, x1, y1]) => ({
    x0: x0!,
    y0: y0!,
    x1: x1!,
    y1: y1!,
    floor: 0xa99b80,
    lines: 0x85775e,
    lineSpacingM: 1.8,
  })),
  // Overgrown patches: the grass has pushed up through the paving.
  { x0: 5, y0: 6, x1: 16, y1: 11, floor: 0x64873a, lines: null, lineSpacingM: 1 },
  { x0: 24, y0: 14, x1: 32, y1: 18, floor: 0x688c3c, lines: null, lineSpacingM: 1 },
  { x0: 60, y0: 3, x1: 72, y1: 8, floor: 0x62853a, lines: null, lineSpacingM: 1 },
  { x0: 70, y0: 17, x1: 78, y1: 22, floor: 0x688c3c, lines: null, lineSpacingM: 1 },
  { x0: 8, y0: 46, x1: 18, y1: 51, floor: 0x64873a, lines: null, lineSpacingM: 1 },
  { x0: 34, y0: 52, x1: 48, y1: 58, floor: 0x668a3b, lines: null, lineSpacingM: 1 },
  { x0: 70, y0: 56, x1: 80, y1: 62, floor: 0x688c3c, lines: null, lineSpacingM: 1 },
  { x0: 100, y0: 44, x1: 110, y1: 50, floor: 0x64873a, lines: null, lineSpacingM: 1 },
];

export const RUINED_CITY: ArenaLayout = {
  id: 'ruined-city',
  name: 'Ruined City',
  widthM: RUINED_CITY_WIDTH_M,
  heightM: RUINED_CITY_HEIGHT_M,
  wallThicknessM: 0.5,
  props: [...PROPS, ...WRECKS],
  // The player starts at the crossing; the parked opponent slot is out of the way.
  playerStart: { x: 56, y: 36 },
  dummyStart: { x: 56, y: 14 },
  fightStartGapM: 12,
  look: {
    background: 0xc9d1d4,
    floor: 0x656a74,
    floorLines: null,
    floorLineSpacingM: 2,
    wall: CONCRETE,
    wallEdge: 0xb9b4a6,
    ruinedCity: true,
    light: {
      glow: 0xffe6b0,
      middle: 0.9,
      grain: 'asphalt',
      pools: [
        { at: [0.2, 0.3], reachM: 11, colour: 0xffdf9a, power: 0.6 },
        { at: [0.5, 0.5], reachM: 13, colour: 0xffe8b8, power: 0.6 },
        { at: [0.78, 0.35], reachM: 11, colour: 0xffdf9a, power: 0.6 },
        { at: [0.35, 0.8], reachM: 9, colour: 0x9fd070, power: 0.45 },
        { at: [0.85, 0.8], reachM: 9, colour: 0x9fd070, power: 0.45 },
      ],
      key: [1.12, 1.08, 0.98],
      fill: [0.98, 1, 1],
      edge: [0.76, 0.84, 0.86],
    },
  },
  floorZones: ZONES,
  ambience: 'ruined-day',
  music: 'japanese-boss',
  greybox: false,
};
