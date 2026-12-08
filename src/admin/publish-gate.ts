import type { DocPublisher, Reply } from '../config/publish-client';

/**
 * The Public Save gate shared by everything the admin publishes to GitHub (the game config and the lore; owner request 03/12/2026). One flow, one set of
 * safeguards, so nothing can be published more easily than anything else:
 *
 *   1. "Review against GitHub": fetches what is public right now (needs the admin token) and builds the list of what would change.
 *   2. The Public Save button only exists inside that review, and stays locked until the box is ticked, the word PUBLISH is typed and the token is there.
 *   3. Any change to the local edits after the review voids it (`stateKey`).
 *   4. The server checks the token again, re-validates what it receives and refuses if the public file changed since the review.
 *
 * The admin token is typed by the admin and held in memory only (`TokenBox`); it is never stored, and it is cleared after a successful publish.
 */
export const PUBLISH_WORD = 'PUBLISH';

/** The admin token, shared by every gate on the page. */
export class TokenBox {
  value = '';
}

export interface GateBuild<T> {
  readonly next: T;
  /** The list of what would change, ready to show. */
  readonly list: HTMLElement;
  readonly count: number;
  readonly problems: readonly string[];
  /** A short note of where the changes are (for the commit label). */
  readonly scopes?: string;
}

export interface PublishGateOptions<T> {
  readonly publisher: DocPublisher<T>;
  readonly token: TokenBox;
  /** What is being published, for the messages: "lore", "game config". */
  readonly what: string;
  /** The server's file name for the fallback message. */
  readonly say: (text: string) => void;
  readonly rerender: () => void;
  /** Are there local edits to publish at all? */
  hasChanges(): boolean;
  /** Identifies the local edits: if it differs from the one at review time, the review is void. */
  stateKey(): string;
  /** Build what would be published from the public document just fetched. */
  build(current: T): GateBuild<T>;
  label(count: number, built: GateBuild<T>): string;
  /** The Public Save went through; `next` is the document that was published. */
  onPublished(next: T): void;
  /** Shown instead of the gate when this build has no publish server. */
  fallback(): HTMLElement[];
}

interface Review<T> {
  readonly stateAtReview: string;
  readonly hash: string;
  readonly built: GateBuild<T>;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function btn(label: string, onClick: () => void, cls = 'ac-btn'): HTMLButtonElement {
  const b = el('button', cls, label);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

export class PublishGate<T> {
  private review: Review<T> | null = null;
  private busy = false;

  constructor(private readonly o: PublishGateOptions<T>) {}

  /** Is a review open (the section should stay open)? */
  get reviewing(): boolean {
    return this.review !== null;
  }

  /** The gate's content: the token box and the review button, then the review once there is one. */
  render(): HTMLElement[] {
    if (!this.o.publisher.available) return this.o.fallback();
    if (this.review && this.review.stateAtReview !== this.o.stateKey()) this.review = null;
    const out: HTMLElement[] = [
      el(
        'p',
        'ac-line ac-small',
        `Public Save commits the ${this.o.what} to GitHub, and the game updates for everyone once it redeploys (about 2 minutes). It asks for a fresh review, a confirmation and the admin token first.`,
      ),
    ];
    const token = el('input', 'ac-input');
    token.type = 'password';
    token.autocomplete = 'off';
    token.placeholder = 'Admin token';
    token.setAttribute('aria-label', 'Admin token');
    token.value = this.o.token.value;
    token.addEventListener('input', () => {
      this.o.token.value = token.value;
    });
    const reviewBtn = btn('Review against GitHub', () => void this.startReview(), 'ac-btn ac-primary');
    reviewBtn.disabled = this.busy || !this.o.hasChanges();
    const tokenRow = el('div', 'ac-row');
    tokenRow.append(token);
    out.push(tokenRow, reviewBtn);
    if (!this.o.hasChanges()) out.push(el('p', 'ac-line ac-small', `No local ${this.o.what} changes to publish.`));
    if (this.review) out.push(this.reviewPanel(this.review));
    return out;
  }

  private async startReview(): Promise<void> {
    if (!this.o.token.value) {
      this.o.say('Type the admin token first.');
      return;
    }
    this.busy = true;
    this.o.say('Fetching what is public on GitHub right now…');
    const cur: Reply<{ doc: T; hash: string }> = await this.o.publisher.current(this.o.token.value);
    this.busy = false;
    if (!cur.ok) {
      this.o.say(cur.error);
      this.o.rerender();
      return;
    }
    const built = this.o.build(cur.value.doc);
    this.review = { stateAtReview: this.o.stateKey(), hash: cur.value.hash, built };
    this.o.say(
      built.count
        ? 'Review the differences below, then confirm.'
        : `The public ${this.o.what} already has all of these values.`,
    );
    this.o.rerender();
  }

  private reviewPanel(r: Review<T>): HTMLElement {
    const box = el('div', 'ac-review');
    box.append(
      el(
        'strong',
        '',
        `Public Save will change ${r.built.count} value${r.built.count === 1 ? '' : 's'} for every player:`,
      ),
      r.built.list,
    );
    if (r.built.problems.length) {
      const bad = el('div', 'ac-warn');
      bad.append(
        el('strong', '', 'This cannot be published:'),
        ...r.built.problems.slice(0, 5).map((p) => el('div', '', p)),
      );
      box.append(bad);
      return box;
    }
    if (!r.built.count) return box;
    const sure = el('input');
    sure.type = 'checkbox';
    sure.className = 'ac-sure';
    const sureRow = el('label', 'ac-row ac-check');
    sureRow.append(sure, el('span', '', 'I have read every change above and they are meant for all players.'));
    const word = el('input', 'ac-input ac-word');
    word.type = 'text';
    word.autocomplete = 'off';
    word.placeholder = `Type ${PUBLISH_WORD}`;
    word.setAttribute('aria-label', `Type ${PUBLISH_WORD} to confirm`);
    const go = btn('Public Save to GitHub', () => void this.publish(r), 'ac-btn ac-danger ac-publish');
    const sync = (): void => {
      go.disabled = this.busy || !sure.checked || word.value !== PUBLISH_WORD || !this.o.token.value;
    };
    sure.addEventListener('change', sync);
    word.addEventListener('input', sync);
    sync();
    box.append(sureRow, word, go);
    return box;
  }

  private async publish(r: Review<T>): Promise<void> {
    if (this.busy || r.stateAtReview !== this.o.stateKey()) {
      this.review = null;
      this.o.say(`The local ${this.o.what} changed after the review. Review them again.`);
      this.o.rerender();
      return;
    }
    this.busy = true;
    this.o.say('Publishing…');
    const done = await this.o.publisher.publish(
      this.o.token.value,
      r.built.next,
      r.hash,
      this.o.label(r.built.count, r.built),
    );
    this.busy = false;
    this.review = null;
    if (!done.ok) {
      this.o.say(
        `Not published: ${done.error}${done.problems?.length ? ` ${done.problems.slice(0, 2).join(' ')}` : ''} Nothing was changed on GitHub.`,
      );
    } else {
      this.o.token.value = '';
      this.o.onPublished(r.built.next);
      this.o.say(
        `Published to GitHub${done.value.url ? ` (${done.value.url})` : ''}. The game updates for everyone in about 2 minutes; your local copy stays until then and is cleaned up on the next start.`,
      );
    }
    this.o.rerender();
  }
}
