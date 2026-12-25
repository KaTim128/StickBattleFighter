import type { Graphics } from 'pixi.js';
import type { Point } from '../core/oriented-rect';
import { INK, inkStroke, paintFace, SUN, vivid } from './painted-light';

export interface PrismLook {
  /** Faces turned towards the camera (south). */
  readonly front: number;
  /** Faces turned towards the right of the screen (the +x side, away from the light); default: the same as `front`. */
  readonly side?: number;
  readonly top: number;
  readonly edge: number;
  /** Outline width; 0 = no outline (the caller draws its own, e.g. a seamless wall). */
  readonly edgeWidth?: number;
  /** Fill opacity (glass). */
  readonly alpha?: number;
}

/**
 * Draw a block standing on the floor: its footprint `corners` (relative to the
 * graphics' origin, in order around it) raised `heightM` up the screen. Only the
 * sides facing the camera (+y) and the top are drawn, so any footprint works,
 * turned walls included.
 */
export function drawPrism(g: Graphics, corners: readonly Point[], heightM: number, look: PrismLook): Graphics {
  const n = corners.length;
  let area = 0;
  for (let i = 0; i < n; i++) {
    const p = corners[i]!;
    const q = corners[(i + 1) % n]!;
    area += p.x * q.y - q.x * p.y;
  }
  const outward = area > 0 ? 1 : -1; // y-down screen: positive area = clockwise
  for (let i = 0; i < n; i++) {
    const p = corners[i]!;
    const q = corners[(i + 1) % n]!;
    // Outward normal of edge p→q.
    const ny = -(q.x - p.x) * outward;
    if (ny <= 1e-6) continue;
    const nx = (q.y - p.y) * outward;
    g.poly([p.x, p.y, q.x, q.y, q.x, q.y - heightM, p.x, p.y - heightM]).fill({
      color: vivid(nx > 1e-6 ? (look.side ?? look.front) : look.front),
      alpha: look.alpha ?? 1,
    });
    if ((look.alpha ?? 1) > 0.6) {
      const l = Math.hypot(q.x - p.x, q.y - p.y);
      const [a, b] = p.x < q.x ? [p, q] : [q, p];
      paintFace(
        g,
        (u, v) => ({ x: a.x + ((b.x - a.x) * u) / l, y: a.y + ((b.y - a.y) * u) / l - v }),
        0,
        l,
        0,
        heightM,
        nx > 1e-6,
        1,
      );
      inkStroke(g, a, b, INK.weight, 0.8, 0.5, 0.8);
      if (look.edgeWidth !== 0) inkStroke(g, b, { x: b.x, y: b.y - heightM }, INK.weight * 0.6, 0.7, 0.7, 0.4);
    } else if (look.edgeWidth !== 0) g.stroke({ width: look.edgeWidth ?? 0.02, color: look.edge, alpha: 0.7 });
  }
  const top = corners.flatMap((p) => [p.x, p.y - heightM]);
  g.poly(top).fill({ color: vivid(look.top), alpha: look.alpha ?? 1 });
  if (look.edgeWidth !== 0) g.stroke({ width: look.edgeWidth ?? 0.02, color: look.edge, alpha: 0.8 });
  // The sun catches the near edges of the top.
  for (let i = 0; i < n; i++) {
    const [p, q] = [corners[i]!, corners[(i + 1) % n]!];
    if (-(q.x - p.x) * outward <= 1e-6) continue;
    g.moveTo(p.x, p.y - heightM)
      .lineTo(q.x, q.y - heightM)
      .stroke({ width: 0.018, color: SUN, alpha: ((q.y - p.y) * outward > 1e-6 ? 0.28 : 0.5) * (look.alpha ?? 1) });
  }
  return g;
}
