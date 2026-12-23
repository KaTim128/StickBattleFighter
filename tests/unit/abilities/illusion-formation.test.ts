import { describe, expect, it } from 'vitest';
import {
  bendRoundWalls,
  ILLUSION_CLEAR_M,
  type Illusion,
  imageAt,
  renumberAfterSwap,
} from '../../../src/abilities/illusion';

/** Owner, 23/12/2026: three figures, all as far from the opponent as the real one, never on top of it, and never stuck in a wall. */
const make = (): Illusion => ({
  casterId: 'c',
  victimId: 'v',
  x: 10,
  y: 10,
  vx: 10,
  vy: 10,
  leftS: 5,
  durationS: 5,
  swapCdS: 0,
  fakes: [1, 2],
  believed: 0,
  swaps: 0,
  skew: 0,
  dashing: false,
  found: false,
  bend: [0, 0, 0],
  seeds: [0, 1, 2],
  foundNow: false,
  wrong: false,
  penaltyCdS: 0,
  pops: [],
  team: undefined,
});
const radius = (ill: Illusion, p: { x: number; y: number }) => Math.hypot(p.x - ill.x, p.y - ill.y);

describe("the illusion's formation", () => {
  it('keeps every image as far out as the real one, and none nearer than the clear distance', () => {
    const ill = make();
    for (const k of [1, 2]) expect(radius(ill, imageAt(ill, { x: 13, y: 10 }, k))).toBeCloseTo(3, 9);
    for (const k of [1, 2]) expect(radius(ill, imageAt(ill, { x: 10.2, y: 10 }, k))).toBeCloseTo(ILLUSION_CLEAR_M, 9);
  });

  it('bends an image round a wall at the same distance, and takes its own place again when it is clear', () => {
    const ill = make();
    const caster = { x: 12, y: 10 };
    const home = imageAt(ill, caster, 1);
    const free = (p: { x: number; y: number }) => Math.hypot(p.x - home.x, p.y - home.y) > 0.5;
    for (let i = 0; i < 60; i++) bendRoundWalls(ill, caster, free, 1 / 60);
    const moved = imageAt(ill, caster, 1);
    expect(free(moved)).toBe(true);
    expect(radius(ill, moved)).toBeCloseTo(2, 9);
    expect(ill.bend[2]).toBe(0);
    for (let i = 0; i < 60; i++) bendRoundWalls(ill, caster, () => true, 1 / 60);
    expect(imageAt(ill, caster, 1).x).toBeCloseTo(home.x, 9);
    expect(imageAt(ill, caster, 1).y).toBeCloseTo(home.y, 9);
  });

  it('moves no figure when the caster trades places with a bent one, and each keeps its own beat', () => {
    const ill = make();
    ill.bend[1] = 0.4;
    ill.bend[2] = -0.2;
    const caster = { x: 12.5, y: 10.5 };
    const before = [0, 1, 2].map((k) => ({ ...imageAt(ill, caster, k), seed: ill.seeds[k] }));
    const to = imageAt(ill, caster, 1);
    renumberAfterSwap(ill, 1);
    const after = [0, 1, 2].map((k) => ({ ...imageAt(ill, to, k), seed: ill.seeds[k] }));
    for (const was of before) {
      const now = after.find((a) => a.seed === was.seed)!;
      expect(now.x).toBeCloseTo(was.x, 9);
      expect(now.y).toBeCloseTo(was.y, 9);
    }
    expect(ill.bend[0]).toBe(0);
  });
});
