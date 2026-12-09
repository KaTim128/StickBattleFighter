import { describe, expect, it } from 'vitest';
import {
  bytesToBase64,
  cleanManifest,
  emptyManifest,
  fileNameFor,
  sha256HexOfBytes,
} from '../../../src/assets/asset-manifest';
import { AssetPublisher, type LocalAssets, planAssets } from '../../../src/assets/asset-publisher';
import { ImageStore, images, MemoryBlobs } from '../../../src/assets/image-store';
import { loadPublishedAssets } from '../../../src/assets/published-assets';
import { CustomSounds, customSounds } from '../../../src/audio/custom-sounds';

const PNG = (n = 0) =>
  Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...Array.from({ length: 16 + n }, (_, i) => i)]);
const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe('published layer under local drafts', () => {
  it('a slot shows its draft, else the public picture, else the built-in', async () => {
    const store = new ImageStore(
      new MemoryBlobs(),
      mem(),
      () => 'blob:draft',
      () => undefined,
      () => undefined,
    );
    expect(store.url('mode:battle')).toBeNull();
    store.setPublished(new Map([['mode:battle', '/custom-assets/a.png']]));
    expect(store.url('mode:battle')).toBe('/custom-assets/a.png');
    await store.upload('mode:battle', Object.assign(new Blob([PNG()], { type: 'image/png' }), { name: 'x.png' }));
    expect(store.url('mode:battle')).toBe('blob:draft');
    expect(await store.activeBlob('mode:battle')).not.toBeNull();
    expect(await store.activeBlob('mode:tutorial')).toBeNull();
  });

  it('a sound uses its draft, else the public file', async () => {
    const sounds = new CustomSounds(new MemoryBlobs(), mem(), () => undefined);
    expect(sounds.get('clash-start')).toBeNull();
    const pub = { entry: { name: 'p', type: 'audio/ogg', size: 1, at: 0, volume: 1.2 }, blob: new Blob(['x']) };
    sounds.setPublished(new Map([['clash-start', pub]]));
    expect(sounds.get('clash-start')?.entry.volume).toBe(1.2);
    expect(sounds.playableIds()).toEqual(['clash-start']);
    await sounds.upload('clash-start', Object.assign(new Blob(['y'], { type: 'audio/ogg' }), { name: 'mine.ogg' }));
    expect(sounds.get('clash-start')?.entry.name).toBe('mine.ogg');
  });

  it('loads the public manifest from the site and tolerates a missing one', async () => {
    const ref = {
      file: fileNameFor(await sha256HexOfBytes(PNG()), 'image/png')!,
      type: 'image/png',
      bytes: PNG().length,
    };
    const manifest = JSON.stringify({ version: 1, images: { 'mode:battle': ref }, sounds: {} });
    const urls: string[] = [];
    await loadPublishedAssets('/game/', (async (u: string) => {
      urls.push(u);
      return new Response(manifest);
    }) as unknown as typeof fetch);
    expect(urls[0]).toBe('/game/custom-assets/manifest.json');
    expect(images().url('mode:battle')).toBe(`/game/custom-assets/${ref.file}`);
    await loadPublishedAssets('/', (async () => new Response('', { status: 404 })) as unknown as typeof fetch); // keeps what it had
    expect(images().url('mode:battle')).toBe(`/game/custom-assets/${ref.file}`);
    await loadPublishedAssets('/', (async () => {
      throw new Error('offline');
    }) as unknown as typeof fetch);
    images().setPublished(new Map());
    customSounds().setPublished(new Map());
  });
});

describe('planning an asset Public Save', () => {
  const ref = (c: string) => ({ file: `${c.repeat(64)}.png`, type: 'image/png', bytes: 9 });
  it('lists only what differs and keeps the rest of the public manifest', () => {
    const current = cleanManifest({ images: { 'mode:battle': ref('a'), 'mode:tutorial': ref('b') } });
    const local = cleanManifest({
      images: { 'mode:battle': ref('c'), 'mode:tutorial': ref('b'), 'mode:2v2': ref('d') },
    });
    const { next, changes } = planAssets(current, local);
    expect(changes).toEqual([
      { kind: 'picture', id: 'mode:battle', what: 'replaced' },
      { kind: 'picture', id: 'mode:2v2', what: 'new' },
    ]);
    expect(Object.keys(next.images).sort()).toEqual(['mode:2v2', 'mode:battle', 'mode:tutorial']);
    expect(planAssets(next, local).changes).toEqual([]);
  });

  it('sends the bytes of new files only', async () => {
    const bytes = PNG(1);
    const file = fileNameFor(await sha256HexOfBytes(bytes), 'image/png')!;
    const have = { file: `${'e'.repeat(64)}.png`, type: 'image/png', bytes: 9 };
    const sent: Record<string, unknown>[] = [];
    const local: LocalAssets = {
      manifest: cleanManifest({ images: { 'mode:battle': { file, type: 'image/png', bytes: bytes.length } } }),
      files: new Map([[file, bytesToBase64(bytes)]]),
    };
    const pub = new AssetPublisher('https://w.test', async () => local, (async (_url: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        sent.push(JSON.parse(String(init.body)));
        return Response.json({ ok: true, commit: 'c1', url: 'u', hash: 'h' });
      }
      return Response.json({
        ok: true,
        manifest: { version: 1, images: { 'mode:tutorial': have }, sounds: {} },
        hash: 'h0',
      });
    }) as unknown as typeof fetch);
    const cur = await pub.current('tok');
    expect(cur.ok).toBe(true);
    const plan = planAssets(cur.ok ? cur.value.doc : emptyManifest(), pub.local.manifest);
    const done = await pub.publish('tok', plan.next, 'h0', 'x');
    expect(done.ok).toBe(true);
    expect(Object.keys(sent[0]!.files as object)).toEqual([file]); // the file already public is not re-sent
  });
});
