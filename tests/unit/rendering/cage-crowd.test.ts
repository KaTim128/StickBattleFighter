import { describe, expect, it } from 'vitest';
import {
  BOSS_ROOM,
  CAGE_MARGIN_M,
  type CrowdPose,
  crowdPose,
  crowdSpots,
  GALLERY_EDGE_M,
  GALLERY_Z_M,
  nextHype,
  outerSpots,
  REACH_M,
} from '../../../src/rendering/cage-crowd';

/** Owner (23/12/2026): a lively underground crowd, on the ground and an upper floor, outside the ring, none of them on top of each other. */
const SIZE = 16;
const spots = crowdSpots(SIZE);
const pose = (seed: number, t: number, hype: number): CrowdPose => {
  const out = { armL: 0, armR: 0, jump: 0, sway: 0 };
  crowdPose(seed, t, hype, out);
  return out;
};

describe('Chain Cage crowd', () => {
  it('stands outside the ring, inside the hall, with its feet on the ground or the upper floor', () => {
    for (const s of spots) {
      expect(s.x > 0 && s.x < SIZE && s.y > 0 && s.y < SIZE).toBe(false);
      expect(Math.min(s.x, s.y)).toBeGreaterThanOrEqual(-CAGE_MARGIN_M);
      expect(Math.max(s.x, s.y)).toBeLessThanOrEqual(SIZE + CAGE_MARGIN_M);
      if (s.stand !== 'gallery') expect(s.z).toBe(0);
      else {
        expect(s.z).toBe(GALLERY_Z_M);
        expect(Math.min(s.x, s.y)).toBeLessThan(-GALLERY_EDGE_M); // behind the rail, on the deck
      }
    }
    expect(spots.filter((s) => s.stand === 'gallery').length).toBeGreaterThan(20);
    expect(spots.filter((s) => s.stand === 'back').length).toBeGreaterThan(50);
    // Nobody upstairs stands inside the boss's room.
    for (const s of spots) if (s.stand === 'gallery' && s.y < 0) expect(s.x).toBeLessThan(BOSS_ROOM.fromM);
  });

  it('keeps them apart', () => {
    for (let i = 0; i < spots.length; i++)
      for (let j = i + 1; j < spots.length; j++) {
        const a = spots[i]!;
        const b = spots[j]!;
        if (a.z === b.z) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(0.6);
      }
  });

  it('carries on beyond the framed hall, still outside the ring and nobody on top of anybody', () => {
    const outer = outerSpots(SIZE);
    const all = [...spots, ...outer];
    expect(new Set(all.map((s) => s.seed)).size).toBe(all.length);
    expect(Math.max(...outer.map((s) => Math.max(s.x, s.y)))).toBeGreaterThan(SIZE + 10);
    expect(Math.max(...outer.map((s) => Math.max(s.x, s.y)))).toBeLessThan(SIZE + REACH_M); // on floor and decks that are drawn
    for (const s of outer) expect(s.x > 0 && s.x < SIZE && s.y > 0 && s.y < SIZE).toBe(false);
    for (let i = 0; i < all.length; i++)
      for (let j = i + 1; j < all.length; j++) {
        const a = all[i]!;
        const b = all[j]!;
        if (a.z === b.z) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(0.6);
      }
  });

  it('does not move in step, and changes what it does over time', () => {
    const now = new Set(spots.map((s) => JSON.stringify(pose(s.seed, 4, 0))));
    expect(now.size).toBeGreaterThan(spots.length * 0.9);
    const arms = new Set([1, 6, 11, 16, 21, 26, 31].map((t) => pose(5, t, 0).armR.toFixed(1)));
    expect(arms.size).toBeGreaterThan(2);
  });

  it('erupts at a big blow, not at a light one, and settles again', () => {
    expect(nextHype(0, 0.15, 1 / 60)).toBe(0);
    let hype = nextHype(0, 0.7, 1 / 60);
    expect(hype).toBe(1);
    const up = (h: number) => spots.filter((s) => pose(s.seed, 4, h).armR > 2.4).length;
    expect(up(hype)).toBeGreaterThan(spots.length * 0.8);
    expect(up(hype)).toBeGreaterThan(up(0) * 1.5);
    for (let i = 0; i < 180; i++) hype = nextHype(hype, 0, 1 / 60);
    expect(hype).toBe(0);
  });
});
