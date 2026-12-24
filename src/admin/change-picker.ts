/** A list of changes with a tick box on each and one bulk button: the Review Changes list and the Local Saves Only list are both this. */
import { filterItems, SAVE_CATEGORIES, type SaveCategory, type SaveItem } from './local-saves';

export interface PickerState {
  readonly picked: Set<string>;
  query: string;
  category: SaveCategory | 'All';
}

export const newPickerState = (): PickerState => ({ picked: new Set(), query: '', category: 'All' });

export interface PickerOptions {
  readonly items: readonly SaveItem[];
  readonly state: PickerState;
  /** The bulk button's text. */
  readonly action: string;
  onAction(ids: string[]): void;
  readonly empty: string;
  /** Show the search box and the category buttons. */
  readonly filters?: boolean;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

export function changePicker(o: PickerOptions): HTMLElement {
  const root = el('div', 'ac-picker');
  const { state } = o;
  for (const id of [...state.picked]) if (!o.items.some((i) => i.id === id)) state.picked.delete(id);
  if (!o.items.length) {
    root.append(el('p', 'ac-line', o.empty));
    return root;
  }
  const list = el('div', 'ac-diff ac-scroll');
  const all = el('input');
  all.type = 'checkbox';
  const act = el('button', 'ac-btn ac-primary ac-pick-act');
  act.type = 'button';
  const shown = (): SaveItem[] => (o.filters ? filterItems(o.items, state.query, state.category) : [...o.items]);
  // Only what is on screen is acted on: a ticked change hidden by the search or a category stays ticked but is not moved.
  const chosen = (): string[] => shown().flatMap((i) => (state.picked.has(i.id) ? [i.id] : []));
  const count = (): void => {
    const n = chosen().length;
    act.textContent = `${o.action}${n ? ` (${n})` : ''}`;
    act.disabled = n === 0;
    all.checked = n > 0 && n === shown().length;
    all.indeterminate = n > 0 && n < shown().length;
  };
  const fill = (): void => {
    list.replaceChildren();
    const items = shown();
    if (!items.length) list.append(el('p', 'ac-line ac-small', 'No change matches the search and category.'));
    let scope = '';
    for (const i of items) {
      if (i.scope !== scope) {
        scope = i.scope;
        list.append(el('strong', 'ac-diff-scope', scope));
      }
      const row = el('label', 'ac-change ac-pickrow');
      row.dataset.change = i.id;
      const box = el('input');
      box.type = 'checkbox';
      box.checked = state.picked.has(i.id);
      box.setAttribute('aria-label', `Select ${i.scope}: ${i.field}`);
      box.addEventListener('change', () => {
        if (box.checked) state.picked.add(i.id);
        else state.picked.delete(i.id);
        count();
      });
      row.append(
        box,
        el('span', 'ac-diff-field', i.field),
        el('span', 'ac-from', i.from),
        el('span', 'ac-diff-arrow', '→'),
        el('span', 'ac-to', i.to),
      );
      list.append(row);
    }
    count();
  };
  all.addEventListener('change', () => {
    for (const i of shown())
      if (all.checked) state.picked.add(i.id);
      else state.picked.delete(i.id);
    fill();
  });
  act.addEventListener('click', () => {
    const ids = chosen();
    for (const id of ids) state.picked.delete(id);
    o.onAction(ids);
  });
  if (o.filters) {
    const search = el('input', 'ac-input ac-pick-search');
    search.type = 'search';
    search.placeholder = 'Search fighter, ability, stat or category';
    search.setAttribute('aria-label', 'Search saved changes');
    search.value = state.query;
    search.addEventListener('input', () => {
      state.query = search.value;
      fill();
    });
    const chips = el('div', 'ac-bar ac-pick-cats');
    for (const c of ['All', ...SAVE_CATEGORIES] as const) {
      const n = c === 'All' ? o.items.length : o.items.filter((i) => i.category === c).length;
      const chip = el('button', `ac-chip${c === state.category ? ' on' : ''}`, `${c} ${n}`);
      chip.type = 'button';
      chip.dataset.category = c;
      chip.addEventListener('click', () => {
        state.category = c;
        for (const other of chips.children) other.classList.toggle('on', other === chip);
        fill();
      });
      chips.append(chip);
    }
    root.append(search, chips);
  }
  const bar = el('div', 'ac-bar ac-pick-bar');
  const allLabel = el('label', 'ac-check');
  allLabel.append(all, el('span', '', 'Select all'));
  bar.append(allLabel, act);
  root.append(bar, list);
  fill();
  return root;
}
