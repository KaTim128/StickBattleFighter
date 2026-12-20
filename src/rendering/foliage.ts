import type { Graphics } from 'pixi.js';
import { isoCylinder, shade } from './iso-draw';
import { iso } from './projection';
import { growVine, seeded } from './ruined-detail';

/**
 * Trees, dead trees and bushes drawn from real leaves and branches (owner, 20/12/2026: "real leaves, not green oval shapes; wilted trees must look wilted").
 * A living canopy is hundreds of small pointed leaves with a midrib, gathered in clusters on boughs, dark underneath and sunlit on the upper left; a dead
 * tree is a gnarled, tapering trunk that forks again and again into crooked limbs and twigs, with snapped stubs, peeling bark, a knot, roots and a few dry
 * leaves still hanging. Drawn once per prop, deterministic from its seed. Presentation only.
 */

type Rng = () => number;

const LEAVES = [0x274f27, 0x2f5a2d, 0x3d7036, 0x4f8442, 0x66a050, 0x7db35e];
const DRY = [0x8a6a38, 0x6e5530, 0x9a8450];

/** One pointed leaf: base at (x, y), pointing along `angle`, `len` long; a midrib on the larger ones. */
export function leaf(g: Graphics, x: number, y: number, angle: number, len: number, colour: number, rib = false): void {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const wd = len * 0.36;
  const tipX = x + c * len;
  const tipY = y + s * len;
  const mx = x + c * len * 0.5;
  const my = y + s * len * 0.5;
  g.moveTo(x, y)
    .quadraticCurveTo(mx - s * wd, my + c * wd, tipX, tipY)
    .quadraticCurveTo(mx + s * wd, my - c * wd, x, y)
    .fill(colour);
  if (rib)
    g.moveTo(x, y)
      .lineTo(tipX, tipY)
      .stroke({ width: len * 0.05, color: shade(colour, 0.7), alpha: 0.6 });
}

/** A mass of leaves round (cx, cy): `n` leaves within an ellipse, lighter toward the upper left, with the odd yellowing one. */
export function leafMass(
  g: Graphics,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  n: number,
  size: number,
  r: Rng,
  yellow = 0.05,
): void {
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r());
    const x = cx + Math.cos(a) * rx * d;
    const y = cy + Math.sin(a) * ry * d;
    const light = Math.max(
      0,
      Math.min(1, 0.5 + (-Math.cos(a) * 0.45 - Math.sin(a) * 0.45) * d * 0.9 + (r() - 0.5) * 0.45),
    );
    const base = LEAVES[Math.min(LEAVES.length - 1, Math.floor(light * LEAVES.length))]!;
    const colour = r() < yellow ? 0x9a9a3c : base;
    leaf(g, x, y, r() * Math.PI * 2, size * (0.7 + r() * 0.6), colour, size > 0.15 && r() < 0.5);
  }
}

