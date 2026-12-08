import { describe, expect, it } from 'vitest';
import { COUNTDOWN_HEARD_S } from '../../../src/data/audio/music';
import { phaseHeard, resolvePhase } from '../../../src/interface/fight-intro';

// Owner, 06/12/2026: the 3, 2, 1, FIGHT words must land with the voice. The words follow the audio clock, so each shows from the moment its word is heard.
describe('countdown words follow the voice', () => {
  it('shows each word from its heard time and not before', () => {
    const H = COUNTDOWN_HEARD_S;
    expect(phaseHeard(0)).toBe('lead-in');
    expect(phaseHeard(H.three - 0.001)).toBe('lead-in');
    expect(phaseHeard(H.three)).toBe('three');
    expect(phaseHeard(H.two - 0.001)).toBe('three');
    expect(phaseHeard(H.two)).toBe('two');
    expect(phaseHeard(H.one - 0.001)).toBe('two');
    expect(phaseHeard(H.one)).toBe('one');
    expect(phaseHeard(H.fight - 0.001)).toBe('one');
    expect(phaseHeard(H.fight)).toBe('fight');
    expect(phaseHeard(10)).toBe('fight');
  });

  it('heard times are in order and inside the 3.84 s clip', () => {
    const H = COUNTDOWN_HEARD_S;
    expect(H.three).toBeLessThan(H.two);
    expect(H.two).toBeLessThan(H.one);
    expect(H.one).toBeLessThan(H.fight);
    expect(H.fight).toBeLessThan(3.84);
  });
});

// Owner, 08/12/2026: FIGHT! stayed on screen after the battle began, because the voice clip kept "heard" at the fight word for ever.
describe('FIGHT! always goes away', () => {
  const H = COUNTDOWN_HEARD_S;
  it('once the scene intro is over, FIGHT! is held for a moment and then ends, however long the clip has played', () => {
    expect(resolvePhase('none', 'fight', H.fight + 5, 100)).toBe('fight'); // still being read
    expect(resolvePhase('none', 'fight', H.fight + 5, 600)).toBe('none'); // the hold is over
    expect(resolvePhase('none', 'fight', 3.8, 10_000)).toBe('none');
    expect(resolvePhase('none', 'fight', null, 600)).toBe('none');
  });
  it('a word still to come waits for the voice even when the scene intro is already over', () => {
    expect(resolvePhase('none', 'one', H.one + 0.1, 0)).toBe('one');
    expect(resolvePhase('none', 'one', H.fight, 0)).toBe('fight');
  });
  it('with no voice yet, the scene phase is used as it is', () => {
    expect(resolvePhase('two', 'three', null, 0)).toBe('two');
    expect(resolvePhase('none', 'none', null, 0)).toBe('none');
  });
});
