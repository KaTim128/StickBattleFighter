import { describe, expect, it } from 'vitest';
import {
  clearSavedRoom,
  type KeyValueStore,
  loadSavedRoom,
  SAVED_ROOM_KEY,
  saveRoom,
} from '../../../src/online/saved-room';

const memory = (): KeyValueStore & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
};
const TOKEN = 'a'.repeat(32);

describe('saved room (owner, 03/12/2026: the host can leave and come back to the same room)', () => {
  it('keeps the code and the seat secret, and forgets them when cleared', () => {
    const m = memory();
    saveRoom({ code: 'ABCDE', token: TOKEN, host: true }, m);
    expect(loadSavedRoom(m)).toEqual({ code: 'ABCDE', token: TOKEN, host: true });
    clearSavedRoom(m);
    expect(loadSavedRoom(m)).toBeNull();
  });
  it('ignores anything that is not a valid code and token', () => {
    const m = memory();
    for (const bad of [
      '',
      '{',
      '[]',
      JSON.stringify({ code: 'abc', token: TOKEN }),
      JSON.stringify({ code: 'ABCDE', token: 'x' }),
    ]) {
      m.setItem(SAVED_ROOM_KEY, bad);
      expect(loadSavedRoom(m)).toBeNull();
    }
  });
  it('works with no storage at all', () => {
    expect(loadSavedRoom(null)).toBeNull();
    expect(() => saveRoom({ code: 'ABCDE', token: TOKEN, host: false }, null)).not.toThrow();
  });
});
