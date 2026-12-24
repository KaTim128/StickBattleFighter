/**
 * Answers to particular threats (owner, 24/12/2026, TD-402). A charged shot (Geargrind's Siege Protocol, or any cast with an aim that follows while
 * it charges): get to him and break it if there is time, otherwise put something solid between, and with no cover dodge as it leaves. Pure rule; the
 * scene says what is on screen (where he is, how long is left, whether this spot is shielded, and the nearest spot that is).
 */
export interface ChargedShot {
  /** Where the one charging stands. */
  readonly x: number;
  readonly y: number;
  /** Seconds until the shot leaves. */
  readonly leftS: number;
  /** This fighter's running speed. */
  readonly speedMps: number;
  /** Something solid already stands between the two. */
  readonly covered: boolean;
  /** The nearest spot it can run to that would be shielded, if there is one. */
  readonly coverSpot: { readonly x: number; readonly y: number } | null;
}

export type ChargePlan =
  | { readonly kind: 'rush' }
  | { readonly kind: 'hold' }
  | { readonly kind: 'hide'; readonly x: number; readonly y: number }
  | { readonly kind: 'sidestep'; readonly dodge: boolean };

/** Time kept in hand for the blow itself to land before the shot leaves. */
const STRIKE_MARGIN_S = 0.3;
/** With no cover, the dodge is thrown this close to the shot. */
const DODGE_AT_S = 0.2;

export function planAgainstCharge(self: { x: number; y: number }, reachM: number, c: ChargedShot): ChargePlan {
  const gapM = Math.max(0, Math.hypot(c.x - self.x, c.y - self.y) - reachM);
  if (gapM / Math.max(0.1, c.speedMps) + STRIKE_MARGIN_S <= c.leftS) return { kind: 'rush' };
  if (c.covered) return { kind: 'hold' };
  const spot = c.coverSpot;
  if (spot && Math.hypot(spot.x - self.x, spot.y - self.y) / Math.max(0.1, c.speedMps) <= c.leftS + 0.15)
    return { kind: 'hide', x: spot.x, y: spot.y };
  return { kind: 'sidestep', dodge: c.leftS <= DODGE_AT_S };
}
