import { describe, expect, it } from 'vitest';
import { capKnockVelocity, KNOCKBACK, knockSlideM } from '../../../src/data/combat/knockback';

describe('knockback cap', () => {
  it('the fastest shove slides no further than the cap', () => {
    expect(knockSlideM(KNOCKBACK.maxSpeedMps)).toBeLessThanOrEqual(KNOCKBACK.maxSlideM);
  });
  it('limits speed and keeps direction', () => {
    const v = capKnockVelocity(60, 80);
    expect(Math.hypot(v.x, v.y)).toBeCloseTo(KNOCKBACK.maxSpeedMps, 5);
    expect(v.y / v.x).toBeCloseTo(80 / 60, 5);
    expect(capKnockVelocity(3, 4)).toEqual({ x: 3, y: 4 });
  });
});
