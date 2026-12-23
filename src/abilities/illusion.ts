/**
 * Critical Point's illusion (owner brief 23/12/2026, TD-374). After the injection the caster and two false images of him stand round the spot where the
 * injected fighter was, a third of a turn apart. Only the injected fighter is fooled: the images are targets for that fighter's attacks and aim alone, and
 * a screen elsewhere draws only the real one.
 *
 * Finding the real one (owner, 23/12/2026, TD-378): a blow of the fooled fighter's that lands on him makes him fade away like a struck image. Until the
 * illusion ends neither can touch the other, the images fight on and the sight stays distorted. Striking a false image instead costs the fooled fighter
 * health and a stun.
 *
 * The centre drifts after the fooled fighter (owner, 23/12/2026, TD-380), slower than it walks, so the figures regroup round it as far out as the real one
 * is, yet can still be closed on and struck. None is ever nearer it than `ILLUSION_CLEAR_M`. An image whose place is in a wall bends round the ring to a free one; furniture low enough it simply jumps.
 *
 * Every image is the caster turned about that centre, so all of them move alike and nothing tells them apart. An image is named by its
 * number of steps round from the caster (1 or 2; 0 is the caster). Teleporting to image `k` renumbers the rest, so no figure on screen moves.
 */
export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Illusion {
  readonly casterId: string;
  readonly victimId: string;
  /** How far round the ring each figure has bent to keep out of walls, radians, by its number (0, the caster, never bends). */
  readonly bend: number[];
  /** A fixed beat for each figure's weave and hops, by its number: it stays with the figure through a swap. */
  readonly seeds: number[];
  /** Where the fooled fighter stands now. */
  vx: number;
  vy: number;
  /** The centre the images are turned about. */
  x: number;
  y: number;
  leftS: number;
  readonly durationS: number;
  swapCdS: number;
  /** Steps round from the caster of the false images still standing. */
  fakes: number[];
  /** The figure a computer-controlled victim takes for the real one (steps round from the caster). */
  believed: number;
  /** Goes up with every teleport, so an online screen can move the caster at once instead of easing him across. */
  swaps: number;
  /** While the figures dash in: how far the caster has swung off his line, radians. Every second figure swings the other way. */
  skew: number;
  /** The attack run is under way, so there is no swapping yet. */
  dashing: boolean;
  /** The fooled fighter has struck the real one, who has faded from its sight. */
  found: boolean;
  /** Set within one step: he was just found, or a false image was struck (settled at the next update). */
  foundNow: boolean;
  wrong: boolean;
  /** Time before another false image costs the fooled fighter again, seconds (one sweep through several counts once). */
  penaltyCdS: number;
  /** Where a false image was just struck, for the puff it leaves (seconds since). */
  readonly pops: { x: number; y: number; ageS: number }[];
  /** The caster's side: an image belongs to it, so a team mode treats it as he is treated. */
  readonly team: string | number | undefined;
}

const PREFIX = 'illusion:';

/** How long the puff of a struck image lasts, seconds. */
export const ILLUSION_POP_S = 0.45;

/** How many of him the fooled fighter sees: the caster and his false images (owner, 23/12/2026, TD-380). */
export const ILLUSION_FIGURES = 3;

/** `v` turned by `k` of the steps between the figures. */
export function figureTurn(v: Point, k: number): { x: number; y: number } {
  const a = ((((k % ILLUSION_FIGURES) + ILLUSION_FIGURES) % ILLUSION_FIGURES) / ILLUSION_FIGURES) * Math.PI * 2;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return { x: v.x * c - v.y * s, y: v.x * s + v.y * c };
}

/**
 * A direction or offset of the caster's as image `k` has it: turned `k` steps round, and for every second image swung the opposite way to his own
 * (`skew`), so some close in from the left while the others come from the right. A turn, so the distance from the centre is the same for all of them.
 */
export function turnImage(ill: Pick<Illusion, 'skew'>, v: Point, k: number): { x: number; y: number } {
  const t = figureTurn(v, k);
  if (k % 2 === 0 || !ill.skew) return t;
  const c = Math.cos(-2 * ill.skew);
  const s = Math.sin(-2 * ill.skew);
  return { x: t.x * c - t.y * s, y: t.x * s + t.y * c };
}

/** No figure of an illusion is ever nearer the fooled fighter than this, metres: air between the bodies, still inside a jab's reach. */
export const ILLUSION_CLEAR_M = 1.05;
/**
 * How fast the formation drifts after the fooled fighter, metres a second. A figure across from the way it walks backs off at up to twice this, which
 * must stay under a walk or it could never be caught. It holds still while the fooled fighter is swinging.
 */
export const ILLUSION_FOLLOW_MPS = 1.5;

/** Where image `k` stands when the caster stands at `caster`: as far from the centre as he is (never too near it), bent round as image `k` is. */
export function imageAt(ill: Illusion, caster: Point, k: number, bend = ill.bend[k] ?? 0): { x: number; y: number } {
  const v = turnImage(ill, { x: caster.x - ill.x, y: caster.y - ill.y }, k);
  const c = Math.cos(bend);
  const s = Math.sin(bend);
  const x = ill.x + v.x * c - v.y * s;
  const y = ill.y + v.x * s + v.y * c;
  // Never on the fooled fighter, wherever it has got to.
  const d = Math.hypot(x - ill.vx, y - ill.vy);
  if (d >= ILLUSION_CLEAR_M || d < 1e-6) return { x, y };
  const out = ILLUSION_CLEAR_M / d;
  return { x: ill.vx + (x - ill.vx) * out, y: ill.vy + (y - ill.vy) * out };
}

