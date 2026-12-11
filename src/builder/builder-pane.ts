import { CLIPS } from '../animation/clips';
import { solveSkeleton } from '../animation/skeleton';
import { resolveAnimation } from '../characters/resolve';
import { playableFighters } from '../characters/roster';
import type { CharacterLibrary } from '../characters/schema';
import { defaultPart, PART_LIBRARY, partDef } from '../data/skins/part-library';
import { gameConfirm } from '../interface/game-dialog';
import { accessoriesOf, mergeAccessories } from './copy-accessories';
import type { CustomAbility } from './custom-ability';
import {
  type CustomAnimation,
  EDITABLE_MOVES,
  type EditableMove,
  editFromClip,
  IDLE_STYLES,
  NEUTRAL_EDIT,
  POSE_KEYS,
  type PoseEdit,
  type PoseKey,
  previewPose,
  type StrikeEdit,
} from './custom-animation';
import {
  ATTRIBUTE_KEYS,
  ATTRIBUTE_RANGES,
  type AttributeKey,
  BODY_KEYS,
  BODY_RANGES,
  type BodyKey,
  NEUTRAL_ATTRIBUTES,
  NEUTRAL_BODY,
  shapeRig,
} from './custom-body';
import {
  ABILITY_SLOTS,
  type AbilityRef,
  type AbilitySlot,
  abilityPool,
  CUSTOM_LOOK_LABEL,
  CUSTOM_LOOKS,
  type CustomFighter,
  cleanCustomFighter,
  MAX_CUSTOM_FIGHTERS,
  NAME_MAX,
  newCustomId,
  startFrom,
} from './custom-fighter';
import { FEATURELESS_HEADS } from './roster-reference';

/** What the Builder pane needs from the page: the library to build on, the saved list, and a way to save and test. */
export interface BuilderOptions {
  library(): CharacterLibrary;
  list(): readonly CustomFighter[];
  /** Saves the whole list; false when the browser refused (storage full or blocked). */
  save(list: readonly CustomFighter[]): boolean;
  /** The Ability Studio's saved abilities (this device). */
  abilities: {
    list(): readonly CustomAbility[];
    /** Saves the whole list; false when the browser refused. */
    save(list: readonly CustomAbility[]): boolean;
  };
  /** Opens a test fight with this fighter (a page load), against an existing fighter when `opponent` is given. */
  testFight(id: string, opponent?: string): void;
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

/**
 * The roster reference (owner, 10/12/2026): every new fighter is built on existing roster fighters, so it keeps their construction, outline and shading, and
 * its head is always plain. Names the fighters the roster measures were taken from.
 */
function referenceNote(lib: CharacterLibrary): string {
  const names = playableFighters(lib)
    .slice(0, 6)
    .map((c) => c.displayName)
    .join(', ');
  return `Roster reference: new fighters copy the build, outline, shading and proportions of the existing roster (${names} and the rest), stay within their height, and always have a plain head with no eyes, mouth or mask.`;
}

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
  private openMove: EditableMove | null = null;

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

    out.push(el('p', 'ac-small', referenceNote(lib)));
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
        button('Duplicate', () => {
          const cur = this.o.list();
          if (cur.length >= MAX_CUSTOM_FIGHTERS) {
            this.o.say(`At most ${MAX_CUSTOM_FIGHTERS} custom fighters.`);
            return;
          }
          const name = `${f.name} copy`.slice(0, NAME_MAX);
          const copy = cleanCustomFighter({ ...f, name, id: newCustomId(name, new Set(cur.map((c) => c.id))) }, lib);
          if (!copy || !this.commit([...cur, copy])) return;
          this.selected = copy.id;
          this.o.rerender();
        }),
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
    out.push(nameRow, colourRow, this.lookRow(f), ...this.bodySection(f), el('h4', 'ac-line', 'Parts'));
    out.push(this.copyRow(f));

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

    out.push(...this.animationSection(f));

