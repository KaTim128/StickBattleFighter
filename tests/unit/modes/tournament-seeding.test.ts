import { describe, expect, it } from 'vitest';
import {
  advance,
  bracketSeeds,
  createTournament,
  nextInDrawOrder,
  recordResult,
  stillIn,
} from '../../../src/modes/tournament/tournament';
import {
  applyTournament,
  emptyBook,
  leaderboard,
  rankScore,
  tournamentDelta,
} from '../../../src/modes/tournament/tournament-stats';

const POOL = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm', 'n', 'o', 'p'].map((f) => ({
  fighter: f,
  name: f.toUpperCase(),
}));
const PLAYER = { fighter: 'a', name: 'You' };
const seeded = (n: number) => {
  let s = n;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
};

describe('bracket seeding', () => {
  it('uses the standard layout', () => {
    expect(bracketSeeds(4)).toEqual([1, 4, 2, 3]);
    expect(bracketSeeds(8)).toEqual([1, 8, 4, 5, 2, 7, 3, 6]);
    expect(bracketSeeds(16).slice(0, 4)).toEqual([1, 16, 8, 9]);
    // Clockwise from the top left: 1 top left, 2 top right, 3 bottom right, 4 bottom left.
    const sixteen = bracketSeeds(16);
    expect(sixteen).toEqual([1, 16, 8, 9, 5, 12, 4, 13, 2, 15, 7, 10, 6, 11, 3, 14]);
    const matchOf = (seed: number) => Math.floor(sixteen.indexOf(seed) / 2);
    expect([matchOf(1), matchOf(2), matchOf(3), matchOf(4)]).toEqual([0, 4, 7, 3]);
  });

  it.each([4, 8, 16])('ranked fighters take their seeds and 1 and 2 only meet in the final (%i)', (size) => {
    const rank = (f: string) => ('abcdefghijklmnop'.indexOf(f) % 16) + 1;
    const t = createTournament(size, PLAYER, POOL, seeded(size), { rank });
    const bySeed = [...t.entrants].sort((x, y) => x.seed! - y.seed!);
    expect(bySeed.map((e) => e.seed)).toEqual(bySeed.map((_, i) => i + 1));
    // best-ranked (lowest key) fighters hold the top seeds
    for (let i = 1; i < bySeed.length; i++)
      expect(rank(bySeed[i - 1]!.fighter)).toBeLessThanOrEqual(rank(bySeed[i]!.fighter));
    // seed 1 and 2 are in opposite halves
    const half = (seed: number) => {
      const e = t.entrants.find((x) => x.seed === seed)!;
      const m = t.rounds[0]!.find((mm) => mm.a === e.id || mm.b === e.id)!;
      return m.slot < t.rounds[0]!.length / 2 ? 'L' : 'R';
    };
    expect(half(1)).not.toBe(half(2));
    if (size >= 4) expect(half(1)).toBe(half(4));
    expect(half(2)).toBe(half(3));
  });

  it('fighters with no history are seeded after ranked ones, in random order', () => {
    const rank = (f: string) => (f === 'b' ? 1 : null);
    const t = createTournament(8, PLAYER, POOL, seeded(5), { rank });
    expect(t.entrants.find((e) => e.fighter === 'b')!.seed).toBe(1);
    const a = createTournament(8, PLAYER, POOL, seeded(1)).entrants.map((e) => e.id + e.seed);
    const b = createTournament(8, PLAYER, POOL, seeded(2)).entrants.map((e) => e.id + e.seed);
    expect(a).not.toEqual(b);
  });

  it('small fields give the top seeds the byes', () => {
    const t = createTournament(6, PLAYER, POOL, seeded(3));
    const byes = t.rounds[0]!.filter((m) => m.how === 'bye');
    expect(byes).toHaveLength(2);
    for (const m of byes) expect(t.entrants.find((e) => e.id === m.winner)!.seed).toBeLessThanOrEqual(2);
  });
});

function finish(size: number) {
  const t = createTournament(size, PLAYER, POOL, seeded(size + 7));
  for (const round of t.rounds) {
    t.stage = round[0]!.round;
    for (const m of round) if (!m.winner) recordResult(t, m.id, m.a!, 'played');
  }
  return t;
}

describe('tournament statistics', () => {
  it('counts participation, stages and matches for a full bracket', () => {
    const t = finish(8);
    const d = tournamentDelta(t);
    const champ = t.entrants.find((e) => e.id === t.champion)!;
    const s = d.get(champ.fighter)!;
    expect(s.wins).toBe(1);
    expect(s.top2).toBe(1);
    expect(s.top4).toBe(1);
    expect(s.top8).toBe(1);
    expect(s.matchW).toBe(3);
    expect(stillIn(t).size).toBe(1);
    let total = 0;
    for (const v of d.values()) total += v.matchW;
    expect(total).toBe(7);
  });

  it('counts a tournament once and ignores unfinished ones', () => {
    const t = finish(4);
    const book = emptyBook();
    expect(applyTournament(book, t)).toBe(true);
    expect(applyTournament(book, t)).toBe(false);
    expect(book.played).toBe(1);
    const open = createTournament(4, PLAYER, POOL, seeded(2));
    expect(applyTournament(book, open)).toBe(false);
    expect(book.played).toBe(1);
  });

  it('ranks by wins, then finals, semi-finals, quarter-finals, matches', () => {
    const base = { participations: 3, wins: 0, top2: 0, top4: 0, top8: 0, matchW: 0, matchL: 0 };
    const book = emptyBook();
    book.fighters = {
      w: { ...base, wins: 1 },
      f: { ...base, top2: 2 },
      s: { ...base, top4: 2, matchW: 9 },
      q: { ...base, top8: 3, matchW: 20 },
      n: { ...base, participations: 0 },
    };
    expect(leaderboard(book).map((r) => r.fighter)).toEqual(['w', 'f', 's', 'q']);
    expect(rankScore(book.fighters.n)).toBeNull();
  });
});

describe('auto-play order (owner, 09/12/2026)', () => {
  it('follows the draw: top left down the left side, then top right down the right side, the player included', () => {
    for (const size of [4, 8, 16]) {
      const pool = Array.from({ length: 16 }, (_, i) => ({ fighter: `f${i}`, name: `F${i}` }));
      const t = createTournament(size, { fighter: 'f0', name: 'You' }, pool, () => 0.3, {});
      const order: string[] = [];
      for (let m = nextInDrawOrder(t); m && t.stage === 0; m = nextInDrawOrder(t)) {
        order.push(m.id);
        recordResult(t, m.id, m.a!, 'played');
      }
      expect(order).toEqual(Array.from({ length: size / 2 }, (_, i) => `r0m${i}`));
      expect(nextInDrawOrder(t)).toBeNull(); // the stage is done; the next one opens when it advances
      advance(t);
      expect(nextInDrawOrder(t)?.id.startsWith('r1')).toBe(true);
    }
  });

  it('does not hold the player match back or move it first', () => {
    const pool = Array.from({ length: 8 }, (_, i) => ({ fighter: `g${i}`, name: `G${i}` }));
    const t = createTournament(8, { fighter: 'g0', name: 'You' }, pool, () => 0.3, {});
    const playerSlot = t.rounds[0]!.findIndex((m) => m.a === 'p' || m.b === 'p');
    for (let i = 0; i < playerSlot; i++) {
      const m = nextInDrawOrder(t)!;
      expect(m.id).toBe(`r0m${i}`);
      recordResult(t, m.id, m.a!, 'played');
    }
    expect(nextInDrawOrder(t)!.id).toBe(`r0m${playerSlot}`);
  });
});
