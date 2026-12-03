import { LORE_MAX_CHARS, type LoreChange, type LoreStore } from '../lore/lore-store';
import { ConfigManager, type ConfigManagerOptions } from './config-manager';

/**
 * The Admin Console (owner request 30/11/2026): a compact tabbed panel over the admin tools. Fighter Configuration opens the existing
 * per-fighter settings; Lore Management edits the game's text; Preset Management saves temporary configurations (statistics, abilities and
 * lore together); Permanent Configuration reviews and publishes; Version History restores earlier published lore.
 * Shown only to the administrator (a screen choice, TD-065: the real authority is the publish service).
 */
export interface LoreCatalogueEntry {
  readonly key: string;
  readonly label: string;
  readonly category: 'Fighters' | 'Abilities' | 'Game modes';
  /** The group heading the entry sits under (a fighter, or "Modes"). */
  readonly group: string;
  /** The built-in text. */
  readonly fallback: string;
}

export interface AdminConsoleOptions {
  readonly lore: LoreStore;
  catalogue(): readonly LoreCatalogueEntry[];
  /** Open the per-fighter settings (statistics, abilities, damage, cooldowns). */
  openFighterConfig(): void;
  /** Called after any change so the game text can refresh. */
  onChange(): void;
  /** The Game Config tab (Local Save and Public Save of fighter stats, abilities, damage, cooldowns and game settings). */
  readonly config?: Omit<ConfigManagerOptions, 'say' | 'rerender'>;
  /** The publish service endpoint, when one is deployed (a server holding the GitHub token). Absent: publishing downloads the file. */
  readonly publishUrl?: string;
}

type Tab = 'fighters' | 'config' | 'lore' | 'presets' | 'permanent' | 'history';
const TABS: readonly [Tab, string][] = [
  ['fighters', 'Fighter Configuration'],
  ['config', 'Game Config'],
  ['lore', 'Lore Management'],
  ['presets', 'Preset Management'],
  ['permanent', 'Permanent Configuration'],
  ['history', 'Version History'],
];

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

export class AdminConsole {
  readonly root: HTMLDivElement;
  private tab: Tab = 'lore';
  private category: LoreCatalogueEntry['category'] = 'Fighters';
  private readonly body: HTMLDivElement;
  private readonly note: HTMLDivElement;
  private readonly tabs: HTMLDivElement;
  private open_ = false;

  constructor(
    parent: HTMLElement,
    private readonly o: AdminConsoleOptions,
  ) {
    this.root = el('div', 'admin-console');
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', 'Admin Console');
    const head = el('div', 'ac-head');
    head.append(
      el('strong', '', 'ADMIN CONSOLE'),
      btn('✕', () => this.close(), 'ac-close'),
    );
    this.tabs = el('div', 'ac-tabs');
    this.body = el('div', 'ac-body');
    this.note = el('div', 'ac-note');
    this.note.setAttribute('role', 'status');
    this.root.append(head, this.tabs, this.body, this.note);
    parent.appendChild(this.root);
  }

  get isOpen(): boolean {
    return this.open_;
  }

  open(): void {
    this.open_ = true;
    this.root.hidden = false;
    this.render();
  }

  close(): void {
    this.open_ = false;
    this.root.hidden = true;
  }

  private say(text: string): void {
    this.note.textContent = text;
  }

  private render(): void {
    this.tabs.replaceChildren(
      ...TABS.map(([id, label]) => {
        const b = btn(
          label,
          () => {
            this.tab = id;
            this.say('');
            this.render();
          },
          `ac-tab${id === this.tab ? ' on' : ''}`,
        );
        return b;
      }),
    );
    this.body.replaceChildren();
    if (this.tab === 'fighters') this.fighters();
    else if (this.tab === 'config') this.configPane();
    else if (this.tab === 'lore') this.lorePane();
    else if (this.tab === 'presets') this.presetsPane();
    else if (this.tab === 'permanent') this.permanentPane();
    else this.historyPane();
  }

  private manager: ConfigManager | null = null;

