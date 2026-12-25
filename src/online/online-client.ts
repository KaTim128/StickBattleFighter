import type { ChatLine, ClientMessage, InputFrame, RoomView, ServerMessage } from './protocol';
import type { OnlineMode } from './seats';
import type { FightSnapshot } from './snapshot';
import { OUTDATED_CLIENT, OUTDATED_CLIENT_CODE, versionQuery } from './version';

/**
 * The browser side of an online room (TD-188): create or join a room by code and exchange the lobby messages. It knows nothing about the DOM or the game,
 * so it is unit-tested with a fake socket. The server address comes from `VITE_ONLINE_URL`; when it is not set, online play says so instead of failing.
 */
export type OnlineState = 'idle' | 'connecting' | 'open' | 'closed';

export interface OnlineEvents {
  room(view: RoomView): void;
  error(message: string): void;
  /** The connection ended; `detail` is the exact failure text (close code, bad address...) for the player to read. */
  closed(reason: string, detail?: string): void;
  /** The fight begins (also re-sent to a player who reconnects while it runs). */
  start?(m: Extract<ServerMessage, { t: 'start' }>): void;
  snap?(s: FightSnapshot, relay: readonly InputFrame[], relays?: readonly (readonly InputFrame[])[]): void;
  result?(m: Extract<ServerMessage, { t: 'result' }>): void;
  /** A chat message arrived, or (`chatlog`) the recent ones when this player joined or came back. */
  chat?(line: ChatLine): void;
  chatlog?(lines: readonly ChatLine[]): void;
  /** Open Zone: a player changed fighter (fight seat number). */
  swap?(seat: number, fighter: string, equipped?: readonly string[]): void;
}

/** The slice of `WebSocket` the client uses, so tests can supply a fake. */
export interface SocketLike {
  send(data: string): void;
  close(code?: number, reason?: string): void;
  onopen: (() => void) | null;
  onmessage: ((e: { data: unknown }) => void) | null;
  onclose: ((e?: { code?: number; reason?: string }) => void) | null;
  onerror: (() => void) | null;
}

export interface OnlineDeps {
  readonly baseUrl: string | undefined;
  fetch(url: string, init: { method: string }): Promise<{ ok: boolean; status?: number; json(): Promise<unknown> }>;
  socket(url: string): SocketLike;
}

export function defaultDeps(): OnlineDeps {
  return {
    baseUrl: (import.meta.env.VITE_ONLINE_URL as string | undefined) || undefined,
    fetch: (url, init) => fetch(url, init),
    socket: (url) => new WebSocket(url) as unknown as SocketLike,
  };
}

/**
 * The one place a socket address is made. Safari throws a SyntaxError for a malformed address (double slashes in the path, stray spaces, an unencoded
 * code), and a page served over https may only open wss://, so the base is trimmed, its trailing slashes dropped, http(s) turned into ws(s), and the
 * room code percent-encoded. A release build refuses ws:// and localhost outright (they can never work from the hosted page).
 */
export function socketUrl(base: string, code: string, production = import.meta.env.PROD): string {
  const trimmed = base.trim().replace(/\/+$/, '');
  if (!trimmed) throw new Error('the online server address is empty');
  let url: URL;
  try {
    url = new URL(trimmed.replace(/^http/i, 'ws'));
  } catch {
    throw new Error(`the online server address "${trimmed}" is not valid`);
  }
  if (url.protocol !== 'ws:' && url.protocol !== 'wss:')
    throw new Error(`the online server address must start with wss:// (got ${url.protocol})`);
  const local = /^(localhost|127\.|\[?::1\]?$)/i.test(url.hostname);
  if (production && (url.protocol === 'ws:' || local))
    throw new Error('this build must use a wss:// server, not ws:// or localhost');
  const path = `${url.pathname.replace(/\/+$/, '')}/api/rooms/${encodeURIComponent(code.trim())}/ws`.replace(
    /\/{2,}/g,
    '/',
  );
  return `${url.protocol}//${url.host}${path}?${versionQuery()}`;
}

/** A readable reason from whatever a browser threw (Safari's errors often carry no message at all). */
function reasonOf(e: unknown): string {
  if (e instanceof Error) return e.message ? `${e.name}: ${e.message}` : e.name;
  return typeof e === 'string' && e ? e : 'unknown error';
}

/**
 * Called when the Worker says this page is an older build than it (a socket closed with OUTDATED_CLIENT, or a room request answered 426): the page registers
 * the function that updates it (`UpdateChecker.markOutdated`). Kept here so every way into a room reaches it without each screen having to handle it.
 */
