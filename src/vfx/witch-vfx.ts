import type { WitchView } from '../abilities/witch-world';
import { drawBurst, type Palette } from './element-fx';
import { ribbon } from './ink-strokes';
import { drawFloorSeal, inlay, type Project, type Pt, type SealLayers } from './seal-layers';
import { VOLUME, type VolumeTones } from './volume-layer';

type Pt3 = { x: number; y: number; z: number };

const INK = 0x140b03;
/** The chains' metal, the light of his hexes, and the grooves not yet lit. */
const METAL: VolumeTones = { deep: 0x4a2a06, hot: 0xc98a1e, core: 0xffe9a8 };
const HEX: VolumeTones = { deep: 0x7a4204, hot: 0xffb52e, core: 0xfff1c4 };
const DIM: VolumeTones = { deep: 0x2a1804, hot: 0x6e4710, core: 0xb98a3c };
const NIGHT: VolumeTones = { deep: 0x020102, hot: 0x070403, core: 0x150c06 };
const STONE: VolumeTones = { deep: 0x2b2521, hot: 0x6d625a, core: 0xb5a898 };
const DUST: VolumeTones = { deep: 0x3b2f24, hot: 0x8a7760, core: 0xcdbb9f };
/** His palette as the shared bursts take it. */
const GILT: Palette = { ...HEX, bright: 0xffd061, matter: 'steel' };
const TAU = Math.PI * 2;

/** Where a fighter stands and where its two hands are, in the world. */
export interface WitchBody {
  readonly x: number;
  readonly y: number;
  readonly lift: number;
  readonly near: Pt3;
  readonly far: Pt3;
}

/** The two chain blades in his hands (Twin Chain Reapers), and the swing they are in. */
export interface ReaperView {
  readonly body: WitchBody;
  readonly aim: Pt;
  /** The running swing's id, how far through it he is (0..1), and where its blow begins and ends. */
  readonly swing: string | null;
  readonly k: number;
  readonly from: number;
  readonly to: number;
  /** 0 as they form or run out, 1 whole. */
  readonly form: number;
}

