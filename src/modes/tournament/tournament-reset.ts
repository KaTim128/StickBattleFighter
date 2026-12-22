import { resetTournamentStats } from './tournament-stats';
import { clearHistory } from './tournament-store';

/**
 * Scoreboard resets (owner, 22/12/2026). A LOCAL reset clears this browser only. A PUBLIC reset is a number in the public config: every browser that sees a
 * newer number than the last one it acted on clears its own scoreboard once. Either way the cleared record is kept as a backup that can be put back.
 */
const KEYS = ['stickman-arena.tournament-stats.v1', 'stickman-arena.tournament-history.v1'] as const;
const BACKUP_KEY = 'stickman-arena.tournament-backup.v1';
const SEEN_KEY = 'stickman-arena.tournament-public-reset.v1';

function store(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function resetScoreboard(): void {
  const s = store();
  if (!s) return;
  const held = KEYS.map((k) => s.getItem(k));
  // An already empty scoreboard must not overwrite the backup of a full one.
  const stats = held[0] ? (JSON.parse(held[0]) as { played?: number }) : null;
  if ((stats?.played ?? 0) > 0 || held[1]) s.setItem(BACKUP_KEY, JSON.stringify(held));
  resetTournamentStats();
  clearHistory();
}

export const hasScoreboardBackup = (): boolean => store()?.getItem(BACKUP_KEY) != null;

/** Put back what the last reset on this device cleared (it replaces anything recorded since). */
export function restoreScoreboard(): boolean {
  const s = store();
  const raw = s?.getItem(BACKUP_KEY);
  if (!s || !raw) return false;
  const held = JSON.parse(raw) as (string | null)[];
  KEYS.forEach((k, i) => {
    const value = held[i];
    if (value) s.setItem(k, value);
    else s.removeItem(k);
  });
  s.removeItem(BACKUP_KEY);
  return true;
}

/** At start-up: act on a public reset this browser has not seen yet. Returns whether it cleared. */
export function applyPublicReset(published: number): boolean {
  const s = store();
  if (!s || published <= Number(s.getItem(SEEN_KEY) ?? 0)) return false;
  resetScoreboard();
  s.setItem(SEEN_KEY, String(published));
  return true;
}
