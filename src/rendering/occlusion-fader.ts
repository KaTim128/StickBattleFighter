import type { Container } from 'pixi.js';
import { iso } from './projection';
import { isBehindViewer } from './wall-occlusion';

/**
 * Dynamic wall transparency (owner request 11/11/2026): any wall section,
 * door, pillar or tall prop drawn IN FRONT of a fighter (it depth-sorts after
 * the fighter, REQ-VIS-9) and overlapping the fighter on screen fades to a see-
 * through opacity, so punches, clashes, knockbacks and finishers stay visible.
 * Only the overlapping sections fade; the rest stay solid. Fades are smooth
 * (about 0.2 s) both ways to avoid flicker. Uses the real drawn bounds, so it
 * works for moving furniture too. Presentation only.
 */
export const OCCLUDED_ALPHA = 0.3;
/**
 * A large solid thing (a car, a platform, a long table) stays this opaque in front of a fighter (owner, 23/12/2026): any fainter and a fighter behind it
 * looks as if they had walked into it.
 */
export const BULKY_ALPHA = 0.6;
/** Footprint length from which a piece counts as large, metres. */
export const BULKY_SPAN_M = 1.5;
/** Seconds to fade fully in or out. */
export const FADE_S = 0.2;

export interface FadeTarget {
  readonly node: Container;
  /**
   * Where a wall stands, in world metres. A wall that does not lie south or east of the viewer (the camera looks
   * in from the south-east) can never be between the viewer and the camera, so it never fades (owner, 20/11/2026:
   * the back walls stay solid when the player walks up to them).
   */
  readonly rect?: { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number };
  /** How tall the wall is, metres: a lower wall hides people over a shorter reach (see `wallReachM`). Default: the tallest walls. */
  readonly wallHeightM?: number;
  /**
   * A piece of furniture (not a wall): its footprint in world metres and its top height. It only fades when it stands in front of the
   * viewer along the camera's line of sight (south-east of them) and the viewer is not standing on it (owner/master spec 7.1: a
   * fighter on or beside a bookshelf never fades it).
   */
  readonly furniture?: {
    readonly rect: { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number };
    readonly topM: number;
  };
  /** Its depth key (YSortLayer zIndex = feet y): larger draws in front. */
  depth(): number;
  /** A wall's outline on screen (see `wallOutline`), worked out once: walls never move. */
  readonly outline?: WallOutline;
}

export interface Viewer {
  readonly node: Container;
  depth(): number;
  /** Where the viewer stands in the world, metres (lets walls behind it stay solid). */
  readonly at?: { readonly x: number; readonly y: number };
  /** Height of the floor it stands on (on top of a bookshelf, say), metres. */
  readonly floorM?: number;
  /**
   * The body's own size (half width, height, lift off the floor, metres). With it the viewer's box is the body at the node's feet, so an effect drawn on or
   * round the figure (flames, glow, a beam) never widens what a wall must not cover (owner, 17/12/2026). Without it the node's drawn bounds are used.
   */
  readonly body?: { readonly halfW: number; readonly heightM: number; readonly liftM: number };
  /**
   * Points along the figure exactly as it was last drawn (its bones and head), in the same coordinates as `node.position` (owner, 18/12/2026: a wall fades
   * only when it covers the drawn body, never the empty space beside a stick figure). Without them the body's box stands in for the body.
   */
  readonly points?: readonly ScreenPt[];
  /**
   * The same points, worked out only when a wall section actually needs them (`points` wins when both are given). Sampling a drawn figure walks every bone
   * through Pixi's transforms, so with eight fighters and no tall wall near any of them (the Colosseum) it is skipped entirely.
   */
  readonly pointsOf?: () => readonly ScreenPt[];
}

/** A point on screen, in the fader's layer coordinates. */
export interface ScreenPt {
  readonly x: number;
  readonly y: number;
}

interface Box {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface FaderOptions {
  /** How see-through a blocking thing becomes (default OCCLUDED_ALPHA). */
  readonly occludedAlpha?: number;
  /** Grow the viewer's box by this many metres on each side, so things fade just before they hide it. */
  readonly grow?: number;
}

export class OcclusionFader {
  constructor(private readonly options: FaderOptions = {}) {}