export interface WitchScene {
  readonly casts: readonly WitchView[];
  readonly body: (id: string) => WitchBody | null;
  readonly reapers: readonly ReaperView[];
  /** Hexbreaker's brand: who wears it, and how close it is to going off (0..1). */
  readonly brands: readonly { readonly x: number; readonly y: number; readonly lift: number; readonly k: number }[];
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const ease = (k: number): number => {
  const c = clamp01(k);
  return c * c * (3 - 2 * c);
};
const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
const mix3 = (a: Pt3, b: Pt3, k: number): Pt3 => ({ x: mix(a.x, b.x, k), y: mix(a.y, b.y, k), z: mix(a.z, b.z, k) });

const rand = (n: number): number => {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};

/** A chain through points on the screen: its metal, over the light its magic throws. `run` metres of it have already passed the first point. */
function links(on: SealLayers, pts: readonly Pt[], half: number, alpha = 1, run = 0): void {
  for (let i = 1; i < pts.length; i += 2) on.air.light(pts[i]!.x, pts[i]!.y, half * 5, HEX, 0.34 * alpha);
  on.air.chain(pts, half, METAL, alpha, run);
}

/** A chain hanging between two places: `sag` metres low in the middle, `wave` a ripple running down it. */
function chain(
  on: SealLayers,
  P: Project,
  a: Pt3,
  b: Pt3,
  sag: number,
  wave: number,
  t: number,
  half = 0.075,
  alpha = 1,
  run = 0,
): void {
  const long = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  if (long < 0.05) return;
  const n = Math.max(4, Math.ceil(long * 3.2));
  const [sx, sy] = [-(b.y - a.y) / long, (b.x - a.x) / long];
  const pts = Array.from({ length: n + 1 }, (_, i) => {
    const k = i / n;
    const bow = Math.sin(k * Math.PI);
    const w = Math.sin(k * 11 - t * 26) * wave * bow;
    const p = mix3(a, b, k);
    return P(p.x + sx * w, p.y + sy * w, Math.max(0.03, p.z - sag * bow));
  });
  links(on, pts, half, alpha, run);
}

/** The gilt blade on the end of a chain, its cutting side turned the way it swings. */
function hookBlade(on: SealLayers, at: Pt, depth: number, dir: number, size: number, t: number, alpha = 1): void {
  const roll = 0.5 + Math.sin(t * 3) * 0.12;
  // The blade curls downward whichever way it flies.
  on.solid(
    'reaper-blade',
    { ...at, depth },
    size,
    { angle: dir, roll: Math.cos(dir) < 0 ? Math.PI - roll : roll },
    alpha,
  );
  on.air.light(at.x + Math.cos(dir) * 0.35 * size, at.y + Math.sin(dir) * 0.35 * size, 0.55 * size, HEX, 0.35 * alpha);
}

/** Bands of chain drawn tight round a body, `k` how far they have closed: the half before the body, so it is seen to go round behind. */
function shackles(on: SealLayers, P: Project, b: Pt & { lift: number }, k: number, t: number, alpha: number): void {
  for (const [z, r] of [
    [0.42, 0.24],
    [0.78, 0.28],
    [1.12, 0.3],
  ] as const) {
    const shown = clamp01(k * 3 - (z - 0.42) * 2.4);
    if (shown <= 0) continue;
    const pts = Array.from({ length: 9 }, (_, i) => {
      const a = Math.PI / 4 + (i / 8 - 0.5) * Math.PI * 1.12 * shown;
      return P(b.x + Math.cos(a) * r, b.y + Math.sin(a) * r, b.lift + z + Math.sin(a * 2 + z * 5) * 0.035);
    });
    links(on, pts, 0.058, alpha, t * 0.12 * (z > 0.7 && z < 1 ? -1 : 1) + 9);
  }
}

/** The hex itself, facing the viewer: a ring of light, a six-pointed star and a slit eye. */
function hexMark(on: SealLayers, c: Pt, r: number, t: number, alpha: number, beat: number): void {
  const { air } = on;
  const at = (a: number, q: number): Pt => ({ x: c.x + Math.cos(a) * q, y: c.y + Math.sin(a) * q });
  air.light(c.x, c.y, r * (2.4 + 0.5 * beat), HEX, (0.4 + 0.35 * beat) * alpha);
  air.ring(c.x, c.y, r, 1, r * 0.16, HEX, alpha, 0.3);
  const star = [0, 1, 2, 3, 4, 5].map((i): [Pt, Pt] => {
    const a = t * 0.9 + (i / 6) * TAU;
    return [at(a, r * 0.94), at(a + TAU / 3, r * 0.94)];
  });
  inlay(on.paint, star, r * 0.13, HEX, alpha);
  air.add(VOLUME.orb, c.x, c.y, r * 0.42, r * 0.24, HEX, alpha, 0.4);
  air.add(VOLUME.shard, c.x, c.y, r * 0.09, r * 0.21, NIGHT, alpha, 0.1);
}

/** Stone thrown up and falling back round a point of the floor, `k` (0..1) of the way through. */
function rubble(on: SealLayers, P: Project, c: Pt, spread: number, n: number, k: number, seed: number): void {
  if (k <= 0 || k >= 1) return;
  for (let i = 0; i < n; i++) {
    const a = seed * 5 + (i / n) * TAU + rand(seed + i);
    const out = spread * (0.4 + 0.8 * rand(seed + i * 3)) * k;
    const high = (0.5 + 0.9 * rand(seed + i * 7)) * spread * 4 * k * (1 - k);
    const p = P(c.x + Math.cos(a) * out, c.y + Math.sin(a) * out, high);
    const size = 0.05 + 0.07 * rand(seed + i * 11);
    on.air.add(VOLUME.rock, p.x, p.y, size, size, STONE, Math.min(1, 5 - 5 * k), i * 0.19, 0, a + k * 6);
  }
}

/** Dust rolling out along the floor from a ring `rad` metres out. */
function dust(on: SealLayers, P: Project, c: Pt, rad: number, n: number, size: number, alpha: number): void {
  if (alpha <= 0.02) return;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + rand(i) * 0.6;
    const p = P(c.x + Math.cos(a) * rad, c.y + Math.sin(a) * rad, 0.08);
    const s = size * (0.75 + 0.5 * rand(i + 9));
    (Math.cos(a) + Math.sin(a) > 0 ? on.air : on.rear).add(
      VOLUME.gas,
      p.x,
      p.y,
      s * 1.3,
      s * 0.8,
      DUST,
      0.75 * alpha,
      i * 0.27,
      1 - alpha,
    );
  }
}

