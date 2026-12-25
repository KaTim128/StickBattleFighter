import { describe, expect, it } from 'vitest';
import { SharpnessGovernor } from '../../../src/rendering/sharpness-governor';

/** Draw for `seconds` with this frame time; the number of times the picture changed. */
function run(g: SharpnessGovernor, seconds: number, dt: (scale: number) => number): number {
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

describe('sharpness on a phone that struggles (TD-423)', () => {
  it('leaves a phone alone that keeps up', () => {
    const g = new SharpnessGovernor();
    expect(run(g, 120, () => 1 / 60)).toBe(0);
    expect(g.scale).toBe(1);
  });

  it('draws less sharp until the fight is smooth again', () => {
    const g = new SharpnessGovernor();
    run(g, 20, pixels(1 / 32));
    expect(g.scale).toBeLessThan(1);
    expect(pixels(1 / 32)(g.scale)).toBeLessThanOrEqual(1 / 50);
  });

  it('does not blur the picture for nothing when the pixels are not what is slow', () => {
    const g = new SharpnessGovernor();
    run(g, 60, () => 1 / 30);
    expect(g.scale).toBe(1);
  });

  it('gets sharp again when there is room, and tries less often when that was too much', () => {
    const g = new SharpnessGovernor();
    run(g, 20, pixels(1 / 32));
    run(g, 200, () => 1 / 60);
    expect(g.scale).toBe(1);
    const h = new SharpnessGovernor();
    expect(run(h, 600, pixels(1 / 45))).toBeLessThan(12);
  });

  it('a pause or a load is not a slow frame', () => {
    const g = new SharpnessGovernor();
    for (let i = 0; i < 100; i++) expect(g.frame(3)).toBe(false);
  });
});
