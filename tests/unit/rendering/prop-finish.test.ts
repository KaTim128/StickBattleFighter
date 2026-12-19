import { Graphics } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { isoBlock, withMaterial } from '../../../src/rendering/iso-draw';

const count = (build: (g: Graphics) => void): number => {
  const g = new Graphics();
  build(g);
  return g.context.instructions.length;
};

describe('shared prop finish (barrel-level detail)', () => {
  it('adds panel seams and trim lines to a wide, tall block of any material', () => {
    const plain = count((g) => isoBlock(g, 0, 0, 1.2, 0.6, 0, 0.9, { colour: 0x8a5a2e }));
    for (const m of ['wood', 'metal', 'stone', 'fabric', 'plastic'] as const) {
      const finished = count((g) => withMaterial(m, () => isoBlock(g, 0, 0, 1.2, 0.6, 0, 0.9, { colour: 0x8a5a2e })));
      expect(finished).toBeGreaterThan(plain + 8);
    }
  });

  it('leaves glass plain and small blocks uncluttered', () => {
    const plain = count((g) => isoBlock(g, 0, 0, 1.2, 0.6, 0, 0.9, { colour: 0x88aacc }));
    expect(count((g) => withMaterial('glass', () => isoBlock(g, 0, 0, 1.2, 0.6, 0, 0.9, { colour: 0x88aacc })))).toBe(
      plain,
    );
    const tiny = count((g) => withMaterial('metal', () => isoBlock(g, 0, 0, 0.1, 0.1, 0, 0.1, { colour: 0x888888 })));
    expect(tiny).toBeLessThan(plain + 8);
  });
});
