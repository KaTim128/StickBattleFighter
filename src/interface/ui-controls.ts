/**
 * Custom controls for every configuration screen (owner, 03/12/2026): no browser dropdowns or check boxes.
 * - `choiceRow`: a row of buttons, one selected (few options: arena, difficulty, mode...).
 * - `pickerButton`: a button showing the current choice that opens a card grid (many options: fighters).
 * - `switchButton`: an on/off toggle.
 * They only build DOM; the screens own the state and call back on change.
 */

export interface ChoiceItem<T extends string | number = string> {
  readonly id: T;
  readonly name: string;
}

function node<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

export interface ChoiceRowOptions<T extends string | number> {
  readonly label: string;
  readonly items: readonly ChoiceItem<T>[];
  readonly get: () => T;
  readonly set: (value: T) => void;
  /** Name of the data attribute each button carries (e.g. `arena` gives `data-arena="office"`). */
  readonly dataKey?: string;
  /** Read-only (a guest watching the host's choice): the selected one stays lit, the others stay buttons but do nothing. */
  readonly locked?: boolean;
  readonly className?: string;
}

/** A row of buttons of which exactly one is selected. */
export function choiceRow<T extends string | number>(o: ChoiceRowOptions<T>): HTMLElement {
  const group = node('div', `ui-choice ${o.className ?? ''}`.trim());
  group.setAttribute('role', 'radiogroup');
  group.setAttribute('aria-label', o.label);
  const buttons: HTMLButtonElement[] = [];
  const paint = (): void => {
    for (const b of buttons) {
      const on = b.dataset.choice === String(o.get());
      b.classList.toggle('selected', on);
      b.setAttribute('aria-checked', String(on));
    }
  };
  for (const it of o.items) {
    const b = node('button', 'ui-choice-btn', it.name);
    b.type = 'button';
    b.dataset.choice = String(it.id);
    if (o.dataKey) b.dataset[o.dataKey] = String(it.id);
    b.setAttribute('role', 'radio');
    if (o.locked) {
      b.setAttribute('aria-disabled', 'true');
      b.classList.add('locked');
    }
    b.addEventListener('click', () => {
      if (o.locked) return;
      o.set(it.id);
      paint();
    });
    buttons.push(b);
    group.append(b);
  }
  paint();
  return group;
}

export interface PickerOptions {
  readonly label: string;
  readonly title: string;
  readonly items: readonly ChoiceItem[];
  readonly get: () => string;
  readonly set: (id: string) => void;
  readonly dataKey?: string;
}

/** A button that shows the current choice and opens a sheet of cards to pick another. */
export function pickerButton(o: PickerOptions): HTMLElement {
  const b = node('button', 'ui-picker');
  b.type = 'button';
  b.setAttribute('aria-haspopup', 'dialog');
  b.setAttribute('aria-label', o.label);
  if (o.dataKey) b.dataset[o.dataKey] = '';
  const value = node('span', 'ui-picker-value');
  b.append(value, node('span', 'ui-picker-caret', '▸'));
  const name = (): string => o.items.find((i) => i.id === o.get())?.name ?? '';
  const paint = (): void => {
    value.textContent = name();
    b.dataset.value = o.get();
  };
  paint();
  b.addEventListener('click', () =>
    openSheet(o.title, o.items, o.get(), (id) => {
      o.set(id);
      paint();
    }),
  );
  return b;
}

/** The card sheet: a dimmed backdrop and a grid of cards; a tap picks and closes, the backdrop or Close cancels. */
function openSheet(title: string, items: readonly ChoiceItem[], current: string, pick: (id: string) => void): void {
  const back = node('div', 'ui-sheet-back');
  const sheet = node('div', 'ui-sheet');
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-label', title);
  const close = (): void => back.remove();
  const head = node('div', 'ui-sheet-head');
  const x = node('button', 'ui-btn ui-sheet-close', 'Close');
  x.type = 'button';
  x.addEventListener('click', close);
  head.append(node('strong', '', title), x);
  const grid = node('div', 'ui-sheet-grid');
  for (const it of items) {
    const c = node('button', `ui-card${it.id === current ? ' selected' : ''}`, it.name);
    c.type = 'button';
    c.dataset.id = it.id;
    c.addEventListener('click', () => {
      pick(it.id);
      close();
    });
    grid.append(c);
  }
  back.addEventListener('click', (e) => {
    if (e.target === back) close();
  });
  sheet.append(head, grid);
  back.append(sheet);
  document.body.append(back);
}

export interface SwitchOptions {
  readonly label: string;
  readonly get: () => boolean;
  readonly set: (on: boolean) => void;
  readonly className?: string;
}

/** An on/off toggle with its caption: a switch button (role=switch) that slides between off and on. */
export function switchButton(o: SwitchOptions): HTMLButtonElement {
  const b = node('button', `ui-switch ${o.className ?? ''}`.trim());
  b.type = 'button';
  b.setAttribute('role', 'switch');
  b.append(node('span', 'ui-switch-knob'), node('span', 'ui-switch-text', o.label));
  const paint = (): void => {
    const on = o.get();
    b.classList.toggle('on', on);
    b.setAttribute('aria-checked', String(on));
  };
  paint();
  b.addEventListener('click', () => {
    o.set(!o.get());
    paint();
  });
  return b;
}
