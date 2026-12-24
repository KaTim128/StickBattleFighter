import { afterEach, describe, expect, it, vi } from 'vitest';
import { ADMIN_NAME, displayName, editableName } from '../../../src/admin/local-access';
import { loadTournament, tournamentHistory } from '../../../src/modes/tournament/tournament-store';
import { cleanName } from '../../../src/online/protocol';

describe('the admin username is never shown', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is shown as Admin, and every other name as itself', () => {
    expect(displayName(ADMIN_NAME)).toBe('Admin');
    expect(displayName('Katie')).toBe('Katie');
    expect(editableName(ADMIN_NAME)).toBe('');
    expect(editableName('Katie')).toBe('Katie');
  });

  it('is replaced by the server before other players get it', () => {
    expect(cleanName(ADMIN_NAME)).toBe('Admin');
    expect(cleanName('Katie')).toBe('Katie');
  });

  it('is replaced in tournament draws and results saved before the change', () => {
    const saved: Record<string, string> = {
      'stickman-arena.tournament.v1': JSON.stringify({
        state: { version: 1, rounds: [], entrants: [{ name: `${ADMIN_NAME} (Rawa)` }] },
      }),
      'stickman-arena.tournament-history.v1': JSON.stringify([{ champion: `${ADMIN_NAME} (Rawa)` }]),
    };
    vi.stubGlobal('localStorage', { getItem: (k: string) => saved[k] ?? null });
    expect(JSON.stringify(loadTournament())).not.toContain(ADMIN_NAME);
    expect(JSON.stringify(tournamentHistory())).toContain('Admin (Rawa)');
  });
});
