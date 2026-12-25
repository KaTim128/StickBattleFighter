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
    floor: 0x66594c,
    floorLines: null,
    floorLineSpacingM: 2,
    wall: 0x55565c,
    wallEdge: 0x8c8f96,
    cage: true,
    light: {
      glow: 0xffb45e,
      middle: 1.2,
      grain: 'concrete',
      pools: [
        { at: [0.5, 0.5], reachM: 6.5, colour: 0xffb860, power: 1 },
        { at: [0.83, 0.06], reachM: 5, colour: 0xff3b2a, power: 0.8 },
        { at: [0.06, 0.94], reachM: 5, colour: 0x4a7dff, power: 0.55 },
        { at: [0.06, 0.1], reachM: 4.5, colour: 0x4a7dff, power: 0.45 },
        { at: [0.94, 0.94], reachM: 5, colour: 0xff8a3c, power: 0.45 },
      ],
      key: [1.2, 1.14, 1.06],
      fill: [1.04, 1.02, 1.06],
      edge: [0.84, 0.8, 0.96],
    },
  },
  ambience: 'underground-hall',
  greybox: false,
};
