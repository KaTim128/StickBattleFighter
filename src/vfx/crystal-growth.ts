import type { Graphics } from 'pixi.js';
import { iso, isoToWorld } from '../rendering/projection';

/**
 * Crystals that grow out of the floor (Prismor's slide, its thorns and Groundstrike; owner, 25/12/2026: "visibly rise out of the ground", "point outwards in the
 * direction of the attack"). Each one is a real six-sided stone standing at any angle: it is pushed up along its own length from under the floor, tip first, and
 * what is still below the floor is cut away, so it breaks the surface instead of swelling out of nothing.
 */
type V = readonly [x: number, y: number, z: number];
type Flat = { x: number; y: number };

interface Spar {
  readonly x: number;
  readonly y: number;
  /** The way it points, unit length. */
  readonly way: V;
  readonly long: number;
  readonly thick: number;
  readonly delayS: number;
  readonly seed: number;
}

/** A group of stones that broke through together, drawn as one solid thing among the fighters. */
export interface CrystalClump {
  readonly x: number;
  readonly y: number;
  readonly spars: readonly Spar[];
  readonly lifeS: number;
  ageS: number;
}

const SIDES = 6;
const RISE_S = 0.17;
const SINK_S = 0.42;
/** How much of a stone stays in the floor when it is fully up. */
const ROOTED = 0.16;
const INK = 0x120d38;
/** From the shaded side to the lit one: flat paints, no blending between them. */
const TONES = [0x2c2388, 0x4a3dc4, 0x7466f4, 0xa99fff, 0xe2dcff] as const;
const WET = 0x1b1450;
const GLOW = 0x4aa8ff;

const dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V): V => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
/** The one direction the projection cannot see along: toward the viewer. */
const TO_VIEWER = unit([1, 1, Math.SQRT1_2]);
/** The sun, high on the upper left of the picture. */
const TO_SUN = (() => {
  const left = isoToWorld(-1, 0);
  return unit([left.x * 0.75, left.y * 0.75, 1.15]);
})();
/** Where shadows fall, as a direction on the floor per metre of height. */
const SHADE = isoToWorld(0.62, 0.16);

const rand = (n: number): number => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/** How far out of the floor a stone is (0 below, 1 fully up, a little past it as it bursts through) after `ageS` of a `lifeS` life. */
export function sparRise(ageS: number, lifeS: number): number {
  if (ageS <= 0 || ageS >= lifeS) return 0;
  const u = Math.min(1, ageS / RISE_S) - 1;
  const up = 1 + 2.4 * u * u * u + 1.4 * u * u;
  const down = Math.min(1, (lifeS - ageS) / SINK_S);
  return up * down * down * (3 - 2 * down);
}

/** `yaw` turns the stone aside from `dir`, `tilt` leans it over from upright, both radians. */
function spar(
  at: Flat,
  dir: Flat,
  yaw: number,
  tilt: number,
  long: number,
  thick: number,
  delayS: number,
  seed: number,
): Spar {
  const a = Math.atan2(dir.y, dir.x) + yaw;
  const s = Math.sin(tilt);
  return { x: at.x, y: at.y, way: [Math.cos(a) * s, Math.sin(a) * s, Math.cos(tilt)], long, thick, delayS, seed };
}

/**
 * What breaks through behind a slide at one place, raked the way he went: here and there a tall stone with two shorter ones splayed out beside it, and low
 * broken points in between.
 */
export function slideClump(m: { x: number; y: number; ageS: number; lifeS: number }, dir: Flat): CrystalClump {
  const n = m.x * 7.3 + m.y * 3.1;
  const side = { x: -dir.y, y: dir.x };
  const whole = { x: m.x, y: m.y, lifeS: m.lifeS, ageS: m.ageS };
  if (rand(n + 31) > 0.42) {
    const z = rand(n + 7) > 0.5 ? 1 : -1;
    const at = { x: m.x + side.x * 0.16 * z, y: m.y + side.y * 0.16 * z };
    return { ...whole, spars: [spar(at, dir, z * 0.6, 0.8, 0.26 + rand(n + 2) * 0.24, 0.055, 0.06, n)] };
  }
  const spars = [
    spar(m, dir, (rand(n) - 0.5) * 0.4, 0.56 + rand(n + 1) * 0.2, 0.95 + rand(n + 2) * 0.45, 0.125, 0.04, n),
  ];
  for (const z of [1, -1]) {
    const out = 0.22 + rand(n + z) * 0.1;
    const at = { x: m.x + side.x * out * z - dir.x * 0.08, y: m.y + side.y * out * z - dir.y * 0.08 };
    spars.push(
      spar(at, dir, z * (0.65 + rand(n + 5 * z) * 0.3), 0.85, 0.5 + rand(n + 9 * z) * 0.3, 0.08, 0.09, n + 20 * z),
    );
  }
  return { ...whole, spars };
}

