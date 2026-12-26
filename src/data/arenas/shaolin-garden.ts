import type { PropPlacement } from '../objects/props';
import type { ArenaLayout, Rect } from './arena-layout';

/**
 * SHAOLIN TRAINING GARDEN (owner, 26/12/2026): a martial arts training ground inside a mountain monastery. A wide, clear courtyard of grey stone lies in the
 * middle; a temple hall with a green tiled double roof stands behind it, a waterfall, koi pond and bamboo garden to the west, a packed-earth training ground
 * to the east and a low garden along the open south side. The second largest arena after the Ruined City. `src/rendering/shaolin-view.ts` draws the
 * buildings, mountains, water and planting; only what is listed in `PROPS` blocks anyone.
 */
export const SHAOLIN_WIDTH_M = 68;
export const SHAOLIN_HEIGHT_M = 44;

/** The stone courtyard: nothing stands inside it. */
export const COURTYARD: Rect = { x0: 14.5, y0: 8, x1: 54.5, y1: 36 };
/** The packed-earth training ground. */
export const DRILL_GROUND: Rect = { x0: 56, y0: 7.5, x1: 67.6, y1: 36.5 };
/** The way over the water, on the courtyard's level, between its two pools. */
export const BRIDGE: Rect = { x0: 2.6, y0: 21, x1: 10.6, y1: 24 };

/** The water's outline, drawn a little wider than the boxes that keep fighters out of it (x, y pairs, metres). */
export const POND: readonly number[] = [
  1.2, 12.6, 3.4, 11.6, 6.2, 11.7, 8.6, 12.6, 9.9, 14.6, 10, 17.4, 9.4, 19.6, 9, 21, 9, 24, 9.6, 25.6, 9.9, 28, 9, 30.6,
  6.8, 32.3, 4.2, 32.5, 2, 31.6, 0.9, 29.4, 1, 26.6, 2.8, 24, 2.8, 21, 0.9, 19, 0.6, 15.4,
];

const water = (x0: number, y0: number, x1: number, y1: number): PropPlacement => ({
  kind: 'garden-water',
  x: (x0 + x1) / 2,
  y: (y0 + y1) / 2,
  w: x1 - x0,
  d: y1 - y0,
});

