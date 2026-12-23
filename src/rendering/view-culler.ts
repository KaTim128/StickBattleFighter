import type { Container } from 'pixi.js';

/** The part of the arena on screen, in the arena view's own coordinates. */
export interface ViewRect {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

interface Entry {
  readonly node: Container;
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

/**
 * Stops arena objects that are off screen from being drawn (TD-370). Each object's outline is measured once; after that a frame costs a few comparisons
 * per object. Only `renderable` is touched, so the scene's own showing and hiding (`visible`, `alpha`) is left alone.
 */
export class ViewCuller {
  private readonly entries: Entry[] = [];

  constructor(nodes: Iterable<Container>) {
    for (const node of nodes) {
      const b = node.getLocalBounds();
      const { x: sx, y: sy } = node.scale;
      if (node.rotation === 0) {
        this.entries.push({
          node,
          minX: Math.min(b.minX * sx, b.maxX * sx),
          maxX: Math.max(b.minX * sx, b.maxX * sx),
          minY: Math.min(b.minY * sy, b.maxY * sy),
          maxY: Math.max(b.minY * sy, b.maxY * sy),
        });
      } else {
        const r = Math.hypot(Math.max(-b.minX, b.maxX) * sx, Math.max(-b.minY, b.maxY) * sy);
        this.entries.push({ node, minX: -r, maxX: r, minY: -r, maxY: r });
      }
    }
  }

  /** Draw only what reaches into `view`; objects are tested where they are now, so moved and thrown ones are followed. */
  apply(view: ViewRect): void {
    for (const e of this.entries) {
      const { x, y } = e.node.position;
      e.node.renderable =
        x + e.maxX >= view.minX && x + e.minX <= view.maxX && y + e.maxY >= view.minY && y + e.minY <= view.maxY;
    }
  }
}
