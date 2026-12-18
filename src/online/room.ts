import { publishedArenaShown } from '../arenas/arena-visibility';
import {
  BOT_FILLS,
  type BotFill,
  type BotLevel,
  CHAT_HISTORY,
  type ChatLine,
  CREW_SIZE,
  type ErrorCode,
  MAX_NAME_LENGTH,
  type MemberView,
  ONLINE_ARENAS,
  ONLINE_MODES,
  type OnlineArena,
  type RoomPhase,
  type RoomView,
} from './protocol';
import { type OnlineMode, type Seat, seatCount } from './seats';

/**
 * One private room (owner, 02/12/2026): two seats (a Duel) or four (2 vs 2, two a side), a host, a lobby where each player picks a fighter and says ready, and a
 * start that only the host can press once everyone is ready. Pure state with an injected clock, so every rule is unit-tested; the Cloudflare Durable Object only moves messages in and
 * out. Everything a client says is validated here again: fighters against the allowed list, arenas against the online list, names by the protocol.
 */
/** The most players a room can hold (4 vs 4). A Duel room admits two, a 2 vs 2 four. */
export const ROOM_SEATS = 8;
/** A disconnected player keeps their seat this long (reconnect window), seconds. */
export const RECONNECT_GRACE_S = 30;
/**
 * Owner, 03/12/2026: the host can leave the page or switch to another app and come back to the SAME room code; the room stays until the host closes it. So
 * the host's seat never expires, and a room only times out after a very long silence (a forgotten room must not live forever on the free plan). While
 * someone is connected the room is kept this long without a message, seconds (a waiting socket hibernates and costs nothing).
 */
export const ROOM_CONNECTED_IDLE_EXPIRY_S = 2 * 60 * 60;
/** With nobody connected (the host is away from the room), seconds. */
export const ROOM_IDLE_EXPIRY_S = 12 * 60 * 60;

interface Member {
  id: string;
  name: string;
  fighter: string | null;
  /** The four abilities on this player's buttons for `fighter` (null: the standard four). */
  equipped?: string[] | null;
  /** Tag Team: the team of three (`fighter` is its first). */
  crew?: string[] | null;
  ready: boolean;
  team: 0 | 1;
  connectedAt: number | null;
  /** When the connection dropped (null while connected). */
  droppedAt: number | null;
}

interface SetupPlayer {
  id: string;
  name: string;
  fighter: string;
  crew?: string[];
  equipped?: string[];
  bot?: true;
}

export type RoomResult<T = void> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly code: ErrorCode; readonly message: string };
const fail = (code: ErrorCode, message: string): RoomResult<never> => ({ ok: false, code, message });
const ok = <T>(value: T): RoomResult<T> => ({ ok: true, value });

/** The whole room as plain data: a hibernating Durable Object keeps it in storage and rebuilds the room when it wakes. */
export interface RoomSnapshot {
  readonly code: string;
  readonly phase: RoomPhase;
  readonly arena: OnlineArena;
  readonly mode?: OnlineMode;
  /** Member ids by fight seat, set when the fight starts. */
  readonly seatOrder?: readonly (string | null)[] | null;
  readonly bots?: BotFill;
  readonly difficulty?: BotLevel;
  readonly bossFighter?: string | null;
  readonly chat?: readonly { n: number; id: string; name: string; text: string }[];
  readonly hostId: string | null;
  readonly lastActivityS: number;
  readonly members: readonly Member[];
}

export class Room {
  readonly code: string;
  phase: RoomPhase = 'lobby';
  arena: OnlineArena = 'colosseum';
  mode: OnlineMode = 'duel';
  /** 2 vs 2: which seats the AI plays (owner, 03/12/2026), and how smart it is. */
  bots: BotFill = 'none';
  difficulty: BotLevel = 'normal';
  /** Boss Battle: the boss's fighter (host's pick); null until picked. */
  bossFighter: string | null = null;
  /** Member ids by fight seat (null = an AI plays it); null until the fight starts (a Duel: join order; 2 vs 2: team 0 then team 1). */
  private seatOrder: (string | null)[] | null = null;
  /** The recent chat, oldest first. `id` is the sender's secret id: it never leaves the room, only `mine` and the name do. */
  private chat: { n: number; id: string; name: string; text: string }[] = [];
  private readonly chatTimes = new Map<string, number[]>();
  private readonly members = new Map<string, Member>();
  private hostId: string | null = null;
  private lastActivityS: number;

