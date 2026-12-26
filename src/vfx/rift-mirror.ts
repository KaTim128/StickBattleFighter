import { MIRROR_BURST_S, MIRROR_SHUT_S, type MirrorRift } from '../abilities/rift-world';
import { iso } from '../rendering/projection';
import type { RiftDrawInput } from './rift-vfx';
import { gateSeed, VOLUME, type VolumeLayer, type VolumeTones } from './volume-layer';

/**
 * Dimensional Reflect (TD-459): the great portal that drinks shots in and keeps them turning inside it, and the second one that tears open beside it and
 * throws them out. Bodies of the shared volume layer, sorted among the fighters.
 */
const TAKES: VolumeTones = { deep: 0x04206a, hot: 0x1c86ff, core: 0x9ff4ff };
const GIVES: VolumeTones = { deep: 0x2a0a7a, hot: 0x8a4dff, core: 0xf0d8ff };
const LIGHT: VolumeTones = { deep: 0x1668ff, hot: 0x22e6ff, core: 0xeaffff };

/** The rim's half height, how high its middle hangs, and the part of its square a `gate` fills. */
const TALL_M = 1.15;
const MIDDLE_M = 1.2;
const RIM = 0.7;
const TAU = Math.PI * 2;

const clamp01 = (k: number): number => Math.max(0, Math.min(1, k));
/** Springs open past its size and settles. */
const spring = (k: number): number => (k >= 1 ? 1 : 1 - (1 - k) ** 3 * Math.cos(k * 7));

interface Mouth {
  readonly x: number;
  readonly y: number;
  readonly rx: number;
  readonly ry: number;
  /** The end of its tunnel, from the middle, as a part of the rim. */
  readonly left: boolean;
}

/** An upright opening at a floor spot facing `(dx, dy)`: narrower the more it is seen from the side, never edge on. */
function mouthAt(x: number, y: number, dx: number, dy: number, halfM: number, tall: number, open: number): Mouth {
  const at = iso(x, y, MIDDLE_M);
  const across = Math.abs(iso(-dy, dx).x);
  return { x: at.x, y: at.y, rx: halfM * (0.56 + 0.4 * across) * open, ry: tall * open, left: iso(dx, dy).x > 0 };
}

const gate = (v: VolumeLayer, m: Mouth, tones: VolumeTones, out: boolean, hot: number, alpha: number): void =>
  v.add(VOLUME.gate, m.x, m.y, m.rx / RIM, m.ry / RIM, tones, alpha, gateSeed(m.left, out), hot);

const ringAt = (v: VolumeLayer, m: Mouth, size: number, wide: number, tones: VolumeTones, alpha: number): void =>
  v.ring(m.x, m.y, m.rx * size, m.ry / Math.max(0.01, m.rx), wide, tones, alpha);

/** Streaks curling in to the rim, or bursting out of it. */
function streaks(
  v: VolumeLayer,
  m: Mouth,
  timeS: number,
  n: number,
  out: boolean,
  tones: VolumeTones,
  alpha: number,
): void {
  for (let i = 0; i < n; i++) {
    const u = (timeS * (out ? 1.7 : 1.15) + i * 0.618) % 1;
    const reach = out ? 0.7 + u * 1.25 : 2 - u * 1.15;
    const a = i * 2.399 + (out ? 0.3 : 1.5) * u + timeS * 0.35;
    const x = Math.cos(a) * reach * m.rx;
    const y = Math.sin(a) * reach * m.ry;
    const way = Math.atan2(y, x) + (out ? 0.25 : Math.PI - 0.5);
    v.add(
      VOLUME.spark,
      m.x + x,
      m.y + y,
      0.16 + 0.16 * (out ? 1 - u : u),
      0.035,
      tones,
      alpha * Math.sin(Math.PI * u),
      i * 0.37,
      0,
      way,
    );
  }
}

/** What it holds: each thing slides in from where it struck, sinks to the middle, then circles there in its own colours. */
function drawHeld(v: VolumeLayer, m: Mouth, r: MirrorRift, timeS: number, hurry: number): void {
  const far = m.left ? -0.28 : 0.28;
  r.held.forEach((h, i) => {
    if (h.outS >= 0) return;
    const age = r.t - h.inS;
    const sunk = clamp01(age / 0.42);
    const orbit = i * 2.4 + timeS * (2.2 + 4 * hurry) + sunk * 3;
    const rad = 0.24 + 0.26 * ((i * 0.618) % 1);
    const to = { x: far * 0.5 + Math.cos(orbit) * rad, y: -0.05 + Math.sin(orbit) * rad };
    const side = Math.max(-0.75, Math.min(0.75, h.side)) * (m.left ? 1 : -1);
    const k = sunk * sunk * (3 - 2 * sunk);
    const x = m.x + (side * (1 - k) + to.x * k) * m.rx;
    const y = m.y + (0.1 * (1 - k) + to.y * k) * m.ry;
    const size = 0.3 - 0.14 * k;
    const tones: VolumeTones = { deep: h.tones[0], hot: h.tones[1], core: h.tones[2] };
    const way = orbit + Math.PI / 2;
    v.light(x, y, size * 2.4, tones, 0.5);
    v.add(
      h.beam ? VOLUME.rod : VOLUME.comet,
      x,
      y,
      size * 1.9,
      size * (h.beam ? 0.4 : 0.8),
      tones,
      0.95,
      i * 0.29,
      0,
      way,
    );
  });
}

