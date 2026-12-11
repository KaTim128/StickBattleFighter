import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { onKeyTap } from '../../../src/interface/key-tap';

/** A bare stand-in for a button: records listeners, so the key's timing rules can be tested without a browser. */
function fakeKey() {
  const on = new Map<string, ((e: unknown) => void)[]>();
  const el = {
    isConnected: true,
    addEventListener: (t: string, f: (e: unknown) => void) => on.set(t, [...(on.get(t) ?? []), f]),
    setPointerCapture: () => undefined,
  };
  const fire = (t: string, e: object = {}) => {
    for (const f of on.get(t) ?? []) f({ button: 0, detail: 1, pointerId: 1, preventDefault: () => undefined, ...e });
  };
  return { el: el as unknown as HTMLElement, fire, raw: el };
}

/** A bare window: the release of a held key is heard here, because the key itself is redrawn (and replaced) by every tap. */
const windowListeners = new Map<string, Set<() => void>>();
const fireWindow = (t: string) => {
  for (const f of [...(windowListeners.get(t) ?? [])]) f();
};

describe('keypad key (owner, 03/12/2026: the keypad was slow to register)', () => {
  beforeEach(() => {
    windowListeners.clear();
    vi.stubGlobal('window', {
      addEventListener: (t: string, f: () => void) =>
        windowListeners.set(t, (windowListeners.get(t) ?? new Set()).add(f)),
      removeEventListener: (t: string, f: () => void) => windowListeners.get(t)?.delete(f),
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });
  it('acts the moment a finger lands, once, with no wait for the finger to lift; the click that follows adds nothing', () => {
    const k = fakeKey();
    const tap = vi.fn();
    onKeyTap(k.el, tap);
    k.fire('pointerdown');
    expect(tap).toHaveBeenCalledTimes(1);
    k.fire('pointerup');
    k.fire('click', { detail: 1 });
    expect(tap).toHaveBeenCalledTimes(1);
  });
  it('a click with no pointer (Enter or Space on a focused key) still works', () => {
    const k = fakeKey();
    const tap = vi.fn();
    onKeyTap(k.el, tap);
    k.fire('click', { detail: 0 });
    expect(tap).toHaveBeenCalledTimes(1);
  });
  it('a held repeating key (backspace) repeats one tap at a time until the finger lifts, even though every tap redraws (replaces) the key', () => {
    vi.useFakeTimers();
    const k = fakeKey();
    const tap = vi.fn(() => {
      k.raw.isConnected = false; // the keypad redraws its keys after each tap
    });
    onKeyTap(k.el, tap, true);
    k.fire('pointerdown');
    expect(tap).toHaveBeenCalledTimes(1); // the first tap is immediate: one letter
    vi.advanceTimersByTime(379);
    expect(tap).toHaveBeenCalledTimes(1); // a short hold is not yet a repeat
    vi.advanceTimersByTime(1 + 70 * 3);
    expect(tap.mock.calls.length).toBeGreaterThanOrEqual(4);
    fireWindow('pointerup'); // the finger lifts (heard on the window, the old key is gone)
    const n = tap.mock.calls.length;
    vi.advanceTimersByTime(1000);
    expect(tap).toHaveBeenCalledTimes(n);
    vi.useRealTimers();
  });
});
