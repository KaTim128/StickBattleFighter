/**
 * The Chain Cage's crowd (owner, 23/12/2026): where each spectator stands and how they move. Pure and deterministic (no Pixi), so it can be tested;
 * `cage-view.ts` draws it. Everyone has their own timing and habits, and a big blow in the ring sets them off, each a moment apart.
 */

/** How far the hall reaches beyond the fence, metres. */
export const CAGE_MARGIN_M = 2.8;
/** The upper floor: its height, and how far inside the hall's far walls its edge sits. */
export const GALLERY_Z_M = 3.2;
export const GALLERY_EDGE_M = 1.7;
/** The boss's room: the stretch of the upper-right wall it takes (metres along x, from the cage's corner). */
export const BOSS_ROOM = { fromM: 10, toM: 16.6, edgeM: 1.2, topM: 6.7 } as const;

export type Stand = 'back' | 'gallery' | 'near' | 'catwalk';

/** A second, higher walkway along the far walls. */
export const CATWALK = { z: 7.6, depthM: 1.2 } as const;
/** How far past the hall the walls, floor and upper floors carry on, so no screen shape shows an end to them. */
export const REACH_M = 70;

export interface Spot {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly stand: Stand;
  readonly seed: number;
}

/** A fixed scatter in 0..1 from a whole number: the same crowd every time. */
export const scatter = (n: number): number => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

export function crowdSpots(size: number): Spot[] {
  const spots: Spot[] = [];
  let seed = 0;
  const row = (stand: Stand, from: number, to: number, count: number, at: (u: number) => { x: number; y: number }) => {
    for (let i = 0; i < count; i++) {
      seed++;
      const u = from + ((to - from) * i) / (count - 1) + (scatter(seed) - 0.5) * 0.18;
      spots.push({ ...at(u), z: stand === 'gallery' ? GALLERY_Z_M : 0, stand, seed });
    }
  };
  // Two staggered rows on the ground behind each far side.
  row('back', 0.5, size - 0.5, 16, (u) => ({ x: u, y: -2.3 }));
  row('back', 1, size - 1, 15, (u) => ({ x: u, y: -1.05 }));
  row('back', 0.5, size - 0.5, 16, (u) => ({ x: -2.3, y: u }));
  row('back', 1, size - 1, 15, (u) => ({ x: -1.05, y: u }));
  // Upstairs, behind the rail; the boss room takes the end of the upper-right wall.
  row('gallery', 0.4, BOSS_ROOM.fromM - 0.8, 10, (u) => ({ x: u, y: -GALLERY_EDGE_M - 0.45 }));
  row('gallery', 0.4, size - 0.4, 15, (u) => ({ x: -GALLERY_EDGE_M - 0.45, y: u }));
  // The near sides: well back from the fence, so they never stand over the fight.
  row('near', 1, size - 1, 9, (u) => ({ x: u, y: size + 2.5 }));
  row('near', 1, size - 1, 9, (u) => ({ x: size + 2.5, y: u }));
  return spots;
}

/** The crowd that carries on beyond the framed hall, to the sides, up on the catwalk and further back (seeds follow `crowdSpots`). */
export function outerSpots(size: number): Spot[] {
  const spots: Spot[] = [];
  let seed = 1000;
  /** A loose row from `from` to `to`, one about every `gap` metres. */
  const row = (
    stand: Stand,
    from: number,
    to: number,
    gap: number,
    z: number,
    at: (u: number) => { x: number; y: number },
  ) => {
    for (let u = from; u <= to; u += gap) {
      seed++;
      spots.push({ ...at(u + (scatter(seed) - 0.5) * 0.2), z, stand, seed });
    }
  };
  const end = size + 15;
  // The ground rows and the upper floor carry on along both far walls.
  row('back', size + 0.4, end, 1.05, 0, (u) => ({ x: u, y: -2.3 }));
  row('back', size + 0.9, end, 1.15, 0, (u) => ({ x: u, y: -1.05 }));
  row('back', size + 0.4, end, 1.05, 0, (u) => ({ x: -2.3, y: u }));
  row('back', size + 0.9, end, 1.15, 0, (u) => ({ x: -1.05, y: u }));
  row('gallery', BOSS_ROOM.toM + 0.9, end, 1.2, GALLERY_Z_M, (u) => ({ x: u, y: -GALLERY_EDGE_M - 0.45 }));
  row('gallery', size + 0.4, end, 1.2, GALLERY_Z_M, (u) => ({ x: -GALLERY_EDGE_M - 0.45, y: u }));
  const up = -CAGE_MARGIN_M + CATWALK.depthM - 0.45;
  row('catwalk', 0.8, end, 1.7, CATWALK.z, (u) => ({ x: u, y: up }));
  row('catwalk', 1.6, end, 1.7, CATWALK.z, (u) => ({ x: up, y: u }));
  // Behind the near sides, a second row and then loose knots further out.
  row('near', 0, size + 3, 1.5, 0, (u) => ({ x: u, y: size + 4.3 }));
  row('near', 0, size + 3, 1.5, 0, (u) => ({ x: size + 4.3, y: u }));
  row('near', 2, size + 9, 2.6, 0, (u) => ({ x: u, y: size + 6.8 }));
  row('near', 2, size + 6, 2.6, 0, (u) => ({ x: size + 6.8, y: u }));
  return spots;
}