/** A whole formation thrown up at once inside `r`: a fan of long stones, tallest and furthest out the way the blow went, all pointing away from its middle. */
export function eruption(at: Flat, r: number, tall: number, dir: Flat | null, seed: number): CrystalClump[] {
  const clumps: CrystalClump[] = [];
  const ahead = dir ? Math.atan2(dir.y, dir.x) : 0;
  const add = (a: number, far: number, long: number, tilt: number, thick: number, delayS: number, n: number) => {
    const out = { x: Math.cos(a), y: Math.sin(a) };
    const p = { x: at.x + out.x * far * r, y: at.y + out.y * far * r };
    clumps.push({
      ...p,
      spars: [spar(p, out, 0, tilt, long, thick, delayS, n)],
      lifeS: 1.35 + rand(n) * 0.15,
      ageS: 0,
    });
  };
  const ring = 11;
  for (let i = 0; i < ring; i++) {
    const n = seed + i * 1.7;
    const off = ((i + (rand(n) - 0.5) * 0.5) / ring) * Math.PI * 2;
    const front = dir ? 0.5 + 0.5 * Math.cos(off) : 0.6;
    const long = tall * (0.55 + 0.6 * front) * (0.85 + rand(n + 3) * 0.3);
    add(
      ahead + off,
      0.42 + 0.2 * front + rand(n + 4) * 0.1,
      long,
      0.72,
      0.09 + long * 0.05,
      0.03 + 0.05 * (1 - front),
      n,
    );
  }
  for (let i = 0; i < 5; i++) {
    const n = seed + 40 + i * 2.3;
    add(ahead + (i / 5) * Math.PI * 2 + rand(n), 0.18, tall * (0.8 + rand(n + 1) * 0.35), 0.24, 0.13, 0, n);
  }
  return clumps;
}

/** Cuts a face off at the floor. */
function aboveFloor(face: readonly V[]): V[] {
  const out: V[] = [];
  for (let i = 0; i < face.length; i++) {
    const [a, b] = [face[i]!, face[(i + 1) % face.length]!];
    if (a[2] >= 0) out.push(a);
    if (a[2] >= 0 !== b[2] >= 0) {
      const k = a[2] / (a[2] - b[2]);
      out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, 0]);
    }
  }
  return out;
}

const onScreen = (face: readonly V[]): number[] =>
  face.flatMap((v) => {
    const p = iso(v[0], v[1], v[2]);
    return [p.x, p.y];
  });

/** The faces of a stone `up` of the way out (0..1) that are above the floor and turned to the viewer, with how brightly each is lit (0..1). */
export function sparFaces(
  s: Spar,
  up: number,
): { readonly face: readonly V[]; readonly lit: number; readonly tip: boolean }[] {
  const u = unit(cross(Math.abs(s.way[2]) > 0.95 ? [1, 0, 0] : [0, 0, 1], s.way));
  const w = cross(s.way, u);
  // It moves along its own length: at 0 all of it is under the floor.
  const root = -(s.long + s.thick) * (1 - up) - s.long * ROOTED * up;
  const at = (far: number, k: number, r: number): V => {
    const q = ((k + 0.5 * rand(s.seed)) / SIDES) * Math.PI * 2;
    const [a, b] = [Math.cos(q) * r, Math.sin(q) * r];
    const d = root + far * s.long;
    return [
      s.x + s.way[0] * d + u[0] * a + w[0] * b,
      s.y + s.way[1] * d + u[1] * a + w[1] * b,
      s.way[2] * d + u[2] * a + w[2] * b,
    ];
  };
  // Cut stones are never even: one side of the point runs further down than the other.
  const shoulder = (k: number) => 0.62 + 0.12 * Math.sin(k * 2.1 + s.seed);
  const tip = at(1, 0, 0);
  const faces: { face: V[]; lit: number; tip: boolean }[] = [];
  for (let k = 0; k < SIDES; k++) {
    const [b0, b1] = [at(-0.4, k, s.thick * 0.86), at(-0.4, k + 1, s.thick * 0.86)];
    const [t0, t1] = [at(shoulder(k), k, s.thick), at(shoulder((k + 1) % SIDES), k + 1, s.thick)];
    for (const [face, point] of [
      [[b0, b1, t1, t0], false],
      [[t0, t1, tip], true],
    ] as [V[], boolean][]) {
      const e = (i: number, j: number): V => [
        face[i]![0] - face[j]![0],
        face[i]![1] - face[j]![1],
        face[i]![2] - face[j]![2],
      ];
      const n = unit(cross(e(1, 0), e(2, 0)));
      if (dot(n, TO_VIEWER) <= 0) continue;
      const seen = aboveFloor(face);
      if (seen.length > 2) faces.push({ face: seen, lit: 0.5 + 0.5 * dot(n, TO_SUN), tip: point });
    }
  }
  return faces;
}

