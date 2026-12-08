import { afterEach, describe, expect, it } from 'vitest';
import { LOCAL_OVERRIDES_KEY } from '../../../src/characters/overrides';
import { ConfigStore, PENDING_CONFIG_KEY } from '../../../src/config/config-store';
import { cleanConfig, emptyConfig, type GameConfig } from '../../../src/config/game-config';
import { PENDING_TTL_MS } from '../../../src/config/pending-public';
import { applySettings } from '../../../src/config/settings-registry';
import { LoreStore } from '../../../src/lore/lore-store';

/**
 * Owner, 08/12/2026: "10 unpublished changes" stayed on screen after a successful Public Save. The baked `published.json` only changes after the site is
 * rebuilt, so the count must be taken against what was just published until then.
 */
class MemoryStorage {
  private m = new Map<string, string>();
  getItem(k: string): string | null {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.m.set(k, v);
  }
}
afterEach(() => applySettings({}));

const withHp = (n: number): GameConfig =>
  cleanConfig({ ...emptyConfig(), fighters: { inferno: { stats: { maxHp: n } } } });
const saveLocalHp = (storage: MemoryStorage, n: number): void =>
  storage.setItem(LOCAL_OVERRIDES_KEY, JSON.stringify({ inferno: { stats: { maxHp: n } } }));

describe('config: unpublished changes after a Public Save', () => {
  it('counts 0 right after publishing, still 0 after a reload, and 1 again for a new edit', () => {
    const storage = new MemoryStorage();
    const t = 1_000_000;
    saveLocalHp(storage, 1500);
    const store = new ConfigStore(emptyConfig(), storage, () => t);
    expect(store.localChanges()).toHaveLength(1);

    store.markPublished(withHp(1500)); // the Public Save went through; the site has not been rebuilt yet
    expect(store.localChanges()).toHaveLength(0);
    expect(store.hasLocalChanges()).toBe(false);
    expect(store.effective().fighters.inferno?.stats?.maxHp).toBe(1500); // this browser keeps playing the new value

    const reloaded = new ConfigStore(emptyConfig(), storage, () => t + 60_000); // a restart before the redeploy
    expect(reloaded.localChanges()).toHaveLength(0);

    saveLocalHp(storage, 1600); // a genuinely new edit is counted
    expect(reloaded.localChanges()).toHaveLength(1);
  });

  it('forgets the record once the rebuilt site contains it, and after the time limit', () => {
    const storage = new MemoryStorage();
    const t = 5_000_000;
    saveLocalHp(storage, 1500);
    new ConfigStore(emptyConfig(), storage, () => t).markPublished(withHp(1500));

    const rebuilt = new ConfigStore(withHp(1500), storage, () => t + 1000);
    expect(rebuilt.localChanges()).toHaveLength(0);
    expect(storage.getItem(PENDING_CONFIG_KEY)).toBe(''); // cleared: the baked file has it

    const old = new MemoryStorage();
    saveLocalHp(old, 1500);
    new ConfigStore(emptyConfig(), old, () => t).markPublished(withHp(1500));
    const late = new ConfigStore(emptyConfig(), old, () => t + PENDING_TTL_MS + 1); // the rebuild never came
    expect(late.localChanges()).toHaveLength(1); // the real difference shows again
  });

  it('a damaged record changes nothing', () => {
    const storage = new MemoryStorage();
    saveLocalHp(storage, 1500);
    storage.setItem(PENDING_CONFIG_KEY, '{not json');
    expect(new ConfigStore(emptyConfig(), storage).localChanges()).toHaveLength(1);
  });
});

describe('lore: unpublished texts after a Public Save', () => {
  const KEY = 'ability:shroud:desc';
  it('edits that were just published stop counting, new edits count, and the record expires', () => {
    const storage = new MemoryStorage();
    const t = 9_000_000;
    const lore = new LoreStore({}, storage, () => t);
    lore.setTemp(KEY, 'Death Mark lasts 4 seconds.', 'old');
    lore.setTemp('ability:voltar:desc', 'Another edit.', 'old');
    expect(lore.changes({})).toHaveLength(2);

    lore.markPublished({ [KEY]: 'Death Mark lasts 4 seconds.', 'ability:voltar:desc': 'Another edit.' });
    expect(lore.changes({})).toHaveLength(0);
    expect(new LoreStore({}, storage, () => t + 5000).changes({})).toHaveLength(0); // after a restart

    lore.setTemp(KEY, 'Death Mark lasts 3 seconds.', 'old');
    expect(lore.changes({}).map((c) => c.key)).toEqual([KEY]); // only the edit made after publishing

    expect(new LoreStore({}, storage, () => t + PENDING_TTL_MS + 1).changes({})).toHaveLength(2); // never rebuilt
  });
});
