/**
 * Secondary motion (owner, 11/12/2026: Crazella's ponytails and chest): soft parts that follow the body with a spring. All three numbers are
 * admin settings. It is drawing only: nothing in the fight reads it, and every client works it out from the same synced body positions.
 */
export const SECONDARY_MOTION = {
  /** 1 = on, 0 = off (the parts then stay still). */
  enabled: 1,
  /** How hard the spring pulls a part back to rest: higher snaps back sooner and wobbles faster. */
  stiffness: 90,
  /** How quickly the wobble dies away: higher settles sooner. */
  damping: 9,
  /** How strongly the body's own acceleration throws the parts about (1 = as designed; 0 = none). */
  intensity: 1,
};
