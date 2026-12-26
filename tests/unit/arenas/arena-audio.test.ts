import { describe, expect, it } from 'vitest';
import { HOUSE_FIGHT } from '../../../src/arenas/house-fight';
import { COLOSSEUM } from '../../../src/data/arenas/colosseum';
import { OFFICE } from '../../../src/data/arenas/office';
import { SHAOLIN_GARDEN } from '../../../src/data/arenas/shaolin-garden';
import { AMBIENCES } from '../../../src/data/audio/ambiences';
import { BATTLE_MUSIC } from '../../../src/data/audio/music';

/** Owner, 02/12/2026: every fighting arena has battle music and a room ambience, like the Office and the Colosseum (the training yard is the one silent place). */
describe('arena music and ambience', () => {
  for (const arena of [OFFICE, COLOSSEUM, HOUSE_FIGHT, SHAOLIN_GARDEN]) {
    it(`${arena.name} has a real battle track and a real ambience`, () => {
      expect(arena.music, 'music').toBeDefined();
      expect(BATTLE_MUSIC[arena.music!], arena.music).toBeDefined();
      expect(arena.ambience, 'ambience').toBeDefined();
      expect(AMBIENCES[arena.ambience!], arena.ambience).toBeDefined();
    });
  }
});
