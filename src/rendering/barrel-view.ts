import type { Graphics } from 'pixi.js';
import { shade } from './iso-draw';
import { ISO_T, iso } from './projection';

/** A barrel is drawn from this footprint radius (m); the belly is the widest part, the ends taper by `BELLY`. */
export const BARREL_RADIUS_M = 0.33;
const BELLY = 0.13;
const STAVES = 9;
const HOOPS: readonly (readonly [z: number, halfM: number])[] = [
  [0.07, 0.04],
  [0.29, 0.03],
  [0.71, 0.03],
  [0.93, 0.04],
];
const STEEL = 0x4a4d57;
const WOODS: readonly number[] = [0x9a6434, 0x8a5a2e, 0xa06c3c];

/** Radius of the barrel at height `z` (m): widest at the middle, tapering to both ends like a coopered cask. */
export function barrelRadiusAt(z: number, h: number): number {
  const k = (2 * z) / h - 1;
  return BARREL_RADIUS_M * (1 - BELLY * k * k);
}

/** Light from the upper left: the brightest stave is just left of centre, the right edge falls into shade. */
function lightAt(s: number): number {
  const k = (s + 0.45) / 1.45;
  return Math.min(1.12, Math.max(0.5, 0.62 + 0.5 * (1 - k * k)));
}

/** A point on the barrel's front surface at height `z` and sideways fraction `s` (-1 left edge, 1 right edge). */
function surface(z: number, h: number, s: number, grow = 0): { x: number; y: number } {
  const r = barrelRadiusAt(z, h) + grow;
  const c = iso(0, 0, z);
  return { x: c.x + r * s, y: c.y + r * ISO_T * Math.sqrt(Math.max(0, 1 - s * s)) };
}

const flat = (pts: readonly { x: number; y: number }[]): number[] => pts.flatMap((p) => [p.x, p.y]);
const SAMPLES = 8;

/** A band of the front surface between two heights and two sideways fractions, following the barrel's curve. */
function patch(g: Graphics, h: number, z0: number, z1: number, s0: number, s1: number, grow = 0): Graphics {
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i <= SAMPLES; i++) pts.push(surface(z1, h, s0 + ((s1 - s0) * i) / SAMPLES, grow));
  for (let i = SAMPLES; i >= 0; i--) pts.push(surface(z0, h, s0 + ((s1 - s0) * i) / SAMPLES, grow));
  return g.poly(flat(pts));
}

/** A line down the barrel at sideways fraction `s` from `z0` to `z1`, following the belly. */
function stave(g: Graphics, h: number, s: number, z0: number, z1: number): Graphics {
  const n = 10;
  g.moveTo(surface(z0, h, s).x, surface(z0, h, s).y);
  for (let i = 1; i <= n; i++) {
    const p = surface(z0 + ((z1 - z0) * i) / n, h, s);
    g.lineTo(p.x, p.y);
  }
  return g;
}

/**
 * The barrel (owner 18/12/2026: "realistic cylindrical shape, wooden staves, visible rims, shading and shadows").
 * Local origin is the footprint centre. Drawing only: the physics body is the prop's own footprint and is untouched.
 */
