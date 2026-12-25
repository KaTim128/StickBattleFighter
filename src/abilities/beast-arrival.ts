type Vec2 = { x: number; y: number };

/** The floor a beast may stand on: the width by height box, or the circle inside it (the Colosseum). */
export interface FloorShape {
  readonly w: number;
  readonly h: number;
  readonly round?: { readonly cx: number; readonly cy: number; readonly radiusM: number };
}

/** Whether `p` is on the floor, at least `marginM` from whatever walls it in. */
export function onFloor(floor: FloorShape, p: Vec2, marginM: number): boolean {
  if (floor.round) return Math.hypot(p.x - floor.round.cx, p.y - floor.round.cy) <= floor.round.radiusM - marginM;
  return p.x >= marginM && p.y >= marginM && p.x <= floor.w - marginM && p.y <= floor.h - marginM;
}

/** The middle of the floor: where a beast that has met the boundary turns back to. */
export const floorCentre = (floor: FloorShape): Vec2 =>
  floor.round ? { x: floor.round.cx, y: floor.round.cy } : { x: floor.w / 2, y: floor.h / 2 };

/** Where an arriving beast appears, where it stops, and the way it runs (a unit vector pointing into the floor). Both points are on the floor. */
export interface BeastEntry {
  readonly from: Vec2;
  readonly to: Vec2;
  readonly inward: Vec2;
}

/** Sideways steps from the caster's own line, tried in order: beside them first, so it does not run through them. */
const OFFSETS_M = [1.8, -1.8, 3.6, -3.6, 0] as const;
/** The same on a round floor, as turns round its centre. */
const TURNS_RAD = [
  0.4,
  -0.4,
  0.65,
  -0.65,
  0.9,
  -0.9,
  0,
  1.2,
  -1.2,
  1.5,
  -1.5,
  1.9,
  -1.9,
  2.3,
  -2.3,
  2.7,
  -2.7,
  Math.PI,
] as const;
/** The beast needs this much clear floor in front of its stopping place to get away. */
const CLEAR_AHEAD_M = 2.5;

/** Entrances in the order to try them: along the edges nearest the caster first. */
function entries(caster: Vec2, floor: FloorShape, edgeM: number, runM: number): BeastEntry[] {
  const entry = (from: Vec2, inward: Vec2): BeastEntry => ({
    from,
    inward,
    to: { x: from.x + inward.x * runM, y: from.y + inward.y * runM },
  });
  if (floor.round) {
    const { cx, cy, radiusM } = floor.round;
    const toward = Math.atan2(caster.y - cy, caster.x - cx);
    return TURNS_RAD.map((turn) => {
      const out = { x: Math.cos(toward + turn), y: Math.sin(toward + turn) };
      const r = radiusM - edgeM;
      return entry({ x: cx + out.x * r, y: cy + out.y * r }, { x: -out.x, y: -out.y });
    });
  }
  const along = (v: number, len: number): number => Math.max(edgeM, Math.min(len - edgeM, v));
  return [
    { away: caster.x, inward: { x: 1, y: 0 }, at: (o: number) => ({ x: edgeM, y: along(caster.y + o, floor.h) }) },
    {
      away: floor.w - caster.x,
      inward: { x: -1, y: 0 },
      at: (o: number) => ({ x: floor.w - edgeM, y: along(caster.y + o, floor.h) }),
    },
    { away: caster.y, inward: { x: 0, y: 1 }, at: (o: number) => ({ x: along(caster.x + o, floor.w), y: edgeM }) },
    {
      away: floor.h - caster.y,
      inward: { x: 0, y: -1 },
      at: (o: number) => ({ x: along(caster.x + o, floor.w), y: floor.h - edgeM }),
    },
  ]
    .sort((a, b) => a.away - b.away)
    .flatMap((edge) => OFFSETS_M.map((o) => entry(edge.at(o), edge.inward)));
}

/** The entrance nearest the caster with a clear run onto the floor; the first choice if every one is cluttered. */
export function beastEntry(
  caster: Vec2,
  floor: FloorShape,
  edgeM: number,
  runM: number,
  blocked: (from: Vec2, to: Vec2) => boolean,
): BeastEntry {
  const all = entries(caster, floor, edgeM, runM);
  const clear = all.find((e) => {
    const ahead = { x: e.to.x + e.inward.x * CLEAR_AHEAD_M, y: e.to.y + e.inward.y * CLEAR_AHEAD_M };
    return !blocked(e.from, ahead);
  });
  return clear ?? all[0]!;
}
