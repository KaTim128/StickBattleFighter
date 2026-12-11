import { describe, expect, it } from 'vitest';
import { COUNTDOWN_HOLD_S, COUNTDOWN_STEP_S, FIGHT_INTRO } from '../../../src/app/scenes/fight-arena-scene';

// Owner, 13/12/2026: 3, 2, 1, FIGHT one second apart, then a half-second hold before anyone may move. One timeline drives the words and the voice.
describe('countdown timeline', () => {
  it('3, 2, 1 and FIGHT are exactly one second apart', () => {
    expect(COUNTDOWN_STEP_S).toBe(1);
    expect(FIGHT_INTRO.twoAtS - FIGHT_INTRO.threeAtS).toBeCloseTo(1, 9);
    expect(FIGHT_INTRO.oneAtS - FIGHT_INTRO.twoAtS).toBeCloseTo(1, 9);
    expect(FIGHT_INTRO.fightAtS - FIGHT_INTRO.oneAtS).toBeCloseTo(1, 9);
  });
  it('combat unlocks exactly 0.5 s after FIGHT appears', () => {
    expect(COUNTDOWN_HOLD_S).toBe(0.5);
    expect(FIGHT_INTRO.combatAtS - FIGHT_INTRO.fightAtS).toBeCloseTo(0.5, 9);
  });
});
