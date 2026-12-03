import { checkConfig } from '../config/config-check';
import { type ChangeRow, describeChanges, normalizeConfig } from '../config/config-diff';
import type { ConfigStore } from '../config/config-store';
import { countChanges, type GameConfig, mergeConfig, serializeConfig } from '../config/game-config';
import type { ConfigPublisher, PublicVersion } from '../config/publish-client';
import { SETTING_DEFAULTS, SETTINGS } from '../config/settings-registry';
import { PublishGate, type TokenBox } from './publish-gate';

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
  /** The admin token, typed once and shared with the other Public Save buttons (memory only). */
  readonly token: TokenBox;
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

export { PUBLISH_WORD } from './publish-gate';

export class ConfigManager {
  private versions: PublicVersion[] | null = null;
  private readonly gate: PublishGate<GameConfig>;
  /** Which sections the admin has open: a redraw after an action keeps them as they were. */
  private readonly opened = new Set<string>(['edit']);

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
      onPublished: () => undefined,
      fallback: () => [
        el(
          'p',
          'ac-line',
          'Public Save is not set up on this build (no server address). You can still download the config file and commit it yourself.',
        ),
        this.downloadButton(),
      ],
    });
  }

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

  private publicSection(): HTMLElement {
    if (this.gate.reviewing) this.opened.add('public');
    const d = this.section('public', '3 · Public Save (publish to GitHub)');
    d.append(...this.gate.render());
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
    if (!this.o.token.value) {
      this.o.say('Type the admin token in the Public Save section first.');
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
    this.o.onChange();
    this.o.say(
      'Loaded as local changes. Review them, test them, and Public Save only if you want everyone to have them.',
    );
    this.o.rerender();
  }
}
