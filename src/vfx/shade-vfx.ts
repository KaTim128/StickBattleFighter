import type { Graphics } from 'pixi.js';
import type { AbilityFx, Projectile } from '../abilities/ability-world';
import { fieldLevel, SHADE_FADE_S, type ShadeView } from '../abilities/shade-world';
import { ISO_T } from '../rendering/projection';
import type { Project, Pt } from './seal-layers';
import { VOLUME, type VolumeLayer } from './volume-layer';

/**
 * Zanei's shadows (owner briefs 23/12/2026 and 26/12/2026: layered darkness with body and movement, thin violet light on its edges, no plain smoke and no
 * bright purple). Everything is built the same way: a black mass, strands of it that crawl or stream, and one violet edge on the side the light catches. The
 * tornadoes are wound strands with a far and a near half, the rush is a stream with a head, the thorns are faceted, his stars are clean four-pointed blades
 * and the smoke of his ultimate stands at every depth so fighters wade in it. The feint, the clones and the wraiths are figures, not effects:
 * `src/app/scenes/shade-images.ts` draws those.
 */
const VOID = 0x050308;
const DEEP = 0x0f0b18;
const HOT = 0x2b1f45;
const EDGE = 0x8f74c8;
const CORE = 0xd9ccf2;
const FOG = { deep: 0x050308, hot: 0x140e20, core: 0x33264f } as const;
/** The smoke of his ultimate: black in its folds and dusk violet where the light catches it. Every fifth billow has some of his own light in it. */
const SMOKE = { deep: 0x08060d, hot: 0x292532, core: 0x726b82 } as const;
const SEAM = { deep: 0x0b0714, hot: 0x33284a, core: 0x8b7bb0 } as const;
const [SMOKE_RIM, SMOKE_INNER] = [30, 16];
const TAU = Math.PI * 2;

const clamp01 = (k: number): number => Math.max(0, Math.min(1, k));
const ease = (k: number): number => k * k * (3 - 2 * k);
const easeOut = (k: number): number => 1 - (1 - clamp01(k)) ** 3;
const hash = (n: number): number => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

export interface ShadeMark {
  readonly kind: string;
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly seed: number;
  ageS: number;
}

/** How long each of his moments stays in the air, seconds. */
const MARK_S: Readonly<Record<string, number>> = {
  'shade-pass': 0.4,
  'shade-reform': 0.4,
  'shade-field': 0.9,
  'shade-storm': 0.5,
  'shade-burst': 0.9,
  'shade-thorns': 0.95,
  'shade-fade': 0.8,
  'shade-rise': 0.65,
  'shade-blow': 0.3,
  'shade-finish': 0.5,
  'shadow-shuriken': 0.55,
  'shade-star-guard': 0.4,
};

export function shadeMark(fx: AbilityFx, seed: number): ShadeMark | null {
  if (fx.kind !== 'impact' || !MARK_S[fx.vfx]) return null;
  return { kind: fx.vfx, x: fx.x, y: fx.y, r: fx.radiusM ?? 1, seed, ageS: 0 };
}
export const shadeLasts = (m: ShadeMark): boolean => m.ageS < MARK_S[m.kind]!;

interface At {
  readonly x: number;
  readonly y: number;
}

export interface ShadeScene {
  readonly list: readonly ShadeView[];
  /** Does this screen see through that caster's shadows (its own fighter's side, or a spectator)? */
  readonly clear: (casterId: string) => boolean;
  readonly caster: (casterId: string) => At | undefined;
  readonly enemies: (casterId: string) => readonly At[];
}

export interface ShadeLayers {
  /** The floor, in world metres, and lit bodies lying on it. */
  readonly floor: Graphics;
  readonly pool: VolumeLayer;
  /** Over everybody, in projected metres. */
  readonly air: Graphics;
  /** Among the fighters at a spot's depth: flat strands and soft bodies. */
  readonly strands: (at: Pt, bias?: number) => Graphics;
  readonly mist: (at: Pt, bias?: number) => VolumeLayer;
}

/** A strand of shadow through `pts`: full at its head, nothing at its tail. */
function strand(g: Graphics, pts: readonly Pt[], wide: number, colour: number, alpha: number, belly = false): void {
  const n = pts.length - 1;
  if (n < 1 || alpha <= 0.01 || wide <= 0.002) return;
  const left: number[] = [];
  const right: number[] = [];
  for (let i = 0; i <= n; i++) {
    const [a, b] = [pts[Math.max(0, i - 1)]!, pts[Math.min(n, i + 1)]!];
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const u = i / n;
    const w = (wide * 0.5 * (belly ? Math.sin(Math.PI * (0.03 + 0.94 * u)) : 1 - u)) / l;
    const p = pts[i]!;
    left.push(p.x - (b.y - a.y) * w, p.y + (b.x - a.x) * w);
    right.unshift(p.x + (b.y - a.y) * w, p.y - (b.x - a.x) * w);
  }
  g.poly([...left, ...right]).fill({ color: colour, alpha });
}

