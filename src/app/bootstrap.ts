import type { WebGLRenderer } from 'pixi.js';
import type { AbilityHudState } from '../abilities/ability-caster';
import { kitAbilities } from '../abilities/ability-def';
import { abilityText } from '../abilities/ability-text';
import { ABILITY_KITS } from '../abilities/kits';
import { applyLoadout, loadoutAfterSwap } from '../abilities/loadout';
import { LoadoutStore } from '../abilities/loadout-store';
import { AdminConsole, creatorReturnTarget, type LoreCatalogueEntry } from '../admin/admin-console';
import { categoryMap } from '../admin/config-pages';
import { displayName, isAdminName } from '../admin/local-access';
import { registerCustomShapes } from '../animation/ability-poses';
import { HOUSE_FIGHT } from '../arenas/house-fight';
import { startImages } from '../assets/apply-images';
import { AssetPublisher } from '../assets/asset-publisher';
import { keepInGallery } from '../assets/gallery';
import { images } from '../assets/image-store';
import { loadPublishedAssets } from '../assets/published-assets';
import { AmbiencePlayer } from '../audio/ambience';
import { arenaClip, MENU_MUSIC_SLOT, SlotClip } from '../audio/background-music';
import { customSounds, SOUNDS_CHANGED } from '../audio/custom-sounds';
import { AudioClip, MusicLoop, musicFor } from '../audio/music';
import { MusicDirector } from '../audio/music-director';
import { pauseAudioWhenHidden } from '../audio/pause-when-hidden';
import { SoundBoard } from '../audio/sound-board';
import { registerCustomAbilities } from '../builder/custom-ability';
import { loadCustomAbilities, saveCustomAbilities } from '../builder/custom-ability-store';
import { editToPose, registerCustomClips } from '../builder/custom-animation';
import { registerCustomKits, withCustomFighters } from '../builder/custom-fighter';
import { loadCustomFighters, saveCustomFighters } from '../builder/custom-store';
import { readDraft } from '../characters/draft';
import { BUILT_IN_LIBRARY, DEFAULT_CAST, withEntries } from '../characters/library';
import { loadCharacter } from '../characters/load';
import { kitWithOverrides, useLocalConfig, withOverrides } from '../characters/overrides';
import { resolveCharacter } from '../characters/resolve';
import { adminCharacters, playableFighters } from '../characters/roster';
import type { CharacterDefinition, CharacterLibrary } from '../characters/schema';
import { clashFactor } from '../combat/clash-model';
import { clashEntry, rankClash } from '../combat/clash-ranking';
import { dodgeCooldownFor } from '../combat/combatant';
import { ConfigStore } from '../config/config-store';
import { ConfigPublisher, LorePublisher, SiteSwitch } from '../config/publish-client';
import { PUBLISHED_CONFIG } from '../config/published';
import { applyPublishedSettings } from '../config/published-library';
import { PUBLIC_RESET_ID, SETTINGS } from '../config/settings-registry';
import { FpsMeter } from '../core/fps-meter';
import { GameLoop } from '../core/game-loop';
import { SceneManager } from '../core/scene';
import { DEFAULT_DIFFICULTY, DIFFICULTIES, difficultyFor, WATCHED_AI_DIFFICULTY } from '../data/ai/difficulty';
import type { ArenaLayout } from '../data/arenas/arena-layout';
import { CHAIN_CAGE } from '../data/arenas/chain-cage';
import { COLOSSEUM } from '../data/arenas/colosseum';
import { GREYBOX_COLOURS } from '../data/arenas/greybox-arena';
import { MENU_ARENAS } from '../data/arenas/menu-arenas';
import { OFFICE } from '../data/arenas/office';
import { RUINED_CITY } from '../data/arenas/ruined-city';
import { SHAOLIN_GARDEN } from '../data/arenas/shaolin-garden';
import { TOKYO_STREETS } from '../data/arenas/tokyo-streets';
import { TUTORIAL_ZONE } from '../data/arenas/tutorial-zone';
import { AMBIENCES } from '../data/audio/ambiences';
import { BATTLE_MUSIC, COUNTDOWN_WORD_SLICES, FIGHT_COUNTDOWN, MENU_MUSIC, UI_CLICK } from '../data/audio/music';
import publishedLore from '../data/lore/published.json';
import { DISPLAY } from '../data/presentation/display';
import { type ButtonProbes, buttonStatus, MENU_BUTTONS } from '../data/presentation/menu-buttons';
import { MAX_RENDER_HZ, PAUSED_RENDER_HZ, TOUCH_MAX_RENDER_HZ } from '../data/presentation/performance';
import { SELECT_STANCES } from '../data/presentation/select-stances';
import { TUTORIAL_FIGHTER, TUTORIAL_YARD } from '../data/tutorial-fighter';
import { codeLabel } from '../input/bindings';
import { onDebugImpact, onDebugToggle, onFirstInput, onToggleDummyAttacks, onToggleMute } from '../input/debug-keys';
import { FighterControlsStore } from '../input/fighter-controls';
import { PlayerIntents } from '../input/intents';
import { attachKeyboard, attachMouse, DesktopInput } from '../input/keyboard';
import { preventPageZoom } from '../input/no-zoom';
import { browserStorage, SettingsState } from '../input/settings-store';
import { attachTouchControls, showDodgeReady, showStickAiming, showUtilityAction } from '../input/touch-controls';
import { AbilityHud } from '../interface/ability-hud';
import { accentColour } from '../interface/accent-colour';
import { AimHint } from '../interface/aim-hint';
import { type BlindPalette, blindPalette } from '../interface/blind-theme';
import { BlindVeil, InkSplatVeil } from '../interface/blind-veil';
import { CharacterPicker } from '../interface/character-picker';
import { ChatPanel } from '../interface/chat-panel';
import { ClashHud } from '../interface/clash-hud';
import { CombatText } from '../interface/combat-text';
import { openEntrantPicker } from '../interface/entrant-picker';
import { installFieldKeypad, keypadWanted } from '../interface/field-keypad';
import { FightIntro } from '../interface/fight-intro';
import { FighterControlsPanel } from '../interface/fighter-controls';
import { fighterSheet } from '../interface/fighter-sheet';
import { FrontEnd } from '../interface/front-end';
import { GloomVeil, gloomLook } from '../interface/gloom-veil';
import { IllusionVeil } from '../interface/illusion-veil';
import { keepLandscape, showHomeScreenHint } from '../interface/landscape';
import { LoadoutEditor } from '../interface/loadout-editor';
import {
  enterFullscreen,
  exitFullscreen,
  keepFullscreen,
  MainMenu,
  type MenuFighter,
  type MenuOpponent,
} from '../interface/main-menu';
import { formatTime, MEDAL_LABEL, RunHud } from '../interface/run-hud';
import { SettingsPanel } from '../interface/settings-panel';
import { needsTapToPlay, showTapToPlay } from '../interface/tap-to-play';
import { TeamHud } from '../interface/team-hud';
import { TeamRoster } from '../interface/team-roster';
import { TimeStopVeil } from '../interface/time-stop-veil';
import { TopHud, UltimateShowcase } from '../interface/top-hud';
import { TutorialOverlay } from '../interface/tutorial-overlay';
import { inTheDark, VisionVeil, viewAfflictions } from '../interface/vision-veil';
import { LoreStore } from '../lore/lore-store';
import { recordParkourBest } from '../modes/parkour/best';
import { COURSES, courseArena, courseById } from '../modes/parkour/course';
import { FALL_PENALTY_S } from '../modes/parkour/run';
import { MODES } from '../modes/registry';
import { FINAL_WAVE, HORDE_SCALE, HORDE_TUNING } from '../modes/survival/waves';
import { aiTeam } from '../modes/team/team-battle';
import { tournamentSizes } from '../modes/tournament/tournament-format';
import { applyPublicReset } from '../modes/tournament/tournament-reset';
import { ONLINE_STORAGE_KEY, OnlineClient, type OnlineFightInfo, onOutdatedClient } from '../online/online-client';
import { OnlineSession } from '../online/online-session';
import type { ClientMessage } from '../online/protocol';
import { layoutForSeat, remoteSeats, seatCount, teamOfSeat } from '../online/seats';
import { initPhysics } from '../physics/physics-world';
import { loadPlayerName, savePlayerName } from '../progression/player-name';
import { arenaThumbKey, renderArenaThumbnail } from '../rendering/arena-thumbnails';
import { DebugOverlay } from '../rendering/debug-overlay';
import { isLiteTier, readTierSignals, STRIP_FULL, STRIP_LITE } from '../rendering/device-tier';
import { figuresReady } from '../rendering/figure3d/figure-model';
import { enableFigureModels } from '../rendering/figure3d/load-models';
import {
  graphicsDetail,
  resolveDetail,
  resolveGraphics,
  setGraphicsDetail,
  setGraphicsQuality,
  TEXTURE_SCALE,
} from '../rendering/graphics-quality';
import { HeatGovernor } from '../rendering/heat-governor';
import { preloadPictures } from '../rendering/held-pictures';
import { createTextureLoader } from '../rendering/pixi-assets';
import { preparePortraits, renderIdleStrips, renderPortraits } from '../rendering/portraits';
import { screenDirToWorld } from '../rendering/projection';
import { PICTURED_ARENAS, readyArenaPicture } from '../rendering/ready-arena-pictures';
import { clampPixelRatio, createRenderSurface } from '../rendering/renderer';
import { rosterPictures } from '../rendering/roster-pictures';
import { getPicture, getStrips, pruneStrips, putPicture, putStrip, stripKey } from '../rendering/strip-cache';
import { TUTORIAL_NUMBERS, TutorialRun } from '../tutorial/tutorial';
import { ArenaPictures } from './arena-pictures';
import { setWindowed } from './desktop-window';
import { fighterSettingsHost } from './fighter-settings';
import type { ArenaScene } from './scenes/arena-scene';
import { EngineCheckScene } from './scenes/engine-check-scene';
import {
  type CameraState,
  type DoorState,
  type DummyState,
  FightArenaScene,
  type PlayerState,
} from './scenes/fight-arena-scene';
import type { ClashHudState } from './scenes/scene-clash';
import { goToBracket, setupTournamentPage, startTournament, tournamentInProgress } from './tournament-page';
import { createUpdateUi, PAGE_BUILD, UpdateChecker } from './update-check';

/** Read-only hook used by the browser tests (tests/e2e). Exposes no gameplay control. */
export interface EngineDebugInfo {
  /** The live scene (development builds only), for screenshot scripts. */
  sceneRef?: unknown;
  /** Screen position (CSS pixels) of a world point, for screenshots and tests. */
  screenOf?: (x: number, y: number, z?: number) => { x: number; y: number } | null;
  ready: boolean;
  scene: string | null;
  physicsSteps: number;
  framesRendered: number;
  /** Frames in which the arena itself was drawn (not drawn under an opaque full-screen page). */
  arenaFramesDrawn: number;
  crate: { x: number; y: number; speed: number } | null;
  player: PlayerState | null;
  camera: CameraState | null;
  dummy: DummyState | null;
  dummyAttacks: boolean;
  doors: DoorState[];
  /** The player's ability slots and ultimate meter (Phase 6). */
  abilities: AbilityHudState | null;
  /** Recent ability sound-hook ids. */
  sfx: string[];
  /** Recent sounds played by the sound board (melee contacts, KO, dusting, abilities). */
  sounds: string[];
  /** The background ambience playing (or waiting for the first input to start). */
  ambience: string | null;
  /** The battle music is playing (owner, 12/11/2026). */
  musicPlaying: boolean;
  /** 3 vs 3: both teams as the HUD shows them. */
  team?: unknown;
  /** Select-screen timings, ms (S1): the portraits sheet and the idle strips, measured with performance marks. */
  timings: {
    portraitsMs?: number;
    fightPortraitsMs?: number;
    selectStripsMs?: number;
    firstStripMs?: number;
    stripsFromCache?: number;
    /** Arena card pictures drawn on this page, and those read back from the picture cache instead. */
    arenaPicturesDrawn?: number;
    arenaPicturesCached?: number;
  };
  /** The tutorial step on screen (`done` at the end), when the tutorial runs. */
  tutorial?: string;
  /** Interface button clicks that played the click sound (owner, 13/11/2026). */
  uiClicks: number;
  menuMusicPlaying: boolean;
  /** Which background tracks make sound right now (one, except during a short crossfade) and which one is wanted. */
  musicTracks: string[];
  musicWanted: string | null;
  /** Where the ability being aimed will land (the ultimate's leap or a point-aimed ability), or null. */
  aimSpot: { x: number; y: number } | null;
  /** Practice/testing: set the dummy's health (e.g. to see a KO quickly). */
  setDummyHp(hp: number): void;
  /** The Punch Clash in progress (power, timer), or null. */
  clash: ClashHudState | null;
  /** Practice/testing: start a Punch Clash now. */
  startClash(): void;
  /** Practice/testing: fill the player's ultimate meter. */
  fillMeter(): void;
  /** Tests: chip an interior wall section (by its index) as if struck; damage before toughness. */
  damageWall(index: number, damage: number, fire?: boolean): void;
  /** Props summary: how many are broken, and how many are moving right now. */
  props: { total: number; broken: number; awake: number };
  assetFailures: { url: string; message: string }[];
  debugOverlay: { enabled: boolean; segments: number; fps: number };
  /** Render now and return the RGBA of the pixel at fractional canvas coords (0..1, top-left origin). */
  readPixel(xFrac: number, yFrac: number): [number, number, number, number];
  /** Game speed (0 = frozen, 1 = real time); tests freeze it for exact screenshots. */
  setTimeScale(scale: number): void;
}

declare global {
  interface Window {
    __stickmanDebug?: EngineDebugInfo;
  }
}

export interface BootstrapElements {
  container: HTMLElement;
  status: HTMLElement;
  debugPanel: HTMLElement;
}

/**
 * Developer option `?playerAt=x,y`: start the player at an exact spot (layout review and
 * deterministic browser tests). Invalid values are ignored.
 */
/** `?playerAt=x,y` and `?dummyAt=x,y`: start positions for testing and practice. */
function withStarts(arena: ArenaLayout, playerAt: string | null, dummyAt: string | null): ArenaLayout {
  const parse = (at: string | null) => {
    const [x, y] = (at ?? '').split(',').map(Number);
    return x === undefined || y === undefined || !Number.isFinite(x) || !Number.isFinite(y) ? null : { x, y };
  };
  const p = parse(playerAt);
  const d = parse(dummyAt);
  return { ...arena, ...(p ? { playerStart: p } : {}), ...(d ? { dummyStart: d } : {}) };
}

/**
 * The fighters as the admin has set them up (owner, 13/11/2026: fighter settings from the menu):
 * the built-in library with this browser's validated overrides applied. Read once per page.
 */
let tuned: CharacterLibrary | null = null;
/** The library with overrides but before custom fighters are added (what their saved records are checked against). */
let overridden: CharacterLibrary = BUILT_IN_LIBRARY;
function tunedLibrary(): CharacterLibrary {
  if (!tuned) {
    const { library, rejected } = withOverrides(BUILT_IN_LIBRARY);
    for (const [id, errors] of Object.entries(rejected))
      console.warn(`[fighter settings] changes to "${id}" are invalid and were not used:\n- ${errors.join('\n- ')}`);
    overridden = library;
    const abilities = loadCustomAbilities();
    registerCustomAbilities(abilities);
    registerCustomShapes(
      abilities.map((a) => ({ id: a.id, windup: editToPose(a.pose.chamber), release: editToPose(a.pose.strike) })),
    );
    const custom = loadCustomFighters(library);
    registerCustomKits(custom, library);
    registerCustomClips(custom);
    tuned = withCustomFighters(library, custom);
  }
  return tuned;
}

/**
 * `?character=<id>` picks the player's fighter (TD-039); `?opponent=<id>` the
 * opponent. `?character=draft` plays the admin editor's unsaved draft from this
 * browser's local storage (local testing only: nothing is published).
 */
/** The seat this tab saved for the online fight it was loaded for (or null: it was opened by hand). */
function readOnlineInfo(): OnlineFightInfo | null {
  try {
    const raw = sessionStorage.getItem(ONLINE_STORAGE_KEY);
    const v = raw ? (JSON.parse(raw) as Partial<OnlineFightInfo>) : null;
    return v &&
      typeof v.code === 'string' &&
      typeof v.token === 'string' &&
      typeof v.seat === 'number' &&
      v.seat >= 0 &&
      v.seat <= 7
      ? (v as OnlineFightInfo)
      : null;
  } catch {
    return null;
  }
}

