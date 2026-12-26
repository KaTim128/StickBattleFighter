import type { AbilityFx, Projectile } from '../abilities/ability-world';
import { drawBurst, type Palette } from './element-fx';
import { drawFloorSeal, inlay, type Project, type Pt, type SealLayers } from './seal-layers';
import { VOLUME, type VolumeLayer, type VolumeTones } from './volume-layer';

/**
 * The Spiritual Monk's jade light (owner, 26/12/2026; art: `docs/references/spiritual-monk`): the glass sphere he sits in with its turning runes, its outer
 * layers, the way it rings, shatters and closes again, and what his spirits' blows leave in the air. The sphere is drawn from the state of his `Ward` alone, so
 * every screen shows the same thing.
 */
export const JADE: VolumeTones = { deep: 0x04352a, hot: 0x18a86c, core: 0xd6ffe8 };
const PALE: VolumeTones = { deep: 0x18a86c, hot: 0x5ff0b0, core: 0xf0fff8 };
const DIM: VolumeTones = { deep: 0x021a14, hot: 0x0d5b40, core: 0x3aa87c };
const CLOUD: VolumeTones = { deep: 0x3aa87c, hot: 0xaef5d3, core: 0xf4fffa };
const GILT: Palette = { ...JADE, bright: 0x5ff0b0, matter: 'energy' };
const TAU = Math.PI * 2;

/** The barrier and hands of one monk. */
export interface WardView {
  readonly x: number;
  readonly y: number;
  readonly lift: number;
  /** 1 while he sits in it, 0 on his feet. */
  readonly seat: number;
  readonly layers: number;
  /** The most layers it may hold now (1 when nothing reinforces it). */
  readonly max: number;
  /** Share of the wait for it to stand again already served (1 = standing), and seconds of it left. */
  readonly ready: number;
  readonly downS: number;
  readonly hitS: number;
  readonly brokenS: number;
  /** Where the last blow came from, on the screen (radians). */
  readonly from: number;
  readonly hands: readonly { readonly x: number; readonly y: number; readonly z: number }[];
  /** The spirits he has standing. */
  readonly spirits: readonly SpiritView[];
  /** Sanctuary's light is mending them. */
  readonly mending: boolean;
}

export interface SpiritView {
  readonly x: number;
  readonly y: number;
  readonly heightM: number;
  readonly ageS: number;
  /** Under Spirit Command. */
  readonly ordered: boolean;
}

/** One blow or call, playing out. */
export interface JadeMark {
  readonly vfx: string;
  readonly x: number;
  readonly y: number;
  readonly dir: Pt;
  readonly r: number;
  readonly seed: number;
  ageS: number;
}

/** How long each mark takes, in seconds. */
const LASTS: Readonly<Record<string, number>> = {
  'jade-palm': 0.6,
  'cloud-somersault': 0.9,
  'staff-cyclone': 0.6,
  'pillar-slam': 0.9,
  'king-order': 1.1,
  'spiritual-sanctuary': 1.1,
  'spirit-command': 0.7,
  'spirit-command-mark': 0.8,
  'celestial-guardian': 1.6,
  'shield-bash': 0.4,
  'reaching-staff': 0.55,
  'celestial-sweep': 0.5,
  'celestial-cleave': 0.8,
  'celestial-thrust': 0.45,
  'celestial-judgement': 1.2,
};

/** The mark an effect event starts, if it is one of his. A blow that lands on several fighters at once starts one mark only. */
export function jadeMark(fx: AbilityFx, running: readonly JadeMark[]): JadeMark | null {
  if (!(fx.vfx in LASTS) || fx.kind === 'cast' || fx.kind === 'fizzle') return null;
  // A blow with a warning before it is drawn as it lands; a call is drawn as it is made.
  const lands = NOVAS.has(fx.vfx) || fx.vfx.startsWith('spirit-command');
  if (lands !== (fx.kind === 'impact')) return null;
  if (running.some((m) => m.vfx === fx.vfx && m.ageS < 0.2 && Math.hypot(m.x - fx.x, m.y - fx.y) < 0.6)) return null;
  const l = Math.hypot(fx.dirX ?? 1, fx.dirY ?? 0) || 1;
  return {
    vfx: fx.vfx,
    x: fx.x,
    y: fx.y,
    dir: { x: (fx.dirX ?? 1) / l, y: (fx.dirY ?? 0) / l },
    r: fx.radiusM ?? 1.5,
    seed: rand(fx.x * 3.1 + fx.y * 7.7),
    ageS: 0,
  };
}
const NOVAS = new Set([
  'jade-palm',
  'staff-cyclone',
  'pillar-slam',
  'king-order',
  'celestial-sweep',
  'celestial-cleave',
  'celestial-judgement',
]);