  constructor(
    code: string,
    private readonly fighters: ReadonlySet<string>,
    nowS: number,
    /** Which arenas rooms may use: the PUBLIC config's arena switches (Game Config, Arenas), never a device's Local Save. */
    private readonly arenaShown: (id: string) => boolean = publishedArenaShown,
  ) {
    this.code = code;
    this.arena = ONLINE_ARENAS.find((a) => arenaShown(a)) ?? 'colosseum';
    this.lastActivityS = nowS;
  }

  /** How many people the room holds: the mode's seats, less the ones the AI plays. */
  humanSeats(): number {
    return this.mode === '2v2' && this.bots !== 'none' ? 2 : seatCount(this.mode);
  }

  /** Two players against the bots (or the boss) always stand on one side. */
  private get sidesTogether(): boolean {
    return this.mode === '2v2' && (this.bots === 'foes' || this.bots === 'boss');
  }

  /** A player takes a seat (or comes back to theirs: same id). The first one in is the host. */
  join(id: string, name: string, nowS: number): RoomResult {
    const existing = this.members.get(id);
    if (existing) {
      existing.connectedAt = nowS;
      existing.droppedAt = null;
      existing.name = name;
      this.lastActivityS = nowS;
      return ok(undefined);
    }
    if (this.phase !== 'lobby') return fail('wrong-phase', 'The fight has already started.');
    if (this.members.size >= this.humanSeats()) return fail('room-full', 'This room is full.');
    this.members.set(id, {
      id,
      name: name.slice(0, MAX_NAME_LENGTH),
      fighter: null,
      ready: false,
      team: this.sidesTogether ? 0 : this.sideWithRoom(), // two players against the bots always stand together
      connectedAt: nowS,
      droppedAt: null,
    });
    this.hostId ??= id;
    this.unready();
    this.lastActivityS = nowS;
    return ok(undefined);
  }

  /**
   * The connection dropped. A guest keeps the seat for the reconnect window; the host keeps theirs until they close the room (owner, 03/12/2026: the host
   * can switch apps or reload and come back to the same code). Never closes the room: returns false (kept for the caller's shape).
   */
  disconnect(id: string, nowS: number): boolean {
    const m = this.members.get(id);
    if (!m) return false;
    m.connectedAt = null;
    m.droppedAt = nowS;
    m.ready = false;
    this.lastActivityS = nowS;
    return false;
  }

  /** The player leaves for good: the seat is freed. Returns true when it was the host, which closes the room (owner, 03/12/2026). */
  leave(id: string, nowS: number): boolean {
    if (!this.members.delete(id)) return false;
    this.unready();
    this.lastActivityS = nowS;
    if (this.hostId !== id) return false;
    this.hostId = null;
    return true;
  }

  /** The side with fewer players (side 0 on a tie): a joiner lands where the teams stay even. */
  private sideWithRoom(): 0 | 1 {
    const one = [...this.members.values()].filter((m) => m.team === 1).length;
    return one < this.members.size - one ? 1 : 0;
  }

  setMode(id: string, mode: OnlineMode): RoomResult {
    if (id !== this.hostId) return fail('not-host', 'Only the host chooses the mode.');
    if (this.phase !== 'lobby') return fail('wrong-phase', 'The fight has started.');
    if (!ONLINE_MODES.includes(mode)) return fail('bad-message', 'Unknown mode.');
    const humans = (mode === '2v2' && this.bots !== 'none' ? 2 : seatCount(mode)) as number;
    if (this.members.size > humans) return fail('room-full', 'Too many players for that mode.');
    this.mode = mode;
    this.sortSides();
    this.unready();
    return ok(undefined);
  }

