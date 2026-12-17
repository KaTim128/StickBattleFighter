import { describe, expect, it } from 'vitest';
import { COLOSSEUM } from '../../../src/data/arenas/colosseum';
import { parseClientMessage } from '../../../src/online/protocol';
import { Room } from '../../../src/online/room';
import { crowdSeatStarts, layoutForSeat, remoteSeats, seatCount, teamOfSeat } from '../../../src/online/seats';

/** Online 4 vs 4 (owner, 17/12/2026): eight seats, four a side, the AI plays every seat nobody holds. */
const FIGHTERS = new Set([
  'inferno',
  'vesper',
  'rawa',
  'necro',
  'shroud',
  'voltar',
  'titan',
  'aerion',
  'magix',
  'kurojin',
]);
const room = () => {
  const r = new Room('ABCDE', FIGHTERS, 0);
  r.join('a', 'Alice', 0);
  r.setMode('a', '4v4');
  return r;
};

describe('4 vs 4 seats', () => {
  it('has eight seats, seats 0 to 3 against 4 to 7', () => {
    expect(seatCount('4v4')).toBe(8);
    expect([0, 3, 4, 7].map((s) => teamOfSeat(s, 8))).toEqual([0, 0, 1, 1]);
    expect(remoteSeats(0, 8)).toEqual([1, 2, 3, 4, 5, 6, 7]); // teammates, then foes
    expect(remoteSeats(5, 8)).toEqual([4, 6, 7, 0, 1, 2, 3]);
  });

  it('still orders a 2 vs 2 and a Duel as before', () => {
    expect(remoteSeats(1, 4)).toEqual([0, 2, 3]);
    expect(remoteSeats(2, 4)).toEqual([3, 0, 1]);
    expect(remoteSeats(1, 2)).toEqual([0]);
  });

  it('every phone stands every seat where the server does', () => {
    const server = crowdSeatStarts(COLOSSEUM);
    expect(new Set(server.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`)).size).toBe(8);
    for (let seat = 0; seat < 8; seat++) {
      const l = layoutForSeat(COLOSSEUM, seat, 8);
      const others = remoteSeats(seat, 8);
      expect(l.crowdStarts!.left[0]).toEqual(server[seat]);
      expect(l.crowdStarts!.left.slice(1)).toEqual(others.slice(0, 3).map((o) => server[o]));
      expect(l.crowdStarts!.right).toEqual(others.slice(3).map((o) => server[o]));
    }
  });
});

describe('4 vs 4 room', () => {
  it('is a mode a client can choose', () => {
    expect(parseClientMessage(JSON.stringify({ t: 'mode', mode: '4v4' })).ok).toBe(true);
  });

  it('starts with any number of players, four a side, and the AI fills the rest with different fighters', () => {
    const r = room();
    r.join('b', 'Bob', 0);
    r.join('c', 'Cy', 0);
    for (const [id, f] of [
      ['a', 'inferno'],
      ['b', 'vesper'],
      ['c', 'rawa'],
    ] as const) {
      r.pick(id, f);
      r.setReady(id, true);
    }
    expect(r.start('a').ok).toBe(true);
    const s = r.setup();
    expect(s.mode).toBe('4v4');
    expect(s.players).toHaveLength(8);
    expect(s.players.filter((p) => p.bot)).toHaveLength(5);
    const fighters = s.players.map((p) => p.fighter);
    expect(new Set(fighters).size).toBe(8);
    // Alice and Cy are on side 0 and Bob on side 1 (join order alternates sides): seats 0-3 and 4-7.
    expect(
      s.players
        .slice(0, 4)
        .filter((p) => !p.bot)
        .map((p) => p.name),
    ).toEqual(['Alice', 'Cy']);
    expect(
      s.players
        .slice(4)
        .filter((p) => !p.bot)
        .map((p) => p.name),
    ).toEqual(['Bob']);
  });

  it('a lone player can start against seven AI, and a side holds four at most', () => {
    const r = room();
    r.pick('a', 'inferno');
    r.setReady('a', true);
    expect(r.start('a').ok).toBe(true);
    expect(r.setup().players.filter((p) => p.bot)).toHaveLength(7);
    const full = room();
    for (const id of ['b', 'c', 'd', 'e']) {
      full.join(id, id.toUpperCase(), 0);
      expect(full.setTeam(id, 0).ok).toBe(id !== 'e' || false);
    }
  });

  it('holds up to eight players and refuses a ninth', () => {
    const r = room();
    for (const id of 'bcdefgh') expect(r.join(id, id.toUpperCase(), 0).ok).toBe(true);
    expect(r.join('i', 'I', 0).ok).toBe(false);
  });
});
