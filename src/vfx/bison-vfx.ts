import type { Graphics } from 'pixi.js';
import type { Bull } from '../abilities/ink-world';
import { smoothPath } from '../rendering/ink-parts';
import { SHADOW, SOFT_CAST } from '../rendering/painted-light';

type Point = { x: number; y: number };
type Project = (x: number, y: number, z?: number) => Point;
type Local = readonly [number, number, number?]; // forward, height, side (metres, in the bison's own frame)
type Solid = { x: number; y: number; z: number };

/**
 * Kahrok's Ancient Bison (owner, 21/12/2026). Its own animal, not the ink bull recoloured: a huge shoulder hump with the whole weight of the body piled
 * forward over short, thick front legs, a shaggy mane running from hump to chest, a big broad head carried low with a bearded chin and short, thick horns curving up and
 * in, a lighter rump and thin hind legs, and red war-paint slashes across the flank. Golden-brown fur over dark brown shade.
 *
 * It prepares before it charges: it rises out of a burst of dust, drops its head and bends its front knees, scrapes with a front hoof and snorts, then sinks onto its
 * haunches (the weight shifts back) for a beat and drives forward. In the charge the shoulders roll, the front legs stamp, the head swings low, and after a heavy blow the
 * speed dips and the head tosses up before it builds again.
 */
const DARK = 0x1c1108;
const SHADE = 0x2a1409;
const FUR = 0x50290e;
const GOLD = 0x744316;
const LIT = 0xa8742c;
const MANE = 0x40200b;
const HORN = 0xf0e0b0;
const HORN_TIP = 0x7a6a48;
const PAINT = 0xcc2418;
/** The trunk's cross-sections along the spine: forward, centre height, half height, half width. */
const PROFILE: readonly (readonly [number, number, number, number])[] = [
  [-1.4, 1.05, 0.26, 0.3],
  [-1.2, 1.06, 0.38, 0.42],
  [-0.85, 1.04, 0.48, 0.5],
  [-0.4, 1.06, 0.55, 0.55],
  [0.1, 1.18, 0.7, 0.6],
  [0.45, 1.3, 0.85, 0.62],
  [0.8, 1.28, 0.82, 0.6],
  [1.05, 1.18, 0.72, 0.55],
  [1.25, 1.12, 0.55, 0.47],
];
const widthAt = (fw: number): number => {
  for (let i = 0; i < PROFILE.length - 1; i++) {
    const [f0, , , w0] = PROFILE[i]!;
    const [f1, , , w1] = PROFILE[i + 1]!;
    if (fw >= f0 && fw <= f1) return w0 + ((w1 - w0) * (fw - f0)) / (f1 - f0);
  }
  return 0.4;
};
/** The trunk's centre height, half height and half width at `fw` along the spine. */
const sectionAt = (fw: number): readonly [number, number, number] => {
  for (let i = 0; i < PROFILE.length - 1; i++) {
    const [f0, c0, h0, w0] = PROFILE[i]!;
    const [f1, c1, h1, w1] = PROFILE[i + 1]!;
    if (fw < f0 || fw > f1) continue;
    const u = (fw - f0) / (f1 - f0);
    return [c0 + (c1 - c0) * u, h0 + (h1 - h0) * u, w0 + (w1 - w0) * u];
  }
  return [1.1, 0.4, 0.4];
};
/**
 * The coat (owner, 22/12/2026: fur in layers that lie the way a coat grows). Locks rooted on the hide, laid out once: rows from the spine down to the belly,
 * each pointing back and down, short and sleek over the rump, long and ragged over the hump and shoulders.
 */
const FUR_LOCKS: readonly { fw: number; around: number; long: number; wide: number; colour: number }[] = [
  0.18, 0.52, 0.9, 1.3, 1.72, 2.1,
].flatMap((around, row) =>
  Array.from({ length: 14 }, (_, i) => {
    const jitter = ((row * 7 + i * 13) % 10) / 10;
    const fw = -1.22 + i * 0.175 + (row % 2) * 0.08 + (jitter - 0.5) * 0.07;
    const shaggy = fw > 0.05 ? 1 : 0;
    const tones = row < 2 ? [LIT, GOLD] : row < 4 ? [GOLD, FUR] : [FUR, DARK];
    return {
      fw,
      around: around + (jitter - 0.5) * 0.18,
      long: 0.16 + shaggy * 0.14 + jitter * 0.08,
      wide: 0.055 + shaggy * 0.03,
      colour: tones[(i + row) % 2]!,
    };
  }),
);
/** Unit circle, sampled once: every ellipse outline is this scaled and turned. */
const ROUND: readonly number[] = Array.from({ length: 16 }, (_, k) => [
  Math.cos((k / 16) * Math.PI * 2),
  Math.sin((k / 16) * Math.PI * 2),
]).flat();
const clamp01 = (k: number): number => Math.max(0, Math.min(1, k));
const ease = (k: number): number => k * k * (3 - 2 * k);

