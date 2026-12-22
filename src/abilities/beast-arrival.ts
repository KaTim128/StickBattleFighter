type Vec2 = { x: number; y: number };

/** Where a beast that arrives from beyond the map stops, and the way it runs in (a unit vector pointing into the map). */
export interface BeastEntry {
  readonly to: Vec2;
  readonly inward: Vec2;
}

/** Sideways steps from the caster's own line, tried in order: beside them first, so it does not run through them. */
const OFFSETS_M = [1.8, -1.8, 3.6, -3.6, 0] as const;
/** The beast needs this much clear floor in front of its stopping place to get away from the edge. */
const CLEAR_AHEAD_M = 2.5;

/**
 * The entrance through the edge nearest the caster that has clear floor just inside it; the nearest edge beside the caster if every one is cluttered.
 */
export function beastEntry(
  caster: Vec2,
  size: { readonly w: number; readonly h: number },
  insideM: number,
  blocked: (from: Vec2, to: Vec2) => boolean,
): BeastEntry {
  const along = (v: number, len: number): number => Math.max(insideM, Math.min(len - insideM, v));
  const edges = [
    { away: caster.x, inward: { x: 1, y: 0 }, at: (o: number) => ({ x: insideM, y: along(caster.y + o, size.h) }) },
    {
      away: size.w - caster.x,
      inward: { x: -1, y: 0 },
      at: (o: number) => ({ x: size.w - insideM, y: along(caster.y + o, size.h) }),
    },
    { away: caster.y, inward: { x: 0, y: 1 }, at: (o: number) => ({ x: along(caster.x + o, size.w), y: insideM }) },
    {
      away: size.h - caster.y,
      inward: { x: 0, y: -1 },
      at: (o: number) => ({ x: along(caster.x + o, size.w), y: size.h - insideM }),
    },
  ].sort((a, b) => a.away - b.away);
  for (const edge of edges)
    for (const offset of OFFSETS_M) {
      const to = edge.at(offset);
      const ahead = { x: to.x + edge.inward.x * CLEAR_AHEAD_M, y: to.y + edge.inward.y * CLEAR_AHEAD_M };
      if (!blocked(to, ahead)) return { to, inward: edge.inward };
    }
  const first = edges[0]!;
  return { to: first.at(OFFSETS_M[0]), inward: first.inward };
}