  /** Fresh sides in join order (players move themselves afterwards); the two players of a bot game fight side by side against the bots. */
  private sortSides(): void {
    [...this.members.values()].forEach((m, i) => {
      m.team = this.sidesTogether ? 0 : ((i % 2) as 0 | 1);
    });
  }

  /** 2 vs 2: choose who the AI plays and how smart it is (host only, in the lobby). A game with bots holds two players. */
  setBots(id: string, fill: BotFill, difficulty: BotLevel, boss?: string): RoomResult {
    if (id !== this.hostId) return fail('not-host', 'Only the host chooses the bots.');
    if (this.phase !== 'lobby') return fail('wrong-phase', 'The fight has started.');
    if (!BOT_FILLS.includes(fill)) return fail('bad-message', 'Unknown bot setting.');
    if (fill !== 'none' && this.members.size > 2) return fail('room-full', 'Bots fill the seats of a two-player game.');
    if (boss !== undefined && !this.fighters.has(boss)) return fail('bad-message', 'Unknown boss.');
    this.bots = fill;
    this.difficulty = difficulty;
    if (boss !== undefined) this.bossFighter = boss;
    this.sortSides();
    this.unready();
    return ok(undefined);
  }

  /** A player picks their side in 2 vs 2. Sides may be uneven while players move around (a full side would lock everyone in place); start needs two a side. */
  setTeam(id: string, team: 0 | 1): RoomResult {
    const m = this.members.get(id);
    if (!m) return fail('no-such-room', 'You are not in this room.');
    if (this.phase !== 'lobby') return fail('wrong-phase', 'The fight has started.');
    // 4 vs 4 holds four a side (the AI plays the empty seats).
    if (this.mode === '4v4' && [...this.members.values()].filter((x) => x.team === team && x !== m).length >= 4)
      return fail('room-full', 'That team is full.');
    // Two players against the bots always stand together.
    m.team = this.sidesTogether ? 0 : team;
    this.unready();
    return ok(undefined);
  }

  /** The lobby seat label a view carries ("p1" to "p4", by join order) as an index into the members, or -1. */
  private labelIndex(label: string): number {
    const n = /^p([1-8])$/.exec(label);
    return n && Number(n[1]) <= this.members.size ? Number(n[1]) - 1 : -1;
  }

  /**
   * The host swaps two players' places in a four-player 2 vs 2 (no bots): their sides and their order on the sides are exchanged, so each takes
   * the other's seat in the fight (owner, 03/12/2026: drag one player onto another).
   */
  swapSeats(id: string, aId: string, bId: string): RoomResult {
    if (id !== this.hostId) return fail('not-host', 'Only the host moves players.');
    if (this.phase !== 'lobby') return fail('wrong-phase', 'The fight has started.');
    if (this.mode !== '2v2' || this.bots !== 'none')
      return fail('bad-message', 'Seats are moved in a four-player 2 vs 2.');
    const entries = [...this.members.entries()];
    const i = this.labelIndex(aId);
    const j = this.labelIndex(bId);
    if (i < 0 || j < 0 || i === j) return fail('bad-message', 'Pick two players in the room.');
    const a = entries[i]![1];
    const b = entries[j]![1];
    [entries[i], entries[j]] = [entries[j]!, entries[i]!];
    [a.team, b.team] = [b.team, a.team];
    this.members.clear();
    for (const [k, v] of entries) this.members.set(k, v);
    this.unready();
    return ok(undefined);
  }