function strip(g: Graphics, pts: readonly Point[], widths: readonly number[], colour: number, alpha: number): void {
  if (pts.length < 2 || alpha <= 0.01) return;
  const sm = smoothPath(pts, widths);
  const left: Point[] = [];
  const right: Point[] = [];
  for (let i = 0; i < sm.pts.length; i++) {
    const a = sm.pts[Math.max(0, i - 1)]!;
    const b = sm.pts[Math.min(sm.pts.length - 1, i + 1)]!;
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const w = (sm.widths[Math.min(i, sm.widths.length - 1)] ?? 0.05) / 2;
    left.push({ x: sm.pts[i]!.x - ((b.y - a.y) / l) * w, y: sm.pts[i]!.y + ((b.x - a.x) / l) * w });
    right.push({ x: sm.pts[i]!.x + ((b.y - a.y) / l) * w, y: sm.pts[i]!.y - ((b.x - a.x) / l) * w });
  }
  g.poly([...left, ...right.reverse()].flatMap((p) => [p.x, p.y])).fill({ color: colour, alpha });
}

/** An oval on the floor, in map metres, `halfLength` along the heading and `halfWidth` across it: points for the floor layer. */
export function floorOval(
  x: number,
  y: number,
  hx: number,
  hy: number,
  halfLength: number,
  halfWidth: number,
): number[] {
  const points: number[] = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const along = Math.cos(a) * halfLength;
    const across = Math.sin(a) * halfWidth;
    points.push(x + hx * along - hy * across, y + hy * along + hx * across);
  }
  return points;
}

/** Where it is about to run: arrowheads along its arc, on the floor, while its head is down (owner, 23/12/2026). */
const WARN = { colour: 0xffb347, fromM: 1.8, stepM: 1.1, pastM: 3, halfM: 0.7, depthM: 0.45 } as const;

function warnPath(f: Graphics, b: Bull, alpha: number): void {
  const { curvature, markM } = b.arc;
  for (let s = WARN.fromM; s <= markM + WARN.pastM; s += WARN.stepM) {
    const h = b.heading + curvature * s;
    // A point of an arc: the chord to it has the mean of the two headings.
    const mid = b.heading + (curvature * s) / 2;
    const half = (curvature * s) / 2;
    const chord = Math.abs(half) < 1e-4 ? s : (s * Math.sin(half)) / half;
    const x = b.x + Math.cos(mid) * chord;
    const y = b.y + Math.sin(mid) * chord;
    const hx = Math.cos(h);
    const hy = Math.sin(h);
    const back = { x: x - hx * WARN.depthM, y: y - hy * WARN.depthM };
    f.poly([
      x,
      y,
      back.x - hy * WARN.halfM,
      back.y + hx * WARN.halfM,
      back.x + hx * 0.2,
      back.y + hy * 0.2,
      back.x + hy * WARN.halfM,
      back.y - hx * WARN.halfM,
    ]).fill({ color: WARN.colour, alpha: (s > markM ? 0.28 : 0.55) * alpha });
  }
}

