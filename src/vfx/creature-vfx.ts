import type { Graphics } from 'pixi.js';
import { type AbilityFx, type Cloud, type Projectile, rootFront, type Telegraph } from '../abilities/ability-world';
import { ISO_T, iso } from '../rendering/projection';

/**
 * Creature and plant effects for Vesper (bats) and Rawa (kelp, bog, spores, roots), owner request 02/12/2026: every one of their
 * abilities has its own moving picture instead of a recoloured glow. All of it is cosmetic: it reads gameplay state (a projectile's
 * position, a beam's ends, a cloud's disc) and never feeds anything back, so hit detection and timing are untouched. The flight
 * wobble of a bat is drawn as an offset from the real projectile position.
 */
type Pal = { readonly deep: number; readonly hot: number; readonly bright: number; readonly core: number };

const BAT_PAL: Pal = { deep: 0x1a0610, hot: 0x8a1426, bright: 0xd1263a, core: 0xffa9b2 };
const SWAMP_PAL: Pal = { deep: 0x1e2022, hot: 0x5a5e62, bright: 0x9aa0a6, core: 0xe2e5e8 };
const TOXIC_PAL: Pal = { deep: 0x1a1c1e, hot: 0x6e7378, bright: 0xb4b9be, core: 0xeceef0 };
const TAU = Math.PI * 2;
const clamp01 = (k: number): number => Math.max(0, Math.min(1, k));

/** The screen angle of a world direction (the view maps (x, y) to (x - y, (x + y) / 2)). */
export const screenAngle = (dx: number, dy: number): number => Math.atan2((dx + dy) * ISO_T, dx - dy);

/**
 * One bat seen from above and in front, flapping: the wings sweep up and down (foreshortened span plus lifted tips), with a
 * scalloped trailing edge, a small body, pricked ears and a red eye. `ang` is the way it flies on screen, `phase` the wing beat.
 */
export function drawBat(
  g: Graphics,
  x: number,
  y: number,
  size: number,
  ang: number,
  phase: number,
  pal: Pal,
  alpha = 1,
): void {
  const ux = Math.cos(ang);
  const uy = Math.sin(ang);
  const flap = Math.sin(phase);
  const span = 0.55 + 0.45 * Math.abs(flap);
  const at = (u: number, v: number, side: number): number[] => {
    const lift = flap * 0.5 * Math.abs(v);
    return [x + size * (u * ux - v * side * uy), y + size * (u * uy + v * side * ux - lift)];
  };
  for (const side of [-1, 1]) {
    const pts = [
      at(0.12, 0.05, side),
      at(0.02, 0.5 * span, side),
      at(-0.3, 1.0 * span, side),
      at(-0.4, 0.62 * span, side),
      at(-0.5, 0.42 * span, side),
      at(-0.42, 0.2 * span, side),
      at(-0.2, 0.05, side),
    ].flat();
    g.poly(pts).fill({ color: pal.deep, alpha: 0.95 * alpha });
    g.poly(pts).stroke({ width: size * 0.05, color: pal.hot, alpha: 0.65 * alpha, join: 'round' });
  }
  const tail = at(-0.28, 0, 1);
  const nose = at(0.3, 0, 1);
  g.moveTo(tail[0]!, tail[1]!)
    .lineTo(nose[0]!, nose[1]!)
    .stroke({ width: size * 0.26, color: pal.deep, alpha: alpha, cap: 'round' });
  g.circle(nose[0]!, nose[1]!, size * 0.15).fill({ color: pal.deep, alpha });
  for (const side of [-1, 1]) {
    const e = at(0.36, 0.1, side);
    const tip = at(0.44, 0.17, side);
    g.moveTo(e[0]!, e[1]!)
      .lineTo(tip[0]!, tip[1]!)
      .stroke({ width: size * 0.07, color: pal.deep, alpha, cap: 'round' });
  }
  const eye = at(0.36, 0, 1);
  g.circle(eye[0]!, eye[1]!, size * 0.045).fill({ color: pal.bright, alpha });
}

/** A strand: connected segments that thin from `w0` to `w1`. */
function strand(
  g: Graphics,
  pts: readonly { x: number; y: number }[],
  w0: number,
  w1: number,
  colour: number,
  alpha: number,
): void {
  for (let i = 1; i < pts.length; i++) {
    const k = i / (pts.length - 1);
    g.moveTo(pts[i - 1]!.x, pts[i - 1]!.y)
      .lineTo(pts[i]!.x, pts[i]!.y)
      .stroke({ width: w0 + (w1 - w0) * k, color: colour, alpha, cap: 'round' });
  }
}

/** A leaf: a pointed oval along `ang`. */
function leaf(g: Graphics, x: number, y: number, len: number, ang: number, colour: number, alpha: number): void {
  const ux = Math.cos(ang);
  const uy = Math.sin(ang);
  const w = len * 0.32;
  g.poly([
    x,
    y,
    x + ux * len * 0.5 - uy * w,
    y + uy * len * 0.5 + ux * w,
    x + ux * len,
    y + uy * len,
    x + ux * len * 0.5 + uy * w,
    y + uy * len * 0.5 - ux * w,
  ]).fill({
    color: colour,
    alpha,
  });
}

