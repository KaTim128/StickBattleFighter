import { multiLine, readClipboard, singleLine, writeClipboard } from './clipboard';
import { guardTapThrough, onKeyTap } from './key-tap';

/**
 * The in-game keypad for every typed field (owner, 03/12/2026: "give the custom ingame keypad for everything that requires a keypad, do not use the default
 * phone keypad"). One keypad serves every text box, number box, password box and text area in the game, the Admin Console included: a tap on such a field
 * opens it at the bottom of the screen, it edits the field's own value and sends the same `input` and `change` events a real keyboard would, so no screen
 * needs to know about it. The field is set to `inputmode="none"` before it takes focus and is blurred at once, so the phone's keyboard never appears.
 * Profile names keep their own keypad (`name-keypad.ts`, which also validates them).
 *
 * It is used on touch devices (and with `?keypad=1`, for checking it on a desktop). A desktop with a mouse keeps typing straight into the fields. A field can
 * opt out with `data-keypad="off"` or ask for the number pad with `data-keypad="number"`. Hardware keys also work while it is open.
 */
export type FieldKind = 'number' | 'text' | 'longtext';

const TEXT_TYPES = new Set(['text', 'password', 'search', 'email', 'url', 'tel', '']);

/** Which keypad a field needs (null: not a typed field, so no keypad). */
export function fieldKindOf(tag: string, type: string, override?: string): FieldKind | null {
  if (override === 'off') return null;
  const t = tag.toLowerCase();
  if (t === 'textarea') return 'longtext';
  if (t !== 'input') return null;
  const ty = type.toLowerCase();
  if (ty === 'number' || override === 'number') return 'number';
  return TEXT_TYPES.has(ty) ? 'text' : null;
}

/** Touch devices (and `?keypad=1`) get the in-game keypad; a browser driven by a test does not unless asked. */
export function keypadWanted(search: string, coarsePointer: boolean, automated: boolean): boolean {
  return /(^|[?&])keypad=1(&|$)/.test(search) || (coarsePointer && !automated);
}

export const NUMBER_MAX_CHARS = 12;

/** One key press on the number pad: digits, one decimal point, and a minus that flips the sign. */
export function numberAdd(buf: string, ch: string): string {
  if (ch === '-') return buf.startsWith('-') ? buf.slice(1) : `-${buf}`;
  const sign = buf.startsWith('-') ? '-' : '';
  const body = buf.slice(sign.length);
  if (ch === '.') {
    if (body.includes('.') || body.length >= NUMBER_MAX_CHARS) return buf;
    return `${sign}${body === '' ? '0' : body}.`;
  }
  if (!/^\d$/.test(ch) || body.length >= NUMBER_MAX_CHARS) return buf;
  return body === '0' ? `${sign}${ch}` : buf + ch;
}

const NUMBER_PATTERN = /^-?\d+(\.\d+)?$/;

/** What to give the field while typing: the text, '' when empty, null while the number is half typed ("1." or "-"). */
export const numberCommit = (buf: string): string | null => (buf === '' ? '' : NUMBER_PATTERN.test(buf) ? buf : null);

/** The number to leave in the field when the pad is finished ("1." becomes "1"; a lone "-" becomes empty). */
export function numberFinal(buf: string): string {
  const t = buf.replace(/\.$/, '');
  return NUMBER_PATTERN.test(t) ? t : '';
}

/** Paste `pasted` into `current` at `caret` (code points; the end by default): numbers go through the number pad's rules, the rest is cut to the field's limit. */
export function pasteAt(
  kind: FieldKind,
  current: string,
  pasted: string,
  maxLength = -1,
  caret?: number,
): { text: string; caret: number } {
  if (kind === 'number') {
    const text = [...singleLine(pasted)].reduce(numberAdd, current);
    return { text, caret: [...text].length };
  }
  const chars = [...current];
  const at = Math.max(0, Math.min(caret ?? chars.length, chars.length));
  const add = [...(kind === 'longtext' ? multiLine(pasted) : singleLine(pasted))];
  const room = maxLength > 0 ? Math.max(0, maxLength - chars.length) : add.length;
  const taken = add.slice(0, room);
  chars.splice(at, 0, ...taken);
  return { text: chars.join(''), caret: at + taken.length };
}

