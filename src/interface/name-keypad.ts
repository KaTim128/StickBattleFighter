import { type NameCheck, nameLength, PLAYER_NAME_MAX } from '../progression/player-name';
import { readClipboard, singleLine, writeClipboard } from './clipboard';
import { guardTapThrough, onKeyTap } from './key-tap';

/**
 * The in-game name keypad (owner, 02/12/2026): the ONLY way to type a profile name. A small panel at the bottom of the screen with the current name in a
 * display field (a plain element, never an input, so no phone keyboard can appear), the letters A to Z, the numbers 0 to 9, Shift, Backspace, Space, Cancel and
 * Confirm. The name stops at ten characters. Confirm hands the name to `onConfirm`, which validates and saves it; an error keeps the keypad open and shows why.
 * A hardware keyboard works the same way while it is open (letters, numbers, Space, Backspace, Enter, Escape) and the game's own keys never see those presses.
 */
export interface KeypadRequest {
  readonly title: string;
  readonly initial: string;
  /** Validate and save: ok closes the keypad, an error stays open with its message. */
  onConfirm(raw: string): NameCheck;
  onCancel?(): void;
}

const ROWS = ['1234567890', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** The characters of a name as the player sees them. */
function chars(text: string): string[] {
  const Seg = (
    Intl as unknown as {
      Segmenter?: new (
        l?: string,
        o?: { granularity: string },
      ) => { segment(t: string): Iterable<{ segment: string }> };
    }
  ).Segmenter;
  return Seg ? [...new Seg(undefined, { granularity: 'grapheme' }).segment(text)].map((s) => s.segment) : [...text];
}

export class NameKeypad {
  private readonly root: HTMLDivElement;
  private readonly title: HTMLElement;
  private readonly field: HTMLElement;
  private readonly count: HTMLElement;
  private readonly message: HTMLElement;
  private readonly letterKeys: HTMLButtonElement[] = [];
  private readonly shiftKey: HTMLButtonElement;
  private req: KeypadRequest | null = null;
  private text = '';
  private upper = false;
  private readonly onKey = (e: KeyboardEvent): void => this.handleKey(e);

  constructor(parent: HTMLElement) {
    this.root = el('div', 'nk-root');
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', 'Edit player name');
    const panel = el('div', 'nk-panel');
    // Taps on the dim area outside the panel cancel; the panel itself never closes by a stray tap.
    this.root.addEventListener('pointerdown', (e) => {
      if (e.target === this.root) this.cancel();
    });
    const head = el('div', 'nk-head');
    this.title = el('strong', 'nk-title');
    this.count = el('span', 'nk-count');
    head.append(this.title, this.count);
    this.field = el('div', 'nk-field');
    this.field.setAttribute('role', 'textbox');
    this.field.setAttribute('aria-readonly', 'true');
    this.message = el('div', 'nk-message');
    this.message.setAttribute('role', 'alert');
    const keys = el('div', 'nk-keys');
    for (const row of ROWS) {
      const r = el('div', 'nk-row');
      if (row === ROWS[3]) {
        this.shiftKey = this.key('⇧', 'nk-key nk-wide nk-shift', () => this.toggleShift());
        r.append(this.shiftKey);
      }
      for (const ch of row) r.append(this.letter(ch));
      if (row === ROWS[3]) {
        r.append(this.key('⌫', 'nk-key nk-wide nk-back', () => this.backspace()));
        r.append(this.key('Delete all', 'nk-key nk-wide nk-clear', () => this.clearAll()));
      }
      keys.append(r);
    }
    this.shiftKey ??= this.key('⇧', 'nk-key', () => this.toggleShift());
    const bottom = el('div', 'nk-row nk-bottom');
    bottom.append(
      this.key('Cancel', 'nk-key nk-action nk-cancel', () => this.cancel()),
      this.key('Copy', 'nk-key nk-action nk-copy', () => void this.copy()),
      this.key('Paste', 'nk-key nk-action nk-paste', () => void this.paste()),
      this.key('Space', 'nk-key nk-space', () => this.add(' ')),
      this.key('Confirm', 'nk-key nk-action nk-confirm', () => this.confirm()),
    );
    keys.append(bottom);
    panel.append(head, this.field, this.message, keys);
    this.root.append(panel);
    parent.appendChild(this.root);
    guardTapThrough(this.root);
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  /** The name shown in the display field right now (for tests and the owner's checks). */
  get value(): string {
    return this.text;
  }

  open(req: KeypadRequest): void {
    this.req = req;
    this.text = chars(req.initial).slice(0, PLAYER_NAME_MAX).join('');
    this.upper = false;
    this.title.textContent = req.title;
    this.message.textContent = '';
    this.root.hidden = false;
    this.render();
    window.addEventListener('keydown', this.onKey, true);
  }

  close(): void {
    this.root.hidden = true;
    this.req = null;
    window.removeEventListener('keydown', this.onKey, true);
  }

  private key(label: string, cls: string, onTap: () => void): HTMLButtonElement {
    const b = el('button', cls, label);
    b.type = 'button';
    onKeyTap(b, onTap, cls.includes('nk-back'));
    return b;
  }

  private letter(ch: string): HTMLButtonElement {
    const b = this.key(ch, 'nk-key', () => this.add(this.upper && /[a-z]/.test(ch) ? ch.toUpperCase() : ch));
    b.dataset.ch = ch;
    this.letterKeys.push(b);
    return b;
  }

  private toggleShift(): void {
    this.upper = !this.upper;
    this.render();
  }

  private add(ch: string): void {
    if (!this.req) return;
    if (nameLength(this.text) >= PLAYER_NAME_MAX) {
      this.message.textContent = `At most ${PLAYER_NAME_MAX} characters.`;
      return;
    }
    this.text += ch;
    this.message.textContent = '';
    this.render();
  }

  private async copy(): Promise<void> {
    const r = await writeClipboard(this.text);
    this.message.textContent = r.ok ? 'Copied.' : r.error;
  }

  /** Paste at the end: only the characters a name may hold (letters, numbers, spaces), cut at the length limit. */
  private async paste(): Promise<void> {
    const r = await readClipboard();
    if (!r.ok) {
      this.message.textContent = r.error;
      return;
    }
    const room = PLAYER_NAME_MAX - nameLength(this.text);
    const add = [...singleLine(r.value)].filter((c) => /^[a-zA-Z0-9 ]$/.test(c)).slice(0, Math.max(0, room));
    this.message.textContent = add.length ? '' : 'Nothing to paste.';
    this.text += add.join('');
    this.render();
  }

  private backspace(): void {
    const c = chars(this.text);
    c.pop();
    this.text = c.join('');
    this.message.textContent = '';
    this.render();
  }

  /** Delete everything typed (Backspace only ever removes one character). */
  private clearAll(): void {
    this.text = '';
    this.message.textContent = '';
    this.render();
  }

  private confirm(): void {
    const req = this.req;
    if (!req) return;
    const r = req.onConfirm(this.text);
    if (r.ok) this.close();
    else this.message.textContent = r.error;
  }

  private cancel(): void {
    const req = this.req;
    this.close();
    req?.onCancel?.();
  }

  private render(): void {
    this.field.textContent = '';
    this.field.append(el('span', 'nk-text', this.text), el('span', 'nk-caret'));
    this.count.textContent = `${nameLength(this.text)}/${PLAYER_NAME_MAX}`;
    for (const b of this.letterKeys) {
      const ch = b.dataset.ch!;
      b.textContent = this.upper && /[a-z]/.test(ch) ? ch.toUpperCase() : ch;
    }
    this.shiftKey.classList.toggle('on', this.upper);
  }

  /** A hardware keyboard types into the keypad too; no key reaches the game while it is open. */
  private handleKey(e: KeyboardEvent): void {
    if (!this.req) return;
    e.stopImmediatePropagation();
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'v') {
      void this.paste();
      e.preventDefault();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Enter') this.confirm();
    else if (e.key === 'Escape') this.cancel();
    else if (e.key === 'Backspace') this.backspace();
    else if (e.key === ' ') this.add(' ');
    else if (/^[a-zA-Z0-9]$/.test(e.key)) this.add(e.key);
    else return;
    e.preventDefault();
  }
}

let shared: NameKeypad | null = null;
/** The one keypad of the page (Settings and the front end share it, so only one can ever be open). */
export function nameKeypad(): NameKeypad {
  shared ??= new NameKeypad(document.body);
  return shared;
}
