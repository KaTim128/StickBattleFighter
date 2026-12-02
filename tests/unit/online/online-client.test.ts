import { describe, expect, it } from 'vitest';
import { OnlineClient, type OnlineDeps, type SocketLike } from '../../../src/online/online-client';
import type { RoomView } from '../../../src/online/protocol';

class FakeSocket implements SocketLike {
  sent: string[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onclose: (() => void) | null = null;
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
    expect(sockets[0]!.url).toBe('wss://srv.example/api/rooms/ABCDE/ws');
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

  it('ignores malformed frames and passes server errors on', async () => {
    const { c, sockets, events } = setup();
    await c.create('ANA');
    sockets[0]!.onopen!();
    sockets[0]!.onmessage!({ data: 'not json' });
    sockets[0]!.onmessage!({ data: JSON.stringify({ t: 'error', code: 'room-full', message: 'Room is full.' }) });
    expect(events.rooms).toHaveLength(0);
    expect(events.errors).toEqual(['Room is full.']);
  });
});
