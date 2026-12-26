import type { Graphics } from 'pixi.js';
import type { MagicLook, Matter } from '../abilities/ability-def';
import { graphicsDetail } from '../rendering/graphics-quality';
import { VOLUME, type VolumeLayer, type VolumeTones } from './volume-layer';

/**
 * How each element looks (owner, 25/12/2026, after his reference sheet of Inferno: a cracked magma ball with clean tongues streaming off it, a beam wound with
 * ropes of fire, a standing wall of flames; "same goes for other stickmen, have their own details"). Everything here is chosen by what the ability is made of
 * (`palette.matter`), never by who casts it. Places are on the screen, in metres.
 */
export type Palette = MagicLook['palette'];

const TAU = Math.PI * 2;
const rand = (n: number): number => {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};
export const matterOf = (pal: Palette): Matter => pal.matter ?? 'energy';
/** Elements that burn: their light stands up in tongues. */
export const burns = (m: Matter): boolean => m === 'fire' || m === 'spirit';
const share = (): number => (graphicsDetail().particles === 'low' ? 0.5 : 1);
/** The turn of a flame that points along (dx, dy). */
const leanOf = (dx: number, dy: number): number => Math.atan2(dx, -dy);

/** One boiling body of fire: a head `r` in size at (x, y) and its flames streaming off along (bx, by), a unit vector, `long` times as far. */
export function comet(
  v: VolumeLayer,
  x: number,
  y: number,
  r: number,
  bx: number,
  by: number,
  long: number,
  pal: VolumeTones,
  alpha: number,
  seed: number,
): void {
  const [half, high] = [(r * (long + 1)) / 2, r * 1.05];
  const mid = half - high;
  v.add(VOLUME.comet, x + bx * mid, y + by * mid, half, high, pal, alpha, seed, 0, Math.atan2(-by, -bx));
}

