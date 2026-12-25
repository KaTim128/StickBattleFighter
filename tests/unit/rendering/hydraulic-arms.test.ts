import { describe, expect, it } from 'vitest';
import { hammerArm } from '../../../src/rendering/hydraulic-arms';

const root = { x: -0.17, y: -1.4 };
const at = { x: 1.1, y: -0.9 };
const far = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
const arm = (n: 0 | 1, blow: number | null, t = 0.3, out = 1) => hammerArm(n, root, out, { blow, blows: 4, t, at }, 0);

describe('the hammer arms of Overdrive Protocol (owner, 25/12/2026)', () => {
  it('are folded into the pack until they come out', () => {
    expect(far(arm(0, null, 0, 0).fist, root)).toBeLessThan(0.01);
    expect(far(arm(0, null).fist, root)).toBeGreaterThan(0.5);
  });
  it('take turns for the first three blows and land the last one together', () => {
    for (const [blow, near, back] of [
      [0, true, false],
      [1, false, true],
      [2, true, false],
      [3, true, true],
    ] as const) {
      expect(far(arm(0, blow).fist, at) < 0.4).toBe(near);
      expect(far(arm(1, blow).fist, at) < 0.4).toBe(back);
    }
  });
  it('are most of the way there as the blow lands, and drawn back again by the next', () => {
    expect(far(arm(0, 0, 0).fist, at)).toBeLessThan(far(arm(0, null).fist, at) * 0.5);
    expect(far(arm(0, 1, 1).fist, at)).toBeGreaterThan(1);
  });
});
