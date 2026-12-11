import type { Graphics } from 'pixi.js';
import {
  CRUMBLE_S,
  PILLAR_SINK_S,
  PILLAR_STAND_S,
  ROCK_BURST_S,
  ROCK_HOVER_M,
  type StoneFist,
  type StoneHands,
  type StoneLine,
  type StonePillar,
  type StoneRock,
  type StoneWall,
  type StoneWorld,
  wallHealth,
} from '../abilities/stone-world';

type Point = { x: number; y: number };
type Project = (x: number, y: number, z?: number) => Point;
/** Hands a depth-sorted layer for a solid at this floor spot (so fighters in front of it are drawn over it). */
export type StoneLayer = (at: { x: number; y: number }, bias?: number) => Graphics;

/**
 * Quarrion's stone, drawn from the stone world's state every frame: the wall (rising, standing, cracking as it is worn down, sliding, crumbling), the four
 * cannon boulders (each its own shape and tumble), the line of slabs, the warning ring and giant fist, the two snaring hands, and the quake (spreading floor cracks,
 * ringed warnings, pillars). Flat things (warning rings, cracks, shadows) go on the floor layer; solids are small prisms drawn among the fighters in depth order.
 */
const OUTLINE = 0x1d1a16;
const TOP = 0xb3a692;
const SIDE_A = 0x8a7f70;
const SIDE_B = 0x6a6054;
const DARK = 0x3e372f;
const GOLD = 0xe2c887;
const DUST = 0x9b8f7c;

const ease = (k: number): number => 1 - (1 - Math.min(1, Math.max(0, k))) ** 3;
const clamp01 = (k: number): number => Math.min(1, Math.max(0, k));

/** A rough boulder: an irregular rounded body with a lit side, a dark underside and a few chips. `look` picks its shape. */
function boulder(
  g: Graphics,
  P: Project,
  x: number,
  y: number,
  z: number,
  r: number,
  look: number,
  spin: number,
): void {
  const c = P(x, y, z);
  // A lump of broken rock: a jagged outline of uneven vertices (its `look` fixes the shape), split into lit and shadowed facets with strata and chips.
  const n = 11;
  const pts: Point[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + spin;
    const wob = 0.72 + 0.42 * jitter(look * 7 + 3, i);
    pts.push({ x: c.x + Math.cos(a) * r * wob, y: c.y + Math.sin(a) * r * wob * 0.92 });
  }
  const flat = pts.flatMap((q) => [q.x, q.y]);
  g.poly(flat).fill({ color: SIDE_B });
  const hub = { x: c.x - r * 0.12, y: c.y - r * 0.18 };
  for (let i = 0; i < n; i++) {
    const a = pts[i]!;
    const b = pts[(i + 1) % n]!;
    // Facets facing the upper left catch the light; the ones turned away fall into shadow.
    const mid = Math.atan2((a.y + b.y) / 2 - c.y, (a.x + b.x) / 2 - c.x);
    const facing = Math.cos(mid - Math.PI * 1.25);
    const color = facing > 0.55 ? TOP : facing > 0 ? 0x9b8e7a : facing > -0.5 ? SIDE_A : DARK;
    g.poly([a.x, a.y, b.x, b.y, hub.x, hub.y]).fill({ color });
    g.moveTo(hub.x, hub.y).lineTo(a.x, a.y).stroke({ width: 0.014, color: OUTLINE, alpha: 0.5 });
  }
  g.poly(flat).stroke({ width: 0.03, color: OUTLINE, alpha: 0.95, join: 'round' });
  // Two strata cracks across the body and a chipped corner.
  for (let i = 0; i < 2; i++) {
    const a = pts[(2 + i * 4 + look) % n]!;
    const b = pts[(5 + i * 4 + look) % n]!;
    g.moveTo(a.x, a.y)
      .lineTo((a.x + b.x) / 2 + r * 0.1, (a.y + b.y) / 2 - r * 0.06)
      .lineTo(b.x, b.y)
      .stroke({ width: 0.016, color: OUTLINE, alpha: 0.6, join: 'round' });
  }
  const chip = pts[(look + 1) % n]!;
  g.poly([chip.x, chip.y, chip.x + r * 0.22, chip.y + r * 0.1, chip.x + r * 0.08, chip.y + r * 0.26]).fill({
    color: SIDE_A,
  });
}

