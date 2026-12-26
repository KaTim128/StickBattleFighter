import type { HandShape } from '../../animation/hands';

/**
 * What each fighter does while it waits on the select screen (owner, 25/12/2026: "animations for the selection screen ... based on their
 * character personality"): a short routine struck from its own stance and back into it, and what is in the air round it. Hands and feet use the
 * units of `SelectStance`. Every routine ends in the stance it began in, and every effect comes round to where it started, so the loop has no seam.
 */
export type HandPair = readonly [near: HandShape, far: HandShape];
type Hand = { readonly x: number; readonly y: number; readonly elbowOut?: boolean };

/** The body at one moment of the routine (`at`, 0..1 of the loop). Whatever a beat leaves out is as in the stance. */
export interface StanceBeat {
  readonly at: number;
  readonly pelvis?: number;
  readonly leadFoot?: number;
  readonly rearFoot?: number;
  /** A foot off the floor, fraction of the leg. */
  readonly leadLift?: number;
  readonly rearLift?: number;
  readonly lean?: number;
  readonly head?: number;
  readonly front?: Hand;
  readonly back?: Hand;
  readonly front2?: Hand;
  readonly back2?: Hand;
  /** What its empty hands do round this moment, near then far; left out: as in the stance. */
  readonly hands?: HandPair;
  /** Both feet off the floor, metres. */
  readonly hopM?: number;
}

export type Mote =
  | 'ember'
  | 'mist'
  | 'feather'
  | 'petal'
  | 'leaf'
  | 'card'
  | 'bat'
  | 'shard'
  | 'stone'
  | 'drop'
  | 'bubble'
  | 'heart'
  | 'star'
  | 'spark'
  | 'needle'
  | 'fly'
  | 'gear'
  | 'eyes';

export type StanceFx =
  /** A soft light behind it, beating `beats` times a loop. */
  | { readonly kind: 'glow'; readonly colour: number; readonly strength: number; readonly beats?: number }
  /**
   * Small things in the air: rising past it, circling it, falling, caught in a rising whirl, or appearing and fading where they are. `cycles`:
   * how many times each one goes through its life (or round) in a loop, a whole number.
   */
  | {
      readonly kind: 'motes';
      readonly mote: Mote;
      readonly path: 'rise' | 'orbit' | 'fall' | 'whirl' | 'linger';
      readonly count: number;
      readonly sizeM: number;
      readonly colours: readonly number[];
      readonly cycles?: number;
      readonly alpha?: number;
    }
  /** Lightning crackling over it. */
  | { readonly kind: 'arcs'; readonly colour: number; readonly count: number }
  /** Rings running outward over the floor (`floor`) or from its chest. */
  | {
      readonly kind: 'rings';
      readonly colour: number;
      readonly count: number;
      readonly floor: boolean;
      readonly cycles: number;
    }
  /** A clock face turning behind it. */
  | { readonly kind: 'dial'; readonly colour: number; readonly dark: number }
  /** A drawn circle of power: on the floor under it, or standing behind it. */
  | { readonly kind: 'sigil'; readonly colour: number; readonly points: number; readonly floor: boolean }
  /** A band of water, ink or wind winding round it. */
  | { readonly kind: 'ribbon'; readonly colours: readonly number[]; readonly widthM: number; readonly turns: number };

/** What his pistols do in the routine: whole turns round the trigger finger over a stretch of the loop, and shots fired. */
export interface GunPlay {
  readonly spins: readonly {
    readonly from: number;
    readonly to: number;
    readonly near: number;
    readonly far: number;
  }[];
  readonly shots: readonly { readonly at: number; readonly near?: boolean; readonly far?: boolean }[];
}

/** The guns at one moment of the loop: how far each is turned (radians) and how bright its muzzle burns (0..1). */
export function gunsAt(
  play: GunPlay,
  phase: number,
): { spin: { near: number; far: number }; flash: { near: number; far: number } } {
  const spin = { near: 0, far: 0 };
  const flash = { near: 0, far: 0 };
  for (const s of play.spins) {
    const k = Math.min(1, Math.max(0, (phase - s.from) / (s.to - s.from)));
    const turned = (k < 1 ? k * k * (3 - 2 * k) : 0) * Math.PI * 2;
    spin.near += turned * s.near;
    spin.far += turned * s.far;
  }
  for (const s of play.shots) {
    const k = (phase - s.at) / SHOT_SHARE;
    if (k < 0 || k >= 1) continue;
    if (s.near) flash.near = Math.max(flash.near, 1 - k);
    if (s.far) flash.far = Math.max(flash.far, 1 - k);
  }
  return { spin, flash };
}
/** How much of the loop a muzzle flash lasts. */
const SHOT_SHARE = 0.026;

export interface SelectAct {
  readonly guns?: GunPlay;
  readonly beats?: readonly StanceBeat[];
  readonly fx?: readonly StanceFx[];
}

