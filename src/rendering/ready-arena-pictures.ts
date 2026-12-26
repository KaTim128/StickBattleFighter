import { HOUSE_FIGHT } from '../arenas/house-fight';
import type { ArenaLayout } from '../data/arenas/arena-layout';
import { CHAIN_CAGE } from '../data/arenas/chain-cage';
import { COLOSSEUM } from '../data/arenas/colosseum';
import { OFFICE } from '../data/arenas/office';
import { RUINED_CITY } from '../data/arenas/ruined-city';
import { SHAOLIN_GARDEN } from '../data/arenas/shaolin-garden';
import { TOKYO_STREETS } from '../data/arenas/tokyo-streets';
import { TUTORIAL_ZONE } from '../data/arenas/tutorial-zone';
import ready from '../data/presentation/arena-pictures.json';
import { arenaThumbKey } from './arena-thumbnails';

/** The arenas that have a card. */
export const PICTURED_ARENAS: readonly ArenaLayout[] = [
  COLOSSEUM,
  OFFICE,
  TUTORIAL_ZONE,
  HOUSE_FIGHT,
  TOKYO_STREETS,
  RUINED_CITY,
  CHAIN_CAGE,
  SHAOLIN_GARDEN,
];

const FILES = import.meta.glob<string>('../../assets/arena-cards/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
});
const KEYS: Readonly<Record<string, string>> = ready;

/**
 * The card's picture made ahead by `node scripts/roster/bake-arenas.mjs` (owner, 25/12/2026: no waiting and no stutter on the selection screens), or null when
 * the arena was changed since: it is then drawn on the device.
 */
export function readyArenaPicture(arena: ArenaLayout): string | null {
  const key = KEYS[arena.id];
  if (key === undefined || key !== arenaThumbKey(arena)) return null;
  return FILES[`../../assets/arena-cards/${arena.id}.webp`] ?? null;
}