/** A limb from (x, y) bending as it goes, thinning, forking and sometimes snapping; screen units, angle measured from +x (up is -PI/2). */
function limb(
  g: Graphics,
  r: Rng,
  x: number,
  y: number,
  angle: number,
  len: number,
  width: number,
  depth: number,
  bark: number,
  dry: Pt[],
  keepTips = 0.35,
): void {
  let a = angle;
  let px = x;
  let py = y;
  const parts = 3;
  for (let i = 0; i < parts; i++) {
    a += (r() - 0.5) * 0.7;
    const l = (len / parts) * (0.8 + r() * 0.4);
    const nx = px + Math.cos(a) * l;
    const ny = py + Math.sin(a) * l * 0.85;
    const w0 = width * (1 - (i / parts) * 0.35);
    // A solid, tapering piece of limb: a polygon wider at the root than at the far end, dark on its lower side and lit along the top, so it reads as round.
    const w1 = width * (1 - ((i + 1) / parts) * 0.35);
    const dx = nx - px;
    const dy = ny - py;
    const ln = Math.hypot(dx, dy) || 1;
    const ox = -dy / ln;
    const oy = dx / ln;
    g.poly([
      px + ox * w0 * 0.62,
      py + oy * w0 * 0.62,
      nx + ox * w1 * 0.62,
      ny + oy * w1 * 0.62,
      nx - ox * w1 * 0.62,
      ny - oy * w1 * 0.62,
      px - ox * w0 * 0.62,
      py - oy * w0 * 0.62,
    ]).fill(shade(bark, 0.55));
    g.circle(px, py, w0 * 0.62).fill(shade(bark, 0.55));
    g.poly([
      px + ox * w0 * 0.5,
      py + oy * w0 * 0.5,
      nx + ox * w1 * 0.5,
      ny + oy * w1 * 0.5,
      nx - ox * w1 * 0.1,
      ny - oy * w1 * 0.1,
      px - ox * w0 * 0.1,
      py - oy * w0 * 0.1,
    ]).fill(bark);
    g.moveTo(px - ox * w0 * 0.28, py - oy * w0 * 0.28)
      .lineTo(nx - ox * w1 * 0.28, ny - oy * w1 * 0.28)
      .stroke({ width: Math.max(0.006, w0 * 0.2), color: shade(bark, 1.5), alpha: 0.5, cap: 'round' });
    px = nx;
    py = ny;
  }
  if (depth <= 0 || width < 0.018) {
    if (r() < keepTips) dry.push({ x: px, y: py });
    return;
  }
  if (r() < 0.16) {
    // Snapped off: a jagged pale stump.
    g.poly([
      px - width * 0.4,
      py,
      px - width * 0.15,
      py - width * 0.9,
      px + width * 0.1,
      py - width * 0.3,
      px + width * 0.4,
      py - width * 0.8,
      px + width * 0.35,
      py + width * 0.1,
    ]).fill(0xb7a78a);
    return;
  }
  const forks = r() < 0.75 ? 2 : 3;
  for (let k = 0; k < forks; k++) {
    const spread = (k - (forks - 1) / 2) * (0.55 + r() * 0.5) + (r() - 0.5) * 0.25;
    limb(g, r, px, py, a + spread, len * (0.62 + r() * 0.14), width * 0.62, depth - 1, bark, dry, keepTips);
  }
}

interface Pt {
  x: number;
  y: number;
}

/**
 * A thick, tapering trunk that flares into roots at the foot and leans a little: a smooth polygon from the base to the fork, shaded dark on the right, with bark
 * furrows and a knot (owner, 20/12/2026: trunks need natural thickness, not thin poles). Returns the point where it forks.
 */
function trunk(g: Graphics, r: Rng, h: number, w0: number, w1: number, bark: number): Pt {
  const base = iso(0, 0, 0);
  const lean = (r() - 0.5) * 0.3;
  const top = { x: base.x + lean, y: iso(0, 0, h).y };
  const bow = (r() - 0.5) * 0.18;
  const steps = 6;
  const left: Pt[] = [];
  const right: Pt[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const cx = base.x + lean * t + Math.sin(t * Math.PI) * bow;
    const cy = base.y + (top.y - base.y) * t;
    // Wide flare at the foot, a swelling just under the fork, narrow between.
    const flare = Math.max(0, 1 - t * 6) * w0 * 0.55;
    const w = w0 + (w1 - w0) * t + flare + Math.sin(t * 9 + r()) * 0.012;
    left.push({ x: cx - w, y: cy });
    right.push({ x: cx + w, y: cy });
  }
  // Roots creeping out over the ground.
  for (let i = 0; i < 5; i++) {
    const a = Math.PI * (0.05 + (i / 4) * 0.9) + (r() - 0.5) * 0.3;
    const ex = Math.cos(a) * (0.42 + r() * 0.28);
    g.moveTo(base.x + Math.cos(a) * w0 * 0.5, base.y - 0.08)
      .quadraticCurveTo(base.x + ex * 0.6, base.y + 0.02, base.x + ex, base.y + 0.1 + Math.abs(Math.sin(a)) * 0.04)
      .stroke({ width: 0.12 - i * 0.008, color: shade(bark, 0.8), cap: 'round' });
  }
  const outline = [...left, ...right.reverse()];
  g.poly(outline.flatMap((p) => [p.x, p.y])).fill(bark);
  // The shaded side, then a sunlit strip on the left.
  const rr = outline.slice(left.length);
  const shaded = [...left.map((p, i) => ({ x: (p.x + rr[rr.length - 1 - i]!.x) / 2 + 0.05, y: p.y })), ...rr];
  g.poly(shaded.flatMap((p) => [p.x, p.y])).fill({ color: 0x000000, alpha: 0.26 });
  g.poly([
    ...left.slice(0, 5).flatMap((p) => [p.x, p.y]),
    ...left
      .slice(0, 5)
      .reverse()
      .flatMap((p) => [p.x + 0.07, p.y]),
  ]).fill({
    color: shade(bark, 1.5),
    alpha: 0.35,
  });
  // Bark furrows following the trunk.
  for (let i = 0; i < 7; i++) {
    const k = (i + 0.5) / 7;
    const t0 = r() * 0.3;
    const t1 = 0.4 + r() * 0.55;
    const at = (t: number): Pt => {
      const li = Math.min(steps - 1, Math.floor(t * steps));
      const f = t * steps - li;
      const a = left[li]!;
      const b = left[li + 1]!;
      const c = right[right.length - 1 - li]!;
      const d = right[right.length - 2 - li]!;
      const lx = a.x + (b.x - a.x) * f;
      const rx = c.x + (d.x - c.x) * f;
      return { x: lx + (rx - lx) * k, y: a.y + (b.y - a.y) * f };
    };
    const p0 = at(t0);
    const p1 = at(t1);
    g.moveTo(p0.x, p0.y)
      .lineTo(p1.x, p1.y)
      .stroke({ width: 0.012, color: shade(bark, 0.5), alpha: 0.75 });
  }
  const knot = { x: base.x + lean * 0.4, y: base.y + (top.y - base.y) * 0.35 };
  g.ellipse(knot.x - 0.03, knot.y, 0.04, 0.06).fill(shade(bark, 0.4));
  return top;
}