export function drawBarrel(g: Graphics, h: number, rng: () => number): void {
  const wood = WOODS[Math.floor(rng() * WOODS.length)] ?? WOODS[0]!;
  const base = iso(0, 0, 0);
  // Cast shadow on the floor, soft and offset away from the light, with a tight dark contact ring.
  g.ellipse(base.x + 0.1, base.y + 0.05, 0.5, 0.5 * ISO_T).fill({ color: 0x0a0806, alpha: 0.1 });
  g.ellipse(base.x + 0.06, base.y + 0.03, 0.41, 0.41 * ISO_T).fill({ color: 0x0a0806, alpha: 0.16 });
  g.ellipse(base.x, base.y + 0.01, 0.34, 0.34 * ISO_T).fill({ color: 0x0a0806, alpha: 0.28 });

  // The staves: each its own tone and its own shading across the curve, with a dark seam between neighbours.
  const edges: number[] = [];
  for (let i = 0; i <= STAVES; i++) edges.push(Math.sin(-Math.PI / 2 + (Math.PI * i) / STAVES));
  for (let i = 0; i < STAVES; i++) {
    const s0 = edges[i]!;
    const s1 = edges[i + 1]!;
    const tone = 0.93 + rng() * 0.14;
    patch(g, h, 0, h, s0, s1).fill(shade(wood, lightAt((s0 + s1) / 2) * tone));
    // Grain: two long lines and, now and then, a knot.
    for (const f of [0.3, 0.68]) {
      const s = s0 + (s1 - s0) * f;
      stave(g, h, s, 0.02 + rng() * 0.1, h - 0.02 - rng() * 0.1).stroke({
        width: 0.006,
        color: shade(wood, 0.55),
        alpha: 0.35,
      });
    }
    if (rng() < 0.4) {
      const k = surface(0.15 + rng() * (h - 0.3), h, (s0 + s1) / 2);
      g.ellipse(k.x, k.y, 0.018, 0.028).fill({ color: shade(wood, 0.45), alpha: 0.7 });
    }
  }
  for (let i = 1; i < STAVES; i++) stave(g, h, edges[i]!, 0, h).stroke({ width: 0.01, color: 0x2a1809, alpha: 0.55 });
  // Weathering: a soft shade towards the foot and a few pale scuffs.
  patch(g, h, 0, 0.1, -1, 1).fill({ color: 0x1c1208, alpha: 0.25 });
  for (let i = 0; i < 14; i++) {
    const p = surface(0.08 + rng() * (h - 0.16), h, -0.8 + rng() * 1.5);
    g.ellipse(p.x, p.y, 0.005 + rng() * 0.008, 0.02 + rng() * 0.03).fill({
      color: rng() < 0.5 ? 0x3a2412 : 0xd2a06a,
      alpha: 0.3,
    });
  }

  // The steel hoops: a dark shadow under each, the band itself lit like the staves, rivets and a bright top edge.
  for (const [zf, half] of HOOPS) {
    const z = zf * h;
    patch(g, h, z - half - 0.03, z - half + 0.005, -1, 1).fill({ color: 0x1c1208, alpha: 0.28 });
    for (let i = 0; i < SAMPLES; i++) {
      const s0 = -1 + (2 * i) / SAMPLES;
      const s1 = -1 + (2 * (i + 1)) / SAMPLES;
      patch(g, h, z - half, z + half, s0, s1, 0.014).fill(shade(STEEL, lightAt((s0 + s1) / 2) * 1.05));
    }
    const top = [];
    for (let i = 0; i <= SAMPLES; i++) top.push(surface(z + half * 0.55, h, -1 + (2 * i) / SAMPLES, 0.015));
    g.moveTo(top[0]!.x, top[0]!.y);
    for (const q of top.slice(1)) g.lineTo(q.x, q.y);
    g.stroke({ width: 0.008, color: 0xb9bdc8, alpha: 0.55 });
    for (const s of [-0.55, -0.1, 0.4]) {
      const q = surface(z, h, s, 0.016);
      g.circle(q.x, q.y, 0.011).fill(shade(STEEL, 1.5));
      g.circle(q.x + 0.003, q.y + 0.003, 0.006).fill({ color: 0x15161a, alpha: 0.6 });
    }
    // A rust run under one rivet.
    const run = surface(z - half, h, -0.1, 0.014);
    g.moveTo(run.x, run.y)
      .lineTo(run.x + 0.006, run.y + 0.07)
      .stroke({ width: 0.016, color: 0x7a4a2a, alpha: 0.4 });
  }

  // The head: the stave ends as a lighter rim, a recessed lid with a shadow crescent on the lit side, plank seams and a bung.
  const top = iso(0, 0, h);
  const rt = barrelRadiusAt(h, h);
  g.ellipse(top.x, top.y, rt, rt * ISO_T)
    .fill(shade(wood, 1.2))
    .stroke({ width: 0.014, color: 0x2a1809, alpha: 0.7 });
  const rl = rt * 0.86;
  g.ellipse(top.x, top.y, rl, rl * ISO_T).fill(shade(wood, 0.62));
  g.ellipse(top.x + 0.01, top.y + 0.007, rl - 0.004, (rl - 0.004) * ISO_T).fill(shade(wood, 0.98));
  for (const u of [-0.55, 0, 0.55]) {
    const hy = rl * ISO_T * Math.sqrt(1 - u * u);
    g.moveTo(top.x + u * rl, top.y - hy)
      .lineTo(top.x + u * rl, top.y + hy)
      .stroke({ width: 0.008, color: 0x2a1809, alpha: 0.5 });
  }
  g.ellipse(top.x + rl * 0.32, top.y - rl * ISO_T * 0.3, 0.032, 0.016)
    .fill(shade(wood, 0.4))
    .stroke({ width: 0.005, color: 0xd2a06a, alpha: 0.5 });
  // A highlight along the lit rim.
  const a0 = Math.PI * 1.05;
  g.moveTo(top.x + Math.cos(a0) * rt, top.y + Math.sin(a0) * rt * ISO_T);
  for (let i = 1; i <= 8; i++) {
    const a = a0 + (Math.PI * 0.45 * i) / 8;
    g.lineTo(top.x + Math.cos(a) * rt, top.y + Math.sin(a) * rt * ISO_T);
  }
  g.stroke({ width: 0.008, color: 0xf0c890, alpha: 0.45 });
}
