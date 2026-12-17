/**
 * Which game modes are switched on (plan Phase 7, 09/12/2026): 1 = on, 0 = off. Plain numbers so the Game Config settings registry can change them (Local Save,
 * review, Public Save, restore) like any other setting. A switched-off mode keeps all its data and simply stops showing on the Game Modes screen.
 */
export const MODE_ENABLED: Record<string, number> = {
  tournament: 1,
  battle: 1,
  '2v2': 1,
  '4v4': 1,
  boss: 1,
  '3v3': 1,
  'hide-seek': 1,
  parkour: 1,
  survival: 1,
};
