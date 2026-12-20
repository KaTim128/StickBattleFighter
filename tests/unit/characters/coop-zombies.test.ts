import { describe, expect, it } from 'vitest';
import { loadCharacter } from '../../../src/characters/load';
import { COOP_CHARACTER } from '../../../src/data/modes/coop-rules';

describe('co-op zombie kinds (TD-330)', () => {
  it('every kind that has a character loads and is an AI summon, not a playable fighter', () => {
    for (const id of Object.values(COOP_CHARACTER)) {
      const c = loadCharacter(id!);
      expect(c.def.id).toBe(id);
      expect(c.def.characterType).toBe('summon');
      expect(c.fellBack).toBeFalsy();
    }
  });
  it('the Crawler is small, fast and fragile; the Charger is heavy and slow to wind up', () => {
    const crawler = loadCharacter('zombie-crawler').def;
    const runner = loadCharacter('zombie-runner').def;
    const charger = loadCharacter('zombie-charger').def;
    const brute = loadCharacter('zombie-brute').def;
    expect(crawler.stats.maxHp).toBeLessThan(runner.stats.maxHp);
    expect(crawler.movement.maxSpeedMps).toBeGreaterThan(4);
    expect(charger.stats.maxHp).toBeGreaterThan(runner.stats.maxHp);
    expect(brute.stats.maxHp).toBeGreaterThan(charger.stats.maxHp);
    expect(charger.movement.maxSpeedMps).toBeLessThan(runner.movement.maxSpeedMps);
    // The ram is telegraphed (a long wind-up) and throws the victim far.
    const ram = charger.moves['charger-ram']!;
    expect(ram.windupS).toBeGreaterThanOrEqual(0.7);
    expect(ram.knockbackSpeedMps).toBeGreaterThan(brute.moves['brute-smash']!.knockbackSpeedMps);
  });
});
