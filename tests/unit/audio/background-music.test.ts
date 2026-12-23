import { describe, expect, it } from 'vitest';
import { arenaClip, DEFAULT_ARENA_MUSIC } from '../../../src/audio/background-music';
import { COLOSSEUM } from '../../../src/data/arenas/colosseum';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { BATTLE_MUSIC } from '../../../src/data/audio/music';

/** Owner, 23/12/2026: every arena has the default battle music unless it names its own. */
describe('arena music', () => {
  it('gives an arena with no track of its own the default', () => {
    expect(TRAINING_YARD.music).toBeUndefined();
    expect(arenaClip(TRAINING_YARD).def).toBe(BATTLE_MUSIC[DEFAULT_ARENA_MUSIC]);
    expect(arenaClip(COLOSSEUM).def).toBe(BATTLE_MUSIC[DEFAULT_ARENA_MUSIC]);
  });
});
