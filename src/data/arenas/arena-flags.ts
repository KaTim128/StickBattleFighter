/**
 * Which arenas players can choose (owner, 18/12/2026): 1 = shown, 0 = hidden. Plain numbers so the Game Config settings registry changes them (Local Save, review,
 * Public Save, restore) like any other setting, the same way game modes are switched on and off (`mode-flags.ts`). A hidden arena keeps all its data and simply stops
 * being offered on the arena pickers, solo and online.
 */
export const ARENA_SHOWN: Record<string, number> = {
  colosseum: 1,
  office: 1,
  'training-yard': 1,
  house: 1,
  'tokyo-streets': 1,
  'ruined-city': 1,
  'chain-cage': 1,
  'shaolin-garden': 1,
};

/** The names the admin panel shows for each arena's switch. */
export const ARENA_LABELS: Readonly<Record<string, string>> = {
  colosseum: 'Colosseum',
  office: 'Office',
  'training-yard': 'Tutorial Zone',
  house: 'The House',
  'tokyo-streets': 'Tokyo Streets',
  'ruined-city': 'Ruined City',
  'chain-cage': 'Chain Cage',
  'shaolin-garden': 'Shaolin Training Garden',
};
