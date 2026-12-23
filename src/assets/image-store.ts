/**
 * Admin-managed images (owner, 09/12/2026): a custom picture for each game-mode button and for the menu background, with a history of every
 * picture uploaded for the slot so any earlier one can be brought back, and a delete that needs the word DELETE typed.
 *
 * Pictures are kept in this browser (IndexedDB for the file, localStorage for the list), so a change shows at once on this device and in every
 * screen that uses the slot; it is NOT shared with players until a later Public Save of assets exists. Nothing here touches the built-in art: a slot
 * with no custom picture, or with its picture deleted, shows the built-in one.
 */
export interface ImageSlot {
  readonly id: string;
  readonly label: string;
  readonly group: 'Game mode buttons' | 'Menu background';
}

export const IMAGE_SLOTS: readonly ImageSlot[] = [
  { id: 'mode:tournament', label: 'Tournament', group: 'Game mode buttons' },
  { id: 'mode:battle', label: '1 vs 1 Battle', group: 'Game mode buttons' },
  { id: 'mode:4v4', label: '4 vs 4', group: 'Game mode buttons' },
  { id: 'mode:boss', label: 'Boss Battle', group: 'Game mode buttons' },
  { id: 'mode:2v2', label: '2 vs 2', group: 'Game mode buttons' },
  { id: 'mode:3v3', label: 'Tag Team', group: 'Game mode buttons' },
  { id: 'mode:more', label: 'Other Game Modes', group: 'Game mode buttons' },
  { id: 'mode:parkour', label: 'Parkour Challenge', group: 'Game mode buttons' },
  { id: 'mode:survival', label: 'Zombie Survival', group: 'Game mode buttons' },
  { id: 'mode:hide-seek', label: 'Hide and Seek', group: 'Game mode buttons' },
  { id: 'mode:tutorial', label: 'Tutorial', group: 'Game mode buttons' },
  { id: 'mode:open-zone', label: 'Open Zone', group: 'Game mode buttons' },
  { id: 'menu-background', label: 'Menu background (title screen)', group: 'Menu background' },
];

/** One ability's own picture (set in that fighter's Move Config). */
export const ABILITY_SLOT_RE = /^ability:[a-z0-9-]{1,40}:(a[1-5]|ult)$/;

export const IMAGE_LIMITS = {
  /** Largest file accepted (owner decision 08/12/2026: about 1 MB per image). */
  maxBytes: 1_048_576,
  types: ['image/png', 'image/jpeg', 'image/webp'] as readonly string[],
  /** Versions kept per slot; the oldest unused one is dropped past this. */
  maxHistory: 30,
} as const;

/** The word an administrator must type before a picture is deleted for good. */
export const DELETE_WORD = 'DELETE';

export interface ImageVersion {
  readonly id: string;
  readonly name: string;
  readonly type: string;
  readonly size: number;
  /** When it was uploaded (milliseconds since 1970). */
  readonly at: number;
}

export interface SlotState {
  /** The version on show, or null for the built-in picture. */
  active: string | null;
  /** Every version uploaded and not deleted, newest first. */
  history: ImageVersion[];
  /** Show no picture at all (a button without art). Cleared by an upload, a restore or "use built-in". */
  blank?: boolean;
}

export interface ImageBook {
  readonly version: 1;
  slots: Record<string, SlotState>;
}

/** Where the picture files live (IndexedDB in the game, memory in tests). */
export interface BlobBackend {
  get(key: string): Promise<Blob | null>;
  put(key: string, blob: Blob): Promise<void>;
  remove(key: string): Promise<void>;
}

export class MemoryBlobs implements BlobBackend {
  private readonly map = new Map<string, Blob>();
  async get(key: string): Promise<Blob | null> {
    return this.map.get(key) ?? null;
  }
  async put(key: string, blob: Blob): Promise<void> {
    this.map.set(key, blob);
  }
  async remove(key: string): Promise<void> {
    this.map.delete(key);
  }
  get size(): number {
    return this.map.size;
  }
}

const DB = 'stickman-arena-images';
const STORE = 'blobs';

