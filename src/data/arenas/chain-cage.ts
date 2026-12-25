import type { ArenaLayout } from './arena-layout';

/**
 * CHAIN CAGE (owner, 22/12/2026): a small square fighting floor inside a chain-link cage, in an underground concrete hall. Nothing stands inside: it is
 * all about the fight. The outer boundary is the cage itself; the fence, the hall, its lamps and the spectators are drawn by
 * `src/rendering/cage-view.ts` and have no collision.
 */
export const CAGE_SIZE_M = 16;

export const CHAIN_CAGE: ArenaLayout = {
  id: 'chain-cage',
  name: 'Chain Cage',
  widthM: CAGE_SIZE_M,
  heightM: CAGE_SIZE_M,
  wallThicknessM: 0.4,
  props: [],
  playerStart: { x: 2, y: 8 },
  dummyStart: { x: 14, y: 8 },
  fightStartGapM: 12,
  look: {
    background: 0x0b0a0c,
    floor: 0x524437,
    floorLines: null,
    floorLineSpacingM: 2,
    wall: 0x55565c,
    wallEdge: 0x8c8f96,
    cage: true,
  },
  ambience: 'underground-hall',
  greybox: false,
};
