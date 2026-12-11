import { checkConfig } from '../config/config-check';
import { type ChangeRow, describeChanges, normalizeConfig } from '../config/config-diff';
import type { ConfigStore } from '../config/config-store';
import { countChanges, type GameConfig, mergeConfig, serializeConfig } from '../config/game-config';
import type { ConfigPublisher, PublicVersion } from '../config/publish-client';
import { SETTING_DEFAULTS, SETTINGS, type SettingDef, throwTuningWith } from '../config/settings-registry';
import { validateThrowTuning } from '../data/objects/throw-damage';
import { gameConfirm } from '../interface/game-dialog';
import { infoButton } from '../interface/info-button';
import { type ConfigPage, type ConfigPageId, neighbour, pagesFor, splitItemLabel } from './config-pages';
import { PAGE_HELP, STEP_HELP, settingHelp } from './help-text';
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

/** A step after the settings pages: where changes are reviewed, published, and rolled back. */
export type ConfigStep = ConfigPageId | 'review' | 'public' | 'restore';

/** What one workspace shows of the settings: the whole paged editor, or just some settings (Game Modes, Tournament Settings). */
export interface ConfigView {
  /** Only these settings (a short single list); absent = every setting, as numbered pages with the save and publish steps. */
  readonly only?: (s: { id: string }) => boolean;
  readonly title?: string;
}

const STEPS: readonly { id: 'review' | 'public' | 'restore'; label: string; help: string }[] = [
  { id: 'review', label: 'Review changes', help: STEP_HELP.review },
  { id: 'public', label: 'Public Save', help: STEP_HELP.publish },
  { id: 'restore', label: 'Restore', help: STEP_HELP.restore },
];

export class ConfigManager {
  private versions: PublicVersion[] | null = null;
  private readonly gate: PublishGate<GameConfig>;
  private step: ConfigStep | null = null;
  /** What has been typed but not Local Saved yet: setting id to the typed text. It survives page changes and redraws. */
  private readonly draft = new Map<string, string>();
  private readonly search = new Map<string, string>();
  private pickedFighter = '';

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
        const next = normalizeConfig(mergeConfig(current, this.store.local()));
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
    return serializeConfig(this.store.local());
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

  render(body: HTMLElement, view: ConfigView = {}): void {
    const pub = countChanges(this.store.latestPublic());
    const local = this.store.localChanges().length;
    // One column: status, page list, the page itself (the only part that scrolls on a tall screen) and the Previous / Next bar under it.
    const root = el('div', 'cm-root');
    body.append(root);
    root.append(
      el(
        'p',
        'ac-line ac-status',
        `Public config (every player): ${pub} change${pub === 1 ? '' : 's'} from the built-in game. Local (this browser only): ${local} change${local === 1 ? '' : 's'}.`,
      ),
      el(
        'p',
        'ac-line ac-small ac-explain',
        'Local Save keeps changes private to this browser so you can test them: it never touches GitHub. Public Save publishes them for everyone, after a review.',
      ),
    );
    if (view.only) {
      root.append(this.simpleList(view));
      return;
    }
    const pages = pagesFor(SETTINGS);
    const order: ConfigStep[] = [...pages.map((p) => p.page.id), ...STEPS.map((x) => x.id)];
    if (this.gate.reviewing) this.step = 'public';
    if (!this.step || !order.includes(this.step)) this.step = order[0]!;
    const at = order.indexOf(this.step);
    root.append(this.nav(pages, order, at), this.stage(pages, this.step), this.footer(order, at));
  }

  // ---- Navigation: numbered pages, then the save and publish steps, with Previous and Next

