import { describe, expect, it } from 'vitest';
import { weakestTwo } from '../../../src/interface/weakest-two';

const team = (hp: Record<string, number>, shown: string[]) => weakestTwo(Object.keys(hp), shown, (n) => hp[n]!);

/** Owner, 26/12/2026: watching a 4 vs 4, the top shows the two of each team with the least health. */
describe('the bars at the top while watching a 4 vs 4', () => {
  it('shows the two lowest', () => {
    expect(team({ a: 900, b: 300, c: 700, d: 200 }, []).sort()).toEqual(['b', 'd']);
  });

  it('a bar already shown keeps its place, and an equal fighter does not push it out', () => {
    expect(team({ a: 900, b: 300, c: 700, d: 200 }, ['b', 'd'])).toEqual(['b', 'd']);
    expect(team({ a: 900, b: 100, c: 700, d: 200 }, ['d', 'b'])).toEqual(['d', 'b']);
    expect(team({ a: 500, b: 500, c: 500, d: 500 }, ['c', 'd'])).toEqual(['c', 'd']);
    expect(team({ a: 900, b: 300, c: 100, d: 200 }, ['b', 'd'])).toEqual(['c', 'd']);
  });

  it('a knocked-out fighter gives its place to the next lowest', () => {
    expect(team({ a: 900, b: 300, c: 700, d: 0 }, ['b', 'd'])).toEqual(['b', 'c']);
    expect(team({ a: 900, b: 0, c: 700, d: 0 }, ['b', 'd'])).toEqual(['c', 'a']);
  });

  it('shows one bar when one is left, and keeps the last to fall', () => {
    expect(team({ a: 900, b: 0, c: 0, d: 0 }, ['c', 'a'])).toEqual(['a']);
    expect(team({ a: 0, b: 0, c: 0, d: 0 }, ['a'])).toEqual(['a']);
  });
});
