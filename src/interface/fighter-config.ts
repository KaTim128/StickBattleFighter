/**
 * Fighter settings panel (owner, 13/11/2026): opened from a fighter's details in the menu, it edits
 * that fighter's appearance, stats, moves and abilities (Move Config) and other settings without
 * leaving the page. The panel only shows fields and collects values; what the fields are and how
 * the values are checked and kept is the host's business (`src/app/fighter-settings.ts`).
 */

import { FIGHTER_HELP } from '../admin/help-text';
import { listenForPastedPicture, type PasteHooks, pasteButton } from '../assets/image-paste';
import { checkImageFile, images } from '../assets/image-store';
import { helpForField } from './field-help';
import { infoButton } from './info-button';
import { findProblemField } from './problem-field';

/** A tab with more groups than this shows one group at a time, with the groups listed to jump to and Previous and Next buttons (owner, 13/12/2026). */
const PAGE_GROUPS_OVER = 4;

export interface ConfigField {
  readonly key: string;
  readonly label: string;
  readonly kind: 'number' | 'text' | 'colour' | 'bool' | 'area' | 'picture';
  /** A small heading the field sits under inside its group (fields with the same section follow each other). */
  readonly section?: string;
  /** Takes the whole row. */
  readonly wide?: boolean;
  /** The picture slot a `picture` field edits (saved on this device as soon as a file is chosen). */
  readonly slotId?: string;
  readonly value: string | number | boolean;
  readonly min?: number;
  readonly max?: number;
  readonly step?: number;
  /** Differs from the built-in fighter. */
  readonly changed?: boolean;
}

/** A button to another fighter's page or ability, where settings that belong with this group are kept. */
export interface ConfigLink {
  readonly label: string;
  readonly fighter: string;
  readonly slot?: string;
  /** The field to open on. */
  readonly field?: string;
}

export interface ConfigGroup {
  readonly title: string;
  /** A short badge on the card (A1 to A4, ALTERNATE, ULTIMATE). */
  readonly tag?: string;
  /** What this group is: an ability's description, or a line about the stats. */
  readonly note?: string;
  readonly links?: readonly ConfigLink[];
  readonly fields: readonly ConfigField[];
}

export interface ConfigTab {
  readonly id: 'appearance' | 'stats' | 'moves' | 'other';
  readonly label: string;
  readonly groups: readonly ConfigGroup[];
}

/** A section of the panel cut its own way: some groups (and some of their fields) of one of the host's tabs, under its own name. */
export interface FighterView {
  readonly id: string;
  readonly label: string;
  readonly tab: ConfigTab['id'];
  readonly groups?: (g: ConfigGroup) => boolean;
  readonly fields?: (f: ConfigField) => boolean;
  /** Something shown above the fields (a link to where the rest of this subject is edited). */
  readonly extra?: () => HTMLElement;
}

export interface FighterConfigHost {
  tabs(fighterId: string): readonly ConfigTab[];
  /** Check and keep the values; returns what is wrong (empty when saved). */
  save(fighterId: string, values: Readonly<Record<string, string | number | boolean>>): readonly string[];
  /** The key of the field a message from `save` is about, when the host knows it exactly (otherwise the panel matches the message to a field). */
  fieldFor?(problem: string): string | null;
  /** Set one stat of a fighter (a Local Save of just that number, like the Stats tab does); returns what is wrong (empty when saved). */
  setStat?(fighterId: string, path: string, value: number): readonly string[];
  /** Back to the built-in fighter. */
  reset(fighterId: string): void;
}

