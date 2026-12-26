import squadCard from '../../assets/ui/mode-2v2.webp?url';
import fourVsFourCard from '../../assets/ui/mode-4v4.webp?url';
import battleCard from '../../assets/ui/mode-battle.webp?url';
import bossCard from '../../assets/ui/mode-boss.webp?url';
import hideSeekCard from '../../assets/ui/mode-hide-seek.webp?url';
import openZoneCard from '../../assets/ui/mode-open-zone.webp?url';
import parkourCard from '../../assets/ui/mode-parkour.webp?url';
import survivalCard from '../../assets/ui/mode-survival.webp?url';
import tagTeamCard from '../../assets/ui/mode-tag-team.webp?url';
import tournamentCard from '../../assets/ui/mode-tournament.webp?url';
import tutorialCard from '../../assets/ui/mode-tutorial.webp?url';
import titleArt from '../../assets/ui/title-menu.webp?url';
import type { NormalSlot } from '../abilities/loadout';
import { displayName, editableName } from '../admin/local-access';
import { shownArenas } from '../arenas/arena-visibility';
import { images, pictureFor, registerBuiltIn } from '../assets/image-store';
import { displayedRating, RATING_KEYS, RATING_LABELS, ratingBarPercent } from '../characters/ratings';
import { layoutOf, MODE_TEXT } from '../data/presentation/menu-buttons';
import { LATEST_UPDATE, UPDATES } from '../data/presentation/updates';
import { browserStorage } from '../input/settings-store';
import { MODES, modeEnabled, visibleModes } from '../modes/registry';
import { aiTeam, TEAM } from '../modes/team/team-battle';
import { tournamentSizes } from '../modes/tournament/tournament-format';
import { liveBook, loadStats } from '../modes/tournament/tournament-stats';
import { loadTournament } from '../modes/tournament/tournament-store';
import type { OnlineFightInfo } from '../online/online-client';
import type { NameCheck } from '../progression/player-name';
import { nameLength, PLAYER_NAME_MAX } from '../progression/player-name';
import { pictureElement } from '../rendering/held-pictures';
import { abilityIcon } from './ability-icons';
import { accentColour } from './accent-colour';
import { BossScreen, type BossSetup } from './boss-setup';
import { type ButtonEditHost, ButtonEditor } from './button-editor';
import { openEntrantPicker } from './entrant-picker';
import type { FighterSheet, SheetAbility } from './fighter-sheet';
import { FourVsFourScreen, type FourVsFourSetup } from './four-v-four-setup';
import type { MenuArena, MenuFighter, MenuOpponent } from './main-menu';
import { nameKeypad } from './name-keypad';
import { OnlineLobby } from './online-lobby';
import { quitGame } from './quit-game';
import { SetupMemory, stillOffered } from './setup-memory';
import { tournamentBoard } from './tournament-board';
import { choiceRow, pickerButton, switchButton } from './ui-controls';

/**
 * The game's front end (owner, 13/11/2026: "Main Menu, Player Identification and Interface
 * Redesign"; "Stickman Selection Screen and Unique 2.5D Fighter Stances"). Original design.
 *
 * - Title: the logo top left, the menu down the left (Game Modes; Practice; Settings;
 *   Quit Game; Admin Console only for the admin name), the fighters striking their stances on the right.
 * - Name: before Game Modes or Practice the player registers a name (10 characters at most).
 * - Game Modes: Tournament, and 3 vs 3 (shown, coming soon).
 * - Fighter select: the selected fighter large in its select stance, its name, title, story and
 *   style, six stats, four abilities and its ultimate beside it; the roster below; the tournament's
 *   arena, size and difficulty, then FIGHT.
 * - Quit: browsers only let a page close a window it opened, so Quit tries, then shows a goodbye.
 */

export type FrontScreen = 'title' | 'name' | 'modes' | 'more' | 'practice' | 'select' | 'arena' | 'team';

export interface FighterPresentation {
  readonly title: string;
  readonly style: string;
}

/** A fighter's animated select stance: `frames` pictures, `cols` to a row, played forward on a loop. */
export interface StanceStrip {
  readonly url: string;
  readonly frames: number;
  readonly cols: number;
  readonly cellW: number;
  readonly cellH: number;
  readonly spanS: number;
}

/** The same routine drawn ahead of time: a still that shows at once, and an animated picture that takes over as soon as it is decoded. */
export interface StanceFilm {
  readonly still: string;
  readonly loop: string;
  readonly cellW: number;
  readonly cellH: number;
}

/** 3 vs 3 (owner, 13/11/2026): the player's three, in order; the AI's team is drawn at random. */
export interface TeamSetup {
  readonly team: readonly string[];
  /** The opposing three, kept until the player asks for new ones. */
  readonly foes: readonly string[];
  readonly arena: string;
  readonly difficulty: string;
}

export { MODE_TEXT };

const UPDATES_SEEN_KEY = 'stickman-arena.updates-seen.v1';