/** A flapping, weaving bat for each bolt of Nightwing Volley: it zig-zags across the real flight line and leaves a few fading bats. */
export function drawBatBolt(g: Graphics, p: Projectile, pal: Pal, bz: number, t: number): void {
  const seed = (((Math.sin(p.dir.x * 12.9898 + p.dir.y * 78.233) * 43758.5453) % 1) + 1) % 1;
  const ph = seed * TAU;
  const px = -p.dir.y;
  const py = p.dir.x;
  const weave = (along: number): number =>
    Math.sin(t * 8 + ph - along * 5) * 0.28 + Math.sin(t * 13 + ph * 2 - along * 7) * 0.09;
  p.trail.forEach((q, i) => {
    const k = (i + 1) / (p.trail.length + 1);
    const w = weave(1 - k);
    const c = iso(q.x + px * w, q.y + py * w, bz);
    g.circle(c.x, c.y, 0.03 * k).fill({ color: pal.hot, alpha: 0.45 * k });
    if (i % 3 === 1) drawBat(g, c.x, c.y, 0.3 * k, screenAngle(p.dir.x, p.dir.y), t * 22 + i, pal, 0.4 * k);
  });
  const w = weave(0);
  const w2 = weave(-0.04);
  const c = iso(p.x + px * w, p.y + py * w, bz + Math.sin(t * 11 + ph) * 0.1);
  const n = iso(p.x + p.dir.x * 0.05 + px * w2, p.y + p.dir.y * 0.05 + py * w2, bz);
  const ang = Math.atan2(n.y - c.y, n.x - c.x);
  g.circle(c.x, c.y, 0.2).fill({ color: pal.hot, alpha: 0.12 });
  drawBat(g, c.x, c.y, 0.45, ang, t * 24 + ph, pal);
}

/**
 * Bat Tempest's swarm (Addendum 3.1.6): a great cloud of bats filling exactly the projectile's hit circle, with that circle shown on the floor under it,
 * so what is drawn is what hurts. The bats orbit inside the circle and never leave it.
 */
export function drawBatSwarm(
  f: Graphics,
  g: Graphics,
  p: Projectile,
  pal: Pal,
  bz: number,
  t: number,
  radiusM: number,
): void {
  const seed = (((Math.sin(p.dir.x * 12.9898 + p.dir.y * 78.233) * 43758.5453) % 1) + 1) % 1;
  const ground = iso(p.x, p.y, 0);
  f.ellipse(ground.x, ground.y, radiusM, radiusM * ISO_T * 2)
    .fill({ color: pal.deep, alpha: 0.22 })
    .stroke({ width: 0.04, color: pal.bright, alpha: 0.55 });
  const count = 22;
  for (let i = 0; i < count; i++) {
    const phase = seed * TAU + (i / count) * TAU * 3.7;
    const r = radiusM * (0.15 + 0.8 * ((i * 0.618) % 1)) * (0.92 + 0.08 * Math.sin(t * 5 + i));
    const a = phase + t * (1.6 + (i % 4) * 0.35);
    const c = iso(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, bz + 0.25 * Math.sin(t * 7 + i));
    drawBat(g, c.x, c.y, 0.34, screenAngle(p.dir.x, p.dir.y), t * 22 + i * 1.3, pal, 0.9);
  }
  const core = iso(p.x, p.y, bz);
  g.circle(core.x, core.y, radiusM * 0.3).fill({ color: pal.hot, alpha: 0.14 });
}

/** Bisa Bertakung's glob: a drifting cluster of glowing spores that swirl round a soft toxic core and shed flecks that sink. */
export function drawSporeBolt(g: Graphics, p: Projectile, pal: Pal, bz: number, t: number): void {
  const c = iso(p.x, p.y, bz);
  g.circle(c.x, c.y, 0.3).fill({ color: pal.deep, alpha: 0.2 });
  g.circle(c.x, c.y, 0.14 + Math.sin(t * 10) * 0.02).fill({ color: pal.hot, alpha: 0.6 });
  for (let i = 0; i < 7; i++) {
    const a = t * (2.2 + (i % 3) * 0.7) + (i / 7) * TAU;
    const r = 0.18 + 0.1 * Math.sin(t * 3 + i);
    const sx = c.x + Math.cos(a) * r;
    const sy = c.y + Math.sin(a) * r * 0.7 - 0.05 * Math.sin(t * 5 + i);
    g.circle(sx, sy, 0.05 + (i % 2) * 0.02).fill({ color: i % 2 ? pal.core : pal.bright, alpha: 0.85 });
    g.circle(sx, sy, 0.1).fill({ color: pal.bright, alpha: 0.18 });
  }
  p.trail.forEach((q, i) => {
    const k = (i + 1) / (p.trail.length + 1);
    const d = iso(q.x + Math.sin(t * 4 + i * 2) * 0.12, q.y + Math.cos(t * 3 + i) * 0.12, bz - (1 - k) * 0.25);
    g.circle(d.x, d.y, 0.045 * k).fill({ color: pal.bright, alpha: 0.5 * k });
  });
}