  private configPane(): void {
    const cfg = this.o.config;
    if (!cfg) {
      this.body.append(el('p', 'ac-line', 'The configuration manager is not available on this build.'));
      return;
    }
    this.manager ??= new ConfigManager({ ...cfg, say: (t) => this.say(t), rerender: () => this.render() });
    this.manager.render(this.body);
  }

  private fighters(): void {
    this.body.append(
      el(
        'p',
        'ac-line',
        'Statistics, abilities, damage, cooldowns, effects and gameplay parameters are edited per fighter.',
      ),
      btn('Open fighter settings', () => {
        this.close();
        this.o.openFighterConfig();
      }),
    );
  }

  // ---- Lore Management: only the selected category, collapsible groups, compact editors

  private lorePane(): void {
    const bar = el('div', 'ac-bar');
    for (const c of ['Fighters', 'Abilities', 'Game modes'] as const)
      bar.append(
        btn(
          c,
          () => {
            this.category = c;
            this.render();
          },
          `ac-chip${c === this.category ? ' on' : ''}`,
        ),
      );
    bar.append(
      btn(
        'Reset all temporary lore',
        () => {
          this.o.lore.resetTemp();
          this.o.onChange();
          this.say('All temporary lore edits were reset.');
          this.render();
        },
        'ac-btn ac-danger',
      ),
    );
    this.body.append(bar);
    const groups = new Map<string, LoreCatalogueEntry[]>();
    for (const e of this.o.catalogue().filter((x) => x.category === this.category)) {
      const list = groups.get(e.group) ?? [];
      list.push(e);
      groups.set(e.group, list);
    }
    const scroll = el('div', 'ac-scroll');
    for (const [group, entries] of groups) {
      const d = el('details', 'ac-group');
      const edited = entries.filter((e) => this.o.lore.isEdited(e.key)).length;
      d.append(el('summary', '', `${group}${edited ? ` · ${edited} edited` : ''}`));
      for (const e of entries) d.append(this.entry(e));
      scroll.append(d);
    }
    this.body.append(scroll);
  }

  private entry(e: LoreCatalogueEntry): HTMLElement {
    const lore = this.o.lore;
    const wrap = el('div', 'ac-entry');
    wrap.append(el('label', 'ac-label', `${e.label}${lore.isEdited(e.key) ? ' (temporary edit)' : ''}`));
    const ta = el('textarea', 'ac-text');
    ta.rows = 3;
    ta.maxLength = LORE_MAX_CHARS;
    ta.value = lore.text(e.key, e.fallback);
    const preview = el('div', 'ac-preview');
    preview.hidden = true;
    const row = el('div', 'ac-row');
    row.append(
      btn('Preview', () => {
        preview.hidden = !preview.hidden;
        preview.textContent = ta.value;
      }),
      btn('Save temporary', () => {
        if (!lore.setTemp(e.key, ta.value, e.fallback)) {
          this.say('That text cannot be saved (empty, or the entry is invalid).');
          return;
        }
        this.o.onChange();
        this.say(`Saved temporarily: ${e.label}. Publish it from Permanent Configuration to keep it.`);
        this.render();
      }),
      btn('Reset', () => {
        lore.resetKey(e.key);
        this.o.onChange();
        this.render();
      }),
    );
    wrap.append(ta, preview, row);
    return wrap;
  }

  // ---- presets

  private presetsPane(): void {
    const lore = this.o.lore;
    const row = el('div', 'ac-row');
    const name = el('input', 'ac-input');
    name.type = 'text';
    name.placeholder = 'Preset name';
    name.maxLength = 40;
    row.append(
      name,
      btn('Save current as preset', () => {
        if (!lore.savePreset(name.value)) {
          this.say('Give the preset a name.');
          return;
        }
        this.say('Preset saved (statistics, abilities and lore).');
        this.render();
      }),
    );
    this.body.append(
      el('p', 'ac-line', 'A preset keeps the current temporary statistics, abilities and lore together.'),
      row,
    );
    const list = el('div', 'ac-scroll');
    for (const p of lore.presets()) {
      const r = el('div', 'ac-row ac-item');
      r.append(
        el(
          'span',
          'ac-grow',
          `${p.name} · ${new Date(p.savedAt).toLocaleDateString('en-GB')} · ${Object.keys(p.lore).length} lore edits`,
        ),
        btn('Load', () => {
          lore.loadPreset(p.id);
          this.o.onChange();
          this.say(`Loaded "${p.name}" as temporary edits.`);
        }),
        btn(
          'Delete',
          () => {
            lore.deletePreset(p.id);
            this.render();
          },
          'ac-btn ac-danger',
        ),
      );
      list.append(r);
    }
    if (!lore.presets().length) list.append(el('p', 'ac-line', 'No presets yet.'));
    this.body.append(list);
  }

