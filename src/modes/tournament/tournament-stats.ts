import { fightersInRound, stageName, type TournamentState } from './tournament';

/**
 * Tournament statistics per fighter (owner 08/12/2026), kept in this browser. A finished
 * tournament is counted exactly once (its id is remembered); unfinished or abandoned ones never
 * count. Display and seeding only: nothing that pays out depends on it.
 */
export interface FighterStats {
  participations: number;
  /** Tournaments won. */
  wins: number;
  /** Reached the final (winners included), the semi-finals, the quarter-finals. */
  top2: number;
  top4: number;
  top8: number;
  matchW: number;
  matchL: number;
}

export interface StatsBook {
  readonly version: 1;
  fighters: Record<string, FighterStats>;
  /** Ids of tournaments already counted. */
  recorded: string[];
  /** Lifetime number of finished tournaments (the history list is capped, this is not). */
  played: number;
  /**
   * Who fought whom in each round of the latest tournament that had that round, keyed by the round's field size
   * ("16" = the Top 16 round). The next tournament starts the same round with the same pairs (rivalries, owner 09/12/2026).
   */
  pairings?: Record<string, [string, string][]>;
  /**
   * In how many finished tournaments each pair of fighters has met (owner, 14/12/2026), keyed "fighterA|fighterB" in alphabetical order. A pair counts once per
   * tournament however often they fought. Only an administrator's history reset clears it.
   */
  meetings?: Record<string, number>;
}

const pairKey = (a: string, b: string): string => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** How many earlier tournaments these two fighters met in (0 for a fighter against itself). */
export const meetingCount = (book: StatsBook, a: string, b: string): number =>
  a === b ? 0 : (book.meetings?.[pairKey(a, b)] ?? 0);

/** The field size of a round, counting byes (the Top 16 round of a 16-fighter bracket is 16). */
export const roundField = (state: TournamentState, round: number): number => 2 ** (state.rounds.length - round);

const KEY = 'stickman-arena.tournament-stats.v1';
const RECORDED_MAX = 500;

export const emptyStats = (): FighterStats => ({
  participations: 0,
  wins: 0,
  top2: 0,
  top4: 0,
  top8: 0,
  matchW: 0,
  matchL: 0,
});

export const emptyBook = (): StatsBook => ({ version: 1, fighters: {}, recorded: [], played: 0 });

/** What one finished tournament adds to each fighter (pure). Byes are not matches. */
export function tournamentDelta(state: TournamentState): Map<string, FighterStats> {
  const out = new Map<string, FighterStats>();
  const get = (fighter: string): FighterStats => {
    const have = out.get(fighter);
    if (have) return have;
    const fresh = emptyStats();
    out.set(fighter, fresh);
    return fresh;
  };
  const fighterOf = new Map(state.entrants.map((e) => [e.id, e.fighter]));
  /** The smallest field each entrant reached (2 = the final); a bye counts as reaching its first round. */
  const deepest = new Map<string, number>();
  for (const e of state.entrants) get(e.fighter).participations++;
  for (const round of state.rounds) {
    for (const m of round) {
      const n = fightersInRound(state, m.round);
      for (const id of [m.a, m.b]) if (id) deepest.set(id, Math.min(deepest.get(id) ?? Infinity, n));
      if (m.winner && m.a && m.b && m.how !== 'bye') {
        get(fighterOf.get(m.winner)!).matchW++;
        get(fighterOf.get(m.winner === m.a ? m.b : m.a)!).matchL++;
      }
    }
  }
  for (const [id, n] of deepest) {
    const s = get(fighterOf.get(id)!);
    if (n <= 8) s.top8++;
    if (n <= 4) s.top4++;
    if (n <= 2) s.top2++;
  }
  if (state.champion) get(fighterOf.get(state.champion)!).wins++;
  return out;
}

/** Add a finished tournament to the book; false if it is unfinished or already counted. */
export function applyTournament(book: StatsBook, state: TournamentState): boolean {
  if (!state.champion || !state.id || book.recorded.includes(state.id)) return false;
  const fighterOf = new Map(state.entrants.map((e) => [e.id, e.fighter]));
  book.pairings ??= {};
  const pairings = book.pairings;
  for (const round of state.rounds) {
    const pairs: [string, string][] = [];
    for (const m of round)
      if (m.a && m.b && m.winner && m.how !== 'bye') pairs.push([fighterOf.get(m.a)!, fighterOf.get(m.b)!]);
    if (pairs.length > 0) pairings[String(roundField(state, round[0]!.round))] = pairs;
  }
  book.meetings ??= {};
  const met = new Set<string>();
  for (const round of state.rounds)
    for (const m of round)
      if (m.a && m.b && m.winner && m.how !== 'bye') {
        const x = fighterOf.get(m.a)!;
        const y = fighterOf.get(m.b)!;
        if (x !== y) met.add(pairKey(x, y));
      }
  for (const k of met) book.meetings[k] = (book.meetings[k] ?? 0) + 1;
  for (const [fighter, d] of tournamentDelta(state)) {
    const s = book.fighters[fighter] ?? emptyStats();
    book.fighters[fighter] = s;
    for (const k of Object.keys(d) as (keyof FighterStats)[]) s[k] += d[k];
  }
  book.recorded = [...book.recorded, state.id].slice(-RECORDED_MAX);
  book.played++;
  return true;
}