function drawHook(on: SealLayers, P: Project, c: WitchView, s: WitchScene, t: number): void {
  const me = s.body(c.casterId);
  if (!me || c.phase === 'strike') return;
  const hex = c.ability === 'hexboundPursuit';
  const k = clamp01(c.t / Math.max(0.01, c.dur));
  const foe = c.ids[0] ? s.body(c.ids[0]) : null;
  const out: Pt3 = foe ? { x: foe.x, y: foe.y, z: foe.lift + 0.95 } : { x: c.x, y: c.y, z: 0.95 };
  const hand = me.near;
  const tip = c.phase === 'retract' ? mix3(out, hand, ease(k)) : out;
  const taut = c.phase === 'reel' || c.phase === 'wind';
  const at = P(tip.x, tip.y, tip.z);
  const from = P(hand.x, hand.y, hand.z);
  const dir = Math.atan2(at.y - from.y, at.x - from.x);
  const alpha = c.phase === 'retract' ? 1 - k * 0.7 : 1;
  // A hex bolt is only a streak of light until it takes hold; then the chain is there.
  if (hex && !taut) {
    const back = P(mix(hand.x, tip.x, 0.55), mix(hand.y, tip.y, 0.55), mix(hand.z, tip.z, 0.55));
    on.air.tube(back.x, back.y, at.x, at.y, 0.13, HEX, 0.9 * alpha, 0, VOLUME.spark);
    hexMark(on, at, 0.2, t * 4, alpha, 1);
    return;
  }
  // Reeled in, the links run back into his fist (or he climbs along them).
  const run = c.phase === 'reel' && !c.zip ? 20 - c.t * 9 : 0;
  chain(on, P, hand, tip, taut ? 0.03 : 0.16, taut ? 0 : 0.13, t, hex ? 0.072 : 0.095, alpha, run);
  if (foe) {
    shackles(on, P, foe, 0.72, t, 1);
    // Strain at both ends of a taut chain: sparks shaken off the links.
    for (let i = 0; i < 5; i++) {
      const life = (t * 3.1 + i * 0.29) % 1;
      const p = P(
        mix(hand.x, tip.x, (i + 0.5) / 5),
        mix(hand.y, tip.y, (i + 0.5) / 5),
        mix(hand.z, tip.z, (i + 0.5) / 5),
      );
      on.air.add(
        VOLUME.mote,
        p.x + (rand(i + 3) - 0.5) * life * 0.7,
        p.y + life * life * 0.6,
        0.03,
        0.045,
        HEX,
        1 - life,
      );
    }
  } else hookBlade(on, at, P(tip.x, tip.y, 0).y, dir, 0.95, t, alpha);
  if (foe && hex) hexMark(on, P(foe.x, foe.y, foe.lift + 2.15), 0.18, t, 1, 0.5 + 0.5 * Math.sin(t * 12));
}

