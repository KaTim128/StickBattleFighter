import { describe, expect, it } from 'vitest';
import { CLIPS, strikePose } from '../../../src/animation/clips';
import { idlePose } from '../../../src/animation/greybox-motion';
import { hammerForm, secondHand, WRIST_REST_RAD, wieldPose } from '../../../src/animation/wield';
import { SHARD_BLADE_MOVESET } from '../../../src/data/abilities/shard-blade';
import { GREYBOX_STICKMAN } from '../../../src/data/fighters/greybox-stickman';

const DEG = 180 / Math.PI;
const base = wieldPose(idlePose(0, GREYBOX_STICKMAN.bones), 'blades', 1);
const hammer = SHARD_BLADE_MOVESET.moves['shard-hammer']!;
const total = hammer.windupS + hammer.activeS + hammer.recoveryS;

describe("Prismor's weapons are carried and swung (owner, 25/12/2026)", () => {
  it('on guard both blades point ahead of him and up', () => {
    for (const [arm, wrist] of [
      [base.armFront, base.wristFront],
      [base.armBack, base.wristBack],
    ] as const) {
      const points = (arm.root + arm.bend + (wrist ?? WRIST_REST_RAD)) * DEG;
      expect(points).toBeGreaterThan(90);
      expect(points).toBeLessThan(170);
    }
  });

  it('a cut goes from behind the shoulder to in front of him', () => {
    const clip = CLIPS['prism.blade-a'];
    if (clip?.kind !== 'strike') throw new Error('clip');
    const points = (p: typeof clip.strike) => (p.armFront!.root + p.armFront!.bend + p.wristFront!) * DEG;
    expect(points(clip.chamber)).toBeGreaterThan(220);
    expect(points(clip.strike)).toBeLessThan(90);
  });

  it('the hammer is whole before it falls, stays whole on the floor, and is gone at the end', () => {
    const k = (t: number) => hammerForm(t / total);
    expect(k(0)).toBe(0);
    for (const t of [hammer.windupS * 0.6, hammer.windupS, hammer.windupS + hammer.activeS])
      expect(k(t)).toBeCloseTo(1, 2);
    expect(k(total)).toBe(0);
  });

  it('the longsword and the hammer take both hands, the swords one each', () => {
    expect(secondHand('longsword', 1, 0)?.k).toBe(1);
    expect(secondHand('blades', 1, 1)?.k).toBe(1);
    expect(secondHand('blades', 1, 0)).toBeNull();
    expect(secondHand(null, 0, 0)).toBeNull();
  });

  it('the wrist moves smoothly all through a blow', () => {
    const clip = CLIPS['prism.hammer'];
    if (clip?.kind !== 'strike') throw new Error('clip');
    let last = strikePose(base, clip, 0, hammer).wristFront!;
    for (let i = 1; i <= 240; i++) {
      const now = strikePose(base, clip, i / 240, hammer).wristFront!;
      expect(Math.abs(now - last) * DEG).toBeLessThan(40);
      last = now;
    }
  });
});