/** The bends an image tries, nearest its own place first. */
const BENDS = [0, 0.2, -0.2, 0.4, -0.4, 0.6, -0.6, 0.8, -0.8] as const;
/** How fast an image bends round, radians a second. */
const BEND_RATE = 4;

/**
 * Ease every standing image round any wall in its place. `free` says whether a body could be at a spot or jump what is there. Its own place is taken
 * again as soon as it is clear; boxed in on all sides it holds where it is.
 */
export function bendRoundWalls(ill: Illusion, caster: Point, free: (p: Point) => boolean, dtS: number): void {
  for (const k of ill.fakes) {
    const now = ill.bend[k]!;
    let want = now;
    if (free(imageAt(ill, caster, k, 0))) want = 0;
    else if (now === 0 || !free(imageAt(ill, caster, k, now)))
      for (const b of BENDS)
        if (free(imageAt(ill, caster, k, b))) {
          want = b;
          break;
        }
    ill.bend[k] = now + Math.max(-BEND_RATE * dtS, Math.min(BEND_RATE * dtS, want - now));
  }
}

/** The target id of one false image (`caster` may itself hold any character but a tab). */
export const imageId = (casterId: string, k: number): string => `${PREFIX}${k}\t${casterId}`;

export function parseImageId(id: string): { casterId: string; k: number } | null {
  if (!id.startsWith(PREFIX)) return null;
  const tab = id.indexOf('\t');
  return { casterId: id.slice(tab + 1), k: Number(id.slice(PREFIX.length, tab)) };
}

/** A struck image is gone; a computer-controlled victim that believed in it picks another figure. */
export function popImage(ill: Illusion, k: number, at: Point, rng: () => number): boolean {
  const i = ill.fakes.indexOf(k);
  if (i < 0) return false;
  ill.fakes.splice(i, 1);
  ill.pops.push({ x: at.x, y: at.y, ageS: 0 });
  if (ill.believed === k) believeAnother(ill, rng);
  return true;
}

function believeAnother(ill: Illusion, rng: () => number): void {
  const left = ill.found ? ill.fakes : [0, ...ill.fakes];
  ill.believed = left[Math.floor(rng() * left.length)] ?? 0;
}

/** The fooled fighter struck the real one: he fades where he stands. */
export function findReal(ill: Illusion, at: Point, rng: () => number): void {
  if (ill.found) return;
  ill.found = true;
  ill.foundNow = true;
  ill.pops.push({ x: at.x, y: at.y, ageS: 0 });
  if (ill.believed === 0) believeAnother(ill, rng);
}

/**
 * The image to teleport to: the standing one most in the direction `want` points from the centre, or one at random when no direction is held. Null when
 * none is left.
 */
export function swapChoice(ill: Illusion, caster: Point, want: Point | null, rng: () => number): number | null {
  if (ill.fakes.length === 0) return null;
  if (!want || Math.hypot(want.x, want.y) < 0.2) return ill.fakes[Math.floor(rng() * ill.fakes.length)]!;
  let best = ill.fakes[0]!;
  let score = Number.NEGATIVE_INFINITY;
  for (const k of ill.fakes) {
    const p = imageAt(ill, caster, k);
    const d = Math.hypot(p.x - ill.x, p.y - ill.y) || 1;
    const s = ((p.x - ill.x) * want.x + (p.y - ill.y) * want.y) / d;
    if (s > score) {
      score = s;
      best = k;
    }
  }
  return best;
}

/** The caster has moved to image `k`: number every standing figure from where he is now. The place he left is a false image from here on. */
export function renumberAfterSwap(ill: Illusion, k: number): void {
  const turn = (i: number) => (i - k + ILLUSION_FIGURES) % ILLUSION_FIGURES;
  // Every figure stays put: bends are now measured from the one he moved to, and each beat goes with its figure.
  const bends = ill.bend.slice();
  const seeds = ill.seeds.slice();
  for (let i = 0; i < ILLUSION_FIGURES; i++) {
    ill.bend[turn(i)] = i === k ? 0 : bends[i]! - bends[k]!;
    ill.seeds[turn(i)] = seeds[i]!;
  }
  ill.fakes = [0, ...ill.fakes].filter((i) => i !== k).map(turn);
  ill.believed = turn(ill.believed);
  ill.swaps++;
}

/** The illusion as the online snapshot carries it: seats instead of names. */
export interface IllusionSnap {
  readonly c: number;
  readonly v: number;
  readonly x: number;
  readonly y: number;
  readonly left: number;
  readonly dur: number;
  readonly fakes: readonly number[];
  readonly n: number;
  readonly skew: number;
  readonly found: boolean;
  readonly bend: readonly number[];
  readonly seeds: readonly number[];
}
