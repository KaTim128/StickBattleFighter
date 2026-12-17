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
  // The wall is drawn in two depth-sorted halves so he stands inside it: the half of the ring behind him goes on a layer behind him, the half in front of
  // him on a layer in front, so the water passes in front of his body and behind it as it spins (owner, 16/12/2026).
  const centreY = P(at.x, at.y, 0).y;
  const isFront = (ang: number): boolean => P(at.x + Math.cos(ang) * R, at.y + Math.sin(ang) * R, 0).y >= centreY;
  let spread = 0;
  for (let k = 0; k < 16; k++) {
    const ang = (k / 16) * Math.PI * 2;
    spread = Math.max(spread, Math.abs(P(at.x + Math.cos(ang) * R, at.y + Math.sin(ang) * R, 0).y - centreY));
  }
  const behind = layer(at, -spread * 0.9);
  const inFront = layer(at, spread * 0.9);
  for (const front of [false, true]) {
    const g = front ? inFront : behind;
    const fade = front ? 1 : 0.7;
    // The translucent cylinder of water.
    for (let s = 0; s < 36; s++) {
      const a0 = (s / 36) * Math.PI * 2;
      const a1 = ((s + 1) / 36) * Math.PI * 2;
      if (isFront((a0 + a1) / 2) !== front) continue;
      const q = [
        P(at.x + Math.cos(a0) * R, at.y + Math.sin(a0) * R, 0.05),
        P(at.x + Math.cos(a1) * R, at.y + Math.sin(a1) * R, 0.05),
        P(at.x + Math.cos(a1) * R, at.y + Math.sin(a1) * R, 1.9),
        P(at.x + Math.cos(a0) * R, at.y + Math.sin(a0) * R, 1.9),
      ];
      g.poly(q.flatMap((p) => [p.x, p.y])).fill({ color: BODY, alpha: 0.16 * fade });
    }
    // Six broad spiralling bands: each climbs as it turns, a filled strip of water with a foam crest.
    for (let h = 0; h < 6; h++) {
      const z = 0.2 + h * 0.3;
      const spin = t * (3.2 - h * 0.35) * (h % 2 === 0 ? 1 : -1) + h * 1.1;
      for (let a = 0; a < 2; a++) {
        const a0 = spin + a * Math.PI;
        const lower: Point[] = [];
        const upper: Point[] = [];
        for (let s = 0; s <= 14; s++) {
          const ang = a0 + (s / 14) * 2.2;
          if (isFront(ang) !== front) continue;
          const wob = Math.sin(ang * 2 + t * 4 + h) * 0.07;
          const rr = R + Math.sin(ang * 3 + t * 3) * 0.06;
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
    // Droplets flung off the rim.
    for (let k = 0; k < 14; k++) {
      const ang = t * 2.6 + k * 0.45;
      if (isFront(ang) !== front) continue;
      const rise = (t * 1.4 + k * 0.37) % 1;
      const d = P(
        at.x + Math.cos(ang) * (R + rise * 0.35),
        at.y + Math.sin(ang) * (R + rise * 0.35),
        0.3 + ((k * 0.13) % 1.5) + rise * 0.3,
      );
      g.circle(d.x, d.y, 0.05).fill({ color: FOAM, alpha: 0.8 * (1 - rise) });
    }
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

const PILLAR_RISE_S = 0.3;
/** How high the eruption shoots: about two and a half times the old straight column, so it towers over the fighters. */
const PILLAR_H_M = 6.5;
const STREAMS = 8;
const DROPS = 18;

const smooth = (k: number): number => {
  const c = clamp01(k);
  return c * c * (3 - 2 * c);
};

/**
 * One eruption of Rising Currents (owner, 16/12/2026): a burst of water breaking out of the ground, not a cylinder. It has a wide splashing base, narrows
 * to a neck and billows out into a ragged crown, with arcs of water thrown out and falling back, droplets, foam and turbulence. The streams are
 * split into a layer behind the column and one in front of it by which side of the base they fall on, so a fighter walking round it passes in front of
 * the far streams and behind the near ones. Presentation only: the hit circle, lift and damage live in the water world.
 */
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
  const fall = left < 0.45 ? clamp01(left / 0.45) : 1;
  const h = Math.max(0.05, PILLAR_H_M * rise * fall * (1 + 0.05 * Math.sin(t * 7 + p.x)));
  const seed = p.x * 1.7 + p.y * 2.3;
  const alpha = 0.55 + 0.35 * fall;
  const gy = P(p.x, p.y, 0).y;
  const reach = P(p.x, p.y + 3, 0).y - gy;
  const behind = layer({ x: p.x, y: p.y }, -reach);
  const core = layer({ x: p.x, y: p.y });
  const front = layer({ x: p.x, y: p.y }, reach);
  const burst = clamp01(since / 0.5);

  // The floor: a churning pool and rings of foam thrown out from the base, with a dark wet patch under it.
  f.ellipse(p.x, p.y, r * 2.1, r * 1.3).fill({ color: DEEP, alpha: 0.4 * fall });
  f.ellipse(p.x, p.y, r * 1.7, r * 1.05).fill({ color: BODY, alpha: 0.35 * fall });
  for (let i = 0; i < 3; i++) {
    const u = (burst * 0.7 + t * 0.9 + i / 3) % 1;
    f.ellipse(p.x, p.y, r * (1.2 + u * 1.7), r * (1.2 + u * 1.7) * 0.62).stroke({
      width: 0.06,
      color: FOAM,
      alpha: 0.75 * (1 - u) * fall,
    });
  }

  // The column: wide at the foot, pinched at the neck, billowing out toward a ragged crown, wobbling as it churns.
  const N = 18;
  const edge = (j: number, sign: number): Point => {
    const u = j / N;
    const neck = smooth(u / 0.35);
    const flare = clamp01((u - 0.35) / 0.65) ** 1.7;
    let w = r * (1.9 - 1.45 * neck + 1.5 * flare);
    w *= 1 + 0.2 * Math.sin(t * 9 + u * 9 + seed + sign * 1.7) + 0.06 * Math.sin(t * 17 + u * 23 - sign * seed);
    const lean = Math.sin(t * 3 + seed + u * 3) * 0.55 * u * r + Math.sin(t * 5.3 + u * 4) * 0.12 * r * u;
    return P(p.x + lean + sign * w, p.y, h * u);
  };
  const pts: number[] = [];
  for (let j = 0; j <= N; j++) {
    const e = edge(j, -1);
    pts.push(e.x, e.y);
  }
  for (let j = N; j >= 0; j--) {
    const e = edge(j, 1);
    pts.push(e.x, e.y);
  }
  core.poly(pts).fill({ color: BODY, alpha });
  // The darker far side and the lit near side, then ribbons of water streaming up the column.
  const shade: number[] = [];
  for (let j = 0; j <= N; j++) {
    const e = edge(j, 1);
    const m = P(p.x, p.y, (h * j) / N);
    shade.push((e.x + m.x) / 2 + (e.x - m.x) * 0.15, e.y);
  }
  for (let j = N; j >= 0; j--) {
    const e = edge(j, 1);
    shade.push(e.x, e.y);
  }
  core.poly(shade).fill({ color: DEEP, alpha: 0.4 * fall });
  for (let k = 0; k < 4; k++) {
    const frac = -0.65 + k * 0.42;
    for (let j = 0; j < N; j++) {
      if (((j / N) * 7 - t * 4.5 + k * 0.7) % 1 > 0.55) continue;
      const ma = P(p.x, p.y, (h * j) / N);
      const mb = P(p.x, p.y, (h * (j + 1)) / N);
      const wa = Math.abs(edge(j, 1).x - ma.x);
      const wb = Math.abs(edge(j + 1, 1).x - mb.x);
      core
        .moveTo(ma.x + frac * wa, ma.y)
        .lineTo(mb.x + frac * wb, mb.y)
        .stroke({ width: 0.07, color: k % 2 ? LIGHT : FOAM, alpha: 0.65 * fall });
    }
  }
  core.poly(pts).stroke({ width: 0.04, color: OUT, alpha: 0.45 * fall });

  // The crown: a boiling cap of foam lobes and spray at the top.
  const topC = P(p.x + Math.sin(t * 3 + seed) * 0.3 * r, p.y, h);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + t * 1.3;
    const lobe = r * (0.55 + 0.3 * Math.sin(t * 8 + i * 2.1 + seed));
    const cx = topC.x + Math.cos(a) * r * 1.15;
    const cy = topC.y + Math.sin(a) * r * 0.45 - Math.abs(Math.sin(t * 6 + i)) * 0.25;
    core.circle(cx, cy, lobe * 0.55).fill({ color: i % 2 ? FOAM : LIGHT, alpha: 0.9 * fall });
  }
  core.ellipse(topC.x, topC.y, r * 1.2, r * 0.55).fill({ color: FOAM, alpha: 0.75 * fall });

  // Curved streams thrown out of the column and falling back, each a tapering ribbon with a bead of foam at its head. They stay on the side of the base
  // they land on.
  for (let i = 0; i < STREAMS; i++) {
    const ang = (i / STREAMS) * Math.PI * 2 + seed + Math.sin(i * 3.1) * 0.35;
    const out = r * (1.6 + 1.1 * ((i * 0.618) % 1));
    const peak = h * (0.55 + 0.4 * ((i * 0.37) % 1));
    const head = ((t * 0.85 + i * 0.37 + seed * 0.13) % 1) * rise;
    const g = Math.sin(ang) >= 0 ? front : behind;
    const at = (s: number): Point =>
      P(
        p.x + Math.cos(ang) * (r * 0.3 + out * s),
        p.y + Math.sin(ang) * (r * 0.3 + out * s) * 0.9,
        peak * (1 - (2 * s - 1) ** 2) * fall,
      );
    const tail = 0.5;
    const steps = 9;
    let prev = at(Math.max(0, head - tail));
    for (let k = 1; k <= steps; k++) {
      const s = Math.max(0, head - tail) + ((head - Math.max(0, head - tail)) * k) / steps;
      const cur = at(s);
      const taper = k / steps;
      g.moveTo(prev.x, prev.y)
        .lineTo(cur.x, cur.y)
        .stroke({ width: 0.34 * taper + 0.04, color: BODY, alpha: (0.5 + 0.4 * taper) * fall });
      g.moveTo(prev.x, prev.y)
        .lineTo(cur.x, cur.y)
        .stroke({ width: 0.14 * taper, color: LIGHT, alpha: 0.85 * fall });
      prev = cur;
    }
    g.circle(prev.x, prev.y, 0.13).fill({ color: FOAM, alpha: 0.95 * fall });
    // Where it comes down it splashes on the floor.
    if (head > 0.92) {
      const land = at(1);
      f.ellipse(land.x, land.y, 0.35, 0.2).stroke({ width: 0.05, color: FOAM, alpha: 0.7 * fall });
    }
  }

  // Droplets flung in all directions and falling under gravity, in the layer of the side they fall on.
  for (let i = 0; i < DROPS; i++) {
    const u = (t * 1.1 + i * 0.173 + seed * 0.07) % 1;
    const ang = i * 2.399 + seed;
    const dist = r * (0.6 + 2.2 * ((i * 0.41) % 1)) * u;
    const z = h * (0.2 + 0.7 * ((i * 0.29) % 1)) * 4 * u * (1 - u) * rise * fall;
    const q = P(p.x + Math.cos(ang) * dist, p.y + Math.sin(ang) * dist * 0.9, z);
    (Math.sin(ang) >= 0 ? front : behind)
      .circle(q.x, q.y, 0.05 + 0.05 * ((i * 0.53) % 1))
      .fill({ color: FOAM, alpha: 0.9 * (1 - u * 0.5) * fall });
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
  // The wave itself (owner, 16/12/2026: a powerful ocean tide with a raised, curved back, a curling lip and flowing water). A real wave's cross-section runs
  // along its travel: a long swelling back that climbs in a curve to a crest, which throws a lip forward and curls it down over a hollow face. That
  // section is swept across the width (bowed forward in the middle, lower at both ends) and drawn as a lit mesh, far slices first, so it has visible height.
  const mid = at(front, 0);
  const g = layer({ x: mid.x, y: mid.y });
  const H = 3.4 * (0.95 + 0.05 * Math.sin(t * 6));
  const depth = Math.max(2.5, front - back);
  const lipR = 0.95;
  const slices = 34;
  const profile = (u: number): { a: number; z: number; kind: number }[] => {
    const hf = (0.5 + 0.5 * Math.sin(((u + 1) / 2) * Math.PI) ** 0.55) * (0.96 + 0.05 * Math.sin(t * 5 + u * 3));
    const h = H * hf;
    const R = lipR * hf;
    const pts: { a: number; z: number; kind: number }[] = [];
    for (let k = 0; k <= 9; k++) {
      const q = k / 9;
      // The back: long and rising in a curve, with slow swells running up it.
      pts.push({
        a: -depth + q * (depth - 0.3),
        z: h * q ** 1.8 + 0.1 * h * Math.sin(t * 5 + q * 9 + u * 4) * q * (1 - q) * 4,
        kind: 0,
      });
    }
    for (let k = 1; k <= 8; k++) {
      // The lip: over the top, forward and curling down and under.
      const th = (k / 8) * 2.95;
      pts.push({ a: -0.3 + R * 1.15 * Math.sin(th), z: h - R + R * Math.cos(th), kind: 1 });
    }
    const tip = pts[pts.length - 1]!;
    pts.push({ a: tip.a + 0.25, z: tip.z * 0.45, kind: 2 });
    pts.push({ a: 0.4, z: 0, kind: 2 });
    return pts;
  };
  const cols = [] as { pts: Point[]; ground: number[]; kinds: number[]; zs: number[] }[];
  for (let i = 0; i <= slices; i++) {
    const u = (i / slices) * 2 - 1;
    const bow = 1.4 * (1 - u * u); // the middle runs ahead of the ends: a crescent
    const prof = profile(u);
    const pts: Point[] = [];
    const ground: number[] = [];
    for (const pr of prof) {
      const q = at(front - 1.4 + bow + pr.a, u * half);
      pts.push(P(q.x, q.y, pr.z));
      ground.push(P(q.x, q.y, 0).y);
    }
    cols.push({ pts, ground, kinds: prof.map((x) => x.kind), zs: prof.map((x) => x.z) });
  }
  const mix = (c0: number, c1: number, k: number): number => {
    const r = Math.round(((c0 >> 16) & 255) * (1 - k) + ((c1 >> 16) & 255) * k);
    const gr = Math.round(((c0 >> 8) & 255) * (1 - k) + ((c1 >> 8) & 255) * k);
    const bl = Math.round((c0 & 255) * (1 - k) + (c1 & 255) * k);
    return (r << 16) | (gr << 8) | bl;
  };
  const quads: { depth: number; poly: number[]; colour: number }[] = [];
  for (let i = 0; i < slices; i++) {
    const c0 = cols[i]!;
    const c1 = cols[i + 1]!;
    for (let j = 0; j < c0.pts.length - 1; j++) {
      const hz = Math.min(1, Math.max(0, (c0.zs[j]! + c0.zs[j + 1]!) / (2 * H)));
      const kind = c0.kinds[j + 1]!;
      let colour: number;
      if (kind === 0) {
        colour = mix(DEEP, BODY, 0.15 + 0.7 * hz);
        // Soft bands of lighter water streaming up the back: one smooth wave along its length, leaning a little across it, so the surface reads as water and not as tiles.
        colour = mix(colour, LIGHT, 0.2 * (0.5 + 0.5 * Math.sin(j * 0.75 - t * 3.2 + i * 0.12)));
      } else if (kind === 1) {
        // The lip: clear blue water at the top that whitens toward its curling tip.
        colour = mix(BODY, FOAM, Math.min(1, (j - 9) / 8) ** 1.5 * 0.85 + 0.1);
      } else colour = mix(DEEP, BODY, 0.3 + 0.1 * Math.sin(t * 4 + i * 0.15)); // the hollow face under the lip, in shade
      quads.push({
        depth: (c0.ground[j]! + c0.ground[j + 1]! + c1.ground[j]! + c1.ground[j + 1]!) / 4 + (kind === 1 ? 0.4 : 0),
        poly: [
          c0.pts[j]!.x,
          c0.pts[j]!.y,
          c0.pts[j + 1]!.x,
          c0.pts[j + 1]!.y,
          c1.pts[j + 1]!.x,
          c1.pts[j + 1]!.y,
          c1.pts[j]!.x,
          c1.pts[j]!.y,
        ],
        colour,
      });
    }
  }
  quads.sort((x, y) => x.depth - y.depth); // far first
  for (const q of quads) {
    g.poly(q.poly).fill({ color: q.colour, alpha: 0.93 });
    g.poly(q.poly).stroke({ width: 0.012, color: q.colour, alpha: 0.9 }); // closes the hairline gaps between neighbours
  }
  // Foam: along the crest, along the lip's edge, in streaks down the back and as teeth at the toe.
  for (const [jj, width, alpha] of [
    [9, 0.18, 0.95],
    [17, 0.14, 0.9],
  ] as const) {
    g.moveTo(cols[0]!.pts[jj]!.x, cols[0]!.pts[jj]!.y);
    for (const c of cols.slice(1)) g.lineTo(c.pts[jj]!.x, c.pts[jj]!.y);
    g.stroke({ width, color: FOAM, alpha });
  }
  for (let k = 1; k <= 3; k++) {
    const jj = 2 + k * 2;
    g.moveTo(cols[0]!.pts[jj]!.x, cols[0]!.pts[jj]!.y);
    for (const c of cols.slice(1)) g.lineTo(c.pts[jj]!.x, c.pts[jj]!.y + Math.sin(t * 6 + k) * 0.03);
    g.stroke({ width: 0.06, color: FOAM, alpha: 0.45 });
  }
  // The dark underside of the curl, and streaks of water pouring down the hollow face.
  g.moveTo(cols[0]!.pts[17]!.x, cols[0]!.pts[17]!.y);
  for (const c of cols.slice(1)) g.lineTo(c.pts[17]!.x, c.pts[17]!.y);
  g.stroke({ width: 0.07, color: OUT, alpha: 0.7 });
  for (let i = 1; i < slices; i += 3) {
    const c = cols[i]!;
    const drip = (t * 1.3 + i * 0.37) % 1;
    const top = c.pts[17]!;
    const bottom = c.pts[19]!;
    g.moveTo(top.x, top.y + (bottom.y - top.y) * drip * 0.5);
    g.lineTo(top.x + (bottom.x - top.x) * 0.2, top.y + (bottom.y - top.y) * (0.4 + drip * 0.6));
    g.stroke({ width: 0.05, color: FOAM, alpha: 0.55 * (1 - drip * 0.5) });
  }
  const toe = cols.map((c) => c.pts[c.pts.length - 1]!);
  g.moveTo(toe[0]!.x, toe[0]!.y);
  for (const q of toe.slice(1)) g.lineTo(q.x, q.y);
  g.stroke({ width: 0.12, color: FOAM, alpha: 0.85 });
  // Spray thrown forward and up off the lip, and drifting mist behind the crest.
  for (let i = 0; i < 26; i++) {
    const u = ((i * 0.37 + t * 0.7) % 1) * 2 - 1;
    const rise = (t * 1.6 + i * 0.29) % 1;
    const hf = 0.5 + 0.5 * Math.sin(((u + 1) / 2) * Math.PI) ** 0.55;
    const q = at(front - 1.4 + 1.4 * (1 - u * u) + 0.9 + rise * 1.6, u * half);
    const pt = P(q.x, q.y, H * hf * (0.85 - 0.5 * rise * rise) + 0.2 + Math.sin(i) * 0.2);
    g.circle(pt.x, pt.y, 0.07 * (1 - rise * 0.5)).fill({ color: FOAM, alpha: 0.9 * (1 - rise) });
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
