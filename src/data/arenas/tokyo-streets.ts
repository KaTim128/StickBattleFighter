import type { PropPlacement } from '../objects/props';
import type { ArenaLayout } from './arena-layout';

/**
 * TOKYO STREETS (owner, 18/12/2026): a Japanese nightlife street at midnight in light rain, in deep midnight blue, black, dark purple and neon violet with
 * pink accents. A wide road runs along the middle with a pavement on each side; lit shopfronts, signs and windows line the back (north and west) walls
 * (`src/rendering/tokyo-view.ts` draws them, the wet road with its neon reflections, the puddles and the rain). The fighting area is the open road: cover
 * stands on the pavements and at the road's edges (vending machines, lamp posts, sign boards, bins, crates, barrels and concrete road barriers, all with
 * collisions); the dressing on the buildings has none.
 */
export const TOKYO_WIDTH_M = 56;
export const TOKYO_HEIGHT_M = 26;
/** The road's edge on the north and south sides (metres): the pavements are outside it. */
export const TOKYO_ROAD_NORTH_M = 4.5;
export const TOKYO_ROAD_SOUTH_M = 21.5;

const PROPS: readonly PropPlacement[] = [
  // North pavement: the shops' vending machines, signs, bins and planters, and lamp posts on the kerb. Nothing stands in front of a shop door (see DOOR_CLEAR_*).
  { kind: 'neon-vending', x: 5, y: 1.1 },
  { kind: 'neon-vending', x: 13.4, y: 1.1 },
  { kind: 'phone-booth', x: 23.5, y: 1.4 },
  { kind: 'neon-vending', x: 36.9, y: 1.1 },
  { kind: 'phone-booth', x: 44.0, y: 1.4 },
  { kind: 'neon-vending', x: 49.3, y: 1.1 },
  { kind: 'bin', x: 7, y: 1.0 },
  { kind: 'bin', x: 29.6, y: 1.0 },
  { kind: 'bin', x: 42.2, y: 1.0 },
  { kind: 'plant', x: 1.4, y: 0.9 },
  { kind: 'plant', x: 19.5, y: 1.3 },
  { kind: 'plant', x: 54.3, y: 1.3 },
  { kind: 'sign-stand', x: 8, y: 3.4 },
  { kind: 'sign-stand', x: 21, y: 3.4 },
  { kind: 'sign-stand', x: 31.5, y: 3.4 },
  { kind: 'sign-stand', x: 42, y: 3.4 },
  { kind: 'sign-stand', x: 49, y: 3.4 },
  { kind: 'street-lamp', x: 12.6, y: 4.2 },
  { kind: 'street-lamp', x: 28.6, y: 4.2 },
  { kind: 'street-lamp', x: 46.6, y: 4.2 },
  // The road's edges: two parked cars, concrete barriers, stacked crates and barrels give cover without closing the middle.
  { kind: 'parked-car', x: 20, y: 6.5 },
  { kind: 'parked-car', x: 40, y: 19.5 },
  { kind: 'road-barrier', x: 31, y: 7.2 },
  { kind: 'road-barrier', x: 13, y: 19.2 },
  { kind: 'road-barrier', x: 48, y: 8.2 },
  { kind: 'crate', x: 8, y: 7.4 },
  { kind: 'crate', x: 9.1, y: 7.9 },
  { kind: 'crate', x: 46, y: 19.8 },
  { kind: 'crate', x: 47.1, y: 20.3 },
  { kind: 'barrel', x: 31.2, y: 18.8 },
  { kind: 'barrel', x: 32.3, y: 19.3 },
  { kind: 'barrel', x: 6.6, y: 18.5 },
  { kind: 'barrel', x: 52, y: 7 },
  // South pavement.
  { kind: 'street-lamp', x: 7.2, y: 21.8 },
  { kind: 'street-lamp', x: 26.4, y: 21.8 },
  { kind: 'street-lamp', x: 48.2, y: 21.8 },
  { kind: 'neon-vending', x: 51, y: 24.8 },
  { kind: 'bin', x: 21.6, y: 24.7 },
  { kind: 'bin', x: 3, y: 24.6 },
  { kind: 'bin', x: 43, y: 24.7 },
  { kind: 'plant', x: 54, y: 24.4 },
  { kind: 'plant', x: 17.5, y: 24.6 },
  { kind: 'sign-stand', x: 17, y: 22.9 },
  { kind: 'sign-stand', x: 38.5, y: 22.9 },
  { kind: 'sign-stand', x: 54, y: 22.8 },
];

export const TOKYO_STREETS: ArenaLayout = {
  id: 'tokyo-streets',
  name: 'Tokyo Streets',
  widthM: TOKYO_WIDTH_M,
  heightM: TOKYO_HEIGHT_M,
  wallThicknessM: 0.5,
  props: PROPS,
  // The two start on the open road, twelve metres apart, clear of every prop.
  playerStart: { x: 22, y: 13 },
  dummyStart: { x: 34, y: 13 },
  // The countdown keeps them the full twelve metres apart (owner, 18/12/2026: the usual 7.5 m was too close on this wide street).
  fightStartGapM: 12,
  look: {
    background: 0x140f38,
    floor: 0x2c3044,
    floorLines: null,
    floorLineSpacingM: 2,
    wall: 0x3a2d68,
    wallEdge: 0x8a5fe8,
    neonStreet: true,
    light: {
      glow: 0x8fb4ff,
      middle: 0.7,
      grain: 'asphalt',
      pools: [
        { at: [0.08, 0.4], reachM: 8, colour: 0xff4fc3, power: 0.9 },
        { at: [0.27, 0.62], reachM: 9, colour: 0x4fd8ff, power: 0.8 },
        { at: [0.5, 0.42], reachM: 9, colour: 0xffa860, power: 0.8 },
        { at: [0.7, 0.66], reachM: 9, colour: 0xff5fb0, power: 0.9 },
        { at: [0.92, 0.4], reachM: 8, colour: 0x4fd8ff, power: 0.8 },
      ],
      key: [1.2, 1.18, 1.18],
      fill: [1.06, 1.06, 1.12],
      edge: [0.9, 0.88, 1.04],
    },
  },
  floorZones: [
    { x0: 0, y0: 0, x1: TOKYO_WIDTH_M, y1: TOKYO_ROAD_NORTH_M, floor: 0x575a78, lines: 0x3a3c58, lineSpacingM: 1.2 },
    {
      x0: 0,
      y0: TOKYO_ROAD_NORTH_M,
      x1: TOKYO_WIDTH_M,
      y1: TOKYO_ROAD_SOUTH_M,
      floor: 0x343b52,
      lines: null,
      lineSpacingM: 1,
    },
    {
      x0: 0,
      y0: TOKYO_ROAD_SOUTH_M,
      x1: TOKYO_WIDTH_M,
      y1: TOKYO_HEIGHT_M,
      floor: 0x575a78,
      lines: 0x3a3c58,
      lineSpacingM: 1.2,
    },
  ],
  // A rain-and-city bed, and the same battle music as the other arenas.
  ambience: 'tokyo-rain',
  music: 'japanese-boss',
  greybox: false,
};
