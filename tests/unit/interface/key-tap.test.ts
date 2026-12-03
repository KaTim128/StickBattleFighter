import { describe, expect, it, vi } from 'vitest';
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

describe('keypad key (owner, 03/12/2026: the keypad was slow to register)', () => {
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
  it('a held repeating key (backspace) repeats until the finger lifts, and stops if its key was redrawn', () => {
    vi.useFakeTimers();
    const k = fakeKey();
    const tap = vi.fn();
    onKeyTap(k.el, tap, true);
    k.fire('pointerdown');
    vi.advanceTimersByTime(380 + 70 * 3);
    expect(tap.mock.calls.length).toBeGreaterThanOrEqual(4);
    k.fire('pointerup');
    const n = tap.mock.calls.length;
    vi.advanceTimersByTime(1000);
    expect(tap).toHaveBeenCalledTimes(n);
    k.fire('pointerdown');
    k.raw.isConnected = false;
    vi.advanceTimersByTime(2000);
    expect(tap.mock.calls.length).toBeLessThanOrEqual(n + 2);
    vi.useRealTimers();
  });
});
