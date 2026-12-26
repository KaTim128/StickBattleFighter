import { displayName } from '../admin/local-access';
import type { OnlineMode } from './seats';
import type { FightSnapshot } from './snapshot';
/**
 * Online play, shared protocol (owner, 02/12/2026: private 1v1 rooms, server-authoritative, Cloudflare Workers; see ONLINE_ARCHITECTURE.md and TD-188).
 * Pure types and validation, imported by the client and by the Cloudflare Worker alike: it touches no DOM and no game engine.
 * Nothing here is trusted from a client: every incoming message goes through `parseClientMessage`, which rejects anything malformed.
 */
export const ROOM_CODE_LENGTH = 5;
/** No 0, O, 1, I or L: codes are read aloud and typed on a small keypad. */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const MAX_NAME_LENGTH = 10;
/** Arenas an online match can use (never the training yard or the Hide and Seek house). */
export const ONLINE_ARENAS = ['colosseum', 'office', 'house', 'tokyo-streets', 'chain-cage', 'shaolin-garden'] as const;
export type OnlineArena = (typeof ONLINE_ARENAS)[number];

/** The modes a room can host (owner, 03/12/2026: Phase 2 adds 2 vs 2; Tag Team comes later). */
export const ONLINE_MODES = ['duel', '2v2', '4v4', 'open', 'tag'] as const;

/**
 * 2 vs 2 with AI bots (owner, 03/12/2026): `none` is four players; `partners` is one player a side, each with a bot partner; `foes` is two players on one
 * side against two bots. The host picks how smart the bots are (the same levels as the offline AI). `boss` (owner, 18/12/2026) is Boss Battle: one or two players
 * (an AI partner joins a lone player) against one boss the host picks; the fourth seat stays empty.
 */
export const BOT_FILLS = ['none', 'partners', 'foes', 'boss'] as const;
export type BotFill = (typeof BOT_FILLS)[number];
export const BOT_LEVELS = ['easy', 'normal', 'hard', 'expert'] as const;
export type BotLevel = (typeof BOT_LEVELS)[number];

/** Tag Team: each player brings this many different fighters. */
export const CREW_SIZE = 3;

/** In-room text chat (owner, 03/12/2026): short messages between the players of a room, in the lobby and during a fight. */
export const CHAT_MAX_LENGTH = 120;
export const CHAT_HISTORY = 50;

export interface ChatLine {
  /** Counts up in the room: a client keeps the newest number it has read. */
  readonly n: number;
  readonly name: string;
  readonly text: string;
  /** True for the receiver's own messages (decided by the server, so names never have to be compared). */
  readonly mine: boolean;
}

/** A chat message made safe to show: control characters dropped, spaces collapsed, at most 120 characters; null when nothing is left. */
export function cleanChat(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const text = [
    ...raw
      // biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are exactly what is being removed
      .replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
  ]
    .slice(0, CHAT_MAX_LENGTH)
    .join('');
  return text.length > 0 ? text : null;
}

/** A loadout on the wire: exactly four ability ids; anything else is dropped (the fighter then has its standard four). */
export function cleanEquipped(v: unknown): string[] | undefined {
  return Array.isArray(v) && v.length === 4 && v.every((x) => typeof x === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(x))
    ? [...(v as string[])]
    : undefined;
}
function withEquipped<T extends object>(msg: T, raw: unknown): T {
  const e = cleanEquipped(raw);
  return e ? { ...msg, equipped: e } : msg;
}

export type RoomPhase = 'lobby' | 'fight' | 'over';

export interface MemberView {
  readonly id: string;
  readonly name: string;
  /** null until chosen. */
  readonly fighter: string | null;
  readonly ready: boolean;
  readonly connected: boolean;
  readonly host: boolean;
  /** 0 or 1: the side this player fights on in 2 vs 2 (a Duel ignores it). */
  readonly team: 0 | 1;
  /** Tag Team: the player's team of three, the one that starts first (null until chosen). */
  readonly crew: readonly string[] | null;
  /** The four abilities the player has on their buttons for `fighter` (null = the fighter's standard four). */
  readonly equipped: readonly string[] | null;
}

