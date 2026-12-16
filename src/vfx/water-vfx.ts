import type { Graphics } from 'pixi.js';
import type { Pillar, SurfRide, Tide, WaterWorld, WetPatch } from '../abilities/water-world';
import { WARD_RADIUS_M } from '../abilities/water-world';

type Point = { x: number; y: number };
type Project = (x: number, y: number, z?: number) => Point;
/** Hands a depth-sorted layer for a solid at this floor spot (so fighters in front of it are drawn over it). */
export type WaterLayer = (at: { x: number; y: number }, bias?: number) => Graphics;

/**
 * Aquaris's water, drawn from the water world's state every frame (owner, 16/12/2026): the surf's stream under his feet with a wake that lengthens as it
 * speeds up (and a long streak while he dashes), the rotating Water Vortex ring round a warded fighter, the pillars (ripples on the floor, then a
 * depth-sorted column with a splashing base) and Ocean's Wrath (a body of water with a curling crest at its front and foam behind it). Presentation only.
 */
const OUT = 0x06182e;
const DEEP = 0x0b3a78;
const BODY = 0x1f7fe0;
const LIGHT = 0x5fd0ff;
const FOAM = 0xe6fbff;
const TRAIL_POINTS = 14;

const ease = (k: number): number => 1 - (1 - Math.min(1, Math.max(0, k))) ** 3;
const clamp01 = (k: number): number => Math.min(1, Math.max(0, k));

/** Where each rider has been lately (presentation only: it feeds the wake and is dropped once the ride is gone). */
const wakes = new Map<string, Point[]>();