/** The ids of the updates already opened on this device (kept across refreshes and visits). */
function readSeenUpdates(): Set<string> {
  try {
    const raw = JSON.parse(localStorage.getItem(UPDATES_SEEN_KEY) ?? '[]') as unknown;
    return new Set(Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

/** Every update in the record counts as seen. */
function markUpdatesSeen(): void {
  try {
    localStorage.setItem(UPDATES_SEEN_KEY, JSON.stringify(UPDATES.map((u) => u.id)));
  } catch {
    // Storage unavailable: the tag simply shows again next time.
  }
}

/** Open Zone (owner, 13/11/2026): try any fighter against the dummy or an AI fighter. */
export interface PracticeSetup {
  readonly fighter: string;
  readonly arena: string;
  readonly opponent: string;
  readonly difficulty: string;
  /** AI fighters fight back (default) or never start an attack on the player. */
  readonly fightBack?: boolean;
  /** The training dummy walks around and fights (owner, 02/12/2026). */
  readonly dummyActive?: boolean;
}

/** 1 vs 1 Battle (Addendum 2): one fight only; `watch` = the player controls nobody and both fighters are AI. */
export interface BattleSetup {
  readonly fighter: string;
  readonly opponent: string;
  readonly arena: string;
  readonly difficulty: string;
  readonly watch: boolean;
  /** Boss Battle: who fights as a boss: `true` the opponent, `'player'` you (owner, 18/12/2026), `'both'` boss against boss. */
  readonly boss?: boolean | 'player' | 'both';
  /** Boss Battle: an AI partner beside the player (2 vs 1); when the player is the boss, a second hero against it. Absent = one on one. */
  readonly ally?: string;
}

export interface TournamentSetup {
  readonly fighter: string;
  readonly arena: string;
  readonly difficulty: string;
  /** How many fighters are in the draw: one of `tournamentSizes`. */
  readonly size: number;
  /** The administrator's ticked line-up; without it the field is drawn from everyone. */
  readonly entrants?: readonly string[];
  /** Spectate from the start (T4): the picked fighter is played by the AI and every match is watched. */
  readonly spectate?: boolean;
}

export interface SurvivalSetup {
  readonly fighter: string;
  readonly arena: string;
  readonly difficulty: string;
  /** Endless: waves keep coming until the player falls (default: clear 10 waves). */
  readonly endless: boolean;
}

export interface ParkourSetup {
  readonly fighter: string;
  readonly course: string;
}

export interface FrontEndOptions {
  readonly fighters: readonly MenuFighter[];
  /** The parkour courses to choose from. */
  readonly courses: readonly MenuArena[];
  readonly arenas: readonly MenuArena[];
  readonly difficulties: readonly MenuOpponent[];
  /** Open Zone opponents: the training dummy first, then every fighter. */
  readonly opponents: readonly MenuOpponent[];
  readonly initial: Omit<TournamentSetup, 'size'>;
  presentation(fighterId: string): FighterPresentation | undefined;
  sheetFor(fighterId: string): FighterSheet | null;
  /** Put one of the fighter's spare abilities on the button `slot` (the ability there goes to the bench, master plan B14). */
  swapAbility(fighterId: string, slot: NormalSlot, spareId: string): void;
  /** Open the Customize Abilities panel for a fighter; `onDone` once something was kept. */
  customize(fighterId: string, onDone: () => void): void;
  /** Before the online lobby opens (owner, 03/12/2026): resolves true when this page is the newest build; false when it is updating itself instead. */
  beforeOnline?(): Promise<boolean>;
  playerName(): string | null;
  saveName(raw: string): NameCheck;
  isAdmin(): boolean;
  /** Lore text from the admin lore store (temporary edits over published over built-in); absent = the built-in text. */
  loreText?(key: string, fallback: string): string;
  /** What the admin button editor needs (the three places a button's changes are kept). Absent = no editing. */
  readonly buttonEdit?: ButtonEditHost;
  /** Open the Admin Console (lore, presets, publishing, history). */
  openAdminConsole?(): void;
  onOpenChange(open: boolean): void;
  /** The screen shown now (the music is lowered on fighter select). */
  onScreen?(screen: FrontScreen): void;
  openSettings(): void;
  /** Open one fighter's own key layout (Phase 1 A3): from Practice and Fighter Selection. */
  openFighterControls(fighterId: string): void;
  startTournament(setup: TournamentSetup): void;
  startPractice(setup: PracticeSetup): void;
  startBattle(setup: BattleSetup): void;
  /** Zombie Survival: the chosen fighter in the chosen arena against waves of zombies (its own page). */
  startSurvival(setup: SurvivalSetup): void;
  /** Parkour: the chosen fighter on the chosen course (its own page). */
  startParkour(setup: ParkourSetup): void;
  startTeam(setup: TeamSetup): void;
  /** 2 vs 2: the chosen fighter with a partner against two opponents; the partner and opponents are random unless picked. */
  /** 4 vs 4: four fighters a side (fight with three AI teammates, or spectate two AI teams); its own page. */
  startFourVFour(setup: FourVsFourSetup): void;
  startSquad(setup: {
    fighter: string;
    arena: string;
    difficulty: string;
    ally?: string;
    foes?: readonly [string, string];
    watch?: boolean;
  }): void;
  startTutorial(): void;
  /** Hide and Seek Nightmare (Phase 2): its own page. */
  startHideSeek(): void;
  /** An online fight begins: save the seat and load the fight page (TD-188). */
  startOnline(info: OnlineFightInfo): void;
  /** The player's own equipped four abilities for a fighter (undefined: the standard four). */
  equippedFor?(id: string): string[] | undefined;
}

/**
 * A labelled choice (owner, 21/11/2026: arena, opponent and difficulty are not a row of plain buttons; 03/12/2026: and no browser dropdown either).
 * A few options show as selectable buttons; a long list (fighters) is a button that opens a sheet of cards.
 */
function dropdownField(
  label: string,
  key: string,
  items: readonly { id: string; name: string }[],
  get: () => string,
  set: (v: string) => void,
  forcePicker = false,
): HTMLElement {
  const g = el('div', 'fe-chips');
  g.append(el('span', 'fe-chips-label', label));
  if (!forcePicker && items.length <= 6)
    g.append(choiceRow({ label, items, get, set, dataKey: key, className: 'fe-choice' }));
  else g.append(pickerButton({ label, title: label, items, get, set, dataKey: key }));
  return g;
}

export class FrontEnd {
  readonly root: HTMLDivElement;
  private screen: FrontScreen = 'title';
  private open = false;
  private choice: {
    fighter: string;
    arena: string;
    difficulty: string;
    /** Zombie Survival: Endless instead of 10 waves. */
    endless: boolean;
    opponent: string;
    spectate: boolean;
    /** Parkour: the course picked. */
    course: string;
    /** Tournament: the bracket size picked, when there is a choice. */
    size: number;
    /** Open Zone: whether AI fighters fight back (owner spec 7.6). */
    fightBack: boolean;
    dummyActive: boolean;
  };
  /** What fighter select leads to: a tournament or the Open Zone. */
  private selectFor: 'tournament' | 'practice' | 'squad' | 'online' | 'battle' | 'survival' | 'parkour' = 'tournament';
  /** Multiplayer: the lobby asked for a fighter; the select screen answers (a fighter id, or null on Back) and returns to where it was. */
  private onlinePick: {
    title: string;
    taken: ReadonlySet<string>;
    from: FrontScreen;
    done: (id: string | null) => void;
  } | null = null;
  private afterName: FrontScreen = 'modes';
  private lobby: OnlineLobby | null = null;
  private resume: (() => void) | null = null;
  private readonly portraits = new Map<string, string>();
  private readonly arenaPictures = new Map<string, string>();
  /** What the Arena screen starts once an arena card is picked (the fight the fighter select asked for). */
  private afterArena: (() => void) | null = null;
  private readonly strips = new Map<string, StanceStrip | StanceFilm>();
  private readonly names = new Map<string, string>();
  private readonly screens = new Map<FrontScreen, HTMLElement>();
  private readonly editor: ButtonEditor | null;

  constructor(
    parent: HTMLElement,
    private readonly o: FrontEndOptions,
  ) {
    // Open Zone and Tournament start in the Office (the default arena, owner 24/11/2026) on Easy (owner, 21/11/2026).
    this.choice = {
      ...o.initial,
      arena: shownArenas(o.arenas)[0]?.id ?? o.initial.arena,
      difficulty: o.difficulties.find((d) => d.id === 'easy')?.id ?? o.initial.difficulty,
      opponent: o.opponents[0]?.id ?? '',
      spectate: false,
      endless: false,
      course: o.courses[0]?.id ?? '',
      size: 16,
      fightBack: false, // Open Zone always starts with the OPPONENT switch off (owner, 04/12/2026)
      dummyActive: false,
    };
    for (const f of o.fighters) this.names.set(f.id, f.name);
    this.editor = o.buttonEdit
      ? new ButtonEditor(
          { ...o.buttonEdit, rebuild: () => this.show(this.screen) },
          () => this.screens.get(this.screen) ?? null,
        )
      : null;
    this.fourSetup = new FourVsFourScreen(parent);
    this.bossSetup = new BossScreen(parent);
    this.root = el('div', 'front-end');
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', 'Stickman Arena');
    for (const s of ['title', 'name', 'modes', 'more', 'practice', 'select', 'arena', 'team'] as const) {
      const sec = el('section', `fe-screen fe-${s}`);
      sec.dataset.screen = s;
      sec.hidden = true;
      this.screens.set(s, sec);
      this.root.appendChild(sec);
    }
    parent.appendChild(this.root);
    window.addEventListener('keydown', (e) => {
      if (!this.open || e.code !== 'Escape' || this.screen === 'title') return;
      if (document.querySelector('.settings-panel:not([hidden])')) return;
      e.stopPropagation();
      this.back();
    });
    this.render();
  }

  get isOpen(): boolean {
    return this.open;
  }

  get current(): FrontScreen {
    return this.screen;
  }

  setOpen(open: boolean, screen: FrontScreen = 'title'): void {
    if (open) this.show(screen);
    if (open === this.open) return;
    this.open = open;
    this.root.hidden = !open;
    this.o.onOpenChange(open);
  }

  /** Offer to resume a tournament in progress on the Game Modes screen (null removes it). */
  setResume(onResume: (() => void) | null): void {
    this.resume = onResume;
    if (this.screen === 'modes') this.show('modes');
  }

  setPortrait(id: string, url: string): void {
    this.portraits.set(id, url);
    for (const img of this.root.querySelectorAll<HTMLImageElement>(`[data-face="${id}"]`)) img.src = url;
  }

  /** The picture of an arena card (drawn by the game's own arena view, no fighters). */
  setArenaThumbnail(id: string, url: string): void {
    this.arenaPictures.set(id, url);
    for (const img of this.root.querySelectorAll<HTMLImageElement>(`[data-arena-picture="${id}"]`)) img.src = url;
    for (const c of this.root.querySelectorAll<HTMLElement>(`[data-arena="${id}"].fe-arena-card`))
      c.classList.add('has-picture');
  }

  /** Set by the page: fighter select now shows this fighter (its stance is drawn if it has not been yet). */
  showStance: ((id: string) => void) | null = null;

  /** The fighter now picked on the select screen (the one drawn first). */
  get selectedFighter(): string {
    return this.choice.fighter;
  }

  setStrip(id: string, strip: StanceStrip | StanceFilm): void {
    this.strips.set(id, strip);
    for (const m of this.root.querySelectorAll<HTMLElement>(`.fe-model[data-model="${id}"]`)) this.play(m, id, strip);
  }

  /** Set by the page: this browser cannot play the fighter's ready-made routine, so it has to be drawn here. */
  onFilmFailed: ((id: string) => void) | null = null;

  private play(m: HTMLElement, id: string, s: StanceStrip | StanceFilm): void {
    if ('loop' in s) playFilm(m, s, () => this.onFilmFailed?.(id));
    else playStrip(m, s);
  }

  setFighterName(id: string, name: string): void {
    this.names.set(id, name);
    if (this.open) this.show(this.screen);
  }

  /** Re-draw the current screen (e.g. the player's name changed in Settings). */
  refresh(): void {
    if (this.open) this.show(this.screen);
  }

  /** The roster's scroll position carried over a rebuild of the select screen (null on a fresh entry). */
  private keptRosterScroll: number | null = null;

  show(requested: FrontScreen): void {
    // A new player registers a name before anything else, the main menu included (owner, 03/12/2026): it is their fixed profile name, also used in
    // multiplayer. Once a name is saved the screen they asked for opens.
    let screen = requested;
    if (screen !== 'name' && !this.o.playerName()) {
      this.afterName = screen;
      screen = 'name';
    }
    // Rebuilding the select screen (after a swap, say) must not throw the player back to the top of the
    // ability info: remember where the info panel was scrolled and put it back.
    const scrolled =
      this.screen === screen ? (this.root.querySelector<HTMLElement>('.fe-sel-info')?.scrollTop ?? 0) : 0;
    // Picking another fighter rebuilds the select screen: the roster stays exactly where the player had scrolled it.
    this.keptRosterScroll =
      this.screen === screen ? (this.root.querySelector<HTMLElement>('.fe-roster')?.scrollTop ?? null) : null;
    if (this.screen !== screen) this.root.querySelector('.tn-board')?.remove();
    this.screen = screen;
    for (const [s, sec] of this.screens) sec.hidden = s !== screen;
    const sec = this.screens.get(screen)!;
    sec.replaceChildren();
    if (screen === 'title') this.buildTitle(sec);
    else if (screen === 'name') this.buildName(sec);
    else if (screen === 'modes') this.buildModes(sec);
    else if (screen === 'more') this.buildMore(sec);
    else if (screen === 'practice') this.buildPractice(sec);
    else if (screen === 'team') this.buildTeam(sec);
    else if (screen === 'arena') this.buildArena(sec);
    else this.buildSelect(sec);
    if (this.keptRosterScroll !== null) {
      const list = sec.querySelector<HTMLElement>('.fe-roster');
      if (list) list.scrollTo({ top: this.keptRosterScroll, behavior: 'instant' }); // the roster glides smoothly: a restore must not
    }
    if (scrolled > 0) {
      const info = sec.querySelector<HTMLElement>('.fe-sel-info');
      if (info) info.scrollTop = scrolled;
    }
    if (this.editor) {
      if (screen === 'modes' || screen === 'more' || screen === 'practice') this.editor.refresh();
      else this.editor.leave();
    }
    this.root.dataset.screen = screen;
    this.o.onScreen?.(screen);
  }

  private render(): void {
    this.show(this.screen);
  }

  /** Fighter select for a tournament or for the Open Zone. */
  openSelect(forWhat: 'tournament' | 'practice' | 'squad' | 'battle' | 'survival' | 'parkour'): void {
    this.onlinePick = null;
    this.selectFor = forWhat;
    // A battle is between two fighters: the Open Zone's training dummy is no opponent here.
    if (forWhat === 'battle' && !this.o.fighters.some((f) => f.id === this.choice.opponent))
      this.choice.opponent = this.o.fighters.find((f) => f.id !== this.choice.fighter)?.id ?? this.choice.fighter;
    this.show('select');
  }

  private rosterIds(): string[] {
    return this.o.fighters.map((f) => f.id);
  }

  /** Tag Team: the whole roster to pick from; your three and theirs stay as they were until you change them. */
  private openTagPick(): void {
    const offered = this.rosterIds();
    this.picks = this.setups.value.tagTeam.filter((id) => offered.includes(id));
    if (!stillOffered(this.setups.value.tagFoes, offered, TEAM.size))
      this.setups.save({ tagFoes: aiTeam(offered, Math.random) });
    this.teamFor = 'tag';
    this.show('team');
  }

  /**
   * A result card's "pick different fighters" (owner, 18/12/2026): reopens the setup of the mode that was just played (the single-player ones; the
   * fight page stays behind it until a new fight starts).
   */
  openSetup(kind: 'battle' | 'squad' | 'tag' | 'four' | 'boss'): void {
    if (kind === 'battle' || kind === 'squad') {
      this.openSelect(kind);
      this.setOpen(true, 'select');
      return;
    }
    if (kind === 'tag') {
      this.openTagPick();
      this.setOpen(true, 'team');
      return;
    }
    this.setOpen(true, 'modes');
    if (kind === 'four') this.openFourVsFour();
    else this.openBoss();
  }

  /** The lobby's fighter picker: the same select screen, with Select instead of Fight and no arena or difficulty. */
  private pickOnline(
    req: { title: string; current: string; taken: readonly string[] },
    done: (id: string | null) => void,
  ): void {
    this.onlinePick = { title: req.title, taken: new Set(req.taken), from: this.screen, done };
    this.selectFor = 'online';
    if (req.current) this.choice.fighter = req.current;
    else if (this.onlinePick.taken.has(this.choice.fighter))
      this.choice.fighter = this.o.fighters.find((f) => !this.onlinePick?.taken.has(f.id))?.id ?? this.choice.fighter;
    this.show('select');
  }

  private finishOnlinePick(id: string | null): void {
    const p = this.onlinePick;
    if (!p) return;
    this.onlinePick = null;
    this.show(p.from);
    p.done(id);
  }

  private back(): void {
    const board = this.root.querySelector('.tn-board');
    if (board) board.remove();
    else if (this.onlinePick) this.finishOnlinePick(null);
    else if (this.screen === 'arena') this.show('select');
    else if (this.screen === 'select') this.show(this.selectFor === 'practice' ? 'practice' : 'modes');
    else if (this.screen === 'team')
      this.show(this.teamFor === 'partner' ? 'select' : this.teamFor === 'tag' ? 'more' : 'modes');
    else if (this.screen === 'more') this.show('modes');
    else this.show('title');
  }

  /** Game Modes and Practice need a registered name first. */
  private needName(then: FrontScreen): boolean {
    if (this.o.playerName()) return false;
    this.afterName = then;
    this.show('name');
    return true;
  }

  private buildTitle(sec: HTMLElement): void {
    // The owner's title art (13/11/2026) as the backdrop, its painted menu removed; the menu is
    // the game's own buttons, all in the style of the Admin Panel plate (owner, 13/11/2026), in a
    // column under the logo.
    const art = el('div', 'fe-art');
    art.dataset.imageSlot = 'menu-background';
    art.dataset.builtin = titleArt;
    registerBuiltIn('menu-background', titleArt);
    art.style.backgroundImage = `url(${images().url('menu-background') ?? titleArt})`;
    const embers = el('div', 'fe-embers');
    for (let i = 0; i < 14; i++) {
      const e = el('span', 'fe-ember');
      e.style.left = `${30 + ((i * 37) % 70)}%`;
      e.style.animationDelay = `${(i * 0.73) % 6}s`;
      e.style.animationDuration = `${5 + (i % 5)}s`;
      embers.append(e);
    }
    const nav = el('nav', 'fe-nav');
    art.append(nav);
    const items: HTMLButtonElement[] = [];
    const highlight = (b: HTMLButtonElement) => {
      for (const it of items) it.classList.toggle('active', it === b);
    };
    const item = (id: string, label: string, onClick: () => void): HTMLButtonElement => {
      const b = button(`fe-item fe-plate fe-item-${id}`, '', onClick);
      b.dataset.nav = id;
      b.append(el('span', 'fe-item-label', label));
      b.addEventListener('pointerenter', () => highlight(b));
      b.addEventListener('focus', () => highlight(b));
      nav.append(b);
      items.push(b);
      return b;
    };
    // Game Modes is the first button, above Practice (owner, master plan 16/11/2026: Story Mode removed).
    const modes = item('modes', 'Game Modes', () => {
      if (!this.needName('modes')) this.show('modes');
    });
    // Practice (owner, 13/11/2026), under Game Modes: the tutorial or the Open Zone.
    item('practice', 'Practice', () => {
      if (!this.needName('practice')) this.show('practice');
    });
    // Multiplayer (owner, 02/12/2026): Host game or Join game, then a room for the two players; it has its own entry here, not a Game Modes card.
    item('multiplayer', 'Multiplayer', () => {
      if (!this.needName('title')) this.enterOnline();
    });
    item('settings', 'Settings', () => this.o.openSettings());
    item('quit', 'Quit Game', () => this.quit());
    if (this.o.isAdmin() && this.o.openAdminConsole)
      item('admin-console', 'Admin Console', () => this.o.openAdminConsole?.());
    highlight(modes);
    // Up and down move between the plates; Enter picks one.
    nav.addEventListener('keydown', (e) => {
      const at = items.indexOf(document.activeElement as HTMLButtonElement);
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      items[(Math.max(0, at) + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]!.focus();
    });
    const name = this.o.playerName();
    if (name) {
      const who = el('div', 'fe-player');
      who.append(el('span', 'fe-player-label', 'PLAYER'), el('strong', '', displayName(name)));
      this.makeNameEditable(who);
      sec.append(who);
    }
    // What each update changed (owner, 12/12/2026), top left; a small tag, folded until tapped so it never covers the logo or the menu. Every entry of the
    // record is listed, newest first (owner, 17/12/2026); the ones not yet seen on this device are marked NEW and counted as seen once the list is opened.
    const seen = readSeenUpdates();
    const unseen = UPDATES.filter((u) => !seen.has(u.id));
    const note = el('aside', 'fe-updates folded');
    note.dataset.updates = LATEST_UPDATE.date;
    const head = button('fe-updates-head', '', () => {
      note.classList.toggle('folded');
      if (!note.classList.contains('folded')) markUpdatesSeen();
    });
    head.append(
      el('span', 'fe-updates-tag', unseen.length > 0 ? 'NEW' : 'UPDATED'),
      el('strong', '', `${LATEST_UPDATE.date} · ${LATEST_UPDATE.title}`),
    );
    const history = el('div', 'fe-updates-history');
    for (const u of UPDATES) {
      const entry = el('section', 'fe-update');
      entry.dataset.updateId = u.id;
      const title = el('h4', 'fe-update-title', `${u.date} · ${u.title}`);
      if (!seen.has(u.id)) title.append(el('span', 'fe-update-new', 'NEW'));
      const list = el('ul', 'fe-updates-list');
      for (const text of u.items) list.append(el('li', '', text));
      entry.append(title, list);
      history.append(entry);
    }
    note.append(head, history);
    sec.append(note);
    sec.prepend(art, embers);
  }

  /** Open the multiplayer lobby now (back from an online match): it rejoins the saved room by itself. */
  openOnlineLobby(): void {
    if (!this.needName('title')) this.enterOnline();
  }

  /** Open the online page, but only on the newest build: an outdated page updates itself instead (see `src/app/update-check.ts`). */
  private enterOnline(): void {
    if (!this.o.beforeOnline) {
      this.openOnline();
      return;
    }
    void this.o.beforeOnline().then((current) => {
      if (current) this.openOnline();
    });
  }

  /** The Online page (TD-188): a full-screen overlay over the front end; Back or Leave room removes it. */
  private openOnline(): void {
    const lobby = new OnlineLobby({
      fighters: this.o.fighters,
      playerName: () => this.o.playerName(),
      equippedFor: (id) => this.o.equippedFor?.(id),
      onFightStart: (info) => this.o.startOnline(info),
      pickFighter: (req, done) => {
        lobby.root.style.display = 'none';
        lobby.setCovered(true);
        this.pickOnline(req, (id) => {
          lobby.root.style.display = '';
          lobby.setCovered(false);
          done(id);
        });
      },
      onBack: () => {
        this.lobby = null;
        lobby.dispose();
        lobby.root.remove();
      },
    });
    this.lobby = lobby;
    lobby.root.classList.add('ol-overlay');
    this.root.append(lobby.root);
  }

  /** The multiplayer page covers every screen of the front end, so leaving for the main menu has to take it down. */
  leaveLobby(): void {
    this.onlinePick = null;
    this.lobby?.leaveForMainMenu();
    this.lobby = null;
  }

  private get keypad() {
    return nameKeypad();
  }

  /** Tapping the player's name chip opens the keypad to change it (owner, 02/12/2026); it shows everywhere at once on Confirm. */
  private makeNameEditable(chip: HTMLElement): void {
    chip.classList.add('editable');
    chip.setAttribute('role', 'button');
    chip.tabIndex = 0;
    chip.title = 'Change your name';
    const open = (): void =>
      this.keypad.open({
        title: 'PLAYER NAME',
        initial: editableName(this.o.playerName()),
        onConfirm: (raw) => {
          const r = this.o.saveName(raw);
          if (r.ok) this.refresh();
          return r;
        },
      });
    chip.addEventListener('click', open);
    chip.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        open();
      }
    });
  }

  private buildName(sec: HTMLElement): void {
    const card = el('div', 'fe-panel fe-name-card');
    const h = el('h2', 'fe-h', 'NAME YOUR FIGHTER');
    const p = el('p', 'fe-sub', `Your name is shown in fights and tournaments. Up to ${PLAYER_NAME_MAX} characters.`);
    // The name is typed on the in-game keypad only (owner, 02/12/2026): a button shows it, never an input, so no phone keyboard can open.
    const input = el('button', 'fe-name-input');
    input.type = 'button';
    input.setAttribute('aria-label', 'Player name: tap to type');
    let typed = editableName(this.o.playerName());
    const count = el('div', 'fe-name-count');
    const error = el('div', 'fe-name-error');
    error.setAttribute('role', 'alert');
    const update = () => {
      input.textContent = typed || 'TAP TO TYPE';
      input.classList.toggle('empty', typed === '');
      count.textContent = `${nameLength(typed)}/${PLAYER_NAME_MAX}`;
    };
    update();
    // Confirm on the keypad registers the name and carries on; the keypad's own checks (not empty, at most ten) run first.
    const type = (): void =>
      this.keypad.open({
        title: 'NAME YOUR FIGHTER',
        initial: typed,
        onConfirm: (raw) => {
          const r = this.o.saveName(raw);
          if (r.ok) {
            typed = r.name;
            error.textContent = '';
            update();
            this.show(this.afterName);
          }
          return r;
        },
      });
    input.addEventListener('click', type);
    const submit = () => {
      const r = this.o.saveName(typed);
      if (!r.ok) {
        error.textContent = r.error;
        type();
        return;
      }
      this.show(this.afterName);
    };
    const row = el('div', 'fe-row');
    row.append(button('fe-go fe-name-ok', 'Continue', submit));
    card.append(h, p, input, count, error, row);
    sec.append(card);
  }

  /** The arenas on offer: the admin-only ones (House of Nightmare Fight) only for the admin. */
  /** The arenas players may pick: admin-only ones only for the admin, and none the admin has hidden (Game Config, Arenas). */
  private arenaList(): readonly MenuArena[] {
    return shownArenas(this.o.arenas.filter((a) => !a.adminOnly || this.o.isAdmin()));
  }

  /** The chosen arena, or the first one still offered when the chosen one has been hidden since. */
  /** The arena now picked on the Arena screen (drawn first). */
  get selectedArena(): string {
    return this.pickedArena();
  }

  private pickedArena(): string {
    const list = this.arenaList();
    return list.some((a) => a.id === this.choice.arena) ? this.choice.arena : (list[0]?.id ?? this.choice.arena);
  }

  /** A game mode is one large still image: the whole card is the button, the name sits bottom right (static art only, no motion). */
  private modeCard(
    id: string,
    name: string,
    text: string,
    onClick: () => void,
    image?: string,
    extra = '',
  ): HTMLButtonElement {
    const b = button(`fe-mode${extra}`, '', () => (this.editor?.active ? this.editor.select(id) : onClick()));
    b.dataset.gm = id;
    b.dataset.category = MODES.find((m) => m.id === id)?.category ?? 'competitive';
    // The picture can be replaced by the administrator (Admin Console › Images): the slot is named after the mode.
    b.dataset.imageSlot = `mode:${id}`;
    b.dataset.builtin = image ?? '';
    registerBuiltIn(`mode:${id}`, image ?? '');
    const shown = pictureFor(`mode:${id}`, image);
    b.style.backgroundImage = shown ? `url("${shown}")` : '';
    this.decorate(b, id, name, text);
    return b;
  }

  /**
   * The words on a card (owner, 13/12/2026: an administrator can change every button's title and description and place and size each one). The title and the
   * description are lore (`mode:<id>:title` / `:desc`); the placement is the `buttons.*` game settings, read here at the moment the card is built.
   */
  private decorate(b: HTMLElement, id: string, name: string, text: string): void {
    const title = this.lore(`mode:${id}:title`, name);
    const desc = this.lore(`mode:${id}:desc`, text);
    b.setAttribute('aria-label', `${title}. ${desc}`);
    const n = el('strong', 'fe-mode-name', title);
    const t = el('span', 'fe-mode-text', desc);
    for (const [e, part] of [
      [n, 'title'],
      [t, 'desc'],
    ] as const) {
      const l = layoutOf(id, part);
      e.dataset.part = part;
      e.style.setProperty('--ts', String(l.size));
      if (l.x !== null && l.y !== null) {
        e.dataset.placed = '1';
        e.style.setProperty('--px', String(l.x));
        e.style.setProperty('--py', String(l.y));
      }
    }
    b.append(n, t);
  }

  /** The modes that live on the Other Game Modes screen: every one except Tournament and 1 vs 1 Battle, each with its own action. */
  private otherModes(): { id: string; name: string; text: string; image?: string; go: () => void }[] {
    const out: { id: string; name: string; text: string; image?: string; go: () => void }[] = [];
    if (modeEnabled('2v2'))
      out.push({
        id: '2v2',
        name: '2 vs 2',
        text: this.lore('mode:2v2:desc', MODE_TEXT['2v2']!.text),
        image: squadCard,
        go: () => this.openSelect('squad'),
      });
    if (modeEnabled('4v4'))
      out.push({
        id: '4v4',
        name: '4 vs 4',
        text: this.lore('mode:4v4:desc', MODE_TEXT['4v4']!.text),
        image: fourVsFourCard,
        go: () => this.openFourVsFour(),
      });
    if (modeEnabled('boss'))
      out.push({
        id: 'boss',
        name: 'Boss Battle',
        text: this.lore('mode:boss:desc', MODE_TEXT.boss!.text),
        image: bossCard,
        go: () => this.openBoss(),
      });
    if (modeEnabled('3v3'))
      out.push({
        id: '3v3',
        name: 'Tag Team',
        text: this.lore('mode:3v3:desc', MODE_TEXT['3v3']!.text),
        image: tagTeamCard,
        go: () => this.openTagPick(),
      });
    // The fun modes (plan Phase 7): from the mode registry, after the competitive ones. Hide and Seek stays admin-only (owner spec 7.1).
    for (const m of visibleModes(this.o.isAdmin()).filter((x) => x.category === 'fun'))
      out.push({
        id: m.id,
        name: m.id === 'hide-seek' ? 'Hide and Seek Nightmare (admin)' : m.title,
        text: this.lore(`mode:${m.id}:desc`, MODE_TEXT[m.id]?.text ?? ''),
        image:
          m.id === 'hide-seek'
            ? hideSeekCard
            : m.id === 'parkour'
              ? parkourCard
              : m.id === 'survival'
                ? survivalCard
                : undefined,
        go: () => {
          if (m.id === 'hide-seek') this.o.startHideSeek();
          else this.openSelect(m.id === 'parkour' ? 'parkour' : 'survival');
        },
      });
    return out;
  }

  /**
   * Game Modes (owner, 09/12/2026): Tournament is the featured mode and fills the whole left side; on the right, 1 vs 1 Battle on top and an Other Game Modes
   * entry below it, which opens its own screen with every remaining mode. On a phone the three stack, Tournament first.
   */
  private buildModes(sec: HTMLElement): void {
    sec.append(el('h2', 'fe-h fe-screen-title', 'GAME MODES'));
    const hub = el('div', 'fe-hub');
    if (modeEnabled('tournament'))
      hub.append(
        this.modeCard(
          'tournament',
          'Tournament',
          this.lore('mode:tournament:desc', MODE_TEXT.tournament!.text),
          () => this.openSelect('tournament'),
          tournamentCard,
          ' fe-feature fe-hub-tournament',
        ),
      );
    const side = el('div', 'fe-hub-side');
    if (modeEnabled('battle'))
      side.append(
        this.modeCard(
          'battle',
          '1 vs 1 Battle',
          this.lore('mode:battle:desc', MODE_TEXT.battle!.text),
          () => this.openSelect('battle'),
          battleCard,
          ' fe-hub-battle',
        ),
      );
    const others = this.otherModes();
    if (others.length > 0) {
      const more = this.modeCard(
        'more',
        'Other Game Modes',
        `${others.map((o) => o.name.replace(' (admin)', '')).join(', ')}.`,
        () => this.show('more'),
        others[0]?.image,
        ' fe-hub-more',
      );
      // It is a door to a screen, not a mode of its own: no mode category (its picture and words are still editable).
      more.dataset.category = 'more';
      more.append(el('span', 'fe-more-count', `${others.length} modes`));
      side.append(more);
    }
    hub.append(side);
    sec.append(hub);
    const row = el('div', 'fe-row');
    row.append(button('fe-back', 'Back', () => this.show('title')));
    this.editToggle(row);
    if (this.resume) {
      const go = this.resume;
      row.append(button('fe-go fe-resume', 'Resume tournament', go));
    }
    sec.append(row);
  }

  /** Every other game mode in a tidy grid: its picture, its name and what it is, each a large tap target. */
  private buildMore(sec: HTMLElement): void {
    sec.append(el('h2', 'fe-h fe-screen-title', 'OTHER GAME MODES'));
    const grid = el('div', 'fe-more-grid');
    for (const m of this.otherModes()) {
      const b = this.modeCard(m.id, m.name, m.text, m.go, m.image, ' fe-mode-tile');
      grid.append(b);
    }
    sec.append(grid);
    const row = el('div', 'fe-row');
    row.append(button('fe-back', 'Back', () => this.back()));
    this.editToggle(row);
    sec.append(row);
  }

  /** Open the screen a button is on, with editing on and that button picked (from the Admin Console's Menu Buttons list). */
  startEditing(id: string, screen: FrontScreen): void {
    const ed = this.editor;
    if (!ed) return;
    this.setOpen(true, screen);
    void ed.setActive(true).then(() => ed.select(id));
  }

  /** Admins get an Edit buttons switch on the screens whose cards can be customised (title, description, picture, placement). */
  private editToggle(row: HTMLElement): void {
    const ed = this.editor;
    if (!ed || !this.o.isAdmin()) return;
    const b = button(
      'fe-keys fe-edit-buttons',
      ed.active ? 'Stop editing' : 'Edit buttons',
      () => void ed.setActive(!ed.active),
    );
    row.append(b);
  }

  /** The team screen's picks (fighter ids, in order) and how far its roster is scrolled. */
  private picks: string[] = [];
  private poolScroll = 0;
  private readonly setups = new SetupMemory(browserStorage());
  private readonly fourSetup: FourVsFourScreen;
  private readonly bossSetup: BossScreen;

  /** Boss Battle (owner, 17/12/2026): its own selection screen over the Game Modes screen; it starts the same battle page as the 1 vs 1 panel did. */
  private openBoss(): void {
    this.bossSetup.open({
      fighters: this.o.fighters.map((f) => ({ id: f.id, name: this.names.get(f.id) ?? f.name, colour: f.colour })),
      portraits: this.portraits,
      arenas: this.arenaList(),
      difficulties: this.o.difficulties,
      last: { fighter: this.choice.fighter, arena: this.pickedArena(), difficulty: this.choice.difficulty },
      start: (s: BossSetup) =>
        this.o.startBattle({
          fighter: s.fighter,
          opponent: s.boss,
          arena: s.arena,
          difficulty: s.difficulty,
          watch: false,
          boss: s.role === 'boss' ? (s.rival ? 'both' : 'player') : true,
          ...(s.ally ? { ally: s.ally } : {}),
        }),
      onOpenChange: () => {},
    });
  }

  /** 4 vs 4 (owner, 17/12/2026): the team setup overlay over the Game Modes screen. */
  private openFourVsFour(): void {
    this.fourSetup.open({
      fighters: this.o.fighters.map((f) => ({ id: f.id, name: this.names.get(f.id) ?? f.name, colour: f.colour })),
      portraits: this.portraits,
      arenas: this.arenaList(),
      difficulties: this.o.difficulties,
      last: { fighter: this.choice.fighter, arena: this.pickedArena(), difficulty: this.choice.difficulty },
      saved: this.setups.value.four,
      save: (four) => this.setups.save({ four }),
      start: (setup) => this.o.startFourVFour(setup),
      onOpenChange: () => {},
    });
  }

  /** The Team screen serves Tag Team (pick your three) and 2 vs 2 (pick your partner), both from the whole roster. */
  private teamFor: 'tag' | 'partner' = 'tag';
  private partnerFoes: [string, string] = ['', ''];

  private face(id: string): HTMLElement {
    const img = pictureElement(this.portraits.get(id), 'fe-team-face');
    img.alt = this.names.get(id) ?? id;
    img.dataset.face = id;
    return img;
  }

  private buildTeam(sec: HTMLElement): void {
    const partner = this.teamFor === 'partner';
    const max = partner ? 1 : TEAM.size;
    sec.append(el('h2', 'fe-h fe-screen-title', partner ? '2 VS 2 · PICK YOUR PARTNER' : 'TAG TEAM · PICK YOUR TEAM'));
    sec.append(
      el(
        'p',
        'fe-team-hint',
        partner
          ? 'Pick the fighter beside you. Your pair fights two opponents, all four in the arena at once.'
          : 'Pick three fighters, in the order they fight. In the fight, Tag swaps in your next teammate; resting fighters slowly recover. Knock out all three of theirs to win.',
      ),
    );
    const pool = el('div', 'fe-team-pool');
    for (const f of this.o.fighters) {
      const tile = button('fe-tile', '', () => {
        const at = this.picks.indexOf(f.id);
        if (at >= 0) this.picks.splice(at, 1);
        else if (partner) this.picks = [f.id];
        else if (this.picks.length < max) this.picks.push(f.id);
        this.setups.save(partner ? { ally: this.picks[0] ?? null } : { tagTeam: this.picks });
        this.poolScroll = pool.scrollTop;
        this.show('team');
      });
      tile.classList.add('fe-team-tile');
      tile.dataset.fighter = f.id;
      tile.style.setProperty('--tile', accentColour(f.colour));
      const order = this.picks.indexOf(f.id);
      if (order >= 0) {
        tile.classList.add('selected');
        tile.append(el('span', 'fe-pick', String(order + 1)));
      }
      const img = pictureElement(this.portraits.get(f.id), 'fe-tile-face');
      img.dataset.face = f.id;
      tile.append(img, el('span', 'fe-tile-name', this.names.get(f.id) ?? f.name));
      pool.append(tile);
    }
    const scroll = this.poolScroll;
    requestAnimationFrame(() => {
      pool.scrollTop = scroll;
    });
    const row = el('div', 'fe-team-row');
    row.append(el('span', '', partner ? 'YOUR PARTNER' : 'YOUR TEAM'));
    for (let k = 0; k < max; k++) {
      const slot = el('span', 'fe-team-slot');
      const id = this.picks[k];
      if (id) slot.append(this.face(id));
      row.append(slot);
    }
    row.append(el('span', '', 'VS'));
    for (const id of partner ? this.partnerFoes : this.setups.value.tagFoes) {
      const slot = el('span', 'fe-team-slot fe-team-foe');
      slot.dataset.foe = id;
      slot.append(this.face(id));
      row.append(slot);
    }
    if (!partner)
      row.append(
        button('fe-chip fe-team-reroll', 'New opponents', () => {
          this.setups.save({ tagFoes: aiTeam(this.rosterIds(), Math.random) });
          this.show('team');
        }),
      );
    const bar = el('div', 'fe-sel-bar');
    if (!partner)
      bar.append(
        dropdownField(
          'Arena',
          'arena',
          this.arenaList(),
          () => this.pickedArena(),
          (v) => {
            this.choice.arena = v;
          },
        ),
        dropdownField(
          'Difficulty',
          'difficulty',
          this.o.difficulties,
          () => this.choice.difficulty,
          (v) => {
            this.choice.difficulty = v;
          },
        ),
      );
    const actions = el('div', 'fe-sel-actions');
    const fight = button('fe-go fe-fight fe-team-fight', 'FIGHT', () => {
      if (this.picks.length < max) return;
      if (partner) {
        this.o.startSquad({
          fighter: this.choice.fighter,
          arena: this.pickedArena(),
          difficulty: this.choice.difficulty,
          ally: this.picks[0]!,
          foes: this.partnerFoes,
          watch: this.setups.value.watch2v2,
        });
        return;
      }
      this.o.startTeam({
        team: [...this.picks],
        foes: this.setups.value.tagFoes,
        arena: this.pickedArena(),
        difficulty: this.choice.difficulty,
      });
    });
    fight.disabled = this.picks.length < max;
    actions.append(
      button('fe-back', 'Back', () => this.back()),
      fight,
    );
    bar.append(actions);
    sec.append(pool, row, bar);
  }

  private buildPractice(sec: HTMLElement): void {
    sec.append(el('h2', 'fe-h fe-screen-title', 'PRACTICE'));
    const list = el('div', 'fe-mode-list');
    const card = (id: string, name: string, text: string, onClick: () => void, image: string) => {
      const b = button('fe-mode', '', () => (this.editor?.active ? this.editor.select(id) : onClick()));
      b.dataset.practice = id;
      b.dataset.imageSlot = `mode:${id}`;
      b.dataset.builtin = image;
      registerBuiltIn(`mode:${id}`, image);
      const shown = pictureFor(`mode:${id}`, image);
      b.style.backgroundImage = shown ? `url("${shown}")` : '';
      this.decorate(b, id, name, text);
      list.append(b);
    };
    card(
      'tutorial',
      'Tutorial',
      this.lore('mode:tutorial:desc', MODE_TEXT.tutorial!.text),
      () => this.o.startTutorial(),
      tutorialCard,
    );
    card(
      'open-zone',
      'Open Zone',
      this.lore('mode:open-zone:desc', MODE_TEXT['open-zone']!.text),
      () => this.openSelect('practice'),
      openZoneCard,
    );
    sec.append(list);
    const row = el('div', 'fe-row');
    row.append(
      button('fe-back', 'Back', () => this.show('title')),
      button('fe-keys', 'Change Fighter Keybinds', () => this.o.openFighterControls(this.choice.fighter)),
    );
    this.editToggle(row);
    sec.append(row);
  }

  /**
   * The fighter's abilities on the select screen (master plan B14, owner 18/11/2026): a short row for
   * each (picture, name, key); the numbers and the how-to open on a board only when it is clicked, and
   * the board closes again. The four equipped abilities and the ultimate come first, then those on
   * the bench as available alternatives (never locked). Any equipped ability can be swapped for an
   * alternative, with its Swap button (which asks for which, when there are several) or by dragging the two onto each other.
   */
  private buildAbilityList(fighterId: string, sheet: FighterSheet): HTMLElement {
    const list = el('div', 'fe-abilities');
    const board = el('div', 'fe-ab-board');
    board.hidden = true;
    board.setAttribute('role', 'dialog');
    board.setAttribute('aria-modal', 'false');
    const closeBoard = () => {
      board.hidden = true;
      for (const r of list.querySelectorAll('.fe-ab.open')) r.classList.remove('open');
      document.removeEventListener('keydown', onKey, true);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      closeBoard();
    };
    const openBoard = (a: SheetAbility, row: HTMLElement) => {
      board.replaceChildren();
      const head = el('div', 'fe-ab-board-head');
      const pic = el('span', 'fe-ab-icon');
      const svg = a.icon ? abilityIcon(a.icon) : null;
      if (svg) pic.innerHTML = svg;
      const title = el('strong', 'fe-ab-board-title', a.name);
      if (a.slot === 'ult') title.prepend(el('span', 'fe-ab-tag', 'ULTIMATE'));
      if (a.alternative) title.prepend(el('span', 'fe-ab-tag', 'ALTERNATIVE'));
      const close = button('fe-ab-close', '✕', closeBoard);
      close.setAttribute('aria-label', 'Close');
      head.append(pic, title, close);
      const dl = el('dl', 'fe-ab-stats');
      for (const st of a.stats) dl.append(el('dt', '', st.label), el('dd', '', st.value));
      const how = el('p', 'fe-ab-how');
      how.append(el('strong', '', 'How to use: '), a.howTo);
      board.append(head, el('p', 'fe-ab-board-desc', a.description), dl, how);
      board.hidden = false;
      for (const r of list.querySelectorAll('.fe-ab.open')) r.classList.remove('open');
      row.classList.add('open');
      document.addEventListener('keydown', onKey, true);
    };

    const normal = sheet.abilities.filter((a) => a.slot !== 'combo' && a.slot !== 'heavy');
    const spares = normal.filter((a) => a.alternative);
    const alternative = spares[0];
    const swapSlot = (slot: NormalSlot, spare: SheetAbility) => {
      this.o.swapAbility(fighterId, slot, spare.id);
      this.show('select');
    };
    let dragging: SheetAbility | null = null;
    for (const a of normal) {
      const isNormal = a.slot !== 'ult' && a.slot !== 'passive' && !a.alternative;
      const row = el('div', `fe-ab${a.slot === 'ult' ? ' fe-ult' : ''}${a.alternative ? ' fe-alt' : ''}`);
      row.dataset.ability = a.alternative ? 'alt' : a.slot;
      if (a.alternative) row.dataset.alternative = 'true';
      row.tabIndex = 0;
      row.setAttribute('role', 'button');
      const icon = el('span', 'fe-ab-icon');
      const svg = a.icon ? abilityIcon(a.icon) : null;
      if (svg) icon.innerHTML = svg;
      const name = el('strong', 'fe-ab-name', a.name);
      if (a.slot === 'ult') name.prepend(el('span', 'fe-ab-tag', 'ULTIMATE'));
      if (a.slot === 'passive') name.prepend(el('span', 'fe-ab-tag', 'PASSIVE'));
      if (a.alternative) name.prepend(el('span', 'fe-ab-tag', 'ALTERNATIVE'));
      const words = el('div', 'fe-ab-words');
      words.append(name);
      row.append(icon, words);
      if (a.slot !== 'ult' && a.slot !== 'passive' && !a.alternative) row.append(el('kbd', 'fe-ab-key', a.key));
      row.addEventListener('click', (e) => {
        if ((e.target as HTMLElement).closest('.fe-ab-swap')) return;
        openBoard(a, row);
      });
      row.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openBoard(a, row);
        }
      });
      if (alternative && (isNormal || a.alternative)) {
        // Swap is offered on every equipped ability, so the player chooses which one gives way; on the
        // alternative it points the player at them.
        if (isNormal) {
          const btn = button('fe-ab-swap', 'Swap', () =>
            spares.length > 1
              ? this.o.customize(fighterId, () => this.show('select'))
              : swapSlot(a.slot as NormalSlot, alternative),
          );
          btn.title = `Swap ${a.name} for ${spares.length > 1 ? 'another ability' : alternative.name}`;
          btn.setAttribute('aria-label', btn.title);
          btn.dataset.swap = a.slot;
          row.append(btn);
        } else {
          row.append(el('span', 'fe-ab-hint', 'Swap it in for any ability above'));
        }
        row.draggable = true;
        row.addEventListener('dragstart', (e) => {
          dragging = a;
          e.dataTransfer?.setData('text/plain', a.name);
          row.classList.add('dragging');
        });
        row.addEventListener('dragend', () => {
          dragging = null;
          row.classList.remove('dragging');
        });
        row.addEventListener('dragover', (e) => {
          if (dragging && Boolean(dragging.alternative) !== Boolean(a.alternative)) e.preventDefault();
        });
        row.addEventListener('drop', (e) => {
          e.preventDefault();
          if (!dragging || Boolean(dragging.alternative) === Boolean(a.alternative)) return;
          const [spare, slot] = a.alternative ? [a, dragging.slot] : [dragging, a.slot];
          swapSlot(slot as NormalSlot, spare);
        });
      }
      list.append(row);
    }
    list.append(board);
    return list;
  }

  private buildSelect(sec: HTMLElement): void {
    const f = this.o.fighters.find((x) => x.id === this.choice.fighter) ?? this.o.fighters[0];
    if (!f) return;
    sec.style.setProperty('--fighter', accentColour(f.colour));
    const head = el('header', 'fe-sel-head');
    head.append(
      el(
        'h2',
        'fe-h',
        this.selectFor === 'online'
          ? (this.onlinePick?.title ?? 'CHOOSE YOUR FIGHTER')
          : this.selectFor === 'practice'
            ? 'OPEN ZONE'
            : this.selectFor === 'battle'
              ? '1 VS 1 BATTLE'
              : this.selectFor === 'survival'
                ? 'ZOMBIE SURVIVAL'
                : this.selectFor === 'parkour'
                  ? 'PARKOUR CHALLENGE'
                  : 'SELECT YOUR FIGHTER',
      ),
    );
    const who = el('div', 'fe-who');
    who.append(el('span', 'fe-player-label', 'PLAYER'), el('strong', '', displayName(this.o.playerName() ?? 'Player')));
    this.makeNameEditable(who);
    // Keybinds for the fighter being looked at: in the header, tinted with that fighter's colour.
    const keys = button('fe-keys fe-keys-head', '', () => this.o.openFighterControls(this.choice.fighter));
    keys.append(el('span', 'fe-keys-icon', '⌨'), el('span', 'fe-keys-text', 'Fighter Keybinds'));
    keys.title = `Change ${this.names.get(f.id) ?? f.name}'s keybinds`;
    head.append(keys, who);

    // The information beside the fighter (owner: name and title, story and style, stats,
    // four abilities and the ultimate), updated the moment another fighter is picked.
    const info = el('div', 'fe-sel-info');
    const pres = this.o.presentation(f.id);
    info.append(el('h3', 'fe-sel-name', this.names.get(f.id) ?? f.name));
    if (pres) info.append(el('div', 'fe-sel-title', pres.title));
    if (pres) info.append(el('p', 'fe-sel-style', pres.style));
    // The lore has its own screen (owner, 02/12/2026): a button here opens it with the fighter's portrait, so the ability list keeps its room.
    const loreBtn = button('fe-lore-btn', '📖 Lore', () => this.openLore(f.id, pres?.title ?? ''));
    info.append(loreBtn);
    const sheet = this.o.sheetFor(f.id);
    if (sheet) {
      const stats = el('div', 'fe-stats');
      for (const k of RATING_KEYS) {
        const v = displayedRating(sheet.ratings[k]);
        const row = el('div', 'fe-stat');
        row.dataset.stat = k;
        const track = el('span', 'fe-stat-track');
        const fill = el('span', 'fe-stat-fill');
        fill.style.width = `${ratingBarPercent(v)}%`;
        track.append(fill);
        row.append(el('span', 'fe-stat-label', RATING_LABELS[k]), track, el('b', '', String(v)));
        stats.append(row);
      }
      info.append(stats);
      if (sheet.clash) {
        // Weight and Clash advantage: from the real Clash formula (a baseline, never a guaranteed win).
        const c = sheet.clash;
        const line = el(
          'p',
          'fe-clash',
          `Weight ${c.weightKg} kg · ${c.style} · Clash advantage #${c.rank} of ${c.of} (x${c.factor.toFixed(2)})`,
        );
        const top = el('details', 'fe-clash-top');
        top.append(el('summary', '', 'Top Clash advantage (baseline, not a guarantee)'));
        const ol = el('ol', '');
        for (const t of c.top)
          ol.append(
            el('li', '', `${this.names.get(t.id) ?? t.id}: ${t.weightKg} kg, ${t.style}, x${t.factor.toFixed(2)}`),
          );
        top.append(ol);
        info.append(line, top);
      }
      info.append(this.buildAbilityList(f.id, sheet));
    }

    const stage = el('div', 'fe-sel-stage');
    // A dark fighter colour (Goliath's bronze) would fade into the backdrop at the usual glow strength, so it gets a stronger halo (owner, 04/12/2026).
    const glow = el('div', 'fe-sel-glow');
    if (isDarkColour(f.colour)) glow.classList.add('dark');
    // Asked for first: a picture made ahead is then already in the box when it is built.
    this.showStance?.(f.id);
    stage.append(glow, this.model(f.id));

    const roster = el('div', 'fe-roster');
    for (const r of this.o.fighters) {
      const taken = this.onlinePick?.taken.has(r.id) ?? false;
      const tile = button('fe-tile', '', () => {
        if (taken) return;
        this.choice.fighter = r.id;
        this.show('select');
      });
      tile.dataset.fighter = r.id;
      tile.style.setProperty('--tile', accentColour(r.colour));
      if (r.id === f.id) tile.classList.add('selected');
      if (taken) {
        tile.classList.add('taken');
        tile.setAttribute('aria-disabled', 'true');
      }
      const img = pictureElement(this.portraits.get(r.id), 'fe-tile-face');
      img.dataset.face = r.id;
      tile.append(img, el('span', 'fe-tile-name', this.names.get(r.id) ?? r.name));
      roster.append(tile);
    }
    // Keep the chosen fighter in view when the picker has scrolled rows away.
    const keep = this.keptRosterScroll;
    requestAnimationFrame(() => {
      if (keep !== null) {
        roster.scrollTo({ top: keep, behavior: 'instant' });
        return;
      }
      const chosen = roster.querySelector<HTMLElement>('.fe-tile.selected');
      if (chosen) roster.scrollTo({ top: Math.max(0, chosen.offsetTop - roster.offsetTop - 3), behavior: 'instant' });
    });

    const bar = el('div', 'fe-sel-bar');
    if (this.selectFor === 'parkour')
      bar.append(
        dropdownField(
          'Course',
          'course',
          this.o.courses.map((c) => ({ id: c.id, name: c.name })),
          () => this.choice.course,
          (v) => {
            this.choice.course = v;
          },
          true,
        ),
      );
    else if (this.selectFor === 'tournament')
      bar.append(
        dropdownField(
          'Arena',
          'arena',
          this.arenaList().map((a) => ({ id: a.id, name: a.name })),
          () => this.pickedArena(),
          (v) => {
            this.choice.arena = v;
          },
          true,
        ),
      );
    if (this.selectFor === 'practice') {
      bar.append(
        dropdownField(
          'Opponent',
          'opponent',
          this.o.opponents.map((d) => ({ id: d.id, name: d.name })),
          () => this.choice.opponent,
          (v) => {
            this.choice.opponent = v;
          },
          true,
        ),
      );
    } else if (this.selectFor === 'battle') {
      // Fight (you control your fighter against one opponent) or Spectate (two fighters, both AI): the second pick is the opponent either way.
      const modes = [
        { id: 'fight', name: 'Fight' },
        { id: 'watch', name: 'Spectate' },
      ];
      const second = el('div', 'fe-battle-second');
      const paintSecond = (): void => {
        second.replaceChildren(
          dropdownField(
            this.choice.spectate ? 'Second fighter' : 'Opponent',
            'opponent',
            this.o.fighters.map((f) => ({ id: f.id, name: f.name })),
            () => this.choice.opponent,
            (v) => {
              this.choice.opponent = v;
            },
            true,
          ),
        );
      };
      bar.append(
        dropdownField(
          'Mode',
          'battlemode',
          modes,
          () => (this.choice.spectate ? 'watch' : 'fight'),
          (v) => {
            this.choice.spectate = v === 'watch';
            // Watching the AI play: default to Expert (owner, 08/12/2026); the player can still pick another level.
            const expert = this.o.difficulties.find((d) => d.id === 'expert');
            if (this.choice.spectate && expert && this.choice.difficulty !== expert.id) {
              this.choice.difficulty = expert.id;
              this.refresh();
              return;
            }
            this.refresh();
          },
        ),
        second,
      );
      paintSecond();
    }
    if (this.selectFor !== 'online' && this.selectFor !== 'parkour')
      bar.append(
        dropdownField(
          'Difficulty',
          'difficulty',
          this.o.difficulties.map((d) => ({ id: d.id, name: d.name })),
          () => this.choice.difficulty,
          (v) => {
            this.choice.difficulty = v;
          },
          true,
        ),
      );
    if (this.selectFor === 'survival')
      bar.append(
        dropdownField(
          'Length',
          'length',
          [
            { id: 'waves', name: '10 Waves' },
            { id: 'endless', name: 'Endless' },
          ],
          () => (this.choice.endless ? 'endless' : 'waves'),
          (v) => {
            this.choice.endless = v === 'endless';
          },
        ),
      );
    const sizes = tournamentSizes(this.o.isAdmin());
    if (this.selectFor === 'tournament' && sizes.length > 1)
      bar.append(
        dropdownField(
          'Bracket',
          'bracket',
          sizes.map((n) => ({ id: String(n), name: `${n} fighters` })),
          () => String(this.choice.size),
          (v) => {
            this.choice.size = Number(v);
          },
          true,
        ),
      );
    // Difficulty first, then the Spectate switch (owner, 03/12/2026).
    if (this.selectFor === 'tournament') bar.append(this.spectateToggle());
    if (this.selectFor === 'squad') this.buildSquadOptions(bar);
    const actions = el('div', 'fe-sel-actions');
    actions.append(
      button('fe-back', 'Back', () => this.back()),
      ...(this.selectFor === 'tournament'
        ? [button('fe-back fe-scoreboard', 'Scoreboard', () => this.openScoreboard())]
        : []),
      // Open Zone (owner, 25/12/2026): which abilities this fighter goes in with.
      ...(this.selectFor === 'practice' && sheet?.abilities.some((a) => a.alternative)
        ? [
            button('fe-back fe-customize', 'Customize Abilities', () =>
              this.o.customize(f.id, () => this.show('select')),
            ),
          ]
        : []),
      this.selectFor === 'online'
        ? button('fe-go fe-fight fe-select-ok', 'SELECT', () => this.finishOnlinePick(this.choice.fighter))
        : this.selectFor === 'survival'
          ? button('fe-go fe-fight fe-survival-go', 'START', () =>
              this.chooseArena(() =>
                this.o.startSurvival({
                  fighter: this.choice.fighter,
                  arena: this.pickedArena(),
                  difficulty: this.choice.difficulty,
                  endless: this.choice.endless,
                }),
              ),
            )
          : this.selectFor === 'parkour'
            ? button('fe-go fe-fight fe-parkour-go', 'START', () =>
                this.o.startParkour({ fighter: this.choice.fighter, course: this.choice.course }),
              )
            : this.selectFor === 'battle'
              ? button('fe-go fe-fight fe-battle-go', this.choice.spectate ? 'WATCH' : 'FIGHT', () =>
                  this.chooseArena(() =>
                    this.o.startBattle({
                      fighter: this.choice.fighter,
                      opponent: this.choice.opponent,
                      arena: this.pickedArena(),
                      difficulty: this.choice.difficulty,
                      watch: this.choice.spectate,
                    }),
                  ),
                )
              : this.selectFor === 'tournament'
                ? button('fe-go fe-fight', 'FIGHT', () => this.startTournamentSetup())
                : this.selectFor === 'squad'
                  ? button('fe-go fe-fight fe-squad-go', this.setups.value.watch2v2 ? 'WATCH' : 'FIGHT', () =>
                      this.chooseArena(() => this.startSquadSetup()),
                    )
                  : button('fe-go fe-fight fe-enter', 'ENTER', () =>
                      this.chooseArena(() =>
                        this.o.startPractice({
                          fighter: this.choice.fighter,
                          arena: this.pickedArena(),
                          opponent: this.choice.opponent,
                          difficulty: this.choice.difficulty,
                          fightBack: this.choice.fightBack,
                          dummyActive: this.choice.dummyActive,
                        }),
                      ),
                    ),
    );
    bar.append(actions);
    sec.append(head, info, stage, roster, bar);
  }

  /** Fight: the administrator ticks the line-up first (owner, 24/12/2026); everyone else goes straight to the draw. */
  private startTournamentSetup(): void {
    const sizes = tournamentSizes(this.o.isAdmin());
    const size = sizes.includes(this.choice.size) ? this.choice.size : sizes[0]!;
    // With no more fighters than places everyone takes part, so there is nobody to tick.
    if (!this.o.isAdmin() || this.o.fighters.length <= size) {
      this.o.startTournament({ ...this.choice, size });
      return;
    }
    openEntrantPicker(this.root, {
      fighters: this.o.fighters.map((f) => ({ id: f.id, name: this.names.get(f.id) ?? f.name })),
      player: this.choice.fighter,
      size,
      face: (id) => this.portraits.get(id),
      onStart: (entrants) => this.o.startTournament({ ...this.choice, size, entrants }),
    });
  }

  /** 2 vs 2 on the select screen: fight or watch, and random or chosen teams. */
  private buildSquadOptions(bar: HTMLElement): void {
    const box = el('div', 'fe-squad');
    const offered = this.rosterIds();
    const everyone = offered.map((id) => ({
      id,
      name: this.names.get(id) ?? this.o.fighters.find((f) => f.id === id)?.name ?? id,
    }));
    bar.append(
      dropdownField(
        'Mode',
        'squadmode',
        [
          { id: 'fight', name: 'Fight' },
          { id: 'watch', name: 'Spectate' },
        ],
        () => (this.setups.value.watch2v2 ? 'watch' : 'fight'),
        (v) => {
          this.setups.save({ watch2v2: v === 'watch' });
          // Watching the AI play: default to Expert, like 1 vs 1 and 4 vs 4.
          if (v === 'watch' && this.o.difficulties.some((d) => d.id === 'expert')) this.choice.difficulty = 'expert';
          this.refresh();
        },
      ),
      box,
    );
    const random = this.setups.value.random2v2;
    const toggle = el('div', 'fe-chips fe-squad-toggle');
    const chip = switchButton({
      label: 'Random picks',
      get: () => this.setups.value.random2v2,
      set: (on) => {
        this.setups.save({ random2v2: on });
        this.refresh();
      },
    });
    chip.dataset.squadRandom = '';
    toggle.append(chip);
    box.append(toggle);
    if (random) {
      if (this.setups.value.foes2v2)
        box.append(
          button('fe-chip fe-squad-reroll', 'New random teams', () => {
            this.setups.save({ foes2v2: null, ally: null });
            this.refresh();
          }),
        );
      return;
    }
    const foes = this.squadFoes();
    const choose = el('div', 'fe-squad-choose');
    for (const at of [0, 1] as const)
      choose.append(
        dropdownField(
          `Opponent ${at + 1}`,
          `foe${at + 1}`,
          everyone,
          () => this.squadFoes()[at],
          (v) => {
            const next: [string, string] = [...this.squadFoes()];
            next[at] = v;
            this.setups.save({ foes2v2: next });
          },
        ),
      );
    this.setups.save({ foes2v2: foes });
    box.append(choose);
  }

  /** The 2 vs 2 opponents as they stand: the saved pair while both are still on offer, otherwise a new random pair (duplicates allowed). */
  private squadFoes(): [string, string] {
    const offered = this.rosterIds();
    const saved = this.setups.value.foes2v2;
    if (saved?.every((id) => offered.includes(id))) return [saved[0], saved[1]];
    const any = (): string => offered[Math.floor(Math.random() * offered.length)]!;
    const foes: [string, string] = [any(), any()];
    this.setups.save({ foes2v2: foes });
    return foes;
  }

  /** Random picks go straight to the fight with the same teams as last time; chosen picks go on to the partner screen. */
  private startSquadSetup(): void {
    const offered = this.rosterIds();
    const foes = this.squadFoes();
    const saved = this.setups.value.ally;
    const ally = saved && offered.includes(saved) ? saved : null;
    if (this.setups.value.random2v2) {
      const partner = ally ?? offered[Math.floor(Math.random() * offered.length)]!;
      this.setups.save({ ally: partner });
      this.o.startSquad({
        fighter: this.choice.fighter,
        arena: this.pickedArena(),
        difficulty: this.choice.difficulty,
        ally: partner,
        foes,
        watch: this.setups.value.watch2v2,
      });
      return;
    }
    this.partnerFoes = foes;
    this.picks = ally ? [ally] : [];
    this.teamFor = 'partner';
    this.show('team');
  }

  /**
   * Arena Selection (owner, 18/12/2026): after the fighter is picked in a single-player mode, the arena is picked from picture cards;
   * choosing one runs `go` (the fight the fighter select asked for). With one arena on offer there is nothing to choose, so `go` runs at once.
   */
  private chooseArena(go: () => void): void {
    if (this.arenaList().length < 2) {
      go();
      return;
    }
    this.afterArena = go;
    this.show('arena');
  }

  private buildArena(sec: HTMLElement): void {
    const head = el('div', 'fe-arena-head');
    head.append(el('h2', 'fe-screen-title', 'Choose Your Arena'));
    const grid = el('div', 'fe-arena-grid');
    grid.setAttribute('role', 'listbox');
    grid.setAttribute('aria-label', 'Arenas');
    const picked = this.pickedArena();
    for (const a of this.arenaList()) {
      const card = el('button', `fe-arena-card${a.id === picked ? ' selected' : ''}`);
      card.type = 'button';
      card.dataset.arena = a.id;
      card.setAttribute('role', 'option');
      card.setAttribute('aria-label', a.name);
      const frame = el('span', 'fe-arena-frame');
      const url = this.arenaPictures.get(a.id);
      const img = pictureElement(url, 'fe-arena-img');
      img.dataset.arenaPicture = a.id;
      img.draggable = false;
      if (url) card.classList.add('has-picture');
      frame.append(img);
      card.append(frame, el('span', 'fe-arena-name', a.name));
      // Clicking an arena only highlights it; the Select button confirms (owner, 20/12/2026), so a stray tap never starts a fight.
      card.addEventListener('click', () => {
        this.choice.arena = a.id;
        for (const c of grid.querySelectorAll<HTMLElement>('.fe-arena-card')) {
          const on = c === card;
          c.classList.toggle('selected', on);
          c.setAttribute('aria-selected', String(on));
        }
      });
      card.setAttribute('aria-selected', String(a.id === picked));
      grid.append(card);
    }
    const actions = el('div', 'fe-sel-actions fe-arena-actions');
    let confirmed = false;
    const confirm = button('fe-go fe-fight fe-arena-select', 'SELECT', () => {
      // One confirmation only: a double tap must not start the next step twice.
      if (confirmed) return;
      confirmed = true;
      const go = this.afterArena;
      this.afterArena = null;
      go?.();
    });
    actions.append(
      button('fe-back', 'Back', () => this.back()),
      confirm,
    );
    sec.append(head, grid, actions);
  }

  /** "Spectate" (T4): back this fighter and watch the AI play it through the tournament. */
  private spectateToggle(): HTMLElement {
    const wrap = el('div', 'fe-chips fe-spectate');
    const sw = switchButton({
      label: 'Spectate',
      get: () => this.choice.spectate,
      set: (on) => {
        this.choice.spectate = on;
        // Watching the AI play: default to Expert (owner, 08/12/2026); the player can still pick another level afterwards.
        const expert = this.o.difficulties.find((d) => d.id === 'expert');
        if (on && expert && this.choice.difficulty !== expert.id) {
          this.choice.difficulty = expert.id;
          this.refresh();
        }
      },
    });
    sw.dataset.spectate = '';
    wrap.append(sw);
    return wrap;
  }

  /** The tournament scoreboard over fighter select: finished tournaments plus the matches already decided in one under way. */
  private openScoreboard(): void {
    this.root.querySelector('.tn-board')?.remove();
    const saved = loadTournament();
    const stored = loadStats();
    const board: HTMLElement = tournamentBoard({
      title: 'SCOREBOARD',
      book: saved ? liveBook(stored, saved.state) : stored,
      roster: this.o.fighters.map((f) => f.id),
      name: (id) => this.names.get(id) ?? id,
      face: (id) => this.scoreboardFace(id),
      ...(saved && !saved.state.champion ? { state: saved.state } : {}),
      close: () => board.remove(),
    });
    this.root.appendChild(board);
  }

  private scoreboardFace(id: string): HTMLElement {
    const box = el('span', 'tn-face');
    const url = this.portraits.get(id);
    if (url) box.appendChild(pictureElement(url, ''));
    return box;
  }

  /** The lore screen: the fighter's portrait beside the whole story, over the fighter screen (Close returns to it). */
  private openLore(id: string, title: string): void {
    const f = this.o.fighters.find((x) => x.id === id);
    if (!f) return;
    this.root.querySelector('.fe-lore')?.remove();
    const box = el('div', 'fe-lore');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', `${this.names.get(id) ?? f.name} lore`);
    const card = el('div', 'fe-lore-card');
    card.style.setProperty('--fighter', accentColour(f.colour));
    const img = pictureElement(this.portraits.get(id), 'fe-lore-portrait');
    img.dataset.face = id;
    const text = el('div', 'fe-lore-text');
    text.append(el('h3', 'fe-lore-name', this.names.get(id) ?? f.name));
    if (title) text.append(el('div', 'fe-lore-title', title));
    text.append(el('p', 'fe-lore-story', f.blurb));
    const close = button('fe-go fe-lore-close', 'Close', () => box.remove());
    text.append(close);
    card.append(img, text);
    box.append(card);
    box.addEventListener('click', (e) => {
      if (e.target === box) box.remove();
    });
    this.root.append(box);
  }

  private lore(key: string, fallback: string): string {
    return this.o.loreText ? this.o.loreText(key, fallback) : fallback;
  }

  private quit(): void {
    quitGame();
  }

  /** The fighter, large, in its select stance (or its portrait until the stance is drawn). */
  private model(id: string): HTMLElement {
    const m = el('div', 'fe-model');
    m.dataset.model = id;
    const f = this.o.fighters.find((x) => x.id === id);
    if (f) m.style.setProperty('--fighter', accentColour(f.colour));
    const strip = this.strips.get(id);
    if (strip) this.play(m, id, strip);
    return m;
  }
}

