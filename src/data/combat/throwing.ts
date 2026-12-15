/**
 * Pickup, carry and throw tuning (Phase 7, spec §6.3: REQ-PHY-8..10; controls TD-016:
 * one contextual utility button, desktop G or U). Values are a first pass for owner
 * playtesting, like the other combat numbers (OQ-05).
 */
export const THROWING = {
  /** How far from the fighter's feet an object can be grabbed (to its nearest edge), metres. */
  reachM: 0.85,
  /** Objects behind the fighter (more than this far back) are ignored. */
  behindM: 0.25,
  /** Carried overhead at this height, metres. */
  holdHeightM: 1.75,
  /** Hold the button this long while carrying to put the object down instead of throwing it. */
  dropHoldS: 0.6,
  /** Thrown from this height with this upward speed; gravity pulls it down. */
  launchHeightM: 1.7,
  launchUpMps: 3.2,
  gravityMps2: 18,
  /** Lighter objects fly faster. */
  speedFor(massKg: number): number {
    return Math.min(14, Math.max(7, 14 - massKg * 0.4));
  },
  /** A throw at a target aims to arrive at about chest height (metres), so it comes down on the foe rather than skimming over or past. */
  arriveHeightM: 1.0,
  /** The steepest and flattest lobs, as launch upward speeds (m/s), and the fastest a long lob is flung. */
  maxUpMps: 7,
  minUpMps: 0.6,
  maxSpeedMps: 16,
  /** Floor drag while a thrown object is in the air (the physics body's linear damping). */
  airDamping: 0.15,
  /**
   * The throw's arc (owner, 15/12/2026: a thrown chair must look thrown at someone, not drift like paper). Light things keep their fast flat
   * throw; heavy ones are lobbed, and the launch angle follows the distance so the object comes down on the foe at chest height. Without
   * a target the usual arc is kept (`distM` null).
   */
  arcFor(speedMps: number, distM: number | null): { speedMps: number; upMps: number } {
    if (distM === null) return { speedMps, upMps: THROWING.launchUpMps };
    const g = THROWING.gravityMps2;
    const k = THROWING.airDamping;
    const rise = THROWING.arriveHeightM - THROWING.launchHeightM; // negative: it comes down onto the foe
    // Time to cover the distance at the base speed, with the floor drag.
    const flightS = (v: number) => -Math.log(Math.max(0.05, 1 - (k * distM) / v)) / k;
    const t0 = flightS(speedMps);
    const up = (rise + (g / 2) * t0 * t0) / t0;
    if (up <= THROWING.maxUpMps) return { speedMps, upMps: Math.max(THROWING.minUpMps, up) };
    // Too far for that speed at the steepest lob: throw it as high as allowed and as hard as needed to land there.
    const t = (THROWING.maxUpMps + Math.sqrt(THROWING.maxUpMps ** 2 - 2 * g * rise)) / g;
    const v = (distM * k) / (1 - Math.exp(-k * t));
    return { speedMps: Math.min(THROWING.maxSpeedMps, Math.max(speedMps, v)), upMps: THROWING.maxUpMps };
  },
  // Damage of a thrown object lives in `src/data/objects/throw-damage.ts` (categories, per-item ranges, factors).
  knockbackFor(massKg: number): number {
    return Math.min(6.5, 2.5 + massKg * 0.3);
  },
  /** Heavy objects count as heavy blows (knock down). */
  heavyFromKg: 8,
  /**
   * Lifting takes longer the heavier it is (owner, 12/11/2026): light things come up at once, a
   * chair in about a third of a second, a desk in most of a second, a filing cabinet in over one.
   * The fighter stands still while lifting, and a hit makes them drop it. Seconds.
   */
  liftTimeFor(massKg: number): number {
    return massKg < 2 ? 0 : Math.min(1.5, 0.05 + massKg * 0.02);
  },
  /** While lifting, the object starts from about this height (in the hands, low). */
  liftStartHeightM: 0.45,
  /** Walking while carrying: heavier is slower. */
  carrySpeedFactor(massKg: number): number {
    return Math.min(1, Math.max(0.6, 1 - massKg / 40));
  },
  /** A flying object hits fighters while it is lower than this and faster than `hitMinSpeedMps`. */
  hitMaxHeightM: 1.9,
  hitMinSpeedMps: 2,
  /** Higher than this, a flying object clears desks, tables and chairs (it still hits walls), metres. */
  overFurnitureM: 0.95,
  /** How far the throw reaches for the locked target before it just goes the way you face. */
  aimRangeM: 12,
} as const;
