import { customSounds, type SoundEntry } from '../audio/custom-sounds';
import { ASSET_URL_DIR, parseManifest } from './asset-manifest';
import { images } from './image-store';

/**
 * Loads the assets every player gets through the last Public Save (B7): reads `custom-assets/manifest.json` from the site and hands the pictures (as site
 * addresses) and the sounds (as files) to the stores, which keep them under whatever an administrator has drafted on this device. A missing manifest, an
 * offline site or a broken file just leaves the built-in pictures and sounds; it never stops the game from starting.
 */
export function loadPublishedAssets(
  baseUrl: string = import.meta.env.BASE_URL,
  fetchImpl: typeof fetch = (u, i) => fetch(u, i),
): Promise<void> {
  loading = load(baseUrl, fetchImpl);
  return loading;
}

let loading: Promise<void> = Promise.resolve();

/** Resolves once the public pictures and sounds asked for at start-up have arrived (or failed to). */
export const publishedAssets = (): Promise<void> => loading;

async function load(baseUrl: string, fetchImpl: typeof fetch): Promise<void> {
  const dir = `${baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`}${ASSET_URL_DIR}`;
  try {
    const res = await fetchImpl(`${dir}/manifest.json`, { cache: 'no-cache' });
    if (!res.ok) return;
    const manifest = parseManifest(await res.text());
    images().setPublished(
      new Map(Object.entries(manifest.images).map(([slot, r]) => [slot, `${dir}/${r.file}`])),
      manifest.blank ?? [],
    );
    const sounds = new Map<string, { entry: SoundEntry; blob: Blob }>();
    await Promise.all(
      Object.entries(manifest.sounds).map(async ([id, r]) => {
        try {
          const f = await fetchImpl(`${dir}/${r.file}`);
          if (!f.ok) return;
          const blob = new Blob([await f.arrayBuffer()], { type: r.type });
          sounds.set(id, { entry: { name: r.file, type: r.type, size: r.bytes, at: 0, volume: r.volume }, blob });
        } catch {
          // This one sound stays the built-in one.
        }
      }),
    );
    customSounds().setPublished(sounds);
  } catch {
    // Offline or blocked: built-in assets.
  }
}
