import type { Graphics } from 'pixi.js';
import type { AbilityDef } from '../abilities/ability-def';
import type { AbilityFx } from '../abilities/ability-world';
import { SHADE_FADE_S, type ShadeView, spikeSpot } from '../abilities/shade-world';
import { ISO_T } from '../rendering/projection';
import type { Project, Pt } from './seal-layers';
import { VOLUME, type VolumeLayer } from './volume-layer';

/**
 * Zanei's shadows (owner brief 23/12/2026: layered darkness with body and movement, thin violet light on its edges, no plain smoke and no bright purple).
 * Everything is built the same way: a black mass, strands of it that crawl or stream, and one violet edge on the side the light catches. The zone lies on
 * the floor and stands up round its rim, the tornadoes are wound strands with a far and a near half, the spikes are faceted thorns, and the rush is a
 * stream with a head. The statue, the feint and the clones are figures, not effects: `src/app/scenes/shade-images.ts` draws those.
 */
const VOID = 0x050308;
const DEEP = 0x0f0b18;
const HOT = 0x2b1f45;
const EDGE = 0x8f74c8;
const CORE = 0xd9ccf2;
const FOG = { deep: 0x050308, hot: 0x140e20, core: 0x33264f } as const;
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
  'shade-zone': 0.7,
  'shade-storm': 0.5,
  'shade-burst': 0.9,
  'shade-smoke': 1.15,
  'shade-fade': 0.8,
  'shade-rise': 0.65,
  'shade-blow': 0.3,
  'shade-finish': 0.5,
  'shade-spike': 0.35,
  'shade-spire': 0.7,
};

export function shadeMark(fx: AbilityFx, seed: number): ShadeMark | null {
  if (fx.kind !== 'impact' || !MARK_S[fx.vfx]) return null;
  return { kind: fx.vfx, x: fx.x, y: fx.y, r: fx.radiusM ?? 1, seed, ageS: 0 };
}
export const shadeLasts = (m: ShadeMark): boolean => m.ageS < MARK_S[m.kind]!;

/** A fighter with his realm up, `k` 0 to 1 how fully it has spread. */
export interface RealmView {
  readonly x: number;
  readonly y: number;
  readonly k: number;
}

