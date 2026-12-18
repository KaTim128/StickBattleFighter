import { FightSim } from 'game-sim';
import { BUILT_IN_LIBRARY } from '../../../src/characters/library';
import { playableFighters } from '../../../src/characters/roster';
import {
  type ClientMessage,
  type ErrorCode,
  parseClientMessage,
  type ServerMessage,
} from '../../../src/online/protocol';
import { Room } from '../../../src/online/room';
import { remoteSeats, seatCount } from '../../../src/online/seats';
import type { FightSnapshot } from '../../../src/online/snapshot';
import { SERVER_TICK_S } from '../../../src/online/tick';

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
/** Input frames come at about 20 a second plus button presses; they get their own, higher allowance. */
const MAX_INPUTS_PER_S = 60;
const ROOM_KEY = 'room';

/** Survives hibernation on the socket itself. */
interface Attachment {
  id: string | null;
  windowStart: number;
  count: number;
}

const nowS = (): number => Date.now() / 1000;
const token = (): string =>
  [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');

export class RoomObject {
  private room: Room | null = null;
  /** The running fight (memory only: a fight does not survive the object being replaced, it ends instead). */
  private sim: FightSim | null = null;
  private loop: ReturnType<typeof setInterval> | null = null;
  private lastTickMs = 0;

  constructor(private readonly ctx: DurableObjectState) {
    // Wake-up: rebuild the room from storage before any message is handled.
    void ctx.blockConcurrencyWhile(async () => {
      const snap = await ctx.storage.get<ReturnType<Room['snapshot']>>(ROOM_KEY);
      if (snap) {
        this.room = Room.restore(snap, FIGHTERS);
        // A fight cannot be resumed after the object was replaced (an update): it ends, and the players are sent back to the lobby view.
        if (this.room.phase === 'fight') this.room.finish();
      }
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
    const parsed = parseClientMessage(typeof data === 'string' ? data : '');
    if (!parsed.ok) {
      this.error(ws, parsed.code, parsed.message);
      return;
    }
    const isInput = parsed.value.t === 'input';
    if (att.count > (isInput ? MAX_INPUTS_PER_S : MAX_MESSAGES_PER_S))
      return isInput ? undefined : this.error(ws, 'rate-limited', 'Slow down.');
    room.touch(t);
    if (isInput) {
      // The hot path during a fight: no storage write, no broadcast.
      if (parsed.value.t === 'input' && att.id && this.sim) {
        const seat = room.seatOf(att.id);
        if (seat !== null) this.sim.input(seat, parsed.value.frame);
      }
      return;
    }
    this.handle(ws, att, room, parsed.value, t);
    if (this.hostLeft) {
      this.hostLeft = false;
      await this.closeRoom('host-left');
      return;
    }
    if (room.phase === 'fight' && !this.sim && !this.starting) await this.beginFight(room);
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
    const fighting = this.room.phase === 'fight';
    const { expired, hostLeft, droppedSeats } = this.room.tick(nowS());
    if (fighting && droppedSeats.length > 0 && this.sim) {
      // A player who never came back is out: a Duel is forfeited to the other seat; a 2 vs 2 goes on without them.
      for (const seat of droppedSeats) this.forfeit(this.room, seat);
    }
    if (expired) {
      await this.closeRoom(hostLeft ? 'host-left' : 'expired');
      return;
    }
    this.broadcast();
    await this.save();
  }

  /** Close the room for everyone: they are told why, their sockets are closed, and nothing is kept (a later join finds no room). */
  private async closeRoom(reason: 'expired' | 'host-left'): Promise<void> {
    this.endFight();
    this.broadcastAll({ t: 'closed', reason });
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.close(1000, reason);
      } catch {
        // Already closed (the leaving host's own socket): nothing to do.
      }
    }
    this.room = null;
    await this.ctx.storage.deleteAll(); // nothing lingers once the room is gone
  }

  /**
   * A player left a running fight for good. A Duel is forfeited to the other seat. In a 2 vs 2 their fighter is knocked out and the others play on; the
   * fight ends by itself once a whole side is down (and a team that was already all gone loses by forfeit at once).
   */
  private forfeit(room: Room, leaverSeat: number): void {
    if (!this.sim || room.phase !== 'fight') return;
    if (room.mode === '2v2' || room.mode === '4v4') {
      this.sim.eliminate(leaverSeat);
      return;
    }
    this.broadcastAll({ t: 'result', winner: leaverSeat === 0 ? 'p2' : 'p1', by: 'forfeit' });
    room.finish();
    this.endFight();
    this.broadcast();
  }

  /** Set when the host leaves during a message: the room is closed once the message is handled. */
  private hostLeft = false;

  private starting = false;

  /** The host pressed start: build the real fight, tell both players, and run it at the server tick rate. */
  private async beginFight(room: Room): Promise<void> {
    this.starting = true;
    try {
      const setup = room.setup();
      if (setup.players.length !== seatCount(setup.mode)) return;
      this.sim = await FightSim.create({
        arena: setup.arena,
        mode: setup.mode,
        difficulty: setup.difficulty,
        ...(setup.boss ? { boss: true } : {}),
        holdForPlayers: true,
        seats: setup.players.map((p) => ({
          fighter: p.fighter,
          ...(p.crew ? { crew: p.crew } : {}),
          ...(p.equipped ? { equipped: p.equipped } : {}),
          ...(p.bot ? { bot: true } : {}),
        })),
      });
      this.broadcastAll(this.startMessage(room));
      this.lastTickMs = Date.now();
      this.loop = setInterval(() => this.runTick(), Math.round(SERVER_TICK_S * 1000));
    } finally {
      this.starting = false;
    }
  }

  private startMessage(room: Room): ServerMessage {
    const setup = room.setup();
    return {
      t: 'start',
      arena: setup.arena,
      mode: setup.mode,
      difficulty: setup.difficulty,
      ...(setup.boss ? { boss: true as const } : {}),
      seats: setup.players.map((p) => ({
        fighter: p.fighter,
        name: p.name,
        ...(p.crew ? { crew: p.crew } : {}),
        ...(p.equipped ? { equipped: p.equipped } : {}),
        ...(p.bot ? { bot: true as const } : {}),
      })),
    };
  }

  private sendStart(ws: WebSocket, room: Room): void {
    ws.send(JSON.stringify(this.startMessage(room)));
  }

  /** One server tick: advance the real fight by the time that passed and send each player ONE snapshot frame. */
  private runTick(): void {
    const sim = this.sim;
    const room = this.room;
    if (!sim || !room) {
      this.endFight();
      return;
    }
    const now = Date.now();
    const snaps = sim.advance((now - this.lastTickMs) / 1000);
    this.lastTickMs = now;
    const last = snaps[snaps.length - 1];
    if (last) this.sendSnapshot(room, sim, last); // a late tick sends only the newest state, never a burst
    const r = sim.result;
    if (r) {
      this.broadcastAll({ t: 'result', winner: r.winner, by: r.by });
      room.finish(); // back to the lobby with the same players: they replay, change fighters or pick another mode
      room.touch(now / 1000);
      this.endFight();
      this.broadcast();
      void this.save();
    }
  }

  private endFight(): void {
    if (this.loop !== null) clearInterval(this.loop);
    this.loop = null;
    this.sim?.dispose();
    this.sim = null;
  }

  private handle(ws: WebSocket, att: Attachment, room: Room, m: ClientMessage, t: number): void {
    if (m.t === 'hello') {
      if (att.id) return;
      const id = m.token && room.has(m.token) ? m.token : token();
      const r = room.join(id, m.name, t);
      if (!r.ok) {
        this.error(ws, r.code, r.message);
        return;
      }
      att.id = id;
      this.setAttachment(ws, att);
      this.broadcast();
      ws.send(JSON.stringify({ t: 'chatlog', lines: room.chatLog(id) } satisfies ServerMessage));
      // A player who reloaded into a running fight is told how it is set up again.
      if (this.sim && room.phase === 'fight') this.sendStart(ws, room);
      return;
    }
    if (!att.id) {
      this.error(ws, 'bad-message', 'Say hello first.');
      return;
    }
    if (m.t === 'input') return;
    const id = att.id;
    if (m.t === 'chat') {
      const said = room.say(id, m.text, t);
      if (!said.ok) {
        this.error(ws, said.code, said.message);
        return;
      }
      for (const w of this.ctx.getWebSockets()) {
        const to = this.attachment(w)?.id;
        const line = to ? room.chatLine(said.value, to) : null;
        if (line) w.send(JSON.stringify({ t: 'chat', line } satisfies ServerMessage));
      }
      return;
    }
    if (m.t === 'swap' || m.t === 'stop') {
      this.fightControl(ws, room, id, m, t);
      return;
    }
    const leave = () => {
      const seat = room.seatOf(id);
      if (seat !== null) this.forfeit(room, seat);
      // The host leaving closes the room for everyone (owner, 03/12/2026: the host cannot come back to it).
      if (room.leave(id, t)) this.hostLeft = true;
      return { ok: true as const, value: undefined };
    };
    const r =
      m.t === 'pick'
        ? room.pick(id, m.fighter, m.equipped)
        : m.t === 'crew'
          ? room.setCrew(id, m.fighters)
          : m.t === 'arena'
            ? room.setArena(id, m.arena)
            : m.t === 'ready'
              ? room.setReady(id, m.ready)
              : m.t === 'mode'
                ? room.setMode(id, m.mode)
                : m.t === 'bots'
                  ? room.setBots(id, m.fill, m.difficulty, m.boss)
                  : m.t === 'team'
                    ? room.setTeam(id, m.team)
                    : m.t === 'swapseats'
                      ? room.swapSeats(id, m.a, m.b)
                      : m.t === 'moveseat'
                        ? room.moveSeat(id, m.id, m.team)
                        : m.t === 'start'
                          ? room.start(id)
                          : leave();
    if (!r.ok) {
      this.error(ws, r.code, r.message);
      return;
    }
    if (m.t === 'leave') {
      att.id = null;
      this.setAttachment(ws, att);
      ws.close(1000, 'left');
    }
    this.broadcast();
  }

  /**
   * Open Zone: a player changes fighter and everyone's screen is told the same. Stop (any mode): the sender leaves the running fight for the lobby. The Open
   * Zone ends for everyone (it has no winner); a Duel is forfeited by the sender; in a 2 vs 2 their fighter is out and the rest play on.
   */
  private fightControl(ws: WebSocket, room: Room, id: string, m: ClientMessage, t: number): void {
    const seat = room.seatOf(id);
    if (!this.sim || room.phase !== 'fight' || seat === null) {
      this.error(ws, 'wrong-phase', 'There is no fight running.');
      return;
    }
    if (m.t === 'swap') {
      if (room.mode !== 'open') {
        this.error(ws, 'wrong-phase', 'Not in an Open Zone.');
        return;
      }
      const r = room.swapInFight(id, m.fighter, m.equipped);
      if (!r.ok) {
        this.error(ws, r.code, r.message);
        return;
      }
      if (this.sim.swap(seat, m.fighter, m.equipped))
        this.broadcastAll({ t: 'swap', seat, fighter: m.fighter, ...(m.equipped ? { equipped: m.equipped } : {}) });
    } else if (m.t === 'stop') {
      if (room.mode !== 'open') {
        this.forfeit(room, seat);
        return;
      }
      this.broadcastAll({ t: 'result', winner: 'p1', by: 'ended' });
      room.finish();
      room.touch(t);
      this.endFight();
      this.broadcast();
    }
  }

  private async dropped(ws: WebSocket): Promise<void> {
    const att = this.attachment(ws);
    if (att?.id && this.room) {
      // The same player already reconnected on a newer socket (a page that refreshed its link): the old one closing is not a drop.
      const id = att.id;
      if (this.ctx.getWebSockets().some((w) => w !== ws && this.attachment(w)?.id === id)) return;
      const seat = this.room.seatOf(att.id);
      if (seat !== null) this.sim?.release(seat);
      if (this.room.disconnect(att.id, nowS())) {
        await this.closeRoom('host-left');
        return;
      }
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

  /**
   * Each player gets the tick's snapshot plus the OTHER players' new control frames (so their game plays everyone's real moves): a Duel sends the one
   * opponent's list as `relay`; a 2 vs 2 sends a list per other seat, in `remoteSeats` order, as `relays`.
   */
  private sendSnapshot(room: Room, sim: FightSim, s: FightSnapshot): void {
    const count = s.fighters.length;
    const relays = Array.from({ length: count }, (_, seat) => sim.takeRelay(seat));
    const text = (seat: number): string => {
      const others = remoteSeats(seat, count).map((o) => relays[o] ?? []);
      const any = others.some((r) => r.length > 0);
      const m: ServerMessage =
        count === 2
          ? others[0]!.length > 0
            ? { t: 'snap', s, relay: others[0]! }
            : { t: 'snap', s }
          : any
            ? { t: 'snap', s, relays: others }
            : { t: 'snap', s };
      return JSON.stringify(m);
    };
    const bySeat = new Map<number, string>();
    for (const ws of this.ctx.getWebSockets()) {
      const id = this.attachment(ws)?.id;
      const seat = id ? room.seatOf(id) : null;
      if (seat === null) continue;
      let t = bySeat.get(seat);
      if (t === undefined) {
        t = text(seat);
        bySeat.set(seat, t);
      }
      ws.send(t);
    }
  }

  private broadcastAll(m: ServerMessage): void {
    const text = JSON.stringify(m);
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(text);
      } catch {
        // A socket closed during this message (the player who just left) cannot be sent to; the others still are.
      }
    }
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
