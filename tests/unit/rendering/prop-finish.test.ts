import type { Graphics } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { isoBlock, isoCylinder, isoRoundShadow, isoShadow, withMaterial } from '../../../src/rendering/iso-draw';

/** How many drawing calls a builder makes, using a chainable stand-in for Graphics. */
const count = (build: (g: Graphics) => void): number => {
  let calls = 0;
  const g: object = new Proxy(
    {},
    {
      get: () => () => {
        calls++;
        return g;
      },
    },
  );
  build(g as Graphics);
  return calls;
};

describe('shared prop finish (barrel-level detail)', () => {
  it('adds panel seams and trim lines to a wide, tall block of any material', () => {
    const plain = count((g) => isoBlock(g, 0, 0, 1.2, 0.6, 0, 0.9, { colour: 0x8a5a2e }));
    for (const m of ['wood', 'metal', 'stone', 'fabric', 'plastic'] as const) {
      const finished = count((g) => withMaterial(m, () => isoBlock(g, 0, 0, 1.2, 0.6, 0, 0.9, { colour: 0x8a5a2e })));
      expect(finished).toBeGreaterThan(plain * 1.2);
    }
  });

  it('leaves glass plain and small blocks uncluttered', () => {
    const plain = count((g) => isoBlock(g, 0, 0, 1.2, 0.6, 0, 0.9, { colour: 0x88aacc }));
    const glass = count((g) => withMaterial('glass', () => isoBlock(g, 0, 0, 1.2, 0.6, 0, 0.9, { colour: 0x88aacc })));
    expect(glass - plain).toBeLessThanOrEqual(4); // a streak of reflected light (TD-416), no seams or trim
    const small = (m: 'metal' | null) =>
      count((g) => withMaterial(m, () => isoBlock(g, 0, 0, 0.1, 0.1, 0, 0.1, { colour: 0x888888 })));
    // No seams or trim on a block under 0.2 m tall: the material's own detail is all it gets.
    expect(small('metal') - small(null)).toBeLessThan(
      count((g) => withMaterial('metal', () => isoBlock(g, 0, 0, 1.2, 0.6, 0, 0.9, { colour: 0x888888 }))) - plain,
    );
  });

  it('draws cylinders (vases, pots, bins) with banded curved shading', () => {
    expect(count((g) => isoCylinder(g, 0, 0, 0, 0.2, 0.5, 0xb5653a))).toBeGreaterThan(20);
  });

  it('panels a long wall into regular sections', () => {
    const short = count((g) => withMaterial('stone', () => isoBlock(g, 0, 0, 1.2, 0.3, 0, 3, { colour: 0xc8c0b0 })));
    const long = count((g) => withMaterial('stone', () => isoBlock(g, 0, 0, 24, 0.3, 0, 3, { colour: 0xc8c0b0 })));
    expect(long).toBeGreaterThan(short * 1.5);
  });

  // Soft layers with a dark contact under it (TD-416).
  it('gives round props an elliptical cast shadow in place of the box one', () => {
    const [round, box] = [
      count((g) => isoRoundShadow(g, 0.2, 0.9)),
      count((g) => isoShadow(g, -0.2, -0.2, 0.2, 0.2, 0.9)),
    ];
    for (const calls of [round, box]) {
      expect(calls).toBeGreaterThan(4);
      expect(calls).toBeLessThan(24);
    }
  });

  it('draws no full ellipse across the body of a cylinder (its back half would show through)', () => {
    const ellipses: number[] = [];
    const g: object = new Proxy(
      {},
      {
        get:
          (_t, name) =>
          (...args: number[]) => {
            if (name === 'ellipse') ellipses.push(args[1] as number);
            return g;
          },
      },
    );
    isoCylinder(g as Graphics, 0, 0, 0, 0.44, 0.9, 0xcdbd98);
    const ys = ellipses.slice().sort((a, b) => a - b);
    const top = ys[0] as number;
    const bottom = ys[ys.length - 1] as number;
    // Only the shadow/base discs near the floor and the lid at the top: nothing in between.
    expect(ellipses.filter((y) => y > top + 0.05 && y < bottom - 0.12)).toEqual([]);
  });
});