export interface CrowdPose {
  /** Each arm's lift from hanging, radians (π is straight up). */
  armL: number;
  armR: number;
  /** Height off their feet, metres. */
  jump: number;
  /** Side-to-side lean, radians. */
  sway: number;
}

/** Trauma (the camera shake a blow causes) above this is a big moment. */
const BIG_HIT = 0.3;
const HYPE_FADE_PER_S = 0.45;

/** How worked up the crowd is (0..1) after `dtS`, given the shake of what is happening in the ring. */
export const nextHype = (hype: number, shake: number, dtS: number): number =>
  Math.max(Math.max(0, hype - dtS * HYPE_FADE_PER_S), shake > BIG_HIT ? Math.min(1, shake * 1.8) : 0);

/** Writes one spectator's pose into `out` (nothing is allocated). */
export function crowdPose(seed: number, tS: number, hype: number, out: CrowdPose): void {
  const phase = scatter(seed + 7) * Math.PI * 2;
  const pace = 0.75 + scatter(seed + 13) * 0.6;
  const t = tS * pace + phase;
  // Each changes what they are doing every few seconds, on their own clock.
  const turn = Math.floor((tS + scatter(seed + 3) * 9) / (2.5 + scatter(seed + 5) * 3));
  const habit = Math.floor(scatter(seed * 31 + turn) * 6);
  out.sway = Math.sin(t * 1.3) * 0.05;
  out.jump = 0;
  if (habit === 0) {
    // Both arms up, pumping.
    out.armL = 2.6 + Math.sin(t * 7) * 0.3;
    out.armR = 2.6 + Math.sin(t * 7 + 0.9) * 0.3;
  } else if (habit === 1) {
    // One fist punching the air.
    out.armL = 0.35;
    out.armR = 2.2 + Math.max(0, Math.sin(t * 8)) * 0.8;
  } else if (habit === 2) {
    // Jumping up and down.
    out.jump = Math.abs(Math.sin(t * 4.5)) * 0.24;
    out.armL = out.armR = 1.9 + out.jump * 3;
  } else if (habit === 3) {
    // A wide wave over the head.
    out.armL = 0.25;
    out.armR = 2.7 + Math.sin(t * 5) * 0.45;
    out.sway = Math.sin(t * 5) * 0.07;
  } else if (habit === 4) {
    // Clapping.
    out.armL = out.armR = 1.15 + Math.abs(Math.sin(t * 9)) * 0.45;
  } else {
    // Just watching.
    out.armL = 0.2 + Math.sin(t) * 0.05;
    out.armR = 0.2 - Math.sin(t) * 0.05;
  }
  // A big blow: up come the arms and off the floor they go, some more than others and not in step.
  const caught = Math.max(0, Math.min(1, hype * (1.5 + scatter(seed + 17)) - scatter(seed + 23) * 0.5));
  if (caught > 0) {
    out.armL += (2.85 - out.armL) * caught;
    out.armR += (2.85 - out.armR) * caught;
    out.jump = Math.max(out.jump, Math.abs(Math.sin(t * 6)) * 0.34 * caught);
  }
}
