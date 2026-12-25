import type { Graphics } from 'pixi.js';
import type { Projectile } from '../abilities/ability-world';
import { iso, isoAngle, isoToWorld } from '../rendering/projection';
import { comet, forked } from './element-fx';
import { lensM, PYLON_HEAD_M } from './pylon-rack';
import { VOLUME, type VolumeLayer } from './volume-layer';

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
  /** The hand the cannon has grown out of. */
  readonly hand: { readonly x: number; readonly y: number; readonly z: number };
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
  /** The line is locked: its last moments, the only warning (it is shown only then). */
  readonly locked: boolean;
  /** How far through the locked window it is, 0..1 (0 until it locks). */
  readonly lockK: number;
  /** How far through the warning line or the laser it is, 0..1. */
  readonly laserK: number;
  readonly dirX: number;
  readonly dirY: number;
  readonly endX: number;
  readonly endY: number;
  readonly widthM: number;
  /** How long its laser burns, seconds. */
  readonly litS: number;
  /** Seconds since a shot or blow last landed on it. */
  readonly hurtS: number;
  /** 1 while it stands, falling to 0 as it folds away at the end. */
  readonly standK: number;
}

/** The flat pylon's proportions, metres: the armoured plinth, the tower (hexagonal, tapering) with its turning ring, and the emitter head on top. */
const PLINTH_R = 0.62;
const TOWER_R0 = 0.42;
const TOWER_R1 = 0.27;
const TOWER_H = 1.55;
const RING_Z = 1.0;
const HEAD_Z = PYLON_HEAD_M;

const NEAR = 0x7b8596;
const FAR = 0x3a404b;
const PANEL = 0x586070;
const CORE_COLD = 0x3aa0ff;
const CORE_HOT = 0xff7a1a;

const hex = (n: number): number[] => Array.from({ length: n }, (_, i) => (i / n) * Math.PI * 2 + Math.PI / 6);

/** The longer an upright thing, the further its shadow reaches, to the lower right: where the top of one a metre tall falls. */
const SHADE = isoToWorld(0.62, 0.16);

/**
 * Laser Pylons (owner, 14/12/2026 and 25/12/2026): solid machines painted like the fighters (`PylonRack`), standing among them by depth. Here is what they
 * give off: their shadow and light on the floor `f`, the power drawn in and swelling at the lens, the warning and the laser. `stand` puts up the solid one;
 * until its model is here a flat one is drawn into `layerFor(at)` instead.
 */
export function drawPylons(
  f: Graphics,
  vol: VolumeLayer,
  pylons: readonly PylonView[],
  t: number,
  layerFor: (at: Point) => Graphics,
  stand: (v: PylonView) => boolean,
): void {
  for (const v of [...pylons].sort((a, b) => a.x + a.y - b.x - b.y)) {
    const fall = Math.max(0, Math.min(1, v.z / 9));
    const charge = v.laser === 'aim' ? v.laserK : v.laser === 'fire' ? 1 : 0;
    const glow =
      v.laser === 'fire' ? 1 : v.laser === 'aim' ? 0.2 + 0.8 * charge * charge : 0.15 + 0.06 * Math.sin(t * 2 + v.x);
    const dark = 0.3 * (1 - fall);
    const tall = PYLON_HEAD_M * v.standK;
    f.moveTo(v.x, v.y)
      .lineTo(v.x + SHADE.x * tall, v.y + SHADE.y * tall)
      .stroke({ width: 0.5, color: 0x120c1c, alpha: dark, cap: 'round' });
    f.circle(v.x, v.y, 0.74 * (1 + fall)).fill({ color: 0x120c1c, alpha: dark });
    if (v.laser === 'aim' && v.locked) drawWarning(f, v, t);
    if (v.z > 0.3) {
      // It comes down in its own fire.
      const c = iso(v.x, v.y, v.z);
      vol.light(c.x, c.y, 1.6, SHELL_FIRE, 0.6);
      comet(vol, c.x, c.y - 0.1, 0.42, 0, -1, 3.4, SHELL_FIRE, 1, 0.3);
    }
    const body = layerFor(v);
    if (!stand(v)) flatPylon(body, v, t, glow, charge);
    if (v.z < 0.1 && v.standK === 1) drawCharge(vol, v, t, charge);
    if (v.hpK < 0.5) {
      const c = iso(v.x, v.y, v.z + PYLON_HEAD_M);
      for (let i = 0; i < 3; i++) {
        const u = (t * 0.55 + i / 3) % 1;
        const r = 0.09 + 0.13 * u;
        vol.add(VOLUME.gas, c.x - 0.1 + 0.2 * u, c.y - 0.2 - 0.7 * u, r, r, SOOT, 1 - u, i * 0.37, 0.2 + 0.6 * u);
      }
      if (Math.sin(t * 30 + v.x * 7) > 0.4) {
        const a = Math.floor(t * 9) * 2.4;
        vol.tube(c.x, c.y, c.x + Math.cos(a) * 0.5, c.y + Math.sin(a) * 0.35, 0.06, SHELL_FIRE, 1, 0.2, VOLUME.spark);
      }
    }
    if (v.hpK < 0.999 && v.z < 0.1) {
      const bar = iso(v.x, v.y, PYLON_HEAD_M + 0.85);
      body.rect(bar.x - 0.45, bar.y, 0.9, 0.09).fill({ color: 0x000000, alpha: 0.6 });
      body
        .rect(bar.x - 0.43, bar.y + 0.02, 0.86 * v.hpK, 0.05)
        .fill(v.hpK > 0.5 ? 0x6fdc6f : v.hpK > 0.25 ? 0xffc04d : 0xff5a4d);
    }
  }
}

/** Where a pylon's lens is on the screen, and the way its line runs from there. */
function lensOf(v: PylonView): Point & { ux: number; uy: number } {
  const far = lensM(v);
  const p = iso(v.x + v.dirX * far, v.y + v.dirY * far, v.z + PYLON_HEAD_M);
  const w = iso(v.dirX, v.dirY, 0);
  const l = Math.hypot(w.x, w.y) || 1;
  return { ...p, ux: w.x / l, uy: w.y / l };
}