/** Cracks across a prism's face, more of them the more it is worn down. */
function cracks(g: Graphics, P: Project, w: StoneWall, height: number, damage: number): void {
  const n = Math.floor(damage * 7);
  const px = -w.dirY;
  const py = w.dirX;
  const hw = w.widthM / 2;
  const hd = w.spec.thicknessM / 2;
  for (let i = 0; i < n; i++) {
    const u = ((i * 0.37 + 0.13) % 1) * 2 - 1;
    const a = P(w.x + w.dirX * hd + px * hw * u, w.y + w.dirY * hd + py * hw * u, height * 0.95);
    const m = P(
      w.x + w.dirX * hd + px * hw * (u + 0.08 * ((i % 3) - 1)),
      w.y + w.dirY * hd + py * hw * (u + 0.08),
      height * 0.5,
    );
    const b = P(w.x + w.dirX * hd + px * hw * (u - 0.05), w.y + w.dirY * hd + py * hw * (u - 0.05), height * 0.05);
    g.moveTo(a.x, a.y).lineTo(m.x, m.y).lineTo(b.x, b.y).stroke({ width: 0.025, color: OUTLINE, alpha: 0.85 });
  }
}

/** A puff of dust at floor point (x, y): soft, fading discs. */
function puff(f: Graphics, x: number, y: number, r: number, alpha: number): void {
  f.circle(x, y, r).fill({ color: DUST, alpha: alpha * 0.35 });
  f.circle(x, y, r * 0.6).fill({ color: DUST, alpha: alpha * 0.3 });
}

