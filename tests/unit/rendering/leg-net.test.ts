import { describe, expect, it } from 'vitest';
import { idlePose, idleStyleFor } from '../../../src/animation/greybox-motion';
import { loadCharacter } from '../../../src/characters/load';
import { StickmanView } from '../../../src/rendering/stickman-view';

/** Regression: the Hunter's Net drew the Crystal Prison spikes on top of its rope, because the net branch fell through. */
describe("Hunter's Net leg trap", () => {
  function statusInstructions(net: boolean): number {
    const def = loadCharacter('kahrok').def;
    const v = new StickmanView(def.bones, def.look, def.effects.head ?? 'round', def.effects.body ?? 'solid', 1, null);
    v.legTrap = 1;
    v.legTrapNet = net;
    v.draw(idlePose(0, def.bones, idleStyleFor(undefined)), 1, 0);
    return (v as unknown as { status: { context: { instructions: unknown[] } } }).status.context.instructions.length;
  }

  it('draws only rope cords and knots, not the crystal ring', () => {
    const crystal = statusInstructions(false);
    const net = statusInstructions(true);
    expect(net).toBeGreaterThan(0);
    // Two legs x five rows x (two cords + one knot) = 30 shapes; the crystal ring alone is far more than that.
    expect(net).toBeLessThanOrEqual(30);
    expect(crystal).toBeGreaterThan(net);
  });
});