  private readonly targets: FadeTarget[] = [];
  private readonly shapes = new Map<Container, Box>();
  private frame = 0;
  private readonly exempt = new Set<Container>();
  private readonly own = new Map<Container, number>();
  private forced: ReadonlySet<Container> = new Set();

  /** Never fade this node (e.g. an object carried overhead: it belongs to the fighter). */
  setExempt(node: Container, exempt: boolean): void {
    if (exempt) this.exempt.add(node);
    else this.exempt.delete(node);
  }

  private readonly carried = new Map<Container, Container>();

  /**
   * An object carried overhead (owner, 21/12/2026: a carried car hid the fighters beside its carrier). It stays solid for the one carrying it, so it still
   * reads as held, but fades like any prop in front of everybody else it covers on screen. Its drawn bounds decide, not its resting footprint: it is not
   * where it was placed. `null` puts it back to normal.
   */
  setCarried(node: Container, carrier: Container | null): void {
    if (carrier) this.carried.set(node, carrier);
    else this.carried.delete(node);
  }

  /** `occludedAlpha` overrides how see-through this one gets (tall furniture fades less than a wall). */
  /** These nodes are see-through whatever stands behind them (the front walls of the room the player is in). */
  setForced(nodes: ReadonlySet<Container>): void {
    this.forced = nodes;
  }

  add(
    node: Container,
    occludedAlpha?: number,
    rect?: FadeTarget['rect'],
    furniture?: FadeTarget['furniture'],
    wallHeightM?: number,
  ): void {
    this.targets.push({
      node,
      depth: () => node.zIndex,
      ...(rect ? { rect, outline: wallOutline(rect, wallHeightM ?? TALL_WALL_M) } : {}),
      ...(wallHeightM !== undefined ? { wallHeightM } : {}),
      // Furniture, platforms and big props are judged exactly like walls (owner, 20/12/2026): they fade only when their drawn outline really covers the figure.
      ...(furniture ? { furniture, outline: wallOutline(furniture.rect, furniture.topM) } : {}),
    });
    if (occludedAlpha !== undefined) this.own.set(node, occludedAlpha);
  }

  /** How many objects are currently faded (or fading) for visibility. */
  get fadedCount(): number {
    return this.targets.filter((t) => t.node.alpha < 0.999).length;
  }

  /** Is this node (partly) see-through right now? */
  isFaded(node: Container): boolean {
    return node.alpha < 0.999;
  }