function drawRide(f: Graphics, P: Project, layer: WaterLayer, r: SurfRide, at: Point | null, t: number): void {
  if (!at) return;
  const trail = wakes.get(r.casterId) ?? [];
  const last = trail[trail.length - 1];
  if (!last || Math.hypot(last.x - at.x, last.y - at.y) > 0.12) trail.push({ x: at.x, y: at.y });
  while (trail.length > TRAIL_POINTS) trail.shift();
  wakes.set(r.casterId, trail);
  const dash = r.phase !== 'arc';
  // The wake: three ribbons side by side that thin toward their tail, wider and brighter during the dash.
  for (const lane of [-1, 0, 1]) {
    for (let i = 1; i < trail.length; i++) {
      const k = i / trail.length;
      const a = trail[i - 1]!;
      const b = trail[i]!;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const off = lane * (0.32 + 0.18 * (1 - k)) * (dash ? 1.4 : 1);
      const ox = (-dy / len) * off;
      const oy = (dx / len) * off;
      const wide = lane === 0 ? 1 : 0.6;
      f.moveTo(a.x + ox, a.y + oy)
        .lineTo(b.x + ox, b.y + oy)
        .stroke({ width: (dash ? 0.9 : 0.6) * k * wide, color: BODY, alpha: 0.5 * k });
      f.moveTo(a.x + ox, a.y + oy)
        .lineTo(b.x + ox, b.y + oy)
        .stroke({ width: (dash ? 0.4 : 0.22) * k * wide, color: FOAM, alpha: 0.6 * k });
    }
  }
  // The tide under his feet: moving water, not a board. A soft translucent swell that wobbles and tapers to a point behind him, with no hard outline,
  // layered lighter toward the middle, a rolling crest of foam at the front and flecks and ripples streaming off the back.
  const fast = clamp01(r.speedMps / 12);
  const prev = trail.length > 1 ? trail[trail.length - 2]! : at;
  const hx = at.x - prev.x;
  const hy = at.y - prev.y;
  const hl = Math.hypot(hx, hy);
  const ux = hl > 1e-4 ? hx / hl : 1;
  const uy = hl > 1e-4 ? hy / hl : 0;
  const nx = -uy;
  const ny = ux;
  const len = 1.0 + 0.5 * fast;
  const wid = 0.46 + 0.1 * fast;
  const pt = (reach: number, side: number) => ({ x: at.x + ux * reach + nx * side, y: at.y + uy * reach + ny * side });
  for (const [scale, alpha, tone] of [
    [1.0, 0.34, BODY],
    [0.74, 0.3, LIGHT],
  ] as const) {
    const outline: Point[] = [];
    const steps = 14;
    for (let k = 0; k <= steps; k++) {
      const u = k / steps; // 0 front .. 1 tail, down one side
      const reach = len * scale * (1 - 2 * u);
      const half = wid * scale * Math.sin(Math.PI * Math.min(1, u * 0.85 + 0.1)) ** 0.8;
      outline.push(pt(reach, half * (1 + 0.14 * Math.sin(t * 9 + k * 1.3))));
    }
    for (let k = steps; k >= 0; k--) {
      const u = k / steps;
      const reach = len * scale * (1 - 2 * u);
      const half = wid * scale * Math.sin(Math.PI * Math.min(1, u * 0.85 + 0.1)) ** 0.8;
      outline.push(pt(reach, -half * (1 + 0.14 * Math.sin(t * 9 + k * 1.7 + 2))));
    }
    f.poly(outline.flatMap((q) => [q.x, q.y])).fill({ color: tone, alpha });
  }
  // The rolling crest: a short curling line of foam across the front, with a second, fainter one behind it.
  for (const [reach, bend, a] of [
    [len * 0.62, 0.3, 0.85],
    [len * 0.2, 0.2, 0.45],
  ] as const) {
    const c0 = pt(reach - bend * 0.5, -wid * 0.8);
    const c1 = pt(reach + bend, 0);
    const c2 = pt(reach - bend * 0.5, wid * 0.8);
    f.moveTo(c0.x, c0.y)
      .quadraticCurveTo(c1.x, c1.y, c2.x, c2.y)
      .stroke({ width: 0.07, color: FOAM, alpha: a, cap: 'round' });
  }
  // Foam flecks sliding back along the swell and ripples spreading off the tail.
  for (let k = 0; k < 6; k++) {
    const u = (t * 2.2 + k / 6) % 1;
    const side = Math.sin(k * 2.4) * wid * 0.6;
    const fp = pt(len * (0.7 - 1.6 * u), side);
    f.circle(fp.x, fp.y, 0.05 + 0.03 * (1 - u)).fill({ color: FOAM, alpha: 0.8 * (1 - u) });
  }
  for (let k = 0; k < 3; k++) {
    const u = (t * 2.4 + k / 3) % 1;
    const rp = pt(-len * (0.5 + u * 0.9), 0);
    f.ellipse(rp.x, rp.y, 0.22 + u * 0.4, 0.14 + u * 0.24).stroke({ width: 0.03, color: LIGHT, alpha: 0.5 * (1 - u) });
  }
  const g = layer(at, 0.02);
  const head = P(at.x, at.y, 0.1);
  for (let k = 0; k < 10; k++) {
    const a = t * 9 + k * 0.63;
    g.circle(head.x + Math.cos(a) * 0.5, head.y - 0.1 - Math.abs(Math.sin(a * 1.3)) * 0.35, 0.05).fill({
      color: FOAM,
      alpha: 0.7,
    });
  }
}

/**
 * The Water Vortex (owner, 16/12/2026): a wide, full wall of spinning water standing `WARD_RADIUS_M` from the fighter, not a few thin lines. A pool on the
 * floor inside it, a faint translucent cylinder of water, six broad ribbons of water spiralling round it at different heights (each a filled band with a
 * bright top edge), and droplets thrown off its rim.
 */