/** Online arenas are the solo arenas, furniture included (the server keeps it in step), with every fighter started where the server put them. */
function onlineLayout(layout: ArenaLayout, info: OnlineFightInfo | null): ArenaLayout {
  return info ? layoutForSeat(layout, info.seat, seatCount(info.mode ?? 'duel')) : layout;
}

function castFromParams(params: URLSearchParams): { player?: string; opponent?: string; library?: CharacterLibrary } {
  const player = params.get('character') ?? undefined;
  const opponent = params.get('opponent') ?? undefined;
  if (player !== 'draft') return { player, opponent, library: tunedLibrary() };
  const draft = readDraft();
  if (!draft) return { opponent };
  return { player: draft.characterId, opponent, library: withEntries(BUILT_IN_LIBRARY, draft.entries) };
}

/**
 * Arenas on the main menu: the Colosseum (round; built 25/11/2026) is first and the default, then the Office, then the Tutorial Zone
 * (the old training yard). A bare `?scene`-less URL still opens the Office, the engine's own default (tests and tools rely on it).
 */

/** Playable fighters for the main menu: every built-in fighter made from a template. */
/** Lore lookup used by the menu text (set by `bootstrap` once the lore store exists; the built-in text until then). */
let loreText: (key: string, fallback: string) => string = (_k, f) => f;

function toMenuFighter(c: CharacterDefinition): MenuFighter {
  const head = tunedLibrary().effects[c.profiles.effects]?.head;
  return {
    id: c.id,
    name: c.displayName,
    blurb: loreText(`fighter:${c.id}:bio`, c.description),
    portrait: head === 'flame' || head === 'brute' ? head : 'round',
    colour: c.rig.colour,
  };
}

function menuFighters(): MenuFighter[] {
  return playableFighters(tunedLibrary()).map(toMenuFighter);
}

/** The Admin Panel lists every character, skeleton variants and the training dummy included. */
function adminFighters(): MenuFighter[] {
  return adminCharacters(tunedLibrary()).map(toMenuFighter);
}

/** Opponents for the menu (owner, 13/11/2026): the training dummy first (the default), then every playable fighter. */
function menuOpponents(): MenuOpponent[] {
  const dummy = tunedLibrary().characters[DEFAULT_CAST.opponent];
  return [
    { id: DEFAULT_CAST.opponent, name: dummy?.displayName ?? 'Training Dummy' },
    ...menuFighters().map((f) => ({ id: f.id, name: f.name })),
  ];
}

/** The longest a fight waits for its fighters' 3D bodies, ms. */
const FIGURE_WAIT_MS = 6000;
/** Browser tests set this storage flag to reach the live scene in a production build. */
/** The longest the countdown waits for its voice and pictures before starting anyway, ms. */
const COUNTDOWN_WAIT_MAX_MS = 4000;
/** How long a browser's audio is given to start before the count stops waiting for it (it may need a tap), ms. */
const COUNTDOWN_RESUME_WAIT_MS = 600;
const TEST_HOOKS_KEY = 'stickman-arena.test-hooks';
function testHooksOn(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(TEST_HOOKS_KEY) === '1';
  } catch {
    return false;
  }
}

/** A browser refresh on a fight, tournament or other page always lands on the main menu, never back on the screen that was open (owner, 10/12/2026). Returns true when it is redirecting. */
function reloadedIntoScreen(): boolean {
  const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
  if (nav?.type !== 'reload') return false;
  const params = new URLSearchParams(window.location.search);
  const keep = new URLSearchParams();
  if (params.has('mute')) keep.set('mute', '');
  keep.set('home', '');
  const onMenu = [...params.keys()].every((k) => k === 'home' || k === 'mute');
  if (onMenu) return false;
  window.location.replace(`${window.location.pathname}?${keep.toString().replace(/=(&|$)/g, '$1')}`);
  return true;
}

