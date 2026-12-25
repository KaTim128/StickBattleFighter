import type { Serpent } from '../abilities/ink-world';
import { SERPENT_LENGTH_M } from '../abilities/ink-world';
import { clamp01, ease } from './ink-strokes';
import type { Prey } from './ink-vfx';

/** Forward along x and y on the map and up from the floor, metres, measured from the snake's own spot: (x, height, y). */
export type Spot = [number, number, number];

/** One ring of the snake's body, the first at its head. */
export interface Ring {
  readonly at: Spot;
  /** The way its back faces. */
  readonly up: Spot;
  r: number;
  /** On the camera's side of the one it has coiled round. */
  front: boolean;
}

export const RINGS = 92;
/** Half its thickness at the widest, metres. */
const GIRTH_M = 0.185;
/** How high it rears its head out of its coil, and how high it carries it on the hunt. */
const REARED_M = 1.05;
const CARRIED_M = 0.34;
/** The length of neck it lifts. */
const NECK_M = 1.05;
const TAU = Math.PI * 2;

export const snakeRings = (): Ring[] =>
  Array.from({ length: RINGS }, () => ({ at: [0, 0, 0], up: [0, 1, 0], r: 0, front: true }));

/** Slim behind the head, thick through the middle, a whip of a tail. */
const girth = (u: number): number =>
  GIRTH_M * Math.min(1, 0.62 + u * 1.7) * (u < 0.45 ? 1 : 1 - ((u - 0.45) / 0.55) ** 1.5 * 0.94);

/**
 * Where the snake's body lies: coiled up where it was painted with its head reared, paying itself out of that coil along the path its head takes, or wound round
 * its prey from the shoulders to the ankles.
 */
export function layRings(s: Serpent, t: number, prey: Prey | null, out: readonly Ring[]): void {
  const grown = s.phase === 'form' ? ease(clamp01(s.phaseS / (s.spec.formS * 0.8))) : 1;
  const reared = s.phase === 'form' ? 1 : s.phase === 'hunt' ? 1 - ease(clamp01(s.phaseS / 0.3)) : 0;
  const carried = CARRIED_M + (REARED_M - CARRIED_M) * reared;
  const { trail, home } = s;
  let k = 1;
  /** Path gone by up to the `k`th mark, and how long the next stretch is. */
  let gone = 0;
  let leg = trail.length > 1 ? Math.hypot(trail[1]!.x - trail[0]!.x, trail[1]!.y - trail[0]!.y) : 0;
  let around = s.heading;
  let coiled = 0;
  const gap = SERPENT_LENGTH_M / (RINGS - 1);
  for (let i = 0; i < RINGS; i++) {
    const u = i / (RINGS - 1);
    const along = u * SERPENT_LENGTH_M;
    while (k < trail.length && gone + leg < along) {
      gone += leg;
      k++;
      leg = k < trail.length ? Math.hypot(trail[k]!.x - trail[k - 1]!.x, trail[k]!.y - trail[k - 1]!.y) : 0;
    }
    const ring = out[i]!;
    ring.r = girth(u) * grown;
    ring.front = true;
    const [at, up] = [ring.at, ring.up];
    up[0] = up[2] = 0;
    up[1] = 1;
    const lifted = carried * Math.max(0, 1 - along / NECK_M) ** 1.6;
    if (k < trail.length) {
      const [a, b] = [trail[k - 1]!, trail[k]!];
      const f = leg > 0 ? (along - gone) / leg : 0;
      const [dx, dy] = leg > 0 ? [(a.x - b.x) / leg, (a.y - b.y) / leg] : [Math.cos(s.heading), Math.sin(s.heading)];
      // It throws itself from side to side in a wave that runs down the body, small at the head and wide at the tail.
      const wave = Math.sin(t * 9 - along * 4.4) * (0.05 + 0.2 * Math.min(1, u * 1.8));
      at[0] = a.x + (b.x - a.x) * f - dy * wave - s.x;
      at[2] = a.y + (b.y - a.y) * f + dx * wave - s.y;
      at[1] = ring.r + lifted;
    } else {
      // Not yet out of its coil: round and round where it was painted, the outer loop on the floor and the inner ones on top of it.
      const q = coiled / SERPENT_LENGTH_M;
      const wide = 0.05 + 0.33 * Math.min(1, coiled / 0.8) + 0.14 * q;
      const sway = lifted > 0 ? Math.sin(t * 4 - along * 2) * 0.07 * lifted : 0;
      at[0] = home.x + Math.cos(around) * wide - s.x + Math.cos(s.heading) * lifted * 0.32 - Math.sin(s.heading) * sway;
      at[2] = home.y + Math.sin(around) * wide - s.y + Math.sin(s.heading) * lifted * 0.32 + Math.cos(s.heading) * sway;
      at[1] = (ring.r + lifted + 0.36 * Math.max(0, 1 - q * 1.5)) * grown;
      around += gap / Math.max(0.24, wide);
      coiled += gap;
    }
  }
  if (s.phase === 'wrap' && prey) wind(s, t, prey, out);
}

/** Slides off its path and winds up round the target's own shape, squeezing in pulses, and unwinds before it lets go. */
function wind(s: Serpent, t: number, prey: Prey, out: readonly Ring[]): void {
  const on = ease(clamp01(s.phaseS / 0.6));
  const off = ease(clamp01((s.phaseS - (s.spec.restrainS - 0.5)) / 0.5));
  const lift = prey.lift ?? 0;
  const lie = clamp01(prey.lie ?? 0);
  // Felled, the prey lies along the picture, its head away from the way it faced.
  const back = -(prey.facing ?? 1) * Math.SQRT1_2;
  for (const [i, ring] of out.entries()) {
    const u = i / (RINGS - 1);
    const w = clamp01(on * 1.6 - u * 0.6) * (1 - off);
    if (w <= 0) continue;
    const thick = ring.r * (1 - 0.42 * w);
    const high = 1.36 - u * 1.22;
    const loop = 0.25 + 0.07 * Math.sin(u * TAU - 0.4) + thick;
    const squeeze = loop * (1 + 0.05 * Math.sin(t * 7 - u * 9));
    const a = Math.PI / 4 + u * Math.PI * 6.4 + Math.sin(t * 1.3) * 0.12;
    const [c, n] = [Math.cos(a), Math.sin(a)];
    const sway = (prey.lean ?? 0) * 0.16 * (1 - u);
    const stand: Spot = [prey.x - s.x + c * squeeze + sway, lift + high, prey.y - s.y + n * squeeze];
    // Round a body on the floor the same loops ring it across its length.
    const flat: Spot = [
      prey.x - s.x + back * high + c * squeeze * Math.SQRT1_2,
      lift + 0.2 + n * squeeze * 0.8,
      prey.y - s.y - back * high + c * squeeze * Math.SQRT1_2,
    ];
    const outward: Spot = [
      c * (1 - lie) + c * lie * Math.SQRT1_2,
      n * lie + 0.15,
      n * (1 - lie) + c * lie * Math.SQRT1_2,
    ];
    for (let j = 0; j < 3; j++) {
      const wound = stand[j]! + (flat[j]! - stand[j]!) * lie;
      ring.at[j]! += (wound - ring.at[j]!) * w;
      ring.up[j]! += (outward[j]! - ring.up[j]!) * w;
    }
    ring.at[1] = Math.max(thick, ring.at[1]);
    ring.r = thick;
    ring.front = w < 0.5 || c + n > 0;
  }
}