function drawGrave(on: SealLayers, P: Project, c: WitchView, s: WitchScene, t: number): void {
  const k = clamp01(c.t / Math.max(0.01, c.dur));
  const r = c.radiusM;
  const look = { points: 6, ink: INK, lit: HEX, dim: DIM };
  if (c.phase === 'burrow') {
    // The floor splits along the way from him to the spot, stone kicked up where the chains are now; then the spot glows and closes.
    const me = s.body(c.casterId);
    if (me) {
      const run = ease(k * 2.2);
      const long = Math.hypot(c.x - me.x, c.y - me.y) || 1;
      const n = Math.max(3, Math.ceil(long * 1.7));
      const spot = (q: number): Pt => {
        const wob = Math.sin(q * 17 + 1.3) * 0.16 * Math.sin(q * Math.PI);
        return {
          x: mix(me.x, c.x, q) - ((c.y - me.y) / long) * wob,
          y: mix(me.y, c.y, q) + ((c.x - me.x) / long) * wob,
        };
      };
      for (let i = 1; i <= n * run; i++) {
        const p = spot(i / n);
        on.pool.add(VOLUME.cracks, p.x, p.y, 0.5, 0.5, HEX, 1 - k * 0.6, i * 0.37, 1 - k * 0.7);
      }
      if (run < 1) {
        const head = spot(run);
        on.pool.light(head.x, head.y, 1, HEX, 0.8);
        rubble(on, P, head, 0.45, 6, (t * 2.4) % 1, Math.floor(t * 2.4));
        dust(on, P, head, 0.25, 4, 0.2, 0.7);
      }
    }
    const turn = t * 1.5;
    drawFloorSeal(on.floor, on.pool, c, r, {
      ...look,
      turn,
      dark: 0.25 + 0.4 * k,
      drawn: ease(k * 1.15),
      alpha: 0.55 + 0.45 * k,
      heat: k,
    });
    return;
  }
  const fade = c.phase === 'release' ? 1 - ease(k) : 1;
  drawFloorSeal(on.floor, on.pool, c, r, {
    ...look,
    turn: t * 0.6,
    dark: 0.55,
    drawn: 1,
    alpha: fade,
    heat: 0.8 * fade,
  });
  const burst = c.phase === 'hold' || !c.ids.length ? c.t / 0.55 : 1;
  rubble(on, P, c, r * 1.1, 14, burst, 3);
  dust(on, P, c, r * (0.7 + 0.6 * clamp01(burst)), 10, 0.34, 1 - clamp01(burst));
  const N = 6;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * TAU + 0.35;
    const root: Pt3 = { x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r, z: 0.03 };
    // The hole each chain came up through, broken stone lipped round it.
    on.pool.add(VOLUME.cracks, root.x, root.y, 0.42, 0.42, HEX, fade, i * 0.31, fade);
    on.floor.circle(root.x, root.y, 0.13).fill({ color: INK, alpha: 0.95 * fade });
    for (let q = 0; q < 4; q++) {
      const b = (q / 4) * TAU + i;
      const p = P(root.x + Math.cos(b) * 0.17, root.y + Math.sin(b) * 0.17, 0.02);
      on.air.add(VOLUME.rock, p.x, p.y, 0.055, 0.045, STONE, fade, i * 0.13 + q * 0.21, 0, b);
    }
    const held = c.ids.length ? s.body(c.ids[i % c.ids.length]!) : null;
    if (c.phase === 'hold' && held) {
      const up = ease(c.t / 0.14);
      const to: Pt3 = { x: held.x, y: held.y, z: held.lift + 0.35 + (i % 3) * 0.33 };
      chain(on, P, root, mix3(root, to, up), -0.08 * (1 - up), 0.02, t, 0.076);
    } else {
      // Nobody there, or let go: the chain lashes up on its own and sinks back.
      const high = (c.phase === 'release' ? Math.sin(Math.min(1, k * 1.6) * Math.PI) : 1) * 1.25;
      const top: Pt3 = { x: mix(root.x, c.x, 0.45), y: mix(root.y, c.y, 0.45), z: high };
      if (high > 0.08) chain(on, P, root, top, -0.14, 0.1, t + i, 0.072, fade);
    }
  }
  if (c.phase === 'hold')
    for (const id of c.ids) {
      const b = s.body(id);
      if (b) shackles(on, P, b, c.t / 0.25, t, 1);
    }
}

