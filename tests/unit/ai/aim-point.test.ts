import { describe, expect, it } from 'vitest';
import { aimPoint } from '../../../src/ai/fighter-brain';

describe('aimPoint (AI aims at the foe, not behind itself)', () => {
  const self = { x: 10, y: 10 };
  it('with no lead it is exactly the foe', () => {
    expect(aimPoint(self, { x: 14, y: 10 }, { x: 5, y: 5 }, 0)).toEqual({ x: 14, y: 10 });
  });
  it('a lead along the line of fire is kept, but capped at 3 m', () => {
    const at = aimPoint(self, { x: 14, y: 10 }, { x: 20, y: 0 }, 0.5);
    expect(at.x).toBeCloseTo(17, 5);
    expect(at.y).toBeCloseTo(10, 5);
  });
  it('a foe flung past the caster never pulls the aim behind the caster', () => {
    // The foe is 1 m in front, flying back over the caster at 14 m/s: the old lead put the aim 6 m behind.
    const at = aimPoint(self, { x: 11, y: 10 }, { x: -14, y: 0 }, 0.5);
    expect(at).toEqual({ x: 11, y: 10 });
  });
  it('a sideways lead is dropped once it bends the aim more than 45 degrees', () => {
    const at = aimPoint(self, { x: 11, y: 10 }, { x: 0, y: 14 }, 0.5);
    expect(at).toEqual({ x: 11, y: 10 });
  });
});
