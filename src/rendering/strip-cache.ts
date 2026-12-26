import type { IdleStrip } from './portraits';

/**
 * A browser-side cache of the fighter-select idle strips (owner plan S1, 25/11/2026). Drawing them is the slowest thing on the select
 * screen (a GPU read-back per fighter), and a page reload threw all of it away. Each strip is kept in IndexedDB under a key made from
 * the fighter's id, a hash of everything that changes how it is drawn (its definition and select stance) and the renderer version, so
 * an edited fighter or a changed renderer is simply a cache miss. Every call fails soft: no IndexedDB (private mode) means no cache.
 */

/** Bump when the strip drawing itself changes in a way the fighter's data does not show. */
export const STRIP_RENDERER_VERSION = 35; // 35: hands with fingers (26/12/2026). 34: new routines, Necro's aura skull, no loose outlines on foreshortened limbs (26/12/2026). 33: a wider select-screen window at the same scale (26/12/2026). 32: new resting arms and carried weapons (25/12/2026). 31: select-screen arms on smooth curves, twice the pictures (25/12/2026). 30: flat paints, cut shadows, hatching and pen lines (25/12/2026). 29: textures and shading back on the 2D stickmen, the old man's head, finer lines on him and on bones (25/12/2026). 28: stickmen as flat ink art (25/12/2026). 27: new runs, muscles, grips, skeletons and no eyes (25/12/2026). 26: select-screen routines and auras, frames in rows (25/12/2026). 25: painted light, new hoods, Prismor without his hammer (25/12/2026). 23: held items are solid models (25/12/2026). 22: the light in both of the Sorcerer's hands (25/12/2026). 21: the inked graphic-novel look (25/12/2026). 20: solid 3D bodies (25/12/2026). 19: Riftwalker's relaxed showcase pose with an idle portal (24/12/2026). 18: Kenshiro's scabbard stays on his hip with the sword drawn (23/12/2026). 16: Kahrok without the pale chest feathers, tomahawk gripped upright, coloured backdrops for Kahrok and Dr. Puncture (22/12/2026). 15: Kahrok fitted leather shoulder guard, no shoulder rings (21/12/2026). 14: Kahrok layered feather mantle, wraps, rope belt and brown skin (21/12/2026). 13: Vesper upright collar and suit, Stacey's flared skirt, Puncture finger shading (21/12/2026). 12: Kahrok tribal look, Puncture hand, Stacey bust (21/12/2026). 11: Gutrot's belly sticks out a little less (20/12/2026). 10: Necro rebuilt (pointed hood, purple death cloak, flaming skull staff) (20/12/2026). 9: Kenshiro lamellar tassets, Gutrot shaded, textured fist (no knuckles) and no shoulder ball (20/12/2026). 8: boots keep their shape on a swung shin (20/12/2026). 7: Inferno slimmer athletic build and a designed flame crown (20/12/2026). 6: Gutrot rebuilt as one bulky silhouette (20/12/2026). 5: 5: per-part shading, no ghosted limbs; Gutrot and Necro redrawn (20/12/2026). 4: feet planted on the soles and deeper Inferno shading (20/12/2026). 3: strips stored as PNG blobs, not data URLs (plan 1C). 2 was bumped for: Magix moustache face, slimmer Titan, no abs, Bohemeth arms (a drawing change does not change the fighter data hash)

const DB_NAME = 'stickman-arena-strips';
const STORE = 'strips';

function open(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve(null);
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

/** FNV-1a over the text, as hex: small, stable and plenty for telling edited data from unedited. */
export function hashText(text: string): string {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0).toString(16);
}

/** The cache key of a fighter's strip, or null when its data cannot be hashed (then it is never cached). */
export function stripKey(id: string, drawnFrom: unknown): string | null {
  try {
    return `${id}|${hashText(JSON.stringify(drawnFrom))}|r${STRIP_RENDERER_VERSION}`;
  } catch {
    return null;
  }
}

/** What is kept per strip: the PNG blob (an object URL dies with the page), or the data URL when there is no blob. */
interface StoredStrip {
  readonly blob?: Blob;
  readonly url?: string;
  readonly frames: number;
  readonly cols: number;
  readonly cellW: number;
  readonly cellH: number;
  readonly spanS: number;
}