export class IndexedDbBlobs implements BlobBackend {
  private db: Promise<IDBDatabase> | null = null;
  constructor(private readonly dbName: string = DB) {}
  private open(): Promise<IDBDatabase> {
    this.db ??= new Promise((resolve, reject) => {
      const req = indexedDB.open(this.dbName, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return this.db;
  }
  private async run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const req = fn(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  async get(key: string): Promise<Blob | null> {
    return ((await this.run('readonly', (s) => s.get(key))) as Blob | undefined) ?? null;
  }
  async put(key: string, blob: Blob): Promise<void> {
    await this.run('readwrite', (s) => s.put(blob, key));
  }
  async remove(key: string): Promise<void> {
    await this.run('readwrite', (s) => s.delete(key));
  }
}

const KEY = 'stickman-arena.images.v1';
export const IMAGES_CHANGED = 'stickman-arena:images-changed';

/** Why a file cannot be used, or null when it can. */
export function checkImageFile(file: { type: string; size: number }): string | null {
  if (!IMAGE_LIMITS.types.includes(file.type)) return 'Use a PNG, JPEG or WebP picture.';
  if (file.size <= 0) return 'That file is empty.';
  if (file.size > IMAGE_LIMITS.maxBytes) {
    return `That picture is ${(file.size / 1_048_576).toFixed(1)} MB; the limit is ${(IMAGE_LIMITS.maxBytes / 1_048_576).toFixed(0)} MB.`;
  }
  return null;
}

const blobKey = (slot: string, id: string): string => `${slot}|${id}`;

export class ImageStore {
  private book: ImageBook = { version: 1, slots: {} };
  private readonly urls = new Map<string, string>();
  private published = new Map<string, string>();
  /** Told of every picture uploaded (the gallery keeps a copy). */
  keep: (file: Blob & { name?: string }) => void = () => {};
  private publishedBlank = new Set<string>();

  constructor(
    private readonly blobs: BlobBackend,
    private readonly storage: Pick<Storage, 'getItem' | 'setItem'> | null,
    private readonly makeUrl: (b: Blob) => string = (b) => URL.createObjectURL(b),
    private readonly freeUrl: (u: string) => void = (u) => URL.revokeObjectURL(u),
    private readonly announce: () => void = () => {
      if (typeof window !== 'undefined') window.dispatchEvent(new Event(IMAGES_CHANGED));
    },
  ) {}

  /** Read the saved list and load every slot's picture. Call once at start-up; a broken store just means the built-in art. */
  async load(): Promise<void> {
    try {
      const raw = this.storage?.getItem(KEY);
      const parsed = raw ? (JSON.parse(raw) as ImageBook) : null;
      if (parsed?.version === 1 && parsed.slots && typeof parsed.slots === 'object') this.book = parsed;
    } catch {
      this.book = { version: 1, slots: {} };
    }
    for (const id of Object.keys(this.book.slots)) await this.show(id);
    this.announce();
  }

  slot(id: string): SlotState {
    return this.book.slots[id] ?? { active: null, history: [] };
  }

  /** The picture to show for a slot (an object URL), or null for the built-in one. Synchronous, so screens can ask while they build. */
  url(id: string): string | null {
    return this.urls.get(id) ?? this.published.get(id) ?? null;
  }

  /**
   * Whether the slot shows no picture: this device chose none, or the public site does and this device has not chosen a picture or the built-in one.
   */
  isBlank(id: string): boolean {
    const state = this.book.slots[id];
    if (state?.active) return false;
    if (state?.blank !== undefined) return state.blank;
    return this.publishedBlank.has(id) && !this.published.has(id);
  }

  /** Every slot that has a draft or history, the built-in ones and the abilities' (for Public Save). */
  slotIds(): string[] {
    return [...new Set([...IMAGE_SLOTS.map((s) => s.id), ...Object.keys(this.book.slots)])];
  }

  /** Whether the public site already carries a picture for the slot. */
  hasPublished(id: string): boolean {
    return this.published.has(id);
  }

  /** The public pictures (slot id to site address, from the asset manifest): the layer under local drafts. */
  setPublished(urls: ReadonlyMap<string, string>, blank: Iterable<string> = []): void {
    this.published = new Map(urls);
    this.publishedBlank = new Set(blank);
    this.announce();
  }

  /** The file of the version on show for a slot (a local draft), for Public Save. Null when the slot has no draft. */
  async activeBlob(slot: string): Promise<Blob | null> {
    const active = this.book.slots[slot]?.active;
    return active ? this.blobs.get(blobKey(slot, active)) : null;
  }

  /** The file of any version in a slot's history. */
  versionBlob(slot: string, versionId: string): Promise<Blob | null> {
    return this.blobs.get(blobKey(slot, versionId));
  }

  /** The url of any version in the history (for previews); loads it on demand. */
  async previewUrl(slot: string, versionId: string): Promise<string | null> {
    const blob = await this.blobs.get(blobKey(slot, versionId));
    return blob ? this.makeUrl(blob) : null;
  }

  private save(): void {
    this.storage?.setItem(KEY, JSON.stringify(this.book));
  }

  /** Point the slot's live url at its active version (or clear it). */
  private async show(slot: string): Promise<void> {
    const old = this.urls.get(slot);
    if (old) this.freeUrl(old);
    this.urls.delete(slot);
    const active = this.book.slots[slot]?.active;
    if (!active) return;
    const blob = await this.blobs.get(blobKey(slot, active));
    if (blob) this.urls.set(slot, this.makeUrl(blob));
  }

  /** Add a new picture and put it on show. Throws a plain message when the file cannot be used. */
  async upload(slot: string, file: Blob & { name?: string }): Promise<ImageVersion> {
    if (!IMAGE_SLOTS.some((s) => s.id === slot) && !ABILITY_SLOT_RE.test(slot))
      throw new Error('Unknown picture slot.');
    const problem = checkImageFile(file);
    if (problem) throw new Error(problem);
    const state: SlotState = this.book.slots[slot] ?? { active: null, history: [] };
    this.book.slots[slot] = state;
    const version: ImageVersion = {
      id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      name: (file.name ?? 'picture').slice(0, 60),
      type: file.type,
      size: file.size,
      at: Date.now(),
    };
    await this.blobs.put(blobKey(slot, version.id), file);
    state.history = [version, ...state.history];
    state.active = version.id;
    delete state.blank;
    // Past the limit the oldest version that is not on show goes.
    while (state.history.length > IMAGE_LIMITS.maxHistory) {
      const idx = [...state.history].reverse().findIndex((v) => v.id !== state.active);
      if (idx < 0) break;
      const drop = state.history.splice(state.history.length - 1 - idx, 1)[0]!;
      await this.blobs.remove(blobKey(slot, drop.id));
    }
    this.save();
    await this.show(slot);
    this.keep(file);
    this.announce();
    return version;
  }

  /** Bring an earlier picture back (it stays in the history). */
  async restore(slot: string, versionId: string): Promise<void> {
    const state = this.book.slots[slot];
    if (!state?.history.some((v) => v.id === versionId)) throw new Error('That picture is no longer in the history.');
    state.active = versionId;
    delete state.blank;
    this.save();
    await this.show(slot);
    this.announce();
  }

  /** Go back to the built-in picture without deleting anything. */
  async useDefault(slot: string): Promise<void> {
    const state: SlotState = this.book.slots[slot] ?? { active: null, history: [] };
    this.book.slots[slot] = state;
    state.active = null;
    state.blank = false; // chosen on purpose, so a public "no picture" no longer applies on this device
    this.save();
    await this.show(slot);
    this.announce();
  }

  /** Show no picture on the slot (nothing is deleted: the history stays, and "use built-in" or a restore brings a picture back). */
  async useNone(slot: string): Promise<void> {
    if (!IMAGE_SLOTS.some((s) => s.id === slot)) throw new Error('Unknown picture slot.');
    const state: SlotState = this.book.slots[slot] ?? { active: null, history: [] };
    this.book.slots[slot] = state;
    state.active = null;
    state.blank = true;
    this.save();
    await this.show(slot);
    this.announce();
  }

  /**
   * Delete one uploaded picture for good. The administrator must have typed DELETE (checked here, not only on the screen). Deleting the picture on
   * show returns the slot to the built-in one.
   */
  async remove(slot: string, versionId: string, typed: string): Promise<void> {
    if (typed !== DELETE_WORD) throw new Error(`Type ${DELETE_WORD} to delete this picture.`);
    const state = this.book.slots[slot];
    if (!state?.history.some((v) => v.id === versionId)) return;
    state.history = state.history.filter((v) => v.id !== versionId);
    if (state.active === versionId) state.active = null;
    await this.blobs.remove(blobKey(slot, versionId));
    this.save();
    await this.show(slot);
    this.announce();
  }
}

const builtIns = new Map<string, string>();

/** A screen tells the store which built-in picture a slot shows, so the Admin Console can preview what a delete or "use built-in" returns to. */
export function registerBuiltIn(slot: string, url: string): void {
  if (url) builtIns.set(slot, url);
}

export const builtInImage = (slot: string): string | null => builtIns.get(slot) ?? null;

let shared: ImageStore | null = null;

/** The game's one image store (IndexedDB and localStorage), made on first use. */
export function images(): ImageStore {
  if (!shared) {
    let storage: Storage | null = null;
    try {
      storage = typeof localStorage === 'undefined' ? null : localStorage;
    } catch {
      storage = null;
    }
    shared = new ImageStore(typeof indexedDB === 'undefined' ? new MemoryBlobs() : new IndexedDbBlobs(), storage);
  }
  return shared;
}

/** The custom picture for a slot, or the given built-in one. */
export const imageOr = (slot: string, builtIn: string): string => images().url(slot) ?? builtIn;

/** What a slot shows: nothing (an empty string) when an administrator chose no picture, else the custom picture, else the given built-in one. */
export const pictureFor = (slot: string, builtIn: string | null | undefined): string =>
  images().isBlank(slot) ? '' : (images().url(slot) ?? builtIn ?? '');
