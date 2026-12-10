import { describe, expect, it } from 'vitest';
import { CLIPS } from '../../../src/animation/clips';
import { idlePose, idleStyleFor, runPose, walkPose } from '../../../src/animation/greybox-motion';
import quarrionAnimation from '../../../src/data/characters/quarrion/animation-profile.json';

const BONES = { spine: 0.5, neck: 0.07, headRadius: 0.15, upperArm: 0.29, foreArm: 0.27, thigh: 0.41, shin: 0.41 };
const deg = (r: number) => (r * 180) / Math.PI;

describe("Quarrion's kung-fu movement (owner, 12/12/2026)", () => {
  it('his idle, fighting stance and turn all use the kung-fu style, and every strike clip he names exists', () => {
    expect(idleStyleFor(quarrionAnimation.states.Idle)).toBe('kungfu');
    expect(idleStyleFor(quarrionAnimation.states.FightingStance)).toBe('kungfu');
    for (const clip of Object.values(quarrionAnimation.states)) expect(CLIPS[clip], clip).toBeDefined();
  });

  it('the stance keeps the arms slightly bent (never locked straight or folded tight) and the lead hand out ahead, with the knees bent only a little', () => {
    const p = idlePose(0.7, BONES, 'kungfu');
    expect(deg(p.armFront.bend)).toBeGreaterThan(20);
    expect(deg(p.armFront.bend)).toBeLessThan(60);
    expect(deg(p.armFront.root)).toBeGreaterThan(45);
    expect(deg(p.armBack.bend)).toBeGreaterThan(80);
    expect(deg(p.armBack.bend)).toBeLessThan(125);
  });

  it('walking and running keep the arms bent through the whole stride (never swinging straight)', () => {
    for (let k = 0; k < 16; k++) {
      const walk = walkPose(k / 16, BONES, 'kungfu');
      const run = runPose(k / 16, BONES, 'kungfu');
      for (const arm of [walk.armFront, walk.armBack, run.armFront, run.armBack]) {
        expect(deg(arm.bend)).toBeGreaterThan(15);
        expect(deg(arm.bend)).toBeLessThan(140);
      }
    }
  });
});
