/**
 * Zombie lifetime (owner, 10/12/2026): every zombie of Zombie Survival and every zombie Gutrot raises stays at most this long, each with its own timer that starts when
 * it appears. Attacking, being interrupted or moving never resets or extends it. A plain number so the Game Config settings registry can change it. Necro's skeletons
 * are not zombies and keep their own times.
 */
export const ZOMBIE_RULES: Record<string, number> = {
  lifeS: 20,
};