/** The eclipse at the middle of the seal: a black sun, its corona burning higher as the count runs out. */
function blackSun(on: SealLayers, c: Pt, sun: number, closing: number, t: number): void {
  const { pool } = on;
  pool.light(c.x, c.y, sun * (2.6 + closing), HEX, 0.8);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU + t * 0.4;
    const long = sun * (0.75 + 0.3 * Math.sin(t * 5 + i * 2.1) + 0.55 * closing);
    const [x, y] = [c.x + Math.cos(a) * sun * 0.82, c.y + Math.sin(a) * sun * 0.82];
    pool.flame(x, y, sun * 0.24, long, HEX, 1, i * 0.17, a + Math.PI / 2);
  }
  pool.ring(c.x, c.y, sun * 1.02, 1, 0.12, HEX, 1, 0.8);
  pool.add(VOLUME.orb, c.x, c.y, sun, sun, NIGHT, 1, 0.2);
}

function drawEclipse(on: SealLayers, P: Project, c: WitchView, s: WitchScene, t: number): void {
  const k = clamp01(c.t / Math.max(0.01, c.dur));
  const open = c.phase === 'grow' ? ease(k) : 1;
  const fade = c.phase === 'aftermath' ? 1 - ease(k) : 1;
  const r = Math.max(0.05, c.radiusM * open);
  const closing = c.phase === 'warn' ? k : c.phase === 'grow' ? 0 : 1;
  const { pool, air, rear } = on;
  drawFloorSeal(on.floor, pool, c, r, {
    points: 7,
    turn: t * (0.25 + closing * 0.5),
    ink: INK,
    dark: 0.36 + 0.3 * closing,
    drawn: 1,
    lit: HEX,
    dim: DIM,
    alpha: fade,
    heat: 0.35 + 0.65 * closing,
  });
  if (c.phase !== 'aftermath') blackSun(on, c, Math.min(1.25, r * 0.24), closing, t);
  if (c.phase === 'warn') {
    // The time left to get out: pillars of light rise one after another round the rim until it is closed.
    const n = 28;
    for (let i = 0; i < n * k; i++) {
      const a = -Math.PI / 2 + (i / n) * TAU;
      const p = P(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r, 0);
      const up = 0.95 * Math.min(1, n * k - i) * (0.85 + 0.15 * Math.sin(t * 9 + i * 1.7));
      const layer = Math.cos(a) + Math.sin(a) > 0 ? air : rear;
      layer.light(p.x, p.y - up * 0.3, 0.42, HEX, 0.7);
      layer.add(VOLUME.shard, p.x, p.y - up / 2, 0.085, up / 2, HEX, 0.95, i * 0.23);
    }
  }
  if (c.phase === 'grow' || c.phase === 'warn')
    for (const id of c.ids) {
      const b = s.body(id);
      const beat = 0.5 + 0.5 * Math.sin(t * (6 + closing * 16));
      if (b) hexMark(on, P(b.x, b.y, b.lift + 2.2), 0.2 + 0.03 * beat, t, 1, beat);
    }
  if (c.phase === 'gather' || c.phase === 'hang' || c.phase === 'slam') {
    const me = s.body(c.casterId);
    c.ids.forEach((id, n) => {
      const b = s.body(id);
      if (!b) return;
      const up = c.phase === 'gather' ? ease(c.t / 0.18) : 1;
      const heart: Pt3 = { x: b.x, y: b.y, z: b.lift + 0.85 };
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU + n * 0.9 + 0.5;
        const root: Pt3 = { x: c.x + Math.cos(a) * r * 0.84, y: c.y + Math.sin(a) * r * 0.84, z: 0.03 };
        pool.add(VOLUME.cracks, root.x, root.y, 0.5, 0.5, HEX, 1, i * 0.31 + n * 0.17, 1);
        chain(on, P, root, mix3(root, heart, up), 0.12, c.phase === 'hang' ? 0.03 : 0, t, 0.085);
      }
      if (me) chain(on, P, n % 2 ? me.far : me.near, mix3(me.near, heart, up), 0, 0, t, 0.072);
      shackles(on, P, b, up, t, 1);
    });
  }
  if (c.phase === 'aftermath' && c.ids.length) {
    const hit = { x: c.x, y: c.y + 0.9 };
    const wide = 0.6 + ease(k * 1.8) * 4;
    pool.add(VOLUME.cracks, hit.x, hit.y, 3.1, 3.1, HEX, 1 - k * k, 0.7, 1 - k);
    pool.ring(hit.x, hit.y, wide, 1, 0.5 * (1 - k), HEX, 1 - k, 0.4);
    pool.ring(hit.x, hit.y, wide * 0.7, 1, 0.26 * (1 - k), HEX, 1 - k, 0.9);
    const at = P(hit.x, hit.y, 0.3);
    if (k < 0.45) drawBurst(air, at.x, at.y, 1.5, GILT, k / 0.45, 0.4);
    rubble(on, P, hit, 2.6, 22, k * 1.15, 8);
    dust(on, P, hit, wide * 0.85, 16, 0.5, 1 - k);
  }
}