/** Bisa Bertakung's pool: slow lobes of toxic liquid turning on the floor, a swirling arm, and bubbles that rise and pop. */
export function drawToxicPool(f: Graphics, g: Graphics, c: Cloud, pal: Pal, t: number): void {
  const life = Math.min(1, (1 - c.ageS / c.lifeS) * 3);
  const rad = c.radiusM * Math.min(1, c.ageS / 0.6);
  f.circle(c.x, c.y, rad).fill({ color: pal.deep, alpha: 0.2 * life });
  f.circle(c.x, c.y, rad).stroke({ width: 0.05, color: pal.hot, alpha: 0.4 * life });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + t * 0.45 * (i % 2 ? 1 : -1);
    const r = rad * (0.4 + 0.15 * Math.sin(t * 0.8 + i));
    f.circle(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r, rad * (0.36 + 0.05 * Math.sin(t + i * 2))).fill({
      color: i % 2 ? pal.hot : pal.deep,
      alpha: 0.15 * life,
    });
  }
  for (let arm = 0; arm < 2; arm++) {
    const pts: { x: number; y: number }[] = [];
    for (let i = 0; i < 16; i++) {
      const u = i / 15;
      const a = arm * Math.PI + t * 0.9 + u * 3.4;
      pts.push({ x: c.x + Math.cos(a) * rad * (0.15 + 0.8 * u), y: c.y + Math.sin(a) * rad * (0.15 + 0.8 * u) });
    }
    for (let i = 1; i < pts.length; i++)
      f.moveTo(pts[i - 1]!.x, pts[i - 1]!.y)
        .lineTo(pts[i]!.x, pts[i]!.y)
        .stroke({ width: 0.14 * (1 - i / 18), color: pal.bright, alpha: 0.22 * life, cap: 'round' });
  }
  for (let i = 0; i < 9; i++) {
    const cyc = (t * 0.45 + i * 0.37) % 1;
    const a = i * 2.4;
    const r = rad * (0.15 + ((i * 0.29) % 0.75));
    const p = iso(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r, cyc * 0.9);
    const pop = cyc > 0.92 ? 1 + (cyc - 0.92) * 20 : 1;
    g.circle(p.x, p.y, 0.05 * pop).stroke({ width: 0.012, color: pal.core, alpha: (cyc > 0.92 ? 0.3 : 0.7) * life });
    g.circle(p.x - 0.015, p.y - 0.015, 0.012).fill({ color: 0xffffff, alpha: 0.6 * life });
  }
}

/**
 * Raja Paya's warning: dark green mist hanging over the area while poisonous roots grow out of the middle across the floor, reaching further as the
 * blast nears, with spores drifting up from them. The roots hold the legs of whoever is inside (the game rule is in the nova, this is the picture).
 */
export function drawRootsWarning(f: Graphics, g: Graphics, tg: Telegraph, pal: Pal, t: number): void {
  const k = clamp01(tg.ageS / tg.durationS);
  const R = tg.radiusM;
  // The drawn front is the same r(t) the game grips with, so a root never shows where nothing is held.
  const front = rootFront(tg);
  f.circle(tg.x, tg.y, R).stroke({ width: 0.03, color: pal.hot, alpha: 0.3 }); // the limit
  f.circle(tg.x, tg.y, front).fill({ color: pal.deep, alpha: 0.16 + 0.14 * k });
  f.circle(tg.x, tg.y, front).stroke({ width: 0.08, color: pal.bright, alpha: 0.5 + 0.3 * Math.sin(t * 14) });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + t * 0.25;
    f.circle(tg.x + Math.cos(a) * front * 0.5, tg.y + Math.sin(a) * front * 0.5, front * 0.4).fill({
      color: pal.hot,
      alpha: 0.07 + 0.05 * Math.sin(t * 1.2 + i),
    });
  }
  const roots = 11;
  for (let r = 0; r < roots; r++) {
    const base = (r / roots) * TAU + (r % 2) * 0.2;
    const reach = front * (0.78 + 0.22 * ((r * 0.37) % 1));
    const pts: { x: number; y: number }[] = [];
    for (let i = 0; i <= 14; i++) {
      const u = (i / 14) * reach;
      const wob = Math.sin(u * 2.4 + r * 1.7 + t * 2) * 0.35 * (u / R + 0.1);
      pts.push({ x: tg.x + Math.cos(base + wob) * u, y: tg.y + Math.sin(base + wob) * u });
    }
    for (let i = 1; i < pts.length; i++) {
      const w = 0.2 * (1 - i / 16);
      f.moveTo(pts[i - 1]!.x, pts[i - 1]!.y)
        .lineTo(pts[i]!.x, pts[i]!.y)
        .stroke({ width: w, color: pal.deep, alpha: 0.95, cap: 'round' });
      f.moveTo(pts[i - 1]!.x, pts[i - 1]!.y)
        .lineTo(pts[i]!.x, pts[i]!.y)
        .stroke({ width: w * 0.3, color: pal.bright, alpha: 0.75, cap: 'round' });
    }
    const tip = pts[pts.length - 1]!;
    // The root's tip rears up out of the ground and sheds a spore or two.
    const up = iso(tip.x, tip.y, 0.25 + 0.2 * Math.sin(t * 6 + r));
    g.circle(up.x, up.y, 0.06).fill({ color: pal.core, alpha: 0.9 * clamp01(k * 3) });
    const sp = iso(
      tip.x + Math.sin(t + r) * 0.2,
      tip.y + Math.cos(t + r) * 0.2,
      0.4 + ((t * 0.5 + r * 0.31) % 1) * 1.0,
    );
    g.circle(sp.x, sp.y, 0.035).fill({ color: pal.bright, alpha: 0.7 });
  }
}

