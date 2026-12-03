import { checkConfig } from '../config/config-check';
import { type ChangeRow, describeChanges, normalizeConfig } from '../config/config-diff';
import type { ConfigStore } from '../config/config-store';
import { countChanges, type GameConfig, mergeConfig, serializeConfig } from '../config/game-config';
import type { ConfigPublisher, PublicVersion } from '../config/publish-client';
import { SETTING_DEFAULTS, SETTINGS } from '../config/settings-registry';

/**
 * The Game Config tab of the Admin Console (owner request 03/12/2026): edit fighter stats, abilities, damage, cooldowns and game settings without touching code,
 * in two separate stages.
 *
 *  1. LOCAL SAVE: private to this browser, tried in this browser's game, reviewed, restorable. It cannot reach GitHub: it only uses `ConfigStore`.
 *  2. PUBLIC SAVE: publishes the reviewed local changes to GitHub for every player. Only available after a fresh review against what is public right now, a ticked
 *     confirmation, the word PUBLISH typed, and the admin token typed (held in memory for the one request). Any change after the review cancels it.
 */
export interface ConfigManagerOptions {
  readonly store: ConfigStore;
  readonly publisher: ConfigPublisher;
  /** Open the per-fighter settings (stats, abilities, damage, cooldowns): its Local Save button saves into the local layer. */
  openFighterConfig(): void;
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

/** What the admin must type to enable Public Save. */
export const PUBLISH_WORD = 'PUBLISH';

/** A Public Save review in progress: what was compared, and the config that would be sent. */
interface Review {
  /** The local layer when the review was made: if it changes, the review is void. */
  readonly localAtReview: string;
  readonly hash: string;
  readonly next: GameConfig;
  readonly rows: ChangeRow[];
  readonly problems: string[];
}

export class ConfigManager {
  private review: Review | null = null;
  private busy = false;
  private versions: PublicVersion[] | null = null;
  private token = '';
  /** Which sections the admin has open: a redraw after an action keeps them as they were. */
  private readonly opened = new Set<string>(['edit']);

  constructor(private readonly o: ConfigManagerOptions) {}

  private section(id: string, title: string): HTMLDetailsElement {
    const d = el('details', 'ac-group');
    d.open = this.opened.has(id);
    d.append(el('summary', '', title));
    d.addEventListener('toggle', () => {
      if (d.open) this.opened.add(id);
      else this.opened.delete(id);
    });
    return d;
  }

  private get store(): ConfigStore {
    return this.o.store;
  }

  private localKey(): string {
    return serializeConfig(this.store.local());
  }

  render(body: HTMLElement): void {
    // A review only counts for the exact local changes it was made from.
    if (this.review && this.review.localAtReview !== this.localKey()) this.review = null;
    const pub = countChanges(this.store.publicConfig());
    const local = this.store.localChanges().length;
    body.append(
      el(
        'p',
        'ac-line',
        `Public config (every player): ${pub} change${pub === 1 ? '' : 's'} from the built-in game. Local (this browser only): ${local} change${local === 1 ? '' : 's'}.`,
      ),
      el(
        'p',
        'ac-line ac-small',
        'Local Save keeps changes private to this browser so you can test them: it never touches GitHub. Public Save publishes them for everyone, after a review.',
      ),
    );
    const scroll = el('div', 'ac-scroll');
    scroll.append(this.editSection(), this.reviewSection(), this.publicSection(), this.restoreSection());
    body.append(scroll);
  }

  // ---- 1. Edit and Local Save

