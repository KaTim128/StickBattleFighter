import { describe, expect, it } from 'vitest';
import { ELECTRIC_STUN, electricStage } from '../../../src/data/combat/electric-stun';

describe('Voltar electric stun stages (spec 5.6)', () => {
  it('chances are exactly 5, 10, 15, 20 and 25 % for stages 1 to 5, capped at stage 5', () => {
    const at = (d: number) => electricStage(d);
    expect(at(0)).toMatchObject({ stage: 1, chance: 0.05 });
    expect(at(ELECTRIC_STUN.damagePerStage)).toMatchObject({ stage: 2, chance: 0.1 });
    expect(at(2 * ELECTRIC_STUN.damagePerStage)).toMatchObject({ stage: 3, chance: 0.15 });
    expect(at(3 * ELECTRIC_STUN.damagePerStage)).toMatchObject({ stage: 4, chance: 0.2 });
    expect(at(4 * ELECTRIC_STUN.damagePerStage)).toMatchObject({ stage: 5, chance: 0.25 });
    expect(at(99999)).toMatchObject({ stage: 5, chance: 0.25, progress: 1 });
  });

  it('shows progress to the next stage', () => {
    expect(electricStage(ELECTRIC_STUN.damagePerStage / 2).progress).toBeCloseTo(0.5, 5);
  });
});
