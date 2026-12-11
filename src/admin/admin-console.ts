import { ASSET_LIMITS, type AssetManifest } from '../assets/asset-manifest';
import { type AssetPublisher, planAssets } from '../assets/asset-publisher';
import { builtInImage, DELETE_WORD, IMAGE_LIMITS, IMAGE_SLOTS, images } from '../assets/image-store';
import { customSounds, SOUND_LIMITS } from '../audio/custom-sounds';
import { SoundBoard } from '../audio/sound-board';
import { soundCatalogue } from '../audio/sound-catalogue';
import { AbilityStudioPane } from '../builder/ability-studio-pane';
import { type BuilderOptions, BuilderPane } from '../builder/builder-pane';
import { GeneratorPane } from '../builder/generator/generator-pane';
import { checkConfig } from '../config/config-check';
import type { DocPublisher, LorePublisher } from '../config/publish-client';
import { type ButtonStatus, MENU_BUTTONS, type MenuButton, STATE_LABEL } from '../data/presentation/menu-buttons';
import { gameConfirm } from '../interface/game-dialog';
import { infoButton } from '../interface/info-button';
import { checkLore, cleanLore, type LoreDoc } from '../lore/lore-doc';
import { LORE_MAX_CHARS, type LoreChange, type LoreStore } from '../lore/lore-store';
import { ConfigManager, type ConfigManagerOptions } from './config-manager';
import {
  buildSearchIndex,
  SEARCH_KINDS,
  type SearchEntry,
  type SearchInputs,
  type SearchKind,
  searchEntries,
} from './dashboard-search';
import { FIGHTER_HELP, WORKSPACE_HELP } from './help-text';
import { PublishGate, TokenBox } from './publish-gate';
import {
  type AdminTab,
  type DocFacts,
  type DocKey,
  dashboardRows,
  defaultTab,
  guardMessage,
  WORKSPACES,
  type WorkspaceId,
} from './workspaces';

/**
 * The Admin Console (owner request 30/11/2026): a compact tabbed panel over the admin tools. Fighter Configuration opens the existing
 * per-fighter settings; Lore Management edits the game's text; Preset Management saves temporary configurations (statistics, abilities and
 * lore together); Publish Lore reviews the temporary lore and publishes it to GitHub; Version History loads earlier published lore.
 * Shown only to the administrator (a screen choice, TD-065: the real authority is the publish service).
 */
export interface LoreCatalogueEntry {
  readonly key: string;
  readonly label: string;
  readonly category: 'Fighters' | 'Abilities' | 'Game modes' | 'Lines' | 'World';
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
  /** The console opened or closed (the page keeps the menu music going, softly, while it is open: owner, 06/12/2026). */
  onOpenChange?(open: boolean): void;
  /** The ✕ closed the console: the page shows the main menu again instead of leaving an empty screen (owner, 05/12/2026). */
  onDismiss?(): void;
  /** Everything the Dashboard search can find (fighters with their kits, modes, arenas, settings). */
  searchInputs?(): SearchInputs;
  /** Every playable fighter's clash strength, strongest first, worked out by the game's own formula (the Clash Ranking pane; owner, 08/12/2026). */
  clashRanking?(): readonly ClashRow[];
  /** The Game Config tab (Local Save and Public Save of fighter stats, abilities, damage, cooldowns and game settings). */
  /** Menu button customisation: what each button has changed, and a way to edit it on the real menu. */
  readonly buttons?: {
    status(b: MenuButton): ButtonStatus;
    editOnMenu(id: string): void;
  };
  readonly config?: Omit<ConfigManagerOptions, 'say' | 'rerender' | 'token'>;
  /** Publishes the lore to GitHub through the Worker (owner 03/12/2026: no manual downloads). Without a server address the lore file can only be downloaded. */
  readonly lorePublisher: LorePublisher;
  /** The Stickman Builder pane (single-player custom fighters, TD-238). */
  readonly builder?: Omit<BuilderOptions, 'say' | 'rerender'>;
  /** Publishes the drafted pictures and sounds to GitHub through the Worker (B7). */
  readonly assetPublisher?: AssetPublisher;
}

const CREATOR_PANE_KEY = 'stickman-arena.admin-creator-pane';

/** Where the console reopens after a test fight started from the Builder, the Ability Studio or the Generator: the pane that started it. */
export function creatorReturnTarget(): { ws: WorkspaceId; tab: AdminTab } {
  let last: string | null = null;
  try {
    last = sessionStorage.getItem(CREATOR_PANE_KEY);
  } catch {
    /* storage may be blocked: the Builder is the default */
  }
  return last === 'studio'
    ? { ws: 'abilities', tab: 'studio' }
    : last === 'generator'
      ? { ws: 'fighters', tab: 'generator' }
      : { ws: 'fighters', tab: 'builder' };
}

export interface ClashRow {
  readonly id: string;
  readonly name: string;
  readonly weightKg: number;
  readonly style: string;
  readonly factor: number;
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

export class AdminConsole {
  readonly root: HTMLDivElement;
  /** The workspace on show (Dashboard first) and, inside it, the pane. */
  private ws: WorkspaceId = 'dashboard';
  private query = '';
  private kind: SearchKind | 'all' = 'all';
  private searchLimit = 12;
  private searchIndex: SearchEntry[] | null = null;
  private tab: AdminTab = 'lore';
  /** Lore entries whose text was typed but not saved: the one thing a redraw throws away (plan 2.4). */
  private readonly dirtyEntries = new Set<string>();
  /** The Dashboard's remote facts: set up or not, and the latest public save per document (only after "Check live"). */
  private serverReady: boolean | null = null;
  private live = new Map<DocKey, string>();
  private category: LoreCatalogueEntry['category'] = 'Fighters';
  private loreSearch = '';
  private readonly body: HTMLDivElement;
  private readonly main: HTMLDivElement;
  private readonly head: HTMLDivElement;
  private readonly sub: HTMLDivElement;
  private readonly note: HTMLDivElement;
  private readonly tabs: HTMLElement;
  private open_ = false;
  /** The admin token, typed once for every Public Save button (memory only). */
  private readonly token = new TokenBox();
  private readonly loreGate: PublishGate<LoreDoc>;
  private readonly assetGate: PublishGate<AssetManifest> | null;
  private builderView: BuilderPane | null = null;
  private studioView: AbilityStudioPane | null = null;
  private generatorView: GeneratorPane | null = null;
  private versions: { ref: string; date: string; label: string }[] | null = null;