/** A ragged stain, its edge creeping. */
function stain(f: Graphics, x: number, y: number, r: number, seed: number, t: number, colour: number, alpha: number) {
  const pts: number[] = [];
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * TAU;
    const d =
      r *
      (0.93 +
        0.05 * Math.sin(a * 5 + seed + t * 0.8) +
        0.035 * Math.sin(a * 11 - t * 1.3 + seed * 2) +
        0.03 * Math.sin(a * 3 - t * 0.5));
    pts.push(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  f.poly(pts).fill({ color: colour, alpha });
}

/** Tongues of shadow licking out over the floor from a circle. */
function licks(f: Graphics, x: number, y: number, r: number, n: number, seed: number, t: number, alpha: number): void {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + seed + Math.sin(t * 0.7 + i * 2.1) * 0.12;
    const long = r * (0.1 + 0.12 * (0.5 + 0.5 * Math.sin(t * 1.9 + i * 1.7 + seed)));
    const way = i % 2 ? 1 : -1;
    const pts = Array.from({ length: 7 }, (_, k) => {
      const d = r * 0.9 + long * (k / 6);
      const b = a + way * 0.05 * k * (k / 6);
      return { x: x + Math.cos(b) * d, y: y + Math.sin(b) * d };
    });
    strand(f, pts, 0.3, VOID, alpha);
  }
}

/** The smoke of his ultimate: a dark floor, slow currents in it, and lumps of it standing at every depth. Thin for whoever sees through it. */
function drawField(on: ShadeLayers, P: Project, s: ShadeView, scene: ShadeScene, t: number): void {
  const k = fieldLevel(s);
  if (k <= 0.01) return;
  const clear = scene.clear(s.casterId);
  const thick = (clear ? 0.4 : 1) * k;
  const r = s.radiusM * (0.45 + 0.55 * easeOut(s.ageS / 1.2));
  const f = on.floor;
  licks(f, s.x, s.y, r, 26, s.id, t, 0.6 * thick);
  stain(f, s.x, s.y, r, s.id, t, VOID, 0.5 * thick);
  stain(f, s.x, s.y, r * 0.8, s.id + 3, t * 1.2, VOID, 0.3 * thick);
  for (let i = 0; i < 11; i++) {
    const d = r * (0.2 + 0.07 * i);
    const from = t * (0.4 - 0.025 * i) + i * 2.4;
    const pts = Array.from({ length: 12 }, (_, n) => {
      const a = from + n * 0.1;
      const dd = d + Math.sin(n * 0.7 + i) * 0.14;
      return { x: s.x + Math.cos(a) * dd, y: s.y + Math.sin(a) * dd };
    });
    strand(f, pts, 0.32, i % 3 === 0 ? HOT : DEEP, 0.75 * thick, true);
    if (i % 4 === 1) strand(f, pts, 0.045, EDGE, 0.45 * k, true);
  }
  // The smoke itself: stacks of billows that boil up out of the floor, swell and come apart, the whole bank turning slowly round the fight.
  for (let i = 0; i < SMOKE_RIM + SMOKE_INNER; i++) {
    const rim = i < SMOKE_RIM;
    const n = i - SMOKE_RIM;
    const a = (rim ? (i / SMOKE_RIM) * TAU : n * 2.4) + t * (rim ? 0.16 : 0.1) + s.id;
    const d = r * (rim ? 0.86 + 0.12 * Math.sin(i * 2.3) : 0.74 * Math.sqrt((n + 0.6) / SMOKE_INNER));
    const at = { x: s.x + Math.cos(a) * d, y: s.y + Math.sin(a) * d };
    const mist = on.mist(at);
    const tall = (rim ? 0.75 + 0.5 * hash(i) : 0.6) * k;
    const full = (rim ? 0.9 : 0.8) * (clear ? (rim ? 0.85 : 0.5) : 1) * k;
    for (let j = 0; j < (rim ? 3 : 2); j++) {
      const age = t * (0.2 + 0.05 * hash(i + 40)) + hash(i * 3 + j) * 0.25 + j / (rim ? 3 : 2);
      const u = age % 1;
      const life = Math.floor(age);
      const size = (rim ? 0.8 : 0.72) + 0.7 * easeOut(u) + 0.18 * hash(i + life * 7);
      const c = P(at.x, at.y, 0.25 + tall * u);
      mist.add(
        VOLUME.gas,
        c.x + Math.sin(u * 2 + i + j * 2) * 0.45,
        c.y,
        size * 1.08,
        size * 0.98,
        (i + life) % 5 === 0 ? SEAM : SMOKE,
        full * Math.min(1, u * 5) * (1 - u * u),
        hash(i * 5 + j + life),
        0.05 + 0.5 * u,
        t * 0.12 * (i % 2 ? 1 : -1),
      );
    }
  }
  if (clear) drawSight(on, P, s, scene, k, t);
}

