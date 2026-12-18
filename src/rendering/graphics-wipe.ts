import type { Graphics } from 'pixi.js';

/**
 * Clear a Graphics for this frame's drawing, skipping the clear when it already holds nothing. Pixi marks a cleared Graphics as changed (bounds, geometry and
 * the batch it sits in) even when it was empty, and layers such as dodge trails, slashes and mine overlays are empty on most frames for each of eight fighters.
 */
export function wipe(g: Graphics): Graphics {
  if (g.context.instructions.length > 0) g.clear();
  else g.context.resetTransform();
  return g;
}
