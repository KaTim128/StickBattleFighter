import type { Graphics } from 'pixi.js';
import type { Beam, Projectile } from '../abilities/ability-world';
import { iso } from '../rendering/projection';

type Point = { x: number; y: number };
type Project = (x: number, y: number, z?: number) => Point;

/**
 * Geargrind's machines, drawn from the ability world's state: the Repulsion Blaster's three energy blasts, Siege Protocol's charging line and laser,
 * and the four drones of the Drone Squadron. Flat vector shapes in the same units as the other ability art (one unit is about a metre). Each drone
 * has its own silhouette and moving parts, so the four read apart at a glance and none is a plain disc.
 */

const OUTLINE = 0x14161a;
const STEEL = 0x586070;
const STEEL_LIGHT = 0xc9ced8;
const STEEL_DARK = 0x3a3f48;

/** A drone as the ability world reports it. */
export interface SquadView {
  readonly role: 'voltwing' | 'strikewing' | 'razorwing' | 'aegiswing';
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly ageS: number;
  /** Seconds since it last attacked (the attack animation). */
  readonly attackS: number;
  readonly aimX: number;
  readonly aimY: number;
  /** Health left, 0..1. */
  readonly hpK: number;
  /** Aegiswing: the shield left, 0..1, whether it is down, how wide it reaches, and seconds since it last took a hit. */
  readonly shieldK: number;
  readonly broken: boolean;
  readonly shieldHalfM: number;
  readonly hurtS: number;
}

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

interface Frame {
  readonly o: Point;
  readonly fx: number;
  readonly fy: number;
  readonly sx: number;
  readonly sy: number;
}

/** A drone's own plane: forward along where it faces, sideways across it, both squashed by the view like anything lying on the floor. */
function frameOf(x: number, y: number, z: number, ax: number, ay: number): Frame {
  const o = iso(x, y, z);
  const a = iso(x + ax, y + ay, z);
  const b = iso(x - ay, y + ax, z);
  return { o, fx: a.x - o.x, fy: a.y - o.y, sx: b.x - o.x, sy: b.y - o.y };
}

const at = (fr: Frame, u: number, v: number): Point => ({
  x: fr.o.x + fr.fx * u + fr.sx * v,
  y: fr.o.y + fr.fy * u + fr.sy * v,
});

function poly(
  g: Graphics,
  fr: Frame,
  pts: readonly (readonly [number, number])[],
  fill: number,
  alpha = 1,
  lift = 0,
): void {
  const flat = pts.flatMap(([u, v]) => {
    const p = at(fr, u, v);
    return [p.x, p.y + lift];
  });
  g.poly(flat).fill({ color: fill, alpha });
}

function outline(
  g: Graphics,
  fr: Frame,
  pts: readonly (readonly [number, number])[],
  colour: number,
  width: number,
  alpha = 1,
): void {
  const flat = pts.flatMap(([u, v]) => {
    const p = at(fr, u, v);
    return [p.x, p.y];
  });
  g.poly(flat).stroke({ width, color: colour, alpha, join: 'round' });
}

function line(
  g: Graphics,
  fr: Frame,
  a: readonly [number, number],
  b: readonly [number, number],
  colour: number,
  width: number,
  alpha = 1,
): void {
  const p = at(fr, a[0], a[1]);
  const q = at(fr, b[0], b[1]);
  g.moveTo(p.x, p.y).lineTo(q.x, q.y).stroke({ width, color: colour, alpha, cap: 'round' });
}

function dot(g: Graphics, fr: Frame, u: number, v: number, r: number, colour: number, alpha = 1): void {
  const p = at(fr, u, v);
  g.circle(p.x, p.y, r).fill({ color: colour, alpha });
}

/** A plated body: its underside (offset down the screen for thickness), the top, and a bright edge. */
function plated(g: Graphics, fr: Frame, pts: readonly (readonly [number, number])[], top: number, edge: number): void {
  poly(g, fr, pts, OUTLINE, 1, 0.07);
  poly(g, fr, pts, top);
  outline(g, fr, pts, edge, 0.025, 0.85);
}