/** What an embedded editor shows of one fighter: the Admin Console uses these to open one ability, or only the AI groups, instead of the whole panel. */
export interface PanelFocus {
  /** Only these tabs (the tab row is hidden when one remains). */
  readonly tabs?: readonly ConfigTab['id'][];
  /** Only the groups this accepts. */
  readonly groups?: (g: ConfigGroup) => boolean;
  /** Show the sections of the one remaining group as their own row (Words, Timing, Effects, ...) and open this one first. */
  readonly sections?: boolean;
  readonly startSection?: string;
  /** Open straight on this field (its tab, page and section) and mark it; used by the change list's "Go to setting" button. */
  readonly startKey?: string;
  /** The text of the buttons (the console says "Back to the list" and "Save locally"). */
  readonly closeLabel?: string;
  /** Show these sections instead of the host's tabs; all of them share one set of typed values. */
  readonly views?: readonly FighterView[];
  /** Told which section is open, so a redraw can come back to it. */
  readonly onView?: (id: string) => void;
  /** Typed but not yet saved values, held by the caller so they survive the panel being rebuilt (a trip to another page and back). */
  readonly typed?: Record<string, string | number | boolean>;
  /**
   * Stay on this screen after a Local Save (owner, 15/12/2026): the panel keeps its tab, section, scroll and typed values and only says it saved. Called
   * after the save (`reset`: after a reset, when the panel needs redrawing from the values now in force). Without it, saving closes the panel.
   */
  readonly onSaved?: (kind: 'save' | 'reset', note: string) => void;
  /** Follow a group's link; without it the links are not drawn. */
  readonly onLink?: (link: ConfigLink) => void;
}

