import { describe, expect, it } from 'vitest';
import { idlePose, idleStyleFor } from '../../../src/animation/greybox-motion';
import { loadCharacter } from '../../../src/characters/load';
import { StickmanView } from '../../../src/rendering/stickman-view';

/** Regression: the Hunter's Net drew the Crystal Prison spikes on top of its rope, because the net branch fell through. */
describe("Hunter's Net leg trap", () => {
  /** Every colour the status layer was painted with. */
  function statusColours(net: boolean): number[] {
    const def = loadCharacter('kahrok').def;
    const v = new StickmanView(def.bones, def.look, def.effects.head ?? 'round', def.effects.body ?? 'solid', 1, null);
    v.legTrap = 1;
    v.legTrapNet = net;
    v.draw(idlePose(0, def.bones, idleStyleFor(undefined)), 1, 0);
    const { instructions } = (v as unknown as { status: { context: { instructions: unknown[] } } }).status.context;
    return (instructions as { data: { style: { color: number } } }[]).map((i) => i.data.style.color);
  }

  it('draws only rope and stone weights, not the crystal ring', () => {
    const net = statusColours(true);
    expect(net.length).toBeGreaterThan(30);
    const rope = new Set([0xd8b878, 0x2a1c10, 0x8f8a80]);
    expect(net.every((c) => rope.has(c))).toBe(true);
    expect(statusColours(false).some((c) => !rope.has(c))).toBe(true);
  });
});