function voltwing(g: Graphics, fr: Frame, v: SquadView, t: number): void {
  const BLUE = 0x6ad0ff;
  const WHITE = 0xeaf8ff;
  // Rear stabiliser fins and the ion thruster glow.
  for (const s of [-1, 1])
    plated(
      g,
      fr,
      [
        [-0.32, 0.06 * s],
        [-0.58, 0.24 * s],
        [-0.3, 0.13 * s],
      ],
      STEEL_DARK,
      STEEL_LIGHT,
    );
  dot(g, fr, -0.42, 0, 0.09 + 0.02 * Math.sin(t * 30), BLUE, 0.35);
  dot(g, fr, -0.42, 0, 0.045, WHITE, 0.9);
  // The tuning-fork frame: a slim spine with two long forward electrodes.
  plated(
    g,
    fr,
    [
      [-0.38, 0.07],
      [0.22, 0.1],
      [0.42, 0],
      [0.22, -0.1],
      [-0.38, -0.07],
    ],
    STEEL,
    STEEL_LIGHT,
  );
  for (const s of [-1, 1]) {
    line(g, fr, [0.2, 0.09 * s], [0.78, 0.3 * s], OUTLINE, 0.075);
    line(g, fr, [0.2, 0.09 * s], [0.78, 0.3 * s], STEEL_LIGHT, 0.04);
  }
  // Copper coil rings round the spine.
  for (const u of [-0.24, -0.08, 0.08]) {
    line(g, fr, [u, 0.14], [u, -0.14], 0x8a4a1c, 0.05);
    line(g, fr, [u, 0.14], [u, -0.14], 0xe6a04a, 0.028);
  }
  // Electrode tips, and a lightning arc jumping between them (fiercer just after a shot).
  const charge = v.attackS < 0.35 ? 1 - v.attackS / 0.35 : 0;
  for (const s of [-1, 1]) {
    dot(g, fr, 0.78, 0.3 * s, 0.1 + 0.05 * charge, BLUE, 0.3);
    dot(g, fr, 0.78, 0.3 * s, 0.045, WHITE, 0.95);
  }
  const pts: [number, number][] = [[0.78, 0.3]];
  for (let i = 1; i < 6; i++)
    pts.push([0.78 + Math.sin(t * 40 + i * 2.1) * 0.05, 0.3 - (0.6 * i) / 6 + Math.sin(t * 53 + i) * 0.05]);
  pts.push([0.78, -0.3]);
  for (let i = 0; i < pts.length - 1; i++)
    line(g, fr, pts[i]!, pts[i + 1]!, i % 2 ? WHITE : BLUE, 0.03 + 0.03 * charge, 0.55 + 0.4 * charge);
}

function strikewing(g: Graphics, fr: Frame, v: SquadView, t: number): void {
  const ORANGE = 0xff7a1a;
  // Twin ducted fans at the back.
  for (const s of [-1, 1]) {
    dot(g, fr, -0.4, 0.13 * s, 0.1, OUTLINE);
    const a = t * 38 + s;
    for (let k = 0; k < 3; k++) {
      const aa = a + (k * Math.PI * 2) / 3;
      line(
        g,
        fr,
        [-0.4, 0.13 * s],
        [-0.4 + Math.cos(aa) * 0.085, 0.13 * s + Math.sin(aa) * 0.085],
        STEEL_LIGHT,
        0.02,
        0.8,
      );
    }
    dot(g, fr, -0.47, 0.13 * s, 0.06, ORANGE, 0.45);
  }
  // Swept delta wing with an orange stripe.
  const wing: [number, number][] = [
    [0.52, 0],
    [-0.08, 0.22],
    [-0.34, 0.42],
    [-0.42, 0.14],
    [-0.46, 0],
    [-0.42, -0.14],
    [-0.34, -0.42],
    [-0.08, -0.22],
  ];
  plated(g, fr, wing, STEEL_DARK, STEEL_LIGHT);
  poly(
    g,
    fr,
    [
      [0.4, 0],
      [0.04, 0.1],
      [-0.2, 0.2],
      [-0.2, -0.2],
      [0.04, -0.1],
    ],
    STEEL,
  );
  line(g, fr, [0.4, 0], [-0.3, 0], ORANGE, 0.045);
  line(g, fr, [-0.05, 0.22], [-0.3, 0.38], ORANGE, 0.035);
  line(g, fr, [-0.05, -0.22], [-0.3, -0.38], ORANGE, 0.035);
  // Two long barrels slung under the wings; the muzzles flash when it fires.
  const flash = v.attackS < 0.09 ? 1 - v.attackS / 0.09 : 0;
  for (const s of [-1, 1]) {
    line(g, fr, [-0.05, 0.16 * s], [0.74, 0.16 * s], OUTLINE, 0.07);
    line(g, fr, [-0.05, 0.16 * s], [0.74, 0.16 * s], 0x8a919d, 0.04);
    line(g, fr, [0.62, 0.16 * s], [0.74, 0.16 * s], 0xffb455, 0.045, 0.8);
    if (flash > 0) {
      dot(g, fr, 0.8, 0.16 * s, 0.1 * flash + 0.04, 0xfff1d6, 0.9 * flash);
      dot(g, fr, 0.8, 0.16 * s, 0.17 * flash, ORANGE, 0.4 * flash);
    }
  }
}

