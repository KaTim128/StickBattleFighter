import { describe, expect, it } from 'vitest';
import {
  CHAT_HISTORY,
  CHAT_MAX_LENGTH,
  cleanChat,
  cleanName,
  isRoomCode,
  makeRoomCode,
  parseClientMessage,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
} from '../../../src/online/protocol';
import { RECONNECT_GRACE_S, ROOM_CONNECTED_IDLE_EXPIRY_S, ROOM_IDLE_EXPIRY_S, Room } from '../../../src/online/room';

const FIGHTERS = new Set(['inferno', 'vesper', 'rawa']);
// Every arena shown, so these room rules do not depend on the admin's published arena switches (TD-308 has its own tests).
const room = () => new Room('ABCDE', FIGHTERS, 0, () => true);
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

  it('only allowed fighters can be picked; ready needs a fighter; a change to the room clears readies, but choosing a fighter clears only your own', () => {
    const r = lobby();
    expect(r.pick('a', 'sickle-wielder')).toMatchObject({ ok: false, code: 'bad-fighter' });
    expect(r.setReady('a', true)).toMatchObject({ ok: false, code: 'not-ready' });
    r.pick('a', 'inferno');
    r.pick('b', 'vesper');
    r.setReady('a', true);
    r.setReady('b', true);
    expect(r.view('a').members.every((m) => m.ready)).toBe(true);
    r.pick('b', 'rawa'); // b changes fighter: b must ready again, a stays ready
    expect(r.view('a').members.map((m) => m.ready)).toEqual([true, false]);
    r.setReady('b', true);
    r.setArena('a', 'office'); // the host changing the room clears everyone
    expect(r.view('a').members.some((m) => m.ready)).toBe(false);
  });

  it('regression: player 1 is ready, then player 2 picks a fighter: player 1 stays ready', () => {
    const r = lobby();
    r.pick('a', 'inferno');
    expect(r.setReady('a', true).ok).toBe(true);
    r.pick('b', 'vesper');
    expect(r.view('a').members[0]!.ready).toBe(true);
    expect(r.view('a').members[1]!.ready).toBe(false);
    r.setReady('b', true);
    expect(r.start('a').ok).toBe(true);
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
      mode: 'duel',
      difficulty: 'normal',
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

  it('only the host explicitly leaving closes the room; a host who drops (switches app, reloads) keeps the room and the seat (owner, 03/12/2026)', () => {
    const r = lobby();
    expect(r.leave('b', 5)).toBe(false);
    expect(r.leave('a', 6)).toBe(true);
    const away = lobby();
    expect(away.disconnect('a', 5)).toBe(false);
    const t = away.tick(5 + RECONNECT_GRACE_S + 60);
    expect(t).toMatchObject({ expired: false, hostLeft: false, dropped: [] });
    expect(away.has('a')).toBe(true);
    expect(away.join('a', 'Alice', 500).ok).toBe(true); // back later to the same room
    expect(away.view('a').members.find((m) => m.host)?.connected).toBe(true);
  });

  it('a fight the host abandons is lost by their seat once, and the room carries on', () => {
    const r = lobby();
    r.pick('a', 'inferno');
    r.pick('b', 'vesper');
    r.setReady('a', true);
    r.setReady('b', true);
    expect(r.start('a').ok).toBe(true);
    expect(r.disconnect('a', 10)).toBe(false);
    expect(r.tick(10 + RECONNECT_GRACE_S - 1).droppedSeats).toEqual([]);
    expect(r.tick(10 + RECONNECT_GRACE_S + 1)).toMatchObject({ expired: false, droppedSeats: [0] });
    expect(r.tick(10 + RECONNECT_GRACE_S + 5).droppedSeats).toEqual([]); // reported once
  });

  it('after a fight the room is back in its lobby with the same players, nobody ready (replay, change fighter or mode)', () => {
    const r = lobby();
    r.pick('a', 'inferno');
    r.pick('b', 'vesper');
    r.setReady('a', true);
    r.setReady('b', true);
    r.start('a');
    r.finish();
    expect(r.phase).toBe('lobby');
    expect(r.view('a').members.map((m) => [m.fighter, m.ready])).toEqual([
      ['inferno', false],
      ['vesper', false],
    ]);
    expect(r.pick('b', 'inferno').ok).toBe(true); // may change fighter
    expect(r.setMode('a', '2v2').ok).toBe(true); // or the mode
    r.setMode('a', 'duel');
    r.setReady('a', true);
    r.setReady('b', true);
    expect(r.start('a').ok).toBe(true); // and play again
  });

  // Changed 02/12/2026 (owner): rooms now close after 60 s of inactivity (was 10 minutes) to stay inside the Cloudflare free plan.
  // Changed 02/12/2026 (owner bug report): the 60 s limit now applies only once nobody is connected. It used to close a connected host's room while they
  // waited in the lobby (waiting sends no messages), so a friend who dropped and rejoined a minute later found no room and saw "Disconnected.".
  it('an empty room expires at once; a room whose host is away stays for the long limit, not 60 s', () => {
    const r = room();
    r.join('a', 'Alice', 0);
    r.disconnect('a', 0);
    expect(r.tick(RECONNECT_GRACE_S + 1).expired).toBe(false);
    expect(r.tick(3600).expired).toBe(false);
    expect(r.nextDeadlineS()).toBe(ROOM_IDLE_EXPIRY_S);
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

  it('a guest who dropped and never came back is removed; the host and the room stay', () => {
    const r = lobby();
    r.disconnect('b', 10);
    expect(r.tick(10 + RECONNECT_GRACE_S + 1)).toMatchObject({ dropped: ['b'], expired: false });
    expect(r.size).toBe(1);
  });

  it('nextDeadlineS is the earliest of the idle limit and a reconnect window', () => {
    const r = room();
    r.join('a', 'Alice', 0);
    expect(r.nextDeadlineS()).toBe(ROOM_CONNECTED_IDLE_EXPIRY_S);
    r.join('b', 'Bob', 0);
    r.disconnect('b', 10);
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

describe('2 vs 2 rooms (owner, 03/12/2026)', () => {
  const four = () => {
    const r = room();
    expect(r.join('a', 'Ann', 0).ok).toBe(true);
    expect(r.setMode('a', '2v2').ok).toBe(true);
    for (const [id, n] of [
      ['b', 'Bob'],
      ['c', 'Cy'],
      ['d', 'Di'],
    ] as const)
      expect(r.join(id, n, 0).ok).toBe(true);
    return r;
  };
  const readyAll = (r: Room) => {
    for (const id of ['a', 'b', 'c', 'd']) r.pick(id, 'inferno'); // a pick clears everyone's ready, so all pick first
    for (const id of ['a', 'b', 'c', 'd']) r.setReady(id, true);
  };

  it('only the host picks the mode; a duel room holds two, a 2 vs 2 room four', () => {
    const r = lobby();
    expect(r.setMode('b', '2v2')).toMatchObject({ ok: false, code: 'not-host' });
    expect(r.join('c', 'Cy', 0)).toMatchObject({ ok: false, code: 'room-full' });
    expect(r.setMode('a', '2v2').ok).toBe(true);
    expect(r.join('c', 'Cy', 0).ok).toBe(true);
    expect(r.join('d', 'Di', 0).ok).toBe(true);
    expect(r.join('e', 'Ed', 0)).toMatchObject({ ok: false, code: 'room-full' });
    expect(r.setMode('a', 'duel')).toMatchObject({ ok: false, code: 'room-full' });
  });

  it('joiners are balanced onto two teams and may swap while a team has room', () => {
    const r = four();
    expect(r.view('a').members.map((m) => m.team)).toEqual([0, 1, 0, 1]);
    expect(r.setTeam('b', 0).ok).toBe(true); // sides may be uneven while players move: start checks them
    expect(r.view('a').members.map((m) => m.team)).toEqual([0, 0, 0, 1]);
    expect(r.setTeam('a', 0).ok).toBe(true); // already there
  });

  it('start needs four ready players, two a side; seats put team 0 first', () => {
    const r = four();
    r.setTeam('a', 1);
    expect(r.view('a').members.map((m) => m.team)).toEqual([1, 1, 0, 1]);
    readyAll(r);
    expect(r.start('a')).toMatchObject({ ok: false, code: 'not-ready' });
    r.setTeam('b', 0);
    readyAll(r);
    expect(r.start('b')).toMatchObject({ ok: false, code: 'not-host' });
    expect(r.start('a').ok).toBe(true);
    // b and c are team 0, a and d team 1
    expect([r.seatOf('b'), r.seatOf('c'), r.seatOf('a'), r.seatOf('d')]).toEqual([0, 1, 2, 3]);
    expect([0, 1, 2, 3].map((s) => r.idAt(s as 0 | 1 | 2 | 3))).toEqual(['b', 'c', 'a', 'd']);
    expect(r.setup().players.map((p) => p.id)).toEqual(['b', 'c', 'a', 'd']);
    expect(r.view('a').you).toBe('p3'); // the label is the fight seat once started
  });

  it('a Duel still needs exactly two ready players', () => {
    const r = lobby();
    r.pick('a', 'inferno');
    r.setReady('a', true);
    expect(r.start('a').ok).toBe(false);
  });

  it('a dropped player of a running 2 vs 2 keeps their seat number, and the room survives a restore', () => {
    const r = four();
    r.setTeam('a', 1);
    r.setTeam('b', 0);
    readyAll(r);
    r.start('a');
    const back = Room.restore(r.snapshot(), FIGHTERS);
    expect(back.mode).toBe('2v2');
    expect([back.seatOf('b'), back.seatOf('d')]).toEqual([0, 3]);
    back.disconnect('d', 10);
    expect(back.tick(10 + RECONNECT_GRACE_S + 1).droppedSeats).toEqual([3]);
  });

  it('mode and team messages are validated', () => {
    expect(parseClientMessage('{"t":"mode","mode":"2v2"}')).toMatchObject({ ok: true });
    expect(parseClientMessage('{"t":"mode","mode":"tag"}').ok).toBe(true);
    expect(parseClientMessage('{"t":"mode","mode":"3v3"}').ok).toBe(false);
    expect(parseClientMessage('{"t":"team","team":1}')).toMatchObject({ ok: true });
    expect(parseClientMessage('{"t":"team","team":2}').ok).toBe(false);
  });

  it('the Open Zone: two players, a fighter may change in the middle of it, and nothing else may', () => {
    const r = lobby();
    expect(r.setMode('a', 'open').ok).toBe(true);
    expect(r.swapInFight('a', 'vesper')).toMatchObject({ ok: false, code: 'wrong-phase' }); // not started yet
    r.pick('a', 'inferno');
    r.pick('b', 'vesper');
    r.setReady('a', true);
    r.setReady('b', true);
    expect(r.start('a').ok).toBe(true);
    expect(r.swapInFight('a', 'rawa').ok).toBe(true);
    expect(r.view('a').members[0]!.fighter).toBe('rawa');
    expect(r.swapInFight('a', 'nobody')).toMatchObject({ ok: false, code: 'bad-fighter' });
    const duel = lobby();
    duel.pick('a', 'inferno');
    duel.pick('b', 'vesper');
    duel.setReady('a', true);
    duel.setReady('b', true);
    duel.start('a');
    expect(duel.swapInFight('a', 'rawa').ok).toBe(false); // only in the Open Zone
    expect(parseClientMessage('{"t":"stop"}').ok).toBe(true);
    expect(parseClientMessage('{"t":"swap","fighter":"inferno"}').ok).toBe(true);
    expect(parseClientMessage('{"t":"swap","fighter":"../x"}').ok).toBe(false);
  });

  it('chat (owner, 03/12/2026): messages reach the room, mine is decided per reader, history is bounded, and a flood is slowed', () => {
    const r = lobby();
    const n = r.say('a', 'hello there', 1);
    expect(n).toEqual({ ok: true, value: 1 });
    r.say('b', 'hi!', 2);
    expect(r.chatLog('a')).toEqual([
      { n: 1, name: 'Alice', text: 'hello there', mine: true },
      { n: 2, name: 'Bob', text: 'hi!', mine: false },
    ]);
    expect(r.chatLine(2, 'b')).toEqual({ n: 2, name: 'Bob', text: 'hi!', mine: true });
    expect(JSON.stringify(r.chatLog('b'))).not.toContain('"id"'); // the secret id never leaves the room
    expect(r.say('zzz', 'x', 3)).toMatchObject({ ok: false, code: 'no-such-room' });
    // At most 5 in 10 seconds each; later it is fine again.
    for (let i = 0; i < 4; i++) expect(r.say('a', `m${i}`, 4).ok).toBe(true);
    expect(r.say('a', 'too fast', 5)).toMatchObject({ ok: false, code: 'rate-limited' });
    expect(r.say('a', 'later', 20).ok).toBe(true);
    for (let i = 0; i < CHAT_HISTORY + 10; i++) r.say('b', `x${i}`, 100 + i * 11);
    expect(r.chatLog('a')).toHaveLength(CHAT_HISTORY);
    const back = Room.restore(JSON.parse(JSON.stringify(r.snapshot())), FIGHTERS);
    expect(back.chatLog('a')).toEqual(r.chatLog('a'));
    // the room keeps its chat through a fight and back to the lobby
    expect(back.chatLog('b').length).toBeGreaterThan(0);
  });

  it('chat text is cleaned and bounded; empty messages are refused', () => {
    expect(cleanChat('  hi \n\t there  ')).toBe('hi there');
    expect(cleanChat('a\u0000b\u0007c')).toBe('a b c');
    expect(cleanChat('x'.repeat(500))).toHaveLength(CHAT_MAX_LENGTH);
    expect(cleanChat('   ')).toBeNull();
    expect(cleanChat(42)).toBeNull();
    expect(parseClientMessage('{"t":"chat","text":"gg"}')).toEqual({ ok: true, value: { t: 'chat', text: 'gg' } });
    expect(parseClientMessage('{"t":"chat","text":"  "}')).toMatchObject({ ok: false, code: 'bad-chat' });
    expect(parseClientMessage('{"t":"chat"}').ok).toBe(false);
  });
});

describe('Tag Team rooms (Phase 3, owner 03/12/2026)', () => {
  const crew = ['inferno', 'vesper', 'rawa'];
  const tag = () => {
    const r = lobby();
    expect(r.setMode('a', 'tag').ok).toBe(true);
    return r;
  };

  it('the host can pick Tag Team; it is a two-player mode', () => {
    const r = tag();
    expect(r.mode).toBe('tag');
    expect(r.setMode('b', 'duel').ok).toBe(false);
    expect(room().join('x', 'X', 0).ok).toBe(true);
  });

  it('a team is three different available fighters, only in Tag Team, and the first one is the lead', () => {
    const r = tag();
    expect(r.setCrew('a', ['inferno', 'inferno', 'rawa']).ok).toBe(false);
    expect(r.setCrew('a', ['inferno', 'vesper']).ok).toBe(false);
    expect(r.setCrew('a', ['inferno', 'vesper', 'nobody']).ok).toBe(false);
    expect(r.setCrew('a', crew).ok).toBe(true);
    const mine = r.view('a').members.find((m) => m.id === r.view('a').you)!;
    expect(mine.crew).toEqual(crew);
    expect(mine.fighter).toBe('inferno');
    const duel = lobby();
    expect(duel.setCrew('a', crew).ok).toBe(false);
    expect(r.pick('a', 'rawa').ok).toBe(false); // a single pick makes no team
  });

  it('ready and start need a team of three from both players, and the setup carries both teams in seat order', () => {
    const r = tag();
    expect(r.setReady('a', true).ok).toBe(false);
    expect(r.setCrew('a', crew).ok).toBe(true);
    expect(r.setCrew('b', ['rawa', 'inferno', 'vesper']).ok).toBe(true);
    expect(r.setReady('a', true).ok).toBe(true);
    expect(r.setReady('b', true).ok).toBe(true);
    expect(r.start('a').ok).toBe(true);
    const s = r.setup();
    expect(s.mode).toBe('tag');
    expect(s.players.map((p) => p.crew)).toEqual([crew, ['rawa', 'inferno', 'vesper']]);
  });

  it('changing your own team unreadies only you, and a restored room keeps the teams', () => {
    const r = tag();
    r.setCrew('a', crew);
    r.setCrew('b', crew);
    r.setReady('a', true);
    r.setReady('b', true);
    r.setCrew('b', ['rawa', 'vesper', 'inferno']);
    expect(r.view('a').members.map((m) => m.ready)).toEqual([true, false]);
    const back = Room.restore(JSON.parse(JSON.stringify(r.snapshot())), FIGHTERS);
    expect(back.view('a').members.map((m) => m.crew)).toEqual([crew, ['rawa', 'vesper', 'inferno']]);
  });

  it('the team message is validated: exactly three different well-formed ids', () => {
    const ok = parseClientMessage(JSON.stringify({ t: 'crew', fighters: crew }));
    expect(ok.ok).toBe(true);
    for (const fighters of [[], ['a', 'b'], ['a', 'a', 'b'], ['a', 'b', 'C!'], 'abc', ['a', 'b', 'c', 'd']])
      expect(parseClientMessage(JSON.stringify({ t: 'crew', fighters })).ok).toBe(false);
    expect(
      parseClientMessage('{"t":"input","frame":{"seq":1,"mx":0,"my":0,"melee":false,"sprint":false,"press":["tag"]}}')
        .ok,
    ).toBe(true);
  });
});

/** 2 vs 2 with AI bots (owner, 03/12/2026): one player a side with bot partners, or two players against two bots; the host picks how smart the bots are. */
describe('2 vs 2 with bots', () => {
  const ready = (r: Room, ids: string[]) => {
    for (const id of ids) expect(r.pick(id, 'inferno').ok).toBe(true); // a pick clears everyone's ready
    for (const id of ids) expect(r.setReady(id, true).ok).toBe(true);
  };

  it('only the host sets the bots; the protocol refuses unknown settings', () => {
    const r = lobby();
    expect(r.setMode('a', '2v2').ok).toBe(true);
    expect(r.setBots('b', 'foes', 'easy')).toMatchObject({ ok: false, code: 'not-host' });
    expect(r.setBots('a', 'foes', 'easy').ok).toBe(true);
    expect(r.bots).toBe('foes');
    expect(r.difficulty).toBe('easy');
    expect(parseClientMessage('{"t":"bots","fill":"partners","difficulty":"expert"}').ok).toBe(true);
    for (const bad of [
      '{"t":"bots","fill":"all","difficulty":"easy"}',
      '{"t":"bots","fill":"foes","difficulty":"god"}',
    ])
      expect(parseClientMessage(bad).ok).toBe(false);
  });

  it('a game with bots holds two players, and bots cannot be added to a fuller room', () => {
    const r = lobby();
    r.setMode('a', '2v2');
    expect(r.setBots('a', 'partners', 'normal').ok).toBe(true);
    expect(r.join('c', 'Cy', 0)).toMatchObject({ ok: false, code: 'room-full' });
    const full = room();
    full.join('a', 'A', 0);
    full.setMode('a', '2v2');
    for (const [id, n] of [
      ['b', 'B'],
      ['c', 'C'],
    ] as const)
      full.join(id, n, 0);
    expect(full.setBots('a', 'foes', 'normal')).toMatchObject({ ok: false, code: 'room-full' });
    expect(full.setMode('a', 'duel')).toMatchObject({ ok: false });
  });

  it('two players against two bots: both players stand together, the bots take seats 3 and 4', () => {
    const r = lobby();
    r.setMode('a', '2v2');
    r.setBots('a', 'foes', 'hard');
    expect(r.setTeam('b', 1).ok).toBe(true); // they always stand together
    expect(r.view('a').members.map((m) => m.team)).toEqual([0, 0]);
    ready(r, ['a', 'b']);
    expect(r.start('a').ok).toBe(true);
    const s = r.setup();
    expect(s.difficulty).toBe('hard');
    expect(s.players.map((p) => p.bot === true)).toEqual([false, false, true, true]);
    expect(s.players[2]!.fighter).not.toBe('');
    expect(r.seatOf('a')).toBe(0);
    expect(r.seatOf('b')).toBe(1);
  });

  it('one player a side, each with a bot partner: seats are player, bot, player, bot', () => {
    const r = lobby();
    r.setMode('a', '2v2');
    r.setBots('a', 'partners', 'easy');
    expect(r.view('a').members.map((m) => m.team)).toEqual([0, 1]);
    ready(r, ['a', 'b']);
    expect(r.start('a').ok).toBe(true);
    expect(r.setup().players.map((p) => p.bot === true)).toEqual([false, true, false, true]);
    expect(r.seatOf('a')).toBe(0);
    expect(r.seatOf('b')).toBe(2);
    expect(r.view('b').you).toBe('p3');
  });

  it('partners need one player on each side', () => {
    const r = lobby();
    r.setMode('a', '2v2');
    r.setBots('a', 'partners', 'easy');
    r.setTeam('b', 0);
    ready(r, ['a', 'b']);
    expect(r.start('a')).toMatchObject({ ok: false, code: 'not-ready' });
  });

  it('the room survives a restore with its bots and its bot seats', () => {
    const r = lobby();
    r.setMode('a', '2v2');
    r.setBots('a', 'partners', 'expert');
    ready(r, ['a', 'b']);
    r.start('a');
    const back = Room.restore(JSON.parse(JSON.stringify(r.snapshot())), FIGHTERS);
    expect(back.bots).toBe('partners');
    expect(back.difficulty).toBe('expert');
    expect(back.setup().players.map((p) => p.bot === true)).toEqual([false, true, false, true]);
  });

  it('a normal four-player 2 vs 2 is unchanged', () => {
    const r = room();
    for (const [id, n] of [
      ['a', 'A'],
      ['b', 'B'],
      ['c', 'C'],
      ['d', 'D'],
    ] as const) {
      r.join(id, n, 0);
      if (id === 'a') r.setMode('a', '2v2');
    }
    for (const [id, team] of [
      ['a', 0],
      ['b', 1],
      ['c', 0],
      ['d', 1],
    ] as const)
      r.setTeam(id, team);
    ready(r, ['a', 'b', 'c', 'd']);
    expect(r.start('a').ok).toBe(true);
    expect(r.setup().players.some((p) => p.bot)).toBe(false);
  });
});

/** Joining a bot game and moving seats (owner, 03/12/2026). Views name seats p1 to p4 by join order. */
describe('2 vs 2 seating', () => {
  const teams = (r: Room) => r.view('a').members.map((m) => m.team);

  it('a player joining two against the bots lands beside the host, not on the bots side', () => {
    const r = room();
    r.join('a', 'Alice', 0);
    r.setMode('a', '2v2');
    r.setBots('a', 'foes', 'easy');
    r.join('b', 'Bob', 0);
    expect(teams(r)).toEqual([0, 0]);
  });

  it('the host swaps two players in a four-player game: their sides and places are exchanged', () => {
    const r = room();
    r.join('a', 'A', 0);
    r.setMode('a', '2v2');
    for (const id of ['b', 'c', 'd']) r.join(id, id.toUpperCase(), 0);
    expect(teams(r)).toEqual([0, 1, 0, 1]);
    expect(r.swapSeats('b', 'p1', 'p2')).toMatchObject({ ok: false, code: 'not-host' });
    expect(r.swapSeats('a', 'p1', 'p2').ok).toBe(true);
    const v = r.view('a');
    expect(v.members.map((m) => m.name)).toEqual(['B', 'A', 'C', 'D']);
    expect(v.members.map((m) => m.team)).toEqual([0, 1, 0, 1]); // B now holds the first seat, the host the second (their sides swapped)
    expect(v.you).toBe('p2'); // the host moved with their place
    expect(r.swapSeats('a', 'p1', 'p9')).toMatchObject({ ok: false });
    expect(r.swapSeats('a', 'p2', 'p2')).toMatchObject({ ok: false });
  });

  it('the host moves a player to an open seat, never onto a full side; bot games cannot move seats', () => {
    const r = room();
    r.join('a', 'A', 0);
    r.setMode('a', '2v2');
    for (const id of ['b', 'c']) r.join(id, id.toUpperCase(), 0);
    expect(teams(r)).toEqual([0, 1, 0]);
    expect(r.moveSeat('a', 'p3', 1).ok).toBe(true); // side B had one player
    expect(teams(r)).toEqual([0, 1, 1]);
    expect(r.moveSeat('a', 'p1', 1)).toMatchObject({ ok: false, code: 'room-full' });
    expect(parseClientMessage('{"t":"swapseats","a":"p1","b":"p2"}').ok).toBe(true);
    expect(parseClientMessage('{"t":"moveseat","id":"p1","team":1}').ok).toBe(true);
    expect(parseClientMessage('{"t":"moveseat","id":"p1","team":2}').ok).toBe(false);
    const bots = room();
    bots.join('a', 'A', 0);
    bots.setMode('a', '2v2');
    bots.setBots('a', 'foes', 'easy');
    bots.join('b', 'B', 0);
    expect(bots.swapSeats('a', 'p1', 'p2')).toMatchObject({ ok: false });
  });
});
