import { describe, expect, it } from 'vitest';
import {
  advance,
  createTournament,
  MEETING_LIMIT,
  recordResult,
  separateRepeats,
  type TournamentState,
} from '../../../src/modes/tournament/tournament';
import {
  applyTournament,
  emptyBook,
  meetingCount,
  rankScore,
  rivalriesFor,
  type StatsBook,
} from '../../../src/modes/tournament/tournament-stats';

/** Opponent variety (owner, 14/12/2026): the same two fighters meet in at most two tournaments while the draw has another way. */
const POOL = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm', 'n', 'o', 'p'].map((f) => ({
  fighter: f,
  name: f.toUpperCase(),
}));

function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

function finish(t: TournamentState, rand: () => number = () => 0): void {
  for (let guard = 0; guard < 8 && !t.champion; guard++) {
    for (const m of t.rounds[t.stage] ?? [])
      if (m.a && m.b && !m.winner) recordResult(t, m.id, rand() < 0.5 ? m.a : m.b, 'played');
    advance(t);
  }
}

const firstRoundPairs = (t: TournamentState): [string, string][] =>
  t.rounds[0]!.flatMap((m) => {
    if (!m.a || !m.b) return [];
    const f = (id: string) => t.entrants.find((e) => e.id === id)!.fighter;
    return [[f(m.a), f(m.b)] as [string, string]];
  });

/** Can these fighters be paired off so that no pair is blocked? (Small backtracking search.) */
function cleanPairingExists(fighters: readonly string[], blocked: (a: string, b: string) => boolean): boolean {
  if (fighters.length === 0) return true;
  const [first, ...rest] = fighters;
  return rest.some(
    (other, i) => !blocked(first!, other) && cleanPairingExists([...rest.slice(0, i), ...rest.slice(i + 1)], blocked),
  );
}

function run(size: number, count: number, seed: number, pool = POOL) {
  const book: StatsBook = emptyBook();
  const rand = lcg(seed);
  const violations: string[] = [];
  const mine = pool[0]!;
  for (let n = 0; n < count; n++) {
    const t = createTournament(size, { fighter: mine.fighter, name: 'You' }, pool, rand, {
      id: `t${n}`,
      rank: (f) => rankScore(book.fighters[f]),
      rivalries: rivalriesFor(book, size),
      meetings: (a, b) => meetingCount(book, a, b),
    });
    // A repeat only counts when some other pairing of the same fighters had no repeat at all (otherwise no draw could avoid it).
    const pairs = firstRoundPairs(t);
    const blocked = (x: string, y: string): boolean => x !== y && meetingCount(book, x, y) >= MEETING_LIMIT;
    if (pairs.some(([x, y]) => blocked(x, y)) && cleanPairingExists(pairs.flat(), blocked))
      violations.push(`t${n}: ${pairs.filter(([x, y]) => blocked(x, y)).join(' / ')}`);
    finish(t, rand);
    applyTournament(book, t);
  }
  return { book, violations };
}

describe('opponent variety across tournaments', () => {
  it('counts a pair once per tournament, win or lose, and not a fighter against itself', () => {
    const book = emptyBook();
    const t = createTournament(4, { fighter: 'a', name: 'You' }, POOL.slice(0, 4), lcg(1), { id: 'x' });
    finish(t);
    applyTournament(book, t);
    for (const v of Object.values(book.meetings ?? {})) expect(v).toBe(1);
    expect(meetingCount(book, 'a', 'a')).toBe(0);
    expect(Object.keys(book.meetings ?? {}).length).toBeGreaterThan(0);
  });

  it.each([4, 8, 16])('across 25 consecutive tournaments of %i, no first-round pair meets a third time', (size) => {
    for (const seed of [1, 7, 99]) {
      const { violations } = run(size, 25, seed);
      expect(violations, `seed ${seed}`).toEqual([]);
    }
  });

  it('swaps entrants across matches, keeps seeds 1-4 in place and leaves byes alone', () => {
    const entrants = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((f, i) => ({
      id: f,
      fighter: f,
      name: f,
      isPlayer: false,
      seed: i + 1,
    }));
    const slots: [string | null, string | null][] = [
      ['a', 'h'],
      ['b', 'g'],
      ['c', 'f'],
      ['d', 'e'],
    ];
    const blocked = (x: string, y: string) => ((x === 'a' && y === 'h') || (x === 'h' && y === 'a') ? 2 : 0);
    separateRepeats(slots, entrants, blocked);
    expect(slots[0]![0]).toBe('a'); // a top seed keeps its corner
    expect(slots[0]![1]).not.toBe('h');
    expect(slots.flat().sort()).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']);
  });

  it('still builds a valid tournament when every pairing is used up (a tiny roster)', () => {
    const tiny = POOL.slice(0, 4);
    const t = createTournament(4, { fighter: 'a', name: 'You' }, tiny, lcg(3), { meetings: () => 5 });
    expect(t.rounds[0]).toHaveLength(2);
    expect(new Set(t.rounds[0]!.flatMap((m) => [m.a, m.b])).size).toBe(4);
    finish(t);
    expect(t.champion).not.toBeNull();
  });

  it('draws as before when no history is given', () => {
    const a = createTournament(8, { fighter: 'a', name: 'You' }, POOL.slice(0, 8), lcg(5));
    const b = createTournament(8, { fighter: 'a', name: 'You' }, POOL.slice(0, 8), lcg(5), { meetings: () => 0 });
    expect(firstRoundPairs(b)).toEqual(firstRoundPairs(a));
  });
});

describe('the administrator reset', () => {
  it('is the only thing that clears who has met whom', async () => {
    const mem = new Map<string, string>();
    const fake = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
    };
    const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', { value: fake, configurable: true });
    try {
      const stats = await import('../../../src/modes/tournament/tournament-stats');
      const t = createTournament(4, { fighter: 'a', name: 'You' }, POOL.slice(0, 4), lcg(2), { id: 'keep' });
      finish(t);
      expect(stats.recordTournamentStats(t)).toBe(true);
      expect(Object.keys(stats.loadStats().meetings ?? {}).length).toBeGreaterThan(0);
      stats.resetTournamentStats();
      expect(stats.loadStats().meetings).toBeUndefined();
      expect(stats.loadStats().played).toBe(0);
    } finally {
      if (original) Object.defineProperty(globalThis, 'localStorage', original);
      else Reflect.deleteProperty(globalThis, 'localStorage');
    }
  });
});
