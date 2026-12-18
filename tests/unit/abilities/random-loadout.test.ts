import { describe, expect, it } from 'vitest';
import {
  applyLoadout,
  DEFAULT_LOADOUT,
  equippedIds,
  randomLoadout,
  validLoadout,
} from '../../../src/abilities/loadout';
import { seededRandom } from '../../../src/combat/combatant';
import { CRAZELLA_KIT } from '../../../src/data/abilities/crazella';

describe('randomLoadout (owner, 18/12/2026)', () => {
  it('draws four different known abilities that the kit accepts', () => {
    const l = randomLoadout(CRAZELLA_KIT, seededRandom(7));
    expect(l.equipped).toHaveLength(4);
    expect(new Set(l.equipped).size).toBe(4);
    expect(validLoadout(CRAZELLA_KIT, l)).toBe(true);
    expect(equippedIds(applyLoadout(CRAZELLA_KIT, l))).toEqual([...l.equipped]);
  });

  it('is deterministic for a seed and varies across seeds', () => {
    const a = randomLoadout(CRAZELLA_KIT, seededRandom(3)).equipped.join();
    expect(randomLoadout(CRAZELLA_KIT, seededRandom(3)).equipped.join()).toBe(a);
    const seen = new Set<string>();
    for (let s = 1; s <= 40; s++) seen.add(randomLoadout(CRAZELLA_KIT, seededRandom(s)).equipped.join());
    expect(seen.size).toBeGreaterThan(5);
  });

  it('keeps the standard four for a kit with no fifth ability', () => {
    expect(randomLoadout({ ...CRAZELLA_KIT, a5: undefined }, seededRandom(1))).toBe(DEFAULT_LOADOUT);
  });
});
