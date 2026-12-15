import { listenForPastedPicture, type PasteHooks, pasteButton } from '../assets/image-paste';
import { checkImageFile } from '../assets/image-store';
import {
  anchorPercent,
  BUTTON_LAYOUT,
  type ButtonPart,
  type ButtonStatus,
  LAYOUT_LIMITS,
  MENU_BUTTONS,
  type MenuButton,
  type PartState,
  STATE_LABEL,
  UNPLACED,
} from '../data/presentation/menu-buttons';
import { gameConfirm } from './game-dialog';

/** What the editor needs from the game: the three places a button's changes are kept (words, placement, picture) and a way to redraw the screen. */
export interface ButtonEditHost {
  /** The words on show for a lore key. */
  text(key: string, fallback: string): string;
  /** Local Save for words; false when the text is empty or the key is not accepted. */
  setText(key: string, text: string, fallback: string): boolean;
  /** Local Save of every game setting as it is now (the editor has already put its draft placement into the settings). */
  saveLayout(label: string): void;
  /** Put the saved settings back, dropping the draft placement. */
  revertLayout(): void;
  uploadImage(slot: string, file: File): Promise<void>;
  status(b: MenuButton): ButtonStatus;
  /** Redraw the current screen so the real cards show what was saved. */
  rebuild(): void;
  /** Open the Admin Console, where Public Save lives. */
  openPublishing(): void;
}

const PARTS: readonly ButtonPart[] = ['title', 'desc'];
const keyOf = (id: string, p: ButtonPart, f: 'X' | 'Y' | 'Size') => `${id}.${p}${f}`;

/**
 * On-screen button editor (owner, 13/12/2026). It works on the real cards of the Game Modes, Other Game Modes and Practice screens: pick a card, drag its title or
 * description, change their size, words and picture, and see exactly what players will see. Nothing is kept until Save locally; the draft is only the live
 * settings (the same numbers the game reads), so the preview cannot differ from the result.
 */
export class ButtonEditor {
  active = false;
  private picked: string | null = null;
  private bar: HTMLElement | null = null;
  private draft = new Map<string, number>();
  private title: string | null = null;
  private desc: string | null = null;
  private file: File | null = null;
  private previewUrl: string | null = null;
  private minimised = false;

  constructor(
    private readonly host: ButtonEditHost,
    private readonly screen: () => HTMLElement | null,
  ) {}

  private get dirty(): boolean {
    return this.draft.size > 0 || this.title !== null || this.desc !== null || this.file !== null;
  }

  /** Turn editing on or off for the screen being shown. */
  async setActive(on: boolean): Promise<void> {
    if (!on && this.dirty && !(await this.mayDiscard())) return;
    if (!on) this.discard();
    this.active = on;
    this.picked = null;
    this.bar?.remove();
    this.bar = null;
    this.host.rebuild();
  }

  /** A screen was just drawn: show the editing marks again. */
  refresh(): void {
    const sec = this.screen();
    sec?.classList.toggle('fe-editing', this.active);
    if (!this.active || !sec) return;
    const card = this.card(this.picked);
    if (!card && this.picked) {
      this.discard();
      this.picked = null;
    }
    if (card) this.mark(card);
    if (!this.picked) this.showHelp();
  }

  /** A screen without buttons opened: drop any unsaved draft and the panel. */
  leave(): void {
    if (!this.active && !this.bar) return;
    this.discard();
    this.active = false;
    this.picked = null;
    this.bar?.remove();
    this.bar = null;
  }

  async select(id: string): Promise<void> {
    if (id === this.picked) return;
    if (this.dirty && !(await this.mayDiscard())) return;
    this.discard();
    this.picked = id;
    this.host.rebuild();
  }

  private mayDiscard(): Promise<boolean> {
    return gameConfirm('This button has changes that are not saved. Drop them?', {
      title: 'Unsaved button changes',
      confirmLabel: 'Drop changes',
      danger: true,
    });
  }

  private discard(): void {
    if (this.draft.size > 0) this.host.revertLayout();
    this.draft.clear();
    this.title = null;
    this.desc = null;
    this.file = null;
    if (this.previewUrl) URL.revokeObjectURL(this.previewUrl);
    this.previewUrl = null;
  }

  private card(id: string | null): HTMLElement | null {
    if (!id) return null;
    return (
      this.screen()?.querySelector<HTMLElement>(`.fe-mode[data-gm="${id}"], .fe-mode[data-practice="${id}"]`) ?? null
    );
  }

  private button(id: string): MenuButton | undefined {
    return MENU_BUTTONS.find((b) => b.id === id);
  }

  private mark(card: HTMLElement): void {
    for (const c of this.screen()?.querySelectorAll('.fe-picked') ?? []) c.classList.remove('fe-picked');
    card.classList.add('fe-picked');
    card.scrollIntoView({ block: 'start', behavior: 'instant' });
    const b = this.button(card.dataset.gm ?? card.dataset.practice ?? '');
    if (!b) return;
    for (const part of PARTS) {
      const e = card.querySelector<HTMLElement>(part === 'title' ? '.fe-mode-name' : '.fe-mode-text');
      if (!e) continue;
      e.classList.add('fe-drag');
      e.addEventListener('pointerdown', (ev) => this.startDrag(ev, b, part, e, card));
    }
    this.showBar(b, card);
  }

