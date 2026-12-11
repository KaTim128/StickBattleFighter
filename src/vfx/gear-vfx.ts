import type { Graphics } from 'pixi.js';
import type { Beam, Projectile } from '../abilities/ability-world';
import { iso } from '../rendering/projection';

type Point = { x: number; y: number };
type Project = (x: number, y: number, z?: number) => Point;

/**
 * Geargrind's machines, drawn from the ability world's state: the Repulsion Blaster's three energy blasts, Siege Protocol's charging line and laser,
 * and the Laser Pylons. Flat vector shapes in the same units as the other ability art (one unit is about a metre).
 */

const OUTLINE = 0x14161a;
const STEEL = 0x586070;
const STEEL_LIGHT = 0xc9ced8;
const STEEL_DARK = 0x3a3f48;

/** A Siege Protocol charge in progress: where the line runs, and how far the charge has built (0..1). */
export interface SiegeCharge {
  readonly x: number;
  readonly y: number;
  readonly dirX: number;
  readonly dirY: number;
  readonly endX: number;
  readonly endY: number;
  readonly k: number;
  readonly widthM: number;
}

/** A Laser Pylon as the ability world reports it. */
export interface PylonView {
  readonly x: number;
  readonly y: number;
  /** Height of its foot above the floor, metres (it falls from the sky). */
  readonly z: number;
  readonly ageS: number;
  /** Durability left, 0..1. */
  readonly hpK: number;
  readonly laser: 'idle' | 'aim' | 'fire';
  /** How far through the warning line or the laser it is, 0..1. */
  readonly laserK: number;
  readonly dirX: number;
  readonly dirY: number;
  readonly endX: number;
  readonly endY: number;
  readonly widthM: number;
  /** Seconds since a shot or blow last landed on it. */
  readonly hurtS: number;
  /** 1 while it stands, falling to 0 as it folds away at the end. */
  readonly standK: number;
}

/** How tall a pylon stands, metres, and where its lens sits. */
const PYLON_H = 1.5;
const LENS_Z = 1.3;

/**
 * Laser Pylons: a shadow, the column on its base with a lens on top, the warning line along the floor (dashes crawling to the end, brightening), and the
 * laser itself. `f` is the floor layer and `g` the air layer.
 */