/** The heart of a shot, or of the power gathered in a hand. (`dx`, `dy`) is the way it flies, or 0, 0 when it is held. */
export function drawCore(
  v: VolumeLayer,
  x: number,
  y: number,
  r: number,
  pal: Palette,
  t: number,
  dx = 0,
  dy = 0,
): void {
  const flying = dx !== 0 || dy !== 0;
  const [bx, by] = flying ? [-dx, -dy] : [0, -1];
  const m = matterOf(pal);
  const long = flying ? 4.4 : 2.4;
  switch (m) {
    case 'fire': {
      // A lump of burning rock inside its own fire: the long flames behind it, the short ones licking over its face.
      v.light(x, y, r * 3.6, pal, 0.35);
      comet(v, x, y, r * 1.5, bx, by, long, pal, 1, 0.2);
      v.add(VOLUME.magma, x, y, r * 0.86, r * 0.86, pal, 1, 0.37, 0.45, flying ? t * 5 : t * 1.4);
      comet(v, x - bx * r * 0.12, y - by * r * 0.12, r * 1.2, bx, by, long * 0.55, pal, 0.62, 0.63);
      return;
    }
    case 'spirit':
      // Soul fire: one long cold tail and a second that winds round it, no rock in it.
      comet(v, x, y, r * 1.45, bx, by, long, pal, 1, 0.61);
      comet(v, x, y + Math.sin(t * 9) * r * 0.3, r * 0.9, bx, by, long * 1.2, pal, 0.75, 0.15);
      v.add(VOLUME.orb, x, y, r * 0.72, r * 0.72, pal, 0.85, 0.61);
      return;
    case 'water': {
      // A clear ball of water with a ragged tail torn off it, and a ribbon of water winding round it.
      if (flying) {
        const half = (r * long) / 2;
        const turn = Math.atan2(-by, -bx);
        v.add(VOLUME.spout, x + bx * half, y + by * half, half, r * 0.6, pal, 0.75, 0.3, 1, turn);
      }
      const ribbon = (near: boolean): void => {
        for (let i = 0; i < 9; i++) {
          const a = t * 6 + i * 0.26;
          if (Math.sin(a) > 0 !== near) continue;
          const s = r * 0.17 * (1 - i / 11);
          const [ox, oy] = [Math.cos(a) * r * 1.35, Math.sin(a) * r * 0.42 - Math.cos(a) * r * 0.3];
          v.add(VOLUME.liquid, x + ox, y + oy, s, s * 1.9, pal, 0.95, i * 0.2, 0, Math.PI / 2 + Math.sin(a) * 0.6);
        }
      };
      ribbon(false);
      v.add(VOLUME.waterball, x, y, r * 1.25, r * 1.25, pal, 1, 0.3);
      ribbon(true);
      for (let i = 0; i < 4; i++) {
        const u = (t * 2.4 + i * 0.27) % 1;
        const w = (rand(i + 3) - 0.5) * r * 2 * (0.5 + u);
        const s = r * 0.24 * (1 - 0.6 * u);
        const k = r * (0.8 + long * u);
        v.add(
          VOLUME.liquid,
          x + bx * k - by * w,
          y + by * k + bx * w,
          s,
          s * 1.5,
          pal,
          1 - u,
          i * 0.23,
          0,
          leanOf(bx, by),
        );
      }
      return;
    }
    case 'crystal':
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU + (flying ? 0 : t * 0.9);
        const [ox, oy] = [Math.cos(a), Math.sin(a)];
        const back = 1 + Math.max(0, ox * bx + oy * by) * (flying ? 1.5 : 0.3);
        v.add(
          VOLUME.shard,
          x + ox * r * 0.6 * back,
          y + oy * r * 0.6 * back,
          r * 0.3,
          r * 0.75 * back,
          pal,
          1,
          i * 0.29,
          0,
          leanOf(ox, oy),
        );
      }
      v.add(VOLUME.shard, x, y, r * 0.62, r * 1.15, pal, 1, 0.52, 0, leanOf(flying ? dx : 0, flying ? dy : -1));
      return;
    case 'stone':
      for (let i = 4; i > 0; i--) {
        const k = i * r * (flying ? 0.75 : 0.4);
        const w = (rand(i) - 0.5) * r * 1.5;
        const s = r * (0.4 + 0.16 * rand(i + 5));
        v.add(VOLUME.gas, x + bx * k, y + by * k, s * 2.2, s * 2, pal, 0.35, i * 0.3, 0.3);
        v.add(VOLUME.rock, x + bx * k - by * w, y + by * k + bx * w, s, s, pal, 1, i * 0.21, 0, t * 6 + i);
      }
      v.add(VOLUME.rock, x, y, r * 1.1, r * 1.1, pal, 1, 0.43, 0, flying ? t * 8 : t * 0.8);
      return;
    case 'gas':
      for (let i = 5; i >= 0; i--) {
        const k = i * r * (flying ? 0.72 : 0.22);
        const w = Math.sin(t * 6 + i * 2.1) * r * 0.35;
        const s = r * (1.5 - i * 0.12);
        v.add(VOLUME.gas, x + bx * k - by * w, y + by * k + bx * w, s, s, pal, 0.85 - i * 0.1, i * 0.27, i * 0.08);
      }
      v.add(VOLUME.liquid, x, y, r * 0.62, r * 0.62, pal, 0.9, 0.2);
      return;
    case 'lightning': {
      v.add(VOLUME.orb, x, y, r * 0.95, r * 0.95, pal, 1, 0.37);
      const beat = Math.floor(t * 24);
      for (let i = 0; i < 6; i++) {
        const a = rand(beat + i * 7) * TAU;
        const pull = flying ? 1.3 : 0;
        forked(
          v,
          x,
          y,
          x + (Math.cos(a) + bx * pull) * r * 2,
          y + (Math.sin(a) + by * pull) * r * 2,
          r * 0.09,
          pal,
          beat + i * 13,
        );
      }
      return;
    }
    case 'wind':
      for (let i = 4; i >= 0; i--) {
        const k = i * r * (flying ? 0.7 : 0.25);
        const s = r * (1.35 - i * 0.13) * (1 + 0.06 * Math.sin(t * 15 + i));
        v.ring(x + bx * k, y + by * k, s, 0.42, r * 0.3, pal, 0.9 - i * 0.15, i * 0.3 + t * 0.4);
      }
      v.add(VOLUME.gas, x, y, r, r * 0.8, pal, 0.7, 0.4, 0.2);
      return;
    case 'ink':
      // A drop of wet ink; thrown, a lean dart with a brushed tail.
      if (flying) {
        v.tube(x + bx * r * 6, y + by * r * 6, x, y, r * 0.55, pal, 1, 0.2, VOLUME.spark);
        v.add(VOLUME.shard, x, y, r * 0.5, r * 1.7, pal, 1, 0.3, 0, leanOf(dx, dy));
      } else v.add(VOLUME.liquid, x, y, r, r * 1.15, pal, 1, 0.3);
      return;
    case 'steel':
      if (flying) v.tube(x + bx * r * 4, y + by * r * 4, x, y, r * 0.5, pal, 0.85, 0.2, VOLUME.spark);
      v.add(VOLUME.shard, x, y, r * 0.55, r * 1.3, pal, 1, 0.3, 0, flying ? leanOf(dx, dy) : t * 3);
      return;
    default:
      if (flying) v.tube(x + bx * r * 5, y + by * r * 5, x, y, r * 0.95, pal, 0.8, 0.2, VOLUME.spark);
      v.add(VOLUME.orb, x, y, r * 1.12, r * 1.12, pal, 1, 0.37);
      for (let i = 0; i < 3; i++) {
        const a = t * 7 + (i / 3) * TAU;
        v.add(VOLUME.mote, x + Math.cos(a) * r * 1.7, y + Math.sin(a) * r * 0.9, r * 0.16, r * 0.28, pal, 0.95);
      }
  }
}

