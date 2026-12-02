import { BUILT_IN_LIBRARY } from '../../../src/characters/library';
import { playableFighters } from '../../../src/characters/roster';
import { parseClientMessage, type ClientMessage, type ErrorCode, type ServerMessage } from '../../../src/online/protocol';
import { Room } from '../../../src/online/room';

/**
 * One Durable Object per room: it owns the room's state and its two sockets. The lobby rules live in `src/online/room.ts` (pure and unit-tested); this
 * class only authenticates (the secret token is the player's identity), rate-limits, and fans the room view out to both players.
 */
const FIGHTERS: ReadonlySet<string> = new Set(playableFighters(BUILT_IN_LIBRARY).map((c) => c.id));
const MAX_MESSAGES_PER_S = 20;

interface Attached {
  id: string | null;
  windowStart: number;
  count: number;
}

const nowS = (): number => Date.now() / 1000;
const token = (): string => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');

export class RoomObject {
  private room: Room | null = null;
  private readonly sockets = new Map<WebSocket, Attached>();

  constructor(private readonly state: DurableObjectState) {}

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/init') {
      // Called once by the router with a fresh code: refuse if this code already has a room.
      if (this.room) return new Response('exists', { status: 409 });
      this.room = new Room(url.searchParams.get('code') ?? '', FIGHTERS, nowS());
      void this.state.storage.setAlarm(Date.now() + 15_000);
      return new Response('ok');
    }
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    if (!this.room) return new Response('No such room', { status: 404 });
    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];
    server.accept();
    this.sockets.set(server, { id: null, windowStart: nowS(), count: 0 });
    server.addEventListener('message', (e) => this.onMessage(server, typeof e.data === 'string' ? e.data : ''));
    server.addEventListener('close', () => this.onClose(server));
    server.addEventListener('error', () => this.onClose(server));
    return new Response(null, { status: 101, webSocket: client });
  }

  /** Housekeeping every 15 s while the room lives: drop players whose reconnect window ran out, expire an abandoned room. */
  async alarm(): Promise<void> {
    if (!this.room) return;
    const { expired } = this.room.tick(nowS());
    if (expired) {
      this.send(null, { t: 'closed', reason: 'expired' });
      for (const ws of this.sockets.keys()) ws.close(1000, 'expired');
      this.sockets.clear();
      this.room = null;
      return;
    }
    this.broadcast();
    await this.state.storage.setAlarm(Date.now() + 15_000);
  }

  private onMessage(ws: WebSocket, text: string): void {
    const room = this.room;
    const att = this.sockets.get(ws);
    if (!room || !att) return;
    const t = nowS();
    if (t - att.windowStart > 1) {
      att.windowStart = t;
      att.count = 0;
    }
    if (++att.count > MAX_MESSAGES_PER_S) return this.error(ws, 'rate-limited', 'Slow down.');
    const parsed = parseClientMessage(text);
    if (!parsed.ok) return this.error(ws, parsed.code, parsed.message);
    this.handle(ws, att, room, parsed.value, t);
  }

  private handle(ws: WebSocket, att: Attached, room: Room, m: ClientMessage, t: number): void {
    if (m.t === 'hello') {
      if (att.id) return;
      const id = m.token && room.has(m.token) ? m.token : token();
      const r = room.join(id, m.name, t);
      if (!r.ok) return this.error(ws, r.code, r.message);
      att.id = id;
      return this.broadcast();
    }
    if (!att.id) return this.error(ws, 'bad-message', 'Say hello first.');
    const id = att.id;
    const r =
      m.t === 'pick'
        ? room.pick(id, m.fighter)
        : m.t === 'arena'
          ? room.setArena(id, m.arena)
          : m.t === 'ready'
            ? room.setReady(id, m.ready)
            : m.t === 'start'
              ? room.start(id)
              : (room.leave(id, t), { ok: true as const, value: undefined });
    if (!r.ok) return this.error(ws, r.code, r.message);
    if (m.t === 'leave') {
      this.sockets.delete(ws);
      ws.close(1000, 'left');
    }
    this.broadcast();
  }

  private onClose(ws: WebSocket): void {
    const att = this.sockets.get(ws);
    this.sockets.delete(ws);
    if (att?.id && this.room) {
      this.room.disconnect(att.id, nowS());
      this.broadcast();
    }
  }

  private error(ws: WebSocket, code: ErrorCode, message: string): void {
    ws.send(JSON.stringify({ t: 'error', code, message } satisfies ServerMessage));
  }

  private send(id: string | null, m: ServerMessage): void {
    for (const [ws, att] of this.sockets) if (id === null || att.id === id) ws.send(JSON.stringify(m));
  }

  private broadcast(): void {
    if (!this.room) return;
    for (const [ws, att] of this.sockets) if (att.id) ws.send(JSON.stringify({ t: 'room', room: this.room.view(att.id) } satisfies ServerMessage));
  }
}
