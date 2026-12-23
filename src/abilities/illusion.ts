/**
 * Critical Point's illusion (owner brief 23/12/2026, TD-374). After the injection the caster and three false images of him stand round the spot where the
 * injected fighter was, a quarter turn apart. Only the injected fighter is fooled: the images are targets for that fighter's attacks and aim alone, and
 * a screen elsewhere draws only the real one.
 *
 * Finding the real one (owner, 23/12/2026, TD-378): a blow of the fooled fighter's that lands on him makes him fade away like a struck image. Until the
 * illusion ends neither can touch the other, the images fight on and the sight stays distorted. Striking a false image instead costs the fooled fighter
 * health and a stun.
 *
 * Every image is the caster turned by quarter turns about a fixed centre, so all four move alike and nothing tells them apart. An image is named by its
 * number of quarter turns from the caster (1 to 3; 0 is the caster). Teleporting to image `k` renumbers the rest, so no figure on screen moves.
 */
export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Illusion {
  readonly casterId: string;
  readonly victimId: string;
  /** The centre the images are turned about. */
  x: number;
  y: number;
  leftS: number;
  readonly durationS: number;
  swapCdS: number;
  /** Quarter turns from the caster of the false images still standing. */
  fakes: number[];
  /** The figure a computer-controlled victim takes for the real one (quarter turns from the caster). */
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

/** `v` turned by `k` quarter turns. */
export function quarterTurn(v: Point, k: number): Point {
  switch (((k % 4) + 4) % 4) {
    case 1:
      return { x: -v.y, y: v.x };
    case 2:
      return { x: -v.x, y: -v.y };
    case 3:
      return { x: v.y, y: -v.x };
    default:
      return { x: v.x, y: v.y };
  }
}

/**
 * A direction or offset of the caster's as image `k` has it: turned `k` quarter turns, and for every second image swung the opposite way to his own
 * (`skew`), so some close in from the left while the others come from the right. A turn, so the distance from the centre is the same for all four.
 */
export function turnImage(ill: Pick<Illusion, 'skew'>, v: Point, k: number): { x: number; y: number } {
  const t = quarterTurn(v, k);
  if (k % 2 === 0 || !ill.skew) return t;
  const c = Math.cos(-2 * ill.skew);
  const s = Math.sin(-2 * ill.skew);
  return { x: t.x * c - t.y * s, y: t.x * s + t.y * c };
}

/** Where image `k` stands when the caster stands at `caster`. */
export function imageAt(ill: Illusion, caster: Point, k: number): { x: number; y: number } {
  const v = turnImage(ill, { x: caster.x - ill.x, y: caster.y - ill.y }, k);
  return { x: ill.x + v.x, y: ill.y + v.y };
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
  const turn = (i: number) => (i - k + 4) % 4;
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
}
