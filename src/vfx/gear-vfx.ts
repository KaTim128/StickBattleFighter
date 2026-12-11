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
  /** The line is locked: its last moments, the only warning (it is shown only then). */
  readonly locked: boolean;
  /** How far through the locked window it is, 0..1 (0 until it locks). */
  readonly lockK: number;
  /** How far through the charge or the laser it is, 0..1; was the warning line */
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

/** Pylon proportions, metres: the armoured plinth, the tower (hexagonal, tapering) with its turning ring, and the emitter head on top. */
const PLINTH_R = 0.62;
const TOWER_R0 = 0.42;
const TOWER_R1 = 0.27;
const TOWER_H = 1.55;
const RING_Z = 1.0;
const HEAD_Z = 1.75;

const NEAR = 0x7b8596;
const FAR = 0x3a404b;
const PANEL = 0x586070;
const CORE_COLD = 0x3aa0ff;
const CORE_HOT = 0xff7a1a;

const hex = (n: number): number[] => Array.from({ length: n }, (_, i) => (i / n) * Math.PI * 2 + Math.PI / 6);

/**
 * Laser Pylons (owner, 14/12/2026): a real 2.5D machine. An armoured plinth with hazard stripes and splayed hydraulic feet; a tapering hexagonal tower whose
 * left faces catch the light and right faces fall into shade, with panel seams, vents and glowing conduits that pulse upward as it charges; a gyro ring
 * that turns faster and brighter; and a rotating emitter head with a barrel that swings toward its opponent, charging fins that open round a swelling energy
 * core, and arcs jumping between the prongs near full charge. The soft shadow and the pool of core light fall on the floor layer `f`; the line and the laser
 * go to the air layer `g`; the body goes into `layerFor(at)`, a layer sorted among the fighters and furniture at the pylon's own depth, so a table in front
 * of it covers it and one behind it does not.
 */
