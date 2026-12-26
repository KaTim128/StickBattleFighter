import { describe, expect, it } from 'vitest';
import { PREMIUM_SKINS } from '../../../src/rendering/premium-model';

/** Owner, 26/12/2026: "make gutrot look better as a fat zombie" (supersedes the slight trim of the belly of 20/12/2026). */
describe('Gutrot is a fat zombie', () => {
  const skin = PREMIUM_SKINS.rotten!;

  it('keeps his heavy build and carries a belly larger than his chest', () => {
    expect(skin.heavyBuild).toBe(true);
    expect(skin.belly!.size).toBeGreaterThan(1);
    expect(skin.belly!.size).toBeLessThan(1.5); // his hands still have to clear it
  });
});
