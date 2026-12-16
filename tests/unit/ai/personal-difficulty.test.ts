import { describe, expect, it } from 'vitest';
import { personalDifficulty } from '../../../src/ai/fighter-brain';
import { DIFFICULTIES } from '../../../src/data/ai/difficulty';

const base = DIFFICULTIES.normal;
const profile = (aggression: number, reactionS: number) => ({ aggression, attackEveryS: 1.3, reactionS });

describe('personalDifficulty: the fighter AI settings change how it plays', () => {
  it('a slower reactionS than the reference stretches the level, a quicker one shortens it', () => {
    expect(personalDifficulty(base, profile(0.6, 0.5)).reactionS).toBeGreaterThan(base.reactionS * 1.9);
    expect(personalDifficulty(base, profile(0.6, 0.12)).reactionS).toBeLessThan(base.reactionS * 0.6);
    expect(personalDifficulty(base, profile(0.6, 0.25)).reactionS).toBeCloseTo(base.reactionS, 6);
  });
  it('higher aggression shortens the pauses between decisions, lower lengthens them, within a band', () => {
    const calm = personalDifficulty(base, profile(0, 0.25)).tempo;
    const hot = personalDifficulty(base, profile(1, 0.25)).tempo;
    expect(hot).toBeLessThan(base.tempo);
    expect(calm).toBeGreaterThan(base.tempo);
    expect(calm / base.tempo).toBeLessThanOrEqual(1.1 + 1e-9);
    expect(hot / base.tempo).toBeGreaterThanOrEqual(0.9 - 1e-9);
    expect(personalDifficulty(base, profile(0.6, 0.25)).tempo).toBeCloseTo(base.tempo, 6);
  });
  it('never makes the reaction time superhuman or frozen, however extreme the setting', () => {
    expect(personalDifficulty(base, profile(0.6, 0)).reactionS).toBeCloseTo(base.reactionS * 0.4, 6);
    expect(personalDifficulty(base, profile(0.6, 2)).reactionS).toBeCloseTo(base.reactionS * 2.5, 6);
  });
});
