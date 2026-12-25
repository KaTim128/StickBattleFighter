import { describe, expect, it } from 'vitest';
import { ABILITY_KITS } from '../../../src/abilities/kits';
import { applyLoadout, DEFAULT_LOADOUT, equippedIds, validLoadout } from '../../../src/abilities/loadout';
import { exchanged } from '../../../src/interface/loadout-editor';

/** Open Zone, Customize Abilities (owner, 25/12/2026). */
describe('exchanging two places of a kit', () => {
  it('only ever moves the fighter’s own five abilities about, and leaves the ultimate alone', () => {
    for (const [id, kit] of Object.entries(ABILITY_KITS)) {
      if (!kit.a5) continue;
      const own = [...equippedIds(kit), kit.a5.id].sort();
      let l = DEFAULT_LOADOUT;
      for (const [a, b] of [
        [0, 4],
        [1, 3],
        [4, 2],
        [2, 2],
      ] as const) {
        l = exchanged(kit, l, a, b);
        expect(validLoadout(kit, l), id).toBe(true);
        const now = applyLoadout(kit, l);
        expect([...equippedIds(now), now.a5!.id].sort(), id).toEqual(own);
        expect(now.ult.id, id).toBe(kit.ult.id);
      }
    }
  });

  it('puts each of the two where the other was', () => {
    const kit = Object.values(ABILITY_KITS).find((k) => k.a5)!;
    const now = applyLoadout(kit, exchanged(kit, DEFAULT_LOADOUT, 0, 4));
    expect(now.a1.id).toBe(kit.a5!.id);
    expect(now.a5!.id).toBe(kit.a1.id);
    expect(now.a2.id).toBe(kit.a2.id);
  });
});
