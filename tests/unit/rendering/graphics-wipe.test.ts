import { Graphics } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { wipe } from '../../../src/rendering/graphics-wipe';

describe('wipe', () => {
  it('clears a Graphics that holds shapes and leaves an empty one unmarked', () => {
    const g = new Graphics().rect(0, 0, 1, 1).fill(0xffffff);
    let updates = 0;
    g.context.on('update', () => updates++);
    wipe(g);
    expect(g.context.instructions.length).toBe(0);
    expect(updates).toBe(1);
    wipe(g);
    expect(updates).toBe(1); // already empty: Pixi is not told it changed
    g.context.translate(5, 0);
    wipe(g);
    g.rect(0, 0, 1, 1).fill(0xffffff);
    expect(g.context.bounds.minX).toBe(0); // the drawing transform is reset as a clear would
  });
});
