import squadCard from '../../assets/ui/mode-2v2.webp?url';
import hideSeekCard from '../../assets/ui/mode-hide-seek.webp?url';
import openZoneCard from '../../assets/ui/mode-open-zone.webp?url';
import tagTeamCard from '../../assets/ui/mode-tag-team.webp?url';
import tournamentCard from '../../assets/ui/mode-tournament.webp?url';
import tutorialCard from '../../assets/ui/mode-tutorial.webp?url';
import titleArt from '../../assets/ui/title-menu.webp?url';
import type { NormalSlot } from '../abilities/loadout';
import { images, registerBuiltIn } from '../assets/image-store';
import { RATING_KEYS, RATING_LABELS } from '../characters/ratings';
import { MODES, modeEnabled, visibleModes } from '../modes/registry';
import { draftPool } from '../modes/team/team-battle';
import type { OnlineFightInfo } from '../online/online-client';
import type { NameCheck } from '../progression/player-name';
import { nameLength, PLAYER_NAME_MAX } from '../progression/player-name';
import { abilityIcon } from './ability-icons';
import { accentColour } from './accent-colour';
import type { FighterSheet, SheetAbility } from './fighter-sheet';
import type { MenuArena, MenuFighter, MenuOpponent } from './main-menu';
import { TOURNAMENT_SIZES } from './main-menu';
import { nameKeypad } from './name-keypad';
import { OnlineLobby } from './online-lobby';
import { quitGame } from './quit-game';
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

export type FrontScreen = 'title' | 'name' | 'modes' | 'practice' | 'select' | 'team';

export interface FighterPresentation {
  readonly title: string;
  readonly style: string;
}

/** A fighter's animated select stance (frames side by side, played back and forth). */
export interface StanceStrip {
  readonly url: string;
  readonly frames: number;
  readonly cellW: number;
  readonly cellH: number;
  readonly spanS: number;
}

/** 3 vs 3 (owner, 13/11/2026): the player's three, in order; the AI's team is drawn at random. */
export interface TeamSetup {
  readonly team: readonly string[];
  readonly arena: string;
  readonly difficulty: string;
}

/** Open Zone (owner, 13/11/2026): try any fighter against the dummy or an AI fighter. */
/** The built-in description of each mode card (editable as lore: `mode:<id>:desc`). */
export const MODE_TEXT: Readonly<Record<string, { name: string; text: string }>> = {
  tournament: {
    name: 'Tournament',
    text: 'A knockout bracket of 4 to 16 fighters. Win every round to be champion.',
  },
  '2v2': {
    name: '2 vs 2',
    text: 'Fight beside a partner against two opponents, all four in the arena at once. Pick your fighter; the partner and opponents are random or chosen.',
  },
  battle: {
    name: '1 vs 1 Battle',
    text: 'One fight, nothing else. Pick your fighter, then fight one opponent or spectate two fighters on their own.',
  },
  '3v3': {
    name: 'Tag Team',
    text: 'Pick three from a pool of five and tag-team against an opposing team.',
  },
  'hide-seek': {
    name: 'Hide and Seek Nightmare',
    text: 'Hide in a dark two-storey house for two minutes while Shroud hunts you. No fighting: stay quiet.',
  },
  parkour: {
    name: 'Parkour Challenge',
    text: 'Pick a fighter and race a course of platforms, gaps and crate walls against the clock. Run, jump and use your abilities; fall and you restart from your last checkpoint.',
  },
  survival: {
    name: 'Zombie Survival',
    text: 'Pick a fighter and an arena, then hold out through ten waves of zombies that hunt you down. Fight them off with your own attacks and abilities.',
  },
  tutorial: {
    name: 'Tutorial',
    text: 'Learn the whole fight step by step: the bars, moves, both dodges, abilities, the ultimate and the Punch Clash.',
  },
  'open-zone': {
    name: 'Open Zone',
    text: 'Try any fighter against the training dummy or an opponent, in any arena.',
  },
};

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
}

export interface TournamentSetup {
  readonly fighter: string;
  readonly arena: string;
  readonly difficulty: string;
  readonly size: number;
  /** Spectate from the start (T4): the picked fighter is played by the AI and every match is watched. */
  readonly spectate?: boolean;
}

