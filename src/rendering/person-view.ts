import type { Graphics } from 'pixi.js';
import { type Node, PARTS, type Part, type Shape } from './person-shapes';
import { ISO_C, ISO_T } from './projection';

/** Draws a body of `person-shapes.ts` as rounded volumes, turned the way it faces and projected, under one outline round the whole of it. */

type Pt = { x: number; y: number };

const OUTLINE = 0x0b0a10;

/** The tones of a rounded body, shadow to highlight: how far toward the light (+) or shade (-), where it sits from the middle, and how wide (in radii). */
const TONES = [
  { light: -0.75, dx: 0, dy: 0, r: 1 },
  { light: -0.3, dx: -0.05, dy: -0.09, r: 0.9 },
  { light: 0, dx: -0.11, dy: -0.18, r: 0.77 },
  { light: 0.35, dx: -0.19, dy: -0.3, r: 0.55 },
  { light: 0.65, dx: -0.25, dy: -0.39, r: 0.34 },
  { light: 1, dx: -0.29, dy: -0.45, r: 0.15 },
] as const;

/** One tone along a part: a tapering band of round-ended strokes, offset from the middle of each section by its own size. */
function band(
  g: Graphics,
  spots: readonly (Pt & { r: number })[],
  tone: { readonly dx: number; readonly dy: number; readonly r: number },
  color: number,
  grow = 0,
): void {
  for (let i = 0; i < Math.max(1, spots.length - 1); i++) {
    const a = spots[i]!;
    const b = spots[i + 1] ?? a;
    const r = (a.r + b.r) / 2;
    const [ax, ay] = [a.x + a.r * tone.dx, a.y + a.r * tone.dy];
    g.moveTo(ax, ay)
      .lineTo(b.x + b.r * tone.dx + 0.001, b.y + b.r * tone.dy)
      .stroke({ width: (r * tone.r + grow) * 2, color, cap: 'round' });
  }
}

export function drawPerson(
  g: Graphics,
  shape: Shape,
  heading: number,
  colour: number,
  flash: number,
  alpha: number,
  tints: Partial<Record<Part, number>> = {},
): void {
  const hx = Math.cos(heading);
  const hy = Math.sin(heading);
  const world = (f: number, side: number) => ({ x: hx * f - hy * side, y: hy * f + hx * side });
  const at = (f: number, z: number, side: number): Pt => {
    const w = world(f, side);
    return { x: (w.x - w.y) * ISO_C, y: (w.x + w.y) * ISO_C * ISO_T - z };
  };
  const depth = (nodes: Node[]): number =>
    nodes.reduce((sum, [f, z, side]) => {
      const w = world(f, side);
      return sum + w.x + w.y + z * 0.35;
    }, 0) / nodes.length;
  const hideOf = (part: Part): number => {
    const own = tints[part] ?? colour;
    return flash > 0.01 ? towards(own, 0xffffff, flash * 0.75) : own;
  };
  const parts = [...PARTS]
    .sort((a, b) => depth(shape[a]) - depth(shape[b]))
    .map((part) => ({
      hide: hideOf(part),
      spots: fill(shape[part]).map(([f, z, side, r]) => ({ ...at(f, z, side), r })),
    }));
  // The outline goes under every part first, so no line is left where one joins another.
  for (const { spots } of parts) band(g, spots, { dx: 0, dy: 0, r: 1 }, OUTLINE, 0.026);
  for (const { spots, hide } of parts)
    for (const tone of TONES)
      band(
        g,
        spots,
        tone,
        tone.light > 0 ? towards(hide, 0xffffff, tone.light * 0.3) : towards(hide, 0x000000, -tone.light * 0.45),
      );
  g.alpha = alpha;
}

/** Balls close enough along the chain to read as one smooth body. */
function fill(nodes: Node[]): Node[] {
  const out: Node[] = [];
  for (let i = 0; i < nodes.length - 1; i++) {
    const a = nodes[i]!;
    const b = nodes[i + 1]!;
    const gap = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const steps = Math.max(1, Math.min(6, Math.ceil(gap / Math.max(0.05, Math.min(a[3], b[3]) * 0.6))));
    for (let k = 0; k < steps; k++) {
      const u = k / steps;
      out.push([
        a[0] + (b[0] - a[0]) * u,
        a[1] + (b[1] - a[1]) * u,
        a[2] + (b[2] - a[2]) * u,
        a[3] + (b[3] - a[3]) * u,
      ]);
    }
  }
  out.push(nodes[nodes.length - 1]!);
  return out;
}

function towards(a: number, b: number, k: number): number {
  const t = Math.min(1, Math.max(0, k));
  const ch = (shift: number) => Math.round(((a >> shift) & 255) * (1 - t) + ((b >> shift) & 255) * t) << shift;
  return ch(16) | ch(8) | ch(0);
}
