import type { Graphics } from 'pixi.js';
import { rootFront, type Telegraph } from '../abilities/ability-world';
import type { Project, Pt } from './seal-layers';
import type { ShadeLayers } from './shade-vfx';
import { VOLUME } from './volume-layer';

/**
 * Raja Paya, Rawa's ultimate (owner, 26/12/2026: "Rawas ultimate should look nicer"). The floor turns to swamp and thick roots arch in and out of it, as far
 * as the game's own root front and no further; a crown of great thorns rises round him; roots wind up the legs of everyone held; then the sickle goes once
 * round on its whole chain and thorns break out of the ground behind it. Cosmetic: it reads the warning ring and the blast, and feeds nothing back.
 */
const INK = 0x0b0e07;
const BARK = 0x2a2114;
const MID = 0x55452a;
const LIT = 0x8ea04a;
const SAP = 0xc9f56a;
const THORN = 0xd8cf9a;
const MUD = 0x161c0e;
const POOL = 0x33491a;
const FOG = { deep: 0x1c2a10, hot: 0x4a6b24, core: 0xa8cf5a } as const;
const TAU = Math.PI * 2;
const ROOTS = 11;

const clamp01 = (k: number): number => Math.max(0, Math.min(1, k));
const easeOut = (k: number): number => 1 - (1 - clamp01(k)) ** 3;
const hash = (n: number): number => {
  const x = Math.sin(n * 91.7 + 47.3) * 43758.5453;
  return x - Math.floor(x);
};

/** The sweep and what it leaves, from the moment of the blast. */
export interface SwampSweep {
  readonly x: number;
  readonly y: number;
  readonly r: number;
  ageS: number;
}
export const SWEEP_S = 1.5;
/** How long the sickle takes to go round. */
const TURN_S = 0.42;
const FROM_RAD = -2.4;

type Spot = { x: number; y: number; z: number };

/** A tapering band through `pts`, `wide(u)` across, moved `shift` of its width towards the light. */
function band(
  g: Graphics,
  pts: readonly Pt[],
  wide: (u: number) => number,
  colour: number,
  alpha = 1,
  keep = 1,
  shift = 0,
) {
  const n = pts.length - 1;
  if (n < 1) return;
  const left: number[] = [];
  const right: number[] = [];
  for (let i = 0; i <= n; i++) {
    const [a, b] = [pts[Math.max(0, i - 1)]!, pts[Math.min(n, i + 1)]!];
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    let [nx, ny] = [-(b.y - a.y) / l, (b.x - a.x) / l];
    // The light comes from the upper left whichever way the root runs.
    if (nx + ny > 0) [nx, ny] = [-nx, -ny];
    const w = wide(i / n) * 0.5;
    const [cx, cy] = [pts[i]!.x + nx * w * shift, pts[i]!.y + ny * w * shift];
    left.push(cx + nx * w * keep, cy + ny * w * keep);
    right.unshift(cx - nx * w * keep, cy - ny * w * keep);
  }
  g.poly([...left, ...right]).fill({ color: colour, alpha });
}

/** A length of living root: ink, bark, a lit upper side, knots across it. */
function bark(g: Graphics, pts: readonly Pt[], wide: (u: number) => number, alpha = 1): void {
  band(g, pts, (u) => wide(u) + 0.055, INK, alpha);
  band(g, pts, wide, BARK, alpha);
  band(g, pts, wide, MID, alpha, 0.5, 0.42);
  band(g, pts, wide, LIT, alpha, 0.14, 0.72);
}

/** A curved thorn from `foot`, leaning by `lean` metres, `tall` high. */
function thorn(g: Graphics, foot: Pt, lean: number, tall: number, wide: number, tip = THORN, alpha = 1): void {
  const pts = Array.from({ length: 8 }, (_, i) => {
    const u = i / 7;
    return { x: foot.x + lean * u * u, y: foot.y - tall * (u - 0.12 * u * u * Math.abs(lean)) };
  });
  const w = (u: number) => wide * (1 - u) ** 0.8;
  bark(g, pts, w, alpha);
  band(g, pts.slice(5), (u) => w(5 / 7 + (u * 2) / 7) * 0.9, tip, alpha);
}

/** Flat drawings among the fighters, a few depths shared by many roots. */
class Depths {
  private readonly made = new Map<number, Graphics>();
  constructor(
    private readonly on: ShadeLayers,
    private readonly x: number,
    private readonly y: number,
  ) {}
  at(x: number, y: number): Graphics {
    const k = Math.round((x + y - this.x - this.y) / 1.5);
    let g = this.made.get(k);
    if (!g) {
      g = this.on.strands({ x: this.x + k * 0.75, y: this.y + k * 0.75 });
      this.made.set(k, g);
    }
    return g;
  }
}

