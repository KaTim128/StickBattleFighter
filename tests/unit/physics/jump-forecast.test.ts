import { describe, expect, it } from 'vitest';
import { CLIMBING, landingDip, landingKind } from '../../../src/physics/climbing';
import { forecastLanding } from '../../../src/physics/jump-forecast';

const G = 20;
const flat = () => 0;

describe('jump forecast (parkour landing guide)', () => {
  it('a standing hop lands where it took off, after the real airtime', () => {
    const f = forecastLanding({ x: 2, y: 3, heightM: 0, verticalSpeedMps: 6.5 }, { x: 0, y: 0 }, G, flat)!;
    expect(f.x).toBeCloseTo(2, 5);
    expect(f.timeS).toBeCloseTo((2 * 6.5) / G, 1);
    expect(f.floorM).toBe(0);
  });

  it('a running hop lands further along, in proportion to its speed', () => {
    const slow = forecastLanding({ x: 0, y: 0, heightM: 0, verticalSpeedMps: 6.5 }, { x: 3, y: 0 }, G, flat)!;
    const fast = forecastLanding({ x: 0, y: 0, heightM: 0, verticalSpeedMps: 6.5 }, { x: 6, y: 0 }, G, flat)!;
    expect(fast.x).toBeCloseTo(slow.x * 2, 1);
    expect(slow.x).toBeCloseTo(3 * slow.timeS, 1);
  });

  it('finds the platform it will land on, and misses it when the jump is short', () => {
    const pad = (x: number, _y: number, h: number) => (x >= 1.5 && x <= 3 && h >= 0.4 ? 0.4 : 0);
    const reach = forecastLanding({ x: 0, y: 0, heightM: 0, verticalSpeedMps: 6.5 }, { x: 5, y: 0 }, G, pad)!;
    expect(reach.floorM).toBe(0.4);
    const short = forecastLanding({ x: 0, y: 0, heightM: 0, verticalSpeedMps: 6.5 }, { x: 2, y: 0 }, G, pad)!;
    expect(short.floorM).toBe(0);
  });

  it('draws an arc that ends at the landing spot', () => {
    const f = forecastLanding({ x: 0, y: 0, heightM: 0, verticalSpeedMps: 6.5 }, { x: 4, y: 0 }, G, flat)!;
    const peak = Math.max(...f.path.map((p) => p.z));
    expect(peak).toBeGreaterThan(0.9);
    expect(f.path[f.path.length - 1]).toMatchObject({ x: f.x, z: 0 });
  });
});

describe('landing feel by jump height and distance (owner, 10/12/2026)', () => {
  it('a low or short hop has no squat at all', () => {
    expect(landingDip(0.2, 0)).toBe(0);
    expect(landingDip(0.45, 0)).toBe(0);
  });

  it('the knee bend grows with the drop but stays a bend for an ordinary jump', () => {
    expect(landingDip(0.8, 0)).toBeGreaterThan(0);
    expect(landingDip(1.06, 0)).toBeGreaterThan(landingDip(0.8, 0));
    expect(landingDip(1.06, 0)).toBeLessThan(0.6);
  });

  it('moving forward carries a landing through (a run barely dips)', () => {
    expect(landingDip(1.06, 6)).toBeLessThan(landingDip(1.06, 0) * 0.5);
  });

  it('only a real drop squats fully and holds; no ordinary jump counts as one', () => {
    expect(landingKind(1.8)).toBe('soft'); // above the highest jump of any fighter
    expect(landingDip(CLIMBING.firmDropM, 6)).toBe(1);
    expect(landingDip(3, 0)).toBe(1);
  });
});
