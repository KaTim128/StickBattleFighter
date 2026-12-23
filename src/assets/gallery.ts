/**
 * The asset gallery (owner, 23/12/2026): every picture and sound an administrator imports or uploads is kept here, so it can be looked at, listened
 * to, used again for another slot and downloaded. The gallery holds its own copy of each file, named by its contents (the same file is kept once):
 * using one copies it into a slot through that slot's own upload, and removing one leaves every slot as it was. Kept in this browser, like drafts.
 */
import { checkSoundFile } from '../audio/custom-sounds';
import { type BlobBackend, checkImageFile, IndexedDbBlobs, MemoryBlobs } from './image-store';

export type GalleryKind = 'picture' | 'sound';

export interface GalleryItem {
  readonly id: string;
  readonly kind: GalleryKind;
  readonly name: string;
  readonly type: string;
  readonly size: number;
  /** When it was first saved (milliseconds since 1970). */
  readonly at: number;
}

export const GALLERY_CHANGED = 'stickman-arena:gallery-changed';
const KEY = 'stickman-arena.gallery.v1';

export type GalleryFile = Blob & { name?: string };

export class Gallery {
  private book: GalleryItem[] | null = null;

  constructor(
    private readonly blobs: BlobBackend,
    private readonly storage: Pick<Storage, 'getItem' | 'setItem'> | null,
    private readonly announce: () => void = () => {
      if (typeof window !== 'undefined') window.dispatchEvent(new Event(GALLERY_CHANGED));
    },
  ) {}

  /** Newest first. */
  items(kind?: GalleryKind): GalleryItem[] {
    if (!this.book) {
      try {
        const parsed: unknown = JSON.parse(this.storage?.getItem(KEY) ?? '[]');
        this.book = Array.isArray(parsed) ? (parsed as GalleryItem[]) : [];
      } catch {
        this.book = [];
      }
    }
    return kind ? this.book.filter((i) => i.kind === kind) : [...this.book];
  }

  private write(items: GalleryItem[]): void {
    this.book = items;
    this.storage?.setItem(KEY, JSON.stringify(items));
    this.announce();
  }

  /** Save a copy. Returns the entry (the one already there when this file is saved twice), or null for something that is not a picture or sound. */
  async add(file: GalleryFile, name = file.name ?? 'file'): Promise<GalleryItem | null> {
    const kind: GalleryKind | null =
      checkSoundFile(file) === null ? 'sound' : checkImageFile(file) === null ? 'picture' : null;
    if (!kind || file.size <= 0) return null;
    const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
    const id = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
    const had = this.items().find((i) => i.id === id);
    if (had) return had;
    const item: GalleryItem = { id, kind, name: name.slice(0, 60), type: file.type, size: file.size, at: Date.now() };
    await this.blobs.put(id, file);
    this.write([item, ...this.items()]);
    return item;
  }

  /** The saved file, named as it was imported. */
  async file(id: string): Promise<File | null> {
    const item = this.items().find((i) => i.id === id);
    const blob = item ? await this.blobs.get(id) : null;
    return item && blob ? new File([blob], item.name, { type: item.type }) : null;
  }

  async remove(id: string): Promise<void> {
    await this.blobs.remove(id);
    this.write(this.items().filter((i) => i.id !== id));
  }
}

let shared: Gallery | null = null;

export function gallery(): Gallery {
  if (!shared) {
    let storage: Storage | null = null;
    try {
      storage = typeof localStorage === 'undefined' ? null : localStorage;
    } catch {
      storage = null;
    }
    shared = new Gallery(
      typeof indexedDB === 'undefined' ? new MemoryBlobs() : new IndexedDbBlobs('stickman-arena-gallery'),
      storage,
    );
  }
  return shared;
}

/** Keep a copy of a file just uploaded to a slot. A full or blocked store never fails the upload itself. */
export function keepInGallery(file: GalleryFile): void {
  void gallery()
    .add(file)
    .catch((e: unknown) => console.warn('[gallery] could not keep a copy', e));
}
