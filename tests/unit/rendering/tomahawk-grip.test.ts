import { describe, expect, it } from 'vitest';
import { heldTomahawk } from '../../../src/rendering/thrown-weapons';

/** Owner, 22/12/2026: the tomahawk was drawn lying along the forearm, floating flat in front of the hand. */
describe('held tomahawk grip', () => {
  const fist = 0.03;
  const hand = { x: 0.5, y: 1 };

  it('stands upright in a hand held out in front, head above the fist', () => {
    const at = heldTomahawk({ x: 0.2, y: 1 }, hand, fist);
    expect(Math.sin(at.angle)).toBeLessThan(-0.9); // y runs down the screen: the head is up
    expect(at.y).toBeLessThan(hand.y);
  });

  it('turns with the forearm and keeps the haft through the fist', () => {
    for (const elbow of [
      { x: 0.2, y: 1 },
      { x: 0.5, y: 1.3 },
      { x: 0.5, y: 0.7 },
    ]) {
      const at = heldTomahawk(elbow, hand, fist);
      const forearm = Math.atan2(hand.y - elbow.y, hand.x - elbow.x);
      expect(forearm - at.angle).toBeCloseTo(1.35);
      const fx = hand.x + Math.cos(forearm) * fist;
      const fy = hand.y + Math.sin(forearm) * fist;
      // The fist lies on the haft's line, below the drawing's centre.
      const across = (fx - at.x) * -Math.sin(at.angle) + (fy - at.y) * Math.cos(at.angle);
      const along = (fx - at.x) * Math.cos(at.angle) + (fy - at.y) * Math.sin(at.angle);
      expect(across).toBeCloseTo(0);
      expect(along).toBeLessThan(0);
      expect(along).toBeGreaterThan(-0.3); // on the haft, not past its butt
    }
  });
});
