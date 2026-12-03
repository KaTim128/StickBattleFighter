import { afterEach, describe, expect, it } from 'vitest';
import { BUILT_IN_LIBRARY } from '../../../src/characters/library';
import { LOCAL_OVERRIDES_KEY, withOverrides } from '../../../src/characters/overrides';
import { checkConfig } from '../../../src/config/config-check';
import { describeChanges, localToReach } from '../../../src/config/config-diff';
import { CHECKPOINTS_KEY, ConfigStore, LOCAL_SETTINGS_KEY } from '../../../src/config/config-store';
import {
  cleanConfig,
  emptyConfig,
  type GameConfig,
  mergeConfig,
  parseConfig,
  serializeConfig,
} from '../../../src/config/game-config';
import { applySettings, currentSetting, SETTING_DEFAULTS } from '../../../src/config/settings-registry';

class MemoryStorage {
  private m = new Map<string, string>();
  getItem(k: string): string | null {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.m.set(k, v);
  }
}

const cfg = (over: Partial<GameConfig>): GameConfig => ({ ...emptyConfig(), ...over });
const hp = (n: number): GameConfig => cfg({ fighters: { inferno: { stats: { maxHp: n } } } });
afterEach(() => applySettings({}));

describe('config layers (TD-194)', () => {
  it('cleanConfig keeps only known shapes, finite numbers and known settings', () => {
    const c = cleanConfig({
      version: 9,
      fighters: {
        inferno: {
          stats: { maxHp: 1100, bad: Number.NaN, 'x y': 1 },
          abilities: { a1: { cooldownS: 3 }, zz: { cooldownS: 1 } },
        },
        'BAD ID': { stats: { maxHp: 1 } },
      },
      settings: { 'clash.mashS': 5, 'clash.nope': 1, 'tournament.regulationS': 99999 },
      evil: '<script>',
    });
    expect(c).toEqual({
      version: 1,
      fighters: { inferno: { stats: { maxHp: 1100 }, abilities: { a1: { cooldownS: 3 } } } },
      settings: { 'clash.mashS': 5 },
    });
    expect(cleanConfig('nonsense')).toEqual(emptyConfig());
    expect(parseConfig('{ not json')).toEqual(emptyConfig());
  });

  it('serialises with sorted keys so the same config is always the same file', () => {
    const a = serializeConfig(cfg({ fighters: { b: { stats: { y: 1, x: 2 } }, a: { stats: { z: 1 } } } }));
    const b = serializeConfig(cfg({ fighters: { a: { stats: { z: 1 } }, b: { stats: { x: 2, y: 1 } } } }));
    expect(a).toBe(b);
    expect(a.endsWith('}\n')).toBe(true);
  });

  it('a local field wins over the public one; fields only the public config has stay', () => {
    const merged = mergeConfig(
      cfg({ fighters: { inferno: { stats: { maxHp: 1100, power: 2 } } }, settings: { 'clash.mashS': 5 } }),
      cfg({ fighters: { inferno: { stats: { maxHp: 900 } } }, settings: { 'clash.cooldownS': 3 } }),
    );
    expect(merged.fighters.inferno?.stats).toEqual({ maxHp: 900, power: 2 });
    expect(merged.settings).toEqual({ 'clash.mashS': 5, 'clash.cooldownS': 3 });
  });

  it('the merged config really changes the fighters (and a bad change is refused, not applied)', () => {
    const good = withOverrides(BUILT_IN_LIBRARY, hp(1234).fighters);
    expect(good.library.stats[BUILT_IN_LIBRARY.characters.inferno!.profiles.stats]!.maxHp).toBe(1234);
    expect(checkConfig(hp(1234))).toEqual([]);
    expect(checkConfig(cfg({ fighters: { ghost: { stats: { maxHp: 5 } } } }))[0]).toMatch(/Unknown fighter/);
    expect(checkConfig(cfg({ fighters: { inferno: { stats: { maxHp: -5 } } } })).length).toBeGreaterThan(0);
    expect(checkConfig(cfg({ fighters: { inferno: { abilities: { a1: { cooldownS: 50000 } } } } }))[0]).toMatch(
      /between 0 and/,
    );
  });

  it('settings change the data the game reads, and applying none puts every built-in value back', () => {
    const built = currentSetting('clash.mashS');
    expect(applySettings({ 'clash.mashS': 6, 'clash.mashS-typo': 1, 'tournament.regulationS': 1 })).toBe(1); // out of range ignored
    expect(currentSetting('clash.mashS')).toBe(6);
    expect(currentSetting('tournament.regulationS')).toBe(SETTING_DEFAULTS['tournament.regulationS']);
    applySettings({});
    expect(currentSetting('clash.mashS')).toBe(built);
  });
});

