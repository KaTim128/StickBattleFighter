/**
 * The public asset manifest (B7, asset Public Save, owner plan 08/12/2026). The administrator's pictures and sounds, once published, are plain files in
 * `public/custom-assets/` named by the SHA-256 of their bytes, plus one manifest that says which slot or sound id uses which file. Players load the
 * manifest at start-up and use those files as the layer under anything an administrator has drafted locally.
 *
 * No browser or Cloudflare types here: the Worker validates what it receives with the same code the game uses to read it.
 */
export const ASSET_DIR = 'public/custom-assets';
export const ASSET_MANIFEST_PATH = `${ASSET_DIR}/manifest.json`;
/** Where the site serves them from, relative to the site root. */
export const ASSET_URL_DIR = 'custom-assets';

export const ASSET_LIMITS = {
  imageBytes: 1_048_576,
  soundBytes: 2 * 1_048_576,
  /** One publish carries at most this many new files (a Worker request may make only so many GitHub calls). */
  filesPerPublish: 16,
  /** At most this many entries in the whole manifest. */
  entries: 200,
} as const;

export interface AssetRef {
  /** `<64 hex>.<ext>` */
  readonly file: string;
  readonly type: string;
  readonly bytes: number;
}

export interface SoundRef extends AssetRef {
  /** 0..2, 1 = as recorded. */
  readonly volume: number;
}

export interface AssetManifest {
  readonly version: 1;
  readonly images: Readonly<Record<string, AssetRef>>;
  readonly sounds: Readonly<Record<string, SoundRef>>;
  /** Slots an administrator has set to show no picture at all (a button without art); absent when there are none. */
  readonly blank?: readonly string[];
}

export const EXT_OF: Readonly<Record<string, string>> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'audio/ogg': 'ogg',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/wave': 'wav',
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/aac': 'aac',
  'audio/webm': 'webm',
};

const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
export const isImageType = (type: string): boolean => IMAGE_TYPES.includes(type);

const FILE_RE = /^[0-9a-f]{64}\.(png|jpg|webp|ogg|mp3|wav|m4a|aac|webm)$/;
const IMAGE_SLOT_RE = /^(mode:[a-z0-9-]{1,40}|ability:[a-z0-9-]{1,40}:(a[1-5]|ult)|menu-background)$/;
const SOUND_ID_RE = /^[a-z0-9][a-z0-9-]{0,59}$/;

export const emptyManifest = (): AssetManifest => ({ version: 1, images: {}, sounds: {} });

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The file name for some bytes' hash and type (null for an unsupported type). */
export function fileNameFor(hashHex: string, type: string): string | null {
  const ext = EXT_OF[type];
  return ext && /^[0-9a-f]{64}$/.test(hashHex) ? `${hashHex}.${ext}` : null;
}

function cleanRef(raw: unknown, wantImage: boolean): AssetRef | null {
  if (!isRecord(raw)) return null;
  const { file, type, bytes } = raw;
  if (typeof file !== 'string' || !FILE_RE.test(file)) return null;
  if (typeof type !== 'string' || EXT_OF[type] === undefined || isImageType(type) !== wantImage) return null;
  if (EXT_OF[type] !== file.split('.')[1]) return null;
  const cap = wantImage ? ASSET_LIMITS.imageBytes : ASSET_LIMITS.soundBytes;
  if (typeof bytes !== 'number' || !Number.isInteger(bytes) || bytes <= 0 || bytes > cap) return null;
  return { file, type, bytes };
}

