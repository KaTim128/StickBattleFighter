import { describe, expect, it } from 'vitest';
import { CARTWHEEL_HIT_S, CARTWHEEL_TURN_S, cartwheelRoll } from '../../../src/animation/cartwheel';
import { CRAZELLA_KIT } from '../../../src/data/abilities/crazella';

describe("Showstopper's cartwheel strikes downward", () => {
  const delivery = CRAZELLA_KIT.a4.delivery;
  const hits = delivery.type === 'flurry' ? delivery.hits : [];

  it('three heel blows, each landing after the legs are over her head (roll 0.5) and before they reach the floor (0.85)', () => {
    expect(hits).toHaveLength(3);
    for (const h of hits) {
      const roll = cartwheelRoll(h.atS);
      expect(roll).toBeGreaterThan(0.5);
      expect(roll).toBeLessThan(0.85);
    }
  });

  it('one blow per turn, the last (the face-first knockdown) after the second apex', () => {
    expect(hits.map((h) => Math.floor(h.atS / CARTWHEEL_TURN_S))).toEqual([0, 1, 2]);
    expect(hits[2]?.faceDown).toBe(true);
    expect(hits[2]?.atS).toBe(CARTWHEEL_HIT_S[2]);
  });

  it('the cartwheel ends before the flurry does', () => {
    expect(3 * CARTWHEEL_TURN_S).toBeLessThanOrEqual(delivery.type === 'flurry' ? delivery.durationS : 0);
  });
});