/** A warning ring on the floor that pulses and fills in as the time runs out. */
function warnRing(f: Graphics, x: number, y: number, r: number, k: number, t: number): void {
  const pulse = 0.55 + 0.45 * Math.sin(t * 16);
  f.circle(x, y, r).fill({ color: GOLD, alpha: 0.1 + 0.2 * k });
  f.circle(x, y, r).stroke({ width: 0.06, color: 0xffd36a, alpha: 0.45 + 0.4 * pulse });
  f.circle(x, y, r * (1 - 0.75 * k)).stroke({ width: 0.035, color: 0xfff0c8, alpha: 0.7 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + t;
    f.moveTo(x + Math.cos(a) * r * 0.2, y + Math.sin(a) * r * 0.2)
      .lineTo(x + Math.cos(a + 0.2) * r * 0.9, y + Math.sin(a + 0.2) * r * 0.9)
      .stroke({ width: 0.03, color: OUTLINE, alpha: 0.5 * k });
  }
}

function drawWall(f: Graphics, P: Project, layer: StoneLayer, w: StoneWall, t: number): void {
  const d = w.spec;
  const full = 1.7;
  const rise = w.phase === 'rise' ? ease(w.ageS / d.riseS) : 1;
  const crumble = w.phase === 'crumble' ? clamp01(w.crumbleS / CRUMBLE_S) : 0;
  const h = full * rise * (1 - crumble * 0.9);
  const dir = { x: w.dirX, y: w.dirY };
  const g = layer({ x: w.x, y: w.y });
  const hurt = clamp01(1 - w.hurtS / 0.15);
  if (rise < 1) puff(f, w.x, w.y, w.widthM * 0.4 * rise, 0.7 * (1 - rise));
  f.ellipse(w.x, w.y, w.widthM * 0.6, d.thicknessM * 0.9).fill({ color: 0x000000, alpha: 0.25 * rise });
  if (h <= 0.01) return;
  // One uneven mass of rock (the same craggy build as Ground Step's walls), erupting out of broken ground and settling as it rises. Its own seed keeps its shape.
  const px = -w.dirY;
  const py = w.dirX;
  const seed = seedOf(w.id);
  // The broken ground is part of the floor: it stays where the wall rose, at the wall's original width, however far the wall is pushed. A piece broken
  // off the wall does not draw it again.
  if (w.id === w.homeId)
    groundBreak(
      f,
      { x: w.homeX, y: w.homeY },
      dir,
      d.thicknessM / 2,
      d.widthM / 2,
      rise * (1 - crumble),
      seedOf(w.homeId),
    );
  rockWall(g, P, { x: w.x, y: w.y }, dir, d.thicknessM / 2, w.widthM / 2, Math.max(0.05, (h / full) * 1.15), seed);
  if (hurt > 0) {
    const half = w.widthM / 2;
    const quad = [
      P(w.x - px * half, w.y - py * half, h * 0.45),
      P(w.x + px * half, w.y + py * half, h * 0.45),
      P(w.x + px * half, w.y + py * half, 0),
      P(w.x - px * half, w.y - py * half, 0),
    ];
    g.poly(quad.flatMap((q) => [q.x, q.y])).fill({ color: 0xffffff, alpha: hurt * 0.4 });
  }
  const damage = 1 - wallHealth(w);
  if (damage > 0.1 && crumble === 0) cracks(g, P, w, h, damage);
  if (w.phase === 'slide') {
    for (let i = 0; i < 3; i++)
      puff(
        f,
        w.x - w.dirX * (d.thicknessM / 2 + 0.2 * i) + px * (i - 1) * 0.8,
        w.y - w.dirY * (d.thicknessM / 2 + 0.2 * i) + py * (i - 1) * 0.8,
        0.3 + 0.1 * i,
        0.6,
      );
  }
  if (crumble > 0) {
    for (let i = 0; i < 8; i++) {
      const a = i * 0.9 + w.x;
      const fall = crumble * crumble;
      const p = P(
        w.x + Math.cos(a) * crumble * 1.1,
        w.y + Math.sin(a) * crumble * 0.8,
        Math.max(0, 0.9 - fall * 1.2 + 0.4 * Math.sin(crumble * 3 + i)),
      );
      g.circle(p.x, p.y, 0.09 + 0.03 * (i % 3)).fill({ color: i % 2 ? SIDE_A : SIDE_B });
    }
  }
  void t;
}

function drawRock(f: Graphics, P: Project, layer: StoneLayer, r: StoneRock, t: number): void {
  const g = layer({ x: r.x, y: r.y }, 0.01);
  const radius = r.spec.radiusM * 1.1;
  if (r.phase === 'burst') {
    const k = clamp01(r.burstS / ROCK_BURST_S);
    puff(f, r.x, r.y, 0.4 + k * 1.2, 1 - k);
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9 + r.index;
      const p = P(
        r.x + Math.cos(a) * k * 1.2,
        r.y + Math.sin(a) * k * 0.9,
        Math.max(0, r.z + 0.4 * Math.sin(k * 3) - k * k * 0.6),
      );
      const sz = 0.12 * (1 - k * 0.5);
      g.poly([
        p.x - sz,
        p.y,
        p.x - sz * 0.2,
        p.y - sz * 1.1,
        p.x + sz,
        p.y - sz * 0.3,
        p.x + sz * 0.5,
        p.y + sz * 0.7,
      ]).fill({
        color: i % 2 ? SIDE_A : SIDE_B,
        alpha: 1 - k,
      });
    }
    return;
  }
  const rise = r.phase === 'rise' ? ease(r.ageS / r.spec.riseS) : 1;
  const z = r.phase === 'rise' ? r.z : r.z;
  f.ellipse(r.x, r.y, radius * 0.9, radius * 0.5).fill({ color: 0x000000, alpha: 0.3 * rise });
  if (r.phase === 'rise') puff(f, r.x, r.y, radius * (1.5 - rise), 0.6 * (1 - rise));
  if (r.phase === 'fly') {
    for (let i = 1; i <= 4; i++) {
      const p = P(r.x - r.vx * 0.03 * i, r.y - r.vy * 0.03 * i, z);
      g.circle(p.x, p.y, radius * (1 - i * 0.18)).fill({ color: DUST, alpha: 0.28 - i * 0.05 });
    }
  }
  boulder(g, P, r.x, r.y, z, radius * (0.5 + 0.5 * rise), r.look, r.spin + t * 0);
  void ROCK_HOVER_M;
}

/** A repeatable 0..1 value from a seed and an index (never flickers between frames). */
function jitter(seed: number, n: number): number {
  const v = Math.sin(seed * 12.9898 + n * 78.233) * 43758.5453;
  return v - Math.floor(v);
}

/** A number from a text id, so each wall keeps its own rock shape. */
function seedOf(id: string): number {
  let h = 7;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 9973;
  return h;
}

/**
 * Where stone meets the floor (owner, 12/12/2026: the rock must feel part of the arena, erupting from beneath it, not set down on it): a dark
 * upheaved skirt of earth round the foot, jagged cracks running out across the floor, and a scatter of loose chips. Drawn on the floor layer, under the rock.
 */
