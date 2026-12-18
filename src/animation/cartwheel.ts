/**
 * Stacey's Showstopper cartwheel timing (owner 18/12/2026: the heels strike downward, from above to below).
 * The body turns clockwise `CARTWHEEL_TURNS` times; a turn's roll runs 0..1 and the legs are straight up at 0.5.
 * Every heel blow lands as the legs come down past the top, so the strike is a downward axe-kick, never an upward swing.
 */
export const CARTWHEEL_TURNS = 3;
export const CARTWHEEL_TURN_S = 0.26;
/** Where in a turn (0..1) the heels make contact: just past the top, moving down. */
export const CARTWHEEL_CONTACT_ROLL = 0.62;

/** The roll (fraction of a turn, 0..1) of the cartwheel `ageS` seconds in. */
export function cartwheelRoll(ageS: number): number {
  const t = Math.max(0, ageS) / CARTWHEEL_TURN_S;
  return t - Math.floor(t);
}

/** The three contact times, one per turn, at the moment the heels are coming down. */
export const CARTWHEEL_HIT_S: readonly [number, number, number] = [0, 1, 2].map(
  (i) => Math.round((i + CARTWHEEL_CONTACT_ROLL) * CARTWHEEL_TURN_S * 100) / 100,
) as [number, number, number];