function razorwing(g: Graphics, fr: Frame, v: SquadView, t: number): void {
  const RED = 0xff3a2a;
  // Blurred rotor wings.
  for (const s of [-1, 1]) {
    const a = 0.14 + 0.08 * Math.sin(t * 60 + s);
    poly(
      g,
      fr,
      [
        [0.05, 0.08 * s],
        [-0.1, 0.5 * s],
        [-0.3, 0.46 * s],
        [-0.22, 0.08 * s],
      ],
      0xcfe6ff,
      a,
    );
  }
  // A narrow insect body: thorax, a segmented tail, rear legs.
  plated(
    g,
    fr,
    [
      [0.3, 0],
      [0.18, 0.11],
      [-0.18, 0.12],
      [-0.3, 0.07],
      [-0.3, -0.07],
      [-0.18, -0.12],
      [0.18, -0.11],
    ],
    STEEL_DARK,
    STEEL_LIGHT,
  );
  for (const u of [-0.12, 0.02, 0.16]) line(g, fr, [u, 0.1], [u, -0.1], STEEL, 0.018);
  plated(
    g,
    fr,
    [
      [-0.3, 0.07],
      [-0.74, 0.02],
      [-0.74, -0.02],
      [-0.3, -0.07],
    ],
    STEEL,
    STEEL_LIGHT,
  );
  for (const s of [-1, 1]) line(g, fr, [-0.2, 0.1 * s], [-0.46, 0.28 * s], STEEL_LIGHT, 0.025);
  // A single red sensor bar across the nose.
  line(g, fr, [0.28, 0.07], [0.28, -0.07], RED, 0.04);
  dot(g, fr, 0.28, 0, 0.09, RED, 0.25);
  // Two scythe blades: folded forward and out at rest, snapping inward across the nose in a slash.
  const swing = v.attackS < 0.28 ? Math.sin((v.attackS / 0.28) * Math.PI) : 0;
  for (const s of [-1, 1]) {
    const base: [number, number] = [0.2, 0.09 * s];
    const mid: [number, number] = [0.52 + 0.1 * swing, (0.3 - 0.26 * swing) * s];
    const tip: [number, number] = [0.82 + 0.12 * swing, (0.1 - 0.3 * swing) * s];
    line(g, fr, base, mid, OUTLINE, 0.085);
    line(g, fr, mid, tip, OUTLINE, 0.075);
    line(g, fr, base, mid, STEEL_LIGHT, 0.05);
    line(g, fr, mid, tip, 0xe8edf5, 0.04);
    if (swing > 0) line(g, fr, mid, tip, RED, 0.02, 0.5 + 0.5 * swing);
  }
}

