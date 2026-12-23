import { describe, expect, it } from 'vitest';
import { finalMaxSpeedMps } from '../../../src/characters/final-stats';
import { displayedRating, RATING_BAR_MAX, RATING_KEYS, ratingBarPercent } from '../../../src/characters/ratings';
import { resolveCharacter } from '../../../src/characters/resolve';
import { allPlayableFighters } from '../../../src/characters/roster';
import { publishedLibrary } from '../../../src/config/published-library';
import { DEFAULT_BINDINGS } from '../../../src/input/bindings';
import { fighterSheet } from '../../../src/interface/fighter-sheet';

/** Owner, 23/12/2026: no fighter reads 100 or fills a stat bar, and Dr. Puncture is only a little faster than Shroud. */
describe('selection screen stat bars', () => {
  const lib = publishedLibrary();
  it('are out of 100, and every fighter, published values included, sits from 10 to 90', () => {
    expect(RATING_BAR_MAX).toBe(100);
    for (const c of allPlayableFighters(lib)) {
      const ratings = fighterSheet(resolveCharacter(c.id, lib), 'desktop', DEFAULT_BINDINGS).ratings;
      for (const k of RATING_KEYS) {
        const shown = displayedRating(ratings[k]);
        expect(shown, `${c.id} ${k}`).toBeGreaterThanOrEqual(10);
        expect(shown, `${c.id} ${k}`).toBeLessThanOrEqual(90);
        expect(ratingBarPercent(shown)).toBeCloseTo(shown, 6);
      }
    }
  });
  it('Dr. Puncture is just faster than Shroud', () => {
    const speed = (id: string) => finalMaxSpeedMps(resolveCharacter(id, lib), false);
    expect(speed('puncture')).toBeGreaterThan(speed('shroud'));
    expect(speed('puncture') - speed('shroud')).toBeLessThanOrEqual(0.15);
  });
});
