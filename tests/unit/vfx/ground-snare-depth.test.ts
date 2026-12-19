import { Graphics } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { iso } from '../../../src/rendering/projection';
import { drawStone } from '../../../src/vfx/stone-vfx';

type Spot = { x: number; y: number; bias: number };

function snareLayers(axisX: number, axisY: number): Spot[] {
  const seen: Spot[] = [];
  const hands = {
    casterId: 'q',
    spec: { radiusM: 3, warnS: 0.5, closeS: 0.3 },
    x: 10,
    y: 10,
    axisX,
    axisY,
    phase: 'hold',
    phaseS: 1,
  };
  const world = { walls: [], lines: [], fists: [], hands: [hands], quakes: [], rocks: [] };
  const P = (x: number, y: number, z = 0) => iso(x, y, z);
  drawStone(new Graphics(), new Graphics(), P, world as never, 0, (at, bias = 0) => {
    seen.push({ ...at, bias });
    return new Graphics();
  });
  return seen;
}

/** Owner, 18/12/2026: a Ground Snare is a sandwich: one boulder behind the trapped fighter, one in front, whichever way the line of closing faces. */
describe('Ground Snare layering', () => {
  it.each([
    [0, 1],
    [1, 0],
    [0.7071, 0.7071],
    [-0.7071, 0.7071],
    [0, -1],
  ])('puts the nearer boulder in front and the farther behind (axis %f, %f)', (ax, ay) => {
    // The first two layers are the boulders; the wrap round the feet follows (a front and a back layer at the centre).
    const all = snareLayers(ax, ay);
    expect(all).toHaveLength(4);
    const spots = all.slice(0, 2);
    expect(
      all
        .slice(2)
        .map((w) => Math.sign(w.bias))
        .sort(),
    ).toEqual([-1, 1]);
    const [a, b] = spots as [Spot, Spot];
    expect(Math.sign(a.bias)).toBe(-Math.sign(b.bias));
    const front = a.bias > 0 ? a : b;
    const back = a.bias > 0 ? b : a;
    expect(iso(front.x, front.y, 0).y).toBeGreaterThanOrEqual(iso(back.x, back.y, 0).y);
  });

  it('draws each boulder in its own layer at its own spot, on opposite sides of the centre', () => {
    const [a, b] = snareLayers(0, 1).slice(0, 2) as [Spot, Spot];
    expect(a.y + b.y).toBeCloseTo(20);
    expect(a.y).not.toBeCloseTo(b.y);
  });
});
