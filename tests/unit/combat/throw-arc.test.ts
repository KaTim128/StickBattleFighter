import { describe, expect, it } from 'vitest';
import { THROWING } from '../../../src/data/combat/throwing';

/** Where the object is, in the air, after `t` seconds: floor distance (with the drag) and height. */
function at(speed: number, up: number, t: number) {
  const k = THROWING.airDamping;
  return {
    x: (speed * (1 - Math.exp(-k * t))) / k,
    z: THROWING.launchHeightM + up * t - 0.5 * THROWING.gravityMps2 * t * t,
  };
}
function landsAt(speed: number, up: number): { x: number; zAtTarget: (d: number) => number } {
  const g = THROWING.gravityMps2;
  const t = (up + Math.sqrt(up * up + 2 * g * THROWING.launchHeightM)) / g;
  return {
    x: at(speed, up, t).x,
    zAtTarget: (d) => {
      let lo = 0;
      let hi = t;
      for (let i = 0; i < 40; i++) {
        const mid = (lo + hi) / 2;
        if (at(speed, up, mid).x < d) lo = mid;
        else hi = mid;
      }
      return at(speed, up, lo).z;
    },
  };
}

describe('the throw arc follows the distance (thrown, not floating)', () => {
  it('an object thrown at a foe arrives on them at chest height, near or far, light or heavy', () => {
    for (const speed of [7, 10, 14]) {
      for (const d of [2, 4, 6, 9]) {
        const arc = THROWING.arcFor(speed, d);
        const z = landsAt(arc.speedMps, arc.upMps).zAtTarget(d);
        // Within the hit band of a standing fighter (it must be low enough to hit and not on the floor already).
        expect(z, `speed ${speed} at ${d} m`).toBeGreaterThan(0.25);
        expect(z, `speed ${speed} at ${d} m`).toBeLessThan(THROWING.hitMaxHeightM);
      }
    }
  });
  it('a heavy object is lobbed higher than a light one at the same distance', () => {
    expect(THROWING.arcFor(7, 6).upMps).toBeGreaterThan(THROWING.arcFor(14, 6).upMps + 2);
  });
  it('a far throw at a slow speed is flung harder and as high as allowed, never beyond the caps', () => {
    const arc = THROWING.arcFor(7, 11.5);
    expect(arc.upMps).toBeLessThanOrEqual(THROWING.maxUpMps);
    expect(arc.speedMps).toBeLessThanOrEqual(THROWING.maxSpeedMps);
    expect(arc.speedMps).toBeGreaterThan(7);
  });
  it('with no foe in reach the usual arc is kept', () => {
    expect(THROWING.arcFor(9, null)).toEqual({ speedMps: 9, upMps: THROWING.launchUpMps });
  });
});