/**
 * The standings as they are now: the stored record plus the matches already decided in the tournament under way. Read straight from that tournament's own
 * results each time (nothing is copied or saved); once it has a champion it is in the stored record and is not added again.
 */
export function liveBook(book: StatsBook, state: TournamentState): StatsBook {
  if (state.champion) return book;
  const fighters = { ...book.fighters };
  for (const [fighter, d] of tournamentDelta(state)) {
    const s = fighters[fighter] ?? emptyStats();
    fighters[fighter] = { ...s, matchW: s.matchW + d.matchW, matchL: s.matchL + d.matchL };
  }
  return { ...book, fighters };
}

/** How far a fighter is in this tournament ("Champion", "In: Top 4", "Out: Top 8"), or a dash when it is not in it. */
export function progressOf(state: TournamentState, fighter: string): string {
  let best: { round: number; text: string } | null = null;
  for (const e of state.entrants) {
    if (e.fighter !== fighter) continue;
    if (state.champion === e.id) return 'Champion';
    const last = state.rounds
      .flat()
      .filter((m) => m.a === e.id || m.b === e.id)
      .at(-1);
    if (!last) continue;
    const out = last.winner !== null && last.winner !== undefined && last.winner !== e.id;
    const text = `${out ? 'Out' : 'In'}: ${stageName(fightersInRound(state, last.round))}`;
    if (!best || last.round > best.round) best = { round: last.round, text };
  }
  return best?.text ?? '-';
}

/** A fighter's standing, lower is better: wins, then finals, semi-finals, quarter-finals, match record. */
export function rankScore(s: FighterStats | undefined): number | null {
  if (!s || (s.participations === 0 && s.matchW + s.matchL === 0)) return null;
  return -(s.wins * 1e9 + s.top2 * 1e7 + s.top4 * 1e5 + s.top8 * 1e3 + (s.matchW - s.matchL));
}

/** One row of the ranking. No two fighters share a rank (owner, 24/12/2026). */
export interface RankRow {
  fighter: string;
  stats: FighterStats;
  rank: number;
}

/** How deep this fighter has got in the tournament shown: the smallest field reached (1 = champion), Infinity when not in it. */
function reachedField(state: TournamentState, fighter: string): number {
  let best = Number.POSITIVE_INFINITY;
  for (const e of state.entrants) {
    if (e.fighter !== fighter) continue;
    if (state.champion === e.id) return 1;
    for (const m of state.rounds.flat())
      if (m.a === e.id || m.b === e.id) best = Math.min(best, fightersInRound(state, m.round));
  }
  return best;
}

/**
 * The ranking of the whole roster: by performance, then, between equal records, more matches won, further in the tournament shown, the same results from
 * fewer tournaments, and last by name. Fighters with no record yet come after everyone who has one.
 */
export function ranking(book: StatsBook, roster: readonly string[] = [], state?: TournamentState): RankRow[] {
  const names = new Set([...roster, ...Object.keys(book.fighters)]);
  const rows = [...names].map((fighter) => ({
    fighter,
    stats: book.fighters[fighter] ?? emptyStats(),
    reached: state ? reachedField(state, fighter) : Number.POSITIVE_INFINITY,
  }));
  const score = (s: FighterStats): number => rankScore(s) ?? Number.MAX_VALUE;
  rows.sort(
    (a, b) =>
      score(a.stats) - score(b.stats) ||
      b.stats.matchW - a.stats.matchW ||
      a.reached - b.reached ||
      0 ||
      a.stats.participations - b.stats.participations ||
      a.fighter.localeCompare(b.fighter),
  );
  return rows.map(({ fighter, stats }, i) => ({ fighter, stats, rank: i + 1 }));
}

/** The pairs to repeat in the first round of a tournament with this many places in its bracket. */
export const rivalriesFor = (book: StatsBook, field: number): [string, string][] =>
  book.pairings?.[String(field)] ?? [];

/** Fighters with history, best first (ties keep a stable alphabetical order). */
export function leaderboard(book: StatsBook): { fighter: string; stats: FighterStats }[] {
  return Object.entries(book.fighters)
    .filter(([, s]) => s.participations > 0)
    .map(([fighter, stats]) => ({ fighter, stats }))
    .sort((a, b) => rankScore(a.stats)! - rankScore(b.stats)! || a.fighter.localeCompare(b.fighter));
}

function store(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function loadStats(): StatsBook {
  try {
    const raw = store()?.getItem(KEY);
    const book = raw ? (JSON.parse(raw) as StatsBook) : null;
    return book?.version === 1 && book.fighters && Array.isArray(book.recorded) ? book : emptyBook();
  } catch {
    return emptyBook();
  }
}

/** Count a tournament once and save; returns whether it was newly counted. */
export function recordTournamentStats(state: TournamentState): boolean {
  const book = loadStats();
  if (!applyTournament(book, state)) return false;
  store()?.setItem(KEY, JSON.stringify(book));
  return true;
}

/**
 * An administrator's intentional reset: clears every fighter's statistics and who has met whom (the only thing that does). The ids of tournaments already
 * counted are kept, so a finished tournament cannot be counted a second time.
 */
export function resetTournamentStats(): void {
  const { recorded } = loadStats();
  store()?.setItem(KEY, JSON.stringify({ ...emptyBook(), recorded }));
}