/** What only he and his side see in the smoke: a slow pulse going out from him, and everyone it finds marked, opponents and clones each their own way. */
function drawSight(on: ShadeLayers, P: Project, s: ShadeView, scene: ShadeScene, k: number, t: number): void {
  const me = scene.caster(s.casterId);
  const f = on.floor;
  if (me) {
    const u = (t * 0.55) % 1;
    f.circle(me.x, me.y, 0.6 + (s.radiusM - 0.6) * u).stroke({ width: 0.05, color: EDGE, alpha: 0.6 * (1 - u) * k });
    f.circle(me.x, me.y, 0.62).stroke({ width: 0.045, color: CORE, alpha: 0.75 * k });
  }
  for (const w of scene.list)
    if (w.kind === 'wraith' && w.casterId === s.casterId && w.goneS === null)
      f.circle(w.x, w.y, 0.46).stroke({ width: 0.035, color: EDGE, alpha: 0.7 * k * Math.min(1, w.ageS * 2) });
  for (const e of scene.enemies(s.casterId)) {
    if (Math.hypot(e.x - s.x, e.y - s.y) > s.radiusM + 1.5) continue;
    // Four thorns closing on them, and a mark over their head.
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + t * 0.9;
      const near = 0.55 + 0.07 * Math.sin(t * 5);
      const p = (r: number, off: number): number[] => [e.x + Math.cos(a + off) * r, e.y + Math.sin(a + off) * r];
      f.poly([...p(near, 0), ...p(near + 0.34, 0.16), ...p(near + 0.34, -0.16)]).fill({ color: CORE, alpha: 0.9 * k });
    }
    const top = P(e.x, e.y, 2.55 + 0.05 * Math.sin(t * 4));
    on.air
      .poly([top.x - 0.13, top.y - 0.14, top.x, top.y - 0.06, top.x + 0.13, top.y - 0.14, top.x, top.y + 0.12])
      .fill({ color: CORE, alpha: 0.95 * k })
      .stroke({ width: 0.03, color: DEEP, alpha: k });
  }
}

const STORM_M = 2.7;
/** How wide the funnel is at height `u` (0 to 1), and how far its middle leans aside there. */
const funnel = (u: number): number => 0.16 + 0.84 * u ** 1.35;

