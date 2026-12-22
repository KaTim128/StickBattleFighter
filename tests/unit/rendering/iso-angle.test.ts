import { describe, expect, it } from 'vitest';
import { iso, isoAngle } from '../../../src/rendering/projection';

/** A thrown spear points the way it travels on screen, for every direction across the floor (owner, 22/12/2026: never sideways or backwards). */
describe('isoAngle', () => {
  it('matches the path the projectile takes on screen', () => {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const dir = { x: Math.cos(a), y: Math.sin(a) };
      const from = iso(3, 4, 1);
      const to = iso(3 + dir.x, 4 + dir.y, 1);
      expect(isoAngle(dir)).toBeCloseTo(Math.atan2(to.y - from.y, to.x - from.x), 6);
    }
  });
});