/** Power drawn into the lens: streaks pulled in from all round, a ball of it swelling between the prongs, and lightning on the prongs near the end. */
function drawCharge(vol: VolumeLayer, v: PylonView, t: number, charge: number): void {
  const c = lensOf(v);
  const beat = 1 + 0.07 * Math.sin(t * 34);
  if (v.laser === 'fire') return;
  vol.light(c.x, c.y, 0.35 + 1.3 * charge, SHELL_FIRE, 0.25 + 0.55 * charge);
  if (charge < 0.05) return;
  const m = { x: c.x + c.ux * 0.2, y: c.y + c.uy * 0.2 };
  const n = Math.round(4 + 8 * charge);
  for (let i = 0; i < n; i++) {
    const u = (t * (0.9 + 1.8 * charge) + i * 0.618) % 1;
    const a = i * 2.4 + Math.floor(t * (0.9 + 1.8 * charge) + i * 0.618) * 1.1;
    const from = (1 - u) * (0.65 + 0.6 * charge) + 0.14;
    const [x, y] = [Math.cos(a), Math.sin(a) * 0.85];
    const long = 0.16 + 0.22 * u;
    vol.tube(
      m.x + x * (from + long),
      m.y + y * (from + long),
      m.x + x * from,
      m.y + y * from,
      0.05,
      SHELL_FIRE,
      u,
      i * 0.13,
      VOLUME.spark,
    );
  }
  const r = (0.07 + 0.2 * charge * charge) * beat;
  vol.add(VOLUME.orb, m.x, m.y, r, r, SHELL_FIRE, 1, 0.4);
  if (charge > 0.7)
    for (let i = 0; i < 2; i++) {
      const a = Math.floor(t * 14) * 1.7 + i * Math.PI;
      const far = r + 0.14 * charge;
      forked(vol, m.x, m.y, m.x + Math.cos(a) * far, m.y + Math.sin(a) * far, 0.02, ARC, Math.floor(t * 20) + i * 5);
    }
}

/** The last moment before it fires: the strip the laser is about to fill, closing in from its sides, with arrowheads running down it. */
function drawWarning(f: Graphics, v: PylonView, t: number): void {
  const len = Math.hypot(v.endX - v.x, v.endY - v.y) || 1;
  const [ux, uy] = [(v.endX - v.x) / len, (v.endY - v.y) / len];
  const k = v.lockK;
  const half = v.widthM * 0.5;
  const at = (a: number, s: number): [number, number] => [v.x + ux * a - uy * s, v.y + uy * a + ux * s];
  f.poly([...at(0.5, half), ...at(len, half), ...at(len, -half), ...at(0.5, -half)]).fill({
    color: 0x7a1c06,
    alpha: 0.25 + 0.3 * k,
  });
  for (const s of [-1, 1]) {
    const inner = half * (1 - 0.75 * k);
    f.poly([...at(0.5, half * s), ...at(len, half * s), ...at(len, inner * s), ...at(0.5, inner * s)]).fill({
      color: 0xff7a1a,
      alpha: 0.5 + 0.35 * k,
    });
  }
  const reach = Math.min(len, 32);
  for (let a = 0.8 + ((t * 9) % 1.6); a < reach; a += 1.6)
    f.poly([
      ...at(a + 0.42, 0),
      ...at(a, half * 0.62),
      ...at(a - 0.26, half * 0.62),
      ...at(a + 0.12, 0),
      ...at(a - 0.26, -half * 0.62),
      ...at(a, -half * 0.62),
    ]).fill({ color: 0xffe9b0, alpha: 0.55 + 0.4 * k });
}

/** A laser that has been let go, metres on the floor, `ageS` since it lit. It burns for `litS`, then breaks up while the floor under it cools. */
export interface LaserTrail {
  readonly x: number;
  readonly y: number;
  /** Where the lens was, metres out along the line. */
  readonly fromM: number;
  readonly endX: number;
  readonly endY: number;
  readonly widthM: number;
  readonly litS: number;
  ageS: number;
}
/** How long the last of the beam, and the burnt floor under it, take to go, seconds. */
const BEAM_DIES_S = 0.26;
export const LASER_TRAIL_S = 1.3;

/** The laser itself: a hard-edged beam painted from its own deep orange in to white, collars of light running out along it, on floor split and glowing below. */
export function drawLaser(v: VolumeLayer, floor: VolumeLayer, l: LaserTrail, t: number): void {
  const len = Math.hypot(l.endX - l.x, l.endY - l.y) || 1;
  const [ux, uy] = [(l.endX - l.x) / len, (l.endY - l.y) / len];
  const reach = Math.min(len, 44);
  const cool = 1 - l.ageS / LASER_TRAIL_S;
  const w = l.widthM;
  for (let i = 0; i * 1.15 + 1 < Math.min(reach, 30); i++) {
    const a = 1 + i * 1.15;
    const r = w * (0.62 + 0.16 * Math.sin(i * 2.7));
    floor.add(
      VOLUME.cracks,
      l.x + ux * a,
      l.y + uy * a,
      r * 1.25,
      r,
      SHELL_FIRE,
      Math.min(1, cool * 2),
      i * 0.37,
      Math.max(0, cool * 1.6 - 0.6),
      Math.atan2(uy, ux),
    );
  }
  const dying = Math.max(0, (l.ageS - l.litS) / BEAM_DIES_S);
  if (dying >= 1) return;
  const a = iso(l.x + ux * l.fromM, l.y + uy * l.fromM, PYLON_HEAD_M);
  // It comes down to chest height over its first metres, and runs level from there.
  const e = iso(l.x + ux * reach, l.y + uy * reach, 0.9);
  const run = Math.hypot(e.x - a.x, e.y - a.y) || 1;
  const [dx, dy] = [(e.x - a.x) / run, (e.y - a.y) / run];
  const turn = Math.atan2(dy, dx);
  const open = Math.min(1, l.ageS / 0.05);
  const half = w * 0.62 * (0.35 + 0.65 * open);
  const live = 1 - dying;
  for (let i = 0; i < 9; i++) {
    v.light(a.x + dx * (0.4 + i * 1.7), a.y + dy * (0.4 + i * 1.7), w * 2.1, SHELL_FIRE, 0.34 * live);
    floor.light(l.x + ux * (1 + i * 2), l.y + uy * (1 + i * 2), w * 2, SHELL_FIRE, 0.4 * live);
  }
  // Collars of light: seen edge on, each a hoop round the beam.
  for (let i = 0; i < 6; i++) {
    const far = ((i / 6 + t * 1.5) % 1) * 15 + 0.5;
    if (far > run) continue;
    v.add(
      VOLUME.ring,
      a.x + dx * far,
      a.y + dy * far,
      w * 0.32,
      half * (1.7 + 0.03 * far),
      SHELL_FIRE,
      live,
      i * 0.2,
      0.62,
      turn,
    );
  }
  const back = half * 0.5;
  v.add(
    VOLUME.laser,
    (a.x - dx * back + e.x) / 2,
    (a.y - dy * back + e.y) / 2,
    (run + back) / 2,
    half * 1.25,
    SHELL_FIRE,
    1,
    0.3,
    dying,
    turn,
  );
  // Embers and slivers torn off its sides.
  for (let i = 0; i < 16; i++) {
    const u = (t * 1.7 + i * 0.618) % 1;
    const far = ((i * 0.377) % 1) * 15 + u * 1.4;
    if (far > run) continue;
    const side = (i % 2 ? 1 : -1) * (half * 0.8 + u * 0.55);
    const [x, y] = [a.x + dx * far - dy * side, a.y + dy * far + dx * side];
    v.tube(
      x - dx * 0.3,
      y - dy * 0.3,
      x + dx * 0.12,
      y + dy * 0.12,
      0.055 * (1 - u),
      SHELL_FIRE,
      1 - u * u,
      i * 0.21,
      VOLUME.spark,
    );
  }
  // The flare where it leaves the lens.
  const flare = w * (0.62 + 0.06 * Math.sin(t * 70)) * live;
  v.add(VOLUME.blast, a.x, a.y, flare, flare, SHELL_FIRE, 1, 0.7, 0.16 + 0.5 * dying);
  for (let i = 0; i < 6; i++) {
    const s = turn + ((i + 0.5) / 6) * Math.PI * 2;
    const long = w * (1.15 + 0.35 * Math.sin(i * 2.9 + Math.floor(t * 24))) * live;
    v.tube(
      a.x + Math.cos(s) * long,
      a.y + Math.sin(s) * long,
      a.x,
      a.y,
      0.09,
      SHELL_FIRE,
      live,
      i * 0.17,
      VOLUME.spark,
    );
  }
}