/** Nocturne Cage: three tiers of bats circling the vortex, tighter and faster toward the middle; on collapse they burst outward. */
export function drawBatVortex(
  f: Graphics,
  g: Graphics,
  x: number,
  y: number,
  radiusM: number,
  collapseR: number,
  open: number,
  closing: number,
  collapseK: number | null,
  pal: Pal,
  t: number,
): void {
  if (collapseK !== null) {
    const r = collapseR * (1 - (1 - collapseK) * (1 - collapseK));
    const fade = 1 - collapseK;
    f.circle(x, y, r).fill({ color: pal.deep, alpha: 0.3 * fade });
    f.circle(x, y, r).stroke({ width: 0.2 * fade + 0.03, color: pal.bright, alpha: 0.85 * fade });
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * TAU + i * 0.3;
      const rr = r * (0.5 + 0.5 * ((i * 0.41) % 1));
      const c = iso(x + Math.cos(a) * rr, y + Math.sin(a) * rr, 0.8 + 0.8 * collapseK);
      drawBat(g, c.x, c.y, 0.3 * (1 - collapseK * 0.4), screenAngle(Math.cos(a), Math.sin(a)), t * 22 + i, pal, fade);
    }
    return;
  }
  const R = radiusM * open;
  f.circle(x, y, R).fill({ color: pal.deep, alpha: 0.22 * open });
  f.circle(x, y, R).stroke({ width: 0.06, color: pal.hot, alpha: 0.5 * open });
  f.circle(x, y, R * 0.4).fill({ color: pal.deep, alpha: 0.4 * open });
  for (let tier = 0; tier < 3; tier++) {
    const count = 6 + tier * 2;
    for (let i = 0; i < count; i++) {
      const speed = 2.6 - tier * 0.6;
      const at = (tt: number): { x: number; y: number } => {
        const a = (i / count) * TAU + (t + tt) * speed * (tier % 2 ? -1 : 1) + tier;
        const r = R * (0.3 + tier * 0.28 + 0.06 * Math.sin(t * 2 + i)) * closing;
        return iso(x + Math.cos(a) * r, y + Math.sin(a) * r, 0.4 + tier * 0.6 + 0.2 * Math.sin(t * 4 + i * 2));
      };
      const c = at(0);
      const nx = at(0.03);
      drawBat(g, c.x, c.y, 0.28, Math.atan2(nx.y - c.y, nx.x - c.x), t * 20 + i * 1.7 + tier, pal, open * 0.95);
    }
  }
}

type MarkKind = 'fang' | 'rake' | 'sabit' | 'stab' | 'chainwrap' | 'sweep' | 'sporebloom' | 'rootburst' | 'ring';

interface Mark {
  kind: MarkKind;
  x: number;
  y: number;
  z: number;
  dx: number;
  dy: number;
  ageS: number;
  lifeS: number;
  size: number;
  seed: number;
  stab: number;
  pal: Pal;
}

interface Flier {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Turning rate of its heading (rad/s): a curving, natural flight path rather than a straight line. */
  curl: number;
  ageS: number;
  lifeS: number;
  size: number;
  phase: number;
  pal: Pal;
  /** A bat that spirals into a point (the body it is turning into) instead of flying free. */
  orbit?: { cx: number; cy: number; ang: number; rad: number; angV: number; radV: number };
}

const MAX_FLIERS = 90;
const MAX_MARKS = 40;

/**
 * Event effects of the two fighters: swarms of bats that peel off, scatter and spiral (a flock), and short marks (fangs, claw rakes,
 * sabit arcs, vine wraps, spore blooms, root bursts). Fed by the ability effect events, drawn every frame.
 */
export class CreatureFx {
  private readonly fliers: Flier[] = [];
  private readonly marks: Mark[] = [];
  private seed = 7;
  private timeS = 0;
  private readonly lastCut = new Map<string, { n: number; atS: number }>();

  /** Which cut of a run of strikes this is (1, 2, 3...): a pause of nearly a second starts a new run. */
  private cutAt(vfx: string): number {
    const prev = this.lastCut.get(vfx);
    const n = prev && this.timeS - prev.atS < 0.9 ? prev.n + 1 : 1;
    this.lastCut.set(vfx, { n, atS: this.timeS });
    return n;
  }

  private rand(): number {
    this.seed = (this.seed * 1664525 + 1013904223) % 4294967296;
    return this.seed / 4294967296;
  }

  private flier(f: Flier): void {
    this.fliers.push(f);
    if (this.fliers.length > MAX_FLIERS) this.fliers.shift();
  }

