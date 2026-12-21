import type { Graphics } from 'pixi.js';
import type { Bull } from '../abilities/ink-world';
import { smoothPath } from '../rendering/ink-parts';

type Point = { x: number; y: number };
type Project = (x: number, y: number, z?: number) => Point;
type Local = readonly [number, number, number?]; // forward, height, side (metres, in the bison's own frame)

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
const SHADE = 0x2e1c0d;
const FUR = 0x452912;
const GOLD = 0x56361a;
const LIT = 0x7a5428;
const MANE = 0x3a2210;
const HORN = 0xe3d7b2;
const HORN_TIP = 0x7a6a48;
const PAINT = 0xb3261c;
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

export function drawBison(f: Graphics, g: Graphics, P: Project, b: Bull, t: number): void {
  const spec = b.spec;
  const Z = spec.scale ?? 1;
  const hx = Math.cos(b.heading);
  const hy = Math.sin(b.heading);
  const rise = b.phase === 'form' ? ease(clamp01(b.phaseS / spec.formS)) : 1;
  const fade = b.phase === 'fade' ? clamp01(b.phaseS / 0.8) : 0;
  const alpha = Math.min(1, 0.2 + rise) * (1 - fade);
  if (alpha <= 0.02) return;
  const sink = (1 - rise) * 1.3 * Z;
  const pawing = b.phase === 'paw';
  const running = b.phase === 'charge' || b.phase === 'slow';
  const sp = running ? clamp01(b.speed / spec.speedMps) : 0;
  const prep = pawing ? clamp01(b.phaseS / spec.pawS) : running ? 1 : 0;
  // Coil: in the last third of the paw it sinks back onto its haunches, ready to drive off.
  const coil = pawing ? ease(clamp01((prep - 0.62) / 0.38)) : 0;
  // Head and front end go down as it prepares; after a heavy blow in the charge (speed dipping) the head tosses up.
  const recoil = running && sp < 0.8 && b.ageS > spec.formS + spec.pawS + 1 ? (0.8 - sp) * 1.2 : 0;
  const stride = running ? b.gait * 0.9 : 0;
  const bob = running ? Math.sin(stride * 2) * 0.07 * sp : pawing ? Math.sin(t * 5) * 0.02 : Math.sin(t * 2) * 0.015;
  const roll = running ? Math.sin(stride * 2 + 0.6) * 0.06 * sp : 0; // the hump rolls over the shoulders
  const dip = ease(clamp01(prep * 2)) * 0.22 * (1 - coil * 0.8); // front end drops as the head lowers
  const settle = coil * 0.2; // sinks onto the haunches
  const L = (fw0: number, z0: number, side0 = 0): Point => {
    const fw = fw0 * Z * 0.8 + (pawing ? -coil * 0.18 : 0);
    // Pitch: the forehand sinks (dip) in proportion to how far forward the point is, the rump rises a touch.
    const z =
      (z0 -
        dip * Math.max(0, fw0 + 0.3) * 0.7 +
        (fw0 < -0.4 ? dip * 0.35 : 0) -
        settle * (fw0 < 0 ? 1 : 0.3) +
        bob +
        roll * fw0) *
      Z;
    const lean = b.lean * 0.3 * z - b.lean * 0.1 * fw;
    const side = side0 * Z + lean;
    return P(b.x + hx * fw - hy * side, b.y + hy * fw + hx * side, Math.max(0, z - sink));
  };
  const blob = (ctrl: readonly Local[], colour: number, a = alpha): void => {
    const pts = ctrl.map((c) => L(c[0], c[1], c[2] ?? 0));
    const { pts: sm } = smoothPath([...pts, pts[0]!, pts[1]!, pts[2]!], new Array(pts.length + 3).fill(0.1), 6);
    g.poly(sm.flatMap((p) => [p.x, p.y])).fill({ color: colour, alpha: a });
  };
  const rib = (ctrl: readonly Local[], widths: readonly number[], colour: number, a = alpha): void =>
    strip(
      g,
      ctrl.map((c) => L(c[0], c[1], c[2] ?? 0)),
      widths.map((w) => w * Z),
      colour,
      a,
    );

  // The burst of dust it rises from, and dust kicked behind it as it runs.
  if (b.phase === 'form' || pawing) {
    const k = b.phase === 'form' ? ease(clamp01(b.phaseS / spec.formS)) : 1;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + i * 0.7;
      const r = (1.1 + (i % 3) * 0.45) * Z * k;
      const q = P(b.home.x + Math.cos(a) * r, b.home.y + Math.sin(a) * r, 0.05 + ((i * 37) % 10) * 0.03);
      g.circle(q.x, q.y, (0.22 + (i % 4) * 0.07) * Z).fill({
        color: 0xb59a6e,
        alpha: 0.4 * (1 - (b.phase === 'form' ? 0 : 0.4)) * alpha,
      });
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
  const sh = P(b.x, b.y, 0);
  f.ellipse(sh.x, sh.y, 1.5 * Z, 0.55 * Z).fill({ color: 0x000000, alpha: 0.3 * alpha });

  // Which side is nearer the camera decides which legs are drawn behind the body.
  const nearSide = hx >= 0 ? 1 : -1;
  const hoof = (fw: number, near: boolean, front: boolean, offs: number): void => {
    const side = (near ? nearSide : -nearSide) * 0.34;
    const hipZ = front ? 1.05 : 1.0;
    let fx = fw;
    let fz = 0;
    let kneeFw = fw + (front ? 0.06 : -0.1);
    let kneeZ = hipZ * 0.5;
    if (pawing && front) {
      if (near) {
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
    // A real leg: a heavy thigh/forearm muscle mass that tapers to the knee (hock), a narrow cannon bone, a fur-tufted fetlock, and a cloven hoof planted flat.
    const hip = [fw, hipZ, side] as const;
    const knee = [kneeFw, kneeZ, side] as const;
    const fetlockZ = fz + 0.2;
    const fetlock = [fx + 0.02, fetlockZ, side] as const;
    const col = near ? SHADE : DARK;
    const hi = near ? FUR : SHADE;
    if (front) {
      // Upper arm: a thick muscle swelling from the shoulder, narrowing to the knee; then the thin cannon.
      rib([hip, [(fw + kneeFw) / 2 + 0.05, (hipZ + kneeZ) / 2 + 0.05, side], knee], [0.55, 1.0, 0.34], col);
      rib(
        [
          [fw - 0.05, hipZ + 0.15, side],
          [(fw + kneeFw) / 2 + 0.1, (hipZ + kneeZ) / 2 + 0.05, side],
        ],
        [0.3, 0.55],
        hi,
        alpha * 0.75,
      ); // the lit muscle
      rib([knee, [(kneeFw + fx) / 2, (kneeZ + fetlockZ) / 2, side], fetlock], [0.3, 0.2, 0.24], col);
      g.circle(L(kneeFw, kneeZ, side).x, L(kneeFw, kneeZ, side).y, 0.16 * Z).fill({ color: DARK, alpha }); // the knee joint
      rib(
        [
          [kneeFw - 0.1, kneeZ + 0.12, side],
          [kneeFw - 0.02, kneeZ - 0.12, side],
        ],
        [0.12, 0.2],
        MANE,
        alpha,
      ); // knee fur
    } else {
      // Hind leg: thigh muscle, a sharp hock bent backwards, a thin cannon.
      const hock = [kneeFw - 0.18, kneeZ, side] as const;
      rib([hip, [(fw + hock[0]) / 2, (hipZ + kneeZ) / 2 + 0.05, side], hock], [0.62, 0.7, 0.3], col);
      rib([hock, [(hock[0] + fx) / 2 + 0.06, (kneeZ + fetlockZ) / 2, side], fetlock], [0.26, 0.17, 0.2], col);
      g.circle(L(hock[0], hock[1], side).x, L(hock[0], hock[1], side).y, 0.13 * Z).fill({ color: DARK, alpha });
    }
    // The fetlock tuft and the cloven hoof: two dark toes spread slightly, flat on the ground.
    rib(
      [
        [fx, fz + 0.3, side],
        [fx + 0.02, fz + 0.16, side],
      ],
      [0.28, 0.2],
      MANE,
      alpha,
    );
    for (const d of [-0.05, 0.05])
      rib(
        [
          [fx + 0.02, fz + 0.16, side + d],
          [fx + 0.1, fz + 0.02, side + d],
        ],
        [0.16, 0.2],
        0x120a05,
        alpha,
      );
  };
  // Far legs first (they sit behind the body), then the body, then the near legs.
  hoof(0.9, false, true, 0.35);
  hoof(-1.0, false, false, Math.PI * 0.7 + 0.35);
  // The body: the dark under-shape, the fur over it, golden light along the top. The shoulders and hump carry the weight; the rump is smaller.
  blob(
    [
      [-1.5, 0.9],
      [-1.45, 1.35],
      [-0.8, 1.55],
      [-0.1, 1.75],
      [0.45, 2.2],
      [0.95, 2.05],
      [1.4, 1.65],
      [1.55, 1.0],
      [1.15, 0.42],
      [0.2, 0.4],
      [-0.7, 0.45],
      [-1.4, 0.6],
    ],
    DARK,
    alpha,
  );
  blob(
    [
      [-1.45, 0.95],
      [-1.4, 1.3],
      [-0.8, 1.5],
      [-0.05, 1.7],
      [0.45, 2.15],
      [0.92, 2.0],
      [1.34, 1.62],
      [1.46, 1.04],
      [1.08, 0.5],
      [0.2, 0.48],
      [-0.7, 0.55],
      [-1.35, 0.68],
    ],
    FUR,
    alpha,
  );
  blob(
    [
      [-1.1, 1.3],
      [-0.3, 1.55],
      [0.4, 2.08],
      [0.9, 1.95],
      [0.5, 1.6],
      [-0.4, 1.34],
    ],
    GOLD,
    alpha * 0.9,
  );
  blob(
    [
      [0.0, 1.7],
      [0.45, 2.1],
      [0.85, 1.95],
      [0.5, 1.82],
      [0.1, 1.68],
    ],
    LIT,
    alpha * 0.85,
  );
  // The belly shade.
  blob(
    [
      [-1.2, 0.7],
      [0.2, 0.5],
      [1.0, 0.55],
      [0.6, 0.85],
      [-0.5, 0.88],
    ],
    DARK,
    alpha * 0.55,
  );
  // The red war-paint: three slanting slashes across the flank.
  for (let i = 0; i < 3; i++) {
    const x0 = -0.9 + i * 0.5;
    rib(
      [
        [x0, 1.52 - i * 0.02, 0.34],
        [x0 + 0.18, 1.2, 0.34],
        [x0 + 0.1, 0.92, 0.34],
      ],
      [0.02, 0.12, 0.01],
      PAINT,
      alpha * 0.9,
    );
  }
  // Matted fur streaks along the flank, and old war scars: pale healed gashes across the shoulder and ribs.
  for (let i = 0; i < 12; i++) {
    const x0 = -1.2 + i * 0.2;
    const z0 = 0.8 + ((i * 7) % 5) * 0.14;
    rib(
      [
        [x0, z0 + 0.3, 0.36],
        [x0 + 0.14, z0 + 0.1, 0.36],
        [x0 + 0.1, z0 - 0.12, 0.36],
      ],
      [0.03, 0.06, 0.01],
      i % 3 === 0 ? LIT : DARK,
      alpha * 0.7,
    );
  }
  rib(
    [
      [0.55, 1.85, 0.36],
      [0.75, 1.55, 0.36],
      [0.95, 1.2, 0.36],
    ],
    [0.025, 0.045, 0.01],
    0x9a8460,
    alpha * 0.85,
  );
  rib(
    [
      [0.35, 1.8, 0.36],
      [0.55, 1.5, 0.36],
      [0.7, 1.15, 0.36],
    ],
    [0.025, 0.04, 0.01],
    0x9a8460,
    alpha * 0.8,
  );
  rib(
    [
      [-0.4, 1.3, 0.36],
      [-0.2, 1.1, 0.36],
    ],
    [0.025, 0.01],
    0x9a8460,
    alpha * 0.7,
  );
  // The shaggy mane: dark tufts over the hump and down the chest to the head.
  for (let i = 0; i < 9; i++) {
    const u = i / 8;
    const fw = -0.2 + u * 1.5;
    const top = 1.72 + Math.sin(u * Math.PI) * 0.5 - u * 0.15;
    const sway = running ? Math.sin(stride * 2 + i) * 0.06 : Math.sin(t * 3 + i) * 0.02;
    rib(
      [
        [fw - 0.12, top - 0.18, 0],
        [fw + sway, top + 0.1, 0],
        [fw + 0.14 + sway, top + 0.3 + (i % 2) * 0.1, 0],
      ],
      [0.24, 0.14, 0.01],
      MANE,
      alpha,
    );
  }
  rib(
    [
      [0.9, 1.5, 0],
      [1.25, 1.2, 0],
      [1.4, 0.8, 0],
    ],
    [0.55, 0.5, 0.22],
    MANE,
    alpha,
  ); // the chest bib
  // The tail: a thin cord with a tuft, flicking.
  rib(
    [
      [-1.52, 1.25, 0],
      [-1.75, 1.0, 0],
      [-1.7 + Math.sin(t * 6) * 0.08, 0.6, 0],
    ],
    [0.08, 0.07, 0.02],
    DARK,
    alpha,
  );
  g.circle(L(-1.7 + Math.sin(t * 6) * 0.08, 0.55).x, L(-1.7, 0.55).y, 0.09 * Z).fill({ color: MANE, alpha });

  // The head, carried low and forward: a broad forehead, deep muzzle, beard, ear, eye and short horns curving up and in.
  const toss = recoil * 0.6;
  const headLow = 0.28 + (1 - ease(clamp01(prep * 1.4))) * 0.4 - toss; // lowered while it prepares and charges
  const hz = 1.0 + headLow * 0.1 + toss * 0.7;
  const hf = 1.45 + (pawing ? coil * -0.1 : 0);
  const sway = running ? Math.sin(stride * 2 + 0.3) * 0.05 : pawing ? Math.sin(t * 7) * 0.03 : 0;
  rib(
    [
      [1.1, 1.55],
      [1.35, 1.3],
      [hf + 0.2, hz + 0.25 + sway],
    ],
    [0.8, 0.75, 0.7],
    FUR,
    alpha,
  ); // the neck
  blob(
    [
      [hf - 0.1, hz + 0.55 + sway],
      [hf + 0.35, hz + 0.6 + sway],
      [hf + 0.75, hz + 0.25],
      [hf + 0.8, hz - 0.1],
      [hf + 0.4, hz - 0.35],
      [hf - 0.1, hz - 0.2],
    ],
    SHADE,
    alpha,
  );
  blob(
    [
      [hf - 0.05, hz + 0.5 + sway],
      [hf + 0.35, hz + 0.54 + sway],
      [hf + 0.68, hz + 0.22],
      [hf + 0.72, hz - 0.06],
      [hf + 0.38, hz - 0.28],
      [hf - 0.04, hz - 0.12],
    ],
    FUR,
    alpha,
  );
  rib(
    [
      [hf + 0.1, hz + 0.5, 0],
      [hf + 0.35, hz + 0.58, 0],
      [hf + 0.5, hz + 0.4, 0],
    ],
    [0.3, 0.34, 0.08],
    MANE,
    alpha,
  ); // the forelock
  rib(
    [
      [hf + 0.3, hz - 0.28, 0],
      [hf + 0.5, hz - 0.55, 0],
      [hf + 0.55, hz - 0.72, 0],
    ],
    [0.34, 0.26, 0.03],
    MANE,
    alpha,
  ); // the beard
  for (const sd of [-1, 1]) {
    const near = sd === nearSide;
    const o = near ? 0.34 : -0.34;
    // The horn: a thick base on the side of the head, sweeping out, up and in to a dark tip.
    rib(
      [
        [hf + 0.2, hz + 0.4, o],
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
    // The ear tucked behind the horn.
    rib(
      [
        [hf - 0.04, hz + 0.34, o],
        [hf - 0.18, hz + 0.3, o * 1.5],
      ],
      [0.14, 0.04],
      DARK,
      alpha,
    );
  }
  // The eyes: narrowed, glaring red slits under a heavy brow, with a soft red glow just round them (not the whole face), looking down the line of the charge.
  for (const sd of [-1, 1]) {
    const eye = L(hf + 0.5, hz + 0.3, sd * 0.38);
    const glow = 0.5 + 0.2 * Math.sin(t * 5);
    g.circle(eye.x, eye.y, 0.13 * Z).fill({ color: 0xff2a10, alpha: 0.18 * alpha * (pawing || running ? 1.3 : 1) });
    g.circle(eye.x, eye.y, 0.085 * Z).fill({ color: 0xff2a10, alpha: 0.3 * alpha * glow });
    const slit = [
      { x: eye.x - 0.075 * Z, y: eye.y - 0.012 * Z },
      { x: eye.x + 0.01 * Z, y: eye.y - 0.045 * Z },
      { x: eye.x + 0.075 * Z, y: eye.y + 0.01 * Z },
      { x: eye.x - 0.005 * Z, y: eye.y + 0.03 * Z },
    ];
    g.poly(slit.flatMap((q) => [q.x, q.y])).fill({ color: 0x080302, alpha });
    g.poly([
      eye.x - 0.05 * Z,
      eye.y - 0.004 * Z,
      eye.x + 0.01 * Z,
      eye.y - 0.028 * Z,
      eye.x + 0.055 * Z,
      eye.y + 0.004 * Z,
      eye.x,
      eye.y + 0.016 * Z,
    ]).fill({ color: 0xff3a1a, alpha });
    g.circle(eye.x + 0.01 * Z, eye.y - 0.002 * Z, 0.012 * Z).fill({ color: 0xffd0b0, alpha });
    // A hard brow shadow slanting down towards the nose so the stare reads angry and focused.
    g.moveTo(eye.x - 0.1 * Z, eye.y - 0.075 * Z)
      .lineTo(eye.x + 0.09 * Z, eye.y - 0.02 * Z)
      .stroke({ width: 0.05 * Z, color: 0x0c0603, alpha, cap: 'round' });
  }
  const nose = L(hf + 0.78, hz - 0.08, nearSide * 0.2);
  g.circle(nose.x, nose.y, 0.035 * Z).fill({ color: 0x1a120a, alpha });
  if (pawing) {
    for (let i = 0; i < 4; i++) {
      const s = (t * 1.6 + i / 4) % 1;
      g.circle(nose.x + s * 0.5, nose.y - s * 0.35, (0.05 + s * 0.16) * Z).fill({
        color: 0xffffff,
        alpha: 0.4 * (1 - s) * alpha,
      });
    }
  }
  hoof(0.9, true, true, 0);
  hoof(-1.0, true, false, Math.PI * 0.7);
}
