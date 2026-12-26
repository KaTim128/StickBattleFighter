import type { TailPose } from './figure-pose';

/** What a horned, tailed creature is at this moment. */
export interface WildAct {
  /** How fast it is going, 0 to 1. */
  readonly pace: number;
  /** The attack under way, and how far through its wind-up (0 to 1) and then its blow and recovery (0 to 1) it is. */
  readonly move: 'claw' | 'bite' | 'slam' | 'breath' | null;
  readonly wound: number;
  readonly struck: number;
  /** Struck by a blow, 1 fading to 0. */
  readonly hurt: number;
  /** Seconds since it rose, and how far it has melted away, 0 to 1. */
  readonly ageS: number;
  readonly gone: number;
}

/** What moves on it besides its limbs. Angles in radians: the head and the jaw turn in the upright plane, back and open on positive ones. */
export interface WildParts {
  readonly jaw: number;
  readonly nod: number;
  readonly stoop: number;
  readonly tail: TailPose;
}

const clamp = (k: number): number => Math.min(1, Math.max(0, k));
const ease = (k: number): number => {
  const c = clamp(k);
  return c * c * (3 - 2 * c);
};
/** Up to 1 at `at` and back to 0 by `end`. */
const swell = (k: number, at: number, end: number): number => (k < at ? ease(k / at) : 1 - ease((k - at) / (end - at)));

const ROAR_S = 1.5;

/**
 * The ink monster's own way of moving (owner, 25/12/2026: "it should have animations of its own, not like a solid, fixed, stiff stickman monster"): the great
 * shoulders heave as it breathes, the head hunts about, the jaw hangs and pants, and the tail is never still. It throws its head back before every blow, and the
 * tail coils up behind the weight and lashes round as it lands.
 */
export function wildParts(t: number, a: WildAct): WildParts {
  const breath = Math.sin(t * (2.1 + a.pace * 4));
  const calm = 1 - Math.max(a.wound * (1 - a.struck), swell(a.struck, 0.1, 1), a.hurt);
  let jaw = 0.42 + 0.16 * breath + 0.12 * a.pace;
  let nod = (0.1 * Math.sin(t * 0.9) + 0.07 * Math.sin(t * 2.3) - 0.1 * a.pace) * calm;
  let stoop = 0.12 + 0.075 * breath + 0.14 * a.pace;
  /** How far the tail is coiled up behind it, and which way and how hard it is thrown. */
  let coil = 0;
  let lash = 0;
  const w = ease(a.wound);
  const hit = a.struck > 0 ? swell(a.struck, 0.08, 1) : 0;
  const drawn = a.struck > 0 ? 1 - ease(a.struck / 0.12) : w;
  if (a.move === 'claw') {
    jaw += 0.3 * drawn + 0.35 * hit;
    nod += 0.22 * drawn - 0.2 * hit;
    stoop += -0.12 * drawn + 0.22 * hit;
    coil = drawn;
    lash = -0.7 * drawn + 1.3 * hit;
  } else if (a.move === 'bite') {
    // The jaws gape right open and are snapped shut by the blow, then worry at what they caught.
    const worry = hit * Math.sin(a.struck * 26);
    jaw = a.struck > 0 ? 0.04 + 0.4 * ease((a.struck - 0.3) / 0.7) + 0.14 * Math.max(0, worry) : jaw + 1.0 * w;
    nod += 0.5 * drawn - 0.34 * hit + 0.13 * worry;
    stoop += -0.1 * drawn + 0.3 * hit;
    coil = 0.8 * drawn;
    lash = worry * 0.7;
  } else if (a.move === 'slam') {
    jaw += 0.85 * drawn + 0.4 * hit;
    nod += 0.45 * drawn - 0.3 * hit;
    stoop += -0.2 * drawn + 0.38 * hit;
    coil = 1.2 * drawn - 0.7 * hit;
    lash = 0.4 * Math.sin(t * 9) * drawn;
  } else if (a.move === 'breath') {
    // Filling up, then pouring it out: the whole body shakes with it.
    const pour = a.struck > 0 ? 1 - ease((a.struck - 0.88) / 0.12) : 0;
    jaw = a.struck > 0 ? 0.42 + 1.18 * pour : 0.42 - 0.3 * w;
    nod += 0.52 * drawn + 0.62 * pour + 0.02 * Math.sin(t * 40) * pour;
    stoop += -0.22 * drawn + 0.2 * pour;
    coil = 0.9 * drawn;
    lash = 0.5 * Math.sin(t * 7) * pour;
  }
  // Fresh from the page it rears its head and roars.
  const roar = swell(a.ageS, 0.75, ROAR_S);
  jaw += 0.9 * roar;
  nod += 0.42 * roar;
  stoop -= 0.18 * roar;
  jaw += 0.7 * a.hurt;
  nod += 0.4 * a.hurt;
  coil += 0.5 * a.hurt;
  // Falling apart, everything hangs.
  const up = 1 - a.gone;
  const beat = t * (1.5 + a.pace * 4.5);
  const swing = 0.2 + 0.12 * a.pace;
  const at = (i: number): number => Math.sin(beat - i * 1.05);
  return {
    jaw: Math.min(1.7, Math.max(0, jaw)) * up + 0.9 * a.gone,
    nod: nod * up - 0.5 * a.gone,
    stoop: stoop + 0.35 * a.gone,
    tail: {
      // Each part follows the one before it, so a wave runs down to the tip.
      lift: [
        (0.1 * Math.sin(beat * 0.6) + 0.34 * coil + 0.18 * a.pace) * up - 0.35 * a.gone,
        (0.14 * Math.sin(beat * 0.6 - 0.9) + 0.5 * coil) * up - 0.2 * a.gone,
        (0.2 * Math.sin(beat * 0.6 - 1.8) + 0.55 * coil) * up + 0.4 * a.gone,
      ],
      sweep: [
        (swing * at(0) * calm + 0.5 * lash) * up,
        (swing * 1.3 * at(1) * calm + 0.62 * lash) * up,
        (swing * 1.6 * at(2) * calm + 0.7 * lash) * up,
      ],
    },
  };
}

/** The Monkey King's tail: a slow curl that never quite rests, streaming out behind him as he runs. */
export function monkeyTail(t: number, motion: number): TailPose {
  const beat = t * (1.7 + motion * 3.5);
  const wave = (i: number): number => Math.sin(beat - i * 1.1);
  return {
    lift: [0.12 * wave(0) + 0.35 * motion, 0.16 * wave(1) - 0.1 * motion, 0.1 * wave(2)],
    sweep: [0.16 * wave(0.7), 0.2 * wave(1.7), 0.08 * wave(2.7)],
  };
}