export const jadeLasts = (m: JadeMark): boolean => m.ageS < LASTS[m.vfx]!;

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const ease = (k: number): number => {
  const c = clamp01(k);
  return c * c * (3 - 2 * c);
};
const out3 = (k: number): number => 1 - (1 - clamp01(k)) ** 3;
const rand = (n: number): number => {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};

export type Among = (at: Pt, bias?: number) => VolumeLayer;

/** Radius of the sphere, and how high its middle is. */
const SPHERE_M = 1.02;
const MIDDLE_M = 0.92;
const LAYER_GAP_M = 0.13;

/** How long the pieces take to fly apart, and how long before it stands again they come together. */
const SHATTER_S = 0.85;
const GATHER_S = 0.9;

export function drawWards(P: Project, on: SealLayers, among: Among, wards: readonly WardView[], t: number): void {
  for (const w of wards) drawWard(P, on, among, w, t);
}

function drawWard(P: Project, on: SealLayers, among: Among, w: WardView, t: number): void {
  const standing = w.layers > 0;
  const z = w.lift + MIDDLE_M;
  const c = P(w.x, w.y, z);
  const struck = clamp01(1 - w.hitS / 0.55);
  // The seal under him: whole while the barrier stands; broken, its runes wake one by one until it is ready again.
  drawFloorSeal(on.floor, on.pool, w, 0.92, {
    points: 8,
    turn: t * 0.22,
    ink: 0x02140e,
    dark: standing ? 0.34 : 0.22,
    drawn: standing ? 1 : w.ready,
    lit: JADE,
    dim: DIM,
    alpha: standing ? 0.72 + 0.28 * struck : 0.5,
    heat: standing ? 0.35 + 0.5 * struck : 0.1 + 0.3 * w.ready,
  });
  if (standing) {
    const [back, front] = [among(w, -0.42), among(w, 0.42)];
    // Formed a moment ago (or just called up): it swells into place.
    const size = SPHERE_M * (1 - 0.05 * Math.sin(struck * Math.PI));
    back.light(c.x, c.y, size * 1.5, JADE, 0.3 + 0.35 * struck);
    const k = Math.min(0.99, w.hitS / 0.6);
    // The far wall, and the near one with the runes, its shine and the ripples of the last blow.
    back.add(VOLUME.dome, c.x, c.y, size, size, JADE, 0.85, 0.5, k, 0);
    front.add(VOLUME.dome, c.x, c.y, size, size, JADE, 1, 0, k, w.from);
    // Every further layer is a shell of its own outside it, turning the other way from the one within.
    for (let i = 1; i < w.layers; i++) {
      const r = size + i * LAYER_GAP_M;
      front.add(VOLUME.dome, c.x, c.y, r, r, i % 2 ? PALE : JADE, 0.9, 0, i + k, w.from);
    }
    // Where a lost layer was: its faint outline, until it has grown back.
    for (let i = Math.max(1, w.layers); i < w.max; i++) {
      const r = size + i * LAYER_GAP_M;
      front.ring(c.x, c.y, r, 1, 0.012, DIM, 0.4);
    }
    if (struck > 0) {
      const at = { x: c.x + Math.cos(w.from) * size * 0.9, y: c.y + Math.sin(w.from) * size * 0.9 };
      drawBurst(front, at.x, at.y, 0.42, GILT, 1 - struck, w.hitS < 1 ? 3 : 0);
    }
    handFlames(P, front, w, t);
  } else {
    shards(on, c, w, t);
  }
  if (w.mending) for (const s of w.spirits) mendingLight(P, among, w, s, t);
  for (const s of w.spirits) {
    arrival(P, on, among, s, t);
    if (s.ordered) orders(P, among, s, t);
  }
}

