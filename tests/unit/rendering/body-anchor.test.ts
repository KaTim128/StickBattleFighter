import { describe, expect, it } from 'vitest';
import { tiltedPoint } from '../../../src/rendering/body-anchor';

describe('body anchor', () => {
  it('stands at the full height when upright', () => {
    const p = tiltedPoint({ facing: 1, tilt: 0, hop: { heightM: 0 } }, 1.4);
    expect(p.neckZ).toBeCloseTo(1.4);
    expect(p.neckDx).toBeCloseTo(0);
  });
  it('lies along the floor when knocked flat, on the side the body fell', () => {
    const right = tiltedPoint({ facing: 1, tilt: Math.PI / 2, hop: { heightM: 0 } }, 1.4);
    const left = tiltedPoint({ facing: -1, tilt: Math.PI / 2, hop: { heightM: 0 } }, 1.4);
    expect(right.neckZ).toBeCloseTo(0);
    expect(Math.abs(right.neckDx)).toBeCloseTo(1.4);
    expect(left.neckDx).toBeCloseTo(-right.neckDx);
  });
});
