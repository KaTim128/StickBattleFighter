import { Graphics } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { hatch, INK, paintFace, seeded } from '../../../src/rendering/graphic-black';

const flat = (u: number, v: number): { x: number; y: number } => ({ x: u, y: -v });
const drawn = (w: number, h: number): string => {
  const g = new Graphics();
  paintFace(g, flat, 0, w, 0, h, true, 1);
  const paths = g.context.instructions.map((i) => ('path' in i.data ? i.data.path.instructions : []));
  return JSON.stringify(paths.map((path) => path.map((step) => step.data)));
};

describe('the inked look (TD-413)', () => {
  it('gives the same thing the same strokes every time, and another thing its own', () => {
    expect(drawn(1.2, 0.7)).toBe(drawn(1.2, 0.7));
    expect(drawn(1.2, 0.7)).not.toBe(drawn(1.3, 0.7));
    const [a, b] = [seeded(1, 2, 3), seeded(1, 2, 3)];
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });

  it('keeps every stroke on its face', () => {
    for (const [w, h] of [
      [0.4, 0.3],
      [1.2, 0.7],
      [12, 2.6],
    ] as const) {
      const g = new Graphics();
      paintFace(g, flat, 0, w, 0, h, true, 1);
      const { minX, maxX, minY, maxY } = g.getLocalBounds();
      const slack = INK.weight;
      expect(minX).toBeGreaterThanOrEqual(-slack);
      expect(maxX).toBeLessThanOrEqual(w + slack);
      expect(maxY).toBeLessThanOrEqual(slack);
      expect(minY).toBeGreaterThanOrEqual(-h * 1.05 - slack);
    }
  });

  it('hatches in a cluster, not along a whole wall', () => {
    const g = new Graphics();
    hatch(g, flat, 10, 0, 0, 0.5, seeded(1));
    expect(g.context.instructions.length).toBeLessThanOrEqual(12);
  });
});