/** Fire out of the pack on his back as Overdrive drives him forward: where it leaves, and the way he is going. */
export interface Exhaust {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly dirX: number;
  readonly dirY: number;
  readonly power: number;
}
export function drawExhaust(v: VolumeLayer, e: Exhaust, t: number): void {
  const c = iso(e.x, e.y, e.z);
  const p = iso(e.dirX, e.dirY, 0);
  const l = Math.hypot(p.x, p.y) || 1;
  const [bx, by] = [-p.x / l, -p.y / l];
  v.light(c.x + bx * 0.4, c.y + by * 0.4, 1.3 * e.power, SHELL_FIRE, 0.6 * e.power);
  for (const s of [-1, 1]) {
    const r = 0.13 * e.power * (1 + 0.15 * Math.sin(t * 40 + s));
    comet(v, c.x + bx * 0.12, c.y + by * 0.12 + s * 0.1, r, bx, by + s * 0.12, 5, SHELL_FIRE, 1, 0.4 + s * 0.2);
  }
  for (let i = 0; i < 3; i++) {
    const u = (t * 2 + i / 3) % 1;
    const r = 0.1 + 0.16 * u;
    v.add(
      VOLUME.gas,
      c.x + bx * (0.6 + 1.1 * u),
      c.y + by * (0.6 + 1.1 * u) - 0.2 * u,
      r,
      r,
      SOOT,
      0.8 * (1 - u) * e.power,
      i * 0.3,
      0.2 + 0.6 * u,
    );
  }
}