    const actions = el('div', 'ac-row');
    actions.append(
      button('Test fight', () => this.o.testFight(f.id), 'ac-btn ac-primary'),
      button('Delete', () => {
        void gameConfirm(`Delete ${f.name}?`, { title: 'Delete fighter', confirmLabel: 'Delete', danger: true }).then(
          (ok) => {
            if (!ok) return;
            if (!this.commit(this.o.list().filter((l) => l.id !== f.id))) return;
            this.selected = null;
            this.o.rerender();
          },
        );
      }),
    );
    out.push(actions);
    return out;
  }
  /** How the body and head are drawn: the base fighter's own, or a plain stick figure up to the bulky Titan build (owner, 09/12/2026). */
  private lookRow(f: CustomFighter): HTMLElement {
    const row = el('div', 'ac-row');
    const look = el('select', 'ac-input');
    look.dataset.builder = 'look';
    look.setAttribute('aria-label', 'Body look');
    look.append(new Option("Base fighter's own", ''));
    for (const l of CUSTOM_LOOKS) look.append(new Option(CUSTOM_LOOK_LABEL[l], l));
    look.value = f.look ?? '';
    look.addEventListener('change', () =>
      this.update(f, { look: (look.value || null) as CustomFighter['look'] }, true),
    );
    const head = el('select', 'ac-input');
    head.dataset.builder = 'head';
    head.setAttribute('aria-label', 'Head style');
    head.append(new Option("Base fighter's head", ''));
    for (const h of FEATURELESS_HEADS) head.append(new Option(h[0]!.toUpperCase() + h.slice(1), h));
    head.value = f.head ?? '';
    head.addEventListener('change', () =>
      this.update(f, { head: (head.value || null) as CustomFighter['head'] }, true),
    );
    row.append(el('label', 'ac-line', 'Look'), look, el('label', 'ac-line', 'Head'), head);
    return row;
  }

  /**
   * Body proportions and attributes (owner, 09/12/2026): a live picture that follows every slider as it moves (nothing to save or reload; the change is saved
   * when the slider is released), then the seven attributes. Each slider is a multiplier on the base fighter, 1 = unchanged.
   */
  private bodySection(f: CustomFighter): HTMLElement[] {
    const lib = this.o.library();
    const rig = lib.characters[f.base]!.rig;
    let body = { ...f.body };
    const picture = el('div', 'bd-pic bd-live');
    picture.dataset.builder = 'body-preview';
    const redraw = (): void => {
      const shaped = shapeRig(rig, body);
      // Overall height scales every bone for the picture (in the game it scales the drawn figure).
      const bones = Object.fromEntries(
        Object.entries(shaped.bones).map(([k, v]) => [k, (v as number) * body.height]),
      ) as unknown as Parameters<typeof solveSkeleton>[1];
      picture.replaceChildren(poseSvg(NEUTRAL_EDIT, bones, '-1.1 -2.2 2.2 2.3', 150));
    };
    redraw();
    const out: HTMLElement[] = [el('h4', 'ac-line', 'Body'), picture];
    const slider = <K extends string>(
      label: string,
      key: K,
      range: { min: number; max: number },
      value: number,
      onInput: (v: number) => void,
      onCommit: (v: number) => void,
      group: string,
    ): HTMLElement => {
      const r = el('div', 'ac-row');
      const input = el('input');
      input.type = 'range';
      input.min = String(range.min);
      input.max = String(range.max);
      input.step = '0.05';
      input.value = String(value);
      input.dataset.builder = `${group}-${key}`;
      input.setAttribute('aria-label', label);
      const shown = el('span', 'ac-small', `x${value.toFixed(2)}`);
      input.addEventListener('input', () => {
        shown.textContent = `x${Number(input.value).toFixed(2)}`;
        onInput(Number(input.value));
      });
      input.addEventListener('change', () => onCommit(Number(input.value)));
      r.append(el('label', 'ac-line', label), input, shown);
      return r;
    };
    for (const k of BODY_KEYS) {
      out.push(
        slider(
          BODY_RANGES[k].label,
          k,
          BODY_RANGES[k],
          body[k as BodyKey],
          (v) => {
            body = { ...body, [k]: v };
            redraw();
          },
          (v) => {
            body = { ...body, [k]: v };
            this.update(f, { body });
          },
          'body',
        ),
      );
    }
    out.push(button('Reset body', () => this.update(f, { body: NEUTRAL_BODY }, true)));
    out.push(el('h4', 'ac-line', 'Attributes'));
    let attrs = { ...f.attributes };
    for (const k of ATTRIBUTE_KEYS) {
      out.push(
        slider(
          ATTRIBUTE_RANGES[k].label,
          k,
          ATTRIBUTE_RANGES[k],
          attrs[k as AttributeKey],
          (v) => {
            attrs = { ...attrs, [k]: v };
          },
          (v) => {
            attrs = { ...attrs, [k]: v };
            this.update(f, { attributes: attrs });
          },
          'attr',
        ),
      );
    }
    out.push(button('Reset attributes', () => this.update(f, { attributes: NEUTRAL_ATTRIBUTES }, true)));
    return out;
  }

  /** "Copy accessories from" an earlier stickman: every built-in fighter and every custom one. */
  private copyRow(f: CustomFighter): HTMLElement {
    const lib = this.o.library();
    const row = el('div', 'ac-row');
    const from = el('select', 'ac-input');
    from.setAttribute('aria-label', 'Copy accessories from');
    from.dataset.builder = 'copy-from';
    const sources = [
      ...playableFighters(lib),
      ...this.o
        .list()
        .filter((c) => c.id !== f.id)
        .map((c) => lib.characters[c.id]),
    ].filter((c): c is NonNullable<typeof c> => !!c);
    for (const c of sources) from.append(new Option(c.displayName, c.id));
    const go = button('Copy accessories', () => {
      const src = lib.characters[from.value];
      if (!src) return;
      const copied = accessoriesOf(src, lib);
      if (Object.keys(copied).length === 0) {
        this.o.say(`${src.displayName} wears no accessories to copy.`);
        return;
      }
      const cur = this.o.list().find((l) => l.id === f.id) ?? f;
      this.update(f, { parts: mergeAccessories(cur.parts, copied) }, true);
    });
    go.dataset.builder = 'copy-go';
    row.append(el('label', 'ac-line', 'Copy accessories from'), from, go);
    return row;
  }

  private animationSection(f: CustomFighter): HTMLElement[] {
    const lib = this.o.library();
    const bones = lib.characters[f.base]!.rig.bones;
    const baseClips = resolveAnimation(lib.characters[f.base]!.profiles.animation, lib, []).clipIds;
    const out: HTMLElement[] = [
      el('h4', 'ac-line', 'Animation'),
      el(
        'p',
        'ac-line ac-small',
        "Fighting style, a different clip for a move, or your own keyframes. Pictures only: hit timing and reach stay the base fighter's.",
      ),
    ];

    const idleRow = el('div', 'ac-row');
    const idle = el('select', 'ac-input');
    idle.setAttribute('aria-label', 'Fighting style');
    idle.dataset.builder = 'idle-style';
    idle.append(new Option("Base fighter's own", ''));
    for (const id of IDLE_STYLES) idle.append(new Option(id.replace('proc.idle.', ''), id));
    idle.value = f.animation.idle ?? '';
    idle.addEventListener('change', () =>
      this.updateAnimation(f.id, (a) => ({ ...a, idle: idle.value || null }), false),
    );
    idleRow.append(el('label', 'ac-line', 'Fighting style'), idle);
    out.push(idleRow);

    const strikeIds = Object.keys(CLIPS).filter((k) => CLIPS[k]?.kind === 'strike' && !k.startsWith('custom.'));
    for (const move of EDITABLE_MOVES) {
      const cur = this.o.list().find((l) => l.id === f.id) ?? f;
      const edited = cur.animation.edits[move];
      const row = el('div', `ac-row ac-item${this.openMove === move ? ' on' : ''}`);
      row.dataset.builder = `move-${move}`;
      const sel = el('select', 'ac-input');
      sel.setAttribute('aria-label', `${move} clip`);
      sel.append(new Option("Base fighter's own", ''));
      for (const id of strikeIds) sel.append(new Option(id, id));
      sel.value = cur.animation.mix[move] ?? '';
      sel.disabled = !!edited;
      sel.addEventListener('change', () =>
        this.updateAnimation(
          f.id,
          (a) => {
            const mix = { ...a.mix };
            if (sel.value) mix[move] = sel.value;
            else delete mix[move];
            return { ...a, mix };
          },
          false,
        ),
      );
      row.append(
        el('span', 'ac-grow', `${move}${edited ? ' (edited)' : ''}`),
        sel,
        button(this.openMove === move ? 'Close' : edited ? 'Edit keyframes' : 'Make my own', () => {
          if (!edited)
            this.updateAnimation(
              f.id,
              (a) => ({
                ...a,
                edits: { ...a.edits, [move]: editFromClip(a.mix[move] ?? baseClips[move]?.[0] ?? 'safe.strike') },
              }),
              false,
            );
          this.openMove = this.openMove === move ? null : move;
          this.o.rerender();
        }),
      );
      if (edited)
        row.append(
          button('Reset', () => {
            this.updateAnimation(
              f.id,
              (a) => {
                const edits = { ...a.edits };
                delete edits[move];
                return { ...a, edits };
              },
              false,
            );
            if (this.openMove === move) this.openMove = null;
            this.o.rerender();
          }),
        );
      out.push(row);
      if (edited && this.openMove === move) out.push(this.keyframeEditor(f.id, move, edited, bones));
    }
    return out;
  }

  private keyframeEditor(
    id: string,
    move: EditableMove,
    edit: StrikeEdit,
    bones: Parameters<typeof solveSkeleton>[1],
  ): HTMLElement {
    const wrap = el('div', 'bd-keys');
    wrap.dataset.builder = `keys-${move}`;
    for (const which of ['chamber', 'strike'] as const) {
      const col = el('div', 'bd-key');
      col.append(el('strong', '', which === 'chamber' ? 'Wind-up pose' : 'Strike pose'));
      let current: PoseEdit = edit[which];
      const picture = el('div', 'bd-pic');
      const redraw = (): void => picture.replaceChildren(poseSvg(current, bones));
      redraw();
      col.append(picture);
      const slider = (
        label: string,
        min: number,
        max: number,
        get: () => number,
        set: (v: number) => PoseEdit,
      ): void => {
        const r = el('div', 'ac-row');
        const input = el('input');
        input.type = 'range';
        input.min = String(min);
        input.max = String(max);
        input.value = String(get());
        input.setAttribute('aria-label', `${which} ${label}`);
        const shown = el('span', 'ac-small', `${get()}°`);
        input.addEventListener('input', () => {
          current = set(Number(input.value));
          shown.textContent = `${input.value}°`;
          redraw();
        });
        input.addEventListener('change', () =>
          this.updateAnimation(
            id,
            (a) => ({ ...a, edits: { ...a.edits, [move]: { ...edit, [which]: current } } }),
            false,
          ),
        );
        r.append(el('label', 'ac-line', label), input, shown);
        col.append(r);
      };
      slider(
        'Lean',
        -60,
        60,
        () => current.lean ?? NEUTRAL_EDIT.lean,
        (v) => ({ ...current, lean: v }),
      );
      for (const k of POSE_KEYS) {
        slider(
          `${LIMB_LABEL[k]} swing`,
          -180,
          180,
          () => (current[k] ?? NEUTRAL_EDIT[k]).root,
          (v) => ({ ...current, [k]: { ...(current[k] ?? NEUTRAL_EDIT[k]), root: v } }),
        );
        slider(
          `${LIMB_LABEL[k]} bend`,
          -170,
          170,
          () => (current[k] ?? NEUTRAL_EDIT[k]).bend,
          (v) => ({ ...current, [k]: { ...(current[k] ?? NEUTRAL_EDIT[k]), bend: v } }),
        );
      }
      wrap.append(col);
    }
    return wrap;
  }

  private updateAnimation(id: string, fn: (a: CustomAnimation) => CustomAnimation, redraw: boolean): void {
    const cur = this.o.list().find((l) => l.id === id);
    if (cur) this.update(cur, { animation: fn(cur.animation) }, redraw);
  }
}