  /** The host moves a player to an open seat on a side (four-player 2 vs 2, no bots). */
  moveSeat(id: string, playerId: string, team: 0 | 1): RoomResult {
    if (id !== this.hostId) return fail('not-host', 'Only the host moves players.');
    if (this.phase !== 'lobby') return fail('wrong-phase', 'The fight has started.');
    if (this.mode !== '2v2' || this.bots !== 'none')
      return fail('bad-message', 'Seats are moved in a four-player 2 vs 2.');
    const m = [...this.members.values()][this.labelIndex(playerId)];
    if (!m) return fail('bad-message', 'That player is not in the room.');
    if ([...this.members.values()].filter((x) => x.team === team && x !== m).length >= 2)
      return fail('room-full', 'That side is full.');
    m.team = team;
    this.unready();
    return ok(undefined);
  }

  pick(id: string, fighter: string, equipped?: readonly string[]): RoomResult {
    const m = this.members.get(id);
    if (!m) return fail('no-such-room', 'You are not in this room.');
    if (this.phase !== 'lobby') return fail('wrong-phase', 'The fight has started.');
    if (!this.fighters.has(fighter)) return fail('bad-fighter', 'That fighter is not available online.');
    if (this.mode === 'tag') return fail('bad-fighter', 'Tag Team needs a team of three.');
    m.fighter = fighter;
    m.equipped = equipped ? [...equipped] : null;
    m.ready = false; // only their own ready: another player choosing a fighter must not undo yours (owner, 03/12/2026)
    return ok(undefined);
  }

  /** Tag Team: a player picks their team of three different fighters; the first one starts in the arena. */
  setCrew(id: string, crew: readonly string[]): RoomResult {
    const m = this.members.get(id);
    if (!m) return fail('no-such-room', 'You are not in this room.');
    if (this.phase !== 'lobby') return fail('wrong-phase', 'The fight has started.');
    if (this.mode !== 'tag') return fail('wrong-phase', 'This room is not playing Tag Team.');
    if (crew.length !== CREW_SIZE || new Set(crew).size !== CREW_SIZE || !crew.every((f) => this.fighters.has(f)))
      return fail('bad-fighter', 'A team is three different fighters that are available online.');
    m.crew = [...crew];
    m.fighter = crew[0]!;
    m.equipped = null;
    m.ready = false; // only their own ready, as with a single pick
    return ok(undefined);
  }

  /** Open Zone: a player changes fighter in the middle of the session (no lobby, nobody is unreadied). Returns the new fighter id on success. */
  swapInFight(id: string, fighter: string, equipped?: readonly string[]): RoomResult {
    const m = this.members.get(id);
    if (!m) return fail('no-such-room', 'You are not in this room.');
    if (this.phase !== 'fight' || this.mode !== 'open') return fail('wrong-phase', 'Not in an Open Zone.');
    if (!this.fighters.has(fighter)) return fail('bad-fighter', 'That fighter is not available online.');
    m.fighter = fighter;
    m.equipped = equipped ? [...equipped] : null;
    return ok(undefined);
  }

  setArena(id: string, arena: OnlineArena): RoomResult {
    if (id !== this.hostId) return fail('not-host', 'Only the host chooses the arena.');
    if (this.phase !== 'lobby') return fail('wrong-phase', 'The fight has started.');
    if (!ONLINE_ARENAS.includes(arena)) return fail('bad-arena', 'Unknown arena.');
    if (!this.arenaShown(arena)) return fail('bad-arena', 'That arena is hidden.');
    this.arena = arena;
    this.unready();
    return ok(undefined);
  }

  /** Ready only counts with a fighter picked; any change to the room clears it, so nobody is started into a fight they did not agree to. */
  setReady(id: string, ready: boolean): RoomResult {
    const m = this.members.get(id);
    if (!m) return fail('no-such-room', 'You are not in this room.');
    if (this.phase !== 'lobby') return fail('wrong-phase', 'The fight has started.');
    if (ready && !m.fighter) return fail('not-ready', 'Pick a fighter first.');
    if (ready && this.mode === 'tag' && !m.crew) return fail('not-ready', 'Pick your team of three first.');
    m.ready = ready;
    return ok(undefined);
  }