function groundBreak(
  f: Graphics,
  c: Point,
  dir: Point,
  halfAlong: number,
  halfAcross: number,
  k: number,
  seed: number,
): void {
  if (k <= 0.02) return;
  const px = -dir.y;
  const py = dir.x;
  const at = (a: number, b: number): Point => ({ x: c.x + dir.x * a + px * b, y: c.y + dir.y * a + py * b });
  const skirt = Array.from({ length: 18 }, (_, j) => {
    const a = (j / 18) * Math.PI * 2;
    const wob = 1 + (jitter(seed, j + 300) - 0.5) * 0.35;
    const q = at(Math.cos(a) * (halfAlong + 0.3 * k) * wob, Math.sin(a) * (halfAcross + 0.22 * k) * wob);
    return [q.x, q.y];
  }).flat();
  f.poly(skirt).fill({ color: DARK, alpha: 0.3 * k });
  const cracks = 9;
  for (let i = 0; i < cracks; i++) {
    const a = (i / cracks) * Math.PI * 2 + jitter(seed, i + 320) * 0.5;
    const r0 = Math.hypot(Math.cos(a) * halfAlong, Math.sin(a) * halfAcross);
    const len = (0.5 + 0.9 * jitter(seed, i + 340)) * k;
    const a1 = a + (jitter(seed, i + 360) - 0.5) * 0.5;
    const p0 = at(Math.cos(a) * r0, Math.sin(a) * r0);
    const p1 = at(Math.cos(a) * (r0 + len * 0.5), Math.sin(a) * (r0 + len * 0.5));
    const p2 = at(Math.cos(a1) * (r0 + len), Math.sin(a1) * (r0 + len));
    f.moveTo(p0.x, p0.y)
      .lineTo(p1.x, p1.y)
      .lineTo(p2.x, p2.y)
      .stroke({ width: 0.045, color: OUTLINE, alpha: 0.75 * k, join: 'round' });
  }
  for (let i = 0; i < 7; i++) {
    const o = at(
      (jitter(seed, i + 380) - 0.5) * 2 * (halfAlong + 0.7),
      (jitter(seed, i + 400) - 0.5) * 2 * (halfAcross + 0.5),
    );
    const r = (0.05 + 0.06 * jitter(seed, i + 420)) * k;
    f.poly([o.x - r, o.y, o.x, o.y - r, o.x + r * 1.1, o.y + r * 0.2, o.x + r * 0.2, o.y + r * 0.7]).fill({
      color: i % 2 ? SIDE_A : SIDE_B,
    });
  }
}

/**
 * One wall of rock (owner, 12/12/2026: separate walls with gaps, each a natural uneven mountain, not a rectangular block). The wall's footprint is an
 * irregular oblong; across its width a jagged crest of peaks and notches (from its own seed, so it never flickers) rises, tapering inward from the foot, and
 * every stretch of crest between two peaks is its own facet with its own light, so the wall reads as broken, faceted rock. `k` is how far it has risen.
 */