export interface SurvivalSetup {
  readonly fighter: string;
  readonly arena: string;
  readonly difficulty: string;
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
  readonly initial: TournamentSetup;
  presentation(fighterId: string): FighterPresentation | undefined;
  sheetFor(fighterId: string): FighterSheet | null;
  /** Put the fighter's alternative ability on the button `slot` (the ability there goes to the bench, master plan B14). */
  swapAbility(fighterId: string, slot: NormalSlot): void;
  /** Before the online lobby opens (owner, 03/12/2026): resolves true when this page is the newest build; false when it is updating itself instead. */
  beforeOnline?(): Promise<boolean>;
  playerName(): string | null;
  saveName(raw: string): NameCheck;
  isAdmin(): boolean;
  /** Lore text from the admin lore store (temporary edits over published over built-in); absent = the built-in text. */
  loreText?(key: string, fallback: string): string;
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
  startSquad(setup: {
    fighter: string;
    arena: string;
    difficulty: string;
    ally?: string;
    foes?: readonly [string, string];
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
    size: number;
    opponent: string;
    spectate: boolean;
    /** Parkour: the course picked. */
    course: string;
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
  private resume: (() => void) | null = null;
  private readonly portraits = new Map<string, string>();
  private readonly strips = new Map<string, StanceStrip>();
  private readonly names = new Map<string, string>();
  private readonly screens = new Map<FrontScreen, HTMLElement>();

  constructor(
    parent: HTMLElement,
    private readonly o: FrontEndOptions,
  ) {
    // Open Zone and Tournament start in the Office (the default arena, owner 24/11/2026) on Easy (owner, 21/11/2026).
    this.choice = {
      ...o.initial,
      arena: o.arenas[0]?.id ?? o.initial.arena,
      difficulty: o.difficulties.find((d) => d.id === 'easy')?.id ?? o.initial.difficulty,
      opponent: o.opponents[0]?.id ?? '',
      spectate: false,
      course: o.courses[0]?.id ?? '',
      fightBack: false, // Open Zone always starts with the OPPONENT switch off (owner, 04/12/2026)
      dummyActive: false,
    };
    for (const f of o.fighters) this.names.set(f.id, f.name);
    this.root = el('div', 'front-end');
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', 'Stickman Arena');
    for (const s of ['title', 'name', 'modes', 'practice', 'select', 'team'] as const) {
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

  /** Set by the page: fighter select now shows this fighter (its stance is drawn if it has not been yet). */
  showStance: ((id: string) => void) | null = null;

  /** The fighter now picked on the select screen (the one drawn first). */
  get selectedFighter(): string {
    return this.choice.fighter;
  }

  setStrip(id: string, strip: StanceStrip): void {
    this.strips.set(id, strip);
    for (const m of this.root.querySelectorAll<HTMLElement>(`.fe-model[data-model="${id}"]`)) playStrip(m, strip);
  }

  setFighterName(id: string, name: string): void {
    this.names.set(id, name);
    if (this.open) this.show(this.screen);
  }

  /** Re-draw the current screen (e.g. the player's name changed in Settings). */
  refresh(): void {
    if (this.open) this.show(this.screen);
  }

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
    this.screen = screen;
    for (const [s, sec] of this.screens) sec.hidden = s !== screen;
    const sec = this.screens.get(screen)!;
    sec.replaceChildren();
    if (screen === 'title') this.buildTitle(sec);
    else if (screen === 'name') this.buildName(sec);
    else if (screen === 'modes') this.buildModes(sec);
    else if (screen === 'practice') this.buildPractice(sec);
    else if (screen === 'team') this.buildTeam(sec);
    else this.buildSelect(sec);
    if (scrolled > 0) {
      const info = sec.querySelector<HTMLElement>('.fe-sel-info');
      if (info) info.scrollTop = scrolled;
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
    if (this.onlinePick) this.finishOnlinePick(null);
    else if (this.screen === 'select') this.show(this.selectFor === 'practice' ? 'practice' : 'modes');
    else if (this.screen === 'team') this.show(this.teamFor === 'partner' ? 'select' : 'modes');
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
      who.append(el('span', 'fe-player-label', 'PLAYER'), el('strong', '', name));
      this.makeNameEditable(who);
      sec.append(who);
    }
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
        lobby.dispose();
        lobby.root.remove();
      },
      onMainMenu: () => {
        lobby.dispose();
        lobby.root.remove();
        this.show('title');
      },
    });
    lobby.root.classList.add('ol-overlay');
    this.root.append(lobby.root);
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
        initial: this.o.playerName() ?? '',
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
    let typed = this.o.playerName() ?? '';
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
  private arenaList(): readonly MenuArena[] {
    return this.o.arenas.filter((a) => !a.adminOnly || this.o.isAdmin());
  }

  private buildModes(sec: HTMLElement): void {
    sec.append(el('h2', 'fe-h fe-screen-title', 'GAME MODES'));
    // One horizontal carousel (owner, 02/12/2026): the centred card is the main one and its neighbours peek in from the sides.
    const list = el('div', 'fe-mode-list fe-carousel');
    /** A game mode is one large still image: the whole card is the button, the name sits bottom right (static art only, no motion). */
    const card = (id: string, name: string, text: string, locked: boolean, onClick: () => void, image?: string) => {
      const b = button(`fe-mode${locked ? ' locked' : ''}`, '', onClick);
      b.dataset.gm = id;
      b.dataset.category = MODES.find((m) => m.id === id)?.category ?? 'competitive';
      // The picture can be replaced by the administrator (Admin Console › Images): the slot is named after the mode.
      b.dataset.imageSlot = `mode:${id}`;
      b.dataset.builtin = image ?? '';
      registerBuiltIn(`mode:${id}`, image ?? '');
      const shown = images().url(`mode:${id}`) ?? image ?? '';
      b.style.backgroundImage = shown ? `url("${shown}")` : '';
      b.setAttribute('aria-label', `${name}. ${text}`);
      b.append(el('strong', 'fe-mode-name', name), el('span', 'fe-mode-text', text));
      if (locked) {
        b.setAttribute('aria-disabled', 'true');
        b.append(el('span', 'fe-lock', 'COMING SOON'));
      }
      list.append(b);
    };
    if (modeEnabled('tournament'))
      card(
        'tournament',
        'Tournament',
        this.lore('mode:tournament:desc', MODE_TEXT.tournament!.text),
        false,
        () => this.openSelect('tournament'),
        tournamentCard,
      );
    if (modeEnabled('battle'))
      card('battle', '1 vs 1 Battle', this.lore('mode:battle:desc', MODE_TEXT.battle!.text), false, () =>
        this.openSelect('battle'),
      );
    if (modeEnabled('2v2'))
      card(
        '2v2',
        '2 vs 2',
        this.lore('mode:2v2:desc', MODE_TEXT['2v2']!.text),
        false,
        () => this.openSelect('squad'),
        squadCard,
      );
    if (modeEnabled('3v3'))
      card(
        '3v3',
        'Tag Team',
        this.lore('mode:3v3:desc', MODE_TEXT['3v3']!.text),
        false,
        () => {
          this.pool = draftPool(
            this.o.fighters.map((f) => f.id),
            Math.random,
          );
          this.picks = [];
          this.teamFor = 'tag';
          this.show('team');
        },
        tagTeamCard,
      );
    // The fun modes (plan Phase 7): from the mode registry, after the competitive ones. Hide and Seek stays admin-only (owner spec 7.1).
    for (const m of visibleModes(this.o.isAdmin()).filter((x) => x.category === 'fun'))
      card(
        m.id,
        m.id === 'hide-seek' ? 'Hide and Seek Nightmare (admin)' : m.title,
        this.lore(`mode:${m.id}:desc`, MODE_TEXT[m.id]?.text ?? ''),
        false,
        () => {
          if (m.id === 'hide-seek') this.o.startHideSeek();
          else this.openSelect(m.id === 'parkour' ? 'parkour' : 'survival');
        },
        m.id === 'hide-seek' ? hideSeekCard : undefined,
      );
    sec.append(this.carousel(list));
    const row = el('div', 'fe-row');
    row.append(button('fe-back', 'Back', () => this.show('title')));
    if (this.resume) {
      const go = this.resume;
      row.append(button('fe-go fe-resume', 'Resume tournament', go));
    }
    sec.append(row);
  }

  /**
   * Wraps the mode cards in a swipeable carousel: touch scrolls natively (scroll snap), a mouse drags, and the arrows (and the
   * left and right keys) step one card. A drag never presses a card: the click that ends a drag is swallowed.
   */
  private carousel(list: HTMLElement): HTMLElement {
    const wrap = el('div', 'fe-car');
    const prev = button('fe-car-arrow fe-car-prev', '‹', () => step(-1));
    const next = button('fe-car-arrow fe-car-next', '›', () => step(1));
    prev.setAttribute('aria-label', 'Previous game mode');
    next.setAttribute('aria-label', 'Next game mode');
    const cards = (): HTMLElement[] => Array.from(list.querySelectorAll<HTMLElement>('.fe-mode'));
    /** The card nearest the middle of the strip. */
    const centred = (): number => {
      const mid = list.scrollLeft + list.clientWidth / 2;
      let best = 0;
      let gap = Infinity;
      cards().forEach((c, i) => {
        const d = Math.abs(c.offsetLeft + c.offsetWidth / 2 - mid);
        if (d < gap) {
          gap = d;
          best = i;
        }
      });
      return best;
    };
    /** The card the strip is moving to (or resting on); a step or drag counts from it, not from a half-finished scroll. */
    let aim = 0;
    let aimedAt = -Infinity;
    const goTo = (i: number): void => {
      const all = cards();
      aim = Math.max(0, Math.min(all.length - 1, i));
      aimedAt = performance.now();
      const c = all[aim];
      if (c)
        list.scrollTo({
          left: c.offsetLeft + c.offsetWidth / 2 - list.clientWidth / 2,
          behavior: 'smooth',
        });
    };
    const step = (d: number): void => goTo(aim + d);
    const sync = (): void => {
      const at = centred();
      // Touch, wheel and keyboard scrolling move the strip without goTo: follow it once no smooth step is in flight.
      if (!down && performance.now() - aimedAt > 700) aim = at;
      for (const [i, c] of cards().entries()) c.classList.toggle('current', i === at);
      prev.disabled = at <= 0;
      next.disabled = at >= cards().length - 1;
    };
    list.addEventListener('scroll', () => requestAnimationFrame(sync), {
      passive: true,
    });
    window.addEventListener('resize', sync);
    requestAnimationFrame(sync);
    list.tabIndex = 0;
    list.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') step(1);
      else if (e.key === 'ArrowLeft') step(-1);
      else return;
      e.preventDefault();
    });
    // Mouse dragging (touch already scrolls the strip itself).
    let down: { x: number; left: number; id: number; from: number; dx: number } | null = null;
    let dragged = false;
    list.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      down = { x: e.clientX, left: list.scrollLeft, id: e.pointerId, from: aim, dx: 0 };
      dragged = false;
    });
    list.addEventListener('pointermove', (e) => {
      if (!down || e.pointerId !== down.id) return;
      const dx = e.clientX - down.x;
      down.dx = dx;
      if (!dragged && Math.abs(dx) > 6) {
        dragged = true;
        list.classList.add('dragging');
        list.setPointerCapture(e.pointerId);
      }
      if (dragged) list.scrollLeft = down.left - dx;
    });
    const release = (): void => {
      if (!down) return;
      const { from, dx } = down;
      down = null;
      list.classList.remove('dragging');
      if (!dragged) return;
      // A clear drag always moves at least one card, even when it began during an arrow's smooth scroll.
      let to = centred();
      if (to === from && Math.abs(dx) > 40) to = from + (dx < 0 ? 1 : -1);
      goTo(to);
    };
    list.addEventListener('pointerup', release);
    list.addEventListener('pointercancel', release);
    list.addEventListener(
      'click',
      (e) => {
        if (!dragged) return;
        dragged = false;
        e.stopPropagation();
        e.preventDefault();
      },
      true,
    );
    wrap.append(prev, list, next);
    return wrap;
  }

  /** 3 vs 3: the pool of five on offer, and the player's picks (pool indices, in order). */
  private pool: string[] = [];
  private picks: number[] = [];
  /** The Team screen serves Tag Team (pick three of five) and 2 vs 2 (pick your partner, one of three). */
  private teamFor: 'tag' | 'partner' = 'tag';
  private partnerPool: string[] = [];
  private partnerFoes: [string, string] = ['', ''];

  private buildTeam(sec: HTMLElement): void {
    const partner = this.teamFor === 'partner';
    const ids = partner ? this.partnerPool : this.pool;
    const max = partner ? 1 : 3;
    sec.append(el('h2', 'fe-h fe-screen-title', partner ? '2 VS 2 · PICK YOUR PARTNER' : 'TAG TEAM · PICK YOUR TEAM'));
    sec.append(
      el(
        'p',
        'fe-team-hint',
        partner
          ? 'Pick one of three fighters to fight beside you. Your partner and you fight two opponents, all four in the arena at once.'
          : 'Pick three fighters, in the order they fight. In the fight, Tag swaps in your next teammate; resting fighters slowly recover. Knock out all three of theirs to win.',
      ),
    );
    const pool = el('div', 'fe-team-pool');
    ids.forEach((id, i) => {
      const f = this.o.fighters.find((x) => x.id === id);
      const tile = button('fe-tile', '', () => {
        const at = this.picks.indexOf(i);
        if (at >= 0) this.picks.splice(at, 1);
        else if (partner) this.picks = [i];
        else if (this.picks.length < max) this.picks.push(i);
        this.show('team');
      });
      tile.dataset.pool = String(i);
      tile.classList.add('fe-team-tile');
      tile.dataset.fighter = id;
      if (f) tile.style.setProperty('--tile', accentColour(f.colour));
      const order = this.picks.indexOf(i);
      if (order >= 0) {
        tile.classList.add('selected');
        tile.append(el('span', 'fe-pick', String(order + 1)));
      }
      const img = document.createElement('img');
      img.className = 'fe-tile-face';
      img.alt = '';
      img.dataset.face = id;
      const url = this.portraits.get(id);
      if (url) img.src = url;
      tile.append(img, el('span', 'fe-tile-name', this.names.get(id) ?? f?.name ?? id));
      pool.append(tile);
    });
    const row = el('div', 'fe-team-row');
    row.append(el('span', '', partner ? 'YOUR PARTNER' : 'YOUR TEAM'));
    for (let k = 0; k < max; k++) {
      const slot = el('span', 'fe-team-slot');
      const id = this.picks[k] !== undefined ? ids[this.picks[k]!] : undefined;
      if (id) {
        const img = document.createElement('img');
        img.className = 'fe-team-face';
        img.alt = this.names.get(id) ?? id;
        const url = this.portraits.get(id);
        if (url) img.src = url;
        slot.append(img);
      }
      row.append(slot);
    }
    row.append(el('span', '', partner ? 'vs the two opponents you chose' : 'vs a random opposing team'));
    const bar = el('div', 'fe-sel-bar');
    if (!partner)
      bar.append(
        dropdownField(
          'Arena',
          'arena',
          this.arenaList(),
          () => this.choice.arena,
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
          arena: this.choice.arena,
          difficulty: this.choice.difficulty,
          ally: ids[this.picks[0]!]!,
          foes: this.partnerFoes,
        });
        return;
      }
      this.o.startTeam({
        team: this.picks.map((i) => this.pool[i]!),
        arena: this.choice.arena,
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
      const b = button('fe-mode', '', onClick);
      b.dataset.practice = id;
      b.dataset.imageSlot = `mode:${id}`;
      b.dataset.builtin = image;
      registerBuiltIn(`mode:${id}`, image);
      b.style.backgroundImage = `url("${images().url(`mode:${id}`) ?? image}")`;
      b.setAttribute('aria-label', `${name}. ${text}`);
      b.append(el('strong', 'fe-mode-name', name), el('span', 'fe-mode-text', text));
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
    sec.append(row);
  }

  /**
   * The fighter's abilities on the select screen (master plan B14, owner 18/11/2026): a short row for
   * each (picture, name, key); the numbers and the how-to open on a board only when it is clicked, and
   * the board closes again. The four equipped abilities and the ultimate come first, then the one on
   * the bench as an available alternative (never locked). Any equipped ability can be swapped for the
   * alternative, with its Swap button or by dragging the two onto each other.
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
    const alternative = normal.find((a) => a.alternative);
    const swapSlot = (slot: NormalSlot) => {
      this.o.swapAbility(fighterId, slot);
      this.show('select');
    };
    let dragging: SheetAbility | null = null;
    for (const a of normal) {
      const isNormal = a.slot !== 'ult' && !a.alternative;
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
      if (a.alternative) name.prepend(el('span', 'fe-ab-tag', 'ALTERNATIVE'));
      const words = el('div', 'fe-ab-words');
      words.append(name);
      row.append(icon, words);
      if (a.slot !== 'ult' && !a.alternative) row.append(el('kbd', 'fe-ab-key', a.key));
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
          const btn = button('fe-ab-swap', 'Swap', () => swapSlot(a.slot as NormalSlot));
          btn.title = `Swap ${a.name} for ${alternative.name}`;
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
          swapSlot((a.alternative ? dragging.slot : a.slot) as NormalSlot);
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
    who.append(el('span', 'fe-player-label', 'PLAYER'), el('strong', '', this.o.playerName() ?? 'Player'));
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
        const v = Math.round(sheet.ratings[k]);
        const row = el('div', 'fe-stat');
        row.dataset.stat = k;
        const track = el('span', 'fe-stat-track');
        const fill = el('span', 'fe-stat-fill');
        fill.style.width = `${v}%`;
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
    stage.append(glow, this.model(f.id));
    this.showStance?.(f.id);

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
      const img = document.createElement('img');
      img.className = 'fe-tile-face';
      img.alt = '';
      img.dataset.face = r.id;
      const url = this.portraits.get(r.id);
      if (url) img.src = url;
      tile.append(img, el('span', 'fe-tile-name', this.names.get(r.id) ?? r.name));
      roster.append(tile);
    }
    // Keep the chosen fighter in view when the picker has scrolled rows away.
    requestAnimationFrame(() => {
      const chosen = roster.querySelector<HTMLElement>('.fe-tile.selected');
      if (chosen) roster.scrollTop = Math.max(0, chosen.offsetTop - roster.offsetTop - 3);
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
    else if (this.selectFor !== 'online')
      bar.append(
        dropdownField(
          'Arena',
          'arena',
          this.arenaList().map((a) => ({ id: a.id, name: a.name })),
          () => this.choice.arena,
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
            paintSecond();
          },
        ),
        second,
      );
      paintSecond();
    } else if (this.selectFor === 'tournament')
      bar.append(
        dropdownField(
          'Fighters',
          'size',
          TOURNAMENT_SIZES.map((n) => ({ id: String(n), name: String(n) })),
          () => String(this.choice.size),
          (v) => {
            this.choice.size = Number(v);
          },
          true,
        ),
      );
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
    // Difficulty first, then the Spectate switch (owner, 03/12/2026).
    if (this.selectFor === 'tournament') bar.append(this.spectateToggle());
    let squadPicks: { foes: [string, string] } | null = null;
    if (this.selectFor === 'squad') {
      const box = el('div', 'fe-squad');
      bar.append(box);
      const ids = this.o.fighters.map((f) => f.id);
      const nameOf = (id: string): string => this.names.get(id) ?? this.o.fighters.find((f) => f.id === id)?.name ?? id;
      const shuffled = [...ids.filter((id) => id !== this.choice.fighter)].sort(() => Math.random() - 0.5);
      const picks = {
        foes: [shuffled[0] ?? ids[0]!, shuffled[1] ?? ids[0]!] as [string, string],
      };
      const choose = el('div', 'fe-squad-choose');
      let randomPicks = true;
      const toggle = el('div', 'fe-chips fe-squad-toggle');
      const box1 = switchButton({
        label: 'Random picks',
        get: () => randomPicks,
        set: (on) => {
          randomPicks = on;
          choose.hidden = on;
          squadPicks = on ? null : picks;
        },
      });
      box1.dataset.squadRandom = '';
      toggle.append(box1);
      box.append(toggle);
      const everyone = ids.map((id) => ({ id, name: nameOf(id) }));
      choose.append(
        dropdownField(
          'Opponent 1',
          'foe1',
          everyone,
          () => picks.foes[0],
          (v) => (picks.foes[0] = v),
        ),
        dropdownField(
          'Opponent 2',
          'foe2',
          everyone,
          () => picks.foes[1],
          (v) => (picks.foes[1] = v),
        ),
      );
      choose.hidden = true;
      box.append(choose);
    }
    const actions = el('div', 'fe-sel-actions');
    actions.append(
      button('fe-back', 'Back', () => this.back()),
      this.selectFor === 'online'
        ? button('fe-go fe-fight fe-select-ok', 'SELECT', () => this.finishOnlinePick(this.choice.fighter))
        : this.selectFor === 'survival'
          ? button('fe-go fe-fight fe-survival-go', 'START', () =>
              this.o.startSurvival({
                fighter: this.choice.fighter,
                arena: this.choice.arena,
                difficulty: this.choice.difficulty,
              }),
            )
          : this.selectFor === 'parkour'
            ? button('fe-go fe-fight fe-parkour-go', 'START', () =>
                this.o.startParkour({ fighter: this.choice.fighter, course: this.choice.course }),
              )
            : this.selectFor === 'battle'
              ? button('fe-go fe-fight fe-battle-go', this.choice.spectate ? 'WATCH' : 'FIGHT', () =>
                  this.o.startBattle({
                    fighter: this.choice.fighter,
                    opponent: this.choice.opponent,
                    arena: this.choice.arena,
                    difficulty: this.choice.difficulty,
                    watch: this.choice.spectate,
                  }),
                )
              : this.selectFor === 'tournament'
                ? button('fe-go fe-fight', 'FIGHT', () => this.o.startTournament({ ...this.choice }))
                : this.selectFor === 'squad'
                  ? button('fe-go fe-fight', 'FIGHT', () => {
                      // Random picks: straight into the fight. Chosen picks: the partner is picked on its own screen, like the Tag Team one.
                      if (!squadPicks) {
                        this.o.startSquad({
                          fighter: this.choice.fighter,
                          arena: this.choice.arena,
                          difficulty: this.choice.difficulty,
                        });
                        return;
                      }
                      const taken = new Set([this.choice.fighter, ...squadPicks.foes]);
                      this.partnerPool = this.o.fighters
                        .map((f) => f.id)
                        .filter((id) => !taken.has(id))
                        .sort(() => Math.random() - 0.5)
                        .slice(0, 3);
                      this.partnerFoes = squadPicks.foes;
                      this.picks = [];
                      this.teamFor = 'partner';
                      this.show('team');
                    })
                  : button('fe-go fe-fight fe-enter', 'ENTER', () =>
                      this.o.startPractice({
                        fighter: this.choice.fighter,
                        arena: this.choice.arena,
                        opponent: this.choice.opponent,
                        difficulty: this.choice.difficulty,
                        fightBack: this.choice.fightBack,
                        dummyActive: this.choice.dummyActive,
                      }),
                    ),
    );
    bar.append(actions);
    sec.append(head, info, stage, roster, bar);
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
    const img = document.createElement('img');
    img.className = 'fe-lore-portrait';
    img.alt = '';
    img.dataset.face = id;
    const url = this.portraits.get(id);
    if (url) img.src = url;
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
    if (strip) playStrip(m, strip);
    return m;
  }
}

/** Show a stance strip on a model box: frames stepped forwards then back, so it breathes. */
function playStrip(m: HTMLElement, s: StanceStrip): void {
  m.style.aspectRatio = `${s.cellW} / ${s.cellH}`;
  // The strip is slid sideways with a transform inside a clipping box, not by animating `background-position`: a transform animation runs on the
  // compositor with the strip's texture already on the GPU, so no frame step repaints the page's main thread (owner, 06/12/2026: still laggy on a phone).
  let clip = m.querySelector<HTMLElement>(':scope > .fe-clip');
  if (!clip) {
    clip = el('div', 'fe-clip');
    clip.append(el('div', 'fe-strip'));
    m.append(clip);
  }
  const strip = clip.firstElementChild as HTMLElement;
  strip.style.backgroundImage = `url(${s.url})`;
  strip.style.width = `${s.frames * 100}%`;
  // From the first frame to the last: the strip is `frames` boxes wide, so the last frame is (frames - 1) / frames of its own width away.
  strip.style.setProperty('--fe-end', `${-((s.frames - 1) / s.frames) * 100}%`);
  // Forward on a loop: the strip's last frame leads back into its first (see renderIdleStrips).
  strip.style.animation = `fe-frames ${s.spanS}s steps(${s.frames}, jump-none) infinite`;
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
