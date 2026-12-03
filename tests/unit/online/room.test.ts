import { describe, expect, it } from 'vitest';
import {
  cleanName,
  isRoomCode,
  makeRoomCode,
  parseClientMessage,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
} from '../../../src/online/protocol';
import { RECONNECT_GRACE_S, ROOM_CONNECTED_IDLE_EXPIRY_S, ROOM_IDLE_EXPIRY_S, Room } from '../../../src/online/room';

const FIGHTERS = new Set(['inferno', 'vesper', 'rawa']);
const room = () => new Room('ABCDE', FIGHTERS, 0);
const lobby = () => {
  const r = room();
  r.join('a', 'Alice', 0);
  r.join('b', 'Bob', 0);
  return r;
};

describe('online protocol (owner, 02/12/2026)', () => {
  it('names are 1 to 10 letters or numbers, spaces collapsed', () => {
    expect(cleanName('Katim 12')).toBe('Katim 12');
    expect(cleanName('  a   b ')).toBe('a b');
    for (const bad of ['', '          ', 'toolongname1', '<script>', 'Åke', 42, null])
      expect(cleanName(bad)).toBeNull();
  });

  it('room codes use only unambiguous characters and are validated', () => {
    let i = 0;
    const code = makeRoomCode(() => {
      i += 0.137;
      return i % 1;
    });
    expect(code).toHaveLength(ROOM_CODE_LENGTH);
    expect(isRoomCode(code)).toBe(true);
    for (const c of ['0', 'O', '1', 'I', 'L']) expect(ROOM_CODE_ALPHABET).not.toContain(c);
    for (const bad of ['', 'ABCD', 'ABCDEF', 'AB0DE', 'abcde', 5]) expect(isRoomCode(bad)).toBe(false);
  });

  it('parses good messages and refuses everything else', () => {
    expect(parseClientMessage('{"t":"hello","name":"Katim"}')).toEqual({
      ok: true,
      value: { t: 'hello', name: 'Katim' },
    });
    expect(parseClientMessage('{"t":"pick","fighter":"vesper"}').ok).toBe(true);
    expect(parseClientMessage('{"t":"arena","arena":"house"}').ok).toBe(true);
    expect(parseClientMessage('{"t":"ready","ready":true}').ok).toBe(true);
    for (const bad of [
      'nope',
      '[]',
      '{"t":"hello","name":"<b>"}',
      '{"t":"pick","fighter":"../x"}',
      '{"t":"arena","arena":"training-yard"}',
      '{"t":"ready","ready":"yes"}',
      '{"t":"fly"}',
      'x'.repeat(600),
    ])
      expect(parseClientMessage(bad).ok, bad.slice(0, 30)).toBe(false);
  });
});

