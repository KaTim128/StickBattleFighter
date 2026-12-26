import { TOURNAMENT_RULES } from '../../data/modes/tournament-rules';

/** How many fighters a draw started from the menus can have. */
export const TOURNAMENT_SIZES = [16, 32] as const;

/** The admin's public tournament format: one of the sizes, or this for a choice of both. */
export const BOTH_SIZES = 0;

/**
 * The bracket sizes someone may start (owner, 26/12/2026). While the 32-fighter draw is for administrators only, every player gets 16 and an administrator can
 * try both; once it is public, everyone gets the format the administrator chose. More than one size means the menu shows a choice.
 */
export function tournamentSizes(
  isAdmin: boolean,
  rules: { readonly bracket32Public: number; readonly publicFormat: number } = TOURNAMENT_RULES,
): readonly number[] {
  if (rules.bracket32Public !== 1) return isAdmin ? TOURNAMENT_SIZES : [16];
  if (rules.publicFormat === BOTH_SIZES) return TOURNAMENT_SIZES;
  return rules.publicFormat === 32 ? [32] : [16];
}
