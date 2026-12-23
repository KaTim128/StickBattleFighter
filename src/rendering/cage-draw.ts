/** Small drawing helpers for the Chain Cage's hall (`cage-view.ts`, `cage-surroundings.ts`): points are world metres, z up. */
import type { Graphics } from 'pixi.js';
import { iso } from './projection';

export type P3 = readonly [number, number, number];

export const quad = (points: readonly P3[]): number[] =>
  points.flatMap(([x, y, z]) => {
    const q = iso(x, y, z);
    return [q.x, q.y];
  });

export function seg(g: Graphics, a: P3, b: P3, width: number, color: number, alpha = 1): void {
  const p = iso(...a);
  const q = iso(...b);
  g.moveTo(p.x, p.y).lineTo(q.x, q.y).stroke({ width, color, alpha, cap: 'round' });
}

/** A hanging chain: links down from `top`. */
export function chain(g: Graphics, x: number, y: number, top: number, long: number): void {
  const p = iso(x, y, top);
  for (let d = 0; d < long; d += 0.2)
    g.ellipse(p.x, p.y + d + 0.1, d % 0.4 < 0.2 ? 0.07 : 0.035, 0.12).stroke({ width: 0.035, color: 0x777b83 });
}
