import type { Graphics } from 'pixi.js';
import type { MagicLook } from '../abilities/ability-def';
import { type SoundWave, type SoundWorld, SPOKES } from '../abilities/sound-world';
import { VOLUME, type VolumeLayer } from './volume-layer';

/**
 * Reson's Shatterwave (TD-451): it pours out of his mouth. Each front leaves his lips as a small bright crescent and swells as it travels into a great curved
 * wall of sound, two smaller crescents close behind it. A flare at the mouth marks where it comes from, and dust is shaken off
 * the floor as it passes. Flat see-through paint with a thin ink line round each crescent.
 */
type Project = (x: number, y: number, z?: number) => { x: number; y: number };
const INK = 0x07202b;
const DUST = { deep: 0x6f5a48, hot: 0xb39a80, core: 0xe6d6bf };
/** The echoes behind the front: how far back and how solid beside it. */
const ECHOES = [
  { backM: 1.5, alpha: 0.3 },
  { backM: 0.75, alpha: 0.55 },
  { backM: 0, alpha: 1 },
] as const;
/** The crescents that make one front: how far behind its leading edge, and how big beside it. */
const NEST = [
  { backM: 0.7, size: 0.56 },
  { backM: 0.36, size: 0.78 },
  { backM: 0, size: 1 },
] as const;
/** Where his mouth is: this high, and this far ahead of him, metres. */
const MOUTH_M = 1.5;
const LIPS_M = 0.25;
/** How far a front travels while it swells from the size of his mouth to full. */
const SWELL_M = 3.2;
const STEPS = 18;
/** How far round a crescent reaches each side of the way it travels, radians. */
const ARC_RAD = 1.25;

export function drawSound(f: Graphics, g: Graphics, v: VolumeLayer, P: Project, world: SoundWorld, t: number): void {
  // The furthest front is drawn first where it is further up the screen, so nearer ones overlap it properly.
  const order = world.waves.filter((w) => w.delayS <= 0).sort((a, b) => (b.frontM - a.frontM) * -(a.dir.x + a.dir.y));
  for (const w of order) if (w.def.look) drawFront(f, g, v, P, w, w.def.look.palette, t);
  // The flare at his lips, once however many fronts are out.
  const flaring = new Set<string>();
  for (const w of order) {
    if (!w.def.look || w.ageS > 0.45 || flaring.has(w.casterId)) continue;
    flaring.add(w.casterId);
    drawMouth(g, P, w, w.def.look.palette, t);
  }
}

/** The point of the floor `r` metres out, `side` of the way to the front's edge (-1..1); it stops at a wall. */
function ground(w: SoundWave, r: number, side: number) {
  const a = w.spec.halfRad * side;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const spoke = Math.round(((side + 1) / 2) * (SPOKES - 1));
  const out = Math.min(r, w.reach[spoke]!);
  return { x: w.x0 + (w.dir.x * c - w.dir.y * s) * out, y: w.y0 + (w.dir.x * s + w.dir.y * c) * out };
}

/**
 * One crescent of sound, bowed the way it travels, as a band that thins to nothing at both horns: its outline, `r` metres out and `size` of full size.
 */
function crescent(P: Project, w: SoundWave, r: number, size: number, thick: number, t: number): number[] {
  const full = Math.min(1, Math.max(0, r - LIPS_M) / SWELL_M);
  const grow = 0.14 + 0.86 * full * (2 - full);
  const z = MOUTH_M + (1.05 - MOUTH_M) * full;
  const at = ground(w, r, 0);
  const c = P(at.x, at.y, z);
  // The way it travels on the screen, and across it.
  const ahead = P(at.x + w.dir.x, at.y + w.dir.y, z);
  const len = Math.hypot(ahead.x - c.x, ahead.y - c.y) || 1;
  const [dx, dy] = [(ahead.x - c.x) / len, (ahead.y - c.y) / len];
  const half = (w.index === w.spec.count - 1 ? 1.55 : 1.2) * grow * size;
  const radius = half / Math.sin(ARC_RAD);
  const outer: number[] = [];
  const inner: number[] = [];
  for (let i = 0; i <= STEPS; i++) {
    const u = (i / STEPS) * 2 - 1;
    const a = u * ARC_RAD;
    // A tremble runs along it, so it reads as a voice shaking the air.
    const shake = 1 + 0.045 * Math.sin(u * 17 - t * 34 + size * 9);
    const along = radius * (Math.cos(a) - 1) * 0.8 * shake;
    const across = radius * Math.sin(a) * shake;
    const wide = thick * grow * Math.cos((u * Math.PI) / 2);
    const x = c.x + dx * along - dy * across;
    const y = c.y + dy * along + dx * across;
    outer.push(x + dx * wide * 0.5, y + dy * wide * 0.5);
    inner.unshift(x - dx * wide * 0.5, y - dy * wide * 0.5);
  }
  return [...outer, ...inner];
}

