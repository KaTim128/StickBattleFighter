import { describe, expect, it } from 'vitest';
import { idlePose, idleStyleFor } from '../../../src/animation/greybox-motion';
import { solveSkeleton } from '../../../src/animation/skeleton';
import { loadCharacter } from '../../../src/characters/load';
import { StickmanView } from '../../../src/rendering/stickman-view';

/** Regression (owner, 20/12/2026): calves and ankles looked sunk into the floor; the ankle must stand above the floor line so only the soles touch it. */
describe('ankle clearance', () => {
  it.each(['inferno', 'kenshiro', 'rampage', 'vesper'])('%s stands with the ankle above the floor line', (id) => {
    const def = loadCharacter(id).def;
    const v = new StickmanView(
      def.bones,
      def.look,
      def.effects.head ?? 'round',
      def.effects.body ?? 'solid',
      1,
      def.effects.held ?? null,
    );
    const pose = idlePose(0, def.bones, idleStyleFor(undefined));
    v.draw(pose, 1, 0);
    const s = solveSkeleton(pose, def.bones);
    const ankleY = Math.max(s.legFront[2].y, s.legBack[2].y);
    const figure = (v as unknown as { figure: { y: number } }).figure;
    // The rig puts the lowest ankle on y = 0; the view raises the whole standing figure so that ankle is clear of the floor.
    expect(ankleY).toBeCloseTo(0, 5);
    expect(figure.y).toBeLessThan(-0.05);
  });
});
