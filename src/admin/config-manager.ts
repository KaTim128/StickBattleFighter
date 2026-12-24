import { checkConfig } from '../config/config-check';
import { type ChangeRow, describeChanges, normalizeConfig } from '../config/config-diff';
import type { ConfigStore } from '../config/config-store';
import { countChanges, type GameConfig, mergeConfig, serializeConfig } from '../config/game-config';
import type { ConfigPublisher, PublicVersion } from '../config/publish-client';
import { SETTING_DEFAULTS, SETTINGS, type SettingDef, throwTuningWith } from '../config/settings-registry';
import { validateThrowTuning } from '../data/objects/throw-damage';
import { gameConfirm } from '../interface/game-dialog';
import { infoButton } from '../interface/info-button';
import { changePicker, newPickerState } from './change-picker';
import { type ConfigPage, type ConfigPageId, pagesFor, splitItemLabel } from './config-pages';
import { PAGE_HELP, STEP_HELP, settingHelp } from './help-text';
import { configItem } from './local-saves';
import { PublishGate, type TokenBox } from './publish-gate';

/**
 * The Game Config tab of the Admin Console (owner request 03/12/2026): edit fighter stats, abilities, damage, cooldowns and game settings without touching code,
 * in two separate stages. Since 13/12/2026 it is a numbered set of pages (General, Combat, ... then Review, Public Save, Restore) with Previous and Next buttons instead of
 * one long page; what is typed on a page is kept (as a draft) while moving between pages and only becomes a Local Save when the admin presses Local Save.
 *
 *  1. LOCAL SAVE: private to this browser, tried in this browser's game, reviewed, restorable. It cannot reach GitHub: it only uses `ConfigStore`.
 *  2. PUBLIC SAVE: publishes the reviewed local changes to GitHub for every player. Only available after a fresh review against what is public right now, a ticked
 *     confirmation, the word PUBLISH typed, and the admin token typed (held in memory for the one request). Any change after the review cancels it.
 */