function drawStorm(on: ShadeLayers, P: Project, s: ShadeView, t: number): void {
  const k = s.goneS === null ? easeOut(s.ageS / 0.45) : 1 - ease(clamp01(s.goneS / SHADE_FADE_S));
  if (k <= 0.01) return;
  const way = s.k % 2 ? -1 : 1;
  const wide = s.radiusM * 0.86 * (s.goneS === null ? k : 1 + 0.5 * (1 - k));
  const tall = STORM_M * (0.35 + 0.65 * k);
  const f = on.floor;
  stain(f, s.x, s.y, s.radiusM * 0.72 * k, s.id, t * 3, VOID, 0.5 * k);
  for (let i = 0; i < 6; i++) {
    // Shadow drawn in over the floor toward its foot.
    const a = (i / 6) * TAU + way * t * 3.4;
    const pts = Array.from({ length: 9 }, (_, n) => {
      const d = s.radiusM * (0.2 + 0.1 * n) * k;
      const b = a - way * n * 0.24;
      return { x: s.x + Math.cos(b) * d, y: s.y + Math.sin(b) * d };
    });
    strand(f, pts, 0.17, i % 3 ? VOID : HOT, 0.8 * k);
  }
  const mid = (u: number): Pt => {
    const c = P(s.x, s.y, tall * u);
    return {
      x: c.x + Math.sin(t * 2.6 + u * 2.6 + s.id) * 0.2 * u - (s.vx - s.vy) * 0.09 * u,
      y: c.y,
    };
  };
  const [rear, near] = [on.strands(s, -0.02), on.strands(s, 0.02)];
  const mist = on.mist(s);
  // Its body: lumps of darkness stacked up the funnel.
  for (let i = 0; i < 9; i++) {
    const u = (i + 0.5) / 9;
    const c = mid(u);
    const r = wide * funnel(u);
    mist.add(VOLUME.gas, c.x, c.y, r * 1.06, Math.max(0.24, r * 0.52), FOG, 0.88 * k, i * 0.13, 0.04, way * t * 0.4);
  }
  // Strands wound round it: the far half behind the body, the near half before it.
  for (let i = 0; i < 15; i++) {
    const u0 = ((i * 0.618 + t * 0.42) % 1) * 0.9;
    const from = way * t * (8.5 - 3.5 * u0) + i * 2.4;
    const fade = Math.min(1, u0 * 7) * Math.min(1, (0.9 - u0) * 7);
    const lit = i % 5 === 0;
    const halves: [Pt[], Pt[]] = [[], []];
    let last = -1;
    for (let n = 0; n <= 14; n++) {
      const u = Math.min(1, u0 + n * 0.012);
      const a = from - way * n * 0.2;
      const c = mid(u);
      const r = wide * funnel(u) * 1.03;
      const p = { x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r * ISO_T };
      const side = Math.sin(a) < 0 ? 0 : 1;
      if (last >= 0 && side !== last) halves[last]!.push(p);
      halves[side]!.push(p);
      last = side;
    }
    const thick = 0.12 + 0.2 * u0;
    for (const [h, g] of [
      [halves[0], rear],
      [halves[1], near],
    ] as const) {
      strand(g, h, thick, i % 3 === 0 ? HOT : i % 3 === 1 ? DEEP : VOID, 0.95 * fade * k, true);
      if (lit) strand(g, h, 0.045, EDGE, 0.8 * fade * k, true);
    }
  }
  // Scraps torn off its mouth.
  for (let i = 0; i < 7; i++) {
    const u = (t * 0.9 + i * 0.37) % 1;
    const a = way * (t * 5 + u * 3) + i * 2.4;
    const c = mid(1);
    const r = wide * (1 + 0.55 * u);
    const p = { x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r * ISO_T - 0.25 * u };
    const q = { x: p.x + way * Math.sin(a) * 0.3, y: p.y - way * Math.cos(a) * 0.3 * ISO_T };
    strand(near, [p, q], 0.12 * (1 - u), VOID, 0.9 * k * (1 - u));
  }
}

/** A thorn of hardened shadow, out of the floor at (x, y): a dark side, a lit side, a violet edge between them. */
function thorn(g: Graphics, P: Project, x: number, y: number, tall: number, wide: number, bend: number, alpha: number) {
  if (tall <= 0.02 || alpha <= 0.01) return;
  const foot = P(x, y);
  const n = 7;
  const spine = Array.from({ length: n + 1 }, (_, i) => {
    const u = i / n;
    return { x: foot.x + bend * u * u, y: foot.y - tall * u };
  });
  const w = (i: number): number => wide * 0.5 * (1 - i / n) ** 0.8;
  const side = (k: number): number[] => spine.flatMap((p, i) => [p.x + w(i) * k, p.y + (i === 0 ? 0.03 : 0)]);
  const back = (k: number): number[] =>
    [...spine]
      .map((p, i) => ({ p, i }))
      .reverse()
      .flatMap(({ p, i }) => [p.x + w(i) * k, p.y + (i === 0 ? 0.07 : 0)]);
  g.poly([...side(-1), ...back(1)]).fill({ color: VOID, alpha });
  g.poly([...side(-0.86), ...back(-0.12)]).fill({ color: HOT, alpha });
  g.poly([...side(-0.86), ...back(-0.5)]).fill({ color: 0x3f2f63, alpha });
  strand(
    g,
    spine.map((p, i) => ({ x: p.x - w(i) * 0.12, y: p.y })),
    0.05,
    EDGE,
    0.85 * alpha,
  );
}