/** Where root `i` is `u` of the way out: it wanders, and rises out of the ground and dives again. */
function rootSpot(cx: number, cy: number, i: number, u: number, reach: number, t: number, up: number): Spot {
  const a = (i / ROOTS) * TAU + 0.3 * hash(i) + 0.34 * Math.sin(u * 4.6 + i * 2.1) * (0.3 + u);
  const d = 0.35 + (reach - 0.35) * u;
  const hump = Math.sin(u * Math.PI * (2.6 + hash(i + 9)) + 0.5 + i);
  const z = (hump > 0 ? hump : hump * 0.25) * (0.34 + 0.26 * hash(i + 5)) * (1 + 0.06 * Math.sin(t * 5 + i));
  return { x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d, z: z * up };
}

/** The roots out to `front` metres; `up` 0 to 1 is how far they stand out of the ground, `alpha` how much of them is left. */
function roots(P: Project, on: ShadeLayers, layers: Depths, c: SwampSweep, front: number, t: number, up: number): void {
  const f = on.floor;
  for (let i = 0; i < ROOTS; i++) {
    const full = c.r * (0.84 + 0.16 * hash(i + 3));
    const out = clamp01((front - 0.35) / (full - 0.35));
    if (out <= 0.03) continue;
    const thick = 0.25 + 0.1 * hash(i + 1);
    const wide = (u: number) => (thick * (1 - u * 0.82) + 0.02) * (0.35 + 0.65 * up);
    const n = Math.max(6, Math.round(34 * out));
    const spots = Array.from({ length: n + 1 }, (_, k) => {
      const u = (k / n) * out;
      const s = rootSpot(c.x, c.y, i, u, full, t, up);
      // Its end rears up while it still grows and hooks over.
      const end = clamp01((k / n - 0.86) / 0.14);
      return { ...s, z: s.z * (1 - end) + 0.62 * up * Math.sin(end * 2.2) };
    });
    // Its shadow, and thin side roots that stay flat on the ground.
    band(f, spots, (u) => wide(u * out) * 1.7, 0x000000, 0.22 * up);
    for (let k = 5; k < n; k += 7) {
      const [p, q] = [spots[k]!, spots[k + 1]!];
      const a = Math.atan2(q.y - p.y, q.x - p.x) + (k % 2 ? 0.9 : -0.9);
      const long = (0.45 + 0.4 * hash(k + i)) * up;
      const twig = Array.from({ length: 6 }, (_, m) => {
        const v = (m / 5) * long;
        return {
          x: p.x + Math.cos(a + v * (k % 2 ? -0.9 : 0.9)) * v,
          y: p.y + Math.sin(a + v * (k % 2 ? -0.9 : 0.9)) * v,
        };
      });
      band(f, twig, (u) => 0.1 * (1 - u) + 0.02, INK);
      band(f, twig, (u) => 0.055 * (1 - u), MID);
    }
    // The body, a stretch at a time so that fighters pass in front of one stretch and behind the next.
    const step = 6;
    for (let k = 0; k < n; k += step) {
      const part = spots.slice(k, Math.min(n, k + step) + 1);
      const mid = part[part.length >> 1]!;
      const g = layers.at(mid.x, mid.y);
      const pts = part.map((s) => P(s.x, s.y, Math.max(0, s.z)));
      const at = (v: number) => ((k + v * (part.length - 1)) / n) * out;
      bark(g, pts, (v) => wide(at(v)));
      // Sap runs out along it in pulses.
      const run = (at(0.5) * 2.4 - t * 1.1 + i * 0.37) % 1;
      const lit = 1 - Math.abs(((run + 1) % 1) - 0.5) * 2;
      band(g, pts, (v) => wide(at(v)) * 0.16, SAP, 0.15 + 0.75 * lit ** 3, 1, 0.1);
      // Knots, and a thorn on the crown of the arch.
      const top = pts[pts.length >> 1]!;
      if (mid.z > 0.16) {
        const side = (k / step + i) % 2 ? 1 : -1;
        thorn(g, { x: top.x, y: top.y - wide(at(0.5)) * 0.3 }, side * 0.12, 0.2 + 0.1 * hash(k + i), 0.085);
      }
      const foot = pts[0]!;
      if (part[0]!.z <= 0.02 && k > 0) g.ellipse(foot.x, foot.y, 0.17, 0.07).fill({ color: MUD, alpha: 0.9 });
    }
  }
}