function rockWall(
  g: Graphics,
  P: Project,
  c: Point,
  dir: Point,
  halfAlong: number,
  halfAcross: number,
  k: number,
  seed: number,
): void {
  const px = -dir.y;
  const py = dir.x;
  const at = (a: number, b: number, z: number): Point => P(c.x + dir.x * a + px * b, c.y + dir.y * a + py * b, z);
  const rnd = (n: number): number => {
    const v = Math.sin(seed * 12.9898 + n * 78.233) * 43758.5453;
    return v - Math.floor(v);
  };
  const N = 9;
  // Positions across the width (slightly uneven), each with a peak height and how far in from the foot it stands.
  const cols = Array.from({ length: N }, (_, i) => {
    const u = i / (N - 1);
    const b = -halfAcross + u * 2 * halfAcross + (i > 0 && i < N - 1 ? (rnd(i) - 0.5) * 0.22 : 0);
    const bulge = Math.sin(u * Math.PI) ** 0.7; // a mountain: tall in the middle, falling away to both ends
    const h = (0.55 + 0.75 * bulge) * (0.62 + 0.55 * rnd(i + 20)) * k;
    return {
      b,
      h: Math.max(0.12 * k, h),
      inA: halfAlong * (0.1 + 0.4 * rnd(i + 40)),
      wobble: (rnd(i + 60) - 0.5) * 0.2,
    };
  });
  const foot = (side: 1 | -1, i: number): Point => {
    const co = cols[i]!;
    // The footprint is uneven too: the long edges wander by a few centimetres.
    return at(side * (halfAlong + (rnd(i + 80 + (side > 0 ? 0 : 9)) - 0.5) * 0.18), co.b, 0);
  };
  const peak = (side: 1 | -1, i: number): Point => {
    const co = cols[i]!;
    return at(side * (halfAlong - co.inA), co.b + co.wobble, co.h);
  };
  // The two long sides, the one nearer the camera last. Each is a band between the foot line and the jagged crest line.
  const sides = ([-1, 1] as const)
    .map((side) => {
      const pts = [...cols.map((_, i) => foot(side, i)), ...cols.map((_, i) => peak(side, cols.length - 1 - i))];
      const depth = cols.reduce((s2, _, i) => s2 + foot(side, i).y, 0) / N;
      return { side, pts, depth };
    })
    .sort((m, n) => m.depth - n.depth);
  // The far side first, the two solid ends (so nothing is hollow: the whole body is filled, foot to crest), then the crest facets, then the near side over it.
  const far = sides[0]!;
  const near = sides[1]!;
  g.poly(far.pts.flatMap((q) => [q.x, q.y])).fill({ color: SIDE_B });
  for (const i of [0, N - 1]) {
    const end = [foot(-1, i), foot(1, i), peak(1, i), peak(-1, i)];
    g.poly(end.flatMap((q) => [q.x, q.y])).fill({ color: DARK });
    g.poly(end.flatMap((q) => [q.x, q.y])).stroke({ width: 0.02, color: OUTLINE, alpha: 0.85, join: 'round' });
  }
  // The solid core under the crest between the long sides, so the body reads as one mass of rock from every angle.
  const core = cols.flatMap((_, i) => [foot(-1, i), foot(1, i), peak(1, i), peak(-1, i)]);
  g.poly(core.flatMap((q) => [q.x, q.y])).fill({ color: SIDE_B });
  for (let i = 0; i < N - 1; i++) {
    const quad = [peak(-1, i), peak(1, i), peak(1, i + 1), peak(-1, i + 1)];
    const lit = i % 2 === 0 ? TOP : 0x9b8e7a;
    g.poly(quad.flatMap((q) => [q.x, q.y])).fill({ color: lit });
    g.poly(quad.flatMap((q) => [q.x, q.y])).stroke({ width: 0.012, color: OUTLINE, alpha: 0.45, join: 'round' });
  }
  g.poly(near.pts.flatMap((q) => [q.x, q.y])).fill({ color: SIDE_A });
  // Rock strata: a few uneven cracks running down the near face from the crest, and a darker band at its foot.
  for (let i = 1; i < N - 1; i += 2) {
    const top = peak(near.side, i);
    const base = foot(near.side, i);
    const mid = { x: (top.x + base.x) / 2 + (rnd(i + 100) - 0.5) * 0.14, y: (top.y + base.y) / 2 };
    g.moveTo(top.x, top.y)
      .lineTo(mid.x, mid.y)
      .lineTo(base.x + (rnd(i + 120) - 0.5) * 0.1, base.y)
      .stroke({ width: 0.016, color: OUTLINE, alpha: 0.55, join: 'round' });
  }
  for (let i = 0; i < N - 1; i++) {
    const a = foot(near.side, i);
    const b = foot(near.side, i + 1);
    const a2 = { x: a.x, y: a.y - 0.12 * k };
    const b2 = { x: b.x, y: b.y - 0.12 * k };
    g.poly([a.x, a.y, b.x, b.y, b2.x, b2.y, a2.x, a2.y]).fill({ color: DARK, alpha: 0.35 });
  }
  // The outline follows the jagged silhouette and the feet, and the notches between the peaks are picked out.
  const sil = [...cols.map((_, i) => peak(near.side, i))];
  g.poly(near.pts.flatMap((q) => [q.x, q.y])).stroke({ width: 0.026, color: OUTLINE, alpha: 0.9, join: 'round' });
  g.moveTo(sil[0]!.x, sil[0]!.y);
  for (const q of sil.slice(1)) g.lineTo(q.x, q.y);
  g.stroke({ width: 0.02, color: OUTLINE, alpha: 0.7, join: 'round' });
  // A few loose chips at the foot, so it never sits like a clean block.
  for (let i = 0; i < 4; i++) {
    const o = at((rnd(i + 200) - 0.5) * 2 * (halfAlong + 0.25), (rnd(i + 210) - 0.5) * 2 * halfAcross, 0);
    const r = 0.06 + 0.07 * rnd(i + 220);
    g.poly([o.x - r, o.y, o.x - r * 0.2, o.y - r * 1.1, o.x + r, o.y - r * 0.3, o.x + r * 0.6, o.y + r * 0.4]).fill({
      color: SIDE_A,
    });
    g.poly([o.x - r, o.y, o.x - r * 0.2, o.y - r * 1.1, o.x + r, o.y - r * 0.3, o.x + r * 0.6, o.y + r * 0.4]).stroke({
      width: 0.012,
      color: OUTLINE,
      alpha: 0.7,
    });
  }
}

