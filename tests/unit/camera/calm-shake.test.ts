import { describe, expect, it } from 'vitest';
import { CALM_SHAKE, CameraShake } from '../../../src/camera/camera-shake';

/** Owner (22/12/2026): much less shaking in 2 vs 2 and 4 vs 4, keeping it for the big moments; other modes unchanged. */
describe('calm camera shake', () => {
  const crowded = () => {
    const s = new CameraShake();
    s.calm = true;
    return s;
  };

  it('ignores ordinary blows and small punches', () => {
    const s = crowded();
    for (let i = 0; i < 40; i++) s.addTrauma(0.35);
    s.punch(0.05);
    expect(s.trauma).toBe(0);
    expect(s.update(1 / 60)).toEqual({ offsetX: 0, offsetY: 0, zoom: 1 });
  });

  it('softens a major impact and never stacks them past the cap', () => {
    const s = crowded();
    s.addTrauma(0.7);
    expect(s.trauma).toBeCloseTo(0.7 * CALM_SHAKE.scale);
    s.addTrauma(0.7);
    expect(s.trauma).toBeCloseTo(0.7 * CALM_SHAKE.scale);
    s.addTrauma(0.95);
    s.addTrauma(1);
    expect(s.trauma).toBeLessThanOrEqual(CALM_SHAKE.cap);
  });

  it('leaves every other fight as it was', () => {
    const s = new CameraShake();
    s.addTrauma(0.22);
    s.addTrauma(0.22);
    expect(s.trauma).toBeCloseTo(0.44);
  });
});