/** Mud, standing water and bubbles as far as the roots have come. */
function bog(on: ShadeLayers, P: Project, c: SwampSweep, front: number, t: number, alpha: number): void {
  const f = on.floor;
  const ragged = (r: number, seed: number) =>
    Array.from({ length: 44 }, (_, i) => {
      const a = (i / 44) * TAU;
      const d = r * (0.95 + 0.035 * Math.sin(a * 7 + seed) + 0.025 * Math.sin(a * 13 - t * 0.8 + seed));
      return [c.x + Math.cos(a) * d, c.y + Math.sin(a) * d];
    }).flat();
  f.poly(ragged(front, 1)).fill({ color: MUD, alpha: 0.42 * alpha });
  f.poly(ragged(front * 0.8, 4)).fill({ color: MUD, alpha: 0.34 * alpha });
  f.circle(c.x, c.y, c.r).stroke({ width: 0.035, color: SAP, alpha: 0.28 * alpha });
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4 + 0.6;
    const d = c.r * (0.24 + 0.66 * hash(i + 20));
    const r = (0.34 + 0.4 * hash(i + 31)) * easeOut((front - d) / 1.2) * alpha;
    if (r < 0.05) continue;
    const [x, y] = [c.x + Math.cos(a) * d, c.y + Math.sin(a) * d];
    const shape = (k: number, dx: number) =>
      Array.from({ length: 20 }, (_, m) => {
        const b = (m / 20) * TAU;
        const q = r * k * (0.9 + 0.13 * Math.sin(b * 3 + i) + 0.04 * Math.sin(b * 5 + t * 2));
        return [x + dx + Math.cos(b) * q, y + dx + Math.sin(b) * q * 0.86];
      }).flat();
    f.poly(shape(1.12, 0)).fill({ color: INK, alpha: 0.7 * alpha });
    f.poly(shape(1, 0)).fill({ color: POOL, alpha: 0.95 * alpha });
    f.poly(shape(0.62, -0.1 * r)).fill({ color: 0x5d7f2c, alpha: 0.55 * alpha });
    for (let b = 0; b < 2; b++) {
      const u = (t * 0.8 + hash(i * 3 + b)) % 1;
      const q = P(x + (hash(i + b * 7) - 0.5) * r, y + (hash(i * 5 + b) - 0.5) * r, 0.02);
      const s = 0.05 * Math.sin(u * Math.PI) + 0.015;
      on.air.circle(q.x, q.y - s * 0.5, s).fill({ color: 0x9cc65a, alpha: 0.8 * alpha });
      on.air.circle(q.x - s * 0.3, q.y - s * 0.8, s * 0.3).fill({ color: 0xf2ffd0, alpha: 0.9 * alpha });
    }
  }
}

/** Great thorns standing in a ring round him like a crown: tall behind him, short in front so that he is always seen. */
function crown(P: Project, on: ShadeLayers, c: Pt, k: number, t: number): void {
  const n = 9;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + 0.2;
    const grow = easeOut(k * 1.5 - i * 0.03);
    if (grow <= 0.02) continue;
    const [x, y] = [c.x + Math.cos(a) * 1.02, c.y + Math.sin(a) * 1.02];
    const back = clamp01(0.5 - (Math.cos(a) + Math.sin(a)) * 0.45);
    const foot = P(x, y, 0);
    const g = on.strands({ x, y });
    g.ellipse(foot.x, foot.y, 0.3 * grow, 0.13 * grow).fill({ color: MUD, alpha: 0.9 });
    const lean = (foot.x - P(c.x, c.y, 0).x) * (back > 0.4 ? -0.12 : 0.45) + 0.02 * Math.sin(t * 3 + i);
    thorn(g, foot, lean, (0.55 + 1.55 * back) * grow, (0.22 + 0.14 * back) * grow);
  }
}