const LIMB_LABEL: Record<PoseKey, string> = {
  armFront: 'Front arm',
  armBack: 'Back arm',
  legFront: 'Front leg',
  legBack: 'Back leg',
};
const SVG = 'http://www.w3.org/2000/svg';

/** A small side-view picture of a pose, drawn from the same skeleton solver the game uses. */
export function poseSvg(
  e: PoseEdit,
  bones: Parameters<typeof solveSkeleton>[1],
  box = '-0.9 -1.7 1.8 1.8',
  size = 120,
): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', box);
  svg.setAttribute('class', 'bd-pose');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  const sk = solveSkeleton(previewPose(e), bones);
  const line = (pts: readonly { x: number; y: number }[], cls: string): void => {
    const p = document.createElementNS(SVG, 'polyline');
    p.setAttribute('points', pts.map((q) => `${q.x},${q.y}`).join(' '));
    p.setAttribute('fill', 'none');
    p.setAttribute('stroke-linecap', 'round');
    p.setAttribute('stroke-width', '0.06');
    p.setAttribute('stroke', cls);
    svg.append(p);
  };
  line(sk.legBack, '#a8541f');
  line(sk.armBack, '#a8541f');
  line([sk.pelvis, sk.chest, sk.neck], '#ff8a3d');
  line(sk.legFront, '#ff8a3d');
  line(sk.armFront, '#ffd8b0');
  const head = document.createElementNS(SVG, 'circle');
  head.setAttribute('cx', String(sk.head.x));
  head.setAttribute('cy', String(sk.head.y));
  head.setAttribute('r', String(bones.headRadius));
  head.setAttribute('fill', '#ff8a3d');
  svg.append(head);
  return svg;
}