/** The element round a striking hand or foot that moved by (dx, dy) since the last frame; `power` is 0 to 1. */
export function drawStrike(
  v: VolumeLayer,
  x: number,
  y: number,
  dx: number,
  dy: number,
  power: number,
  pal: Palette,
  t: number,
): void {
  const speed = Math.hypot(dx, dy);
  const quick = Math.min(1, speed / 0.12);
  // Standing still it rises; thrown, it streams back from the blow.
  const [ux, uy] = speed > 1e-4 ? [dx / speed, dy / speed] : [0, 1];
  const [hx, hy] = [-ux * quick, -uy * quick - (1 - quick)];
  const n = Math.hypot(hx, hy) || 1;
  const [bx, by] = [hx / n, hy / n];
  const r = 0.07 + 0.07 * power;
  const long = 1.8 + 4 * quick * power;
  switch (matterOf(pal)) {
    case 'fire':
    case 'spirit':
      v.light(x, y, r * 5, pal, 0.4 * power);
      comet(v, x, y, r * 1.35, bx, by, long, pal, 1, x * 0.3);
      break;
    case 'lightning': {
      const beat = Math.floor(t * 24);
      for (let i = 0; i < 3; i++) {
        const a = (rand(beat + i * 5) - 0.5) * 2.2;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        const far = r * long * (0.7 + 0.6 * rand(beat + i));
        forked(v, x, y, x + (bx * c - by * s) * far, y + (bx * s + by * c) * far, 0.014, pal, beat + i * 11);
      }
      break;
    }
    case 'crystal':
      for (let i = 0; i < 3; i++) {
        const k = r * (0.7 + i * long * 0.3);
        v.add(
          VOLUME.shard,
          x + bx * k,
          y + by * k,
          r * (0.45 - i * 0.1),
          r * (1.1 - i * 0.2),
          pal,
          power,
          i * 0.3,
          0,
          leanOf(-bx, -by) + i * 0.5,
        );
      }
      break;
    case 'gas':
    case 'wind':
      for (let i = 0; i < 3; i++) {
        const k = r * i * long * 0.3;
        v.add(
          VOLUME.gas,
          x + bx * k,
          y + by * k,
          r * (1.6 + i * 0.3),
          r * (1.4 + i * 0.3),
          pal,
          power * (0.6 - i * 0.15),
          i * 0.3 + x,
          i * 0.2,
        );
      }
      break;
    default:
      if (quick > 0.2)
        v.tube(x + bx * r * long * 1.3, y + by * r * long * 1.3, x, y, r * 0.8, pal, power * 0.8, 0.2, VOLUME.spark);
  }
}

