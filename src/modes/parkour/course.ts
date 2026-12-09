/**
 * Parkour course data (plan Phase 8, 09/12/2026). Metres; x to the right, y down the screen. A surface is a rectangle you can stand on at a given height; the
 * world below is a pit. Moving surfaces slide back and forth. Checkpoints must be reached in order; touching the finish after the last one ends the run.
 */
export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface Surface extends Rect {
  /** Height of the standing surface, metres. */
  readonly height: number;
  /** A moving surface slides `ax`, `ay` metres either side of its start over `periodS` seconds. */
  readonly move?: { readonly ax: number; readonly ay: number; readonly periodS: number };
}

export interface Course {
  readonly id: string;
  readonly name: string;
  readonly start: { readonly x: number; readonly y: number };
  readonly surfaces: readonly Surface[];
  readonly checkpoints: readonly Rect[];
  readonly finish: Rect;
}

export const FIRST_STEPS: Course = {
  id: 'first-steps',
  name: 'First Steps',
  start: { x: 2, y: 0 },
  surfaces: [
    { x: -1, y: -3, w: 6, h: 6, height: 0 }, // start pad
    { x: 6.5, y: -1.2, w: 2.4, h: 2.4, height: 0 }, // first stone, a short gap
    { x: 11, y: -1.2, w: 2.4, h: 2.4, height: 0.4 }, // a step up
    { x: 15.4, y: -1.2, w: 2.4, h: 2.4, height: 0.8 }, // and another
    { x: 19, y: -3, w: 6, h: 6, height: 0.8 }, // checkpoint 1 pad
    { x: 27, y: -1.4, w: 2.4, h: 2.8, height: 0.8, move: { ax: 0, ay: 2.5, periodS: 4 } }, // a platform sliding across
    { x: 31, y: -3, w: 6, h: 6, height: 0.8 }, // checkpoint 2 pad
    { x: 38.6, y: -0.8, w: 6, h: 1.6, height: 0.8 }, // a narrow bridge
    { x: 46.5, y: -1.2, w: 2.4, h: 2.4, height: 1.2 },
    { x: 50.5, y: -3, w: 7, h: 6, height: 1.2 }, // the finish pad
  ],
  checkpoints: [
    { x: 20, y: -2, w: 4, h: 4 },
    { x: 32, y: -2, w: 4, h: 4 },
  ],
  finish: { x: 53, y: -2, w: 3.5, h: 4 },
};

export const COURSES: readonly Course[] = [FIRST_STEPS];