function drawWard(f: Graphics, P: Project, layer: WaterLayer, at: Point, t: number): void {
  const R = WARD_RADIUS_M;
  const g = layer(at, 0.03);
  const ring = (z: number, r: number, from: number, to: number, steps: number): Point[] => {
    const pts: Point[] = [];
    for (let s = 0; s <= steps; s++) {
      const ang = from + ((to - from) * s) / steps;
      pts.push(P(at.x + Math.cos(ang) * r, at.y + Math.sin(ang) * r, z));
    }
    return pts;
  };
  // The pool on the floor, with a bright rim and two ripples spreading out of it.
  f.ellipse(at.x, at.y, R, R * 0.62).fill({ color: BODY, alpha: 0.28 });
  f.ellipse(at.x, at.y, R, R * 0.62).stroke({ width: 0.06, color: LIGHT, alpha: 0.7 });
  for (let k = 0; k < 2; k++) {
    const u = (t * 0.9 + k * 0.5) % 1;
    f.ellipse(at.x, at.y, R * (0.45 + u * 0.55), R * (0.45 + u * 0.55) * 0.62).stroke({
      width: 0.04,
      color: FOAM,
      alpha: 0.5 * (1 - u),
    });
  }
  // The back half of the wall (behind him), fainter; then the front half is drawn after, over him.
  for (const [from, to, fade] of [
    [0, Math.PI, 0.55],
    [Math.PI, Math.PI * 2, 1],
  ] as const) {
    const lo = ring(0.05, R, from, to, 18);
    const hi = ring(1.9, R, from, to, 18);
    g.poly([...lo, ...hi.reverse()].flatMap((p) => [p.x, p.y])).fill({ color: BODY, alpha: 0.16 * fade });
    // Six broad spiralling bands: each climbs as it turns, a filled strip of water with a foam crest.
    for (let h = 0; h < 6; h++) {
      const z = 0.2 + h * 0.3;
      const spin = t * (3.2 - h * 0.35) * (h % 2 === 0 ? 1 : -1) + h * 1.1;
      for (let a = 0; a < 2; a++) {
        const a0 = spin + a * Math.PI;
        const lower: Point[] = [];
        const upper: Point[] = [];
        for (let s = 0; s <= 10; s++) {
          const ang = a0 + (s / 10) * 2.2;
          const wob = Math.sin(ang * 2 + t * 4 + h) * 0.07;
          const rr = R + Math.sin(ang * 3 + t * 3) * 0.06;
          // Keep only the part of the band that lies in this half of the wall.
          const norm = ((ang % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
          if (norm < from || norm > to) continue;
          lower.push(P(at.x + Math.cos(ang) * rr, at.y + Math.sin(ang) * rr, z + wob));
          upper.push(P(at.x + Math.cos(ang) * rr, at.y + Math.sin(ang) * rr, z + 0.24 + wob));
        }
        if (lower.length < 2) continue;
        g.poly([...lower, ...upper.slice().reverse()].flatMap((p) => [p.x, p.y])).fill({
          color: h % 2 === 0 ? LIGHT : BODY,
          alpha: 0.5 * fade,
        });
        g.moveTo(upper[0]!.x, upper[0]!.y);
        for (const p of upper.slice(1)) g.lineTo(p.x, p.y);
        g.stroke({ width: 0.05, color: FOAM, alpha: 0.8 * fade });
      }
    }
  }
  // Droplets flung off the rim.
  for (let k = 0; k < 14; k++) {
    const ang = t * 2.6 + k * 0.45;
    const rise = (t * 1.4 + k * 0.37) % 1;
    const d = P(
      at.x + Math.cos(ang) * (R + rise * 0.35),
      at.y + Math.sin(ang) * (R + rise * 0.35),
      0.3 + ((k * 0.13) % 1.5) + rise * 0.3,
    );
    g.circle(d.x, d.y, 0.05).fill({ color: FOAM, alpha: 0.8 * (1 - rise) });
  }
}

/** A burst of splash where a shot broke on the vortex or a fighter slipped: droplets thrown up and out, and a ring on the floor. Presentation only. */
interface Splash {
  readonly x: number;
  readonly y: number;
  readonly dirX: number;
  readonly dirY: number;
  readonly size: number;
  born: number | null;
}
const splashes: Splash[] = [];
const SPLASH_LIFE_S = 0.55;

export function spawnWaterSplash(x: number, y: number, dirX: number, dirY: number, size: number): void {
  splashes.push({ x, y, dirX, dirY, size, born: null });
  if (splashes.length > 12) splashes.shift();
}

function drawSplash(P: Project, layer: WaterLayer, sp: Splash, t: number, f: Graphics): boolean {
  sp.born ??= t;
  const age = t - sp.born;
  if (age >= SPLASH_LIFE_S) return true;
  const k = age / SPLASH_LIFE_S;
  const g = layer({ x: sp.x, y: sp.y }, 0.04);
  f.ellipse(sp.x, sp.y, 0.3 + k * 0.9 * sp.size, (0.3 + k * 0.9 * sp.size) * 0.62).stroke({
    width: 0.05,
    color: FOAM,
    alpha: 0.8 * (1 - k),
  });
  const n = 16;
  for (let i = 0; i < n; i++) {
    // A fan of droplets: mostly back the way the shot came (the wall's outward side), some straight up, each on its own arc under gravity.
    const spread = (i / n - 0.5) * 2.6;
    const ca = Math.cos(spread);
    const sa = Math.sin(spread);
    const dx = sp.dirX * ca - sp.dirY * sa;
    const dy = sp.dirX * sa + sp.dirY * ca;
    const speed = (1.3 + ((i * 0.37) % 1) * 1.6) * sp.size;
    const along = speed * age;
    const z = 0.9 + (2.4 * age - 5.5 * age * age) * (0.7 + ((i * 0.23) % 1) * 0.6) * sp.size;
    const d = P(sp.x + dx * along, sp.y + dy * along, Math.max(0.05, z));
    g.circle(d.x, d.y, 0.07 * sp.size * (1 - k * 0.5)).fill({
      color: i % 3 === 0 ? FOAM : LIGHT,
      alpha: 0.9 * (1 - k),
    });
  }
  return false;
}

/** The wet floor the cannon leaves: shining puddles that fade out over their last two seconds. */
function drawWet(f: Graphics, w: WetPatch, t: number): void {
  const left = w.spec.durationS - w.ageS;
  const fade = clamp01(left / 2);
  const r = w.spec.radiusM;
  f.ellipse(w.x, w.y, r, r * 0.62).fill({ color: BODY, alpha: 0.26 * fade });
  f.ellipse(w.x, w.y, r * 0.8, r * 0.5).stroke({ width: 0.03, color: LIGHT, alpha: 0.45 * fade });
  const u = (t * 0.7 + w.x * 0.31 + w.y * 0.17) % 1;
  f.ellipse(w.x, w.y, r * (0.3 + u * 0.5), r * (0.3 + u * 0.5) * 0.62).stroke({
    width: 0.025,
    color: FOAM,
    alpha: 0.5 * (1 - u) * fade,
  });
}

const PILLAR_RISE_S = 0.22;
const PILLAR_H_M = 2.5;

function drawPillar(f: Graphics, P: Project, layer: WaterLayer, p: Pillar, t: number): void {
  const d = p.spec;
  if (p.delayS > 0) return;
  const r = d.radiusM;
  if (!p.erupted) {
    // The ground ripples: rings pulling in toward where it will come up.
    const k = clamp01(p.ageS / d.warnS);
    for (let i = 0; i < 3; i++) {
      const u = (k * 1.5 + i / 3) % 1;
      f.ellipse(p.x, p.y, r * (1.8 - u * 1.1), r * (1.8 - u * 1.1) * 0.62).stroke({
        width: 0.04,
        color: LIGHT,
        alpha: 0.7 * u,
      });
    }
    f.ellipse(p.x, p.y, r, r * 0.62).fill({ color: BODY, alpha: 0.25 * k });
    return;
  }
  const since = p.ageS - d.warnS;
  const left = d.lifeS - since;
  const rise = ease(since / PILLAR_RISE_S);
  const fall = left < 0.35 ? clamp01(left / 0.35) : 1;
  const h = Math.max(0.05, PILLAR_H_M * rise * fall);
  const g = layer({ x: p.x, y: p.y });
  // A column of water: a body that sways a little, a lighter face, rippling bands, and a rounded crown.
  const sway = Math.sin(t * 5 + p.x) * 0.05;
  const base = (a: number): Point => P(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r * 0.9, 0);
  const top = (a: number): Point => P(p.x + Math.cos(a) * r * 0.85 + sway, p.y + Math.sin(a) * r * 0.77, h);
  const pts: number[] = [];
  for (let i = 0; i <= 12; i++) {
    const a = Math.PI + (i / 12) * Math.PI; // the half toward the camera is its visible front
    const b = base(a);
    pts.push(b.x, b.y);
  }
  for (let i = 12; i >= 0; i--) {
    const a = Math.PI + (i / 12) * Math.PI;
    const tp = top(a);
    pts.push(tp.x, tp.y);
  }
  f.ellipse(p.x, p.y, r * 1.25, r * 0.78).fill({ color: DEEP, alpha: 0.35 });
  g.poly(pts).fill({ color: BODY, alpha: 0.82 });
  g.poly(pts).stroke({ width: 0.03, color: OUT, alpha: 0.7 });
  for (let b = 1; b < 5; b++) {
    const z = (h * b) / 5;
    const l = P(p.x - r * 0.9, p.y, z);
    const rr = P(p.x + r * 0.9, p.y, z);
    g.moveTo(l.x, l.y)
      .quadraticCurveTo((l.x + rr.x) / 2, l.y + 0.12 + Math.sin(t * 4 + b) * 0.05, rr.x, rr.y)
      .stroke({ width: 0.04, color: LIGHT, alpha: 0.55 });
  }
  const crown = P(p.x + sway, p.y, h);
  g.ellipse(crown.x, crown.y, r * 0.85, r * 0.5).fill({ color: LIGHT, alpha: 0.9 });
  g.ellipse(crown.x, crown.y, r * 0.5, r * 0.28).fill({ color: FOAM, alpha: 0.8 });
  // Splash at the base: rings widening over its first moments and a few droplets thrown out.
  const splash = clamp01(since / 0.5);
  f.ellipse(p.x, p.y, r * (1.1 + splash * 0.9), r * (1.1 + splash * 0.9) * 0.62).stroke({
    width: 0.05,
    color: FOAM,
    alpha: 0.8 * (1 - splash),
  });
  for (let i = 0; i < 6; i++) {
    const a = i * 1.047 + p.x;
    const rr = r * (0.8 + splash * 1.2);
    const d0 = P(p.x + Math.cos(a) * rr, p.y + Math.sin(a) * rr * 0.6, Math.sin(splash * Math.PI) * 0.6);
    g.circle(d0.x, d0.y, 0.06).fill({ color: FOAM, alpha: 0.85 * (1 - splash * 0.6) });
  }
}

function drawTide(f: Graphics, P: Project, layer: WaterLayer, w: Tide, t: number): void {
  const d = w.spec;
  const { dir } = w;
  const nx = -dir.y;
  const ny = dir.x;
  const front = w.frontM;
  const back = Math.max(0, front - d.depthM);
  const at = (along: number, across: number): Point => ({
    x: w.x0 + dir.x * along + nx * across,
    y: w.y0 + dir.y * along + ny * across,
  });
  const half = d.widthM / 2;
  // The body of the wave on the floor, with foam streaks along it.
  const quad = [at(back, -half), at(front, -half), at(front, half), at(back, half)];
  f.poly(quad.flatMap((p) => [p.x, p.y])).fill({ color: BODY, alpha: 0.5 });
  for (let i = 0; i < 6; i++) {
    const across = -half + ((i + 0.5) / 6) * d.widthM;
    const a = at(back + (front - back) * 0.15, across);
    const b = at(front - 0.1, across + Math.sin(t * 6 + i) * 0.15);
    f.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ width: 0.05, color: FOAM, alpha: 0.5 });
  }
  // The crest: a great curling wave like the wave emoji, a swell rising along the front to a peak that curls over into a hook, with foam teeth along the lip.
  // Drawn among the fighters so those it has not reached stay in front of it.
  const mid = at(front, 0);
  const g = layer({ x: mid.x, y: mid.y });
  const steps = 24;
  const peakU = 0.45;
  const crestH = 3.6 * (0.94 + 0.06 * Math.sin(t * 6));
  const profile = (u: number): number => {
    const p = (u + 1) / 2;
    if (p < 0.72) return crestH * Math.sin((p / 0.72) * (Math.PI / 2)) ** 1.4;
    return crestH * Math.cos(((p - 0.72) / 0.28) * (Math.PI / 2)) ** 0.7;
  };
  const lower: Point[] = [];
  const upper: Point[] = [];
  for (let i = 0; i <= steps; i++) {
    const u = (i / steps) * 2 - 1;
    const p = at(front, u * half);
    lower.push(P(p.x, p.y, 0));
    upper.push(P(p.x, p.y, profile(u)));
  }
  g.poly([...lower, ...[...upper].reverse()].flatMap((p) => [p.x, p.y])).fill({ color: BODY, alpha: 0.9 });
  // Paler bands curving up the face of the wave.
  for (let k = 1; k <= 3; k++) {
    const pts: Point[] = [];
    for (let i = 0; i <= steps; i++) {
      const u = (i / steps) * 2 - 1;
      const p = at(front, u * half);
      pts.push(P(p.x, p.y, profile(u) * (0.2 + 0.2 * k) + Math.sin(t * 4 + i * 0.5 + k) * 0.06));
    }
    g.moveTo(pts[0]!.x, pts[0]!.y);
    for (const q of pts.slice(1)) g.lineTo(q.x, q.y);
    g.stroke({ width: 0.07, color: LIGHT, alpha: 0.4 });
  }
  // The curl: a hook of foam spiralling over from the peak.
  const peakAt = at(front, peakU * half);
  const peakZ = profile(peakU);
  const curl: Point[] = [];
  for (let i = 0; i <= 14; i++) {
    const ang = -Math.PI * 0.4 + (i / 14) * Math.PI * 1.55;
    const rad = 1.15 * (1 - (i / 14) * 0.55);
    const q = at(front, peakU * half + Math.cos(ang) * rad * 1.1);
    curl.push(P(q.x, q.y, peakZ - 0.7 + Math.sin(ang) * rad));
  }
  g.moveTo(curl[0]!.x, curl[0]!.y);
  for (const q of curl.slice(1)) g.lineTo(q.x, q.y);
  g.stroke({ width: 0.2, color: FOAM, alpha: 0.95 });
  g.moveTo(upper[0]!.x, upper[0]!.y);
  for (const q of upper.slice(1)) g.lineTo(q.x, q.y);
  g.stroke({ width: 0.16, color: FOAM, alpha: 0.95 });
  g.poly(lower.flatMap((p) => [p.x, p.y])).stroke({ width: 0.06, color: FOAM, alpha: 0.8 });
  // Foam teeth and flying droplets along the lip.
  for (let i = 0; i < 18; i++) {
    const u = ((i * 0.37 + t * 0.9) % 1) * 2 - 1;
    const q = at(front + 0.3, u * half);
    const pt = P(q.x, q.y, profile(u) * 0.9 + 0.3 + Math.sin(t * 8 + i) * 0.4);
    g.circle(pt.x, pt.y, 0.08).fill({ color: FOAM, alpha: 0.9 });
  }
}

