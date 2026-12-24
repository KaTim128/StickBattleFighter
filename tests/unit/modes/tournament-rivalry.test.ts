import { describe, expect, it } from 'vitest';
import {
  advance,
  bracketSeeds,
  createTournament,
  type Entrant,
  placeFirstRound,
  recordResult,
} from '../../../src/modes/tournament/tournament';
import {
  applyTournament,
  emptyBook,
  type FighterStats,
  ranking,
  rivalriesFor,
} from '../../../src/modes/tournament/tournament-stats';

const POOL = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((f) => ({ fighter: f, name: f.toUpperCase() }));
const PLAYER = { fighter: 'a', name: 'You' };
const rand = () => 0.5;
const fighterPairs = (t: ReturnType<typeof createTournament>) =>
  t.rounds[0]!.map((m) =>
    [m.a, m.b]
      .map((id) => t.entrants.find((e) => e.id === id)?.fighter)
      .sort()
      .join(''),
  );

/** The first-round match each of seeds 1, 2, 3, 4 sits in (top left, top right, bottom right, bottom left). */
function cornerMatches(t: ReturnType<typeof createTournament>): number[] {
  return [1, 2, 3, 4].map((seed) => {
    const id = t.entrants.find((e) => e.seed === seed)!.id;
    return t.rounds[0]!.findIndex((m) => m.a === id || m.b === id);
  });
}

const CORNERS: Record<number, number[]> = { 4: [0, 1, 1, 0], 8: [0, 2, 3, 1], 16: [0, 4, 7, 3] };

function finish(t: ReturnType<typeof createTournament>) {
  for (let guard = 0; guard < 8 && !t.champion; guard++) {
    for (const m of t.rounds[t.stage] ?? []) if (m.a && m.b && !m.winner) recordResult(t, m.id, m.a, 'played');
    advance(t);
  }
}

describe('recurring rivalries', () => {
  it('the next tournament repeats the pairs it can without moving seeds 1-4 from their corners', () => {
    const t1 = createTournament(8, PLAYER, POOL, rand, { id: 't1', rank: () => null });
    finish(t1);
    const book = emptyBook();
    applyTournament(book, t1);
    const rivals = rivalriesFor(book, 8);
    expect(rivals).toHaveLength(4);
    const t2 = createTournament(8, PLAYER, POOL, () => 0.1, {
      id: 't2',
      rank: (f) => 'hgfedcba'.indexOf(f),
      rivalries: rivals,
    });
    expect(cornerMatches(t2)).toEqual(CORNERS[8]);
  });

  it('seeds 1-4 hold the same four corners in every draw, rivalries or not', () => {
    for (const size of [4, 8, 16]) {
      const pool = Array.from({ length: 16 }, (_, i) => ({ fighter: `f${i}`, name: `F${i}` }));
      const player = { fighter: 'f0', name: 'You' };
      for (const r of [0.1, 0.5, 0.9]) {
        const rivalries: [string, string][] = [
          ['f5', 'f9'],
          ['f1', 'f12'],
          ['f3', 'f14'],
          ['f2', 'f4'],
        ];
        const t = createTournament(size, player, pool, () => r, {
          rank: (f) => (Number(f.slice(1)) * 7) % 16,
          rivalries,
        });
        expect(cornerMatches(t)).toEqual(CORNERS[size]);
      }
    }
  });

  it('a rivalry whose fighter is not in the field is ignored and the rest is seeded normally', () => {
    const small = POOL.slice(0, 4);
    const t = createTournament(4, { fighter: 'a', name: 'You' }, small, rand, {
      rank: (f) => 'abcd'.indexOf(f),
      rivalries: [
        ['a', 'z'],
        ['c', 'd'],
      ],
    });
    const pairs = fighterPairs(t);
    // All four are top seeds, who never leave their corners (owner, 09/12/2026): the standard draw stands.
    expect(pairs).toEqual(['ad', 'bc']);
  });

  it('keeps the standard layout when there are no rivalries', () => {
    const seeded: Entrant[] = Array.from({ length: 8 }, (_, i) => ({
      id: `e${i}`,
      fighter: `f${i}`,
      name: `${i}`,
      isPlayer: false,
      seed: i + 1,
    }));
    const slots = placeFirstRound(seeded, bracketSeeds(8), []);
    const std = bracketSeeds(8);
    for (const [i, s] of slots.entries()) expect(s).toEqual([`e${std[2 * i]! - 1}`, `e${std[2 * i + 1]! - 1}`]);
  });

  it('byes stay with the top seeds when a rivalry is placed', () => {
    const t = createTournament(6, PLAYER, POOL, rand, {
      rank: (f) => 'abcdefgh'.indexOf(f),
      rivalries: [
        ['e', 'f'],
        ['c', 'd'],
      ],
    });
    const byes = t.rounds[0]!.filter((m) => m.how === 'bye').map(
      (m) => t.entrants.find((e) => e.id === m.winner)!.seed,
    );
    expect(byes.sort()).toEqual([1, 2]);
  });
});

describe('ranking', () => {
  const s = (over: Partial<FighterStats>): FighterStats => ({
    participations: 1,
    wins: 0,
    top2: 0,
    top4: 0,
    top8: 0,
    matchW: 0,
    matchL: 0,
    ...over,
  });
  it('no two share a rank: equal scores are split by matches won, then tournaments played, then name', () => {
    const book = emptyBook();
    book.fighters = {
      b: s({ participations: 5, wins: 1, top2: 1, matchW: 4, matchL: 2 }),
      a: s({ participations: 5, wins: 1, top2: 1, matchW: 3, matchL: 1 }),
      d: s({ participations: 3, matchW: 2, matchL: 2 }),
      e: s({ participations: 2, matchW: 2, matchL: 2 }),
      g: s({ participations: 2, matchW: 2, matchL: 2 }),
    };
    const rows = ranking(book, ['a', 'b', 'd', 'e', 'g', 'new', 'newer']);
    expect(rows.map((r) => r.fighter)).toEqual(['b', 'a', 'e', 'g', 'd', 'new', 'newer']);
    expect(rows.map((r) => r.rank)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(rows.at(-1)!.stats.participations).toBe(0);
  });
});
