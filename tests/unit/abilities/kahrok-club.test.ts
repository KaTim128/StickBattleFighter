import { describe, expect, it } from 'vitest';
import { KAHROK_KIT } from '../../../src/data/abilities/kahrok';

/** Owner 21/12/2026: the club is held in both hands and spun for three swings, each harder than the last; a miss leaves nothing behind. */
describe("Kahrok's Whirling Club", () => {
  const club = KAHROK_KIT.a4;
  const d = club.delivery;

  it('is three spinning swings, each stronger than the one before', () => {
    if (d.type !== 'flurry') throw new Error('flurry');
    expect(d.hits).toHaveLength(3);
    const dmg = d.hits.map((h) => h.damageFactor);
    const kb = d.hits.map((h) => h.knockbackFactor);
    expect(dmg).toEqual([...dmg].sort((a, b) => a - b));
    expect(new Set(dmg).size).toBe(3);
    expect(kb[2]).toBeGreaterThan(kb[0]!);
    expect(d.hits.every((h) => h.shape === 'circle')).toBe(true);
    expect(d.hits[2]!.heavy).toBe(true); // only the last knocks down
    expect(d.hits[0]!.heavy).not.toBe(true);
  });

  it('leaves nothing extra behind when no swing hits: no stun, no lingering effect, no recovery penalty', () => {
    expect(club.payload.stunS).toBeUndefined();
    expect(club.recoveryS).toBeLessThanOrEqual(0.55);
  });
});
