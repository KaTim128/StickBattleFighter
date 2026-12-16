import { describe, expect, it } from 'vitest';
import { displayedRating, MIN_DISPLAYED_RATING } from '../../../src/characters/ratings';

describe('displayedRating (owner, 16/12/2026: a stat bar never shows less than 10)', () => {
  it('lifts anything below 10 to 10 and leaves the rest as the rounded value', () => {
    expect(MIN_DISPLAYED_RATING).toBe(10);
    expect(displayedRating(0)).toBe(10);
    expect(displayedRating(1)).toBe(10);
    expect(displayedRating(9.4)).toBe(10);
    expect(displayedRating(10.4)).toBe(10);
    expect(displayedRating(38.6)).toBe(39);
    expect(displayedRating(100)).toBe(100);
  });

  it('is display only: it returns a number and never touches the rating it was given', () => {
    const ratings = { speed: 0 };
    const shown = displayedRating(ratings.speed);
    expect(shown).toBe(10);
    expect(ratings.speed).toBe(0);
  });
});