/** Where both blades are, in the world, for the swing he is in. */
function reaperTips(r: ReaperView, t: number): [Pt3, Pt3] {
  const { body: b, aim, k } = r;
  const ahead = Math.atan2(aim.y, aim.x);
  const blow = clamp01((k - r.from * 0.75) / Math.max(0.01, r.to - r.from * 0.75));
  const back = 1 - ease(clamp01((k - r.to) / Math.max(0.01, 1 - r.to)));
  const round = (a: number, d: number, z: number): Pt3 => ({
    x: b.x + Math.cos(a) * d,
    y: b.y + Math.sin(a) * d,
    z: b.lift + z,
  });
  const rest = (hand: Pt3, n: number): Pt3 => ({
    x: hand.x + Math.sin(t * 2.4 + n) * 0.1,
    y: hand.y + Math.cos(t * 1.9 + n) * 0.06,
    z: Math.max(0.16, hand.z - 0.62),
  });
  const idle: [Pt3, Pt3] = [rest(b.near, 0), rest(b.far, 2.2)];
  let out: [Pt3, Pt3];
  if (r.swing === 'reaper-whip') {
    const a = ahead - 2 + 3.9 * ease(blow);
    out = [round(a, 2.5, 0.85), round(a - 0.35, 2.15, 1.05)];
  } else if (r.swing === 'reaper-execution') {
    // Up behind him, over the top, down in front.
    const over = Math.PI * (0.78 - 0.78 * ease(blow));
    const high = (side: number): Pt3 => {
      const p = round(ahead, Math.cos(over) * 2.1, Math.max(0.12, Math.sin(over) * 2.7));
      return { x: p.x - Math.sin(ahead) * side, y: p.y + Math.cos(ahead) * side, z: p.z };
    };
    out = [high(0.22), high(-0.22)];
  } else if (r.swing === 'reaper-cross') {
    const e = ease(blow);
    out = [round(ahead - 1.25 + 2.3 * e, 2.4, 1.75 - 1.35 * e), round(ahead + 1.25 - 2.3 * e, 2.4, 1.75 - 1.35 * e)];
  } else if (r.swing === 'reaper-spin') {
    const a = ahead + TAU * 2 * blow;
    out = [round(a, 2.3, 0.75), round(a + Math.PI, 2.3, 1.05)];
  } else return idle;
  const reach = ease(k / Math.max(0.01, r.from * 0.6)) * back;
  return [mix3(idle[0], out[0], reach), mix3(idle[1], out[1], reach)];
}