  private editSection(): HTMLElement {
    const d = this.section('edit', '1 · Edit and Local Save');
    d.append(
      el(
        'p',
        'ac-line',
        'Fighter stats, abilities, damage, cooldowns, moves and opponent behaviour are edited per fighter. Its Local Save button saves here.',
      ),
      btn('Open fighter settings', () => this.o.openFighterConfig()),
      el('p', 'ac-line', 'Game settings:'),
    );
    const eff = this.store.effective().settings;
    const inputs = new Map<string, HTMLInputElement>();
    const groups = new Map<string, HTMLElement>();
    for (const s of SETTINGS) {
      let g = groups.get(s.group);
      if (!g) {
        g = el('div', 'ac-entry');
        g.append(el('strong', '', s.group));
        groups.set(s.group, g);
      }
      const row = el('label', 'ac-row');
      const name = el('span', 'ac-grow', s.label);
      const input = el('input', 'ac-input ac-num');
      input.type = 'number';
      input.min = String(s.min);
      input.max = String(s.max);
      input.step = String(s.step);
      input.value = String(eff[s.id] ?? SETTING_DEFAULTS[s.id]);
      input.dataset.setting = s.id;
      inputs.set(s.id, input);
      row.append(name, input, el('span', 'ac-small', `built-in ${SETTING_DEFAULTS[s.id]}`));
      g.append(row);
    }
    for (const g of groups.values()) d.append(g);
    d.append(
      btn(
        'Local Save settings',
        () => {
          const values: Record<string, number> = {};
          const bad: string[] = [];
          for (const s of SETTINGS) {
            const v = Number(inputs.get(s.id)!.value);
            if (!Number.isFinite(v) || v < s.min || v > s.max) bad.push(`${s.label}: ${s.min} to ${s.max}`);
            else values[s.id] = v;
          }
          if (bad.length) {
            this.o.say(`Not saved. Out of range: ${bad.slice(0, 3).join('; ')}.`);
            return;
          }
          this.store.saveLocalSettings(values);
          this.o.onChange();
          this.o.say('Local Save done: only this browser uses these settings. Nothing was sent anywhere.');
          this.o.rerender();
        },
        'ac-btn ac-primary',
      ),
    );
    return d;
  }

  // ---- 2. Review local against public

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

  private reviewSection(): HTMLElement {
    const rows = this.store.localChanges();
    const d = this.section('review', `2 · Review local changes · ${rows.length}`);
    d.append(
      el(
        'p',
        'ac-line ac-small',
        'Every value this browser changes against the public config (what the game on the web has now).',
      ),
      this.diffList(rows, 'No local changes: this browser plays the public config.'),
    );
    return d;
  }

  // ---- 3. Public Save

  private tokenInput(): HTMLInputElement {
    const t = el('input', 'ac-input');
    t.type = 'password';
    t.autocomplete = 'off';
    t.placeholder = 'Admin token';
    t.value = this.token;
    t.addEventListener('input', () => {
      this.token = t.value;
    });
    return t;
  }

  private publicSection(): HTMLElement {
    if (this.review) this.opened.add('public');
    const d = this.section('public', '3 · Public Save (publish to GitHub)');
    if (!this.o.publisher.available) {
      d.append(
        el(
          'p',
          'ac-line',
          'Public Save is not set up on this build (no server address). You can still download the config file and commit it yourself.',
        ),
        this.downloadButton(),
      );
      return d;
    }
    d.append(
      el(
        'p',
        'ac-line ac-small',
        'Public Save commits the public config file to GitHub, and the game updates for everyone once it redeploys (about 2 minutes). It asks for a fresh review, a confirmation and the admin token first.',
      ),
    );
    const token = this.tokenInput();
    const reviewBtn = btn('Review against GitHub', () => void this.startReview(), 'ac-btn ac-primary');
    reviewBtn.disabled = this.busy || this.store.localChanges().length === 0;
    const tokenRow = el('div', 'ac-row');
    tokenRow.append(token);
    d.append(tokenRow, reviewBtn);
    if (this.store.localChanges().length === 0) d.append(el('p', 'ac-line ac-small', 'No local changes to publish.'));
    if (this.review) d.append(this.reviewPanel(this.review));
    return d;
  }

  private downloadButton(): HTMLButtonElement {
    return btn('Download config file', () => {
      const text = serializeConfig(normalizeConfig(this.store.effective()));
      const a = el('a');
      a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      a.download = 'published.json';
      a.click();
      URL.revokeObjectURL(a.href);
      this.o.say('Downloaded published.json. Commit it as src/data/config/published.json to publish by hand.');
    });
  }

  private async startReview(): Promise<void> {
    if (!this.token) {
      this.o.say('Type the admin token first.');
      return;
    }
    this.busy = true;
    this.o.say('Fetching what is public on GitHub right now…');
    const cur = await this.o.publisher.current(this.token);
    this.busy = false;
    if (!cur.ok) {
      this.o.say(cur.error);
      this.o.rerender();
      return;
    }
    const next = normalizeConfig(mergeConfig(cur.value.config, this.store.local()));
    this.review = {
      localAtReview: this.localKey(),
      hash: cur.value.hash,
      next,
      rows: describeChanges(cur.value.config, next),
      problems: checkConfig(next),
    };
    this.o.say(
      this.review.rows.length
        ? 'Review the differences below, then confirm.'
        : 'The public config already has all of these values.',
    );
    this.o.rerender();
  }

