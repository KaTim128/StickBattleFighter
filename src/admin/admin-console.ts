import { ASSET_LIMITS, type AssetManifest } from '../assets/asset-manifest';
import { type AssetPublisher, planAssets } from '../assets/asset-publisher';
import { listenForPastedPicture, type PasteHooks, pasteButton } from '../assets/image-paste';
import { builtInImage, DELETE_WORD, IMAGE_LIMITS, IMAGE_SLOTS, images } from '../assets/image-store';
import { customSounds, SOUND_LIMITS } from '../audio/custom-sounds';
import { SoundBoard } from '../audio/sound-board';
import { soundCatalogue } from '../audio/sound-catalogue';
import { AbilityStudioPane } from '../builder/ability-studio-pane';
import { type BuilderOptions, BuilderPane } from '../builder/builder-pane';
import { GeneratorPane } from '../builder/generator/generator-pane';
import { checkConfig } from '../config/config-check';
import type { DocPublisher, LorePublisher, Reply, SiteState, SiteSwitch } from '../config/publish-client';
import { PUBLIC_RESET_ID, SETTINGS } from '../config/settings-registry';
import { type ButtonStatus, MENU_BUTTONS, type MenuButton, STATE_LABEL } from '../data/presentation/menu-buttons';
import {
  type ConfigLink,
  type FighterConfigHost,
  type FighterView,
  type PanelFocus,
  renderConfigPanel,
} from '../interface/fighter-config';
import { gameConfirm } from '../interface/game-dialog';
import { infoButton } from '../interface/info-button';
import { checkLore, cleanLore, type LoreDoc } from '../lore/lore-doc';
import type { LoreChange, LoreStore } from '../lore/lore-store';
import { hasScoreboardBackup, resetScoreboard, restoreScoreboard } from '../modes/tournament/tournament-reset';
import { type ChangeTarget, changeTarget } from './change-jump';
import { changePicker, newPickerState } from './change-picker';
import { ClashLabPane, type ClashSubject } from './clash-lab';
import { ConfigManager, type ConfigManagerOptions } from './config-manager';
import { type CategoryId, categoryMap } from './config-pages';
import {
  buildSearchIndex,
  SEARCH_KINDS,
  type SearchEntry,
  type SearchInputs,
  type SearchKind,
  searchEntries,
} from './dashboard-search';
import {
  ABILITY_KINDS,
  ABILITY_SECTIONS,
  type AbilityKind,
  abilityRows,
  filterAbilities,
  filterFighters,
  ROSTER_GROUPS,
  rosterGroupOf,
} from './directory';
import { FIGHTER_SECTIONS, type FighterSection } from './fighter-page';
import { backgroundAudio, collectDrafts, galleryPane, gallerySelect } from './gallery-pane';
import { CATEGORY_HELP, WORKSPACE_HELP } from './help-text';
import { configItem, type SaveItem } from './local-saves';
import { PublishGate, TokenBox } from './publish-gate';
import {
  type AdminTab,
  CATEGORY_VIEWS,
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
  /** The per-fighter settings editor (appearance, statistics, abilities, AI), embedded in the Game Configuration categories. */
  readonly fighterHost?: FighterConfigHost;
  /** Test the locally saved fighter changes in a preview fight (the main menu in preview mode; Back returns to the roster). */
  openPreview?(): void;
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
  /** One fighter's definition as it stands now (Local Saves included), for the Clash Lab's breakdown; null when unknown. */
  clashFighter?(id: string): ClashSubject | null;
  /** Local Save one stat of a fighter from the Clash Lab; returns what is wrong (empty when saved). */
  setClashStat?(id: string, path: string, value: number): readonly string[];
  /** The Game Config tab (Local Save and Public Save of fighter stats, abilities, damage, cooldowns and game settings). */
  /** Menu button customisation: what each button has changed, and a way to edit it on the real menu. */
  readonly buttons?: {
    status(b: MenuButton): ButtonStatus;
    editOnMenu(id: string): void;
  };
  readonly config?: Omit<
    ConfigManagerOptions,
    'say' | 'rerender' | 'token' | 'openPublishing' | 'openLocalSaves' | 'heldCount'
  >;
  /** Publishes the lore to GitHub through the Worker (owner 03/12/2026: no manual downloads). Without a server address the lore file can only be downloaded. */
  readonly lorePublisher: LorePublisher;
  /** Takes the whole game offline, or puts it back online. */
  readonly siteSwitch: SiteSwitch;
  /** The Stickman Builder pane (single-player custom fighters, TD-238). */
  readonly builder?: Omit<BuilderOptions, 'say' | 'rerender'>;
  /** Publishes the drafted pictures and sounds to GitHub through the Worker (B7). */
  readonly assetPublisher?: AssetPublisher;
}

const CREATOR_PANE_KEY = 'stickman-arena.admin-creator-pane';

