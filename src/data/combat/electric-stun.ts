/**
 * Voltar's electric stun progression (spec 5.6, owner 30/11/2026). Every `damagePerStage` of qualifying ELECTRICAL damage dealt raises
 * the stage (cap 5); each valid hit event then makes one check against the stage's chance to stun the target. Physical blows add nothing.
 * Thresholds and durations are tuning values.
 */
export const ELECTRIC_STUN = {
  /** Stun / paralysis chance per stage: 5, 10, 15, 20, 25 %. */
  chances: [0.05, 0.1, 0.15, 0.2, 0.25] as const,
  /** Electrical damage dealt for each stage after the first (stage 5 from 4 x this). */
  damagePerStage: 60,
  stunS: 0.6,
  /** After a stun the same target cannot be stunned by electricity again for this long (no chaining). */
  chainImmunityS: 2.5,
} as const;

/** The stage (1..5), its chance and the 0..1 progress to the next stage for the electrical damage dealt so far. */
export function electricStage(dealt: number): { stage: number; chance: number; progress: number } {
  const steps = Math.max(0, Math.floor(dealt / ELECTRIC_STUN.damagePerStage));
  const stage = Math.min(ELECTRIC_STUN.chances.length, 1 + steps);
  const progress = stage >= ELECTRIC_STUN.chances.length ? 1 : (dealt % ELECTRIC_STUN.damagePerStage) / ELECTRIC_STUN.damagePerStage;
  return { stage, chance: ELECTRIC_STUN.chances[stage - 1]!, progress };
}