/** A pylon drawn flat, until its solid model has arrived. */
function flatPylon(body: Graphics, v: PylonView, t: number, glow: number, charge: number): void {
  const stand = Math.max(0.05, v.standK);
  const z0 = v.z;
  const at = (dx: number, dy: number, z: number): Point => iso(v.x + dx, v.y + dy, z0 + z * stand);
  // Plinth: an octagonal armoured slab with a lit top, dark sides and hazard stripes round the rim.
  const rim = hex(8).map((a) => at(Math.cos(a) * PLINTH_R, Math.sin(a) * PLINTH_R, 0));
  const lip = hex(8).map((a) => at(Math.cos(a) * PLINTH_R, Math.sin(a) * PLINTH_R, 0.14));
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    const lit = Math.cos((i / 8) * Math.PI * 2 + Math.PI / 3 + Math.PI / 6) < 0.1;
    body
      .poly([rim[i]!.x, rim[i]!.y, rim[j]!.x, rim[j]!.y, lip[j]!.x, lip[j]!.y, lip[i]!.x, lip[i]!.y])
      .fill(lit ? NEAR : FAR);
    if (i % 2 === 0)
      body
        .poly([rim[i]!.x, rim[i]!.y, rim[j]!.x, rim[j]!.y, lip[j]!.x, lip[j]!.y, lip[i]!.x, lip[i]!.y])
        .fill({ color: 0xffb800, alpha: 0.55 });
  }
  body
    .poly(lip.flatMap((p) => [p.x, p.y]))
    .fill(PANEL)
    .stroke({ width: 0.025, color: OUTLINE, alpha: 0.9, join: 'round' });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const bolt = at(Math.cos(a) * PLINTH_R * 0.78, Math.sin(a) * PLINTH_R * 0.78, 0.15);
    body.circle(bolt.x, bolt.y, 0.035).fill(STEEL_LIGHT);
  }
  // Hydraulic feet splayed out from the tower's base to the plinth rim.
  for (const a of [0.5, 2.6, 4.7]) {
    const foot = at(Math.cos(a) * 0.58, Math.sin(a) * 0.58, 0.16);
    const knee = at(Math.cos(a) * 0.46, Math.sin(a) * 0.46, 0.42);
    const hip = at(Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0.6);
    body
      .moveTo(foot.x, foot.y)
      .lineTo(knee.x, knee.y)
      .lineTo(hip.x, hip.y)
      .stroke({ width: 0.075, color: STEEL_DARK, cap: 'round', join: 'round' });
    body
      .moveTo(knee.x, knee.y)
      .lineTo(hip.x, hip.y)
      .stroke({ width: 0.035, color: STEEL_LIGHT, alpha: 0.8, cap: 'round' });
    body.circle(knee.x, knee.y, 0.055).fill(OUTLINE);
  }

  // Tower: six faces, tapering. The faces turned toward the light are lit, the others shaded; each has a seam and a glowing conduit.
  const ring0 = hex(6).map((a) => at(Math.cos(a) * TOWER_R0, Math.sin(a) * TOWER_R0, 0.14));
  const ring1 = hex(6).map((a) => at(Math.cos(a) * TOWER_R1, Math.sin(a) * TOWER_R1, 0.14 + TOWER_H));
  const faces = [0, 1, 2, 3, 4, 5].map((i) => ({ i, depth: Math.sin(((i + 0.5) / 6) * Math.PI * 2 + Math.PI / 6) }));
  faces.sort((a, b) => a.depth - b.depth); // far faces first
  for (const { i, depth } of faces) {
    const j = (i + 1) % 6;
    const mid = (i + 0.5) / 6;
    const facing = Math.cos(mid * Math.PI * 2 + Math.PI / 6); // toward the viewer's left (lit) or right (shaded)
    if (depth < -0.15) continue; // a face turned away is hidden behind the others
    const shade = facing < 0 ? NEAR : FAR;
    body
      .poly([ring0[i]!.x, ring0[i]!.y, ring0[j]!.x, ring0[j]!.y, ring1[j]!.x, ring1[j]!.y, ring1[i]!.x, ring1[i]!.y])
      .fill(shade);
    body
      .poly([ring0[i]!.x, ring0[i]!.y, ring0[j]!.x, ring0[j]!.y, ring1[j]!.x, ring1[j]!.y, ring1[i]!.x, ring1[i]!.y])
      .stroke({ width: 0.025, color: OUTLINE, alpha: 0.85, join: 'round' });
    // A panel seam, vent slits, and the conduit running up the face's middle.
    const lerp = (k: number): { a: Point; b: Point } => ({
      a: { x: ring0[i]!.x + (ring1[i]!.x - ring0[i]!.x) * k, y: ring0[i]!.y + (ring1[i]!.y - ring0[i]!.y) * k },
      b: { x: ring0[j]!.x + (ring1[j]!.x - ring0[j]!.x) * k, y: ring0[j]!.y + (ring1[j]!.y - ring0[j]!.y) * k },
    });
    const seam = lerp(0.42);
    body.moveTo(seam.a.x, seam.a.y).lineTo(seam.b.x, seam.b.y).stroke({ width: 0.02, color: OUTLINE, alpha: 0.7 });
    for (const k of [0.16, 0.22]) {
      const vent = lerp(k);
      const ax = vent.a.x + (vent.b.x - vent.a.x) * 0.25;
      const ay = vent.a.y + (vent.b.y - vent.a.y) * 0.25;
      const bx = vent.a.x + (vent.b.x - vent.a.x) * 0.75;
      const by = vent.a.y + (vent.b.y - vent.a.y) * 0.75;
      body.moveTo(ax, ay).lineTo(bx, by).stroke({ width: 0.018, color: OUTLINE, alpha: 0.8 });
    }
    const c0 = { x: (ring0[i]!.x + ring0[j]!.x) / 2, y: (ring0[i]!.y + ring0[j]!.y) / 2 };
    const c1 = { x: (ring1[i]!.x + ring1[j]!.x) / 2, y: (ring1[i]!.y + ring1[j]!.y) / 2 };
    body.moveTo(c0.x, c0.y).lineTo(c1.x, c1.y).stroke({ width: 0.05, color: OUTLINE, alpha: 0.8, cap: 'round' });
    body
      .moveTo(c0.x, c0.y)
      .lineTo(c1.x, c1.y)
      .stroke({ width: 0.026, color: CORE_COLD, alpha: 0.35 + 0.35 * glow, cap: 'round' });
    // Energy pulses climbing the conduit, quicker and brighter as the charge builds.
    for (let k = 0; k < 3; k++) {
      const ph = (t * (0.6 + 2.6 * glow) + k / 3 + i * 0.13) % 1;
      const px = c0.x + (c1.x - c0.x) * ph;
      const py = c0.y + (c1.y - c0.y) * ph;
      body
        .circle(px, py, 0.03 + 0.025 * glow)
        .fill({ color: glow > 0.5 ? 0xffd9a0 : 0x9fd8ff, alpha: 0.5 + 0.5 * glow });
    }
  }
  // Highlight along the lit edge and a dark one on the shaded edge.
  const edgeL = [at(-TOWER_R0 * 0.87, -TOWER_R0 * 0.5, 0.14), at(-TOWER_R1 * 0.87, -TOWER_R1 * 0.5, 0.14 + TOWER_H)];
  body
    .moveTo(edgeL[0]!.x, edgeL[0]!.y)
    .lineTo(edgeL[1]!.x, edgeL[1]!.y)
    .stroke({ width: 0.03, color: STEEL_LIGHT, alpha: 0.7 });

  // Gyro ring: a tilted ring round the tower with notches that turn (faster and hotter as it charges).
  const ringSpin = t * (0.8 + 7 * glow);
  const ringR = 0.46;
  const ringPts = Array.from({ length: 28 }, (_, k) => {
    const a = (k / 28) * Math.PI * 2;
    return at(Math.cos(a) * ringR, Math.sin(a) * ringR, RING_Z);
  });
  // The far half of the ring is drawn before the tower's glow so the near half crosses in front.
  body.poly(ringPts.flatMap((p) => [p.x, p.y])).stroke({ width: 0.075, color: STEEL_DARK, alpha: 1, join: 'round' });
  body.poly(ringPts.flatMap((p) => [p.x, p.y])).stroke({ width: 0.028, color: STEEL_LIGHT, alpha: 0.6, join: 'round' });
  for (let k = 0; k < 6; k++) {
    const a = ringSpin + (k / 6) * Math.PI * 2;
    const nk = at(Math.cos(a) * ringR, Math.sin(a) * ringR, RING_Z);
    body.circle(nk.x, nk.y, 0.045).fill({ color: glow > 0.5 ? CORE_HOT : CORE_COLD, alpha: 0.4 + 0.6 * glow });
  }

  // Head: a collar, then a housing that turns to face its line, with a barrel and charging fins around the energy core.
  const yaw = Math.atan2(v.dirY, v.dirX);
  const fx = Math.cos(yaw);
  const fy = Math.sin(yaw);
  const sx = -fy;
  const sy = fx;
  const collar = hex(6).map((a) => at(Math.cos(a) * 0.3, Math.sin(a) * 0.3, HEAD_Z - 0.2));
  body
    .poly(collar.flatMap((p) => [p.x, p.y]))
    .fill(STEEL_DARK)
    .stroke({ width: 0.025, color: OUTLINE, join: 'round' });
  const core = at(0, 0, HEAD_Z);
  // The barrel extends along the line as it charges (mechanical movement) and glows along its length.
  const barrelLen = 0.55 + 0.35 * charge;
  const b0 = at(fx * 0.12, fy * 0.12, HEAD_Z);
  const b1 = at(fx * barrelLen, fy * barrelLen, HEAD_Z);
  const side = (k: number): Point[] => [
    at(fx * 0.12 + sx * 0.12 * k, fy * 0.12 + sy * 0.12 * k, HEAD_Z),
    at(fx * barrelLen + sx * 0.08 * k, fy * barrelLen + sy * 0.08 * k, HEAD_Z),
  ];
  const l = side(-1);
  const r = side(1);
  body
    .poly([l[0]!.x, l[0]!.y, l[1]!.x, l[1]!.y, r[1]!.x, r[1]!.y, r[0]!.x, r[0]!.y])
    .fill(STEEL_DARK)
    .stroke({ width: 0.025, color: OUTLINE, join: 'round' });
  body
    .moveTo(b0.x, b0.y)
    .lineTo(b1.x, b1.y)
    .stroke({ width: 0.05, color: CORE_HOT, alpha: 0.25 + 0.6 * glow, cap: 'round' });
  // Housing: a flattened dome.
  body.ellipse(core.x, core.y, 0.34, 0.26).fill(PANEL).stroke({ width: 0.03, color: STEEL_LIGHT, alpha: 0.8 });
  body.ellipse(core.x - 0.08, core.y - 0.07, 0.15, 0.08).fill({ color: 0xffffff, alpha: 0.18 });
  // Charging fins: three prongs that swing open around the core as it charges.
  const open = 0.15 + 0.85 * charge;
  for (let k = 0; k < 3; k++) {
    const a = yaw + (k - 1) * (0.35 + 0.8 * open) + (k === 1 ? 0 : 0);
    const root = at(Math.cos(a) * 0.2, Math.sin(a) * 0.2, HEAD_Z + 0.03);
    const tip = at(Math.cos(a) * (0.42 + 0.14 * open), Math.sin(a) * (0.42 + 0.14 * open), HEAD_Z + 0.3 + 0.12 * open);
    body.moveTo(root.x, root.y).lineTo(tip.x, tip.y).stroke({ width: 0.075, color: STEEL_DARK, cap: 'round' });
    body
      .moveTo(root.x, root.y)
      .lineTo(tip.x, tip.y)
      .stroke({ width: 0.03, color: STEEL_LIGHT, alpha: 0.85, cap: 'round' });
    body.circle(tip.x, tip.y, 0.04).fill({ color: CORE_HOT, alpha: 0.35 + 0.65 * glow });
    // An arc jumps from prong to prong near full charge.
    if (charge > 0.7) {
      const nxt = at(
        Math.cos(yaw + (((k + 1) % 3) - 1) * (0.35 + 0.8 * open)) * (0.42 + 0.14 * open),
        Math.sin(yaw + (((k + 1) % 3) - 1) * (0.35 + 0.8 * open)) * (0.42 + 0.14 * open),
        HEAD_Z + 0.3 + 0.12 * open,
      );
      if (Math.sin(t * 40 + k * 2.1) > 0.2) {
        const mx = (tip.x + nxt.x) / 2 + Math.sin(t * 90 + k) * 0.06;
        const my = (tip.y + nxt.y) / 2 - 0.06 + Math.cos(t * 70 + k) * 0.05;
        body
          .moveTo(tip.x, tip.y)
          .lineTo(mx, my)
          .lineTo(nxt.x, nxt.y)
          .stroke({ width: 0.025, color: 0xeaf8ff, alpha: 0.9, join: 'round' });
      }
    }
  }
  // The energy core: a cold blue ember at rest, swelling and turning white-hot orange as the charge builds, fully lit while it fires.
  const lens = at(fx * barrelLen, fy * barrelLen, HEAD_Z);
  const coreColour = glow > 0.55 ? CORE_HOT : CORE_COLD;
  body
    .circle(core.x, core.y - 0.04, (0.1 + 0.2 * glow) * (1 + 0.06 * Math.sin(t * 25)))
    .fill({ color: coreColour, alpha: 0.28 + 0.3 * glow });
  body
    .circle(core.x, core.y - 0.04, 0.07 + 0.09 * glow)
    .fill({ color: glow > 0.55 ? 0xffd9a0 : 0x9fd8ff, alpha: 0.7 + 0.3 * glow });
  body.circle(core.x, core.y - 0.04, 0.035 + 0.04 * glow).fill({ color: 0xffffff, alpha: 1 });
  body
    .circle(lens.x, lens.y, 0.05 + 0.07 * glow)
    .fill({ color: v.laser === 'fire' ? 0xffffff : 0xffb455, alpha: 0.5 + 0.5 * glow });
}

