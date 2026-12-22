import { describe, expect, it } from 'vitest';
import { abilityPose } from '../../../src/animation/ability-poses';
import { solveSkeleton } from '../../../src/animation/skeleton';
import { stancePose } from '../../../src/animation/stance';
import { SELECT_STANCES } from '../../../src/data/presentation/select-stances';

const BONES = { spine: 0.52, neck: 0.075, headRadius: 0.15, upperArm: 0.31, foreArm: 0.29, thigh: 0.4, shin: 0.4 };
const base = stancePose(SELECT_STANCES.kahrok!, BONES, 0);

/** The throwing hand and shoulder; y is negative upwards, x positive forward. */
const at = (phase: 'windup' | 'recovery', progress: number) => {
  const s = solveSkeleton(abilityPose(base, 'spearThrow', phase, progress, false), BONES);
  const [shoulder, elbow, hand] = s.armFront;
  return { shoulder, elbow, hand, head: s.chest.y - BONES.neck - BONES.headRadius };
};

/** Owner (22/12/2026): the spear is swung overhead and downward like a badminton smash, not pushed or swept sideways. */
describe('spear smash', () => {
  it('cocks behind the head with the elbow high', () => {
    const p = at('windup', 0.6);
    expect(p.elbow.y).toBeLessThan(p.shoulder.y);
    expect(p.hand.x).toBeLessThan(p.elbow.x);
  });

  it('passes over the top of the head with the spear still in the hand, and lets go high in front', () => {
    const top = Math.min(...[0.7, 0.75, 0.8, 0.85, 0.9, 0.95].map((t) => at('windup', t).hand.y));
    expect(top).toBeLessThan(at('windup', 0.6).head);
    const release = at('windup', 1);
    expect(release.hand.x).toBeGreaterThan(release.shoulder.x + 0.25);
    expect(release.hand.y).toBeLessThan(release.shoulder.y - 0.2);
  });

  it('follows through downward in front', () => {
    const p = at('recovery', 0.3);
    expect(p.hand.y).toBeGreaterThan(p.shoulder.y + 0.2);
    expect(p.hand.x).toBeGreaterThan(p.shoulder.x);
  });
});
