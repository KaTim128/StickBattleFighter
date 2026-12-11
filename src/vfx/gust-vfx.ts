import type { Graphics } from 'pixi.js';
import type { Projectile } from '../abilities/ability-world';

type Point = { x: number; y: number };
type Project = (x: number, y: number, z?: number) => Point;

/**
 * Aerion's Gust Impact, drawn from the ability world's state: a compressed bolt of air in flight (a pointed lens with curling streaks and a trail of
 * wind lines), and the impact cocoon, a sharp, horizontally stretched wind vortex with pointed ends that wraps the target in several curved, swirling
 * layers. Flat vector shapes in the same units as the other ability art (one unit is about a metre).
 */

const AIR_DEEP = 0x6f9fd0;
const AIR_MID = 0xa9d4f8;
const AIR_LIGHT = 0xe4f4ff;

/** One impact cocoon: where it burst, which way the shot was travelling, and how old it is. */
export interface GustCocoon {
  readonly x: number;
  readonly y: number;
  readonly dirX: number;
  readonly dirY: number;
  ageS: number;
}

export const GUST_COCOON_LIFE_S = 0.62;

/** A lens (two curved sides meeting at pointed ends) in local coordinates: `a` along its length, `b` across it. */
function lens(
  g: Graphics,
  c: Point,
  ux: number,
  uy: number,
  half: number,
  wide: number,
  bulge: number,
  skew: number,
  sides: 'both' | 'top' | 'bottom',
): void {
  const at = (a: number, b: number): Point => ({ x: c.x + ux * a - uy * b, y: c.y + uy * a + ux * b });
  const A = at(-half, 0);
  const B = at(half, 0);
  const side = (s: number): void => {
    const c1 = at(-half * (0.4 - skew), s * wide * bulge);
    const c2 = at(half * (0.4 + skew), s * wide * bulge);
    g.moveTo(A.x, A.y).bezierCurveTo(c1.x, c1.y, c2.x, c2.y, B.x, B.y);
  };
  if (sides !== 'bottom') side(-1);
  if (sides !== 'top') side(1);
}

/** The compressed shot in flight. False for any other projectile. */
export function gustProjectile(g: Graphics, P: Project, p: Projectile, t: number): boolean {
  if (p.def.vfx !== 'gust-impact') return false;
  const z = p.z ?? 1.05;
  const c = P(p.x, p.y, z);
  const ahead = P(p.x + p.dir.x, p.y + p.dir.y, z);
  const ang = Math.atan2(ahead.y - c.y, ahead.x - c.x);
  const ux = Math.cos(ang);
  const uy = Math.sin(ang);
  // Wind lines streaming back along the path the bolt has flown, each a little apart and fading.
  p.trail.forEach((q, i) => {
    const k = (i + 1) / (p.trail.length + 1);
    const tc = P(q.x, q.y, z);
    const off = Math.sin(i * 2.3 + t * 30) * 0.12;
    g.moveTo(tc.x - ux * 0.5 * k - uy * off, tc.y - uy * 0.5 * k + ux * off)
      .lineTo(tc.x + ux * 0.1 - uy * off, tc.y + uy * 0.1 + ux * off)
      .stroke({ width: 0.03 + 0.03 * k, color: AIR_LIGHT, alpha: 0.5 * k, cap: 'round' });
  });
  // The air it displaces: a faint transparent lens round the bolt.
  g.poly([
    c.x - ux * 0.9,
    c.y - uy * 0.9,
    c.x - uy * 0.28,
    c.y + ux * 0.28,
    c.x + ux * 0.55,
    c.y + uy * 0.55,
    c.x + uy * 0.28,
    c.y - ux * 0.28,
  ]).fill({ color: AIR_MID, alpha: 0.14 });
  // The compressed core: a sharp lens, two curling layers inside it and a white heart.
  lens(g, c, ux, uy, 0.62, 0.2, 1.4, 0.12, 'both');
  g.stroke({ width: 0.05, color: AIR_MID, alpha: 0.85 });
  lens(g, c, ux, uy, 0.42, 0.14, 1.4, -0.1, 'top');
  g.stroke({ width: 0.04, color: AIR_LIGHT, alpha: 0.9 });
  lens(g, c, ux, uy, 0.34, 0.1, 1.2, 0.12, 'bottom');
  g.stroke({ width: 0.035, color: AIR_LIGHT, alpha: 0.8 });
  // A couple of streaks spiralling round the bolt as it flies.
  for (let i = 0; i < 2; i++) {
    const ph = t * 24 + i * Math.PI;
    const b = Math.sin(ph) * 0.17;
    g.moveTo(c.x - ux * 0.55 - uy * b, c.y - uy * 0.55 + ux * b)
      .lineTo(c.x + ux * 0.35 + uy * b, c.y + uy * 0.35 - ux * b)
      .stroke({ width: 0.03, color: AIR_LIGHT, alpha: 0.7, cap: 'round' });
  }
  g.ellipse(c.x + ux * 0.12, c.y + uy * 0.12, 0.16, 0.08).fill({ color: 0xffffff, alpha: 0.95 });
  return true;
}

