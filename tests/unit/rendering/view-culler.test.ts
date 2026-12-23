import { Container, Graphics } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { ViewCuller } from '../../../src/rendering/view-culler';

const box = (x: number, y: number): Container => {
  const node = new Container();
  node.addChild(new Graphics().rect(-10, -40, 20, 40).fill(0xffffff));
  node.position.set(x, y);
  return node;
};
const VIEW = { minX: 0, minY: 0, maxX: 100, maxY: 100 };

describe('view culling (TD-370)', () => {
  it('draws what reaches into the view and skips what does not', () => {
    const inside = box(50, 50);
    const poking = box(50, 130); // stands below the view but is tall enough to reach into it
    const outside = box(400, 50);
    new ViewCuller([inside, poking, outside]).apply(VIEW);
    expect([inside.renderable, poking.renderable, outside.renderable]).toEqual([true, true, false]);
  });

  it('follows an object that moves, and leaves visible alone', () => {
    const node = box(400, 50);
    node.visible = false;
    const culler = new ViewCuller([node]);
    culler.apply(VIEW);
    expect(node.renderable).toBe(false);
    node.position.set(50, 50);
    culler.apply(VIEW);
    expect([node.renderable, node.visible]).toEqual([true, false]);
  });
});