function drawRush(on: ShadeLayers, P: Project, s: ShadeView, t: number): void {
  const speed = Math.hypot(s.vx, s.vy) || 1;
  const k = s.goneS === null ? Math.min(1, s.ageS / 0.06) : 1 - clamp01(s.goneS / 0.4);
  if (k <= 0.01) return;
  const long = Math.min(2.9, speed * s.ageS) * k;
  const behind = (d: number, side: number, z: number): Pt =>
    P(s.x - s.dx * d - s.dy * side, s.y - s.dy * d + s.dx * side, z);
  // On the floor his shadow runs ahead of the trail it leaves.
  for (const side of [-0.22, 0, 0.2]) {
    const pts = Array.from({ length: 8 }, (_, n) => {
      const d = (long * 1.15 * n) / 7;
      const off = side + Math.sin(n * 1.2 + side * 9 + t * 9) * 0.07;
      return { x: s.x - s.dx * d - s.dy * off, y: s.y - s.dy * d + s.dx * off };
    });
    strand(on.floor, pts, 0.42, VOID, 0.6 * k);
  }
  const g = on.strands(s, 0.02);
  const mist = on.mist(s, -0.01);
  for (let i = 0; i < 6; i++) {
    const u = i / 6;
    const c = behind(long * u, 0, 0.95 - 0.12 * u);
    const r = 0.52 * (1 - 0.7 * u) * k;
    mist.add(VOLUME.gas, c.x, c.y, r * 1.15, r, FOG, 0.95 * k, i * 0.21 + s.id * 0.1, 0.05 + 0.4 * u);
  }
  // Strands that were arms, legs and scarf a moment ago, streaming off the head at their own heights.
  if (s.goneS === null)
    for (let i = 0; i < 11; i++) {
      const z = 0.25 + (i % 6) * 0.26;
      const side = ((i * 0.618) % 1) * 0.5 - 0.25;
      const reach = long * (0.6 + 0.4 * hash(i));
      const pts = Array.from({ length: 11 }, (_, n) => {
        const v = n / 10;
        const w = Math.sin(v * 6 - t * 17 + i * 1.8) * 0.11 * v;
        const pinch = 1 - 0.7 * (1 - v) ** 3;
        return behind(reach * v - 0.3, (side + w) * pinch, 0.95 + (z - 0.95) * pinch + w * 0.7);
      });
      strand(g, pts, 0.24, i % 3 === 0 ? HOT : i % 3 === 1 ? DEEP : VOID, 0.95 * k);
      if (i % 5 === 0) strand(g, pts, 0.055, EDGE, 0.85 * k);
    }
}

/** What a clone or a feint sheds as it runs: its shadow drawn out along the floor and a few strands off its back and heels, longer the faster it goes. */
function drawWake(on: ShadeLayers, P: Project, s: ShadeView, t: number): void {
  const speed = Math.hypot(s.vx, s.vy);
  const k = clamp01((speed - 1.5) / 4) * Math.min(1, s.ageS * 5) * (s.goneS === null ? 1 : 0);
  if (k <= 0.02) return;
  const [ux, uy] = [s.vx / speed, s.vy / speed];
  const long = Math.min(1.7, speed * 0.22) * k;
  const lay = (reach: number, side: number, sway: number, z: number): Pt[] =>
    Array.from({ length: 9 }, (_, n) => {
      const v = n / 8;
      const w = side + Math.sin(v * 5 - t * 14 + sway) * 0.12 * v;
      const at = { x: s.x - ux * (reach * v - 0.12) - uy * w, y: s.y - uy * (reach * v - 0.12) + ux * w };
      return z < 0 ? at : P(at.x, at.y, z + Math.sin(v * 4 - t * 11 + sway) * 0.08 * v);
    });
  for (const side of [-0.14, 0.12]) strand(on.floor, lay(long * 1.2, side, side * 9, -1), 0.34, VOID, 0.55 * k, true);
  const g = on.strands(s, -0.02);
  for (let i = 0; i < 6; i++)
    strand(
      g,
      lay(long * (0.6 + 0.4 * hash(i + s.k)), (hash(i * 3) - 0.5) * 0.3, i * 1.9, 0.3 + i * 0.24),
      i === 4 ? 0.05 : 0.2,
      i === 4 ? EDGE : i % 2 ? VOID : HOT,
      0.8 * k,
      true,
    );
}