const PROPS: readonly PropPlacement[] = [
  // The pools on either side of the bridge, and its parapets.
  water(1.2, 12.6, 8.7, 20.6),
  water(8.7, 14.4, 9.8, 19.8),
  water(0, 12.6, 1.2, 20.6),
  water(1.4, 24.4, 8.9, 31.4),
  water(8.9, 25.6, 9.7, 30),
  water(0, 24.4, 1.4, 31.4),
  { kind: 'stone-parapet', x: 6.2, y: 20.8, w: 7.2 },
  { kind: 'stone-parapet', x: 6.2, y: 24.2, w: 7.2 },
  { kind: 'scholar-rock', x: 1.1, y: 32.8 },
  { kind: 'scholar-rock', x: 10.8, y: 12.6 },
  // Before the temple steps: two guardian lions and the great bronze burner between them, clear of the way in.
  { kind: 'guardian-lion', x: 28.4, y: 1.8 },
  { kind: 'guardian-lion', x: 41.6, y: 1.8 },
  { kind: 'incense-burner', x: 35, y: 4.6 },
  // Red lantern posts mark the courtyard's corners; stone lanterns stand along its edges.
  { kind: 'lantern-post', x: 13.6, y: 7.2 },
  { kind: 'lantern-post', x: 55.3, y: 7 },
  { kind: 'lantern-post', x: 13.6, y: 36.9 },
  { kind: 'lantern-post', x: 55.3, y: 37 },
  { kind: 'stone-lantern', x: 22, y: 6.6 },
  { kind: 'stone-lantern', x: 48, y: 6.6 },
  { kind: 'stone-lantern', x: 12.8, y: 18.6 },
  { kind: 'stone-lantern', x: 12.8, y: 26.4 },
  { kind: 'stone-lantern', x: 25, y: 38 },
  { kind: 'stone-lantern', x: 45, y: 38 },
  // North beds.
  { kind: 'bonsai', x: 17.4, y: 3.6 },
  { kind: 'bonsai', x: 52.6, y: 3.6 },
  { kind: 'blossom-tree', x: 8.6, y: 5.2 },
  { kind: 'scholar-rock', x: 61.8, y: 2.2 },
  { kind: 'blossom-tree', x: 58, y: 3.4 },
  // The training ground.
  { kind: 'wing-chun-dummy', x: 59, y: 10.4 },
  { kind: 'wing-chun-dummy', x: 63.4, y: 10.4 },
  { kind: 'wing-chun-dummy', x: 61.2, y: 13.8 },
  { kind: 'weapon-rack', x: 66.7, y: 13, rotated: true },
  { kind: 'weapon-rack', x: 66.7, y: 20, rotated: true },
  ...[
    [58.6, 18.4],
    [61, 18.4],
    [63.4, 18.4],
    [59.8, 20.4],
    [62.2, 20.4],
    [58.6, 22.4],
    [61, 22.4],
    [63.4, 22.4],
  ].map(([x, y], i): PropPlacement => ({ kind: 'training-post', x: x!, y: y!, h: [0.9, 1.15, 0.7, 1.3][i % 4]! })),
  { kind: 'stone-platform', x: 62, y: 27.4 },
  { kind: 'hanging-bag', x: 59.4, y: 32.6 },
  { kind: 'hanging-bag', x: 63.8, y: 32.6 },
  { kind: 'clay-jar', x: 57, y: 8.6 },
  { kind: 'clay-jar', x: 57.6, y: 9.1 },
  { kind: 'clay-jar', x: 66.4, y: 34.6 },
  { kind: 'clay-jar', x: 65.8, y: 35.2 },
  { kind: 'clay-jar', x: 57.2, y: 35.4 },
  // The south garden stays low, so that nothing in front hides the fight.
  { kind: 'bonsai', x: 18.6, y: 39.4 },
  { kind: 'scholar-rock', x: 31.6, y: 40.6 },
  { kind: 'bonsai', x: 38.8, y: 39.4 },
  { kind: 'bonsai', x: 51.6, y: 39.6 },
  { kind: 'scholar-rock', x: 60.6, y: 40.4 },
  { kind: 'clay-jar', x: 27.4, y: 38.4 },
  { kind: 'clay-jar', x: 42.4, y: 38.4 },
  { kind: 'clay-jar', x: 12.4, y: 38.6 },
];

export const SHAOLIN_GARDEN: ArenaLayout = {
  id: 'shaolin-garden',
  name: 'Shaolin Training Garden',
  widthM: SHAOLIN_WIDTH_M,
  heightM: SHAOLIN_HEIGHT_M,
  wallThicknessM: 0.5,
  props: PROPS,
  playerStart: { x: 28.5, y: 22 },
  dummyStart: { x: 40.5, y: 22 },
  fightStartGapM: 12,
  look: {
    background: 0x9fb7b4,
    floor: 0x6f8f4a,
    floorLines: null,
    floorLineSpacingM: 2,
    wall: 0xb5442f,
    wallEdge: 0x3f7a58,
    monastery: true,
    light: {
      glow: 0xffe0a0,
      middle: 0.9,
      grain: 'concrete',
      pools: [
        { at: [0.3, 0.3], reachM: 12, colour: 0xffd890, power: 0.6 },
        { at: [0.62, 0.62], reachM: 13, colour: 0xffd890, power: 0.55 },
      ],
      key: [1.14, 1.09, 0.99],
      fill: [1.02, 1.03, 1.02],
      edge: [0.92, 0.95, 0.94],
    },
  },
  floorZones: [{ ...COURTYARD, floor: 0xa9a59a, lines: 0x6b675e, lineSpacingM: 2 }],
  ambience: 'temple-garden',
  music: 'japanese-boss',
  greybox: false,
};