function drawReapers(on: SealLayers, P: Project, r: ReaperView, t: number): void {
  const start = r.from * 0.75;
  const swinging = r.swing !== null && r.k > start && r.k < r.to + 0.06;
  const hands = [r.body.near, r.body.far];
  reaperTips(r, t).forEach((tip, i) => {
    const hand = hands[i]!;
    const [h, at] = [P(hand.x, hand.y, hand.z), P(tip.x, tip.y, tip.z)];
    let dir = Math.atan2(at.y - h.y, at.x - h.x);
    if (swinging) {
      // The path the blade has just come along: a blade of light, thin at its old end.
      const path = Array.from({ length: 9 }, (_, n) => {
        const q = reaperTips({ ...r, k: Math.max(start, r.k - (n / 8) * 0.13) }, t)[i]!;
        const [p, o] = [P(q.x, q.y, q.z), P(hand.x, hand.y, hand.z)];
        const far = Math.hypot(p.x - o.x, p.y - o.y) || 1;
        // Along the blade itself, which reaches on past the end of the chain.
        return { x: p.x + ((p.x - o.x) / far) * 0.4, y: p.y + ((p.y - o.y) / far) * 0.4 };
      });
      const thin = (w: number): number[] => path.map((_, n) => w * (1 - n / 8));
      ribbon(on.paint, path, thin(0.62), HEX.deep, 0.5);
      ribbon(on.paint, path, thin(0.46), HEX.hot, 0.8);
      ribbon(on.paint, path, thin(0.2), HEX.core, 0.95);
      dir += 0.35;
      for (let n = 1; n < 5; n++) {
        const p = path[n]!;
        const life = (t * 5 + n * 0.23) % 1;
        on.air.add(VOLUME.mote, p.x + (rand(n + i) - 0.5) * 0.4, p.y + life * 0.35, 0.03, 0.05, HEX, 1 - life);
      }
    }
    chain(on, P, hand, tip, swinging ? 0 : 0.05, 0, t, 0.07, r.form);
    hookBlade(on, at, P(tip.x, tip.y, 0).y, dir, 0.95 * r.form, t, r.form);
  });
  // Overhead Execution splits the floor under both blades.
  if (r.swing === 'reaper-execution' && r.k >= r.from) {
    const k = clamp01((r.k - r.from) / (1 - r.from));
    const c = { x: r.body.x + r.aim.x * 1.9, y: r.body.y + r.aim.y * 1.9 };
    on.pool.add(VOLUME.cracks, c.x, c.y, 1.5, 1.5, HEX, 1 - k * k, 0.2, 1 - k);
    on.pool.ring(c.x, c.y, 0.3 + ease(k * 1.5) * 1.5, 1, 0.34 * (1 - k), HEX, 1 - k, 0.5);
    const at = P(c.x, c.y, 0.15);
    if (k < 0.5) drawBurst(on.air, at.x, at.y, 0.75, GILT, k * 2, 0.6);
    rubble(on, P, c, 1.1, 12, k * 1.2, 5);
    dust(on, P, c, 0.5 + k * 1.1, 8, 0.3, 1 - k);
  }
}

/** Everything of Hexon's magic: `on` is every layer it is built on. */
export function drawWitch(P: Project, on: SealLayers, s: WitchScene, timeS: number): void {
  for (const c of s.casts)
    if (c.kind === 'hook') drawHook(on, P, c, s, timeS);
    else if (c.kind === 'grave') drawGrave(on, P, c, s, timeS);
    else drawEclipse(on, P, c, s, timeS);
  for (const r of s.reapers) drawReapers(on, P, r, timeS);
  for (const b of s.brands)
    hexMark(
      on,
      P(b.x, b.y, b.lift + 1.05),
      0.26 - 0.06 * b.k,
      timeS * (1 + b.k * 3),
      0.95,
      0.5 + 0.5 * Math.sin(timeS * (8 + b.k * 20)),
    );
}
