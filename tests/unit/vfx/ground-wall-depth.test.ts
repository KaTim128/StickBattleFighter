import { Graphics } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { iso } from '../../../src/rendering/projection';
import { drawStone } from '../../../src/vfx/stone-vfx';

/** Where each layer of a standing Ground Wall that faces (dx, dy) is sorted. */
function wallLayers(dx: number, dy: number): { x: number; y: number }[] {
  const seen: { x: number; y: number }[] = [];
  const wall = {
    id: 'w',
    homeId: 'w',
    spec: { thicknessM: 0.7, widthM: 5.2, riseS: 0.35 },
    x: 10,
    y: 10,
    homeX: 10,
    homeY: 10,
    dirX: dx,
    dirY: dy,
    widthM: 5.2,
    hp: 260,
    maxHp: 260,
    ageS: 2,
    hurtS: 2,
    phase: 'stand',
  };
  const world = { walls: [wall], lines: [], spikes: [], hands: [], quakes: [], rocks: [] };
  drawStone(new Graphics(), new Graphics(), iso, world as never, 0, (at) => {
    seen.push({ x: at.x, y: at.y });
    return new Graphics();
  });
  return seen;
}

/** Owner, 26/12/2026: the rocks of a Ground Wall stand in front of or behind a fighter one by one, never the whole wall at once. */
describe('Ground Wall layering', () => {
  it.each([
    [1, 0],
    [0, 1],
    [Math.SQRT1_2, -Math.SQRT1_2],
  ])('facing (%f, %f): each rock is sorted where it stands, from one end of the wall to the other', (dx, dy) => {
    const depths = wallLayers(dx, dy).map((l) => iso(l.x, l.y).y);
    const span = Math.abs(iso(-dy * 5.2, dx * 5.2).y);
    expect(Math.max(...depths) - Math.min(...depths)).toBeGreaterThan(span * 0.7);
    // No step between neighbours is deeper than a body, so a fighter beside the wall always finds his place among them.
    const sorted = [...depths].sort((a, b) => a - b);
    for (const [i, d] of sorted.entries()) if (i > 0) expect(d - sorted[i - 1]!).toBeLessThan(0.4);
  });

  it('a fighter against either side is on the right side of the rock next to him', () => {
    for (const [dx, dy] of [
      [1, 0],
      [0, 1],
    ] as const) {
      const rocks = wallLayers(dx, dy);
      for (const side of [-1, 1]) {
        const him = { x: 10 + dx * 0.95 * side, y: 10 + dy * 0.95 * side };
        const beside = rocks.filter((r) => Math.abs((r.x - 10) * -dy + (r.y - 10) * dx) < 0.45);
        expect(beside.length).toBeGreaterThan(0);
        for (const r of beside) expect(Math.sign(iso(him.x, him.y).y - iso(r.x, r.y).y)).toBe(side);
      }
    }
  });
});