function drawLine(f: Graphics, P: Project, layer: StoneLayer, l: StoneLine): void {
  const d = l.spec;
  const dir = { x: l.dirX, y: l.dirY };
  for (let i = 0; i < l.slabs.length; i++) {
    const s = l.slabs[i]!;
    const rise = ease(s.ageS / 0.14);
    const sink = clamp01((s.ageS - d.lingerS) / 0.4);
    const k = rise * (1 - sink);
    puff(f, s.x, s.y, 0.5 + 0.4 * (1 - rise), 0.8 * (1 - clamp01(s.ageS / 0.5)));
    if (k < 0.04) continue;
    const g = layer({ x: s.x, y: s.y });
    // A soft contact shadow lying along the wall (turned with it), never a loose shape beside it.
    const shade = Array.from({ length: 16 }, (_, j) => {
      const a = (j / 16) * Math.PI * 2;
      const u = Math.cos(a) * (d.wallM * 0.5 + 0.18);
      const v = Math.sin(a) * (d.widthM * 0.5 + 0.1);
      return [s.x + dir.x * u - dir.y * v, s.y + dir.y * u + dir.x * v];
    }).flat();
    f.poly(shade).fill({ color: 0x000000, alpha: 0.2 * k });
    groundBreak(f, { x: s.x, y: s.y }, dir, d.wallM * 0.5, d.widthM * 0.5, k, s.index + 1);
    rockWall(g, P, { x: s.x, y: s.y }, dir, d.wallM * 0.5, d.widthM * 0.5, k, s.index + 1);
  }
}

/** An irregular chunk of rock (not a rounded box): a jittered polygon with a lit facet and a dark one, outlined. */
function chunk(g: Graphics, cx: number, cy: number, w: number, h: number, seed: number, lit: number): void {
  const n = 7;
  const pts = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 + 0.3;
    const wob = 0.78 + 0.35 * jitter(seed, i + 500);
    return { x: cx + Math.cos(a) * w * 0.5 * wob, y: cy + Math.sin(a) * h * 0.5 * wob };
  });
  const flat = pts.flatMap((q) => [q.x, q.y]);
  g.poly(flat).fill({ color: SIDE_A });
  const facet = [pts[0]!, pts[1]!, pts[2]!, { x: cx, y: cy }].flatMap((q) => [q.x, q.y]);
  g.poly(facet).fill({ color: lit });
  const shade = [pts[3]!, pts[4]!, pts[5]!, { x: cx, y: cy }].flatMap((q) => [q.x, q.y]);
  g.poly(shade).fill({ color: SIDE_B });
  g.poly(flat).stroke({ width: 0.035, color: OUTLINE, alpha: 0.9, join: 'round' });
}

/**
 * A stone fist driven up through the floor (owner, 12/12/2026: no cubes; natural, uneven rock): a craggy forearm of layered, jagged stone rising out of broken
 * ground, topped with four irregular knuckle-stones and a thumb-stone.
 */
function fistShape(
  f: Graphics,
  g: Graphics,
  P: Project,
  x: number,
  y: number,
  h: number,
  r: number,
  facing: Point,
  seed: number,
): void {
  const dir = { x: facing.x, y: facing.y };
  const column = Math.max(0.1, h - r * 1.2);
  groundBreak(f, { x, y }, dir, r * 0.9, r * 0.9, clamp01(h / 1.2), seed);
  rockWall(g, P, { x, y }, dir, r * 0.8, r * 0.85, Math.max(0.08, column / 1.3), seed);
  const base = P(x, y, h - r * 0.8);
  chunk(g, base.x, base.y - r * 0.5, r * 2.3, r * 1.9, seed + 1, TOP);
  for (let i = 0; i < 4; i++) {
    const kx = base.x - r * 0.8 + i * r * 0.53;
    chunk(g, kx, base.y - r * 1.2, r * 0.62, r * 0.78, seed + 10 + i, i % 2 ? TOP : 0x9b8e7a);
  }
  chunk(g, base.x - r * 1.05, base.y - r * 0.4, r * 0.7, r * 0.7, seed + 30, 0x9b8e7a);
}