  private num(id: string, part: ButtonPart, f: 'X' | 'Y' | 'Size'): number {
    return BUTTON_LAYOUT[keyOf(id, part, f)] ?? (f === 'Size' ? 1 : UNPLACED);
  }

  private setNum(id: string, part: ButtonPart, f: 'X' | 'Y' | 'Size', v: number): void {
    const k = keyOf(id, part, f);
    BUTTON_LAYOUT[k] = v;
    this.draft.set(`buttons.${k}`, v);
  }

  /** Apply the draft numbers to the real element so the card shows them now. */
  private paint(card: HTMLElement, id: string, part: ButtonPart): void {
    const e = card.querySelector<HTMLElement>(part === 'title' ? '.fe-mode-name' : '.fe-mode-text');
    if (!e) return;
    e.style.setProperty('--ts', String(this.num(id, part, 'Size')));
    const x = this.num(id, part, 'X');
    const y = this.num(id, part, 'Y');
    if (x >= 0 && y >= 0) {
      e.dataset.placed = '1';
      e.style.setProperty('--px', String(x));
      e.style.setProperty('--py', String(y));
    } else {
      delete e.dataset.placed;
      e.style.removeProperty('--px');
      e.style.removeProperty('--py');
    }
  }

  private startDrag(ev: PointerEvent, b: MenuButton, part: ButtonPart, e: HTMLElement, card: HTMLElement): void {
    ev.preventDefault();
    ev.stopPropagation();
    const box = (): { c: DOMRect; t: DOMRect } => ({ c: card.getBoundingClientRect(), t: e.getBoundingClientRect() });
    // Take the text out of the flow where it is now, so it does not jump when it is first picked up.
    if (!e.dataset.placed) {
      const { c, t } = box();
      this.setNum(b.id, part, 'X', anchorPercent(t.left - c.left, t.width, c.width));
      this.setNum(b.id, part, 'Y', anchorPercent(t.top - c.top, t.height, c.height));
      this.paint(card, b.id, part);
    }
    const start = box();
    const from = { x: ev.clientX, y: ev.clientY };
    e.setPointerCapture(ev.pointerId);
    const move = (m: PointerEvent): void => {
      const { c, t } = box();
      const left = start.t.left - c.left + (m.clientX - from.x);
      const top = start.t.top - c.top + (m.clientY - from.y);
      this.setNum(b.id, part, 'X', anchorPercent(left, t.width, c.width));
      this.setNum(b.id, part, 'Y', anchorPercent(top, t.height, c.height));
      this.paint(card, b.id, part);
      this.stateLine();
    };
    const up = (): void => {
      e.removeEventListener('pointermove', move);
      e.removeEventListener('pointerup', up);
      e.removeEventListener('pointercancel', up);
    };
    e.addEventListener('pointermove', move);
    e.addEventListener('pointerup', up);
    e.addEventListener('pointercancel', up);
  }

  // ---- the panel

  private showHelp(): void {
    this.bar?.remove();
    const bar = document.createElement('div');
    bar.className = 'be-bar';
    bar.dataset.editor = 'help';
    bar.append(
      this.text(
        'Pick a button to edit it. Then drag its title or description, change the words or the picture, and press Save locally.',
      ),
    );
    const row = this.row();
    row.append(this.btn('Done editing', () => void this.setActive(false), 'ui-btn'));
    bar.append(row);
    this.mount(bar);
  }

  /** A strip that stays when the panel is hidden, so a phone screen can be dragged on without the panel in the way. */
  private tab(bar: HTMLElement): HTMLElement {
    const r = this.row();
    r.classList.add('be-tab');
    const t = this.btn(this.minimised ? 'Show panel' : 'Hide panel', () => {
      this.minimised = !this.minimised;
      bar.classList.toggle('be-min', this.minimised);
      t.textContent = this.minimised ? 'Show panel' : 'Hide panel';
    });
    r.append(t);
    return r;
  }

  private text(s: string): HTMLElement {
    const d = document.createElement('div');
    d.className = 'be-state';
    d.textContent = s;
    return d;
  }

  private row(): HTMLElement {
    const r = document.createElement('div');
    r.className = 'be-row';
    return r;
  }