export function drawBison(f: Graphics, g: Graphics, P: Project, b: Bull, t: number): void {
  const spec = b.spec;
  const Z = spec.scale ?? 1;
  const hx = Math.cos(b.heading);
  const hy = Math.sin(b.heading);
  // It fades into view at the floor's edge and runs in; it is never drawn coming up through the floor.
  const fade = b.phase === 'fade' ? clamp01(b.phaseS / 0.8) : 0;
  const alpha = b.shown * (1 - fade);
  if (alpha <= 0.02) return;
  const pawing = b.phase === 'paw';
  const running = b.phase === 'charge' || b.phase === 'slow' || b.phase === 'form' || b.phase === 'turn';
  const sp = running ? clamp01(b.speed / spec.speedMps) : 0;
  const prep = pawing ? clamp01(b.phaseS / spec.pawS) : b.phase === 'turn' ? 0.2 : running ? 1 : 0; // head up as it walks round
  // Coil: in the last third of the paw it sinks back onto its haunches, ready to drive off.
  const coil = pawing ? ease(clamp01((prep - 0.62) / 0.38)) : 0;
  // Head and front end go down as it prepares; after a heavy blow in the charge (speed dipping) the head tosses up.
  const recoil =
    running && b.phase !== 'turn' && sp < 0.8 && b.ageS > spec.formS + spec.pawS + 1 ? (0.8 - sp) * 1.2 : 0;
  const stride = running ? b.gait * 0.9 : 0;
  // Over something small: the whole animal arcs up and down, nose first up then down, with its legs gathered under it.
  const air = spec.leap && b.leapM > 0 ? clamp01(1 - b.leapM / b.leapSpanM) : 0;
  const tuck = Math.sin(air * Math.PI);
  const lift = tuck * (spec.leap?.heightM ?? 0);
  const tip = Math.sin(air * Math.PI * 2) * 0.22;
  const bob = running ? Math.sin(stride * 2) * 0.07 * sp : pawing ? Math.sin(t * 5) * 0.02 : Math.sin(t * 2) * 0.015;
  const roll = running ? Math.sin(stride * 2 + 0.6) * 0.06 * sp : 0; // the hump rolls over the shoulders
  const dip = ease(clamp01(prep * 2)) * 0.22 * (1 - coil * 0.8); // front end drops as the head lowers
  const settle = coil * 0.2; // sinks onto the haunches
  /** A point of the bison's own frame as a place in the world (with the front-end dip and the lean into a corner). */
  const W = (fw0: number, z0: number, side0 = 0): Solid => {
    const fw = fw0 * Z * 0.8 + (pawing ? -coil * 0.18 : 0);
    // Pitch: the forehand sinks (dip) in proportion to how far forward the point is, the rump rises a touch.
    // The body's own movement fades out towards the floor, so the hooves stay planted however the trunk rocks; only a leap lifts them.
    const carried = clamp01(z0 / 0.6);
    const z =
      (z0 +
        carried *
          ((fw0 < -0.4 ? dip * 0.35 : 0) -
            dip * Math.max(0, fw0 + 0.3) * 0.7 -
            settle * (fw0 < 0 ? 1 : 0.3) +
            bob +
            roll * fw0 +
            tip * fw0)) *
        Z +
      lift;
    const lean = b.lean * 0.3 * z - b.lean * 0.1 * fw;
    const side = side0 * Z + lean;
    return { x: b.x + hx * fw - hy * side, y: b.y + hy * fw + hx * side, z: Math.max(0, z) };
  };
  const L = (fw: number, z: number, side = 0): Point => {
    const w = W(fw, z, side);
    return P(w.x, w.y, w.z);
  };
  /** A tapering ribbon through points of the body's frame (horns, tail, beard, mane tufts, war-paint). */
  const rib = (ctrl: readonly Local[], widths: readonly number[], colour: number, a = alpha): void =>
    strip(
      g,
      ctrl.map((c) => L(c[0], c[1], c[2] ?? 0)),
      widths.map((w) => w * Z),
      colour,
      a,
    );
  // Dust scraped up while it paws the ground, and kicked behind it as it runs.
  if (pawing) {
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + i * 0.7;
      const r = (1.1 + (i % 3) * 0.45) * Z;
      const q = P(b.x + Math.cos(a) * r, b.y + Math.sin(a) * r, 0.05 + ((i * 37) % 10) * 0.03);
      g.circle(q.x, q.y, (0.22 + (i % 4) * 0.07) * Z).fill({ color: 0xb59a6e, alpha: 0.24 * alpha });
    }
  }
  if (running && b.speed > 1) {
    for (let i = 0; i < Math.min(12, b.trail.length); i++) {
      const p = b.trail[Math.min(b.trail.length - 1, i * 2)]!;
      const k = i / 12;
      const q = P(p.x + (((i * 53) % 7) - 3) * 0.12, p.y + (((i * 31) % 7) - 3) * 0.12, 0.1 + k * 0.7);
      g.circle(q.x, q.y, (0.2 + k * 0.5) * Z).fill({ color: 0xb59a6e, alpha: 0.4 * (1 - k) * alpha });
    }
  }
  if (pawing && b.arc.locked) warnPath(f, b, alpha);
  // Its shadow lies under it, stretched the way it faces (the floor layer is drawn in map metres, not screen places).
  for (const [wide, dark] of SOFT_CAST)
    f.poly(floorOval(b.x, b.y, hx, hy, 1.75 * wide * Z, 0.85 * wide * Z)).fill({
      color: SHADOW,
      alpha: dark * 1.25 * alpha,
    });

  // Everything solid is built from 3D ellipsoids, so it has the same volume from every side (owner, 22/12/2026: flat cross-sections vanished when seen edge-on).
  // The camera-facing silhouette of each is worked out from the projection itself.
  const zero = P(b.x, b.y, 0);
  const axis = (x: number, y: number, z: number): Point => {
    const q = P(b.x + x, b.y + y, z);
    return { x: q.x - zero.x, y: q.y - zero.y };
  };
  const forward = axis(hx, hy, 0);
  const across = axis(-hy, hx, 0);
  const up = axis(0, 0, 1);
  /** One ellipsoid: centre in the body's frame, radii along the spine, across it and upright. */
  const solid = (
    fw: number,
    z: number,
    side: number,
    rf: number,
    rs: number,
    rz: number,
    colour: number,
    a = alpha,
  ) => {
    const c = L(fw, z, side);
    const xs = (rf * forward.x * Z) ** 2 + (rs * across.x * Z) ** 2 + (rz * up.x * Z) ** 2;
    const ys = (rf * forward.y * Z) ** 2 + (rs * across.y * Z) ** 2 + (rz * up.y * Z) ** 2;
    const xy =
      rf * rf * forward.x * forward.y * Z * Z + rs * rs * across.x * across.y * Z * Z + rz * rz * up.x * up.y * Z * Z;
    const mid = (xs + ys) / 2;
    const spread = Math.hypot((xs - ys) / 2, xy);
    const major = Math.sqrt(mid + spread);
    const minor = Math.sqrt(Math.max(0, mid - spread));
    const turn = Math.atan2(2 * xy, xs - ys) / 2;
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    const pts: number[] = [];
    for (let k = 0; k < ROUND.length; k += 2) {
      const u = ROUND[k]! * major;
      const v = ROUND[k + 1]! * minor;
      pts.push(c.x + u * cos - v * sin, c.y + u * sin + v * cos);
    }
    g.poly(pts).fill({ color: colour, alpha: a });
  };
  /** How near the camera a point of the body is: parts are painted back to front by this. */
  const depth = (fw: number, z: number, side = 0): number => {
    const w = W(fw, z, side);
    return w.x + w.y + w.z * 0.7;
  };
  /** Whether a surface facing this way (forward, side) is turned towards the camera: 1 full on, -1 away. */
  const facing = (fw: number, side: number): number => (hx * fw - hy * side + hy * fw + hx * side) * Math.SQRT1_2;
  const parts: { at: number; draw: () => void }[] = [];
  const bodyDepth = depth(0, 1.1);

  const leg = (fw: number, side: number, front: boolean, offs: number, paws: boolean): void => {
    const hipZ = front ? 1.05 : 1.0;
    let fx = fw;
    let fz = 0;
    let kneeFw = fw + (front ? 0.06 : -0.1);
    let kneeZ = hipZ * 0.5;
    if (pawing && front) {
      if (paws) {
        // One front hoof dragged back across the ground, again and again; the other knee is bent under the weight.
        const s = (t * 2.6) % 1;
        const back = s < 0.5 ? -0.6 * (s / 0.5) : -0.6 * (1 - (s - 0.5) / 0.5);
        fx = fw + 0.35 + back;
        fz = s < 0.5 ? 0.02 : 0.32 * Math.sin(((s - 0.5) / 0.5) * Math.PI);
        kneeFw = fw + 0.35;
        kneeZ = 0.62;
      } else {
        kneeFw = fw + 0.28;
        kneeZ = 0.5;
        fx = fw + 0.1;
      }
    } else if (running && b.speed > 0.6) {
      const c = ((((stride + offs) / (Math.PI * 2)) % 1) + 1) % 1;
      const reach = c < 0.55 ? 0.5 - (c / 0.55) * 1.0 : -0.5 + ease((c - 0.55) / 0.45) * 1.0;
      fx = fw + reach * (0.5 + 0.5 * sp);
      fz = c < 0.55 ? 0 : Math.sin(((c - 0.55) / 0.45) * Math.PI) * 0.42 * sp;
      kneeFw = (fw + fx) / 2 + (front ? 0.14 : -0.16);
      kneeZ = hipZ * 0.5 + fz * 0.5;
    }
    if (tuck > 0) {
      // In the air the forelegs fold under the chest and the hind legs trail, then reach down again to land.
      fx += ((front ? fw + 0.45 : fw - 0.45) - fx) * tuck;
      fz += (0.55 - fz) * tuck;
      kneeFw += ((front ? fw + 0.5 : fw - 0.12) - kneeFw) * tuck;
      kneeZ += ((front ? 0.72 : 0.68) - kneeZ) * tuck;
    }
    // Joints from the shoulder or haunch down to the fetlock: (forward, height, thickness). One tapering limb, so nothing comes apart as it moves.
    const joints: readonly (readonly [number, number, number])[] = front
      ? [
          [fw - 0.05, hipZ + 0.1, 0.3],
          [(fw + kneeFw) / 2 + 0.05, (hipZ + kneeZ) / 2 + 0.04, 0.24],
          [kneeFw, kneeZ, 0.15],
          [fx + 0.02, fz + 0.18, 0.11],
        ]
      : [
          [fw + 0.05, hipZ + 0.08, 0.33],
          [fw + 0.24, hipZ - 0.18, 0.23],
          [kneeFw - 0.18, kneeZ, 0.14],
          [fx + 0.02, fz + 0.18, 0.1],
        ];
    const balls: [number, number, number][] = [];
    for (let i = 0; i < joints.length - 1; i++) {
      const [f0, z0, r0] = joints[i]!;
      const [f1, z1, r1] = joints[i + 1]!;
      const n = Math.max(2, Math.ceil(Math.hypot(f1 - f0, z1 - z0) / (r1 * 0.6)));
      for (let k = 0; k <= n; k++) {
        const u = k / n;
        balls.push([f0 + (f1 - f0) * u, z0 + (z1 - z0) * u, r0 + (r1 - r0) * u]);
      }
    }
    const at = depth(fw, hipZ * 0.6, side);
    const near = at >= bodyDepth;
    parts.push({
      at,
      draw: () => {
        for (const [f0, z0, r] of balls) solid(f0, z0, side, r + 0.026, r + 0.026, r + 0.026, DARK);
        for (const [f0, z0, r] of balls) solid(f0, z0, side, r, r, r, z0 > kneeZ + 0.1 ? (near ? FUR : SHADE) : SHADE);
        // A lit swell of muscle high on the near limbs, and shaggy hair at the knee.
        if (near) solid(joints[0]![0], joints[0]![1] - 0.08, side, 0.2, 0.2, 0.2, GOLD, alpha * 0.8);
        // The forelegs wear long hair from elbow to knee; it swings with the leg.
        if (front) {
          solid(kneeFw - 0.04, kneeZ, side, 0.18, 0.17, 0.16, MANE);
          for (let i = 0; i < 4; i++) {
            const u = i / 3;
            const at0 = joints[0]![0] + (kneeFw - joints[0]![0]) * u;
            const z0 = hipZ - (hipZ - kneeZ) * u;
            rib(
              [
                [at0 - 0.1, z0 + 0.06, side],
                [at0 - 0.24, z0 - 0.1, side * 1.05],
                [at0 - 0.3, z0 - 0.24, side],
              ],
              [0.14, 0.09, 0.01],
              i % 2 ? MANE : FUR,
              alpha * 0.95,
            );
          }
        }
        // The fetlock tuft and the cloven hoof, flat on the ground.
        solid(fx + 0.01, fz + 0.2, side, 0.14, 0.13, 0.1, MANE);
        for (const d of [-0.06, 0.06]) {
          solid(fx + 0.08, fz + 0.07, side + d, 0.12, 0.07, 0.08, 0x120a05);
          solid(fx + 0.1, fz + 0.11, side + d, 0.07, 0.035, 0.028, 0x4a3b2c); // the light on the horny rim
        }
      },
    });
  };
  // The hoof nearer the camera is the one that scrapes the ground.
  const pawSide = hx - hy >= 0 ? 1 : -1;
  for (const side of [-0.4, 0.4]) {
    const near = side * pawSide > 0;
    leg(0.9, side, true, near ? 0 : 0.35, near);
    leg(-1.0, side, false, Math.PI * 0.7 + (near ? 0 : 0.35), false);
  }

  // The trunk: a small rump, a deep barrel, the huge hump over the shoulders and a deep chest dropping in front of the forelegs.
  const trunk: [number, number, number, number][] = [];
  for (let i = 0; i < PROFILE.length - 1; i++) {
    const [f0, c0, h0, w0] = PROFILE[i]!;
    const [f1, c1, h1, w1] = PROFILE[i + 1]!;
    for (let k = 0; k < 3; k++) {
      const u = k / 3;
      trunk.push([f0 + (f1 - f0) * u, c0 + (c1 - c0) * u, h0 + (h1 - h0) * u, w0 + (w1 - w0) * u]);
    }
  }
  trunk.push([...PROFILE[PROFILE.length - 1]!]);
  trunk.sort((p, q) => depth(p[0], p[1]) - depth(q[0], q[1]));
  parts.push({
    at: bodyDepth,
    draw: () => {
      for (const [fw, c, h, w] of trunk) solid(fw, c, 0, 0.345, w + 0.032, h + 0.032, DARK);
      for (const [fw, c, h, w] of trunk) solid(fw, c, 0, 0.32, w, h, FUR);
      for (const [fw, c, h, w] of trunk) solid(fw, c - h * 0.45, 0, 0.24, w * 0.8, h * 0.42, SHADE); // the belly in shadow
      for (const [fw, c, h, w] of trunk) solid(fw, c - h * 0.7, 0, 0.2, w * 0.6, h * 0.24, DARK, alpha * 0.5); // no light reaches under it
      for (const [fw, c, h, w] of trunk) solid(fw, c + h * 0.42, 0, 0.2, w * 0.6, h * 0.45, GOLD); // light along the back
      for (const [fw, c, h, w] of trunk)
        if (fw > 0 && fw < 1) solid(fw, c + h * 0.6, 0, 0.14, w * 0.35, h * 0.28, LIT, alpha * 0.85); // the hump
      // The muscle under the hide: the shoulder and the haunch stand out, with a shadowed crease behind the shoulder.
      for (const sd of [-1, 1]) {
        if (facing(0, sd) < 0.15) continue;
        solid(0.55, 1.22, sd * 0.47, 0.4, 0.17, 0.42, GOLD, alpha * 0.45);
        solid(-0.95, 1.14, sd * 0.38, 0.34, 0.15, 0.3, GOLD, alpha * 0.4);
        rib(
          [
            [0.18, 1.72, sd * 0.4],
            [0.05, 1.25, sd * 0.6],
            [0.22, 0.75, sd * 0.52],
          ],
          [0.02, 0.1, 0.02],
          DARK,
          alpha * 0.45,
        );
      }
      // The coat, lock by lock, on whatever hide is turned to the camera.
      for (const lock of FUR_LOCKS) {
        const [c, h, w] = sectionAt(lock.fw);
        const out = Math.sin(lock.around);
        const rise = Math.cos(lock.around);
        for (const sd of [-1, 1]) {
          if ((hx - hy) * sd * out * Math.SQRT1_2 + rise * 0.55 < 0.12) continue;
          const side = sd * w * out;
          const z = c + h * rise;
          const root = L(lock.fw, z + lock.wide * out, side);
          const under = L(lock.fw + lock.wide, z - lock.wide * out, side);
          const tip = L(lock.fw - lock.long, z - lock.long * 0.45 * out, side * 1.05);
          g.poly([root.x, root.y, under.x, under.y, tip.x, tip.y]).fill({ color: lock.colour, alpha: alpha * 0.85 });
        }
      }
      // Red war-paint and old scars on whichever flank is turned to the camera.
      for (const sd of [-1, 1]) {
        const seen = facing(0, sd);
        if (seen < 0.25) continue;
        const flank = (fw: number): number => sd * widthAt(fw) * 0.97;
        for (let i = 0; i < 3; i++) {
          const x0 = -0.8 + i * 0.45;
          rib(
            [
              [x0, 1.45, flank(x0)],
              [x0 + 0.16, 1.15, flank(x0)],
              [x0 + 0.08, 0.85, flank(x0)],
            ],
            [0.02, 0.12, 0.01],
            PAINT,
            alpha * 0.9 * clamp01(seen * 1.6),
          );
        }
        for (const [x0, z0] of [
          [0.55, 1.75],
          [0.35, 1.7],
        ] as const)
          rib(
            [
              [x0, z0, flank(x0) * 0.95],
              [x0 + 0.2, z0 - 0.3, flank(x0) * 0.95],
              [x0 + 0.38, z0 - 0.62, flank(x0) * 0.95],
            ],
            [0.025, 0.045, 0.01],
            0x9a8460,
            alpha * 0.8 * clamp01(seen * 1.6),
          );
      }
      // The long hair hanging from the chest and the throat.
      for (let i = 0; i < 6; i++) {
        const fw = 0.62 + i * 0.13;
        const [c, h] = sectionAt(Math.min(fw, 1.25));
        const swing = running ? Math.sin(stride * 2 + i * 1.3) * 0.08 : Math.sin(t * 2.4 + i) * 0.02;
        for (const sd of [-0.16, 0.16])
          rib(
            [
              [fw + 0.05, c - h * 0.65, sd],
              [fw - 0.08 + swing, c - h * 0.95, sd * 1.15],
              [fw - 0.24 + swing * 1.6, c - h - 0.08 - (i % 3) * 0.05, sd],
            ],
            [0.2, 0.11, 0.01],
            i % 2 ? MANE : FUR,
            alpha * 0.95,
          );
      }
      // The shaggy mane: dark tufts rooted in the hump.
      for (let i = 0; i < 9; i++) {
        const u = i / 8;
        const fw = -0.2 + u * 1.5;
        const top = 1.72 + Math.sin(u * Math.PI) * 0.45 - u * 0.15;
        const sway = running ? Math.sin(stride * 2 + i) * 0.06 : Math.sin(t * 3 + i) * 0.02;
        solid(fw, top - 0.2, 0, 0.18, 0.2, 0.16, MANE);
        rib(
          [
            [fw - 0.1, top - 0.24, 0],
            [fw + sway, top + 0.06, 0],
            [fw + 0.14 + sway, top + 0.24 + (i % 2) * 0.1, 0],
          ],
          [0.26, 0.15, 0.01],
          MANE,
          alpha,
        );
        // A second, lighter layer of hair over the roots.
        rib(
          [
            [fw + 0.05, top - 0.12, 0],
            [fw - 0.06 + sway, top + 0.02, 0],
            [fw - 0.2 + sway, top + 0.08 - (i % 2) * 0.05, 0],
          ],
          [0.1, 0.06, 0.01],
          GOLD,
          alpha * 0.75,
        );
      }
    },
  });
  // The tail: a thin cord with a tuft, flicking.
  parts.push({
    at: depth(-1.65, 0.9),
    draw: () => {
      const flick = Math.sin(t * 6) * 0.08;
      rib(
        [
          [-1.5, 1.25, 0],
          [-1.75, 1.0, 0],
          [-1.7 + flick, 0.6, 0],
        ],
        [0.09, 0.07, 0.03],
        DARK,
        alpha,
      );
      solid(-1.7 + flick, 0.55, 0, 0.09, 0.09, 0.13, MANE);
    },
  });

  // The head, carried low and forward: a thick neck sunk into the chest, a broad forehead, a deep blunt muzzle, beard, ears, eyes and short horns.
  const toss = recoil * 0.6;
  const headLow = 0.28 + (1 - ease(clamp01(prep * 1.4))) * 0.4 - toss; // lowered while it prepares and charges
  const hz = 1.0 + headLow * 0.1 + toss * 0.7;
  const hf = 1.45 + (pawing ? coil * -0.1 : 0);
  const sway = running ? Math.sin(stride * 2 + 0.3) * 0.05 : pawing ? Math.sin(t * 7) * 0.03 : 0;
  const HEAD: readonly (readonly [number, number, number, number])[] = [
    [1.25, 1.25, 0.48, 0.42],
    [hf - 0.05, hz + 0.2 + sway, 0.38, 0.38],
    [hf + 0.25, hz + 0.16 + sway, 0.36, 0.34],
    [hf + 0.52, hz - 0.02, 0.27, 0.27],
    [hf + 0.68, hz - 0.12, 0.2, 0.22],
  ];
  const skull: [number, number, number, number][] = [];
  for (let i = 0; i < HEAD.length - 1; i++) {
    const [f0, c0, h0, w0] = HEAD[i]!;
    const [f1, c1, h1, w1] = HEAD[i + 1]!;
    for (let k = 0; k < 3; k++) {
      const u = k / 3;
      skull.push([f0 + (f1 - f0) * u, c0 + (c1 - c0) * u, h0 + (h1 - h0) * u, w0 + (w1 - w0) * u]);
    }
  }
  skull.push([...HEAD[HEAD.length - 1]!]);
  skull.sort((p, q) => depth(p[0], p[1]) - depth(q[0], q[1]));
  const horn = (sd: number): void => {
    const o = sd * 0.34;
    // The bony boss the horn grows from, so it sits in the skull rather than on it.
    solid(hf + 0.2, hz + 0.4, o * 0.82, 0.14, 0.13, 0.13, DARK);
    solid(hf + 0.21, hz + 0.42, o * 0.9, 0.11, 0.1, 0.1, 0x6b5a3c);
    // The horn: a thick base on the side of the head, sweeping out, up and in to a dark tip.
    rib(
      [
        [hf + 0.2, hz + 0.38, o * 0.8],
        [hf + 0.2, hz + 0.5, o * 1.9],
        [hf + 0.38, hz + 0.85, o * 1.7],
        [hf + 0.55, hz + 1.0, o * 1.0],
      ],
      [0.2, 0.15, 0.09, 0.02],
      HORN,
      alpha,
    );
    rib(
      [
        [hf + 0.38, hz + 0.85, o * 1.7],
        [hf + 0.55, hz + 1.0, o * 1.0],
      ],
      [0.09, 0.02],
      HORN_TIP,
      alpha,
    );
    // A shaded underside and the growth rings near the root.
    rib(
      [
        [hf + 0.22, hz + 0.34, o * 1.05],
        [hf + 0.22, hz + 0.45, o * 1.85],
        [hf + 0.38, hz + 0.78, o * 1.68],
      ],
      [0.05, 0.04, 0.01],
      HORN_TIP,
      alpha * 0.8,
    );
    for (const [z0, out] of [
      [0.45, 1.3],
      [0.47, 1.55],
      [0.54, 1.82],
    ] as const)
      rib(
        [
          [hf + 0.12, hz + z0 + 0.04, o * out],
          [hf + 0.29, hz + z0 - 0.04, o * out],
        ],
        [0.025, 0.025],
        0x8d7b56,
        alpha * 0.85,
      );
    rib(
      [
        [hf - 0.02, hz + 0.32, o * 0.8],
        [hf - 0.18, hz + 0.3, o * 1.5],
      ],
      [0.15, 0.04],
      DARK,
      alpha,
    ); // the ear
  };
  const eye = (sd: number): void => {
    const q = L(hf + 0.45, hz + 0.22, sd * 0.33);
    const glow = 0.5 + 0.2 * Math.sin(t * 5);
    g.circle(q.x, q.y, 0.13 * Z).fill({ color: 0xff2a10, alpha: 0.18 * alpha * (pawing || running ? 1.3 : 1) });
    g.circle(q.x, q.y, 0.085 * Z).fill({ color: 0xff2a10, alpha: 0.3 * alpha * glow });
    g.poly([
      q.x - 0.075 * Z,
      q.y - 0.012 * Z,
      q.x + 0.01 * Z,
      q.y - 0.045 * Z,
      q.x + 0.075 * Z,
      q.y + 0.01 * Z,
      q.x - 0.005 * Z,
      q.y + 0.03 * Z,
    ]).fill({ color: 0x080302, alpha });
    g.circle(q.x, q.y - 0.004 * Z, 0.028 * Z).fill({ color: 0xff3a1a, alpha });
    g.circle(q.x + 0.01 * Z, q.y - 0.002 * Z, 0.012 * Z).fill({ color: 0xffd0b0, alpha });
    // A hard brow shadow slanting down towards the nose so the stare reads angry and focused.
    g.moveTo(q.x - 0.1 * Z, q.y - 0.075 * Z)
      .lineTo(q.x + 0.09 * Z, q.y - 0.02 * Z)
      .stroke({ width: 0.05 * Z, color: 0x0c0603, alpha, cap: 'round' });
  };
  const nose = L(hf + 0.8, hz - 0.14, 0);
  parts.push({
    at: depth(hf + 0.25, hz),
    draw: () => {
      // The horn and eye on the far side go behind the skull.
      for (const sd of [-1, 1]) if (facing(0, sd) < -0.25) horn(sd);
      for (const [fw, c, h, w] of skull) solid(fw, c, 0, 0.19, w + 0.028, h + 0.028, DARK);
      for (const [fw, c, h, w] of skull) solid(fw, c, 0, 0.17, w, h, FUR);
      for (const [fw, c, h, w] of skull) solid(fw, c - h * 0.45, 0, 0.12, w * 0.75, h * 0.4, SHADE);
      for (const [fw, c, h, w] of skull)
        if (fw > hf - 0.1 && fw < hf + 0.5) solid(fw, c + h * 0.5, 0, 0.1, w * 0.5, h * 0.35, GOLD, alpha * 0.8);
      // Coarse hair over the brow and cheeks, and a paler muzzle with the line of the mouth.
      for (const sd of [-1, 1]) {
        if (facing(0.3, sd) < 0) continue;
        for (let i = 0; i < 5; i++) {
          const fw = hf - 0.05 + i * 0.09;
          rib(
            [
              [fw + 0.05, hz + 0.3 - i * 0.04, sd * 0.3],
              [fw - 0.08, hz + 0.1 - i * 0.05, sd * 0.36],
              [fw - 0.2, hz - 0.08 - i * 0.04, sd * 0.33],
            ],
            [0.09, 0.06, 0.01],
            i % 2 ? GOLD : MANE,
            alpha * 0.85,
          );
        }
        solid(hf + 0.6, hz - 0.14, sd * 0.1, 0.13, 0.12, 0.1, 0x6e5136, alpha * 0.9);
        rib(
          [
            [hf + 0.45, hz - 0.3, sd * 0.2],
            [hf + 0.66, hz - 0.27, sd * 0.19],
            [hf + 0.82, hz - 0.23, sd * 0.08],
          ],
          [0.02, 0.035, 0.015],
          DARK,
        );
      }
      // Forelock and beard.
      solid(hf + 0.22, hz + 0.48, 0, 0.2, 0.24, 0.14, MANE);
      rib(
        [
          [hf + 0.3, hz - 0.28, 0],
          [hf + 0.5, hz - 0.55, 0],
          [hf + 0.55, hz - 0.72, 0],
        ],
        [0.34, 0.26, 0.03],
        MANE,
        alpha,
      );
      // The broad dark nose and its nostrils, only while the face is turned our way.
      if (facing(1, 0) > -0.5) {
        solid(hf + 0.76, hz - 0.14, 0, 0.12, 0.2, 0.14, 0x120a05);
        for (const sd of [-1, 1]) solid(hf + 0.87, hz - 0.11, sd * 0.09, 0.03, 0.04, 0.04, 0x000000);
      }
      for (const sd of [-1, 1]) {
        if (facing(0, sd) >= -0.25) horn(sd);
        if (facing(0.5, sd * 0.87) > 0.05) eye(sd);
      }
    },
  });
  parts.sort((p, q) => p.at - q.at);
  for (const part of parts) part.draw();

  if (pawing) {
    for (let i = 0; i < 4; i++) {
      const s = (t * 1.6 + i / 4) % 1;
      g.circle(nose.x + s * 0.5, nose.y - s * 0.35, (0.05 + s * 0.16) * Z).fill({
        color: 0xffffff,
        alpha: 0.4 * (1 - s) * alpha,
      });
    }
  }
}