function drawFist(f: Graphics, P: Project, layer: StoneLayer, fist: StoneFist, t: number): void {
  const d = fist.spec;
  if (fist.phase === 'warn') {
    warnRing(f, fist.x, fist.y, d.radiusM, clamp01(fist.phaseS / d.warnS), t);
    return;
  }
  const full = 3.2;
  const h =
    fist.phase === 'erupt' ? full * ease(fist.phaseS / 0.18) : full * (1 - clamp01(fist.phaseS / PILLAR_SINK_S));
  const g = layer({ x: fist.x, y: fist.y });
  puff(f, fist.x, fist.y, d.radiusM * (0.8 + 0.5 * clamp01(fist.phaseS / 0.4)), 0.6 * (1 - clamp01(fist.phaseS / 0.8)));
  f.circle(fist.x, fist.y, d.radiusM * 1.05).stroke({ width: 0.05, color: OUTLINE, alpha: 0.5 });
  if (h > 0.05)
    fistShape(
      f,
      g,
      P,
      fist.x,
      fist.y,
      h,
      d.radiusM * 0.55,
      { x: 1, y: 0 },
      seedOf(`${fist.x.toFixed(1)}${fist.y.toFixed(1)}`),
    );
}

function drawHands(f: Graphics, P: Project, layer: StoneLayer, hd: StoneHands, t: number): void {
  const d = hd.spec;
  const R = d.radiusM;
  let open = 1;
  let rise = 1;
  let broken = 0;
  if (hd.phase === 'warn') {
    const k = clamp01(hd.phaseS / d.warnS);
    warnRing(f, hd.x, hd.y, R, k, t);
    rise = ease(k * 1.4);
  } else if (hd.phase === 'close') open = 1 - ease(hd.phaseS / d.closeS);
  else if (hd.phase === 'hold') open = 0;
  else broken = clamp01(hd.phaseS / 0.5);
  const reach = R * (0.95 * open + 0.25 * (1 - open));
  const g = layer({ x: hd.x, y: hd.y });
  if (hd.phase === 'hold') {
    f.circle(hd.x, hd.y, R * 0.9).fill({ color: GOLD, alpha: 0.12 + 0.08 * Math.sin(t * 20) });
  }
  for (const side of [-1, 1]) {
    const bx = hd.x;
    const by = hd.y + side * reach;
    const hh = (1.9 * rise - broken * 1.2) * (1 - broken * 0.5);
    if (hh <= 0.05) continue;
    const dir = { x: 1, y: 0 };
    const lean = -side * 0.35 * (1 - open) * 0 - side * 0.15 * (1 - open);
    rockWall(
      g,
      P,
      { x: bx, y: by + side * broken * 0.9 },
      dir,
      R * 0.28,
      R * 0.7,
      Math.max(0.08, (hh * 0.8) / 1.3),
      31 + side,
    );
    // The fingers: four stone columns bending in over the middle as the hand closes.
    for (let i = 0; i < 4; i++) {
      const fx = bx - R * 0.5 + i * (R * 0.33);
      const fy = by - side * R * 0.2 * (1 - open) + side * broken * 0.9;
      rockWall(
        g,
        P,
        { x: fx, y: fy + lean * hh * 0.4 },
        dir,
        R * 0.1,
        R * 0.12,
        Math.max(0.05, (hh * 0.3) / 1.3),
        41 + i + side * 5,
      );
    }
  }
  if (broken > 0) {
    for (let i = 0; i < 9; i++) {
      const a = i * 0.7;
      const p = P(
        hd.x + Math.cos(a) * R * broken * 1.1,
        hd.y + Math.sin(a) * R * broken * 1.1,
        Math.max(0, 0.8 - broken * broken),
      );
      g.circle(p.x, p.y, 0.11).fill({ color: i % 2 ? SIDE_A : SIDE_B, alpha: 1 - broken * 0.6 });
    }
    puff(f, hd.x, hd.y, R * (0.5 + broken), 0.7 * (1 - broken));
  }
}

