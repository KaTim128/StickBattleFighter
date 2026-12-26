import type { Graphics } from 'pixi.js';
import type { Lay } from '../rendering/figure3d/figure-pose';
import type { VolumeLayer, VolumeTones } from './volume-layer';

export type Pt = { x: number; y: number };
export type Project = (x: number, y: number, z?: number) => Pt;

/** The layers a magic circle is built on, from the floor up. */
export interface SealLayers {
  /** Flat paint on the floor, and light and lit bodies lying on it (both in world metres). */
  readonly floor: Graphics;
  readonly pool: VolumeLayer;
  /** Flat paint in the air, under the lit bodies there (projected points). */
  readonly paint: Graphics;
  /** Lit bodies behind the fighters and in front of them (projected points). */
  readonly rear: VolumeLayer;
  readonly air: VolumeLayer;
  /** A solid thing among the fighters; false while its model is not here. */
  readonly solid: (
    id: string,
    at: Pt & { depth: number },
    size: number,
    lay: Pick<Lay, 'angle' | 'roll' | 'yaw'>,
    alpha?: number,
  ) => boolean;
}

export interface SealLook {
  /** Points of the star, and how far it has turned. */
  readonly points: number;
  readonly turn: number;
  /** The floor's stain and how dark it is. */
  readonly ink: number;
  readonly dark: number;
  /** How much of the star and the runes has been drawn (0..1); the rest shows as a dim groove. */
  readonly drawn: number;
  readonly lit: VolumeTones;
  readonly dim: VolumeTones;
  readonly alpha: number;
  /** How brightly the ground inside glows (0..1). */
  readonly heat: number;
}

const TAU = Math.PI * 2;

/** Lines of light let into a surface: a dark cut, the glow it throws, its colour and its bright heart. */
export function inlay(
  g: Graphics,
  lines: readonly (readonly [Pt, Pt])[],
  wide: number,
  tones: VolumeTones,
  alpha: number,
): void {
  if (!lines.length || alpha <= 0.01) return;
  for (const [width, color, a] of [
    [3.4, tones.hot, 0.22],
    [1.7, tones.deep, 0.95],
    [1, tones.hot, 1],
    [0.42, tones.core, 1],
  ] as const) {
    for (const [p, q] of lines) g.moveTo(p.x, p.y).lineTo(q.x, q.y);
    g.stroke({ width: wide * width, color, alpha: a * alpha, cap: 'round' });
  }
}

/** A magic circle burnt into the floor: stained, glowing ground, two raised rims of light, a star between them and runes that wake one by one. */
export function drawFloorSeal(f: Graphics, pool: VolumeLayer, c: Pt, r: number, look: SealLook): void {
  const { points, turn, alpha, drawn, lit, dim } = look;
  const at = (a: number, q: number): Pt => ({ x: c.x + Math.cos(a) * q, y: c.y + Math.sin(a) * q });
  const w = Math.min(0.075, 0.022 + r * 0.01);
  const lines = { lit: [] as [Pt, Pt][], dim: [] as [Pt, Pt][] };
  f.circle(c.x, c.y, r).fill({ color: look.ink, alpha: look.dark * alpha });
  f.circle(c.x, c.y, r * 0.5).fill({ color: look.ink, alpha: look.dark * 0.6 * alpha });
  pool.light(c.x, c.y, r * 1.45, lit, (0.25 + 0.4 * look.heat) * alpha);
  pool.ring(c.x, c.y, r, 1, w * 2.6, lit, alpha, 0.2);
  pool.ring(c.x, c.y, r * 0.8, 1, w * 1.6, drawn < 1 ? dim : lit, alpha, 0.6);
  // The star, one stroke after another without lifting the hand.
  const step = Math.floor(points / 2) - (points % 2 ? 0 : 1);
  const strokes = Array.from({ length: points }, (_, i): [Pt, Pt] => {
    const from = points % 2 ? i * step : i;
    return [at(turn + (from / points) * TAU, r * 0.79), at(turn + ((from + step) / points) * TAU, r * 0.79)];
  });
  strokes.forEach(([a, b], i) => {
    const k = Math.min(1, Math.max(0, drawn * points - i));
    if (k < 1) lines.dim.push([a, b]);
    if (k <= 0) return;
    const tip = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
    lines.lit.push([a, tip]);
    if (k < 1) pool.light(tip.x, tip.y, 0.5, lit, alpha);
  });
  // Runes between the rims, turning the other way.
  const runes = Math.max(10, Math.round(r * 4));
  for (let i = 0; i < runes; i++) {
    const a = -turn * 0.7 + (i / runes) * TAU;
    const woken = drawn * runes >= i + 0.5;
    const into = woken ? lines.lit : lines.dim;
    const lean = ((i % 3) - 1) * 0.09;
    const [p, q] = [at(a, r * 0.85), at(a + lean / r, r * 0.95)];
    into.push([p, q]);
    const mid = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
    into.push([mid, at(a + (i % 2 ? 0.13 : -0.13) / r, r * (i % 2 ? 0.87 : 0.93))]);
  }
  inlay(f, lines.dim, w * 1.1, dim, 0.85 * alpha);
  inlay(f, lines.lit, w * 1.5, lit, alpha);
}