function aegiswing(g: Graphics, fr: Frame, v: SquadView, t: number): void {
  const CYAN = 0x6ae0ff;
  // Four rotor pods at the corners.
  for (const [pu, pv] of [
    [0.3, 0.32],
    [0.3, -0.32],
    [-0.3, 0.32],
    [-0.3, -0.32],
  ] as const) {
    dot(g, fr, pu, pv, 0.1, OUTLINE);
    dot(g, fr, pu, pv, 0.075, STEEL);
    const a = t * 34 + pu * 9 + pv * 5;
    line(
      g,
      fr,
      [pu + Math.cos(a) * 0.1, pv + Math.sin(a) * 0.1],
      [pu - Math.cos(a) * 0.1, pv - Math.sin(a) * 0.1],
      STEEL_LIGHT,
      0.02,
      0.7,
    );
  }
  // A heavy hexagonal armoured chassis with an inner plate and a reactor window.
  const hex = (r: number): [number, number][] =>
    Array.from({ length: 6 }, (_, i) => [
      Math.cos((i * Math.PI) / 3 + Math.PI / 6) * r * 1.1,
      Math.sin((i * Math.PI) / 3 + Math.PI / 6) * r,
    ]);
  plated(g, fr, hex(0.4), STEEL_DARK, STEEL_LIGHT);
  poly(g, fr, hex(0.27), STEEL);
  outline(g, fr, hex(0.27), OUTLINE, 0.02);
  dot(g, fr, 0, 0, 0.09, CYAN, v.broken ? 0.12 : 0.55);
  dot(g, fr, 0, 0, 0.045, 0xeaf8ff, v.broken ? 0.3 : 0.95);
  // Two forward emitter arms carrying the shield.
  for (const s of [-1, 1]) {
    line(g, fr, [0.28, 0.2 * s], [0.62, 0.46 * s], OUTLINE, 0.08);
    line(g, fr, [0.28, 0.2 * s], [0.62, 0.46 * s], STEEL_LIGHT, 0.045);
    dot(g, fr, 0.62, 0.46 * s, 0.07, v.broken ? STEEL : CYAN, v.broken ? 1 : 0.9);
  }
  // The shield: a curved translucent screen across the front, drawn on the floor layer's air side, brightening when struck. It is exactly the
  // region the world blocks shots in.
  const half = v.shieldHalfM;
  if (!v.broken && v.shieldK > 0) {
    const flash = v.hurtS < 0.18 ? 1 - v.hurtS / 0.18 : 0;
    const arc: [number, number][] = [];
    const back: [number, number][] = [];
    for (let i = 0; i <= 10; i++) {
      const w = -half + (2 * half * i) / 10;
      const bow = 1.05 - 0.35 * (w / half) ** 2;
      arc.push([bow, w]);
      back.push([bow - 0.12, w]);
    }
    const panel = [...arc, ...back.reverse()];
    poly(g, fr, panel, CYAN, 0.12 + 0.16 * v.shieldK + 0.4 * flash);
    outline(g, fr, arc, flash > 0 ? 0xffffff : 0xbff4ff, 0.035, 0.55 + 0.45 * v.shieldK);
    // A shimmer of hex cells sliding along the screen.
    for (let i = 0; i < 5; i++) {
      const w = -half * 0.8 + ((i * 0.4 + t * 0.35) % 1.6) * (half / 0.8) * 0.8;
      if (Math.abs(w) > half * 0.9) continue;
      const bow = 1.05 - 0.35 * (w / half) ** 2;
      const cell: [number, number][] = Array.from({ length: 6 }, (_, k) => [
        bow - 0.06 + Math.cos((k * Math.PI) / 3) * 0.07,
        w + Math.sin((k * Math.PI) / 3) * 0.07,
      ]);
      outline(g, fr, cell, 0xeaf8ff, 0.012, 0.45 * v.shieldK + 0.3 * flash);
    }
  } else if (v.broken) {
    // A broken shield: sparks spit from the emitters.
    for (const s of [-1, 1]) {
      const j = Math.sin(t * 45 + s * 3);
      if (j > 0.2) dot(g, fr, 0.62 + j * 0.1, 0.46 * s + j * 0.06, 0.035, 0xffd9a0, 0.9);
    }
  }
}

/**
 * The squadron: a shadow on the floor, then each drone in its own style, then a smoke trail on one that is nearly down. `f` is the floor layer
 * and `g` the air layer.
 */
