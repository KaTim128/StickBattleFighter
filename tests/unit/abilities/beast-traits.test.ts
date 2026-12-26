import { describe, expect, it } from 'vitest';
import { beastDeals, beastTakes } from '../../../src/abilities/beast-traits';
import { MIMIC_KIT } from '../../../src/data/abilities/mimic';

const trait = (slot: 'a1' | 'a2' | 'a3' | 'a4' | 'a5') => {
  const d = MIMIC_KIT[slot]!.delivery;
  if (d.type !== 'shift') throw new Error(slot);
  return d.trait;
};
const [gorilla, panther, crocodile, eagle, bear] = (['a1', 'a2', 'a3', 'a4', 'a5'] as const).map(trait);
const blow = { fromBehind: false, heavy: false, moving: false, attacking: false };

describe("Mimic's animals: strengths and weaknesses hold only on their condition", () => {
  it('gorilla: harder blows once cornered; open while attacking', () => {
    expect(beastDeals(gorilla, { hpShare: 0.9, onBackOrHelpless: false })).toBe(1);
    expect(beastDeals(gorilla, { hpShare: 0.3, onBackOrHelpless: false })).toBeGreaterThan(1);
    expect(beastTakes(gorilla, blow)).toBe(1);
    expect(beastTakes(gorilla, { ...blow, attacking: true })).toBeGreaterThan(1);
  });

  it('panther: ambushes a turned or helpless foe; frail against heavy blows', () => {
    expect(beastDeals(panther, { hpShare: 1, onBackOrHelpless: false })).toBe(1);
    expect(beastDeals(panther, { hpShare: 1, onBackOrHelpless: true })).toBeGreaterThan(1);
    expect(beastTakes(panther, { ...blow, heavy: true })).toBeGreaterThan(1);
  });

  it('crocodile: armoured in front, soft behind', () => {
    expect(beastTakes(crocodile, blow)).toBeLessThan(1);
    expect(beastTakes(crocodile, { ...blow, fromBehind: true })).toBeGreaterThan(1);
  });

  it('eagle, with the least health, is hard to hurt only while on the move', () => {
    expect(beastTakes(eagle, { ...blow, moving: true })).toBeLessThan(0.7);
    expect(beastTakes(eagle, blow)).toBeGreaterThan(1);
    expect(beastTakes(eagle, { ...blow, moving: true, attacking: true })).toBeGreaterThan(1);
  });

  it('bear: heavy blows barely bite, but it is slow to turn', () => {
    expect(beastTakes(bear, blow)).toBe(1);
    expect(beastTakes(bear, { ...blow, heavy: true })).toBeLessThan(1);
    expect(beastTakes(bear, { ...blow, fromBehind: true })).toBeGreaterThan(1);
  });
});
