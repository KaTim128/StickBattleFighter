import { Container, Graphics } from 'pixi.js';
import { fromBoxFrame } from '../core/oriented-rect';
import type { ArenaLayout, DoorSpec, FloorMark, Rect } from '../data/arenas/arena-layout';
import { kindOf } from '../data/objects/props';
import { buildCage } from './cage-view';
import { buildColosseum } from './colosseum-view';
import { DoorView } from './door-view';
import { buildFloorLight, buildFloorTones } from './floor-light';
import { graphicsDetail, LOW_ANIMATION_STEP_S } from './graphics-quality';
import { buildGround } from './ground-view';
import { buildHome, paintHomeWall } from './home-view';
import { face, faceQuad, isoBlock, shade, withMaterial } from './iso-draw';
import { type StillRun, stillRuns } from './painted-scenery';
import { drawPrism } from './prism';
import { FLOOR_MATRIX, iso } from './projection';
import { buildPropView, propFootOffset } from './prop-view';
import { buildRuinedCity } from './ruined-city-view';
import { buildShaolin } from './shaolin-view';
import { buildSkyline } from './skyline-view';
import { buildTokyo } from './tokyo-view';
import type { WallRect } from './wall-occlusion';
import { YSortLayer } from './y-sort-layer';

export interface ArenaView {
  /** Everything in world space (metres); the camera positions and scales it. */
  readonly world: Container;
  /** The scenery behind the fight that never changes, for `PaintedScenery`. */
  readonly still: readonly StillRun[];
  /** Props, walls and fighters, drawn in depth order (REQ-VIS-9). */
  readonly actors: YSortLayer;
  readonly doors: ReadonlyMap<string, DoorView>;
  /** Flat things on the floor, in world metres through the floor projection (VFX scorch marks, rings). */
  readonly floor: Container;
  readonly propCount: number;
  /** Standing props' views by their index in `arena.props`, so moving or broken props can follow the simulation. */
  readonly props: Map<number, Container>;
  /** The drawn blocks of each interior wall, by its index in `arena.interiorWalls` (cracks, holes). */
  readonly walls: readonly (readonly Container[])[];
  /** Interior wall sections and door sections that can stand in front of a fighter (wall transparency). */
  readonly occluders: Container[];
  /** Each occluder's footprint (wall blocks), or null (door sections): the shared wall rules need to know where it stands. */
  readonly occluderRects: readonly (WallRect | null)[];
  /** How tall each occluder's wall is, metres (the reach it can hide someone over). */
  readonly occluderHeights: readonly number[];
  /** Moves what animates on its own (Tokyo Streets' rain, ripples and flickering signs) by the real frame time; absent for arenas with nothing moving. */
  readonly update?: (dtS: number, shake?: number) => void;
  destroy(): void;
}

/**
 * Interior walls stand full height (owner, 11/11/2026: "a short wall makes the player think they can
 * jump over it"). In the 2.5D view a wall shows its face and the door is glass, so the doorway stays
 * easy to find (earlier the same day the walls were cut down to 0.8 m when the old view hid the door).
 */
export const INTERIOR_WALL_HEIGHT_M = 2.2;
/** Extra depth given to a cut-away house's walls when sorting (screen units, about a third of a metre of floor). */
const WALL_DEPTH_BIAS = 0.1;
/** Long walls are drawn in short blocks so fighters beside them still depth-sort correctly. */
const WALL_CHUNK_M = 0.5;
/** Back walls stand tall (they never hide the fight); front walls are cut to a low ledge. */
const BACK_WALL_M = 2.4;
const FRONT_LEDGE_M = 0.3;
/**
 * The outer walls' full height (owner, 13/11/2026: taller walls for a more enclosed arena, always
 * shown). The back walls stand solid; the front walls are faint glass with a faint top rail, so the
 * room stays readable and a fighter behind them is never hidden.
 */
const TALL_WALL_M = 4.5;
const FRONT_RISE_ALPHA = 0.12;
/** The front walls' solid top band (a rail that marks the enclosure without hiding the room). */
const FRONT_RAIL_M = 0.14;
const FRONT_RAIL_ALPHA = 0.3;
/** A light skirting board along the foot of interior walls. */
const SKIRTING = 0xd8d2c2;
const SKIRTING_M = 0.07;

