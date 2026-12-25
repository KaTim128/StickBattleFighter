import { accentColour } from './accent-colour';

/**
 * Open Zone "Change Character" (owner plan O1): a compact overlay with every fighter's portrait; picking one swaps the player's fighter
 * on the spot. It is built from the same portraits the select screen uses, so nothing is drawn again. Presentation only.
 *
 * With `confirm` (Open Zone "Change Opponent", owner 20/12/2026) a tap only highlights a fighter; Confirm applies it and Cancel closes
 * without changing anything, so a stray tap never swaps the opponent.
 */
export interface PickerFighter {
  readonly id: string;
  readonly name: string;
  readonly colour: string;
}

export interface PickerOptions {
  /** The heading and dialog label (default "Change character"). */
  readonly title?: string;
  /** Pick, then Confirm or Cancel, instead of applying on the first tap. */
  readonly confirm?: boolean;
}

export class CharacterPicker {
  readonly root: HTMLDivElement;
  private readonly grid: HTMLDivElement;
  private readonly confirmButton: HTMLButtonElement | null;
  private picked: string | null = null;

  constructor(
    parent: HTMLElement,
    private readonly pick: (id: string) => void,
    private readonly onOpenChange: (open: boolean) => void,
    private readonly options: PickerOptions = {},
  ) {
    const title = options.title ?? 'Change character';
    this.root = document.createElement('div');
    this.root.className = 'char-picker';
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', title);
    this.root.innerHTML = `
      <div class="cp-card">
        <div class="cp-head"><h2></h2><button type="button" class="cp-close" aria-label="Close">✕</button></div>
        <div class="cp-grid"></div>
        ${
          options.confirm
            ? '<div class="cp-actions"><button type="button" class="ui-btn cp-cancel">Cancel</button><button type="button" class="ui-btn ui-btn--primary cp-confirm" disabled>Confirm</button></div>'
            : ''
        }
      </div>`;
    this.root.querySelector('h2')!.textContent = title;
    this.grid = this.root.querySelector('.cp-grid')!;
    this.confirmButton = this.root.querySelector<HTMLButtonElement>('.cp-confirm');
    parent.appendChild(this.root);
    this.root.querySelector('.cp-close')!.addEventListener('click', () => this.close());
    this.root.querySelector('.cp-cancel')?.addEventListener('click', () => this.close());
    this.confirmButton?.addEventListener('click', () => {
      const id = this.picked;
      if (!id) return;
      this.close();
      this.pick(id);
    });
    this.root.addEventListener('click', (e) => {
      if (e.target === this.root) this.close();
    });
    this.root.addEventListener('pointerdown', (e) => e.stopPropagation());
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  open(fighters: readonly PickerFighter[], portraits: ReadonlyMap<string, string>, currentId: string): void {
    this.picked = null;
    if (this.confirmButton) this.confirmButton.disabled = true;
    this.grid.replaceChildren(
      ...fighters.map((f) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'cp-tile';
        b.dataset.fighter = f.id;
        b.style.setProperty('--tile', accentColour(f.colour));
        b.disabled = f.id === currentId;
        if (f.id === currentId) b.classList.add('current');
        if (this.options.confirm) b.setAttribute('aria-pressed', 'false');
        // The picture keeps its place while it is still being drawn, so no card collapses to its name.
        const face = document.createElement('span');
        face.className = 'cp-face';
        b.appendChild(face);
        this.show(face, portraits.get(f.id));
        const name = document.createElement('span');
        name.textContent = f.name;
        b.appendChild(name);
        b.addEventListener('click', () => {
          if (!this.options.confirm) {
            this.close();
            this.pick(f.id);
            return;
          }
          this.picked = f.id;
          for (const t of this.grid.querySelectorAll<HTMLButtonElement>('.cp-tile')) {
            const on = t === b;
            t.classList.toggle('picked', on);
            t.setAttribute('aria-pressed', String(on));
          }
          if (this.confirmButton) this.confirmButton.disabled = false;
        });
        return b;
      }),
    );
    this.root.hidden = false;
    this.onOpenChange(true);
  }

  /** A fighter's portrait has just been drawn: an open picker shows it at once. */
  setPortrait(id: string, url: string): void {
    const face = this.grid.querySelector<HTMLElement>(`.cp-tile[data-fighter="${CSS.escape(id)}"] .cp-face`);
    if (face) this.show(face, url);
  }

  private show(face: HTMLElement, url: string | undefined): void {
    if (!url) return;
    const img = document.createElement('img');
    img.src = url;
    img.alt = '';
    face.replaceChildren(img);
  }

  close(): void {
    if (this.root.hidden) return;
    this.root.hidden = true;
    this.picked = null;
    this.onOpenChange(false);
  }
}
