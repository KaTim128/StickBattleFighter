import { PUBLISHED_CONFIG } from '../config/published';
import { ARENA_SHOWN } from '../data/arenas/arena-flags';

/** The Game Config setting that shows or hides an arena. */
export const arenaSettingId = (id: string): string => `arenas.${id}.shown`;

/** Is this arena offered to players right now (the admin's Local Save included)? Arenas without a switch are always shown. */
export function arenaShown(id: string): boolean {
  return (ARENA_SHOWN[id] ?? 1) >= 0.5;
}

/**
 * Is this arena shown in the PUBLIC config? Online rooms use this one, on the server and in every player's lobby, so an admin's unpublished Local Save never changes
 * what other players can pick.
 */
export function publishedArenaShown(id: string): boolean {
  const v = PUBLISHED_CONFIG.settings[arenaSettingId(id)];
  return (typeof v === 'number' ? v : (ARENA_SHOWN[id] ?? 1)) >= 0.5;
}

/**
 * The arenas of a list that are shown. If every one of them is hidden, the whole list stays (the config check refuses that, but a player must never be left with no
 * arena at all).
 */
export function shownArenas<T extends { readonly id: string }>(list: readonly T[], shown = arenaShown): readonly T[] {
  const out = list.filter((a) => shown(a.id));
  return out.length > 0 ? out : list;
}
