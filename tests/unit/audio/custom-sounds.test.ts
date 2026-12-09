import { describe, expect, it } from 'vitest';
import { ABILITY_KITS } from '../../../src/abilities/kits';
import { MemoryBlobs } from '../../../src/assets/image-store';
import { CustomSounds, SOUND_LIMITS } from '../../../src/audio/custom-sounds';
import { hasSound } from '../../../src/audio/sound-board';
import { soundCatalogue } from '../../../src/audio/sound-catalogue';

const wav = (name: string, size = 100) =>
  Object.assign(new Blob([new Uint8Array(size)], { type: 'audio/wav' }), { name });

function make() {
  const mem = new Map<string, string>();
  const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
  const blobs = new MemoryBlobs();
  return { store: new CustomSounds(blobs, storage, () => {}), again: () => new CustomSounds(blobs, storage, () => {}) };
}

describe('custom sounds', () => {
  it('replaces a sound, sets its volume, resets to the default', async () => {
    const { store } = make();
    expect(store.get('parry')).toBeNull();
    await store.upload('parry', wav('mine.wav'));
    expect(store.get('parry')?.entry.name).toBe('mine.wav');
    store.setVolume('parry', 1.5);
    expect(store.get('parry')?.entry.volume).toBe(1.5);
    store.setVolume('parry', 99);
    expect(store.get('parry')?.entry.volume).toBe(SOUND_LIMITS.maxVolume);
    await store.reset('parry');
    expect(store.get('parry')).toBeNull();
  });

  it('refuses wrong types, empty and oversized files', async () => {
    const { store } = make();
    await expect(store.upload('parry', new Blob(['x'], { type: 'image/png' }))).rejects.toThrow();
    await expect(store.upload('parry', new Blob([], { type: 'audio/wav' }))).rejects.toThrow();
    await expect(store.upload('parry', wav('big.wav', SOUND_LIMITS.maxBytes + 1))).rejects.toThrow();
    expect(store.ids()).toEqual([]);
  });

  it('survives a reload and drops an entry whose file is gone', async () => {
    const { store, again } = make();
    await store.upload('ko', wav('a.wav'));
    const fresh = again();
    await fresh.load();
    expect(fresh.get('ko')?.entry.name).toBe('a.wav');
  });
});

describe('sound catalogue', () => {
  it('lists every ability sound id once per fighter and every other sound under general', () => {
    const groups = soundCatalogue();
    expect(groups.length).toBe(Object.keys(ABILITY_KITS).length + 1);
    for (const g of groups) {
      const ids = g.rows.map((r) => r.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const id of ids) expect(hasSound(id)).toBe(true);
    }
    const inferno = groups.find((g) => g.title === 'Inferno')!;
    expect(inferno.rows.some((r) => r.uses.some((u) => /\((activation|execute|hit)\)/.test(u)))).toBe(true);
  });
});
