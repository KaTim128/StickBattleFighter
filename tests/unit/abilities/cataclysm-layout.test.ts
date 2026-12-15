import { describe, expect, it } from 'vitest';
import type { CataclysmDelivery } from '../../../src/abilities/ability-def';
import { cataclysmLayout } from '../../../src/abilities/stone-world';
import { QUARRION_KIT } from '../../../src/data/abilities/quarrion';

const d = QUARRION_KIT.ult.delivery as CataclysmDelivery;
const BODY_M = 0.2; // half a body's radius: the strike reaches a body whose centre is this far past the pillar's edge

function dice(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a * 1664525 + 1013904223) >>> 0;
    return a / 4294967296;
  };
}

describe('Tectonic Cataclysm layout: no safe spot inside the circle', () => {
  for (const seed of [1, 2, 3, 17, 99, 12345]) {
    it(`every point of the circle is within a pillar's reach (seed ${seed})`, () => {
      const spots = cataclysmLayout(d, dice(seed));
      expect(spots).toHaveLength(d.pillars);
      let worst = 0;
      for (let r = 0; r <= d.radiusM; r += 0.1) {
        for (let a = 0; a < Math.PI * 2; a += 0.04) {
          const x = Math.cos(a) * r;
          const y = Math.sin(a) * r;
          const big = r <= d.finalRadiusM + BODY_M;
          const near = spots.some((s) => Math.hypot(s.x - x, s.y - y) <= d.pillarRadiusM + BODY_M);
          if (!big && !near) worst = Math.max(worst, r);
        }
      }
      expect(worst, 'a spot no pillar reaches').toBe(0);
    });
  }

  it('the order and turn differ from cast to cast, but a cast always gives the same spots', () => {
    const a = cataclysmLayout(d, dice(5));
    const b = cataclysmLayout(d, dice(5));
    const c = cataclysmLayout(d, dice(6));
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
  });

  it('every pillar stands inside the circle, so someone outside it is never struck', () => {
    for (const s of cataclysmLayout(d, dice(8))) expect(Math.hypot(s.x, s.y) - d.pillarRadiusM).toBeLessThan(d.radiusM);
  });
});