/** Roots wound round the legs of a held fighter, behind them and in front. */
function grip(P: Project, on: ShadeLayers, at: Pt, t: number): void {
  const foot = P(at.x, at.y, 0);
  const squeeze = 1 + 0.05 * Math.sin(t * 9);
  for (const front of [false, true]) {
    const g = on.strands(at, front ? 0.03 : -0.03);
    for (let c = 0; c < 3; c++) {
      const rx = (0.36 - c * 0.05) * squeeze;
      const y0 = foot.y - 0.08 - c * 0.2;
      const pts = Array.from({ length: 9 }, (_, i) => {
        const b = (front ? 0 : Math.PI) + (i / 8) * Math.PI;
        return { x: foot.x + Math.cos(b) * rx, y: y0 + Math.sin(b) * 0.13 - (front ? 1 : -1) * 0.05 * (i / 4 - 1) };
      });
      bark(g, pts, () => 0.095);
      if (front) for (const i of [2, 6]) thorn(g, pts[i]!, i < 4 ? 0.09 : -0.09, 0.15, 0.06);
    }
    if (!front) continue;
    for (const s of [-1, 1]) thorn(g, { x: foot.x + s * 0.44, y: foot.y + 0.05 }, -s * 0.2, 0.62 * squeeze, 0.15);
  }
}

/** Glowing spores adrift over the bog. */
function spores(P: Project, on: ShadeLayers, c: SwampSweep, front: number, t: number, alpha: number): void {
  for (let i = 0; i < 26; i++) {
    const u = (t * (0.28 + 0.2 * hash(i)) + hash(i + 50)) % 1;
    const a = i * 2.39996 + 0.5 * Math.sin(t * 0.7 + i);
    const d = front * Math.sqrt(hash(i + 70));
    const q = P(c.x + Math.cos(a) * d, c.y + Math.sin(a) * d, 0.1 + u * 1.5);
    const k = Math.sin(u * Math.PI) * alpha;
    on.air.circle(q.x, q.y, 0.075).fill({ color: SAP, alpha: 0.16 * k });
    on.air.circle(q.x, q.y, 0.028).fill({ color: 0xf0ffc4, alpha: 0.9 * k });
  }
}

/** The roots spreading, up to the moment of the sweep. `held`: where everyone they have caught stands. */
export function drawSwampRise(P: Project, on: ShadeLayers, tg: Telegraph, held: readonly Pt[], t: number): void {
  const c = { x: tg.x, y: tg.y, r: tg.radiusM, ageS: 0 };
  const front = rootFront(tg);
  const k = clamp01(tg.ageS / tg.durationS);
  bog(on, P, c, front, t, 1);
  roots(P, on, new Depths(on, c.x, c.y), c, front, t, easeOut(k * 4));
  crown(P, on, c, k * 1.6, t);
  for (const h of held) grip(P, on, h, t);
  spores(P, on, c, front, t, 1);
}