/** The glass flying apart as it breaks, and coming back together just before it stands again. */
function shards(on: SealLayers, c: Pt, w: WardView, t: number): void {
  const { air } = on;
  if (w.brokenS < SHATTER_S) {
    const k = w.brokenS / SHATTER_S;
    if (k < 0.4) drawBurst(air, c.x, c.y, SPHERE_M * 1.2, GILT, k / 0.4, 5);
    air.ring(c.x, c.y, SPHERE_M * (1 + 1.1 * out3(k)), 1, 0.2 * (1 - k), PALE, 1 - k, 0.3);
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * TAU + rand(i) * 0.3;
      const far = SPHERE_M * (0.8 + (0.6 + rand(i + 40)) * 1.5 * out3(k));
      const size = 0.09 + 0.13 * rand(i + 9);
      const x = c.x + Math.cos(a) * far;
      const y = c.y + Math.sin(a) * far * 0.9 + 1.7 * k * k;
      const spin = a + (rand(i + 3) - 0.5) * 14 * k;
      air.add(VOLUME.shard, x, y, size * 0.6, size, i % 3 ? JADE : PALE, 1 - ease((k - 0.55) / 0.45), rand(i), 0, spin);
    }
  }
  const near = clamp01(1 - w.downS / GATHER_S);
  if (w.downS <= 0 || near <= 0) return;
  const k = ease(near);
  air.light(c.x, c.y, SPHERE_M * 1.3, JADE, 0.4 * k);
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * TAU + (1 - k) * 2.4 + t * 0.2;
    const far = SPHERE_M * (1 + (1 - k) * (0.8 + rand(i)));
    const size = 0.08 + 0.1 * rand(i + 9);
    air.add(
      VOLUME.shard,
      c.x + Math.cos(a) * far,
      c.y + Math.sin(a) * far,
      size * 0.6,
      size,
      i % 3 ? JADE : PALE,
      k,
      rand(i),
      0,
      a + Math.PI / 2 + (1 - k) * 5,
    );
  }
}

/** A quiet flame over each of his hands. */
function handFlames(P: Project, v: VolumeLayer, w: WardView, t: number): void {
  if (w.seat < 0.3) return;
  w.hands.forEach((h, i) => {
    const p = P(h.x, h.y, h.z + 0.05);
    v.light(p.x, p.y - 0.1, 0.3, JADE, 0.4 * w.seat);
    v.flame(p.x, p.y, 0.075, 0.3 + 0.03 * Math.sin(t * 5 + i * 2), PALE, 0.9 * w.seat, i * 0.41 + 0.2);
  });
}

/** Sanctuary's light flowing from him into a spirit, and rising through it. */
function mendingLight(P: Project, among: Among, w: WardView, s: SpiritView, t: number): void {
  const v = among(s, 0.3);
  const from = { x: w.x, y: w.y, z: w.lift + MIDDLE_M };
  for (let i = 0; i < 12; i++) {
    const k = (i / 12 + t * 0.55) % 1;
    const e = ease(k);
    const p = P(
      from.x + (s.x - from.x) * e,
      from.y + (s.y - from.y) * e,
      from.z + (s.heightM * 0.55 - from.z) * e + Math.sin(k * Math.PI) * 0.7 + Math.sin(i * 2.1 + t * 3) * 0.08,
    );
    const size = 0.055 + 0.03 * Math.sin(k * Math.PI);
    v.light(p.x, p.y, size * 4.5, JADE, 0.45);
    v.add(VOLUME.mote, p.x, p.y, size, size * 1.6, PALE, Math.min(1, Math.sin(k * Math.PI) * 2.5), i * 0.1);
  }
  for (let i = 0; i < 3; i++) {
    const k = (t * 0.8 + i / 3) % 1;
    const p = P(s.x, s.y, s.heightM * k);
    v.add(VOLUME.ring, p.x, p.y, 0.62, 0.26, PALE, Math.sin(k * Math.PI) * 0.8, 0.2, 0.86);
  }
}

/** The ground opening under a spirit as it climbs out. */
function arrival(P: Project, on: SealLayers, among: Among, s: SpiritView, t: number): void {
  const lasts = 1.25;
  if (s.ageS >= lasts) return;
  const k = s.ageS / lasts;
  const r = s.heightM * 0.58;
  const fade = 1 - ease((k - 0.6) / 0.4);
  drawFloorSeal(on.floor, on.pool, s, r * out3(k * 3), {
    points: 6,
    turn: -t * 0.8,
    ink: 0x02140e,
    dark: 0.5,
    drawn: clamp01(k * 2.6),
    lit: JADE,
    dim: DIM,
    alpha: fade,
    heat: 1 - k,
  });
  const [back, front] = [among(s, -0.35), among(s, 0.35)];
  const p = P(s.x, s.y, 0);
  back.light(p.x, p.y - s.heightM * 0.45, s.heightM * 0.9, JADE, 0.6 * fade);
  // Flames standing round the rim, the far half behind it and the near half before it.
  const n = 14;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + 0.2;
    const q = P(s.x + Math.cos(a) * r * 0.8, s.y + Math.sin(a) * r * 0.8, 0);
    const tall = s.heightM * (0.28 + 0.3 * rand(i)) * Math.sin(clamp01(k * 1.5) * Math.PI);
    if (tall > 0.03)
      (Math.cos(a) + Math.sin(a) > 0 ? front : back).flame(
        q.x,
        q.y,
        tall * 0.26,
        tall,
        GILT,
        fade,
        i * 0.23,
        0,
        k * 0.5,
      );
  }
}