/** What every client is shown of a room. */
export interface RoomView {
  readonly code: string;
  readonly phase: RoomPhase;
  readonly arena: OnlineArena;
  readonly mode: OnlineMode;
  /** 2 vs 2 only: which seats the AI plays, and how well. */
  readonly bots: BotFill;
  readonly difficulty: BotLevel;
  /** Boss Battle only: the boss's fighter id (null until the host picks one). */
  readonly boss?: string | null;
  readonly members: readonly MemberView[];
  /** The seat label ("p1" to "p4"; once the fight starts, p1 and p2 are team 0 in 2 vs 2) of the client receiving this view. */
  readonly you: string;
  /** The receiver's own secret: send it in `hello` after a dropped connection to take the seat back. Never shown to the other player. */
  readonly token: string;
}

export type ClientMessage =
  /** `token` is the secret this player was given on joining (`RoomView.you`); sending it again takes their seat back after a dropped connection. */
  | { readonly t: 'hello'; readonly name: string; readonly token?: string }
  | { readonly t: 'pick'; readonly fighter: string; readonly equipped?: readonly string[] }
  /** Tag Team: choose the team of three, in the order they come into the arena (the first starts). */
  | { readonly t: 'crew'; readonly fighters: readonly string[] }
  | { readonly t: 'arena'; readonly arena: OnlineArena }
  | { readonly t: 'mode'; readonly mode: OnlineMode }
  /** 2 vs 2: who the AI plays (host only) and how smart it is. */
  | { readonly t: 'bots'; readonly fill: BotFill; readonly difficulty: BotLevel; readonly boss?: string }
  /** Choose a side in 2 vs 2 (each side holds two players). */
  | { readonly t: 'team'; readonly team: 0 | 1 }
  /** The host swaps two players' places, or moves one to an open seat, in a four-player 2 vs 2. */
  | { readonly t: 'swapseats'; readonly a: string; readonly b: string }
  | { readonly t: 'moveseat'; readonly id: string; readonly team: 0 | 1 }
  | { readonly t: 'ready'; readonly ready: boolean }
  | { readonly t: 'start' }
  | { readonly t: 'chat'; readonly text: string }
  /** Open Zone only: change to another fighter on the spot. */
  | { readonly t: 'swap'; readonly fighter: string; readonly equipped?: readonly string[] }
  /** Leave the running fight for the room's lobby: in the Open Zone it ends for everyone, in a Duel the sender forfeits, in a 2 vs 2 their fighter is out. */
  | { readonly t: 'stop' }
  | { readonly t: 'leave' }
  /** One frame of a player's controls during a fight (sent about 20 times a second, and at once on a button press). */
  | { readonly t: 'input'; readonly frame: InputFrame };

/** One-shot button presses in an input frame. */
/** `melee` is a whole tap (press and release) that began and ended between two frames; a longer hold travels as the `melee` held flag. */
/** `interactJump` is the touch utility button: pick up if something is in reach, else jump (TD-193: sent as plain `interact` it never jumped elsewhere). */
export const PRESS_KINDS = [
  'melee',
  'heavy',
  'dodge',
  'jump',
  'a1',
  'a2',
  'a3',
  'a4',
  'ult',
  'interact',
  'interactJump',
  /** Tag Team: swap in the next teammate. */
  'tag',
] as const;
export type PressKind = (typeof PRESS_KINDS)[number];

/**
 * A player's controls at one moment. `seq` counts up so the server can say which frame it has applied (the client replays the rest).
 * Held state (`mx`, `my`, `melee`, `sprint`) is sent every frame; `press` lists button presses since the last frame.
 */
export interface InputFrame {
  readonly seq: number;
  /** World-space movement, each -1 to 1. */
  readonly mx: number;
  readonly my: number;
  readonly melee: boolean;
  readonly sprint: boolean;
  readonly press: readonly PressKind[];
  /** While the player's beam pours: the direction it points, radians (2 decimals). Absent otherwise. */
  readonly aim?: number;
}