function drawMark(on: ShadeLayers, P: Project, m: ShadeMark, t: number): void {
  const k = m.ageS / MARK_S[m.kind]!;
  const g = on.strands(m, 0.03);
  const mist = on.mist(m, 0.01);
  const c = P(m.x, m.y, 0.95);
  /** Strands thrown outward (or, `inward`, drawn back) round a middle `z` high. */
  const thrown = (n: number, r: number, wide: number, z: number, inward = false): void => {
    const u = inward ? 1 - ease(k) : easeOut(k);
    const o = P(m.x, m.y, z);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + hash(i + m.seed) * 0.5;
      const far = r * (0.65 + 0.5 * hash(i * 2 + m.seed)) * u;
      const curl = (i % 2 ? 1 : -1) * 0.3;
      const pts = Array.from({ length: 9 }, (_, j) => {
        const v = j / 8;
        const d = far * (inward ? 1 - v * 0.6 : 0.25 + 0.75 * v);
        const b = a + v * curl + Math.sin(v * 5 + i * 1.7 + t * 8) * 0.13 * v;
        return { x: o.x + Math.cos(b) * d, y: o.y + Math.sin(b) * d * (z < 0.4 ? ISO_T : 0.72) };
      });
      const alpha = inward ? Math.min(1, k * 4) * (1 - k ** 4) : 1 - k * k;
      strand(g, pts, wide * (1 - 0.6 * k), i % 4 === 1 ? HOT : i % 2 ? DEEP : VOID, 0.95 * alpha, true);
      if (i % 4 === 0) strand(g, pts, wide * 0.2, EDGE, 0.85 * alpha, true);
    }
  };
  const billow = (n: number, r: number, thin: number): void => {
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + m.seed;
      const d = r * 0.62 * easeOut(k) * (0.35 + 0.65 * hash(i + m.seed));
      const p = P(m.x + Math.cos(a) * d, m.y + Math.sin(a) * d, 0.3 + 1.2 * hash(i * 5 + m.seed) + 0.3 * k);
      const size = r * (0.2 + 0.2 * easeOut(k));
      mist.add(VOLUME.gas, p.x, p.y, size, size * 0.85, FOG, (1 - k * k) * 0.92, i * 0.23, thin * k);
    }
  };
  switch (m.kind) {
    case 'shade-pass': {
      // It went straight through them: a band wrapped across the eyes, its ends whipping away.
      const eyes = P(m.x, m.y, 1.42);
      for (let i = 0; i < 5; i++) {
        const y = (i - 2) * 0.055;
        const w = 0.32 + 0.75 * easeOut(k) * (0.6 + 0.4 * hash(i + m.seed));
        const pts = Array.from({ length: 11 }, (_, n) => {
          const v = n / 10 - 0.5;
          return {
            x: eyes.x + v * 2 * w,
            y: eyes.y + y + Math.sin(v * 5 + i + t * 9) * 0.07 * (0.3 + k) - v * v * 0.25,
          };
        });
        strand(g, pts, 0.17, i === 2 ? HOT : VOID, 1 - k ** 2, true);
        if (i === 1) strand(g, pts, 0.035, EDGE, 0.9 * (1 - k), true);
      }
      thrown(7, m.r * 0.8, 0.17, 1);
      return;
    }
    case 'shade-reform':
      thrown(16, 1.15, 0.15, 0.95, true);
      stain(on.floor, m.x, m.y, 0.75 * (1 - k * 0.6), m.seed, t, VOID, 0.55 * (1 - k));
      return;
    case 'shade-rise':
      // Drawn up out of the floor by its strands.
      stain(on.floor, m.x, m.y, 0.8 * Math.sin(Math.PI * Math.min(1, k * 1.2 + 0.1)), m.seed, t, VOID, 0.75 * (1 - k));
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU + m.seed;
        const top = 1.55 * easeOut(k * 1.3 - 0.08 * hash(i)) * (0.7 + 0.3 * hash(i * 7));
        const pts = Array.from({ length: 9 }, (_, n) => {
          const v = n / 8;
          const d = 0.42 * (1 - v * 0.55);
          const turn = a + v * 1.8 + k * 2;
          const p = P(m.x + Math.cos(turn) * d, m.y + Math.sin(turn) * d, top * v);
          return { x: p.x + Math.sin(t * 7 + i + v * 5) * 0.08 * v, y: p.y };
        });
        strand(g, pts, 0.22 * (1 - k * 0.5), i % 3 ? VOID : HOT, 1 - k ** 3);
        if (i % 4 === 0) strand(g, pts, 0.05, EDGE, 0.8 * (1 - k));
      }
      return;
    case 'shade-blow':
    case 'shade-finish': {
      const r = m.r * (m.kind === 'shade-finish' ? 1.15 : 0.9);
      thrown(m.kind === 'shade-finish' ? 12 : 7, r, m.kind === 'shade-finish' ? 0.3 : 0.2, 1.05);
      if (k < 0.4)
        g.circle(c.x, c.y - 0.1, 0.24 * r * (1 - k / 0.4)).fill({ color: CORE, alpha: 0.75 * (1 - k / 0.4) });
      return;
    }
    case 'shade-field':
    case 'shade-storm':
      thrown(14, m.r * 0.9, 0.26, 0.25);
      return;
    case 'shade-fade':
      // It comes apart into flakes that sink back into the floor.
      stain(on.floor, m.x, m.y, 0.6 * (1 - k), m.seed, t, VOID, 0.6 * (1 - k));
      for (let i = 0; i < 16; i++) {
        const h = 1.75 * hash(i + m.seed);
        const drop = Math.max(0, h - 2.3 * k * k);
        const p = P(m.x, m.y, drop);
        const x = p.x + (hash(i * 3 + m.seed) - 0.5) * (0.5 + 0.7 * k);
        strand(
          g,
          [
            { x, y: p.y },
            { x: x + Math.sin(t * 6 + i) * 0.1, y: p.y - 0.28 },
          ],
          0.15 * (1 - k),
          i % 4 ? VOID : HOT,
          1 - k ** 3,
        );
      }
      return;
    case 'shade-burst':
      billow(9, m.r, 0.75);
      thrown(15, m.r * 0.95, 0.34, 0.95);
      on.floor
        .circle(m.x, m.y, m.r * easeOut(k))
        .stroke({ width: 0.16 * (1 - k) + 0.02, color: EDGE, alpha: 0.7 * (1 - k) });
      return;
    case 'shade-thorns': {
      // It goes off: smoke, and thorns out of the middle of it on every side.
      billow(12, m.r * 0.9, 0.7);
      thrown(9, m.r * 0.9, 0.24, 0.8);
      const up = easeOut(m.ageS / 0.08);
      const leave = clamp01((k - 0.6) / 0.4);
      const n = m.r > 1.2 ? 11 : 6;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + hash(i + m.seed) * 0.5;
        const d = m.r * (i % 2 ? 0.34 : 0.62) * (0.85 + 0.3 * hash(i * 3 + m.seed));
        const at = { x: m.x + Math.cos(a) * d, y: m.y + Math.sin(a) * d };
        const tall = (i % 2 ? 1.55 : 1.05) * (0.8 + 0.4 * hash(i * 7 + m.seed)) * up * (1 - leave * leave);
        // They lean outward, the way they burst.
        const bend = (Math.cos(a) - Math.sin(a)) * 0.45;
        thorn(on.strands(at, 0.02), P, at.x, at.y, tall, 0.26, bend, 1 - leave);
      }
      on.floor
        .circle(m.x, m.y, m.r * easeOut(k * 1.6))
        .stroke({ width: 0.14 * (1 - k) + 0.02, color: EDGE, alpha: 0.7 * (1 - k) });
      return;
    }
    case 'shade-star-guard': {
      // Off a guard it breaks like glass: hard slivers thrown back, a flat ring, and no smoke.
      const out = easeOut(k);
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU + hash(i + m.seed) * 0.5;
        const d = 0.2 + 0.85 * out * (0.6 + 0.4 * hash(i * 3 + m.seed));
        const p = { x: c.x + Math.cos(a) * d, y: c.y + Math.sin(a) * d * 0.8 };
        const q = { x: p.x + Math.cos(a) * 0.26, y: p.y + Math.sin(a) * 0.21 };
        strand(g, [p, q], 0.13 * (1 - k), EDGE, 1 - k * k);
        strand(g, [p, q], 0.07 * (1 - k), VOID, 1 - k * k);
      }
      g.circle(c.x, c.y, 0.25 + 0.5 * out).stroke({ width: 0.06 * (1 - k) + 0.01, color: CORE, alpha: 0.9 * (1 - k) });
      return;
    }
    default: {
      // A star has struck: it comes apart into smoke, its four points flying on.
      billow(6, 0.72, 0.7);
      thrown(7, 0.75, 0.17, 1);
      const p = easeOut(k);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU + m.seed;
        const d = 0.12 + 0.75 * p;
        const tip = { x: c.x + Math.cos(a) * (d + 0.2), y: c.y + Math.sin(a) * (d + 0.2) * 0.8 };
        strand(g, [{ x: c.x + Math.cos(a) * d, y: c.y + Math.sin(a) * d * 0.8 }, tip], 0.12 * (1 - k), EDGE, 1 - k);
      }
    }
  }
}