/** A spirit under orders: rings of light climbing it and a mark turning over its head. */
function orders(P: Project, among: Among, s: SpiritView, t: number): void {
  const front = among(s, 0.3);
  const top = P(s.x, s.y, s.heightM + 0.34 + 0.04 * Math.sin(t * 4));
  front.light(top.x, top.y, 0.5, JADE, 0.55);
  front.add(VOLUME.ring, top.x, top.y, 0.26, 0.12, PALE, 1, 0.1, 0.5);
  front.add(VOLUME.shard, top.x, top.y - 0.02, 0.07, 0.17, PALE, 1, 0.3, 0, Math.PI + Math.sin(t * 2) * 0.1);
  for (let i = 0; i < 5; i++) {
    const k = (t * 0.9 + i / 5) % 1;
    const a = i * 2.4 + t;
    const p = P(s.x + Math.cos(a) * 0.45, s.y + Math.sin(a) * 0.45, s.heightM * k);
    front.add(VOLUME.spark, p.x, p.y, 0.16, 0.03, PALE, Math.sin(k * Math.PI), i * 0.2, 0, -Math.PI / 2);
  }
}

/** A blade's path: a crescent of light swept about a point, bright at its leading edge and torn to nothing behind. */
function crescent(
  v: VolumeLayer,
  at: (a: number, r: number) => Pt,
  r: number,
  from: number,
  span: number,
  k: number,
  wide: number,
  alpha: number,
): void {
  const n = 26;
  const head = from + span * out3(k);
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1);
    const a = head - u * span * 0.62;
    if ((a - from) * Math.sign(span) < 0) break;
    const [p, q] = [at(a, r), at(a + span * 0.02, r)];
    const turn = Math.atan2(q.y - p.y, q.x - p.x);
    const fat = wide * (1 - u) ** 0.8;
    v.add(VOLUME.jet, p.x, p.y, r * 0.2, fat, u < 0.3 ? PALE : GILT, alpha * (1 - u * 0.8), u, 0, turn);
  }
}

/** Which way a hand flying along `dir` leans on the screen (its fingers trail a little), and whether it is the left or the right one. */
const across = (P: Project, d: Pt): number => P(d.x, d.y, 0).x - P(0, 0, 0).x;
const palmLean = (P: Project, d: Pt): number => -0.3 * across(P, d);
const mirrored = (P: Project, d: Pt): number => (across(P, d) < 0 ? 1 : 0);

/** The great hand of Jade Palm in flight, pushing the air ahead of it and trailing the light it was drawn from. True when `p` is one. */
export function drawPalm(P: Project, on: SealLayers, among: Among, p: Projectile, t: number): boolean {
  if (p.def.vfx !== 'jade-palm') return false;
  const v = among(p, 0.5);
  const at = P(p.x, p.y, 1);
  const flown = p.travelledM;
  const grown = out3(flown / 1.6);
  const size = 0.42 + 0.68 * grown;
  const behind = P(p.x - p.dir.x, p.y - p.dir.y, 1);
  const turn = Math.atan2(at.y - behind.y, at.x - behind.x);
  v.light(at.x, at.y, 1.7, JADE, 0.7);
  // The arm of light it reaches out on, back toward the barrier.
  const long = Math.min(flown, 2.4) * Math.hypot(at.x - behind.x, at.y - behind.y);
  const [ux, uy] = [Math.cos(turn), Math.sin(turn)];
  for (let i = 0; i < 3; i++) {
    const off = (i - 1) * 0.22 * size;
    v.add(
      VOLUME.jet,
      at.x - ux * (long * 0.5 + 0.15) - uy * off,
      at.y - uy * (long * 0.5 + 0.15) + ux * off,
      long * 0.55 + 0.1,
      (i === 1 ? 0.34 : 0.17) * size,
      i === 1 ? GILT : PALE,
      0.55,
      i * 0.3 + p.x * 0.1,
      0,
      turn,
    );
  }
  v.add(
    VOLUME.ring,
    at.x + ux * 0.32,
    at.y + uy * 0.32,
    0.2 + 0.05 * Math.sin(t * 22),
    size * 0.95,
    PALE,
    0.5,
    0.2,
    0.75,
    turn,
  );
  v.add(VOLUME.palm, at.x, at.y, size, size, PALE, 1, 0.3, mirrored(P, p.dir), palmLean(P, p.dir));
  on.pool.light(p.x, p.y, 1.3, JADE, 0.55);
  return true;
}