/** A small sun: a churning ball with short tongues all round it. */
export function drawSun(v: VolumeLayer, x: number, y: number, r: number, pal: Palette, t: number): void {
  v.light(x, y, r * 2.6, pal, 0.5);
  const n = Math.round(12 * share()) + 2;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + t * 0.3;
    const [ux, uy] = [Math.cos(a), Math.sin(a)];
    v.flame(
      x + ux * r * 0.7,
      y + uy * r * 0.7,
      r * 0.48,
      r * (0.8 + 0.45 * rand(i)),
      pal,
      0.95,
      i * 0.17,
      leanOf(ux, uy),
    );
  }
  v.add(VOLUME.orb, x, y, r, r, pal, 1, 0.23);
}

/** A stroke of lightning, `w` to the edge of its bright core. */
export function forked(
  v: VolumeLayer,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  w: number,
  tones: VolumeTones,
  seed: number,
): void {
  const len = Math.hypot(bx - ax, by - ay);
  const high = Math.max(len * 0.24, w * 4);
  v.add(
    VOLUME.bolt,
    (ax + bx) / 2,
    (ay + by) / 2,
    len / 2,
    high,
    tones,
    0.98,
    seed * 0.137,
    w / high,
    Math.atan2(by - ay, bx - ax),
  );
}

/** A blade of light bowed toward `ang`, `r` out from (x, y), full in the middle and nothing at its tips: a dark edge, its colour, and a bright cutting side. */
export function drawCrescent(
  g: Graphics,
  x: number,
  y: number,
  r: number,
  ang: number,
  sweep: number,
  wide: number,
  pal: Palette,
  alpha: number,
): void {
  const shape = (outer: number, inner: number): number[] => {
    const pts: number[] = [];
    for (const [side, from] of [
      [outer, -1],
      [-inner, 1],
    ] as const)
      for (let i = 0; i <= 16; i++) {
        const u = from * (1 - i / 8);
        const d = r + side * wide * (1 - u * u);
        pts.push(x + Math.cos(ang - u * sweep) * d, y + Math.sin(ang - u * sweep) * d);
      }
    return pts;
  };
  g.poly(shape(1.25, 1.3)).fill({ color: pal.deep, alpha: 0.8 * alpha });
  g.poly(shape(1, 1)).fill({ color: pal.hot, alpha });
  g.poly(shape(0.9, 0.3)).fill({ color: pal.bright, alpha });
  g.poly(shape(0.7, -0.15)).fill({ color: pal.core, alpha });
}

