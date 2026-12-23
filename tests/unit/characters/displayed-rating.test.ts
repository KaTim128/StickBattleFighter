import { describe, expect, it } from 'vitest';
import { displayedRating, RATING_MAX, RATING_MIN, ratingFromScore } from '../../../src/characters/ratings';

/** Owner, 23/12/2026: stats run from 10 to 90 on bars out of 100, and going higher gets harder and harder. */
describe('the rating curve', () => {
  it('shows the middle of the scale as it is', () => {
    for (const score of [25, 40, 55, 70]) expect(ratingFromScore(score)).toBe(score);
  });

  it('never leaves 10 to 90, however weak or strong the number behind it', () => {
    for (const score of [-10_000, -100, 0, 100, 150, 1000, 10_000]) {
      expect(ratingFromScore(score)).toBeGreaterThanOrEqual(RATING_MIN);
      expect(ratingFromScore(score)).toBeLessThanOrEqual(RATING_MAX);
      expect(displayedRating(ratingFromScore(score))).toBeGreaterThanOrEqual(10);
      expect(displayedRating(ratingFromScore(score))).toBeLessThanOrEqual(90);
    }
  });

  it('keeps the order: a stronger number never rates lower', () => {
    for (let score = -50; score < 250; score++)
      expect(ratingFromScore(score + 1)).toBeGreaterThan(ratingFromScore(score));
  });

  it('makes every further point of rating cost more than the one before', () => {
    const scoreFor = (rating: number) => {
      let score = 70;
      while (ratingFromScore(score) < rating) score += 0.01;
      return score;
    };
    expect(scoreFor(75)).toBeCloseTo(81.5, 0);
    expect(scoreFor(80)).toBeCloseTo(97.7, 0);
    expect(scoreFor(85)).toBeCloseTo(125.5, 0);
    expect(scoreFor(89)).toBeCloseTo(189.8, 0);
  });
});
