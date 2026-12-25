import type { ArenaLayout } from './arena-layout';
import { GREYBOX_COLOURS } from './greybox-arena';

/**
 * Phase 2–3 movement and camera test arena: GREYBOX ONLY. Larger than the
 * screen so the camera can follow; pillars to walk around and slide along.
 */
export const TRAINING_YARD: ArenaLayout = {
  id: 'training-yard',
  // The testing area has no background soundscape (owner, 12/11/2026: "Remove the suspense
  // background music from the Testing Area completely. Never reuse it in future Testing Area
  // updates", SUP-22). Only the fight's own sounds play here.
  name: 'Training yard',
  widthM: 30,
  heightM: 20,
  wallThicknessM: 0.5,
  props: [
    { kind: 'pillar', x: 8, y: 6 },
    { kind: 'pillar', x: 15, y: 4.5 },
    { kind: 'pillar', x: 22, y: 7 },
    { kind: 'pillar', x: 6, y: 14 },
    { kind: 'pillar', x: 13, y: 12.5 },
    { kind: 'pillar', x: 20.5, y: 15 },
    { kind: 'pillar', x: 25, y: 11 },
  ],
  playerStart: { x: 15, y: 10 },
  // Diagonally ahead, off the player's starting row.
  dummyStart: { x: 19, y: 13 },
  look: {
    background: GREYBOX_COLOURS.background,
    floor: GREYBOX_COLOURS.floor,
    floorLines: GREYBOX_COLOURS.grid,
    floorLineSpacingM: 1,
    wall: GREYBOX_COLOURS.wall,
    wallEdge: GREYBOX_COLOURS.wallEdge,
    light: {
      glow: 0xcfe0ff,
      middle: 1,
      grain: 'concrete',
      pools: [
        { at: [0.25, 0.3], reachM: 6, colour: 0x8fc8ff, power: 0.6 },
        { at: [0.75, 0.7], reachM: 6, colour: 0xffc27a, power: 0.5 },
      ],
      key: [1.08, 1.06, 1.03],
      fill: [0.96, 0.97, 1.03],
      edge: [0.78, 0.8, 0.92],
    },
  },
  greybox: true,
};
