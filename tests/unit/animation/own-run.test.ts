import { describe, expect, it } from 'vitest';
import { type IdleStyle, runPose, sprintPose, walkPose } from '../../../src/animation/greybox-motion';
import { solveSkeleton } from '../../../src/animation/skeleton';

const BONES = { spine: 0.5, neck: 0.08, headRadius: 0.145, upperArm: 0.3, foreArm: 0.28, thigh: 0.44, shin: 0.44 };
const hands = (style: IdleStyle, gait: typeof runPose) =>
  Array.from({ length: 24 }, (_, i) => {
    const j = solveSkeleton(gait(i / 24, BONES, style), BONES);
    return [j.armFront[2].x - j.chest.x, j.armBack[2].x - j.chest.x] as const;
  });

describe('how they run (owner, 26/12/2026)', () => {
  for (const [name, gait] of [
    ['run', runPose],
    ['sprint', sprintPose],
  ] as const) {
    it(`${name}: Zanei keeps both arms streaming behind him; Riftwalker drives his forward and back`, () => {
      const [zanei, rift] = [hands('shade', gait), hands('rift', gait)];
      const front = (all: typeof zanei) => Math.max(...all.flat());
      expect(front(rift)).toBeGreaterThan(front(zanei) + 0.15);
      const swing = (all: typeof zanei) => Math.max(...all.map((h) => h[0])) - Math.min(...all.map((h) => h[0]));
      expect(swing(rift)).toBeGreaterThan(swing(zanei) + 0.15);
    });
  }

  it('Hexon swings both arms as he walks', () => {
    const all = hands('binder', walkPose);
    for (const arm of [0, 1] as const) {
      const xs = all.map((h) => h[arm]);
      expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(0.12);
    }
  });
});
