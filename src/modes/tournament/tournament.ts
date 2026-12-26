/**
 * Tournament mode (owner, 13/11/2026): a knockout bracket of 16 or 32 fighters (any count from 2
 * up works: the bracket rounds up to the next power of two and fills the gaps with byes, so a
 * bigger cap needs no rebuild). The player's fighter plus AI fighters are drawn at random into
 * pairs; each match's winner goes through, the loser is out for good. Stages are named by how many
 * fighters are left (Top 16, Top 8, Top 4, Top 2; then the champion).
 *
 * Pure rules and state: no engine, no storage, no randomness of its own (the caller passes `rand`),
 * so a tournament is reproducible and every rule is unit-tested.
 */
export interface Entrant {
  readonly id: string;
  /** The character it fights as. */
  readonly fighter: string;
  readonly name: string;
  readonly isPlayer: boolean;
  /** Spectate from the start (T4): this entrant is the one the player backs, but the AI plays it. */
  readonly ai?: boolean;
  /** Draw seed (1 = best), fixed for the whole tournament (owner 08/12/2026). */
  readonly seed?: number;
}

export type MatchOutcome = 'played' | 'watched' | 'simulated' | 'bye';

export interface Match {
  readonly id: string;
  readonly round: number;
  readonly slot: number;
  a: string | null;
  b: string | null;
  winner: string | null;
  how: MatchOutcome | null;
}

export interface TournamentState {
  readonly version: 1;
  /** Identifies the tournament so its result is counted once in the statistics. */
  readonly id?: string;
  readonly entrants: readonly Entrant[];
  readonly rounds: Match[][];
  /** The round being played (index into `rounds`). */
  stage: number;
  champion: string | null;
}

/**
 * The stage name for a round that starts with `fighters` fighters (owner, 13/11/2026: "Top 16,
 * then Top 8, then Top 4, then Top 2, then champion"; any bigger field is Top 32 and so on).
 */
export function stageName(fighters: number): string {
  return `Top ${Math.max(2, fighters)}`;
}

