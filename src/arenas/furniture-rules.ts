import type { ArenaLayout, Rect } from '../data/arenas/arena-layout';
import { footprint, type HomeArt, type PropPlacement } from '../data/objects/props';
import { type Facing, wallSide } from '../rendering/furniture-facing';

/**
 * The permanent furniture rules (owner, 02/12/2026): furniture near a wall has its BACK to the wall and its FRONT into the room, and nothing
 * ever faces directly into a wall. The orientation is calculated from the walls, never typed in by hand, so every piece added to a house
 * follows the rule: `orientAgainstWalls` turns every fronted piece that stands within reach of a wall round to put its back to it, and
 * `frontIntoWall` finds any piece (hand-placed or not) whose front is within reach of a wall, which the layout tests must find empty.
 */

/** A piece stands "against" a wall when the gap between them is at most this (metres). */
export const AGAINST_WALL_M = 0.7;
/** A front is "into a wall" when a wall is this close in front of it. */
export const FRONT_CLEAR_M = 0.45;

const OPPOSITE: Readonly<Record<Facing, Facing>> = { n: 's', s: 'n', e: 'w', w: 'e' };

/**
 * The house art kinds that have a front, so they get turned to put their back to a wall. Symmetrical pieces (tables, rugs, lamps, plants) and
 * chairs (which face the table they are used with) are not turned.
 */
export const FRONTED_ART = new Set([
  'sofa',
  'armchair',
  'tv-console',
  'bookshelf',
  'cupboard',
  'wardrobe',
  'chest',
  'counter',
  'sink',
  'stove',
  'fridge',
  'basin',
  'toilet',
  'bathtub',
  'bed',
  'nightstand',
  'desk',
  'shelf',
  'bench',
  'artwork',
]);
/** The modern home's pieces that have a front. */
const FRONTED_HOME: ReadonlySet<HomeArt> = new Set<HomeArt>([
  'sofa',
  'sofa-left',
  'sofa-right',
  'tub-chair',
  'bed',
  'nightstand',
  'wardrobe',
  'console',
  'bookcase',
  'desk',
  'vanity',
  'bath',
  'toilet',
  'fridge',
  'oven-tower',
  'counter',
  'counter-coffee',
  'counter-plain',
  'sink',
  'hob',
]);
/** The office's physical kinds that have a front. */
export const FRONTED_KINDS = new Set([
  'cabinet',
  'bookshelf',
  'sofa',
  'printer',
  'phone-booth',
  'snack-shelf',
  'vending-machine',
  'kitchen-counter',
  'water-dispenser',
  'drawer-unit',
]);

/** True for a piece whose front matters. */
export function hasFront(p: PropPlacement): boolean {
  if (p.home) return FRONTED_HOME.has(p.home);
  return p.house ? FRONTED_ART.has(p.house.kind) : FRONTED_KINDS.has(p.kind);
}

/** The walls of a layout as rectangles: its inner walls, and four slabs for the outer boundary. */
export function wallRects(arena: Pick<ArenaLayout, 'widthM' | 'heightM' | 'interiorWalls'>): Rect[] {
  const w = arena.widthM;
  const h = arena.heightM;
  const big = 6;
  return [
    ...(arena.interiorWalls ?? []).filter((r) => !r.hidden),
    { x0: -big, y0: -big, x1: w + big, y1: 0 },
    { x0: -big, y0: h, x1: w + big, y1: h + big },
    { x0: -big, y0: -big, x1: 0, y1: h + big },
    { x0: w, y0: -big, x1: w + big, y1: h + big },
  ];
}

const rectOf = (p: PropPlacement): Rect => {
  const f = footprint(p);
  return { x0: p.x - f.w / 2, y0: p.y - f.d / 2, x1: p.x + f.w / 2, y1: p.y + f.d / 2 };
};

/** Turn every fronted piece that stands against a wall so its back is to the wall; everything else is left as placed. */
export function orientAgainstWalls(props: readonly PropPlacement[], walls: readonly Rect[]): PropPlacement[] {
  return props.map((p) => {
    if (!hasFront(p) || (p.elevationM ?? 0) > 0) return p;
    const side = wallSide(rectOf(p), walls, AGAINST_WALL_M);
    return side ? { ...p, facing: OPPOSITE[side] } : p;
  });
}

/** The pieces whose front faces a wall that is within `FRONT_CLEAR_M` of them (empty when every piece is placed correctly). */
export function frontIntoWall(props: readonly PropPlacement[], walls: readonly Rect[]): string[] {
  const out: string[] = [];
  for (const p of props) {
    if (!hasFront(p) || (p.elevationM ?? 0) > 0) continue;
    const r = rectOf(p);
    const facing: Facing = p.facing ?? 's';
    const probe: Rect =
      facing === 's'
        ? { x0: r.x0 + 0.05, x1: r.x1 - 0.05, y0: r.y1, y1: r.y1 + FRONT_CLEAR_M }
        : facing === 'n'
          ? { x0: r.x0 + 0.05, x1: r.x1 - 0.05, y0: r.y0 - FRONT_CLEAR_M, y1: r.y0 }
          : facing === 'e'
            ? { x0: r.x1, x1: r.x1 + FRONT_CLEAR_M, y0: r.y0 + 0.05, y1: r.y1 - 0.05 }
            : { x0: r.x0 - FRONT_CLEAR_M, x1: r.x0, y0: r.y0 + 0.05, y1: r.y1 - 0.05 };
    if (walls.some((w) => w.x1 > probe.x0 && w.x0 < probe.x1 && w.y1 > probe.y0 && w.y0 < probe.y1))
      out.push(`${p.home ?? p.house?.kind ?? p.kind}@${p.x.toFixed(2)},${p.y.toFixed(2)} faces a wall (${facing})`);
  }
  return out;
}