/** A living tree: a thick trunk with roots, forking boughs of real thickness, and a canopy of clustered, pointed leaves on their tips. */
export function drawLeafyTree(g: Graphics, h: number, seed: number): void {
  const r = seeded(seed);
  const bark = 0x5a4328;
  const fork = trunk(g, r, h * 0.52, 0.2, 0.15, bark);
  // Boughs: thick limbs that fork again, their tips carrying the leaf clusters.
  const tips: Pt[] = [];
  const n = 4;
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (i - (n - 1) / 2) * 0.72 + (r() - 0.5) * 0.3;
    // One bough has died: bare, its leaves gone.
    limb(g, r, fork.x, fork.y + 0.04, a, 0.8 + r() * 0.35, 0.13, 2, bark, i === 0 ? [] : tips, 0.9);
  }
  // Ivy has crept up the trunk, wrapping it and hanging off the boughs.
  for (let i = 0; i < 2; i++)
    growVine(g, (u, v) => ({ x: u, y: -v }), (i ? 0.1 : -0.11) + fork.x * 0, 0.05, h * 0.42, 1, r, 0.03, 1);
  const crown = { x: fork.x, y: fork.y - 0.7 };
  leafMass(g, crown.x, crown.y + 0.25, 1.35, 0.68, 150, 0.27, r, 0.02);
  for (const t of tips) leafMass(g, t.x, t.y - 0.02, 0.5, 0.36, 46, 0.25, r);
  leafMass(g, crown.x, crown.y - 0.05, 1.2, 0.62, 190, 0.27, r);
  leafMass(g, crown.x - 0.25, crown.y - 0.32, 0.8, 0.4, 110, 0.24, r, 0.08);
}

