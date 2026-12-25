import { describe, expect, it } from 'vitest';
import { type WetSpot, wetField } from '../../../src/vfx/water-floor';

const depthAt = (spots: WetSpot[], x: number, y: number): number => {
  const w = wetField(spots)!;
  return w.depth[Math.round((y - w.y0) / w.cellM) * w.nx + Math.round((x - w.x0) / w.cellM)]!;
};

describe('water on the floor (owner, 25/12/2026: one body of water, not a pile of splashes)', () => {
  it('is dry without spots or once they have all gone', () => {
    expect(wetField([])).toBeNull();
    expect(wetField([{ x: 1, y: 1, r: 1, full: 0 }])).toBeNull();
  });

  it('spots that touch run together: the floor between them is under water', () => {
    const one = { x: 0, y: 0, r: 1.2, full: 1 };
    const two = { x: 1.5, y: 0, r: 1.2, full: 1 };
    expect(depthAt([one], 0.75, 0)).toBeGreaterThan(0.2);
    expect(depthAt([one, two], 0.75, 0)).toBeGreaterThan(1.5 * depthAt([one], 0.75, 0));
  });

  it('a whole flooded arena still fits the grid', () => {
    const spots = Array.from({ length: 60 }, (_, i) => ({
      x: (i % 10) * 4,
      y: Math.floor(i / 10) * 6,
      r: 1.3,
      full: 1,
    }));
    const w = wetField(spots)!;
    expect(Math.max(w.nx, w.ny)).toBeLessThanOrEqual(65);
    expect(depthAt(spots, 0, 0)).toBeGreaterThan(0.5);
  });
});