/**
 * Shots: the Repulsion Blaster's blast (the third, the knockdown, bigger and ringed). True when the shot was drawn here.
 */
export function gearProjectile(v: VolumeLayer, P: Project, p: Projectile, t: number): boolean {
  if (p.def.id === 'attackDrone-shot') {
    // A tracer leaving the drone's gun up in the air and coming down to the height it strikes at.
    const c = P(p.x, p.y, 1.05 + (DRONE_Z - 1.15) * Math.max(0, 1 - p.travelledM / 2.6));
    const dir = isoAngle(p.dir);
    const [ux, uy] = [Math.cos(dir), Math.sin(dir)];
    v.light(c.x, c.y, 0.5, SHELL_FIRE, 0.5);
    v.tube(c.x - ux * 0.75, c.y - uy * 0.75, c.x, c.y, 0.1, SHELL_FIRE, 1, 0.3, VOLUME.spark);
    v.add(VOLUME.rod, c.x, c.y, 0.16, 0.055, SHELL_FIRE, 1, 0.2, 0, dir);
    return true;
  }
  const id = p.def.vfx;
  if (id !== 'repulse-blaster' && id !== 'siege-protocol') return false;
  const c = P(p.x, p.y, p.z ?? 1.05);
  const dir = isoAngle(p.dir);
  const [ux, uy] = [Math.cos(dir), Math.sin(dir)];
  const radius = p.def.delivery.type === 'projectile' ? p.def.delivery.radiusM : 0.45;
  if (id === 'repulse-blaster') {
    // A slug of pressed energy: a blunt bright head on a short tail, pushing bowed walls of air ahead of it (one, or two on the knockdown).
    const big = p.heavy === true;
    const r = radius * (big ? 0.85 : 0.6);
    v.light(c.x, c.y, r * 3.2, PULSE, 0.4);
    comet(v, c.x, c.y, r * 1.35, -ux, -uy, 3.6, PULSE, 1, 0.3);
    v.add(VOLUME.orb, c.x, c.y, r * 0.8, r * 0.8, PULSE, 1, 0.3);
    for (let i = 0; i < (big ? 2 : 1); i++) {
      const k = (t * 5 + i * 0.5) % 1;
      const far = r * (1 + k * 1.1);
      const wide = r * (0.9 + k * 0.9);
      const [mx, my] = [c.x + ux * far, c.y + uy * far];
      for (const side of [-1, 1])
        v.tube(
          mx,
          my,
          mx - uy * side * wide - ux * wide * 0.5,
          my + ux * side * wide - uy * wide * 0.5,
          r * 0.12 * (1 - k),
          PULSE,
          1 - k,
          i * 0.4,
          VOLUME.spark,
        );
    }
    return true;
  }
  // The Siege Protocol shell: a steel slug wrapped in fire, on a long burning wake.
  const r = radius;
  v.light(c.x, c.y, r * 4, SHELL_FIRE, 0.6);
  v.tube(c.x - ux * r * 5.5, c.y - uy * r * 5.5, c.x, c.y, r * 0.9, SHELL_FIRE, 1, 0.2, VOLUME.jet);
  comet(v, c.x, c.y, r * 1.2, -ux, -uy, 4, SHELL_FIRE, 1, 0.61);
  v.add(VOLUME.orb, c.x, c.y, r * 0.62, r * 0.62, SHELL_STEEL, 1, 0.3);
  return true;
}

