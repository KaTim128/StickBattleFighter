import { isRoomCode } from './protocol';

/**
 * The room this browser is in, kept on this device so leaving the page or switching to another app and coming back returns to the SAME room (owner,
 * 03/12/2026: the room stays until the host closes it). It holds the room code and this player's own seat secret, nothing about anyone else, and is removed
 * the moment the room is left, closed or found gone. Storage is injected so the rules are unit-tested without a browser.
 */
export interface SavedRoom {
  readonly code: string;
  readonly token: string;
  readonly host: boolean;
}

export const SAVED_ROOM_KEY = 'stickman-arena.online-room.v1';

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const browserStore = (): KeyValueStore | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null; // storage can be blocked (private mode)
  }
};

export function loadSavedRoom(store: KeyValueStore | null = browserStore()): SavedRoom | null {
  try {
    const raw = store?.getItem(SAVED_ROOM_KEY);
    const v = raw ? (JSON.parse(raw) as Partial<SavedRoom>) : null;
    return v && isRoomCode(v.code) && typeof v.token === 'string' && /^[0-9a-f]{32}$/.test(v.token)
      ? { code: v.code, token: v.token, host: v.host === true }
      : null;
  } catch {
    return null;
  }
}

export function saveRoom(room: SavedRoom, store: KeyValueStore | null = browserStore()): void {
  try {
    store?.setItem(SAVED_ROOM_KEY, JSON.stringify(room));
  } catch {
    // Not stored: the room still works, it just cannot be resumed after a reload.
  }
}

export function clearSavedRoom(store: KeyValueStore | null = browserStore()): void {
  try {
    store?.removeItem(SAVED_ROOM_KEY);
  } catch {
    // Nothing to clear.
  }
}
