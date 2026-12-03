import { BUILT_IN_LIBRARY } from '../characters/library';
import { publishedOverrides, withOverrides } from '../characters/overrides';
import type { CharacterLibrary } from '../characters/schema';
import { PUBLISHED_CONFIG } from './published';
import { applySettings } from './settings-registry';

/**
 * The game exactly as the public config sets it, with no local changes: what an online fight uses on the server and on both phones, so no player's game can
 * differ from the server's (TD-194). A fighter whose published changes fail validation keeps its built-in data (the reason is reported).
 */
let cached: CharacterLibrary | null = null;
export function publishedLibrary(): CharacterLibrary {
  if (!cached) {
    const { library, rejected } = withOverrides(BUILT_IN_LIBRARY, publishedOverrides());
    for (const [id, errors] of Object.entries(rejected))
      console.warn(`[public config] changes to "${id}" are invalid and were not used:\n- ${errors.join('\n- ')}`);
    cached = library;
  }
  return cached;
}

/** Make the game use the public settings (the server calls this once at start-up; a browser applies public plus local, see `config-store.ts`). */
export const applyPublishedSettings = (): number => applySettings(PUBLISHED_CONFIG.settings);
