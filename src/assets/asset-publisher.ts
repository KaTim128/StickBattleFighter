import { customSounds } from '../audio/custom-sounds';
import { DocPublisher, type PublishDone, type Reply } from '../config/publish-client';
import {
  type AssetManifest,
  type AssetRef,
  bytesToBase64,
  cleanManifest,
  emptyManifest,
  fileNameFor,
  sha256HexOfBytes,
} from './asset-manifest';
import { IMAGE_SLOTS, images } from './image-store';

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

/** What this device has drafted, as the manifest entries it would publish and the bytes behind them. */
export interface LocalAssets {
  readonly manifest: AssetManifest;
  readonly files: ReadonlyMap<string, string>;
}

/** Hash and package the drafts on this device (pictures that are on show, sound replacements with their volume). */
export async function gatherLocalAssets(): Promise<LocalAssets> {
  const imgs: Record<string, AssetRef> = {};
  const snds: Record<string, AssetRef & { volume: number }> = {};
  const files = new Map<string, string>();
  const take = async (blob: Blob): Promise<{ file: string; type: string; bytes: number } | null> => {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const file = fileNameFor(await sha256HexOfBytes(bytes), blob.type);
    if (!file) return null;
    files.set(file, bytesToBase64(bytes));
    return { file, type: blob.type, bytes: bytes.length };
  };
  for (const slot of images().slotIds()) {
    const blob = await images().activeBlob(slot);
    const ref = blob ? await take(blob) : null;
    if (ref) imgs[slot] = ref;
  }
  const blank = images()
    .slotIds()
    .filter((slot) => images().isBlank(slot) && !imgs[slot]);
  for (const id of customSounds().ids()) {
    const c = customSounds().get(id);
    const ref = c ? await take(c.blob) : null;
    if (c && ref) snds[id] = { ...ref, volume: c.entry.volume };
  }
  return { manifest: { version: 1, images: imgs, sounds: snds, ...(blank.length ? { blank } : {}) }, files };
}

/**
 * Public Save for the pictures and sounds. `current` also packages this device's drafts (hashing needs the async crypto API, so it happens here and the
 * gate's synchronous `build` can read the result); `publish` sends the manifest plus the bytes of only those files the public manifest does not have yet.
 */
export class AssetPublisher extends DocPublisher<AssetManifest> {
  local: LocalAssets = { manifest: emptyManifest(), files: new Map() };
  private publicFiles = new Set<string>();

  constructor(
    baseUrl: string | undefined,
    private readonly gather: () => Promise<LocalAssets> = gatherLocalAssets,
    fetchImpl?: FetchLike,
  ) {
    super(baseUrl, 'assets', cleanManifest, fetchImpl);
  }

  override async current(token: string): Promise<Reply<{ doc: AssetManifest; hash: string }>> {
    const r = await super.current(token);
    if (!r.ok) return r;
    this.local = await this.gather();
    this.publicFiles = new Set(
      [...Object.values(r.value.doc.images), ...Object.values(r.value.doc.sounds)].map((x) => x.file),
    );
    return r;
  }

  override async publish(
    token: string,
    doc: AssetManifest,
    expectedHash: string,
    label: string,
  ): Promise<Reply<PublishDone>> {
    const files: Record<string, string> = {};
    for (const ref of [...Object.values(doc.images), ...Object.values(doc.sounds)]) {
      const b64 = this.local.files.get(ref.file);
      if (!this.publicFiles.has(ref.file) && b64) files[ref.file] = b64;
    }
    const r = await this.call('publish', token, {
      method: 'POST',
      body: JSON.stringify({ manifest: doc, expectedHash, label, files }),
    });
    if (!r.ok) return r;
    return {
      ok: true,
      value: { commit: String(r.value.commit ?? ''), url: String(r.value.url ?? ''), hash: String(r.value.hash ?? '') },
    };
  }
}

/** Where the drafts differ from the public manifest: the next manifest (public plus drafts) and one line per change. */
export function planAssets(
  current: AssetManifest,
  local: AssetManifest,
): { next: AssetManifest; changes: { kind: 'picture' | 'sound'; id: string; what: 'new' | 'replaced' }[] } {
  const changes: { kind: 'picture' | 'sound'; id: string; what: 'new' | 'replaced' }[] = [];
  const images = { ...current.images };
  for (const [slot, ref] of Object.entries(local.images)) {
    if (images[slot]?.file === ref.file) continue;
    changes.push({ kind: 'picture', id: slot, what: images[slot] ? 'replaced' : 'new' });
    images[slot] = ref;
  }
  const sounds = { ...current.sounds };
  for (const [id, ref] of Object.entries(local.sounds)) {
    const was = sounds[id];
    if (was && was.file === ref.file && was.volume === ref.volume) continue;
    changes.push({ kind: 'sound', id, what: was ? 'replaced' : 'new' });
    sounds[id] = ref;
  }
  // A slot set to no picture takes its public picture away; a new picture for a slot takes it off the no-picture list.
  const blank = new Set(current.blank ?? []);
  for (const slot of local.blank ?? []) {
    if (blank.has(slot) && !images[slot]) continue;
    changes.push({ kind: 'picture', id: slot, what: images[slot] ? 'replaced' : 'new' });
    delete images[slot];
    blank.add(slot);
  }
  for (const slot of Object.keys(images)) blank.delete(slot);
  const list = [...blank].sort();
  return { next: { version: 1, images, sounds, ...(list.length ? { blank: list } : {}) }, changes };
}
