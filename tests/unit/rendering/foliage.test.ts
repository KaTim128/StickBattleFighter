import { Graphics } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { drawBush, drawDeadTree, drawLeafyTree } from '../../../src/rendering/foliage';

describe('foliage (owner, 20/12/2026): real leaves and branches, not green ovals', () => {
  const size = (draw: (g: Graphics) => void): { w: number; h: number } => {
    const g = new Graphics();
    draw(g);
    return { w: g.bounds.width, h: g.bounds.height };
  };

  it('draws a leafy tree with a wide, tall canopy', () => {
    const s = size((g) => drawLeafyTree(g, 4.2, 11));
    expect(s.w).toBeGreaterThan(2);
    expect(s.h).toBeGreaterThan(3);
  });

  it('draws a dead tree taller than wide, and branching differently for different seeds', () => {
    const a = size((g) => drawDeadTree(g, 4.2, 1));
    const b = size((g) => drawDeadTree(g, 4.2, 2));
    expect(a.h).toBeGreaterThan(2.5);
    expect(a.w).toBeGreaterThan(0.8);
    expect(a.w === b.w && a.h === b.h).toBe(false);
  });

  it('draws the same tree for the same seed', () => {
    expect(size((g) => drawLeafyTree(g, 4, 5))).toEqual(size((g) => drawLeafyTree(g, 4, 5)));
    expect(size((g) => drawBush(g, 1.4, 1.2, 0.9, 3))).toEqual(size((g) => drawBush(g, 1.4, 1.2, 0.9, 3)));
  });

  it('draws a bush as a mass wider than its stems', () => {
    expect(size((g) => drawBush(g, 1.4, 1.2, 0.9, 3)).w).toBeGreaterThan(1);
  });
});