  constructor(
    parent: HTMLElement,
    private readonly o: AdminConsoleOptions,
  ) {
    this.root = el('div', 'admin-console');
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', 'Admin Console');
    const head = el('div', 'ac-head');
    const menu = btn('☰ Sections', () => this.root.classList.toggle('ac-collapsed'), 'ac-btn ac-menu-toggle');
    menu.setAttribute('aria-label', 'Collapse or expand the section list');
    head.append(
      menu,
      el('strong', 'ac-brand', 'ADMIN CONSOLE'),
      el('span', 'ac-headspace'),
      btn('✕', () => this.requestClose(), 'ac-close'),
    );
    this.tabs = el('nav', 'ac-tabs ac-side');
    this.tabs.setAttribute('aria-label', 'Admin sections');
    this.main = el('div', 'ac-main');
    this.head = el('div', 'ac-wshead');
    this.sub = el('div', 'ac-bar ac-subbar');
    this.body = el('div', 'ac-body');
    this.main.append(this.head, this.sub, this.body);
    const shell = el('div', 'ac-shell');
    shell.append(this.tabs, this.main);
    this.note = el('div', 'ac-note');
    this.note.setAttribute('role', 'status');
    this.root.append(head, shell, this.note);
    this.root.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.open_) this.requestClose();
    });
    parent.appendChild(this.root);
    this.loreGate = new PublishGate<LoreDoc>({
      publisher: this.o.lorePublisher,
      token: this.token,
      what: 'lore',
      say: (t) => this.say(t),
      rerender: () => this.render(),
      hasChanges: () => this.changes().length > 0,
      stateKey: () => JSON.stringify(this.o.lore.tempEntries()),
      build: (current) => this.buildLore(current),
      label: (count) => `${count} lore text${count === 1 ? '' : 's'}`,
      onPublished: (next) => {
        this.o.lore.markPublished(next.entries);
        this.o.onChange();
      },
      fallback: () => [],
    });
    const assets = this.o.assetPublisher;
    this.assetGate = assets
      ? new PublishGate<AssetManifest>({
          publisher: assets,
          token: this.token,
          what: 'pictures and sounds',
          say: (t) => this.say(t),
          rerender: () => this.render(),
          hasChanges: () => this.hasAssetDrafts(),
          stateKey: () => this.assetStateKey(),
          build: (current) => this.buildAssets(assets, current),
          label: (count) => `${count} picture or sound change${count === 1 ? '' : 's'}`,
          onPublished: () => this.o.onChange(),
          fallback: () => [el('p', 'ac-line ac-small', 'Public Save is not set up on this build.')],
        })
      : null;
  }

  get isOpen(): boolean {
    return this.open_;
  }

  /** Open the console; `ws` picks the workspace (the Dashboard by default, the Fighters one when fighter settings return here). */
  open(ws: WorkspaceId = 'dashboard', tab?: AdminTab): void {
    this.open_ = true;
    this.root.hidden = false;
    this.showWorkspace(ws, tab);
    this.o.onOpenChange?.(true);
  }

  close(): void {
    const was = this.open_;
    this.open_ = false;
    this.root.hidden = true;
    if (was) this.o.onOpenChange?.(false);
  }

  private say(text: string): void {
    this.note.textContent = text;
  }

  /** Ask before leaving when typed text would be lost; true when the move may go ahead. */
  private async mayLeave(): Promise<boolean> {
    const msg = guardMessage([{ what: 'lore text', dirty: this.dirtyEntries.size > 0 }]);
    return (
      msg === null || (await gameConfirm(msg, { title: 'Unsaved changes', confirmLabel: 'Discard', danger: true }))
    );
  }

  /**
   * Leaving the console (close, or off to the fighter settings) also loses typed game settings that were never Local Saved. Moving between workspaces and
   * pages keeps them (the manager holds them), so only this asks.
   */
  private async mayExit(): Promise<boolean> {
    if (!(await this.mayLeave())) return false;
    const n = this.manager?.unsavedEdits ?? 0;
    const msg = guardMessage([
      { what: `game setting${n === 1 ? '' : 's'} (${n} typed, not Local Saved)`, dirty: n > 0 },
    ]);
    if (msg !== null && !(await gameConfirm(msg, { title: 'Unsaved changes', confirmLabel: 'Discard', danger: true })))
      return false;
    this.manager?.discardEdits();
    return true;
  }

  private requestClose(): void {
    void this.mayExit().then((ok) => {
      if (!ok) return;
      this.close();
      this.o.onDismiss?.();
    });
  }

  private showWorkspace(ws: WorkspaceId, tab?: AdminTab): void {
    this.ws = ws;
    this.tab = tab ?? defaultTab(ws) ?? this.tab;
    this.say('');
    this.render();
  }

  private go(ws: WorkspaceId, tab?: AdminTab): void {
    void this.mayLeave().then((ok) => {
      if (ok) this.showWorkspace(ws, tab);
    });
  }

  private render(): void {
    this.dirtyEntries.clear(); // a redraw rebuilds every text box from what is saved
    this.renderSide();
    const space = WORKSPACES.find((w) => w.id === this.ws);
    this.head.replaceChildren();
    if (space) {
      this.head.append(el('h2', 'ac-wstitle', space.label), infoButton(WORKSPACE_HELP[space.id] ?? '', space.label));
      // The sidebar is the way between workspaces; this button is the quick way back to the Dashboard.
      if (this.ws !== 'dashboard')
        this.head.append(
          el('span', 'ac-headspace'),
          btn('‹ Dashboard', () => this.go('dashboard'), 'ac-btn ac-back'),
        );
    }
    // A workspace with several panes shows a strip to move between them.
    this.sub.replaceChildren();
    this.sub.hidden = !(space && space.tabs.length > 1);
    if (space && space.tabs.length > 1)
      for (const [id, label] of space.tabs)
        this.sub.append(btn(label, () => this.go(this.ws, id), `ac-chip ac-sub${id === this.tab ? ' on' : ''}`));
    this.body.replaceChildren();
    this.body.scrollTop = 0;
    if (this.ws === 'dashboard') {
      this.dashboard();
      return;
    }
    if (this.tab === 'fighters') this.fighters();
    else if (this.tab === 'abilityhub' || this.tab === 'stathub' || this.tab === 'aihub') this.hub(this.tab);
    else if (this.tab === 'clash') this.clashPane();
    else if (this.tab === 'builder' || this.tab === 'studio' || this.tab === 'generator') this.builderPane(this.tab);
    else if (this.tab === 'config' || this.tab === 'modes' || this.tab === 'tournament') this.configPane(this.tab);
    else if (this.tab === 'buttons') this.buttonsPane();
    else if (this.tab === 'lore') this.lorePane();
    else if (this.tab === 'images') this.imagesPane();
    else if (this.tab === 'audio') this.audioPane();
    else if (this.tab === 'assetsave') this.assetSavePane();
    else if (this.tab === 'presets') this.presetsPane();
    else if (this.tab === 'permanent') this.permanentPane();
    else this.historyPane();
  }

  /** The sidebar: sections with their workspaces; the open one is marked and the rest are one click away. */
  private renderSide(): void {
    const items: HTMLElement[] = [];
    let section = '';
    for (const w of WORKSPACES) {
      if (w.section !== section) {
        section = w.section;
        items.push(el('span', 'ac-side-head', section));
      }
      const b = btn(w.label, () => this.go(w.id), `ac-tab ac-ws${w.id === this.ws ? ' on' : ''}`);
      b.dataset.icon = w.icon;
      if (w.id === this.ws) b.setAttribute('aria-current', 'page');
      items.push(b);
    }
    this.tabs.replaceChildren(...items);
  }

  // ---- Dashboard: where every document stands, and the way into each workspace

  private docFacts(): DocFacts[] {
    const facts: DocFacts[] = [];
    const store = this.o.config?.store;
    if (store)
      facts.push({
        doc: 'config',
        label: 'Game Config',
        unpublished: store.localChanges().length,
        problems: checkConfig(store.effective()),
        workspace: 'config',
      });
    const lore = this.o.lore;
    facts.push({
      doc: 'lore',
      label: 'Lore',
      unpublished: this.changes().length,
      problems: checkLore(cleanLore({ entries: { ...lore.publishedEntries(), ...lore.tempEntries() } })),
      workspace: 'lore',
    });
    return facts;
  }

  private publisherOf(doc: DocKey): DocPublisher<unknown> | null {
    return doc === 'lore' ? this.o.lorePublisher : (this.o.config?.publisher ?? null);
  }

  /** The Dashboard search: a box, category chips and a short list of hits, so nothing needs scrolling for (owner, 13/12/2026). */
  private searchBox(): HTMLElement | null {
    const inputs = this.o.searchInputs?.();
    if (!inputs) return null;
    this.searchIndex ??= buildSearchIndex(inputs);
    const entries = this.searchIndex;
    const box = el('div', 'ac-search');
    const input = el('input', 'ac-input ac-search-input');
    input.type = 'search';
    input.placeholder = 'Search characters, abilities, modes, arenas, settings…';
    input.value = this.query;
    input.setAttribute('aria-label', 'Search the admin');
    const chips = el('div', 'ac-bar ac-search-kinds');
    const results = el('div', 'ac-search-results');
    const draw = (): void => {
      for (const c of chips.children) c.classList.toggle('ac-kind-on', (c as HTMLElement).dataset.kind === this.kind);
      results.replaceChildren();
      const hits = searchEntries(entries, this.query, this.kind);
      if (this.query.trim() === '' && this.kind === 'all') {
        results.append(el('p', 'ac-line ac-small', 'Type a name or pick a category to see what can be configured.'));
        return;
      }
      if (hits.length === 0) results.append(el('p', 'ac-line ac-small', 'Nothing matches.'));
      for (const h of hits.slice(0, this.searchLimit)) {
        const row = el('div', 'ac-row ac-item ac-hit');
        row.dataset.kind = h.kind;
        const text = el('span', 'ac-grow');
        text.append(el('strong', '', h.title), el('div', 'ac-small', h.subtitle));
        row.append(
          text,
          btn(h.fighter ? 'Open fighter settings' : 'Open', () => this.openHit(h), 'ac-btn ac-hit-open'),
        );
        results.append(row);
      }
      if (hits.length > this.searchLimit)
        results.append(
          btn(`Show more (${hits.length - this.searchLimit})`, () => {
            this.searchLimit += 12;
            draw();
          }),
        );
    };
    const kinds: readonly (readonly [SearchKind | 'all', string])[] = [['all', 'All'], ...SEARCH_KINDS];
    for (const [k, label] of kinds) {
      const b = btn(
        label,
        () => {
          this.kind = k;
          this.searchLimit = 12;
          draw();
        },
        'ac-btn ac-kind',
      );
      b.dataset.kind = k;
      chips.append(b);
    }
    input.addEventListener('input', () => {
      this.query = input.value;
      this.searchLimit = 12;
      draw();
    });
    box.append(input, chips, results);
    draw();
    return box;
  }

  private openHit(h: SearchEntry): void {
    if (h.fighter) {
      this.say(
        `Opening fighter settings: pick ${h.title.replace(/ stats$/, '')}${h.fighterTab ? `, then the ${h.fighterTab} tab` : ''}.`,
      );
      this.openFighterSettings();
      return;
    }
    this.go(h.workspace, h.tab);
  }

  private dashboard(): void {
    const search = this.searchBox();
    if (search) this.body.append(search);
    const status = el('p', 'ac-line ac-small');
    const serverText = (): string =>
      this.serverReady === null
        ? 'Checking whether Public Save is set up…'
        : this.serverReady
          ? 'Public Save is set up on the server.'
          : 'Public Save is not set up on this build, so nothing can be published from here.';
    status.textContent = serverText();
    this.body.append(
      el(
        'p',
        'ac-line',
        'Where each document stands. Local changes stay on this device until they are published to GitHub.',
      ),
      status,
    );
    if (this.serverReady === null) {
      const probe = this.o.lorePublisher.available ? this.o.lorePublisher.configured() : Promise.resolve(false);
      void probe.then((ok) => {
        this.serverReady = ok;
        if (this.open_ && this.ws === 'dashboard') status.textContent = serverText();
      });
    }
    const list = el('div', 'ac-dash');
    for (const row of dashboardRows(this.docFacts())) {
      const r = el('div', `ac-row ac-item ac-dash-row ac-${row.status}`);
      r.dataset.doc = row.doc;
      const text = el('span', 'ac-grow');
      text.append(el('strong', '', row.label), el('div', 'ac-small', row.summary));
      const live = this.live.get(row.doc);
      if (live) text.append(el('div', 'ac-small ac-live', live));
      r.append(
        text,
        btn(row.doc === 'lore' ? 'Edit lore' : 'Edit config', () => this.go(row.workspace)),
      );
      list.append(r);
    }
    this.body.append(list);
    const shortcuts = el('div', 'ac-bar');
    shortcuts.append(
      btn('Edit fighters', () => this.go('fighters')),
      btn('Game Configuration', () => this.go('config')),
      btn('Publish lore', () => this.go('tools', 'permanent')),
      btn('Version history', () => this.go('tools', 'history')),
    );
    this.body.append(shortcuts, this.workspaceCards());
    // "Check live" asks GitHub through the server, so it needs the admin token; it never runs by itself.
    if (this.token.value && this.serverReady !== false)
      this.body.append(btn('Check live versions', () => void this.checkLive(), 'ac-btn ac-primary'));
    else if (this.serverReady !== false)
      this.body.append(
        el(
          'p',
          'ac-line ac-small',
          'To see the latest public save of each document, type the admin token in a Public Save tab first.',
        ),
      );
    this.body.append(
      el(
        'p',
        'ac-line ac-small',
        'The published date comes from GitHub history; it is not stored in the published files.',
      ),
    );
  }

  private async checkLive(): Promise<void> {
    this.say('Asking GitHub for the latest public saves…');
    const next = new Map<DocKey, string>();
    for (const doc of ['config', 'lore'] as const) {
      const pub = this.publisherOf(doc);
      if (!pub) continue;
      const r = await pub.history(this.token.value);
      if (!r.ok) {
        this.say(r.error);
        return;
      }
      const latest = r.value[0];
      next.set(
        doc,
        latest
          ? `Latest public save: ${latest.label}${latest.date ? ` · ${new Date(latest.date).toLocaleString('en-GB')}` : ''}`
          : 'Nothing has been published yet.',
      );
    }
    this.live = next;
    this.say('');
    this.render();
  }

  /** Menu Buttons: every customisable button, what has been changed on it and where that change lives (this device only, or published). */
  private buttonsPane(): void {
    const b = this.o.buttons;
    this.body.append(
      el(
        'p',
        'ac-line',
        'Every game mode button, none left out. Edit one on the real menu: drag its title and description, change the words, sizes and picture, and see the result before saving. Local Save keeps it on this device (it survives a refresh); publishing it is done from Game Configuration (placement), Lore and Content (words) and Assets (pictures).',
      ),
    );
    if (!b) {
      this.body.append(el('p', 'ac-line', 'Button editing is not available on this build.'));
      return;
    }
    const list = el('div', 'ac-list');
    for (const m of MENU_BUTTONS) {
      const s = b.status(m);
      const row = el('div', 'ac-item');
      row.dataset.button = m.id;
      row.append(el('strong', '', `${m.title} · ${m.screen}`));
      for (const [label, st] of [
        ['Words', s.words],
        ['Placement', s.layout],
        ['Picture', s.picture],
      ] as const) {
        const chip = el('span', `ac-chip ac-state-${st}`, `${label}: ${STATE_LABEL[st]}`);
        row.append(chip);
      }
      row.append(btn('Edit on the menu', () => b.editOnMenu(m.id)));
      list.append(row);
    }
    this.body.append(list);
  }

  private manager: ConfigManager | null = null;

  private configPane(tab: 'config' | 'modes' | 'tournament'): void {
    const cfg = this.o.config;
    if (!cfg) {
      this.body.append(el('p', 'ac-line', 'The configuration manager is not available on this build.'));
      return;
    }
    this.manager ??= new ConfigManager({
      ...cfg,
      token: this.token,
      say: (t) => this.say(t),
      rerender: () => this.render(),
    });
    if (tab === 'modes')
      this.manager.render(this.body, {
        title: 'Game Modes',
        only: (s) => s.id.startsWith('modes.') || s.id.startsWith('zombies.'),
      });
    else if (tab === 'tournament')
      this.manager.render(this.body, { title: 'Tournament Settings', only: (s) => s.id.startsWith('tournament.') });
    else this.manager.render(this.body);
  }

  private openFighterSettings(): void {
    void this.mayExit().then((ok) => {
      if (!ok) return;
      this.close();
      this.o.openFighterConfig();
    });
  }

  /** Fighter Configuration: one fighter at a time, in the fighter list. */
  private fighters(): void {
    this.body.append(
      el(
        'p',
        'ac-line',
        'Pick a fighter and edit only that fighter. Everything on these tabs changes the one fighter you chose, never the whole game.',
      ),
      this.tabCards([
        ['Appearance', FIGHTER_HELP.appearance],
        ['Stats', FIGHTER_HELP.stats],
        ['Move Config', FIGHTER_HELP.moves],
        ['Other', FIGHTER_HELP.other],
      ]),
      btn('Open fighter settings', () => this.openFighterSettings(), 'ac-btn ac-primary'),
    );
  }

  /** Abilities, stats and AI are tabs of the one per-fighter settings screen; each of these panes says what is there and opens it. */
  private hub(kind: 'abilityhub' | 'stathub' | 'aihub'): void {
    const text =
      kind === 'abilityhub'
        ? 'Each fighter’s abilities (damage, cooldown, range, how long effects last, how they aim) are on that fighter’s Move Config tab. Open the fighter settings, pick a fighter, then choose Move Config.'
        : kind === 'stathub'
          ? 'Each fighter’s health, speed, power and other numbers are on that fighter’s Stats tab. Open the fighter settings, pick a fighter, then choose Stats. Compare fighters on the Clash Ranking tab here.'
          : 'How the computer plays a fighter is set on that fighter’s Other tab. Open the fighter settings, pick a fighter, then choose Other.';
    const tab = kind === 'abilityhub' ? 'Move Config' : kind === 'stathub' ? 'Stats' : 'Other';
    this.body.append(
      el('p', 'ac-line', text),
      this.tabCards([
        [
          tab,
          kind === 'abilityhub' ? FIGHTER_HELP.moves : kind === 'stathub' ? FIGHTER_HELP.stats : FIGHTER_HELP.other,
        ],
      ]),
      btn('Open fighter settings', () => this.openFighterSettings(), 'ac-btn ac-primary'),
    );
  }

  /** Small cards for the tabs of the fighter settings screen, each with an info button, and a badge saying they change one fighter only. */
  private tabCards(cards: readonly (readonly [string, string])[]): HTMLElement {
    const box = el('div', 'ac-cards');
    for (const [name, help] of cards) {
      const c = el('div', 'ac-card');
      c.append(
        el('strong', '', name),
        infoButton(help, name),
        el('span', 'ac-badge ac-scope ac-one', 'This fighter only'),
      );
      box.append(c);
    }
    return box;
  }

  // ---- Images: game-mode buttons and the menu background (owner, 09/12/2026)

  /** Slot and version whose delete box is open, and the preview pictures already made for the history. */
  private deleting: { slot: string; id: string } | null = null;
  private readonly thumbs = new Map<string, string>();
  private imageNote = '';

  private imagesPane(): void {
    const store = images();
    this.body.append(
      el(
        'p',
        'ac-line',
        `Replace the picture on a game-mode button or on the menu background. Every upload is kept in the history so any earlier picture can be brought back. PNG, JPEG or WebP, up to ${(IMAGE_LIMITS.maxBytes / 1_048_576).toFixed(0)} MB. Pictures are kept in this browser and show at once on this device; the built-in art is never touched.`,
      ),
    );
    if (this.imageNote) this.body.append(el('p', 'ac-line ac-image-note', this.imageNote));
    const list = el('div', 'ac-scroll ac-images');
    let group = '';
    for (const slot of IMAGE_SLOTS) {
      if (slot.group !== group) {
        group = slot.group;
        list.append(el('strong', 'ac-line ac-image-group', group));
      }
      const state = store.slot(slot.id);
      const card = el('div', 'ac-item ac-image');
      card.dataset.slot = slot.id;
      const head = el('div', 'ac-row');
      const shown = store.url(slot.id) ?? builtInImage(slot.id);
      const preview = el('span', 'ac-image-preview');
      if (shown) preview.style.backgroundImage = `url("${shown}")`;
      head.append(
        preview,
        el('strong', 'ac-image-name', slot.label),
        el('span', 'ac-small', state.active ? 'Custom picture on show' : 'Built-in picture on show'),
      );
      const file = el('input');
      file.type = 'file';
      file.accept = IMAGE_LIMITS.types.join(',');
      file.hidden = true;
      file.className = 'ac-image-file';
      file.addEventListener('change', () => {
        const f = file.files?.[0];
        if (f) void this.imageDo(() => store.upload(slot.id, f).then(() => `Uploaded ${f.name} for ${slot.label}.`));
      });
      const actions = el('div', 'ac-row');
      actions.append(
        file,
        btn(
          state.history.length ? 'Upload a new picture' : 'Upload a picture',
          () => file.click(),
          'ac-btn ac-image-upload',
        ),
      );
      if (state.active)
        actions.append(
          btn(
            'Use built-in',
            () =>
              void this.imageDo(() =>
                store.useDefault(slot.id).then(() => `${slot.label} shows the built-in picture.`),
              ),
            'ac-btn ac-image-default',
          ),
        );
      card.append(head, actions);
      // The history, newest first: bring any back, or delete it for good (the word DELETE must be typed).
      if (state.history.length) {
        const hist = el('div', 'ac-image-history');
        for (const v of state.history) {
          const row = el('div', 'ac-row ac-image-version');
          row.dataset.version = v.id;
          const thumb = el('span', 'ac-image-thumb');
          const key = `${slot.id}|${v.id}`;
          const cached = this.thumbs.get(key);
          if (cached) thumb.style.backgroundImage = `url("${cached}")`;
          else
            void store.previewUrl(slot.id, v.id).then((u) => {
              if (!u) return;
              this.thumbs.set(key, u);
              thumb.style.backgroundImage = `url("${u}")`;
            });
          const d = new Date(v.at);
          const two = (n: number) => String(n).padStart(2, '0');
          row.append(
            thumb,
            el(
              'span',
              'ac-small ac-image-meta',
              `${v.name} · ${(v.size / 1024).toFixed(0)} KB · ${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()} ${two(d.getHours())}:${two(d.getMinutes())}`,
            ),
          );
          if (state.active === v.id) row.append(el('span', 'ac-chip on ac-image-onshow', 'On show'));
          else
            row.append(
              btn(
                'Restore',
                () =>
                  void this.imageDo(() =>
                    store.restore(slot.id, v.id).then(() => `Restored ${v.name} for ${slot.label}.`),
                  ),
                'ac-btn ac-image-restore',
              ),
            );
          row.append(btn('Delete', () => this.openDelete(slot.id, v.id), 'ac-btn ac-image-delete'));
          hist.append(row);
          if (this.deleting?.slot === slot.id && this.deleting.id === v.id)
            hist.append(this.deleteBox(slot.id, v.id, v.name, slot.label));
        }
        card.append(hist);
      }
      list.append(card);
    }
    this.body.append(list);
  }

  // ---- Audio: replace the game's sounds (B7, 09/12/2026)

  private preview: SoundBoard | null = null;
  private audioNote = '';
  /** The sound groups left open, so a redraw after an upload keeps them open. */
  private readonly openSoundGroups = new Set<string>();

  private audioPane(): void {
    const store = customSounds();
    this.body.append(
      el(
        'p',
        'ac-line',
        `Replace any sound the game plays with your own file (OGG, MP3, WAV, M4A or WebM, up to ${(SOUND_LIMITS.maxBytes / 1_048_576).toFixed(0)} MB). A replacement takes the place of the built-in sound, never plays on top of it, and Reset brings the built-in one back. A sound shared by several abilities is one slot. Files are kept in this browser until assets can be published.`,
      ),
    );
    if (this.audioNote) this.body.append(el('p', 'ac-line ac-audio-note', this.audioNote));
    const preview = (id: string, custom: boolean): void => {
      this.preview ??= new SoundBoard();
      this.preview.unlock();
      const board = this.preview;
      void board.warmCustom().then(() => board.play(id, 1, custom));
    };
    const list = el('div', 'ac-scroll ac-sounds');
    for (const group of soundCatalogue()) {
      if (group.rows.length === 0) continue;
      const details = el('details', 'ac-sound-group');
      details.open = this.openSoundGroups.has(group.title);
      details.addEventListener('toggle', () => {
        if (details.open) this.openSoundGroups.add(group.title);
        else this.openSoundGroups.delete(group.title);
      });
      details.append(el('summary', 'ac-line', `${group.title} (${group.rows.length})`));
      for (const row of group.rows) {
        const custom = store.entry(row.id);
        const card = el('div', 'ac-item ac-sound');
        card.dataset.sound = row.id;
        const head = el('div', 'ac-row');
        head.append(
          el('strong', 'ac-sound-id', row.id),
          el('span', 'ac-small', custom ? `Custom: ${custom.name}` : 'Built-in sound'),
        );
        if (row.uses.length) card.append(el('span', 'ac-small ac-sound-uses', row.uses.join(' · ')));
        const actions = el('div', 'ac-row');
        const file = el('input');
        file.type = 'file';
        file.accept = SOUND_LIMITS.types.join(',');
        file.hidden = true;
        file.className = 'ac-sound-file';
        file.addEventListener('change', () => {
          const f = file.files?.[0];
          if (f) void this.soundDo(() => store.upload(row.id, f).then(() => `Uploaded ${f.name} for ${row.id}.`));
        });
        actions.append(
          file,
          btn('Play', () => preview(row.id, true), 'ac-btn ac-sound-play'),
          btn(custom ? 'Replace' : 'Upload', () => file.click(), 'ac-btn ac-sound-upload'),
        );
        if (custom) {
          const vol = el('input', 'ac-sound-volume');
          vol.type = 'range';
          vol.min = '0';
          vol.max = String(SOUND_LIMITS.maxVolume);
          vol.step = '0.05';
          vol.value = String(custom.volume);
          vol.setAttribute('aria-label', `Volume of ${row.id}`);
          vol.addEventListener('change', () => store.setVolume(row.id, Number(vol.value)));
          actions.append(
            btn('Play built-in', () => preview(row.id, false), 'ac-btn ac-sound-default'),
            vol,
            btn(
              'Reset',
              () => void this.soundDo(() => store.reset(row.id).then(() => `${row.id} is the built-in sound again.`)),
              'ac-btn ac-sound-reset',
            ),
          );
        }
        card.prepend(head);
        card.append(actions);
        details.append(card);
      }
      list.append(details);
    }
    this.body.append(list);
  }

  private async soundDo(run: () => Promise<string>): Promise<void> {
    try {
      this.audioNote = await run();
    } catch (e) {
      this.audioNote = e instanceof Error ? e.message : 'That did not work.';
    }
    this.render();
  }

  private openDelete(slot: string, id: string): void {
    this.deleting = { slot, id };
    this.render();
  }

  /** The safeguard: the picture goes only when the word DELETE has been typed. */
  private deleteBox(slot: string, id: string, name: string, label: string): HTMLElement {
    const box = el('div', 'ac-row ac-image-confirm');
    const say = el('span', 'ac-small', `Delete ${name} for good? Type ${DELETE_WORD} to confirm.`);
    const input = el('input', 'ac-image-confirm-input');
    input.type = 'text';
    input.autocomplete = 'off';
    input.placeholder = DELETE_WORD;
    const go = btn(
      'Delete for good',
      () =>
        void this.imageDo(() =>
          images()
            .remove(slot, id, input.value)
            .then(() => `Deleted ${name} from ${label}.`),
        ),
      'ac-btn ac-image-confirm-go',
    );
    go.disabled = true;
    input.addEventListener('input', () => {
      go.disabled = input.value !== DELETE_WORD;
    });
    box.append(
      say,
      input,
      go,
      btn(
        'Cancel',
        () => {
          this.deleting = null;
          this.render();
        },
        'ac-btn ac-image-confirm-cancel',
      ),
    );
    return box;
  }

  private async imageDo(run: () => Promise<string>): Promise<void> {
    try {
      this.imageNote = await run();
    } catch (e) {
      this.imageNote = e instanceof Error ? e.message : 'That did not work.';
    }
    this.deleting = null;
    this.render();
  }

  // ---- Lore Management: only the selected category, collapsible groups, compact editors

  private lorePane(): void {
    const bar = el('div', 'ac-bar');
    for (const c of ['Fighters', 'Abilities', 'Game modes', 'Lines', 'World'] as const)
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
    // Search (plan Phase 6): filters the shown category by name, group or current text.
    const search = el('input', 'ac-input');
    search.type = 'search';
    search.placeholder = 'Search this category';
    search.setAttribute('aria-label', 'Search lore');
    search.dataset.lore = 'search';
    search.value = this.loreSearch;
    search.addEventListener('input', () => {
      this.loreSearch = search.value;
      this.render();
      const again = this.body.querySelector<HTMLInputElement>('[data-lore="search"]');
      again?.focus();
      again?.setSelectionRange(again.value.length, again.value.length);
    });
    this.body.append(search);
    const needle = this.loreSearch.trim().toLowerCase();
    const groups = new Map<string, LoreCatalogueEntry[]>();
    for (const e of this.o
      .catalogue()
      .filter(
        (x) =>
          x.category === this.category &&
          (!needle || `${x.label} ${x.group} ${this.o.lore.text(x.key, x.fallback)}`.toLowerCase().includes(needle)),
      )) {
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
    const saved = ta.value;
    ta.addEventListener('input', () => {
      if (ta.value === saved) this.dirtyEntries.delete(e.key);
      else this.dirtyEntries.add(e.key);
    });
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
          this.say('That text cannot be saved (the entry is invalid).');
          return;
        }
        this.o.onChange();
        this.say(`Saved temporarily: ${e.label}. Publish it from Publish Lore to keep it.`);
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

  /** Who wins a Punch Clash most easily, from the game's own formula (strength x weight x martial art); change a fighter's numbers in its Stats tab. */
  /** The Dashboard's map of the console: one card per workspace saying what is in it, with a button to open it. */
  private workspaceCards(): HTMLElement {
    const box = el('div', 'ac-cards ac-map');
    for (const w of WORKSPACES) {
      if (w.id === 'dashboard') continue;
      const c = el('div', 'ac-card ac-map-card');
      c.dataset.workspace = w.id;
      c.append(
        el('strong', 'ac-map-title', w.label),
        el('p', 'ac-small ac-map-text', WORKSPACE_HELP[w.id] ?? ''),
        btn('Open', () => this.go(w.id), 'ac-btn ac-map-open'),
      );
      box.append(c);
    }
    return box;
  }

  private builderPane(which: 'builder' | 'studio' | 'generator'): void {
    const b = this.o.builder;
    if (!b) {
      this.body.append(el('p', 'ac-line', 'The Stickman Builder is not available on this build.'));
      return;
    }
    const opts = { ...b, say: (t: string) => this.say(t), rerender: () => this.render() };
    this.builderView ??= new BuilderPane(opts);
    this.studioView ??= new AbilityStudioPane(opts);
    this.generatorView ??= new GeneratorPane(opts);
    try {
      sessionStorage.setItem(CREATOR_PANE_KEY, which);
    } catch {
      /* storage may be blocked: the Builder is the default return */
    }
    // One pane at a time (they used to be stacked into one very long page).
    const view = which === 'builder' ? this.builderView : which === 'studio' ? this.studioView : this.generatorView;
    this.body.append(...view.render());
  }

  private clashPane(): void {
    const rows = this.o.clashRanking?.() ?? [];
    this.body.append(
      el(
        'p',
        'ac-line',
        'How easily each fighter wins a Punch Clash, strongest first. It is worked out by the game itself from the fighter’s clash strength, weight and martial art: nothing here is typed in. 1.00 is an average clash. Change a fighter’s Clash strength or parry bonus in Fighters › Stats; the clash is still decided by who mashes faster, so this only shifts the odds.',
      ),
    );
    const top = rows[0]?.factor ?? 1;
    const list = el('div', 'ac-scroll ac-clash');
    rows.forEach((r, i) => {
      const row = el('div', 'ac-item ac-clash-row');
      const bar = el('span', 'ac-clash-bar');
      bar.style.width = `${Math.max(4, Math.round((r.factor / top) * 100))}%`;
      row.append(
        el('strong', 'ac-clash-name', `${i + 1}. ${r.name}`),
        el('span', 'ac-small', `${r.weightKg} kg · ${r.style}`),
        el('span', 'ac-clash-num', r.factor.toFixed(2)),
        bar,
      );
      list.append(row);
    });
    if (!rows.length) list.append(el('p', 'ac-line', 'No fighters to rank.'));
    this.body.append(list);
  }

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

  /** The lore as it would be published: what GitHub has now, with this browser's temporary edits on top. */
  private buildLore(current: LoreDoc): {
    next: LoreDoc;
    list: HTMLElement;
    count: number;
    problems: string[];
  } {
    const temp = this.o.lore.tempEntries();
    const defaults = new Map(this.o.catalogue().map((e) => [e.key, e.fallback]));
    const next = cleanLore({ entries: { ...current.entries, ...temp } });
    const list = el('div', 'ac-scroll');
    let count = 0;
    for (const key of Object.keys(next.entries).sort()) {
      const from = current.entries[key] ?? defaults.get(key) ?? '';
      const to = next.entries[key]!;
      if (from === to) continue;
      count++;
      list.append(this.changeRow(key, from, to));
    }
    return { next, list, count, problems: [] };
  }

  private hasAssetDrafts(): boolean {
    return (
      images()
        .slotIds()
        .some((s) => images().slot(s).active !== null) || customSounds().ids().length > 0
    );
  }

  private assetStateKey(): string {
    const pics = images()
      .slotIds()
      .map((s) => `${s}=${images().slot(s).active ?? ''}`);
    const sounds = customSounds()
      .ids()
      .map((id) => `${id}=${customSounds().entry(id)?.at}:${customSounds().entry(id)?.volume}`);
    return [...pics, ...sounds].join('|');
  }

  private buildAssets(
    publisher: AssetPublisher,
    current: AssetManifest,
  ): { next: AssetManifest; list: HTMLElement; count: number; problems: string[] } {
    const { next, changes } = planAssets(current, publisher.local.manifest);
    const list = el('div', 'ac-scroll');
    for (const c of changes) {
      const row = el('div', 'ac-change');
      row.append(
        el('strong', '', `${c.kind === 'picture' ? 'Picture' : 'Sound'}: ${c.id}`),
        el('div', 'ac-to', c.what === 'new' ? 'new for every player' : 'replaces the public one'),
      );
      list.append(row);
    }
    const fresh = new Set([...Object.values(next.images), ...Object.values(next.sounds)].map((r) => r.file));
    for (const r of [...Object.values(current.images), ...Object.values(current.sounds)]) fresh.delete(r.file);
    const problems =
      fresh.size > ASSET_LIMITS.filesPerPublish
        ? [
            `At most ${ASSET_LIMITS.filesPerPublish} new files per Public Save; this has ${fresh.size}. Reset some drafts and publish in two steps.`,
          ]
        : [];
    return { next, list, count: changes.length, problems };
  }

  private assetSavePane(): void {
    this.body.append(
      el(
        'p',
        'ac-line',
        'Public Save makes the pictures and sounds you have set on this device the ones every player sees and hears. Resetting a slot here does not remove a public one: publish a different file to replace it.',
      ),
    );
    if (this.assetGate) this.body.append(...this.assetGate.render());
  }

  private changeRow(key: string, from: string, to: string): HTMLElement {
    const r = el('div', 'ac-change');
    r.append(
      el('strong', '', key),
      el('div', 'ac-from', `was: ${from.slice(0, 160)}`),
      el('div', 'ac-to', `now: ${to.slice(0, 160)}`),
    );
    return r;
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
    for (const c of changes) list.append(this.changeRow(c.key, c.from, c.to));
    this.body.append(list);
    if (this.o.lorePublisher.available) {
      this.body.append(...this.loreGate.render());
      return;
    }
    this.body.append(
      el(
        'p',
        'ac-line ac-small',
        'Public Save is not set up on this build (no server address), so lore cannot be published from here.',
      ),
    );
  }

  // ---- version history

  private historyPane(): void {
    const publisher = this.o.lorePublisher;
    if (!publisher.available) {
      this.body.append(el('p', 'ac-line', 'Version history comes from GitHub, which this build is not connected to.'));
      return;
    }
    this.body.append(
      el(
        'p',
        'ac-line',
        'Earlier published lore, from GitHub history. Loading one makes it temporary edits, so it can be reviewed and published again. Nothing is published by loading.',
      ),
    );
    const token = el('input', 'ac-input');
    token.type = 'password';
    token.autocomplete = 'off';
    token.placeholder = 'Admin token';
    token.setAttribute('aria-label', 'Admin token');
    token.value = this.token.value;
    token.addEventListener('input', () => {
      this.token.value = token.value;
    });
    const row = el('div', 'ac-row');
    row.append(token);
    this.body.append(
      row,
      btn('Load history from GitHub', () => void this.loadHistory(), 'ac-btn ac-primary'),
    );
    const list = el('div', 'ac-scroll');
    for (const v of this.versions ?? []) {
      const r = el('div', 'ac-row ac-item');
      r.append(
        el('span', 'ac-grow', `${v.label} · ${v.date ? new Date(v.date).toLocaleString('en-GB') : ''}`),
        btn('Load as temporary edits', () => void this.loadVersion(v.ref, v.label)),
      );
      list.append(r);
    }
    if (this.versions && !this.versions.length) list.append(el('p', 'ac-line', 'Nothing has been published yet.'));
    this.body.append(list);
  }

  private async loadHistory(): Promise<void> {
    if (!this.token.value) {
      this.say('Type the admin token first.');
      return;
    }
    this.say('Fetching the history from GitHub…');
    const r = await this.o.lorePublisher.history(this.token.value);
    if (!r.ok) {
      this.say(r.error);
      return;
    }
    this.versions = [...r.value];
    this.say('');
    this.render();
  }

  private async loadVersion(ref: string, label: string): Promise<void> {
    const r = await this.o.lorePublisher.version(this.token.value, ref);
    if (!r.ok) {
      this.say(r.error);
      return;
    }
    const lore = this.o.lore;
    const published = lore.publishedEntries();
    const diff: Record<string, string> = {};
    for (const [k, t] of Object.entries(r.value.entries)) if (published[k] !== t) diff[k] = t;
    lore.replaceTemp(diff);
    this.o.onChange();
    this.say(`Loaded "${label}" as temporary edits. Review them in Publish Lore; nothing is published yet.`);
  }
}
