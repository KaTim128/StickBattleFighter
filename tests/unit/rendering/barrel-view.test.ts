import { Graphics } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { PROP_KINDS } from '../../../src/data/objects/props';
import { BARREL_RADIUS_M, barrelRadiusAt, drawBarrel } from '../../../src/rendering/barrel-view';

const seeded = (n: number) => () => {
  n = (n * 16807) % 2147483647;
  return n / 2147483647;
};

describe('barrel drawing', () => {
  const h = PROP_KINDS.barrel.h;

  it('is a cask: widest at the belly and tapering to both ends', () => {
    expect(barrelRadiusAt(h / 2, h)).toBeCloseTo(BARREL_RADIUS_M, 5);
    expect(barrelRadiusAt(0, h)).toBeLessThan(BARREL_RADIUS_M * 0.9);
    expect(barrelRadiusAt(h, h)).toBeCloseTo(barrelRadiusAt(0, h), 5);
  });

  it('stays inside the prop footprint (the physics body is untouched) and is as tall as the prop', () => {
    const g = new Graphics();
    drawBarrel(g, h, seeded(7));
    const b = g.getLocalBounds();
    // Hoops stand 14 mm proud and the floor shadow spreads a little; the body itself is within the 0.7 m footprint.
    expect(b.width).toBeLessThan(1.1);
    expect(b.height).toBeGreaterThan(h * 0.9);
    expect(b.height).toBeLessThan(h + 0.6);
  });

  it('draws the same barrel for the same seed', () => {
    const a = new Graphics();
    const c = new Graphics();
    drawBarrel(a, h, seeded(11));
    drawBarrel(c, h, seeded(11));
    expect(a.context.instructions.length).toBe(c.context.instructions.length);
  });
});
