/**
 * Kahrok's net thrown over a fighter (owner, 23/12/2026): a rope mesh draped over the whole body, drawn from that fighter's own joints so it follows every
 * movement, with bands drawn tight round the trunk and limbs and stone weights hanging at the hem. It settles from the head downward as it takes hold.
 */
import type { Graphics } from 'pixi.js';
import type { SolvedSkeleton } from '../animation/skeleton';

interface Point {
  readonly x: number;
  readonly y: number;
}

const ROPE = 0xd8b878;
const ROPE_DARK = 0x2a1c10;
const STONE = 0x8f8a80;
/** Width of the mesh's openings, metres. */
const MESH_M = 0.2;

/** The convex outline round `discs` (centre and radius), anticlockwise in screen terms (Andrew's monotone chain). */
export function netOutline(discs: readonly { readonly at: Point; readonly r: number }[]): Point[] {
  const points: Point[] = [];
  for (const { at, r } of discs)
    for (let i = 0; i < 8; i++)
      points.push({ x: at.x + Math.cos((i * Math.PI) / 4) * r, y: at.y + Math.sin((i * Math.PI) / 4) * r });
  points.sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (o: Point, a: Point, b: Point): number => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const half = (list: readonly Point[]): Point[] => {
    const out: Point[] = [];
    for (const p of list) {
      while (out.length > 1 && cross(out[out.length - 2]!, out[out.length - 1]!, p) <= 0) out.pop();
      out.push(p);
    }
    out.pop();
    return out;
  };
  return [...half(points), ...half([...points].reverse())];
}

/** The part of the line `from + t·dir` inside the convex `outline`, or null if it misses it. */
export function clipToOutline(from: Point, dir: Point, outline: readonly Point[]): [Point, Point] | null {
  let lo = Number.NEGATIVE_INFINITY;
  let hi = Number.POSITIVE_INFINITY;
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i]!;
    const b = outline[(i + 1) % outline.length]!;
    // Inside is where the cross product of the edge and the point is not negative.
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const at = ex * (from.y - a.y) - ey * (from.x - a.x);
    const per = ex * dir.y - ey * dir.x;
    if (Math.abs(per) < 1e-9) {
      if (at < 0) return null;
    } else if (per > 0) lo = Math.max(lo, -at / per);
    else hi = Math.min(hi, -at / per);
  }
  if (lo >= hi) return null;
  return [
    { x: from.x + dir.x * lo, y: from.y + dir.y * lo },
    { x: from.x + dir.x * hi, y: from.y + dir.y * hi },
  ];
}

export function drawBodyNet(g: Graphics, s: SolvedSkeleton, headRadius: number, limbWidth: number, form: number): void {
  const pad = limbWidth * 1.8;
  const arms = [s.armBack, s.armFront, s.armBack2, s.armFront2].filter((a) => a !== undefined);
  const legs = [s.legBack, s.legFront];
  // The loose skirt spreads out on the floor either side of the feet.
  const floor = Math.max(s.legBack[2].y, s.legFront[2].y);
  const feet = (s.legBack[2].x + s.legFront[2].x) / 2;
  const outline = netOutline([
    { at: { x: feet - pad * 4, y: floor }, r: pad * 0.3 },
    { at: { x: feet + pad * 4, y: floor }, r: pad * 0.3 },
    { at: s.head, r: headRadius + pad * 0.8 },
    { at: s.chest, r: pad * 2.2 },
    { at: s.pelvis, r: pad * 1.5 },
    ...[...arms, ...legs].flatMap((limb) => [
      { at: limb[1]!, r: pad },
      { at: limb[2]!, r: pad },
    ]),
  ]);
  const top = Math.min(...outline.map((p) => p.y));
  const bottom = Math.max(...outline.map((p) => p.y));
  /** How far down the net has settled. */
  const hem = top + (bottom - top) * Math.min(1, form);
  const cord = (a: Point, b: Point, width: number): void => {
    if (a.y > hem && b.y > hem) return;
    const cut = (p: Point, q: Point): Point =>
      p.y <= hem ? p : { x: q.x + ((p.x - q.x) * (hem - q.y)) / (p.y - q.y), y: hem };
    const from = cut(a, b);
    const to = cut(b, a);
    g.moveTo(from.x, from.y)
      .lineTo(to.x, to.y)
      .stroke({ width: width * 2, color: ROPE_DARK, alpha: 0.55 * form, cap: 'round' });
    g.moveTo(from.x, from.y)
      .lineTo(to.x, to.y)
      .stroke({ width, color: ROPE, alpha: 0.95 * form, cap: 'round' });
  };
  // The mesh: two families of cords crossing diagonally, pinned to the body's middle so they ride with it.
  const mid = { x: (s.chest.x + s.pelvis.x) / 2, y: (s.chest.y + s.pelvis.y) / 2 };
  const thin = limbWidth * 0.24;
  const reach = Math.ceil((bottom - top + 2) / 2 / MESH_M);
  for (const lean of [1, -1])
    for (let k = -reach; k <= reach; k++) {
      const piece = clipToOutline(
        { x: mid.x + k * MESH_M * Math.SQRT2, y: mid.y },
        { x: lean * Math.SQRT1_2, y: Math.SQRT1_2 },
        outline,
      );
      if (piece) cord(piece[0], piece[1], thin);
    }
  // The hem cord round the outside.
  for (let i = 0; i < outline.length; i++) cord(outline[i]!, outline[(i + 1) % outline.length]!, thin * 1.6);
  // Where it has wound tight round him.
  const bands: [Point, Point, number][] = [
    [s.chest, s.pelvis, pad * 1.1],
    ...arms.map((a): [Point, Point, number] => [a[1]!, a[2]!, pad * 0.7]),
    ...legs.map((l): [Point, Point, number] => [l[1]!, l[2]!, pad * 0.7]),
  ];
  for (const [a, b, halfWidth] of bands) {
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const nx = (-(b.y - a.y) / len) * halfWidth;
    const ny = ((b.x - a.x) / len) * halfWidth;
    for (const k of [0.3, 0.7]) {
      const x = a.x + (b.x - a.x) * k;
      const y = a.y + (b.y - a.y) * k;
      cord({ x: x + nx, y: y + ny }, { x: x - nx, y: y - ny * 0.4 }, thin * 1.5);
    }
  }
  // Stone weights drag the hem: the lowest points and the two sides.
  if (form < 0.95) return;
  const lowest = [...outline].sort((a, b) => b.y - a.y);
  const sides = [...outline].sort((a, b) => a.x - b.x);
  for (const p of [lowest[0]!, lowest[2]!, sides[0]!, sides[sides.length - 1]!]) {
    g.circle(p.x, p.y, limbWidth * 0.42).fill(ROPE_DARK);
    g.circle(p.x, p.y, limbWidth * 0.3).fill(STONE);
  }
}