/** A dead tree: a gnarled trunk that forks into crooked limbs and twigs, with stubs, roots, a knot, peeling bark and a few dry leaves. */
export function drawDeadTree(g: Graphics, h: number, seed: number): void {
  const r = seeded(seed);
  const bark = 0x5b5046;
  const base = iso(0, 0, 0);
  const top = iso(0, 0, h * 0.46);
  const lean = (r() - 0.5) * 0.25;
  // Roots flaring out over the ground.
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + r() * 0.6;
    const ex = Math.cos(a) * (0.35 + r() * 0.2);
    const ey = Math.sin(a) * 0.12;
    g.moveTo(base.x, base.y - 0.1)
      .quadraticCurveTo(base.x + ex * 0.5, base.y + ey * 0.2 - 0.04, base.x + ex, base.y + ey)
      .stroke({ width: 0.11, color: shade(bark, 0.75), cap: 'round' });
  }
  // The trunk: wider at the foot, split and ragged.
  const w0 = 0.3;
  const w1 = 0.16;
  g.poly([base.x - w0, base.y, base.x - w1 + lean, top.y, base.x + w1 + lean, top.y, base.x + w0, base.y]).fill(bark);
  g.poly([
    base.x + w0 * 0.2,
    base.y,
    base.x + w1 * 0.4 + lean,
    top.y,
    base.x + w1 + lean,
    top.y,
    base.x + w0,
    base.y,
  ]).fill({ color: 0x000000, alpha: 0.28 });
  for (let i = 0; i < 6; i++) {
    const t = -w0 + (i + 0.5) * ((2 * w0) / 6);
    const k = 0.3 + r() * 0.5;
    g.moveTo(base.x + t, base.y)
      .lineTo(base.x + t * (w1 / w0) + lean * k, base.y + (top.y - base.y) * k)
      .stroke({ width: 0.012, color: shade(bark, 0.55), alpha: 0.8 });
  }
  // Bark peeling away, pale wood showing beneath, and a dark knot hole.
  for (let i = 0; i < 3; i++) {
    const y = base.y + (top.y - base.y) * (0.15 + r() * 0.65);
    const x = base.x + (r() - 0.5) * 0.2;
    g.poly([x - 0.07, y, x, y - 0.17, x + 0.08, y - 0.02, x + 0.03, y + 0.13]).fill({ color: 0x9d8d70, alpha: 0.85 });
  }
  g.ellipse(base.x + 0.02, base.y + (top.y - base.y) * 0.4, 0.055, 0.085).fill(0x16120e);
  // The crown: limbs fork again and again and curl.
  const dry: Pt[] = [];
  const n = 4 + Math.floor(r() * 2);
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (i - (n - 1) / 2) * 0.62 + (r() - 0.5) * 0.35;
    limb(g, r, top.x + lean, top.y + 0.03, a, 0.55 + r() * 0.35, 0.13, 4, bark, dry);
  }
  // A limb that has fallen at the foot, and a few withered leaves still hanging.
  g.moveTo(base.x + 0.4, base.y + 0.12)
    .lineTo(base.x + 1.0, base.y + 0.18)
    .stroke({ width: 0.07, color: shade(bark, 0.8), cap: 'round' });
  g.moveTo(base.x + 0.75, base.y + 0.16)
    .lineTo(base.x + 0.95, base.y + 0.02)
    .stroke({ width: 0.03, color: shade(bark, 0.8), cap: 'round' });
  for (const p of dry.slice(0, 9))
    leaf(g, p.x, p.y, Math.PI / 2 + (r() - 0.5) * 1.5, 0.09 + r() * 0.05, DRY[Math.floor(r() * DRY.length)]!);
}

/** A bush: woody stems at the foot and a dense, rounded mass of small leaves, a few berries. */
export function drawBush(g: Graphics, w: number, d: number, h: number, seed: number): void {
  const r = seeded(seed);
  for (let i = 0; i < 6; i++) {
    const q = iso((r() - 0.5) * w * 0.6, (r() - 0.5) * d * 0.5, 0);
    g.moveTo(q.x, q.y)
      .lineTo(q.x + (r() - 0.5) * 0.4, q.y - h * 0.55)
      .stroke({ width: 0.03, color: 0x5a4328, cap: 'round' });
  }
  const c = iso(0, 0, h * 0.5);
  leafMass(g, c.x, c.y + 0.12, w * 0.55, h * 0.5, 110, 0.2, r, 0.02);
  leafMass(g, c.x - w * 0.15, c.y, w * 0.48, h * 0.42, 130, 0.19, r);
  leafMass(g, c.x - w * 0.12, c.y - h * 0.15, w * 0.34, h * 0.28, 70, 0.18, r, 0.08);
  if (r() < 0.6)
    for (let i = 0; i < 4; i++)
      g.circle(c.x + (r() - 0.5) * w * 0.7, c.y + (r() - 0.4) * h * 0.6, 0.022).fill(0xc2453a);
}

/** A small shrub at screen point (x, y), for plants that grow out of ruins. */
export function shrub(g: Graphics, x: number, y: number, size: number, r: Rng): void {
  leafMass(g, x, y, size * 0.5, size * 0.38, 40, 0.11 * size, r);
  leafMass(g, x - size * 0.1, y - size * 0.12, size * 0.35, size * 0.25, 26, 0.1 * size, r, 0.08);
}