export function toStored(strip: IdleStrip): StoredStrip {
  const { frames, cols, cellW, cellH, spanS } = strip;
  return strip.blob
    ? { blob: strip.blob, frames, cols, cellW, cellH, spanS }
    : { url: strip.url, frames, cols, cellW, cellH, spanS };
}

export function fromStored(value: unknown): IdleStrip | null {
  const s = value as StoredStrip | undefined;
  if (!s || typeof s.frames !== 'number') return null;
  const { frames, cols, cellW, cellH, spanS } = s;
  if (s.blob instanceof Blob && typeof URL.createObjectURL === 'function')
    return { url: URL.createObjectURL(s.blob), blob: s.blob, frames, cols, cellW, cellH, spanS };
  return typeof s.url === 'string' && s.url !== '' ? { url: s.url, frames, cols, cellW, cellH, spanS } : null;
}

/** The cached strips for these keys (null where there is none), read in one transaction. */
export async function getStrips(keys: readonly (string | null)[]): Promise<(IdleStrip | null)[]> {
  const db = await open();
  if (!db) return keys.map(() => null);
  try {
    const tx = db.transaction(STORE, 'readonly');
    const store = tx.objectStore(STORE);
    const reads = keys.map(
      (k) =>
        new Promise<IdleStrip | null>((resolve) => {
          if (k === null) return resolve(null);
          const r = store.get(k);
          r.onsuccess = () => resolve(fromStored(r.result));
          r.onerror = () => resolve(null);
        }),
    );
    return await Promise.all(reads);
  } catch {
    return keys.map(() => null);
  } finally {
    db.close();
  }
}

/** Keep a strip; old entries for the same fighter under other keys are left to be replaced by the browser's own eviction. */
export async function putStrip(key: string | null, strip: IdleStrip): Promise<void> {
  if (key === null) return;
  const db = await open();
  if (!db) return;
  try {
    db.transaction(STORE, 'readwrite').objectStore(STORE).put(toStored(strip), key);
  } catch {
    // a full or blocked store only means a slower next visit
  } finally {
    db.close();
  }
}

/** A cached picture (for example an arena card) as a fresh object URL, or null. Same store as the strips, keys never collide (they start with the kind). */
export async function getPicture(key: string | null): Promise<string | null> {
  if (key === null) return null;
  const db = await open();
  if (!db) return null;
  try {
    const value = await new Promise<unknown>((resolve) => {
      const r = db.transaction(STORE, 'readonly').objectStore(STORE).get(key);
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => resolve(null);
    });
    if (value instanceof Blob && typeof URL.createObjectURL === 'function') return URL.createObjectURL(value);
    return typeof value === 'string' && value !== '' ? value : null;
  } catch {
    return null;
  } finally {
    db.close();
  }
}

/** Keep a picture (a blob, or a data URL when the browser could not make one). */
export async function putPicture(key: string | null, picture: Blob | string): Promise<void> {
  if (key === null) return;
  const db = await open();
  if (!db) return;
  try {
    db.transaction(STORE, 'readwrite').objectStore(STORE).put(picture, key);
  } catch {
    // a full or blocked store only means a slower next visit
  } finally {
    db.close();
  }
}

/** Throw away strips drawn by an older renderer: nothing reads them again, and each takes several megabytes of the device's storage. */
export async function pruneStrips(): Promise<void> {
  const db = await open();
  if (!db) return;
  try {
    const store = db.transaction(STORE, 'readwrite').objectStore(STORE);
    const all = store.getAllKeys();
    await new Promise<void>((resolve) => {
      all.onsuccess = () => {
        for (const key of all.result) if (isOldStrip(String(key))) store.delete(key);
        resolve();
      };
      all.onerror = () => resolve();
    });
  } catch {
    // a blocked store only means the old strips stay a while longer
  } finally {
    db.close();
  }
}

/** A strip's key ends in its renderer version (`stripKey`); pictures of arenas have keys of their own kind. */
export function isOldStrip(key: string): boolean {
  const version = /\|r(\d+)$/.exec(key)?.[1];
  return version !== undefined && Number(version) !== STRIP_RENDERER_VERSION;
}
