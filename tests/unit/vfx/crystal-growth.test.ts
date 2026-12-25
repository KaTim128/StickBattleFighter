import { describe, expect, it } from 'vitest';
import { eruption, slideClump, sparFaces, sparRise } from '../../../src/vfx/crystal-growth';

const ahead = { x: 0.6, y: -0.8 };
const along = (v: readonly number[], d: { x: number; y: number }) => v[0]! * d.x + v[1]! * d.y;

describe('crystals grow out of the floor (owner, 25/12/2026)', () => {
  it('a stone breaks through quickly, stands, and sinks back', () => {
    expect(sparRise(0, 2.5)).toBe(0);
    expect(sparRise(0.17, 2.5)).toBeCloseTo(1, 2);
    expect(sparRise(1.5, 2.5)).toBeCloseTo(1, 5);
    expect(sparRise(2.5, 2.5)).toBe(0);
  });

  it('comes up tip first: never drawn below the floor, and higher all the time', () => {
    const s = slideClump({ x: 3, y: 4, ageS: 0, lifeS: 2.5 }, ahead).spars[0]!;
    let high = 0;
    for (const up of [0.2, 0.4, 0.6, 0.8, 1]) {
      const z = sparFaces(s, up).flatMap((f) => f.face.map((v) => v[2]));
      expect(Math.min(...z)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...z)).toBeGreaterThan(high);
      high = Math.max(...z);
    }
    expect(sparFaces(s, 0)).toEqual([]);
  });

  it('every stone a slide leaves points the way he went, and stands up', () => {
    for (let i = 0; i < 40; i++)
      for (const s of slideClump({ x: i * 0.23, y: i * 0.11, ageS: 1, lifeS: 2.5 }, ahead).spars) {
        expect(along(s.way, ahead)).toBeGreaterThan(0.2);
        expect(s.way[2]).toBeGreaterThan(0.5);
      }
  });

  it('an eruption leans outwards all round, stays by its circle, and is longest ahead', () => {
    const at = { x: 5, y: 5 };
    const clumps = eruption(at, 1.7, 1.35, ahead, 12);
    const long = { front: 0, back: 0 };
    for (const c of clumps) {
      const out = { x: c.x - at.x, y: c.y - at.y };
      expect(Math.hypot(out.x, out.y)).toBeLessThan(1.7);
      const s = c.spars[0]!;
      expect(along(s.way, out)).toBeGreaterThan(0);
      const side = along([out.x, out.y], ahead) > 0 ? 'front' : 'back';
      long[side] = Math.max(long[side], s.long);
    }
    expect(long.front).toBeGreaterThan(long.back);
  });
});
