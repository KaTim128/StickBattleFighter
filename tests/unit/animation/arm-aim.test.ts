import { describe, expect, it } from 'vitest';
import { armTo, limbTo, shoulderOf } from '../../../src/animation/arm-aim';
import { type Pose, solveSkeleton } from '../../../src/animation/skeleton';
import { GREYBOX_STICKMAN } from '../../../src/data/fighters/greybox-stickman';

const bones = GREYBOX_STICKMAN.bones;
const base: Pose = {
  lean: 0,
  head: 0,
  armFront: { root: 0.4, bend: 1.9 },
  armBack: { root: 0.3, bend: 1.9 },
  legFront: { root: 0.4, bend: -0.6 },
  legBack: { root: -0.4, bend: -0.6 },
};

describe('pointing an arm (owner, 25/12/2026: the reaching arm and the cannons lie on the line of the attack)', () => {
  it('a far spot: the arm is dead straight along the line to it, however the body leans, turns or kneels', () => {
    for (const lean of [-0.4, 0, 0.35])
      for (const twist of [-0.5, 0, 0.6])
        for (const y of [-3, -1.2, 0.5]) {
          const pose = { ...base, lean, twist };
          const at = { x: 4, y };
          const from = shoulderOf(pose, bones, 'armFront');
          const [, elbow, hand] = solveSkeleton(armTo(pose, bones, 'armFront', at, 1), bones).armFront;
          const line = Math.atan2(at.y - from.y, at.x - from.x);
          expect(Math.atan2(hand.y - from.y, hand.x - from.x)).toBeCloseTo(line, 5);
          expect(Math.atan2(hand.y - elbow.y, hand.x - elbow.x)).toBeCloseTo(line, 5);
        }
  });

  it('a near spot: the elbow folds and the hand is on it', () => {
    const from = shoulderOf(base, bones, 'armFront');
    const at = { x: from.x + 0.35, y: from.y + 0.1 };
    const hand = solveSkeleton({ ...base, armFront: limbTo(base, bones, 'armFront', at) }, bones).armFront[2];
    expect(hand.x).toBeCloseTo(at.x, 5);
    expect(hand.y).toBeCloseTo(at.y, 5);
  });

  it('part of the way is between the two, and none of the way changes nothing', () => {
    const at = { x: 4, y: -1.2 };
    expect(armTo(base, bones, 'armFront', at, 0)).toBe(base);
    const half = armTo(base, bones, 'armFront', at, 0.5).armFront;
    expect(half.bend).toBeCloseTo(0.95, 5);
  });
});