const PULSE = { deep: 0x0d3f86, hot: 0x3aa0ff, core: 0xdff4ff } as const;
const SHELL_FIRE = { deep: 0xd8420c, hot: 0xff7a1a, core: 0xffe9b0 } as const;
const ARC = { deep: 0x8a3208, hot: 0xffb455, bright: 0xffd9a0, core: 0xffffff } as const;
const SHELL_STEEL = { deep: 0x2a2c33, hot: 0x7d838f, core: 0xf2f5fa } as const;

/** The wake of a cannon shell, metres on the floor: from the muzzle to where the shell was last seen, `ageS` since. */
export interface ShellWake {
  readonly x0: number;
  readonly y0: number;
  x1: number;
  y1: number;
  ageS: number;
}

/** How long the muzzle blast and the burning wake take to fade, seconds. */
export const WAKE_S = 0.55;

/** The cannon's muzzle blast and the burning air its shell leaves behind, breaking up into smoke. */
export function drawShellWake(v: VolumeLayer, w: ShellWake): void {
  const k = w.ageS / WAKE_S;
  const a = iso(w.x0, w.y0, 1.1);
  const b = iso(w.x1, w.y1, 1.1);
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const [ux, uy] = [(b.x - a.x) / len, (b.y - a.y) / len];
  const m = { x: a.x + ux * 1.25, y: a.y + uy * 1.25 };
  const hot = Math.max(0, 1 - k * 2.2);
  v.light(m.x, m.y, 2.6 * (1 - k), SHELL_FIRE, hot);
  if (hot > 0 && len > 1.4) {
    v.add(
      VOLUME.laser,
      (m.x + b.x) / 2,
      (m.y + b.y) / 2,
      Math.hypot(b.x - m.x, b.y - m.y) / 2,
      0.34,
      SHELL_FIRE,
      1,
      0.2,
      Math.min(1, k * 2.2),
      Math.atan2(uy, ux),
    );
  }
  const puffs = Math.min(9, Math.floor(len / 0.9));
  for (let i = 1; i <= puffs; i++) {
    const u = i / (puffs + 1);
    const r = (0.14 + 0.2 * k) * (0.8 + 0.4 * Math.sin(i * 2.7));
    v.add(
      VOLUME.gas,
      m.x + (b.x - m.x) * u,
      m.y + (b.y - m.y) * u - k * 0.25,
      r,
      r,
      SOOT,
      0.7 * (1 - k),
      i * 0.31,
      0.2 + k * 0.7,
    );
  }
  // Fire thrown forward out of the barrels in a cone, and a ball of it at the mouth.
  const grow = 1 - (1 - Math.min(1, k * 1.8)) ** 3;
  for (const s of [-1, 0, 1]) {
    const an = Math.atan2(uy, ux) + s * 0.42;
    const l = (s === 0 ? 1.9 : 1.15) * (0.5 + 0.5 * grow);
    v.tube(
      m.x,
      m.y,
      m.x + Math.cos(an) * l,
      m.y + Math.sin(an) * l,
      0.4 * hot,
      SHELL_FIRE,
      hot,
      0.3 + s * 0.2,
      VOLUME.jet,
    );
  }
  const r = 0.45 + 0.35 * grow;
  v.add(VOLUME.blast, m.x, m.y, r, r, SHELL_FIRE, 1 - k * k, 0.4, 0.15 + 0.85 * k);
}

/** The line Siege Protocol is about to fire along, brightening and narrowing onto the target as the charge builds. */
export function drawSiegeCharge(f: Graphics, v: VolumeLayer, c: SiegeCharge, t: number): void {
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
    f.moveTo(c.x + ux * a, c.y + uy * a)
      .lineTo(c.x + ux * b, c.y + uy * b)
      .stroke({ width: 0.04 + 0.05 * c.k, color: 0xffb455, alpha: 0.25 + 0.55 * c.k, cap: 'round' });
  }
  // Power gathers at the mouths of the cannons: their light swells, sparks are drawn in, and near the end it spills forward along the line.
  const h = iso(c.hand.x, c.hand.y, c.hand.z);
  const [ax, ay] = [iso(ux, uy, 0).x, iso(ux, uy, 0).y];
  const far = Math.hypot(ax, ay) || 1;
  const barrel = 0.35 + 0.7 * c.k;
  const m = { x: h.x + (ax / far) * barrel, y: h.y + (ay / far) * barrel };
  const beat = 0.9 + 0.1 * Math.sin(t * 34);
  v.light(m.x, m.y, (0.4 + 1.1 * c.k) * beat, SHELL_FIRE, 0.35 + 0.5 * c.k);
  const n = Math.round(5 + 9 * c.k);
  for (let i = 0; i < n; i++) {
    const u = (t * (1.2 + 1.6 * c.k) + i * 0.618) % 1;
    const a = i * 2.4;
    const out = (1 - u) * (0.55 + 0.5 * c.k);
    const s = 0.05 * (0.5 + 0.5 * u);
    v.add(
      VOLUME.mote,
      m.x + Math.cos(a) * out,
      m.y + Math.sin(a) * out * 0.8,
      s * 0.6,
      s,
      SHELL_FIRE,
      u,
      i * 0.13,
      0,
      a,
    );
  }
  if (c.k > 0.75) {
    const k = (c.k - 0.75) / 0.25;
    v.tube(
      m.x,
      m.y,
      m.x + (ax / far) * 1.4 * k,
      m.y + (ay / far) * 1.4 * k,
      0.12 * k * beat,
      SHELL_FIRE,
      k,
      0.4,
      VOLUME.spark,
    );
  }
}

/** A Rocket Fist on its way: from the shoulder at (x, y, z), `extentM` out along `dir`. */
export interface RocketFist {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** His own elbow and hand: the steel arm runs out of that forearm. */
  readonly elbow: { readonly x: number; readonly y: number; readonly z: number };
  readonly hand: { readonly x: number; readonly y: number; readonly z: number };
  readonly dirX: number;
  readonly dirY: number;
  readonly extentM: number;
}