export type ServerMessage =
  | { readonly t: 'room'; readonly room: RoomView }
  | { readonly t: 'chat'; readonly line: ChatLine }
  /** The recent messages, sent to a player who joins or comes back. */
  | { readonly t: 'chatlog'; readonly lines: readonly ChatLine[] }
  /** The fight begins: who plays which seat, and where. Sent once, right after the host presses start. */
  | {
      readonly t: 'start';
      readonly arena: OnlineArena;
      readonly mode: OnlineMode;
      /** In seat order: a Duel has 2, a 2 vs 2 has 4 (seats 0 and 1 are one team, 2 and 3 the other). A client finds its own seat from `RoomView.you`. */
      readonly seats: readonly {
        readonly fighter: string;
        readonly name: string;
        readonly crew?: readonly string[];
        /** The four abilities on this player's buttons (absent: the standard four). Every copy of the fight applies the same. */
        readonly equipped?: readonly string[];
        /** An AI plays this seat (no player, no controls to relay). */
        readonly bot?: true;
      }[];
      readonly difficulty?: BotLevel;
      /** Boss Battle: seat 2 is the boss (an AI) and seat 3 is empty. */
      readonly boss?: true;
    }
  /**
   * One tick of the running fight. `relay` is the OTHER player's control frames the server applied since the last snapshot it sent you (frames with no
   * change and no press are left out): your game plays them through the opponent's own controls, so every move, attack and ability animates as it did on
   * the server. Absent when there is nothing new. In 2 vs 2 `relays` carries the same for each of the other seats instead, in `remoteSeats` order.
   */
  | {
      readonly t: 'snap';
      readonly s: FightSnapshot;
      readonly relay?: readonly InputFrame[];
      readonly relays?: readonly (readonly InputFrame[])[];
    }
  | { readonly t: 'result'; readonly winner: 'p1' | 'p2'; readonly by: 'ko' | 'time' | 'forfeit' | 'ended' }
  /** Open Zone: a player changed fighter; every screen does the same. `seat` is the fight seat. */
  | { readonly t: 'swap'; readonly seat: number; readonly fighter: string; readonly equipped?: readonly string[] }
  | { readonly t: 'error'; readonly code: ErrorCode; readonly message: string }
  | { readonly t: 'closed'; readonly reason: 'expired' | 'host-left' | 'kicked' };

export type ErrorCode =
  | 'bad-message'
  | 'bad-name'
  | 'bad-fighter'
  | 'bad-arena'
  | 'room-full'
  | 'not-host'
  | 'not-ready'
  | 'wrong-phase'
  | 'no-such-room'
  | 'rate-limited'
  | 'bad-chat';

export type Parsed<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly code: ErrorCode; readonly message: string };

/** Letters, digits and single spaces, 1 to 10 characters (the name keypad cannot type anything else). */
export function cleanName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const name = raw.replace(/\s+/g, ' ').trim();
  // The server hands this name to other players, so the admin's is replaced here too (an older page may still send it).
  return /^[A-Za-z0-9 ]{1,10}$/.test(name) ? displayName(name) : null;
}

export function isRoomCode(raw: unknown): raw is string {
  return (
    typeof raw === 'string' && raw.length === ROOM_CODE_LENGTH && [...raw].every((c) => ROOM_CODE_ALPHABET.includes(c))
  );
}

/** A fresh room code from any source of randomness (`random()` in [0, 1)); never ambiguous characters. */
export function makeRoomCode(random: () => number): string {
  let code = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i++)
    code += ROOM_CODE_ALPHABET[Math.floor(random() * ROOM_CODE_ALPHABET.length)]!;
  return code;
}

const bad = (code: ErrorCode, message: string): Parsed<never> => ({ ok: false, code, message });

