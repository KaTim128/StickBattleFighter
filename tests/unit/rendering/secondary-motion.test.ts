import { describe, expect, it } from 'vitest';
import { MAX_OFFSET, newSpring, SecondaryMotion, stepSpring } from '../../../src/rendering/secondary-motion';

const cfg = { stiffness: 90, damping: 9, intensity: 1 };

/** A 0.4 s shove then rest, sampled at `fps`; returns the spring's x at 1 s. */
function settle(fps: number): number {
  const s = newSpring();
  const dt = 1 / fps;
  for (let t = 0; t < 1 - 1e-9; t += dt) stepSpring(s, t < 0.2 ? 20 : 0, 0, dt, 0.05, cfg);
  return s.x;
}

describe('secondary motion', () => {
  it('gives the same result at 30, 60 and 144 frames a second', () => {
    const a = settle(30);
    expect(Math.abs(a - settle(60))).toBeLessThan(0.02);
    expect(Math.abs(a - settle(144))).toBeLessThan(0.02);
  });

  it('settles back to rest', () => {
    const s = newSpring();
    for (let i = 0; i < 60; i++) stepSpring(s, i < 5 ? 30 : 0, 0, 1 / 60, 0.05, cfg);
    for (let i = 0; i < 240; i++) stepSpring(s, 0, 0, 1 / 60, 0.05, cfg);
    expect(Math.abs(s.x)).toBeLessThan(0.01);
  });

  it('never leaves the clamp, even under a huge shove or a long hitch', () => {
    const s = newSpring();
    stepSpring(s, 1e6, 1e6, 10, 1, cfg);
    expect(Math.hypot(s.x, s.y)).toBeLessThanOrEqual(MAX_OFFSET + 1e-9);
    expect(Number.isFinite(s.x)).toBe(true);
  });

  it('starts at rest after a long gap and ignores a clock that ran back', () => {
    const m = new SecondaryMotion();
    m.update(0, 0, 0);
    m.update(0.016, 1, 0);
    m.update(5, 40, 0);
    expect(m.chest.x).toBe(0);
    m.update(1, 0, 0);
    expect(m.ponytails[0].x).toBe(0);
  });
});

describe('a hop jolts the chest', () => {
  it('moves the chest when only the hop height changes', () => {
    const m = new SecondaryMotion();
    m.update(0, 0, 0, 0);
    let peak = 0;
    for (let i = 1; i <= 30; i++) {
      const t = i / 60;
      m.update(t, 0, 0, Math.max(0, 6.8 * t - 10 * t * t));
      peak = Math.max(peak, Math.abs(m.chest.y));
    }
    expect(peak).toBeGreaterThan(0.01);
  });
});