  private mark(m: Omit<Mark, 'ageS' | 'seed'>): void {
    this.marks.push({ ...m, ageS: 0, seed: this.rand() * TAU });
    if (this.marks.length > MAX_MARKS) this.marks.shift();
  }

  /** A burst of bats from a point: each flies out along its own curving path. */
  private scatter(
    x: number,
    y: number,
    z: number,
    count: number,
    speed: number,
    lifeS: number,
    size: number,
    pal: Pal,
    dirX = 0,
    dirY = 0,
    arc = TAU,
  ): void {
    const base = dirX === 0 && dirY === 0 ? 0 : Math.atan2(dirY, dirX);
    for (let i = 0; i < count; i++) {
      const a = base + (arc >= TAU ? this.rand() * TAU : (this.rand() - 0.5) * arc);
      const s = speed * (0.6 + this.rand() * 0.8);
      this.flier({
        x,
        y,
        z,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        vz: 0.4 + this.rand() * 0.8,
        curl: (this.rand() - 0.5) * 5,
        ageS: 0,
        lifeS: lifeS * (0.7 + this.rand() * 0.5),
        size,
        phase: this.rand() * TAU,
        pal,
      });
    }
  }

  onFx(fx: AbilityFx): void {
    const pal = fx.look?.palette;
    const dx = fx.dirX ?? 0;
    const dy = fx.dirY ?? 0;
    const ang = dx === 0 && dy === 0 ? this.rand() * TAU : Math.atan2(dy, dx);
    switch (fx.vfx) {
      case 'nightwing-volley':
        if (fx.kind === 'release') this.scatter(fx.x, fx.y, fx.z ?? 1, 5, 6, 0.6, 0.25, pal ?? BAT_PAL, -dx, -dy, 1.6);
        else if (fx.kind === 'impact') this.scatter(fx.x, fx.y, 1, 4, 5, 0.55, 0.24, pal ?? BAT_PAL);
        break;
      case 'umbral-flight': {
        if (fx.kind === 'fizzle') break;
        // The transformation: a ring of bats spirals into the body, which becomes a bat.
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * TAU;
          this.flier({
            x: fx.x,
            y: fx.y,
            z: 0.9,
            vx: 0,
            vy: 0,
            vz: 0,
            curl: 0,
            ageS: 0,
            lifeS: 0.55,
            size: 0.3,
            phase: this.rand() * TAU,
            pal: pal ?? BAT_PAL,
            orbit: { cx: fx.x, cy: fx.y, ang: a, rad: 1.9 + this.rand() * 0.5, angV: 7, radV: -3.2 },
          });
        }
        this.mark({
          kind: 'ring',
          x: fx.x,
          y: fx.y,
          z: 0,
          dx: 0,
          dy: 0,
          lifeS: 0.5,
          size: 1.8,
          stab: 0,
          pal: pal ?? BAT_PAL,
        });
        break;
      }
      case 'vampiric-devour':
        if (fx.kind === 'impact') {
          // The bite: two fangs and a burst of blood at the neck, a sharp spray along the pull.
          this.mark({
            kind: 'fang',
            x: fx.x,
            y: fx.y,
            z: 1.4,
            dx: Math.cos(ang),
            dy: Math.sin(ang),
            lifeS: 0.6,
            size: 0.6,
            stab: 0,
            pal: pal ?? BAT_PAL,
          });
          this.mark({
            kind: 'ring',
            x: fx.x,
            y: fx.y,
            z: 1.2,
            dx: 0,
            dy: 0,
            lifeS: 0.35,
            size: 0.9,
            stab: 0,
            pal: pal ?? BAT_PAL,
          });
          this.scatter(fx.x, fx.y, 1.4, 12, 6, 0.6, 0.22, pal ?? BAT_PAL, dx, dy, 3);
        } else if (fx.kind === 'drain') {
          // Blood drawn from the neck, streaming toward the one drinking it (the direction given is victim to biter).
          this.scatter(fx.x, fx.y, 1.4, 5, 3, 0.55, 0.2, pal ?? BAT_PAL, dx, dy, 3.4);
        }
        break;
      case 'bloodfang-rend':
        if (fx.kind === 'impact') {
          const last = (fx.stab ?? 1) >= 4;
          this.mark({
            kind: 'rake',
            x: fx.x,
            y: fx.y,
            z: 1.0,
            dx: Math.cos(ang),
            dy: Math.sin(ang),
            lifeS: last ? 0.45 : 0.3,
            size: last ? 1.4 : 1,
            stab: fx.stab ?? 1,
            pal: pal ?? BAT_PAL,
          });
          if (last) this.scatter(fx.x, fx.y, 1, 6, 6, 0.6, 0.24, pal ?? BAT_PAL, dx, dy, 2.2);
        } else if (fx.kind === 'release') this.scatter(fx.x, fx.y, 0.9, 5, 3, 0.5, 0.22, pal ?? BAT_PAL, -dx, -dy, 1.2);
        break;
      case 'bat-tempest':
        if (fx.kind === 'impact') {
          this.scatter(fx.x, fx.y, 0.8, 18, 8, 0.8, 0.3, pal ?? BAT_PAL);
          this.mark({
            kind: 'ring',
            x: fx.x,
            y: fx.y,
            z: 0,
            dx: 0,
            dy: 0,
            lifeS: 0.5,
            size: fx.radiusM ?? 1.8,
            stab: 0,
            pal: pal ?? BAT_PAL,
          });
        }
        break;
      case 'belati-rantai':
        if (fx.kind === 'impact') {
          if ((fx.radiusM ?? 0) >= 1.3) {
            // The landing: the finishing slash across the target, a ring on the floor and drops of blood-dark spray.
            this.mark({
              kind: 'sabit',
              x: fx.x,
              y: fx.y,
              z: 1.0,
              dx: Math.cos(ang),
              dy: Math.sin(ang),
              lifeS: 0.5,
              size: 1.7,
              stab: 0,
              pal: pal ?? SWAMP_PAL,
            });
            this.mark({
              kind: 'ring',
              x: fx.x,
              y: fx.y,
              z: 0,
              dx: 0,
              dy: 0,
              lifeS: 0.45,
              size: 1.5,
              stab: 0,
              pal: pal ?? SWAMP_PAL,
            });
          } else
            this.mark({
              kind: 'stab',
              x: fx.x,
              y: fx.y,
              z: 0.9,
              dx: Math.cos(ang),
              dy: Math.sin(ang),
              lifeS: 0.35,
              size: 1,
              stab: 0,
              pal: pal ?? SWAMP_PAL,
            });
        }
        break;
      case 'pusaran-sabit':
      case 'langkah-payau':
        if (fx.kind === 'impact') {
          // Each cut of a run of strikes: counted so the strokes alternate and the last one is the biggest.
          const n = this.cutAt(fx.vfx);
          const last = fx.vfx === 'pusaran-sabit' ? (fx.radiusM ?? 0) > 0 && n >= 4 : n >= 3;
          const low = fx.vfx === 'langkah-payau' && last;
          this.mark({
            kind: 'sabit',
            x: fx.x,
            y: fx.y,
            z: low ? 0.25 : 1.0,
            dx: Math.cos(ang),
            dy: Math.sin(ang),
            lifeS: last ? 0.5 : 0.3,
            size: last ? 1.6 : 0.9,
            stab: n,
            pal: pal ?? SWAMP_PAL,
          });
        }
        break;
      case 'jerat-rawa':
        if (fx.kind === 'impact')
          this.mark({
            kind: 'chainwrap',
            x: fx.x,
            y: fx.y,
            z: 0,
            dx: 0,
            dy: 0,
            lifeS: 1.0,
            size: 1,
            stab: 0,
            pal: pal ?? SWAMP_PAL,
          });
        break;
      case 'bisa-bertakung':
        if (fx.kind === 'impact')
          this.mark({
            kind: 'sporebloom',
            x: fx.x,
            y: fx.y,
            z: 0.3,
            dx: 0,
            dy: 0,
            lifeS: 1.2,
            size: 1.3,
            stab: 0,
            pal: pal ?? TOXIC_PAL,
          });
        break;
      case 'raja-paya':
        if (fx.kind === 'impact') {
          // The sweep: a ring of cut right round him, roots jabbing up all over the area and a cloud of spores.
          const R = fx.radiusM ?? 5;
          this.mark({
            kind: 'sweep',
            x: fx.x,
            y: fx.y,
            z: 0,
            dx: 0,
            dy: 0,
            lifeS: 0.55,
            size: R,
            stab: 0,
            pal: pal ?? TOXIC_PAL,
          });
          for (let i = 0; i < 6; i++) {
            const a2 = (i / 6) * TAU + this.rand();
            const d = R * (0.35 + this.rand() * 0.55);
            this.mark({
              kind: 'rootburst',
              x: fx.x + Math.cos(a2) * d,
              y: fx.y + Math.sin(a2) * d,
              z: 0,
              dx: 0,
              dy: 0,
              lifeS: 0.8,
              size: 1,
              stab: 0,
              pal: pal ?? TOXIC_PAL,
            });
          }
          this.mark({
            kind: 'sporebloom',
            x: fx.x,
            y: fx.y,
            z: 0.5,
            dx: 0,
            dy: 0,
            lifeS: 1.4,
            size: 2.4,
            stab: 0,
            pal: pal ?? TOXIC_PAL,
          });
        }
        break;
      default:
        break;
    }
  }

  update(dtS: number): void {
    this.timeS += dtS;
    for (let i = this.fliers.length - 1; i >= 0; i--) {
      const b = this.fliers[i]!;
      b.ageS += dtS;
      if (b.ageS >= b.lifeS) {
        this.fliers.splice(i, 1);
        continue;
      }
      if (b.orbit) {
        const o = b.orbit;
        o.ang += o.angV * dtS;
        o.rad = Math.max(0.08, o.rad + o.radV * dtS);
        b.x = o.cx + Math.cos(o.ang) * o.rad;
        b.y = o.cy + Math.sin(o.ang) * o.rad;
        continue;
      }
      const c = Math.cos(b.curl * dtS);
      const s = Math.sin(b.curl * dtS);
      const vx = b.vx * c - b.vy * s;
      b.vy = b.vx * s + b.vy * c;
      b.vx = vx;
      b.x += b.vx * dtS;
      b.y += b.vy * dtS;
      b.z = Math.max(0.2, b.z + b.vz * dtS);
      b.vz -= 0.6 * dtS;
    }
    for (let i = this.marks.length - 1; i >= 0; i--) {
      const m = this.marks[i]!;
      m.ageS += dtS;
      if (m.ageS >= m.lifeS) this.marks.splice(i, 1);
    }
  }

  draw(f: Graphics, g: Graphics, t: number): void {
    for (const m of this.marks) this.drawMark(f, g, m, t);
    for (const b of this.fliers) {
      const k = b.ageS / b.lifeS;
      const c = iso(b.x, b.y, b.z);
      let heading: number;
      if (b.orbit) {
        const o = b.orbit;
        heading = screenAngle(
          -Math.sin(o.ang) * Math.sign(o.angV) - Math.cos(o.ang) * 0.6,
          Math.cos(o.ang) * Math.sign(o.angV) - Math.sin(o.ang) * 0.6,
        );
      } else heading = screenAngle(b.vx, b.vy);
      drawBat(g, c.x, c.y, b.size, heading, t * 22 + b.phase, b.pal, k > 0.6 ? 1 - (k - 0.6) / 0.4 : 1);
    }
  }

  private drawMark(f: Graphics, g: Graphics, m: Mark, t: number): void {
    const k = m.ageS / m.lifeS;
    const fade = 1 - k;
    const pal = m.pal;
    const c = iso(m.x, m.y, m.z);
    switch (m.kind) {
      case 'ring':
        f.circle(m.x, m.y, m.size * (0.2 + 0.8 * k)).stroke({
          width: 0.12 * fade + 0.02,
          color: pal.bright,
          alpha: 0.8 * fade,
        });
        f.circle(m.x, m.y, m.size * (0.1 + 0.6 * k)).fill({ color: pal.hot, alpha: 0.18 * fade });
        break;
      case 'fang': {
        // Two white fangs snap together over the bitten spot, then a few crimson sparks fly up.
        const close = Math.min(1, k * 4);
        const gap = 0.28 * (1 - close) + 0.03;
        for (const s of [-1, 1]) {
          const x = c.x + s * gap;
          g.poly([x - 0.05, c.y - 0.3 * m.size, x + 0.05, c.y - 0.3 * m.size, x, c.y + 0.02]).fill({
            color: 0xfff4f4,
            alpha: fade,
          });
          g.poly([x - 0.05, c.y - 0.3 * m.size, x + 0.05, c.y - 0.3 * m.size, x, c.y + 0.02]).stroke({
            width: 0.012,
            color: pal.hot,
            alpha: fade,
          });
        }
        for (let i = 0; i < 6; i++) {
          const rise = k * (0.5 + i * 0.08);
          g.circle(c.x + (i - 2.5) * 0.06, c.y - rise, 0.022).fill({ color: pal.bright, alpha: fade * 0.9 });
        }
        break;
      }
      case 'rake': {
        // Three parallel claw cuts across the target, each drawn from one end to the other as the strike lands.
        const a = screenAngle(m.dx, m.dy) + (m.stab % 2 ? 0.7 : -0.7);
        const draw = Math.min(1, k * 5);
        for (let i = -1; i <= 1; i++) {
          const ox = Math.cos(a + Math.PI / 2) * i * 0.13 * m.size;
          const oy = Math.sin(a + Math.PI / 2) * i * 0.13 * m.size;
          const len = 0.55 * m.size;
          const x0 = c.x + ox - Math.cos(a) * len * 0.5;
          const y0 = c.y + oy - Math.sin(a) * len * 0.5;
          g.moveTo(x0, y0)
            .lineTo(x0 + Math.cos(a) * len * draw, y0 + Math.sin(a) * len * draw)
            .stroke({ width: 0.045 * m.size * fade + 0.01, color: pal.bright, alpha: fade, cap: 'round' });
          g.moveTo(x0, y0)
            .lineTo(x0 + Math.cos(a) * len * draw, y0 + Math.sin(a) * len * draw)
            .stroke({ width: 0.016, color: 0xffffff, alpha: fade, cap: 'round' });
        }
        break;
      }
      case 'sabit': {
        // A green crescent swept by the curved blade: it opens from the start of the swing and thins out.
        const a = screenAngle(m.dx, m.dy) + (m.stab % 2 ? -1.1 : 1.1);
        const sweep = Math.min(1, k * 4);
        const r = 0.5 * m.size;
        const sgn = m.stab % 2 ? 1 : -1;
        const pts: { x: number; y: number }[] = [];
        for (let i = 0; i <= 12; i++) {
          const u = (i / 12) * sweep;
          const aa = a + sgn * (u * 2.2 - 1.1);
          pts.push({ x: c.x + Math.cos(aa) * r, y: c.y + Math.sin(aa) * r * 0.8 });
        }
        strand(g, pts, 0.01, 0.12 * fade * m.size, pal.hot, 0.85 * fade);
        strand(g, pts, 0.005, 0.04 * fade, pal.core, fade);
        break;
      }
      case 'chainwrap': {
        // The chain winds up the target's legs in tight turns, link by link, and holds.
        const grow = Math.min(1, k * 3);
        const hold = Math.min(1, fade * 3);
        for (let s2 = 0; s2 < 2; s2++) {
          for (let i = 0; i <= 14; i++) {
            const u = (i / 14) * grow;
            const a = s2 * Math.PI + u * 9;
            const p = iso(m.x + Math.cos(a) * (0.28 - 0.05 * u), m.y + Math.sin(a) * (0.28 - 0.05 * u), u * 0.9);
            g.ellipse(p.x, p.y, 0.035, i % 2 ? 0.015 : 0.03)
              .stroke({ width: 0.012, color: 0x14161c, alpha: hold })
              .stroke({ width: 0.007, color: i % 2 ? 0x8a909e : 0xc8ccd8, alpha: hold });
          }
        }
        break;
      }
      case 'stab': {
        // The blade bites in: a bright slit with sparks flung from it.
        const a = screenAngle(m.dx, m.dy);
        const len = 0.35 * (1 - k * 0.3);
        g.moveTo(c.x - Math.cos(a) * len, c.y - Math.sin(a) * len)
          .lineTo(c.x + Math.cos(a) * len, c.y + Math.sin(a) * len)
          .stroke({ width: 0.06 * fade + 0.01, color: pal.bright, alpha: fade, cap: 'round' });
        g.moveTo(c.x - Math.cos(a) * len, c.y - Math.sin(a) * len)
          .lineTo(c.x + Math.cos(a) * len, c.y + Math.sin(a) * len)
          .stroke({ width: 0.02, color: 0xffffff, alpha: fade, cap: 'round' });
        for (let i = 0; i < 6; i++) {
          const aa = m.seed + i * 1.05;
          g.circle(c.x + Math.cos(aa) * k * 0.5, c.y + Math.sin(aa) * k * 0.4 - k * 0.2, 0.02).fill({
            color: pal.core,
            alpha: fade,
          });
        }
        break;
      }
      case 'sweep': {
        // A ring of cut sweeping right round the area: a bright bladed edge chasing a fading tail.
        const R = m.size;
        const head = Math.min(1, k * 2.2) * TAU;
        f.arc(m.x, m.y, R * 0.92, m.seed, m.seed + head).stroke({
          width: 0.3 * fade + 0.04,
          color: pal.hot,
          alpha: 0.6 * fade,
        });
        f.arc(m.x, m.y, R * 0.92, m.seed + Math.max(0, head - 1.2), m.seed + head).stroke({
          width: 0.12 * fade + 0.02,
          color: pal.core,
          alpha: fade,
        });
        f.circle(m.x, m.y, R * 0.92).fill({ color: pal.deep, alpha: 0.18 * fade });
        break;
      }
      case 'sporebloom': {
        // A puff of spores drifts up and out, glowing, while grey flecks of withered leaf sink.
        for (let i = 0; i < 14; i++) {
          const a = i * 2.39996 + m.seed;
          const r = 0.15 + k * 0.7 * ((i * 0.37) % 1) * m.size;
          const p = iso(
            m.x + Math.cos(a) * r,
            m.y + Math.sin(a) * r,
            m.z + k * (0.6 + (i % 4) * 0.2) + 0.05 * Math.sin(t * 6 + i),
          );
          g.circle(p.x, p.y, 0.04 * (1 + 0.3 * Math.sin(t * 8 + i)) * m.size).fill({
            color: i % 2 ? pal.core : pal.bright,
            alpha: 0.85 * fade,
          });
          g.circle(p.x, p.y, 0.09 * m.size).fill({ color: pal.bright, alpha: 0.14 * fade });
        }
        for (let i = 0; i < 5; i++) {
          const a = i * 1.7 + m.seed;
          const p = iso(m.x + Math.cos(a) * 0.4, m.y + Math.sin(a) * 0.4, m.z + 0.7 - k * 0.9);
          leaf(g, p.x, p.y, 0.1, a + k * 6, 0x6e7074, 0.8 * fade);
        }
        break;
      }
      case 'rootburst': {
        // Thorned roots jab up out of the floor in a ring round the bound foe and drop back.
        const up = Math.sin(Math.min(1, k * 1.6) * Math.PI);
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * TAU + m.seed;
          const base = iso(m.x + Math.cos(a) * 0.5, m.y + Math.sin(a) * 0.5, 0);
          const h = (0.5 + 0.3 * ((i * 0.43) % 1)) * up;
          const tip = { x: base.x + Math.cos(a) * 0.08, y: base.y - h };
          g.poly([base.x - 0.05, base.y, tip.x, tip.y, base.x + 0.05, base.y]).fill({ color: pal.deep, alpha: 0.95 });
          g.moveTo(base.x, base.y).lineTo(tip.x, tip.y).stroke({ width: 0.016, color: pal.bright, alpha: 0.9 });
        }
        break;
      }
      default:
        break;
    }
  }
}