export async function bootstrap({ container, status, debugPanel }: BootstrapElements): Promise<void> {
  if (reloadedIntoScreen()) return;
  images().keep = keepInGallery;
  customSounds().keep = keepInGallery;
  await startImages(); // the administrator's pictures (mode buttons, menu background) before any screen is built
  await customSounds()
    .load()
    .catch(() => undefined); // a blocked store just means the built-in sounds
  void loadPublishedAssets(); // not awaited (a slow connection must not delay the menu): the pictures and sounds every player gets through the last Public Save, under any local draft
  const params = new URLSearchParams(window.location.search);
  // The tutorial is always played as Inferno (owner, 03/12/2026): whatever the address says, no other stickman.
  if (params.has('tutorial')) params.set('character', TUTORIAL_FIGHTER);
  status.textContent = 'Loading…';
  // Phones and tablets always play in landscape (owner, 13/11/2026), laid out before anything draws.
  const touchDevice = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  // Mobile never shows keyboard-binding settings or desktop key hints (owner spec 9.4): CSS hides them under this class.
  document.documentElement.classList.toggle('touch-device', touchDevice);
  keepLandscape(touchDevice);
  if (touchDevice) preventPageZoom();

  // Game configuration (owner, 03/12/2026; TD-194): the public config (committed to GitHub) with this browser's private Local Save laid over it. An online fight
  // plays the public config only, like the server, so no player's local test changes can make two phones play different games.
  // Owner 03/12/2026: no phone keyboard anywhere; every typed field uses the in-game keypad on touch devices.
  installFieldKeypad(() =>
    keypadWanted(location.search, matchMedia('(pointer: coarse)').matches, navigator.webdriver === true),
  );
  const configStore = new ConfigStore(PUBLISHED_CONFIG, browserStorage());
  if (params.has('online')) {
    useLocalConfig(false);
    applyPublishedSettings();
  } else {
    configStore.pruneLocal(); // local values the public config now has (a Public Save that has deployed) are redundant
    configStore.applyToGame();
    applyPublicReset(PUBLISHED_CONFIG.settings[PUBLIC_RESET_ID] ?? 0);
  }

  // 3 vs 3 (owner, 13/11/2026): `?mode=3v3&team=a,b,c&foes=x,y,z` plays a tag-team fight.
  const teamIds = (key: string) => (params.get(key) ?? '').split(',').filter(Boolean).slice(0, 3);
  const teamFight =
    params.get('mode') === '3v3' && teamIds('team').length === 3 && teamIds('foes').length === 3
      ? { player: teamIds('team'), opponent: teamIds('foes') }
      : null;
  // 2 vs 2 (owner, 30/11/2026): `?mode=2v2&ally=a&foe=b` plays four fighters at once (the opponent is the first foe).
  // 4 vs 4 (owner, 17/12/2026): `?mode=4v4&character=a&ally=b&allies=c,d&opponent=e&foe=f&foes=g,h[&watch]` is the same fight with two more on each side.
  const listParam = (key: string): string[] => (params.get(key) ?? '').split(',').filter(Boolean);
  const fourVsFour =
    params.get('mode') === '4v4' &&
    params.get('ally') &&
    params.get('foe') &&
    listParam('allies').length === 2 &&
    listParam('foes').length === 2
      ? { allies: listParam('allies'), foes: listParam('foes') }
      : null;
  // Boss Battle with a partner (owner, 17/12/2026): `?mode=boss&ally=<id>` is the player and an AI ally against the boss alone (no second foe).
  // Owner, 18/12/2026: `&as=boss` makes the player the boss (`&foe=<id>` a second hero), `&as=rival` a boss against a boss.
  const bossAs = params.get('mode') === 'boss' ? params.get('as') : null;
  const playerBoss = bossAs === 'boss' || bossAs === 'rival';
  const bossAlly = params.get('mode') === 'boss' && !playerBoss ? params.get('ally') : null;
  const bossHeroes = bossAs === 'boss' ? params.get('foe') : null;
  const squadFight =
    (params.get('mode') === '2v2' || fourVsFour) && params.get('ally') && params.get('foe')
      ? { ally: params.get('ally')!, foe: params.get('foe')!, ...(fourVsFour ? { more: fourVsFour } : {}) }
      : bossAlly
        ? { ally: bossAlly }
        : bossHeroes
          ? { foe: bossHeroes }
          : null;
  // 1 vs 1 Battle (Addendum 2): `?mode=battle&character=a&opponent=b[&watch]` plays exactly one fight (`watch`: both fighters are AI).
  // Online (18/12/2026) the same page plays a room's Boss Battle: your partner (human or AI) beside you, the boss an AI the server drives.
  const bossFight = params.get('mode') === 'boss';
  const battleFight = (params.get('mode') === 'battle' || bossFight) && !params.has('online');
  // Zombie Survival and Parkour (owner, 09/12/2026) run on the same fight engine as every other mode: `?mode=survival&character=a&scene=<arena>&difficulty=d` and
  // `?mode=parkour&character=a&scene=<course id>`.
  const survivalRun = params.get('mode') === 'survival' && !params.has('online');
  const parkourCourse =
    params.get('mode') === 'parkour' && !params.has('online')
      ? (courseById(params.get('scene') ?? '') ?? COURSES[0]!)
      : null;
  // The fighters' 3D bodies are fetched as they are first drawn (TD-411).
  enableFigureModels();
  // Renderer and physics download in parallel; physics is a separate .wasm (TD-023).
  // The fighters' cards and first pictures are fetched while the engine starts, so they are on the device before a screen shows them.
  if (!params.has('play')) {
    const pictures = menuFighters().flatMap((f) => rosterPictures(resolveCharacter(f.id, tunedLibrary())) ?? []);
    const arenas = PICTURED_ARENAS.flatMap((a) => readyArenaPicture(a) ?? []);
    preloadPictures([...pictures.map((p) => p.face), ...pictures.flatMap((p) => p.film?.still ?? []), ...arenas]);
  }
  const [app] = await Promise.all([createRenderSurface(container, GREYBOX_COLOURS.background), initPhysics()]);
  const viewport = () => ({ width: app.screen.width, height: app.screen.height });

  const assetFailures: EngineDebugInfo['assetFailures'] = [];
  const textures = createTextureLoader((failure) => {
    assetFailures.push(failure);
    console.warn(`[assets] could not load ${failure.url}: ${failure.message}`);
  });

  const intents = new PlayerIntents();
  // Settings (owner, 11/11/2026): saved in this browser; bindings apply the moment they change.
  const controlsStore = new FighterControlsStore(browserStorage());
  const loadoutStore = new LoadoutStore(browserStorage());
  // Admin-editable lore: temporary edits over published text over the built-in text (owner, 30/11/2026).
  const lore = new LoreStore(publishedLore.entries as Record<string, string>, browserStorage());
  lore.pruneTemp(); // lore published to GitHub and now deployed no longer needs its local copy
  loreText = (key, fallback) => lore.text(key, fallback);
  const settings = new SettingsState(browserStorage(), controlsStore);
  // Overlays that pause the fight (Settings, the main menu): the game ignores input while any is open.
  const pausedBy = new Set<string>();
  // The player's registered name (owner, 13/11/2026): their identity on screen; display only.
  let playerName = loadPlayerName();
  // The fighter this page plays has its own key layout, saved for the player's profile (Phase 1 A3).
  settings.activate(playerName, params.get('character') ?? DEFAULT_CAST.player);
  const blindVeil = new BlindVeil(document.body);
  // Whose blind it is decides the veil's colours (one palette per fighter, derived from its own colour once).
  const blindPalettes = new Map<string, BlindPalette | null>();
  const blindPaletteFor = (id: string | null): BlindPalette | null => {
    if (id === null) return null;
    let p = blindPalettes.get(id);
    if (p === undefined) {
      try {
        p = blindPalette(loadCharacter(id, tunedLibrary()).def.look.limb);
      } catch {
        p = null; // an unknown id keeps the default violet veil
      }
      blindPalettes.set(id, p);
    }
    return p;
  };
  const inkSplatVeil = new InkSplatVeil(document.body);
  const timeStopVeil = new TimeStopVeil(document.body);
  const illusionVeil = new IllusionVeil(document.body, container);
  const visionVeil = new VisionVeil(document.body);
  const gloomVeil = new GloomVeil(document.body);
  let gloomMs = 0;
  const aimHint = new AimHint(document.body);
  const fightIntro = new FightIntro(document.body);
  /**
   * Heavy one-off work (reading portraits back from the GPU) must never run while 3, 2, 1, FIGHT is on screen: a stall there stretches one count
   * to twice the others (owner, 14/12/2026: the words must stay one second apart). Jobs queued here run on the first frame after the countdown.
   */
  const afterIntro: (() => void)[] = [];
  const countdownOn = (): boolean =>
    (scene instanceof FightArenaScene && scene.introState !== null) || fightIntro.active;
  const whenCountdownOver = (job: () => void): void => {
    if (countdownOn()) afterIntro.push(job);
    else job();
  };
  /** False while this fight's countdown is waiting for its voice; online, no controls are sent until then, which holds the server's count too. */
  let countdownReady = false;
  /** Drawing left until a menu is opened over a fight. */
  let onFirstScreen: (() => void) | null = null;
  let lastControlsMs = performance.now();
  const desktop = new DesktopInput(intents, {
    bindings: () => settings.bindings,
    holds: () => settings.holds,
    paused: () => pausedBy.size > 0,
  });
  attachKeyboard(window, desktop);
  attachMouse(container, desktop, intents);
  attachTouchControls(document.body, intents);

  const overlay = new DebugOverlay(debugPanel);
  const fps = new FpsMeter();
  const scenes = new SceneManager({ onError: (name, error) => console.error(`[scene:${name}]`, error) });

  // Default: the office arena (Phase 4). `?scene=training-yard` opens the movement/camera test yard;
  // `?scene=engine-check` opens the Phase 0/1 engine check. `?overview` shows a whole arena at once.
  // `?missingAssetTest` (engine check) requests a texture that does not exist, to prove it cannot crash the game.
  const sceneName = params.get('scene') ?? 'office';
  // Online fight (TD-188): this page was loaded by the lobby; the saved seat says which room to rejoin. A second set of controls stands in for the opponent,
  // whom the server moves.
  const onlineInfo = params.has('online') ? readOnlineInfo() : null;
  // The other players' controls, in `remoteSeats` order (a Duel: the opponent; 2 vs 2: your partner, then the two foes).
  const onlineSeats = seatCount(onlineInfo?.mode ?? 'duel');
  // Online every copy of the fight applies the loadouts the server fights with (the room carries each player's own), so a swapped-in fifth ability is the same attack on every screen.
  const onlineLoadouts = (info: OnlineFightInfo, seats: number) => {
    if (info.mode === 'tag') return undefined;
    const at = (seat: number | undefined): { equipped: readonly string[] } | undefined => {
      const e = seat === undefined ? null : info.loadouts?.[seat];
      return e ? { equipped: e } : undefined;
    };
    const others = remoteSeats(info.seat, seats);
    if (seats === 8) return { player: at(info.seat), ally: at(others[0]), opponent: at(others[3]), foe: at(others[4]) };
    return seats === 4
      ? { player: at(info.seat), ally: at(others[0]), opponent: at(others[1]), foe: at(others[2]) }
      : { player: at(info.seat), opponent: at(others[0]) };
  };
  const onlineRemotes = onlineInfo ? Array.from({ length: onlineSeats - 1 }, () => new PlayerIntents()) : null;
  // A seat the AI plays has no human controls on this page either: the scene's own AI drives it and the server's snapshots keep it in line.
  const humanRemote = (i: number): PlayerIntents | undefined =>
    onlineInfo && !onlineInfo.botSeats?.includes(remoteSeats(onlineInfo.seat, onlineSeats)[i] ?? -1)
      ? onlineRemotes?.[i]
      : undefined;
  const optionalTextures = params.has('missingAssetTest') ? ['assets/does-not-exist.png'] : [];
  const scene: ArenaScene =
    sceneName === 'engine-check'
      ? new EngineCheckScene(app.stage, textures, viewport, optionalTextures)
      : new FightArenaScene(
          onlineLayout(
            withStarts(
              parkourCourse
                ? courseArena(parkourCourse)
                : sceneName === 'training-yard'
                  ? params.has('tutorial')
                    ? TUTORIAL_YARD
                    : TUTORIAL_ZONE
                  : sceneName === 'house'
                    ? HOUSE_FIGHT
                    : sceneName === 'colosseum'
                      ? COLOSSEUM
                      : sceneName === 'tokyo-streets'
                        ? TOKYO_STREETS
                        : sceneName === 'ruined-city'
                          ? RUINED_CITY
                          : sceneName === 'chain-cage'
                            ? CHAIN_CAGE
                            : sceneName === 'shaolin-garden'
                              ? SHAOLIN_GARDEN
                              : OFFICE,
              params.get('playerAt'),
              params.get('dummyAt'),
            ),
            onlineInfo,
          ),
          app.stage,
          intents,
          viewport,
          params.has('overview'),
          {
            ...castFromParams(params),
            // The opponent slot is parked in the solo modes; the zombies come from the wave runner.
            ...(survivalRun || parkourCourse ? { opponent: 'zombie-walker' } : {}),
            horde: survivalRun
              ? {
                  scale: HORDE_SCALE[params.get('difficulty') ?? DEFAULT_DIFFICULTY] ?? 1,
                  tuning: HORDE_TUNING[params.get('difficulty') ?? DEFAULT_DIFFICULTY],
                  finalWave: params.get('waves') === 'endless' ? null : FINAL_WAVE,
                }
              : undefined,
            course: parkourCourse ?? undefined,
            // Computer fighters draw their own four abilities; online the room's loadouts rule, and the tutorial keeps Inferno's standard four.
            randomAiLoadouts: !params.has('tutorial') && !onlineInfo,
            // The four abilities the player equipped on fighter select (master plan B14).
            // The tutorial uses Inferno's standard four abilities, whatever was equipped before.
            loadouts: params.has('tutorial')
              ? undefined
              : onlineInfo
                ? onlineLoadouts(onlineInfo, onlineSeats)
                : {
                    player: loadoutStore.get(playerName, params.get('character') ?? DEFAULT_CAST.player),
                    // 3 vs 3: every fighter of the player's team keeps the abilities equipped for him on the select screen.
                    ...(teamFight ? { team: teamFight.player.map((id) => loadoutStore.get(playerName, id)) } : {}),
                  },
            difficulty:
              params.get('mode') === 'tournament' && params.has('match') && params.has('watch')
                ? WATCHED_AI_DIFFICULTY // a computer-versus-computer tournament battle is always Expert
                : (onlineInfo?.difficulty ?? params.get('difficulty') ?? undefined),
            // Open Zone (practice) starts with the opponent off: it fights only when the switch was turned on (`?fightback=1`).
            fightBack: params.has('tutorial')
              ? false
              : params.has('practice')
                ? params.get('fightback') === '1'
                : params.get('fightback') !== '0',
            // One Open Zone toggle: the opponent moves and fights (dummy included) or stands still and passive (`?fightback=0`); `?dummy=active` still forces it on.
            dummyActive: params.has('tutorial')
              ? false
              : params.has('practice')
                ? params.get('fightback') === '1'
                : params.get('dummy') === 'active',
            // A tournament match ends; `watch` is an AI battle the player watches (owner, 13/11/2026).
            match:
              (params.get('mode') === 'tournament' && params.has('match')) ||
              teamFight ||
              squadFight ||
              battleFight ||
              (onlineInfo && onlineInfo.mode !== 'open')
                ? { spectate: params.has('watch') }
                : undefined,
            humanOpponent: humanRemote(onlineSeats === 8 ? 3 : onlineSeats === 4 ? 1 : 0),
            humanSquad: onlineRemotes && onlineSeats === 4 ? { ally: humanRemote(0), foe: humanRemote(2) } : undefined,
            humanCrowd: onlineRemotes && onlineSeats === 8 ? onlineRemotes.map((_, i) => humanRemote(i)) : undefined,
            // 3 vs 3 (owner, 13/11/2026): both teams of three, tag team.
            teams:
              teamFight ??
              (onlineInfo?.mode === 'tag' && onlineInfo.crew && onlineInfo.foeCrew
                ? { player: onlineInfo.crew, opponent: onlineInfo.foeCrew }
                : undefined),
            squad: squadFight ?? undefined,
            boss: bossAs === 'rival' ? 'both' : playerBoss ? 'player' : bossFight,
          },
        );
  if (!(await scenes.switchTo(() => scene))) throw new Error(`${scene.name} scene failed to load`);
  // Automated browsers (tests, CI: navigator.webdriver) skip the ambience unless asked for: headless
  // software audio rendering starves the page on small CI machines.
  const automated = typeof navigator !== 'undefined' && navigator.webdriver === true;
  // The title first: a fresh visit, or `?home` (Leave from a page that had to be settled first).
  const menuFirst =
    scene instanceof FightArenaScene &&
    ((!automated && !params.has('play')) || params.has('home') || params.has('lobby'));
  // The fighters on screen asked for their 3D bodies: wait for those, but never longer than this on a slow connection (they then change over when it arrives).
  // Behind the title nobody sees them, so the menu does not wait.
  if (!menuFirst) await Promise.race([figuresReady(), new Promise((done) => setTimeout(done, FIGURE_WAIT_MS))]);
  // Fight arenas are drawn in the 2.5D view: keys and the joystick move along the screen (TD-045).
  if (scene instanceof FightArenaScene) intents.screenToWorld = (v) => screenDirToWorld(v.x, v.y);
  (scene instanceof FightArenaScene ? scene.floorLayer : scene.world)?.addChild(overlay.colliderLayer);

  // Online Open Zone: changing fighter goes through the server (it tells every screen the same thing).
  let openZoneSend: ((m: ClientMessage) => void) | null = null;
  let onlineLeave: (() => void) | null = null;
  let onlineLobby: (() => void) | null = null;
  // Online: connect, rejoin the seat, and start sending controls; the server's snapshots drive the opponent and correct this fighter.
  let online: OnlineSession | null = null;
  if (onlineInfo && scene instanceof FightArenaScene) {
    const note = document.createElement('div');
    note.className = 'online-note';
    document.body.append(note);
    // After a match both players go back to the multiplayer lobby, still in the same room (owner, 03/12/2026): replay, change fighters or pick another mode.
    let returnTimer: ReturnType<typeof setTimeout> | null = null;
    const toLobby = (): void => {
      if (returnTimer) clearTimeout(returnTimer);
      sessionStorage.removeItem(ONLINE_STORAGE_KEY);
      window.location.search = '?lobby';
    };
    const finish = (text: string, autoReturnS = 0): void => {
      note.textContent = text;
      note.classList.add('show', 'final');
      const back = document.createElement('button');
      back.className = 'ui-btn fe-go';
      back.textContent = 'Back to lobby';
      back.addEventListener('click', toLobby);
      note.append(document.createElement('br'), back);
      if (autoReturnS > 0) returnTimer = setTimeout(toLobby, autoReturnS * 1000);
    };
    // A dropped or silent connection is retried, never fatal: the seat is held for 30 s and the game goes on locally meanwhile.
    let lastSnapMs = performance.now();
    let attempts = 0;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    const showNote = (text: string): void => {
      if (note.classList.contains('final')) return;
      note.textContent = text;
      note.classList.add('show');
    };
    const retry = (detail?: string): void => {
      if (note.classList.contains('final') || reconnectTimer) return;
      if (attempts >= 15) {
        finish('Could not reconnect to the room.');
        return;
      }
      attempts++;
      showNote(detail ? `Connection lost: ${detail}. Reconnecting...` : 'Connection lost: reconnecting...');
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        client.reconnect();
      }, 2000);
    };
    const chat = new ChatPanel(document.body, {
      send: (text) => client.send({ t: 'chat', text }),
      roomCode: () => onlineInfo.code,
    });
    const client = new OnlineClient({
      chat: (line) => chat.addLine(line),
      chatlog: (lines) => chat.setLog(lines),
      room: () => {
        attempts = 0;
        lastSnapMs = performance.now();
        if (!note.classList.contains('final')) note.classList.remove('show');
      },
      error: (m) => finish(m),
      closed: (reason, detail) => {
        if (note.classList.contains('final')) return;
        if (reason === 'expired' || reason === 'host-left' || reason === 'kicked') finish('The room was closed.');
        else retry(detail);
      },
      snap: (s, relay, relays) => {
        lastSnapMs = performance.now();
        online?.onSnapshot(s, relay, relays);
      },
      swap: (seat, fighter, equipped) => {
        if (seat === onlineInfo.seat) applyOwnSwap(fighter, equipped);
        else if (
          scene instanceof FightArenaScene &&
          scene.replaceFighter('opponent', fighter, equipped ? { equipped } : undefined)
        ) {
          const left = portraitById.get(scene.playerFighter.def.id);
          const right = portraitById.get(fighter);
          if (left && right) topHud.setPortraits(left, right);
        }
      },
      result: (m) =>
        m.by === 'ended'
          ? finish('Open Zone ended.', 1.5)
          : finish(
              `${m.winner === (teamOfSeat(onlineInfo.seat, onlineSeats) === 0 ? 'p1' : 'p2') ? 'YOU WIN' : 'YOU LOSE'}${m.by === 'forfeit' ? ' (opponent left)' : ''}`,
              8,
            ),
    });
    // No snapshot for a few seconds while the socket looks open is a frozen link (a network switch, a sleeping phone): open a fresh one.
    setInterval(() => {
      if (note.classList.contains('final') || reconnectTimer) return;
      if (performance.now() - lastSnapMs > 4000 && !scene.matchResult) {
        lastSnapMs = performance.now();
        client.reconnect();
      }
    }, 1000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && !note.classList.contains('final')) client.reconnect();
    });
    if (onlineInfo.mode === 'open') openZoneSend = (m) => client.send(m);
    // Back to Lobby (in Settings) returns to the multiplayer lobby, in the same room: the Open Zone ends for both, a Duel is forfeited by the one who leaves.
    onlineLobby = () => {
      client.send({ t: 'stop' });
      setTimeout(toLobby, 400);
    };
    // Main Menu (owner, 05/12/2026) settles the fight the same way, then goes to the title. The room is NOT left: the others stay in it, and Multiplayer
    // rejoins it from the saved room (a guest's seat is held for the reconnect window, the host's for good).
    onlineLeave = () => {
      client.send({ t: 'stop' });
      setTimeout(() => {
        if (returnTimer) clearTimeout(returnTimer);
        sessionStorage.removeItem(ONLINE_STORAGE_KEY);
        window.location.search = params.has('mute') ? '?home&mute' : '?home';
      }, 400);
    };
    online = new OnlineSession(
      scene,
      intents,
      onlineRemotes ?? [],
      onlineInfo.seat,
      (frame) => client.send({ t: 'input', frame }),
      onlineSeats,
    );
    client.resume(onlineInfo.code, onlineInfo.token);
    client.join(onlineInfo.code, onlineInfo.name);
  }

  if (params.has('debug')) overlay.setVisible(true);
  onDebugToggle(window, () => overlay.toggle());
  const combatText = new CombatText(document.body);
  const abilityHud = new AbilityHud(
    document.body,
    () => settings.bindings,
    (slot) => intents.pressAbility(slot),
  ); // after the touch controls: it paints their ability buttons
  const clashHud = new ClashHud(document.body);
  const topHud = new TopHud(document.body, (id) => portraitById.get(id));
  const portraitById = new Map<string, string>();
  const teamRoster = new TeamRoster(document.body, (id) => portraitById.get(id));
  // Zombie Survival and Parkour: their own pill, objective and banners over the shared fight HUD.
  const runHud = survivalRun || parkourCourse ? new RunHud(document.body) : null;
  runHud?.setObjective(
    survivalRun
      ? 'Survive every wave. Fight the zombies with your attacks and abilities.'
      : `Reach the golden platform. Falling costs 3 s and sends you to your last checkpoint.`,
  );
  // Open Zone: the opponent on/off switch in the middle of the top bar (owner, 02/12/2026); it takes effect at once.
  if (scene instanceof FightArenaScene && params.has('practice') && !params.has('tutorial') && !scene.match) {
    const fight = scene;
    topHud.setOpponentSwitch({
      get: () => fight.fightBack,
      set: (on) => fight.setOpponentActive(on),
      // Change Opponent (owner, 20/12/2026): only in a local Open Zone fight; online the other side is a person.
      ...(onlineInfo ? {} : { change: () => openOpponentPicker() }),
    });
  }
  const showcase = new UltimateShowcase(document.body);
  const sound = new SoundBoard();
  sound.muted = params.has('mute');
  window.addEventListener(SOUNDS_CHANGED, () => sound.warmCustom());
  // Background ambience (owner, 12/11/2026: soundscapes, never music): each map its own;
  // `?ambience=<id>` previews any (e.g. the menu's `tunnel`), `?ambience=none` turns it off.
  const music = new AmbiencePlayer();
  music.setMuted(sound.muted);
  // Fullscreen from the first input on every device (owner, 13/11/2026); automated browsers stay
  // windowed unless a test asks (`?fullscreen`), so their screenshots keep the page's own size.
  // Desktop can be set to stay in the window instead, the whole game scaled to fit it (owner, 23/12/2026).
  const windowed = !touchDevice && DISPLAY.desktopFullscreen === 0;
  setWindowed(windowed);
  if (windowed) exitFullscreen();
  const fullscreenWanted = !windowed && (!automated || params.has('fullscreen'));
  const goFullscreen = (): void => {
    if (fullscreenWanted) enterFullscreen();
  };
  const arenaAmbience = scene instanceof FightArenaScene && !automated ? scene.arena.ambience : undefined;
  const ambienceId = params.get('ambience') ?? arenaAmbience;
  const ambienceDef = ambienceId ? (AMBIENCES[ambienceId] ?? null) : null;
  music.play(ambienceDef);
  // Battle music (owner, 12/11/2026): the map's own track loops from FIGHT! for the whole fight.
  // `?music=<id>` picks any, `?music=none` turns it off; automated browsers skip it like the ambience.
  // Every arena has battle music: its own where it has one, the default otherwise (owner, 23/12/2026).
  const wanted = params.get('music');
  const picked = wanted ? BATTLE_MUSIC[wanted] : undefined;
  const battleClip = wanted
    ? picked && new AudioClip(picked)
    : scene instanceof FightArenaScene && !automated
      ? arenaClip(scene.arena)
      : undefined;
  const countdown = new AudioClip(FIGHT_COUNTDOWN);
  // Menu music (owner, 13/11/2026): on the title screen and every menu, looping; it gives way to
  // the battle music in a fight. Browsers only allow sound after the first tap or key.
  // One director owns every background track of this page: only the screen's own music plays (menu music in the menus, the arena's
  // battle music in a fight), tracks give way with a fade, and nothing plays twice or carries over after leaving.
  const musicDirector = new MusicDirector(() =>
    sound.context && sound.musicBus ? { ctx: sound.context, out: sound.musicBus } : null,
  );
  musicDirector.register('menu', new MusicLoop(new SlotClip([MENU_MUSIC_SLOT], MENU_MUSIC)));
  if (battleClip) musicDirector.register('battle', new MusicLoop(battleClip));
  musicDirector.setMuted(sound.muted);
  musicDirector.attachPageLifecycle(window);
  const click = new AudioClip(UI_CLICK);
  /** The menu track plays at this share of its level under the Admin Console (the select screen uses 0.4). */
  const ADMIN_MUSIC_DUCK = 0.35;
  const menusUp = (): boolean => ['menu', 'front', 'tournament', 'admin'].some((k) => pausedBy.has(k));
  // Owner, 13/11/2026: the menu music runs through every menu, gives way to the battle music when
  // a fight starts, and comes back slowly once the battle is over.
  let battleOver = false;
  let reportMusic: (() => void) | null = null;
  const updateMenuMusic = (): void => {
    // The arena's ambience belongs to the fight: any menu over it (pause, main menu, tournament screens) silences it, and it returns with the fight.
    music.play(menusUp() ? null : ambienceDef);
    if (automated && !params.has('music')) return;
    const want = musicFor({ menusUp: menusUp(), fightStarted, battleOver });
    // The battle music fades slowly after the fight; otherwise tracks give way quickly. 'none' (the intro) is silence.
    musicDirector.request(want === 'none' ? null : want, {
      fadeInS: battleOver && want === 'menu' ? 5 : undefined,
      fadeOutS: battleOver ? 2.5 : want === 'menu' ? 0.6 : 0.8,
    });
    reportMusic?.();
  };
  /** The fight has begun (FIGHT!, or straight away without an intro): start the music once audio is on. */
  let fightStarted = false;
  const startBattleMusic = (): void => updateMenuMusic();
  // The game falls silent the moment its tab is hidden, and plays on when you come back (owner).
  pauseAudioWhenHidden(document, () => sound.context, window);
  // A page reached from the game itself (Play, a tournament step) tries to start its sound at once:
  // the browser allows it where the player has already interacted with the game; otherwise it
  // waits for the first tap or key as before.
  if (!automated && (params.has('play') || params.has('mode'))) {
    sound.unlock();
    if (sound.context && sound.musicBus) {
      music.attach(sound.context, sound.musicBus);
      void click.load(sound.context);
      void countdown.load(sound.context);
      updateMenuMusic();
    }
  }
  onFirstInput(window, () => {
    void sound.context?.resume();
    sound.unlock();
    if (sound.context && sound.musicBus) music.attach(sound.context, sound.musicBus);
    if (sound.context) void countdown.load(sound.context); // ready before the countdown
    if (sound.context) void click.load(sound.context);
    updateMenuMusic();
  });
  onToggleMute(window, () => {
    sound.muted = !sound.muted;
    music.setMuted(sound.muted);
    musicDirector.setMuted(sound.muted);
  });
  const applyAudio = (): void => {
    music.setVolume(settings.current.musicVolume);
    musicDirector.setVolume(settings.current.musicVolume);
    sound.setVolume(settings.current.sfxVolume);
    document.documentElement.style.setProperty('--touch-scale', String(settings.current.touchScale));
  };
  applyAudio();
  const controlsHint = (): string => {
    const b = settings.bindings;
    const k = codeLabel;
    return `move ${k(b.moveUp)}${k(b.moveLeft)}${k(b.moveDown)}${k(b.moveRight)} · sprint ${k(b.sprint)} · jump ${k(b.jump)} · ${k(b.attack)}: attack (hold: block) · ${k(b.dodge)}: dodge · ${k(b.ability1)}/${k(b.ability2)}/${k(b.ability3)} abilities · ${k(b.ultimate)} ultimate (aimed abilities: WASD moves the target, the same key again confirms, Esc cancels) · ${k(b.grab)} grab / throw · Esc settings`;
  };
  onToggleDummyAttacks(window, () => {
    if (!(scene instanceof FightArenaScene)) return;
    scene.dummyAttacks = !scene.dummyAttacks;
    status.textContent = `Stickman Arena · dummy attacks ${scene.dummyAttacks ? 'ON' : 'OFF'} · ${controlsHint()}`;
  });
  onDebugImpact(window, () => {
    if (overlay.enabled && scene instanceof FightArenaScene) scene.debugImpact();
  });

  const debug: EngineDebugInfo = {
    ready: false,
    timings: {},
    scene: scenes.active?.name ?? null,
    physicsSteps: 0,
    framesRendered: 0,
    arenaFramesDrawn: 0,
    crate: null,
    player: null,
    camera: null,
    dummy: null,
    dummyAttacks: false,
    doors: [],
    props: { total: 0, broken: 0, awake: 0 },
    abilities: null,
    sfx: [],
    sounds: [],
    ambience: music.current,
    musicPlaying: false,
    uiClicks: 0,
    menuMusicPlaying: false,
    musicTracks: [],
    musicWanted: null,
    aimSpot: null,
    setDummyHp() {}, // replaced once the scene exists
    clash: null,
    startClash() {}, // replaced once the scene exists
    fillMeter() {}, // replaced once the scene exists
    damageWall() {}, // replaced once the scene exists
    assetFailures,
    debugOverlay: { enabled: false, segments: 0, fps: 0 },
    setTimeScale() {}, // replaced once the loop exists
    readPixel(xFrac, yFrac) {
      app.render();
      const gl = (app.renderer as WebGLRenderer).gl;
      const x = Math.floor(Math.min(1, Math.max(0, xFrac)) * (gl.drawingBufferWidth - 1));
      const y = Math.floor((1 - Math.min(1, Math.max(0, yFrac))) * (gl.drawingBufferHeight - 1));
      const out = new Uint8Array(4);
      gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, out);
      return [out[0] ?? 0, out[1] ?? 0, out[2] ?? 0, out[3] ?? 0];
    },
  };
  reportMusic = (): void => {
    debug.menuMusicPlaying = musicDirector.want === 'menu'; // wanted (it starts with the first input); musicTracks is what is audible
    debug.musicTracks = musicDirector.audibleIds;
    debug.musicWanted = musicDirector.want;
  };
  reportMusic();
  // Fades change what is audible between requests, so the report follows the director.
  window.setInterval(() => reportMusic?.(), 50);
  if (scene instanceof FightArenaScene) debug.screenOf = (x, y, z = 0) => scene.worldToScreen(x, y, z);
  // The live scene for tools: in development, or when a browser test asks for it (a flag in this
  // browser's storage that survives page changes). Nothing valuable is decided in the client, so
  // this gives no advantage that counts (security rules).
  if (import.meta.env.DEV || testHooksOn()) debug.sceneRef = scene;
  window.__stickmanDebug = debug;

  let physicsSteps = 0;
  let lastFrameMs: number | null = null;
  const governor = new HeatGovernor();
  let pictureLost = false;
  let applyEase = (): void => {};
  let sharpen = (): void => {};
  /** When this display frame's work began, for the governor. */
  let workSinceMs = 0;
  // When the countdown's current word went up: only time since then is made up, not the time it took to draw the word itself (TD-373).
  let countWordShownMs = 0;
  const loop = new GameLoop({
    update(stepS) {
      if (workSinceMs === 0) workSinceMs = performance.now();
      scenes.update(stepS);
      if (countdownReady) online?.step(stepS);
      physicsSteps++;
    },
    lostTime(droppedS) {
      if (scene instanceof FightArenaScene)
        scene.catchUpCountdown(Math.min(droppedS, (performance.now() - countWordShownMs) / 1000));
    },
    render(alpha) {
      const now = performance.now();
      // Clamp so a long stall does not fling animations or the camera.
      const frameDtS = lastFrameMs === null ? 0 : Math.min(0.1, (now - lastFrameMs) / 1000) * loop.timeScale;
      const frameS = lastFrameMs === null ? 0 : (now - lastFrameMs) / 1000;
      if (frameS > 0) fps.addFrame(frameS);
      lastFrameMs = now;

      // The front end (title, Game Modes, fighter select) is a full-screen opaque page over a frozen arena: drawing that arena every frame cost a phone or
      // tablet its whole frame budget and made fighter select lag (owner, 02/12/2026). While it is up the arena is not rendered; the first frame after
      // it closes draws it again. The fighter settings menu ('menu') is just as opaque and full-screen; drawing a fight behind it made the page crawl at
      // about 5 frames per second without a GPU (02/12/2026).
      const arenaHidden = pausedBy.has('front') || pausedBy.has('menu') || pictureLost;
      if (!arenaHidden) scenes.render(alpha, frameDtS);
      if (!arenaHidden && overlay.enabled && scene.physics) {
        overlay.draw(scene.physics.debugLines(), {
          FPS: fps.fps.toFixed(0),
          ...scene.debugStats(),
          colliders: scene.physics.colliderCount,
          'asset failures': assetFailures.length,
        });
      }
      if (!arenaHidden) {
        sharpen();
        if (scene instanceof FightArenaScene) scene.beforeDraw(app.renderer);
        app.render();
        debug.arenaFramesDrawn++;
        if (
          touchDevice &&
          pausedBy.size === 0 &&
          governor.frame(frameS, (performance.now() - (workSinceMs || now)) / 1000)
        )
          applyEase();
        workSinceMs = 0;
      }

      debug.framesRendered++;
      debug.physicsSteps = physicsSteps;
      if (scene instanceof EngineCheckScene) debug.crate = scene.state.crate;
      if (scene instanceof FightArenaScene) {
        debug.player = scene.player;
        {
          // Hold actions need real time; and in a tag fight each teammate has their own keys.
          const now = performance.now();
          desktop.update(Math.min(0.1, (now - lastControlsMs) / 1000));
          lastControlsMs = now;
          const playing = scene.playerFighter.def.id;
          if (playing !== settings.activeFighter) {
            desktop.releaseAll();
            settings.activate(playerName, playing);
          }
        }
        showUtilityAction(document.body, debug.player.utility);
        showDodgeReady(document.body, debug.player.dodgeReady);
        showStickAiming(document.body, debug.player.beamAiming);
        const seen = viewAfflictions(debug.player, scene.match?.spectate === true);
        blindVeil.update(seen.blindS, seen.glareS, blindPaletteFor(seen.blindFrom));
        inkSplatVeil.update(seen.splatS ?? 0);
        timeStopVeil.update(scene.timeStopView.active, scene.timeStopView.resumeS);
        illusionVeil.update(scene.illusionDazeS);
        {
          // Lights out: the circle the player can still see, centred on their body, in screen pixels.
          const p = seen;
          // Spectators of a watched AI battle are not in the dark: only a fighter someone is playing is.
          const at = inTheDark(p.darkS, scene.match?.spectate === true) ? scene.worldToScreen(p.x, p.y, 0.9) : null;
          const edge =
            at && Number.isFinite(p.sightM)
              ? scene.worldToScreen(p.x + p.sightM * Math.SQRT1_2, p.y - p.sightM * Math.SQRT1_2, 0.9)
              : null;
          const r = at && edge ? Math.hypot(edge.x - at.x, edge.y - at.y) : 0;
          visionVeil.update(p.darkS, at, r, p.nightVisionS);
          // Zanei's darkness: dim and blurred, clearest round the player's own fighter.
          const look = gloomLook(p);
          const mid = look.blur > 0 ? scene.worldToScreen(p.x, p.y, 0.9) : null;
          const rim = mid ? scene.worldToScreen(p.x + 1.4, p.y - 1.4, 0.9) : null;
          const nowMs = performance.now();
          gloomVeil.update(
            look,
            mid,
            mid && rim ? rim.x - mid.x : 0,
            touchDevice,
            Math.min(0.1, (nowMs - gloomMs) / 1000),
          );
          gloomMs = nowMs;
          // Poison fog: the same circle of sight, but a green haze instead of black.
          const fogAt =
            p.fogS > 0 && Number.isFinite(p.sightM) && scene.match?.spectate !== true
              ? scene.worldToScreen(p.x, p.y, 0.9)
              : null;
          const fogEdge =
            fogAt && Number.isFinite(p.sightM)
              ? scene.worldToScreen(p.x + p.sightM * Math.SQRT1_2, p.y - p.sightM * Math.SQRT1_2, 0.9)
              : null;
          visionVeil.updateFog(
            p.fogS,
            fogAt,
            fogAt && fogEdge ? Math.hypot(fogEdge.x - fogAt.x, fogEdge.y - fogAt.y) : 0,
          );
        }
        aimHint.update(
          scene.targeting,
          document.body.classList.contains('touch-mode'),
          settings.bindings,
          // Beam steering instructions belong to the Tutorial only (owner, 08/12/2026); a normal fight shows none.
          params.has('tutorial') ? scene.beamingName : null,
        );
        // If the clip has not loaded yet, a synthesised hit marks FIGHT instead.
        // One clock (owner, 13/12/2026): each word is cut from the clip and started on the frame its text appears.
        const began = fightIntro.update(scene.introState);
        if (began) countWordShownMs = performance.now();
        if (afterIntro.length > 0 && !countdownOn()) for (const job of afterIntro.splice(0)) job();
        if (began && began !== 'done' && began !== 'lead-in') {
          const slice = COUNTDOWN_WORD_SLICES[began];
          const heard = sound.playClipSlice(countdown.ready, slice.startS, slice.durS, FIGHT_COUNTDOWN.level);
          if (!heard && began === 'fight') sound.play('intro-fight', 1.2);
        }
        if (began === 'fight') {
          fightStarted = true;
          startBattleMusic();
        }
        if (!scene.introState && !fightIntro.active && !fightStarted && !menu.isOpen) {
          fightStarted = true; // no intro (skipped): the music starts with the fight
          startBattleMusic();
        }
        debug.musicPlaying = musicDirector.isPlaying('battle');
        {
          const spot = scene.ultAim?.to ?? scene.pointAimState?.to ?? null;
          debug.aimSpot = spot ? { x: spot.x, y: spot.y } : null;
        }
        debug.camera = scene.cameraState ? { ...scene.cameraState } : null;
        debug.dummy = scene.dummy;
        debug.dummyAttacks = scene.dummyAttacks;
        const events = scene.drainEvents();
        combatText.show(events, (x, y) => scene.worldToScreen(x, y));
        abilityHud.update(scene.abilityHud);
        tutorialFrame?.();
        teamFrame?.();
        if (runHud) {
          const z = scene.hordeHud;
          if (z) runHud.survival(z);
          const run = scene.course;
          if (run) {
            const c = run.course;
            runHud.parkour({
              course: c.name,
              timeS: run.timeS,
              falls: run.falls,
              checkpointsSaved: c.checkpoints.filter((k) => k <= run.checkpoint).length,
              checkpointsTotal: c.checkpoints.length,
              progress: run.progress / (c.pads.length - 1),
              running: run.phase === 'running',
            });
            for (const ev of scene.drainCourseEvents()) {
              if (ev.kind === 'checkpoint') runHud.toast('CHECKPOINT', 'Progress saved', 'good', 1400);
              else if (ev.kind === 'fall') runHud.toast('YOU FELL', '+3 s, back to your checkpoint', 'bad', 1500);
              else if (ev.kind === 'skip')
                runHud.toast('NO SHORTCUTS', 'Every platform has to be crossed', 'bad', 1800);
            }
          }
        }
        teamRoster.update(scene.teamRoster);
        const hud = scene.topHud;
        topHud.update(
          playerName && !scene.match?.spectate && (!hud.leftMate || hud.crowd) // four names share the row in a 2 vs 2: the fighter's alone fits
            ? { ...hud, left: { ...hud.left, name: `${displayName(playerName)} · ${hud.left.name}` } }
            : hud,
        );
        if (scene.matchResult && !battleOver) {
          // The battle is over: its music fades out and the menu music slowly returns.
          battleOver = true;
          updateMenuMusic();
        }
        if (scene.drainShowcases() > 0) showcase.play();
        clashHud.update(scene.clashHud);
        debug.clash = scene.clashHud.state;
        for (const { id, gain } of scene.drainSoundCues()) {
          sound.play(id, gain);
          debug.sounds.push(id);
          if (debug.sounds.length > 16) debug.sounds.shift();
        }
        debug.abilities = scene.abilityHud;
        debug.sfx = scene.abilities?.sfxLog.slice(-12) ?? [];
        debug.doors = scene.doorStates;
        const props = scene.propStates;
        debug.props = {
          total: props.length,
          broken: props.filter((p) => p.broken).length,
          awake: props.filter((p) => p.awake).length,
        };
      }
      debug.debugOverlay = { enabled: overlay.enabled, segments: overlay.drawnSegments, fps: fps.fps };
    },
  });
  if (scene instanceof FightArenaScene) {
    debug.startClash = () => scene.startClash();
    debug.fillMeter = () => scene.playerFighter.caster?.fillMeter();
    debug.damageWall = (index, damage, fire = false) => {
      const r = scene.arena.interiorWalls?.[index];
      if (r) scene.walls?.hitWhere((w) => w === r, { damage, direction: { x: 1, y: 0 }, fire });
    };
    debug.setDummyHp = (hp: number) => {
      scene.dummyFighter.combatant.setHpForDebug(hp);
    };
  }
  // Slow motion for reviewing animations, e.g. ?slowmo=0.25 (debug; clamped so the game never stalls by URL).
  const slowmo = Number(params.get('slowmo'));
  if (slowmo > 0) loop.timeScale = Math.min(1, Math.max(0.05, slowmo));
  debug.setTimeScale = (scale: number) => {
    loop.timeScale = Math.min(1, Math.max(0, scale));
  };
  const pace = (): void => {
    const most = touchDevice ? TOUCH_MAX_RENDER_HZ : MAX_RENDER_HZ;
    loop.maxRenderHz = pausedBy.size > 0 && loop.timeScale === 0 ? PAUSED_RENDER_HZ : (governor.maxHz ?? most);
  };
  pace();
  loop.start();

  // Combat controls only during a fight (owner, 13/11/2026): never on the menu, fighter pages,
  // the tournament draw or a watched battle, however the page is scrolled. The stylesheet hides
  // them unless the body has `fighting`.
  const showCombatControls = (): void => {
    const screenUp = ['menu', 'front', 'tournament'].some((k) => pausedBy.has(k));
    document.body.classList.toggle(
      'fighting',
      scene instanceof FightArenaScene &&
        !screenUp &&
        !document.body.classList.contains('spectating') &&
        scene.match?.spectate !== true,
    );
  };
  // The settings screen pauses the fight while open (the game ignores input, nothing moves).
  let timeScaleBeforeSettings = loop.timeScale;
  const setPaused = (reason: string, on: boolean): void => {
    const was = pausedBy.size > 0;
    if (on) pausedBy.add(reason);
    else pausedBy.delete(reason);
    const now = pausedBy.size > 0;
    showCombatControls();
    updateMenuMusic();
    if (now && onFirstScreen) {
      const draw = onFirstScreen;
      onFirstScreen = null;
      // Not after the countdown: it stands still while this screen is open, so its faces would never come (owner, 25/12/2026).
      draw();
    }
    if (was === now) return;
    desktop.releaseAll();
    intents.clear();
    if (now) {
      timeScaleBeforeSettings = loop.timeScale;
      loop.timeScale = 0;
    } else loop.timeScale = timeScaleBeforeSettings;
    pace();
  };
  // A phone short of memory takes the graphics away for a moment. A fight against the computer waits until they are back, and the floor and walls, which were
  // painted once, are painted again: they stayed black for the rest of the fight (owner, 25/12/2026).
  app.canvas.addEventListener('webglcontextlost', () => {
    pictureLost = true;
    if (!online) setPaused('picture', true);
  });
  app.canvas.addEventListener('webglcontextrestored', () => {
    if (scene instanceof FightArenaScene) scene.repaint();
    pictureLost = false;
    setPaused('picture', false);
  });
  // The main menu (owner: Settings has a button to leave the game): fighter and arena, then Play.
  const cast = castFromParams(params);
  const currentChoice = {
    fighter: cast.player ?? DEFAULT_CAST.player,
    arena: sceneName,
    opponent: cast.opponent ?? DEFAULT_CAST.opponent,
    difficulty: difficultyFor(params.get('difficulty')).id,
    mode: (params.get('mode') === 'tournament' ? 'tournament' : 'practice') as 'practice' | 'tournament',
  };
  const menu = new MainMenu(
    document.body,
    adminFighters(),
    MENU_ARENAS,
    menuOpponents(),
    Object.values(DIFFICULTIES).map((d) => ({ id: d.id, name: d.label })),
    currentChoice,
    (choice) => {
      goFullscreen();
      if (choice.mode === 'tournament') {
        const pool = menuFighters().map((f) => ({ fighter: f.id, name: f.name }));
        const size = tournamentSizes(true)[0]!; // the settings screen has no size choice: that is on fighter select
        openEntrantPicker(document.body, {
          fighters: pool.map((f) => ({ id: f.fighter, name: f.name })),
          player: choice.fighter,
          size,
          face: (id) => portraitById.get(id),
          onStart: (entrants) => startTournament({ ...choice, size, entrants }, pool, params.has('mute'), playerName),
        });
        return;
      }
      const preview = menuFromConsole && isAdminName(playerName);
      if (
        !preview &&
        params.get('mode') !== 'tournament' &&
        choice.fighter === currentChoice.fighter &&
        choice.arena === currentChoice.arena &&
        choice.opponent === currentChoice.opponent &&
        choice.difficulty === currentChoice.difficulty
      ) {
        menu.setOpen(false);
        return;
      }
      const next = new URLSearchParams();
      next.set('character', choice.fighter);
      if (choice.arena !== 'office') next.set('scene', choice.arena);
      if (choice.opponent !== DEFAULT_CAST.opponent) next.set('opponent', choice.opponent);
      if (choice.difficulty !== DEFAULT_DIFFICULTY) next.set('difficulty', choice.difficulty);
      if (params.has('mute')) next.set('mute', '');
      next.set('play', '');
      if (preview) next.set('preview', ''); // a test of the locally saved changes: Settings gets a way back to the fighter settings
      window.location.search = next.toString();
    },
    (open) => setPaused('menu', open),
    (id) => {
      // The details screen: ratings and abilities for this device, with the player's own keys.
      const def = loadCharacter(id, tunedLibrary()).def;
      const sheet = fighterSheet(
        def,
        touchDevice ? 'touch' : 'desktop',
        settings.bindings,
        loadoutStore.get(playerName, id),
      );
      // Weight and Clash advantage (spec 10.4): ranked from the real Clash formula over the playable roster, never typed in.
      const roster = rankClash(
        playableFighters(tunedLibrary()).map((c) => clashEntry(loadCharacter(c.id, tunedLibrary()).def)),
      );
      const mine = roster.findIndex((e) => e.id === id);
      return {
        ...sheet,
        // A lore edit may use {slots} too ({delivery.durationS|secs}); they are filled from this fighter's own numbers.
        abilities: sheet.abilities.map((a) => ({
          ...a,
          description: abilityText(
            lore.text(`ability:${a.id}:desc`, a.description),
            Object.values(def.abilities ?? {}).find((d) => (d as { id?: string } | undefined)?.id === a.id),
          ),
        })),
        ...(mine >= 0
          ? {
              clash: {
                weightKg: roster[mine]!.weightKg,
                style: roster[mine]!.style,
                factor: roster[mine]!.factor,
                rank: mine + 1,
                of: roster.length,
                top: roster.slice(0, 5),
              },
            }
          : {}),
      };
    },
  );
  // Admin fighter settings on each fighter's page (owner, 13/11/2026): edits apply at once to the
  // menu and to the next fight on this device.
  const fighterHost = fighterSettingsHost((id) => {
    tuned = null;
    configStore.checkpoint(`Local Save: ${BUILT_IN_LIBRARY.characters[id]?.displayName ?? id}`);
    const name = tunedLibrary().characters[id]?.displayName;
    if (name) menu.setFighterName(id, name);
    void drawPortraits();
  });
  // Settings → Leave: back to the menu, unless this page sets its own (a tournament fight is settled).
  let drawStances = async (): Promise<void> => {};
  let tutorialFrame: (() => void) | null = null;
  let teamFrame: (() => void) | null = null;
  let onPortraits: ((urls: ReadonlyMap<string, string>) => void) | null = null;
  /** 3 vs 3: a new fight with this team against a fresh random AI team. */
  const goToTeamFight = (
    team: readonly string[],
    arena: string,
    difficulty: string,
    against?: readonly string[],
  ): void => {
    goFullscreen();
    const foes =
      against?.length === 3
        ? against
        : aiTeam(
            menuFighters().map((f) => f.id),
            Math.random,
          );
    const next = new URLSearchParams();
    next.set('mode', '3v3');
    next.set('team', team.join(','));
    next.set('foes', foes.join(','));
    next.set('character', team[0]!);
    next.set('opponent', foes[0]!);
    if (arena !== 'office') next.set('scene', arena);
    next.set('difficulty', difficulty);
    if (params.has('mute')) next.set('mute', '');
    next.set('play', '');
    window.location.search = next.toString();
  };
  /** 2 vs 2: a new fight with this fighter, a random AI partner and two random AI foes. */
  const goToSquadFight = (
    fighter: string,
    arena: string,
    difficulty: string,
    picks?: { ally?: string; foes?: readonly [string, string]; watch?: boolean },
  ): void => {
    goFullscreen();
    const pool = menuFighters().map((f) => f.id);
    const pick = (): string => pool[Math.floor(Math.random() * pool.length)]!;
    const next = new URLSearchParams();
    next.set('mode', '2v2');
    next.set('character', fighter);
    next.set('ally', picks?.ally ?? pick());
    next.set('opponent', picks?.foes?.[0] ?? pick());
    next.set('foe', picks?.foes?.[1] ?? pick());
    if (picks?.watch) next.set('watch', '');
    if (arena !== 'office') next.set('scene', arena);
    next.set('difficulty', difficulty);
    if (params.has('mute')) next.set('mute', '');
    next.set('play', '');
    window.location.search = next.toString();
  };
  // Leave (owner, 13/11/2026): every mode goes straight back to the main menu (the title).
  let leave = (): void => {
    if (onlineLeave) {
      onlineLeave();
      return;
    }
    menu.setOpen(false);
    front.leaveLobby();
    front.setOpen(true, 'title');
  };
  // Fighter Controls (Phase 1 A3): one fighter's own keys, from Fighter Selection, Practice, the
  // Tutorial and in-game Settings. The fighter being played applies live; others are just saved.
  const fighterControls = new FighterControlsPanel(
    document.body,
    {
      get: (id) => (id === settings.activeFighter ? settings.controls : controlsStore.get(playerName, id)),
      save: (id, c) =>
        id === settings.activeFighter ? settings.setControls(c) : void controlsStore.set(playerName, id, c),
      reset: (id) =>
        id === settings.activeFighter ? settings.resetControls() : void controlsStore.reset(playerName, id),
    },
    (open) => setPaused('fighter-controls', open),
  );
  const openFighterControls = (id: string): void => {
    const def = tunedLibrary().characters[id];
    const kitId = def?.abilityKit ? ABILITY_KITS[def.abilityKit] : undefined;
    const hasBeam = kitId
      ? Object.values(kitId).some((a) => (a as { delivery?: { type?: string } }).delivery?.type === 'beam')
      : false;
    fighterControls.open({ id, name: def?.displayName ?? id, hasBeam });
  };
  const openActiveFighterControls = (): void => {
    const id = settings.activeFighter;
    if (id) openFighterControls(id);
  };
  // "No cooldowns" (owner, 23/12/2026): the administrator's testing switch. Never online (the server runs those fights) or in a tournament.
  const canFreeCooldowns = (): boolean => !onlineInfo && params.get('mode') !== 'tournament' && isAdminName(playerName);
  const applyCooldownSwitch = (): void => {
    if (scene instanceof FightArenaScene) scene.noCooldowns = canFreeCooldowns() && settings.current.noCooldowns;
  };
  settings.onChange(applyCooldownSwitch);
  applyCooldownSwitch();
  const settingsPanel = new SettingsPanel(
    document.body,
    settings,
    (open) => setPaused('settings', open),
    {
      leave: () => leave(),
      lobby: onlineLobby ? () => onlineLobby?.() : undefined,
      // A test fight started from the admin Stickman Creator returns to that page (the Builder tab), not the title.
      creator:
        params.has('creator') && isAdminName(playerName)
          ? () => {
              window.location.search = params.has('mute') ? '?home&creator&mute' : '?home&creator';
            }
          : undefined,
      // A preview from the admin fighter settings returns to those settings, on the same fighter.
      fighterSettings:
        params.has('preview') && isAdminName(playerName)
          ? () => {
              const id = params.get('character');
              window.location.search = `?home&preview${id ? `&character=${encodeURIComponent(id)}` : ''}${params.has('mute') ? '&mute' : ''}`;
            }
          : undefined,
      fighterControls: () => openActiveFighterControls(),
      // Open Zone only (owner plan O1): the fighter can be changed on the spot, as often as wanted.
      changeCharacter:
        scene instanceof FightArenaScene && !params.has('mode') && !params.has('tutorial') && !scene.match
          ? () => openCharacterPicker()
          : undefined,
      // ...and only in a real Open Zone fight, never in the Settings opened from a menu or title screen (owner, 02/12/2026).
      canChangeCharacter: () => (params.has('practice') || onlineInfo?.mode === 'open') && !front.isOpen,
      customizeAbilities:
        scene instanceof FightArenaScene && !params.has('mode') && !params.has('tutorial') && !scene.match
          ? () => {
              const id = scene.playerFighter.def.id;
              customize(id, () => switchPlayerCharacter(id));
            }
          : undefined,
      changeOpponent:
        scene instanceof FightArenaScene &&
        params.has('practice') &&
        !onlineInfo &&
        !params.has('mode') &&
        !params.has('tutorial') &&
        !scene.match
          ? () => openOpponentPicker()
          : undefined,
      canSwitchCooldowns: canFreeCooldowns,
    },
    () => {
      // Escape while aiming cancels the aim (owner, 12/11/2026) rather than opening the settings.
      if (!(scene instanceof FightArenaScene) || !scene.targeting) return false;
      intents.pressAimCancel();
      return true;
    },
  );
  const characterPicker = new CharacterPicker(
    document.body,
    (id) => switchPlayerCharacter(id),
    (open) => setPaused('picker', open),
  );
  // Open Zone Customize Abilities (owner, 25/12/2026): the same saved loadouts the select screen's Swap uses, one per fighter. The fight pauses while it is open.
  const loadoutEditor = new LoadoutEditor(document.body, (open) => setPaused('loadout', open));
  function customize(id: string, onDone: () => void): void {
    const def = loadCharacter(id, tunedLibrary()).def;
    if (!def.abilities) return;
    loadoutEditor.open(
      {
        name: def.displayName,
        colour: accentColour(menuFighters().find((f) => f.id === id)?.colour ?? '#9aa3b2'),
        kit: def.abilities,
        loadout: loadoutStore.get(playerName, id),
        sheet: (l) => fighterSheet(def, touchDevice ? 'touch' : 'desktop', settings.bindings, l).abilities,
      },
      (loadout) => {
        loadoutStore.set(playerName, id, loadout);
        onDone();
      },
    );
  }
  function openCharacterPicker(): void {
    if (!(scene instanceof FightArenaScene)) return;
    characterPicker.open(
      menuFighters().map((f) => ({ id: f.id, name: f.name, colour: f.colour })),
      portraitById,
      scene.playerFighter.def.id,
    );
  }
  // Open Zone Change Opponent (owner, 20/12/2026): the training dummy or any fighter; pick, then Confirm (Cancel changes nothing). The fight pauses while it is open.
  const opponentPicker = new CharacterPicker(
    document.body,
    (id) => switchOpponent(id),
    (open) => setPaused('opponent-picker', open),
    { title: 'Change opponent', confirm: true },
  );
  opponentPicker.root.classList.add('opponent-picker');
  function openOpponentPicker(): void {
    if (!(scene instanceof FightArenaScene)) return;
    const colours = new Map(menuFighters().map((f) => [f.id, f.colour] as const));
    opponentPicker.open(
      menuOpponents().map((o) => ({ id: o.id, name: o.name, colour: colours.get(o.id) ?? '#9aa3b2' })),
      portraitById,
      scene.dummyFighter.def.id,
    );
  }
  function showFace(id: string, url: string): void {
    for (const screen of [menu, front, characterPicker, opponentPicker]) screen.setPortrait(id, url);
    portraitById.set(id, url);
  }
  function showReadyPictures(): void {
    for (const f of adminFighters()) {
      const ready = rosterPictures(resolveCharacter(f.id, tunedLibrary()));
      if (ready) showFace(f.id, ready.face);
    }
    onPortraits?.(portraitById);
  }
  /** Replace the opponent in place: same arena, nothing reloaded; it keeps the OPPONENT switch's setting and starts the usual distance away. */
  function switchOpponent(id: string): void {
    if (!(scene instanceof FightArenaScene)) return;
    if (!scene.switchOpponent(id)) return;
    const fight = scene;
    const show = (): void => {
      const left = portraitById.get(fight.playerFighter.def.id);
      const right = portraitById.get(id);
      if (left && right && fight.dummyFighter.def.id === id) topHud.setPortraits(left, right);
    };
    if (portraitById.has(id)) show();
    else
      void Promise.resolve(rosterPictures(fight.dummyFighter.def)?.face)
        .then((ready) => ready ?? renderPortraits(app, [fight.dummyFighter.def]).then(([url]) => url))
        .then((url) => {
          if (url) portraitById.set(id, url);
          show();
        })
        .catch((error: unknown) => console.warn('[opponent] could not draw the portrait', error));
  }
  /** Swap the player's fighter in place (O1): the scene disposes the old one; the HUD, keys and abilities follow it. */
  function switchPlayerCharacter(id: string): void {
    // Online Open Zone: the server decides and tells every screen (including this one) to swap.
    if (openZoneSend) {
      const e = loadoutStore.get(playerName, id).equipped;
      openZoneSend({ t: 'swap', fighter: id, ...(e.length === 4 ? { equipped: [...e] } : {}) });
      return;
    }
    applyOwnSwap(id);
  }
  function applyOwnSwap(id: string, equipped?: readonly string[]): void {
    if (!(scene instanceof FightArenaScene)) return;
    desktop.releaseAll();
    if (!scene.replacePlayerFighter(id, equipped ? { equipped } : loadoutStore.get(playerName, id))) return;
    const left = portraitById.get(id);
    const right = portraitById.get(scene.dummyFighter.def.id);
    if (left && right) topHud.setPortraits(left, right);
    settings.activate(playerName, id);
    status.textContent = readyStatus();
  }
  // The front end (owner, 13/11/2026): title screen, name, Game Modes, fighter select. The old
  // set-up screen (practice opponent, both modes, fighter settings and Move Config) is now the
  // Admin Panel, shown only to the admin name (TD-065: a screen choice, not security).
  const loreCatalogue = (): LoreCatalogueEntry[] => {
    const out: LoreCatalogueEntry[] = [];
    for (const f of playableFighters(tunedLibrary())) {
      out.push({
        key: `fighter:${f.id}:bio`,
        label: 'Biography',
        category: 'Fighters',
        group: f.displayName,
        fallback: f.description,
      });
      // Lines (plan Phase 6): what the fighter says on winning and losing a 1 vs 1 Battle. Empty until the administrator writes one.
      for (const [kind, label] of [
        ['victory', 'Victory line'],
        ['defeat', 'Defeat line'],
      ] as const)
        out.push({ key: `line:${f.id}-${kind}:desc`, label, category: 'Lines', group: f.displayName, fallback: '' });
      const kit = loadCharacter(f.id, tunedLibrary()).def.abilities;
      if (!kit) continue;
      for (const def of kitAbilities(kit))
        out.push({
          key: `ability:${def.id}:desc`,
          label: def.name,
          category: 'Abilities',
          group: f.displayName,
          fallback: def.description ?? '',
        });
    }
    // World notes (plan Phase 6): places and the arena's story; empty until written.
    for (const a of MENU_ARENAS)
      out.push({ key: `arena:${a.id}:desc`, label: a.name, category: 'World', group: 'Arenas', fallback: '' });
    for (const [id, label] of [
      ['factions', 'Factions'],
      ['history', 'History and events'],
      ['secrets', 'Secrets and hidden lore'],
    ] as const)
      out.push({ key: `world:${id}:desc`, label, category: 'World', group: 'World notes', fallback: '' });
    for (const b of MENU_BUTTONS) {
      out.push({
        key: `mode:${b.id}:title`,
        label: `${b.title}: title`,
        category: 'Game modes',
        group: 'Modes',
        fallback: b.title,
      });
      out.push({
        key: `mode:${b.id}:desc`,
        label: `${b.title}: description`,
        category: 'Game modes',
        group: 'Modes',
        fallback: b.text,
      });
    }
    return out;
  };
  const buttonProbes = (): ButtonProbes => {
    const has = (c: { settings: Readonly<Record<string, number>> }, id: string): boolean =>
      Object.keys(c.settings).some((k) => k.startsWith(`buttons.${id}.`));
    return {
      layoutSaved: (id) => has(configStore.local(), id),
      layoutPublished: (id) => has(configStore.publicConfig(), id),
      loreSaved: (key) => lore.isEdited(key),
      lorePublished: (key) => key in lore.publishedEntries(),
      imageSaved: (slot) => images().slot(slot).active !== null,
      imagePublished: (slot) => images().hasPublished(slot),
    };
  };
  // Fighter settings opened from the Admin Console go Back to the console, not to the title (owner, 05/12/2026: Back returns to the previous screen).
  let menuFromConsole = false;
  const settingCategories = categoryMap(SETTINGS);
  const adminConsole = new AdminConsole(document.body, {
    buttons: {
      status: (b) => buttonStatus(b, buttonProbes()),
      editOnMenu: (id) => {
        const b = MENU_BUTTONS.find((x) => x.id === id);
        if (!b) return;
        adminConsole.close();
        front.startEditing(id, b.screen === 'Practice' ? 'practice' : b.screen === 'Game Modes' ? 'modes' : 'more');
      },
    },
    lore,
    catalogue: loreCatalogue,
    searchInputs: () => {
      const lib = tunedLibrary();
      return {
        fighters: adminCharacters(lib).map((c) => ({
          id: c.id,
          name: c.displayName,
          type: c.characterType,
          kit: c.abilityKit && ABILITY_KITS[c.abilityKit] ? kitWithOverrides(c.id, ABILITY_KITS[c.abilityKit]!) : null,
        })),
        modes: MODES.map((m) => ({ id: m.id, title: m.title, category: m.category })),
        arenas: MENU_ARENAS.map((a) => ({ id: a.id, name: a.name })),
        settings: SETTINGS.map((x) => ({
          id: x.id,
          label: x.label,
          group: x.group,
          category: settingCategories.get(x.id) ?? 'other',
        })),
      };
    },
    clashFighter: (id) => {
      try {
        return loadCharacter(id, tunedLibrary()).def;
      } catch {
        return null;
      }
    },
    setClashStat: (id, path, value) => fighterHost.setStat?.(id, path, value) ?? ['Not available.'],
    clashRanking: () =>
      rankClash(playableFighters(tunedLibrary()).map((c) => clashEntry(loadCharacter(c.id, tunedLibrary()).def))).map(
        (e) => ({
          id: e.id,
          name: tunedLibrary().characters[e.id]?.displayName ?? e.id,
          weightKg: e.weightKg,
          style: e.style,
          factor: e.factor,
        }),
      ),
    fighterHost,
    openPreview: () => {
      menuFromConsole = true;
      menu.setPlayLabel('PREVIEW');
      menu.setOpen(true); // before the console closes, so the menu music never drops out in between
      adminConsole.close();
    },
    // Owner, 06/12/2026: the Admin Console plays the menu music (the tournament draw's track), never the fight music, and softly.
    onOpenChange: (open) => {
      setPaused('admin', open);
      musicDirector.setDuck('menu', open || menuFromConsole ? ADMIN_MUSIC_DUCK : 1); // soft through fighter settings opened from the console too
    },
    onChange: () => {
      tuned = null;
      front.refresh();
    },
    onDismiss: () => front.setOpen(true, 'title'),
    config: {
      store: configStore,
      publisher: new ConfigPublisher((import.meta.env.VITE_ONLINE_URL as string | undefined) || undefined),
      onChange: () => {
        tuned = null;
        front.refresh();
        void drawPortraits();
      },
    },
    builder: {
      library: () => tunedLibrary(),
      list: () => {
        tunedLibrary();
        return loadCustomFighters(overridden);
      },
      save: (list) => {
        const ok = saveCustomFighters(list);
        if (ok) tuned = null; // the next read picks up the new fighters and kits
        return ok;
      },
      abilities: {
        list: () => loadCustomAbilities(),
        save: (list) => {
          const ok = saveCustomAbilities(list);
          if (ok) tuned = null;
          return ok;
        },
      },
      testFight: (id, opponent) => {
        // `play` skips the menu and goes straight into the fight (the fighter is read from this device's saved list).
        const against = opponent ? `&opponent=${encodeURIComponent(opponent)}` : '';
        window.location.search = `?character=${encodeURIComponent(id)}${against}&scene=training-yard&play&creator`;
      },
    },
    siteSwitch: new SiteSwitch((import.meta.env.VITE_ONLINE_URL as string | undefined) || undefined),
    lorePublisher: new LorePublisher((import.meta.env.VITE_ONLINE_URL as string | undefined) || undefined),
    assetPublisher: new AssetPublisher((import.meta.env.VITE_ONLINE_URL as string | undefined) || undefined),
  });
  // Automatic updates (owner, 03/12/2026): an outdated tab reloads itself on a menu, never interrupts a fight, and cannot go online before it is current.
  const updater = new UpdateChecker({
    build: PAGE_BUILD,
    baseUrl: import.meta.env.BASE_URL,
    fetch: (url, init) => fetch(url, init),
    now: () => Date.now(),
    reload: () => window.location.reload(),
    inFight: () => !front.isOpen,
    ui: createUpdateUi(document),
    storage: (() => {
      try {
        return window.sessionStorage;
      } catch {
        return null;
      }
    })(),
    wait: (ms, fn) => void setTimeout(fn, ms),
  });
  onOutdatedClient(() => updater.markOutdated());
  updater.watchVisibility(document);
  // The arena cards' pictures (owner, 18/12/2026): the game's own arena views, one empty picture per arena. Drawn one at a time, from the
  // picture cache first, starting while the player is on fighter select (owner, 20/12/2026: faster selection screens; `ArenaPictures`).
  const nextFrame = (): Promise<void> => new Promise((r) => requestAnimationFrame(() => r()));
  const arenaPictures = new ArenaPictures<ArenaLayout>(PICTURED_ARENAS, {
    // The cards are keyed by the menu's arena ids; the Training Yard's layout is the Tutorial Zone.
    idOf: (layout) => (layout === TUTORIAL_ZONE ? 'training-yard' : layout.id),
    keyOf: arenaThumbKey,
    cached: async (key, layout) => {
      const url = readyArenaPicture(layout) ?? (await getPicture(key));
      if (url) debug.timings.arenaPicturesCached = (debug.timings.arenaPicturesCached ?? 0) + 1;
      return url;
    },
    draw: (layout) => {
      debug.timings.arenaPicturesDrawn = (debug.timings.arenaPicturesDrawn ?? 0) + 1;
      return renderArenaThumbnail(app, layout, nextFrame);
    },
    keep: putPicture,
    toUrl: (picture) => (typeof picture === 'string' ? picture : URL.createObjectURL(picture)),
    show: (id, url) => front.setArenaThumbnail(id, url),
    // On the Arena screen the next picture follows a frame later; elsewhere it waits for idle time, so picking a fighter never stutters.
    rest: () =>
      front.current !== 'arena' && typeof requestIdleCallback === 'function'
        ? new Promise<void>((r) => requestIdleCallback(() => r(), { timeout: 2000 })).then(nextFrame)
        : nextFrame(),
    onError: (e) => console.error('arena picture failed', e),
  });
  const front = new FrontEnd(document.body, {
    beforeOnline: () => updater.ensureCurrent(),
    fighters: menuFighters(),
    arenas: MENU_ARENAS,
    courses: COURSES.map((c) => ({ id: c.id, name: c.name })),
    difficulties: Object.values(DIFFICULTIES).map((d) => ({ id: d.id, name: d.label })),
    initial: {
      fighter: currentChoice.fighter,
      arena: currentChoice.arena,
      difficulty: currentChoice.difficulty,
    },
    presentation: (id) => SELECT_STANCES[id],
    sheetFor: (id) => {
      const def = loadCharacter(id, tunedLibrary()).def;
      return fighterSheet(def, touchDevice ? 'touch' : 'desktop', settings.bindings, loadoutStore.get(playerName, id));
    },
    customize,
    swapAbility: (id, slot, spareId) => {
      const kit = loadCharacter(id, tunedLibrary()).def.abilities;
      if (!kit) return;
      const now = applyLoadout(kit, loadoutStore.get(playerName, id));
      loadoutStore.set(playerName, id, loadoutAfterSwap(now, slot, spareId));
    },
    playerName: () => playerName,
    saveName: (raw) => {
      const r = savePlayerName(raw);
      if (r.ok) playerName = r.name;
      return r;
    },
    isAdmin: () => isAdminName(playerName),
    onScreen: (screen) => {
      musicDirector.setDuck('menu', screen === 'select' ? 0.4 : 1);
      // The stances are only on fighter select: drawn the first time it opens.
      if (screen === 'select') void drawStances().then(() => arenaPictures.prepare());
      if (screen === 'arena') void arenaPictures.showNow(front.selectedArena);
    },
    loreText: (key, fallback) => lore.text(key, fallback),
    buttonEdit: {
      text: (key, fallback) => lore.text(key, fallback),
      setText: (key, text, fallback) => lore.setTemp(key, text, fallback),
      saveLayout: (label) => {
        // Local Save keeps whatever differs from the public values, so it is given every setting as the game has it now (the draft placement included).
        configStore.saveLocalSettings(
          Object.fromEntries(SETTINGS.map((x) => [x.id, x.target[x.key] as number])),
          `Menu button: ${label}`,
        );
      },
      revertLayout: () => configStore.applyToGame(),
      uploadImage: async (slot, file) => {
        await images().upload(slot, file);
      },
      status: (b) => buttonStatus(b, buttonProbes()),
      rebuild: () => undefined, // the front end replaces this with its own redraw
      openPublishing: () => {
        if (!isAdminName(playerName)) return;
        front.setOpen(false);
        adminConsole.open('publish');
      },
    },
    openAdminConsole: () => {
      if (!isAdminName(playerName)) return;
      front.setOpen(false);
      adminConsole.open();
    },
    onOpenChange: (open) => setPaused('front', open),
    openSettings: () => settingsPanel.setOpen(true),
    openFighterControls: (id) => openFighterControls(id),
    opponents: menuOpponents(),
    startPractice: (setup) => {
      goFullscreen();
      const next = new URLSearchParams();
      next.set('character', setup.fighter);
      if (setup.arena !== 'office') next.set('scene', setup.arena);
      next.set('opponent', setup.opponent);
      next.set('difficulty', setup.difficulty);
      if (setup.fightBack) next.set('fightback', '1');
      next.set('practice', '');
      if (params.has('mute')) next.set('mute', '');
      next.set('play', '');
      window.location.search = next.toString();
    },
    startTutorial: () => {
      goFullscreen();
      const next = new URLSearchParams();
      next.set('character', TUTORIAL_FIGHTER);
      next.set('scene', 'training-yard');
      next.set('tutorial', '');
      next.set('practice', '');
      if (params.has('mute')) next.set('mute', '');
      next.set('play', '');
      window.location.search = next.toString();
    },
    equippedFor: (id) => {
      const e = loadoutStore.get(playerName, id).equipped;
      return e.length === 4 ? [...e] : undefined;
    },
    startOnline: (info) => {
      goFullscreen();
      sessionStorage.setItem(ONLINE_STORAGE_KEY, JSON.stringify(info));
      const next = new URLSearchParams();
      next.set('character', info.mine);
      next.set('opponent', info.theirs);
      if (info.boss && info.ally) {
        next.set('mode', 'boss');
        next.set('ally', info.ally);
      } else if ((info.mode === '2v2' || info.mode === '4v4') && info.ally && info.foe2) {
        next.set('mode', info.mode);
        next.set('ally', info.ally);
        next.set('foe', info.foe2);
        if (info.mode === '4v4' && info.more) {
          next.set('allies', info.more.allies.join(','));
          next.set('foes', info.more.foes.join(','));
        }
      }
      next.set('scene', info.arena);
      next.set('online', '');
      if (params.has('mute')) next.set('mute', '');
      next.set('play', '');
      window.location.search = next.toString();
    },
    startSurvival: (setup) => {
      goFullscreen();
      const next = new URLSearchParams();
      next.set('mode', 'survival');
      next.set('character', setup.fighter);
      if (setup.arena !== 'office') next.set('scene', setup.arena);
      next.set('difficulty', setup.difficulty);
      if (setup.endless) next.set('waves', 'endless');
      if (params.has('mute')) next.set('mute', '');
      next.set('play', '');
      window.location.search = next.toString();
    },
    startParkour: (setup) => {
      goFullscreen();
      const next = new URLSearchParams();
      next.set('mode', 'parkour');
      next.set('character', setup.fighter);
      next.set('scene', setup.course);
      if (params.has('mute')) next.set('mute', '');
      next.set('play', '');
      window.location.search = next.toString();
    },
    startHideSeek: () => {
      goFullscreen();
      const next = new URLSearchParams();
      next.set('mode', 'hide-seek');
      if (params.has('mute')) next.set('mute', '');
      next.set('play', '');
      window.location.search = next.toString();
    },
    startTeam: (setup) => goToTeamFight(setup.team, setup.arena, setup.difficulty, setup.foes),
    startBattle: (setup) => {
      goFullscreen();
      const next = new URLSearchParams();
      next.set('mode', setup.boss ? 'boss' : 'battle');
      next.set('character', setup.fighter);
      next.set('opponent', setup.opponent);
      if (setup.arena !== 'office') next.set('scene', setup.arena);
      next.set('difficulty', setup.difficulty);
      if (setup.watch) next.set('watch', '');
      if (setup.boss === 'player' || setup.boss === 'both') next.set('as', setup.boss === 'both' ? 'rival' : 'boss');
      if (setup.boss === 'player' && setup.ally) next.set('foe', setup.ally);
      else if (setup.boss === true && setup.ally) next.set('ally', setup.ally);
      if (params.has('mute')) next.set('mute', '');
      next.set('play', '');
      window.location.search = next.toString();
    },
    startSquad: (setup) => goToSquadFight(setup.fighter, setup.arena, setup.difficulty, setup),
    startFourVFour: (setup) => {
      goFullscreen();
      const next = new URLSearchParams();
      next.set('mode', '4v4');
      next.set('character', setup.fighter);
      next.set('ally', setup.allies[0]);
      next.set('allies', setup.allies.slice(1).join(','));
      next.set('opponent', setup.foes[0]);
      next.set('foe', setup.foes[1]);
      next.set('foes', setup.foes.slice(2).join(','));
      if (setup.watch) next.set('watch', '');
      if (setup.arena !== 'office') next.set('scene', setup.arena);
      next.set('difficulty', setup.difficulty);
      if (params.has('mute')) next.set('mute', '');
      next.set('play', '');
      window.location.search = next.toString();
    },
    startTournament: (setup) => {
      goFullscreen();
      const pool = menuFighters().map((f) => ({ fighter: f.id, name: f.name }));
      startTournament(setup, pool, params.has('mute'), playerName);
    },
  });
  menu.setBack(() => {
    menu.setPlayLabel('PLAY');
    if (menuFromConsole && isAdminName(playerName)) {
      menuFromConsole = false;
      adminConsole.open('config', 'roster', 'fighters'); // before the menu closes: no gap in the music
      menu.setOpen(false);
      return;
    }
    menu.setOpen(false);
    menuFromConsole = false;
    musicDirector.setDuck('menu', 1);
    front.setOpen(true, 'title');
  });
  settingsPanel.setProfile({
    name: () => playerName,
    save: (raw) => {
      const r = savePlayerName(raw);
      if (r.ok) {
        playerName = r.name;
        settings.activate(playerName, settings.activeFighter ?? params.get('character') ?? DEFAULT_CAST.player); // per-name key layouts follow the new name
        // A name that is no longer the admin's closes the Admin Panel at once.
        if (!isAdminName(playerName) && menu.isOpen) {
          menu.setOpen(false);
          front.setOpen(true, 'title');
        }
        front.refresh();
      }
      return r;
    },
  });
  // Every interface button clicks (owner, 13/11/2026), once per press; never the combat buttons.
  document.addEventListener(
    'click',
    (e) => {
      const t = e.target instanceof Element ? e.target.closest('button, [role="button"]') : null;
      if (!t || t.closest('.touch-controls, .ability-bar')) return;
      debug.uiClicks++;
      sound.playClip(click.ready, UI_CLICK.level);
    },
    true,
  );
  // A result card's two ways on (owner, 18/12/2026): "Rematch" fights the same fighters again, "Change Fighters" reopens the mode's setup to pick others.
  const rematchButton = (): HTMLButtonElement => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'fe-go team-rematch';
    b.textContent = 'Rematch';
    // A fresh visit to the same address (the address holds the whole cast), not a refresh: a refresh of a fight page lands on the main menu.
    b.addEventListener('click', () => window.location.assign(window.location.href));
    return b;
  };
  const changeButton = (card: HTMLElement, kind: Parameters<typeof front.openSetup>[0]): HTMLButtonElement => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'fe-go team-change';
    b.textContent = 'Change Fighters';
    b.addEventListener('click', () => {
      card.remove();
      setPaused('result', false);
      front.openSetup(kind);
    });
    return b;
  };
  // 3 vs 3 (owner, 13/11/2026): team strips, portraits that follow the tags, the result.
  if ((teamFight || onlineInfo?.mode === 'tag') && scene instanceof FightArenaScene) {
    document.body.classList.add('team-mode');
    const teamHud = new TeamHud(document.body, () => codeLabel(settings.bindings.tag));
    let activeIds = '';
    teamFrame = () => {
      const t = scene.teamHud;
      if (!t) return;
      teamHud.update(t);
      const ids = `${t.player.find((m) => m.active)?.id}|${t.opponent.find((m) => m.active)?.id}`;
      if (ids !== activeIds && portraitById.size > 0) {
        activeIds = ids;
        const [a, b] = ids.split('|');
        const l = portraitById.get(a ?? '');
        const r = portraitById.get(b ?? '');
        if (l && r) topHud.setPortraits(l, r);
      }
      debug.team = t;
    };
    onPortraits = (urls) => teamHud.setPortraits(urls);
    // Online the server ends the match and the room's own result note is shown instead of this card.
    if (teamFight && !onlineInfo)
      scene.onMatchEnd = (winner) => {
        const card = document.createElement('div');
        card.className = `team-result ${winner === 'player' ? 'victory' : 'defeat'}`;
        const h = document.createElement('h1');
        h.className = 'team-title';
        h.textContent = winner === 'player' ? 'VICTORY' : 'DEFEAT';
        const p = document.createElement('p');
        p.textContent =
          winner === 'player'
            ? 'Your team knocked out all three!'
            : 'Your team was beaten. Pick a new team and try again.';
        const row = document.createElement('div');
        row.className = 'fe-row';
        const again = rematchButton();
        const back = document.createElement('button');
        back.type = 'button';
        back.className = 'fe-back team-menu';
        back.textContent = 'Game Modes';
        back.addEventListener('click', () => {
          card.remove();
          front.setOpen(true, 'modes');
        });
        row.append(again, changeButton(card, 'tag'), back);
        card.append(h, p, row);
        document.body.appendChild(card);
        setPaused('result', true);
      };
  }
  // 2 vs 2: the result card with a rematch.
  if (squadFight && !onlineInfo && scene instanceof FightArenaScene) {
    scene.onMatchEnd = (winner) => {
      const card = document.createElement('div');
      card.className = `team-result ${winner === 'player' ? 'victory' : 'defeat'}`;
      const h = document.createElement('h1');
      h.className = 'team-title';
      h.textContent = winner === 'player' ? 'VICTORY' : 'DEFEAT';
      const p = document.createElement('p');
      const watching = params.has('watch');
      if (!bossAlly && watching) h.textContent = winner === 'player' ? 'BLUE TEAM WINS' : 'RED TEAM WINS';
      if (bossAlly) h.textContent = winner === 'player' ? 'BOSS DEFEATED' : 'DEFEAT';
      p.textContent = bossAlly
        ? winner === 'player'
          ? 'You and your partner took the boss down!'
          : 'The boss won. Try again.'
        : watching
          ? `The spectated ${fourVsFour ? '4 vs 4' : '2 vs 2'} is over.`
          : fourVsFour
            ? winner === 'player'
              ? 'Your team won!'
              : 'Your team was beaten. Try again.'
            : winner === 'player'
              ? 'You and your partner won!'
              : 'Your pair was beaten. Try again.';
      const row = document.createElement('div');
      row.className = 'fe-row';
      const again = rematchButton();
      const back = document.createElement('button');
      back.type = 'button';
      back.className = 'fe-back team-menu';
      back.textContent = 'Game Modes';
      back.addEventListener('click', () => {
        card.remove();
        front.setOpen(true, 'modes');
      });
      row.append(again, changeButton(card, bossAlly ? 'boss' : fourVsFour ? 'four' : 'squad'), back);
      card.append(h, p, row);
      document.body.appendChild(card);
      setPaused('result', true);
    };
  }
  // 1 vs 1 Battle: one fight, then the result with a way back to the selection or the Game Modes (never a second fight on its own).
  if (battleFight && scene instanceof FightArenaScene) {
    const watching = params.has('watch');
    scene.onMatchEnd = (winner) => {
      const won = winner === 'player' ? scene.playerFighter : scene.dummyFighter;
      const card = document.createElement('div');
      card.className = `team-result battle-result ${watching || winner === 'player' ? 'victory' : 'defeat'}`;
      const h = document.createElement('h1');
      h.className = 'team-title';
      h.textContent = watching
        ? `${won.def.displayName.toUpperCase()} WINS`
        : winner === 'player'
          ? bossFight && !playerBoss
            ? 'BOSS DEFEATED'
            : 'VICTORY'
          : 'DEFEAT';
      const p = document.createElement('p');
      // Boss Battle (owner, 18/12/2026): the line says who was the boss.
      p.textContent = watching
        ? `${won.def.displayName} won the battle.`
        : bossAs === 'boss'
          ? winner === 'player'
            ? bossHeroes
              ? 'Your boss crushed both heroes.'
              : `Your boss crushed ${scene.dummyFighter.def.displayName}.`
            : 'The heroes brought your boss down.'
          : winner === 'player'
            ? `You beat ${scene.dummyFighter.def.displayName}.`
            : `${scene.dummyFighter.def.displayName} won.`;
      // The winner's victory line and the loser's defeat line, when the administrator wrote them (plan Phase 6).
      const loser = winner === 'player' ? scene.dummyFighter : scene.playerFighter;
      const quote = [
        loreText(`line:${won.def.id}-victory:desc`, ''),
        loreText(`line:${loser.def.id}-defeat:desc`, ''),
      ].filter(Boolean);
      const row = document.createElement('div');
      row.className = 'fe-row';
      const pick = document.createElement('button');
      pick.type = 'button';
      pick.className = 'fe-go battle-select';
      pick.textContent = 'Fighter Select';
      pick.addEventListener('click', () => {
        card.remove();
        setPaused('result', false);
        front.openSelect('battle');
        front.setOpen(true, 'select');
      });
      const back = document.createElement('button');
      back.type = 'button';
      back.className = 'fe-back team-menu battle-modes';
      back.textContent = 'Game Modes';
      back.addEventListener('click', () => {
        card.remove();
        front.setOpen(true, 'modes');
      });
      row.append(rematchButton(), pick, back);
      card.append(h, p);
      for (const q of quote) {
        const line = document.createElement('p');
        line.className = 'battle-line';
        line.textContent = `“${q}”`;
        card.append(line);
      }
      card.append(row);
      document.body.appendChild(card);
      setPaused('result', true);
    };
  }
  // Zombie Survival and Parkour end in a result card with Retry, Fighter Select and Game Modes (never a second run on its own).
  if (runHud && scene instanceof FightArenaScene) {
    const mode: 'survival' | 'parkour' = survivalRun ? 'survival' : 'parkour';
    let card: HTMLElement | null = null;
    const show = (title: string, victory: boolean, lines: string[]): void => {
      if (card) return;
      card = runHud.result({
        title,
        victory,
        lines,
        onRetry: () => window.location.reload(),
        onSelect: () => {
          card?.remove();
          card = null;
          setPaused('result', false);
          front.openSelect(mode);
          front.setOpen(true, 'select');
        },
        onModes: () => {
          card?.remove();
          card = null;
          front.setOpen(true, 'modes');
        },
      });
      setPaused('result', true);
    };
    const watch = window.setInterval(() => {
      const z = scene.hordeHud;
      if (z && (z.phase === 'won' || z.phase === 'lost')) {
        window.clearInterval(watch);
        show(z.phase === 'won' ? 'SURVIVED' : 'OVERRUN', z.phase === 'won', [
          z.phase === 'won'
            ? `You cleared all ${z.finalWave} waves.`
            : z.finalWave === null
              ? `You lasted to wave ${z.wave} in Endless.`
              : `You fell on wave ${z.wave} of ${z.finalWave}.`,
          `${z.kills} zombies put down.`,
        ]);
      }
      const run = scene.course;
      if (run && run.phase === 'finished') {
        window.clearInterval(watch);
        const best = recordParkourBest(run.course.id, run.timeS);
        show(`${MEDAL_LABEL[run.medal]}`, run.medal !== 'none', [
          `${run.course.name}: ${formatTime(run.timeS)}${run.falls > 0 ? ` (${run.falls} ${run.falls === 1 ? 'fall' : 'falls'}, +${run.falls * FALL_PENALTY_S} s)` : ''}`,
          best.isNew ? 'New personal best!' : `Personal best: ${formatTime(best.bestS)}`,
        ]);
      }
    }, 250);
  }
  // The tutorial (owner, 13/11/2026): guided steps in the training yard (src/tutorial).
  if (params.has('tutorial') && scene instanceof FightArenaScene) {
    const run = new TutorialRun(touchDevice);
    const f = scene.playerFighter;
    const clash = (id: typeof f.def | typeof scene.dummyFighter.def) => clashFactor(id).toFixed(2);
    /** Inferno's own numbers and names for the step texts (read from his data, so they never go out of date). */
    const kitKeys = (): Record<string, string> => {
      const out: Record<string, string> = {
        fighterName: f.def.displayName,
        weight: String(f.def.body.massKg),
        style: f.def.combatStyle,
        factor: clash(f.def),
        foeFactor: clash(scene.dummyFighter.def),
        dodgeWait: dodgeCooldownFor(f.def.body.massKg).toFixed(2),
        a5name: f.caster?.kit.a5?.name ?? 'his fifth ability',
      };
      for (const [k, v] of Object.entries(TUTORIAL_NUMBERS)) out[k] = String(v);
      for (const s of ['a1', 'a2', 'a3', 'a4', 'ult'] as const) {
        const d = f.caster?.def(s);
        const p = s === 'ult' ? 'ult' : s;
        out[`${p}name`] = d?.name ?? s;
        out[`${p}cost`] = String(d?.staminaCost ?? 0);
        out[`${p}cd`] = String(d?.cooldownS ?? 0);
        out[`${p}desc`] = d?.description ?? '';
      }
      return out;
    };
    const keys = (): Record<string, string> => {
      const base = kitKeys();
      if (touchDevice)
        return {
          ...base,
          move: 'the joystick (left thumb)',
          moveHow: 'put your left thumb anywhere on the glowing left side of the screen and drag it',
          sprintHow: 'drag the stick all the way past its outer ring and keep going',
          jumpHow: 'tap the glowing JUMP button',
          grabHow: 'tap the JUMP button (it picks things up when one is in reach)',
          throwHow: 'tap the same button again',
          attack: 'MELEE',
          heavy: 'HEAVY',
          dodge: 'DODGE',
          abilities: 'the four ability buttons',
          ultimate: 'ULT',
          a1how: 'tap the glowing ABILITY button',
          a2how: 'tap the glowing ABILITY button',
          a3how: 'tap the glowing ABILITY button',
          a4how: 'tap the glowing ABILITY button',
          ulthow: 'tap the glowing ULT button',
          beam: 'While the beam pours, swipe a finger on the right side of the screen to steer it.',
        };
      const b = settings.bindings;
      const k = (c: string) => codeLabel(c);
      return {
        ...base,
        move: `${k(b.moveUp)}${k(b.moveLeft)}${k(b.moveDown)}${k(b.moveRight)}`,
        moveHow: `press ${k(b.moveUp)}, ${k(b.moveLeft)}, ${k(b.moveDown)} and ${k(b.moveRight)} (up, left, down, right)`,
        sprintHow: `hold ${k(b.sprint)} while you move`,
        jumpHow: `press ${k(b.jump)}`,
        grabHow: `press ${k(b.grab)}`,
        throwHow: `press ${k(b.grab)} again`,
        attack: k(b.attack),
        heavy: k(b.heavyAttack),
        dodge: `${k(b.dodge)} or a right click`,
        abilities: `${k(b.ability1)}, ${k(b.ability2)}, ${k(b.ability3)} or ${k(b.ability4)}`,
        ultimate: k(b.ultimate),
        a1how: `press ${k(b.ability1)}`,
        a2how: `press ${k(b.ability2)}`,
        a3how: `press ${k(b.ability3)}`,
        a4how: `press ${k(b.ability4)}`,
        ulthow: `press ${k(b.ultimate)}`,
        beam: `Steer it with ${k(b.beamLeft)} and ${k(b.beamRight)}.`,
      };
    };
    const overlay = new TutorialOverlay(document.body, keys, {
      next: () => run.advance(),
      openZone: () => {
        front.setOpen(true);
        front.openSelect('practice');
      },
    });
    let last = { x: f.x, y: f.y, hits: f.hits };
    let wasDodging = false;
    let wasAirborne = false;
    let lastClash = scene.clashes.lastResult;
    let clashStartedFor = '';
    let lastMs = performance.now();
    tutorialFrame = () => {
      // Real time since the last frame (frames come at the display's rate, not the simulation's).
      const now = performance.now();
      const dtS = Math.min(0.5, (now - lastMs) / 1000);
      lastMs = now;
      const cast = f.caster?.cast?.def.id ?? null;
      const castSlot = (['a1', 'a2', 'a3', 'a4', 'ult'] as const).find((s) => f.caster?.def(s).id === cast) ?? null;
      const dodging = f.combatant.state === 'dodging';
      const airborne = f.hop.heightM > 0.05;
      const movedM = Math.hypot(f.x - last.x, f.y - last.y);
      const clashDone = scene.clashes.lastResult !== lastClash;
      run.update(
        {
          movedM,
          hits: Math.max(0, f.hits - last.hits),
          heavy: f.combo.attack?.id !== undefined && f.combo.attack.id === f.def.starters.heavy,
          guarding: f.combatant.state === 'guarding',
          dodged: dodging && !wasDodging ? intents.lastDodgeVia : null,
          carrying: f.carrying !== null,
          sprinting: f.sprinting && movedM > 0.005,
          jumped: airborne && !wasAirborne,
          slot: cast ? castSlot : null,
          clashDone,
        },
        dtS,
      );
      last = { x: f.x, y: f.y, hits: f.hits };
      wasDodging = dodging;
      wasAirborne = airborne;
      lastClash = scene.clashes.lastResult;
      const step = run.step;
      // The dummy never attacks in the tutorial (owner, 04/12/2026); it holds its guard in the lesson that needs one. The ultimate comes charged; a clash is started to practise on.
      scene.dummyAttacks = false;
      if (step?.dummyGuards && !run.stepDone && scene.dummyFighter.combatant.canAct)
        scene.dummyFighter.combatant.setGuard(true);
      else if (scene.dummyFighter.combatant.state === 'guarding') scene.dummyFighter.combatant.setGuard(false);
      if (step?.fillMeter && f.caster && !f.caster.meterFull) f.caster.fillMeter();
      if (step?.startClash && clashStartedFor !== step.id && !scene.clashes.active && !run.stepDone) {
        clashStartedFor = step.id;
        scene.clashes.start();
      }
      overlay.update(run);
      debug.tutorial = run.finished ? 'done' : (step?.id ?? 'done');
    };
  }
  if (menuFirst) front.setOpen(true, 'title');
  // Every card and routine that was drawn ahead of time is in place before any screen that shows it opens (owner, 25/12/2026: no blank fighters).
  showReadyPictures();
  // Back from a Stickman Creator test fight: straight into the pane it was started from (the Builder, the Ability Studio or the Generator).
  if (menuFirst && params.has('creator') && isAdminName(playerName)) {
    front.setOpen(false);
    const back = creatorReturnTarget();
    adminConsole.open(back.ws, back.tab, back.view);
  }
  // Back from a preview fight: the admin fighter settings again, on the fighter that was tested.
  if (menuFirst && params.has('preview') && isAdminName(playerName)) {
    front.setOpen(false);
    menuFromConsole = true;
    menu.setPlayLabel('PREVIEW');
    menu.setOpen(true);
  }
  // A phone starts on a TAP TO PLAY screen whose tap takes the whole screen (owner, 03/12/2026); automated browsers skip it like they skip fullscreen.
  if (menuFirst && fullscreenWanted && needsTapToPlay(touchDevice)) showTapToPlay();
  // Back from an online match: straight into the multiplayer lobby, which rejoins the same room.
  if (menuFirst && params.has('lobby')) front.openOnlineLobby();
  // Tournament mode (owner, 13/11/2026): a saved tournament can be resumed from the menu; its
  // bracket and match pages are set up here.
  const resumable = tournamentInProgress();
  if (resumable) {
    menu.setResume('Resume tournament', () => goToBracket(resumable.arena, params.has('mute')));
    front.setResume(() => goToBracket(resumable.arena, params.has('mute')));
  }
  const bracketPage = params.get('mode') === 'tournament' && !params.has('match');
  const tournamentScreen = setupTournamentPage({
    params,
    scene: scene instanceof FightArenaScene ? scene : null,
    muted: params.has('mute'),
    roster: menuFighters().map((f) => f.id),
    names: Object.fromEntries(menuFighters().map((f) => [f.id, f.name])),
    setPaused,
    settingsOpen: () => pausedBy.has('settings'),
    openMenu: (screen = 'modes') => front.setOpen(true, screen),
    setLeave: (fn) => {
      leave = fn;
    },
  });
  showCombatControls();
  // 3, 2, 1, FIGHT before every fight (owner, 13/11/2026), but never in the tutorial, which starts
  // straight into its first instruction. Automated browsers skip it unless asked (`?intro`).
  if (scene instanceof FightArenaScene && onlineInfo) {
    // Online the server runs the countdown (every phone must wait for it, automated browsers too: the server is locked either way).
    scene.startIntro({ fixedStarts: true, serverClock: true });
  } else if (
    scene instanceof FightArenaScene &&
    !menuFirst &&
    !bracketPage &&
    !params.has('tutorial') &&
    !survivalRun &&
    !parkourCourse &&
    (!automated || params.has('intro')) &&
    !params.has('nointro')
  )
    scene.startIntro();
  // The count begins once its voice and this fight's faces are ready, so the 3 is heard and nothing heavy is drawn during it (owner, 23/12/2026).
  const counting = scene instanceof FightArenaScene && scene.introState !== null;
  if (counting && !onlineInfo) scene.holdIntro();
  // Portraits are the fighters themselves, drawn by the game's own renderer (owner, 12/11/2026).
  // All in one GPU read-back, once the page is idle, so the first moments of a fight never stall.
  const PORTRAIT_SLICE = 8;
  const drawPortraits = async (): Promise<void> => {
    try {
      const fighters = adminFighters(); // every card in the Admin Panel needs its portrait
      const defs = fighters.map((f) => resolveCharacter(f.id, tunedLibrary()));
      if (scene instanceof FightArenaScene)
        defs.push(scene.playerFighter.def, scene.dummyFighter.def, ...scene.squad.map((m) => m.def));
      performance.mark('portraits-start');
      const urls = defs.map((d) => rosterPictures(d)?.face ?? '');
      const show = (i: number): void => {
        const id = fighters[i]?.id;
        if (id === undefined || !urls[i]) return;
        showFace(id, urls[i]!);
      };
      urls.forEach((_, i) => {
        show(i);
      });
      // Only a fighter whose look was changed is drawn here, a few at a time with a frame between: every card at once froze the page just as the fight
      // began (owner, 23/12/2026).
      const missing = defs.flatMap((_, i) => (urls[i] ? [] : [i]));
      if (missing.length > 0) void preparePortraits(missing.map((i) => defs[i]!));
      for (let at = 0; at < missing.length; at += PORTRAIT_SLICE) {
        if (at > 0) await new Promise((done) => requestAnimationFrame(() => setTimeout(done, 0)));
        const slice = missing.slice(at, at + PORTRAIT_SLICE);
        const drawn = await renderPortraits(
          app,
          slice.map((i) => defs[i]!),
        );
        slice.forEach((i, k) => {
          urls[i] = drawn[k]!;
          show(i);
        });
      }
      performance.mark('portraits-end');
      debug.timings.portraitsMs = performance.measure('portraits', 'portraits-start', 'portraits-end').duration;
      onPortraits?.(portraitById);
      tournamentScreen?.setPortraits(new Map(fighters.map((f, i) => [f.id, urls[i]!])));
      if (scene instanceof FightArenaScene) {
        topHud.setPortraits(urls[fighters.length]!, urls[fighters.length + 1]!);
        // 2 vs 2: the team-mates' faces follow the two main ones (your partner first, then the second opponent).
        if (scene.squad.length >= 2) topHud.setMatePortraits(urls[fighters.length + 2]!, urls[fighters.length + 3]!);
      }
      if (front.isOpen && front.current === 'select') await drawStances();
    } catch (error) {
      console.warn('[portraits] could not render fighter portraits', error);
    }
  };
  // The fighters in their select stances (owner, 13/11/2026) for fighter select: drawn the first
  // time it opens, never during a fight or on the title screen.
  let stancesDrawn = false;
  // Phones and tablets get lighter strips and draw them one fighter at a time, as each is shown (owner, 02/12/2026: no lag on fighter select).
  const stripSize = isLiteTier(readTierSignals(params)) ? STRIP_LITE : STRIP_FULL;
  const lite = stripSize === STRIP_LITE;
  document.documentElement.classList.toggle('lite', lite);
  const stripping = new Set<string>(); // ids ready, drawn or being drawn
  const noFilm = new Set<string>(); // ids whose ready-made routine this browser could not play
  let stripQueue: Promise<void> = Promise.resolve();
  const drawStripsFor = (ids: readonly string[]): Promise<void> => {
    const todo = ids.filter((id) => {
      if (stripping.has(id)) return false;
      stripping.add(id);
      const film = noFilm.has(id) ? null : rosterPictures(resolveCharacter(id, tunedLibrary()))?.film;
      if (film) front.setStrip(id, film);
      return !film;
    });
    if (todo.length === 0) return stripQueue;
    // One drawing job at a time, so choosing quickly never piles up work on the page.
    stripQueue = stripQueue.then(async () => {
      const defs = todo.map((id) => resolveCharacter(id, tunedLibrary()));
      const keys = defs.map((d, i) =>
        stripKey(`${todo[i]!}@${stripSize.cellH}x${stripSize.frames}`, {
          def: d,
          stance: SELECT_STANCES[d.id],
          graphics: graphicsDetail(),
        }),
      );
      const cached = await getStrips(keys);
      const missing: number[] = [];
      cached.forEach((strip, i) => {
        if (strip) front.setStrip(todo[i]!, strip);
        else missing.push(i);
      });
      if (missing.length > 0)
        await renderIdleStrips(
          app,
          missing.map((i) => defs[i]!),
          (d) => SELECT_STANCES[d.id],
          stripSize.frames,
          stripSize.cellH,
          (k, strip) => {
            const i = missing[k]!;
            front.setStrip(todo[i]!, strip);
            void putStrip(keys[i]!, strip);
          },
        );
    });
    return stripQueue;
  };
  // The fighters in their select stances (owner, 13/11/2026) for fighter select: drawn the first time it opens, never during a fight or on the title screen.
  drawStances = async (): Promise<void> => {
    if (stancesDrawn) return;
    stancesDrawn = true;
    performance.mark('select-strips-start');
    try {
      const fighters = menuFighters();
      const chosen = front.selectedFighter;
      // The fighter on show is drawn first and the others follow one at a time, so the screen is usable at once. On a phone or tablet only the one on show is
      // drawn now; the rest are drawn as they are picked (`front.showStance`).
      const order = [chosen, ...fighters.map((f) => f.id).filter((id) => id !== chosen)];
      await drawStripsFor(lite ? [chosen] : order);
      void pruneStrips();
      performance.mark('select-strips-end');
      debug.timings.selectStripsMs = performance.measure(
        'select-strips',
        'select-strips-start',
        'select-strips-end',
      ).duration;
    } catch (error) {
      console.warn('[select stances] could not draw the fighters', error);
    }
  };
  front.showStance = (id) => void drawStripsFor([id]);
  front.onFilmFailed = (id) => {
    if (noFilm.has(id)) return;
    noFilm.add(id);
    stripping.delete(id);
    void drawStripsFor([id]);
  };
  // The fighters in this fight come first, alone and at once (owner, 18/12/2026: portraits appear much faster): a handful of faces for the top bar and the roster,
  // instead of waiting behind every card of the Admin Panel in the big batch below.
  const drawFightPortraits = async (): Promise<void> => {
    if (!(scene instanceof FightArenaScene)) return;
    try {
      const defs = [scene.playerFighter.def, scene.dummyFighter.def, ...scene.squad.map((m) => m.def)];
      performance.mark('fight-portraits-start');
      const ready = defs.map((d) => rosterPictures(d)?.face);
      const urls = ready.every((u) => u !== undefined) ? ready : await renderPortraits(app, defs);
      performance.mark('fight-portraits-end');
      debug.timings.fightPortraitsMs = performance.measure(
        'fight-portraits',
        'fight-portraits-start',
        'fight-portraits-end',
      ).duration;
      defs.forEach((d, i) => {
        portraitById.set(d.id, urls[i]!);
      });
      topHud.setPortraits(urls[0]!, urls[1]!);
      if (scene.squad.length >= 2) topHud.setMatePortraits(urls[2]!, urls[3]!);
      onPortraits?.(portraitById);
    } catch (error) {
      console.warn('[portraits] could not render the fighters of this fight', error);
    }
  };
  const fightFaces = new Promise<void>((done) => setTimeout(() => void drawFightPortraits().finally(done), 0));
  if (counting) {
    const pause = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
    const frame = (): Promise<void> => new Promise((done) => requestAnimationFrame(() => done()));
    const voice = async (): Promise<void> => {
      const ctx = sound.context;
      if (!ctx) return countdown.prefetch();
      // A browser that still wants a tap never settles `resume`: it is not waited on for long.
      await Promise.race([ctx.resume().catch(() => undefined), pause(COUNTDOWN_RESUME_WAIT_MS)]);
      if (battleClip) void battleClip.load(ctx); // decoded now rather than on FIGHT
      await countdown.load(ctx);
    };
    const ready = async (): Promise<void> => {
      await Promise.all([voice(), fightFaces]);
      await frame();
      await frame();
    };
    // Whatever fails or stalls, the fight still starts.
    void Promise.race([ready(), pause(COUNTDOWN_WAIT_MAX_MS)])
      .catch(() => undefined)
      .then(() => {
        countdownReady = true;
        if (scene instanceof FightArenaScene) scene.releaseIntro();
      });
    // Every other fighter's face is drawn only when a screen that shows them opens: read back during a fight, it froze it just as the circles
    // faded (owner, 23/12/2026).
    onFirstScreen = () => void drawPortraits();
  } else if (typeof requestIdleCallback === 'function')
    requestIdleCallback(() => whenCountdownOver(() => void drawPortraits()), { timeout: 1500 });
  else setTimeout(() => whenCountdownOver(() => void drawPortraits()), 300);
  // Fullscreen from the very first tap, click or key, on the title screen and everywhere after
  // (owner, 13/11/2026); asked again on any input if it was ever lost.
  if (fullscreenWanted) keepFullscreen();
  if (touchDevice) showHomeScreenHint();
  let chosenDetail = graphicsDetail();
  applyEase = (): void => {
    setGraphicsDetail(governor.eased(chosenDetail));
    pace();
  };
  // Texture: how sharp the whole picture is drawn, as a share of the screen's pixel ratio. Changing it empties the canvas, so it is only ever done right before
  // a frame is drawn: done after one, the screen went black until the next (owner, 25/12/2026).
  sharpen = (): void => {
    const resolution = clampPixelRatio(window.devicePixelRatio) * TEXTURE_SCALE[chosenDetail.texture] * governor.scale;
    if (Math.abs(app.renderer.resolution - resolution) > 0.01) {
      app.renderer.resolution = resolution;
      app.renderer.resize(app.screen.width, app.screen.height);
    }
  };
  const applyGraphics = (): void => {
    const lite = isLiteTier(readTierSignals(params));
    const s = settings.current;
    setGraphicsQuality(resolveGraphics(s.graphics, lite));
    chosenDetail = resolveDetail(s.graphics, s.graphicsCustom, lite, s.performanceMode);
    applyEase();
  };
  applyGraphics();
  settings.onChange(() => {
    applyAudio();
    applyGraphics();
    status.textContent = readyStatus();
  });

  debug.ready = true;
  status.dataset.state = 'ready';
  status.textContent = readyStatus();
  function readyStatus(): string {
    return assetFailures.length > 0
      ? `Stickman Arena · ${scene.name} · ${assetFailures.length} asset(s) failed to load (greybox shown)`
      : scene instanceof FightArenaScene
        ? scene.characters.player.fellBack
          ? `Stickman Arena · character "${scene.characters.player.report.id}" is invalid (using the Base Stickman): ${scene.characters.player.report.errors[0] ?? ''}`
          : `Stickman Arena · ${scene.arena.name}${scene.arena.greybox ? ' (greybox)' : ''} · ${scene.playerFighter.def.displayName} · ${controlsHint()}`
        : 'Stickman Arena · 2D engine check · renderer ✓ physics ✓';
  }
}