/** Rocket Fist: a gauntlet driven out of his forearm on a telescoping steel arm, each section thinner than the last, fire roaring out behind the knuckles. */
export function drawRocketFist(g: Graphics, v: VolumeLayer, fs: RocketFist, t: number): void {
  const a = iso(fs.hand.x, fs.hand.y, fs.hand.z);
  const far = iso(fs.x + fs.dirX * fs.extentM, fs.y + fs.dirY * fs.extentM, fs.z);
  // Until it has outrun his own arm it sits on his hand.
  const blow = isoAngle({ x: fs.dirX, y: fs.dirY });
  const out = (far.x - a.x) * Math.cos(blow) + (far.y - a.y) * Math.sin(blow) > 0.1;
  const b = out ? far : a;
  const ang = out ? Math.atan2(b.y - a.y, b.x - a.x) : blow;
  const [ux, uy] = [Math.cos(ang), Math.sin(ang)];
  /** A point `d` ahead of `o` along the blow and `s` to its side. */
  const q = (o: Point, d: number, s: number): Point => ({ x: o.x + ux * d - uy * s, y: o.y + uy * d + ux * s });
  const flat = (...p: Point[]): number[] => p.flatMap((c) => [c.x, c.y]);
  // Lit from above on screen whichever way he punches.
  const up = ux >= 0 ? -1 : 1;
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  // His forearm is the housing: steel plates over it from below the elbow to the wrist, wider toward the mouth the arm slides out of.
  const el = iso(fs.elbow.x, fs.elbow.y, fs.elbow.z);
  const fl = Math.hypot(a.x - el.x, a.y - el.y) || 1;
  const [hx, hy] = [(a.x - el.x) / fl, (a.y - el.y) / fl];
  const h = (d: number, s: number): Point => ({ x: el.x + hx * d - hy * s, y: el.y + hy * d + hx * s });
  const [h0, h1] = [fl * 0.22, fl + 0.05];
  const shell = [h(h0, -0.07), h(h1 - 0.06, -0.115), h(h1, -0.1), h(h1, 0.1), h(h1 - 0.06, 0.115), h(h0, 0.07)];
  g.poly(flat(...shell)).fill(STEEL);
  g.poly(flat(h(h0, up * 0.07), h(h1 - 0.06, up * 0.115), h(h1 - 0.06, up * 0.04), h(h0, up * 0.025))).fill(
    STEEL_LIGHT,
  );
  g.poly(flat(h(h0, -up * 0.07), h(h1 - 0.06, -up * 0.115), h(h1 - 0.06, -up * 0.05), h(h0, -up * 0.03))).fill(
    STEEL_DARK,
  );
  g.poly(flat(...shell)).stroke({ width: 0.028, color: OUTLINE, join: 'round' });
  g.poly(flat(h(fl * 0.45, -0.02), h(fl * 0.8, -0.02), h(fl * 0.8, 0.02), h(fl * 0.45, 0.02))).fill(CORE_HOT);
  if (len > 0.12) {
    const parts = 4;
    for (let i = parts - 1; i >= 0; i--) {
      const o = q(a, (len * i) / parts, 0);
      const w = 0.085 - i * 0.012;
      const l = len / parts + 0.04;
      g.poly(flat(q(o, 0, -w), q(o, l, -w), q(o, l, w), q(o, 0, w))).fill(STEEL);
      g.poly(flat(q(o, 0, up * w), q(o, l, up * w), q(o, l, up * w * 0.35), q(o, 0, up * w * 0.35))).fill(STEEL_LIGHT);
      g.poly(flat(q(o, 0, -up * w), q(o, l, -up * w), q(o, l, -up * w * 0.3), q(o, 0, -up * w * 0.3))).fill(STEEL_DARK);
      g.poly(flat(q(o, 0, -w), q(o, l, -w), q(o, l, w), q(o, 0, w))).stroke({
        width: 0.026,
        color: OUTLINE,
        join: 'round',
      });
      // The collar it slides out of.
      const c = w + 0.022;
      g.poly(flat(q(o, -0.03, -c), q(o, 0.05, -c), q(o, 0.05, c), q(o, -0.03, c)))
        .fill(STEEL_DARK)
        .stroke({ width: 0.024, color: OUTLINE, join: 'round' });
    }
    // Two exhausts either side of the wrist, burning back along the arm.
    const burn = Math.min(1, len / 0.8) * (0.9 + 0.1 * Math.sin(t * 43));
    v.light(b.x, b.y, 1.1, SHELL_FIRE, 0.45 * burn);
    for (const side of [-1, 1]) {
      const o = q(b, -0.16, side * 0.15);
      const e = q(o, -0.75 * burn, side * 0.07);
      v.tube(e.x, e.y, o.x, o.y, 0.13, SHELL_FIRE, 1, 0.3 + side * 0.2, VOLUME.comet);
    }
  }
  // The gauntlet: cuff, back of the hand, four knuckle plates and a thumb.
  const cuff = [q(b, -0.2, -0.13), q(b, -0.04, -0.17), q(b, -0.04, 0.17), q(b, -0.2, 0.13)];
  g.poly(flat(...cuff))
    .fill(STEEL_DARK)
    .stroke({ width: 0.03, color: OUTLINE, join: 'round' });
  const hand = [
    q(b, -0.06, -0.17),
    q(b, 0.12, -0.2),
    q(b, 0.2, -0.14),
    q(b, 0.2, 0.14),
    q(b, 0.12, 0.2),
    q(b, -0.06, 0.17),
  ];
  g.poly(flat(...hand)).fill(STEEL);
  g.poly(
    flat(
      q(b, -0.06, up * 0.17),
      q(b, 0.12, up * 0.2),
      q(b, 0.2, up * 0.14),
      q(b, 0.14, up * 0.05),
      q(b, -0.06, up * 0.06),
    ),
  ).fill(STEEL_LIGHT);
  g.poly(
    flat(
      q(b, -0.06, -up * 0.17),
      q(b, 0.12, -up * 0.2),
      q(b, 0.2, -up * 0.14),
      q(b, 0.12, -up * 0.09),
      q(b, -0.06, -up * 0.08),
    ),
  ).fill(STEEL_DARK);
  g.poly(flat(...hand)).stroke({ width: 0.032, color: OUTLINE, join: 'round' });
  for (let i = 0; i < 4; i++) {
    const s = -0.135 + i * 0.09;
    const plate = [q(b, 0.15, s - 0.04), q(b, 0.27, s - 0.034), q(b, 0.27, s + 0.034), q(b, 0.15, s + 0.04)];
    g.poly(flat(...plate))
      .fill(i * up > 1.5 * up ? STEEL_DARK : NEAR)
      .stroke({ width: 0.024, color: OUTLINE, join: 'round' });
  }
  // The core in the back of the hand.
  const core = q(b, 0.03, up * 0.02);
  g.circle(core.x, core.y, 0.055).fill(CORE_HOT).stroke({ width: 0.024, color: OUTLINE });
  g.circle(core.x, core.y, 0.028).fill(0xfff1d6);
}

/** The Attack Drone as the ability world reports it: `k` is its durability left, `aim` the way its gun points on the floor. */
export interface DroneView {
  readonly x: number;
  readonly y: number;
  readonly ageS: number;
  readonly k: number;
  readonly aimX: number;
  readonly aimY: number;
}

