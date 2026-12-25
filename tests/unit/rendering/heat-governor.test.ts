import { describe, expect, it } from 'vitest';
import { presetDetail } from '../../../src/rendering/graphics-quality';
import { HeatGovernor } from '../../../src/rendering/heat-governor';

/** Draw for `seconds` with this frame time; the number of times the picture changed. */
function run(g: HeatGovernor, seconds: number, dt: (scale: number) => number): number {
  let changes = 0;
  for (let t = 0; t < seconds; ) {
    const d = dt(g.scale);
    t += d;
    if (g.frame(d)) changes++;
  }
  return changes;
}
/** A phone whose frame time follows the number of pixels. */
const pixels = (fullS: number) => (scale: number) => Math.max(1 / 60, fullS * scale * scale);

describe('easing a phone that struggles (TD-423)', () => {
  it('leaves a phone alone that keeps up', () => {
    const g = new HeatGovernor();
    expect(run(g, 120, () => 1 / 60)).toBe(0);
    expect(g.scale).toBe(1);
  });

  it('draws less sharp until the fight is smooth again', () => {
    const g = new HeatGovernor();
    run(g, 20, pixels(1 / 32));
    expect(g.scale).toBeLessThan(1);
    expect(pixels(1 / 32)(g.scale)).toBeLessThanOrEqual(1 / 50);
  });

  it('does not blur the picture for nothing when the pixels are not what is slow', () => {
    const g = new HeatGovernor();
    run(g, 60, () => 1 / 30);
    expect(g.scale).toBe(1);
  });

  it('eases what the processor does when that is what is slow, and settles on an even pace only as the last thing', () => {
    const g = new HeatGovernor();
    // Every saving but the pace leaves it at 32 a second.
    run(g, 60, () => 1 / 32);
    expect(g.scale).toBe(1);
    expect(g.maxHz).toBe(30);
    const h = new HeatGovernor();
    // 45 a second is still better than an even 30.
    run(h, 60, () => 1 / 45);
    expect(h.maxHz).toBeNull();
  });

  it('eases a processor that works hard although the picture is smooth, without touching its sharpness, and never the fighters', () => {
    const g = new HeatGovernor();
    for (let t = 0; t < 30; t += 1 / 60) g.frame(1 / 60, 0.013);
    expect(g.scale).toBe(1);
    const eased = g.eased(presetDetail('high'));
    expect(eased.animation).toBe('low');
    for (const k of ['shadow', 'lighting', 'arenaDetail', 'texture'] as const) expect(eased[k]).toBe('high');
    const calm = new HeatGovernor();
    for (let t = 0; t < 60; t += 1 / 60) expect(calm.frame(1 / 60, 0.006)).toBe(false);
  });

  it('gets sharp again when there is room, and tries less often when that was too much', () => {
    const g = new HeatGovernor();
    run(g, 20, pixels(1 / 32));
    run(g, 200, () => 1 / 60);
    expect(g.scale).toBe(1);
    const h = new HeatGovernor();
    expect(run(h, 600, pixels(1 / 45))).toBeLessThan(12);
  });

  it('a pause or a load is not a slow frame', () => {
    const g = new HeatGovernor();
    for (let i = 0; i < 100; i++) expect(g.frame(3)).toBe(false);
  });
});