export function drawPylons(f: Graphics, g: Graphics, pylons: readonly PylonView[], t: number): void {
  for (const v of [...pylons].sort((a, b) => a.y - b.y)) {
    const fall = Math.max(0, Math.min(1, v.z / 9));
    const foot = iso(v.x, v.y, v.z);
    const ground = iso(v.x, v.y, 0);
    f.ellipse(ground.x, ground.y, 0.5 * (1 - fall * 0.5), 0.2 * (1 - fall * 0.5)).fill({
      color: 0x000000,
      alpha: 0.3 * (1 - fall),
    });
    if (v.laser !== 'idle') drawPylonLine(f, g, v, t);
    const stand = Math.max(0.05, v.standK);
    const h = PYLON_H * stand;
    // A streak above a falling pylon.
    if (v.z > 0.3)
      g.moveTo(foot.x, foot.y - h)
        .lineTo(foot.x, foot.y - h - 2.2)
        .stroke({ width: 0.12, color: 0xfff1d6, alpha: 0.35, cap: 'round' });
    // Base plate, then the column (a dark underside, the lit face, a bright edge), then the head.
    g.ellipse(foot.x, foot.y, 0.46, 0.2).fill(OUTLINE);
    g.ellipse(foot.x, foot.y - 0.04, 0.42, 0.17).fill(STEEL_DARK);
    const col = [
      [foot.x - 0.3, foot.y],
      [foot.x - 0.19, foot.y - h],
      [foot.x + 0.19, foot.y - h],
      [foot.x + 0.3, foot.y],
    ] as const;
    g.poly(col.flatMap(([x, y]) => [x, y])).fill(STEEL);
    g.poly([foot.x + 0.04, foot.y, foot.x + 0.04, foot.y - h, foot.x + 0.19, foot.y - h, foot.x + 0.3, foot.y]).fill({
      color: STEEL_DARK,
      alpha: 0.55,
    });
    g.poly(col.flatMap(([x, y]) => [x, y])).stroke({ width: 0.03, color: STEEL_LIGHT, alpha: 0.85, join: 'round' });
    for (const k of [0.3, 0.55])
      g.moveTo(foot.x - 0.26 + 0.07 * k, foot.y - h * k)
        .lineTo(foot.x + 0.26 - 0.07 * k, foot.y - h * k)
        .stroke({ width: 0.03, color: OUTLINE, alpha: 0.8 });
    // The head and its lens: dull while waiting, brightening as the line is shown, white as it fires.
    const head = { x: foot.x, y: foot.y - (LENS_Z / PYLON_H) * h };
    g.rect(head.x - 0.26, head.y - 0.2, 0.52, 0.34)
      .fill(STEEL_DARK)
      .stroke({ width: 0.03, color: STEEL_LIGHT, alpha: 0.85 });
    const glow =
      v.laser === 'fire' ? 1 : v.laser === 'aim' ? 0.35 + 0.65 * v.laserK : 0.25 + 0.1 * Math.sin(t * 4 + v.x);
    g.circle(head.x, head.y - 0.03, 0.2 * (0.8 + glow * 0.5)).fill({ color: 0xff7a1a, alpha: 0.25 + 0.4 * glow });
    g.circle(head.x, head.y - 0.03, 0.1).fill({
      color: v.laser === 'fire' ? 0xffffff : 0xffb455,
      alpha: 0.5 + 0.5 * glow,
    });
    if (v.hurtS < 0.15)
      g.poly(col.flatMap(([x, y]) => [x, y])).fill({ color: 0xffffff, alpha: 0.5 * (1 - v.hurtS / 0.15) });
    if (v.hpK < 0.5) {
      g.circle(head.x + 0.12, head.y - 0.3 - ((t * 0.7) % 0.35), 0.07 + 0.03 * Math.sin(t * 20)).fill({
        color: 0x55555c,
        alpha: 0.55,
      });
      if (Math.sin(t * 30 + v.x * 7) > 0.4)
        g.circle(head.x - 0.1, head.y - 0.05, 0.035).fill({ color: 0xffd9a0, alpha: 0.9 });
    }
  }
}

/** The warning line and the laser along a pylon's locked line. */
function drawPylonLine(f: Graphics, g: Graphics, v: PylonView, t: number): void {
  const dx = v.endX - v.x;
  const dy = v.endY - v.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;
  const w = v.widthM;
  if (v.laser === 'aim') {
    // The line the laser will follow: a faint stripe, with dashes crawling to the end, quicker and brighter as the moment comes.
    const half = w * (1.1 - 0.3 * v.laserK) * 0.5;
    f.poly([
      v.x + ux * 0.4 + px * half,
      v.y + uy * 0.4 + py * half,
      v.endX + px * half,
      v.endY + py * half,
      v.endX - px * half,
      v.endY - py * half,
      v.x + ux * 0.4 - px * half,
      v.y + uy * 0.4 - py * half,
    ]).fill({ color: 0xff7a1a, alpha: 0.06 + 0.2 * v.laserK });
    const shift = (t * (4 + 14 * v.laserK)) % 1.7;
    for (let s = -shift; s < len; s += 1.7) {
      const a = Math.max(0.4, s);
      const b = Math.min(len, s + 0.8);
      if (b <= a) continue;
      const p = iso(v.x + ux * a, v.y + uy * a, 0.02);
      const q = iso(v.x + ux * b, v.y + uy * b, 0.02);
      f.moveTo(p.x, p.y)
        .lineTo(q.x, q.y)
        .stroke({ width: 0.05 + 0.05 * v.laserK, color: 0xffb455, alpha: 0.3 + 0.6 * v.laserK, cap: 'round' });
    }
    return;
  }
  // Lit: a scorched stripe on the floor, and the layered beam at lens height.
  const amount = Math.max(0, 1 - v.laserK * 0.7);
  const fw = w * (1.3 + 0.2 * Math.sin(t * 70));
  f.poly([
    v.x + px * fw * 0.5,
    v.y + py * fw * 0.5,
    v.endX + px * fw * 0.5,
    v.endY + py * fw * 0.5,
    v.endX - px * fw * 0.5,
    v.endY - py * fw * 0.5,
    v.x - px * fw * 0.5,
    v.y - py * fw * 0.5,
  ]).fill({ color: 0xff7a1a, alpha: 0.3 * amount });
  const a = iso(v.x + ux * 0.4, v.y + uy * 0.4, LENS_Z);
  const e = iso(v.endX, v.endY, 0.9);
  for (const [wd, col, al] of [
    [w * 1.1, 0xff7a1a, 0.4],
    [w * 0.7, 0xffb455, 0.7],
    [w * 0.38, 0xfff1d6, 0.95],
    [w * 0.16 * (1 + 0.2 * Math.sin(t * 100)), 0xffffff, 1],
  ] as const)
    g.moveTo(a.x, a.y)
      .lineTo(e.x, e.y)
      .stroke({ width: wd, color: col, alpha: al * amount, cap: 'round' });
  g.circle(a.x, a.y, w * 1.1).fill({ color: 0xfff1d6, alpha: 0.5 * amount });
  g.circle(e.x, e.y, w * 0.9).fill({ color: 0xffb455, alpha: 0.5 * amount });
}