  // ---- permanent configuration

  private changes(): LoreChange[] {
    const defaults: Record<string, string> = {};
    for (const e of this.o.catalogue()) defaults[e.key] = e.fallback;
    return this.o.lore.changes(defaults);
  }

  private permanentPane(): void {
    const changes = this.changes();
    this.body.append(
      el(
        'p',
        'ac-line',
        changes.length
          ? `${changes.length} temporary lore edit${changes.length === 1 ? '' : 's'} waiting to be published.`
          : 'No temporary lore edits: nothing to publish.',
      ),
    );
    const list = el('div', 'ac-scroll');
    for (const c of changes) {
      const r = el('div', 'ac-change');
      r.append(
        el('strong', '', c.key),
        el('div', 'ac-from', `was: ${c.from.slice(0, 160)}`),
        el('div', 'ac-to', `now: ${c.to.slice(0, 160)}`),
      );
      list.append(r);
    }
    this.body.append(list);
    const publish = btn(
      this.o.publishUrl ? 'Publish to GitHub' : 'Publish (download lore file)',
      () => void this.publish(),
      'ac-btn ac-primary',
    );
    publish.disabled = changes.length === 0;
    this.body.append(
      publish,
      el(
        'p',
        'ac-line ac-small',
        this.o.publishUrl
          ? 'The publish service commits only the lore file; nothing else in the game is touched.'
          : 'No publish service is deployed yet (it must hold the GitHub token server-side). Publishing downloads src/data/lore/published.json for committing; the file contains every published entry, so no other text is overwritten.',
      ),
    );
  }

  private async publish(): Promise<void> {
    const lore = this.o.lore;
    const payload = lore.publishPayload();
    if (this.o.publishUrl) {
      try {
        const res = await fetch(this.o.publishUrl, {
          method: 'POST',
          credentials: 'include',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ path: 'src/data/lore/published.json', content: payload }),
        });
        if (!res.ok) throw new Error(`the publish service answered ${res.status}`);
        lore.recordVersion('Published to GitHub');
        lore.resetTemp();
        this.o.onChange();
        this.say('Published to GitHub. The temporary edits are now permanent.');
      } catch (error) {
        this.say(`Publishing failed: ${(error as Error).message}. Nothing was changed.`);
      }
    } else {
      const blob = new Blob([`${JSON.stringify(payload, null, 2)}\n`], { type: 'application/json' });
      const a = el('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'published.json';
      a.click();
      URL.revokeObjectURL(a.href);
      lore.recordVersion('Downloaded for commit');
      this.say(
        'Downloaded published.json. Commit it as src/data/lore/published.json to make the lore permanent; the temporary edits stay until then.',
      );
    }
    this.render();
  }

  // ---- version history

  private historyPane(): void {
    const lore = this.o.lore;
    const versions = [...lore.versions()].reverse();
    this.body.append(
      el(
        'p',
        'ac-line',
        'Earlier published lore (kept in this browser). Restoring loads it as temporary edits, so it can be reviewed and published again.',
      ),
    );
    const list = el('div', 'ac-scroll');
    for (const v of versions) {
      const r = el('div', 'ac-row ac-item');
      r.append(
        el(
          'span',
          'ac-grow',
          `${v.label} · ${new Date(v.publishedAt).toLocaleString('en-GB')} · ${Object.keys(v.entries).length} entries`,
        ),
        btn('Restore', () => {
          lore.restoreVersion(v.id);
          this.o.onChange();
          this.say('Restored as temporary edits. Review them in Permanent Configuration.');
        }),
      );
      list.append(r);
    }
    if (!versions.length) list.append(el('p', 'ac-line', 'Nothing published yet.'));
    this.body.append(list);
  }
}