describe('Room (two seats, host, lobby)', () => {
  it('the first in is the host, a third is refused, a rejoin with the same id keeps the seat', () => {
    const r = lobby();
    expect(r.view('a').members.find((m) => m.id === 'p1')!.host).toBe(true);
    expect(r.join('c', 'Cy', 1)).toMatchObject({ ok: false, code: 'room-full' });
    expect(r.join('a', 'Alice', 2).ok).toBe(true);
    expect(r.size).toBe(2);
  });

  it('only allowed fighters can be picked; ready needs a fighter; any change clears both readies', () => {
    const r = lobby();
    expect(r.pick('a', 'sickle-wielder')).toMatchObject({ ok: false, code: 'bad-fighter' });
    expect(r.setReady('a', true)).toMatchObject({ ok: false, code: 'not-ready' });
    r.pick('a', 'inferno');
    r.pick('b', 'vesper');
    r.setReady('a', true);
    r.setReady('b', true);
    expect(r.view('a').members.every((m) => m.ready)).toBe(true);
    r.pick('b', 'rawa'); // a change: nobody is started into it
    expect(r.view('a').members.some((m) => m.ready)).toBe(false);
  });

  it('only the host picks the arena (online arenas only) and only the host starts, when both are ready and connected', () => {
    const r = lobby();
    expect(r.setArena('b', 'house')).toMatchObject({ ok: false, code: 'not-host' });
    expect(r.setArena('a', 'house').ok).toBe(true);
    expect(r.setArena('a', 'training-yard' as never)).toMatchObject({ ok: false, code: 'bad-arena' });
    r.pick('a', 'inferno');
    r.pick('b', 'vesper');
    r.setReady('a', true);
    expect(r.start('a')).toMatchObject({ ok: false, code: 'not-ready' });
    r.setReady('b', true);
    expect(r.start('b')).toMatchObject({ ok: false, code: 'not-host' });
    expect(r.start('a').ok).toBe(true);
    expect(r.phase).toBe('fight');
    expect(r.setup()).toEqual({
      arena: 'house',
      players: [
        { id: 'a', name: 'Alice', fighter: 'inferno' },
        { id: 'b', name: 'Bob', fighter: 'vesper' },
      ],
    });
    // Once the fight is on nothing in the lobby changes, and no one new can sit down.
    expect(r.pick('a', 'rawa')).toMatchObject({ ok: false, code: 'wrong-phase' });
    expect(r.join('c', 'Cy', 5)).toMatchObject({ ok: false, code: 'wrong-phase' });
  });

  // Changed 03/12/2026 (owner): the host no longer passes on. The host leaving closes the room, since the host cannot get back into it.
  it('a dropped friend keeps the seat for the grace window, then loses it; the host stays', () => {
    const r = lobby();
    r.disconnect('b', 10);
    expect(r.tick(10 + RECONNECT_GRACE_S - 1).dropped).toEqual([]);
    expect(r.view('a').members.find((m) => m.id === 'p2')!.connected).toBe(false);
    r.join('b', 'Bob', 20); // back in time
    expect(r.view('b').members.find((m) => m.id === 'p2')!.connected).toBe(true);
    r.disconnect('b', 30);
    const t = r.tick(30 + RECONNECT_GRACE_S + 1);
    expect(t.dropped).toEqual(['b']);
    expect(t.expired).toBe(false);
    expect(r.view('a').members.find((m) => m.id === r.view('a').you)!.host).toBe(true);
  });

  it('the host leaving, or dropping in the lobby, closes the room (owner, 03/12/2026); a friend leaving does not', () => {
    const r = lobby();
    expect(r.leave('b', 5)).toBe(false);
    expect(r.leave('a', 6)).toBe(true);
    const dropped = lobby();
    expect(dropped.disconnect('b', 5)).toBe(false);
    expect(dropped.disconnect('a', 6)).toBe(true);
  });

  it('in a fight the host keeps the reconnect window (the fight page rejoins after a reload); if it runs out the room closes as host-left', () => {
    const r = lobby();
    r.pick('a', 'inferno');
    r.pick('b', 'vesper');
    r.setReady('a', true);
    r.setReady('b', true);
    expect(r.start('a').ok).toBe(true);
    expect(r.disconnect('a', 10)).toBe(false);
    expect(r.tick(10 + RECONNECT_GRACE_S - 1).expired).toBe(false);
    const t = r.tick(10 + RECONNECT_GRACE_S + 1);
    expect(t).toMatchObject({ expired: true, hostLeft: true, droppedSeats: [0] });
  });

  // Changed 02/12/2026 (owner): rooms now close after 60 s of inactivity (was 10 minutes) to stay inside the Cloudflare free plan.
  // Changed 02/12/2026 (owner bug report): the 60 s limit now applies only once nobody is connected. It used to close a connected host's room while they
  // waited in the lobby (waiting sends no messages), so a friend who dropped and rejoined a minute later found no room and saw "Disconnected.".
  it('an empty room expires at once; a room nobody is connected to closes within 60 s', () => {
    const r = room();
    r.join('a', 'Alice', 0);
    r.disconnect('a', 0);
    expect(r.nextDeadlineS()).toBeLessThanOrEqual(ROOM_IDLE_EXPIRY_S);
    expect(r.tick(RECONNECT_GRACE_S - 1).expired).toBe(false);
    expect(r.tick(ROOM_IDLE_EXPIRY_S + 1).expired).toBe(true);
    expect(room().tick(1).expired).toBe(true);
  });

  it('a host waiting in the lobby keeps the room open past 60 s, so a friend who dropped can join again (up to the long idle limit)', () => {
    const r = room();
    r.join('a', 'Host', 0);
    r.join('b', 'Friend', 0);
    r.disconnect('b', 5); // the friend's phone drops
    expect(r.tick(5 + RECONNECT_GRACE_S + 1).dropped).toEqual(['b']);
    expect(r.tick(120).expired).toBe(false); // two minutes on, the host is still waiting
    expect(r.join('c', 'Friend', 120).ok).toBe(true); // the friend joins again
    expect(r.view('c').members).toHaveLength(2);
    r.touch(200); // any message restarts the clock
    expect(r.tick(200 + ROOM_CONNECTED_IDLE_EXPIRY_S - 1).expired).toBe(false);
    expect(r.tick(200 + ROOM_CONNECTED_IDLE_EXPIRY_S + 1).expired).toBe(true);
  });

  it('a player who dropped and never came back is removed and the room closes', () => {
    const r = room();
    r.join('a', 'Alice', 0);
    r.disconnect('a', 10);
    expect(r.tick(10 + RECONNECT_GRACE_S + 1).expired).toBe(true);
  });

  it('nextDeadlineS is the earliest of the idle limit and a reconnect window', () => {
    const r = room();
    r.join('a', 'Alice', 0);
    expect(r.nextDeadlineS()).toBe(ROOM_CONNECTED_IDLE_EXPIRY_S);
    r.disconnect('a', 10);
    expect(r.nextDeadlineS()).toBe(10 + RECONNECT_GRACE_S);
  });

  it('a snapshot rebuilds an identical room (a hibernating Durable Object wakes from it)', () => {
    const r = room();
    r.join('a', 'Alice', 0);
    r.join('b', 'Bob', 0);
    r.pick('a', 'inferno');
    r.setArena('a', 'office');
    const copy = Room.restore(JSON.parse(JSON.stringify(r.snapshot())), new Set(['inferno', 'shroud']));
    expect(copy.view('a')).toEqual(r.view('a'));
    expect(copy.view('b')).toEqual(r.view('b'));
    expect(copy.nextDeadlineS()).toBe(r.nextDeadlineS());
  });
});

describe('Room views never leak a player secret', () => {
  it("a view carries only the receiver's own token, never the other player's", () => {
    const r = new Room('ABCDE', new Set(['inferno']), 0);
    r.join('secret-a', 'Alice', 0);
    r.join('secret-b', 'Bob', 0);
    const forA = JSON.stringify(r.view('secret-a'));
    expect(forA).toContain('secret-a');
    expect(forA).not.toContain('secret-b');
  });
});

describe('Room seats', () => {
  it('seats are in joining order and map back to players', () => {
    const r = new Room('ABCDE', new Set(['inferno']), 0);
    r.join('a', 'Alice', 0);
    r.join('b', 'Bob', 0);
    expect([r.seatOf('a'), r.seatOf('b'), r.seatOf('zzz')]).toEqual([0, 1, null]);
    expect([r.idAt(0), r.idAt(1)]).toEqual(['a', 'b']);
  });
});
