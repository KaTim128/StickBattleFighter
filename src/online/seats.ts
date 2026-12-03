import { type ArenaLayout, SQUAD_SPREAD_M } from '../data/arenas/arena-layout';

/**
 * Seats, teams and starting places of an online fight (Phase 2: online 2 vs 2). Pure, shared by the room, the server's fight and every phone, so they all agree.
 *
 * A fight has 2 seats (a Duel: seat 0 against seat 1) or 4 (2 vs 2: seats 0 and 1 are one team, seats 2 and 3 the other). Every phone plays ITS fighter as
 * "the player" of its own copy of the fight, so each phone sees the fight from its own side; `remoteSeats` says which other seats are which of the scene's
 * other fighters, and `layoutForSeat` puts everyone where the server put them.
 */
/**
 * `open` is the multiplayer Open Zone: two players, no match to win, free respawn and character change. `tag` is Tag Team (Phase 3): two players, each with a
 * team of three fighters, one in the arena at a time, swapped with the Tag button (the offline 3 vs 3 rules, src/modes/team).
 */
export type OnlineMode = 'duel' | '2v2' | 'open' | 'tag';
export type Seat = 0 | 1 | 2 | 3;

export const seatCount = (mode: OnlineMode): 2 | 4 => (mode === '2v2' ? 4 : 2);

/** 0 or 1: the side a seat fights on. In a Duel each seat is its own side. */
export const teamOfSeat = (seat: number, count: number): 0 | 1 => (count === 2 ? (seat as 0 | 1) : seat < 2 ? 0 : 1);

/**
 * The other seats, in the order the scene lists its other fighters: a Duel has the opponent; 2 vs 2 has your partner, then the two opponents (lower seat
 * first). The same order is used by the snapshot reader, the relayed controls and the scene's remote fighters.
 */
export function remoteSeats(seat: number, count: number): number[] {
  if (count === 2) return [1 - seat];
  const mate = seat ^ 1;
  const foes = teamOfSeat(seat, count) === 0 ? [2, 3] : [0, 1];
  return [mate, ...foes];
}

type Pos = { readonly x: number; readonly y: number };

/** Where each of the four seats starts, by seat: the layout's 2 vs 2 starts, or the usual two with a partner beside each. */
export function seatStarts(layout: ArenaLayout): readonly [Pos, Pos, Pos, Pos] {
  const s = layout.squadStarts;
  if (s) return [s.player, s.ally, s.foe, s.foe2];
  return [
    layout.playerStart,
    { x: layout.playerStart.x, y: layout.playerStart.y + SQUAD_SPREAD_M },
    layout.dummyStart,
    { x: layout.dummyStart.x, y: layout.dummyStart.y - SQUAD_SPREAD_M },
  ];
}

/**
 * The arena as seat `seat` of a fight with `count` seats plays it: no loose furniture (it would have to be synchronised), and the starts arranged so that
 * "the player" is this seat's own start and the others stand where the server put them. Seat 0 is the server's own view.
 */
export function layoutForSeat(layout: ArenaLayout, seat: number, count: number): ArenaLayout {
  const bare = { ...layout, props: [] };
  if (count === 2)
    return seat === 1 ? { ...bare, playerStart: layout.dummyStart, dummyStart: layout.playerStart } : bare;
  const at = seatStarts(layout);
  const [mate, foeA, foeB] = remoteSeats(seat, count) as [Seat, Seat, Seat];
  return {
    ...bare,
    playerStart: at[seat as Seat],
    dummyStart: at[foeA],
    squadStarts: { player: at[seat as Seat], ally: at[mate], foe: at[foeA], foe2: at[foeB] },
  };
}