/**
 * Shots: the Repulsion Blaster's blast (the third, the knockdown, bigger and ringed). True when the shot was drawn here.
 */
export function gearProjectile(g: Graphics, P: Project, p: Projectile, t: number): boolean {
  const id = p.def.vfx;
  const c = P(p.x, p.y, p.z ?? 1.05);
  const dir = Math.atan2(p.dir.y, p.dir.x);
  if (id === 'repulse-blaster') {
    const big = p.heavy === true;
    const r = (p.def.delivery.type === 'projectile' ? p.def.delivery.radiusM : 0.45) * (big ? 1.25 : 0.9);
    p.trail.forEach((q, i) => {
      const k = (i + 1) / (p.trail.length + 1);
      const tc = P(q.x, q.y, p.z ?? 1.05);
      g.circle(tc.x, tc.y, r * 0.8 * k).fill({ color: 0x3aa0ff, alpha: 0.3 * k });
    });
    g.circle(c.x, c.y, r * 1.5).fill({ color: 0x3aa0ff, alpha: 0.2 });
    g.circle(c.x, c.y, r).fill({ color: 0x9fd8ff, alpha: 0.85 });
    g.circle(c.x, c.y, r * 0.5).fill({ color: 0xeaf8ff, alpha: 1 });
    // Pressure rings thrown off the front: one on the light blasts, two on the knockdown.
    const rings = big ? 2 : 1;
    for (let i = 0; i < rings; i++) {
      const ph = (t * 5 + i * 0.5) % 1;
      const rr = r * (0.8 + ph * 0.9);
      g.ellipse(c.x + Math.cos(dir) * r * 0.6, c.y + Math.sin(dir) * r * 0.35, rr * 0.45, rr).stroke({
        width: 0.04,
        color: 0xeaf8ff,
        alpha: (1 - ph) * 0.8,
      });
    }
    return true;
  }
  return false;
}