  update(viewers: readonly Viewer[], dtS: number): void {
    // Compare in the parent's space (the world container), not on screen: a target's shape is
    // cached (furniture never changes shape) and moved by its position, so ~200 targets cost
    // little per frame (TD-045 performance). Shapes refresh every so often (door leaves swing).
    this.frame++;
    const refresh = this.frame % 30 === 0;
    // Shrink the fighter's box a little so a prop merely brushing its edge does not fade.
    const boxes = viewers
      .filter((v) => v.node.visible && v.node.alpha > 0.05)
      .map((v) => {
        const box = grown(
          v.body ? bodyBox(v.node, v.body) : inset(placed(v.node, v.node.getLocalBounds()), 0.08),
          this.options.grow ?? 0,
        );
        // What a wall must cover: the drawn body when the viewer gives it, else points spread over its box. Worked out on first use only.
        let body: { points: readonly ScreenPt[]; span: Box } | null = null;
        const bodyOf = () => {
          if (!body) {
            const given = v.points ?? v.pointsOf?.();
            const points = given && given.length > 0 ? given : boxPoints(box);
            body = { points, span: boundsOf(points) };
          }
          return body;
        };
        return { node: v.node, box, bodyOf, depth: v.depth(), at: v.at, floorM: v.floorM ?? 0 };
      });
    const step = dtS / FADE_S;
    for (const t of this.targets) {
      const node = t.node;
      if (!node.visible || node.destroyed) continue;
      let blocking = this.forced.has(node);
      if (!blocking && boxes.length > 0 && !this.exempt.has(node)) {
        const depth = t.depth();
        let local = this.shapes.get(node);
        if (!local || refresh) {
          const r = node.getLocalBounds();
          local = { minX: r.minX, minY: r.minY, maxX: r.maxX, maxY: r.maxY };
          this.shapes.set(node, local);
        }
        const b = placed(node, local);
        const carrier = this.carried.get(node);
        for (const v of boxes) {
          if (carrier) {
            if (v.node !== carrier && depth > v.depth && overlaps(b, v.box)) {
              blocking = true;
              break;
            }
            continue;
          }
          // A wall behind the viewer (north or west of it) cannot hide it, whatever its depth key says.
          if (t.rect && v.at && isBehindViewer(t.rect, v.at)) continue;
          if (t.furniture && v.at && !furnitureHides(t.furniture, v.at, v.floorM)) continue;
          // A wall section is judged on screen only (owner, 18/12/2026): it fades when it is drawn over the viewer AND its real drawn outline covers a real
          // share of the viewer's drawn body. Standing behind it, beside it or near it is never enough on its own: the body's box used to stand in for the
          // body, so a wall covering only empty space beside a stick figure (just past the wall's end) faded with the whole figure in plain view.
          if (t.outline) {
            // Once faded, the wall holds until it covers clearly less (BODY_RELEASE): a figure breathing on the edge must not make it flicker.
            if (depth <= v.depth) continue;
            const body = v.bodyOf();
            if (wallHides(t.outline, body.points, body.span, node.alpha < 0.999 ? BODY_RELEASE : BODY_COVER)) {
              blocking = true;
              break;
            }
            continue;
          }
          if (depth > v.depth && overlaps(b, v.box)) {
            blocking = true;
            break;
          }
        }
      }
      const goal = blocking ? (this.own.get(node) ?? this.options.occludedAlpha ?? OCCLUDED_ALPHA) : 1;
      const a = node.alpha;
      // Linear fade toward the goal: the whole way takes about FADE_S.
      node.alpha = a < goal ? Math.min(goal, a + step) : Math.max(goal, a - step);
    }
  }
}

/** The tallest walls (metres): the reach used when a wall's own height is not known. */
export const TALL_WALL_M = 2.6;

/**
 * Can this piece of furniture hide a person at `at` standing `floorM` above the floor? Only if it is on the camera's side of them (the
 * camera looks along (+1, +1) in world metres, so the piece must cross the line from the person toward the south-east) and they are not
 * standing on top of it. Beside or behind it, or on it, never.
 */
export function furnitureHides(
  f: NonNullable<FadeTarget['furniture']>,
  at: { readonly x: number; readonly y: number },
  floorM: number,
): boolean {
  if (floorM >= f.topM - 0.15) return false;
  // Standing on or inside the footprint is never being hidden by it.
  if (at.x > f.rect.x0 - 0.05 && at.x < f.rect.x1 + 0.05 && at.y > f.rect.y0 - 0.05 && at.y < f.rect.y1 + 0.05)
    return false;
  const R = 0.45; // about a body's half width
  const lo = Math.max(f.rect.x0 - R - at.x, f.rect.y0 - R - at.y);
  const hi = Math.min(f.rect.x1 + R - at.x, f.rect.y1 + R - at.y);
  return hi > 0.05 && hi > lo;
}

/**
 * Smallest share of the viewer's body (its drawn points) a wall must cover on screen before it counts as hiding them: a real part of the figure such as the
 * legs, the torso or the head, never a lone hand or the tips of the feet touching the wall's top edge.
 */
export const BODY_COVER = 0.1;
/** A wall already faded stays faded until it covers less than this share (hysteresis against flicker at BODY_COVER). */
export const BODY_RELEASE = 0.05;

/** A wall's drawn outline on screen (its footprint raised to its height: the convex hull of the eight corners) and that outline's bounds. */
export interface WallOutline {
  readonly poly: readonly [number, number][];
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
}

export function wallOutline(
  rect: { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number },
  heightM: number,
): WallOutline {
  const pts: [number, number][] = [];
  for (const z of [0, heightM])
    for (const [x, y] of [
      [rect.x0, rect.y0],
      [rect.x1, rect.y0],
      [rect.x1, rect.y1],
      [rect.x0, rect.y1],
    ] as const) {
      const p = iso(x, y, z);
      pts.push([p.x, p.y]);
    }
  const poly = hull(pts);
  const xs = poly.map((q) => q[0]);
  const ys = poly.map((q) => q[1]);
  return { poly, minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
}

/** The share (0..1) of these body points that the wall's outline covers on screen. */
export function wallCoverage(outline: WallOutline, points: readonly ScreenPt[]): number {
  if (points.length === 0) return 0;
  const poly = outline.poly;
  let inside = 0;
  for (const p of points) {
    if (p.x < outline.minX || p.x > outline.maxX || p.y < outline.minY || p.y > outline.maxY) continue;
    let sign = 0;
    let out = false;
    for (let i = 0; i < poly.length && !out; i++) {
      const a = poly[i] as [number, number];
      const b = poly[(i + 1) % poly.length] as [number, number];
      const c = (b[0] - a[0]) * (p.y - a[1]) - (b[1] - a[1]) * (p.x - a[0]);
      if (c === 0) continue;
      if (sign === 0) sign = Math.sign(c);
      else if (Math.sign(c) !== sign) out = true;
    }
    if (!out) inside++;
  }
  return inside / points.length;
}

/** Does the wall's outline cover at least `share` (BODY_COVER) of the body? `span` (the points' bounds) skips walls nowhere near it on screen. */
export function wallHides(
  outline: WallOutline,
  points: readonly ScreenPt[],
  span: Box = boundsOf(points),
  share = BODY_COVER,
): boolean {
  if (span.maxX < outline.minX || span.minX > outline.maxX || span.maxY < outline.minY || span.minY > outline.maxY)
    return false;
  return wallCoverage(outline, points) >= share;
}

/** Points spread evenly over a box (5 across, 9 down): the body for a viewer that does not give its drawn points. */
export function boxPoints(b: Box): ScreenPt[] {
  const out: ScreenPt[] = [];
  for (let i = 0; i < 5; i++)
    for (let j = 0; j < 9; j++)
      out.push({ x: b.minX + ((i + 0.5) / 5) * (b.maxX - b.minX), y: b.minY + ((j + 0.5) / 9) * (b.maxY - b.minY) });
  return out;
}

function boundsOf(points: readonly ScreenPt[]): Box {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY };
}

/** Convex hull (counter-clockwise in screen space) of a point set. */
function hull(points: [number, number][]): [number, number][] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: [number, number], a: [number, number], b: [number, number]): number =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const build = (list: [number, number][]): [number, number][] => {
    const h: [number, number][] = [];
    for (const q of list) {
      while (h.length >= 2 && cross(h[h.length - 2] as [number, number], h[h.length - 1] as [number, number], q) <= 0)
        h.pop();
      h.push(q);
    }
    h.pop();
    return h;
  };
  return [...build(p), ...build([...p].reverse())];
}