/** A colour mixed toward white by `k` (0..1). */
function mixWhite(colour: number, k: number): number {
  const ch = (shift: number): number => {
    const c = (colour >> shift) & 255;
    return Math.round(c + (255 - c) * k);
  };
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

function floorLines(g: Graphics, r: Rect, spacing: number, planks: boolean, anchored = false): void {
  // Anchored (a cut-away house): the lines sit on a grid of the whole map, so two floors of the same tile size line up across a doorway and never show a seam.
  const first = (from: number): number => (anchored ? Math.ceil((from + 1e-6) / spacing) * spacing : from + spacing);
  if (!planks) for (let x = first(r.x0); x < r.x1 - 1e-6; x += spacing) g.moveTo(x, r.y0).lineTo(x, r.y1);
  for (let y = first(r.y0); y < r.y1 - 1e-6; y += spacing) g.moveTo(r.x0, y).lineTo(r.x1, y);
  if (planks) {
    // staggered plank ends
    const row0 = anchored ? Math.ceil((r.y0 - 1e-6) / spacing) : 0;
    for (let y = anchored ? row0 * spacing : r.y0, row = row0; y < r.y1; y += spacing, row++) {
      for (let x = (anchored ? Math.floor(r.x0 / 2.2) * 2.2 : r.x0) + (row % 2 ? 1.1 : 2.2); x < r.x1; x += 2.2)
        if (x > r.x0) g.moveTo(x, Math.max(y, r.y0)).lineTo(x, Math.min(r.y1, y + spacing));
    }
  }
}

/** Colour of an interior wall: the floor zone it borders may give it its own colour. */
function wallColour(arena: ArenaLayout, r: Rect): number {
  const zone = (arena.floorZones ?? []).find((z) => z.wall !== undefined && Math.abs(z.x0 - r.x1) < 0.05);
  return zone?.wall ?? arena.look.wall;
}

/** The part of a picture or light that lies on one block of a wall, drawn on the wall's room face (flat, so it never shifts when the camera does). */
function drawWallArt(
  g: Graphics,
  piece: NonNullable<ArenaLayout['wallArt']>[number],
  r: Rect,
  alongY: boolean,
  a0: number,
  a1: number,
  centre: { x: number; y: number },
): void {
  // The face the camera sees: the south face (y1) of an east-west wall, the east face (x1) of a north-south one.
  const at = (u: number, z: number) =>
    alongY ? iso(r.x1 - centre.x, u - centre.y, z) : iso(u - centre.x, r.y1 - centre.y, z);
  const quad = (u0: number, u1: number, z0: number, z1: number, colour: number, alpha = 1): void => {
    const lo = Math.max(u0, a0);
    const hi = Math.min(u1, a1);
    if (hi <= lo) return;
    const pts = [at(lo, z0), at(hi, z0), at(hi, z1), at(lo, z1)];
    g.poly(pts.flatMap((p) => [p.x, p.y])).fill({ color: colour, alpha });
  };
  const { u0, u1, z0, z1 } = piece;
  if (piece.kind === 'fitted') {
    paintHomeWall(quad, piece.finish ?? '', u0, u1, z0, z1);
    return;
  }
  if (piece.kind === 'sconce') {
    // A slim brushed-brass bar with a warm-white glow up and down the wall.
    const m = (u0 + u1) / 2;
    quad(m - 0.28, m + 0.28, z0 - 0.35, z1 + 0.35, 0xfff1c9, 0.22);
    quad(m - 0.09, m + 0.09, z0, z1, 0xd9b26a);
    quad(m - 0.05, m + 0.05, z0 + 0.05, z1 - 0.05, 0xfffbe6);
    return;
  }
  const [field, shapeA, shapeB] = piece.palette ?? [0xe9e2d4, 0xc9a86a, 0x8fa4b0];
  const frame = 0xb08d57;
  const f = 0.05;
  quad(u0 - f, u1 + f, z0 - f, z1 + f, frame);
  quad(u0, u1, z0, z1, 0xfbf8f1); // the mat
  const m = 0.06;
  quad(u0 + m, u1 - m, z0 + m, z1 - m, field);
  const w = u1 - u0;
  const h = z1 - z0;
  quad(u0 + w * 0.12, u0 + w * 0.55, z0 + h * 0.2, z0 + h * 0.7, shapeA);
  quad(u0 + w * 0.45, u0 + w * 0.88, z0 + h * 0.38, z0 + h * 0.86, shapeB, 0.9);
}

/**
 * Cut an interior wall (turned or not) into short blocks along its length, so
 * fighters beside it still depth-sort correctly. Each block is drawn as a prism
 * on its own footprint, so a turned wall shows its sloping face.
 */
function wallBlocks(
  r: Rect,
  top: number,
  front: number,
  heightM = INTERIOR_WALL_HEIGHT_M,
  doors: readonly DoorSpec[] = [],
  /** False for the wall over a door: it starts above the floor, so it has no skirting board or floor line. */
  onFloor = true,
  /** The other walls and the arena's own bounds: a wall end that runs into one of them is a join, not a free end, so it gets no outline. */
  joins: { readonly walls: readonly Rect[]; readonly bounds: { w: number; h: number } } = {
    walls: [],
    bounds: { w: Infinity, h: Infinity },
  },
  /** False for the wall over a door, which is always joined to wall on both sides. */
  endOutlines = true,
  /** A cut-away house (owner, 02/12/2026): faces away from the light are shaded and the wall top is a lighter cap, so walls read with depth and clean edges. */
  lit = false,
  /** False for the wall over a door: its ends are buried in the wall either side, so they must not show a shaded patch. */
  shadeSides = true,
  /** Pictures and wall lights on this wall's room face (see `ArenaLayout.wallArt`). */
  art: NonNullable<ArenaLayout['wallArt']> = [],
): { node: Container; footOffset: number; rect: WallRect }[] {
  const alongY = r.y1 - r.y0 >= r.x1 - r.x0;
  const length = alongY ? r.y1 - r.y0 : r.x1 - r.x0;
  const n = Math.max(1, Math.ceil(length / WALL_CHUNK_M - 1e-6));
  const blocks: { node: Container; footOffset: number; rect: WallRect }[] = [];
  for (let i = 0; i < n; i++) {
    const a0 = (alongY ? r.y0 : r.x0) + (length * i) / n;
    const a1 = (alongY ? r.y0 : r.x0) + (length * (i + 1)) / n;
    const local = alongY ? [r.x0, a0, r.x1, a1] : [a0, r.y0, a1, r.y1];
    const [lx0, ly0, lx1, ly1] = local as [number, number, number, number];
    const corners = [
      fromBoxFrame(r, lx0, ly0),
      fromBoxFrame(r, lx1, ly0),
      fromBoxFrame(r, lx1, ly1),
      fromBoxFrame(r, lx0, ly1),
    ];
    const centre = fromBoxFrame(r, (lx0 + lx1) / 2, (ly0 + ly1) / 2);
    const rel = corners.map((p) => iso(p.x - centre.x, p.y - centre.y));
    const c = new Container();
    c.label = 'interior-wall';
    const g = drawPrism(
      new Graphics(),
      rel,
      heightM,
      lit
        ? {
            front,
            side: shadeSides ? shade(front, 0.88) : front,
            top: shade(mixWhite(front, 0.6), 1),
            edge: 0x14181f,
            edgeWidth: 0,
          }
        : { front, top, edge: 0x14181f, edgeWidth: 0 },
    );
    // Seamless: outline and trim only the wall's long sides, never the joins between blocks.
    const hM = heightM;
    const long: [number, number][] = alongY
      ? [
          [1, 2],
          [3, 0],
        ]
      : [
          [0, 1],
          [2, 3],
        ];
    for (const [i, j] of long) {
      const p = rel[i]!;
      const q = rel[j]!;
      // The side nearer the camera shows its face: give it a skirting board and a floor line.
      if (onFloor && (p.y + q.y) / 2 > 0) {
        g.poly([p.x, p.y, q.x, q.y, q.x, q.y - SKIRTING_M, p.x, p.y - SKIRTING_M]).fill(SKIRTING);
        g.moveTo(p.x, p.y).lineTo(q.x, q.y).stroke({ width: 0.02, color: 0x14181f, alpha: 0.6 });
      }
      g.moveTo(p.x, p.y - hM)
        .lineTo(q.x, q.y - hM)
        .stroke({ width: 0.025, color: 0x14181f, alpha: 0.7 });
    }
    // The wall's two free ends get an outline too (owner, 01/12/2026: the end of a wall had none and read as a flat patch). Only a straight wall's
    // very first and last block: the joins between blocks stay seamless, and a curved wall (turned pieces) keeps its own seams hidden.
    if (!r.angleRad && endOutlines) {
      const ends: [number, number][] = [];
      if (i === 0) ends.push(alongY ? [0, 1] : [0, 3]);
      if (i === n - 1) ends.push(alongY ? [2, 3] : [1, 2]);
      for (const [i0, i1] of ends) {
        // An end that meets a doorway is the doorway's side: the wall carries on over the door, so no end outline up its whole height.
        const mid = { x: (corners[i0]!.x + corners[i1]!.x) / 2, y: (corners[i0]!.y + corners[i1]!.y) / 2 };
        const joined =
          mid.x <= 0.2 ||
          mid.y <= 0.2 ||
          mid.x >= joins.bounds.w - 0.2 ||
          mid.y >= joins.bounds.h - 0.2 ||
          joins.walls.some(
            (o) =>
              o !== r &&
              mid.x > Math.min(o.x0, o.x1) - 0.12 &&
              mid.x < Math.max(o.x0, o.x1) + 0.12 &&
              mid.y > Math.min(o.y0, o.y1) - 0.12 &&
              mid.y < Math.max(o.y0, o.y1) + 0.12 &&
              !(
                Math.abs(o.x0 - r.x0) < 1e-9 &&
                Math.abs(o.y0 - r.y0) < 1e-9 &&
                Math.abs(o.x1 - r.x1) < 1e-9 &&
                Math.abs(o.y1 - r.y1) < 1e-9
              ),
          );
        if (joined) continue;
        if (
          doors.some(
            (d) =>
              Math.hypot(mid.x - (d.x0 + d.x1) / 2, mid.y - (d.y0 + d.y1) / 2) <
              Math.max(d.x1 - d.x0, d.y1 - d.y0) / 2 + 0.3,
          )
        )
          continue;
        const p = rel[i0]!;
        const q = rel[i1]!;
        const edge = { width: 0.025, color: 0x14181f, alpha: 0.7 };
        g.moveTo(p.x, p.y - hM)
          .lineTo(q.x, q.y - hM)
          .stroke(edge); // along the top
        g.moveTo(p.x, p.y).lineTo(q.x, q.y).stroke(edge); // along the floor
        g.moveTo(p.x, p.y)
          .lineTo(p.x, p.y - hM)
          .stroke(edge); // up each corner
        g.moveTo(q.x, q.y)
          .lineTo(q.x, q.y - hM)
          .stroke(edge);
      }
    }
    for (const piece of art) drawWallArt(g, piece, r, alongY, a0, a1, centre);
    c.addChild(g);
    const at = iso(centre.x, centre.y);
    c.position.set(at.x, at.y);
    blocks.push({
      node: c,
      footOffset: Math.max(...rel.map((p) => p.y)),
      rect: {
        x0: Math.min(...corners.map((p) => p.x)),
        y0: Math.min(...corners.map((p) => p.y)),
        x1: Math.max(...corners.map((p) => p.x)),
        y1: Math.max(...corners.map((p) => p.y)),
      },
    });
  }
  return blocks;
}

/** Painted floor markings, in floor metres (drawn inside the floor layer). */
function drawFloorMarks(marks: readonly FloorMark[]): Graphics {
  const g = new Graphics();
  for (const m of marks) {
    const alpha = m.alpha ?? 1;
    if (m.kind === 'line') g.moveTo(m.x0, m.y0).lineTo(m.x1, m.y1).stroke({ width: m.widthM, color: m.colour, alpha });
    else if (m.kind === 'ring') {
      g.circle(m.cx, m.cy, m.r);
      if (m.fill) g.fill({ color: m.colour, alpha });
      else g.stroke({ width: m.widthM, color: m.colour, alpha });
    } else if (m.kind === 'box') {
      g.rect(m.x0, m.y0, m.x1 - m.x0, m.y1 - m.y0);
      if (m.fill) g.fill({ color: m.colour, alpha });
      else g.stroke({ width: m.widthM, color: m.colour, alpha });
    } else {
      // Diagonal stripes clipped to the box: each stripe is cut where it leaves the box.
      const w = m.x1 - m.x0;
      const h = m.y1 - m.y0;
      const step = m.widthM * 2;
      for (let k = -h; k < w; k += step) {
        const a = { x: m.x0 + Math.max(k, 0), y: m.y0 + Math.max(-k, 0) };
        const len = Math.min(w - Math.max(k, 0), h - Math.max(-k, 0));
        if (len <= 0) continue;
        const b = { x: a.x + len, y: a.y + len };
        g.moveTo(a.x, a.y).lineTo(b.x, b.y);
      }
      g.stroke({ width: m.widthM * 0.7, color: m.colour, alpha });
      g.rect(m.x0, m.y0, w, h).stroke({ width: m.widthM * 0.5, color: m.colour, alpha });
    }
  }
  return g;
}

/** Floor, floor zones, outer walls with windows, interior walls, doors and y-sorted props. */
export function buildArenaView(arena: ArenaLayout): ArenaView {
  const { widthM: w, heightM: h, wallThicknessM: t, look } = arena;
  const world = new Container();
  world.label = `world-${arena.id}`;
  // Everything flat on the floor is drawn in world metres through the floor projection (TD-045).
  const floorLayer = new Container();
  floorLayer.label = 'floor';
  floorLayer.setFromMatrix(FLOOR_MATRIX);
  world.addChild(floorLayer);

  // The ground carrying on beyond the arena (cosmetic only, behind everything).
  if (look.ground) world.addChildAt(buildGround(arena, look.ground), 0);
  // A daytime sky and city behind everything (cosmetic only).
  if (look.daylight) world.addChildAt(buildSkyline(arena), 0);

  // Tokyo Streets (owner, 18/12/2026): a night city behind the walls, lit shopfronts on them, a wet road and rain.
  const tokyo = look.neonStreet ? buildTokyo(arena) : null;
  if (tokyo) world.addChildAt(tokyo.backdrop, 0);
  // The Ruined City (owner, 20/12/2026): a muted daytime sky and far city, ruined buildings, a cracked road and creeping grass.
  const ruined = look.ruinedCity ? buildRuinedCity(arena) : null;
  if (ruined) world.addChildAt(ruined.backdrop, 0);

  // The Shaolin Training Garden (owner, 26/12/2026): misty mountains, a temple, water and planting in place of plain walls.
  const garden = look.monastery ? buildShaolin(arena) : null;
  if (garden) world.addChildAt(garden.backdrop, 0);

  // The House (owner, 26/12/2026): its own walls, windows, floors and garden.
  const home = look.modernHome ? buildHome(arena) : null;
  if (home) world.addChildAt(home.backdrop, 0);

  const cage = look.cage ? buildCage(arena) : null;
  if (cage) world.addChildAt(cage.back, 0);

  // The base floor (skipped when a floor zone already covers the whole room: no double overdraw).
  const covered = (arena.floorZones ?? []).some((z) => !z.polygon && z.x0 <= 0 && z.y0 <= 0 && z.x1 >= w && z.y1 >= h);
  // (The Colosseum's sandy ground reaches right under its wall, so the dark square box floor would only show as dark corners.)
  if (!covered && look.ground !== 'sand') floorLayer.addChild(new Graphics().rect(0, 0, w, h).fill(look.floor));
  if (look.floorLines !== null) {
    const lines = new Graphics();
    floorLines(lines, { x0: 0, y0: 0, x1: w, y1: h }, look.floorLineSpacingM, false);
    floorLayer.addChild(lines.stroke({ width: 0.03, color: look.floorLines }));
  }
  for (const z of arena.floorZones ?? []) {
    const zone = new Container();
    const shape = () =>
      z.polygon ? new Graphics().poly([...z.polygon]) : new Graphics().rect(z.x0, z.y0, z.x1 - z.x0, z.y1 - z.y0);
    zone.addChild(shape().fill(z.floor));
    if (z.lines !== null) {
      const lines = new Graphics();
      floorLines(lines, z, z.lineSpacingM, z.planks ?? false, look.cutawayM !== undefined);
      zone.addChild(lines.stroke({ width: 0.025, color: z.lines }));
      if (z.polygon) {
        // Lines are drawn over the bounds; the zone's outline trims them.
        const mask = shape().fill(0xffffff);
        zone.addChild(mask);
        lines.mask = mask;
      }
    }
    floorLayer.addChild(zone);
  }
  if (home) floorLayer.addChild(home.floor);
  floorLayer.addChild(buildFloorTones(arena));
  if (arena.floorMarks?.length) floorLayer.addChild(drawFloorMarks(arena.floorMarks));
  // Contact shadows (a cut-away house): a soft dark band on the floor along the foot of every wall, falling to the side away from the light (north-west),
  // so walls sit on the floor instead of floating over it.
  if (look.cutawayM !== undefined) {
    const shadows = new Graphics();
    for (const r of arena.interiorWalls ?? []) {
      if (r.hidden || r.angleRad) continue;
      const x0 = Math.min(r.x0, r.x1);
      const x1 = Math.max(r.x0, r.x1);
      const y0 = Math.min(r.y0, r.y1);
      const y1 = Math.max(r.y0, r.y1);
      for (const [d, a] of [
        [0.4, 0.05],
        [0.22, 0.06],
        [0.1, 0.07],
      ] as const)
        shadows.rect(x0, y0, x1 - x0 + d, y1 - y0 + d).fill({ color: 0x2a1c10, alpha: a });
    }
    floorLayer.addChild(shadows);
  }
  // Sunlight through the glass (owner, 10/12/2026): a soft bright slant of daylight falls from every pane across the floor, towards the south-east
  // (away from the sun, which stands to the north-west), so the light is the same everywhere along the windows.
  if (look.daylight && arena.glass) {
    const sunlight = new Graphics();
    const slant = 2.6;
    const reach = 3.6;
    for (const [a, b] of arena.glass.north) {
      sunlight.poly([a, 0, b, 0, b + slant, reach, a + slant, reach]).fill({ color: 0xffe9b8, alpha: 0.24 });
      sunlight
        .poly([a + 0.3, 0, b - 0.3, 0, b - 0.3 + slant * 0.6, reach * 0.6, a + 0.3 + slant * 0.6, reach * 0.6])
        .fill({ color: 0xfff4d8, alpha: 0.16 });
    }
    for (const [a, b] of arena.glass.west) {
      sunlight.poly([0, a, 0, b, reach, b + slant, reach, a + slant]).fill({ color: 0xffe9b8, alpha: 0.24 });
      sunlight
        .poly([0, a + 0.3, 0, b - 0.3, reach * 0.6, b - 0.3 + slant * 0.6, reach * 0.6, a + 0.3 + slant * 0.6])
        .fill({ color: 0xfff4d8, alpha: 0.16 });
    }
    floorLayer.addChild(sunlight);
  }

  // The Colosseum's own dressing: sand, dust and cracks on the stone (its walls follow below).
  const colosseum = arena.round ? buildColosseum(arena.round) : null;
  if (colosseum) floorLayer.addChild(colosseum.floor);

  if (cage) floorLayer.addChild(cage.floor);
  if (tokyo) floorLayer.addChild(tokyo.floor);
  if (ruined) {
    floorLayer.addChild(ruined.floor);
    world.addChildAt(ruined.decor, world.getChildIndex(floorLayer) + 1);
  }

  if (garden) {
    floorLayer.addChild(garden.floor);
    world.addChildAt(garden.decor, world.getChildIndex(floorLayer) + 1);
  }

  floorLayer.addChild(buildFloorLight(arena));

  // Rugs and other floor decals lie under everything that stands.
  for (const p of arena.props) if (kindOf(p.kind).decal) floorLayer.addChild(buildPropView(p));

  // Outer walls: the two at the back (north, west) stand tall with windows; the two in front are
  // cut down to a low ledge so they never hide the fight.
  const walls = new Graphics();
  // The Colosseum, the Chain Cage and the Shaolin garden bring their own boundary.
  const boxed = !arena.round && !cage && !garden && !home;
  // A cut-away arena has one low height all round and no windows; every other arena keeps the tall back walls.
  const backM = look.cutawayM ?? BACK_WALL_M;
  const cutaway = look.cutawayM !== undefined;
  if (boxed) {
    withMaterial('stone', () =>
      isoBlock(walls, -t, -t, w + t, 0, 0, backM, { colour: look.wall, top: look.wallEdge, edge: 0.4 }),
    );
    withMaterial('stone', () =>
      isoBlock(walls, -t, 0, 0, h + t, 0, backM, { colour: look.wall, top: look.wallEdge, edge: 0.4 }),
    );
    for (const win of cutaway ? [] : (arena.windows ?? [])) {
      const at = face.left(0);
      faceQuad(walls, at, win.x0, 0.9, win.x1, 2.0)
        .fill({ color: 0xbfe6ff, alpha: 0.9 })
        .stroke({ width: 0.04, color: 0xf2f6fa });
      for (let x = win.x0 + 1.2; x < win.x1 - 0.1; x += 1.2)
        faceQuad(walls, at, x - 0.03, 0.9, x + 0.03, 2.0).fill(0xf2f6fa);
      faceQuad(walls, at, win.x0 + 0.15, 1.75, win.x0 + 0.6, 1.95).fill({ color: 0xffffff, alpha: 0.45 }); // glint
    }
    // Skirting along the back walls' room faces.
    if (!cutaway) {
      faceQuad(walls, face.left(0), 0, 0, w, SKIRTING_M).fill(SKIRTING);
      faceQuad(walls, face.right(0), 0, 0, h, SKIRTING_M).fill(shade(SKIRTING, 0.85));
    }
  }
  // Floor-to-ceiling glass on the back walls: slim white frames, a faint sunset tint and a reflection, over solid cream wall between panes.
  if (arena.glass && boxed) {
    const top = arena.glass.heightM;
    const rail = 0xf3efe8;
    const drawWall = (
      at: (u: number, v: number) => { x: number; y: number },
      length: number,
      spans: readonly (readonly [number, number])[],
    ): void => {
      // Solid wall above the rim wherever there is no glass.
      let u = 0;
      for (const [a, b] of [...spans].sort((p, q) => p[0] - q[0])) {
        if (a > u) faceQuad(walls, at, u, 0, a, top).fill(look.wall);
        u = b;
      }
      if (length > u) faceQuad(walls, at, u, 0, length, top).fill(look.wall);
      for (const [a, b] of spans) {
        faceQuad(walls, at, a, 0.05, b, top - 0.05).fill({ color: 0xcfe6f2, alpha: look.daylight ? 0.1 : 0.2 }); // the glass
        if (look.daylight)
          faceQuad(walls, at, a, top * 0.55, b, top - 0.05).fill({ color: 0x9fd0f2, alpha: 0.1 }); // a faint blue at the head
        else faceQuad(walls, at, a, 0.05, b, top * 0.45).fill({ color: 0xffc98a, alpha: 0.08 }); // the sunset warming the lower half
        const streak = Math.min(1.2, (b - a) * 0.3);
        walls
          .poly([
            ...[
              at(a + 0.3, 0.3),
              at(a + 0.3 + streak, 0.3),
              at(a + 0.3 + streak + 0.5, top - 0.4),
              at(a + 0.3 + 0.5, top - 0.4),
            ].flatMap((p) => [p.x, p.y]),
          ])
          .fill({ color: 0xffffff, alpha: 0.12 });
        // Frames: sill, head rail, and a mullion every 1.6 m, with posts at both ends.
        faceQuad(walls, at, a, 0, b, 0.08).fill(rail);
        faceQuad(walls, at, a, top - 0.1, b, top).fill(rail);
        const n = Math.max(1, Math.round((b - a) / 1.6));
        for (let i = 0; i <= n; i++) {
          const m = a + ((b - a) * i) / n;
          faceQuad(walls, at, m - 0.045, 0, m + 0.045, top).fill(rail);
        }
      }
      // The head rail runs the whole wall, so glass and wall read as one frame.
      faceQuad(walls, at, 0, top, length, top + 0.06).fill(shade(look.wall, 0.92));
    };
    drawWall(face.left(0), w, arena.glass.north);
    drawWall(face.right(0), h, arena.glass.west);
  }
  world.addChild(walls);
  const front = new Graphics();
  if (boxed) {
    withMaterial('stone', () =>
      isoBlock(front, -t, h, w + t, h + t, 0, FRONT_LEDGE_M, { colour: look.wall, top: look.wallEdge, edge: 0.4 }),
    );
    withMaterial('stone', () =>
      isoBlock(front, w, -t, w + t, h, 0, FRONT_LEDGE_M, { colour: look.wall, top: look.wallEdge, edge: 0.4 }),
    );
  }

  // The upper walls: the back walls extend upwards behind the room; the front walls rise over it.
  const backRise = new Graphics();
  world.addChildAt(backRise, world.getChildIndex(walls) + 1);
  const frontRise = new Graphics();
  const wallLook = { colour: look.wall, top: look.wallEdge, edge: 0.4 };
  if (boxed && cutaway && arena.glass) {
    // Glass over the low front rim (owner, 02/12/2026): the south and east outer walls rise to the height of the back walls in clear glass, so the house
    // reads as one enclosed building; faint enough that nothing behind it is hidden, with slim white frames like the back walls' glass.
    const top = arena.glass.heightM;
    // The glass stands directly on the low rim (no gap between them) and carries a solid wall band along its head, like the back walls' head rail.
    const bottom = FRONT_LEDGE_M;
    const rail = 0xf3efe8;
    const drawGlass = (at: (u: number, v: number) => { x: number; y: number }, length: number): void => {
      faceQuad(frontRise, at, 0, bottom, length, top).fill({ color: 0xcfe6f2, alpha: 0.13 });
      faceQuad(frontRise, at, 0, bottom, length, bottom + (top - bottom) * 0.4).fill({
        color: look.daylight ? 0xfff6dc : 0xffc98a,
        alpha: 0.05,
      });
      for (let x = 0.8; x < length - 1; x += 3.4) {
        frontRise
          .poly([
            ...[at(x, bottom + 0.2), at(x + 0.7, bottom + 0.2), at(x + 1.3, top - 0.3), at(x + 0.6, top - 0.3)].flatMap(
              (p) => [p.x, p.y],
            ),
          ])
          .fill({ color: 0xfff4d8, alpha: 0.16 });
      }
      const n = Math.max(1, Math.round(length / 1.6));
      for (let i = 0; i <= n; i++) {
        const m = (length * i) / n;
        faceQuad(frontRise, at, m - 0.04, bottom, m + 0.04, top).fill({ color: rail, alpha: 0.7 });
      }
      faceQuad(frontRise, at, 0, top - 0.09, length, top).fill({ color: rail, alpha: 0.8 });
      faceQuad(frontRise, at, 0, bottom, length, bottom + 0.06).fill({ color: rail, alpha: 0.8 });
    };
    drawGlass(face.left(h + t / 2), w);
    drawGlass(face.right(w + t / 2), h);
    // The head band: a short, thin solid wall along the top of the glass (as thick as the house's inner walls, 0.2 m, not the 0.5 m rim), centred on the glass
    // plane and carried round the corner as one continuous block.
    const BAND_M = 0.2;
    const half = 0.1;
    const south = h + t / 2;
    const east = w + t / 2;
    // (A little see-through, so a fighter walking along the front is never cut by it.)
    const band = { ...wallLook, alpha: 0.72 };
    isoBlock(frontRise, -t, south - half, east + half, south + half, top - BAND_M, top + 0.04, band);
    isoBlock(frontRise, east - half, -t, east + half, south - half, top - BAND_M, top + 0.04, band);
  }
  if (boxed && !cutaway) {
    withMaterial('stone', () => isoBlock(backRise, -t, -t, w + t, 0, BACK_WALL_M, TALL_WALL_M, wallLook));
    withMaterial('stone', () => isoBlock(backRise, -t, 0, 0, h + t, BACK_WALL_M, TALL_WALL_M, wallLook));
    const glass = { colour: look.wall, top: look.wallEdge, edge: 0.6, alpha: FRONT_RISE_ALPHA };
    isoBlock(frontRise, -t, h, w + t, h + t, FRONT_LEDGE_M, TALL_WALL_M, glass);
    isoBlock(frontRise, w, -t, w + t, h, FRONT_LEDGE_M, TALL_WALL_M, glass);
    const rail = { colour: look.wall, top: look.wallEdge, edge: 0.5, alpha: FRONT_RAIL_ALPHA };
    isoBlock(frontRise, -t, h, w + t, h + t, TALL_WALL_M - FRONT_RAIL_M, TALL_WALL_M, rail);
    isoBlock(frontRise, w, -t, w + t, h, TALL_WALL_M - FRONT_RAIL_M, TALL_WALL_M, rail);
  }

  if (tokyo) world.addChildAt(tokyo.facades, world.getChildIndex(backRise) + 1);
  if (ruined) world.addChildAt(ruined.buildings, world.getChildIndex(backRise) + 1);

  if (home) world.addChildAt(home.back, world.getChildIndex(backRise) + 1);
  if (garden) world.addChildAt(garden.back, world.getChildIndex(backRise) + 1);

  // A Graphics cannot hold children, so the Colosseum's wall layers sit in the world beside the others.
  if (colosseum) world.addChildAt(colosseum.back, world.getChildIndex(backRise) + 1);

  // Everything so far lies or stands behind the fight; all but the crowd, the signs and the puddles stays as it is.
  const still = stillRuns(
    world,
    new Set([...(tokyo?.moving ?? []), ...(cage?.moving ?? []), ...(garden?.moving ?? [])]),
    floorLayer,
  );

  const actors = new YSortLayer();
  world.addChild(actors.container);
  world.addChild(front); // the low front ledges draw over everything standing inside the room
  if (colosseum) world.addChild(colosseum.front);
  if (cage) world.addChild(cage.front);
  if (garden) world.addChild(garden.front);
  if (home) world.addChild(home.front);
  world.addChild(frontRise);
  if (tokyo) world.addChild(tokyo.rain); // the rain falls over everything in the street
  if (garden) world.addChild(garden.air);
  const props = new Map<number, Container>();
  arena.props.forEach((p, i) => {
    if (kindOf(p.kind).decal) return;
    const view = buildPropView(p);
    props.set(i, view);
    actors.add(view, propFootOffset(p, arena.props));
  });

  const occluders: Container[] = [];
  const occluderRects: (WallRect | null)[] = [];
  const occluderHeights: number[] = [];
  const wallNodes: Container[][] = [];
  for (const r of arena.interiorWalls ?? []) {
    const nodes: Container[] = [];
    if (r.hidden) {
      wallNodes.push(nodes);
      continue;
    }
    for (const b of wallBlocks(
      r,
      arena.round ? 0xe3cf9f : look.ruinedCity ? 0xaaa597 : 0xf4f0ea,
      r.colour ?? wallColour(arena, r),
      r.heightM,
      arena.doors,
      true,
      { walls: arena.interiorWalls ?? [], bounds: { w, h } },
      true,
      cutaway,
      true,
      (arena.wallArt ?? []).filter(
        (a) =>
          a.face === (r.y1 - r.y0 >= r.x1 - r.x0 ? 'east' : 'south') &&
          Math.abs(a.at - (r.y1 - r.y0 >= r.x1 - r.x0 ? (r.x0 + r.x1) / 2 : (r.y0 + r.y1) / 2)) < 0.05,
      ),
    )) {
      // In the cut-away house a wall draws a touch nearer than its footprint says, so a plant or a wardrobe standing just behind it is
      // always covered by it and never pokes through (owner, 02/12/2026).
      actors.add(b.node, b.footOffset + (look.cutawayM !== undefined ? WALL_DEPTH_BIAS : 0));
      occluders.push(b.node);
      occluderRects.push(b.rect);
      occluderHeights.push(r.heightM ?? INTERIOR_WALL_HEIGHT_M);
      nodes.push(b.node);
    }
    wallNodes.push(nodes);
  }

  const doors = new Map<string, DoorView>();
  for (const spec of arena.doors ?? []) {
    const view = new DoorView(spec, spec.wallHeightM ?? INTERIOR_WALL_HEIGHT_M);
    doors.set(spec.id, view);
    floorLayer.addChild(view.floor); // mats lie on the floor
    for (const part of view.parts) {
      actors.add(part.node, part.footOffset);
      occluders.push(part.node);
      // A door section stands where its doorway is, so it fades by the same line-of-sight rule as a wall (it used to fade for anyone whose picture overlapped it).
      occluderRects.push({ x0: spec.x0, y0: spec.y0, x1: spec.x1, y1: spec.y1 });
      occluderHeights.push(spec.wallHeightM ?? INTERIOR_WALL_HEIGHT_M);
    }
    // No wall is built over the doorway (owner, 17/12/2026): the door itself rises to the height of the wall around it (see `DoorView`).
  }

  let ambientS = 0;
  return {
    world,
    still,
    actors,
    floor: floorLayer,
    walls: wallNodes,
    doors,
    propCount: arena.props.length,
    props,
    occluders,
    occluderRects,
    occluderHeights,
    ...(tokyo || garden
      ? {
          update: (dtS: number) => {
            // Arena detail Low drops the rain and the drifting petals; Animation Low moves the ambient scenery 15 times a second instead of every frame.
            const { arenaDetail, animation } = graphicsDetail();
            if (tokyo) tokyo.rain.visible = arenaDetail !== 'low';
            if (garden) garden.air.visible = arenaDetail !== 'low';
            ambientS += dtS;
            if (animation === 'low' && ambientS < LOW_ANIMATION_STEP_S) return;
            tokyo?.update(ambientS);
            garden?.update(ambientS);
            ambientS = 0;
          },
        }
      : {}),
    // The Chain Cage's crowd.
    ...(cage ? { update: cage.update } : {}),
    destroy() {
      for (const d of doors.values()) d.destroy();
      actors.destroy();
      world.destroy({ children: true });
      cage?.destroy();
    },
  };
}
