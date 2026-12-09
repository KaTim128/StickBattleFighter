import { playableFighters } from '../characters/roster';
import type { CharacterLibrary } from '../characters/schema';
import { defaultPart, PART_LIBRARY, partDef } from '../data/skins/part-library';
import {
  ABILITY_SLOTS,
  type AbilityRef,
  type AbilitySlot,
  abilityPool,
  type CustomFighter,
  cleanCustomFighter,
  MAX_CUSTOM_FIGHTERS,
  NAME_MAX,
  startFrom,
} from './custom-fighter';

/** What the Builder pane needs from the page: the library to build on, the saved list, and a way to save and test. */
export interface BuilderOptions {
  library(): CharacterLibrary;
  list(): readonly CustomFighter[];
  /** Saves the whole list; false when the browser refused (storage full or blocked). */
  save(list: readonly CustomFighter[]): boolean;
  /** Opens a test fight with this fighter (a page load). */
  testFight(id: string): void;
  say(text: string): void;
  rerender(): void;
}

const SLOT_LABEL: Record<AbilitySlot, string> = {
  a1: 'Ability 1',
  a2: 'Ability 2',
  a3: 'Ability 3',
  a4: 'Ability 4',
  a5: 'Ability 5',
  ult: 'Ultimate',
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function button(label: string, onClick: () => void, cls = 'ac-btn'): HTMLButtonElement {
  const b = el('button', cls, label);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

const hex = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;
const refKey = (r: AbilityRef): string => `${r.kit}:${r.slot}`;

/** The Stickman Builder pane (plan Phase 4b): a list of custom fighters and an editor for the selected one. */
export class BuilderPane {
  private selected: string | null = null;

  constructor(private readonly o: BuilderOptions) {}

  render(): HTMLElement[] {
    const lib = this.o.library();
    const list = this.o.list();
    const out: HTMLElement[] = [
      el(
        'p',
        'ac-line',
        'Build your own stickman from a base fighter, worn parts and colours, and abilities borrowed from the others. Custom fighters are saved on this device and play single-player only.',
      ),
    ];
    const row = el('div', 'ac-row');
    const name = el('input', 'ac-input');
    name.type = 'text';
    name.maxLength = NAME_MAX;
    name.placeholder = 'New fighter name';
    name.setAttribute('aria-label', 'New fighter name');
    name.dataset.builder = 'new-name';
    const base = el('select', 'ac-input');
    base.setAttribute('aria-label', 'Base fighter');
    base.dataset.builder = 'new-base';
    for (const c of playableFighters(lib)) base.append(new Option(c.displayName, c.id));
    row.append(name, base);
    const create = button(
      'Create',
      () => {
        if (list.length >= MAX_CUSTOM_FIGHTERS) {
          this.o.say(`At most ${MAX_CUSTOM_FIGHTERS} custom fighters.`);
          return;
        }
        const f = startFrom(base.value, name.value, new Set(list.map((l) => l.id)), lib);
        if (!f) {
          this.o.say('Type a name first.');
          return;
        }
        if (!this.commit([...list, f])) return;
        this.selected = f.id;
        this.o.rerender();
      },
      'ac-btn ac-primary',
    );
    create.dataset.builder = 'create';
    out.push(row, create);

    const items = el('div', 'ac-scroll');
    for (const f of list) {
      const r = el('div', `ac-row ac-item${f.id === this.selected ? ' on' : ''}`);
      r.dataset.builder = 'item';
      r.append(
        el('span', 'ac-grow', `${f.name} · on ${lib.characters[f.base]?.displayName ?? f.base}`),
        button('Edit', () => {
          this.selected = f.id;
          this.o.rerender();
        }),
        button('Test fight', () => this.o.testFight(f.id)),
      );
      items.append(r);
    }
    if (!list.length) items.append(el('p', 'ac-line', 'No custom fighters yet.'));
    out.push(items);
    const current = list.find((f) => f.id === this.selected);
    if (current) {
      // Long editor: a bounded scroll area like the other panes', so it never runs under the status note.
      const editor = el('div', 'ac-scroll');
      editor.append(...this.editor(current));
      out.push(editor);
    }
    return out;
  }

  private commit(next: readonly CustomFighter[]): boolean {
    if (!this.o.save(next)) {
      this.o.say('The browser would not save this (storage full or blocked). Nothing was changed.');
      return false;
    }
    return true;
  }

  private update(f: CustomFighter, patch: Partial<CustomFighter>, redraw = false): void {
    // Read the saved state again: several edits can happen between redraws, and each must build on the last.
    const all = this.o.list();
    const cur = all.find((l) => l.id === f.id) ?? f;
    const next = cleanCustomFighter({ ...cur, ...patch }, this.o.library());
    if (!next) {
      this.o.say('That change is not valid and was not applied.');
      return;
    }
    if (!this.commit(all.map((l) => (l.id === f.id ? next : l)))) return;
    this.o.say('Saved on this device.');
    if (redraw) this.o.rerender();
  }

  private editor(f: CustomFighter): HTMLElement[] {
    const out: HTMLElement[] = [el('h4', 'ac-line', `Editing ${f.name}`)];

    const nameRow = el('div', 'ac-row');
    const name = el('input', 'ac-input');
    name.type = 'text';
    name.maxLength = NAME_MAX;
    name.value = f.name;
    name.setAttribute('aria-label', 'Fighter name');
    name.addEventListener('change', () => this.update(f, { name: name.value }, true));
    nameRow.append(el('label', 'ac-line', 'Name'), name);

    const colourRow = el('div', 'ac-row');
    const colour = el('input', 'ac-input');
    colour.type = 'color';
    colour.value = hex(f.skinColour ?? 0xd9b38c);
    colour.setAttribute('aria-label', 'Body colour');
    colour.addEventListener('change', () => this.update(f, { skinColour: Number.parseInt(colour.value.slice(1), 16) }));
    colourRow.append(
      el('label', 'ac-line', 'Body colour'),
      colour,
      button('Base colour', () => this.update(f, { skinColour: null }, true)),
    );
    out.push(nameRow, colourRow, el('h4', 'ac-line', 'Parts'));

    for (const part of PART_LIBRARY) {
      const worn = f.parts[part.id];
      const row = el('div', 'ac-row ac-item');
      row.dataset.builder = `part-${part.id}`;
      const box = el('input');
      box.type = 'checkbox';
      box.checked = worn !== undefined;
      box.setAttribute('aria-label', part.label);
      box.addEventListener('change', () => {
        const parts = { ...f.parts };
        if (box.checked) parts[part.id] = defaultPart(part.id);
        else delete parts[part.id];
        this.update(f, { parts }, true);
      });
      row.append(box, el('span', 'ac-grow', `${part.label} (from ${part.from})`));
      if (worn)
        for (const field of partDef(part.id)?.fields ?? []) {
          const input = el('input', 'ac-input');
          input.setAttribute('aria-label', `${part.label} ${field.label}`);
          if (field.kind === 'colour') {
            input.type = 'color';
            input.value = hex(worn[field.key] ?? field.default);
          } else if (field.kind === 'flag') {
            input.type = 'checkbox';
            input.checked = !!(worn[field.key] ?? field.default);
          } else {
            input.type = 'number';
            input.min = String(field.min ?? 0);
            input.max = String(field.max ?? 100);
            input.value = String(worn[field.key] ?? field.default);
          }
          input.addEventListener('change', () => {
            const v =
              field.kind === 'colour'
                ? Number.parseInt(input.value.slice(1), 16)
                : field.kind === 'flag'
                  ? input.checked
                    ? 1
                    : 0
                  : Number(input.value);
            this.update(f, { parts: { ...f.parts, [part.id]: { ...worn, [field.key]: v } } });
          });
          row.append(el('label', 'ac-line', field.label), input);
        }
      out.push(row);
    }

    out.push(el('h4', 'ac-line', 'Abilities'));
    const pool = abilityPool();
    for (const slot of ABILITY_SLOTS) {
      const row = el('div', 'ac-row');
      const sel = el('select', 'ac-input');
      sel.setAttribute('aria-label', SLOT_LABEL[slot]);
      sel.dataset.builder = `slot-${slot}`;
      for (const p of pool) sel.append(new Option(`${p.kitLabel}: ${p.def.name}`, refKey(p.ref)));
      sel.value = refKey(f.abilities[slot]);
      sel.addEventListener('change', () => {
        const picked = pool.find((p) => refKey(p.ref) === sel.value);
        if (picked) this.update(f, { abilities: { ...f.abilities, [slot]: picked.ref } });
      });
      row.append(el('label', 'ac-line', SLOT_LABEL[slot]), sel);
      out.push(row);
    }

    const actions = el('div', 'ac-row');
    actions.append(
      button('Test fight', () => this.o.testFight(f.id), 'ac-btn ac-primary'),
      button('Delete', () => {
        if (!window.confirm(`Delete ${f.name}?`)) return;
        if (!this.commit(this.o.list().filter((l) => l.id !== f.id))) return;
        this.selected = null;
        this.o.rerender();
      }),
    );
    out.push(actions);
    return out;
  }
}
