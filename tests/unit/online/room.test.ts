import { describe, expect, it } from 'vitest';
import { cleanName, isRoomCode, makeRoomCode, parseClientMessage, ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from '../../../src/online/protocol';
import { LOBBY_IDLE_EXPIRY_S, RECONNECT_GRACE_S, Room } from '../../../src/online/room';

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
    for (const bad of ['', '          ', 'toolongname1', '<script>', 'Åke', 42, null]) expect(cleanName(bad)).toBeNull();
  });

  it('room codes use only unambiguous characters and are validated', () => {
    let i = 0;
    const code = makeRoomCode(() => ((i += 0.137) % 1));
    expect(code).toHaveLength(ROOM_CODE_LENGTH);
    expect(isRoomCode(code)).toBe(true);
    for (const c of ['0', 'O', '1', 'I', 'L']) expect(ROOM_CODE_ALPHABET).not.toContain(c);
    for (const bad of ['', 'ABCD', 'ABCDEF', 'AB0DE', 'abcde', 5]) expect(isRoomCode(bad)).toBe(false);
  });

  it('parses good messages and refuses everything else', () => {
    expect(parseClientMessage('{"t":"hello","name":"Katim"}')).toEqual({ ok: true, value: { t: 'hello', name: 'Katim' } });
    expect(parseClientMessage('{"t":"pick","fighter":"vesper"}').ok).toBe(true);
    expect(parseClientMessage('{"t":"arena","arena":"house"}').ok).toBe(true);
    expect(parseClientMessage('{"t":"ready","ready":true}').ok).toBe(true);
    for (const bad of ['nope', '[]', '{"t":"hello","name":"<b>"}', '{"t":"pick","fighter":"../x"}', '{"t":"arena","arena":"training-yard"}', '{"t":"ready","ready":"yes"}', '{"t":"fly"}', 'x'.repeat(600)])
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
    expect(r.setup()).toEqual({ arena: 'house', players: [{ id: 'a', name: 'Alice', fighter: 'inferno' }, { id: 'b', name: 'Bob', fighter: 'vesper' }] });
    // Once the fight is on nothing in the lobby changes, and no one new can sit down.
    expect(r.pick('a', 'rawa')).toMatchObject({ ok: false, code: 'wrong-phase' });
    expect(r.join('c', 'Cy', 5)).toMatchObject({ ok: false, code: 'wrong-phase' });
  });

  it('a dropped player keeps the seat for the grace window, then loses it; the host passes on', () => {
    const r = lobby();
    r.disconnect('a', 10);
    expect(r.tick(10 + RECONNECT_GRACE_S - 1).dropped).toEqual([]);
    expect(r.view('b').members.find((m) => m.id === 'p1')!.connected).toBe(false);
    r.join('a', 'Alice', 20); // back in time
    expect(r.view('a').members.find((m) => m.id === 'p1')!.connected).toBe(true);
    r.disconnect('a', 30);
    expect(r.tick(30 + RECONNECT_GRACE_S + 1).dropped).toEqual(['a']);
    expect(r.view('b').members.find((m) => m.id === r.view('b').you)!.host).toBe(true);
  });

  it('an empty or long-abandoned lobby expires', () => {
    const r = room();
    r.join('a', 'Alice', 0);
    expect(r.tick(100).expired).toBe(false);
    r.disconnect('a', 100);
    expect(r.tick(100 + LOBBY_IDLE_EXPIRY_S + RECONNECT_GRACE_S + 5).expired).toBe(true);
    const e = room();
    expect(e.tick(1).expired).toBe(true);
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