/** One of his stars, `r` from its middle to a point: clean black blades, dark violet light along their edges. */
export function drawStar(g: Graphics, c: Pt, r: number, turn: number, alpha = 1): void {
  if (r < 0.02) return;
  const shape = (k: number, waist: number): number[] =>
    Array.from({ length: 16 }, (_, i) => {
      // Four points, each blade a little hooked the way it spins.
      const step = i % 4;
      const a = turn + ((i - step) / 16) * TAU + [0, 0.34, 0.78, 1.2][step]!;
      const d = r * k * [1, 0.42, waist, 0.5][step]!;
      return [c.x + Math.cos(a) * d, c.y + Math.sin(a) * d * 0.82];
    }).flat();
  g.poly(shape(1.32, 0.42)).fill({ color: 0x5a3d94, alpha: 0.32 * alpha });
  g.poly(shape(1.1, 0.33)).fill({ color: EDGE, alpha });
  g.poly(shape(1, 0.26)).fill({ color: 0x0b0912, alpha });
  // The light on the bevel of each blade.
  for (let i = 0; i < 4; i++) {
    const a = turn + (i / 4) * TAU;
    const p = (d: number, off: number): Pt => ({
      x: c.x + Math.cos(a + off) * d,
      y: c.y + Math.sin(a + off) * d * 0.82,
    });
    strand(g, [p(r * 0.16, 0.2), p(r * 0.86, 0.03)], 0.05 * (r / 0.4), 0x4a3872, alpha);
  }
  g.circle(c.x, c.y, r * 0.13).fill({ color: EDGE, alpha });
}

