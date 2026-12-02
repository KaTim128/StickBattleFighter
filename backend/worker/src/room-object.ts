import { BUILT_IN_LIBRARY } from '../../../src/characters/library';
import { playableFighters } from '../../../src/characters/roster';
import { parseClientMessage, type ClientMessage, type ErrorCode, type ServerMessage } from '../../../src/online/protocol';
import { Room } from '../../../src/online/room';

/**
 * One Durable Object per room, built for the Cloudflare FREE plan (owner, 02/12/2026; TD-188):
 *  - SQLite-backed storage (`new_sqlite_classes` in wrangler.toml), the only kind the free plan allows.
 *  - WebSocket Hibernation: sockets are accepted with `ctx.acceptWebSocket`, so the object is evicted from memory whenever no message is being handled and
 *    wakes on the next one. Nothing is held in memory between messages: the room is stored after every change and rebuilt on wake, and each socket's
 *    identity lives in its attachment. Idle rooms therefore burn no duration (GB-seconds).
 *  - One alarm, set to the room's next deadline, closes an empty or inactive room (60 s) and drops a player whose reconnect window ran out.
 * The lobby rules live in `src/online/room.ts` (pure and unit-tested); this class authenticates, rate-limits and fans the room view out.
 */
const FIGHTERS: ReadonlySet<string> = new Set(playableFighters(BUILT_IN_LIBRARY).map((c) => c.id));
const MAX_MESSAGES_PER_S = 20;
const ROOM_KEY = 'room';

/** Survives hibernation on the socket itself. */
interface Attachment {
  id: string | null;
  windowStart: number;
  count: number;
}

const nowS = (): number => Date.now() / 1000;
const token = (): string => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');

export class RoomObject {
  private room: Room | null = null;

  constructor(private readonly ctx: DurableObjectState) {
    // Wake-up: rebuild the room from storage before any message is handled.
    void ctx.blockConcurrencyWhile(async () => {
      const snap = await ctx.storage.get<ReturnType<Room['snapshot']>>(ROOM_KEY);
      if (snap) this.room = Room.restore(snap, FIGHTERS);
    });
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/init') {
      // Called once by the router with a fresh code: refuse if this code already has a room.
      if (this.room) return new Response('exists', { status: 409 });
      this.room = new Room(url.searchParams.get('code') ?? '', FIGHTERS, nowS());
      await this.save();
      return new Response('ok');
    }
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    if (!this.room) return new Response('No such room', { status: 404 });
    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];
    this.ctx.acceptWebSocket(server); // hibernatable: no event listeners, the class methods below receive the events
    this.setAttachment(server, { id: null, windowStart: nowS(), count: 0 });
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer): Promise<void> {
    const room = this.room;
    const att = this.attachment(ws);
    if (!room || !att) return;
    const t = nowS();
    if (t - att.windowStart > 1) {
      att.windowStart = t;
      att.count = 0;
    }
    att.count++;
    this.setAttachment(ws, att);
    if (att.count > MAX_MESSAGES_PER_S) return this.error(ws, 'rate-limited', 'Slow down.');
    const parsed = parseClientMessage(typeof data === 'string' ? data : '');
    if (!parsed.ok) return this.error(ws, parsed.code, parsed.message);
    room.touch(t);
    this.handle(ws, att, room, parsed.value, t);
    await this.save();
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    await this.dropped(ws);
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.dropped(ws);
  }

  /** Housekeeping at the room's next deadline: drop players whose reconnect window ran out, close an empty or inactive room. */
  async alarm(): Promise<void> {
    if (!this.room) return;
    const { expired } = this.room.tick(nowS());
    if (expired) {
      this.broadcastAll({ t: 'closed', reason: 'expired' });
      for (const ws of this.ctx.getWebSockets()) ws.close(1000, 'expired');
      this.room = null;
      await this.ctx.storage.deleteAll(); // nothing lingers once the room is gone
      return;
    }
    this.broadcast();
    await this.save();
  }

  private handle(ws: WebSocket, att: Attachment, room: Room, m: ClientMessage, t: number): void {
    if (m.t === 'hello') {
      if (att.id) return;
      const id = m.token && room.has(m.token) ? m.token : token();
      const r = room.join(id, m.name, t);
      if (!r.ok) return this.error(ws, r.code, r.message);
      att.id = id;
      this.setAttachment(ws, att);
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
      att.id = null;
      this.setAttachment(ws, att);
      ws.close(1000, 'left');
    }
    this.broadcast();
  }

  private async dropped(ws: WebSocket): Promise<void> {
    const att = this.attachment(ws);
    if (att?.id && this.room) {
      this.room.disconnect(att.id, nowS());
      this.broadcast();
      await this.save();
    }
  }

  /** Store the room and point the one alarm at its next deadline. */
  private async save(): Promise<void> {
    if (!this.room) return;
    await this.ctx.storage.put(ROOM_KEY, this.room.snapshot());
    await this.ctx.storage.setAlarm(Math.max(Date.now() + 1000, Math.ceil(this.room.nextDeadlineS() * 1000) + 50));
  }

  private attachment(ws: WebSocket): Attachment | null {
    return ws.deserializeAttachment() as Attachment | null;
  }

  private setAttachment(ws: WebSocket, a: Attachment): void {
    ws.serializeAttachment(a);
  }

  private error(ws: WebSocket, code: ErrorCode, message: string): void {
    ws.send(JSON.stringify({ t: 'error', code, message } satisfies ServerMessage));
  }

  private broadcastAll(m: ServerMessage): void {
    const text = JSON.stringify(m);
    for (const ws of this.ctx.getWebSockets()) ws.send(text);
  }

  /** One room frame per connected player (a joined player only: they alone get their own token). */
  private broadcast(): void {
    const room = this.room;
    if (!room) return;
    for (const ws of this.ctx.getWebSockets()) {
      const id = this.attachment(ws)?.id;
      if (id) ws.send(JSON.stringify({ t: 'room', room: room.view(id) } satisfies ServerMessage));
    }
  }
}