export function drawJadeMarks(P: Project, on: SealLayers, among: Among, marks: readonly JadeMark[], t: number): void {
  for (const m of marks) {
    const k = m.ageS / LASTS[m.vfx]!;
    const fade = 1 - ease((k - 0.55) / 0.45);
    const { air, pool, floor } = on;
    const c = P(m.x, m.y, 0.9);
    switch (m.vfx) {
      case 'jade-palm': {
        // The hand flattens on what it met and bursts: its print hangs in the air as the push goes on through.
        const v = among(m, 0.6);
        const big = 0.95 + 0.7 * out3(k * 1.6);
        const e = P(m.x + m.dir.x * 0.4, m.y + m.dir.y * 0.4, 1);
        v.light(e.x, e.y, 2, JADE, 0.9 * fade);
        if (k < 0.45)
          v.add(VOLUME.palm, e.x, e.y, big, big, PALE, 1 - k / 0.45, m.seed, mirrored(P, m.dir), palmLean(P, m.dir));
        for (let i = 0; i < 3; i++) {
          const q = clamp01(k * 1.7 - i * 0.16);
          if (q <= 0) continue;
          const o = P(m.x + m.dir.x * (0.4 + q * 1.5), m.y + m.dir.y * (0.4 + q * 1.5), 1);
          const turn = Math.atan2(o.y - e.y, o.x - e.x);
          v.add(VOLUME.ring, o.x, o.y, 0.3 + 0.25 * q, 0.6 + 0.8 * q, PALE, Math.sin(q * Math.PI), i * 0.3, 0.7, turn);
        }
        drawBurst(air, e.x, e.y, 0.95, GILT, clamp01(k * 1.4), m.seed);
        break;
      }
      case 'cloud-somersault': {
        // The wisp he rides: puffs curling up along his path one after another and thinning out behind him.
        const v = among({ x: m.x + m.dir.x * 2.8, y: m.y + m.dir.y * 2.8 }, -0.4);
        for (let i = 0; i < 15; i++) {
          const u = (i + 0.5) / 15;
          const q = clamp01((k * 1.9 - u) / 0.9);
          if (q <= 0) continue;
          const side = (rand(i + m.seed) - 0.5) * 0.5;
          const p = P(
            m.x + m.dir.x * m.r * u - m.dir.y * side,
            m.y + m.dir.y * m.r * u + m.dir.x * side,
            0.16 + 0.4 * q * rand(i * 3),
          );
          const size = (0.24 + 0.2 * rand(i * 1.7)) * (0.7 + 0.8 * out3(q));
          v.add(VOLUME.gas, p.x, p.y, size, size * 0.72, CLOUD, 0.85 * (1 - ease(q)), rand(i), 0.2 + q * 0.5, 0);
          if (i % 3 === 0)
            v.add(VOLUME.ring, p.x, p.y, size * 0.8, size * 0.5, PALE, 0.5 * Math.sin(q * Math.PI), u, 0.8);
        }
        pool.light(m.x + m.dir.x * m.r * 0.5, m.y + m.dir.y * m.r * 0.5, m.r * 0.6, JADE, 0.4 * fade);
        break;
      }
      case 'staff-cyclone': {
        const flat = (z: number) => (a: number, r: number) => P(m.x + Math.cos(a) * r, m.y + Math.sin(a) * r, z);
        const v = among(m, 0.9);
        for (let i = 0; i < 3; i++) {
          const q = clamp01(k * 1.7 - i * 0.12);
          if (q > 0)
            crescent(
              v,
              flat(0.7 + i * 0.32),
              m.r * (0.95 - i * 0.14),
              m.seed * TAU + i * 1.9,
              TAU * 1.2,
              q,
              0.24,
              fade,
            );
        }
        // Dust and light dragged round with the staff.
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * TAU + k * 5;
          const r = m.r * (0.6 + 0.5 * out3(k)) * (0.8 + 0.3 * rand(i));
          const p = P(m.x + Math.cos(a) * r, m.y + Math.sin(a) * r, 0.1 + 0.5 * k * rand(i * 2.3));
          v.add(VOLUME.gas, p.x, p.y, 0.3, 0.2, DIM, 0.55 * fade, rand(i), 0.3 + k * 0.6);
        }
        pool.ring(m.x, m.y, m.r * out3(k * 2), 1, 0.1, JADE, fade, 0.3);
        break;
      }
      case 'pillar-slam': {
        wound(P, on, among, m, k, fade, 7);
        pool.ring(m.x, m.y, m.r * out3(k * 1.8), 1, 0.16, PALE, fade, 0.5);
        const p = P(m.x, m.y, 0);
        const flash = clamp01(1 - k * 3.4);
        among(m, 0.9).add(VOLUME.jet, p.x, p.y - 1.3, 1.5, 0.3 * (0.4 + flash), PALE, flash, m.seed, 0, Math.PI / 2);
        break;
      }
      case 'king-order': {
        // Where he was sent: a small seal that closes on the mark, and a point of light standing over it.
        const r = 0.9 - 0.45 * out3(k * 2.4);
        drawFloorSeal(floor, pool, m, r, {
          points: 4,
          turn: t * 1.8,
          ink: 0x02140e,
          dark: 0.4,
          drawn: clamp01(k * 4),
          lit: PALE,
          dim: DIM,
          alpha: fade,
          heat: 1 - k,
        });
        const p = P(m.x, m.y, 2.5 - 0.35 * out3(k * 3));
        air.light(p.x, p.y, 0.5, JADE, 0.6 * fade);
        air.add(VOLUME.shard, p.x, p.y, 0.09, 0.3, PALE, fade, 0.3, 0, Math.PI);
        break;
      }
      case 'spiritual-sanctuary':
      case 'celestial-guardian': {
        const great = m.vfx === 'celestial-guardian';
        const r = (great ? 3.4 : 1.9) * out3(k * 2);
        drawFloorSeal(floor, pool, m, r, {
          points: great ? 12 : 8,
          turn: -t * 0.5,
          ink: 0x02140e,
          dark: 0.42,
          drawn: clamp01(k * 2.2),
          lit: JADE,
          dim: DIM,
          alpha: fade,
          heat: 1 - k * 0.6,
        });
        // Rings of runes rising off the floor one after another round him.
        for (let i = 0; i < (great ? 5 : 3); i++) {
          const q = clamp01(k * 1.7 - i * 0.16);
          if (q <= 0 || q >= 1) continue;
          const p = P(m.x, m.y, q * (great ? 3 : 1.9));
          const w = r * (1 - 0.35 * q);
          on.rear.add(VOLUME.ring, p.x, p.y, w * 1.24, w * 0.62, PALE, Math.sin(q * Math.PI), i * 0.2, 0.72);
          on.rear.light(p.x, p.y, w * 1.2, JADE, 0.3 * Math.sin(q * Math.PI));
        }
        break;
      }
      case 'spirit-command':
      case 'spirit-command-mark': {
        const mark = m.vfx === 'spirit-command-mark';
        const r = (mark ? 1 : 5.5) * out3(k * 1.3);
        pool.ring(m.x, m.y, r, 1, mark ? 0.09 : 0.14, PALE, fade, 0.2);
        pool.light(m.x, m.y, r * 1.2, JADE, 0.4 * fade);
        if (mark)
          for (let i = 0; i < 10; i++) {
            const a = (i / 10) * TAU;
            const q = clamp01(k * 1.6 - rand(i) * 0.5);
            const p = P(m.x + Math.cos(a) * 0.55, m.y + Math.sin(a) * 0.55, q * 2.1);
            air.add(VOLUME.spark, p.x, p.y, 0.3, 0.05, PALE, Math.sin(q * Math.PI), i * 0.1, 0, -Math.PI / 2);
          }
        else drawBurst(air, c.x, c.y - 0.2, 0.8, GILT, clamp01(k * 1.6), m.seed);
        break;
      }
      case 'shield-bash': {
        // The air squeezed flat in front of both shields.
        const v = among(m, 0.5);
        const f = 0.7 + 1.1 * out3(k);
        for (let i = -3; i <= 3; i++) {
          const a = Math.atan2(m.dir.y, m.dir.x) + i * 0.24;
          const p = P(m.x + Math.cos(a) * f, m.y + Math.sin(a) * f, 0.95);
          const q = P(m.x + Math.cos(a) * (f + 0.4), m.y + Math.sin(a) * (f + 0.4), 0.95);
          v.add(
            VOLUME.jet,
            p.x,
            p.y,
            0.5,
            0.26,
            i % 2 ? GILT : PALE,
            fade,
            i * 0.17 + 1,
            0,
            Math.atan2(q.y - p.y, q.x - p.x),
          );
        }
        const e = P(m.x + m.dir.x * f, m.y + m.dir.y * f, 0.95);
        v.light(e.x, e.y, 1.3, JADE, 0.7 * fade);
        break;
      }
      case 'reaching-staff': {
        // Rings of parted air down the line the staff took, and a burst off its end.
        const v = among(m, 0.6);
        const [a, b] = [P(m.x, m.y, 1.1), P(m.x + m.dir.x * m.r, m.y + m.dir.y * m.r, 1.1)];
        const turn = Math.atan2(b.y - a.y, b.x - a.x);
        for (let i = 0; i < 4; i++) {
          const s = 0.34 + i * 0.2;
          const q = clamp01(k * 1.7 - i * 0.1);
          if (q <= 0) continue;
          const [x, y] = [a.x + (b.x - a.x) * s, a.y + (b.y - a.y) * s];
          v.add(
            VOLUME.ring,
            x,
            y,
            0.1 + 0.08 * q,
            0.2 + 0.34 * q,
            PALE,
            Math.sin(q * Math.PI) * 0.9,
            i * 0.3,
            0.78,
            turn,
          );
        }
        v.light(b.x, b.y, 0.9, JADE, 0.8 * fade);
        drawBurst(v, b.x, b.y, 0.62, GILT, clamp01(k * 1.5), m.seed);
        for (let i = 0; i < 7; i++) {
          const w = turn + (rand(i + m.seed) - 0.5) * 1.5;
          const far = (0.3 + 0.7 * rand(i * 2.1)) * out3(k * 1.6);
          v.add(VOLUME.spark, b.x + Math.cos(w) * far, b.y + Math.sin(w) * far, 0.17, 0.03, PALE, fade, i * 0.1, 0, w);
        }
        break;
      }
      case 'celestial-sweep': {
        const flat = (z: number) => (a: number, r: number) => P(m.x + Math.cos(a) * r, m.y + Math.sin(a) * r, z);
        const v = among(m, 0.9);
        crescent(v, flat(1.2), m.r * 0.92, m.seed * TAU, TAU * 1.15, clamp01(k * 1.5), 0.36, fade);
        crescent(v, flat(1), m.r * 0.66, m.seed * TAU - 0.3, TAU * 1.1, clamp01(k * 1.5), 0.2, fade * 0.8);
        pool.ring(m.x, m.y, m.r * out3(k * 2), 1, 0.12, JADE, fade, 0.1);
        break;
      }
      case 'celestial-cleave': {
        wound(P, on, among, m, k, fade, 5);
        const v = among(m, 0.9);
        const flash = clamp01(1 - k * 3);
        const p = P(m.x, m.y, 0);
        v.add(VOLUME.jet, p.x, p.y - 1.7, 1.9, 0.34 * (0.4 + flash), PALE, flash, m.seed, 0, Math.PI / 2);
        break;
      }
      case 'celestial-thrust': {
        const v = among(m, 0.7);
        const long = m.r * out3(k * 2.4);
        const a = P(m.x + m.dir.x * 0.8, m.y + m.dir.y * 0.8, 1.35);
        const b = P(m.x + m.dir.x * long, m.y + m.dir.y * long, 1.2);
        const [mx, my, turn] = [(a.x + b.x) / 2, (a.y + b.y) / 2, Math.atan2(b.y - a.y, b.x - a.x)];
        const half = Math.max(0.2, Math.hypot(b.x - a.x, b.y - a.y) / 2);
        v.light(mx, my, half * 1.6, JADE, 0.6 * fade);
        v.add(VOLUME.jet, mx, my, half, 0.42 * fade, GILT, 1, m.seed, 0, turn);
        v.add(VOLUME.jet, mx, my, half, 0.2 * fade, PALE, 1, m.seed + 0.3, 0, turn);
        for (let i = 0; i < 3; i++) {
          const q = clamp01(k * 1.4 - i * 0.12);
          const s = 0.35 + i * 0.32;
          const p = { x: a.x + (b.x - a.x) * s, y: a.y + (b.y - a.y) * s };
          v.add(VOLUME.ring, p.x, p.y, 0.2, 0.35 + 0.5 * q, PALE, Math.sin(q * Math.PI), i * 0.3, 0.75, turn);
        }
        break;
      }
      case 'celestial-judgement': {
        wound(P, on, among, m, k, fade, 16);
        drawFloorSeal(floor, pool, m, m.r * out3(k * 3), {
          points: 12,
          turn: t * 0.3,
          ink: 0x02140e,
          dark: 0.3,
          drawn: 1,
          lit: PALE,
          dim: DIM,
          alpha: fade,
          heat: 1 - k,
        });
        // The shock wave: a wall of fire running outward.
        const r = m.r * out3(k * 1.5);
        for (let i = 0; i < 26; i++) {
          const a = (i / 26) * TAU;
          const p = { x: m.x + Math.cos(a) * r, y: m.y + Math.sin(a) * r };
          const q = P(p.x, p.y, 0);
          const tall = (0.7 + 0.6 * rand(i + m.seed)) * (1 - k * 0.7);
          (Math.cos(a) + Math.sin(a) > 0 ? air : on.rear).flame(
            q.x,
            q.y,
            tall * 0.42,
            tall,
            GILT,
            fade,
            i * 0.19,
            0,
            k * 0.7,
          );
        }
        break;
      }
    }
  }
}