/** A star in the air: spinning fast, with a thin black and violet trail and scraps of smoke coming off it. */
export function drawFlyingStar(f: Graphics, g: Graphics, P: Project, p: Projectile, t: number): void {
  const z = p.z ?? STAR_Z;
  const at = (back: number, side = 0, up = 0): Pt =>
    P(p.x - p.dir.x * back - p.dir.y * side, p.y - p.dir.y * back + p.dir.x * side, z + up);
  const long = Math.min(1.9, p.travelledM);
  f.circle(p.x, p.y, 0.3).fill({ color: VOID, alpha: 0.3 });
  const line = (side: number): Pt[] =>
    Array.from({ length: 9 }, (_, i) => at((long * i) / 8, side * Math.sin(i * 0.9 - t * 16)));
  strand(g, line(0.05), 0.34, 0x140e20, 0.6);
  strand(g, line(-0.07), 0.16, 0x4a3872, 0.75);
  strand(g, line(0.02), 0.045, EDGE, 0.9);
  for (let i = 0; i < 6; i++) {
    const u = (t * 2.6 + i / 6) % 1;
    if (u * 2 > p.travelledM) continue;
    const q = at(0.2 + 1.7 * u, (hash(i + p.def.id.length) - 0.5) * 0.4 * u, 0.16 * u);
    g.circle(q.x, q.y, 0.05 + 0.07 * u).fill({ color: 0x17121f, alpha: 0.55 * (1 - u) });
  }
  drawStar(g, at(0), STAR_R, -t * 21);
}

/** The star being drawn into his hand: shadow winding in, then the blades opening out of it. `k` 0 to 1. */
export function drawFormingStar(g: Graphics, h: Pt, k: number, t: number): void {
  const grown = ease(clamp01(k * 1.35));
  for (let i = 0; i < 6; i++) {
    const u = (t * 2.2 + i / 6) % 1;
    const a = i * 1.05 + u * 2.6;
    const pts = Array.from({ length: 6 }, (_, n) => {
      const d = 0.62 * (1 - u) + n * 0.05;
      return { x: h.x + Math.cos(a - n * 0.2) * d, y: h.y + Math.sin(a - n * 0.2) * d };
    });
    strand(g, pts, 0.1, i % 3 ? VOID : EDGE, 0.85 * Math.min(1, u * 4) * (1 - 0.6 * grown));
  }
  drawStar(g, h, STAR_R * grown, -t * (3 + 9 * k), Math.min(1, k * 3));
}
const STAR_R = 0.36;
const STAR_Z = 0.95;

export function drawShades(
  P: Project,
  on: ShadeLayers,
  scene: ShadeScene,
  marks: readonly ShadeMark[],
  timeS: number,
): void {
  for (const s of scene.list) {
    if (s.kind === 'field') drawField(on, P, s, scene, timeS);
    else if (s.kind === 'storm') drawStorm(on, P, s, timeS);
    else if (s.kind === 'rush') drawRush(on, P, s, timeS);
    else if (s.kind !== 'dusk') drawWake(on, P, s, timeS);
  }
  for (const m of marks) drawMark(on, P, m, timeS);
}
