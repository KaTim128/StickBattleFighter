import type { ArenaLayout } from './arena-layout';

/** 4 vs 4: how far apart the fighters of one side stand in their line, metres. */
export const FORMATION_SPACING_M = 2.6;
/**
 * Where each side's fighters start in a big team fight: a line across each side's start, centred on it, perpendicular to the line between the two starts
 * (so on the Colosseum's horizontal line they stand one above the other). The first of each side stands on the layout's own start.
 */
export function formationStarts(
  arena: ArenaLayout,
  nLeft: number,
  nRight: number,
): { left: { x: number; y: number }[]; right: { x: number; y: number }[] } {
  const dx = arena.dummyStart.x - arena.playerStart.x;
  const dy = arena.dummyStart.y - arena.playerStart.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const line = (base: { x: number; y: number }, n: number) => {
    // The first fighter keeps the start itself; the rest alternate to either side of it.
    const out: { x: number; y: number }[] = [{ x: base.x, y: base.y }];
    for (let i = 1; i < n; i++) {
      const k = Math.ceil(i / 2) * (i % 2 ? 1 : -1) * FORMATION_SPACING_M;
      out.push({ x: base.x + nx * k, y: base.y + ny * k });
    }
    return out;
  };
  return { left: line(arena.playerStart, nLeft), right: line(arena.dummyStart, nRight) };
}