/** What bursts out of a point that was struck, `k` (0 to 1) of the way through. `r` is how far it reaches. */
export function drawBurst(
  v: VolumeLayer,
  x: number,
  y: number,
  r: number,
  pal: Palette,
  k: number,
  seed: number,
): void {
  const m = matterOf(pal);
  const grow = 1 - (1 - k) ** 3;
  const fade = 1 - k * k;
  if (m === 'water') {
    const size = r * (0.7 + 0.75 * grow);
    v.add(VOLUME.splash, x, y - r * 0.15 * grow, size, size * 0.9, pal, Math.min(1, 3 - 3 * k), seed * 0.37, k);
  }
  if (burns(m)) {
    // Tongues thrown out of it first, then the ball of fire itself, rolling up as it tears open into smoke.
    const licks = Math.round(7 * share());
    for (let i = 0; i < licks; i++) {
      const a = seed * 5 + ((i + 0.6 * rand(seed + i)) / licks) * TAU;
      const [ux, uy] = [Math.cos(a), Math.sin(a) - 0.25];
      const at = r * (0.1 + 0.35 * grow);
      const tall = r * (0.9 + 0.6 * rand(seed + i * 3)) * (0.45 + 0.6 * grow);
      v.flame(x + ux * at, y + uy * at, r * 0.26, tall, pal, 1, i * 0.17 + seed, leanOf(ux, uy), k * 0.75);
    }
    const size = r * (0.55 + 0.6 * grow);
    v.add(VOLUME.blast, x, y - r * 0.2 * k, size, size, pal, Math.min(1, 3 - 3 * k), seed * 0.37, k);
    return;
  }
  const n = Math.round((m === 'crystal' ? 9 : m === 'stone' ? 6 : 11) * share());
  for (let i = 0; i < n; i++) {
    const a = seed * 5 + ((i + 0.5 * rand(seed + i)) / n) * TAU;
    const [ux, uy] = [Math.cos(a), Math.sin(a)];
    const len = r * (0.75 + 0.6 * rand(seed + i * 3)) * (0.35 + 0.75 * grow);
    const at = r * 0.75 * grow;
    if (m === 'crystal')
      v.add(VOLUME.shard, x + ux * at, y + uy * at, r * 0.12, len * 0.42, pal, fade, i * 0.23, 0, leanOf(ux, uy));
    else if (m === 'water')
      v.add(
        VOLUME.liquid,
        x + ux * at,
        y + uy * at + k * k * r * 0.4,
        r * 0.1,
        r * (0.12 + 0.08 * (1 - k)),
        pal,
        fade,
        i * 0.31,
        0,
        leanOf(ux, uy),
      );
    else if (m === 'stone')
      v.add(
        VOLUME.rock,
        x + ux * at * 1.5,
        y + (uy * 0.8 - 0.35) * at * 1.5 + k * k * r * 0.9,
        r * (0.06 + 0.07 * rand(seed + i * 7)),
        r * (0.06 + 0.07 * rand(seed + i * 7)),
        pal,
        Math.min(1, 4 - 4 * k),
        i * 0.19,
        0,
        a + k * 5,
      );
    else if (m === 'gas' || m === 'wind')
      v.add(
        VOLUME.gas,
        x + ux * at * 0.8,
        y + uy * at * 0.8,
        r * (0.3 + 0.3 * grow),
        r * (0.3 + 0.3 * grow),
        pal,
        0.8 * fade,
        i * 0.27,
        k * 0.7,
      );
    else if (m === 'lightning')
      forked(
        v,
        x + ux * r * 0.1,
        y + uy * r * 0.1,
        x + ux * len * 1.3,
        y + uy * len * 1.3,
        r * 0.045 * fade,
        pal,
        Math.floor(k * 4) + i * 9,
      );
    else
      v.tube(
        x + ux * r * (0.1 + 0.7 * k),
        y + uy * r * (0.1 + 0.7 * k),
        x + ux * len * 1.25,
        y + uy * len * 1.25,
        r * 0.09,
        pal,
        fade,
        0,
        VOLUME.spark,
      );
  }
}

/** The shock running out from a blast, `rad` metres so far, in what the ability is made of. */
export function drawShock(
  v: VolumeLayer,
  x: number,
  y: number,
  rad: number,
  flat: number,
  wide: number,
  pal: Palette,
  alpha: number,
  seed: number,
  t: number,
): void {
  const round = (n: number, each: (cx: number, cy: number, a: number, i: number) => void): void => {
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.6 * rand(seed + i)) / n) * TAU;
      each(x + Math.cos(a) * rad, y + Math.sin(a) * rad * flat, a, i);
    }
  };
  const some = (n: number): number => Math.max(6, Math.round(Math.min(26, n * (1 + rad)) * share()));
  switch (matterOf(pal)) {
    case 'lightning': {
      const n = some(5);
      const beat = Math.floor(t * 20);
      const at = (i: number): [number, number] => {
        const a = (i / n) * TAU;
        const d = rad * (1 + 0.08 * (rand(beat + (i % n) * 3) - 0.5));
        return [x + Math.cos(a) * d, y + Math.sin(a) * d * flat];
      };
      for (let i = 0; i < n; i++) forked(v, ...at(i), ...at(i + 1), wide * 0.2 * alpha, pal, i * 3 + seed);
      break;
    }
    case 'crystal':
      round(some(6), (cx, cy, a, i) =>
        v.add(
          VOLUME.shard,
          cx,
          cy,
          wide * 0.35,
          wide * (0.7 + 0.6 * rand(i)),
          pal,
          alpha,
          i * 0.21,
          0,
          leanOf(Math.cos(a), Math.sin(a) * flat),
        ),
      );
      break;
    case 'gas':
    case 'stone':
      round(some(5), (cx, cy, _a, i) =>
        v.add(
          VOLUME.gas,
          cx,
          cy,
          wide * 2.2 + rad * 0.1,
          (wide * 2 + rad * 0.1) * Math.max(0.6, flat),
          pal,
          0.55 * alpha,
          i * 0.27,
          0.35 * (1 - alpha),
        ),
      );
      break;
    case 'water':
      v.ring(x, y, rad, flat, wide * 1.2, pal, 0.85 * alpha, seed);
      round(some(6), (cx, cy, a, i) =>
        v.add(
          VOLUME.liquid,
          cx,
          cy - wide * rand(i + 4),
          wide * 0.3,
          wide * (0.4 + 0.3 * rand(i)),
          pal,
          alpha,
          i * 0.3,
          0,
          leanOf(Math.cos(a), Math.sin(a) * flat),
        ),
      );
      break;
    case 'wind':
      for (let i = 0; i < 3; i++)
        v.ring(
          x,
          y,
          rad * (1 - i * 0.13),
          flat,
          wide * (0.55 - i * 0.12),
          pal,
          alpha * (0.7 - i * 0.2),
          seed + i * 0.3,
        );
      break;
    case 'ink':
    case 'fire':
    case 'spirit':
      v.ring(x, y, rad, flat, wide * 0.45, pal, 0.55 * alpha, seed);
      break;
    default:
      v.ring(x, y, rad, flat, wide * 0.8, pal, alpha, seed);
  }
}

