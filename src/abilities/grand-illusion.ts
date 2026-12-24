/**
 * Grand Illusion, Magix's ultimate (owner brief 24/12/2026). False magicians ring the opponent and attack one after another from different sides, vanish
 * in smoke one by one, and the real Magix, hidden until then, steps out for a finishing blow.
 *
 * Where every figure is follows from a few numbers and the time, so an online screen only needs those (`GrandSnap`). Only one figure strikes at a time,
 * so overlapping images can never hit twice. Each blow lands where its target stood when the lunge began: stepping away avoids it. An enemy's blow that
 * reaches a waiting figure dispels it, and that figure never strikes.
 */
export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface GrandTiming {
  /** How far out the figures stand, metres. */
  readonly ringM: number;
  readonly appearS: number;
  /** How many false magicians, and so how many blows. */
  readonly strikes: number;
  /** From one lunge to the next, seconds. */
  readonly strikeGapS: number;
  /** From a lunge's start to its blow, seconds. */
  readonly lungeS: number;
  readonly vanishGapS: number;
  /** The real Magix stands in sight this long before the finishing blow lands, seconds. */
  readonly revealS: number;
}

export interface GrandState {
  /** The ring's centre: the target's spot, followed while blows are still to come. */
  x: number;
  y: number;
  /** Where the current blow is aimed: fixed when its lunge starts. */
  aimX: number;
  aimY: number;
  /** Seconds since the activation finished. */
  t: number;
  /** The first figure's bearing from the centre, radians. */
  readonly base: number;
  /** Bit `i` set: figure `i` was struck away before its turn. */
  dispelled: number;
  /** Where the real Magix stands once he steps out (meaningful from `revealAtS`). */
  realX: number;
  realY: number;
}

/** How long a figure holds its blow and then springs back, seconds. */
export const HOLD_S = 0.14;
export const BACK_S = 0.2;
/** How far short of the aimed spot a figure pulls up, metres. */
const STOP_M = 0.7;
/** The finishing pose is held this long after its blow, seconds. */
export const FINISH_HOLD_S = 0.35;
/** A dispelled or vanishing figure's smoke, seconds. */
export const SMOKE_S = 0.55;

export const lungeAtS = (d: GrandTiming, i: number): number => d.appearS + i * d.strikeGapS;
export const hitAtS = (d: GrandTiming, i: number): number => lungeAtS(d, i) + d.lungeS;
export const vanishStartS = (d: GrandTiming): number => hitAtS(d, d.strikes - 1) + HOLD_S + BACK_S;
export const vanishAtS = (d: GrandTiming, i: number): number => vanishStartS(d) + i * d.vanishGapS;
export const revealAtS = (d: GrandTiming): number => vanishStartS(d) + d.strikes * d.vanishGapS;
export const finishAtS = (d: GrandTiming): number => revealAtS(d) + d.revealS;
export const endAtS = (d: GrandTiming): number => finishAtS(d) + FINISH_HOLD_S;

/** Each figure comes in from a side well away from the one before. */
export const bearingOf = (base: number, d: GrandTiming, i: number): number =>
  base + (i * Math.PI * 4) / d.strikes + (d.strikes % 2 === 0 && i >= d.strikes / 2 ? Math.PI / d.strikes : 0);

export interface GrandFigure {
  readonly i: number;
  readonly x: number;
  readonly y: number;
  /** The way it faces (unit vector). */
  readonly dx: number;
  readonly dy: number;
  /** 0..1 as it fades in or out. */
  readonly alpha: number;
  /** 0..1 through its own blow, or null while it waits. */
  readonly strikeK: number | null;
  /** Seconds into its smoke, or null while it stands. */
  readonly smokeS: number | null;
}

export const isDispelled = (s: Pick<GrandState, 'dispelled'>, i: number): boolean => (s.dispelled & (1 << i)) !== 0;

/** Where false magician `i` is now. */
export function figureAt(s: GrandState, d: GrandTiming, i: number): GrandFigure {
  const a = bearingOf(s.base, d, i);
  const home = { x: s.x + Math.cos(a) * d.ringM, y: s.y + Math.sin(a) * d.ringM };
  const since = s.t - lungeAtS(d, i);
  let x = home.x;
  let y = home.y;
  let strikeK: number | null = null;
  if (since >= 0 && since < d.lungeS + HOLD_S + BACK_S) {
    const gap = Math.hypot(home.x - s.aimX, home.y - s.aimY) || 1;
    const stop = {
      x: s.aimX + ((home.x - s.aimX) / gap) * STOP_M,
      y: s.aimY + ((home.y - s.aimY) / gap) * STOP_M,
    };
    const out = since < d.lungeS + HOLD_S ? Math.min(1, since / d.lungeS) : 1 - (since - d.lungeS - HOLD_S) / BACK_S;
    const eased = out * out * (3 - 2 * out);
    x += (stop.x - home.x) * eased;
    y += (stop.y - home.y) * eased;
    strikeK = Math.min(1, since / (d.lungeS + HOLD_S + BACK_S));
  }
  const look = { x: s.x - x, y: s.y - y };
  const far = Math.hypot(look.x, look.y) || 1;
  const gone = s.t - vanishAtS(d, i);
  const appear = Math.min(1, s.t / d.appearS);
  return {
    i,
    x,
    y,
    dx: look.x / far,
    dy: look.y / far,
    alpha: gone > 0 ? Math.max(0, 1 - gone / 0.12) : appear,
    strikeK,
    smokeS: gone >= 0 && gone < SMOKE_S ? gone : null,
  };
}

/** The figures still standing (not dispelled, not yet vanished). */
export function standingFigures(s: GrandState, d: GrandTiming): GrandFigure[] {
  const out: GrandFigure[] = [];
  for (let i = 0; i < d.strikes; i++) if (!isDispelled(s, i) && s.t < vanishAtS(d, i)) out.push(figureAt(s, d, i));
  return out;
}

/** One Grand Illusion as the online snapshot carries it: [caster seat, target seat, x, y, aimX, aimY, t, base, dispelled, realX, realY]. */
export type GrandSnap = readonly number[];

const round = (n: number) => Math.round(n * 1000) / 1000;

export function grandSnap(s: GrandState, caster: number, target: number): GrandSnap {
  return [caster, target, s.x, s.y, s.aimX, s.aimY, s.t, s.base, s.dispelled, s.realX, s.realY].map(round);
}

export function grandFromSnap(n: GrandSnap): { caster: number; target: number; state: GrandState } {
  const [
    caster = 0,
    target = 0,
    x = 0,
    y = 0,
    aimX = 0,
    aimY = 0,
    t = 0,
    base = 0,
    dispelled = 0,
    realX = 0,
    realY = 0,
  ] = n;
  return { caster, target, state: { x, y, aimX, aimY, t, base, dispelled, realX, realY } };
}
