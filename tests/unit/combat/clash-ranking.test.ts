import { describe, expect, it } from 'vitest';
import { BUILT_IN_LIBRARY } from '../../../src/characters/library';
import { loadCharacter } from '../../../src/characters/load';
import { clashFactor } from '../../../src/combat/clash';
import { clashEntry, clashShare, rankClash } from '../../../src/combat/clash-ranking';

const IDS = Object.values(BUILT_IN_LIBRARY.characters)
  .filter((c) => c.template !== undefined && c.capabilities.isPlayable && c.characterType === 'fighter')
  .map((c) => c.id);
const entries = IDS.map((id) => clashEntry(loadCharacter(id).def));

describe('Clash advantage ranking (spec 7.7 / 10.4)', () => {
  it('is derived from the real Clash formula and each fighter data, sorted strongest first', () => {
    const ranked = rankClash(entries);
    for (const e of ranked) expect(e.factor).toBeCloseTo(clashFactor(loadCharacter(e.id).def), 10);
    for (let i = 1; i < ranked.length; i++) expect(ranked[i - 1]!.factor).toBeGreaterThanOrEqual(ranked[i]!.factor);
    // Weight is shown for every fighter and comes from the character's own mass.
    for (const e of ranked) expect(e.weightKg).toBe(loadCharacter(e.id).def.body.massKg);
  });

  it('weight and martial art shift the odds but never decide a clash: no pairing is lopsided, and equal fighters are even', () => {
    for (const a of entries)
      for (const b of entries) {
        const share = clashShare(a, b);
        expect(share).toBeGreaterThan(0.38); // never an unwinnable matchup at equal tapping
        expect(share).toBeLessThan(0.62);
        if (a.id === b.id) expect(share).toBeCloseTo(0.5, 10);
      }
  });
});
