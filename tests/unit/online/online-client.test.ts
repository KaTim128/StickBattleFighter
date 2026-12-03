import { describe, expect, it } from 'vitest';
import {
  OnlineClient,
  type OnlineDeps,
  onOutdatedClient,
  type SocketLike,
  socketUrl,
} from '../../../src/online/online-client';
import type { RoomView } from '../../../src/online/protocol';
import { OUTDATED_CLIENT, OUTDATED_CLIENT_CODE, PROTOCOL_VERSION } from '../../../src/online/version';

class FakeSocket implements SocketLike {
  sent: string[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onclose: ((e?: { code?: number; reason?: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(readonly url: string) {}
  send(d: string) {
    this.sent.push(d);
  }
  close() {
    this.onclose?.();
  }
}

function setup(baseUrl: string | null = 'https://srv.example') {
  const sockets: FakeSocket[] = [];
  const events = { rooms: [] as RoomView[], errors: [] as string[], closed: [] as string[] };
  const deps: OnlineDeps = {
    baseUrl: baseUrl ?? undefined,
    fetch: async () => ({ ok: true, json: async () => ({ code: 'ABCDE' }) }),
    socket: (url) => {
      const s = new FakeSocket(url);
      sockets.push(s);
      return s;
    },
  };
  const c = new OnlineClient(
    { room: (v) => events.rooms.push(v), error: (m) => events.errors.push(m), closed: (r) => events.closed.push(r) },
    deps,
  );
  return { c, sockets, events };
}
const view = (token: string): RoomView => ({
  code: 'ABCDE',
  phase: 'lobby',
  arena: 'colosseum',
  mode: 'duel',
  bots: 'none',
  difficulty: 'normal',
  members: [],
  you: 'p1',
  token,
});

describe('OnlineClient', () => {
  it('says so when no server is configured and opens no socket', async () => {
    const { c, sockets, events } = setup(null);
    expect(c.available).toBe(false);
    expect(await c.create('ANA')).toBeNull();
    expect(events.errors[0]).toMatch(/not set up/);
    expect(sockets).toHaveLength(0);
  });

  it('creates a room, connects over wss and greets with the name', async () => {
    const { c, sockets } = setup();
    expect(await c.create('ANA')).toBe('ABCDE');
    expect(sockets[0]!.url).toBe(`wss://srv.example/api/rooms/ABCDE/ws?v=${PROTOCOL_VERSION}`);
    sockets[0]!.onopen!();
    expect(JSON.parse(sockets[0]!.sent[0]!)).toEqual({ t: 'hello', name: 'ANA' });
  });

  it('keeps the seat secret in memory and presents it when reconnecting', async () => {
    const { c, sockets } = setup();
    await c.create('ANA');
    sockets[0]!.onopen!();
    sockets[0]!.onmessage!({ data: JSON.stringify({ t: 'room', room: view('a'.repeat(32)) }) });
    sockets[0]!.onclose!();
    c.join('ABCDE', 'ANA');
    sockets[1]!.onopen!();
    expect(JSON.parse(sockets[1]!.sent[0]!).token).toBe('a'.repeat(32));
  });

  it('a page that reloads into its fight presents its kept seat secret when it joins that room', () => {
    const { c, sockets } = setup();
    c.resume('ABCDE', 'b'.repeat(32));
    c.join('ABCDE', 'ANA');
    sockets[0]!.onopen!();
    expect(JSON.parse(sockets[0]!.sent[0]!).token).toBe('b'.repeat(32));
  });

  it('a room that refuses the connection (closed or wrong code) is reported as unreachable, not as a dropped connection', () => {
    const { c, sockets, events } = setup();
    c.join('ABCDE', 'ANA');
    sockets[0]!.onclose!(); // never opened
    expect(events.closed).toEqual(['unreachable']);
    c.join('ABCDE', 'ANA');
    sockets[1]!.onopen!();
    sockets[1]!.onclose!();
    expect(events.closed).toEqual(['unreachable', 'connection']);
  });

  it('joining again after a drop opens a fresh socket and lets go of the old one quietly; a seat secret is never sent to another room', async () => {
    const { c, sockets, events } = setup();
    await c.create('ANA');
    sockets[0]!.onopen!();
    sockets[0]!.onmessage!({ data: JSON.stringify({ t: 'room', room: view('a'.repeat(32)) }) });
    c.join('ABCDE', 'ANA'); // pressed Join while the old socket still looked open
    expect(events.closed).toEqual([]); // the old socket closing is not reported
    sockets[1]!.onopen!();
    expect(JSON.parse(sockets[1]!.sent[0]!).token).toBe('a'.repeat(32));
    c.join('FGHJK', 'ANA');
    sockets[2]!.onopen!();
    expect(JSON.parse(sockets[2]!.sent[0]!)).toEqual({ t: 'hello', name: 'ANA' });
  });

  it('ignores malformed frames and passes server errors on', async () => {
    const { c, sockets, events } = setup();
    await c.create('ANA');
    sockets[0]!.onopen!();
    sockets[0]!.onmessage!({ data: 'not json' });
    sockets[0]!.onmessage!({ data: JSON.stringify({ t: 'error', code: 'room-full', message: 'Room is full.' }) });
    expect(events.rooms).toHaveLength(0);
    expect(events.errors).toEqual(['Room is full.']);
  });

  it('disconnect lets go of the connection without leaving the room, and reconnect takes the same seat back with the secret', async () => {
    const { c, sockets, events } = setup();
    await c.create('ANA');
    sockets[0]!.onopen?.();
    sockets[0]!.onmessage?.({ data: JSON.stringify({ t: 'room', room: view('f'.repeat(32)) }) });
    c.disconnect();
    expect(sockets[0]!.sent.some((m) => m.includes('"leave"'))).toBe(false);
    expect(events.closed).toEqual([]); // a deliberate pause is not an error
    c.reconnect();
    sockets[1]!.onopen?.();
    expect(JSON.parse(sockets[1]!.sent[0]!)).toEqual({ t: 'hello', name: 'ANA', token: 'f'.repeat(32) });
    expect(sockets[1]!.url).toBe(`wss://srv.example/api/rooms/ABCDE/ws?v=${PROTOCOL_VERSION}`);
  });

  it('discard closes an old room: it says hello with the secret, then leaves; a room that is already gone is fine too', async () => {
    const { c, sockets } = setup();
    const done = c.discard('ABCDE', 'e'.repeat(32), 1000);
    const ws = sockets[0]!;
    ws.onopen?.();
    expect(JSON.parse(ws.sent[0]!)).toMatchObject({ t: 'hello', token: 'e'.repeat(32) });
    ws.onmessage?.({ data: JSON.stringify({ t: 'room', room: view('e'.repeat(32)) }) });
    await done;
    expect(ws.sent.map((m) => JSON.parse(m).t)).toEqual(['hello', 'leave']);
    const gone = setup();
    const p = gone.c.discard('ABCDE', 'e'.repeat(32), 1000);
    gone.sockets[0]!.onclose?.(); // refused: no such room
    await expect(p).resolves.toBeUndefined();
  });
});

describe('socket address (Safari-safe)', () => {
  it('always makes a clean wss:// address: trimmed, no double slashes, code encoded', () => {
    expect(socketUrl('https://srv.example/', 'ABCDE', true)).toBe(
      `wss://srv.example/api/rooms/ABCDE/ws?v=${PROTOCOL_VERSION}`,
    );
    expect(socketUrl('  https://srv.example//  ', ' ABCDE ', true)).toBe(
      `wss://srv.example/api/rooms/ABCDE/ws?v=${PROTOCOL_VERSION}`,
    );
    expect(socketUrl('https://srv.example/base/', 'A B', true)).toBe(
      `wss://srv.example/base/api/rooms/A%20B/ws?v=${PROTOCOL_VERSION}`,
    );
    expect(socketUrl('wss://srv.example', 'ABCDE', true)).toBe(
      `wss://srv.example/api/rooms/ABCDE/ws?v=${PROTOCOL_VERSION}`,
    );
  });

  it('a release build refuses ws:// and localhost; development allows them', () => {
    expect(() => socketUrl('http://srv.example', 'ABCDE', true)).toThrow(/wss/);
    expect(() => socketUrl('https://localhost:8798', 'ABCDE', true)).toThrow(/wss/);
    expect(() => socketUrl('https://127.0.0.1', 'ABCDE', true)).toThrow(/wss/);
    expect(socketUrl('http://localhost:8798', 'ABCDE', false)).toBe(
      `ws://localhost:8798/api/rooms/ABCDE/ws?v=${PROTOCOL_VERSION}`,
    );
    expect(() => socketUrl('', 'ABCDE', true)).toThrow(/empty/);
    expect(() => socketUrl('ftp://x', 'ABCDE', false)).toThrow(/wss/);
  });

  it('a constructor that throws (Safari SyntaxError) is reported with the reason, not left connecting', () => {
    const closed: [string, string | undefined][] = [];
    const c = new OnlineClient(
      { room: () => {}, error: () => {}, closed: (r, d) => closed.push([r, d]) },
      {
        baseUrl: 'https://srv.example',
        fetch: async () => ({ ok: true, json: async () => ({}) }),
        socket: () => {
          throw new SyntaxError('The string did not match the expected pattern.');
        },
      },
    );
    c.join('ABCDE', 'ANA');
    expect(c.state).toBe('closed');
    expect(closed[0]![0]).toBe('unreachable');
    expect(closed[0]![1]).toContain('The string did not match the expected pattern.');
  });

  it('a failed open reports the close code and the socket error to the screen', () => {
    const closed: (string | undefined)[] = [];
    const sockets: FakeSocket[] = [];
    const c = new OnlineClient(
      { room: () => {}, error: () => {}, closed: (_r, d) => closed.push(d) },
      {
        baseUrl: 'https://srv.example',
        fetch: async () => ({ ok: true, json: async () => ({}) }),
        socket: (url) => sockets[sockets.push(new FakeSocket(url)) - 1] as FakeSocket,
      },
    );
    c.join('ABCDE', 'ANA');
    sockets[0]!.close = () => {}; // a browser fires error, then close with its own code
    sockets[0]!.onerror!();
    sockets[0]!.onclose!({ code: 1006 });
    expect(closed[0]).toContain('socket error');
    expect(closed[0]).toContain('1006');
  });

  it('a failed room request says why', async () => {
    const errors: string[] = [];
    const c = new OnlineClient(
      { room: () => {}, error: (m) => errors.push(m), closed: () => {} },
      {
        baseUrl: 'https://srv.example',
        fetch: async () => {
          throw new TypeError('Load failed');
        },
        socket: (url) => new FakeSocket(url),
      },
    );
    await c.create('ANA');
    expect(errors[0]).toContain('TypeError: Load failed');
  });
});

describe('OnlineClient version gate', () => {
  it('an outdated close (4001) tells the page, shows the updating note and is not retried', async () => {
    const { c, sockets, events } = setup();
    let told = 0;
    onOutdatedClient(() => told++);
    await c.create('ANA');
    sockets[0]!.onclose?.({ code: OUTDATED_CLIENT_CODE, reason: OUTDATED_CLIENT });
    onOutdatedClient(null);
    expect(told).toBe(1);
    expect(events.errors.at(-1)).toBe('Updating to latest version...');
    expect(sockets).toHaveLength(1);
  });

  it('a 426 on room creation tells the page and fails with the updating note', async () => {
    let told = 0;
    onOutdatedClient(() => told++);
    const c = new OnlineClient(
      { room: () => {}, error: (m) => errors.push(m), closed: () => {} },
      {
        baseUrl: 'https://srv.example',
        fetch: async () => ({ ok: false, status: 426, json: async () => ({}) }),
        socket: () => new FakeSocket('x'),
      },
    );
    const errors: string[] = [];
    expect(await c.create('ANA')).toBeNull();
    onOutdatedClient(null);
    expect(told).toBe(1);
    expect(errors.at(-1)).toBe('Updating to latest version...');
  });
});