/** One fleck thrown off by the element, `k` through its life. */
export function drawFleck(
  v: VolumeLayer,
  x: number,
  y: number,
  size: number,
  pal: Palette,
  k: number,
  seed: number,
): void {
  const fade = 1 - k * k;
  switch (matterOf(pal)) {
    case 'crystal':
      v.add(VOLUME.shard, x, y, size * 0.4, size, pal, fade, seed, 0, seed * 6 + k * 3);
      break;
    case 'stone':
      v.add(VOLUME.rock, x, y, size * 0.45, size * 0.45, pal, fade, seed, 0, seed * 6 + k * 6);
      break;
    case 'ink':
    case 'water':
      if (seed < 0.5)
        v.add(VOLUME.liquid, x, y, size * 0.4 * (1 - 0.4 * k), size * 0.62 * (1 - 0.4 * k), pal, fade, seed);
      break;
    case 'gas':
    case 'wind':
      v.add(VOLUME.gas, x, y, size * (1.6 + k * 1.6), size * (1.6 + k * 1.6), pal, 0.6 * (1 - k), seed, k * 0.7);
      break;
    default:
      // A cut spark, tumbling as it rises.
      v.add(
        VOLUME.mote,
        x,
        y,
        size * 0.36 * (1 - 0.5 * k),
        size * 0.66 * (1 - 0.5 * k),
        pal,
        fade,
        seed,
        0,
        (seed + k) * 4,
      );
      break;
  }
}

/** Broken ground under a blast that burns or smashes, still hot for a while: drawn on the floor, in the floor's own metres. */
export function drawBroken(
  floor: VolumeLayer,
  x: number,
  y: number,
  r: number,
  pal: Palette,
  ageS: number,
  lifeS: number,
): void {
  const left = 1 - ageS / lifeS;
  const hot = matterOf(pal) === 'stone' ? 0 : Math.max(0, 1 - ageS / (lifeS * 0.55));
  floor.add(VOLUME.cracks, x, y, r * 1.2, r * 1.2, pal, Math.min(1, left * 2.5), x * 0.31 + y * 0.17, hot);
  if (r < 1) return;
  const n = Math.round(11 * share());
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.4 * rand(i)) / n) * TAU;
    const at = r * (0.45 + 0.2 * rand(i + 3));
    const s = r * (0.09 + 0.06 * rand(i + 8));
    floor.add(
      VOLUME.rock,
      x + Math.cos(a) * at,
      y + Math.sin(a) * at,
      s * 1.3,
      s,
      SLAB,
      Math.min(1, left * 2.5),
      i * 0.17,
      0,
      a,
    );
  }
}
const SLAB: VolumeTones = { deep: 0x231e1c, hot: 0x5a534e, core: 0x8d857d };

