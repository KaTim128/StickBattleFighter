import { describe, expect, it } from 'vitest';
import { COLOSSEUM } from '../../../src/data/arenas/colosseum';
import { OFFICE } from '../../../src/data/arenas/office';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { buildGround, GROUND_MARGIN_M } from '../../../src/rendering/ground-view';
import { isoBounds } from '../../../src/rendering/projection';

/** The ground beyond the Office and the Colosseum (owner, 02/12/2026): cosmetic, reaches far past the arena, other maps untouched. */
describe('ground beyond the arena', () => {
  it('the Office and the Colosseum ask for it, and no other map does', () => {
    expect(OFFICE.look.ground).toBe('sky');
    expect(COLOSSEUM.look.ground).toBe('sand');
    expect(TRAINING_YARD.look.ground).toBeUndefined();
  });

  it('builds a layer that reaches the margin on every side and holds nothing but graphics', () => {
    for (const [arena, kind] of [
      [OFFICE, 'sky'],
      [COLOSSEUM, 'sand'],
    ] as const) {
      const root = buildGround(arena, kind);
      expect(root.label).toBe(`ground-${kind}`);
      expect(root.children.length).toBeGreaterThanOrEqual(1);
      const b = root.children[0]!.getLocalBounds();
      if (kind === 'sand') {
        // Drawn in world metres through the floor projection.
        expect(b.x).toBeLessThanOrEqual(-GROUND_MARGIN_M + 1e-6);
        expect(b.y).toBeLessThanOrEqual(-GROUND_MARGIN_M + 1e-6);
        expect(b.x + b.width).toBeGreaterThanOrEqual(arena.widthM + GROUND_MARGIN_M - 1e-6);
        expect(b.y + b.height).toBeGreaterThanOrEqual(arena.heightM + GROUND_MARGIN_M - 1e-6);
      } else {
        // The sky is drawn in screen metres and covers everything that can be in view around the floor.
        const v = isoBounds(
          -GROUND_MARGIN_M,
          -GROUND_MARGIN_M,
          arena.widthM + GROUND_MARGIN_M,
          arena.heightM + GROUND_MARGIN_M,
        );
        expect(b.x).toBeLessThanOrEqual(v.minX + 1e-6);
        expect(b.y).toBeLessThanOrEqual(v.minY + 1e-6);
        expect(b.x + b.width).toBeGreaterThanOrEqual(v.maxX - 1e-6);
        expect(b.y + b.height).toBeGreaterThanOrEqual(v.maxY - 1e-6);
      }
    }
  });

  it('is deterministic: the same arena gets the same ground', () => {
    const a = buildGround(COLOSSEUM, 'sand').children[0]!.getLocalBounds();
    const b = buildGround(COLOSSEUM, 'sand').children[0]!.getLocalBounds();
    expect(a).toEqual(b);
  });
});