export interface ConfigManagerOptions {
  readonly store: ConfigStore;
  readonly publisher: ConfigPublisher;
  /** The admin token, typed once and shared with the other Public Save buttons (memory only). */
  readonly token: TokenBox;
  /** The game's settings or fighters changed: refresh anything that shows them. */
  onChange(): void;
  say(text: string): void;
  /** Redraw the whole console tab. */
  rerender(): void;
  /** Go to the Publishing Centre (the one place that publishes). */
  openPublishing(): void;
  /** Go to the Local Saves Only list. */
  openLocalSaves(): void;
  /** How many changes are held in Local Saves Only, lore included. */
  heldCount(): number;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function btn(label: string, onClick: () => void, cls = 'ac-btn'): HTMLButtonElement {
  const b = el('button', cls, label);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

export { PUBLISH_WORD } from './publish-gate';

/** A step of the Publishing Centre's game configuration area. */
export type ConfigStep = 'review' | 'public' | 'restore';

/** Which registry settings one editing workspace shows (a category of Game Configuration, or one of its views). */
export interface ConfigView {
  /** Keeps the open page apart from the other workspaces'. */
  readonly key: string;
  readonly scope: (s: SettingDef) => boolean;
}

const STEPS: readonly { id: ConfigStep; label: string; help: string }[] = [
  { id: 'review', label: 'Review changes', help: STEP_HELP.review },
  { id: 'public', label: 'Publish to GitHub', help: STEP_HELP.publish },
  { id: 'restore', label: 'Restore and history', help: STEP_HELP.restore },
];

export class ConfigManager {
  private versions: PublicVersion[] | null = null;
  private readonly gate: PublishGate<GameConfig>;
  private step: ConfigStep = 'review';
  private readonly pageOf = new Map<string, ConfigPageId>();
  /** What has been typed but not Local Saved yet: setting id to the typed text. It survives page changes and redraws. */
  private readonly draft = new Map<string, string>();
  private readonly search = new Map<string, string>();
  private pickedFighter = '';
  private readonly reviewPick = newPickerState();

  constructor(private readonly o: ConfigManagerOptions) {
    this.gate = new PublishGate<GameConfig>({
      publisher: o.publisher,
      token: o.token,
      what: 'game config',
      say: (t) => o.say(t),
      rerender: () => o.rerender(),
      hasChanges: () => this.store.localChanges().length > 0,
      stateKey: () => this.localKey(),
      build: (current) => {
        const next = normalizeConfig(mergeConfig(current, this.store.publishableLocal()));
        const rows = describeChanges(current, next);
        const scopes = [...new Set(rows.map((x) => x.scope.split(' · ')[0]!))].slice(0, 3).join(', ');
        return {
          next,
          list: this.diffList(rows, 'Nothing differs from what is public: there is nothing to publish.'),
          count: rows.length,
          problems: checkConfig(next),
          scopes,
        };
      },
      label: (count, built) => `${count} change${count === 1 ? '' : 's'}${built.scopes ? `: ${built.scopes}` : ''}`,
      onPublished: (next) => this.store.markPublished(next),
      fallback: () => [
        el(
          'p',
          'ac-line',
          'Public Save is not set up on this build (no server address), so the config cannot be published from here.',
        ),
      ],
    });
  }

  private get store(): ConfigStore {
    return this.o.store;
  }

  private localKey(): string {
    return serializeConfig(this.store.publishableLocal());
  }

  /** How many typed values are waiting for a Local Save (the admin console asks before it closes or leaves). */
  get unsavedEdits(): number {
    return this.draft.size;
  }

  /** Throw away every typed value that was not Local Saved (the console asks first). */
  discardEdits(): void {
    this.draft.clear();
  }

  /** The text shown in a box: what was typed if anything, else what the game uses now. */
  private shown(id: string): string {
    return this.draft.get(id) ?? String(this.store.effective().settings[id] ?? SETTING_DEFAULTS[id]);
  }

  private setDraft(id: string, text: string): void {
    const now = String(this.store.effective().settings[id] ?? SETTING_DEFAULTS[id]);
    if (text === now) this.draft.delete(id);
    else this.draft.set(id, text);
  }

  /** One line of status for the top of an editing workspace: what is typed, what is saved here, and the way to the Publishing Centre. */
  private statusBar(): HTMLElement {
    const local = this.store.localChanges().length;
    const bar = el('div', 'cm-status');
    bar.append(
      el('span', 'ac-small', `${this.draft.size} typed, not saved · ${local} saved on this device, not published`),
      btn('Review and publish ›', () => this.o.openPublishing(), 'ac-btn ac-link cm-to-publish'),
    );
    return bar;
  }

  /** The settings of one workspace as pages (chips when there is more than one), each page its own list, with Local Save under it. */
  render(body: HTMLElement, view: ConfigView): void {
    const root = el('div', 'cm-root');
    body.append(root);
    const pages = pagesFor(SETTINGS.filter(view.scope));
    root.append(this.statusBar());
    if (!pages.length) {
      root.append(el('p', 'ac-line', 'This workspace has no game-wide settings yet.'));
      return;
    }
    let at = this.pageOf.get(view.key);
    if (!at || !pages.some((p) => p.page.id === at)) at = pages[0]!.page.id;
    this.pageOf.set(view.key, at);
    if (pages.length > 1) root.append(this.nav(pages, at, view.key));
    root.append(this.stage(pages, at), this.saveBar());
  }

  /** The Publishing Centre's game configuration area: review, publish and restore, with the local-save actions beside them. */
  renderPublishing(body: HTMLElement): void {
    const pub = countChanges(this.store.latestPublic());
    const local = this.store.localChanges().length;
    const root = el('div', 'cm-root');
    body.append(root);
    root.append(
      el(
        'p',
        'ac-line ac-status',
        `Published to GitHub (every player): ${pub} change${pub === 1 ? '' : 's'} from the built-in game. In Review Changes: ${local} change${local === 1 ? '' : 's'} not published yet. In Local Saves Only (never published): ${this.o.heldCount()}.`,
      ),
      el(
        'p',
        'ac-line ac-small ac-explain',
        'Local Save keeps changes on this device so you can test them: it never touches GitHub. Publishing sends the reviewed changes to GitHub for every player.',
      ),
    );
    if (this.gate.reviewing) this.step = 'public';
    const nav = el('nav', 'cm-nav');
    nav.setAttribute('aria-label', 'Game configuration publishing steps');
    STEPS.forEach((st, i) => {
      const b = btn(
        `${i + 1}  ${st.label}`,
        () => this.goTo(st.id),
        `ac-chip cm-step${st.id === this.step ? ' on' : ''}`,
      );
      b.dataset.step = st.id;
      if (st.id === this.step) b.setAttribute('aria-current', 'page');
      nav.append(b);
    });
    const box = el('section', 'cm-stage');
    const st = STEPS.find((x) => x.id === this.step)!;
    box.append(this.stageHead(st.label, st.help, 'Whole game'));
    box.append(
      this.step === 'review'
        ? this.reviewContent()
        : this.step === 'public'
          ? this.publicContent()
          : this.restoreContent(),
    );
    root.append(nav, box, this.saveBar());
  }

  // ---- Navigation between the pages of one workspace

  private nav(pages: { page: ConfigPage; settings: SettingDef[] }[], at: ConfigPageId, key: string): HTMLElement {
    const nav = el('nav', 'cm-nav');
    nav.setAttribute('aria-label', 'Pages of this workspace');
    const dirtyOn = (settings: readonly SettingDef[]): number => settings.filter((x) => this.draft.has(x.id)).length;
    for (const { page, settings } of pages) {
      const b = btn(
        page.label,
        () => {
          this.pageOf.set(key, page.id);
          this.o.rerender();
        },
        `ac-chip cm-step${page.id === at ? ' on' : ''}`,
      );
      b.dataset.step = page.id;
      if (page.id === at) b.setAttribute('aria-current', 'page');
      const n = dirtyOn(settings);
      if (n) b.append(el('span', 'cm-dot', String(n)));
      nav.append(b);
    }
    return nav;
  }

  private goTo(step: ConfigStep): void {
    this.step = step;
    this.o.rerender();
  }

  /** Local Save for every typed value on every page, and the way to throw the typed values away. */
  private saveBar(): HTMLElement {
    const box = el('div', 'cm-savebar');
    const save = btn(this.saveLabel(), () => this.localSave(), 'ac-btn ac-primary cm-save');
    save.dataset.role = 'local-save';
    const drop = btn(
      'Discard edits',
      () => {
        if (!this.draft.size) return;
        void gameConfirm(
          `Throw away ${this.draft.size} typed value${this.draft.size === 1 ? '' : 's'} that are not saved yet?`,
          { title: 'Discard edits', confirmLabel: 'Discard', danger: true },
        ).then((ok) => {
          if (!ok) return;
          this.draft.clear();
          this.o.say('The typed values were discarded. Nothing saved was changed.');
          this.o.rerender();
        });
      },
      'ac-btn cm-discard',
    );
    drop.disabled = this.draft.size === 0;
    box.append(save, drop);
    return box;
  }

  private saveLabel(): string {
    const n = this.draft.size;
    return n ? `Local Save (${n} unsaved)` : 'Local Save';
  }

  private localSave(): void {
    const values: Record<string, number> = {};
    const bad: string[] = [];
    for (const s of SETTINGS) {
      const v = Number(this.shown(s.id));
      if (!Number.isFinite(v) || v < s.min || v > s.max) bad.push(`${s.label}: ${s.min} to ${s.max}`);
      else values[s.id] = v;
    }
    if (bad.length) {
      this.o.say(`Not saved. Out of range: ${bad.slice(0, 3).join('; ')}.`);
      return;
    }
    const throwProblems = validateThrowTuning(throwTuningWith(values));
    if (throwProblems.length) {
      this.o.say(`Not saved. ${throwProblems.slice(0, 2).join(' ')}`);
      return;
    }
    this.store.saveLocalSettings(values);
    this.draft.clear();
    this.o.onChange();
    this.o.say('Local Save done: only this browser uses these settings. Nothing was sent anywhere.');
    this.o.rerender();
  }

  // ---- A page of settings

  private stage(pages: { page: ConfigPage; settings: SettingDef[] }[], step: ConfigPageId): HTMLElement {
    const box = el('section', 'cm-stage');
    const entry = pages.find((p) => p.page.id === step)!;
    box.append(
      this.stageHead(entry.page.label, PAGE_HELP[entry.page.id], 'Whole game'),
      el('p', 'ac-line ac-small', entry.page.blurb),
    );
    box.append(this.settingsPage(entry.page, entry.settings));
    return box;
  }

  private stageHead(title: string, help: string, scope: string): HTMLElement {
    const h = el('div', 'cm-head');
    h.append(el('h3', 'cm-title', title), infoButton(help, title), el('span', 'ac-badge ac-scope', scope));
    return h;
  }

  private settingsPage(page: ConfigPage, settings: SettingDef[]): HTMLElement {
    const wrap = el('div', 'cm-page');
    if (settings.length > 12) {
      const q = el('input', 'ac-input cm-search');
      q.type = 'search';
      q.placeholder = 'Search this page';
      q.value = this.search.get(page.id) ?? '';
      q.addEventListener('input', () => {
        this.search.set(page.id, q.value);
        this.fill(list, page, settings);
      });
      wrap.append(q);
    }
    const list = el('div', 'cm-list ac-scroll');
    this.fill(list, page, settings);
    wrap.append(list);
    return wrap;
  }

  private fill(list: HTMLElement, page: ConfigPage, settings: SettingDef[]): void {
    const q = (this.search.get(page.id) ?? '').trim().toLowerCase();
    const mine = q ? settings.filter((s) => `${s.label} ${s.group}`.toLowerCase().includes(q)) : settings;
    list.replaceChildren();
    if (!mine.length) {
      list.append(el('p', 'ac-line ac-small', 'Nothing on this page matches the search.'));
      return;
    }
    const groups = new Map<string, SettingDef[]>();
    for (const s of mine) groups.set(s.group, [...(groups.get(s.group) ?? []), s]);
    if (page.id === 'finishers') {
      const names = [...groups.keys()];
      if (!names.includes(this.pickedFighter)) this.pickedFighter = names[0]!;
      const pick = el('select', 'ac-input cm-pick');
      pick.setAttribute('aria-label', 'Fighter');
      for (const n of names) pick.append(new Option(n.replace('Finisher: ', ''), n, false, n === this.pickedFighter));
      pick.addEventListener('change', () => {
        this.pickedFighter = pick.value;
        this.fill(list, page, settings);
      });
      list.append(pick, this.group(this.pickedFighter, groups.get(this.pickedFighter) ?? []));
      return;
    }
    for (const [name, items] of groups) list.append(this.group(name, items));
  }

  private group(name: string, items: SettingDef[]): HTMLElement {
    const g = el('div', 'ac-entry cm-group');
    g.append(el('strong', 'cm-group-name', name.replace(/^Finisher: /, '')));
    const split = items.map((s) => ({ s, p: splitItemLabel(s.label) }));
    if (split.every((x) => x.p) && items.length > 3) {
      const t = el('div', 'cm-table');
      t.append(
        el('span', 'cm-th', 'Object'),
        el('span', 'cm-th', 'Normal'),
        el('span', 'cm-th', 'Lowest'),
        el('span', 'cm-th', 'Highest'),
      );
      const byItem = new Map<string, Partial<Record<'base' | 'min' | 'max', SettingDef>>>();
      for (const { s, p } of split) byItem.set(p!.item, { ...(byItem.get(p!.item) ?? {}), [p!.field]: s });
      for (const [item, f] of byItem) {
        t.append(el('span', 'cm-cell-name', item));
        for (const k of ['base', 'min', 'max'] as const) {
          const cell = el('span', 'cm-cell');
          if (f[k]) cell.append(this.input(f[k]!, true));
          t.append(cell);
        }
      }
      g.append(t);
      return g;
    }
    for (const s of items) g.append(this.row(s));
    return g;
  }

  private input(s: SettingDef, compact = false): HTMLInputElement | HTMLSelectElement {
    let input: HTMLInputElement | HTMLSelectElement;
    if (s.options) {
      input = el('select', 'ac-input');
      for (const o of s.options) input.append(new Option(o.label, String(o.value)));
    } else {
      input = el('input', 'ac-input ac-num');
      input.type = 'number';
      input.min = String(s.min);
      input.max = String(s.max);
      input.step = String(s.step);
    }
    input.value = this.shown(s.id);
    input.dataset.setting = s.id;
    input.title = `${s.label} (built-in ${SETTING_DEFAULTS[s.id]}, allowed ${s.min} to ${s.max})`;
    if (compact) input.setAttribute('aria-label', s.label);
    const mark = (): void => {
      input.classList.toggle('cm-edited', this.draft.has(s.id));
    };
    mark();
    input.addEventListener('input', () => {
      this.setDraft(s.id, input.value);
      mark();
      this.refreshSave();
    });
    return input;
  }

  private row(s: SettingDef): HTMLElement {
    const row = el('div', 'ac-row cm-row');
    const name = el('span', 'ac-grow', s.label);
    row.append(
      name,
      infoButton(settingHelp(s), s.label),
      this.input(s),
      el(
        'span',
        'ac-small cm-built',
        `built-in ${s.options?.find((o) => o.value === SETTING_DEFAULTS[s.id])?.label ?? SETTING_DEFAULTS[s.id]}`,
      ),
    );
    return row;
  }

  /** Typing does not redraw the page; it only refreshes the counters so focus is never lost. */
  private refreshSave(): void {
    for (const b of document.querySelectorAll<HTMLButtonElement>('[data-role="local-save"]'))
      b.textContent = this.saveLabel();
    for (const b of document.querySelectorAll<HTMLButtonElement>('.cm-discard')) b.disabled = this.draft.size === 0;
  }

  // ---- Review local against public

  private diffList(rows: readonly ChangeRow[], empty: string): HTMLElement {
    const list = el('div', 'ac-diff');
    if (!rows.length) {
      list.append(el('p', 'ac-line', empty));
      return list;
    }
    let scope = '';
    for (const r of rows) {
      if (r.scope !== scope) {
        scope = r.scope;
        list.append(el('strong', 'ac-diff-scope', scope));
      }
      const row = el('div', 'ac-change');
      row.append(
        el('span', 'ac-diff-field', r.field),
        el('span', 'ac-from', r.from),
        el('span', 'ac-diff-arrow', '→'),
        el('span', 'ac-to', r.to),
      );
      list.append(row);
    }
    return list;
  }

  private reviewContent(): HTMLElement {
    const rows = this.store.localChanges();
    const d = el('div', 'cm-content');
    const head = el('div', 'ac-bar ac-review-head');
    const held = btn(`Local Saves Only (${this.o.heldCount()})`, () => this.o.openLocalSaves(), 'ac-btn ac-local-only');
    head.append(el('strong', 'ac-grow', `Review Changes (${rows.length})`), held);
    d.append(
      head,
      el(
        'p',
        'ac-line ac-small',
        'What can be published: every value this browser changes against the public config. Tick changes and move them to Local Saves Only to keep them on this device and out of publishing.',
      ),
      changePicker({
        items: rows.map(configItem),
        state: this.reviewPick,
        action: 'Move to Local Saves Only',
        empty: 'Nothing to publish: there are no changes in this list.',
        onAction: (ids) => {
          this.store.hold(ids.map((id) => id.slice('config:'.length)));
          this.o.say(
            `${ids.length} change${ids.length === 1 ? '' : 's'} moved to Local Saves Only. Still used on this device; not published.`,
          );
          this.o.rerender();
        },
      }),
    );
    if (this.draft.size)
      d.append(
        el(
          'p',
          'ac-line ac-warn',
          `${this.draft.size} typed value${this.draft.size === 1 ? ' is' : 's are'} not Local Saved yet, so they are not in this list.`,
        ),
      );
    return d;
  }

  // ---- Public Save

  private publicContent(): HTMLElement {
    const d = el('div', 'cm-content ac-publish-zone');
    if (this.draft.size)
      d.append(
        el(
          'p',
          'ac-line ac-warn',
          `Local Save your ${this.draft.size} typed value${this.draft.size === 1 ? '' : 's'} first: only saved changes can be published.`,
        ),
      );
    d.append(...this.gate.render());
    return d;
  }

  // ---- Restore

  private restoreContent(): HTMLElement {
    const d = el('div', 'cm-content');
    d.append(
      el(
        'p',
        'ac-line',
        'Local checkpoints (every Local Save is kept; restoring one keeps the state it replaces, so a restore can be undone):',
      ),
    );
    const cps = [...this.store.checkpoints()].reverse();
    if (!cps.length) d.append(el('p', 'ac-line ac-small', 'No local checkpoints yet.'));
    for (const c of cps.slice(0, 15)) {
      const row = el('div', 'ac-row ac-item');
      row.append(
        el(
          'span',
          'ac-grow',
          `${c.label} · ${new Date(c.savedAt).toLocaleString('en-GB')} · ${countChanges(c.config)} values`,
        ),
        btn('Restore', () => {
          void gameConfirm(
            'Restore this checkpoint as your local changes? The state it replaces is kept, so you can undo this.',
            { title: 'Restore checkpoint', confirmLabel: 'Restore' },
          ).then((ok) => {
            if (!ok) return;
            this.store.restoreCheckpoint(c.id);
            this.draft.clear();
            this.o.onChange();
            this.o.say('Restored as your local changes. Nothing was published.');
            this.o.rerender();
          });
        }),
      );
      d.append(row);
    }
    d.append(
      btn(
        'Discard all local changes',
        () => {
          void gameConfirm(
            'Discard every local change except those in Local Saves Only? The discarded changes stay in the checkpoint list.',
            { title: 'Discard all local changes', confirmLabel: 'Discard all', danger: true },
          ).then((ok) => {
            if (!ok) return;
            this.store.discardLocal();
            this.draft.clear();
            this.o.onChange();
            this.o.say(
              'Local changes discarded (they stay in the checkpoint list, so they can be restored). This browser plays the public config again.',
            );
            this.o.rerender();
          });
        },
        'ac-btn ac-danger',
      ),
    );
    if (this.o.publisher.available) {
      d.append(
        el(
          'p',
          'ac-line',
          'Earlier public versions (from GitHub history). Loading one makes it a LOCAL change to review: nothing is published until you do a Public Save.',
        ),
      );
      d.append(btn('Load public history', () => void this.loadHistory(), 'ac-btn'));
      for (const v of this.versions ?? []) {
        const row = el('div', 'ac-row ac-item');
        row.append(
          el('span', 'ac-grow', `${v.label} · ${v.date ? new Date(v.date).toLocaleString('en-GB') : ''}`),
          btn('Load as local', () => void this.loadVersion(v)),
        );
        d.append(row);
      }
    }
    return d;
  }

  private async loadHistory(): Promise<void> {
    if (!this.o.token.value) {
      this.o.say('Type the admin token in the Publish step first.');
      return;
    }
    const r = await this.o.publisher.history(this.o.token.value);
    if (!r.ok) {
      this.o.say(r.error);
      return;
    }
    this.versions = r.value;
    this.o.say(r.value.length ? '' : 'Nothing has been published yet.');
    this.o.rerender();
  }

  private async loadVersion(v: PublicVersion): Promise<void> {
    const r = await this.o.publisher.version(this.o.token.value, v.ref);
    if (!r.ok) {
      this.o.say(r.error);
      return;
    }
    this.store.loadPublicVersion(r.value, v.label);
    this.draft.clear();
    this.o.onChange();
    this.o.say(
      'Loaded as local changes. Review them, test them, and Public Save only if you want everyone to have them.',
    );
    this.o.rerender();
  }
}