export interface ShadeScene {
  readonly list: readonly ShadeView[];
  readonly def: (ability: string) => AbilityDef | undefined;
  readonly realms: readonly RealmView[];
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

function drawZone(on: ShadeLayers, P: Project, s: ShadeView, t: number): void {
  const open = easeOut(s.ageS / 0.35);
  const k = s.goneS === null ? open : 1 - ease(clamp01(s.goneS / SHADE_FADE_S));
  if (k <= 0.01) return;
  const r = s.radiusM * (0.25 + 0.75 * k);
  const f = on.floor;
  licks(f, s.x, s.y, r, 22, s.id, t, 0.75 * k);
  stain(f, s.x, s.y, r, s.id, t, VOID, 0.55 * k);
  stain(f, s.x, s.y, r * 0.84, s.id + 3, t * 1.2, VOID, 0.4 * k);
  // Slow currents turning inside it, some catching a little violet.
  for (let i = 0; i < 9; i++) {
    const d = r * (0.25 + 0.075 * i);
    const from = t * (0.55 - 0.035 * i) + i * 2.4;
    const pts = Array.from({ length: 12 }, (_, n) => {
      const a = from + n * 0.12;
      const dd = d + Math.sin(n * 0.7 + i) * 0.09;
      return { x: s.x + Math.cos(a) * dd, y: s.y + Math.sin(a) * dd };
    });
    strand(f, pts, 0.2, i % 3 === 0 ? HOT : DEEP, 0.8 * k, true);
    if (i % 4 === 1) strand(f, pts, 0.045, EDGE, 0.5 * k, true);
  }
  // Low darkness standing round the rim and in the middle, each lump at its own depth, so fighters wade in it.
  for (let i = 0; i < 16; i++) {
    const rim = i < 11;
    const a = (i / (rim ? 11 : 5)) * TAU + t * (rim ? 0.16 : -0.22) + s.id;
    const d = r * (rim ? 0.92 : 0.45);
    const at = { x: s.x + Math.cos(a) * d, y: s.y + Math.sin(a) * d };
    const breath = 0.5 + 0.5 * Math.sin(t * 1.3 + i * 1.9);
    const c = P(at.x, at.y, 0.16 + 0.1 * breath);
    const size = (rim ? 0.62 : 0.5) + 0.12 * breath;
    on.mist(at).add(VOLUME.gas, c.x, c.y, size * 1.25, size * 0.6, FOG, (rim ? 0.78 : 0.45) * k, i * 0.17, 0.12);
    if (!rim || i % 2) continue;
    // Tendrils rising off the rim.
    const g = on.strands(at);
    const tall = (0.55 + 0.45 * breath) * k;
    const pts = Array.from({ length: 8 }, (_, n) => {
      const u = n / 7;
      const p = P(at.x, at.y, tall * u);
      return { x: p.x + Math.sin(t * 2.3 + i + u * 4) * 0.14 * u, y: p.y };
    });
    strand(g, pts, 0.24, VOID, 0.85 * k);
    if (i % 4 === 0) strand(g, pts, 0.05, EDGE, 0.55 * k);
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

function drawSpikes(on: ShadeLayers, P: Project, s: ShadeView, def: AbilityDef | undefined, t: number): void {
  const d = def?.delivery;
  if (d?.type !== 'impale') return;
  const warn = clamp01(s.ageS / d.warnS);
  const end = d.warnS + d.gapS * d.count + d.settleS;
  const leave = clamp01((s.ageS - (end - 0.28)) / 0.28);
  const k = easeOut(warn * 1.6) * (1 - leave);
  const f = on.floor;
  // The warning: his shadow gathers under the mark, exactly as wide as the spikes will reach.
  stain(f, s.x, s.y, d.radiusM * k, s.id, t * 2.2, VOID, 0.62 * k);
  f.circle(s.x, s.y, d.radiusM).stroke({ width: 0.05, color: EDGE, alpha: 0.75 * k });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + s.id;
    const u = (t * 1.6 + i * 0.29) % 1;
    const pts = Array.from({ length: 6 }, (_, n) => {
      const dd = d.radiusM * (1.5 - 1.1 * u + n * 0.07);
      return { x: s.x + Math.cos(a + n * 0.06) * dd, y: s.y + Math.sin(a + n * 0.06) * dd };
    });
    strand(f, pts, 0.15, VOID, 0.8 * k * Math.sin(Math.PI * u));
  }
  for (let i = 0; i < d.count; i++) {
    const at = spikeSpot(s, i, d);
    const since = s.ageS - (d.warnS + d.gapS * i);
    const last = i === d.count - 1;
    const full = last ? 2.35 : 1.05 + 0.25 * hash(i + s.id);
    // Only its point shows until it is due; then it is out in an instant, trembles, and is drawn back down.
    const up =
      since < 0 ? 0.1 * k * (0.7 + 0.3 * Math.sin(t * 18 + i)) : full * easeOut(since / 0.07) * (1 - leave * leave);
    const g = on.strands(at, since < 0 ? -0.05 : 0.03);
    const shake = since > 0 && since < 0.25 ? Math.sin(since * 70) * 0.03 : 0;
    const lean = (last ? 0.12 : 0.34) * (hash(i * 3 + s.id) - 0.5) * 2;
    if (since > 0)
      for (const side of [-1, 1]) {
        const b = { x: at.x + side * 0.13, y: at.y - side * 0.13 };
        thorn(g, P, b.x, b.y, up * (last ? 0.52 : 0.45), last ? 0.24 : 0.15, side * (last ? 0.34 : 0.18), 1 - leave);
      }
    thorn(g, P, at.x, at.y, up, last ? 0.46 : 0.26, lean + shake, 1 - leave);
  }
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

/** The dark that his realm sends over the whole floor, streaming away from him. */
function drawRealm(on: ShadeLayers, P: Project, r: RealmView, t: number): void {
  const f = on.floor;
  stain(f, r.x, r.y, 1.5 * r.k, 4, t, VOID, 0.35 * r.k);
  for (let i = 0; i < 16; i++) {
    const u = (t * 0.16 + i * 0.618) % 1;
    const a = i * 2.4 + Math.sin(t * 0.3 + i) * 0.2;
    const alpha = 0.32 * Math.sin(Math.PI * u) * r.k;
    const pts = Array.from({ length: 15 }, (_, n) => {
      const d = 0.6 + 6.5 * u + n * 0.24;
      const b = a + 0.7 * u + n * 0.035 + Math.sin(n * 0.45 + i + t * 0.7) * 0.03;
      return { x: r.x + Math.cos(b) * d, y: r.y + Math.sin(b) * d };
    });
    strand(f, pts, 0.75, VOID, alpha, true);
    strand(f, pts, 0.34, VOID, alpha, true);
    if (i % 4 === 0) strand(f, pts, 0.04, EDGE, alpha, true);
  }
  // Motes of dark lifting off the floor all round, never thick enough to hide anything.
  for (let i = 0; i < 18; i++) {
    const u = (t * 0.24 + i * 0.37) % 1;
    const a = i * 2.4 + t * 0.12;
    const d = 1 + 5.5 * hash(i);
    const p = P(r.x + Math.cos(a) * d, r.y + Math.sin(a) * d, 1.9 * u);
    const alpha = 0.7 * Math.sin(Math.PI * u) * r.k;
    strand(on.air, [p, { x: p.x + Math.sin(t * 2 + i) * 0.08, y: p.y + 0.24 }], 0.1, i % 6 ? VOID : EDGE, alpha);
  }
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
    case 'shade-zone':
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
    case 'shade-smoke':
      billow(15, m.r * 1.15, 0.6);
      thrown(10, m.r, 0.28, 0.8);
      return;
    case 'shade-spike':
      thrown(6, 0.55, 0.12, 0.15);
      return;
    default:
      // The great spike: the floor's dark torn up round it.
      thrown(15, m.r * 1.05, 0.3, 0.3);
      thrown(7, m.r * 0.8, 0.2, 1.7);
      on.floor
        .circle(m.x, m.y, m.r * easeOut(k))
        .stroke({ width: 0.14 * (1 - k) + 0.02, color: EDGE, alpha: 0.6 * (1 - k) });
  }
}

export function drawShades(
  P: Project,
  on: ShadeLayers,
  scene: ShadeScene,
  marks: readonly ShadeMark[],
  timeS: number,
): void {
  for (const r of scene.realms) drawRealm(on, P, r, timeS);
  for (const s of scene.list) {
    if (s.kind === 'zone') drawZone(on, P, s, timeS);
    else if (s.kind === 'storm') drawStorm(on, P, s, timeS);
    else if (s.kind === 'spikes') drawSpikes(on, P, s, scene.def(s.ability), timeS);
    else if (s.kind === 'rush') drawRush(on, P, s, timeS);
  }
  for (const m of marks) drawMark(on, P, m, timeS);
}