/** Parse and validate one text frame from a client. Unknown or malformed input is refused, never guessed at. */
export function parseClientMessage(text: string): Parsed<ClientMessage> {
  if (text.length > 512) return bad('bad-message', 'Message too long.');
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return bad('bad-message', 'Not JSON.');
  }
  if (typeof raw !== 'object' || raw === null) return bad('bad-message', 'Not an object.');
  const m = raw as Record<string, unknown>;
  switch (m.t) {
    case 'hello': {
      const name = cleanName(m.name);
      if (!name) return bad('bad-name', 'A name is 1 to 10 letters or numbers.');
      if (m.token !== undefined && !(typeof m.token === 'string' && /^[0-9a-f]{32}$/.test(m.token)))
        return bad('bad-message', 'Bad token.');
      return {
        ok: true,
        value: m.token === undefined ? { t: 'hello', name } : { t: 'hello', name, token: m.token as string },
      };
    }
    case 'pick':
      return typeof m.fighter === 'string' && /^[a-z0-9-]{1,32}$/.test(m.fighter)
        ? { ok: true, value: withEquipped({ t: 'pick', fighter: m.fighter }, m.equipped) }
        : bad('bad-fighter', 'Unknown fighter.');
    case 'crew': {
      const f = m.fighters;
      return Array.isArray(f) &&
        f.length === CREW_SIZE &&
        f.every((x) => typeof x === 'string' && /^[a-z0-9-]{1,32}$/.test(x)) &&
        new Set(f).size === CREW_SIZE
        ? { ok: true, value: { t: 'crew', fighters: f as string[] } }
        : bad('bad-fighter', 'A team is three different fighters.');
    }
    case 'arena':
      return (ONLINE_ARENAS as readonly unknown[]).includes(m.arena)
        ? { ok: true, value: { t: 'arena', arena: m.arena as OnlineArena } }
        : bad('bad-arena', 'Unknown arena.');
    case 'mode':
      return (ONLINE_MODES as readonly unknown[]).includes(m.mode)
        ? { ok: true, value: { t: 'mode', mode: m.mode as OnlineMode } }
        : bad('bad-message', 'Unknown mode.');
    case 'bots':
      return (BOT_FILLS as readonly unknown[]).includes(m.fill) &&
        (BOT_LEVELS as readonly unknown[]).includes(m.difficulty)
        ? {
            ok: true,
            value: {
              t: 'bots',
              fill: m.fill as BotFill,
              difficulty: m.difficulty as BotLevel,
              ...(typeof m.boss === 'string' && m.boss.length <= 64 ? { boss: m.boss } : {}),
            },
          }
        : bad('bad-message', 'Unknown bot setting.');
    case 'team':
      return m.team === 0 || m.team === 1
        ? { ok: true, value: { t: 'team', team: m.team } }
        : bad('bad-message', 'A team is 0 or 1.');
    case 'swapseats':
      return typeof m.a === 'string' && typeof m.b === 'string' && m.a.length <= 40 && m.b.length <= 40
        ? { ok: true, value: { t: 'swapseats', a: m.a, b: m.b } }
        : bad('bad-message', 'Pick two players.');
    case 'moveseat':
      return typeof m.id === 'string' && m.id.length <= 40 && (m.team === 0 || m.team === 1)
        ? { ok: true, value: { t: 'moveseat', id: m.id, team: m.team } }
        : bad('bad-message', 'Pick a player and a side.');
    case 'ready':
      return typeof m.ready === 'boolean'
        ? { ok: true, value: { t: 'ready', ready: m.ready } }
        : bad('bad-message', 'ready must be true or false.');
    case 'start':
      return { ok: true, value: { t: 'start' } };
    case 'chat': {
      const text = cleanChat(m.text);
      return text ? { ok: true, value: { t: 'chat', text } } : bad('bad-chat', 'Say something first.');
    }
    case 'stop':
      return { ok: true, value: { t: 'stop' } };
    case 'swap':
      return typeof m.fighter === 'string' && /^[a-z0-9-]{1,32}$/.test(m.fighter)
        ? { ok: true, value: withEquipped({ t: 'swap', fighter: m.fighter }, m.equipped) }
        : bad('bad-fighter', 'Unknown fighter.');
    case 'leave':
      return { ok: true, value: { t: 'leave' } };
    case 'input': {
      const f = parseInputFrame(m.frame);
      return f ? { ok: true, value: { t: 'input', frame: f } } : bad('bad-message', 'Bad input frame.');
    }
    default:
      return bad('bad-message', 'Unknown message.');
  }
}

const axis = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v >= -1 && v <= 1 ? Math.round(v * 100) / 100 : null;

function parseInputFrame(raw: unknown): InputFrame | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const f = raw as Record<string, unknown>;
  const mx = axis(f.mx);
  const my = axis(f.my);
  if (mx === null || my === null) return null;
  if (!(typeof f.seq === 'number' && Number.isInteger(f.seq) && f.seq >= 0 && f.seq < 2 ** 31)) return null;
  if (typeof f.melee !== 'boolean' || typeof f.sprint !== 'boolean') return null;
  if (!Array.isArray(f.press) || f.press.length > 6) return null;
  const press: PressKind[] = [];
  for (const k of f.press) {
    if (!(PRESS_KINDS as readonly unknown[]).includes(k)) return null;
    press.push(k as PressKind);
  }
  let aim: number | undefined;
  if (f.aim !== undefined) {
    if (!(typeof f.aim === 'number' && Number.isFinite(f.aim) && Math.abs(f.aim) <= 7)) return null;
    aim = Math.round(f.aim * 100) / 100;
  }
  const frame = { seq: f.seq, mx, my, melee: f.melee, sprint: f.sprint, press };
  return aim === undefined ? frame : { ...frame, aim };
}
