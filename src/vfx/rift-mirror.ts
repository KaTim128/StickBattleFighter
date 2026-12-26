import {
  MIRROR_BURST_S,
  MIRROR_SECOND,
  MIRROR_SHUT_S,
  MIRROR_TALL_M,
  type MirrorRift,
  mirrorWidth,
} from '../abilities/rift-world';
import { iso } from '../rendering/projection';
import { drawPortal, type PortalTones } from './rift-gateway';
import type { RiftDrawInput } from './rift-vfx';
import { VOLUME, type VolumeLayer, type VolumeTones } from './volume-layer';

/**
 * Dimensional Reflect (TD-460): two standing portals of the same kind as all of Riftwalker's. The first, cyan, drinks shots in and keeps them turning
 * inside it; the second, a deeper blue, tears open beside it, clear of it on the screen, and throws them out.
 */
const SECOND: PortalTones = { deep: 0x06286e, abyss: 0x02102e, blue: 0x1558f0, cyan: 0x3d9bff, white: 0xe2f0ff };
const CYAN: VolumeTones = { deep: 0x1668ff, hot: 0x22e6ff, core: 0xeaffff };
const AZURE: VolumeTones = { deep: 0x1558f0, hot: 0x3d9bff, core: 0xe2f0ff };

/** How high its middle hangs. */
const MIDDLE_M = 1.2;

const clamp01 = (k: number): number => Math.max(0, Math.min(1, k));
/** Springs open past its size and settles. */
const spring = (k: number): number => (k >= 1 ? 1 : 1 - (1 - k) ** 3 * Math.cos(k * 7));

interface Mouth {
  readonly x: number;
  readonly y: number;
  readonly rx: number;
  readonly ry: number;
}

const mouthAt = (x: number, y: number, dx: number, dy: number, halfM: number, tall: number): Mouth => {
  const at = iso(x, y, MIDDLE_M);
  return { x: at.x, y: at.y, rx: halfM * mirrorWidth(dx, dy), ry: tall };
};

/** What it holds: each thing slides in from where it struck, sinks to the middle, then circles there in its own colours. */
function drawHeld(v: VolumeLayer, m: Mouth, r: MirrorRift, timeS: number, hurry: number): void {
  const flip = iso(r.dx, r.dy).x > 0 ? 1 : -1;
  r.held.forEach((h, i) => {
    if (h.outS >= 0) return;
    const sunk = clamp01((r.t - h.inS) / 0.42);
    const orbit = i * 2.4 + timeS * (2.2 + 4 * hurry) + sunk * 3;
    const rad = 0.24 + 0.26 * ((i * 0.618) % 1);
    const side = Math.max(-0.75, Math.min(0.75, h.side)) * flip;
    const k = sunk * sunk * (3 - 2 * sunk);
    const x = m.x + (side * (1 - k) + Math.cos(orbit) * rad * k) * m.rx;
    const y = m.y + (0.1 * (1 - k) + Math.sin(orbit) * rad * k) * m.ry;
    const size = 0.3 - 0.14 * k;
    const tones: VolumeTones = { deep: h.tones[0], hot: h.tones[1], core: h.tones[2] };
    v.light(x, y, size * 2.4, tones, 0.5);
    const wide = size * (h.beam ? 0.4 : 0.8);
    v.add(h.beam ? VOLUME.rod : VOLUME.comet, x, y, size * 1.9, wide, tones, 0.95, i * 0.29, 0, orbit + Math.PI / 2);
  });
}

export function drawMirror(input: RiftDrawInput, r: MirrorRift): void {
  const shut = r.shutS < 0 ? 1 : 1 - clamp01((r.t - r.shutS) / MIRROR_SHUT_S) ** 2;
  if (shut <= 0) return;
  const { timeS } = input;
  const first = { x: r.ax, y: r.ay };
  const gulp = clamp01(1 - (r.t - (r.held.at(-1)?.inS ?? -9)) / 0.35);
  const open = spring(clamp01(r.t / 0.34)) * shut;
  const takes = mouthAt(r.ax, r.ay, r.dx, r.dy, r.widthM / 2, MIRROR_TALL_M);
  const foot = iso(r.ax, r.ay);
  input.energy(first, -0.02).light(foot.x, foot.y, takes.rx * 1.4, CYAN, 0.4 * open, 0.5);
  drawPortal(input.solid(first), takes.x, takes.y, takes.rx, takes.ry, open * (1 + 0.05 * gulp), timeS, { hot: gulp });
  const v = input.energy(first, 0.02);
  if (gulp > 0) v.light(takes.x, takes.y, takes.ry * 1.2, CYAN, 0.35 * gulp);
  drawHeld(v, takes, r, timeS, r.openedS >= 0 ? 1 : 0);
  if (r.openedS < 0) return;

  const since = r.t - r.openedS;
  const kick = clamp01(1 - (r.t - Math.max(-9, ...r.held.map((h) => h.outS))) / 0.16);
  const grown = spring(clamp01(since / MIRROR_BURST_S)) * shut;
  const second = { x: r.bx, y: r.by };
  const gives = mouthAt(r.bx, r.by, r.ex, r.ey, (r.widthM / 2) * MIRROR_SECOND, MIRROR_TALL_M * MIRROR_SECOND);
  const ground = iso(r.bx, r.by);
  input.energy(second, -0.02).light(ground.x, ground.y, gives.rx * 1.4, AZURE, 0.45 * grown, 0.5);
  const size = grown * (1 + 0.07 * kick);
  const look = { hot: kick, tones: SECOND, pours: true };
  drawPortal(input.solid(second), gives.x, gives.y, gives.rx, gives.ry, size, timeS, look);
  const w = input.energy(second, 0.02);
  if (kick > 0) w.light(gives.x, gives.y, gives.ry * 1.3, AZURE, 0.5 * kick);
  // It tears open: a wave along the floor and shards of light thrown out of it.
  const burst = since / 0.45;
  if (burst >= 1) return;
  const e = 1 - (1 - burst) ** 3;
  const fade = 1 - burst * burst;
  w.ring(ground.x, ground.y, 0.4 + 1.6 * e, 0.5, 0.3 * (1 - burst) + 0.05, AZURE, 0.8 * fade);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + 0.2;
    const far = (0.7 + 0.8 * e) * (0.85 + 0.3 * ((i * 0.618) % 1));
    const [x, y] = [Math.cos(a) * far * gives.rx, Math.sin(a) * far * gives.ry];
    const long = 0.3 * fade + 0.06;
    w.add(VOLUME.spark, gives.x + x, gives.y + y, long, 0.05, AZURE, fade, i * 0.3, 0, Math.atan2(y, x));
  }
}