export const pasteInto = (kind: FieldKind, current: string, pasted: string, maxLength = -1): string =>
  pasteAt(kind, current, pasted, maxLength).text;

const LETTERS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const DIGITS = '1234567890';
const SYMBOLS = ['-_.,:;!?()', '@#$%&*+=/~', `'"<>[]{}\\|`];
const NUMBER_ROWS = ['123', '456', '789'];

type FieldEl = HTMLInputElement | HTMLTextAreaElement;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

export class FieldKeypad {
  private readonly root: HTMLDivElement;
  private readonly panel: HTMLDivElement;
  private readonly title: HTMLElement;
  private readonly hint: HTMLElement;
  private readonly showKey: HTMLButtonElement;
  private readonly field: HTMLElement;
  private readonly message: HTMLElement;
  private readonly keys: HTMLElement;
  private target: FieldEl | null = null;
  private kind: FieldKind = 'text';
  private text = '';
  /** Where typing goes: a position among the characters (code points), 0 to the length. */
  private caret = 0;
  private original = '';
  private upper = false;
  private symbols = false;
  private reveal = false;
  private readonly onKey = (e: KeyboardEvent): void => this.handleKey(e);

  constructor(parent: HTMLElement) {
    this.root = el('div', 'nk-root fk-root');
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', 'Keypad');
    // A tap on the dim area outside the panel finishes the entry and keeps what was typed (Cancel is the way to drop it).
    this.root.addEventListener('pointerdown', (e) => {
      if (e.target === this.root) this.done();
    });
    this.panel = el('div', 'nk-panel fk-panel');
    const head = el('div', 'nk-head');
    this.title = el('strong', 'nk-title');
    this.hint = el('span', 'nk-count');
    this.showKey = this.key('Show', 'nk-key nk-action fk-show', () => {
      this.reveal = !this.reveal;
      this.render();
    });
    head.append(this.title, this.hint, this.showKey);
    this.field = el('div', 'nk-field fk-field');
    this.field.setAttribute('role', 'textbox');
    this.field.setAttribute('aria-readonly', 'true');
    this.field.addEventListener('click', (e) => this.placeCaret(e));
    this.message = el('div', 'nk-message');
    this.keys = el('div', 'nk-keys');
    this.panel.append(head, this.field, this.message, this.keys);
    this.root.append(this.panel);
    parent.appendChild(this.root);
    guardTapThrough(this.root);
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  /** The field being edited (for the page's own checks). */
  get current(): FieldEl | null {
    return this.target;
  }

  open(target: FieldEl, kind: FieldKind): void {
    if (this.target === target && this.isOpen) return;
    if (this.isOpen) this.finish(); // another field was tapped: keep what was typed in the first
    this.target = target;
    this.kind = kind;
    this.original = target.value;
    this.text = target.value;
    this.caret = [...this.text].length;
    this.upper = false;
    this.symbols = false;
    this.reveal = false;
    this.title.textContent = this.labelOf(target);
    this.hint.textContent = this.hintOf(target);
    this.message.textContent = '';
    this.panel.classList.toggle('fk-num', kind === 'number');
    this.panel.classList.toggle('fk-long', kind === 'longtext');
    this.panel.classList.toggle('fk-wrap', kind !== 'number');
    this.root.hidden = false;
    this.render();
    window.addEventListener('keydown', this.onKey, true);
    // A password manager or the phone's own paste can fill the real field behind the keypad: take that value in, and for a password box shut the keypad
    // (owner, 17/12/2026: the field showed it filled while the keypad stayed open and empty).
    target.addEventListener('input', this.onOutside);
    if (target instanceof HTMLInputElement && target.type === 'password') target.autocomplete = 'new-password';
  }

  private pushing = false;
  private readonly onOutside = (): void => {
    const t = this.target;
    if (!t || this.pushing || t.value === this.text) return;
    this.text = t.value;
    this.caret = [...this.text].length;
    if (this.isPassword() && this.text !== '') this.done();
    else this.render(true);
  };

  close(): void {
    this.target?.removeEventListener('input', this.onOutside);
    this.root.hidden = true;
    this.target = null;
    window.removeEventListener('keydown', this.onKey, true);
  }

  private labelOf(t: FieldEl): string {
    const label = t.labels?.[0];
    // The label's own words only (a label can hold other text, like a "built-in 4" note beside the box).
    const words = label
      ? [...label.childNodes]
          .filter((n) => n.nodeType === Node.TEXT_NODE)
          .map((n) => n.textContent ?? '')
          .join('')
      : '';
    const own =
      t.getAttribute('aria-label') || words.trim() || label?.textContent || t.getAttribute('placeholder') || t.title;
    return (own || 'Type here').trim().slice(0, 60);
  }

  private hintOf(t: FieldEl): string {
    if (this.kind === 'number' && t instanceof HTMLInputElement && t.min !== '' && t.max !== '')
      return `Allowed ${t.min} to ${t.max}`;
    return t.maxLength > 0 ? `${[...this.text].length}/${t.maxLength}` : '';
  }

  private isPassword(): boolean {
    return this.target instanceof HTMLInputElement && this.target.type === 'password';
  }

  private key(label: string, cls: string, onTap: () => void): HTMLButtonElement {
    const b = el('button', cls, label);
    b.type = 'button';
    onKeyTap(b, onTap, cls.includes('nk-back'));
    return b;
  }

  private char(ch: string): HTMLButtonElement {
    const shown = this.upper && /[a-z]/.test(ch) ? ch.toUpperCase() : ch;
    const b = this.key(shown, 'nk-key', () => this.add(shown));
    b.dataset.ch = ch;
    return b;
  }

  private buildKeys(): void {
    this.keys.textContent = '';
    if (this.kind === 'number') {
      for (const row of NUMBER_ROWS) this.keys.append(this.row(...[...row].map((c) => this.char(c))));
      this.keys.append(this.row(this.char('.'), this.char('0'), this.char('-')));
      this.keys.append(
        this.row(
          this.key('⌫', 'nk-key nk-back', () => this.backspace()),
          this.key('Delete all', 'nk-key nk-clear', () => this.clearAll()),
          this.key('Copy', 'nk-key nk-action nk-copy', () => void this.copy()),
          this.key('Paste', 'nk-key nk-action nk-paste', () => void this.paste()),
          this.key('Cancel', 'nk-key nk-action nk-cancel', () => this.cancel()),
          this.key('Done', 'nk-key nk-action nk-confirm', () => this.done()),
        ),
      );
      return;
    }
    this.keys.append(this.row(...[...DIGITS].map((c) => this.char(c))));
    if (this.symbols) {
      SYMBOLS.forEach((chars, i) => {
        const keys = [...chars].map((c) => this.char(c));
        if (i === SYMBOLS.length - 1) {
          keys.push(this.key('⌫', 'nk-key nk-wide nk-back', () => this.backspace()));
          keys.push(this.key('Delete all', 'nk-key nk-wide nk-clear', () => this.clearAll()));
        }
        this.keys.append(this.row(...keys));
      });
    } else {
      LETTERS.forEach((chars, i) => {
        const keys = [...chars].map((c) => this.char(c));
        if (i === LETTERS.length - 1) {
          const shift = this.key('⇧', `nk-key nk-wide nk-shift${this.upper ? ' on' : ''}`, () => {
            this.upper = !this.upper;
            this.render();
          });
          keys.unshift(shift);
          keys.push(this.key('⌫', 'nk-key nk-wide nk-back', () => this.backspace()));
          keys.push(this.key('Delete all', 'nk-key nk-wide nk-clear', () => this.clearAll()));
        }
        this.keys.append(this.row(...keys));
      });
    }
    const bottom = this.row(
      this.key(this.symbols ? 'ABC' : '?123', 'nk-key nk-action', () => {
        this.symbols = !this.symbols;
        this.render();
      }),
      this.key('Cancel', 'nk-key nk-action nk-cancel', () => this.cancel()),
      this.key('Copy', 'nk-key nk-action nk-copy', () => void this.copy()),
      this.key('Paste', 'nk-key nk-action nk-paste', () => void this.paste()),
      this.key('Space', 'nk-key nk-space', () => this.add(' ')),
    );
    if (this.kind === 'longtext') bottom.append(this.key('↵', 'nk-key nk-action', () => this.add('\n')));
    bottom.append(this.key('Done', 'nk-key nk-action nk-confirm', () => this.done()));
    bottom.classList.add('nk-bottom');
    this.keys.append(bottom);
  }

  private row(...children: HTMLElement[]): HTMLDivElement {
    const r = el('div', 'nk-row');
    r.append(...children);
    return r;
  }

  private add(ch: string): void {
    const t = this.target;
    if (!t) return;
    if (this.kind === 'number') {
      this.text = numberAdd(this.text, ch);
      this.caret = [...this.text].length;
    } else {
      const chars = [...this.text];
      if (t.maxLength > 0 && chars.length >= t.maxLength) {
        this.message.textContent = `At most ${t.maxLength} characters.`;
        return;
      }
      chars.splice(this.caret, 0, ch);
      this.text = chars.join('');
      this.caret += 1;
    }
    this.message.textContent = '';
    this.push();
    this.render(true);
  }

  /** Copy everything typed so far. */
  private async copy(): Promise<void> {
    const r = await writeClipboard(this.text);
    this.message.textContent = r.ok ? 'Copied.' : r.error;
  }

  /** Paste the clipboard at the end of the text. */
  private async paste(): Promise<void> {
    const r = await readClipboard();
    if (!r.ok) this.message.textContent = r.error;
    else this.pasteText(r.value);
  }

  private pasteText(pasted: string): void {
    const t = this.target;
    if (!t) return;
    const r = pasteAt(this.kind, this.text, pasted, t.maxLength, this.caret);
    this.message.textContent = r.text === this.text ? 'Nothing to paste.' : '';
    this.text = r.text;
    this.caret = r.caret;
    this.push();
    // A pasted password goes straight into the (masked) field and the keypad closes.
    if (this.isPassword() && r.text !== '' && r.text !== this.original) {
      this.done();
      return;
    }
    this.render(true);
  }

  /** Delete the character before the caret. */
  private backspace(): void {
    const chars = [...this.text];
    if (this.caret > 0) {
      chars.splice(this.caret - 1, 1);
      this.caret -= 1;
    }
    this.text = chars.join('');
    this.message.textContent = '';
    this.push();
    this.render(true);
  }

  /** Delete everything typed (its own key: Backspace only ever removes one character). */
  private clearAll(): void {
    this.text = '';
    this.caret = 0;
    this.message.textContent = '';
    this.push();
    this.render(true);
  }

  private moveCaret(to: number): void {
    this.caret = Math.max(0, Math.min(to, [...this.text].length));
    this.render(true);
  }

  /** A tap on the text puts the caret at the nearest character gap (a drag only scrolls, and sends no click). */
  private placeCaret(e: MouseEvent): void {
    if (this.kind === 'number') return;
    const spans = [...this.field.querySelectorAll<HTMLElement>('.nk-ch')];
    if (spans.length === 0) return;
    let best = spans.length;
    let bestDistance = Number.POSITIVE_INFINITY;
    spans.forEach((sp, i) => {
      const r = sp.getBoundingClientRect();
      const dy = e.clientY < r.top ? r.top - e.clientY : e.clientY > r.bottom ? e.clientY - r.bottom : 0;
      const before = Math.abs(e.clientX - r.left);
      const after = Math.abs(e.clientX - r.right);
      const d = dy * 1000 + Math.min(before, after);
      if (d < bestDistance) {
        bestDistance = d;
        best = before <= after ? i : i + 1;
      }
    });
    this.moveCaret(best);
  }

  /** Give the field the text as typed so far, with the same `input` event a keyboard sends (so live checks and previews keep working). */
  private push(): void {
    const t = this.target;
    if (!t) return;
    const v = this.kind === 'number' ? numberCommit(this.text) : this.text;
    if (v === null || v === t.value) return;
    this.pushing = true;
    t.value = v;
    t.dispatchEvent(new Event('input', { bubbles: true }));
    this.pushing = false;
  }

  /** Finish and keep the text (a `change` event, as when a field loses focus after an edit). */
  private done(): void {
    if (this.kind === 'number') {
      this.text = numberFinal(this.text);
      this.push();
    }
    this.finish();
  }

  private finish(): void {
    const t = this.target;
    const changed = !!t && t.value !== this.original;
    this.close();
    if (t?.isConnected && changed) t.dispatchEvent(new Event('change', { bubbles: true }));
  }

  /** Put the field back as it was when the keypad opened. */
  private cancel(): void {
    const t = this.target;
    this.close();
    if (t && t.value !== this.original) {
      t.value = this.original;
      t.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }

  private render(keepScroll = false): void {
    this.buildKeys();
    const scroll = this.field.scrollTop;
    this.field.textContent = '';
    const chars = [...this.text];
    const mask = this.isPassword() && !this.reveal;
    const caretEl = el('span', 'nk-caret');
    if (this.kind === 'number') this.field.append(el('span', 'nk-text', this.text), caretEl);
    else {
      chars.forEach((c, i) => {
        if (i === this.caret) this.field.append(caretEl);
        this.field.append(el('span', 'nk-ch', mask ? '•' : c));
      });
      if (this.caret >= chars.length) this.field.append(caretEl);
    }
    this.showKey.hidden = !this.isPassword();
    this.showKey.textContent = this.reveal ? 'Hide' : 'Show';
    this.hint.textContent = this.hintOf(this.target ?? ({ maxLength: -1 } as FieldEl));
    this.field.scrollTop = keepScroll ? scroll : 0;
    // Keep the caret in sight (only the field scrolls, never the page).
    const f = this.field.getBoundingClientRect();
    const c = caretEl.getBoundingClientRect();
    if (c.bottom > f.bottom) this.field.scrollTop += c.bottom - f.bottom + 4;
    else if (c.top < f.top) this.field.scrollTop -= f.top - c.top + 4;
  }

  /** A hardware keyboard types into the keypad too; no key reaches the game while it is open. */
  private handleKey(e: KeyboardEvent): void {
    if (!this.target) return;
    e.stopImmediatePropagation();
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'v') {
      void this.paste();
      e.preventDefault();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'c') {
      void this.copy();
      e.preventDefault();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Enter') {
      if (this.kind === 'longtext') this.add('\n');
      else this.done();
    } else if (e.key === 'Escape') this.cancel();
    else if (e.key === 'Backspace') this.backspace();
    else if (e.key === 'ArrowLeft' && this.kind !== 'number') this.moveCaret(this.caret - 1);
    else if (e.key === 'ArrowRight' && this.kind !== 'number') this.moveCaret(this.caret + 1);
    else if (e.key === 'Home' && this.kind !== 'number') this.moveCaret(0);
    else if (e.key === 'End' && this.kind !== 'number') this.moveCaret(Number.MAX_SAFE_INTEGER);
    else if (e.key.length === 1 && (this.kind !== 'number' || /^[0-9.-]$/.test(e.key))) this.add(e.key);
    else return;
    e.preventDefault();
  }
}

let shared: FieldKeypad | null = null;
/** The one field keypad of the page. */
export function fieldKeypad(): FieldKeypad {
  shared ??= new FieldKeypad(document.body);
  return shared;
}

function fieldOf(e: Event): { el: FieldEl; kind: FieldKind } | null {
  const t = e.target;
  if (!(t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement)) return null;
  if (t.disabled || t.readOnly) return null;
  const kind = fieldKindOf(t.tagName, t instanceof HTMLInputElement ? t.type : '', t.dataset.keypad);
  return kind ? { el: t, kind } : null;
}

let installed = false;
/**
 * Make every typed field of the page use the in-game keypad while `enabled()` says so. Works for fields made later too (the listeners are on the document).
 * Only a tap opens it, never a script that focuses a field.
 */
export function installFieldKeypad(enabled: () => boolean): void {
  if (installed) return;
  installed = true;
  let armed: FieldEl | null = null;
  const open = (f: { el: FieldEl; kind: FieldKind }): void => {
    fieldKeypad().open(f.el, f.kind);
    f.el.blur();
  };
  // Before the field takes focus: tell the phone it needs no keyboard, so none opens.
  document.addEventListener(
    'pointerdown',
    (e) => {
      const f = enabled() ? fieldOf(e) : null;
      if (!f) return;
      f.el.inputMode = 'none';
      armed = f.el;
    },
    true,
  );
  document.addEventListener(
    'focusin',
    (e) => {
      const f = enabled() ? fieldOf(e) : null;
      if (f && armed === f.el) open(f);
      armed = null;
    },
    true,
  );
  // A tap on a label focuses its field without a pointer event on the field itself.
  document.addEventListener(
    'click',
    (e) => {
      const f = enabled() ? fieldOf(e) : null;
      if (!f || fieldKeypad().current === f.el) return;
      f.el.inputMode = 'none';
      open(f);
    },
    true,
  );
}
