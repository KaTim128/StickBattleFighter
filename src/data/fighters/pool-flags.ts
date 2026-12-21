/**
 * Which fighters are in the pool (owner, 21/12/2026): 1 = in, 0 = removed. Plain numbers so the Game Config settings registry changes them (Local Save, review, Public
 * Save, restore) like any other setting, the same way arenas and modes are switched (`arena-flags.ts`). A fighter that is not listed is in. A removed fighter keeps all
 * its data and simply stops being offered on the pickers, drawn at random or entered in tournaments; the Admin Panel still lists it so it can be put back.
 * The registry adds one entry per fighter when it is built.
 */
export const FIGHTER_POOL: Record<string, number> = {};

export const fighterInPool = (id: string): boolean => (FIGHTER_POOL[id] ?? 1) >= 0.5;
