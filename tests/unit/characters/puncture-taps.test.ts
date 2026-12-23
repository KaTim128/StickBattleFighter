import { describe, expect, it } from 'vitest';
import { BUILT_IN_LIBRARY } from '../../../src/characters/library';
import { resolveCharacter } from '../../../src/characters/resolve';

describe("Dr. Puncture's finger taps", () => {
  const def = resolveCharacter('puncture', BUILT_IN_LIBRARY);
  const moves = Object.values(def.attacks);

  it('never knock back and only now and then paralyse (5 %, owner 23/12/2026; it was 30 %)', () => {
    for (const id of ['poke-jab', 'poke-cross', 'poke-hook']) {
      const m = moves.find((a) => a.id === id)!;
      expect(m.knockbackSpeedMps).toBe(0);
      expect(m.paralyse).toEqual({ chance: 0.05, durationS: 1.5 });
    }
  });

  it('keep the heavy thrust a high-damage blow without paralysis', () => {
    const m = moves.find((a) => a.id === 'poke-thrust')!;
    expect(m.heavy).toBe(true);
    expect(m.damage).toBeGreaterThanOrEqual(55);
    expect(m.paralyse).toBeUndefined();
  });
});
