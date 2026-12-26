import { Container } from 'pixi.js';
import type { Loadout } from '../../../src/abilities/loadout';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { seededRandom } from '../../../src/combat/combatant';
import { SceneManager } from '../../../src/core/scene';
import type { ArenaLayout } from '../../../src/data/arenas/arena-layout';
import { OFFICE, OFFICE_MAIN_HEIGHT_M } from '../../../src/data/arenas/office';
import { PlayerIntents } from '../../../src/input/intents';

export const STEP = 1 / 60;
export const ROSTER = ['inferno', 'rampage', 'necro', 'shroud'] as const;

/** What one watched AI-vs-AI fight measured (master plan B17). */
export interface FightStats {
  readonly a: string;
  readonly b: string;
  readonly seed: number;
  /** Seconds of fight (game time, including the intro) until a KO or the time limit. */
  readonly durationS: number;
  readonly winner: 'a' | 'b';
  readonly by: 'ko' | 'time';
  /** Damage each side took. */
  readonly damageToA: number;
  readonly damageToB: number;
  /** Attacks that reached a fighter (landed, blocked, dodged), and how many were dodged. */
  readonly attacksReaching: number;
  readonly dodged: number;
  readonly blocked: number;
  /** Hits in the longest unbroken chain either side landed (a combo event's amount). */
  readonly longestCombo: number;
}

/**
 * The arena every balance measurement is played in: the Office's original 33 m x 12 m room (its cubicles, boss room and curved wall),
 * without the south bay added on 01/12/2026. Fixed on purpose: a cosmetic edit to the real Office (furniture, a partition) changes which
 * fights the seeded AI draws and would reshuffle small-sample win shares, which says nothing about the fighters.
 */
export const BALANCE_ARENA: ArenaLayout = {
  ...OFFICE,
  heightM: OFFICE_MAIN_HEIGHT_M,
  props: [
    // The room as it stood before the expansion: the furniture along its south wall (since moved into the south bay) and the corner printer.
    ...OFFICE.props
      .filter((p) => p.y < OFFICE_MAIN_HEIGHT_M)
      .map((p) => (p.kind === 'printer' && p.x > 20 ? { ...p, y: OFFICE_MAIN_HEIGHT_M - 0.4 } : p)),
    { kind: 'plant', x: 0.6, y: OFFICE_MAIN_HEIGHT_M - 0.7 },
    { kind: 'phone-booth', x: 2.1, y: OFFICE_MAIN_HEIGHT_M - 0.52, facing: 'n' },
    { kind: 'phone-booth', x: 3.3, y: OFFICE_MAIN_HEIGHT_M - 0.52, facing: 'n' },
    { kind: 'cabinet', x: 5.1, y: OFFICE_MAIN_HEIGHT_M - 0.35, facing: 'n' },
    { kind: 'cabinet', x: 6.05, y: OFFICE_MAIN_HEIGHT_M - 0.35, facing: 'n' },
    { kind: 'fire-extinguisher', x: 7.0, y: OFFICE_MAIN_HEIGHT_M - 0.25 },
    { kind: 'bookshelf', x: 8.2, y: OFFICE_MAIN_HEIGHT_M - 0.25, facing: 'n' },
    { kind: 'printer', x: 10.4, y: OFFICE_MAIN_HEIGHT_M - 0.35, facing: 'n' },
    { kind: 'bin', x: 11.15, y: OFFICE_MAIN_HEIGHT_M - 0.3 },
    { kind: 'plant', x: 13.1, y: OFFICE_MAIN_HEIGHT_M - 0.6 },
    { kind: 'sofa', x: 14.8, y: OFFICE_MAIN_HEIGHT_M - 0.48, facing: 'n' },
    { kind: 'plant', x: 16.5, y: OFFICE_MAIN_HEIGHT_M - 0.6 },
    { kind: 'bookshelf', x: 18.6, y: OFFICE_MAIN_HEIGHT_M - 0.25, w: 1.6, facing: 'n' },
    { kind: 'cabinet', x: 21.75, y: OFFICE_MAIN_HEIGHT_M - 0.35, facing: 'n' },
  ],
  interiorWalls: (OFFICE.interiorWalls ?? []).filter((w) => w.angleRad !== undefined),
  squadStarts: undefined,
};