export function drawSquadron(f: Graphics, g: Graphics, drones: readonly SquadView[], t: number): void {
  const sorted = [...drones].sort((a, b) => a.y - b.y);
  for (const v of sorted) {
    const sh = iso(v.x, v.y, 0);
    const high = Math.max(0, Math.min(1, (v.z - 1.7) / 7));
    f.ellipse(sh.x, sh.y, 0.42 * (1 - high * 0.5), 0.17 * (1 - high * 0.5)).fill({
      color: 0x000000,
      alpha: 0.26 * (1 - high),
    });
    const fr = frameOf(v.x, v.y, v.z, v.aimX, v.aimY);
    // A soft glow of the drone's colour on the floor beneath, so it can be followed from the ground.
    const glow =
      v.role === 'voltwing'
        ? 0x6ad0ff
        : v.role === 'strikewing'
          ? 0xff7a1a
          : v.role === 'razorwing'
            ? 0xff3a2a
            : 0x6ae0ff;
    f.ellipse(sh.x, sh.y, 0.3, 0.12).fill({ color: glow, alpha: 0.1 });
    if (v.role === 'voltwing') voltwing(g, fr, v, t);
    else if (v.role === 'strikewing') strikewing(g, fr, v, t);
    else if (v.role === 'razorwing') razorwing(g, fr, v, t);
    else aegiswing(g, fr, v, t);
    if (v.hpK < 0.4) {
      const p = at(fr, -0.1, 0);
      g.circle(p.x, p.y - 0.1 - ((t * 0.6) % 0.3), 0.06 + 0.03 * Math.sin(t * 20)).fill({
        color: 0x55555c,
        alpha: 0.5,
      });
      if (Math.sin(t * 30 + v.x * 7) > 0.4) g.circle(p.x + 0.06, p.y, 0.03).fill({ color: 0xffd9a0, alpha: 0.9 });
    }
  }
}

/**
 * Shots: the Repulsion Blaster's blast (the third, the knockdown, bigger and ringed), Voltwing's crackling bolt and Strikewing's tracer. True when
 * the shot was drawn here.
 */
export function gearProjectile(g: Graphics, P: Project, p: Projectile, t: number): boolean {
  const id = p.def.vfx;
  if (id !== 'repulse-blaster' && id !== 'voltwing-bolt' && id !== 'strikewing-bolt') return false;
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
  if (id === 'voltwing-bolt') {
    p.trail.forEach((q, i) => {
      const k = (i + 1) / (p.trail.length + 1);
      const tc = P(q.x, q.y, p.z ?? 1.5);
      g.circle(tc.x + Math.sin(t * 50 + i) * 0.05, tc.y + Math.cos(t * 44 + i) * 0.05, 0.1 * k).fill({
        color: 0x6ad0ff,
        alpha: 0.35 * k,
      });
    });
    g.circle(c.x, c.y, 0.3).fill({ color: 0x6ad0ff, alpha: 0.2 });
    g.circle(c.x, c.y, 0.14).fill({ color: 0xbff4ff, alpha: 0.9 });
    g.circle(c.x, c.y, 0.07).fill(0xffffff);
    for (let i = 0; i < 6; i++) {
      const a = t * 18 + (i * Math.PI) / 3;
      const m = 0.18 + 0.1 * Math.sin(t * 40 + i * 2);
      g.moveTo(c.x, c.y)
        .lineTo(c.x + Math.cos(a) * m * 0.6 + Math.sin(a * 3) * 0.03, c.y + Math.sin(a) * m * 0.6)
        .lineTo(c.x + Math.cos(a + 0.3) * m, c.y + Math.sin(a + 0.3) * m)
        .stroke({ width: 0.025, color: 0xeaf8ff, alpha: 0.9, cap: 'round' });
    }
    return true;
  }
  // Strikewing: a short bright tracer.
  const back = P(p.x - p.dir.x * 0.55, p.y - p.dir.y * 0.55, p.z ?? 1.5);
  g.moveTo(back.x, back.y).lineTo(c.x, c.y).stroke({ width: 0.07, color: 0xff7a1a, alpha: 0.5, cap: 'round' });
  g.moveTo(back.x, back.y).lineTo(c.x, c.y).stroke({ width: 0.03, color: 0xfff1d6, alpha: 1, cap: 'round' });
  g.circle(c.x, c.y, 0.05).fill(0xffffff);
  return true;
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