/** A node's local box moved to where it stands in its parent (scale and pivot included; rotation ignored). */
function placed(node: Container, local: Box): Box {
  const sx = node.scale.x;
  const sy = node.scale.y;
  const ox = node.position.x - node.pivot.x * sx;
  const oy = node.position.y - node.pivot.y * sy;
  const x0 = ox + local.minX * sx;
  const x1 = ox + local.maxX * sx;
  const y0 = oy + local.minY * sy;
  const y1 = oy + local.maxY * sy;
  return { minX: Math.min(x0, x1), maxX: Math.max(x0, x1), minY: Math.min(y0, y1), maxY: Math.max(y0, y1) };
}

/** The body's box on screen: centred on the node's feet, `halfW` wide each side, from the lifted feet up `heightM` (slightly inset like the drawn-bounds box). */
function bodyBox(node: Container, body: NonNullable<Viewer['body']>): Box {
  const w = body.halfW * 0.85;
  const feet = node.position.y - body.liftM;
  return { minX: node.position.x - w, maxX: node.position.x + w, minY: feet - body.heightM * 0.95, maxY: feet };
}

function inset(b: Box, k: number): Box {
  const w = (b.maxX - b.minX) * k;
  const h = (b.maxY - b.minY) * k * 0.5;
  return { minX: b.minX + w, minY: b.minY + h, maxX: b.maxX - w, maxY: b.maxY - h };
}

function grown(b: Box, m: number): Box {
  return { minX: b.minX - m, minY: b.minY - m, maxX: b.maxX + m, maxY: b.maxY + m };
}

function overlaps(a: Box, b: Box): boolean {
  return a.minX < b.maxX && a.maxX > b.minX && a.minY < b.maxY && a.maxY > b.minY;
}
