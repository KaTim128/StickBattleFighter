import { Graphics } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { drawPortal } from '../../../src/vfx/rift-gateway';

/** Owner, 26/12/2026: every rift portal has one look. Whatever its width against its height, it is drawn round the place it stands. */
describe('a rift portal is drawn where it stands', () => {
  it.each([
    [0.5, 1],
    [1.4, 0.7],
    [0.9, 0.9],
  ])('%f by %f', (rx, ry) => {
    const g = new Graphics();
    drawPortal(g, 12, -7, rx, ry, 1, 0.4);
    const b = g.getLocalBounds();
    expect((b.minX + b.maxX) / 2).toBeCloseTo(12, 0);
    expect((b.minY + b.maxY) / 2).toBeCloseTo(-7, 0);
    expect((b.maxX - b.minX) / (b.maxY - b.minY)).toBeCloseTo(rx / ry, 0);
  });
});