/** Ground split open by a blade: burning cracks, slabs thrown up and flames standing in them. */
function wound(P: Project, on: SealLayers, among: Among, m: JadeMark, k: number, fade: number, flames: number): void {
  on.pool.add(VOLUME.cracks, m.x, m.y, m.r * 0.95, m.r * 0.95, JADE, fade, m.seed, 1 - k);
  on.pool.light(m.x, m.y, m.r * 1.4, JADE, 0.8 * (1 - k));
  const lines = Array.from({ length: 7 }, (_, i): [Pt, Pt] => {
    const a = (i / 7) * TAU + m.seed * 5;
    const far = m.r * (0.5 + 0.5 * rand(i)) * out3(k * 4);
    return [
      { x: m.x + Math.cos(a) * 0.15, y: m.y + Math.sin(a) * 0.15 },
      { x: m.x + Math.cos(a + 0.12) * far, y: m.y + Math.sin(a + 0.12) * far },
    ];
  });
  inlay(on.floor, lines, 0.05, JADE, fade);
  const v = among(m, 0.8);
  const c = P(m.x, m.y, 0.3);
  if (k < 0.45) drawBurst(v, c.x, c.y, m.r * 0.62, GILT, k / 0.45, m.seed);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU + m.seed;
    const far = m.r * (0.25 + 0.6 * rand(i + 5)) * out3(k * 1.4);
    const up = 1.5 * rand(i + 2) * Math.sin(clamp01(k * 1.5) * Math.PI);
    const p = P(m.x + Math.cos(a) * far, m.y + Math.sin(a) * far, up);
    const size = 0.09 + 0.1 * rand(i + 8);
    v.add(
      VOLUME.rock,
      p.x,
      p.y,
      size,
      size,
      { deep: 0x1c2a24, hot: 0x4c6257, core: 0x9fe8c6 },
      fade,
      rand(i),
      0,
      k * 6 + i,
    );
  }
  for (let i = 0; i < flames; i++) {
    const a = i * 2.4 + m.seed * 9;
    const far = m.r * 0.75 * Math.sqrt((i + 0.5) / flames);
    const q = P(m.x + Math.cos(a) * far, m.y + Math.sin(a) * far, 0);
    const tall = (0.6 + 0.7 * rand(i)) * Math.sin(clamp01(k * 1.25 + 0.1) * Math.PI);
    if (tall > 0.05) v.flame(q.x, q.y, tall * 0.3, tall, GILT, fade, i * 0.27, 0, k * 0.4);
  }
}

/** The warning of one of the celestial's blows: a seal that draws itself as the moment nears. */
export function drawJadeWarning(on: SealLayers, at: Pt, r: number, k: number, t: number): void {
  drawFloorSeal(on.floor, on.pool, at, r, {
    points: 8,
    turn: t * 0.4,
    ink: 0x02140e,
    dark: 0.3,
    drawn: k,
    lit: JADE,
    dim: DIM,
    alpha: 0.9,
    heat: k,
  });
}