  private btn(label: string, fn: () => void, cls = 'ui-btn'): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.textContent = label;
    b.addEventListener('click', fn);
    return b;
  }

  private mount(bar: HTMLElement): void {
    this.bar?.remove();
    this.bar = bar;
    document.body.append(bar);
  }

  private stateLine(): void {
    const line = this.bar?.querySelector<HTMLElement>('.be-state');
    const id = this.picked;
    const b = id ? this.button(id) : undefined;
    if (!line || !b) return;
    const s = this.host.status(b);
    const word = (label: string, st: PartState): string => `${label}: ${STATE_LABEL[st]}`;
    line.textContent = `${this.dirty ? 'Not saved yet. ' : ''}${word('Words', s.words)} · ${word('Placement', s.layout)} · ${word('Picture', s.picture)}`;
  }

  private showBar(b: MenuButton, card: HTMLElement): void {
    const bar = document.createElement('div');
    bar.className = 'be-bar';
    bar.dataset.editor = b.id;
    const state = this.text('');
    bar.classList.toggle('be-min', this.minimised);
    bar.append(this.tab(bar), state);

    const titleKey = `mode:${b.id}:title`;
    const descKey = `mode:${b.id}:desc`;
    const field = (label: string, input: HTMLElement): HTMLLabelElement => {
      const l = document.createElement('label');
      l.append(label, input);
      return l;
    };
    const ti = document.createElement('input');
    ti.type = 'text';
    ti.value = this.title ?? this.host.text(titleKey, b.title);
    ti.dataset.field = 'title';
    ti.addEventListener('input', () => {
      this.title = ti.value;
      const n = card.querySelector<HTMLElement>('.fe-mode-name');
      if (n) n.textContent = ti.value;
      this.stateLine();
    });
    const di = document.createElement('textarea');
    di.value = this.desc ?? this.host.text(descKey, b.text);
    di.dataset.field = 'desc';
    di.addEventListener('input', () => {
      this.desc = di.value;
      const n = card.querySelector<HTMLElement>('.fe-mode-text');
      if (n) n.textContent = di.value;
      this.stateLine();
    });
    bar.append(field('Title', ti), field('Description', di));

    for (const part of PARTS) {
      const r = document.createElement('input');
      r.type = 'range';
      r.min = String(LAYOUT_LIMITS.sizeMin);
      r.max = String(LAYOUT_LIMITS.sizeMax);
      r.step = String(LAYOUT_LIMITS.sizeStep);
      r.value = String(this.num(b.id, part, 'Size'));
      r.dataset.field = `${part}Size`;
      r.addEventListener('input', () => {
        this.setNum(b.id, part, 'Size', Number(r.value));
        this.paint(card, b.id, part);
        this.stateLine();
      });
      bar.append(field(`${part === 'title' ? 'Title' : 'Description'} size`, r));
    }

    const pic = document.createElement('input');
    pic.type = 'file';
    pic.accept = 'image/png,image/jpeg,image/webp';
    pic.dataset.field = 'picture';
    const take = (f: File): boolean => {
      const problem = checkImageFile(f);
      if (problem) {
        state.textContent = problem;
        return false;
      }
      this.file = f;
      if (this.previewUrl) URL.revokeObjectURL(this.previewUrl);
      this.previewUrl = URL.createObjectURL(f);
      card.style.backgroundImage = `url("${this.previewUrl}")`;
      this.stateLine();
      return true;
    };
    pic.addEventListener('change', () => {
      const f = pic.files?.[0];
      if (f && !take(f)) pic.value = '';
    });
    const pasted: PasteHooks = {
      onPicture: (f) => void take(f),
      onProblem: (m) => {
        state.textContent = m;
      },
    };
    bar.append(field('Picture (PNG, JPG or WebP, up to 1 MB)', pic), pasteButton(pasted, 'ui-btn be-paste'));
    listenForPastedPicture(bar, pasted); // click the panel, press Ctrl+V

    const row = this.row();
    row.append(
      this.btn('Reset placement', () => {
        for (const part of PARTS) {
          this.setNum(b.id, part, 'X', UNPLACED);
          this.setNum(b.id, part, 'Y', UNPLACED);
          this.setNum(b.id, part, 'Size', 1);
          this.paint(card, b.id, part);
        }
        for (const r of bar.querySelectorAll<HTMLInputElement>('input[type=range]')) r.value = '1';
        this.stateLine();
      }),
      this.btn('Save locally', () => void this.save(b, state), 'ui-btn ui-primary'),
      this.btn('Cancel', () => {
        this.discard();
        this.host.rebuild();
      }),
      this.btn('Publish…', () => this.host.openPublishing()),
      this.btn('Done editing', () => void this.setActive(false)),
    );
    bar.append(row);
    this.mount(bar);
    this.stateLine();
  }

  /** Local Save: words to lore, placement to game settings, picture to the image store; each keeps its own publish route. */
  private async save(b: MenuButton, state: HTMLElement): Promise<void> {
    if (this.title !== null && !this.host.setText(`mode:${b.id}:title`, this.title, b.title)) {
      state.textContent = 'The title cannot be empty.';
      return;
    }
    if (this.desc !== null && !this.host.setText(`mode:${b.id}:desc`, this.desc, b.text)) {
      state.textContent = 'The description cannot be empty.';
      return;
    }
    if (this.draft.size > 0) this.host.saveLayout(b.title);
    if (this.file) {
      try {
        await this.host.uploadImage(b.imageSlot, this.file);
      } catch (e) {
        state.textContent = e instanceof Error ? e.message : 'The picture could not be saved.';
        return;
      }
    }
    this.draft.clear();
    this.title = null;
    this.desc = null;
    this.file = null;
    this.host.rebuild();
    const line = this.bar?.querySelector<HTMLElement>('.be-state');
    if (line) line.dataset.saved = '1';
  }
}
