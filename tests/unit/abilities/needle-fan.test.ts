import { describe, expect, it } from 'vitest';
import { PUNCTURE_KIT } from '../../../src/data/abilities/puncture';

/** Owner, 23/12/2026: Needle Fan throws needles the size of his hand, not fireballs. */
describe('Needle Fan', () => {
  it('is drawn as hand-length needles', () => {
    const fan = PUNCTURE_KIT.a5!;
    expect(fan.id).toBe('needleFan');
    expect(fan.look?.flight?.needle).toBeGreaterThan(0.1);
    expect(fan.look?.flight?.needle).toBeLessThanOrEqual(0.25);
    expect(fan.look?.flight?.trailPerS).toBe(0); // no particle trail
  });
});