/** Shuffle a copy (Fisher–Yates) with the caller's random source. */
function shuffled<T>(items: readonly T[], rand: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/**
 * Bracket positions for a field of `n` (a power of two): the seed at each first-round place, top
 * to bottom, so seeds 1 and 2 can only meet in the final, 1 and 4 share the left half and 2 and 3
 * the right ([1,4,2,3] for four; [1,8,4,5,2,7,3,6] for eight).
 */
export function bracketSeeds(n: number): number[] {
  let seeds = [1];
  for (let size = 2; size <= n; size *= 2) seeds = seeds.flatMap((s) => [s, size + 1 - s]);
  // The top four read clockwise from the top left (owner, 09/12/2026): 1 top left, 2 top right,
  // 3 bottom right, 4 bottom left. In a draw of 16 or more that means the matches of each half's lower quarter
  // are read in reverse (the siblings stay siblings, so who can meet whom is unchanged).
  if (n >= 16) {
    const q = n / 4;
    for (const start of [q, 3 * q]) {
      const pairs = Array.from({ length: q / 2 }, (_, i) => [seeds[start + 2 * i]!, seeds[start + 2 * i + 1]!]);
      seeds.splice(start, q, ...pairs.reverse().flat());
    }
  }
  return seeds;
}

/** Seeds that never move for a rivalry: 1 top left, 2 top right, 3 bottom right, 4 bottom left. */
const TOP_SEEDS = 4;

/** Options for the draw: `rank` gives a fighter's stats score (lower is better, null = no history). */
export interface DrawOptions {
  readonly id?: string;
  readonly rank?: (fighter: string) => number | null;
  /** Pairs of fighters who met in this round last time: they open the new tournament against each other when both are in. */
  readonly rivalries?: readonly (readonly [string, string])[];
  /**
   * How many earlier tournaments two fighters have met in (owner, 14/12/2026). A pair that already met `MEETING_LIMIT` times is kept apart in the first
   * round while any other draw is possible, whoever won, for the player's fighter and the AI's alike.
   */
  readonly meetings?: (a: string, b: string) => number;
}

/** The most tournaments in which one pair of fighters may meet (owner, 14/12/2026: a third time needs a different opponent). */
export const MEETING_LIMIT = 2;

/**
 * A new tournament: the player as `playerFighter`, the rest AI fighters cycled from `pool` (named
 * after their fighter, numbered when a fighter appears more than once), drawn at random into the
 * first round.
 */
export function createTournament(
  size: number,
  player: { fighter: string; name: string; spectate?: boolean },
  pool: readonly { fighter: string; name: string }[],
  rand: () => number,
  options: DrawOptions = {},
): TournamentState {
  if (!Number.isInteger(size) || size < 2) throw new Error(`a tournament needs at least 2 fighters, not ${size}`);
  if (pool.length === 0) throw new Error('no AI fighters to fill the tournament');
  const entrants: Entrant[] = [
    { id: 'p', fighter: player.fighter, name: player.name, isPlayer: true, ...(player.spectate ? { ai: true } : {}) },
  ];
  const seen = new Map<string, number>();
  // AI fighters in a random order, cycling through the pool so every fighter takes part; the
  // player's own fighter comes last in each cycle, so a small field has as many different
  // fighters as possible.
  const others = pool.filter((p) => p.fighter !== player.fighter);
  const meet = options.meetings;
  const order = [
    ...(meet ? freshestFirst(shuffled(others, rand), player.fighter, meet) : shuffled(others, rand)),
    ...pool.filter((p) => p.fighter === player.fighter),
  ];
  for (let i = 0; entrants.length < size; i++) {
    const pick = order[i % order.length]!;
    const n = (seen.get(pick.fighter) ?? 0) + 1;
    seen.set(pick.fighter, n);
    entrants.push({
      id: `ai${i + 1}`,
      fighter: pick.fighter,
      name: n > 1 ? `${pick.name} ${n}` : pick.name,
      isPlayer: false,
    });
  }
  let bracket = 2;
  while (bracket < size) bracket *= 2;
  // Seeding (owner 08/12/2026): ranked fighters by their statistics, then the rest in random order;
  // the seed stays on the entrant. Seeds past the field size are byes, so the top seeds rest.
  const ranked = shuffled(entrants, rand);
  const key = (e: Entrant): number | null => options.rank?.(e.fighter) ?? null;
  ranked.sort((x, y) => {
    const kx = key(x);
    const ky = key(y);
    if (kx === null || ky === null) return kx === ky ? 0 : kx === null ? 1 : -1;
    // Equal records are separated the same way every time (fighter name), never by chance.
    return kx - ky || x.fighter.localeCompare(y.fighter) || x.id.localeCompare(y.id);
  });
  const seeded: Entrant[] = ranked.map((e, i) => ({ ...e, seed: i + 1 }));
  entrants.splice(0, entrants.length, ...seeded);
  const places = bracketSeeds(bracket);
  const pairs = bracket / 2;
  const meetings = options.meetings;
  const rivalries = meetings
    ? (options.rivalries ?? []).filter(([a, b]) => meetings(a, b) < MEETING_LIMIT)
    : (options.rivalries ?? []);
  const slotsOf = placeFirstRound(seeded, places, rivalries);
  if (meetings) separateRepeats(slotsOf, seeded, meetings);
  const first: Match[] = [];
  for (let i = 0; i < pairs; i++) {
    const m: Match = { id: `r0m${i}`, round: 0, slot: i, a: null, b: null, winner: null, how: null };
    m.a = slotsOf[i]![0];
    m.b = slotsOf[i]![1];
    first.push(m);
  }
  const rounds: Match[][] = [first];
  for (let r = 1, n = pairs / 2; n >= 1; r++, n /= 2) {
    const round: Match[] = [];
    for (let i = 0; i < n; i++)
      round.push({ id: `r${r}m${i}`, round: r, slot: i, a: null, b: null, winner: null, how: null });
    rounds.push(round);
  }
  const state: TournamentState = {
    version: 1,
    id: options.id ?? `t${Math.floor(rand() * 2 ** 32).toString(36)}`,
    entrants,
    rounds,
    stage: 0,
    champion: null,
  };
  // A fighter without an opponent goes straight through.
  for (const m of first) if (m.a && !m.b) settle(state, m, m.a, 'bye');
  return state;
}

/**
 * Order the candidate opponents so the field gathers fighters who have not used up their meetings with each other (owner, 14/12/2026): each pick is the
 * candidate with the fewest used-up pairings among those already chosen (the player's fighter first), ties keeping the shuffled order. With a roster too small to
 * avoid them the fewest are taken, so a field can always be filled.
 */
function freshestFirst<T extends { fighter: string }>(
  candidates: readonly T[],
  first: string,
  meetings: (a: string, b: string) => number,
): T[] {
  const chosen: string[] = [first];
  const left = [...candidates];
  const out: T[] = [];
  const used = (f: string): number =>
    chosen.reduce((n, c) => n + (c !== f && meetings(c, f) >= MEETING_LIMIT ? 1 : 0), 0);
  while (left.length > 0) {
    let at = 0;
    let least = Number.POSITIVE_INFINITY;
    for (let i = 0; i < left.length; i++) {
      const n = used(left[i]!.fighter);
      if (n < least) {
        least = n;
        at = i;
      }
    }
    const [pick] = left.splice(at, 1);
    out.push(pick!);
    chosen.push(pick!.fighter);
  }
  return out;
}

/**
 * Break up first-round matches between fighters who have already met `MEETING_LIMIT` times (owner, 14/12/2026). Two entrants swap places across matches
 * when that lowers the total repeat count; seeds 1-4 never move (they keep their corners), byes stay where they are, and when no swap helps (a roster too
 * small to avoid it) the fairest draw found is kept, so a tournament can always be generated. Greedy and bounded: each swap strictly lowers the cost.
 */
export function separateRepeats(
  slots: [string | null, string | null][],
  seeded: readonly Entrant[],
  meetings: (a: string, b: string) => number,
): void {
  const byId = new Map(seeded.map((e) => [e.id, e]));
  const cost = (x: string | null, y: string | null): number => {
    if (!x || !y) return 0;
    const fa = byId.get(x)!.fighter;
    const fb = byId.get(y)!.fighter;
    if (fa === fb) return 500; // a big draw can hold a fighter twice; they should not open against each other
    const n = meetings(fa, fb);
    return n >= MEETING_LIMIT ? 1000 + n : 0;
  };
  // First only the entrants outside the top four move (their corners stay); a repeat that cannot be fixed that way may also move a top seed.
  const total = (): number => slots.reduce((n, [x, y]) => n + cost(x, y), 0);
  for (const anyone of [false, true]) {
    const seats: [number, 0 | 1][] = [];
    slots.forEach(([x, y], i) => {
      if (!x || !y) return; // a bye stays where it is
      for (const k of [0, 1] as const) {
        const id = slots[i]![k]!;
        if (anyone || (byId.get(id)!.seed ?? 99) > TOP_SEEDS) seats.push([i, k]);
      }
    });
    const swap = (p: [number, 0 | 1], q: [number, 0 | 1]): void => {
      const t = slots[p[0]]![p[1]];
      slots[p[0]]![p[1]] = slots[q[0]]![q[1]];
      slots[q[0]]![q[1]] = t;
    };
    // A single swap that lowers the cost; failing that, two swaps in a row that do (a repeat that only a three-way shuffle can break).
    for (let guard = 0; guard < 64 && total() > 0; guard++) {
      const now = total();
      let done = false;
      for (let x = 0; x < seats.length && !done; x++)
        for (let y = x + 1; y < seats.length && !done; y++) {
          if (seats[x]![0] === seats[y]![0]) continue;
          swap(seats[x]!, seats[y]!);
          if (total() < now) done = true;
          else swap(seats[x]!, seats[y]!);
        }
      for (let x = 0; x < seats.length && !done; x++)
        for (let y = x + 1; y < seats.length && !done; y++) {
          if (seats[x]![0] === seats[y]![0]) continue;
          swap(seats[x]!, seats[y]!);
          for (let u = 0; u < seats.length && !done; u++)
            for (let v = u + 1; v < seats.length && !done; v++) {
              if (seats[u]![0] === seats[v]![0]) continue;
              swap(seats[u]!, seats[v]!);
              if (total() < now) done = true;
              else swap(seats[u]!, seats[v]!);
            }
          if (!done) swap(seats[x]!, seats[y]!);
        }
      if (!done) break;
    }
  }
}

/**
 * Who fights whom in the first round. Recurring rivalries come first (both fighters in the field: they meet again); the rest of the field is placed
 * by seed exactly as the standard bracket does, among the slots left, so seeding is not disturbed more than the rivalries need.
 */
export function placeFirstRound(
  seeded: readonly Entrant[],
  places: readonly number[],
  rivalries: readonly (readonly [string, string])[],
): [string | null, string | null][] {
  const n = seeded.length;
  const slots = places.length / 2;
  const out: [string | null, string | null][] = Array.from({ length: slots }, () => [null, null]);
  const used = new Set<string>();
  // A slot can hold a rivalry only when both seeds exist (the others are byes) and neither is one of the top four:
  // seeds 1-4 always keep their corners of the draw (owner, 09/12/2026), whatever the rivalries.
  const full: number[] = [];
  for (let i = 0; i < slots; i++) {
    const a = places[2 * i]!;
    const b = places[2 * i + 1]!;
    if (a <= n && b <= n && a > TOP_SEEDS && b > TOP_SEEDS) full.push(i);
  }
  const taken = new Set<number>();
  // A top seed keeps its corner but may face its rival: the rival takes the opponent's place in that match.
  for (const [fa, fb] of rivalries) {
    for (const [x, y] of [
      [fa, fb],
      [fb, fa],
    ] as const) {
      const top = seeded.find((e) => e.fighter === x && !used.has(e.id) && e.seed! <= TOP_SEEDS);
      const rival = seeded.find((e) => e.fighter === y && !used.has(e.id) && e.seed! > TOP_SEEDS);
      if (!top || !rival) continue;
      const slot = [...Array(slots).keys()].find((i) => places[2 * i] === top.seed || places[2 * i + 1] === top.seed);
      if (slot === undefined || taken.has(slot)) continue;
      const mine = places[2 * slot] === top.seed ? 0 : 1;
      if (places[2 * slot + 1 - mine]! <= TOP_SEEDS || places[2 * slot + 1 - mine]! > n) continue;
      out[slot] = mine === 0 ? [top.id, rival.id] : [rival.id, top.id];
      taken.add(slot);
      used.add(top.id);
      used.add(rival.id);
      break;
    }
  }
  const pairsFound: [Entrant, Entrant][] = [];
  for (const [fa, fb] of rivalries) {
    const a = seeded.find((e) => e.fighter === fa && !used.has(e.id) && e.seed! > TOP_SEEDS);
    if (!a) continue;
    const b = seeded.find((e) => e.fighter === fb && e.id !== a.id && !used.has(e.id) && e.seed! > TOP_SEEDS);
    if (!b) continue;
    used.add(a.id);
    used.add(b.id);
    pairsFound.push(a.seed! < b.seed! ? [a, b] : [b, a]);
  }
  pairsFound.sort((x, y) => x[0].seed! - y[0].seed! || x[1].seed! - y[1].seed!);
  full.sort((x, y) => Math.min(places[2 * x]!, places[2 * x + 1]!) - Math.min(places[2 * y]!, places[2 * y + 1]!));
  pairsFound.slice(0, full.length).forEach(([a, b], k) => {
    const slot = full[k]!;
    out[slot] = [a.id, b.id];
    taken.add(slot);
  });
  // A rivalry that found no full slot is dropped, and its fighters join the ordinary placement.
  for (const [a, b] of pairsFound.slice(full.length)) {
    used.delete(a.id);
    used.delete(b.id);
  }
  const rest = seeded.filter((e) => !used.has(e.id)).sort((x, y) => x.seed! - y.seed!);
  const open = [...Array(slots).keys()].filter((i) => !taken.has(i));
  const targets = open.flatMap((i) => [places[2 * i]!, places[2 * i + 1]!]).sort((x, y) => x - y);
  const target = new Map(targets.map((t, k) => [t, rest[k]?.id ?? null]));
  for (const i of open) out[i] = [target.get(places[2 * i]!) ?? null, target.get(places[2 * i + 1]!) ?? null];
  return out;
}

export function entrant(state: TournamentState, id: string | null): Entrant | undefined {
  return id ? state.entrants.find((e) => e.id === id) : undefined;
}

export function findMatch(state: TournamentState, id: string): Match | undefined {
  for (const round of state.rounds) for (const m of round) if (m.id === id) return m;
  return undefined;
}

/** The fighters still in the tournament. */
export function stillIn(state: TournamentState): Set<string> {
  const out = new Set(state.entrants.map((e) => e.id));
  for (const round of state.rounds) {
    for (const m of round) {
      if (!m.winner) continue;
      if (m.a && m.a !== m.winner) out.delete(m.a);
      if (m.b && m.b !== m.winner) out.delete(m.b);
    }
  }
  return out;
}

/** The player's match in the current stage, if they are in it and it has not been fought. */
export function playerMatch(state: TournamentState): Match | null {
  const round = state.rounds[state.stage];
  return round?.find((m) => !m.winner && (m.a === 'p' || m.b === 'p') && m.a !== null && m.b !== null) ?? null;
}

/**
 * The next battle in draw order (owner, 09/12/2026): the first undecided match of the current stage reading the bracket from the top left
 * down the left side, then from the top right down the right side. Whether the player's fighter is in it makes no difference.
 */
export function nextInDrawOrder(state: TournamentState): Match | null {
  const round = state.rounds[state.stage] ?? [];
  return round.find((m) => !m.winner && m.a !== null && m.b !== null) ?? null;
}

/** The AI battles in the current stage still to be decided. */
export function openAiMatches(state: TournamentState): Match[] {
  const round = state.rounds[state.stage] ?? [];
  return round.filter((m) => !m.winner && m.a !== null && m.b !== null && m.a !== 'p' && m.b !== 'p');
}

function settle(state: TournamentState, m: Match, winner: string, how: MatchOutcome): void {
  m.winner = winner;
  m.how = how;
  const next = state.rounds[m.round + 1];
  if (!next) {
    state.champion = winner;
    return;
  }
  const into = next[Math.floor(m.slot / 2)]!;
  if (m.slot % 2 === 0) into.a = winner;
  else into.b = winner;
}

/**
 * Record a match result. Only an undecided match in the current stage can be settled, and only by
 * one of its two fighters (results never change and eliminated fighters never come back).
 */
export function recordResult(state: TournamentState, matchId: string, winner: string, how: MatchOutcome): void {
  const m = findMatch(state, matchId);
  if (!m) throw new Error(`no match ${matchId}`);
  if (m.winner) throw new Error(`match ${matchId} is already decided`);
  if (m.round !== state.stage) throw new Error(`match ${matchId} is not in the current stage`);
  if (winner !== m.a && winner !== m.b) throw new Error(`${winner} is not in match ${matchId}`);
  settle(state, m, winner, how);
}

/**
 * Settle an AI battle nobody watches: the stronger fighter (by `strength`, a rating) is likelier
 * to win, never certain.
 */
export function simulateMatch(
  state: TournamentState,
  matchId: string,
  strength: (fighter: string) => number,
  rand: () => number,
): string {
  const m = findMatch(state, matchId);
  if (!m?.a || !m.b) throw new Error(`match ${matchId} cannot be simulated`);
  const sa = Math.max(1, strength(entrant(state, m.a)!.fighter));
  const sb = Math.max(1, strength(entrant(state, m.b)!.fighter));
  const winner = rand() < sa / (sa + sb) ? m.a : m.b;
  recordResult(state, matchId, winner, 'simulated');
  return winner;
}

/** Is every match of the current stage decided? */
export function stageComplete(state: TournamentState): boolean {
  return (state.rounds[state.stage] ?? []).every((m) => m.winner !== null);
}

/** Move on to the next stage once this one is complete. */
export function advance(state: TournamentState): boolean {
  if (!stageComplete(state) || state.champion) return false;
  state.stage++;
  return true;
}

/** How many fighters start a round (its matches times two). */
export function fightersInRound(state: TournamentState, round: number): number {
  return (state.rounds[round]?.length ?? 0) * 2;
}

/** The player's final placement, once they are out or the tournament is over. */
export function playerPlacement(state: TournamentState): string | null {
  if (state.champion === 'p') return 'Champion';
  for (const round of state.rounds) {
    for (const m of round) {
      if (m.winner && m.winner !== 'p' && (m.a === 'p' || m.b === 'p')) {
        const n = fightersInRound(state, m.round);
        return n <= 2 ? 'Runner-up' : `Out in the ${stageName(n)}`;
      }
    }
  }
  return null;
}
