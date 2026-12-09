/**
 * Moving and disappearing platforms for the parkour courses (owner, 09/12/2026). Pure functions of the course clock, so the run judge, the scene that moves the props
 * and the tests all agree on where a pad is and whether it can be stood on.
 */
export interface PadSlide {
  /** How far the pad travels from its resting place, metres. */
  readonly dx: number;
  readonly dy: number;
  readonly periodS: number;
  readonly phaseS?: number;
}

export interface PadVanish {
  /** Seconds the pad is solid, then seconds it is gone. */
  readonly onS: number;
  readonly offS: number;
  readonly phaseS?: number;
}

export interface PadMotion {
  readonly x: number;
  readonly y: number;
  readonly slide?: PadSlide;
  readonly vanish?: PadVanish;
}

export interface PadPose {
  readonly x: number;
  readonly y: number;
  /** Can be stood on. */
  readonly solid: boolean;
  /** About to vanish (it flickers). */
  readonly warn: boolean;
}

/** A vanishing pad flickers this long before it goes. */
export const VANISH_WARN_S = 0.9;

const mod = (a: number, n: number): number => ((a % n) + n) % n;

export function padPose(pad: PadMotion, t: number): PadPose {
  let x = pad.x;
  let y = pad.y;
  if (pad.slide) {
    const s = (1 - Math.cos((2 * Math.PI * (t + (pad.slide.phaseS ?? 0))) / pad.slide.periodS)) / 2;
    x += pad.slide.dx * s;
    y += pad.slide.dy * s;
  }
  let solid = true;
  let warn = false;
  if (pad.vanish) {
    const u = mod(t + (pad.vanish.phaseS ?? 0), pad.vanish.onS + pad.vanish.offS);
    solid = u < pad.vanish.onS;
    warn = solid && u > pad.vanish.onS - VANISH_WARN_S;
  }
  return { x, y, solid, warn };
}

/** The most seconds in a row that two vanishing pads are both solid (what a hop between them has to fit in). */
export function overlapS(a: PadMotion, b: PadMotion, horizonS = 40, stepS = 0.05): number {
  let best = 0;
  let run = 0;
  for (let t = 0; t < horizonS; t += stepS) {
    if (padPose(a, t).solid && padPose(b, t).solid) {
      run += stepS;
      best = Math.max(best, run);
    } else run = 0;
  }
  return best;
}
