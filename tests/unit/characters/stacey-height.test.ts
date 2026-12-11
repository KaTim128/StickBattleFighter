import { describe, expect, it } from 'vitest';
import crazella from '../../../src/data/characters/crazella/character.json';
import { STACEY_HEEL_M } from '../../../src/rendering/premium-model';

/** Owner 13/12/2026: the heels add height, so the legs shrink and her standing height stays exactly the same. */
describe('Stacey heels keep her standing height', () => {
  it('legs plus heel equal the original 0.84 m leg length', () => {
    const bones = (crazella as { rig: { bones: Record<string, number> } }).rig.bones;
    expect(bones.thigh! + bones.shin! + STACEY_HEEL_M).toBeCloseTo(0.84, 6);
  });
});
