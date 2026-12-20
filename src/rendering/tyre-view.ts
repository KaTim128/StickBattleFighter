import type { Graphics } from 'pixi.js';
import { isoCylinder, shade } from './iso-draw';
import { ISO_T, iso } from './projection';

/**
 * Worn car tyres (owner, 20/12/2026: "proper shapes, realistic proportions, visible depth and appropriate rotation, not flat circles"). They are built the way
 * the barrel is: a banded, lit rubber side from `isoCylinder` (the same finish as every barrel and pot), then a top that shows the tread shoulder, the steel
 * rim lip and the dark well of the wheel, so a tyre lying down, a stack of them and one standing on its edge all read as real, thick, damaged rubber.
 */
const RUBBER = 0x2c2c30;
const RIM = 0x80848d;
const RUST = 0x7a4a2a;

/** A tiny repeatable random source (so a given tyre always looks the same). */
function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** The ring of a tyre's top at height `z`: tread shoulder, steel rim lip and the dark well, with a few scuffs and a split. */
function top(g: Graphics, cx: number, cy: number, z: number, r: number, r2: () => number, worn: boolean): void {
  const c = iso(cx, cy, z);
  const e = (k: number): { rx: number; ry: number } => ({ rx: r * k, ry: r * k * ISO_T });
  g.ellipse(c.x, c.y, e(1).rx, e(1).ry).fill(shade(RUBBER, 1.08));
  // The tread shoulder: a paler ring just inside the edge where the rubber turns over.
  g.ellipse(c.x - 0.01, c.y - 0.005, e(0.9).rx, e(0.9).ry).stroke({
    width: 0.035,
    color: shade(RUBBER, 1.45),
    alpha: 0.7,
  });
  g.ellipse(c.x, c.y, e(0.7).rx, e(0.7).ry).fill(shade(RUBBER, 0.85));
  // Steel rim lip, then the well (dark, with the far wall catching a little light).
  g.ellipse(c.x, c.y, e(0.6).rx, e(0.6).ry).fill(worn ? RUST : RIM);
  g.ellipse(c.x, c.y, e(0.6).rx, e(0.6).ry).stroke({ width: 0.012, color: 0x15151a, alpha: 0.8 });
  g.ellipse(c.x, c.y + 0.012, e(0.46).rx, e(0.46).ry).fill(0x0d0d10);
  g.ellipse(c.x - 0.01, c.y - r * 0.46 * ISO_T * 0.55, e(0.3).rx, e(0.3).ry * 0.35).fill({
    color: 0x3a3a42,
    alpha: 0.7,
  });
  // Scuffs and a split in the shoulder.
  for (let i = 0; i < 3; i++) {
    const a = r2() * Math.PI * 2;
    const rr = r * (0.78 + r2() * 0.1);
    const x = c.x + Math.cos(a) * rr;
    const y = c.y + Math.sin(a) * rr * ISO_T;
    g.moveTo(x, y)
      .lineTo(x + (r2() - 0.5) * 0.16, y + (r2() - 0.5) * 0.06)
      .stroke({ width: 0.014, color: 0x0a0a0c, alpha: 0.7 });
  }
}

/** A tyre lying flat: `r` the outer radius (m), `h` its thickness; `z0` the height it rests at. */
export function drawTyreFlat(
  g: Graphics,
  cx: number,
  cy: number,
  z0: number,
  r: number,
  h: number,
  seed: number,
): void {
  const r2 = rng(seed);
  isoCylinder(g, cx, cy, z0, r, h, RUBBER);
  top(g, cx, cy, z0 + h, r, r2, seed % 3 === 0);
}

/** A stack of `count` tyres, each a little off the one below (never a perfect tower). */
export function drawTyreStack(g: Graphics, count: number, r: number, h: number, seed: number): void {
  const r2 = rng(seed);
  for (let i = 0; i < count; i++) {
    const dx = (r2() - 0.5) * 0.1;
    const dy = (r2() - 0.5) * 0.1;
    drawTyreFlat(g, dx, dy, i * h, r * (1 - 0.02 * (r2() - 0.5)), h, seed + i * 31);
  }
}

/**
 * A tyre standing on its edge, its flat face toward the viewer: `alongX` means the wheel lies in the x-z plane (its face looks along +y), else in the y-z plane.
 * Thickness is drawn as stacked discs back to front so it has real depth.
 */
export function drawTyreUpright(g: Graphics, r: number, thick: number, alongX: boolean, seed: number): void {
  const r2 = rng(seed);
  const pointOn = (k: number, off: number, a: number): { x: number; y: number } =>
    alongX
      ? iso(r * k * Math.cos(a), off, r + r * k * Math.sin(a))
      : iso(off, r * k * Math.cos(a), r + r * k * Math.sin(a));
  const ring = (k: number, off: number): number[] => {
    const pts: number[] = [];
    for (let i = 0; i < 28; i++) {
      const p = pointOn(k, off, (i / 28) * Math.PI * 2);
      pts.push(p.x, p.y);
    }
    return pts;
  };
  const foot = iso(0, 0, 0);
  g.ellipse(foot.x + 0.03, foot.y + 0.01, r * 0.95, r * 0.2).fill({ color: 0x0a0806, alpha: 0.28 });
  const layers = 6;
  for (let i = 0; i < layers; i++) {
    const off = -thick / 2 + (thick * i) / (layers - 1);
    g.poly(ring(1, off)).fill(shade(RUBBER, 0.72 + 0.1 * i));
  }
  // The face toward the viewer: shoulder, rim, well and the bolt holes of the wheel.
  const front = thick / 2;
  g.poly(ring(0.92, front)).stroke({ width: 0.03, color: shade(RUBBER, 1.5), alpha: 0.65 });
  g.poly(ring(0.66, front)).fill(shade(RUBBER, 0.8));
  g.poly(ring(0.56, front)).fill(seed % 2 === 0 ? RIM : RUST);
  g.poly(ring(0.56, front)).stroke({ width: 0.012, color: 0x15151a, alpha: 0.8 });
  g.poly(ring(0.2, front)).fill(0x1a1a20);
  for (let i = 0; i < 5; i++) {
    const p = pointOn(0.36, front, (i / 5) * Math.PI * 2 + 0.3);
    g.circle(p.x, p.y, 0.022).fill(0x25252b);
  }
  // A scuff and a split across the tread.
  for (let i = 0; i < 3; i++) {
    const a = r2() * Math.PI * 2;
    const p = pointOn(0.97, front, a);
    const q = pointOn(0.8 + r2() * 0.1, front, a + (r2() - 0.5) * 0.5);
    g.moveTo(p.x, p.y).lineTo(q.x, q.y).stroke({ width: 0.014, color: 0x0a0a0c, alpha: 0.75 });
  }
}