  /** A player says something to the room. At most 5 messages in 10 seconds each. Returns the stored line's number. */
  say(id: string, text: string, nowS: number): RoomResult<number> {
    const m = this.members.get(id);
    if (!m) return fail('no-such-room', 'You are not in this room.');
    const recent = (this.chatTimes.get(id) ?? []).filter((t) => nowS - t < 10);
    if (recent.length >= 5) return fail('rate-limited', 'Slow down a little.');
    recent.push(nowS);
    this.chatTimes.set(id, recent);
    const n = (this.chat.at(-1)?.n ?? 0) + 1;
    this.chat.push({ n, id, name: m.name, text });
    if (this.chat.length > CHAT_HISTORY) this.chat.splice(0, this.chat.length - CHAT_HISTORY);
    this.lastActivityS = nowS;
    return ok(n);
  }

  /** The recent chat as `forId` should see it. */
  chatLog(forId: string): ChatLine[] {
    return this.chat.map((c) => this.lineFor(c, forId));
  }

  /** One stored line as `forId` should see it. */
  chatLine(n: number, forId: string): ChatLine | null {
    const c = this.chat.find((x) => x.n === n);
    return c ? this.lineFor(c, forId) : null;
  }

  private lineFor(c: { n: number; id: string; name: string; text: string }, forId: string): ChatLine {
    return { n: c.n, name: c.name, text: c.text, mine: c.id === forId };
  }

  /** The host starts once every seat of the mode is taken, connected, with a fighter, and ready (2 vs 2: two on each side). */
  start(id: string): RoomResult {
    if (id !== this.hostId) return fail('not-host', 'Only the host can start.');
    if (this.phase !== 'lobby') return fail('wrong-phase', 'The fight has already started.');
    const all = [...this.members.values()];
    // 4 vs 4 starts with any number of players (one to eight): the AI plays every seat nobody holds, four a side.
    const need = this.mode === '4v4' || this.bots === 'boss' ? 1 : this.humanSeats();
    if (all.length < need || !all.every((m) => m.ready && m.fighter && m.connectedAt !== null))
      return fail(
        'not-ready',
        this.mode === '4v4'
          ? 'Every player must be connected and ready.'
          : need === 2
            ? 'Both players must be connected and ready.'
            : 'All four players must be connected and ready.',
      );
    if (this.mode === 'tag' && !all.every((m) => m.crew))
      return fail('not-ready', 'Both players need a team of three.');
    const one = all.filter((m) => m.team === 0);
    const two = all.filter((m) => m.team === 1);
    if (this.mode === '2v2' && this.bots === 'none' && one.length !== 2)
      return fail('not-ready', 'Each team needs two players.');
    if (this.mode === '2v2' && this.bots === 'partners' && one.length !== 1)
      return fail('not-ready', 'Each side needs one player (and a bot partner).');
    if (this.mode === '4v4' && (one.length > 4 || two.length > 4))
      return fail('not-ready', 'A team holds four players.');
    // A seat the AI plays is null: partners are [player, bot, player, bot]; against two bots it is [player, player, bot, bot].
    const pad4 = (side: Member[]): (string | null)[] => [...side.map((m) => m.id), null, null, null, null].slice(0, 4);
    this.seatOrder =
      this.mode === '4v4'
        ? [...pad4(one), ...pad4(two)]
        : this.mode !== '2v2'
          ? all.map((m) => m.id)
          : this.bots === 'boss'
            ? [one[0]!.id, one[1]?.id ?? null, null, null]
            : this.bots === 'partners'
              ? [one[0]!.id, null, two[0]!.id, null]
              : this.bots === 'foes'
                ? [...all.map((m) => m.id), null, null]
                : [...one, ...two].map((m) => m.id);
    this.phase = 'fight';
    return ok(undefined);
  }

  /**
   * A fight ended: the room goes back to its lobby with the same players, mode and arena (owner, 03/12/2026: after a match both stay in the lobby to replay,
   * change fighters or choose another mode). Everyone must ready up again.
   */
  finish(): void {
    this.phase = 'lobby';
    this.seatOrder = null;
    this.unready();
  }