let outdatedHandler: (() => void) | null = null;
export function onOutdatedClient(handler: (() => void) | null): void {
  outdatedHandler = handler;
}

export const UPDATING_MESSAGE = 'Updating to latest version...';

export const ONLINE_UNAVAILABLE = 'Online play is not set up on this build yet.';

export class OnlineClient {
  state: OnlineState = 'idle';
  private ws: SocketLike | null = null;
  /** Kept for the page's life only (never saved) so a dropped connection can take the seat back. */
  private token: string | undefined;

  /** The seat secret, for a page that reloads into the fight (kept in session storage by the caller, never anywhere longer). */
  get seatToken(): string | undefined {
    return this.token;
  }

  /** Take back a seat after a page reload: the secret is presented when this room is joined. */
  resume(code: string, token: string): void {
    this.code = code;
    this.token = token;
  }
  private code = '';
  private name = '';

  constructor(
    private readonly ev: OnlineEvents,
    private readonly deps: OnlineDeps = defaultDeps(),
  ) {}

  get available(): boolean {
    return !!this.deps.baseUrl;
  }

  /** Make a private room and join it. Resolves to the room code, or null (the error was reported). */
  async create(name: string): Promise<string | null> {
    if (!this.deps.baseUrl) return this.fail(ONLINE_UNAVAILABLE);
    try {
      const r = await this.deps.fetch(`${this.deps.baseUrl.trim().replace(/\/+$/, '')}/api/rooms?${versionQuery()}`, {
        method: 'POST',
      });
      if (r.status === 426) {
        outdatedHandler?.();
        return this.fail(UPDATING_MESSAGE);
      }
      const body = (await r.json()) as { code?: unknown };
      if (!r.ok || typeof body.code !== 'string')
        return this.fail(
          `Could not create a room (the server answered ${(r as { status?: number }).status ?? 'with an error'}). Try again.`,
        );
      this.join(body.code, name);
      return body.code;
    } catch (e) {
      return this.fail(`Could not reach the online server (${reasonOf(e)}).`);
    }
  }

  join(code: string, name: string): void {
    if (!this.deps.baseUrl) {
      this.fail(ONLINE_UNAVAILABLE);
      return;
    }
    // A seat secret belongs to one room: never present it to another.
    if (code !== this.code) this.token = undefined;
    this.code = code;
    this.name = name;
    this.open();
  }

  send(m: ClientMessage): void {
    if (this.state === 'open') this.ws?.send(JSON.stringify(m));
  }

  /**
   * Let go of the connection WITHOUT leaving the room: the seat is kept (the host's for good, a guest's for the reconnect window), so the page can go away
   * and the same room be rejoined later with the seat secret.
   */
  disconnect(): void {
    const ws = this.ws;
    this.ws = null;
    this.state = 'closed';
    ws?.close(1000, 'paused');
  }

  /** Connect again to the current room (after a dropped or silent connection), taking the same seat back with the secret. */
  reconnect(): void {
    if (this.code) this.join(this.code, this.name);
  }

