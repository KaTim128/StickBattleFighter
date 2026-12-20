import { describe, expect, it } from 'vitest';
import { footFrame } from '../../../src/rendering/foot-frame';

const ankle = { x: 10, y: 20 };

describe('footFrame (owner, 20/12/2026: running feet were rectangles)', () => {
  it('an upright shin gives the old flat foot: toe forward along +x, sole straight down', () => {
    const at = footFrame(ankle, 0, 1);
    expect(at(1, 0).x).toBeCloseTo(11);
    expect(at(1, 0).y).toBeCloseTo(20);
    expect(at(0, 1).y).toBeCloseTo(21);
  });
  it('a shin swung back to the horizontal keeps the foot a foot: same toe length, perpendicular to the sole, toe not flipped backwards', () => {
    const at = footFrame(ankle, -1, 0);
    const toe = at(1.3, 0);
    const sole = at(0, 0.3);
    expect(Math.hypot(toe.x - ankle.x, toe.y - ankle.y)).toBeCloseTo(1.3);
    expect((toe.x - ankle.x) * (sole.x - ankle.x) + (toe.y - ankle.y) * (sole.y - ankle.y)).toBeCloseTo(0);
    // The toe tips toward the floor side with the swing instead of lying along the (horizontal) shin as a long bar.
    expect(Math.abs(toe.x - ankle.x)).toBeLessThan(1.3 * 0.95);
  });
  it('keeps its size at every shin angle', () => {
    for (let a = -Math.PI; a <= Math.PI; a += 0.2) {
      const at = footFrame(ankle, Math.sin(a), Math.cos(a));
      const t = at(1, 0);
      const s = at(0, 1);
      expect(Math.hypot(t.x - ankle.x, t.y - ankle.y)).toBeCloseTo(1);
      expect(Math.hypot(s.x - ankle.x, s.y - ankle.y)).toBeCloseTo(1);
    }
  });
});