  private reviewPanel(r: Review): HTMLElement {
    const box = el('div', 'ac-review');
    box.append(
      el(
        'strong',
        '',
        `Public Save will change ${r.rows.length} value${r.rows.length === 1 ? '' : 's'} for every player:`,
      ),
      this.diffList(r.rows, 'Nothing differs from what is public: there is nothing to publish.'),
    );
    if (r.problems.length) {
      const bad = el('div', 'ac-warn');
      bad.append(el('strong', '', 'This cannot be published:'), ...r.problems.slice(0, 5).map((p) => el('div', '', p)));
      box.append(bad);
      return box;
    }
    if (!r.rows.length) return box;
    const sure = el('input');
    sure.type = 'checkbox';
    sure.className = 'ac-sure';
    const sureRow = el('label', 'ac-row');
    sureRow.append(sure, el('span', '', 'I have read every change above and they are meant for all players.'));
    const word = el('input', 'ac-input ac-word');
    word.type = 'text';
    word.autocomplete = 'off';
    word.placeholder = `Type ${PUBLISH_WORD}`;
    const go = btn('Public Save to GitHub', () => void this.publish(r), 'ac-btn ac-danger ac-publish');
    const sync = (): void => {
      go.disabled = this.busy || !sure.checked || word.value !== PUBLISH_WORD || !this.token;
    };
    sure.addEventListener('change', sync);
    word.addEventListener('input', sync);
    sync();
    box.append(sureRow, word, go);
    return box;
  }

  private async publish(r: Review): Promise<void> {
    // The review only counts for the local changes it was made from.
    if (this.busy || r.localAtReview !== this.localKey()) {
      this.review = null;
      this.o.say('The local changes changed after the review. Review them again.');
      this.o.rerender();
      return;
    }
    this.busy = true;
    this.o.say('Publishing…');
    const label = `${r.rows.length} change${r.rows.length === 1 ? '' : 's'}: ${[...new Set(r.rows.map((x) => x.scope.split(' · ')[0]!))].slice(0, 3).join(', ')}`;
    const done = await this.o.publisher.publish(this.token, r.next, r.hash, label);
    this.busy = false;
    this.review = null;
    if (!done.ok) {
      this.o.say(
        `Not published: ${done.error}${done.problems?.length ? ` ${done.problems.slice(0, 2).join(' ')}` : ''} Nothing was changed on GitHub.`,
      );
    } else {
      this.token = '';
      this.o.say(
        `Published to GitHub${done.value.url ? ` (${done.value.url})` : ''}. The game updates for everyone in about 2 minutes; your local copy stays until then and is cleaned up on the next start.`,
      );
    }
    this.o.rerender();
  }

  // ---- 4. Restore

  private restoreSection(): HTMLElement {
    const d = this.section('restore', '4 · Restore earlier configurations');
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
          this.store.restoreCheckpoint(c.id);
          this.o.onChange();
          this.o.say('Restored as your local changes. Nothing was published.');
          this.o.rerender();
        }),
      );
      d.append(row);
    }
    d.append(
      btn(
        'Discard all local changes',
        () => {
          this.store.discardLocal();
          this.o.onChange();
          this.o.say(
            'Local changes discarded (they stay in the checkpoint list, so they can be restored). This browser plays the public config again.',
          );
          this.o.rerender();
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
    if (!this.token) {
      this.o.say('Type the admin token in the Public Save section first.');
      return;
    }
    const r = await this.o.publisher.history(this.token);
    if (!r.ok) {
      this.o.say(r.error);
      return;
    }
    this.versions = r.value;
    this.o.say(r.value.length ? '' : 'Nothing has been published yet.');
    this.o.rerender();
  }

  private async loadVersion(v: PublicVersion): Promise<void> {
    const r = await this.o.publisher.version(this.token, v.ref);
    if (!r.ok) {
      this.o.say(r.error);
      return;
    }
    this.store.loadPublicVersion(r.value, v.label);
    this.o.onChange();
    this.o.say(
      'Loaded as local changes. Review them, test them, and Public Save only if you want everyone to have them.',
    );
    this.o.rerender();
  }
}