export const SELECT_ACTS: Readonly<Record<string, SelectAct>> = {
  // Two punches and a rising front kick, on the balls of his feet.
  inferno: {
    beats: [
      {
        at: 0.1,
        hands: ['fist', 'fist'],
        pelvis: 0.8,
        front: { x: 0.35, y: 0.12 },
        back: { x: 0.96, y: -0.1 },
        lean: -17,
      },
      { at: 0.19, hands: ['fist', 'fist'], front: { x: 0.97, y: -0.12 }, back: { x: 0.3, y: 0.15 }, lean: -14 },
      { at: 0.32, pelvis: 0.8 },
      {
        at: 0.42,
        pelvis: 0.9,
        rearFoot: 0.16,
        rearLift: 0.42,
        lean: 3,
        front: { x: 0.5, y: -0.1 },
        back: { x: 0.3, y: 0.1 },
      },
      {
        at: 0.5,
        pelvis: 0.9,
        rearFoot: 0.74,
        rearLift: 0.78,
        lean: 13,
        front: { x: 0.35, y: 0.3 },
        back: { x: 0.4, y: -0.1 },
      },
      {
        at: 0.56,
        pelvis: 0.9,
        rearFoot: 0.74,
        rearLift: 0.78,
        lean: 13,
        front: { x: 0.35, y: 0.3 },
        back: { x: 0.4, y: -0.1 },
      },
      { at: 0.65, pelvis: 0.88, rearFoot: 0.12, rearLift: 0.35, lean: 0 },
      { at: 0.76, pelvis: 0.8, lean: -15 },
    ],
    fx: [
      { kind: 'glow', colour: 0xff6a1a, strength: 0.5, beats: 3 },
      {
        kind: 'motes',
        mote: 'ember',
        path: 'rise',
        count: 26,
        sizeM: 0.022,
        colours: [0xffd36b, 0xff8a2a, 0xff4a12],
        cycles: 2,
      },
    ],
  },
  // One hand on his hip, he raises the other arm and flexes it, twice (owner, 26/12/2026: his earlier routine back).
  rampage: {
    beats: [
      { at: 0.16, front: { x: 0.34, y: 0.3 }, head: 4, lean: 0 },
      { at: 0.32, hands: ['fist', 'loose'], front: { x: 0.46, y: -0.34 }, head: -6, lean: 5, pelvis: 0.92 },
      { at: 0.42, hands: ['fist', 'loose'], front: { x: 0.34, y: -0.38 }, head: -10, lean: 7, pelvis: 0.93 },
      { at: 0.52, hands: ['fist', 'loose'], front: { x: 0.46, y: -0.34 }, head: -8, lean: 6, pelvis: 0.92 },
      { at: 0.62, hands: ['fist', 'loose'], front: { x: 0.34, y: -0.38 }, head: -10, lean: 7, pelvis: 0.93 },
      { at: 0.8, front: { x: 0.34, y: 0.34 }, head: 0, lean: 2 },
    ],
    fx: [
      { kind: 'glow', colour: 0xc9502a, strength: 0.28, beats: 2 },
      { kind: 'motes', mote: 'mist', path: 'rise', count: 8, sizeM: 0.17, colours: [0xb8a48c, 0x8d7a66], alpha: 0.16 },
      { kind: 'motes', mote: 'stone', path: 'rise', count: 7, sizeM: 0.026, colours: [0x8d7a66, 0x6b5b4b] },
    ],
  },
  // The dead stand still: slumped and motionless, then his head jerks up at something only he can smell and one arm, then both, reach out for it, the
  // fingers grasping at nothing before they sink again.
  gutrot: {
    beats: [
      { at: 0.2 },
      { at: 0.24, head: 12, lean: -8 },
      { at: 0.27, head: 26, lean: -12 },
      { at: 0.32, head: 4, lean: -10 },
      { at: 0.46, head: -4, lean: -14, front: { x: 0.94, y: -0.02 } },
      { at: 0.54, head: 2, lean: -16, front: { x: 0.99, y: -0.08 }, back: { x: 0.3, y: 0.82 } },
      { at: 0.64, head: -6, lean: -18, pelvis: 0.88, front: { x: 0.93, y: 0.05 }, back: { x: 0.9, y: 0.02 } },
      { at: 0.7, head: 3, lean: -19, pelvis: 0.88, front: { x: 0.99, y: -0.06 }, back: { x: 0.8, y: 0.14 } },
      { at: 0.76, head: -3, lean: -19, pelvis: 0.88, front: { x: 0.9, y: 0.06 }, back: { x: 0.92, y: -0.04 } },
      { at: 0.88, head: 18, lean: -13, front: { x: 0.55, y: 0.72 }, back: { x: 0.44, y: 0.8 } },
    ],
    fx: [
      { kind: 'glow', colour: 0x7a9a2a, strength: 0.3, beats: 1 },
      { kind: 'motes', mote: 'mist', path: 'rise', count: 8, sizeM: 0.2, colours: [0x54622c, 0x39431f], alpha: 0.22 },
      { kind: 'motes', mote: 'fly', path: 'orbit', count: 8, sizeM: 0.017, colours: [0x15180c], cycles: 3 },
    ],
  },
  // Draws the ground up with both palms, holds it, and lets it down.
  quarrion: {
    beats: [
      {
        at: 0.2,
        hands: ['cup', 'cup'],
        front: { x: 0.5, y: 0.72 },
        back: { x: 0.4, y: 0.74 },
        pelvis: 0.7,
        lean: -9,
        head: 6,
      },
      {
        at: 0.46,
        hands: ['cup', 'cup'],
        front: { x: 0.72, y: -0.36 },
        back: { x: 0.52, y: -0.3 },
        pelvis: 0.8,
        lean: 2,
        head: -6,
      },
      {
        at: 0.62,
        hands: ['cup', 'cup'],
        front: { x: 0.72, y: -0.4 },
        back: { x: 0.52, y: -0.34 },
        pelvis: 0.8,
        lean: 3,
        head: -7,
      },
      { at: 0.76, front: { x: 0.3, y: 0.3 }, back: { x: 0.1, y: 0.45 }, pelvis: 0.74 },
    ],
    fx: [
      { kind: 'glow', colour: 0xc08a4a, strength: 0.26, beats: 1 },
      { kind: 'motes', mote: 'stone', path: 'orbit', count: 8, sizeM: 0.062, colours: [0x8a7a66, 0x6e6152, 0xa08f78] },
      { kind: 'motes', mote: 'mist', path: 'rise', count: 7, sizeM: 0.15, colours: [0xb39a78], alpha: 0.14 },
    ],
  },
  // A cheer: pompoms up in a V, down to the hips, one up with a kick of the heel, and a jump.
  crazella: {
    beats: [
      { at: 0.13, front: { x: 0.5, y: -0.8 }, back: { x: -0.42, y: -0.8, elbowOut: true }, lean: 1, head: -4 },
      { at: 0.21, front: { x: 0.5, y: -0.86 }, back: { x: -0.42, y: -0.85, elbowOut: true }, lean: 1, head: -4 },
      { at: 0.32, front: { x: 0.24, y: 0.62 }, back: { x: -0.1, y: 0.8, elbowOut: true }, pelvis: 0.86 },
      {
        at: 0.44,
        front: { x: 0.22, y: -0.94 },
        back: { x: -0.1, y: 0.8, elbowOut: true },
        rearFoot: -0.42,
        rearLift: 0.34,
        pelvis: 0.92,
        head: -5,
      },
      {
        at: 0.54,
        front: { x: 0.22, y: -0.94 },
        back: { x: -0.1, y: 0.8, elbowOut: true },
        rearFoot: -0.42,
        rearLift: 0.34,
        pelvis: 0.92,
        head: -5,
      },
      { at: 0.64, front: { x: 0.24, y: 0.62 }, back: { x: -0.1, y: 0.8, elbowOut: true }, pelvis: 0.78, lean: -8 },
      {
        at: 0.75,
        front: { x: 0.56, y: -0.78 },
        back: { x: -0.44, y: -0.8, elbowOut: true },
        hopM: 0.17,
        pelvis: 0.92,
        lean: 0,
        head: -4,
      },
      { at: 0.85, front: { x: 0.5, y: -0.4 }, back: { x: -0.5, y: -0.36, elbowOut: true }, pelvis: 0.8 },
    ],
    fx: [
      { kind: 'glow', colour: 0xff5fa2, strength: 0.32, beats: 4 },
      { kind: 'motes', mote: 'heart', path: 'rise', count: 9, sizeM: 0.042, colours: [0xff4f8b, 0xff8fb8, 0x5fd0ff] },
      { kind: 'motes', mote: 'star', path: 'linger', count: 9, sizeM: 0.036, colours: [0xffffff, 0xffc4dc], cycles: 2 },
    ],
  },
  // Cloud hands: one palm rises as the other sinks, the weight rolling with them.
  aquaris: {
    beats: [
      { at: 0.25, front: { x: 0.3, y: 0.62 }, back: { x: 0.6, y: 0.02 }, pelvis: 0.77, lean: -3 },
      { at: 0.5, front: { x: 0.62, y: 0.4 }, back: { x: 0.34, y: 0.36 }, pelvis: 0.84, lean: 1 },
      { at: 0.75, front: { x: 0.86, y: -0.16 }, back: { x: -0.1, y: 0.62 }, pelvis: 0.76, lean: -4 },
    ],
    fx: [
      { kind: 'glow', colour: 0x39b6e8, strength: 0.3, beats: 1 },
      { kind: 'ribbon', colours: [0x1f7fc4, 0x58c8f2, 0xd8f6ff], widthM: 0.085, turns: 1.6 },
      { kind: 'motes', mote: 'drop', path: 'whirl', count: 12, sizeM: 0.024, colours: [0xbdeeff, 0x6fd2f5] },
    ],
  },
  // An old man chuckling over his stick, until he straightens and the animals in him look up too.
  mimic: {
    beats: [
      { at: 0.1, lean: -9, head: -11, pelvis: 0.81 },
      { at: 0.17, lean: -7, head: -8, pelvis: 0.82 },
      { at: 0.24, lean: -9, head: -11, pelvis: 0.81 },
      { at: 0.32, lean: -7, head: -8, pelvis: 0.82 },
      { at: 0.52, back: { x: -0.1, y: 0.62 }, lean: -2, head: -24, pelvis: 0.87 },
      { at: 0.78, back: { x: -0.12, y: 0.62 }, lean: -1, head: -25, pelvis: 0.88 },
    ],
    fx: [
      { kind: 'glow', colour: 0x7a4bb8, strength: 0.38, beats: 1 },
      { kind: 'motes', mote: 'mist', path: 'rise', count: 9, sizeM: 0.2, colours: [0x3a2456, 0x5a3a86], alpha: 0.24 },
      {
        kind: 'motes',
        mote: 'eyes',
        path: 'linger',
        count: 5,
        sizeM: 0.075,
        colours: [0xf2c14a, 0x9be06a, 0xf07a3c, 0xc79bff, 0xffe9a0],
      },
    ],
  },
  // Lifts the light over his head and opens both arms to the stars.
  sorcerer: {
    beats: [
      { at: 0.22, front: { x: 0.52, y: -0.12 }, back: { x: 0.42, y: 0.0 }, head: 3 },
      {
        at: 0.42,
        hands: ['cup', 'cup'],
        front: { x: 0.6, y: -0.62 },
        back: { x: 0.34, y: -0.46 },
        head: -12,
        lean: 4,
        pelvis: 0.96,
      },
      {
        at: 0.62,
        hands: ['cup', 'cup'],
        front: { x: 0.64, y: -0.66 },
        back: { x: 0.36, y: -0.5 },
        head: -13,
        lean: 5,
        pelvis: 0.96,
      },
      { at: 0.8, front: { x: 0.8, y: 0.0 }, back: { x: 0.1, y: 0.56 }, head: 2 },
    ],
    fx: [
      { kind: 'glow', colour: 0x4f6cff, strength: 0.42, beats: 2 },
      { kind: 'sigil', colour: 0x8fb4ff, points: 6, floor: false },
      { kind: 'motes', mote: 'star', path: 'orbit', count: 9, sizeM: 0.034, colours: [0xffffff, 0x9fd0ff, 0xc9a4ff] },
    ],
  },
  // Settles his weight and rolls his shoulders, winds up on the back foot, steps in and throws a chain nobody else can see, digs in against the pull of it,
  // hauls it back hand over hand with his whole body, and closes a fist on what it brought him before he lets his breath go (owner, 26/12/2026: confident,
  // smooth and fully alive, never a still figure with one moving part).
  wraithwitch: {
    beats: [
      { at: 0.07, front: { x: 0.68, y: 0.1 }, back: { x: -0.2, y: 0.74 }, lean: 2, pelvis: 0.8, head: 3 },
      {
        at: 0.17,
        hands: ['claw', 'grip'],
        front: { x: 0.52, y: 0.22 },
        back: { x: -0.4, y: 0.62 },
        lean: 10,
        pelvis: 0.8,
        head: -2,
        leadFoot: 0.3,
      },
      {
        at: 0.23,
        hands: ['claw', 'grip'],
        front: { x: 0.42, y: 0.36 },
        back: { x: -0.38, y: 0.52 },
        lean: 12,
        pelvis: 0.83,
        head: -3,
        leadFoot: 0.34,
        leadLift: 0.09,
      },
      {
        at: 0.31,
        hands: ['fist', 'open'],
        front: { x: 0.12, y: 0.6 },
        back: { x: 0.94, y: 0.02 },
        lean: -13,
        pelvis: 0.76,
        head: 7,
        leadFoot: 0.5,
      },
      {
        at: 0.37,
        hands: ['open', 'open'],
        front: { x: 0.4, y: 0.44 },
        back: { x: 0.95, y: 0.05 },
        lean: -14,
        pelvis: 0.75,
        head: 7,
        leadFoot: 0.5,
      },
      {
        at: 0.45,
        hands: ['grip', 'grip'],
        front: { x: 0.9, y: 0.14 },
        back: { x: 0.52, y: 0.32 },
        lean: 0,
        pelvis: 0.75,
        head: 5,
        leadFoot: 0.5,
      },
      {
        at: 0.52,
        hands: ['grip', 'grip'],
        front: { x: 0.34, y: 0.46 },
        back: { x: 0.88, y: 0.16 },
        lean: 11,
        pelvis: 0.77,
        head: 1,
        leadFoot: 0.48,
      },
      {
        at: 0.6,
        hands: ['grip', 'grip'],
        front: { x: 0.86, y: 0.16 },
        back: { x: 0.22, y: 0.54 },
        lean: 9,
        pelvis: 0.76,
        head: 1,
        leadFoot: 0.46,
      },
      {
        at: 0.67,
        hands: ['grip', 'fist'],
        front: { x: 0.3, y: 0.4 },
        back: { x: -0.06, y: 0.66 },
        lean: 13,
        pelvis: 0.81,
        head: -2,
        leadFoot: 0.4,
        leadLift: 0.05,
      },
      {
        at: 0.76,
        hands: ['fist', 'fist'],
        front: { x: 0.56, y: -0.1 },
        back: { x: -0.1, y: 0.72 },
        lean: 3,
        pelvis: 0.84,
        head: 0,
      },
      {
        at: 0.84,
        hands: ['fist', 'fist'],
        front: { x: 0.58, y: -0.14 },
        back: { x: -0.12, y: 0.74 },
        lean: 1,
        pelvis: 0.83,
        head: 2,
      },
      { at: 0.93, front: { x: 0.7, y: -0.04 }, back: { x: -0.14, y: 0.78 }, lean: 6, pelvis: 0.81, head: 8 },
    ],
    fx: [
      { kind: 'glow', colour: 0xffb43a, strength: 0.34, beats: 2 },
      { kind: 'sigil', colour: 0xffc14a, points: 6, floor: true },
      { kind: 'motes', mote: 'ember', path: 'whirl', count: 12, sizeM: 0.03, colours: [0xffd98a, 0xe09a2a, 0xfff0c0] },
    ],
  },
  // One slow round of his form: palms gathered at the belly, a claw pushed out, the other claw answering it, and the breath let down again.
  spiritualmonk: {
    beats: [
      { at: 0.14, front: { x: 0.42, y: 0.46 }, back: { x: 0.38, y: 0.5 }, lean: 0, pelvis: 0.84 },
      { at: 0.26, front: { x: 0.36, y: 0.4 }, back: { x: 0.42, y: 0.5 }, lean: 2, pelvis: 0.85, head: 0 },
      {
        at: 0.38,
        hands: ['claw', 'claw'],
        front: { x: 0.96, y: 0.08 },
        back: { x: 0.24, y: 0.46 },
        lean: -8,
        pelvis: 0.73,
      },
      {
        at: 0.48,
        hands: ['claw', 'claw'],
        front: { x: 0.95, y: 0.1 },
        back: { x: 0.24, y: 0.46 },
        lean: -8,
        pelvis: 0.73,
      },
      {
        at: 0.6,
        hands: ['claw', 'claw'],
        front: { x: 0.4, y: 0.44 },
        back: { x: 0.92, y: 0.04 },
        lean: -7,
        pelvis: 0.74,
      },
      {
        at: 0.7,
        hands: ['claw', 'claw'],
        front: { x: 0.4, y: 0.44 },
        back: { x: 0.91, y: 0.06 },
        lean: -7,
        pelvis: 0.74,
      },
      { at: 0.86, front: { x: 0.5, y: 0.4 }, back: { x: 0.44, y: 0.46 }, lean: 0, pelvis: 0.82 },
    ],
    fx: [
      { kind: 'glow', colour: 0x18a86c, strength: 0.32, beats: 1 },
      { kind: 'sigil', colour: 0x5ff0b0, points: 8, floor: true },
      { kind: 'motes', mote: 'spark', path: 'rise', count: 12, sizeM: 0.03, colours: [0x5ff0b0, 0xd6ffe8, 0x18a86c] },
    ],
  },
  // Two fingers find the point: a slow draw, a snap forward, and the needles turn round him.
  puncture: {
    beats: [
      { at: 0.2, front: { x: 0.45, y: 0.34 }, back: { x: 0.6, y: 0.2 }, lean: -6, pelvis: 0.68 },
      { at: 0.32, front: { x: 0.4, y: 0.3 }, back: { x: 0.62, y: 0.18 }, lean: -4, pelvis: 0.69 },
      { at: 0.38, front: { x: 0.98, y: 0.28 }, back: { x: 0.2, y: 0.46 }, lean: -19, pelvis: 0.6 },
      { at: 0.54, front: { x: 0.98, y: 0.28 }, back: { x: 0.2, y: 0.46 }, lean: -19, pelvis: 0.6 },
      { at: 0.72, front: { x: 0.7, y: 0.1 }, back: { x: 0.5, y: 0.3 }, lean: -9 },
    ],
    fx: [
      { kind: 'glow', colour: 0x2fb8a4, strength: 0.28, beats: 1 },
      { kind: 'motes', mote: 'needle', path: 'orbit', count: 10, sizeM: 0.11, colours: [0xe9f4f6, 0xb8d4da] },
      { kind: 'rings', colour: 0x6fe6d2, count: 2, floor: true, cycles: 1 },
    ],
  },
  // On one knee over the trail: touches the earth, tastes the air, lifts the axe.
  kahrok: {
    beats: [
      { at: 0.18, lean: -28, head: 20, back: { x: 0.36, y: 0.96 } },
      { at: 0.3, lean: -26, head: 16, back: { x: 0.34, y: 0.95 } },
      { at: 0.46, lean: -10, head: -4, front: { x: 0.92, y: 0.2 } },
      { at: 0.58, lean: -9, head: -9, front: { x: 0.9, y: 0.1 } },
      { at: 0.7, lean: -12, head: 2, front: { x: 0.94, y: 0.24 } },
    ],
    fx: [
      { kind: 'glow', colour: 0xe08a3a, strength: 0.28, beats: 1 },
      { kind: 'motes', mote: 'leaf', path: 'whirl', count: 11, sizeM: 0.046, colours: [0xb86a2a, 0xd99a3c, 0x7d5a2a] },
      { kind: 'motes', mote: 'mist', path: 'rise', count: 6, sizeM: 0.16, colours: [0xb89468], alpha: 0.13 },
    ],
  },
  // Thumps his chest twice, then holds an arm out and beckons: hit me.
  goliath: {
    // Both fists up over his head, held, then hammered down to the floor as he drops into a crouch; he rises rolling his shoulders.
    beats: [
      { at: 0.18, pelvis: 0.95, lean: 8, head: -10, front: { x: 0.42, y: -0.84 }, back: { x: 0.26, y: -0.86 } },
      { at: 0.3, pelvis: 0.97, lean: 13, head: -14, front: { x: 0.3, y: -0.9 }, back: { x: 0.16, y: -0.9 } },
      {
        at: 0.39,
        pelvis: 0.58,
        leadFoot: 0.5,
        rearFoot: -0.5,
        lean: -32,
        head: 12,
        front: { x: 0.72, y: 0.7 },
        back: { x: 0.6, y: 0.76 },
      },
      {
        at: 0.62,
        pelvis: 0.6,
        leadFoot: 0.5,
        rearFoot: -0.5,
        lean: -29,
        head: 8,
        front: { x: 0.72, y: 0.68 },
        back: { x: 0.6, y: 0.74 },
      },
      { at: 0.76, pelvis: 0.93, lean: 6, head: -8, front: { x: 0.1, y: 0.7 }, back: { x: -0.3, y: 0.68 } },
      { at: 0.88, pelvis: 0.9, lean: 3, front: { x: 0.34, y: 0.4 }, back: { x: -0.1, y: 0.5 } },
    ],
    fx: [
      { kind: 'glow', colour: 0xe03a2a, strength: 0.34, beats: 2 },
      { kind: 'rings', colour: 0xff7a5a, count: 2, floor: true, cycles: 2 },
      { kind: 'motes', mote: 'stone', path: 'rise', count: 9, sizeM: 0.024, colours: [0xb8a48c, 0x8d7a66] },
    ],
  },
  // Calls the dead up out of the floor and closes his hand on them.
  necro: {
    beats: [
      { at: 0.16, front: { x: 0.72, y: 0.5 }, head: 6, lean: -2 },
      { at: 0.42, hands: ['cup', 'cup'], front: { x: 0.56, y: -0.6 }, back: { x: 0.36, y: 0.46 }, head: -14, lean: 6 },
      { at: 0.6, hands: ['cup', 'cup'], front: { x: 0.54, y: -0.64 }, back: { x: 0.36, y: 0.44 }, head: -15, lean: 7 },
      { at: 0.78, front: { x: 0.8, y: -0.1 }, head: 2, lean: 0 },
    ],
    fx: [
      { kind: 'glow', colour: 0x8a3cff, strength: 0.42, beats: 2 },
      { kind: 'sigil', colour: 0xa868ff, points: 5, floor: true },
      { kind: 'motes', mote: 'mist', path: 'rise', count: 10, sizeM: 0.17, colours: [0x5a2a9a, 0x8a4ad8], alpha: 0.26 },
      { kind: 'motes', mote: 'ember', path: 'rise', count: 12, sizeM: 0.018, colours: [0xd9a8ff, 0x9a5cff] },
    ],
  },
  // Holds the jar to the light, shakes it, and lowers it, satisfied.
  vexoris: {
    beats: [
      { at: 0.16, front: { x: 0.74, y: -0.3 }, back: { x: 0.2, y: 0.4 }, head: -7, lean: 1 },
      { at: 0.23, front: { x: 0.78, y: -0.12 }, back: { x: 0.2, y: 0.4 }, head: -5, lean: 0 },
      { at: 0.3, front: { x: 0.74, y: -0.34 }, back: { x: 0.2, y: 0.4 }, head: -8, lean: 1 },
      { at: 0.37, front: { x: 0.78, y: -0.12 }, back: { x: 0.2, y: 0.4 }, head: -5, lean: 0 },
      { at: 0.56, front: { x: 0.98, y: 0.02 }, back: { x: 0.24, y: 0.1 }, lean: -11, head: 6, pelvis: 0.82 },
      { at: 0.7, front: { x: 0.98, y: 0.02 }, back: { x: 0.24, y: 0.1 }, lean: -11, head: 6, pelvis: 0.82 },
    ],
    fx: [
      { kind: 'glow', colour: 0x6ddc2a, strength: 0.36, beats: 2 },
      { kind: 'motes', mote: 'mist', path: 'rise', count: 9, sizeM: 0.2, colours: [0x4a8a22, 0x7ac23a], alpha: 0.2 },
      { kind: 'motes', mote: 'bubble', path: 'rise', count: 10, sizeM: 0.03, colours: [0xc4f55a, 0x86d82f] },
    ],
  },
  // Lifts off on one beat of the wings, arms thrown open, and settles.
  aerion: {
    beats: [
      { at: 0.16, pelvis: 0.76, front: { x: 0.5, y: 0.5 }, back: { x: 0.2, y: 0.5 }, lean: -14, head: 8 },
      {
        at: 0.34,
        hopM: 0.24,
        pelvis: 0.94,
        leadFoot: 0.12,
        rearFoot: -0.2,
        front: { x: 0.74, y: 0.2 },
        back: { x: -0.56, y: 0.6 },
        lean: 3,
        head: -9,
      },
      {
        at: 0.62,
        hopM: 0.26,
        pelvis: 0.94,
        leadFoot: 0.12,
        rearFoot: -0.2,
        front: { x: 0.76, y: 0.06 },
        back: { x: -0.6, y: 0.54 },
        lean: 4,
        head: -10,
      },
      { at: 0.82, pelvis: 0.78, lean: -11, head: 5 },
    ],
    fx: [
      { kind: 'glow', colour: 0xa8d8ff, strength: 0.32, beats: 1 },
      { kind: 'ribbon', colours: [0x9fc8e8, 0xe6f5ff], widthM: 0.035, turns: 2.2 },
      { kind: 'motes', mote: 'feather', path: 'whirl', count: 10, sizeM: 0.075, colours: [0xffffff, 0xd5e6f4] },
    ],
  },
  // Guard, the sword drawn up beside his head, one step and a full cut, held while the petals come down, and back to guard.
  kenshiro: {
    beats: [
      { at: 0.1 },
      { at: 0.26, front: { x: 0.42, y: -0.12 }, back: { x: 0.3, y: 0.06 }, lean: 4, head: -2, pelvis: 0.88 },
      { at: 0.36, front: { x: 0.38, y: -0.18 }, back: { x: 0.26, y: 0.0 }, lean: 5, head: -2, pelvis: 0.88 },
      {
        at: 0.44,
        front: { x: 0.72, y: 0.56 },
        back: { x: 0.5, y: 0.62 },
        lean: -10,
        head: 5,
        pelvis: 0.78,
        leadFoot: 0.48,
        rearFoot: -0.42,
      },
      {
        at: 0.64,
        front: { x: 0.72, y: 0.58 },
        back: { x: 0.5, y: 0.64 },
        lean: -9,
        head: 4,
        pelvis: 0.78,
        leadFoot: 0.48,
        rearFoot: -0.42,
      },
    ],
    fx: [
      { kind: 'glow', colour: 0xe0566a, strength: 0.24, beats: 1 },
      { kind: 'motes', mote: 'petal', path: 'fall', count: 18, sizeM: 0.038, colours: [0xffc1d2, 0xff9ab6, 0xffe2ea] },
    ],
  },
  // Hangs in the air and raises the room round him on both hands.
  psion: {
    beats: [
      { at: 0.26, front: { x: 0.74, y: -0.1 }, back: { x: 0.46, y: 0.08 }, head: 4, lean: 1, hopM: 0.04 },
      { at: 0.48, front: { x: 0.62, y: -0.36 }, back: { x: 0.5, y: -0.2 }, head: -5, lean: 4, hopM: 0.09 },
      { at: 0.72, front: { x: 0.82, y: 0.12 }, back: { x: 0.4, y: 0.26 }, head: 3, lean: 1, hopM: 0.04 },
    ],
    fx: [
      { kind: 'glow', colour: 0xb04cff, strength: 0.4, beats: 2 },
      { kind: 'motes', mote: 'stone', path: 'orbit', count: 9, sizeM: 0.055, colours: [0x6a5a86, 0x877aa6, 0x4d4166] },
      { kind: 'rings', colour: 0xd08cff, count: 2, floor: false, cycles: 1 },
    ],
  },
  // Test-fires the machine arm, takes the kick, then checks it over.
  geargrind: {
    // The engineer at work: holds the launcher up to his eye and cranks it, levels it and fires (rocked back by the kick), then crouches to set a mine.
    beats: [
      { at: 0.08, front: { x: 0.34, y: -0.5 }, back: { x: 0.62, y: -0.16 }, head: 10, lean: -2 },
      { at: 0.13, front: { x: 0.34, y: -0.5 }, back: { x: 0.34, y: -0.34 }, head: 12, lean: -2 },
      { at: 0.18, front: { x: 0.34, y: -0.5 }, back: { x: 0.64, y: -0.2 }, head: 10, lean: -2 },
      { at: 0.23, front: { x: 0.34, y: -0.5 }, back: { x: 0.34, y: -0.34 }, head: 12, lean: -2 },
      {
        at: 0.34,
        pelvis: 0.82,
        front: { x: 0.97, y: -0.1 },
        back: { x: 0.6, y: 0.02 },
        lean: -10,
        leadFoot: 0.48,
        rearFoot: -0.5,
      },
      {
        at: 0.39,
        pelvis: 0.86,
        front: { x: 0.52, y: -0.56 },
        back: { x: 0.34, y: -0.3 },
        lean: 15,
        head: -8,
        leadFoot: 0.48,
        rearFoot: -0.5,
      },
      {
        at: 0.47,
        pelvis: 0.84,
        front: { x: 0.9, y: -0.08 },
        back: { x: 0.5, y: 0.14 },
        lean: -4,
        leadFoot: 0.48,
        rearFoot: -0.5,
      },
      {
        at: 0.62,
        pelvis: 0.52,
        leadFoot: 0.5,
        rearFoot: -0.56,
        lean: -34,
        head: 14,
        front: { x: 0.55, y: 0.86 },
        back: { x: 0.3, y: 0.6 },
      },
      {
        at: 0.74,
        pelvis: 0.52,
        leadFoot: 0.5,
        rearFoot: -0.56,
        lean: -30,
        head: 16,
        front: { x: 0.78, y: 0.72 },
        back: { x: 0.3, y: 0.6 },
      },
      {
        at: 0.86,
        pelvis: 0.9,
        lean: -3,
        head: -4,
        front: { x: 0.2, y: 0.6 },
        back: { x: 0.14, y: 0.66 },
      },
    ],
    fx: [
      { kind: 'glow', colour: 0xff9a3a, strength: 0.28, beats: 4 },
      { kind: 'motes', mote: 'gear', path: 'orbit', count: 5, sizeM: 0.1, colours: [0x9a8a72, 0x6f6a66, 0xb8864a] },
      { kind: 'motes', mote: 'spark', path: 'rise', count: 14, sizeM: 0.03, colours: [0xffe08a, 0xffa53a], cycles: 3 },
    ],
  },
  // On the beat, four to the loop, one gauntlet driving it home.
  reson: {
    beats: [
      { at: 0.125, pelvis: 0.79, head: 9, lean: -7 },
      { at: 0.25, pelvis: 0.88, head: -4 },
      { at: 0.375, hands: ['fist', 'loose'], pelvis: 0.79, head: 9, lean: -7, front: { x: 0.8, y: 0.2 } },
      { at: 0.5, hands: ['fist', 'loose'], pelvis: 0.89, head: -8, lean: 3, front: { x: 0.44, y: -0.72 } },
      { at: 0.625, hands: ['fist', 'loose'], pelvis: 0.8, head: 8, lean: -6, front: { x: 0.52, y: -0.42 } },
      { at: 0.75, hands: ['fist', 'loose'], pelvis: 0.89, head: -8, lean: 3, front: { x: 0.44, y: -0.74 } },
      { at: 0.875, pelvis: 0.79, head: 9, lean: -7 },
    ],
    fx: [
      { kind: 'glow', colour: 0x22d3c8, strength: 0.38, beats: 4 },
      { kind: 'rings', colour: 0x5ff2e6, count: 4, floor: false, cycles: 1 },
    ],
  },
  // Both guns out across his chest, a shot from each, a drop into a wide low stance for two more, then he rises spinning them on his fingers.
  gunsmith: {
    beats: [
      { at: 0.08, front: { x: 0.42, y: -0.06 }, back: { x: 0.4, y: 0.1 }, lean: 3, head: 6, pelvis: 0.94 },
      { at: 0.16, front: { x: 0.99, y: -0.06 }, back: { x: 0.44, y: 0.16 }, lean: 4, leadFoot: 0.3, rearFoot: -0.28 },
      { at: 0.24, front: { x: 0.97, y: -0.1 }, back: { x: 0.44, y: 0.16 }, lean: 6, leadFoot: 0.3, rearFoot: -0.28 },
      { at: 0.32, front: { x: 0.42, y: 0.0 }, back: { x: 0.98, y: -0.06 }, lean: -3, leadFoot: 0.34, rearFoot: -0.32 },
      {
        at: 0.44,
        pelvis: 0.72,
        leadFoot: 0.56,
        rearFoot: -0.54,
        lean: -9,
        head: 5,
        front: { x: 0.98, y: 0.02 },
        back: { x: 0.95, y: 0.1 },
      },
      {
        at: 0.58,
        pelvis: 0.72,
        leadFoot: 0.56,
        rearFoot: -0.54,
        lean: -8,
        head: 5,
        front: { x: 0.97, y: -0.02 },
        back: { x: 0.95, y: 0.06 },
      },
      { at: 0.7, pelvis: 0.95, lean: 4, head: -4, front: { x: 0.56, y: 0.02 }, back: { x: 0.5, y: 0.2 } },
      { at: 0.84, pelvis: 0.96, lean: 4, head: -5, front: { x: 0.52, y: 0.06 }, back: { x: 0.46, y: 0.24 } },
      { at: 0.92, front: { x: 0.3, y: 0.66 }, back: { x: 0.14, y: 0.76 }, lean: 1 },
    ],
    guns: {
      spins: [{ from: 0.68, to: 0.87, near: 3, far: -3 }],
      shots: [
        { at: 0.19, near: true },
        { at: 0.345, far: true },
        { at: 0.47, near: true },
        { at: 0.515, far: true },
        { at: 0.56, near: true },
      ],
    },
    fx: [
      { kind: 'glow', colour: 0xd89a4a, strength: 0.28, beats: 2 },
      { kind: 'motes', mote: 'mist', path: 'rise', count: 8, sizeM: 0.17, colours: [0xc9c2b8, 0x9b948b], alpha: 0.15 },
      { kind: 'motes', mote: 'spark', path: 'linger', count: 9, sizeM: 0.036, colours: [0xffd36b], cycles: 2 },
    ],
  },
  // Silat flow: the blade draws circles while the free hand guards.
  rawa: {
    beats: [
      { at: 0.2, front: { x: 0.36, y: -0.4 }, back: { x: 0.72, y: 0.14 }, pelvis: 0.8, lean: -4 },
      { at: 0.4, front: { x: 0.94, y: 0.1 }, back: { x: 0.1, y: 0.3 }, pelvis: 0.68, lean: -17 },
      { at: 0.6, front: { x: 0.5, y: 0.62 }, back: { x: 0.44, y: -0.3 }, pelvis: 0.7, lean: -12 },
      { at: 0.8, front: { x: 0.3, y: 0.1 }, back: { x: 0.6, y: 0.0 }, pelvis: 0.8, lean: -6 },
    ],
    fx: [
      { kind: 'glow', colour: 0x5aa84a, strength: 0.28, beats: 1 },
      { kind: 'motes', mote: 'leaf', path: 'whirl', count: 9, sizeM: 0.044, colours: [0x5a8a3a, 0x86b04a, 0x3f6a2c] },
      {
        kind: 'motes',
        mote: 'ember',
        path: 'linger',
        count: 12,
        sizeM: 0.017,
        colours: [0xd8ff7a, 0xa8e85a],
        cycles: 2,
      },
    ],
  },
  // Folds the cape across himself, then throws it open and the bats go out.
  vesper: {
    beats: [
      { at: 0.2, front: { x: 0.36, y: 0.22 }, back: { x: 0.5, y: 0.02 }, head: 14, lean: -8 },
      { at: 0.34, front: { x: 0.36, y: 0.22 }, back: { x: 0.5, y: 0.02 }, head: 15, lean: -9 },
      { at: 0.46, front: { x: 0.8, y: -0.42 }, back: { x: -0.6, y: 0.62 }, head: -8, lean: 5, pelvis: 0.95 },
      { at: 0.7, front: { x: 0.8, y: -0.46 }, back: { x: -0.62, y: 0.58 }, head: -9, lean: 6, pelvis: 0.95 },
    ],
    fx: [
      { kind: 'glow', colour: 0xc4122e, strength: 0.4, beats: 2 },
      { kind: 'motes', mote: 'bat', path: 'whirl', count: 9, sizeM: 0.1, colours: [0x160a12, 0x2a0d18] },
      { kind: 'motes', mote: 'mist', path: 'rise', count: 6, sizeM: 0.18, colours: [0x5a0d1c], alpha: 0.24 },
    ],
  },
  // Cannot stand still: bounces on his toes and runs a chain of straight punches down the middle.
  voltar: {
    beats: [
      { at: 0.06, hopM: 0.05, pelvis: 0.87 },
      { at: 0.12, pelvis: 0.8 },
      { at: 0.18, hopM: 0.05, pelvis: 0.87 },
      { at: 0.24, pelvis: 0.8 },
      { at: 0.32, hands: ['fist', 'fist'], front: { x: 0.95, y: -0.06 }, back: { x: 0.32, y: 0.12 }, lean: -13 },
      { at: 0.38, hands: ['fist', 'fist'], front: { x: 0.34, y: 0.1 }, back: { x: 0.94, y: -0.06 }, lean: -13 },
      { at: 0.44, hands: ['fist', 'fist'], front: { x: 0.95, y: -0.06 }, back: { x: 0.32, y: 0.12 }, lean: -14 },
      { at: 0.5, hands: ['fist', 'fist'], front: { x: 0.34, y: 0.1 }, back: { x: 0.94, y: -0.06 }, lean: -14 },
      { at: 0.56, hands: ['fist', 'fist'], front: { x: 0.97, y: -0.06 }, back: { x: 0.32, y: 0.12 }, lean: -15 },
      { at: 0.7, pelvis: 0.8 },
      { at: 0.76, hopM: 0.05, pelvis: 0.87 },
      { at: 0.82, pelvis: 0.8 },
      { at: 0.88, hopM: 0.05, pelvis: 0.87 },
      { at: 0.94, pelvis: 0.8 },
    ],
    fx: [
      { kind: 'glow', colour: 0x3aa0ff, strength: 0.4, beats: 5 },
      { kind: 'arcs', colour: 0xa8e4ff, count: 5 },
      {
        kind: 'motes',
        mote: 'spark',
        path: 'linger',
        count: 12,
        sizeM: 0.034,
        colours: [0xffffff, 0x8fd4ff],
        cycles: 4,
      },
    ],
  },
  // Checks the time, then holds up a palm and stops it.
  chronos: {
    beats: [
      { at: 0.2, front: { x: 0.46, y: 0.02 }, head: 12, lean: -3 },
      { at: 0.4, front: { x: 0.46, y: 0.0 }, head: 13, lean: -3 },
      { at: 0.58, hands: ['palm', 'loose'], front: { x: 0.86, y: -0.1 }, head: -2, lean: 1 },
      { at: 0.76, hands: ['palm', 'loose'], front: { x: 0.88, y: -0.12 }, head: -3, lean: 2 },
    ],
    fx: [
      { kind: 'glow', colour: 0xe8b84a, strength: 0.32, beats: 1 },
      { kind: 'dial', colour: 0xf2d38a, dark: 0x5a4316 },
      { kind: 'motes', mote: 'ember', path: 'orbit', count: 12, sizeM: 0.015, colours: [0xffe9b0, 0xe8b84a] },
    ],
  },
  // Draws himself up, throws a crystal fist to the sky, sweeps both arms wide as the shards turn round him, and folds them on his chest.
  prismor: {
    beats: [
      { at: 0.12, front: { x: 0.3, y: 0.42 }, back: { x: 0.2, y: 0.5 }, lean: -4, head: 5 },
      {
        at: 0.24,
        hands: ['fist', 'loose'],
        front: { x: 0.3, y: -0.88 },
        back: { x: -0.24, y: 0.72 },
        lean: 5,
        head: -14,
      },
      {
        at: 0.38,
        hands: ['fist', 'loose'],
        front: { x: 0.34, y: -0.86 },
        back: { x: -0.26, y: 0.7 },
        lean: 6,
        head: -15,
      },
      { at: 0.52, hands: ['open', 'open'], front: { x: 0.82, y: 0.3 }, back: { x: -0.62, y: 0.5 }, lean: 6, head: -8 },
      {
        at: 0.66,
        hands: ['open', 'open'],
        front: { x: 0.84, y: 0.22 },
        back: { x: -0.64, y: 0.46 },
        lean: 7,
        head: -9,
      },
      { at: 0.82, front: { x: 0.46, y: 0.3 }, back: { x: 0.34, y: 0.24 }, lean: 3, head: -5 },
    ],
    fx: [
      { kind: 'glow', colour: 0x6ad8ff, strength: 0.4, beats: 2 },
      { kind: 'motes', mote: 'shard', path: 'orbit', count: 9, sizeM: 0.085, colours: [0xbdf0ff, 0x7cc8f5, 0xd9b8ff] },
      { kind: 'motes', mote: 'star', path: 'linger', count: 8, sizeM: 0.04, colours: [0xffffff], cycles: 2 },
    ],
  },
  // Paints in the air: down, across, and a flick at the end.
  inkmaster: {
    beats: [
      { at: 0.16, front: { x: 0.72, y: -0.44 }, back: { x: 0.2, y: 0.3 }, pelvis: 0.8, lean: -2 },
      { at: 0.32, front: { x: 0.56, y: 0.46 }, back: { x: 0.24, y: 0.1 }, pelvis: 0.72, lean: -13 },
      { at: 0.46, front: { x: 0.36, y: 0.3 }, back: { x: 0.3, y: -0.1 }, lean: -4 },
      { at: 0.6, front: { x: 0.97, y: -0.14 }, back: { x: 0.12, y: 0.42 }, lean: -14, pelvis: 0.7 },
      { at: 0.76, front: { x: 0.97, y: -0.16 }, back: { x: 0.1, y: 0.42 }, lean: -14, pelvis: 0.7 },
    ],
    fx: [
      { kind: 'glow', colour: 0x8a92a4, strength: 0.3, beats: 1 },
      { kind: 'ribbon', colours: [0x0b0c12, 0x262a38], widthM: 0.075, turns: 1.4 },
      { kind: 'motes', mote: 'drop', path: 'whirl', count: 12, sizeM: 0.024, colours: [0x0b0c12, 0x1c202c] },
    ],
  },
  // Tips his hat, bows, and sends the deck round him with a turn of the wand.
  magix: {
    beats: [
      { at: 0.12, back: { x: 0.42, y: 0.06 }, head: 0, lean: -5 },
      { at: 0.24, back: { x: 0.28, y: -0.46 }, head: 4, lean: -7 },
      { at: 0.36, back: { x: 0.34, y: -0.4 }, front: { x: 0.56, y: 0.42 }, head: 12, lean: -18, pelvis: 0.77 },
      { at: 0.48, back: { x: 0.28, y: -0.46 }, front: { x: 0.68, y: 0.1 }, head: 2, lean: -5 },
      { at: 0.6, back: { x: 0.36, y: 0.2 }, front: { x: 0.76, y: -0.36 }, head: -6, lean: 2, pelvis: 0.84 },
      { at: 0.76, back: { x: 0.12, y: 0.52 }, front: { x: 0.86, y: -0.24 }, head: -6, lean: 2, pelvis: 0.84 },
    ],
    fx: [
      { kind: 'glow', colour: 0xb04ad0, strength: 0.32, beats: 2 },
      { kind: 'motes', mote: 'card', path: 'orbit', count: 9, sizeM: 0.1, colours: [0xf6f2e8, 0xf6f2e8, 0xb3202e] },
      {
        kind: 'motes',
        mote: 'star',
        path: 'linger',
        count: 10,
        sizeM: 0.036,
        colours: [0xffe08a, 0xffffff],
        cycles: 2,
      },
    ],
  },
  // Three fists come together under the raised fourth, and burst apart.
  bohemeth: {
    beats: [
      {
        at: 0.2,
        front: { x: 0.4, y: 0.12 },
        back: { x: -0.36, y: -0.5, elbowOut: true },
        front2: { x: 0.44, y: 0.3 },
        back2: { x: 0.4, y: 0.32 },
        head: 12,
        lean: -12,
        pelvis: 0.76,
      },
      {
        at: 0.32,
        front: { x: 0.38, y: 0.1 },
        back: { x: -0.34, y: -0.48, elbowOut: true },
        front2: { x: 0.42, y: 0.3 },
        back2: { x: 0.38, y: 0.32 },
        head: 13,
        lean: -14,
        pelvis: 0.75,
      },
      {
        at: 0.44,
        front: { x: 0.74, y: -0.56 },
        back: { x: -0.62, y: -0.6, elbowOut: true },
        front2: { x: 0.86, y: 0.12 },
        back2: { x: -0.8, y: 0.14 },
        head: -12,
        lean: 6,
        pelvis: 0.87,
      },
      {
        at: 0.7,
        front: { x: 0.72, y: -0.6 },
        back: { x: -0.6, y: -0.64, elbowOut: true },
        front2: { x: 0.86, y: 0.08 },
        back2: { x: -0.8, y: 0.1 },
        head: -14,
        lean: 7,
        pelvis: 0.87,
      },
    ],
    fx: [
      { kind: 'glow', colour: 0xb8201a, strength: 0.36, beats: 2 },
      { kind: 'rings', colour: 0xe0603a, count: 2, floor: true, cycles: 1 },
      { kind: 'motes', mote: 'stone', path: 'rise', count: 10, sizeM: 0.028, colours: [0x7a5a4a, 0x5a4036] },
    ],
  },
  // Rolls the little portal from hand to eye, unimpressed.
  riftwalker: {
    beats: [
      { at: 0.3, front: { x: 0.72, y: 0.2 }, head: 6, lean: 8 },
      { at: 0.55, front: { x: 0.6, y: 0.06 }, head: 3, lean: 11 },
      { at: 0.78, front: { x: 0.74, y: 0.32 }, head: 12, lean: 9 },
    ],
    fx: [
      { kind: 'glow', colour: 0x7a4bff, strength: 0.3, beats: 1 },
      { kind: 'motes', mote: 'shard', path: 'whirl', count: 9, sizeM: 0.04, colours: [0xb79cff, 0x6ad0ff] },
    ],
  },
  // Listens, answers with a palm, an elbow and a kick thrown out of the crouch, and is folded up again before the smoke has moved.
  zanei: {
    beats: [
      { at: 0.16, pelvis: 0.6, lean: -20, head: 14, front: { x: 0.62, y: 0.42 }, back: { x: 0.2, y: 0.4 } },
      {
        at: 0.24,
        hands: ['fist', 'palm'],
        pelvis: 0.68,
        lean: -19,
        head: 7,
        front: { x: 0.2, y: 0.4 },
        back: { x: 0.94, y: -0.04 },
      },
      {
        at: 0.31,
        hands: ['fist', 'palm'],
        pelvis: 0.68,
        lean: -17,
        head: 7,
        front: { x: 0.2, y: 0.4 },
        back: { x: 0.92, y: 0 },
      },
      {
        at: 0.38,
        hands: ['fist', 'fist'],
        pelvis: 0.66,
        lean: -22,
        head: 12,
        front: { x: 0.52, y: -0.28 },
        back: { x: -0.24, y: 0.76 },
      },
      {
        at: 0.5,
        hands: ['fist', 'fist'],
        pelvis: 0.8,
        lean: 8,
        head: -4,
        leadFoot: 0.92,
        leadLift: 0.66,
        front: { x: -0.36, y: 0.5 },
        back: { x: -0.5, y: 0.62 },
      },
      {
        at: 0.57,
        hands: ['fist', 'fist'],
        pelvis: 0.8,
        lean: 8,
        head: -4,
        leadFoot: 0.9,
        leadLift: 0.64,
        front: { x: -0.36, y: 0.5 },
        back: { x: -0.5, y: 0.62 },
      },
      { at: 0.72, pelvis: 0.56, lean: -26, head: 20, front: { x: 0.5, y: 0.62 }, back: { x: 0.12, y: 0.5 } },
    ],
    fx: [
      { kind: 'glow', colour: 0x4a3872, strength: 0.3, beats: 1 },
      {
        kind: 'motes',
        mote: 'mist',
        path: 'whirl',
        count: 14,
        sizeM: 0.2,
        colours: [0x0b0912, 0x2a2140, 0x4a3872],
        alpha: 0.34,
      },
      { kind: 'motes', mote: 'ember', path: 'rise', count: 7, sizeM: 0.013, colours: [0xb9a4e6] },
    ],
  },
  // Sinks into the smoke, looks up, and one cut answers.
  shroud: {
    beats: [
      { at: 0.22, pelvis: 0.62, lean: -42, head: 4, front: { x: 0.5, y: 0.6 }, back: { x: -0.34, y: 0.6 } },
      { at: 0.4, pelvis: 0.62, lean: -40, head: -4, front: { x: 0.2, y: 0.36 }, back: { x: -0.2, y: 0.5 } },
      { at: 0.47, pelvis: 0.68, lean: -30, head: 2, front: { x: 0.95, y: 0.08 }, back: { x: -0.54, y: 0.62 } },
      { at: 0.62, pelvis: 0.68, lean: -30, head: 2, front: { x: 0.95, y: 0.12 }, back: { x: -0.54, y: 0.62 } },
    ],
    fx: [
      { kind: 'glow', colour: 0xa81020, strength: 0.3, beats: 1 },
      { kind: 'motes', mote: 'mist', path: 'rise', count: 12, sizeM: 0.21, colours: [0x120a10, 0x2a0d16], alpha: 0.36 },
      { kind: 'motes', mote: 'ember', path: 'rise', count: 8, sizeM: 0.015, colours: [0xff3a4a] },
    ],
  },
};