describe('describing changes in words', () => {
  it('lists each changed value with its fighter, ability, label, old and new value', () => {
    const rows = describeChanges(
      emptyConfig(),
      cfg({
        fighters: { inferno: { stats: { maxHp: 1100 }, abilities: { a1: { cooldownS: 3 } } } },
        settings: { 'clash.mashS': 6 },
      }),
    );
    const hpRow = rows.find((r) => r.field.startsWith('Health'))!;
    expect(hpRow.scope).toContain('Stats');
    expect(hpRow.to).toBe('1100');
    expect(Number(hpRow.from)).toBe(BUILT_IN_LIBRARY.stats[BUILT_IN_LIBRARY.characters.inferno!.profiles.stats]!.maxHp);
    const cd = rows.find((r) => r.field === 'Cooldown (s)')!;
    expect(cd.scope).toMatch(/Ability 1: /);
    expect(cd.to).toBe('3');
    expect(rows.find((r) => r.kind === 'setting')).toMatchObject({ scope: 'Punch Clash', to: '6' });
  });

  it('compares whole games: a value equal on both sides is not a change, and a value back to built-in is one against a public change', () => {
    const builtIn = BUILT_IN_LIBRARY.stats[BUILT_IN_LIBRARY.characters.inferno!.profiles.stats]!.maxHp;
    expect(describeChanges(hp(1100), hp(1100))).toEqual([]);
    expect(describeChanges(emptyConfig(), hp(builtIn))).toEqual([]);
    const back = describeChanges(hp(1100), emptyConfig());
    expect(back).toHaveLength(1);
    expect([back[0]!.from, back[0]!.to]).toEqual(['1100', String(builtIn)]);
  });

  it('localToReach gives the local layer that turns the public game into any target, including back to built-in', () => {
    const builtIn = BUILT_IN_LIBRARY.stats[BUILT_IN_LIBRARY.characters.inferno!.profiles.stats]!.maxHp;
    const pub = cfg({ fighters: { inferno: { stats: { maxHp: 1100, power: 2 } } }, settings: { 'clash.mashS': 6 } });
    const target = cfg({ fighters: { inferno: { stats: { maxHp: 1100 } } } });
    const local = localToReach(pub, target);
    const reached = mergeConfig(pub, local);
    expect(describeChanges(reached, target)).toEqual([]);
    expect(local.fighters.inferno?.stats?.maxHp).toBeUndefined(); // equal already
    expect(local.fighters.inferno?.stats?.power).toBe(
      BUILT_IN_LIBRARY.stats[BUILT_IN_LIBRARY.characters.inferno!.profiles.stats]!.power,
    );
    expect(local.settings['clash.mashS']).toBe(SETTING_DEFAULTS['clash.mashS']);
    expect(builtIn).toBeGreaterThan(0);
  });
});

