import { describe, expect, it } from 'vitest';
import { DELETE_WORD, IMAGE_LIMITS, ImageStore, MemoryBlobs } from '../../../src/assets/image-store';

const png = (name: string, size = 100) =>
  Object.assign(new Blob([new Uint8Array(size)], { type: 'image/png' }), { name });

function make() {
  const mem = new Map<string, string>();
  const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
  let n = 0;
  const blobs = new MemoryBlobs();
  const mk = () =>
    new ImageStore(
      blobs,
      storage,
      () => `blob:${++n}`,
      () => {},
      () => {},
    );
  return { store: mk(), mk };
}

describe('ImageStore', () => {
  it('uploads, shows and keeps a history', async () => {
    const { store } = make();
    await store.upload('menu-background', png('a.png'));
    const second = await store.upload('menu-background', png('b.png'));
    const s = store.slot('menu-background');
    expect(s.history.map((v) => v.name)).toEqual(['b.png', 'a.png']);
    expect(s.active).toBe(second.id);
    expect(store.url('menu-background')).toMatch(/^blob:/);
  });

  it('restores an earlier version and can return to built-in', async () => {
    const { store } = make();
    const first = await store.upload('mode:battle', png('a.png'));
    await store.upload('mode:battle', png('b.png'));
    await store.restore('mode:battle', first.id);
    expect(store.slot('mode:battle').active).toBe(first.id);
    await store.useDefault('mode:battle');
    expect(store.url('mode:battle')).toBeNull();
    expect(store.slot('mode:battle').history).toHaveLength(2);
  });

  it('refuses to delete unless DELETE is typed exactly', async () => {
    const { store } = make();
    const v = await store.upload('mode:2v2', png('a.png'));
    await expect(store.remove('mode:2v2', v.id, 'delete')).rejects.toThrow();
    await expect(store.remove('mode:2v2', v.id, '')).rejects.toThrow();
    expect(store.slot('mode:2v2').history).toHaveLength(1);
    await store.remove('mode:2v2', v.id, DELETE_WORD);
    expect(store.slot('mode:2v2').history).toHaveLength(0);
    expect(store.slot('mode:2v2').active).toBeNull();
    expect(store.url('mode:2v2')).toBeNull();
  });

  it('rejects wrong types, big files and unknown slots', async () => {
    const { store } = make();
    await expect(store.upload('menu-background', new Blob(['x'], { type: 'image/gif' }))).rejects.toThrow();
    await expect(store.upload('menu-background', png('big.png', IMAGE_LIMITS.maxBytes + 1))).rejects.toThrow();
    await expect(store.upload('nope', png('a.png'))).rejects.toThrow();
  });

  it('caps the history but never drops the picture on show', async () => {
    const { store } = make();
    for (let i = 0; i < IMAGE_LIMITS.maxHistory + 3; i++) await store.upload('mode:tutorial', png(`p${i}.png`));
    const s = store.slot('mode:tutorial');
    expect(s.history).toHaveLength(IMAGE_LIMITS.maxHistory);
    expect(s.history[0]?.id).toBe(s.active);
  });

  it('survives a reload', async () => {
    const { store, mk } = make();
    const v = await store.upload('mode:hide-seek', png('a.png'));
    const again = mk();
    await again.load();
    expect(again.slot('mode:hide-seek').active).toBe(v.id);
    expect(again.url('mode:hide-seek')).toMatch(/^blob:/);
  });

  it('a game-mode button can show no picture, even with nothing uploaded, and it survives a reload', async () => {
    const { store, mk } = make();
    expect(store.isBlank('mode:parkour')).toBe(false);
    await store.useNone('mode:parkour');
    expect(store.isBlank('mode:parkour')).toBe(true);
    expect(store.url('mode:parkour')).toBeNull();
    const again = mk();
    await again.load();
    expect(again.isBlank('mode:parkour')).toBe(true);
    await expect(again.useNone('ability:x:a1')).rejects.toThrow();
  });

  it('a picture, a restore or "use built-in" ends the no-picture state', async () => {
    const { store } = make();
    await store.useNone('mode:2v2');
    await store.upload('mode:2v2', png('a.png'));
    expect(store.isBlank('mode:2v2')).toBe(false);
    await store.useNone('mode:2v2');
    expect(store.slot('mode:2v2').active).toBeNull();
    expect(store.isBlank('mode:2v2')).toBe(true);
    const id = store.slot('mode:2v2').history[0]!.id;
    await store.restore('mode:2v2', id);
    expect(store.isBlank('mode:2v2')).toBe(false);
    await store.useNone('mode:2v2');
    await store.useDefault('mode:2v2');
    expect(store.isBlank('mode:2v2')).toBe(false);
  });

  it('a public no-picture shows on every device until this device picks something else', async () => {
    const { store } = make();
    store.setPublished(new Map(), ['mode:tutorial']);
    expect(store.isBlank('mode:tutorial')).toBe(true);
    await store.useDefault('mode:tutorial');
    expect(store.isBlank('mode:tutorial')).toBe(false);
    store.setPublished(new Map([['mode:2v2', 'x.png']]), ['mode:2v2']);
    expect(store.isBlank('mode:2v2')).toBe(false); // a public picture wins over a stale no-picture entry
  });
});
