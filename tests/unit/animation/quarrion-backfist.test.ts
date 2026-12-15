import { describe, expect, it } from 'vitest';
import profile from '../../../src/data/characters/quarrion/animation-profile.json';
import moveset from '../../../src/data/characters/quarrion/moveset.json';

describe('Quarrion kung fu strings (owner, 15/12/2026)', () => {
  it('the last tap blow is a backfist with its own animation', () => {
    const last = moveset.moves.find((m) => m.id === 'stone-slam')!;
    expect(last.displayName).toMatch(/backfist/i);
    const states = profile.states as Record<string, string>;
    expect(states[last.animationState]).toBe('quarrion.backfist');
  });

  it('every tap and heavy move of his uses a clip of his own, none shared', () => {
    const states = profile.states as Record<string, string>;
    const clips = moveset.moves.map((m) => states[m.animationState]!);
    expect(clips.every((c) => c?.startsWith('quarrion.'))).toBe(true);
    expect(new Set(clips).size).toBe(clips.length);
  });
});