/** Siege Protocol's discharge: a hard white core inside layers of orange and blue-white, flickering, with pressure rings racing along it. */
export function drawSiegeBeam(f: Graphics, g: Graphics, b: Beam, widthM: number, durationS: number, t: number): void {
  const amount = Math.min(1, b.ageS / 0.05, (durationS - b.ageS) / 0.2);
  const dx = b.to.x - b.from.x;
  const dy = b.to.y - b.from.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;
  // The scorched stripe on the floor.
  const w = widthM * (1.2 + 0.2 * Math.sin(t * 60));
  f.poly([
    b.from.x + px * w * 0.5,
    b.from.y + py * w * 0.5,
    b.to.x + px * w * 0.5,
    b.to.y + py * w * 0.5,
    b.to.x - px * w * 0.5,
    b.to.y - py * w * 0.5,
    b.from.x - px * w * 0.5,
    b.from.y - py * w * 0.5,
  ]).fill({ color: 0xff7a1a, alpha: 0.22 * amount });
  // It pours out of the cannon hands, a little ahead of him, not out of his chest.
  const a = iso(b.from.x + ux * 0.9, b.from.y + uy * 0.9, 1.05);
  const e = iso(b.to.x, b.to.y, 1.05);
  const layers = [
    [widthM * 1.1, 0xff7a1a, 0.35],
    [widthM * 0.75, 0xffb455, 0.6],
    [widthM * 0.42, 0xfff1d6, 0.9],
    [widthM * 0.2 * (1 + 0.15 * Math.sin(t * 90)), 0xffffff, 1],
  ] as const;
  for (const [wd, col, al] of layers)
    g.moveTo(a.x, a.y)
      .lineTo(e.x, e.y)
      .stroke({ width: wd, color: col, alpha: al * amount, cap: 'round' });
  // Rings racing along the beam, and the bloom at the muzzle and where it ends.
  for (let i = 0; i < 9; i++) {
    const ph = (t * 3.2 + i / 9) % 1;
    const c = iso(b.from.x + ux * len * ph, b.from.y + uy * len * ph, 1.05);
    g.ellipse(c.x, c.y, widthM * 0.25, widthM * 0.9).stroke({
      width: 0.05,
      color: 0xeaf8ff,
      alpha: (1 - ph) * 0.8 * amount,
    });
  }
  g.circle(a.x, a.y, widthM * 1.3).fill({ color: 0xfff1d6, alpha: 0.5 * amount });
  g.circle(e.x, e.y, widthM * 1.0).fill({ color: 0xffb455, alpha: 0.5 * amount });
}

/** The line Siege Protocol is about to fire along, brightening and narrowing onto the target as the charge builds. */
export function drawSiegeCharge(f: Graphics, g: Graphics, c: SiegeCharge, t: number): void {
  const dx = c.endX - c.x;
  const dy = c.endY - c.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;
  const w = c.widthM * (1.4 - 0.4 * c.k);
  f.poly([
    c.x + px * w * 0.5,
    c.y + py * w * 0.5,
    c.endX + px * w * 0.5,
    c.endY + py * w * 0.5,
    c.endX - px * w * 0.5,
    c.endY - py * w * 0.5,
    c.x - px * w * 0.5,
    c.y - py * w * 0.5,
  ]).fill({ color: 0xff7a1a, alpha: 0.05 + 0.2 * c.k });
  // Dashes that crawl toward the end of the line, quicker as it charges.
  const dash = 0.8;
  const gap = 0.9;
  const shift = (t * (3 + 8 * c.k)) % (dash + gap);
  for (let s = -shift; s < len; s += dash + gap) {
    const a = Math.max(0, s);
    const b = Math.min(len, s + dash);
    if (b <= a) continue;
    const p = iso(c.x + ux * a, c.y + uy * a, 0.02);
    const q = iso(c.x + ux * b, c.y + uy * b, 0.02);
    f.moveTo(p.x, p.y)
      .lineTo(q.x, q.y)
      .stroke({ width: 0.04 + 0.05 * c.k, color: 0xffb455, alpha: 0.25 + 0.55 * c.k, cap: 'round' });
  }
  // The muzzle swells with the charge.
  const m = iso(c.x + ux * 0.9, c.y + uy * 0.9, 1.05);
  g.circle(m.x, m.y, 0.08 + 0.3 * c.k).fill({ color: 0xff7a1a, alpha: 0.25 + 0.4 * c.k });
  g.circle(m.x, m.y, 0.04 + 0.12 * c.k).fill({ color: 0xfff1d6, alpha: 0.5 + 0.5 * c.k });
  if (c.k > 0.5)
    for (let i = 0; i < 6; i++) {
      const a = t * 7 + (i * Math.PI) / 3;
      const r = (0.5 - 0.3 * ((t * 3 + i * 0.17) % 1)) * (0.5 + c.k);
      g.circle(m.x + Math.cos(a) * r, m.y + Math.sin(a) * r * 0.6, 0.025).fill({ color: 0xffd9a0, alpha: 0.8 });
    }
}