/** The cocoons of wind where a gust landed: grow fast, hold, fade. */
export function drawGustCocoons(g: Graphics, P: Project, cocoons: readonly GustCocoon[], t: number): void {
  for (const c of cocoons) {
    const k = Math.min(1, c.ageS / GUST_COCOON_LIFE_S);
    const burst = 1 - (1 - Math.min(1, c.ageS / 0.14)) ** 3; // snaps open in the first moments
    const fade = (1 - k) ** 1.4;
    const mid = P(c.x, c.y, 1.0);
    const ahead = P(c.x + c.dirX, c.y + c.dirY, 1.0);
    const ang = Math.atan2(ahead.y - mid.y, ahead.x - mid.x);
    const ux = Math.cos(ang);
    const uy = Math.sin(ang);
    const long = (1.55 + 0.6 * k) * burst; // half length, metres: it keeps stretching as it fades
    // The distorted air: a soft, see-through fill, wider than the lines.
    lens(g, mid, ux, uy, long * 1.05, 0.95 * burst, 1.35, 0.0, 'both');
    g.fill({ color: AIR_MID, alpha: 0.2 * fade });
    // Four layers, each a curved lens that swirls on its own: sharp pointed ends, bulging sides.
    for (let i = 0; i < 4; i++) {
      const sc = 1 - i * 0.19;
      const skew = Math.sin(t * 9 + i * 1.7) * 0.18 + (i % 2 ? -0.16 : 0.16);
      const sides = i % 2 === 0 ? 'both' : i === 1 ? 'top' : 'bottom';
      lens(g, mid, ux, uy, long * sc, 0.9 * burst * sc, 1.35, skew, sides);
      g.stroke({
        width: 0.12 - i * 0.02,
        color: i === 0 ? AIR_DEEP : i === 3 ? 0xffffff : i === 1 ? AIR_MID : AIR_LIGHT,
        alpha: (0.9 - i * 0.1) * fade,
        cap: 'round',
        join: 'round',
      });
    }
    // The pointed tips flare outward and trailing wind lines streak back past the target along the push.
    for (const s of [-1, 1]) {
      const tip = { x: mid.x + ux * long * 1.08 * s, y: mid.y + uy * long * 1.08 * s };
      g.moveTo(tip.x, tip.y)
        .lineTo(tip.x + ux * 0.3 * s * burst, tip.y + uy * 0.3 * s * burst)
        .stroke({ width: 0.05, color: 0xffffff, alpha: 0.8 * fade, cap: 'round' });
    }
    for (let i = 0; i < 7; i++) {
      const b = (i - 3) * 0.13;
      const len = (0.5 + ((i * 37) % 10) / 14) * burst;
      const from = ((i * 53) % 10) / 12;
      g.moveTo(mid.x + ux * (long * 0.6 - from) - uy * b, mid.y + uy * (long * 0.6 - from) + ux * b)
        .lineTo(mid.x + ux * (long * 0.6 - from - len) - uy * b, mid.y + uy * (long * 0.6 - from - len) + ux * b)
        .stroke({ width: 0.028, color: AIR_LIGHT, alpha: 0.65 * fade, cap: 'round' });
    }
    g.ellipse(mid.x, mid.y, 0.45 * burst, 0.26 * burst).fill({
      color: 0xffffff,
      alpha: 0.55 * (1 - burst * 0.6) * fade,
    });
  }
}