/** Show a ready-made routine on a model box: the still now, the moving picture the moment it can be drawn, so the box is never empty. */
function playFilm(m: HTMLElement, s: StanceFilm, failed: () => void): void {
  m.style.aspectRatio = `${s.cellW} / ${s.cellH}`;
  m.replaceChildren(pictureElement(s.still, 'fe-film'));
  m.classList.add('ready');
  const loop = pictureElement(s.loop, 'fe-film');
  loop.decode().then(
    () => {
      m.replaceChildren(loop);
      m.classList.add('moving');
    },
    () => {
      if (m.isConnected) failed();
    },
  );
}

/** Play a stance strip on a model box. */
function playStrip(m: HTMLElement, s: StanceStrip): void {
  m.style.aspectRatio = `${s.cellW} / ${s.cellH}`;
  // The sheet is slid with transforms inside a clipping box, not by animating `background-position`: a transform animation runs on the compositor with
  // the sheet's texture already on the GPU, so no frame step repaints the page's main thread (owner, 06/12/2026: still laggy on a phone).
  let clip = m.querySelector<HTMLElement>(':scope > .fe-clip');
  m.querySelector(':scope > .fe-film')?.remove();
  if (!clip) {
    clip = el('div', 'fe-clip');
    const rows = el('div', 'fe-rows');
    rows.append(el('div', 'fe-strip'));
    clip.append(rows);
    m.append(clip);
  }
  const rowsBox = clip.firstElementChild as HTMLElement;
  const strip = rowsBox.firstElementChild as HTMLElement;
  const rows = s.frames / s.cols;
  strip.style.backgroundImage = `url(${s.url})`;
  strip.style.width = `${s.cols * 100}%`;
  rowsBox.style.height = `${rows * 100}%`;
  // One box steps down a row at a time while the one inside it runs along the row.
  strip.style.setProperty('--fe-end', `${-100 + 100 / s.cols}%`);
  rowsBox.style.setProperty('--fe-end', `${-100 + 100 / rows}%`);
  strip.style.animation = `fe-frames ${s.spanS / rows}s steps(${s.cols}, jump-none) infinite`;
  rowsBox.style.animation = rows > 1 ? `fe-rows ${s.spanS}s steps(${rows}, jump-none) infinite` : 'none';
  m.classList.add('ready');
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function button(cls: string, text: string, onClick: () => void): HTMLButtonElement {
  const b = el('button', cls, text || undefined);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

/** Relative brightness 0..1 of a #rrggbb colour (Rec. 709 luma of the sRGB values). */
function isDarkColour(hex: string): boolean {
  const n = Number.parseInt(hex.replace('#', ''), 16);
  if (!Number.isFinite(n)) return false;
  const luma = (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
  return luma < 0.45;
}
