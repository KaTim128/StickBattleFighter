import { statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PICTURED_ARENAS, readyArenaPicture } from '../../../src/rendering/ready-arena-pictures';

describe('arena cards are ready before the screen opens (owner, 25/12/2026)', () => {
  it('every arena has a card drawn from its present layout, and none is a heavy download', () => {
    for (const arena of PICTURED_ARENAS) {
      expect(readyArenaPicture(arena), `${arena.id}: run \`node scripts/roster/bake-arenas.mjs\``).toBeTruthy();
      expect(statSync(`assets/arena-cards/${arena.id}.webp`).size / 1024, arena.id).toBeLessThan(80);
    }
  });

  it('a changed arena is drawn on the device instead of showing an old picture', () => {
    const [arena] = PICTURED_ARENAS;
    expect(readyArenaPicture({ ...arena!, widthM: arena!.widthM + 1 })).toBeNull();
  });
});