  private nav(pages: { page: ConfigPage; settings: SettingDef[] }[], order: ConfigStep[], at: number): HTMLElement {
    const nav = el('nav', 'cm-nav');
    nav.setAttribute('aria-label', 'Game Configuration pages');
    nav.append(el('span', 'cm-nav-title', 'Settings'));
    const dirtyOn = (settings: readonly SettingDef[]): number => settings.filter((x) => this.draft.has(x.id)).length;
    pages.forEach(({ page, settings }, i) => {
      const b = btn(
        `${i + 1}  ${page.label}`,
        () => this.goTo(page.id),
        `ac-chip cm-step${page.id === this.step ? ' on' : ''}`,
      );
      b.dataset.step = page.id;
      if (page.id === this.step) b.setAttribute('aria-current', 'page');
      const n = dirtyOn(settings);
      if (n) b.append(el('span', 'cm-dot', String(n)));
      nav.append(b);
    });
    nav.append(el('span', 'cm-nav-title cm-nav-sep', 'Save and publish'));
    STEPS.forEach((st, i) => {
      const b = btn(
        `${pages.length + i + 1}  ${st.label}`,
        () => this.goTo(st.id),
        `ac-chip cm-step cm-step-publish${st.id === this.step ? ' on' : ''}`,
      );
      b.dataset.step = st.id;
      if (st.id === this.step) b.setAttribute('aria-current', 'page');
      nav.append(b);
    });
    nav.append(el('span', 'cm-pos ac-small', `Page ${at + 1} of ${order.length}`));
    return nav;
  }

  private goTo(step: ConfigStep): void {
    this.step = step;
    this.o.rerender();
  }

  private footer(order: ConfigStep[], at: number): HTMLElement {
    const bar = el('div', 'cm-footer');
    const prev = neighbour(at, order.length, -1);
    const next = neighbour(at, order.length, 1);
    const p = btn('‹ Previous', () => prev !== null && this.goTo(order[prev]!), 'ac-btn cm-prev');
    p.disabled = prev === null;
    const n = btn('Next ›', () => next !== null && this.goTo(order[next]!), 'ac-btn cm-next');
    n.disabled = next === null;
    bar.append(p, this.saveBar(), n);
    return bar;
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

  private stage(pages: { page: ConfigPage; settings: SettingDef[] }[], step: ConfigStep): HTMLElement {
    const box = el('section', 'cm-stage');
    if (step === 'review' || step === 'public' || step === 'restore') {
      const st = STEPS.find((x) => x.id === step)!;
      box.append(this.stageHead(st.label, st.help, 'Whole game'));
      box.append(
        step === 'review' ? this.reviewContent() : step === 'public' ? this.publicContent() : this.restoreContent(),
      );
      return box;
    }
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

  private input(s: SettingDef, compact = false): HTMLInputElement {
    const input = el('input', 'ac-input ac-num');
    input.type = 'number';
    input.min = String(s.min);
    input.max = String(s.max);
    input.step = String(s.step);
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
      el('span', 'ac-small cm-built', `built-in ${SETTING_DEFAULTS[s.id]}`),
    );
    return row;
  }

  /** Typing does not redraw the page; it only refreshes the counters so focus is never lost. */
  private refreshSave(): void {
    for (const b of document.querySelectorAll<HTMLButtonElement>('[data-role="local-save"]'))
      b.textContent = this.saveLabel();
    for (const b of document.querySelectorAll<HTMLButtonElement>('.cm-discard')) b.disabled = this.draft.size === 0;
  }

  /** Game Modes and Tournament Settings: a short list of some settings with the same Local Save. */
  private simpleList(view: ConfigView): HTMLElement {
    const box = el('section', 'cm-stage');
    const mine = SETTINGS.filter((s) => view.only!(s));
    box.append(
      this.stageHead(
        view.title ?? 'Settings',
        'These settings are also on the Game Configuration pages; edits made here and there are the same edits.',
        'Whole game',
      ),
    );
    const g = el('div', 'ac-entry cm-group');
    for (const s of mine) g.append(this.row(s));
    box.append(g, this.saveBar());
    return box;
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
    d.append(
      el(
        'p',
        'ac-line ac-small',
        `Every value this browser changes against the public config (what the game on the web has now): ${rows.length}.`,
      ),
      this.diffList(rows, 'No local changes: this browser plays the public config.'),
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
            'Discard every local change? This browser goes back to the public config (the changes stay in the checkpoint list).',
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
      this.o.say('Type the admin token in the Public Save step first.');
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