/** How high the drone hovers, metres: clear of its owner's head and health bar. */
const DRONE_Z = 2.72;

/** The Attack Drone: an armoured hull between four ducted rotors, one eye that follows its target, a gun slung underneath and two small thrusters. */
export function drawDrone(f: Graphics, g: Graphics, v: VolumeLayer, d: DroneView, t: number): void {
  const floor = iso(d.x, d.y, 0);
  f.ellipse(d.x, d.y, 0.34, 0.34).fill({ color: 0x000000, alpha: 0.24 });
  // It climbs out of his hand, then hangs there swaying.
  const rise = 1 - (1 - Math.min(1, d.ageS / 0.6)) ** 3;
  const y = floor.y - (1.3 + (DRONE_Z - 1.3) * rise) + Math.sin(d.ageS * 3) * 0.05;
  const a = isoAngle({ x: d.aimX, y: d.aimY });
  const [ax, ay] = [Math.cos(a), Math.sin(a)];
  const roll = Math.sin(d.ageS * 1.7) * 0.05 + ax * 0.09;
  const [co, si] = [Math.cos(roll), Math.sin(roll)];
  const q = (px: number, py: number): Point => ({ x: floor.x + px * co - py * si, y: y + px * si + py * co });
  const flat = (...p: Point[]): number[] => p.flatMap((c) => [c.x, c.y]);
  const steel =
    d.k > 0.35 ? { lit: STEEL_LIGHT, mid: STEEL, dark: STEEL_DARK } : { lit: 0xb79a86, mid: 0x6d5548, dark: 0x3d2f2a };
  /** A ducted rotor at (px, py), `r` across: a shaded ring round a blur of blades. */
  const rotor = (px: number, py: number, r: number): void => {
    const c = q(px, py);
    g.ellipse(c.x, c.y + 0.05, r, r * 0.42).fill(OUTLINE);
    g.ellipse(c.x, c.y, r, r * 0.42)
      .fill(steel.dark)
      .stroke({ width: 0.03, color: OUTLINE });
    g.ellipse(c.x, c.y, r * 0.8, r * 0.32).fill(0x1d2026);
    for (let i = 0; i < 2; i++) {
      const s = t * 46 + px * 9 + i * Math.PI * 0.5;
      const [bx, by] = [Math.cos(s) * r * 0.78, Math.sin(s) * r * 0.31];
      g.moveTo(c.x - bx, c.y - by)
        .lineTo(c.x + bx, c.y + by)
        .stroke({ width: 0.035, color: 0xc9ced8, alpha: 0.6 });
    }
    g.ellipse(c.x, c.y, r * 0.93, r * 0.39).stroke({ width: 0.018, color: steel.lit, alpha: 0.8 });
    g.circle(c.x, c.y, 0.028).fill(steel.lit);
  };
  const arm = (px: number, py: number): void => {
    const [b, e] = [q(px * 0.3, py * 0.3), q(px, py)];
    g.moveTo(b.x, b.y).lineTo(e.x, e.y).stroke({ width: 0.09, color: OUTLINE, cap: 'round' });
    g.moveTo(b.x, b.y).lineTo(e.x, e.y).stroke({ width: 0.045, color: steel.mid, cap: 'round' });
  };
  v.light(floor.x, y + 0.1, 0.7, SHELL_FIRE, 0.2);
  for (const s of [-1, 1]) {
    const j = q(s * 0.13, 0.13);
    v.tube(
      j.x,
      j.y + 0.2 + 0.04 * Math.sin(t * 31 + s),
      j.x,
      j.y,
      0.055,
      SHELL_FIRE,
      0.95,
      0.5 + s * 0.2,
      VOLUME.comet,
    );
  }
  for (const s of [-1, 1]) {
    arm(s * 0.36, -0.13);
    rotor(s * 0.36, -0.13, 0.15);
  }
  // The gun hangs under the hull and turns with the eye.
  const root = q(0, 0.13);
  const tip = { x: root.x + ax * 0.32, y: root.y + ay * 0.32 };
  g.moveTo(root.x, root.y).lineTo(tip.x, tip.y).stroke({ width: 0.11, color: OUTLINE, cap: 'round' });
  g.moveTo(root.x, root.y).lineTo(tip.x, tip.y).stroke({ width: 0.06, color: steel.mid, cap: 'round' });
  g.circle(tip.x, tip.y, 0.03).fill(CORE_HOT);
  const hull = [
    q(-0.2, -0.06),
    q(-0.12, -0.15),
    q(0.12, -0.15),
    q(0.2, -0.06),
    q(0.16, 0.08),
    q(0.07, 0.14),
    q(-0.07, 0.14),
    q(-0.16, 0.08),
  ];
  g.poly(flat(...hull)).fill(steel.mid);
  g.poly(flat(hull[0]!, hull[1]!, hull[2]!, hull[3]!, q(0.1, -0.05), q(-0.1, -0.05))).fill(steel.lit);
  g.poly(flat(hull[3]!, hull[4]!, hull[5]!, q(0.04, 0.04), q(0.1, -0.05))).fill(steel.dark);
  g.poly(flat(...hull)).stroke({ width: 0.032, color: OUTLINE, join: 'round' });
  g.poly(flat(q(-0.035, -0.15), q(0.035, -0.15), q(0.028, -0.05), q(-0.028, -0.05))).fill(CORE_HOT);
  const eye = q(ax * 0.05, 0.02 + ay * 0.03);
  g.circle(eye.x, eye.y, 0.07).fill(0x15171c).stroke({ width: 0.02, color: OUTLINE });
  g.circle(eye.x + ax * 0.02, eye.y + ay * 0.02, 0.042).fill(CORE_HOT);
  g.circle(eye.x + ax * 0.03 - 0.01, eye.y + ay * 0.03 - 0.012, 0.018).fill(0xfff1d6);
  v.light(eye.x, eye.y, 0.26, SHELL_FIRE, 0.55);
  for (const s of [-1, 1]) {
    arm(s * 0.42, 0.06);
    rotor(s * 0.42, 0.06, 0.17);
  }
  if (d.k < 0.5) {
    const hole = q(0.1, -0.08);
    for (let i = 0; i < 2; i++) {
      const u = (t * 0.9 + i * 0.5) % 1;
      v.add(
        VOLUME.gas,
        hole.x + u * 0.08,
        hole.y - u * 0.5,
        0.08 + 0.14 * u,
        0.08 + 0.14 * u,
        SOOT,
        0.8 * (1 - u),
        i * 0.4,
        u * 0.5,
      );
    }
  }
}

const SOOT = { deep: 0x2a2a30, hot: 0x5a5a63, core: 0x9a9aa4 } as const;