  /** Any message from a player counts as activity and restarts the idle clock. */
  touch(nowS: number): void {
    this.lastActivityS = nowS;
  }

  /** The earliest moment `tick` could change anything, so the host can sleep until then (one alarm instead of polling). */
  nextDeadlineS(): number {
    let t = this.lastActivityS + this.idleLimitS();
    for (const m of this.members.values()) if (m.droppedAt !== null) t = Math.min(t, m.droppedAt + RECONNECT_GRACE_S);
    return t;
  }

  snapshot(): RoomSnapshot {
    return {
      code: this.code,
      phase: this.phase,
      arena: this.arena,
      mode: this.mode,
      bots: this.bots,
      difficulty: this.difficulty,
      bossFighter: this.bossFighter,
      seatOrder: this.seatOrder ? [...this.seatOrder] : null,
      chat: this.chat.map((c) => ({ ...c })),
      hostId: this.hostId,
      lastActivityS: this.lastActivityS,
      members: [...this.members.values()].map((m) => ({ ...m })),
    };
  }

  static restore(snap: RoomSnapshot, fighters: ReadonlySet<string>): Room {
    const r = new Room(snap.code, fighters, snap.lastActivityS);
    r.phase = snap.phase;
    r.arena = snap.arena;
    r.mode = snap.mode ?? 'duel';
    r.bots = snap.bots ?? 'none';
    r.difficulty = snap.difficulty ?? 'normal';
    r.bossFighter = snap.bossFighter ?? null;
    r.seatOrder = snap.seatOrder ? [...snap.seatOrder] : null;
    r.chat = (snap.chat ?? []).map((c) => ({ ...c }));
    r.hostId = snap.hostId;
    snap.members.forEach((m, i) => {
      r.members.set(m.id, { ...m, team: m.team ?? ((i % 2) as 0 | 1) });
    });
    return r;
  }

  /**
   * Housekeeping: drop players whose reconnect window ran out. Returns whether the room itself has expired (nobody left, no activity for the idle limit,
   * or the host gone: `hostLeft`).
   */
  tick(nowS: number): { expired: boolean; hostLeft: boolean; dropped: string[]; droppedSeats: Seat[] } {
    const dropped: string[] = [];
    const droppedSeats: Seat[] = [];
    for (const m of [...this.members.values()]) {
      if (m.droppedAt === null || nowS - m.droppedAt <= RECONNECT_GRACE_S) continue;
      const seat = this.seatOf(m.id);
      if (m.id === this.hostId) {
        // The host is only AWAY: their seat stays. A fight they abandoned is lost by them (reported once), and the room carries on.
        m.droppedAt = null;
        if (this.phase === 'fight' && seat !== null) droppedSeats.push(seat);
        continue;
      }
      dropped.push(m.id);
      if (this.phase === 'fight' && seat !== null) droppedSeats.push(seat);
      this.leave(m.id, nowS);
    }
    const expired = this.members.size === 0 || nowS - this.lastActivityS > this.idleLimitS();
    return { expired, hostLeft: false, dropped, droppedSeats };
  }

  /** How long the room may go without a message: short once nobody is connected, long while someone still waits in it. */
  private idleLimitS(): number {
    for (const m of this.members.values()) if (m.connectedAt !== null) return ROOM_CONNECTED_IDLE_EXPIRY_S;
    return ROOM_IDLE_EXPIRY_S;
  }

  /** Which fight seat a player holds, or null. Before the start it is the join order (seats beyond the mode's are null). */
  seatOf(id: string): Seat | null {
    const i = (this.seatOrder ?? [...this.members.keys()]).indexOf(id);
    return i >= 0 && i < seatCount(this.mode) ? (i as Seat) : null;
  }

  /** The player who holds a seat, if any (a player who left still holds it in a running fight). */
  idAt(seat: Seat): string | null {
    return (this.seatOrder ?? [...this.members.keys()])[seat] ?? null;
  }

