import { describe, expect, it } from 'vitest';
import { idlePose, idleStyleFor } from '../../../src/animation/greybox-motion';
import { getUpFrame } from '../../../src/animation/reaction-poses';
import { guardPose, hurtPose, riseFrame } from '../../../src/animation/reaction-styles';
import type { BoneLengths } from '../../../src/animation/skeleton';
import rampage from '../../../src/data/characters/rampage/character.json';

const bones = rampage.rig.bones as BoneLengths;
const styles = [
  'heavyweight',
  'bruiser',
  'fourarm',
  'mage',
  'psychic',
  'kungfu',
  'silat',
  'cheer',
  'stalker',
  'samurai',
].map((s) => idleStyleFor(`proc.idle.${s}`));

describe('each style defends, is hurt and gets up in its own manner', () => {
  it('gives the styles different guards', () => {
    const base = idlePose(0, bones);
    const arms = styles.slice(0, 9).map((s) => JSON.stringify(guardPose(base, s).armFront));
    expect(new Set(arms).size).toBe(arms.length);
  });

  it('starts every rise lying where the fall left him and ends it standing in the stance', () => {
    for (const style of styles)
      for (const face of ['up', 'down'] as const) {
        const base = idlePose(0, bones, style);
        const start = riseFrame(base, 0, face, style);
        expect(start.tiltRad).toBeCloseTo(getUpFrame(base, 0, face).tiltRad, 5);
        expect(start.pose.lean).toBeCloseTo(getUpFrame(base, 0, face).pose.lean, 5);
        const end = riseFrame(base, 1, face, style);
        expect(end.tiltRad).toBeCloseTo(0, 5);
        expect(end.liftM).toBeCloseTo(0, 5);
        expect(end.pose.lean).toBeCloseTo(base.lean, 5);
      }
  });

  it('never jumps between two frames of a rise', () => {
    for (const style of styles)
      for (const face of ['up', 'down'] as const) {
        const base = idlePose(0, bones, style);
        for (let i = 1; i <= 100; i++) {
          const [a, b] = [riseFrame(base, (i - 1) / 100, face, style), riseFrame(base, i / 100, face, style)];
          expect(Math.abs(b.tiltRad - a.tiltRad)).toBeLessThan(0.15);
          expect(Math.abs(b.pose.lean - a.pose.lean)).toBeLessThan(0.15);
          expect(Math.abs(b.liftM - a.liftM)).toBeLessThan(0.06);
        }
      }
  });

  it('alternates the blows, and the heavy ones give less', () => {
    const base = idlePose(0, bones);
    const bend = (style: (typeof styles)[number], blow: number) => hurtPose(base, style, blow, 0).lean - base.lean;
    expect(bend('samurai', 0)).toBeGreaterThan(0);
    expect(bend('samurai', 1)).toBeLessThan(0);
    expect(bend('heavyweight', 0)).toBeLessThan(bend('samurai', 0));
  });
});
