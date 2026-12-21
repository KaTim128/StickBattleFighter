import { fighterInPool } from '../data/fighters/pool-flags';
import type { CharacterDefinition, CharacterLibrary } from './schema';

/**
 * Which characters appear where (owner, master plan 16/11/2026: "the Admin Panel displays all
 * available fighters, including every skeleton variant and special fighter").
 * - Players see the **playable fighters** (the main combat roster).
 * - The Admin Panel sees **every character built from the base template**: the playable fighters
 *   plus summons (skeleton variants) and special characters (the training dummy). Only the bare
 *   base template itself is left out, since it is the shared starting point, not a fighter.
 */
/**
 * Fighters taken out of the game (owner, 26/11/2026: Kamaw): they cannot be picked, drawn at random or shown in the Admin Panel. Their data
 * stays in the library untouched (their kits are not deleted), so nothing else that shares it breaks and they can return later.
 */
export const RETIRED_FIGHTERS: ReadonlySet<string> = new Set(['sickle-wielder']);

/** Every playable fighter, including any the admin has taken out of the pool (the Admin Panel needs them to switch them back on). */
export function allPlayableFighters(lib: CharacterLibrary): CharacterDefinition[] {
  return Object.values(lib.characters).filter(
    (c) =>
      c.template !== undefined &&
      c.capabilities.isPlayable &&
      c.characterType === 'fighter' &&
      !RETIRED_FIGHTERS.has(c.id) &&
      // Builder fighters are single-player extras (TD-238): never in the fixed rosters, tournaments or random draws.
      !c.id.startsWith('custom-'),
  );
}

/** The fighters players can pick, draw at random or meet in a tournament: the playable ones the admin has not removed from the pool. */
export function playableFighters(lib: CharacterLibrary): CharacterDefinition[] {
  return allPlayableFighters(lib).filter((c) => fighterInPool(c.id));
}

export function adminCharacters(lib: CharacterLibrary): CharacterDefinition[] {
  const main = allPlayableFighters(lib);
  const others = Object.values(lib.characters).filter(
    (c) => c.template !== undefined && !main.includes(c) && !RETIRED_FIGHTERS.has(c.id) && !c.id.startsWith('custom-'),
  );
  return [...main, ...others];
}