export interface Wall {
  readonly x: number;
  readonly y: number;
  /** How far it reaches: the blast's own radius, never past it. */
  readonly r1: number;
  readonly ageS: number;
  readonly lifeS: number;
  readonly pal: Palette;
}

/** A wall of the element racing out from a blast and standing at its edge. The half behind goes in `back`, drawn under the fighters. */
export function drawWall(
  front: VolumeLayer,
  back: VolumeLayer,
  w: Wall,
  t: number,
  place: (x: number, y: number) => { x: number; y: number },
): void {
  const k = w.ageS / w.lifeS;
  const out = 1 - (1 - Math.min(1, k / 0.4)) ** 3;
  const stand = Math.min(1, k / 0.12) * (1 - Math.max(0, (k - 0.45) / 0.55) ** 1.5);
  const m = matterOf(w.pal);
  const centre = place(w.x, w.y);
  const rows = burns(m) ? 2 : 1;
  const n = Math.min(64, Math.round(w.r1 * (burns(m) ? 7 : 8) * share()));
  for (let row = rows - 1; row >= 0; row--)
    for (let i = 0; i < n; i++) {
      const a = ((i + row * 0.5) / n) * TAU;
      const rad = w.r1 * out * (0.98 - row * 0.12) * (1 - 0.05 * rand(i + row * 50));
      const c = place(w.x + Math.cos(a) * rad, w.y + Math.sin(a) * rad);
      const to = c.y < centre.y ? back : front;
      const side = (c.x - centre.x) / Math.max(0.3, w.r1 * 1.4);
      const tall = (0.75 + 0.7 * rand(i * 3 + row)) * (1 - row * 0.2) * stand * Math.min(1.25, 0.55 + w.r1 * 0.2);
      if (burns(m))
        to.flame(
          c.x,
          c.y + 0.06,
          0.36 + 0.14 * rand(i),
          tall * 1.35,
          w.pal,
          1,
          i * 0.173 + row * 0.4,
          side * 0.35,
          Math.max(0, (k - 0.5) * 1.5),
        );
      else if (m === 'crystal')
        to.add(VOLUME.shard, c.x, c.y - tall * 0.3, 0.12, tall * 0.5, w.pal, stand, i * 0.21, 0, side * 0.6);
      else if (m === 'stone') {
        to.add(VOLUME.gas, c.x, c.y - tall * 0.3, 0.42, 0.34 + tall * 0.2, w.pal, 0.5 * stand, i * 0.3, k * 0.5);
        to.add(
          VOLUME.rock,
          c.x,
          c.y - tall * 0.65 * Math.sin(Math.min(1, k * 1.8) * Math.PI),
          0.09 + 0.08 * rand(i),
          0.09 + 0.08 * rand(i),
          w.pal,
          stand,
          i * 0.19,
          0,
          i + t * 5,
        );
      } else if (m === 'water')
        to.add(VOLUME.liquid, c.x, c.y - tall * 0.4, 0.13, tall * 0.45 + 0.02, w.pal, stand, i * 0.27, 0, side * 0.6);
      else if (m === 'lightning')
        forked(to, c.x, c.y, c.x + side * 0.4, c.y - tall * 1.2, 0.03, w.pal, Math.floor(t * 20) + i * 7);
      else
        to.add(
          VOLUME.gas,
          c.x,
          c.y - tall * 0.4,
          0.34 + tall * 0.2,
          0.3 + tall * 0.25,
          w.pal,
          0.6 * stand,
          i * 0.3,
          k * 0.6,
        );
    }
}

