import { describe, expect, it } from 'vitest';
import { Gallery } from '../../../src/assets/gallery';
import { MemoryBlobs } from '../../../src/assets/image-store';

/** Owner, 23/12/2026: imported pictures and sounds stay in a gallery of their own. */
describe('the asset gallery', () => {
  const memory = () => {
    const map = new Map<string, string>();
    return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) };
  };
  const sound = new File([new Uint8Array([1, 2, 3])], 'hit.ogg', { type: 'audio/ogg' });

  it('keeps one copy of a file, across a reload, until it is removed', async () => {
    const blobs = new MemoryBlobs();
    const storage = memory();
    const first = new Gallery(blobs, storage, () => {});
    const item = await first.add(sound);
    await first.add(sound, 'the same again');
    const again = new Gallery(blobs, storage, () => {});
    expect(again.items().map((i) => [i.kind, i.name])).toEqual([['sound', 'hit.ogg']]);
    expect((await again.file(item!.id))?.size).toBe(3);
    await again.remove(item!.id);
    expect(again.items()).toEqual([]);
    expect(blobs.size).toBe(0);
  });

  it('refuses what is neither a picture nor a sound', async () => {
    const g = new Gallery(new MemoryBlobs(), memory(), () => {});
    expect(await g.add(new File(['x'], 'a.txt', { type: 'text/plain' }))).toBeNull();
  });
});
