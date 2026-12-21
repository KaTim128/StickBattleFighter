import { describe, expect, it } from 'vitest';
import { kamawFlurryPose } from '../../../src/animation/ability-poses';
import type { Pose } from '../../../src/animation/skeleton';

const base: Pose = {
  lean: 0,
  head: 0,
  armFront: { root: 0, bend: 0 },
  armBack: { root: 0, bend: 0 },
  legFront: { root: 0, bend: 0 },
  legBack: { root: 0, bend: 0 },
};
const at = (blow: number, sinceS: number): Pose =>
  kamawFlurryPose(base, { blow, sinceS, ageS: 1, guard: false }, 'heavyClub');

describe("Kahrok's Whirling Club pose", () => {
  it('holds the club-out pose steadily between the spins (no easing back to the stance)', () => {
    expect(at(0, 0.0).armFront.root).toBeCloseTo(at(0, 0.5).armFront.root, 6);
    expect(at(1, 0.0).armFront.root).toBeCloseTo(at(1, 0.5).armFront.root, 6);
  });

  it('staggers after the third spin: knees buckled, weight swaying, arms low, then it settles', () => {
    const swing = at(2, 0);
    const early = at(2, 0.2);
    const late = at(2, 0.6);
    expect(early.legFront.bend).toBeLessThan(swing.legFront.bend);
    expect(early.armFront.root).toBeLessThan(swing.armFront.root);
    expect(Math.abs(early.lean - late.lean)).toBeGreaterThan(0.01);
    expect(late.lean).toBeGreaterThan(0);
  });
});