/** A steady jet from (ax, ay) to (bx, by), `w` to its edge: a clean round body wound with two ropes of the element, bursting where it strikes. */
export function drawJet(
  v: VolumeLayer,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  w: number,
  pal: Palette,
  alpha: number,
  t: number,
  sunk = false,
): void {
  // One that runs into a portal does not break on it: only a glow is left where it goes under.
  const end = sunk ? 0.3 : 1;
  const len = Math.hypot(bx - ax, by - ay) || 1;
  const [ux, uy] = [(bx - ax) / len, (by - ay) / len];
  const m = matterOf(pal);
  const steps = Math.max(8, Math.round((len / 0.17) * share()));
  const rope = { deep: pal.deep, hot: pal.hot, core: pal.bright };
  const ropes = (near: boolean): void => {
    for (const off of [0, Math.PI]) {
      let [px, py] = [ax, ay];
      for (let i = 1; i <= steps; i++) {
        const u = i / steps;
        const turn = u * len * 2.9 - t * 11 + off;
        const wide = Math.cos(turn) * w * 1.18 * Math.min(1, u * 6);
        const [qx, qy] = [ax + ux * len * u - uy * wide, ay + uy * len * u + ux * wide];
        if (Math.sin(turn) > 0 === near)
          v.tube(
            px - (qx - px) * 0.2,
            py - (qy - py) * 0.2,
            qx + (qx - px) * 0.2,
            qy + (qy - py) * 0.2,
            w * 0.17,
            rope,
            alpha,
            0,
            VOLUME.rod,
          );
        [px, py] = [qx, qy];
      }
    }
  };
  if (burns(m)) {
    // A roaring jet: its light, flames torn off its sides, the ragged fire itself, a hotter one inside it, and sparks carried along.
    const reach = (k: number, wide: number, tones: VolumeTones, a: number, seed: number): void =>
      v.tube(ax, ay, ax + ux * (len + w * k), ay + uy * (len + w * k), wide, tones, a, seed, VOLUME.jet);
    const at = (u: number, side: number): readonly [number, number] => [
      ax + ux * len * u - uy * side * w,
      ay + uy * len * u + ux * side * w,
    ];
    const lights = Math.max(2, Math.round(len / 1.6));
    for (let i = 0; i < lights; i++) {
      const [x, y] = at((i + 0.5) / lights, 0);
      v.light(x, y, w * 4.2, pal, 0.16 * alpha);
    }
    const n = Math.round((len / 0.8) * share());
    for (let i = 0; i < n; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const [x, y] = at((i / n + t * 1.9) % 1, side * 0.5);
      v.flame(
        x,
        y,
        w * 0.42,
        w * (2 + 1.4 * rand(i)),
        pal,
        alpha,
        i * 0.29,
        leanOf(ux - uy * side * 0.34, uy + ux * side * 0.34),
        0.12,
      );
    }
    reach(0.6, w * 1.3, pal, alpha, 0.3);
    reach(0.2, w * 0.62, { deep: pal.hot, hot: pal.bright, core: pal.core }, alpha, 0.8);
    for (let i = 0; i < n; i++) {
      const u = (rand(i + 40) + t * 2.3) % 1;
      const [x, y] = at(u, (rand(i + 7) - 0.5) * (1.2 + 2.6 * u));
      v.add(VOLUME.mote, x, y - 0.12 * u, 0.03, 0.055, pal, alpha * (1 - u * u), rand(i), 0, t * 6 + i);
    }
    drawBurst(v, bx, by, end * w * 2.5 * (0.94 + 0.08 * Math.sin(t * 31)), pal, 0.32 + 0.1 * Math.sin(t * 23), 0.4);
    return;
  }
  if (m === 'water') {
    // A fire hose: one heavy spout, breaking into a crown of spray.
    v.tube(ax, ay, bx, by, w * 1.35, pal, alpha, 0.3, VOLUME.spout);
    for (let i = 0; i < 2; i++) drawBurst(v, bx, by, end * w * 2.6, pal, (t * 3.1 + i * 0.5) % 1, 0.4 + i);
    return;
  }
  ropes(false);
  v.tube(ax - ux * w * 0.4, ay - uy * w * 0.4, bx + ux * w * 0.3, by + uy * w * 0.3, w * 0.86, pal, 0.96 * alpha, 0.2);
  v.tube(ax, ay, bx, by, w * 0.42, { deep: pal.hot, hot: pal.bright, core: pal.core }, alpha, 0.7);
  ropes(true);
  drawBurst(v, bx, by, end * w * 3.1 * (0.94 + 0.08 * Math.sin(t * 31)), pal, 0.3 + 0.08 * Math.sin(t * 23), 0.4);
}