function drawPillar(f: Graphics, P: Project, layer: StoneLayer, p: StonePillar, quakeAge: number, t: number): void {
  const warnS = 0.8;
  if (p.phase === 'wait') {
    const left = p.atS - quakeAge;
    if (left < warnS) warnRing(f, p.x, p.y, p.radiusM, clamp01(1 - left / warnS), t);
    return;
  }
  const full = p.big ? 5 : 3;
  const h = p.phase === 'erupt' ? full * ease(p.phaseS / 0.2) : full * (1 - clamp01(p.phaseS / PILLAR_SINK_S));
  const g = layer({ x: p.x, y: p.y });
  puff(f, p.x, p.y, p.radiusM * (1 + 0.6 * clamp01(p.phaseS / 0.5)), 0.7 * (1 - clamp01(p.phaseS / PILLAR_STAND_S)));
  if (h > 0.05) {
    // A spire of broken mountain rock: a tall craggy mass with a second, shorter outcrop leaning against it, rising out of upheaved, cracked ground.
    const seed = seedOf(`${p.x.toFixed(1)}${p.y.toFixed(1)}`);
    const jag = { x: Math.cos(seed), y: Math.sin(seed) };
    groundBreak(f, { x: p.x, y: p.y }, jag, p.radiusM * 0.9, p.radiusM * 0.9, clamp01(h / 2), seed);
    rockWall(g, P, { x: p.x, y: p.y }, jag, p.radiusM * 0.8, p.radiusM * 0.85, Math.max(0.08, h / 1.3), seed);
    rockWall(
      g,
      P,
      { x: p.x + 0.25, y: p.y - 0.2 },
      { x: -jag.y, y: jag.x },
      p.radiusM * 0.45,
      p.radiusM * 0.5,
      Math.max(0.05, (h * 0.55) / 1.3),
      seed + 7,
    );
  }
}

/** Draw all of Quarrion's stone: floor marks into `f`, solids into depth-sorted layers from `layer`. */
export function drawStone(
  f: Graphics,
  _g: Graphics,
  P: Project,
  world: StoneWorld,
  t: number,
  layer: StoneLayer,
): void {
  for (const w of world.walls) drawWall(f, P, layer, w, t);
  for (const l of world.lines) drawLine(f, P, layer, l);
  for (const fist of world.fists) drawFist(f, P, layer, fist, t);
  for (const h of world.hands) drawHands(f, P, layer, h, t);
  for (const q of world.quakes) {
    // The floor splits outward from the centre over the first part of the quake, with dust rising from the cracks.
    const spread = ease(q.ageS / q.spec.crackS);
    const r = q.spec.radiusM * spread;
    f.circle(q.x, q.y, q.spec.radiusM).fill({ color: DARK, alpha: 0.12 * spread });
    f.circle(q.x, q.y, q.spec.radiusM).stroke({ width: 0.05, color: GOLD, alpha: 0.35 + 0.2 * Math.sin(t * 10) });
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + Math.sin(i * 7.1) * 0.15;
      const mid = r * (0.45 + 0.1 * Math.sin(i * 3.3));
      f.moveTo(q.x, q.y)
        .lineTo(q.x + Math.cos(a + 0.12) * mid, q.y + Math.sin(a + 0.12) * mid)
        .lineTo(q.x + Math.cos(a - 0.05) * r, q.y + Math.sin(a - 0.05) * r)
        .stroke({ width: 0.07, color: OUTLINE, alpha: 0.9 });
      f.moveTo(q.x, q.y)
        .lineTo(q.x + Math.cos(a + 0.12) * mid, q.y + Math.sin(a + 0.12) * mid)
        .lineTo(q.x + Math.cos(a - 0.05) * r, q.y + Math.sin(a - 0.05) * r)
        .stroke({ width: 0.02, color: 0xffd36a, alpha: 0.7 * spread });
      if (spread > 0.2 && i % 2 === 0) puff(f, q.x + Math.cos(a) * r * 0.8, q.y + Math.sin(a) * r * 0.8, 0.35, 0.5);
    }
    for (const p of q.pillars) drawPillar(f, P, layer, p, q.ageS, t);
  }
  for (const r of world.rocks) drawRock(f, P, layer, r, t);
}