  /**
   * Best effort: close a room this player hosts, without joining it for real (a host starting a NEW room removes the old one). Gives up quietly after
   * `timeoutMs`; a room that is already gone is the success case too.
   */
  discard(code: string, token: string, timeoutMs = 4000): Promise<void> {
    const base = this.deps.baseUrl;
    if (!base) return Promise.resolve();
    return new Promise((resolve) => {
      let ws: SocketLike | null = null;
      let finished = false;
      const done = (): void => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        try {
          ws?.close(1000, 'discarded');
        } catch {
          // Already closed.
        }
        resolve();
      };
      const timer = setTimeout(done, timeoutMs);
      try {
        ws = this.deps.socket(socketUrl(base, code));
        ws.onopen = () => ws?.send(JSON.stringify({ t: 'hello', name: 'HOST', token }));
        ws.onmessage = (e) => {
          if (typeof e.data !== 'string') return;
          // Our seat answered: say we leave (the host leaving closes the room), then we are done.
          if (e.data.includes('"t":"room"')) {
            ws?.send(JSON.stringify({ t: 'leave' }));
            setTimeout(done, 50);
          } else if (e.data.includes('"t":"closed"') || e.data.includes('"t":"error"')) done();
        };
        ws.onclose = done;
        ws.onerror = done;
      } catch {
        done();
      }
    });
  }

  leave(): void {
    this.send({ t: 'leave' });
    this.ws?.close(1000, 'left');
    this.ws = null;
    this.state = 'closed';
  }

  private open(): void {
    const base = this.deps.baseUrl!;
    this.state = 'connecting';
    // A socket still open from an earlier try is let go first (its close is ignored below: it is no longer this.ws).
    const previous = this.ws;
    let ws: SocketLike;
    try {
      ws = this.deps.socket(socketUrl(base, this.code));
    } catch (e) {
      // Safari throws a SyntaxError here for a malformed address: say so instead of hanging on "connecting".
      this.ws = null;
      this.state = 'closed';
      previous?.close(1000, 'replaced');
      this.ev.closed('unreachable', `could not open the connection: ${reasonOf(e)}`);
      return;
    }
    this.ws = ws;
    previous?.close(1000, 'replaced');
    let opened = false;
    let errored = false;
    ws.onopen = () => {
      opened = true;
      this.state = 'open';
      this.send(this.token ? { t: 'hello', name: this.name, token: this.token } : { t: 'hello', name: this.name });
    };
    ws.onmessage = (e) => {
      if (typeof e.data !== 'string') return;
      let m: ServerMessage;
      try {
        m = JSON.parse(e.data) as ServerMessage;
      } catch {
        return;
      }
      if (m.t === 'room') {
        this.token = m.room.token;
        this.ev.room(m.room);
      } else if (m.t === 'error') this.ev.error(m.message);
      else if (m.t === 'closed') this.ev.closed(m.reason);
      else if (m.t === 'start') this.ev.start?.(m);
      else if (m.t === 'snap') this.ev.snap?.(m.s, m.relay ?? [], m.relays);
      else if (m.t === 'result') this.ev.result?.(m);
      else if (m.t === 'swap') this.ev.swap?.(m.seat, m.fighter, m.equipped);
      else if (m.t === 'chat') this.ev.chat?.(m.line);
      else if (m.t === 'chatlog') this.ev.chatlog?.(m.lines);
    };
    ws.onclose = (e) => {
      if (this.ws !== ws) return;
      this.state = 'closed';
      if (e?.code === OUTDATED_CLIENT_CODE || e?.reason === OUTDATED_CLIENT) {
        // This page is an older build than the server: no retry can work, the page has to update.
        outdatedHandler?.();
        this.ev.error(UPDATING_MESSAGE);
        return;
      }
      const code = e?.code ? `close code ${e.code}${e.reason ? `: ${e.reason}` : ''}` : 'no close code';
      // Refused before it opened: the room is gone (closed, or a wrong code) or the server could not be reached.
      this.ev.closed(
        opened ? 'connection' : 'unreachable',
        opened
          ? `connection lost (${code})`
          : `could not open the connection (${errored ? 'socket error, ' : ''}${code})`,
      );
    };
    ws.onerror = () => {
      errored = true;
      ws.close();
    };
  }

  private fail(message: string): null {
    this.ev.error(message);
    return null;
  }
}

/** What a page needs to rejoin its fight after the reload that starts it (kept in this tab's session storage only; the token is the seat's secret). */
export interface OnlineFightInfo {
  readonly code: string;
  readonly token: string;
  /** Your fight seat, 0 to 3 (a Duel has 0 and 1). */
  readonly seat: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
  readonly name: string;
  readonly arena: string;
  /** Your fighter; `theirs` is the first foe's. */
  readonly mine: string;
  readonly theirs: string;
  /** 2 vs 2 only: your partner's fighter, and the second foe's. */
  readonly mode?: OnlineMode;
  readonly ally?: string;
  readonly foe2?: string;
  /** Boss Battle: seat 2 is the boss (`theirs`), seat 3 is empty. */
  readonly boss?: boolean;
  /** 4 vs 4 only: your other two teammates' fighters and the other two foes' (the first foe is `theirs`, the second `foe2`). */
  readonly more?: { readonly allies: readonly string[]; readonly foes: readonly string[] };
  /** Tag Team only: your team of three and the opponent's, in the order they come into the arena. */
  readonly crew?: readonly string[];
  readonly foeCrew?: readonly string[];
  /** 2 vs 2 with bots: the fight seats an AI plays, and how smart it is. */
  readonly botSeats?: readonly number[];
  readonly difficulty?: string;
  /** The four abilities on each fight seat's buttons (index = seat; null: the standard four), as the server fights with them. */
  readonly loadouts?: readonly (readonly string[] | null)[];
  /** 4 vs 4 only: what the player on each fight seat is called (index = seat). */
  readonly names?: readonly string[];
}

export const ONLINE_STORAGE_KEY = 'sa.online';