/** Plays one fight between two AI fighters to its end and measures it. Deterministic for a seed. */
export async function measureFight(
  a: string,
  b: string,
  seed: number,
  difficulty = 'hard',
  loadouts?: { player?: Loadout; opponent?: Loadout },
): Promise<FightStats> {
  const scene = new FightArenaScene(
    BALANCE_ARENA,
    new Container(),
    new PlayerIntents(),
    () => ({ width: 1280, height: 720 }),
    false,
    { player: a, opponent: b, match: { spectate: true }, difficulty, ...(loadouts ? { loadouts } : {}) },
  );
  // The scene's private random source, replaced so repeated fights differ but stay repeatable.
  (scene as unknown as { rng: () => number }).rng = seededRandom(seed);
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  const pName = scene.playerFighter.name;
  let attacks = 0;
  let dodged = 0;
  let blocked = 0;
  let longestCombo = 0;
  // Clash slow motion is presentation: the clock the balance numbers use counts a clash's real seconds, as when there was no slow motion.
  let slowedS = 0;
  for (let i = 0; i < 400 / STEP && !scene.matchResult; i++) {
    slowedS += STEP * (1 - scene.clashes.timeScale);
    scenes.update(STEP);
    for (const e of scene.drainEvents()) {
      if (e.kind === 'combo') longestCombo = Math.max(longestCombo, e.amount);
      if (e.kind === 'miss' || e.kind === 'burn' || e.kind === 'combo') continue;
      attacks++;
      if (e.kind === 'dodged') dodged++;
      if (e.kind === 'blocked') blocked++;
    }
  }
  const r = scene.matchResult;
  const pHp = scene.player.hp;
  const dHp = scene.dummy.hp;
  const pMax = scene.playerFighter.combatant.stats.maxHp;
  const dMax = scene.dummyFighter.combatant.stats.maxHp;
  scenes.clear();
  void pName;
  return {
    a,
    b,
    seed,
    durationS: r ? r.atS + slowedS : 400,
    winner: r?.winner === 'player' ? 'a' : 'b',
    by: r?.by ?? 'time',
    damageToA: Math.max(0, pMax - pHp),
    damageToB: Math.max(0, dMax - dHp),
    attacksReaching: attacks,
    dodged,
    blocked,
    longestCombo,
  };
}

export const median = (xs: readonly number[]): number => {
  const s = [...xs].sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? (s[m] as number) : ((s[m - 1] as number) + (s[m] as number)) / 2;
};
export const mean = (xs: readonly number[]): number => xs.reduce((t, x) => t + x, 0) / Math.max(1, xs.length);

/** Every pairing of the roster, both sides, over `seeds` seeds. */
export async function roundRobin(seeds: number, difficulty = 'hard'): Promise<FightStats[]> {
  const out: FightStats[] = [];
  for (const a of ROSTER)
    for (const b of ROSTER) {
      if (a >= b) continue;
      for (let s = 1; s <= seeds; s++) {
        out.push(await measureFight(a, b, s, difficulty));
        out.push(await measureFight(b, a, s + 100, difficulty));
      }
    }
  return out;
}

export interface Summary {
  readonly fights: number;
  readonly meanS: number;
  readonly medianS: number;
  readonly koShare: number;
  readonly dodgeRate: number;
  readonly blockRate: number;
  readonly meanDamagePerFight: number;
  readonly winShare: Readonly<Record<string, number>>;
  readonly longestCombo: number;
}

export function summarise(fights: readonly FightStats[]): Summary {
  const wins: Record<string, number> = {};
  const games: Record<string, number> = {};
  for (const f of fights) {
    games[f.a] = (games[f.a] ?? 0) + 1;
    games[f.b] = (games[f.b] ?? 0) + 1;
    const w = f.winner === 'a' ? f.a : f.b;
    wins[w] = (wins[w] ?? 0) + 1;
  }
  const attacks = fights.reduce((t, f) => t + f.attacksReaching, 0);
  return {
    fights: fights.length,
    meanS: mean(fights.map((f) => f.durationS)),
    medianS: median(fights.map((f) => f.durationS)),
    koShare: fights.filter((f) => f.by === 'ko').length / fights.length,
    dodgeRate: fights.reduce((t, f) => t + f.dodged, 0) / Math.max(1, attacks),
    blockRate: fights.reduce((t, f) => t + f.blocked, 0) / Math.max(1, attacks),
    meanDamagePerFight: mean(fights.map((f) => f.damageToA + f.damageToB)),
    winShare: Object.fromEntries(Object.keys(games).map((k) => [k, (wins[k] ?? 0) / (games[k] as number)])),
    longestCombo: Math.max(...fights.map((f) => f.longestCombo)),
  };
}

/** Every playable fighter (B1): the full roster the balance matrix covers. */
export const ALL_PLAYABLE = [
  'inferno',
  'rampage',
  'necro',
  'shroud',
  'vexoris',
  'aerion',
  'kenshiro',
  'psion',
  'geargrind',
  'reson',
  'chronos',
  'prismor',
  'inkmaster',
  'magix',
  // Added 02/12/2026: the list had missed these (and the two newest fighters).
  'bohemeth',
  'voltar',
  'gunsmith',
  'vesper',
  'rawa',
  'aquaris',
  // Added 26/12/2026: missed again since then. Mimic is left out: he is only ever an animal in a fight.
  'goliath',
  'gutrot',
  'quarrion',
  'crazella',
  'puncture',
  'sorcerer',
  'kahrok',
  'riftwalker',
  'wraithwitch',
  'spiritualmonk',
  'zanei',
] as const;
