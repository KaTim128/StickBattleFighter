import { describe, expect, it } from 'vitest';
import { SetupMemory, stillOffered } from '../../../src/interface/setup-memory';

const storage = () => {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
};

/** Owner (22/12/2026): Spectate and the chosen teams survive the next fight (each fight is its own page load). */
describe('team setup memory', () => {
  it('keeps Spectate, the eight 4 vs 4 fighters and the opponents for the next page', () => {
    const store = storage();
    const slots = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    const first = new SetupMemory(store);
    first.save({ four: { watch: true, slots, arena: 'colosseum', difficulty: 'expert' } });
    first.save({ watch2v2: true, foes2v2: ['a', 'b'], tagFoes: ['c', 'd', 'e'] });
    const next = new SetupMemory(store).value;
    expect(next.four).toEqual({ watch: true, slots, arena: 'colosseum', difficulty: 'expert' });
    expect(next.watch2v2).toBe(true);
    expect(next.foes2v2).toEqual(['a', 'b']);
    expect(next.tagFoes).toEqual(['c', 'd', 'e']);
  });

  it('a damaged entry or no storage starts from the defaults', () => {
    const bad = { getItem: () => '{"four":{"slots":[1,2]},"foes2v2":"x"', setItem: () => {} };
    for (const s of [bad, null]) {
      const v = new SetupMemory(s).value;
      expect(v).toMatchObject({ watch2v2: false, random2v2: true, four: null, foes2v2: null });
    }
  });

  it('saved fighters are used only while all of them are still on offer', () => {
    expect(stillOffered(['a', 'b'], ['a', 'b', 'c'], 2)).toEqual(['a', 'b']);
    expect(stillOffered(['a', 'z'], ['a', 'b', 'c'], 2)).toBeNull();
    expect(stillOffered([], ['a'], 3)).toBeNull();
  });
});
