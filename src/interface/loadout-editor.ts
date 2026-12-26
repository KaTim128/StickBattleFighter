import type { AbilityKit } from '../abilities/ability-def';
import { applyLoadout, benched, DEFAULT_LOADOUT, equippedIds, type Loadout, NORMAL_SLOTS } from '../abilities/loadout';
import { abilityIcon } from './ability-icons';
import type { SheetAbility } from './fighter-sheet';

export interface LoadoutFighter {
  readonly name: string;
  readonly colour: string;
  /** The fighter's own kit as it is listed, before any loadout: nothing outside it can be equipped. */
  readonly kit: AbilityKit;
  readonly loadout: Loadout;
  /** Name, description and button label of each ability, for this loadout. */
  sheet(loadout: Loadout): readonly SheetAbility[];
}

/** The four buttons and the reserve after the abilities on places `a` and `b` (0 to 3 the buttons, 4 onwards the reserve) change places. */
export function exchanged(kit: AbilityKit, loadout: Loadout, a: number, b: number): Loadout {
  const now = applyLoadout(kit, loadout);
  const ids = [...equippedIds(now), ...benched(now).map((a) => a.id)];
  const [x, y] = [ids[a], ids[b]];
  if (x === undefined || y === undefined) return loadout;
  ids[a] = y;
  ids[b] = x;
  return { equipped: ids.slice(0, NORMAL_SLOTS.length) };
}

/**
 * Customize Abilities (owner, 25/12/2026, Open Zone): the fighter's abilities, four on their buttons and the rest in reserve, and its ultimate, which is
 * always on. Tap one ability, then another, and they change places. Done keeps it for this fighter; Cancel or the close button changes nothing.
 */
export class LoadoutEditor {
  readonly root: HTMLDivElement;
  private fighter: LoadoutFighter | null = null;
  private draft: Loadout = DEFAULT_LOADOUT;
  private held: number | null = null;
  private onDone: ((loadout: Loadout) => void) | null = null;

  constructor(
    parent: HTMLElement,
    private readonly onOpenChange: (open: boolean) => void = () => {},
  ) {
    this.root = document.createElement('div');
    this.root.className = 'char-picker loadout-editor';
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', 'Customize abilities');
    this.root.innerHTML = `
      <div class="cp-card">
        <div class="cp-head"><h2>Customize abilities</h2><button type="button" class="cp-close" aria-label="Close">✕</button></div>
        <p class="lo-hint" aria-live="polite"></p>
        <div class="lo-slots"></div>
        <p class="lo-about"></p>
        <div class="cp-actions"><button type="button" class="ui-btn lo-reset">Standard</button><button type="button" class="ui-btn cp-cancel">Cancel</button><button type="button" class="ui-btn ui-btn--primary lo-done">Done</button></div>
      </div>`;
    parent.appendChild(this.root);
    const on = (selector: string, act: () => void): void =>
      this.root.querySelector(selector)!.addEventListener('click', act);
    on('.cp-close', () => this.close());
    on('.cp-cancel', () => this.close());
    on('.lo-reset', () => {
      this.draft = DEFAULT_LOADOUT;
      this.held = null;
      this.paint();
    });
    on('.lo-done', () => {
      const [done, kit] = [this.onDone, this.fighter?.kit];
      // Always written out in full, so what is kept never depends on what "standard" means later.
      const chosen = kit ? { equipped: equippedIds(applyLoadout(kit, this.draft)) } : this.draft;
      this.close();
      done?.(chosen);
    });
    this.root.addEventListener('click', (e) => {
      if (e.target === this.root) this.close();
    });
    this.root.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.root.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      this.close();
    });
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  open(fighter: LoadoutFighter, onDone: (loadout: Loadout) => void): void {
    this.fighter = fighter;
    this.draft = fighter.loadout;
    this.held = null;
    this.onDone = onDone;
    this.root.style.setProperty('--tile', fighter.colour);
    this.root.querySelector('h2')!.textContent = `${fighter.name}: customize abilities`;
    this.root.querySelector('.lo-about')!.textContent = '';
    this.paint();
    this.root.hidden = false;
    this.onOpenChange(true);
  }

  close(): void {
    if (this.root.hidden) return;
    this.root.hidden = true;
    this.fighter = this.onDone = null;
    this.onOpenChange(false);
  }

  private paint(): void {
    const f = this.fighter;
    if (!f) return;
    const sheet = f.sheet(this.draft);
    const own = [
      ...NORMAL_SLOTS.flatMap((slot) => sheet.find((a) => a.slot === slot) ?? []),
      ...sheet.filter((a) => a.alternative),
    ];
    const ult = sheet.find((a) => a.slot === 'ult');
    const about = this.root.querySelector('.lo-about')!;
    const tile = (a: SheetAbility, place: number | null): HTMLButtonElement => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'lo-slot';
      b.dataset.place = place === null ? 'ult' : String(place);
      b.dataset.ability = a.id;
      if (place === null) b.classList.add('ult');
      if (a.alternative) b.classList.add('reserve');
      const key = document.createElement('span');
      key.className = 'lo-key';
      key.textContent = place === null ? 'Ultimate' : a.alternative ? 'Reserve' : a.key;
      const icon = document.createElement('span');
      icon.className = 'lo-icon';
      icon.innerHTML = (a.icon ? abilityIcon(a.icon) : null) ?? '';
      const name = document.createElement('strong');
      name.textContent = a.name;
      b.append(key, icon, name);
      if (place !== null) {
        b.setAttribute('aria-pressed', String(place === this.held));
        b.classList.toggle('picked', place === this.held);
      }
      b.addEventListener('click', () => {
        about.textContent = a.description;
        if (place === null) return;
        if (this.held === null) this.held = place;
        else {
          if (this.held !== place) this.draft = exchanged(f.kit, this.draft, this.held, place);
          this.held = null;
        }
        this.paint();
      });
      return b;
    };
    this.root
      .querySelector('.lo-slots')!
      .replaceChildren(...own.map((a, i) => tile(a, i)), ...(ult ? [tile(ult, null)] : []));
    this.root.querySelector('.lo-hint')!.textContent =
      this.held === null ? 'Tap an ability, then tap where it should go.' : 'Now tap the one it changes places with.';
  }
}
