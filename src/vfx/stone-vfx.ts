import type { Graphics } from 'pixi.js';
import {
  CRUMBLE_S,
  PILLAR_SINK_S,
  PILLAR_STAND_S,
  ROCK_BURST_S,
  ROCK_HOVER_M,
  ROCK_SINK_S,
  SNARE_CLOSED_M,
  SNARE_HALF_D_M,
  SNARE_HALF_W_M,
  type StoneHands,
  type StoneLine,
  type StonePillar,
  type StoneRock,
  type StoneSpikes,
  type StoneWall,
  type StoneWorld,
  wallHealth,
} from '../abilities/stone-world';

type Point = { x: number; y: number };
type Project = (x: number, y: number, z?: number) => Point;
/** Hands a depth-sorted layer for a solid at this floor spot (so fighters in front of it are drawn over it). */
export type StoneLayer = (at: { x: number; y: number }, bias?: number) => Graphics;

/**
 * Brock's stone, drawn from the stone world's state every frame: the wall (rising, standing, cracking as it is worn down, sliding, crumbling), the four
 * cannon boulders (each its own shape and tumble), the line of slabs, the three seismic spikes, the two snaring hands, and the quake (spreading floor cracks,
 * ringed warnings, pillars). Flat things (warning rings, cracks, shadows) go on the floor layer; every rock is drawn among the fighters at the depth of its own foot.
 */
const OUTLINE = 0x1d1a16;
// Warm sandstone: sunlit cream on top, honey on the faces, umber where it turns from the light.
const TOP = 0xdcc8a0;
const LIT = 0xbca682;
const SIDE_A = 0x978064;
const SIDE_B = 0x6d5843;
const DARK = 0x40322a;
const EARTH = 0x57453a;
const GOLD = 0xe2c887;
const DUST = 0xc4ad88;

const ease = (k: number): number => 1 - (1 - Math.min(1, Math.max(0, k))) ** 3;
const clamp01 = (k: number): number => Math.min(1, Math.max(0, k));

/**
 * A rock cannon's boulder (owner, 15/12/2026: rough, rugged, rocky; detailed stone, uneven edges, natural texture and depth, with no artificial stripes or
 * segment lines). Its `look` fixes one jagged shape for the whole flight: an uneven outline of blunt corners and chipped notches, lit facet by facet from
 * the upper left (each facet takes its light from the way it faces), with a few hairline cracks, pits and flecks across the face and a dark underside for
 * depth. The shape is only turned (`spin`), never re-rolled, so it holds steady through every frame.
 */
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
  const n = 11;
  const verts = Array.from({ length: n }, (_, i) => {
    const a = ((i + (jitter(look * 11 + 1, i) - 0.5) * 0.55) / n) * Math.PI * 2 + spin;
    const notch = i % 3 === 1 ? 0.8 : 1; // chipped corners between the blunt ones
    const rad = r * (0.8 + 0.34 * jitter(look * 13 + 5, i)) * notch;
    return { a, x: c.x + Math.cos(a) * rad, y: c.y + Math.sin(a) * rad * 0.94 };
  });
  const flat = verts.flatMap((q) => [q.x, q.y]);
  // Underside: a darker, lower copy of the outline so the stone has weight.
  g.poly(verts.flatMap((q) => [q.x + r * 0.05, q.y + r * 0.12])).fill({ color: DARK });
  g.poly(flat).fill({ color: SIDE_B });
  const palette = [DARK, SIDE_B, SIDE_A, LIT, TOP];
  // A broad face turned to the light, and a bevel of smaller faces falling away from it to the edge.
  const hub = { x: c.x - r * 0.1, y: c.y - r * 0.14 };
  const face = verts.map((v, i) => {
    const k = 0.5 + 0.18 * jitter(look * 59 + 3, i);
    return { x: hub.x + (v.x - c.x) * k, y: hub.y + (v.y - c.y) * k };
  });
  for (let i = 0; i < n; i++) {
    const [v0, v1, f0, f1] = [verts[i]!, verts[(i + 1) % n]!, face[i]!, face[(i + 1) % n]!];
    const mid = (v0.a + v1.a) / 2;
    // Facing the light (up and to the left) is bright; away from it, dark. A little noise keeps neighbours from matching.
    const lit = -Math.cos(mid) * 0.55 - Math.sin(mid) * 0.8 + (jitter(look * 17 + 9, i) - 0.5) * 0.5;
    const pick = Math.min(palette.length - 1, Math.max(0, Math.floor(((lit + 1) / 2) * palette.length)));
    g.poly([f0.x, f0.y, v0.x, v0.y, v1.x, v1.y, f1.x, f1.y]).fill({ color: palette[pick]! });
  }
  g.poly(face.flatMap((q) => [q.x, q.y])).fill({ color: LIT });
  // The face is broken once across: the upper part catches the light, the lower one does not.
  const from = Math.floor(jitter(look * 61 + 5, 1) * n);
  g.poly([4, 5, 6, 7, 8].flatMap((q) => [face[(from + q) % n]!.x, face[(from + q) % n]!.y])).fill({
    color: SIDE_A,
    alpha: 0.7,
  });
  // Hairline cracks running in from the edge, and pits and flecks across the face.
  for (let i = 0; i < 3; i++) {
    const v = verts[Math.floor(jitter(look * 19 + 2, i) * n)]!;
    const k = 0.35 + 0.3 * jitter(look * 23 + 4, i);
    const mx = v.x + (hub.x - v.x) * k + (jitter(look * 29 + 6, i) - 0.5) * r * 0.2;
    const my = v.y + (hub.y - v.y) * k + (jitter(look * 31 + 8, i) - 0.5) * r * 0.2;
    g.moveTo(v.x, v.y)
      .lineTo(mx, my)
      .lineTo(mx + (jitter(look * 37 + 1, i) - 0.5) * r * 0.4, my + r * 0.25 * jitter(look * 41 + 3, i))
      .stroke({ width: 0.03, color: OUTLINE, alpha: 0.65, join: 'round' });
  }
  for (let i = 0; i < 7; i++) {
    const a = jitter(look * 43 + 7, i) * Math.PI * 2;
    const d = r * 0.62 * Math.sqrt(jitter(look * 47 + 9, i));
    g.circle(c.x + Math.cos(a) * d, c.y + Math.sin(a) * d * 0.94, r * (0.025 + 0.04 * jitter(look * 53 + 1, i))).fill({
      color: i % 2 ? DARK : TOP,
      alpha: i % 2 ? 0.7 : 0.55,
    });
  }
  g.poly(flat).stroke({ width: 0.04, color: OUTLINE, alpha: 0.8, join: 'round' });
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

