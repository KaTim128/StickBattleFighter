import { type BlobBackend, IndexedDbBlobs, MemoryBlobs } from '../assets/image-store';

/**
 * Admin-uploaded replacements for the game's synthesised sounds (B7, owner plan 08/12/2026). A replacement stands in for the default of that sound
 * id (it never plays on top of it); Reset returns to the default. Kept in this browser (IndexedDB for the file, localStorage for the list) until
 * assets have a Public Save.
 */
export const SOUND_LIMITS = {
  /** About 2 MB per clip (owner decision 08/12/2026). */
  maxBytes: 2 * 1_048_576,
  types: [
    'audio/ogg',
    'audio/mpeg',
    'audio/mp3',
    'audio/wav',
    'audio/x-wav',
    'audio/wave',
    'audio/mp4',
    'audio/x-m4a',
    'audio/aac',
    'audio/webm',
  ] as readonly string[],
  /** Loudest a clip may be set relative to the file (1 = as recorded). */
  maxVolume: 2,
} as const;

export interface SoundEntry {
  readonly name: string;
  readonly type: string;
  readonly size: number;
  readonly at: number;
  /** 0..2, 1 = as recorded. */
  volume: number;
}

export interface SoundBook {
  readonly version: 1;
  sounds: Record<string, SoundEntry>;
}

export const SOUNDS_CHANGED = 'stickman-arena:sounds-changed';
const KEY = 'stickman-arena.sounds.v1';

export function checkSoundFile(file: { type: string; size: number }): string | null {
  if (!SOUND_LIMITS.types.includes(file.type)) return 'Use an OGG, MP3, WAV, M4A or WebM sound.';
  if (file.size <= 0) return 'That file is empty.';
  if (file.size > SOUND_LIMITS.maxBytes) {
    return `That sound is ${(file.size / 1_048_576).toFixed(1)} MB; the limit is ${(SOUND_LIMITS.maxBytes / 1_048_576).toFixed(0)} MB.`;
  }
  return null;
}

export const clampVolume = (v: number): number =>
  Number.isFinite(v) ? Math.min(SOUND_LIMITS.maxVolume, Math.max(0, v)) : 1;

export class CustomSounds {
  private book: SoundBook = { version: 1, sounds: {} };
  private readonly files = new Map<string, Blob>();
  private published = new Map<string, { entry: SoundEntry; blob: Blob }>();
  /** Told of every sound uploaded (the gallery keeps a copy). */
  keep: (file: Blob & { name?: string }) => void = () => {};

  constructor(
    private readonly blobs: BlobBackend,
    private readonly storage: Pick<Storage, 'getItem' | 'setItem'> | null,
    private readonly announce: () => void = () => {
      if (typeof window !== 'undefined') window.dispatchEvent(new Event(SOUNDS_CHANGED));
    },
  ) {}

  async load(): Promise<void> {
    try {
      const raw = this.storage?.getItem(KEY);
      const parsed = raw ? (JSON.parse(raw) as SoundBook) : null;
      if (parsed?.version === 1 && parsed.sounds && typeof parsed.sounds === 'object') this.book = parsed;
    } catch {
      this.book = { version: 1, sounds: {} };
    }
    for (const id of Object.keys(this.book.sounds)) {
      const blob = await this.blobs.get(id);
      if (blob) this.files.set(id, blob);
      else delete this.book.sounds[id]; // the file is gone (storage cleared): fall back to the default
    }
    this.announce();
  }

  /** The replacement for a sound id and its file, or null for the default. Synchronous: the sound board asks on every play. */
  get(id: string): { entry: SoundEntry; blob: Blob } | null {
    const entry = this.book.sounds[id];
    const blob = this.files.get(id);
    // A draft on this device wins; otherwise the sound every player has through the last Public Save.
    return entry && blob ? { entry, blob } : (this.published.get(id) ?? null);
  }

  /** Every sound id with a replacement in force (draft or public), for decoding them ahead of the first play. */
  playableIds(): string[] {
    return [...new Set([...this.ids(), ...this.published.keys()])];
  }

  /** The public replacements (from the asset manifest), the layer under local drafts. */
  setPublished(sounds: ReadonlyMap<string, { entry: SoundEntry; blob: Blob }>): void {
    this.published = new Map(sounds);
    this.announce();
  }

  /** The public replacement for a sound id, if any. */
  publishedEntry(id: string): SoundEntry | null {
    return this.published.get(id)?.entry ?? null;
  }

  entry(id: string): SoundEntry | null {
    return this.book.sounds[id] ?? null;
  }

  ids(): string[] {
    return Object.keys(this.book.sounds);
  }

  private save(): void {
    this.storage?.setItem(KEY, JSON.stringify(this.book));
  }

  async upload(id: string, file: Blob & { name?: string }): Promise<void> {
    const problem = checkSoundFile(file);
    if (problem) throw new Error(problem);
    await this.blobs.put(id, file);
    this.files.set(id, file);
    this.book.sounds[id] = {
      name: (file.name ?? 'sound').slice(0, 60),
      type: file.type,
      size: file.size,
      at: Date.now(),
      volume: 1,
    };
    this.save();
    this.keep(file);
    this.announce();
  }

  setVolume(id: string, volume: number): void {
    const e = this.book.sounds[id];
    if (!e) return;
    e.volume = clampVolume(volume);
    this.save();
    this.announce();
  }

  /** Back to the built-in sound. */
  async reset(id: string): Promise<void> {
    if (!this.book.sounds[id]) return;
    delete this.book.sounds[id];
    this.files.delete(id);
    await this.blobs.remove(id);
    this.save();
    this.announce();
  }
}

let shared: CustomSounds | null = null;

/** The game's one custom-sound store. */
export function customSounds(): CustomSounds {
  if (!shared) {
    let storage: Storage | null = null;
    try {
      storage = typeof localStorage === 'undefined' ? null : localStorage;
    } catch {
      storage = null;
    }
    // A separate database from the pictures so neither can disturb the other.
    shared = new CustomSounds(
      typeof indexedDB === 'undefined' ? new MemoryBlobs() : new IndexedDbBlobs('stickman-arena-sounds'),
      storage,
    );
  }
  return shared;
}
