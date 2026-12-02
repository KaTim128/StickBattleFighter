/**
 * Voltar's Static passive, the electric paralysis progression (spec 5.6; owner 30/11/2026, slowed and reshaped 02/12/2026). Electrical damage he really deals
 * fills the Static bar through five stages; each valid hit event makes one check against the current paralysis chance. Physical blows add nothing.
 *
 * Owner, 02/12/2026: the bar had been filling far too fast (stage 5 after 240 electrical damage, about 7 hits). The stages now sit further apart, each gap
 * longer than the one before, so stage 5 needs 950 electrical damage (about 25 to 30 hits, most of a full health bar of it) and is not reached by accident.
 * The paralysis chance follows the bar: it is the stage's own value, rising smoothly toward the next stage's as the bar fills, so more Static always
 * means a better chance. Paralysis interrupts the target's attack midway (see `electricProgress` in the scene); it never stops an ultimate that has begun.
 * All numbers are tuning values.
 */
export const ELECTRIC_STUN = {
  /** Total electrical damage dealt at which each stage begins (stage 1 from the start). */
  stageAt: [0, 120, 320, 600, 950] as const,
  /** Paralysis chance at the start of each stage: 4, 9, 15, 22 and 30 % (stage 5 stays at 30 %). */
  chances: [0.04, 0.09, 0.15, 0.22, 0.3] as const,
  stunS: 0.6,
  /** After a paralysis the same target cannot be paralysed by electricity again for this long (no chaining). */
  chainImmunityS: 2.5,
} as const;

/**
 * The stage (1..5), the paralysis chance and the 0..1 progress to the next stage for the electrical damage dealt so far. The chance is the stage's own value
 * blended toward the next stage's by that progress (the "current stage percentage").
 */
export function electricStage(dealt: number): { stage: number; chance: number; progress: number } {
  const last = ELECTRIC_STUN.chances.length;
  let stage = 1;
  for (let i = 1; i < last; i++) if (dealt >= ELECTRIC_STUN.stageAt[i]!) stage = i + 1;
  if (stage >= last) return { stage: last, chance: ELECTRIC_STUN.chances[last - 1]!, progress: 1 };
  const from = ELECTRIC_STUN.stageAt[stage - 1]!;
  const to = ELECTRIC_STUN.stageAt[stage]!;
  const progress = Math.min(1, Math.max(0, (dealt - from) / (to - from)));
  const a = ELECTRIC_STUN.chances[stage - 1]!;
  const b = ELECTRIC_STUN.chances[stage]!;
  return { stage, chance: a + (b - a) * progress, progress };
}