export function drawPylons(
  f: Graphics,
  g: Graphics,
  pylons: readonly PylonView[],
  t: number,
  layerFor: (at: Point) => Graphics = () => g,
): void {
  for (const v of [...pylons].sort((a, b) => a.y - b.y)) {
    const body = layerFor(v);
    const fall = Math.max(0, Math.min(1, v.z / 9));
    const stand = Math.max(0.05, v.standK);
    const charge = v.laser === 'aim' ? v.laserK : v.laser === 'fire' ? 1 : 0;
    const glow =
      v.laser === 'fire' ? 1 : v.laser === 'aim' ? 0.2 + 0.8 * charge * charge : 0.15 + 0.06 * Math.sin(t * 2 + v.x);
    const ground = iso(v.x, v.y, 0);
    // Light comes from the upper left: the shadow falls toward the lower right, longer for the tall tower.
    const sh = iso(v.x + 0.7, v.y + 0.5, 0);
    f.ellipse(sh.x, sh.y, 1.0 * (1 - fall * 0.6), 0.38 * (1 - fall * 0.6)).fill({
      color: 0x000000,
      alpha: 0.28 * (1 - fall),
    });
    f.ellipse(ground.x, ground.y, 0.8, 0.3).fill({ color: 0x000000, alpha: 0.2 * (1 - fall) });
    // Core light spilling onto the floor, growing with the charge.
    if (fall < 0.3) {
      f.ellipse(ground.x, ground.y, 1.0 + 1.6 * glow, 0.42 + 0.7 * glow).fill({
        color: CORE_HOT,
        alpha: 0.05 + 0.13 * glow,
      });
      f.ellipse(ground.x, ground.y, 0.6 + 0.8 * glow, 0.25 + 0.35 * glow).fill({
        color: 0xffd9a0,
        alpha: 0.06 + 0.1 * glow,
      });
    }
    if (v.laser !== 'idle') drawPylonLine(f, g, v, t);
    const z0 = v.z;
    const at = (dx: number, dy: number, z: number): Point => iso(v.x + dx, v.y + dy, z0 + z * stand);
    // A streak above a falling pylon.
    if (v.z > 0.3) {
      const top = at(0, 0, HEAD_Z);
      g.moveTo(top.x, top.y)
        .lineTo(top.x, top.y - 2.6)
        .stroke({ width: 0.16, color: 0xfff1d6, alpha: 0.35, cap: 'round' });
    }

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
    body
      .poly(ringPts.flatMap((p) => [p.x, p.y]))
      .stroke({ width: 0.028, color: STEEL_LIGHT, alpha: 0.6, join: 'round' });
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
      const tip = at(
        Math.cos(a) * (0.42 + 0.14 * open),
        Math.sin(a) * (0.42 + 0.14 * open),
        HEAD_Z + 0.3 + 0.12 * open,
      );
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
    g.circle(core.x, core.y - 0.04, 0.5 + 0.9 * glow).fill({ color: coreColour, alpha: 0.06 + 0.14 * glow });

    if (v.hurtS < 0.15)
      body.circle(core.x, core.y + 0.6, 0.9).fill({ color: 0xffffff, alpha: 0.3 * (1 - v.hurtS / 0.15) });
    // Damage: sparks and smoke at half strength, and a health bar over it once it is hurt.
    if (v.hpK < 0.5) {
      body
        .circle(core.x + 0.12, core.y - 0.35 - ((t * 0.7) % 0.4), 0.08 + 0.03 * Math.sin(t * 20))
        .fill({ color: 0x55555c, alpha: 0.55 });
      if (Math.sin(t * 30 + v.x * 7) > 0.4)
        body.circle(core.x - 0.12, core.y - 0.05, 0.04).fill({ color: 0xffd9a0, alpha: 0.9 });
    }
    if (v.hpK < 0.999 && v.z < 0.1) {
      const bar = iso(v.x, v.y, HEAD_Z + 0.85);
      body.rect(bar.x - 0.45, bar.y, 0.9, 0.09).fill({ color: 0x000000, alpha: 0.6 });
      body
        .rect(bar.x - 0.43, bar.y + 0.02, 0.86 * v.hpK, 0.05)
        .fill(v.hpK > 0.5 ? 0x6fdc6f : v.hpK > 0.25 ? 0xffc04d : 0xff5a4d);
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
    // While it charges the line is not shown: only the last moments warn (a split second to get out of the way).
    if (!v.locked) return;
    const lk = v.lockK;
    // The line the laser will follow: a bright stripe, dashes racing to the end, hotter as the moment comes.
    const half = w * (1.1 - 0.3 * lk) * 0.5;
    f.poly([
      v.x + ux * 0.4 + px * half,
      v.y + uy * 0.4 + py * half,
      v.endX + px * half,
      v.endY + py * half,
      v.endX - px * half,
      v.endY - py * half,
      v.x + ux * 0.4 - px * half,
      v.y + uy * 0.4 - py * half,
    ]).fill({ color: 0xff7a1a, alpha: 0.25 + 0.4 * lk });
    const shift = (t * (4 + 14 * lk)) % 1.7;
    for (let s = -shift; s < len; s += 1.7) {
      const a = Math.max(0.4, s);
      const b = Math.min(len, s + 0.8);
      if (b <= a) continue;
      const p = iso(v.x + ux * a, v.y + uy * a, 0.02);
      const q = iso(v.x + ux * b, v.y + uy * b, 0.02);
      f.moveTo(p.x, p.y)
        .lineTo(q.x, q.y)
        .stroke({ width: 0.05 + 0.05 * lk, color: 0xffb455, alpha: 0.6 + 0.4 * lk, cap: 'round' });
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
  const a = iso(v.x + ux * 0.4, v.y + uy * 0.4, HEAD_Z);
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
  if (id === 'siege-protocol') {
    // The Siege Protocol shell: a long white-hot streak with a hard core and a blue-white shock front, trailing an orange wake.
    const r = p.def.delivery.type === 'projectile' ? p.def.delivery.radiusM : 0.5;
    const ux = Math.cos(dir);
    const uy = Math.sin(dir);
    p.trail.forEach((q, i) => {
      const k = (i + 1) / (p.trail.length + 1);
      const tc = P(q.x, q.y, p.z ?? 1.05);
      g.circle(tc.x, tc.y, r * 1.1 * k).fill({ color: 0xff7a1a, alpha: 0.35 * k });
    });
    const tail = P(p.x - ux * 2.4, p.y - uy * 2.4, p.z ?? 1.05);
    g.moveTo(tail.x, tail.y)
      .lineTo(c.x, c.y)
      .stroke({ width: r * 1.6, color: 0xff7a1a, alpha: 0.4, cap: 'round' });
    g.moveTo(tail.x, tail.y)
      .lineTo(c.x, c.y)
      .stroke({ width: r * 0.9, color: 0xffb455, alpha: 0.8, cap: 'round' });
    g.moveTo(tail.x, tail.y)
      .lineTo(c.x, c.y)
      .stroke({ width: r * 0.4, color: 0xffffff, alpha: 1, cap: 'round' });
    g.circle(c.x, c.y, r * 1.5).fill({ color: 0xeaf8ff, alpha: 0.35 });
    g.circle(c.x, c.y, r * 0.8).fill({ color: 0xffffff, alpha: 1 });
    const ph = (t * 6) % 1;
    g.ellipse(c.x + ux * r * 0.6, c.y + uy * r * 0.35, r * (0.5 + ph) * 0.5, r * (0.5 + ph)).stroke({
      width: 0.05,
      color: 0xeaf8ff,
      alpha: (1 - ph) * 0.9,
    });
    return true;
  }
  return false;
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