/** A short, pressurised jet of water leaving his hands (the heavy palm and the last tap strike). Presentation only; ages from the first frame it is drawn. */
interface Jet {
  readonly x: number;
  readonly y: number;
  readonly dirX: number;
  readonly dirY: number;
  readonly reachM: number;
  born: number | null;
}
const jets: Jet[] = [];
const JET_LIFE_S = 0.34;

export function spawnWaterJet(x: number, y: number, dirX: number, dirY: number, reachM: number): void {
  const l = Math.hypot(dirX, dirY) || 1;
  jets.push({ x, y, dirX: dirX / l, dirY: dirY / l, reachM, born: null });
  if (jets.length > 6) jets.shift();
}

/** One jet: a tight stream that shoots out to full reach in the first third, thins as it goes, ends in a burst of spray, and fades. */
function drawJet(P: Project, layer: WaterLayer, j: Jet, t: number): boolean {
  j.born ??= t;
  const age = t - j.born;
  if (age >= JET_LIFE_S) return true;
  const k = age / JET_LIFE_S;
  const head = j.reachM * ease(k * 3);
  const fade = 1 - clamp01((k - 0.45) / 0.55);
  const g = layer({ x: j.x, y: j.y }, 0.02);
  const nx = -j.dirY;
  const ny = j.dirX;
  const at = (along: number, across: number, z: number): Point =>
    P(j.x + j.dirX * along + nx * across, j.y + j.dirY * along + ny * across, z);
  const steps = 14;
  // Three strands: a wide pale body, a brighter core and a thin foam line, wobbling a little as the water streams.
  for (const [width, colour, alpha, off] of [
    [0.34, BODY, 0.75, 0],
    [0.18, LIGHT, 0.9, 0.02],
    [0.07, FOAM, 1, -0.03],
  ] as const) {
    for (let i = 0; i < steps; i++) {
      const u0 = i / steps;
      const u1 = (i + 1) / steps;
      const a = at(head * u0, off + Math.sin(u0 * 9 - t * 40) * 0.03 * u0, 1.05 - 0.1 * u0);
      const b = at(head * u1, off + Math.sin(u1 * 9 - t * 40) * 0.03 * u1, 1.05 - 0.1 * u1);
      g.moveTo(a.x, a.y)
        .lineTo(b.x, b.y)
        .stroke({
          width: width * (1 - 0.65 * u0) * (0.4 + 0.6 * fade),
          color: colour,
          alpha: alpha * fade,
          cap: 'round',
        });
    }
  }
  // Spray at the tip and a burst at the hands.
  for (let i = 0; i < 9; i++) {
    const a = i * 2.39 + age * 12;
    const p = at(head + Math.cos(a) * 0.25, Math.sin(a) * 0.3, 0.95 + Math.sin(a * 1.7) * 0.25);
    g.circle(p.x, p.y, 0.05 * fade + 0.01).fill({ color: FOAM, alpha: 0.9 * fade });
  }
  const o = at(0, 0, 1.05);
  g.circle(o.x, o.y, 0.22 * (1 - k) + 0.05).fill({ color: LIGHT, alpha: 0.7 * fade });
  return false;
}

/** Draw Aquaris's water: floor effects into `f`, the standing and rolling solids into depth-sorted layers from `layer`. */
export function drawWater(
  f: Graphics,
  P: Project,
  world: WaterWorld,
  t: number,
  layer: WaterLayer,
  at: (id: string) => Point | null,
  wards: readonly Point[],
): void {
  const live = new Set<string>();
  for (const r of world.rides) {
    live.add(r.casterId);
    drawRide(f, P, layer, r, at(r.casterId), t);
  }
  for (const id of [...wakes.keys()]) if (!live.has(id)) wakes.delete(id);
  for (const w of wards) drawWard(f, P, layer, w, t);
  for (const w of world.wets) drawWet(f, w, t);
  for (const p of world.pillars) drawPillar(f, P, layer, p, t);
  for (const w of world.tides) drawTide(f, P, layer, w, t);
  for (let i = jets.length - 1; i >= 0; i--) if (drawJet(P, layer, jets[i]!, t)) jets.splice(i, 1);
  for (let i = splashes.length - 1; i >= 0; i--) if (drawSplash(P, layer, splashes[i]!, t, f)) splashes.splice(i, 1);
}
