import { describe, expect, it } from 'vitest';
import { categoryOfKey, filterItems, type SaveItem } from '../../../src/admin/local-saves';
import { ConfigStore } from '../../../src/config/config-store';
import { emptyConfig } from '../../../src/config/game-config';
import { LoreStore } from '../../../src/lore/lore-store';

/** Local Saves Only (owner, 24/12/2026): held changes stay on the device, survive a reload and are never publishable. */
function memory(): Pick<Storage, 'getItem' | 'setItem'> {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
}
const LOCAL = 'stickman-arena.fighter-overrides.v1';
const HP = 'inferno|stats||maxHp';
const SPEED = 'inferno|stats||movement.maxSpeedMps';

function setup() {
  const storage = memory();
  storage.setItem(LOCAL, JSON.stringify({ inferno: { stats: { maxHp: 1234, 'movement.maxSpeedMps': 6.5 } } }));
  const open = () => new ConfigStore(emptyConfig(), storage);
  return { storage, open, store: open() };
}
const keys = (rows: readonly { key: string }[]) => rows.map((r) => r.key).sort();

describe('Local Saves Only: game config', () => {
  it('moves a change out of the review list and the publishable layer, without copying or losing it', () => {
    const { store, open, storage } = setup();
    const before = storage.getItem(LOCAL);
    store.hold([HP]);
    for (const s of [store, open()]) {
      expect(keys(s.localChanges())).toEqual([SPEED]);
      expect(keys(s.heldChanges())).toEqual([HP]);
      expect(s.publishableLocal().fighters.inferno?.stats).toEqual({ 'movement.maxSpeedMps': 6.5 });
      expect(s.effective().fighters.inferno?.stats?.maxHp).toBe(1234);
    }
    expect(storage.getItem(LOCAL)).toBe(before);
    store.release([HP]);
    expect(keys(store.localChanges())).toEqual([HP, SPEED]);
    expect(store.heldChanges()).toEqual([]);
    expect(store.publishableLocal().fighters.inferno?.stats?.maxHp).toBe(1234);
  });

  it('keeps held values through discard, checkpoint restore, a loaded version and a preset', () => {
    const { store, storage } = setup();
    const cp = store.checkpoint('both')!;
    store.hold([HP]);
    store.discardLocal();
    expect(store.localChanges()).toEqual([]);
    expect(keys(store.heldChanges())).toEqual([HP]);
    store.restoreCheckpoint(cp.id);
    expect(keys(store.localChanges())).toEqual([SPEED]);
    store.loadPublicVersion(emptyConfig(), 'old');
    expect(keys(store.heldChanges())).toEqual([HP]);
    store.preservingHeld(() => storage.setItem(LOCAL, '{}'));
    expect(keys(store.heldChanges())).toEqual([HP]);
  });

  it('forgets the mark once the value itself is reset, so a later edit is not held by surprise', () => {
    const { store, storage } = setup();
    store.hold([HP]);
    storage.setItem(LOCAL, '{}');
    expect(store.heldChanges()).toEqual([]);
    storage.setItem(LOCAL, JSON.stringify({ inferno: { stats: { maxHp: 1500 } } }));
    expect(keys(store.localChanges())).toEqual([HP]);
  });
});

describe('Local Saves Only: lore', () => {
  it('holds a lore edit back from publishing and keeps it through a reset and a reload', () => {
    const storage = memory();
    const lore = new LoreStore({}, storage);
    lore.setTemp('fighter:inferno:bio', 'held text', '');
    lore.setTemp('fighter:aqua:bio', 'public text', '');
    lore.hold(['fighter:inferno:bio']);
    const again = new LoreStore({}, storage);
    expect(again.changes({}).map((c) => c.key)).toEqual(['fighter:aqua:bio']);
    expect(Object.keys(again.publishableEntries())).toEqual(['fighter:aqua:bio']);
    again.resetTemp();
    expect(again.heldChanges({}).map((c) => c.to)).toEqual(['held text']);
    again.release(['fighter:inferno:bio']);
    expect(again.changes({})).toHaveLength(1);
  });
});

describe('Local Saves Only: categories and search', () => {
  it('files each kind of change and finds it by fighter, ability, setting or category', () => {
    expect(categoryOfKey(HP)).toBe('Stats');
    expect(categoryOfKey('inferno|abilities|a1|cooldownS')).toBe('Abilities');
    expect(categoryOfKey('inferno|abilities|a1|payload.burn.dps')).toBe('Effects');
    expect(categoryOfKey('inferno|abilities|a1|name')).toBe('Lore');
    expect(categoryOfKey('inferno|definition||rig.colour')).toBe('Appearance');
    expect(categoryOfKey('inferno|moves|jab|startupS')).toBe('Animations');
    expect(categoryOfKey('|setting||someRule')).toBe('Other');
    const item = (scope: string, category: SaveItem['category']): SaveItem => ({
      id: scope,
      scope,
      field: 'Cooldown (s)',
      from: '5',
      to: '7',
      category,
    });
    const items = [item('Inferno · Ability 1: Fire Beam', 'Abilities'), item('Aqua · Stats', 'Stats')];
    expect(filterItems(items, 'fire cooldown', 'All')).toHaveLength(1);
    expect(filterItems(items, 'aqua', 'Abilities')).toHaveLength(0);
    expect(filterItems(items, '', 'Stats').map((i) => i.scope)).toEqual(['Aqua · Stats']);
  });
});
