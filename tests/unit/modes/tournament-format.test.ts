import { describe, expect, it } from 'vitest';
import { SETTINGS } from '../../../src/config/settings-registry';
import { bracketSeeds, createTournament, stageName } from '../../../src/modes/tournament/tournament';
import { settleStage } from '../../../src/modes/tournament/tournament-flow';
import { tournamentSizes } from '../../../src/modes/tournament/tournament-format';

const rules = (bracket32Public: number, publicFormat: number) => ({ bracket32Public, publicFormat });

describe('16 or 32 fighters (owner, 26/12/2026)', () => {
  it('32 is for administrators only until it is made public', () => {
    expect(tournamentSizes(false)).toEqual([16]);
    expect(tournamentSizes(true)).toEqual([16, 32]);
    // A format saved in advance does not reach players while 32 is private.
    expect(tournamentSizes(false, rules(0, 32))).toEqual([16]);
  });

  it('once public, everyone gets the chosen format; only "both" leaves a choice', () => {
    for (const admin of [false, true]) {
      expect(tournamentSizes(admin, rules(1, 16))).toEqual([16]);
      expect(tournamentSizes(admin, rules(1, 32))).toEqual([32]);
      expect(tournamentSizes(admin, rules(1, 0))).toEqual([16, 32]);
    }
  });

  it('both settings are lists in the Admin Panel, so they are saved and published like every other setting', () => {
    const option = (id: string) => SETTINGS.find((s) => s.id === id)?.options?.map((o) => o.value);
    expect(option('tournament.bracket32Public')).toEqual([0, 1]);
    expect(option('tournament.publicFormat')).toEqual([16, 32, 0]);
  });

  it('the top four seeds keep their corners in a 32 draw, and 1 and 2 can only meet in the final', () => {
    const seeds = bracketSeeds(32);
    expect([...seeds].sort((a, b) => a - b)).toEqual(Array.from({ length: 32 }, (_, i) => i + 1));
    const matchOf = (seed: number) => Math.floor(seeds.indexOf(seed) / 2);
    expect([1, 4, 2, 3].map(matchOf)).toEqual([0, 7, 8, 15]); // top left, bottom left, top right, bottom right
    for (let i = 0; i < 32; i += 2) expect(seeds[i]! + seeds[i + 1]!).toBe(33);
  });

  it('a 32 draw is full with fewer fighters than places: some appear twice, and never against themselves at the start', () => {
    const pool = Array.from({ length: 27 }, (_, i) => ({ fighter: `f${i}`, name: `F${i}` }));
    for (let run = 0; run < 40; run++) {
      const state = createTournament(32, { fighter: 'f0', name: 'You' }, pool, Math.random, { meetings: () => 0 });
      expect(state.entrants).toHaveLength(32);
      expect(new Set(state.entrants.map((e) => e.fighter)).size).toBe(27);
      expect(state.rounds.map((r) => r.length)).toEqual([16, 8, 4, 2, 1]);
      const by = new Map(state.entrants.map((e) => [e.id, e.fighter]));
      for (const m of state.rounds[0]!) expect(by.get(m.a!)).not.toBe(by.get(m.b!));
    }
    expect(stageName(32)).toBe('Top 32');
    settleStage(createTournament(32, { fighter: 'f0', name: 'You' }, pool, Math.random));
  });
});
