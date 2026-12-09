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

function finish(t: ReturnType<typeof createTournament>) {
  for (let guard = 0; guard < 8 && !t.champion; guard++) {
    for (const m of t.rounds[t.stage] ?? []) if (m.a && m.b && !m.winner) recordResult(t, m.id, m.a, 'played');
    advance(t);
  }
}

describe('recurring rivalries', () => {
  it('the next tournament opens with the same first-round pairs', () => {
    const t1 = createTournament(8, PLAYER, POOL, rand, { id: 't1', rank: () => null });
    finish(t1);
    const book = emptyBook();
    applyTournament(book, t1);
    const rivals = rivalriesFor(book, 8);
    expect(rivals).toHaveLength(4);
    // A different statistics picture would normally shuffle the draw; the pairs still repeat.
    const t2 = createTournament(8, PLAYER, POOL, () => 0.1, {
      id: 't2',
      rank: (f) => 'hgfedcba'.indexOf(f),
      rivalries: rivals,
    });
    expect(new Set(fighterPairs(t2))).toEqual(new Set(fighterPairs(t1)));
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
    expect(pairs).toContain('cd');
    expect(pairs).toContain('ab');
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
  it('ties share a rank, newcomers start at zero and sit last', () => {
    const book = emptyBook();
    book.fighters = {
      b: s({ wins: 1, top2: 1, matchW: 3 }),
      a: s({ wins: 1, top2: 1, matchW: 3 }),
      c: s({ matchL: 1 }),
    };
    const rows = ranking(book, ['a', 'b', 'c', 'new']);
    expect(rows.map((r) => [r.fighter, r.rank, r.tied])).toEqual([
      ['a', 1, true],
      ['b', 1, true],
      ['c', 3, false],
      ['new', 4, false],
    ]);
    expect(rows[3]!.stats.participations).toBe(0);
  });
});
