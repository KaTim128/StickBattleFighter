/**
 * What this browser last published and that the running build may not contain yet (owner, 08/12/2026: "10 unpublished changes" stayed on screen after a
 * successful Public Save).
 *
 * A Public Save commits to GitHub, but the site only has the new file after it is rebuilt (about 2 to 4 minutes), and `published.json` is baked into the build.
 * Until then the console compared this browser's local changes with the OLD baked file and kept reporting them as unpublished. The record kept here is the
 * document that was just published; changes are counted against it instead. It is forgotten when the baked file equals it (the rebuild arrived) and after a
 * time limit (a failed rebuild, or another admin's newer save, must not hide real changes forever).
 */
export const PENDING_TTL_MS = 30 * 60 * 1000;

type PendingStorage = Pick<Storage, 'getItem' | 'setItem'>;

interface PendingRecord {
  readonly doc: unknown;
  readonly savedAt: number;
}

export class PendingPublish<T> {
  constructor(
    private readonly key: string,
    private readonly storage: PendingStorage | null,
    private readonly clean: (raw: unknown) => T,
    private readonly now: () => number = Date.now,
  ) {}

  /** The last published document, or null when there is none or it is older than the time limit. */
  get(): T | null {
    try {
      const raw = this.storage?.getItem(this.key);
      if (!raw) return null;
      const rec = JSON.parse(raw) as Partial<PendingRecord> | null;
      if (!rec || typeof rec.savedAt !== 'number' || this.now() - rec.savedAt > PENDING_TTL_MS) return null;
      return this.clean(rec.doc);
    } catch {
      return null; // unreadable: as if nothing was published
    }
  }

  set(doc: T): void {
    try {
      this.storage?.setItem(this.key, JSON.stringify({ doc, savedAt: this.now() } satisfies PendingRecord));
    } catch {
      /* storage full or unavailable: the count is only wrong until the rebuild */
    }
  }

  clear(): void {
    try {
      this.storage?.setItem(this.key, '');
    } catch {
      /* ignore */
    }
  }
}
