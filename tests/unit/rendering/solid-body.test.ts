import { beforeEach, describe, expect, it, vi } from 'vitest';
import { idlePose, idleStyleFor } from '../../../src/animation/greybox-motion';
import { loadCharacter } from '../../../src/characters/load';

const calls: (string | number)[] = [];
const joints: unknown[] = [];
vi.mock('../../../src/rendering/body-volume', async (orig) => {
  const real = await orig<typeof import('../../../src/rendering/body-volume')>();
  return {
    ...real,
    drawPartVolume: (
      _g: unknown,
      _s: unknown,
      part: unknown,
      _f: unknown,
      _w: unknown,
      _h: unknown,
      _b: unknown,
      j: unknown,
    ) => {
      joints.push(j);
      calls.push(typeof part === 'string' ? part : (part as unknown[]).length);
    },
  };
});

const { StickmanView } = await import('../../../src/rendering/stickman-view');

/**
 * Regression (owner, 20/12/2026): fighters looked see-through (a back arm or leg showed through the torso and the near limbs) because the form shading of every part was drawn in
 * one pass over the finished body, so the shading of hidden parts landed on top of the parts in front. Each part is now shaded right after it is drawn, in body order, so everything drawn
 * after it covers it.
 */
describe('solid bodies: shading follows draw order', () => {
  beforeEach(() => {
    calls.length = 0;
  });
  for (const id of ['rampage', 'kenshiro', 'bohemeth', 'vesper']) {
    it(`${id}: back limbs, torso, front leg, head, then the front arm`, () => {
      const def = loadCharacter(id).def;
      const v = new StickmanView(
        def.bones,
        def.look,
        def.effects.head ?? 'round',
        def.effects.body ?? 'solid',
        1,
        def.effects.held ?? null,
      );
      v.draw(idlePose(0, def.bones, idleStyleFor(undefined)), 1, 0);
      const torso = calls.indexOf('torso');
      expect(torso).toBeGreaterThan(0); // something (a back limb) was shaded before the torso
      expect(calls.lastIndexOf(3)).toBeGreaterThan(torso); // the front arm is shaded after it
      // No limb of the far side is shaded after the torso except the near leg and arm: at most two limbs (front leg, front arm, plus a second front arm) follow it.
      expect(calls.slice(torso + 1).filter((c) => c === 3).length).toBeLessThanOrEqual(3);
    });
  }
});

/** Owner, 20/12/2026: Gutrot looked cluttered with outlined and shaded circles at every joint; a heavy build keeps its form shading but draws no joint discs. */
describe('Gutrot: no joint circles', () => {
  const draw = (id: string): void => {
    const def = loadCharacter(id).def;
    const v = new StickmanView(
      def.bones,
      def.look,
      def.effects.head ?? 'round',
      def.effects.body ?? 'solid',
      1,
      def.effects.held ?? null,
    );
    v.draw(idlePose(0, def.bones, idleStyleFor(undefined)), 1, 0);
  };
  it('turns the joint discs off for Gutrot only', () => {
    joints.length = 0;
    draw('gutrot');
    expect(joints.length).toBeGreaterThan(0);
    expect(joints.every((j) => j === false)).toBe(true);
    joints.length = 0;
    draw('kenshiro');
    expect(joints.every((j) => j === true)).toBe(true);
  });
});
