import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

/**
 * The PUBLIC config reaches the game (TD-194): the real server fight is built from it, so a Public Save changes what both phones fight with, and the local
 * layer (this browser's private Local Save) never does for an online fight. The bundled public file is replaced by a non-empty one for this test.
 */
vi.mock('../../../src/config/published', () => ({
  PUBLISHED_CONFIG: {
    version: 1,
    fighters: { inferno: { stats: { maxHp: 1777 }, abilities: { a1: { cooldownS: 0.7 } } } },
    settings: { 'clash.mashS': 5.5, 'throwing.reachM': 1.4 },
  },
}));

import type { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { effectiveOverrides, LOCAL_OVERRIDES_KEY, useLocalConfig } from '../../../src/characters/overrides';
import { applySettings, currentSetting, SETTING_DEFAULTS } from '../../../src/config/settings-registry';
import { FightSim } from '../../../src/online/fight-sim';
import { initPhysics } from '../../../src/physics/physics-world';

describe('the public config reaches the real fight', () => {
  beforeAll(async () => {
    await initPhysics();
  });
  afterAll(() => {
    applySettings({});
    useLocalConfig(true);
  });

  it('the server fights with the published stats, ability values and settings', async () => {
    const sim = await FightSim.create({ arena: 'colosseum', seats: [{ fighter: 'inferno' }, { fighter: 'shroud' }] });
    const scene = (sim as unknown as { scene: FightArenaScene }).scene;
    expect(scene.playerFighter.combatant.stats.maxHp).toBe(1777); // a stat change
    expect(scene.playerFighter.def.abilities?.a1.cooldownS).toBe(0.7); // an ability change
    expect(scene.dummyFighter.combatant.stats.maxHp).not.toBe(1777); // the other fighter is untouched
    expect(currentSetting('clash.mashS')).toBe(5.5); // a game setting
    expect(currentSetting('throwing.reachM')).toBe(1.4);
    expect(currentSetting('clash.cooldownS')).toBe(SETTING_DEFAULTS['clash.cooldownS']); // not published: built-in
    sim.dispose();
  }, 60_000);

  it("an online fight ignores this browser's local changes (both phones and the server play the same game)", () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
    });
    store.set(LOCAL_OVERRIDES_KEY, JSON.stringify({ inferno: { stats: { maxHp: 9999 } } }));
    useLocalConfig(true);
    expect(effectiveOverrides().inferno?.stats?.maxHp).toBe(9999); // a normal game: local over public
    expect(effectiveOverrides().inferno?.abilities?.a1?.cooldownS).toBe(0.7); // and the public values it does not change stay
    useLocalConfig(false);
    expect(effectiveOverrides().inferno?.stats?.maxHp).toBe(1777); // online: the public config only
    vi.unstubAllGlobals();
  });
});
