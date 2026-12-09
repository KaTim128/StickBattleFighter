import { describe, expect, it } from 'vitest';
import { overlapS, padPose, VANISH_WARN_S } from '../../../src/modes/parkour/pad-motion';

describe('pad motion', () => {
  it('a ferry goes out and back, resting at its start at time 0', () => {
    const pad = { x: 10, y: 5, slide: { dx: 6, dy: 0, periodS: 6 } };
    expect(padPose(pad, 0).x).toBeCloseTo(10, 6);
    expect(padPose(pad, 3).x).toBeCloseTo(16, 6);
    expect(padPose(pad, 6).x).toBeCloseTo(10, 6);
    expect(padPose(pad, 1.5).x).toBeGreaterThan(10);
    expect(padPose(pad, 1.5).x).toBeLessThan(16);
  });

  it('a blinking pad is solid, flickers, then is gone, on a repeating cycle', () => {
    const pad = { x: 0, y: 0, vanish: { onS: 2.6, offS: 1.6 } };
    expect(padPose(pad, 0.5)).toMatchObject({ solid: true, warn: false });
    expect(padPose(pad, 2.6 - VANISH_WARN_S / 2)).toMatchObject({ solid: true, warn: true });
    expect(padPose(pad, 3)).toMatchObject({ solid: false, warn: false });
    expect(padPose(pad, 4.2 + 0.5).solid).toBe(true);
  });

  it('a phase offset staggers a row of pads so each is solid just after the one before', () => {
    const a = { x: 0, y: 0, vanish: { onS: 2.6, offS: 1.6, phaseS: 0 } };
    const b = { x: 3, y: 0, vanish: { onS: 2.6, offS: 1.6, phaseS: -1.3 } };
    expect(overlapS(a, b)).toBeGreaterThan(1.2);
    expect(overlapS(a, b)).toBeLessThan(1.4);
    expect(overlapS(a, { ...b, vanish: { ...b.vanish, phaseS: -2 } })).toBeLessThan(1);
  });
});