export function renderConfigPanel(
  host: FighterConfigHost,
  fighterId: string,
  /** A tab id, or a view id when `focus.views` is given. */
  startTab: string,
  /** `note` says what was saved, for the screen the panel returns to (plan 1D: the save outcome is visible). */
  onClose: (saved: boolean, note?: string) => void,
  focus: PanelFocus = {},
): HTMLElement {
  const panel = document.createElement('div');
  panel.className = 'fc-panel';
  const all = host.tabs(fighterId);
  // `values` starts from every field, so a save keeps what the focus hides unchanged.
  const views: readonly FighterView[] =
    focus.views ??
    all
      .filter((t) => !focus.tabs || focus.tabs.includes(t.id))
      .map((t) => ({ id: t.id, label: t.label, tab: t.id, ...(focus.groups ? { groups: focus.groups } : {}) }));
  const tabs = views.map((v) => ({
    id: v.id,
    label: v.label,
    tab: v.tab,
    extra: v.extra,
    groups: (all.find((t) => t.id === v.tab)?.groups ?? [])
      .filter((g) => !v.groups || v.groups(g))
      .map((g) => (v.fields ? { ...g, fields: g.fields.filter(v.fields) } : g))
      .filter((g) => !v.fields || g.fields.length > 0),
  }));
  const values: Record<string, string | number | boolean> = {};
  for (const t of all) for (const g of t.groups) for (const f of g.fields) values[f.key] = f.value;

  Object.assign(values, focus.typed);

  const bar = document.createElement('div');
  bar.className = 'fc-tabs';
  bar.setAttribute('role', 'tablist');
  const body = document.createElement('div');
  body.className = 'fc-body';
  const message = document.createElement('div');
  message.className = 'fc-message';
  message.setAttribute('role', 'status');

  const keep = (e: Event): void => {
    const key = (e.target as HTMLElement).dataset.key;
    if (focus.typed && key !== undefined && key in values) focus.typed[key] = values[key]!;
  };
  body.addEventListener('input', keep);
  body.addEventListener('change', keep);
  const forget = (): void => {
    for (const key of Object.keys(focus.typed ?? {})) delete focus.typed![key];
  };

  const pageAt = new Map<string, number>();
  let sectionAt = focus.startSection ?? '';
  const show = (id: string): void => {
    panel.dataset.tab = id;
    focus.onView?.(id);
    for (const b of bar.querySelectorAll<HTMLElement>('button')) b.classList.toggle('active', b.dataset.tab === id);
    body.replaceChildren();
    const tab = tabs.find((t) => t.id === id) ?? tabs[0];
    if (!tab) return;
    body.classList.toggle('fc-stats', tab.tab === 'stats' || tab.tab === 'appearance' || tab.tab === 'other');
    const scope = document.createElement('div');
    scope.className = 'fc-scope';
    const badge = document.createElement('span');
    badge.className = 'ac-badge ac-scope ac-one';
    badge.textContent = 'This fighter only';
    scope.append(badge, infoButton(FIGHTER_HELP[tab.tab], tab.label));
    body.append(scope);
    if (tab.extra) body.append(tab.extra());
    // One ability at a time: its settings are split by section so related ones sit together (words, timing, effects and knockdown, mechanics).
    const sectioned = focus.sections === true && tab.groups.length === 1;
    const sectionNames = sectioned ? [...new Set(tab.groups[0]!.fields.map((f) => f.section ?? 'Basics'))] : [];
    if (sectioned) {
      if (!sectionNames.includes(sectionAt)) sectionAt = sectionNames[0] ?? '';
      const row = document.createElement('div');
      row.className = 'fc-sections';
      row.setAttribute('role', 'tablist');
      for (const n of sectionNames) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `fc-section-chip${n === sectionAt ? ' active' : ''}`;
        b.dataset.section = n;
        b.textContent = n;
        b.addEventListener('click', () => {
          sectionAt = n;
          show(tab.id);
        });
        row.append(b);
      }
      body.append(row);
    }
    const paged = tab.groups.length > PAGE_GROUPS_OVER;
    const at = Math.min(pageAt.get(tab.id) ?? 0, tab.groups.length - 1);
    if (paged)
      body.append(
        groupNav(tab, at, (i) => {
          pageAt.set(tab.id, i);
          show(tab.id);
        }),
      );
    for (const [gi, g] of tab.groups.entries()) {
      if (paged && gi !== at) continue;
      const box = document.createElement('section');
      box.className = 'fc-group';
      const head = document.createElement('header');
      head.className = 'fc-group-head';
      if (g.tag) {
        const tag = document.createElement('span');
        tag.className = 'fc-tag';
        tag.textContent = g.tag;
        head.append(tag);
      }
      const title = document.createElement('h4');
      title.textContent = g.title;
      head.append(title);
      box.append(head);
      if (g.note) {
        const note = document.createElement('p');
        note.className = 'fc-note';
        note.textContent = g.note;
        box.append(note);
      }
      const follow = focus.onLink;
      if (follow)
        for (const link of g.links ?? []) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'ac-btn ac-link fc-link';
          b.textContent = `${link.label} ›`;
          b.addEventListener('click', () => follow(link));
          box.append(b);
        }
      const grid = document.createElement('div');
      grid.className = 'fc-fields';
      let section = '';
      for (const f of g.fields) {
        if (sectioned && (f.section ?? 'Basics') !== sectionAt) continue;
        if (!sectioned && f.section && f.section !== section) {
          section = f.section;
          const h = document.createElement('h5');
          h.className = 'fc-section';
          h.textContent = section;
          grid.append(h);
        }
        grid.append(fieldRow(f, values));
      }
      box.append(grid);
      body.append(box);
    }
    if (paged)
      body.append(
        pager(at, tab.groups.length, (i) => {
          pageAt.set(tab.id, i);
          show(tab.id);
        }),
      );
  };
  for (const t of tabs) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.tab = t.id;
    b.textContent = t.label;
    b.setAttribute('role', 'tab');
    b.addEventListener('click', () => show(t.id));
    bar.append(b);
  }

  const actions = document.createElement('div');
  actions.className = 'fc-actions';
  const close = button('fc-close', focus.closeLabel ?? 'Close', () => onClose(false));
  const reset = button('fc-reset', 'Reset to public', () => {
    host.reset(fighterId);
    forget();
    if (focus.onSaved) focus.onSaved('reset', 'Reset to the public settings.');
    else onClose(true, 'Reset to the public settings.');
  });
  const save = button('fc-save', 'Local Save', () => {
    const errors = host.save(fighterId, values);
    if (errors.length === 0) {
      forget();
      if (focus.onSaved) {
        message.classList.remove('error');
        message.textContent =
          'Saved on this device (Local Save). You are still here: keep editing, or publish it from the Publishing Centre.';
        focus.onSaved('save', 'Saved on this device (Local Save).');
        return;
      }
      onClose(true, 'Saved on this device (Local Save).');
      return;
    }
    message.textContent = `Not saved: ${errors.slice(0, 3).join(' ')}`;
    message.classList.add('error');
    offerGoTo(errors[0]!);
  });
  // A genuine error comes with a button that opens the tab, page and section holding the field and marks it (owner, 15/12/2026).
  const goTo = button('fc-goto', 'Show me the field', () => undefined);
  goTo.hidden = true;
  let problemKey: string | null = null;
  const offerGoTo = (problem: string): void => {
    const known = host.fieldFor?.(problem) ?? null;
    problemKey =
      known ??
      findProblemField(
        problem,
        tabs.flatMap((t) => t.groups.flatMap((g) => g.fields)),
      );
    goTo.hidden = problemKey === null;
  };
  /** Open the tab, page and section holding a field and mark it with the red-or-orange glow; it clears when the value is edited. Returns whether the field exists here. */
  const reveal = (key: string, onClear: () => void): boolean => {
    for (const t of tabs)
      for (const [gi, g] of t.groups.entries()) {
        const f = g.fields.find((x) => x.key === key);
        if (!f) continue;
        if (t.groups.length > PAGE_GROUPS_OVER) pageAt.set(t.id, gi);
        if (focus.sections === true && t.groups.length === 1) sectionAt = f.section ?? 'Basics';
        show(t.id);
        const input = body.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`);
        if (!input) return false;
        const row = input.closest('.fc-field');
        row?.classList.add('fc-glow');
        input.scrollIntoView({ block: 'center' });
        input.focus();
        const clear = (): void => {
          row?.classList.remove('fc-glow');
          onClear();
        };
        input.addEventListener('input', clear, { once: true });
        input.addEventListener('change', clear, { once: true });
        return true;
      }
    return false;
  };
  goTo.addEventListener('click', () => {
    if (problemKey === null) return;
    reveal(problemKey, () => {
      goTo.hidden = true;
      message.textContent = '';
      message.classList.remove('error');
    });
  });
  actions.append(goTo, close, reset, save);
  bar.hidden = tabs.length < 2;
  panel.append(bar, body, message, actions);
  panel.dataset.tab = startTab;
  show(startTab);
  // Opened from the change list: land on the very setting that was changed.
  if (focus.startKey) reveal(focus.startKey, () => undefined);
  return panel;
}

function fieldRow(f: ConfigField, values: Record<string, string | number | boolean>): HTMLElement {
  if (f.kind === 'picture') return pictureRow(f);
  const row = document.createElement('label');
  row.className = 'fc-field';
  // What has been typed wins over the saved value, so changing section and coming back keeps it.
  const shown = values[f.key] ?? f.value;
  if (f.wide) row.classList.add('wide');
  if (f.changed) row.classList.add('changed');
  const name = document.createElement('span');
  name.textContent = f.label;
  const note = helpForField(f.key, f.label);
  if (note) name.append(' ', infoButton(note, f.label));
  const input = document.createElement('input');
  input.dataset.key = f.key;
  if (f.kind === 'bool') {
    input.type = 'checkbox';
    input.checked = Boolean(shown);
    input.addEventListener('change', () => {
      values[f.key] = input.checked;
    });
  } else if (f.kind === 'number') {
    input.type = 'number';
    input.inputMode = 'decimal';
    input.value = String(shown);
    if (f.min !== undefined) input.min = String(f.min);
    if (f.max !== undefined) input.max = String(f.max);
    input.step = String(f.step ?? 'any');
    input.addEventListener('input', () => {
      const n = Number(input.value);
      if (input.value.trim() !== '' && Number.isFinite(n)) values[f.key] = n;
    });
  } else if (f.kind === 'area') {
    const area = document.createElement('textarea');
    area.dataset.key = f.key;
    area.rows = 4;
    area.value = String(shown);
    area.addEventListener('input', () => {
      values[f.key] = area.value;
    });
    row.append(name, area);
    return row;
  } else {
    input.type = f.kind === 'colour' ? 'color' : 'text';
    input.value = String(shown);
    input.addEventListener('input', () => {
      values[f.key] = input.value;
    });
  }
  row.append(name, input);
  return row;
}

function button(cls: string, text: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = cls;
  b.textContent = text;
  b.addEventListener('click', onClick);
  return b;
}

/** The groups of a long tab as chips (the open one marked), so any of them is one click away. */
function groupNav(
  tab: { readonly label: string; readonly groups: readonly ConfigGroup[] },
  at: number,
  go: (i: number) => void,
): HTMLElement {
  const nav = document.createElement('nav');
  nav.className = 'fc-groupnav';
  nav.setAttribute('aria-label', `${tab.label} sections`);
  tab.groups.forEach((g, i) => {
    const b = button(`fc-chip${i === at ? ' on' : ''}`, g.tag ? `${g.tag} · ${g.title}` : g.title, () => go(i));
    if (i === at) b.setAttribute('aria-current', 'page');
    nav.append(b);
  });
  return nav;
}

/** Previous and Next under the open group, with where it is in the list. */
function pager(at: number, count: number, go: (i: number) => void): HTMLElement {
  const bar = document.createElement('div');
  bar.className = 'fc-pager';
  const prev = button('fc-prev', '‹ Previous', () => go(at - 1));
  prev.disabled = at <= 0;
  const next = button('fc-next', 'Next ›', () => go(at + 1));
  next.disabled = at >= count - 1;
  const pos = document.createElement('span');
  pos.className = 'fc-pos';
  pos.textContent = `${at + 1} of ${count}`;
  bar.append(prev, pos, next);
  return bar;
}

/** A picture field: the current picture, a file chooser and "Use original". The file is kept on this device straight away (the image store), published with Assets. */
function pictureRow(f: ConfigField): HTMLElement {
  const row = document.createElement('div');
  row.className = 'fc-field wide fc-picture';
  const name = document.createElement('span');
  name.textContent = f.label;
  const preview = document.createElement('img');
  preview.alt = '';
  preview.className = 'fc-pic';
  const note = document.createElement('span');
  note.className = 'fc-pic-note';
  const slot = f.slotId ?? '';
  const refresh = (): void => {
    const url = images().url(slot);
    preview.hidden = !url;
    if (url) preview.src = url;
    note.textContent = images().slot(slot).active
      ? 'Saved on this device. Publish it from Assets › Public Save.'
      : images().hasPublished(slot)
        ? 'Published.'
        : 'Using the drawn icon.';
  };
  const file = document.createElement('input');
  file.type = 'file';
  file.accept = 'image/png,image/jpeg,image/webp';
  file.dataset.key = f.key;
  const take = (chosen: File): void => {
    const problem = checkImageFile(chosen);
    if (problem) {
      note.textContent = problem;
      return;
    }
    images()
      .upload(slot, chosen)
      .then(refresh)
      .catch((e: unknown) => {
        note.textContent = e instanceof Error ? e.message : 'The picture could not be saved.';
      });
  };
  file.addEventListener('change', () => {
    const chosen = file.files?.[0];
    if (chosen) take(chosen);
  });
  const pasted: PasteHooks = {
    onPicture: take,
    onProblem: (m) => {
      note.textContent = m;
    },
  };
  listenForPastedPicture(row, pasted); // click the row, press Ctrl+V
  const original = button('fc-reset', 'Use original', () => {
    void images().useDefault(slot).then(refresh);
  });
  const tools = document.createElement('div');
  tools.className = 'fc-pic-tools';
  tools.append(file, pasteButton(pasted, 'fc-reset fc-paste'), original);
  refresh();
  row.append(name, preview, tools, note);
  return row;
}
