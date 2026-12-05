import { describe, expect, it } from 'vitest';
import { COUNTDOWN_HEARD_S } from '../../../src/data/audio/music';
import { phaseHeard } from '../../../src/interface/fight-intro';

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