export function drawMirror(input: RiftDrawInput, r: MirrorRift): void {
  const shut = r.shutS < 0 ? 1 : 1 - clamp01((r.t - r.shutS) / MIRROR_SHUT_S) ** 2;
  if (shut <= 0) return;
  const { timeS } = input;
  const lastIn = r.held.at(-1)?.inS ?? -9;
  const gulp = clamp01(1 - (r.t - lastIn) / 0.35);
  const open = spring(clamp01(r.t / 0.34)) * shut;
  const first = mouthAt(r.ax, r.ay, r.dx, r.dy, r.widthM / 2, TALL_M, open * (1 + 0.05 * gulp));
  const v = input.energy({ x: r.ax, y: r.ay });
  const foot = iso(r.ax, r.ay);
  v.light(foot.x, foot.y, first.rx * 1.5, LIGHT, 0.5 * open, 0.5);
  v.light(first.x, first.y, first.ry * 1.7, LIGHT, 0.28 * open + 0.3 * gulp);
  gate(v, first, TAKES, false, 0.25 + 0.75 * gulp, 1);
  const pouring = r.openedS >= 0;
  drawHeld(v, first, r, timeS, pouring ? 1 : 0);
  if (!pouring) streaks(v, first, timeS, 12, false, TAKES, 0.9 * shut);
  // Each thing swallowed drags a ring of space in after it.
  if (gulp > 0) ringAt(v, first, 0.35 + 1.15 * gulp, 0.09, LIGHT, 0.8 * gulp);
  if (!pouring) return;

  const since = r.t - r.openedS;
  const shots = r.held.filter((h) => h.outS >= 0);
  const lastOut = shots.at(-1)?.outS ?? -9;
  const kick = clamp01(1 - (r.t - lastOut) / 0.16);
  const grown = spring(clamp01(since / MIRROR_BURST_S)) * shut;
  const second = mouthAt(r.bx, r.by, r.ex, r.ey, r.widthM * 0.42, TALL_M * 0.86, grown * (1 + 0.09 * kick));
  const w = input.energy({ x: r.bx, y: r.by });
  // What is held runs across from the one to the other.
  const held = r.held.length > shots.length;
  if (held || kick > 0) {
    const rear = first.y < second.y ? v : w;
    for (const s of [-1, 1]) {
      const [ay, by] = [first.y + s * first.ry * 0.62, second.y + s * second.ry * 0.62];
      const length = Math.hypot(second.x - first.x, by - ay);
      const turn = Math.atan2(by - ay, second.x - first.x);
      rear.add(
        VOLUME.bolt,
        (first.x + second.x) / 2,
        (ay + by) / 2,
        length / 2,
        0.24,
        LIGHT,
        0.9 * shut,
        s * 0.21 + timeS * 3,
        0.16,
        turn,
      );
    }
  }
  const ground = iso(r.bx, r.by);
  w.light(ground.x, ground.y, second.rx * 1.7, GIVES, 0.55 * grown, 0.5);
  w.light(second.x, second.y, second.ry * (1.7 + kick), GIVES, 0.35 * grown + 0.35 * kick);
  gate(w, second, GIVES, true, clamp01(0.35 + kick + clamp01(1 - since / 0.4)), 1);
  streaks(w, second, timeS, 12, true, GIVES, 0.9 * shut);
  if (kick > 0) ringAt(w, second, 1.5 - 0.95 * kick, 0.12, GIVES, 0.85 * kick);
  // The burst it opens with: a wave along the floor, a ring of energy round the mouth and shards of light thrown out of it.
  const burst = since / 0.55;
  if (burst < 1) {
    const e = 1 - (1 - burst) ** 3;
    const fade = 1 - burst * burst;
    const whole = { ...second, rx: r.widthM * 0.42, ry: TALL_M * 0.86 };
    w.ring(ground.x, ground.y, 0.4 + 2.5 * e, 0.5, 0.34 * (1 - burst) + 0.05, GIVES, 0.9 * fade);
    ringAt(w, whole, 0.6 + 1.5 * e, 0.26 * (1 - burst) + 0.04, GIVES, fade);
    ringAt(w, whole, 0.4 + 1.05 * e, 0.12 * (1 - burst) + 0.03, LIGHT, 0.8 * fade);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU + 0.2;
      const far = (0.7 + 1.5 * e) * (0.8 + 0.4 * ((i * 0.618) % 1));
      const [x, y] = [Math.cos(a) * far * whole.rx, Math.sin(a) * far * whole.ry];
      w.add(
        VOLUME.spark,
        second.x + x,
        second.y + y,
        0.34 * fade + 0.08,
        0.06,
        GIVES,
        fade,
        i * 0.3,
        0,
        Math.atan2(y, x),
      );
    }
  }
}
