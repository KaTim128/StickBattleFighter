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
  return { shoulder, elbow, hand, free: s.armBack[2] };
};

/** Owner (22/12/2026, four-pose reference): aim, wind-up, overhead release straight ahead, follow-through. */
describe('spear throw', () => {
  it('aims with the hand behind the head at head height and the free hand pointing at the target', () => {
    const p = at('windup', 0.29);
    expect(p.hand.x).toBeLessThan(p.shoulder.x);
    expect(p.hand.y).toBeLessThan(p.shoulder.y - 0.1);
    expect(p.free.x).toBeGreaterThan(p.shoulder.x + 0.45);
  });

  it('winds up further back than the aim', () => {
    expect(at('windup', 0.55).hand.x).toBeLessThan(at('windup', 0.29).hand.x - 0.05);
  });

  it('comes over the top and releases straight out in front', () => {
    const top = Math.min(...[0.65, 0.7, 0.75, 0.8, 0.85, 0.9].map((t) => at('windup', t).hand.y));
    expect(top).toBeLessThan(at('windup', 0.55).shoulder.y - 0.3);
    const release = at('windup', 1);
    expect(release.hand.x).toBeGreaterThan(release.shoulder.x + 0.45);
    expect(Math.abs(release.hand.y - release.shoulder.y)).toBeLessThan(0.2);
  });

  it('follows through with the throwing arm hanging down in front', () => {
    const p = at('recovery', 0.3);
    expect(p.hand.y).toBeGreaterThan(p.shoulder.y + 0.35);
    expect(p.hand.x).toBeGreaterThan(p.shoulder.x);
  });
});
