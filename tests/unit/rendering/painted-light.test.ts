import { Graphics } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { CHAIN_CAGE } from '../../../src/data/arenas/chain-cage';
import { COLOSSEUM } from '../../../src/data/arenas/colosseum';
import { OFFICE } from '../../../src/data/arenas/office';
import { buildFloorLight } from '../../../src/rendering/floor-light';
import { INK, paintFace, seeded, shade, vivid } from '../../../src/rendering/painted-light';

const flat = (u: number, v: number): { x: number; y: number } => ({ x: u, y: -v });
const drawn = (w: number, h: number): string => {
  const g = new Graphics();
  paintFace(g, flat, 0, w, 0, h, true, 1);
  const paths = g.context.instructions.map((i) => ('path' in i.data ? i.data.path.instructions : []));
  return JSON.stringify(paths.map((path) => path.map((step) => step.data)));
};

describe('painted light (TD-416)', () => {
  it('gives the same thing the same light every time, and another thing its own', () => {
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

  it('deepens colour in shade instead of greying it, and leans it to violet', () => {
    const parts = (c: number) => [(c >> 16) & 255, (c >> 8) & 255, c & 255] as const;
    const spread = (c: number) => (Math.max(...parts(c)) - Math.min(...parts(c))) / Math.max(...parts(c));
    const wood = 0xb98544;
    expect(spread(shade(wood, 0.6))).toBeGreaterThanOrEqual(spread(wood) * 0.95);
    const [r, , b] = parts(shade(0x808080, 0.6));
    expect(b).toBeGreaterThan(r);
    expect(Math.max(...parts(shade(wood, 0.6)))).toBeLessThan(Math.max(...parts(wood)));
  });

  it('makes a colour richer without touching greys', () => {
    expect(vivid(0x808080)).toBe(0x808080);
    expect((vivid(0xc04040) >> 16) & 255).toBeGreaterThan(0xc0);
    expect(vivid(0xc04040) & 255).toBeLessThan(0x40);
  });

  it('keeps the light and shade of a floor inside its walls', () => {
    for (const [name, arena] of Object.entries({ OFFICE, COLOSSEUM, CHAIN_CAGE })) {
      const { minX, minY, maxX, maxY } = buildFloorLight(arena, false).getLocalBounds();
      expect(maxX - minX, name).toBeGreaterThan(5);
      expect(Math.min(minX, minY), name).toBeGreaterThanOrEqual(-0.01);
      expect(maxX, name).toBeLessThanOrEqual(arena.widthM + 0.01);
      expect(maxY, name).toBeLessThanOrEqual(arena.heightM + 0.01);
    }
  });
});