/** The sickle's round on its chain, the thorns that break out behind it, and the swamp sinking away. */
export function drawSwampSweep(P: Project, on: ShadeLayers, c: SwampSweep, t: number): void {
  const left = 1 - clamp01((c.ageS - 0.75) / (SWEEP_S - 0.75));
  const turn = clamp01(c.ageS / TURN_S);
  const swung = TAU * 1.04 * (turn * turn * (3 - 2 * turn) * 0.6 + turn * 0.4);
  const layers = new Depths(on, c.x, c.y);
  bog(on, P, c, c.r, t, left);
  const sunk = 1 - easeOut(c.ageS / 0.55);
  if (sunk > 0.03) roots(P, on, layers, c, c.r, t, sunk);
  crown(P, on, c, left * 1.6, t);

  // Thorns break out where the blade has passed, stand a moment and go back down.
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * TAU + hash(i) * 0.2;
    const since = c.ageS - (a / (TAU * 1.04)) * TURN_S - 0.03;
    if (since <= 0) continue;
    const d = c.r * (0.42 + 0.5 * hash(i + 11));
    const [x, y] = [c.x + Math.cos(FROM_RAD + a) * d, c.y + Math.sin(FROM_RAD + a) * d];
    const up = easeOut(since / 0.12) * left;
    const g = layers.at(x, y);
    const foot = P(x, y, 0);
    const way = foot.x > P(c.x, c.y, 0).x ? 1 : -1;
    g.ellipse(foot.x, foot.y, 0.42 * up, 0.18 * up).fill({ color: MUD, alpha: 0.9 * up });
    for (const [dx, tall, lean] of [
      [0.05 * way, 1.5, 0.42 * way],
      [-0.24 * way, 0.6, -0.3 * way],
    ] as const)
      thorn(g, { x: foot.x + dx, y: foot.y + 0.03 }, lean, tall * (0.75 + 0.45 * hash(i + 2)) * up, 0.2 + tall * 0.1);
    // Earth and scraps of leaf thrown up as they come.
    if (since < 0.5)
      for (let m = 0; m < 5; m++) {
        const v = since / 0.5;
        const h = 1.5 * v * (1 - v) * (0.8 + hash(i + m)) * 1.6;
        const s = 0.07 * (1 - v * 0.5);
        const [px, py] = [foot.x + (hash(m * 3 + i) - 0.5) * 1.5 * v, foot.y - h];
        g.poly([px - s, py, px, py - s * 0.8, px + s, py + s * 0.2, px, py + s * 0.8]).fill({
          color: m % 2 ? 0x3b2f1c : LIT,
          alpha: 1 - v * v,
        });
      }
  }

  // Low mist creeping out over the mud, never over him.
  for (let i = 0; i < 9; i++) {
    const a = i * 0.698 + 0.3;
    const d = c.r * (0.45 + 0.35 * easeOut(c.ageS / 0.9) * hash(i + 41) + 0.12);
    const [x, y] = [c.x + Math.cos(a) * d, c.y + Math.sin(a) * d];
    const q = P(x, y, 0.18);
    on.mist({ x, y }).add(VOLUME.gas, q.x, q.y, 0.85, 0.36, FOG, 0.34 * left * clamp01(c.ageS / 0.2), hash(i), 0.35);
  }

  const swipe = 1 - clamp01((c.ageS - TURN_S) / 0.22);
  if (swipe > 0) {
    // The cut in the air: one broad crescent that thins to nothing behind the blade.
    const head = FROM_RAD + swung;
    const long = Math.min(swung, 2.5) * (0.35 + 0.65 * swipe);
    const steps = 26;
    const back = on.strands(c, -0.05);
    const arc = (r: number, z: number, i: number) => {
      const a = head - long * (1 - i / steps);
      return { a, ...P(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r, z) };
    };
    for (const [inner, colour, alpha] of [
      [0.66, MID, 0.5],
      [0.78, 0xa4d44c, 0.62],
      [0.9, 0xf4ffd2, 0.95],
    ] as const)
      for (let i = 0; i < steps; i++) {
        const k = (j: number) => c.r * (0.96 - (0.96 - inner) * (j / steps) ** 1.4);
        const [o0, o1] = [arc(c.r * 0.96, 0.6, i), arc(c.r * 0.96, 0.6, i + 1)];
        const [n0, n1] = [arc(k(i), 0.6, i), arc(k(i + 1), 0.6, i + 1)];
        const g = Math.cos(o0.a) + Math.sin(o0.a) < 0 ? back : on.air;
        g.poly([o0.x, o0.y, o1.x, o1.y, n1.x, n1.y, n0.x, n0.y]).fill({
          color: colour,
          alpha: alpha * swipe * (i / steps) ** 1.2,
        });
      }
    if (turn < 1) {
      const [cos, sin] = [Math.cos(head), Math.sin(head)];
      const g = cos + sin < 0 ? back : on.air;
      // The chain, link by link, sagging a little and bowed back by the speed of it.
      const links = Math.round(c.r * 5.5);
      const link = (u: number) => {
        const a = head - 0.16 * Math.sin(u * Math.PI);
        const d = 0.4 + (c.r * 0.8 - 0.4) * u;
        return P(c.x + Math.cos(a) * d, c.y + Math.sin(a) * d, 1.05 - 0.45 * u);
      };
      for (let i = 0; i < links; i++) {
        const [p, q] = [link(i / links), link((i + 1) / links)];
        g.moveTo(p.x, p.y)
          .lineTo(q.x, q.y)
          .stroke({ width: i % 2 ? 0.1 : 0.07, color: INK, cap: 'round' });
        g.moveTo(p.x, p.y)
          .lineTo(q.x, q.y)
          .stroke({ width: i % 2 ? 0.055 : 0.03, color: i % 2 ? 0x9aa59a : 0x59635a, cap: 'round' });
      }
      // The blade, grown to the size of the swing: a crescent, its edge outward and its point leading.
      const blade = Array.from({ length: 15 }, (_, i) => {
        const v = i / 14;
        const a = head - 0.1 + 0.34 * v;
        const d = c.r * (0.79 + 0.17 * Math.sin(v * 2.1));
        return P(c.x + Math.cos(a) * d, c.y + Math.sin(a) * d, 0.6);
      });
      const w = (u: number) => 0.36 * Math.sin(Math.PI * (0.16 + 0.84 * (1 - u))) ** 0.8;
      band(g, blade, (u) => w(u) + 0.07, INK);
      band(g, blade, w, 0xb9c4bb);
      band(g, blade, w, 0xf7fff0, 1, 0.3, 0.55);
    }
  }
  spores(P, on, c, c.r, t, left);
}
