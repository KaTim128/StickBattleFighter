import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTournament, playerMatch, recordResult } from '../../../src/modes/tournament/tournament';
import { settleStage, skipBattles } from '../../../src/modes/tournament/tournament-flow';
import { applyPublicReset, resetScoreboard, restoreScoreboard } from '../../../src/modes/tournament/tournament-reset';
import {
  emptyBook,
  liveBook,
  loadStats,
  progressOf,
  ranking,
  recordTournamentStats,
} from '../../../src/modes/tournament/tournament-stats';

/** Owner (22/12/2026): the participants board is current after every match, and the admin can reset it for one device or for everyone. */
const pool = ['titan', 'ronin', 'phantom', 'aerion'].map((fighter) => ({ fighter, name: fighter }));
const start = () => {
  const state = createTournament(4, { fighter: 'titan', name: 'Me' }, pool, () => 0.3);
  settleStage(state);
  return state;
};
const fakeStorage = () => {
  const data = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => data.set(k, v),
    removeItem: (k: string) => data.delete(k),
  });
};

describe('live tournament standings', () => {
  it('counts a match as soon as it is decided, without saving anything', () => {
    const state = start();
    const mine = playerMatch(state)!;
    recordResult(state, mine.id, 'p', 'played');
    const book = emptyBook();
    const row = ranking(liveBook(book, state), ['titan']).find((r) => r.fighter === 'titan')!;
    expect(row.stats.matchW).toBe(1);
    expect(row.rank).toBe(1);
    expect(book.fighters.titan).toBeUndefined();
    expect(progressOf(state, 'titan')).toMatch(/^In: /);
    const loser = state.entrants.find((e) => e.id === (mine.a === 'p' ? mine.b : mine.a))!;
    expect(progressOf(state, loser.fighter)).toMatch(/^Out: /);
  });

  it('does not count a finished tournament twice', async () => {
    fakeStorage();
    const state = start();
    recordResult(state, playerMatch(state)!.id, 'p', 'played');
    while (!state.champion) {
      const m = playerMatch(state);
      if (m) recordResult(state, m.id, 'p', 'played');
      else await skipBattles(state, async () => 'a', undefined, true);
    }
    recordTournamentStats(state);
    expect(liveBook(loadStats(), state)).toEqual(loadStats());
    expect(progressOf(state, 'titan')).toBe('Champion');
  });
});

describe('scoreboard resets', () => {
  afterEach(() => vi.unstubAllGlobals());
  const finished = () => ({ ...start(), id: 't-done', champion: 'p' });

  it('clears this device, keeps a backup, and never recounts the old tournament', () => {
    fakeStorage();
    expect(recordTournamentStats(finished())).toBe(true);
    resetScoreboard();
    expect(loadStats().played).toBe(0);
    expect(recordTournamentStats(finished())).toBe(false);
    expect(restoreScoreboard()).toBe(true);
    expect(loadStats().played).toBe(1);
  });

  it('acts on each public reset once', () => {
    fakeStorage();
    recordTournamentStats(finished());
    expect(applyPublicReset(0)).toBe(false);
    expect(applyPublicReset(1)).toBe(true);
    expect(loadStats().played).toBe(0);
    recordTournamentStats({ ...finished(), id: 't-next' });
    expect(applyPublicReset(1)).toBe(false);
    expect(loadStats().played).toBe(1);
  });
});
