import type { Container } from 'pixi.js';
import type { YSortLayer } from './y-sort-layer';

/**
 * The wall occlusion rules, one set for every arena and game mode (owner, 20/11/2026). The camera looks in from the
 * south-east, so only walls to the south or east of a person can stand between the camera and them:
 * - a wall BEHIND a person (an east-west wall lying north of them, or a north-south wall lying west of them) never
 *   becomes transparent, and is always drawn behind them, never over them;
 * - a wall in front of them may fade (the `OcclusionFader`) when it hides them.
 * Presentation only; the arenas and the house feed their wall pieces through the same two functions.
 */
export interface WallRect {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

/**
 * How far past a person's position a wall piece may reach before it no longer counts as behind them, metres. None:
 * someone standing in a doorway is level with the wall's line, and the sections beside them are not behind them.
 */
export const BEHIND_M = 0;

/** Does this wall piece lie behind the person at `at`: it can never be between them and the camera. */
export function isBehindViewer(r: WallRect, at: { readonly x: number; readonly y: number }): boolean {
  const alongX = r.x1 - r.x0 >= r.y1 - r.y0;
  return alongX ? r.y1 <= at.y + BEHIND_M : r.x1 <= at.x + BEHIND_M;
}

/**
 * Can this wall piece not cover the person, seen from the south-east? True when it ends to their west or to their north. (Wider than `isBehindViewer`: the
 * tip of a wall running past a corner counts too, so both walls of a corner are held back together and the corner stays joined; owner, 25/12/2026.)
 */
const cannotCover = (r: WallRect, at: { readonly x: number; readonly y: number }): boolean =>
  r.x1 <= at.x || r.y1 <= at.y;

/** A person this far to the side of a wall piece (metres of x - y) is nowhere near it on screen, so their depth is no matter to it. */
const ASIDE_M = 3;
const beside = (r: WallRect, at: { readonly x: number; readonly y: number }): boolean =>
  at.x - at.y > r.x1 - r.y0 + ASIDE_M || at.x - at.y < r.x0 - r.y1 - ASIDE_M;

/** Between held pieces, so they keep their own order among themselves. */
const STEP = 1e-5;

export interface DepthViewer {
  readonly x: number;
  readonly y: number;
  /** The person's own depth key in the layer (their zIndex). */
  readonly z: number;
}

export interface WallPiece {
  readonly node: Container;
  readonly rect: WallRect;
}

/**
 * Holds wall pieces that lie behind a person just behind them in depth, every frame, so an opaque back wall is never
 * drawn over them (the sort keys of a long wall's far pieces can exceed a person's standing beside it). Pieces the
 * caller manages itself (the house's lifted front walls) are skipped.
 */
/** A standing prop's footprint and view, for the rule that keeps furniture behind the walls that hide it. */
export interface PropPiece {
  readonly node: Container;
  readonly rect: WallRect;
}

/**
 * Is this prop behind the wall piece, so that the wall can stand between it and the camera? True when the prop lies wholly on the far side of the wall
 * (north of an east-west wall, west of a north-south one), the two overlap along the camera's diagonal (the same x - y) and the wall is near enough in front
 * that its height can cover the prop (a wall of 2.5 m hides what stands up to about 7 m of x + y behind it).
 */
export function isBehindWall(prop: WallRect, wall: WallRect): boolean {
  const alongX = wall.x1 - wall.x0 >= wall.y1 - wall.y0;
  if (alongX ? prop.y1 > wall.y0 + 0.05 : prop.x1 > wall.x0 + 0.05) return false;
  const overlap = Math.min(prop.x1 - prop.y0, wall.x1 - wall.y0) - Math.max(prop.x0 - prop.y1, wall.x0 - wall.y1);
  if (overlap <= 0.05) return false;
  const gap = (wall.x0 + wall.x1 + wall.y0 + wall.y1) / 2 - (prop.x0 + prop.x1 + prop.y0 + prop.y1) / 2;
  return gap > 0 && gap < 7;
}

export class BackWallDepth {
  private readonly held = new Map<Container, YSortLayer>();

  /** Call every frame before the layer's own `update`... after it is fine too: it reads unbiased keys. */
  apply(
    layer: YSortLayer,
    pieces: readonly WallPiece[],
    viewers: readonly DepthViewer[],
    skip?: ReadonlySet<Container>,
    /**
     * Standing furniture (owner, 02/12/2026): a wall pushed behind the people must not drop behind the furniture that stands behind IT, so every prop
     * that this wall hides is pushed just behind the wall in turn (the keys alone cannot order a long wall against both people and furniture).
     */
    props: readonly PropPiece[] = [],
  ): void {
    for (const [node, l] of this.held) l.setBias(node, 0);
    this.held.clear();
    const lowest = new Map<Container, number>();
    const pushed = new Set<Container>();
    const byDepth = pieces
      .filter((p) => !skip?.has(p.node))
      .map((piece) => ({ piece, key: layer.keyOf(piece.node) }))
      .sort((a, b) => a.key - b.key);
    byDepth.forEach(({ piece, key }, i) => {
      // Held behind the people only when it is behind every one of them: a piece that is in front of someone must keep
      // its depth (and may fade for them), whatever it is behind for somebody else.
      if (!viewers.every((v) => cannotCover(piece.rect, v))) return;
      const near = viewers.filter((v) => !beside(piece.rect, v));
      if (near.length === 0) return;
      const ceiling = Math.min(...near.map((v) => v.z)) - 0.01 - (byDepth.length - i) * STEP;
      if (key <= ceiling) return;
      layer.setBias(piece.node, ceiling - key);
      this.held.set(piece.node, layer);
      pushed.add(piece.node);
      for (const prop of props) {
        if (!isBehindWall(prop.rect, piece.rect)) continue;
        const pk = layer.keyOf(prop.node);
        if (pk <= ceiling - 0.01) continue;
        lowest.set(prop.node, Math.min(lowest.get(prop.node) ?? 0, ceiling - 0.01 - pk));
      }
    });
    // A wall that stays where it is (in front of the people) still hides the furniture that stands behind it (owner, 17/12/2026): that furniture is drawn
    // just behind the wall, however its own sort key compares (a long wall's single key can sit behind a tall prop that is really beyond it).
    for (const piece of pieces) {
      if (skip?.has(piece.node) || pushed.has(piece.node)) continue;
      const key = layer.keyOf(piece.node);
      for (const prop of props) {
        if (!isBehindWall(prop.rect, piece.rect)) continue;
        const pk = layer.keyOf(prop.node);
        if (pk < key - 0.01) continue; // already drawn first
        lowest.set(prop.node, Math.min(lowest.get(prop.node) ?? 0, key - 0.01 - pk));
      }
    }
    for (const [node, by] of lowest) {
      layer.setBias(node, by);
      this.held.set(node, layer);
    }
  }

  clear(): void {
    for (const [node, l] of this.held) l.setBias(node, 0);
    this.held.clear();
  }
}
