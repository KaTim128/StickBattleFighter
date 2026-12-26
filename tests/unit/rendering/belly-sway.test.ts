import { describe, expect, it } from 'vitest';
import type { SolvedSkeleton } from '../../../src/animation/skeleton';
import { BellySway } from '../../../src/rendering/figure3d/belly-sway';

const body = (leanM: number, dropM = 0): SolvedSkeleton => {
  const feet = [
    { x: 0, y: 0 },
    { x: 0, y: 0 },
    { x: 0, y: 0 },
  ];
  return {
    pelvis: { x: 0, y: -0.9 + dropM },
    chest: { x: leanM, y: -1.4 + dropM },
    legFront: feet,
    legBack: feet,
  } as unknown as SolvedSkeleton;
};

describe("Gutrot's belly", () => {
  it('swings with his heavy steps, stays within bounds and comes to rest', () => {
    const belly = new BellySway();
    let [most, last] = [0, 0];
    for (let i = 0; i < 330; i++) {
      const t = i / 60;
      // Two seconds of walking (two steps a second, his body rolling with them), then he stands.
      const step = i < 120 ? Math.sin(t * Math.PI * 4) : 0;
      last = Math.abs(belly.pose(t, body(0.08 * step, 0.04 * step)).lift[0]!);
      expect(Number.isFinite(last)).toBe(true);
      most = Math.max(most, last);
    }
    expect(most).toBeGreaterThan(0.04);
    expect(most).toBeLessThan(0.6);
    expect(last).toBeLessThan(0.03); // only his breath is left
  });

  it('starts still after a jump in time (a new round, a paused page)', () => {
    const belly = new BellySway();
    belly.pose(0, body(0));
    expect(Math.abs(belly.pose(30, body(0.4)).lift[0]!)).toBeLessThan(0.03);
  });
});
