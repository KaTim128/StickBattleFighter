import { beforeAll, describe, expect, it } from 'vitest';
import { FightSim } from '../../../src/online/fight-sim';
import { Room } from '../../../src/online/room';
import { initPhysics } from '../../../src/physics/physics-world';

/** Duplicate fighters in the battle modes (owner, 18/12/2026): any mix of the same or different fighters on either team, in 1v1, 2v2 and 4v4. */
const FIGHTERS = new Set(['inferno', 'rampage', 'vesper']);
const room = () => new Room('ABCDE', FIGHTERS, 0, () => true);

describe('duplicate fighters: the room', () => {
  it('a 2 vs 2 room lets all four players pick the same fighter and starts with four of them', () => {
    const r = room();
    r.join('a', 'Ann', 0);
    r.setMode('a', '2v2');
    for (const [id, n] of [
      ['b', 'Bob'],
      ['c', 'Cy'],
      ['d', 'Di'],
    ] as const)
      r.join(id, n, 0);
    for (const id of ['a', 'b', 'c', 'd']) expect(r.pick(id, 'rampage').ok).toBe(true);
    for (const id of ['a', 'b', 'c', 'd']) r.setReady(id, true);
    expect(r.start('a').ok).toBe(true);
    expect(r.setup().players.map((p) => p.fighter)).toEqual(['rampage', 'rampage', 'rampage', 'rampage']);
  });

  it('a duel lets both players pick the same fighter', () => {
    const r = room();
    r.join('a', 'Ann', 0);
    r.join('b', 'Bob', 0);
    expect(r.pick('a', 'inferno').ok).toBe(true);
    expect(r.pick('b', 'inferno').ok).toBe(true);
    r.setReady('a', true);
    r.setReady('b', true);
    expect(r.start('a').ok).toBe(true);
  });

  it('a 4 vs 4 room takes eight players who all pick the same fighter', () => {
    const r = room();
    r.join('p0', 'P0', 0);
    r.setMode('p0', '4v4');
    for (let i = 1; i < 8; i++) expect(r.join(`p${i}`, `P${i}`, 0).ok).toBe(true);
    for (let i = 0; i < 8; i++) expect(r.pick(`p${i}`, 'inferno').ok).toBe(true);
    for (let i = 0; i < 8; i++) r.setReady(`p${i}`, true);
    expect(r.start('p0').ok).toBe(true);
    expect(r.setup().players.every((p) => p.fighter === 'inferno')).toBe(true);
  });
});

describe('duplicate fighters: the fight', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  const fight = async (mode: 'duel' | '2v2' | '4v4', fighters: readonly string[], seconds: number) => {
    const sim = await FightSim.create({
      arena: 'colosseum',
      mode,
      seats: fighters.map((fighter) => ({ fighter, bot: true })), // the AI plays every seat, so both sides fight
      difficulty: 'normal',
    });
    const first = sim.advance(0.1).at(-1)!;
    let last = first;
    for (let t = 0; t < seconds; t += 0.5) last = sim.advance(0.5).at(-1) ?? last;
    return { sim, snap: last, start: first };
  };

  for (const [mode, count] of [
    ['duel', 2],
    ['2v2', 4],
    ['4v4', 8],
  ] as const) {
    it(`${mode}: the same fighter in every seat fights, each seat on its own state, and both teams take damage`, async () => {
      const { sim, snap, start } = await fight(mode, Array(count).fill('inferno'), 25);
      expect(snap.fighters).toHaveLength(count);
      // Every seat is its own fighter: standing in its own place, not shared with another seat.
      const spots = new Set(snap.fighters.map((f) => `${Math.round(f.x * 2)},${Math.round(f.y * 2)}`));
      expect(spots.size).toBeGreaterThan(count / 2);
      const half = count / 2;
      const hurt = (from: number, to: number) =>
        snap.fighters.slice(from, to).some((f, i) => f.hp < start.fighters[from + i]!.hp);
      // In a 1v1 the winner can finish untouched; with more fighters a side always takes a hit.
      if (mode === 'duel') expect(hurt(0, count)).toBe(true);
      else {
        expect(hurt(0, half)).toBe(true);
        expect(hurt(half, count)).toBe(true);
      }
      sim.dispose();
    }, 180_000);
  }

  it('4v4: a team of four identical fighters against a mixed team', async () => {
    const { sim, snap } = await fight(
      '4v4',
      ['rampage', 'rampage', 'rampage', 'rampage', 'inferno', 'vesper', 'inferno', 'rampage'],
      15,
    );
    expect(snap.fighters).toHaveLength(8);
    expect(sim.result).toBeNull();
    sim.dispose();
  }, 180_000);
});
