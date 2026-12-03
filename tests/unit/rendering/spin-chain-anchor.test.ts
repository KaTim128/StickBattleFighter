import { describe, expect, it } from 'vitest';
import { idlePose, idleStyleFor } from '../../../src/animation/greybox-motion';
import { loadCharacter } from '../../../src/characters/load';
import { StickmanView, spinWidth } from '../../../src/rendering/stickman-view';

/**
 * Regression (owner, 02/12/2026): while Rawa spun in Pusaran Sabit the chain no longer started at his hand, because the spin squeezes the figure's width by
 * the cosine of the turn but the point the chain hangs from did not shrink with it.
 */
describe('a spinning figure and its chain anchor', () => {
  const def = loadCharacter('rawa').def;
  const make = (): StickmanView => {
    const v = new StickmanView(
      def.bones,
      def.look,
      def.effects.head ?? 'round',
      def.effects.body ?? 'solid',
      1,
      def.effects.held ?? null,
    );
    return v;
  };
  const pose = idlePose(0, def.bones, idleStyleFor(undefined));

  it('the anchor follows the turning body: across-the-screen offset scales with the drawn width of the turn (cos(spin), never thinner than the body depth)', () => {
    const still = make();
    still.draw(pose, 1, 0);
    const rest = still.chainTip();
    expect(rest).not.toBeNull();
    for (const turn of [0.6, 1.2, 2.0, 2.6]) {
      const v = make();
      v.spinAngle = turn;
      v.draw(pose, 1, 0);
      const t = v.chainTip()!;
      expect(t.x).toBeCloseTo(rest!.x * spinWidth(turn), 5);
      expect(t.z).toBeCloseTo(rest!.z, 5); // height is unaffected by the turn
    }
  });

  it('a figure that is not spinning is unchanged', () => {
    const a = make();
    a.draw(pose, 1, 0);
    const b = make();
    b.spinAngle = 0;
    b.draw(pose, 1, 0);
    expect(b.chainTip()).toEqual(a.chainTip());
  });
});