function drawWall(f: Graphics, P: Project, layer: StoneLayer, w: StoneWall): void {
  const d = w.spec;
  const full = 1.7;
  const rise = w.phase === 'rise' ? ease(w.ageS / d.riseS) : 1;
  const crumble = w.phase === 'crumble' ? clamp01(w.crumbleS / CRUMBLE_S) : 0;
  const h = full * rise * (1 - crumble * 0.9);
  const dir = { x: w.dirX, y: w.dirY };
  if (rise < 1) puff(f, w.x, w.y, w.widthM * 0.4 * rise, 0.7 * (1 - rise));
  if (h <= 0.01) return;
  const px = -w.dirY;
  const py = w.dirX;
  // Its shadow lies along the wall, whichever way it faces.
  f.poly(
    Array.from({ length: 20 }, (_, i) => {
      const a = (i / 20) * Math.PI * 2;
      const [u, v] = [Math.cos(a) * w.widthM * 0.57, Math.sin(a) * d.thicknessM * 1.15];
      return [w.x + px * u + dir.x * v + 0.14, w.y + py * u + dir.y * v - 0.1];
    }).flat(),
  ).fill({ color: 0x000000, alpha: 0.26 * rise * (1 - crumble) });
  // One uneven mass of rock, erupting out of broken ground and settling as it rises. Its own seed keeps its shape.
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
  // Two staggered rows of crags shoulder to shoulder, and low rubble banked against the near foot.
  const n = Math.max(3, Math.round(w.widthM * 1.35));
  const wear: Wear = {
    flash: clamp01(1 - w.hurtS / 0.15) * 0.4,
    cracks: crumble === 0 ? Math.floor((1 - wallHealth(w)) * 4) : 0,
  };
  const piece = (row: number, i: number, tall: number, wide: number): Crag => {
    const u = ((i + 0.5 + row * 0.5 + (jitter(seed, i + row * 20) - 0.5) * 0.3) / (n + 0.5) - 0.5) * w.widthM;
    const a = (row - 0.5) * d.thicknessM * 0.7;
    const [x, y] = [w.x + px * u + dir.x * a, w.y + py * u + dir.y * a];
    const top = h * tall * (1.12 - 0.45 * Math.abs((2 * u) / w.widthM)) * (0.8 + 0.4 * jitter(seed, i + row * 20 + 9));
    const lean = (jitter(seed, i + row * 20 + 5) - 0.4) * 0.3;
    return { x, y, tip: P(x + px * lean, y + py * lean, top), wide, seed: seed + row * 31 + i };
  };
  standCrags(
    P,
    layer,
    [
      ...Array.from({ length: n }, (_, i) => piece(0, i, 1.15, 1.05)),
      ...Array.from({ length: n }, (_, i) => piece(1, i, 0.85, 0.95)),
      piece(1.6, 0, 0.32, 0.6),
      piece(1.6, n - 2, 0.26, 0.55),
      piece(-0.6, 1, 0.3, 0.6),
    ],
    wear,
  );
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
    const g = layer({ x: w.x, y: w.y }, 0.02);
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
  const sunk = r.phase === 'sink' ? clamp01(r.burstS / ROCK_SINK_S) : 0;
  if (sunk > 0) puff(f, r.x, r.y, radius * (0.8 + sunk), 0.5 * (1 - sunk));
  const rise = r.phase === 'rise' ? ease(r.ageS / r.spec.riseS) : 1 - sunk * 0.8;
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
 * One wall of rock (owner, 12/12/2026: natural and uneven, not a rectangular block). The wall's footprint is an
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
  // The top is a pitched, broken ridge, not a flat roof: an apex line runs above the middle of the body, and each stretch of it has two sloping faces (one
  // catching the light, one in shade) whose pitch and height change from stretch to stretch.
  const apex = (i: number): Point => {
    const co = cols[i]!;
    return at((rnd(i + 700) - 0.5) * halfAlong * 0.3, co.b + co.wobble, co.h * (1.03 + 0.12 * rnd(i + 720)));
  };
  for (let i = 0; i < N - 1; i++) {
    const a0 = apex(i);
    const a1 = apex(i + 1);
    const lit = i % 3 === 0 ? TOP : i % 3 === 1 ? 0xcbb68f : LIT;
    const farFace = [peak(far.side, i), peak(far.side, i + 1), a1, a0];
    const nearFace = [peak(near.side, i), peak(near.side, i + 1), a1, a0];
    g.poly(farFace.flatMap((q) => [q.x, q.y])).fill({ color: lit });
    g.poly(nearFace.flatMap((q) => [q.x, q.y])).fill({ color: i % 2 ? SIDE_A : 0x8a7459 });
    g.moveTo(a0.x, a0.y).lineTo(a1.x, a1.y).stroke({ width: 0.016, color: OUTLINE, alpha: 0.55, join: 'round' });
  }
  g.poly(near.pts.flatMap((q) => [q.x, q.y])).fill({ color: SIDE_A });
  // The near face is split into facets, one strip under each stretch of crest and each cut in two, lit from the upper left by the way it slopes: a
  // crest rising to the right faces the light. Neighbouring facets never share a shade, so the face reads as fractured, angular rock, not one flat plane.
  const faceShade = [0x5b4838, SIDE_B, 0x826b51, SIDE_A, LIT];
  for (let i = 0; i < N - 1; i++) {
    const f0 = foot(near.side, i);
    const f1 = foot(near.side, i + 1);
    const p0 = peak(near.side, i);
    const p1 = peak(near.side, i + 1);
    const slope = Math.max(-1, Math.min(1, (cols[i + 1]!.h - cols[i]!.h) * 2.2));
    const pickShade = (bias: number): number =>
      faceShade[
        Math.min(faceShade.length - 1, Math.max(0, Math.round(2 + slope * 1.6 + bias + (rnd(i + 300) - 0.5) * 1.4)))
      ]!;
    const split = { x: (f0.x + p1.x) / 2 + (rnd(i + 320) - 0.5) * 0.1, y: (f0.y + p1.y) / 2 };
    g.poly([f0.x, f0.y, p0.x, p0.y, split.x, split.y]).fill({ color: pickShade(0.5) });
    g.poly([f0.x, f0.y, split.x, split.y, f1.x, f1.y]).fill({ color: pickShade(-0.5) });
    g.poly([p0.x, p0.y, p1.x, p1.y, split.x, split.y]).fill({ color: pickShade(0.9) });
    g.poly([split.x, split.y, p1.x, p1.y, f1.x, f1.y]).fill({ color: pickShade(-0.2) });
  }
  // Pits and flecks across the face.
  for (let i = 0; i < N * 2; i++) {
    const col = cols[Math.floor(rnd(i + 340) * (N - 1))]!;
    const top = at(near.side * (halfAlong - col.inA), col.b + col.wobble, col.h * (0.15 + 0.7 * rnd(i + 360)));
    g.circle(top.x + (rnd(i + 380) - 0.5) * 0.1, top.y, 0.018 + 0.03 * rnd(i + 400)).fill({
      color: i % 2 ? DARK : TOP,
      alpha: 0.5,
    });
  }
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

/**
 * Ground Step's ridge (owner, 14/12/2026): one unbroken mountain heaved up peak by peak. Every peak is a faceted rock mass whose base overlaps its
 * neighbours', each taller than the last, all leaning forward toward the enemy and surging up out of the floor. Glowing fissures run between them, smaller
 * crags and rubble fill the joins and the flanks, and a continuous band of dust trails along the ground line, so it reads as one slab of uplifted bedrock.
 */
function drawLine(f: Graphics, P: Project, layer: StoneLayer, l: StoneLine, t: number): void {
  const d = l.spec;
  const dir = { x: l.dirX, y: l.dirY };
  const px = -dir.y;
  const py = dir.x;
  const lean = Math.tan((d.tiltDeg * Math.PI) / 180);
  const scaleOf = (i: number): number => d.peakScales[Math.min(i, d.peakScales.length - 1)] ?? 1;
  // The dust band along the contact line of both flanks and the leading edge, thickest where the ridge is newest.
  for (let i = 0; i < l.slabs.length; i++) {
    const s = l.slabs[i]!;
    const fresh = 1 - clamp01(s.ageS / 0.9);
    const dust = 0.55 * fresh + 0.2 * (1 - clamp01((s.ageS - d.lingerS) / 0.4));
    if (dust <= 0.02) continue;
    for (const side of [-1, 1]) {
      for (let j = 0; j < 3; j++) {
        const along = (j - 1) * d.segM * 0.5;
        puff(
          f,
          s.x + dir.x * along + px * side * d.widthM * 0.55,
          s.y + dir.y * along + py * side * d.widthM * 0.55,
          0.45 + 0.25 * fresh + 0.06 * j,
          dust,
        );
      }
    }
  }
  // Floor first: shadow, upheaved ground, cracks and the glowing fissures between peaks.
  for (let i = 0; i < l.slabs.length; i++) {
    const s = l.slabs[i]!;
    const k = ease(s.ageS / 0.22) * (1 - clamp01((s.ageS - d.lingerS) / 0.4));
    if (k < 0.04) continue;
    const shade = Array.from({ length: 16 }, (_, j) => {
      const a = (j / 16) * Math.PI * 2;
      const u = Math.cos(a) * (d.wallM * 0.5 + 0.25);
      const v = Math.sin(a) * (d.widthM * 0.5 + 0.15);
      return [s.x + dir.x * u - dir.y * v, s.y + dir.y * u + dir.x * v];
    }).flat();
    f.poly(shade).fill({ color: 0x000000, alpha: 0.22 * k });
    groundBreak(f, { x: s.x, y: s.y }, dir, d.wallM * 0.5, d.widthM * 0.5, k, s.index + 1);
    if (i > 0) {
      // A glowing seam where this peak meets the last: a jagged line across the ridge that pulses with the heat below.
      const prev = l.slabs[i - 1]!;
      const mx = (s.x + prev.x) / 2;
      const my = (s.y + prev.y) / 2;
      const glow = (0.55 + 0.35 * Math.sin(t * 9 + i)) * k;
      let first = true;
      for (let j = 0; j <= 8; j++) {
        const u = (j / 8 - 0.5) * d.widthM * 0.9;
        const wob = (jitter(s.index * 11 + 3, j) - 0.5) * 0.3;
        const x = mx + px * u + dir.x * wob;
        const y = my + py * u + dir.y * wob;
        if (first) f.moveTo(x, y);
        else f.lineTo(x, y);
        first = false;
      }
      f.stroke({ width: 0.2, color: 0xff9a3c, alpha: 0.28 * glow, join: 'round' });
      first = true;
      for (let j = 0; j <= 8; j++) {
        const u = (j / 8 - 0.5) * d.widthM * 0.9;
        const wob = (jitter(s.index * 11 + 3, j) - 0.5) * 0.3;
        const x = mx + px * u + dir.x * wob;
        const y = my + py * u + dir.y * wob;
        if (first) f.moveTo(x, y);
        else f.lineTo(x, y);
        first = false;
      }
      f.stroke({ width: 0.06, color: 0xffe08a, alpha: 0.85 * glow, join: 'round' });
    }
  }
  // Then the rock itself, the smallest peak first so a taller one in front is drawn over it.
  for (let i = 0; i < l.slabs.length; i++) {
    const s = l.slabs[i]!;
    const rise = ease(s.ageS / 0.22);
    const sink = clamp01((s.ageS - d.lingerS) / 0.4);
    const k = rise * (1 - sink);
    if (k < 0.04) continue;
    // It surges up and forward: starting low and behind, leaning further over as it rises.
    const surge = (1 - rise) * -0.9;
    const c = { x: s.x + dir.x * surge, y: s.y + dir.y * surge };
    const Pl: Project = (x, y, z = 0) => P(x + dir.x * z * lean * rise, y + dir.y * z * lean * rise, z);
    const scale = scaleOf(s.index);
    crags(layer, Pl, c, dir, d.wallM * 0.42, d.widthM * 0.42, k * scale * 1.5, 9, s.index + 1);
    // Rubble along the leading foot.
    for (let j = 0; j < 4; j++) {
      const u = (jitter(s.index * 3 + 1, j) - 0.5) * d.widthM * 1.1;
      const o = { x: c.x + dir.x * (d.wallM * 0.5 + 0.1) + px * u, y: c.y + dir.y * (d.wallM * 0.5 + 0.1) + py * u };
      const r = (0.07 + 0.08 * jitter(s.index * 3 + 2, j)) * k;
      f.poly([o.x - r, o.y, o.x - r * 0.2, o.y - r * 1.1, o.x + r, o.y - r * 0.3, o.x + r * 0.6, o.y + r * 0.4]).fill({
        color: j % 2 ? SIDE_A : SIDE_B,
      });
    }
  }
}

/** How a rock has suffered: a white flash as it is struck (0..1) and the extra cracks across it. */
interface Wear {
  readonly flash: number;
  readonly cracks: number;
}
const SOUND: Wear = { flash: 0, cracks: 0 };

/**
 * One crag thrust up out of the floor from `foot` to `tip`, `w` wide: a broken point with a sunlit side, a dark side and a stepped ridge between them.
 */
function crag(g: Graphics, foot: Point, tip: Point, w: number, seed: number, wear: Wear = SOUND): void {
  const rnd = (i: number): number => jitter(seed, i + 900);
  const up = (k: number, across: number): Point => ({
    x: foot.x + (tip.x - foot.x) * k + across * w,
    y: foot.y + (tip.y - foot.y) * k,
  });
  const cut = 0.86 + 0.08 * rnd(1);
  const left = [
    up(0, -0.5),
    up(0.34 + 0.1 * rnd(2), -0.44 + 0.06 * rnd(3)),
    up(0.66 + 0.1 * rnd(4), -0.24 - 0.06 * rnd(5)),
    up(cut, -0.13),
  ];
  const right = [up(1, 0.03), up(0.78, 0.19), up(0.5 + 0.1 * rnd(6), 0.27 + 0.08 * rnd(7)), up(0.24, 0.45), up(0, 0.5)];
  const low = { x: foot.x + w * 0.06, y: foot.y + w * 0.16 };
  const ridge = [
    up(1, 0.03),
    up(0.7, 0.02 + 0.1 * (rnd(8) - 0.5)),
    up(0.42, 0.1 + 0.08 * (rnd(9) - 0.5)),
    up(0.18, 0.02),
    low,
  ];
  const flat = (...q: Point[]): number[] => q.flatMap((o) => [o.x, o.y]);
  g.poly(flat(...left, ...right, low)).fill({ color: SIDE_A });
  g.poly(flat(...right, ...[...ridge].reverse())).fill({ color: SIDE_B });
  // Light along the upper left, a darker step low on the shaded side, and the foot in the shadow of the ground.
  g.poly(flat(left[1]!, left[2]!, left[3]!, ridge[0]!, ridge[1]!, up(0.5, -0.1))).fill({
    color: rnd(10) < 0.5 ? TOP : LIT,
  });
  g.poly(flat(ridge[2]!, right[2]!, right[3]!, right[4]!, low, ridge[3]!)).fill({ color: DARK, alpha: 0.45 });
  g.poly(flat(up(0, -0.5), up(0.12, -0.48), up(0.16, 0), up(0.12, 0.47), up(0, 0.5), low)).fill({
    color: DARK,
    alpha: 0.4,
  });
  const crack = up(0.3 + 0.2 * rnd(11), -0.3);
  g.moveTo(crack.x, crack.y)
    .lineTo(crack.x + w * 0.16, crack.y + w * 0.1)
    .lineTo(crack.x + w * 0.2, crack.y + w * 0.3)
    .stroke({ width: 0.02, color: OUTLINE, alpha: 0.6, join: 'round' });
  // Worn down: more cracks run across it, and it whitens as it is struck.
  for (let i = 0; i < wear.cracks; i++) {
    const from = up(0.2 + 0.6 * rnd(20 + i), i % 2 ? 0.3 : -0.32);
    const side = (i % 2 ? -1 : 1) * w;
    g.moveTo(from.x, from.y)
      .lineTo(from.x + side * 0.22, from.y + w * (0.1 + 0.16 * rnd(30 + i)))
      .lineTo(from.x + side * 0.3, from.y + w * 0.42)
      .stroke({ width: 0.03, color: OUTLINE, alpha: 0.85, join: 'round' });
  }
  if (wear.flash > 0) g.poly(flat(...left, ...right, low)).fill({ color: 0xffffff, alpha: wear.flash });
  g.poly(flat(...left, ...right, low)).stroke({ width: 0.03, color: OUTLINE, alpha: 0.9, join: 'round' });
  // The earth it broke through is heaped against its foot, so it grows out of the floor.
  const heap = Array.from({ length: 7 }, (_, i) => {
    const u = i / 6 - 0.5;
    return { x: foot.x + u * w * 1.24, y: foot.y - w * (0.04 + 0.13 * rnd(40 + i)) * (1 - Math.abs(u) * 1.5) };
  });
  g.poly(flat(...heap, { x: foot.x + w * 0.34, y: foot.y + w * 0.17 }, { x: foot.x - w * 0.3, y: foot.y + w * 0.15 }))
    .fill({ color: EARTH })
    .stroke({ width: 0.018, color: OUTLINE, alpha: 0.55, join: 'round' });
  for (let i = 0; i < 2; i++) {
    const [x, y, r] = [foot.x + (rnd(50 + i) - 0.5) * w, foot.y + w * 0.08, w * (0.05 + 0.05 * rnd(54 + i))];
    g.poly([x - r, y, x - r * 0.2, y - r, x + r, y - r * 0.2, x + r * 0.4, y + r * 0.5]).fill(i ? SIDE_A : LIT);
  }
}

/** One rock of a group: where it stands on the floor, its tip on the screen, its width and its own shape. */
interface Crag {
  readonly x: number;
  readonly y: number;
  readonly tip: Point;
  readonly wide: number;
  readonly seed: number;
}

/** How deep a slice of a group shares one layer: thinner than a body, so a fighter is always sorted against the rock beside him. */
const SLICE_M = 0.16;

/**
 * Rocks standing together, from the back to the front, each at the depth of its own foot (owner, 26/12/2026): a fighter beside a wall is in front of the rocks
 * behind him and behind the ones in front of him, instead of the whole group being drawn before or after him.
 */
function standCrags(P: Project, layer: StoneLayer, rocks: readonly Crag[], wear?: Wear): void {
  let g: Graphics | null = null;
  let slice = 0;
  for (const { r, foot } of rocks.map((r) => ({ r, foot: P(r.x, r.y, 0) })).sort((a, b) => a.foot.y - b.foot.y)) {
    if (!g || foot.y - slice > SLICE_M) {
      g = layer(r);
      slice = foot.y;
    }
    crag(g, foot, r.tip, r.wide, r.seed, wear);
  }
}

/** Crags standing together over an oblong of floor, the tallest in its middle. */
function crags(
  layer: StoneLayer,
  P: Project,
  c: Point,
  dir: Point,
  halfAlong: number,
  halfAcross: number,
  h: number,
  n: number,
  seed: number,
): void {
  standCrags(
    P,
    layer,
    Array.from({ length: n }, (_, i): Crag => {
      const out = Math.sqrt((i + 0.35) / n);
      const a = i * 2.4 + seed;
      const [u, v] = [Math.cos(a) * out, Math.sin(a) * out];
      const x = c.x + dir.x * u * halfAlong - dir.y * v * halfAcross;
      const y = c.y + dir.y * u * halfAlong + dir.x * v * halfAcross;
      const tall = h * (1.08 - 0.62 * out) * (0.85 + 0.3 * jitter(seed, i + 40));
      const lean = tall * 0.2;
      return {
        x,
        y,
        tip: P(x + (dir.x * u - dir.y * v) * lean, y + (dir.y * u + dir.x * v) * lean, tall),
        wide: (0.5 + 0.22 * jitter(seed, i + 60)) * Math.min(1.5, 0.55 + h * 0.34) * (halfAcross / 0.9) ** 0.5,
        seed: seed * 7 + i,
      };
    }),
  );
}

/** How tall a seismic spike stands, metres. */
const SPIKE_TALL_M = 3.5;

/**
 * Seismic Spikes (owner, 26/12/2026): the ground splits from the middle out to each spot while it waits, then one tall rock after another shoots up there, past
 * its full height and back, in a burst of dust and flying stone.
 */
function drawSpikes(f: Graphics, P: Project, layer: StoneLayer, s: StoneSpikes, t: number): void {
  const d = s.spec;
  s.spikes.forEach((k, i) => {
    const seed = seedOf(`${k.x.toFixed(1)}${k.y.toFixed(1)}${i}`);
    const wait = clamp01(1 + k.ageS / d.warnS);
    const gone = clamp01((k.ageS - PILLAR_STAND_S) / PILLAR_SINK_S);
    const [ox, oy] = [k.x - s.x, k.y - s.y];
    // The split in the floor, glowing as the rock pushes up under it.
    const seam = Array.from({ length: 6 }, (_, j) => {
      const u = (j / 5) * wait;
      const wob = j === 0 ? 0 : (jitter(seed, j + 700) - 0.5) * 0.3;
      return { x: s.x + ox * u - oy * wob, y: s.y + oy * u + ox * wob };
    });
    const glow = k.ageS < 0 ? 0.55 + 0.45 * Math.sin(t * 18 + i) : 1 - clamp01(k.ageS / 0.5);
    for (const [width, color, alpha] of [
      [0.16, OUTLINE, 0.7 * (1 - gone)],
      [0.06, 0xffc061, glow * wait],
    ] as const) {
      f.moveTo(seam[0]!.x, seam[0]!.y);
      for (const q of seam.slice(1)) f.lineTo(q.x, q.y);
      f.stroke({ width, color, alpha, join: 'round', cap: 'round' });
    }
    if (k.ageS < 0) {
      f.circle(k.x, k.y, d.radiusM).fill({ color: GOLD, alpha: 0.08 + 0.18 * wait });
      f.circle(k.x, k.y, d.radiusM).stroke({ width: 0.05, color: 0xffd36a, alpha: 0.45 + 0.4 * glow });
      groundBreak(f, k, { x: 1, y: 0 }, 0.2, 0.2, wait * 0.75, seed);
      // Pebbles hop on the shaking ground.
      const g = layer(k);
      for (let j = 0; j < 5; j++) {
        const a = jitter(seed, j + 720) * Math.PI * 2;
        const p = P(
          k.x + Math.cos(a) * 0.45,
          k.y + Math.sin(a) * 0.45,
          Math.abs(Math.sin(t * 13 + j * 2)) * 0.28 * wait,
        );
        g.circle(p.x, p.y, 0.035 + 0.02 * (j % 3)).fill(j % 2 ? SIDE_A : LIT);
      }
      return;
    }
    // Up in a tenth of a second, a little past its height, then settled.
    const up = clamp01(k.ageS / 0.1);
    const over = k.ageS < 0.1 ? up : 1 + 0.12 * Math.exp(-(k.ageS - 0.1) * 14) * Math.cos((k.ageS - 0.1) * 38);
    const h = SPIKE_TALL_M * (0.92 + 0.16 * jitter(seed, 730)) * over * (1 - gone);
    f.ellipse(k.x + 0.2, k.y - 0.15, 0.85, 0.6).fill({ color: 0x000000, alpha: 0.28 * (1 - gone) });
    groundBreak(f, k, { x: 1, y: 0 }, 0.5, 0.5, 1 - gone, seed);
    if (h > 0.05) {
      const rock = (dx: number, dy: number, tall: number, wide: number, n: number): Crag => ({
        x: k.x + dx,
        y: k.y + dy,
        tip: P(k.x + dx * 1.7 + ox * 0.12, k.y + dy * 1.7 + oy * 0.12, h * tall),
        wide,
        seed: seed + n,
      });
      standCrags(P, layer, [
        rock(0, 0, 1, 0.88, 0),
        rock(-0.26, 0.16, 0.4, 0.5, 1),
        rock(0.26, -0.1, 0.5, 0.52, 2),
        rock(0.16, 0.26, 0.22, 0.42, 3),
      ]);
    }
    // The blast: dust rolling out along the floor and up the rock, and stones thrown clear.
    const burst = clamp01(k.ageS / 0.6);
    if (burst < 1) {
      puff(f, k.x, k.y, d.radiusM * (0.8 + 1.1 * ease(burst)), 1 - burst);
      const g = layer(k, 0.2);
      for (let j = 0; j < 6; j++) {
        const a = (j / 6) * Math.PI * 2 + seed;
        const out = 0.35 + 0.75 * ease(burst);
        const p = P(k.x + Math.cos(a) * out, k.y + Math.sin(a) * out, 0.2 + 0.7 * ease(burst) * jitter(seed, j + 740));
        g.circle(p.x, p.y, 0.2 + 0.32 * burst).fill({ color: DUST, alpha: 0.42 * (1 - burst) });
      }
      for (let j = 0; j < 9; j++) {
        const a = jitter(seed, j + 750) * Math.PI * 2;
        const out = 0.3 + burst * (0.8 + 1.2 * jitter(seed, j + 760));
        const rise = burst * (3.4 + 3 * jitter(seed, j + 770)) - burst * burst * 6.4;
        const p = P(k.x + Math.cos(a) * out, k.y + Math.sin(a) * out, Math.max(0, rise));
        const r = (0.06 + 0.09 * jitter(seed, j + 780)) * (1 - burst * 0.4);
        const spin = a + burst * 9;
        g.poly(
          [0, 1.9, 3.3, 5].flatMap((q, n) => [
            p.x + Math.cos(q + spin) * r * (n % 2 ? 0.8 : 1.2),
            p.y + Math.sin(q + spin) * r * (n % 2 ? 1.1 : 0.8),
          ]),
        )
          .fill({ color: [LIT, SIDE_A, SIDE_B][j % 3]! })
          .stroke({ width: 0.015, color: OUTLINE, alpha: 0.8 });
      }
    }
  });
}

/**
 * A Ground Snare sandwiches the trapped fighter: its near half sorts just in front of the fighter's depth and its far half just behind it, however far the
 * boulders stand from him. The far half therefore also draws over furniture that stands behind it (owner, 19/12/2026) instead of hiding behind a tall shelf.
 */
const SNARE_FRONT_BIAS = 0.02;

/** A low mound of earth and stone (a dome of a few facets) rising from the floor at (x, y): the ground heaving up round a trapped fighter. */
function mound(g: Graphics, P: Project, x: number, y: number, r: number, h: number, seed: number): void {
  const n = 7;
  const ring = (z: number, k: number): Point[] =>
    Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2 + seed;
      const jag = 0.8 + 0.35 * Math.abs(Math.sin(seed * 5 + i * 2.3));
      return P(x + Math.cos(a) * r * k * jag, y + Math.sin(a) * r * k * jag, z);
    });
  const base = ring(0, 1);
  const top = ring(h, 0.45);
  g.poly(base.flatMap((p) => [p.x, p.y])).fill({ color: DARK, alpha: 0.9 });
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    g.poly([base[i]!, base[j]!, top[j]!, top[i]!].flatMap((p) => [p.x, p.y]))
      .fill({ color: i % 2 ? SIDE_A : SIDE_B })
      .stroke({ width: 0.02, color: OUTLINE, alpha: 0.7 });
  }
  g.poly(top.flatMap((p) => [p.x, p.y])).fill({ color: TOP });
}