function drawSpar(f: Graphics, g: Graphics, s: Spar, up: number): void {
  const height = s.long * up * (1 - ROOTED);
  const tip: Flat = { x: s.x + s.way[0] * height, y: s.y + s.way[1] * height };
  const z = s.way[2] * height;
  // Its shadow along the floor, from its foot to under its point.
  const end = { x: tip.x + SHADE.x * z, y: tip.y + SHADE.y * z };
  const l = Math.hypot(end.x - s.x, end.y - s.y) || 1;
  const [nx, ny] = [(-(end.y - s.y) / l) * s.thick, ((end.x - s.x) / l) * s.thick];
  f.poly([s.x + nx, s.y + ny, end.x, end.y, s.x - nx, s.y - ny]).fill({ color: 0x120b1c, alpha: 0.34 });
  const faces = sparFaces(s, up);
  for (const q of faces) g.poly(onScreen(q.face)).stroke({ width: 0.04, color: INK, join: 'round' });
  for (const q of faces) {
    const step = Math.min(TONES.length - 1, Math.max(0, Math.round(q.lit * 4.6 - 0.9 + (q.tip ? 0.7 : 0))));
    g.poly(onScreen(q.face)).fill(TONES[step]!);
  }
  // A pale worked edge down the brightest side, and the light held deep inside showing through.
  const best = faces.reduce<(typeof faces)[number] | null>((a, q) => (!q.tip && (!a || q.lit > a.lit) ? q : a), null);
  if (best && best.face.length >= 4) {
    const p = onScreen(best.face);
    const [ax, ay, bx, by] = [p[2]!, p[3]!, p[4]!, p[5]!];
    g.moveTo(ax + (bx - ax) * 0.12, ay + (by - ay) * 0.12)
      .lineTo(ax + (bx - ax) * 0.94, ay + (by - ay) * 0.94)
      .stroke({ width: 0.018, color: 0xffffff, alpha: 0.9, cap: 'round' });
  }
}

/** Draws one group: the broken floor round each foot in world metres on `f`, the stones and flying chips on `g` (a layer sorted among the fighters). */
export function drawCrystalClump(f: Graphics, g: Graphics, c: CrystalClump): void {
  const order = [...c.spars].sort((a, b) => a.x + a.y - (b.x + b.y));
  for (const s of order) {
    const age = c.ageS - s.delayS;
    const up = sparRise(age, c.lifeS - s.delayS);
    if (up <= 0.01) continue;
    const open = Math.min(1, up * 1.3);
    // The floor split open round it: a ragged hole with light in it, and cracks running out.
    const hole = (r: number): number[] =>
      Array.from({ length: 9 }, (_, i) => {
        const a = (i / 9) * Math.PI * 2;
        const far = s.thick * r * (0.75 + 0.55 * rand(s.seed + i)) * open;
        return [s.x + Math.cos(a) * far, s.y + Math.sin(a) * far];
      }).flat();
    f.poly(hole(2.7)).fill({ color: WET, alpha: 0.5 });
    f.poly(hole(1.9)).fill({ color: GLOW, alpha: 0.5 });
    f.poly(hole(1.5)).fill(INK);
    for (let i = 0; i < 4; i++) {
      const a = rand(s.seed + i * 3) * Math.PI * 2;
      const far = s.thick * (3 + 2.4 * rand(s.seed + i * 5)) * open;
      const bend = a + (rand(s.seed + i) - 0.5) * 0.7;
      f.moveTo(s.x + Math.cos(a) * s.thick, s.y + Math.sin(a) * s.thick)
        .lineTo(s.x + Math.cos(a) * far * 0.55, s.y + Math.sin(a) * far * 0.55)
        .lineTo(s.x + Math.cos(bend) * far, s.y + Math.sin(bend) * far)
        .stroke({ width: 0.022, color: INK, alpha: 0.75 });
    }
    drawSpar(f, g, s, up);
    // Splinters and grit thrown up as it breaks through.
    const u = age / 0.42;
    if (u < 1)
      for (let i = 0; i < 5; i++) {
        const a = rand(s.seed + i * 11) * Math.PI * 2;
        const far = s.thick + (0.25 + 0.45 * rand(s.seed + i * 13)) * u;
        const z = (0.45 + 0.75 * rand(s.seed + i * 17)) * 4 * u * (1 - u) * 0.55;
        const p = iso(s.x + Math.cos(a) * far, s.y + Math.sin(a) * far, z);
        const [r, spin] = [0.03 * (1.3 - u) + 0.006, a + u * 9];
        const corner = (k: number, m: number) => [p.x + Math.cos(spin + k) * r * m, p.y + Math.sin(spin + k) * r * m];
        g.poly([...corner(0, 1.8), ...corner(2.2, 0.8), ...corner(4.1, 0.8)]).fill(i % 2 ? TONES[4] : TONES[2]);
      }
  }
}