/** Keep only what is well formed; anything else is dropped, never repaired. */
export function cleanManifest(raw: unknown): AssetManifest {
  if (!isRecord(raw)) return emptyManifest();
  const images: Record<string, AssetRef> = {};
  const sounds: Record<string, SoundRef> = {};
  if (isRecord(raw.images))
    for (const [slot, v] of Object.entries(raw.images)) {
      const ref = IMAGE_SLOT_RE.test(slot) ? cleanRef(v, true) : null;
      if (ref) images[slot] = ref;
    }
  if (isRecord(raw.sounds))
    for (const [id, v] of Object.entries(raw.sounds)) {
      const ref = SOUND_ID_RE.test(id) ? cleanRef(v, false) : null;
      const volume = isRecord(v) && typeof v.volume === 'number' && Number.isFinite(v.volume) ? v.volume : 1;
      if (ref) sounds[id] = { ...ref, volume: Math.min(2, Math.max(0, volume)) };
    }
  const blank: string[] = [];
  if (Array.isArray(raw.blank))
    for (const slot of raw.blank)
      if (typeof slot === 'string' && IMAGE_SLOT_RE.test(slot) && !images[slot] && !blank.includes(slot))
        blank.push(slot);
  blank.sort();
  return blank.length ? { version: 1, images, sounds, blank } : { version: 1, images, sounds };
}

export function parseManifest(text: string): AssetManifest {
  try {
    return cleanManifest(JSON.parse(text));
  } catch {
    return emptyManifest();
  }
}

/** Problems that stop a publish (the entry count, and anything `cleanManifest` would have dropped). */
export function checkManifest(raw: unknown): string[] {
  const problems: string[] = [];
  if (!isRecord(raw)) return ['The asset list is not an object.'];
  const clean = cleanManifest(raw);
  const count = (o: unknown): number => (isRecord(o) ? Object.keys(o).length : 0);
  if (count(raw.images) !== Object.keys(clean.images).length) problems.push('A picture entry is not valid.');
  if (count(raw.sounds) !== Object.keys(clean.sounds).length) problems.push('A sound entry is not valid.');
  if (Array.isArray(raw.blank) && raw.blank.length !== (clean.blank?.length ?? 0))
    problems.push('A no-picture entry is not valid.');
  if (Object.keys(clean.images).length + Object.keys(clean.sounds).length > ASSET_LIMITS.entries)
    problems.push(`More than ${ASSET_LIMITS.entries} assets.`);
  return problems;
}

/** Stable text (sorted keys) so an unchanged manifest is byte-identical and a publish of nothing is detected. */
export function serializeManifest(m: AssetManifest): string {
  const sorted = <T>(o: Readonly<Record<string, T>>): Record<string, T> =>
    Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
  const blank = [...(m.blank ?? [])].sort();
  const doc = { version: 1, images: sorted(m.images), sounds: sorted(m.sounds), ...(blank.length ? { blank } : {}) };
  return `${JSON.stringify(doc, null, 2)}\n`;
}

/** Does the start of the file match the type it claims? (A file named .png that is not a PNG is refused.) */
export function sniffType(bytes: Uint8Array, type: string): boolean {
  const at = (i: number, ...v: number[]): boolean => v.every((b, k) => bytes[i + k] === b);
  const ascii = (i: number, s: string): boolean => [...s].every((c, k) => bytes[i + k] === c.charCodeAt(0));
  switch (EXT_OF[type]) {
    case 'png':
      return at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
    case 'jpg':
      return at(0, 0xff, 0xd8, 0xff);
    case 'webp':
      return ascii(0, 'RIFF') && ascii(8, 'WEBP');
    case 'ogg':
      return ascii(0, 'OggS');
    case 'mp3':
      return ascii(0, 'ID3') || (bytes[0] === 0xff && ((bytes[1] ?? 0) & 0xe0) === 0xe0);
    case 'wav':
      return ascii(0, 'RIFF') && ascii(8, 'WAVE');
    case 'm4a':
      return ascii(4, 'ftyp');
    case 'aac':
      return bytes[0] === 0xff && ((bytes[1] ?? 0) & 0xf0) === 0xf0;
    case 'webm':
      return at(0, 0x1a, 0x45, 0xdf, 0xa3);
    default:
      return false;
  }
}

export async function sha256HexOfBytes(bytes: Uint8Array): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as BufferSource));
  return [...d].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64.replace(/\s/g, ''));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