function drawFront(
  f: Graphics,
  g: Graphics,
  v: VolumeLayer,
  P: Project,
  w: SoundWave,
  pal: MagicLook['palette'],
  t: number,
): void {
  const d = w.spec;
  const last = w.index === d.count - 1;
  const life = w.frontM / d.rangeM;
  const fade = Math.min(1, w.ageS / 0.05) * Math.min(1, (1 - life) / 0.18);
  if (fade <= 0) return;
  const rim = last ? pal.core : pal.bright;
  const thick = last ? 0.4 : 0.3;
  for (const [n, e] of NEST.entries()) {
    const r = w.frontM - e.backM;
    if (r < LIPS_M + 0.05) continue;
    const o = fade * (0.55 + n * 0.22);
    const shape = crescent(P, w, r, e.size, thick, t);
    g.poly(shape).stroke({ width: 0.09, color: INK, alpha: 0.6 * o, join: 'round' });
    g.poly(shape).fill({ color: n === NEST.length - 1 ? rim : pal.hot, alpha: o });
    if (n === NEST.length - 1)
      g.poly(crescent(P, w, r, e.size * 0.9, thick * 0.35, t)).fill({ color: pal.core, alpha: o });
  }
  // Where the front sweeps the floor: a faint line across its whole width, and dust shaken loose.
  const floor: number[] = [];
  for (let i = 0; i <= 12; i++) {
    const q = ground(w, w.frontM, i / 6 - 1);
    const at = P(q.x, q.y, 0);
    floor.push(at.x, at.y);
    if (i % 3 !== 1 || w.frontM < 1.5) continue;
    const puff = 0.13 + 0.05 * Math.sin(i * 2.3);
    v.add(VOLUME.gas, at.x, at.y - 0.05, puff * 1.7, puff, DUST, 0.55 * fade, i * 0.17, 0.12);
  }
  f.poly(floor, false).stroke({ width: 0.09, color: pal.deep, alpha: 0.4 * fade, join: 'round', cap: 'round' });
}

/** The burst at his lips as a front leaves: a hot core and short lines of sound thrown out ahead. */
function drawMouth(g: Graphics, P: Project, w: SoundWave, pal: MagicLook['palette'], t: number): void {
  const amount = 1 - w.ageS / 0.45;
  const at = (ahead: number, side: number, z: number) =>
    P(w.x0 + w.dir.x * ahead - w.dir.y * side, w.y0 + w.dir.y * ahead + w.dir.x * side, z);
  const lips = at(LIPS_M, 0, MOUTH_M);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + t * 3;
    const long = 0.55 + 0.25 * Math.sin(t * 40 + i * 2);
    const from = at(LIPS_M + 0.08, Math.cos(a) * 0.1, MOUTH_M + Math.sin(a) * 0.1);
    const to = at(LIPS_M + long, Math.cos(a) * 0.42, MOUTH_M + Math.sin(a) * 0.42);
    g.moveTo(from.x, from.y)
      .lineTo(to.x, to.y)
      .stroke({ width: 0.045, color: i % 2 ? pal.core : pal.bright, alpha: 0.9 * amount, cap: 'round' });
  }
  const pulse = 1 + 0.25 * Math.sin(t * 52);
  g.circle(lips.x, lips.y, 0.3 * pulse).fill({ color: pal.hot, alpha: 0.4 * amount });
  g.circle(lips.x, lips.y, 0.13 * pulse).fill({ color: pal.core, alpha: 0.9 * amount });
}