/** Where the console reopens after a test fight started from the Builder, the Ability Studio or the Generator: the pane that started it. */
export function creatorReturnTarget(): { ws: WorkspaceId; tab: AdminTab; view: string } {
  let last: string | null = null;
  try {
    last = sessionStorage.getItem(CREATOR_PANE_KEY);
  } catch {
    /* storage may be blocked: the Builder is the default */
  }
  return last === 'studio'
    ? { ws: 'config', tab: 'abilities', view: 'studio' }
    : last === 'generator'
      ? { ws: 'config', tab: 'roster', view: 'generator' }
      : { ws: 'config', tab: 'roster', view: 'builder' };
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
  /** What the switch last said about the site; null until it has been asked. */
  private siteState: SiteState | null = null;
  private query = '';
  private kind: SearchKind | 'all' = 'all';
  private searchLimit = 12;
  private searchIndex: SearchEntry[] | null = null;
  private tab: AdminTab = 'lore';
  /** The view inside a category with several (Fighters, Clash ranking...). */
  private view = '';
  /** Where Back leads: the places the admin came from when a shortcut or a hit jumped across sections. */
  private readonly trail: { ws: WorkspaceId; tab: AdminTab; view: string; editing?: AdminConsole['editing'] }[] = [];
  /** The fighter (and ability) being edited in the embedded editor, instead of the directory. */
  private editing: {
    fighter: string;
    name: string;
    slot?: string;
    section?: string;
    typed?: Record<string, string | number | boolean>;
    jump?: string;
  } | null = null;
  /** The change list ("What I changed") is showing in place of the page. */
  private changesOpen = false;
  /** The Local Saves Only list is showing in place of the page. */
  private localSavesOpen = false;
  private readonly heldPick = newPickerState();
  private readonly lorePick = newPickerState();
  private abilityQuery = '';
  private abilityFighter = '';
  private abilityKind: AbilityKind | 'all' = 'all';
  private fighterQuery = '';
  private loreGroup = '';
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
      rerender: () => this.render(true),
      hasChanges: () => this.changes().length > 0,
      stateKey: () => JSON.stringify(this.o.lore.publishableEntries()),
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
          rerender: () => this.render(true),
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

  /** Open the console; `ws` picks the section (the Dashboard by default) and `tab` and `view` the page inside it. */
  open(ws: WorkspaceId = 'dashboard', tab?: AdminTab, view = ''): void {
    this.open_ = true;
    this.root.hidden = false;
    this.trail.length = 0;
    // A phone starts with the section list tucked away (icons only in landscape, hidden in portrait), so the page itself gets the screen.
    if (this.compactScreen()) this.root.classList.add('ac-collapsed');
    this.showWorkspace(ws, tab, view);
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

  /** A short landscape screen (a phone on its side), where the section list is a column that would take a third of the width: the stylesheet's test for it. */
  private compactScreen(): boolean {
    return typeof matchMedia === 'function' && matchMedia('(max-height: 560px) and (orientation: landscape)').matches;
  }

  private showWorkspace(ws: WorkspaceId, tab?: AdminTab, view = ''): void {
    this.ws = ws;
    this.tab = tab ?? defaultTab(ws) ?? this.tab;
    this.view = view;
    this.editing = null;
    this.changesOpen = false;
    this.localSavesOpen = false;
    this.say('');
    this.render();
  }

  /** A sideways jump (the sidebar, a category): a new place, so Back has nowhere to return to. */
  private go(ws: WorkspaceId, tab?: AdminTab, view = ''): void {
    void this.mayLeave().then((ok) => {
      if (!ok) return;
      this.trail.length = 0;
      if (this.compactScreen()) this.root.classList.add('ac-collapsed'); // chosen: give the page the room back
      this.showWorkspace(ws, tab, view);
    });
  }

  /** A jump from one place into another (a shortcut, a search hit, the Publishing Centre link): Back returns to where it started. */
  private goVia(ws: WorkspaceId, tab?: AdminTab, view = ''): void {
    void this.mayLeave().then((ok) => {
      if (!ok) return;
      this.trail.push({ ws: this.ws, tab: this.tab, view: this.view, editing: this.editing });
      this.showWorkspace(ws, tab, view);
    });
  }

  private back(): void {
    void this.mayLeave().then((ok) => {
      const to = this.trail.pop();
      if (!ok || !to) return;
      this.showWorkspace(to.ws, to.tab, to.view);
      if (!to.editing) return;
      this.editing = to.editing; // back to the same fighter, on the same section
      this.render();
    });
  }

  /** How many changes wait on this device for a section: the number on its sidebar button. */
  private pending(ws: WorkspaceId): number {
    const cfg = this.o.config?.store.localChanges().length ?? 0;
    const lore = this.changes().length;
    const assets = this.hasAssetDrafts() ? 1 : 0;
    if (ws === 'config') return cfg;
    if (ws === 'lore') return lore;
    if (ws === 'assets') return assets;
    if (ws === 'publish') return cfg + lore + assets;
    return 0;
  }

  /**
   * Redraw the console. A redraw after a save, restore or discard (`keepPlace`) stays exactly where the admin was: same section and page (those are
   * remembered), same scroll position of the page and of every scrolling list on it (owner, 15/12/2026: a Local Save must not throw the admin back up
   * the page). Going to another page (`go`) starts at the top.
   */
  private render(keepPlace = false): void {
    const scrolls = keepPlace ? this.scrollPlaces() : null;
    this.draw();
    if (scrolls) this.restoreScrolls(scrolls);
  }

  /**
   * The scroll offsets of the page, of the whole page column and of every scrolling list inside it, in document order. On a phone the page column
   * (`.ac-main`) is what scrolls, not the body (owner, 21/12/2026: deleting a picture threw the admin back to the top).
   */
  private scrollPlaces(): { main: number; body: number; lists: number[] } {
    return {
      main: this.main.scrollTop,
      body: this.body.scrollTop,
      lists: [...this.body.querySelectorAll<HTMLElement>('.ac-scroll, .cm-list')].map((e) => e.scrollTop),
    };
  }

  private restoreScrolls(at: { main: number; body: number; lists: number[] }): void {
    this.main.scrollTop = at.main;
    this.body.scrollTop = at.body;
    this.body.querySelectorAll<HTMLElement>('.ac-scroll, .cm-list').forEach((e, i) => {
      e.scrollTop = at.lists[i] ?? 0;
    });
  }

  private draw(): void {
    this.dirtyEntries.clear(); // a redraw rebuilds every text box from what is saved
    this.renderSide();
    const space = WORKSPACES.find((w) => w.id === this.ws);
    this.head.replaceChildren();
    if (space) {
      this.head.append(el('h2', 'ac-wstitle', space.label), infoButton(WORKSPACE_HELP[space.id] ?? '', space.label));
      const from = this.trail[this.trail.length - 1];
      if (from) {
        const place = WORKSPACES.find((w) => w.id === from.ws)?.label ?? 'the last page';
        this.head.append(
          el('span', 'ac-headspace'),
          btn(`‹ Back to ${place}`, () => this.back(), 'ac-btn ac-back'),
        );
      }
      this.head.append(el('p', 'ac-wsblurb', space.blurb));
      const n = this.o.config?.store.localChanges().length ?? 0;
      if (this.o.config)
        this.head.append(
          btn(
            this.changesOpen ? '‹ Close the change list' : `What I changed (${n})`,
            () => {
              this.changesOpen = !this.changesOpen;
              this.localSavesOpen = false;
              this.render();
            },
            'ac-btn ac-changes-btn',
          ),
        );
    }
    // The pages of a section: a column of categories for Game Configuration, a row of chips for the others.
    this.sub.replaceChildren();
    // A fighter's own page is a screen of its own: the categories step aside until the admin goes back to the list.
    const onFighter = this.ws === 'config' && this.editing !== null && !this.changesOpen;
    this.sub.hidden = onFighter || this.localSavesOpen || !(space && space.tabs.length > 1);
    this.sub.classList.toggle('ac-cats', this.ws === 'config');
    if (space && space.tabs.length > 1)
      for (const [id, label] of space.tabs) {
        const b = btn(label, () => this.go(this.ws, id), `ac-chip ac-sub${id === this.tab ? ' on' : ''}`);
        b.dataset.tab = id;
        if (id === this.tab) b.setAttribute('aria-current', 'page');
        this.sub.append(b);
      }
    this.main.classList.toggle('ac-has-cats', this.ws === 'config' && !onFighter);
    this.body.replaceChildren();
    this.body.scrollTop = 0;
    this.main.scrollTop = 0; // on a phone the page column scrolls; a redraw that keeps the place restores it afterwards
    if (this.localSavesOpen) {
      this.localSavesPane();
      return;
    }
    if (this.changesOpen) {
      this.changesPane();
      return;
    }
    if (this.ws === 'dashboard') this.dashboard();
    else if (this.ws === 'config') this.configCategory(this.tab as CategoryId);
    else if (this.tab === 'lore') this.lorePane();
    else if (this.tab === 'images') this.imagesPane();
    else if (this.tab === 'audio') this.audioPane();
    else if (this.tab === 'gallery') this.galleryTab();
    else this.publishingPane(this.tab);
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
      b.dataset.workspace = w.id;
      const n = this.pending(w.id);
      if (n) b.append(el('span', 'ac-pending', String(n)));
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
          btn('Open', () => this.openHit(h), 'ac-btn ac-hit-open'),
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
    void this.mayLeave().then((ok) => {
      if (!ok) return;
      this.trail.push({ ws: this.ws, tab: this.tab, view: this.view });
      this.showWorkspace(h.workspace, h.tab, h.view ?? '');
      if (h.fighter) this.edit(h.fighter, h.slot);
    });
  }

  private dashboard(): void {
    const search = this.searchBox();
    if (search) this.body.append(search);
    const status = el('p', 'ac-line ac-small');
    const serverText = (): string =>
      this.serverReady === null
        ? 'Checking whether publishing is set up…'
        : this.serverReady
          ? 'Publishing to GitHub is set up on the server.'
          : 'Publishing is not set up on this build, so nothing can be published from here.';
    status.textContent = serverText();
    if (this.serverReady === null) {
      const probe = this.o.lorePublisher.available ? this.o.lorePublisher.configured() : Promise.resolve(false);
      void probe.then((ok) => {
        this.serverReady = ok;
        if (this.open_ && this.ws === 'dashboard') status.textContent = serverText();
      });
    }
    this.body.append(el('h3', 'ac-h3', 'Publishing status'), status);
    const list = el('div', 'ac-dash');
    const rows = dashboardRows(this.docFacts());
    const assets = this.hasAssetDrafts();
    for (const row of rows) {
      const r = el('div', `ac-row ac-item ac-dash-row ac-${row.status}`);
      r.dataset.doc = row.doc;
      const text = el('span', 'ac-grow');
      text.append(el('strong', '', row.label), el('div', 'ac-small', row.summary));
      const live = this.live.get(row.doc);
      if (live) text.append(el('div', 'ac-small ac-live', live));
      r.append(
        text,
        btn('Review and publish', () => this.goVia('publish', row.doc === 'lore' ? 'publore' : 'pubconfig')),
      );
      list.append(r);
    }
    const ar = el('div', `ac-row ac-item ac-dash-row ac-${assets ? 'unpublished' : 'in-sync'}`);
    ar.dataset.doc = 'assets';
    const at = el('span', 'ac-grow');
    at.append(
      el('strong', '', 'Pictures and sounds'),
      el('div', 'ac-small', assets ? 'Pictures or sounds changed on this device' : 'No local changes'),
    );
    ar.append(
      at,
      btn('Review and publish', () => this.goVia('publish', 'pubassets')),
    );
    list.append(ar);
    this.body.append(list);
    // "Check live" asks GitHub through the server, so it needs the admin token; it never runs by itself.
    if (this.token.value && this.serverReady !== false)
      this.body.append(btn('Check live versions', () => void this.checkLive(), 'ac-btn'));
    else if (this.serverReady !== false)
      this.body.append(
        el(
          'p',
          'ac-line ac-small',
          'To see the latest published version of each document, type the admin token in the Publishing Centre first.',
        ),
      );
    this.body.append(el('h3', 'ac-h3', 'Recent changes'), this.recentChanges());
    this.body.append(
      el(
        'p',
        'ac-line ac-small',
        'The published date comes from GitHub history; it is not stored in the published files.',
      ),
    );
  }

  /** The newest saves on this device (every Local Save is a checkpoint), so an admin sees what they did last. */
  private recentChanges(): HTMLElement {
    const box = el('div', 'ac-recent');
    const cps = [...(this.o.config?.store.checkpoints() ?? [])].reverse().slice(0, 5);
    if (!cps.length) {
      box.append(el('p', 'ac-line ac-small', 'No saves on this device yet.'));
      return box;
    }
    for (const c of cps) {
      const row = el('div', 'ac-row ac-item');
      row.append(el('span', 'ac-grow', c.label), el('span', 'ac-small', new Date(c.savedAt).toLocaleString('en-GB')));
      box.append(row);
    }
    return box;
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

  private configManager(): ConfigManager | null {
    const cfg = this.o.config;
    if (!cfg) return null;
    this.manager ??= new ConfigManager({
      ...cfg,
      token: this.token,
      say: (t) => this.say(t),
      rerender: () => this.render(true),
      openPublishing: () => this.goVia('publish', 'pubconfig'),
      openLocalSaves: () => this.openLocalSaves(),
      heldCount: () => this.heldItems().length,
    });
    return this.manager;
  }

  // ---- Game Configuration: ten categories, each its own workspace

  private catOf: ReadonlyMap<string, CategoryId> | null = null;

  /** The registry settings of one category (and, for Game modes, of one view of it). */
  private scopeOf(cat: CategoryId, only?: (id: string) => boolean): (s: { id: string }) => boolean {
    this.catOf ??= categoryMap(SETTINGS);
    const map = this.catOf;
    return (s) => map.get(s.id) === cat && (!only || only(s.id));
  }

  private settingsView(key: string, cat: CategoryId, only?: (id: string) => boolean): void {
    const m = this.configManager();
    if (!m) {
      this.body.append(el('p', 'ac-line', 'The configuration manager is not available on this build.'));
      return;
    }
    m.render(this.body, { key, scope: this.scopeOf(cat, only) });
  }

  /**
   * The only resets of the tournament scoreboard (statistics, history and who has met whom): this device only, or every player's through the public
   * config (owner, 22/12/2026). The admin console is the only place with either button.
   */
  private tournamentReset(): void {
    const local = el('div', 'ac-row ac-item');
    local.append(
      el(
        'span',
        'ac-grow',
        'LOCAL scoreboard reset: this device only. Clears tournament standings, history and who has met whom (each pair meets in at most two tournaments). Other players keep theirs.',
      ),
      btn(
        'Reset this device',
        () => {
          void gameConfirm(
            'LOCAL reset. Only this device’s tournament standings, history and matchup record are cleared. Other players are not affected. A backup is kept here.',
            { title: 'Reset this device’s scoreboard', confirmLabel: 'Reset this device', danger: true },
          ).then((ok) => {
            if (!ok) return;
            resetScoreboard();
            this.say('Scoreboard reset on this device only.');
            this.render();
          });
        },
        'ac-btn ac-danger ac-reset-local',
      ),
    );
    if (hasScoreboardBackup())
      local.append(
        btn(
          'Restore last reset',
          () => {
            if (restoreScoreboard()) this.say('The scoreboard from before the last reset is back on this device.');
            this.render();
          },
          'ac-btn ac-reset-restore',
        ),
      );
    this.body.append(local);
    const manager = this.configManager();
    const store = this.o.config?.store;
    if (!manager || !store) return;
    const all = el('div', 'ac-row ac-item');
    all.append(
      el(
        'span',
        'ac-grow',
        'PUBLIC scoreboard reset: every player. It takes effect only after you publish it; each device then clears its standings the next time the game loads.',
      ),
      btn(
        'Reset for everyone',
        () => {
          void gameConfirm(
            'PUBLIC reset. After you publish, EVERY player’s tournament standings, history and matchup record are cleared on their devices. Each device keeps a backup. Nothing happens until you publish.',
            { title: 'Reset the public scoreboard', confirmLabel: 'Prepare public reset', danger: true },
          ).then((ok) => {
            if (!ok) return;
            const next = (store.latestPublic().settings[PUBLIC_RESET_ID] ?? 0) + 1;
            store.saveLocalSettings({ ...store.local().settings, [PUBLIC_RESET_ID]: next }, 'Public scoreboard reset');
            this.say('Public reset prepared. Publish it to apply it to every player.');
            this.goVia('publish', 'pubconfig');
          });
        },
        'ac-btn ac-danger ac-reset-public',
      ),
    );
    this.body.append(all);
  }

  private configCategory(cat: CategoryId): void {
    if (this.editing) {
      this.editorPane(cat);
      return;
    }
    const label = WORKSPACES.find((w) => w.id === 'config')?.tabs.find(([t]) => t === cat)?.[1] ?? cat;
    const info = CATEGORY_HELP[cat];
    const head = el('div', 'ac-cathead');
    head.append(el('h3', 'ac-h3', label), infoButton(info?.help ?? '', label));
    this.body.append(head, el('p', 'ac-line ac-catblurb', info?.blurb ?? ''));
    const views = CATEGORY_VIEWS[cat];
    if (views) {
      if (!views.some(([v]) => v === this.view)) this.view = views[0]![0];
      const row = el('div', 'ac-bar ac-views');
      for (const [id, name] of views) {
        const b = btn(
          name,
          () => {
            this.view = id;
            this.render();
          },
          `ac-chip ac-view${id === this.view ? ' on' : ''}`,
        );
        b.dataset.view = id;
        row.append(b);
      }
      this.body.append(row);
    }
    const v = this.view;
    if (cat === 'roster') {
      if (v === 'fighters') this.fighterDirectory('Edit fighter');
      else if (v === 'finishers') this.settingsView('roster', 'roster');
      else if (v === 'presets') this.presetsPane();
      else this.builderPane(v === 'generator' ? 'generator' : 'builder');
    } else if (cat === 'stats') {
      if (v === 'clash') this.clashPane();
      else this.fighterDirectory('Edit statistics');
    } else if (cat === 'abilities') {
      if (v === 'studio') this.builderPane('studio');
      else this.abilityDirectory(cat);
    } else if (cat === 'behaviour') this.abilityDirectory(cat);
    else if (cat === 'combat') {
      if (v === 'melee') this.fighterDirectory('Edit melee moves');
      else this.settingsView('combat', 'combat');
    } else if (cat === 'modes') {
      if (v === 'menu') this.buttonsPane();
      else if (v === 'rules') {
        this.settingsView('modes-rules', 'modes', (id) => id.startsWith('tournament.'));
        this.tournamentReset();
      } else if (v === 'text') this.settingsView('modes-text', 'modes', (id) => id.startsWith('buttons.'));
      else this.settingsView('modes-switches', 'modes', (id) => id.startsWith('modes.'));
    } else if (cat === 'arenas') this.arenasPane();
    else if (cat === 'economy')
      this.body.append(
        el(
          'p',
          'ac-line',
          'The game has no currency, rewards or unlocks yet, so there is nothing to configure here. When they are added their settings will appear in this category.',
        ),
      );
    else if (cat === 'ai') this.fighterDirectory('Edit AI');
    else this.settingsView('other', 'other');
  }

  private arenasPane(): void {
    this.body.append(
      el(
        'p',
        'ac-line',
        'Hide an arena to take it off every arena picker (solo, Boss Battle, 4 vs 4 and online rooms). Local Save hides it on this device; Public Save hides it for every player. Layouts, furniture and lighting are built into the game.',
      ),
    );
    this.settingsView('arenas', 'arenas', (id) => id.startsWith('arenas.'));
  }

  // ---- The embedded fighter editor

  /** Open the fighter editor (for one ability when `slot` is given) in the category on show. */
  private edit(fighter: string, slot?: string): void {
    const f = this.o.searchInputs?.().fighters.find((x) => x.id === fighter);
    this.editing = { fighter, name: f?.name ?? fighter, ...(slot ? { slot } : {}) };
    this.render();
  }

  /**
   * One ability from the ability directory opens on its own; a fighter opens on their page, at the section that matches where the admin came from.
   */
  private editorFocus(cat: CategoryId, slot?: string): { tab: string; focus: PanelFocus } {
    if (slot) {
      const tag = slot === 'a5' ? 'ALTERNATE' : slot === 'ult' ? 'ULTIMATE' : slot.toUpperCase();
      return {
        tab: 'moves',
        focus: {
          tabs: ['moves'],
          groups: (g) => g.tag === tag,
          sections: true,
          ...(cat === 'behaviour' ? { startSection: ABILITY_SECTIONS.effects } : {}),
        },
      };
    }
    const from: Partial<Record<CategoryId, FighterSection>> = { stats: 'stats', ai: 'ai', combat: 'moves' };
    const lore: FighterView['extra'] = () =>
      btn('Biography and story text (Lore) ›', () => this.goVia('lore', 'lore'), 'ac-btn ac-link ac-to-lore');
    return {
      tab: this.editing?.section ?? from[cat] ?? 'appearance',
      focus: {
        typed: this.typedValues(),
        views: FIGHTER_SECTIONS.map((v) => (v.id === 'text' ? { ...v, extra: lore } : v)),
        onView: (id) => {
          if (this.editing) this.editing = { ...this.editing, section: id };
        },
      },
    };
  }

  /** What has been typed on the open fighter's page and not saved yet: it goes with the page until the admin returns to the list. */
  private typedValues(): Record<string, string | number | boolean> {
    if (!this.editing) return {};
    this.editing.typed ??= {};
    return this.editing.typed;
  }

  /** A link between two fighters' settings (a minion and the ability that summons it): open the other page on the field meant. */
  private followLink(link: ConfigLink): void {
    void this.mayLeave().then(async (ok) => {
      const typed = Object.keys(this.editing?.typed ?? {}).length > 0;
      if (ok && typed)
        ok = await gameConfirm('What you typed on this page and did not save will be lost. Go to the other page?', {
          title: 'Unsaved changes',
          confirmLabel: 'Go there',
        });
      if (!ok) return;
      const name = this.o.searchInputs?.().fighters.find((f) => f.id === link.fighter)?.name ?? link.fighter;
      this.editing = {
        fighter: link.fighter,
        name,
        ...(link.slot ? { slot: link.slot } : {}),
        ...(link.field ? { jump: link.field } : {}),
      };
      this.render();
    });
  }

  private editorPane(cat: CategoryId): void {
    const e = this.editing!;
    const host = this.o.fighterHost;
    const bar = el('div', 'ac-editbar');
    bar.append(
      btn('‹ Back to the list', () => this.closeEditor(), 'ac-btn ac-back'),
      el('strong', 'ac-grow', e.slot ? `${e.name} · ${e.slot === 'ult' ? 'Ultimate' : e.slot.toUpperCase()}` : e.name),
      ...(this.o.openPreview ? [btn('Test in a preview fight', () => this.previewFight(), 'ac-btn')] : []),
      btn('Review and publish ›', () => this.goVia('publish', 'pubconfig'), 'ac-btn ac-link'),
    );
    this.body.append(bar);
    if (!host) {
      this.body.append(el('p', 'ac-line', 'The fighter editor is not available on this build.'));
      return;
    }
    const jump = e.jump;
    const opened = this.editorFocus(cat, e.slot);
    const { tab, focus } = jump ? { tab: opened.tab, focus: { ...opened.focus, startKey: jump } } : opened;
    this.body.append(
      renderConfigPanel(
        host,
        e.fighter,
        tab,
        (saved, note) => {
          this.editing = null;
          this.searchIndex = null;
          if (saved) this.o.onChange();
          this.render();
          if (note) this.say(`${note} Publish it from the Publishing Centre when it is ready.`);
        },
        {
          ...focus,
          closeLabel: 'Back to the list',
          onLink: (link) => this.followLink(link),
          // Saving keeps the admin on this very fighter, tab and scroll position; only a reset (new values) redraws it, in place.
          onSaved: (kind, note) => {
            this.searchIndex = null;
            this.o.onChange();
            if (kind === 'reset') this.render(true);
            this.say(`${note} Publish it from the Publishing Centre when it is ready.`);
          },
        },
      ),
    );
  }

  // ---- The change list: every value changed on this device, with a button to the exact setting

  private openLocalSaves(): void {
    // Opens showing everything: an earlier search or category would look like changes had vanished.
    this.heldPick.query = '';
    this.heldPick.category = 'All';
    this.localSavesOpen = true;
    this.changesOpen = false;
    this.render();
  }

  private defaults(): Record<string, string> {
    return Object.fromEntries(this.o.catalogue().map((e) => [e.key, e.fallback]));
  }

  /** A lore edit as a list row, named by its catalogue entry. */
  private loreItem(c: LoreChange): SaveItem {
    const entry = this.o.catalogue().find((e) => e.key === c.key);
    const short = (t: string): string => (t.length > 80 ? `${t.slice(0, 80)}…` : t || '(empty)');
    return {
      id: `lore:${c.key}`,
      scope: `Lore · ${entry?.group ?? c.key}`,
      field: entry?.label ?? c.key,
      from: short(c.from),
      to: short(c.to),
      category: 'Lore',
    };
  }

  private heldItems(): SaveItem[] {
    return [
      ...(this.o.config?.store.heldChanges() ?? []).map(configItem),
      ...this.o.lore.heldChanges(this.defaults()).map((c) => this.loreItem(c)),
    ];
  }

  private localSavesPane(): void {
    const head = el('div', 'ac-bar ac-review-head');
    head.append(
      el('h3', 'ac-h3 ac-grow', 'Local Saves Only'),
      btn(
        '‹ Back',
        () => {
          this.localSavesOpen = false;
          this.render();
        },
        'ac-btn ac-back',
      ),
    );
    this.body.append(
      head,
      el(
        'p',
        'ac-line ac-small',
        'Kept on this device and used by the game here, but never published. Restoring puts a change back in Review Changes; nothing is published until you publish it there.',
      ),
      changePicker({
        items: this.heldItems(),
        state: this.heldPick,
        action: 'Restore to Review Changes',
        empty: 'Nothing is held here. In Review Changes, tick changes and press “Move to Local Saves Only”.',
        filters: true,
        onAction: (ids) => {
          const keys = (source: string): string[] =>
            ids.filter((id) => id.startsWith(`${source}:`)).map((id) => id.slice(source.length + 1));
          this.o.config?.store.release(keys('config'));
          this.o.lore.release(keys('lore'));
          this.say(`${ids.length} change${ids.length === 1 ? '' : 's'} restored to Review Changes. Not published.`);
          this.render(true);
        },
      }),
    );
  }

  private changesPane(): void {
    const rows = this.o.config?.store.localChanges() ?? [];
    const held = this.heldItems().length;
    if (held)
      this.body.append(btn(`${held} more in Local Saves Only ›`, () => this.openLocalSaves(), 'ac-btn ac-local-only'));
    this.body.append(
      el(
        'p',
        'ac-line ac-small',
        'Everything you have changed on this device and not yet published: the fighter, the section, the setting, what it was and what it is now. “Go to setting” opens that exact setting.',
      ),
    );
    if (!rows.length) {
      this.body.append(el('p', 'ac-line', 'Nothing has been changed on this device: it plays the public game.'));
      return;
    }
    const list = el('div', 'ac-diff ac-scroll ac-changelist');
    let scope = '';
    for (const r of rows) {
      if (r.scope !== scope) {
        scope = r.scope;
        list.append(el('strong', 'ac-diff-scope', scope));
      }
      const row = el('div', 'ac-change');
      row.dataset.change = r.key;
      row.append(
        el('span', 'ac-diff-field', r.field),
        el('span', 'ac-from', r.from),
        el('span', 'ac-diff-arrow', '→'),
        el('span', 'ac-to', r.to),
      );
      const target = changeTarget(r);
      if (target) row.append(btn('Go to setting', () => this.goToChange(target), 'ac-btn ac-goto'));
      list.append(row);
    }
    this.body.append(list);
  }

  private goToChange(t: ChangeTarget): void {
    void this.mayLeave().then((ok) => {
      if (!ok) return;
      this.changesOpen = false;
      if (t.kind === 'fighter') {
        const f = this.o.searchInputs?.().fighters.find((x) => x.id === t.fighter);
        this.trail.length = 0;
        this.ws = 'config';
        this.tab = 'stats';
        this.editing = {
          fighter: t.fighter,
          name: f?.name ?? t.fighter,
          jump: t.fieldKey,
          ...(t.slot ? { slot: t.slot } : {}),
        };
        this.render();
        return;
      }
      const cat = this.categoryOfSetting(t.settingId);
      this.trail.length = 0;
      this.showWorkspace('config', cat ?? undefined);
      const row = this.body.querySelector<HTMLElement>(`[data-setting="${CSS.escape(t.settingId)}"]`);
      row?.classList.add('fc-glow');
      row?.scrollIntoView({ block: 'center' });
    });
  }

  private categoryOfSetting(id: string): CategoryId | null {
    this.catOf ??= categoryMap(SETTINGS);
    return this.catOf.get(id) ?? null;
  }

  private previewFight(): void {
    void this.mayExit().then((ok) => {
      if (!ok) return;
      this.close();
      this.o.openPreview?.();
    });
  }

  private closeEditor(): void {
    this.editing = null;
    this.render();
  }

  // ---- Directories: find a fighter or an ability without opening them one by one

  private fighterDirectory(action: string): void {
    const fighters = this.o.searchInputs?.().fighters ?? [];
    const box = el('div', 'ac-dir');
    const input = el('input', 'ac-input ac-dir-search');
    input.type = 'search';
    input.placeholder = 'Search fighters';
    input.setAttribute('aria-label', 'Search fighters');
    input.value = this.fighterQuery;
    const list = el('div', 'ac-dir-list');
    const draw = (): void => {
      list.replaceChildren();
      // Grouped: the playable roster first, then the minions and summoned creatures, each keeping the game's own order within its group.
      const hits = ROSTER_GROUPS.flatMap((grp) =>
        filterFighters(fighters, this.fighterQuery).filter((f) => rosterGroupOf(f.type) === grp.id),
      );
      if (!hits.length) list.append(el('p', 'ac-line ac-small', 'No fighter matches.'));
      let group = '';
      for (const f of hits) {
        const g = rosterGroupOf(f.type);
        if (g !== group) {
          group = g;
          const title = ROSTER_GROUPS.find((x) => x.id === g)!.title;
          const head = el(
            'h3',
            'ac-roster-head',
            `${title} (${hits.filter((h) => rosterGroupOf(h.type) === g).length})`,
          );
          head.dataset.group = g;
          list.append(head);
        }
        const row = el('div', 'ac-row ac-item ac-fighter-row');
        row.dataset.fighter = f.id;
        row.dataset.group = g;
        const count = f.kit ? Object.keys(f.kit).filter((k) => k === 'ult' || /^a\d$/.test(k)).length : 0;
        const text = el('span', 'ac-grow');
        text.append(el('strong', '', f.name), el('div', 'ac-small', `${f.id}${count ? ` · ${count} abilities` : ''}`));
        row.append(
          text,
          btn(action, () => this.edit(f.id), 'ac-btn ac-primary ac-edit'),
        );
        list.append(row);
      }
    };
    input.addEventListener('input', () => {
      this.fighterQuery = input.value;
      draw();
    });
    draw();
    box.append(input, list);
    this.body.append(box);
  }

  private abilityDirectory(cat: 'abilities' | 'behaviour'): void {
    const fighters = this.o.searchInputs?.().fighters ?? [];
    const rows = abilityRows(fighters);
    const box = el('div', 'ac-dir');
    const input = el('input', 'ac-input ac-dir-search');
    input.type = 'search';
    input.placeholder = 'Search abilities by name, fighter or description';
    input.setAttribute('aria-label', 'Search abilities');
    input.value = this.abilityQuery;
    const who = el('select', 'ac-input ac-dir-fighter');
    who.setAttribute('aria-label', 'Fighter');
    who.append(new Option('All fighters', '', false, this.abilityFighter === ''));
    for (const f of fighters) who.append(new Option(f.name, f.id, false, f.id === this.abilityFighter));
    const kinds = el('div', 'ac-bar ac-dir-kinds');
    const list = el('div', 'ac-dir-list');
    const count = el('p', 'ac-line ac-small ac-dir-count');
    const draw = (): void => {
      for (const c of kinds.children) c.classList.toggle('on', (c as HTMLElement).dataset.kind === this.abilityKind);
      list.replaceChildren();
      const hits = filterAbilities(rows, {
        query: this.abilityQuery,
        fighter: this.abilityFighter,
        kind: this.abilityKind,
      });
      count.textContent = `${hits.length} of ${rows.length} abilities`;
      if (!hits.length) list.append(el('p', 'ac-line ac-small', 'No ability matches.'));
      for (const r of hits) {
        const row = el('div', 'ac-row ac-item ac-ability-row');
        row.dataset.fighter = r.fighterId;
        row.dataset.slot = r.slot;
        const tag = el('span', `ac-slot ac-slot-${r.kind}`, r.slotLabel);
        const text = el('span', 'ac-grow');
        text.append(el('strong', '', r.name), el('div', 'ac-small', r.fighterName));
        if (cat === 'abilities' && r.description) text.append(el('div', 'ac-small ac-desc', r.description));
        const facts = el('span', 'ac-facts');
        if (cat === 'abilities')
          facts.append(el('span', 'ac-chip', `Cooldown ${r.cooldownS} s`), el('span', 'ac-chip', `Damage ${r.damage}`));
        else
          facts.append(
            el(
              'span',
              `ac-chip ac-state-${r.carriesOn ? 'yes' : 'no'}`,
              `Carries on when knocked down: ${r.carriesOn ? 'yes' : 'no'}`,
            ),
            el(
              'span',
              `ac-chip ac-state-${r.knocksDown ? 'yes' : 'no'}`,
              `Knocks down: ${r.knocksDown ? 'yes' : 'no'}`,
            ),
          );
        row.append(
          tag,
          text,
          facts,
          btn('Edit', () => this.edit(r.fighterId, r.slot), 'ac-btn ac-primary ac-edit'),
        );
        list.append(row);
      }
    };
    const kindList: readonly (readonly [AbilityKind | 'all', string])[] = [['all', 'All'], ...ABILITY_KINDS];
    for (const [k, name] of kindList) {
      const b = btn(
        name,
        () => {
          this.abilityKind = k;
          draw();
        },
        'ac-chip ac-kind',
      );
      b.dataset.kind = k;
      kinds.append(b);
    }
    input.addEventListener('input', () => {
      this.abilityQuery = input.value;
      draw();
    });
    who.addEventListener('change', () => {
      this.abilityFighter = who.value;
      draw();
    });
    draw();
    const controls = el('div', 'ac-dir-controls');
    controls.append(input, who);
    box.append(controls, kinds, count, list);
    this.body.append(box);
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
      const blank = store.isBlank(slot.id);
      const shown = blank ? '' : (store.url(slot.id) ?? builtInImage(slot.id));
      const preview = el('span', 'ac-image-preview');
      if (shown) preview.style.backgroundImage = `url("${shown}")`;
      head.append(
        preview,
        el('strong', 'ac-image-name', slot.label),
        el(
          'span',
          'ac-small ac-image-status',
          blank ? 'No picture on show' : state.active ? 'Custom picture on show' : 'Built-in picture on show',
        ),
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
      const pasted: PasteHooks = {
        onPicture: (f) =>
          void this.imageDo(() => store.upload(slot.id, f).then(() => `Pasted a picture for ${slot.label}.`)),
        onProblem: (m) => void this.imageDo(() => Promise.resolve(m)),
      };
      actions.append(
        file,
        btn(
          state.history.length ? 'Upload a new picture' : 'Upload a picture',
          () => file.click(),
          'ac-btn ac-image-upload',
        ),
        pasteButton(pasted, 'ac-btn ac-image-paste'),
      );
      listenForPastedPicture(card, pasted); // click the box, press Ctrl+V
      // A game-mode button may have no picture at all: this is offered even when only the built-in picture is showing.
      if (slot.group === 'Game mode buttons' && !blank)
        actions.append(
          btn(
            'No picture',
            () => void this.imageDo(() => store.useNone(slot.id).then(() => `${slot.label} now shows no picture.`)),
            'ac-btn ac-image-none',
          ),
        );
      if (state.active || blank)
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
      const pick = gallerySelect('picture', slot.id, (change) => void this.imageDo(change));
      if (pick) actions.append(pick);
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
    const fromGallery = (change: () => Promise<string>): void => void this.soundDo(change);
    list.append(backgroundAudio(fromGallery));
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
        const pick = gallerySelect('sound', row.id, fromGallery);
        if (pick) actions.append(pick);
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

  private galleryNote = '';
  private draftsCollected = false;

  private galleryTab(): void {
    galleryPane(this.body, this.galleryNote, (change) => void this.galleryDo(change));
    if (this.draftsCollected) return;
    this.draftsCollected = true;
    void collectDrafts().then(() => {
      if (this.tab === 'gallery') this.render(true);
    });
  }

  private async galleryDo(change: () => Promise<string>): Promise<void> {
    try {
      this.galleryNote = await change();
    } catch (e) {
      this.galleryNote = e instanceof Error ? e.message : 'That did not work.';
    }
    this.render(true);
  }

  private async soundDo(run: () => Promise<string>): Promise<void> {
    try {
      this.audioNote = await run();
    } catch (e) {
      this.audioNote = e instanceof Error ? e.message : 'That did not work.';
    }
    this.render(true);
  }

  private openDelete(slot: string, id: string): void {
    this.deleting = { slot, id };
    this.render(true);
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
          this.render(true);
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
    this.render(true);
  }

  // ---- Lore Management: only the selected category, collapsible groups, compact editors

  private lorePane(): void {
    const n = this.changes().length;
    const banner = el('div', 'ac-banner');
    banner.append(
      el(
        'span',
        'ac-grow',
        n
          ? `${n} lore edit${n === 1 ? '' : 's'} saved on this device, not published yet.`
          : 'No unpublished lore edits. Edits are saved on this device first.',
      ),
      btn('Review and publish ›', () => this.goVia('publish', 'publore'), 'ac-btn ac-link'),
    );
    this.body.append(banner);
    const bar = el('div', 'ac-bar');
    for (const c of ['Fighters', 'Abilities', 'Game modes', 'Lines', 'World'] as const)
      bar.append(
        btn(
          c,
          () => {
            this.category = c;
            this.loreGroup = '';
            this.render();
          },
          `ac-chip${c === this.category ? ' on' : ''}`,
        ),
      );
    this.body.append(bar);
    // Search (plan Phase 6): filters the shown category by name, group or current text.
    const search = el('input', 'ac-input');
    search.type = 'search';
    search.placeholder = 'Search this category (a fighter, an ability, a word in the text)';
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
    if (!groups.size) {
      this.body.append(el('p', 'ac-line', 'Nothing in this category matches.'));
      return;
    }
    // A list of the groups (fighters, abilities...) beside the texts of the chosen one, so nothing is hidden in folded sections.
    if (!groups.has(this.loreGroup)) this.loreGroup = [...groups.keys()][0]!;
    const layout = el('div', 'ac-lore');
    const nav = el('nav', 'ac-lore-nav');
    nav.setAttribute('aria-label', 'Lore groups');
    for (const [group, entries] of groups) {
      const edited = entries.filter((e) => this.o.lore.isEdited(e.key)).length;
      const b = btn(
        group,
        () => {
          this.loreGroup = group;
          this.render();
        },
        `ac-chip ac-lore-group${group === this.loreGroup ? ' on' : ''}`,
      );
      b.dataset.group = group;
      if (edited) b.append(el('span', 'ac-pending', String(edited)));
      nav.append(b);
    }
    const texts = el('div', 'ac-lore-texts');
    texts.append(el('h3', 'ac-h3', this.loreGroup));
    for (const e of groups.get(this.loreGroup) ?? []) texts.append(this.entry(e));
    layout.append(nav, texts);
    this.body.append(layout);
  }

  private entry(e: LoreCatalogueEntry): HTMLElement {
    const lore = this.o.lore;
    const wrap = el('div', 'ac-entry');
    wrap.append(el('label', 'ac-label', `${e.label}${lore.isEdited(e.key) ? ' (saved on this device)' : ''}`));
    const ta = el('textarea', 'ac-text');
    ta.rows = 7;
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
      btn('Save on this device', () => {
        if (!lore.setTemp(e.key, ta.value, e.fallback)) {
          this.say('That text cannot be saved (the entry is invalid).');
          return;
        }
        this.o.onChange();
        this.say(`Saved on this device: ${e.label}. Publish it from the Publishing Centre to share it.`);
        this.render(true);
      }),
      btn('Reset', () => {
        lore.resetKey(e.key);
        this.o.onChange();
        this.render(true);
      }),
    );
    wrap.append(ta, preview, row);
    return wrap;
  }

  // ---- presets

  /** Who wins a Punch Clash most easily, from the game's own formula (strength x weight x martial art); change a fighter's numbers in its Stats tab. */
  private builderPane(which: 'builder' | 'studio' | 'generator'): void {
    const b = this.o.builder;
    if (!b) {
      this.body.append(el('p', 'ac-line', 'The Stickman Builder is not available on this build.'));
      return;
    }
    const opts = { ...b, say: (t: string) => this.say(t), rerender: () => this.render(true) };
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
    if (this.o.clashFighter && this.o.setClashStat) {
      const fighter = this.o.clashFighter;
      const setStat = this.o.setClashStat;
      this.clashLab ??= new ClashLabPane({
        rows: () => this.o.clashRanking?.() ?? [],
        fighter: (id) => fighter(id),
        setStat: (id, path, value) => setStat(id, path, value),
        say: (t) => this.say(t),
        rerender: () => this.render(true),
      });
      this.body.append(...this.clashLab.render());
    }
  }

  private clashLab: ClashLabPane | null = null;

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
        this.render(true);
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
          if (this.o.config) this.o.config.store.preservingHeld(() => lore.loadPreset(p.id));
          else lore.loadPreset(p.id);
          this.o.onChange();
          this.say(`Loaded "${p.name}" as temporary edits.`);
        }),
        btn(
          'Delete',
          () => {
            lore.deletePreset(p.id);
            this.render(true);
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
    const temp = this.o.lore.publishableEntries();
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
        .some((s) => images().slot(s).active !== null || images().slot(s).blank === true) ||
      customSounds().ids().length > 0
    );
  }

  private assetStateKey(): string {
    const pics = images()
      .slotIds()
      .map((s) => `${s}=${images().slot(s).active ?? (images().slot(s).blank ? 'none' : '')}`);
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

  private changeRow(key: string, from: string, to: string): HTMLElement {
    const r = el('div', 'ac-change');
    r.append(
      el('strong', '', key),
      el('div', 'ac-from', `was: ${from.slice(0, 160)}`),
      el('div', 'ac-to', `now: ${to.slice(0, 160)}`),
    );
    return r;
  }

  // ---- The Publishing Centre: the one place that publishes

  private publishingPane(tab: AdminTab): void {
    const title = el('div', 'ac-cathead');
    const label = WORKSPACES.find((w) => w.id === 'publish')?.tabs.find(([t]) => t === tab)?.[1] ?? '';
    title.append(el('h3', 'ac-h3', label));
    this.body.append(title);
    if (tab === 'pubconfig') {
      const m = this.configManager();
      if (!m) this.body.append(el('p', 'ac-line', 'The configuration manager is not available on this build.'));
      else m.renderPublishing(this.body);
    } else if (tab === 'publore') this.lorePublishing();
    else if (tab === 'pubsite') this.sitePane();
    else this.assetPublishing();
  }

  /** The whole game online, or offline with the GitHub project private (owner, 26/12/2026). */
  private sitePane(): void {
    const site = this.o.siteSwitch;
    if (!site.available) {
      this.body.append(el('p', 'ac-line', 'This build has no online server, so the switch is not available on it.'));
      return;
    }
    const s = this.siteState;
    const up = !!s?.public && (s.online || s.deploying);
    const state = !s
      ? 'Type the admin token and check.'
      : !s.public
        ? 'Offline. The GitHub project is private.'
        : s.deploying
          ? 'Online. A newer version is on its way.'
          : s.online
            ? 'Online. The GitHub project is public and everyone can play.'
            : 'The GitHub project is public, but the game is not online yet.';
    const link = el('a', 'ac-site-link', site.page);
    link.href = site.page;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    const back = el('p', 'ac-line');
    back.append(
      'Going offline closes this panel too. Keep this link: it is where you put the game online again. ',
      link,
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
      el('p', 'ac-line ac-status', state),
      el(
        'p',
        'ac-line ac-small ac-explain',
        'Offline makes the GitHub project private and takes the whole game down for everyone, single player included. Online brings back both, multiplayer too, after a few minutes. Your keys and the Cloudflare and GitHub settings stay as they are.',
      ),
      back,
      row,
      btn('Check', () => void this.askSite(site.status(this.token.value)), 'ac-btn'),
    );
    if (s)
      this.body.append(
        btn(
          up ? 'Take the game offline' : 'Put the game online',
          () => void this.flipSite(!up),
          `ac-btn ${up ? 'ac-danger' : 'ac-primary'} ac-site-flip`,
        ),
      );
  }

  private async flipSite(isPublic: boolean): Promise<void> {
    const sure =
      isPublic ||
      (await gameConfirm(
        `Nobody can open the game until you put it online again at ${this.o.siteSwitch.page}. Have you kept that link?`,
        { title: 'Take the game offline', confirmLabel: 'Take it offline', danger: true },
      ));
    if (sure) await this.askSite(this.o.siteSwitch.set(this.token.value, isPublic));
  }

  private async askSite(answer: Promise<Reply<SiteState>>): Promise<void> {
    this.say('Asking the server…');
    const r = await answer;
    if (r.ok) this.siteState = r.value;
    this.say(r.ok ? '' : r.error);
    this.render();
  }

  private lorePublishing(): void {
    const changes = this.changes();
    this.body.append(
      el(
        'p',
        'ac-line ac-status',
        changes.length
          ? `${changes.length} lore edit${changes.length === 1 ? '' : 's'} saved on this device and not published yet.`
          : 'No unpublished lore edits: nothing to publish.',
      ),
      el(
        'p',
        'ac-line ac-small ac-explain',
        'Saving a lore text on the Lore Management page keeps it on this device only. Publishing sends the reviewed texts to GitHub for every player.',
      ),
    );
    const head = el('div', 'ac-bar ac-review-head');
    head.append(
      el('strong', 'ac-grow', `Review Changes (${changes.length})`),
      btn(`Local Saves Only (${this.heldItems().length})`, () => this.openLocalSaves(), 'ac-btn ac-local-only'),
    );
    this.body.append(
      head,
      changePicker({
        items: changes.map((c) => this.loreItem(c)),
        state: this.lorePick,
        action: 'Move to Local Saves Only',
        empty: 'No lore edits to publish.',
        onAction: (ids) => {
          this.o.lore.hold(ids.map((id) => id.slice('lore:'.length)));
          this.say(`${ids.length} lore edit${ids.length === 1 ? '' : 's'} moved to Local Saves Only.`);
          this.render(true);
        },
      }),
    );
    const discard = btn(
      'Discard all unpublished lore edits',
      () => {
        void gameConfirm(
          'Throw away every lore edit saved on this device that is not published, except those in Local Saves Only?',
          {
            title: 'Discard lore edits',
            confirmLabel: 'Discard',
            danger: true,
          },
        ).then((ok) => {
          if (!ok) return;
          this.o.lore.resetTemp();
          this.o.onChange();
          this.say('All unpublished lore edits were discarded.');
          this.render(true);
        });
      },
      'ac-btn ac-danger',
    );
    discard.disabled = changes.length === 0;
    this.body.append(discard);
    if (this.o.lorePublisher.available) this.body.append(...this.loreGate.render(), ...this.historyBlock());
    else
      this.body.append(
        el(
          'p',
          'ac-line ac-small',
          'Publishing is not set up on this build (no server address), so lore cannot be published from here.',
        ),
      );
  }

  private assetPublishing(): void {
    this.body.append(
      el(
        'p',
        'ac-line',
        'Publishing makes the pictures and sounds you set on this device the ones every player sees and hears. Resetting a slot on the Pictures or Sounds page does not remove a published one: publish a different file to replace it.',
      ),
    );
    if (this.assetGate) this.body.append(...this.assetGate.render());
  }

  /** Earlier published lore, from GitHub history. Loading one makes it edits on this device, to review and publish again. */
  private historyBlock(): HTMLElement[] {
    const out: HTMLElement[] = [
      el('h3', 'ac-h3', 'Earlier published lore'),
      el(
        'p',
        'ac-line ac-small',
        'From GitHub history. Loading one makes it edits on this device so it can be reviewed first. Nothing is published by loading. Type the admin token above first.',
      ),
      btn('Load history from GitHub', () => void this.loadHistory(), 'ac-btn'),
    ];
    const list = el('div', 'ac-scroll');
    for (const v of this.versions ?? []) {
      const r = el('div', 'ac-row ac-item');
      r.append(
        el('span', 'ac-grow', `${v.label} · ${v.date ? new Date(v.date).toLocaleString('en-GB') : ''}`),
        btn('Load as edits on this device', () => void this.loadVersion(v.ref, v.label)),
      );
      list.append(r);
    }
    if (this.versions && !this.versions.length) list.append(el('p', 'ac-line', 'Nothing has been published yet.'));
    out.push(list);
    return out;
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
    this.say(
      `Loaded "${label}" as edits on this device. Review them in the Publishing Centre; nothing is published yet.`,
    );
  }
}
