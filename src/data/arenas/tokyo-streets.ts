import type { PropPlacement } from '../objects/props';
import type { ArenaLayout } from './arena-layout';

/**
 * TOKYO STREETS (owner, 18/12/2026): a Japanese nightlife street at midnight in light rain, in deep midnight blue, black, dark purple and neon violet with
 * pink accents. A wide road runs along the middle with a pavement on each side; lit shopfronts, signs and windows line the back (north and west) walls
 * (`src/rendering/tokyo-view.ts` draws them, the wet road with its neon reflections, the puddles and the rain). The fighting area is the open road: cover
 * stands on the pavements and at the road's edges (vending machines, lamp posts, sign boards, bins, crates, barrels and concrete road barriers, all with
 * collisions); the dressing on the buildings has none.
 */
export const TOKYO_WIDTH_M = 36;
export const TOKYO_HEIGHT_M = 20;
/** The road's edge on the north and south sides (metres): the pavements are outside it. */
export const TOKYO_ROAD_NORTH_M = 3.6;
export const TOKYO_ROAD_SOUTH_M = 16.4;

const PROPS: readonly PropPlacement[] = [
  // North pavement: the shops' vending machines, signs, bins and planters, and lamp posts on the kerb.
  { kind: 'neon-vending', x: 5, y: 1.1 },
  { kind: 'neon-vending', x: 14.6, y: 1.1 },
  { kind: 'phone-booth', x: 22.5, y: 1.4 },
  { kind: 'neon-vending', x: 30.2, y: 1.1 },
  { kind: 'bin', x: 9.2, y: 1.0 },
  { kind: 'bin', x: 26.6, y: 1.0 },
  { kind: 'plant', x: 2.4, y: 1.3 },
  { kind: 'plant', x: 33.6, y: 1.3 },
  { kind: 'sign-stand', x: 8, y: 2.8 },
  { kind: 'sign-stand', x: 19, y: 2.8 },
  { kind: 'sign-stand', x: 28.4, y: 2.8 },
  { kind: 'street-lamp', x: 11.6, y: 3.3 },
  { kind: 'street-lamp', x: 31.6, y: 3.3 },
  // The road's edges: concrete barriers and stacked crates give cover without closing the middle.
  { kind: 'road-barrier', x: 25, y: 5.6 },
  { kind: 'road-barrier', x: 11, y: 14.4 },
  { kind: 'crate', x: 8, y: 6.4 },
  { kind: 'crate', x: 9.1, y: 6.9 },
  { kind: 'barrel', x: 27.2, y: 13.8 },
  { kind: 'barrel', x: 28.3, y: 14.3 },
  { kind: 'crate', x: 28, y: 6.3 },
  { kind: 'barrel', x: 8.4, y: 13.6 },
  // South pavement.
  { kind: 'street-lamp', x: 6.2, y: 16.7 },
  { kind: 'street-lamp', x: 25.4, y: 16.7 },
  { kind: 'neon-vending', x: 12, y: 18.9 },
  { kind: 'neon-vending', x: 31, y: 18.9 },
  { kind: 'bin', x: 20.6, y: 18.8 },
  { kind: 'bin', x: 3, y: 18.7 },
  { kind: 'plant', x: 34, y: 18.4 },
  { kind: 'sign-stand', x: 16.5, y: 17.4 },
  { kind: 'sign-stand', x: 33, y: 17.2 },
];

export const TOKYO_STREETS: ArenaLayout = {
  id: 'tokyo-streets',
  name: 'Tokyo Streets',
  widthM: TOKYO_WIDTH_M,
  heightM: TOKYO_HEIGHT_M,
  wallThicknessM: 0.5,
  props: PROPS,
  // The two start on the open road, ten metres apart, clear of every prop.
  playerStart: { x: 13, y: 10 },
  dummyStart: { x: 23, y: 10 },
  look: {
    background: 0x06041a,
    floor: 0x120f1f,
    floorLines: null,
    floorLineSpacingM: 2,
    wall: 0x1c1530,
    wallEdge: 0x5a3aa8,
    neonStreet: true,
  },
  floorZones: [
    { x0: 0, y0: 0, x1: TOKYO_WIDTH_M, y1: TOKYO_ROAD_NORTH_M, floor: 0x211a35, lines: 0x2f2749, lineSpacingM: 1.2 },
    {
      x0: 0,
      y0: TOKYO_ROAD_NORTH_M,
      x1: TOKYO_WIDTH_M,
      y1: TOKYO_ROAD_SOUTH_M,
      floor: 0x100d1b,
      lines: null,
      lineSpacingM: 1,
    },
    {
      x0: 0,
      y0: TOKYO_ROAD_SOUTH_M,
      x1: TOKYO_WIDTH_M,
      y1: TOKYO_HEIGHT_M,
      floor: 0x211a35,
      lines: 0x2f2749,
      lineSpacingM: 1.2,
    },
  ],
  // A rain-and-city bed, and the same battle music as the other arenas.
  ambience: 'tokyo-rain',
  music: 'japanese-boss',
  greybox: false,
};
