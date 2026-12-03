import { describe, expect, it } from 'vitest';
import { difficultyFor, WATCHED_AI_DIFFICULTY } from '../../../src/data/ai/difficulty';

/** Owner, 04/12/2026: every fighter in a tournament battle between computer players uses Expert, whatever difficulty the player chose. */
describe('watched AI battles', () => {
  it('always use the Expert difficulty', () => {
    expect(WATCHED_AI_DIFFICULTY).toBe('expert');
    expect(difficultyFor(WATCHED_AI_DIFFICULTY).id).toBe('expert');
  });
});