describe('Local Save: private, restorable, never published', () => {
  const store = (pub = emptyConfig()) => {
    const storage = new MemoryStorage();
    return { s: new ConfigStore(pub, storage), storage };
  };

  it('local settings are kept only where they differ from the public value, applied to the game, and checkpointed', () => {
    const { s, storage } = store(cfg({ settings: { 'clash.mashS': 5 } }));
    s.saveLocalSettings({ 'clash.mashS': 5, 'clash.cooldownS': 7 });
    expect(JSON.parse(storage.getItem(LOCAL_SETTINGS_KEY)!)).toEqual({ 'clash.cooldownS': 7 });
    expect(currentSetting('clash.cooldownS')).toBe(7);
    expect(currentSetting('clash.mashS')).toBe(5); // the public value
    expect(s.checkpoints().map((c) => c.label)).toEqual(['Local Save: Game settings']);
    expect(s.localChanges().map((r) => r.to)).toEqual(['7']);
  });

  it('fighter changes saved by the fighter screen (same storage key) are part of the local layer', () => {
    const { s, storage } = store();
    storage.setItem(LOCAL_OVERRIDES_KEY, JSON.stringify({ inferno: { stats: { maxHp: 1500 } } }));
    expect(s.hasLocalChanges()).toBe(true);
    expect(s.effective().fighters.inferno?.stats?.maxHp).toBe(1500);
    expect(s.publicConfig().fighters).toEqual({});
  });

  it('checkpoints skip an unchanged save, are capped, and restoring one is itself undoable', () => {
    const { s, storage } = store();
    storage.setItem(LOCAL_OVERRIDES_KEY, JSON.stringify({ inferno: { stats: { maxHp: 1500 } } }));
    const first = s.checkpoint('one')!;
    expect(s.checkpoint('same again')).toBeNull();
    storage.setItem(LOCAL_OVERRIDES_KEY, JSON.stringify({ inferno: { stats: { maxHp: 1600 } } }));
    s.checkpoint('two');
    storage.setItem(LOCAL_OVERRIDES_KEY, JSON.stringify({ inferno: { stats: { maxHp: 1700 } } })); // a state never checkpointed
    expect(s.restoreCheckpoint(first.id)).toBe(true);
    expect(s.local().fighters.inferno?.stats?.maxHp).toBe(1500);
    const labels = s.checkpoints().map((c) => c.label);
    expect(labels).toContain('Before restoring a checkpoint'); // the unsaved 1700 state was kept before the restore
    const before = s.checkpoints().find((c) => c.label === 'Before restoring a checkpoint')!;
    s.restoreCheckpoint(before.id);
    expect(s.local().fighters.inferno?.stats?.maxHp).toBe(1700);
    expect(s.restoreCheckpoint('nope')).toBe(false);
    for (let i = 0; i < 40; i++) {
      storage.setItem(LOCAL_OVERRIDES_KEY, JSON.stringify({ inferno: { stats: { maxHp: 2000 + i } } }));
      s.checkpoint(`n${i}`);
    }
    expect(s.checkpoints().length).toBe(30);
    expect(JSON.parse(storage.getItem(CHECKPOINTS_KEY)!).length).toBe(30);
  });

  it('discard puts the game back on the public config and keeps what it threw away', () => {
    const { s, storage } = store(hp(1100));
    storage.setItem(LOCAL_OVERRIDES_KEY, JSON.stringify({ inferno: { stats: { maxHp: 1500 } } }));
    s.discardLocal();
    expect(s.hasLocalChanges()).toBe(false);
    expect(s.effective().fighters.inferno?.stats?.maxHp).toBe(1100);
    expect(s.checkpoints().at(-1)!.config.fighters.inferno?.stats?.maxHp).toBe(1500);
  });

  it('loading an earlier public version makes it local only: the public config is untouched and nothing is sent anywhere', () => {
    const { s } = store(hp(1100));
    s.loadPublicVersion(emptyConfig(), 'first version');
    expect(s.publicConfig()).toEqual(hp(1100));
    expect(describeChanges(s.effective(), emptyConfig())).toEqual([]);
    expect(s.hasLocalChanges()).toBe(true);
  });

  it('pruneLocal drops local values the public config now has (after a Public Save has deployed)', () => {
    const { s, storage } = store(hp(1100));
    storage.setItem(LOCAL_OVERRIDES_KEY, JSON.stringify({ inferno: { stats: { maxHp: 1100, power: 2 } } }));
    expect(s.pruneLocal()).toBe(1);
    expect(s.local().fighters.inferno?.stats).toEqual({ power: 2 });
  });

  it('is built from a storage object alone: it cannot send anything (no fetch exists for it to call)', () => {
    const real = globalThis.fetch;
    globalThis.fetch = (() => {
      throw new Error('Local Save must never touch the network');
    }) as typeof fetch;
    try {
      const { s } = store();
      s.saveLocalSettings({ 'clash.mashS': 6 });
      s.checkpoint('x');
      s.discardLocal();
      s.pruneLocal();
    } finally {
      globalThis.fetch = real;
    }
  });
});
