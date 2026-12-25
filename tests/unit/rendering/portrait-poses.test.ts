import { Graphics } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { BUILT_IN_LIBRARY } from '../../../src/characters/library';
import { resolveCharacter } from '../../../src/characters/resolve';
import { drawPortraitProps } from '../../../src/rendering/portrait-props';
import { heroPose } from '../../../src/rendering/portraits';

const fighters = Object.values(BUILT_IN_LIBRARY.characters)
  .filter((c) => c.template !== undefined && c.capabilities.isPlayable && c.characterType === 'fighter')
  .map((c) => resolveCharacter(c.id, BUILT_IN_LIBRARY));

describe('portraits say who a fighter is (owner, 25/12/2026: "all stickmen have their own unique poses")', () => {
  it('gives every selectable fighter a pose no other fighter has', () => {
    const seen = new Map<string, string>();
    for (const def of fighters) {
      const { armFront, armBack, lean } = heroPose(def);
      const key = JSON.stringify({ armFront, armBack, lean });
      expect(seen.get(key), def.id).toBeUndefined();
      seen.set(key, def.id);
    }
  });

  it("puts every selectable fighter's power in its picture", () => {
    for (const def of fighters) {
      const [behind, front] = [new Graphics(), new Graphics()];
      const hands = { near: { x: 0.3, y: -1 }, far: { x: 0.35, y: -1.2 }, head: { x: 0, y: -1.5 } };
      expect(drawPortraitProps(def.effects.body ?? 'solid', behind, front, hands), def.id).toBeGreaterThan(0);
    }
  });
});
