import { describe, expect, it } from 'vitest';
import { PREMIUM_SKINS } from '../../../src/rendering/premium-model';

describe('Gutrot keeps a heavy build with a slightly smaller belly (owner, 20/12/2026)', () => {
  const skin = PREMIUM_SKINS.rotten!;

  it('is still a big, heavy zombie: the belly and the heavy build stay', () => {
    expect(skin.heavyBuild).toBe(true);
    expect(skin.belly).toBeDefined();
    // A subtle trim from 0.95, never a slimming redesign.
    expect(skin.belly!.size).toBeGreaterThanOrEqual(0.88);
    expect(skin.belly!.size).toBeLessThan(0.95);
  });
});