  has(id: string): boolean {
    return this.members.has(id);
  }

  get size(): number {
    return this.members.size;
  }

  /** The fighters the AI plays, one per bot seat: different from the players' and from each other, and the same every time for one room. */
  private botFighters(count: number, also?: ReadonlySet<string>): string[] {
    const taken = new Set([...this.members.values()].map((m) => m.fighter));
    for (const f of also ?? []) taken.add(f);
    const pool = [...this.fighters].sort().filter((f) => !taken.has(f));
    const start = [...this.code].reduce((n, c) => n + c.charCodeAt(0), 0);
    return Array.from({ length: count }, (_, i) => pool[(start + i) % Math.max(1, pool.length)] ?? '');
  }

  /** The fighters and the arena, once started: what the fight is built from. Players are in fight-seat order; a seat the AI plays has `bot`. */
  setup(): {
    arena: OnlineArena;
    mode: OnlineMode;
    difficulty: BotLevel;
    /** Boss Battle: seat 2 is the boss, seat 3 is empty. */
    boss?: true;
    players: SetupPlayer[];
  } {
    const order = this.seatOrder ?? [...this.members.keys()];
    const boss = this.bots === 'boss' && this.mode === '2v2';
    const bossId = boss ? (this.bossFighter ?? this.botFighters(1)[0] ?? '') : '';
    // Boss Battle: the boss is seat 2 and seat 3 stays empty; a lone player's partner is an AI fighter that is not the boss.
    const botFighters = this.botFighters(
      order.filter((id) => id === null).length - (boss ? 2 : 0),
      boss ? new Set([bossId]) : undefined,
    );
    let nextBot = 0;
    return {
      arena: this.arena,
      mode: this.mode,
      difficulty: this.difficulty,
      ...(boss ? { boss: true as const } : {}),
      players: order.flatMap((id, seat): SetupPlayer[] => {
        if (boss && seat === 2) return [{ id: 'bot', name: 'Boss', fighter: bossId, bot: true as const }];
        if (boss && seat === 3) return [{ id: 'bot', name: 'Empty', fighter: '', bot: true as const }];
        if (id === null) return [{ id: 'bot', name: 'Bot', fighter: botFighters[nextBot++] ?? '', bot: true as const }];
        const m = this.members.get(id);
        return m
          ? [
              {
                id: m.id,
                name: m.name,
                fighter: m.fighter ?? '',
                ...(this.mode === 'tag' && m.crew ? { crew: [...m.crew] } : {}),
                ...(this.mode !== 'tag' && m.equipped ? { equipped: [...m.equipped] } : {}),
              },
            ]
          : [];
      }),
    };
  }

  view(forId: string): RoomView {
    // The internal id doubles as the player's reconnect secret, so a view only ever carries a public seat label ("p1" to "p4") and the receiver's own secret.
    // Once the fight starts the label is the fight seat, so a client reads its seat straight from `you`.
    const order = this.seatOrder ?? [...this.members.keys()];
    const seat = (id: string): string => `p${order.indexOf(id) + 1}`;
    const ordered = this.seatOrder
      ? this.seatOrder.flatMap((id) => (id === null ? [] : (this.members.get(id) ?? [])))
      : [...this.members.values()];
    const members: MemberView[] = ordered.map((m) => ({
      id: seat(m.id),
      name: m.name,
      fighter: m.fighter,
      ready: m.ready,
      connected: m.connectedAt !== null,
      host: m.id === this.hostId,
      team: m.team,
      crew: m.crew ?? null,
      equipped: m.equipped ?? null,
    }));
    return {
      code: this.code,
      phase: this.phase,
      arena: this.arena,
      mode: this.mode,
      bots: this.bots,
      difficulty: this.difficulty,
      ...(this.bots === 'boss' ? { boss: this.bossFighter } : {}),
      members,
      you: seat(forId),
      token: forId,
    };
  }

  private unready(): void {
    for (const m of this.members.values()) m.ready = false;
  }
}
