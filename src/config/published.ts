import published from '../data/config/published.json';
import { cleanConfig, type GameConfig } from './game-config';

/**
 * The PUBLIC config: `src/data/config/published.json`, committed to GitHub and the same for every player. It is written only by a Public Save through the
 * publish service (`publish-service.ts`), never by hand, and it is empty until the first one. Cleaned on load, so a damaged file changes nothing.
 */
export const PUBLISHED_CONFIG: GameConfig = cleanConfig(published);
