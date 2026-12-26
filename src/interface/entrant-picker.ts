/**
 * The administrator's tournament line-up (owner, 24/12/2026): after the arena is chosen, tick who takes part. The player's own fighter is always
 * in; the draw starts once the field is full. Every size has this screen (owner, 26/12/2026): a roster no larger than the draw simply comes with everyone
 * ticked. The last line-up is remembered on this device.
 */
export interface EntrantPickerOptions {
  readonly fighters: readonly { readonly id: string; readonly name: string }[];
  /** The fighter the player chose: ticked and locked. */
  readonly player: string;
  /** How many take part. A smaller roster means everyone does. */
  readonly size: number;
  face?(id: string): string | undefined;
  onStart(entrants: readonly string[]): void;
}

const KEY = 'stickman-arena.tournament-entrants.v1';

function remembered(): string[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(list) ? list.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return []; // unreadable or blocked storage: start with nobody ticked
  }
}

function remember(ids: readonly string[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(ids));
  } catch {
    // Storage blocked (private mode): the line-up is simply not kept for next time.
  }
}

function node<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  e.textContent = text;
  return e;
}

export function openEntrantPicker(parent: HTMLElement, o: EntrantPickerOptions): HTMLElement {
  parent.querySelector('.tn-pick')?.remove();
  const need = Math.min(o.size, o.fighters.length);
  const known = new Set(o.fighters.map((f) => f.id));
  const chosen = new Set<string>([o.player]);
  for (const id of need === o.fighters.length ? known : remembered())
    if (known.has(id) && chosen.size < need) chosen.add(id);

  const root = node('div', 'tn-board tn-pick');
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', 'Choose the fighters in this tournament');
  const count = node('p', 'tn-pick-count');
  count.setAttribute('role', 'status');
  const scroll = node('div', 'tn-board-scroll');
  const grid = node('div', 'tn-pick-grid');
  const tiles = new Map<string, HTMLButtonElement>();
  const button = (cls: string, text: string, onClick: () => void): HTMLButtonElement => {
    const b = node('button', `ui-btn ${cls}`, text);
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  };
  const start = button('ui-btn--primary tn-pick-start', 'START', () => {
    const entrants = [...chosen];
    remember(entrants);
    root.remove();
    o.onStart(entrants);
  });
  const paint = (): void => {
    count.textContent = `${chosen.size} of ${need} fighters ticked`;
    start.disabled = chosen.size !== need;
    for (const [id, tile] of tiles) {
      const on = chosen.has(id);
      tile.setAttribute('aria-pressed', String(on));
      tile.disabled = id === o.player || (!on && chosen.size >= need);
    }
  };
  for (const f of o.fighters) {
    const tile = button('tn-pick-tile', '', () => {
      if (!chosen.delete(f.id)) chosen.add(f.id);
      paint();
    });
    tile.dataset.fighter = f.id;
    const url = o.face?.(f.id);
    if (url) {
      const img = node('img', 'tn-pick-face');
      img.src = url;
      img.alt = '';
      tile.append(img);
    }
    tile.append(node('span', 'tn-pick-name', f.name));
    tiles.set(f.id, tile);
    grid.append(tile);
  }
  const fill = button('tn-pick-fill', 'Fill randomly', () => {
    const rest = o.fighters.map((f) => f.id).filter((id) => !chosen.has(id));
    while (chosen.size < need) chosen.add(rest.splice(Math.floor(Math.random() * rest.length), 1)[0]!);
    paint();
  });
  const clear = button('tn-pick-clear', 'Clear', () => {
    chosen.clear();
    chosen.add(o.player);
    paint();
  });
  const actions = node('div', 'tn-pick-actions');
  actions.append(
    button('tn-pick-back', 'Back', () => root.remove()),
    clear,
    fill,
    start,
  );
  scroll.append(grid);
  root.append(node('h2', 'tn-board-title', 'WHO IS IN THE TOURNAMENT?'), count, scroll, actions);
  paint();
  parent.append(root);
  return root;
}
