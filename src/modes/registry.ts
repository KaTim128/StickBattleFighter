import { MODE_ENABLED } from '../data/modes/mode-flags';

/**
 * The game's modes in one list (plan Phase 7, 09/12/2026): the Game Modes screen is built from it, split into a Competitive row and a Fun row, and the Game Config
 * can switch each mode on or off. Existing modes keep their behaviour; this only says what exists, where it shows and who may see it.
 */
export type ModeCategory = 'competitive' | 'fun';

export interface ModeDef {
  readonly id: string;
  readonly title: string;
  readonly category: ModeCategory;
  /** Shown only to the administrator. */
  readonly adminOnly: boolean;
  /** `?mode=` value of a mode that has its own page (the fighting modes are started from the front end instead). */
  readonly page?: string;
}

export const MODES: readonly ModeDef[] = [
  { id: 'tournament', title: 'Tournament', category: 'competitive', adminOnly: false },
  { id: 'battle', title: '1 vs 1 Battle', category: 'competitive', adminOnly: false },
  { id: '2v2', title: '2 vs 2', category: 'competitive', adminOnly: false },
  { id: '4v4', title: '4 vs 4', category: 'competitive', adminOnly: false },
  { id: 'boss', title: 'Boss Battle', category: 'competitive', adminOnly: false },
  { id: '3v3', title: 'Tag Team', category: 'competitive', adminOnly: false },
  { id: 'hide-seek', title: 'Hide and Seek Nightmare', category: 'fun', adminOnly: true, page: 'hide-seek' },
  { id: 'parkour', title: 'Parkour Challenge', category: 'fun', adminOnly: false, page: 'parkour' },
  { id: 'survival', title: 'Zombie Survival', category: 'fun', adminOnly: false, page: 'survival' },
];

export function modeEnabled(id: string): boolean {
  return (MODE_ENABLED[id] ?? 1) >= 0.5;
}

/** The modes to show, competitive first, then fun; switched-off ones and (for players) admin-only ones left out. */
export function visibleModes(isAdmin: boolean): ModeDef[] {
  return MODES.filter((m) => modeEnabled(m.id) && (isAdmin || !m.adminOnly)).sort(
    (a, b) => Number(a.category === 'fun') - Number(b.category === 'fun'),
  );
}
