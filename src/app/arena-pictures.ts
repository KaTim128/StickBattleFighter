/**
 * The arena cards' pictures (owner, 20/12/2026: faster selection screens). Drawing all six arenas at once froze the page for about four
 * seconds when the Arena screen opened. Now:
 * - a picture that is ready is shown straight away: one shipped with the game (`ready-arena-pictures.ts`), or one kept from an earlier visit (IndexedDB,
 *   keyed by the arena layout and the picture renderer version);
 * - the rest are drawn one arena at a time, with a pause between them (`rest`) so the page keeps answering taps;
 * - drawing starts while the player is still on fighter select (`prepare`), so the pictures are usually ready before the Arena screen;
 * - when the Arena screen opens, the arena already picked is drawn next (`showNow`).
 * Each arena is drawn at most once per page; a failed one keeps the card's plain look and is tried again on the next request.
 */
export interface ArenaPictureDeps<A> {
  readonly idOf: (arena: A) => string;
  readonly keyOf: (arena: A) => string | null;
  readonly cached: (key: string | null, arena: A) => Promise<string | null>;
  readonly draw: (arena: A) => Promise<Blob | string>;
  readonly keep: (key: string | null, picture: Blob | string) => Promise<void>;
  readonly toUrl: (picture: Blob | string) => string;
  readonly show: (id: string, url: string) => void;
  /** Waits before the next arena is drawn: a frame, or idle time while the player is on another screen. */
  readonly rest: () => Promise<void>;
  readonly onError?: (error: unknown) => void;
}

export class ArenaPictures<A> {
  private readonly done = new Set<string>();
  private queue: A[] = [];
  private running: Promise<void> | null = null;

  constructor(
    private readonly arenas: readonly A[],
    private readonly deps: ArenaPictureDeps<A>,
  ) {}

  /** Start on every arena still missing, quietly in the background. */
  prepare(): Promise<void> {
    return this.enqueue(this.arenas);
  }

  /** The Arena screen is open: draw `first` next, then the rest. */
  showNow(first?: string): Promise<void> {
    const pick = this.arenas.filter((a) => this.deps.idOf(a) === first);
    return this.enqueue([...pick, ...this.arenas]);
  }

  /** Arenas drawn (or read from the cache) so far. */
  get ready(): number {
    return this.done.size;
  }

  private enqueue(order: readonly A[]): Promise<void> {
    const seen = new Set<string>();
    this.queue = order.filter((a) => {
      const id = this.deps.idOf(a);
      if (this.done.has(id) || seen.has(id)) return false;
      seen.add(id);
      return true;
    });
    this.running ??= this.run().finally(() => {
      this.running = null;
    });
    return this.running;
  }

  private async run(): Promise<void> {
    const d = this.deps;
    // Cached pictures cost no drawing: show them all at once, then draw what is left.
    for (const arena of [...this.queue]) {
      const id = d.idOf(arena);
      const url = await d.cached(d.keyOf(arena), arena);
      if (url && !this.done.has(id)) {
        this.done.add(id);
        d.show(id, url);
      }
    }
    for (;;) {
      const arena = this.queue.shift();
      if (arena === undefined) return;
      const id = d.idOf(arena);
      if (this.done.has(id)) continue;
      await d.rest();
      if (this.done.has(id)) continue;
      try {
        const picture = await d.draw(arena);
        this.done.add(id);
        d.show(id, d.toUrl(picture));
        void d.keep(d.keyOf(arena), picture);
      } catch (error) {
        d.onError?.(error);
      }
    }
  }
}