/** A stone finger rising from a boulder and curling in toward the trapped fighter: wide at the root, a point at the tip, kept low so it hugs the legs. */
function finger(g: Graphics, P: Project, from: Point, to: Point, rootH: number, tipH: number, wide: number): void {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const sx = (-dy / len) * wide;
  const sy = (dx / len) * wide;
  const root0 = P(from.x - sx, from.y - sy, 0);
  const root1 = P(from.x + sx, from.y + sy, 0);
  const rootTop = P(from.x, from.y, rootH);
  const mid = P((from.x + to.x) / 2, (from.y + to.y) / 2, (rootH + tipH) / 2 + 0.12);
  const tip = P(to.x, to.y, tipH);
  g.poly([root0, mid, tip, rootTop].flatMap((p) => [p.x, p.y])).fill({ color: SIDE_B });
  g.poly([root1, mid, tip, rootTop].flatMap((p) => [p.x, p.y]))
    .fill({ color: SIDE_A })
    .stroke({ width: 0.02, color: OUTLINE, alpha: 0.7 });
  g.poly([rootTop, mid, tip].flatMap((p) => [p.x, p.y])).fill({ color: TOP, alpha: 0.85 });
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
  // The two boulders face each other across the centre along the closing axis, flat faces in, and meet round whoever stands there.
  const reach = R * 0.95 * open + SNARE_CLOSED_M * (1 - open);
  if (hd.phase === 'hold') {
    f.circle(hd.x, hd.y, SNARE_CLOSED_M).fill({ color: GOLD, alpha: 0.12 + 0.08 * Math.sin(t * 20) });
  }
  const axis = { x: hd.axisX, y: hd.axisY };
  // Owner, 18/12/2026: the trapped fighter stands between the two boulders. Each boulder is its own depth-sorted solid at its own floor spot: the one nearer the
  // camera is nudged in front of the fighter's depth and the other behind it, so the pair reads as a sandwich whichever way the fighter faces. Only drawing order
  // changes here; the hit area, timing and damage are the world's.
  const centre = (side: number): { x: number; y: number } => {
    const away = side * broken * 0.9;
    return { x: hd.x + axis.x * (side * reach + away), y: hd.y + axis.y * (side * reach + away) };
  };
  const nearer = P(centre(1).x, centre(1).y, 0).y >= P(centre(-1).x, centre(-1).y, 0).y ? 1 : -1;
  for (const side of [-1, 1]) {
    const hh = (1.9 * rise - broken * 1.2) * (1 - broken * 0.5);
    if (hh <= 0.05) continue;
    const at = centre(side);
    // Bias that puts this boulder's depth at the fighter's own (the trapped fighter stands at the centre), a hair in front or behind.
    const own = P(at.x, at.y, 0).y;
    const mid = P(hd.x, hd.y, 0).y;
    const bias = side === nearer ? Math.max(0, mid + SNARE_FRONT_BIAS - own) : mid - SNARE_FRONT_BIAS - own;
    rockWall(layer(at, bias), P, at, axis, SNARE_HALF_D_M, SNARE_HALF_W_M, Math.max(0.08, (hh * 0.8) / 1.3), 31 + side);
  }
  // Owner, 19/12/2026: once the boulders have closed on someone the earth wraps round them. A ring of mounds heaves up round the feet and each boulder curls
  // two stone fingers in round the legs; whatever lies nearer the camera than the fighter is drawn in front of them, the rest behind, so they are enclosed.
  const wrap = hd.phase === 'hold' ? 1 : hd.phase === 'close' ? clamp01((1 - open) * 1.2) : 0;
  if (wrap > 0.02) {
    const frontLayer = layer({ x: hd.x, y: hd.y }, SNARE_FRONT_BIAS);
    const backLayer = layer({ x: hd.x, y: hd.y }, -SNARE_FRONT_BIAS);
    const centreDepth = P(hd.x, hd.y, 0).y;
    const lumps = 12;
    for (let i = 0; i < lumps; i++) {
      const a = (i / lumps) * Math.PI * 2 + 0.3;
      const x = hd.x + Math.cos(a) * 0.62;
      const y = hd.y + Math.sin(a) * 0.62;
      const wob = 0.8 + 0.4 * Math.abs(Math.sin(i * 3.1));
      mound(P(x, y, 0).y >= centreDepth ? frontLayer : backLayer, P, x, y, 0.2 * wob, 0.3 * wrap * wob, i * 1.7);
    }
    const across = { x: -axis.y, y: axis.x };
    for (const side of [-1, 1]) {
      const root = {
        x: hd.x + axis.x * side * (SNARE_CLOSED_M - SNARE_HALF_D_M * 0.9),
        y: hd.y + axis.y * side * (SNARE_CLOSED_M - SNARE_HALF_D_M * 0.9),
      };
      const mine = side === nearer ? frontLayer : backLayer;
      for (const lateral of [-1, 1])
        finger(
          mine,
          P,
          { x: root.x + across.x * lateral * 0.5, y: root.y + across.y * lateral * 0.5 },
          {
            x: hd.x + across.x * lateral * 0.42 + axis.x * side * 0.16,
            y: hd.y + across.y * lateral * 0.42 + axis.y * side * 0.16,
          },
          0.55 * wrap,
          0.5 * wrap,
          0.13,
        );
    }
  }
  if (broken > 0) {
    const g = layer({ x: hd.x, y: hd.y }, SNARE_FRONT_BIAS);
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
  puff(f, p.x, p.y, p.radiusM * (1 + 0.6 * clamp01(p.phaseS / 0.5)), 0.7 * (1 - clamp01(p.phaseS / PILLAR_STAND_S)));
  if (h > 0.05) {
    // A spire of broken rock with shorter crags leaning out round its foot, rising out of upheaved, cracked ground.
    const seed = seedOf(`${p.x.toFixed(1)}${p.y.toFixed(1)}`);
    const jag = { x: Math.cos(seed), y: Math.sin(seed) };
    groundBreak(f, { x: p.x, y: p.y }, jag, p.radiusM * 0.9, p.radiusM * 0.9, clamp01(h / 2), seed);
    crags(layer, P, { x: p.x, y: p.y }, jag, p.radiusM * 0.75, p.radiusM * 0.75, h, p.big ? 9 : 7, seed);
  }
}

/** Draw all of Brock's stone: floor marks into `f`, solids into depth-sorted layers from `layer`. */
export function drawStone(
  f: Graphics,
  _g: Graphics,
  P: Project,
  world: StoneWorld,
  t: number,
  layer: StoneLayer,
): void {
  for (const w of world.walls) drawWall(f, P, layer, w);
  for (const l of world.lines) drawLine(f, P, layer, l, t);
  for (const s of world.spikes) drawSpikes(f, P, layer, s, t);
  for (const h of world.hands) drawHands(f, P, layer, h, t);
  for (const q of world.quakes) {
    // The circle fills in over the first part of the quake, with dust rising along its edge (no crack lines inside it).
    const spread = ease(q.ageS / q.spec.crackS);
    const r = q.spec.radiusM * spread;
    f.circle(q.x, q.y, q.spec.radiusM).fill({ color: DARK, alpha: 0.12 * spread });
    f.circle(q.x, q.y, q.spec.radiusM).stroke({ width: 0.05, color: GOLD, alpha: 0.35 + 0.2 * Math.sin(t * 10) });
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + Math.sin(i * 7.1) * 0.15;
      if (spread > 0.2 && i % 2 === 0) puff(f, q.x + Math.cos(a) * r * 0.8, q.y + Math.sin(a) * r * 0.8, 0.35, 0.5);
    }
    for (const p of q.pillars) drawPillar(f, P, layer, p, q.ageS, t);
  }
  for (const r of world.rocks) drawRock(f, P, layer, r, t);
}
