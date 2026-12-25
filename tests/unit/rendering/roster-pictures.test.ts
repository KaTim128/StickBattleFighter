import { existsSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BUILT_IN_LIBRARY } from '../../../src/characters/library';
import { resolveCharacter } from '../../../src/characters/resolve';
import { adminCharacters, playableFighters } from '../../../src/characters/roster';
import baked from '../../../src/data/presentation/roster-pictures.json';
import { lookKey, rosterPictures } from '../../../src/rendering/roster-pictures';
import { isOldStrip, STRIP_RENDERER_VERSION } from '../../../src/rendering/strip-cache';

const HINT = 'run `node scripts/roster/bake.mjs` and then `node scripts/roster/bake.mjs --index`';
const looks: Record<string, string> = baked.looks;
const defOf = (id: string) => resolveCharacter(id, BUILT_IN_LIBRARY);

describe('fighter cards and select-screen loops are ready before the screen opens (owner, 25/12/2026)', () => {
  it('every character has a card drawn from its present look', () => {
    for (const { id } of adminCharacters(BUILT_IN_LIBRARY)) {
      expect(looks[id], `${id}: ${HINT}`).toBe(lookKey(defOf(id)));
      expect(rosterPictures(defOf(id))?.face, id).toBeTruthy();
    }
  });

  it('every fighter a player can pick has its routine, and none is a heavy download', () => {
    for (const { id } of playableFighters(BUILT_IN_LIBRARY)) {
      expect(rosterPictures(defOf(id))?.film, `${id}: ${HINT}`).toBeTruthy();
      const size = (kind: string) => statSync(`assets/roster/${id}-${kind}`).size / 1024;
      expect(size('face.webp') + size('still.webp'), id).toBeLessThan(160);
      expect(size('loop.avif'), id).toBeLessThan(1200);
    }
  });

  it('a loop is a moving picture, not a single frame', () => {
    for (const { id } of playableFighters(BUILT_IN_LIBRARY)) {
      const file = `assets/roster/${id}-loop.avif`;
      expect(existsSync(file), id).toBe(true);
      expect(readFileSync(file).subarray(8, 12).toString(), id).toBe('avis');
    }
  });

  it('a changed look is drawn on the device; changed numbers are not', () => {
    const def = defOf('inferno');
    expect(rosterPictures({ ...def, look: { ...def.look, limb: 0x123456 } })).toBeNull();
    expect(rosterPictures({ ...def, stats: { ...def.stats, maxHealth: 1 } as typeof def.stats })).not.toBeNull();
  });

  it('strips of an older renderer are found and arena pictures are left alone', () => {
    expect(isOldStrip('inferno@440x120|abc|r12')).toBe(true);
    expect(isOldStrip(`inferno@440x120|abc|r${STRIP_RENDERER_VERSION}`)).toBe(false);
    expect(isOldStrip('arena|office|abc|t3')).toBe(false);
  });
});
