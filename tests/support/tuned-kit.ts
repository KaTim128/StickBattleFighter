import type { AbilityKit } from '../../src/abilities/ability-def';
import { kitWithOverrides, publishedOverrides } from '../../src/characters/overrides';

/**
 * A fighter's kit as the game resolves it: the built-in data with the owner's Public Saves (`src/data/config/published.json`) applied.
 * Scene tests that pin a number the owner can retune in the admin read it from here, so a Public Save changes what the test expects
 * instead of breaking it (it never loosens a check: the same rule is asserted against the current value).
 */
export function tunedKit(characterId: string, kit: AbilityKit): AbilityKit {
  return kitWithOverrides(characterId, kit, publishedOverrides());
}
