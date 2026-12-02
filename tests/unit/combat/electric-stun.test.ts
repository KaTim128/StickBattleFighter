import { describe, expect, it } from 'vitest';
import { ELECTRIC_STUN, electricStage } from '../../../src/data/combat/electric-stun';

// Owner, 02/12/2026: the Static bar is much slower (stage 5 at 950 electrical damage, was 240) and the paralysis chance follows the bar.
describe('Voltar Static stages (spec 5.6, slowed 02/12/2026)', () => {
  it('the five stages begin at 0, 120, 320, 600 and 950 electrical damage, each gap longer than the last', () => {
    expect(ELECTRIC_STUN.stageAt).toEqual([0, 120, 320, 600, 950]);
    const gaps = ELECTRIC_STUN.stageAt.slice(1).map((v, i) => v - ELECTRIC_STUN.stageAt[i]!);
    for (let i = 1; i < gaps.length; i++) expect(gaps[i]!).toBeGreaterThan(gaps[i - 1]!);
    expect(electricStage(119).stage).toBe(1);
    expect(electricStage(120).stage).toBe(2);
    expect(electricStage(949).stage).toBe(4);
    expect(electricStage(950).stage).toBe(5);
    expect(electricStage(99999)).toMatchObject({ stage: 5, chance: 0.3, progress: 1 });
  });

  it('stage 5 takes several times more hits than before (a 35-damage hit: 7 before, 28 now)', () => {
    const hits = (target: number) => Math.ceil(target / 35);
    expect(hits(ELECTRIC_STUN.stageAt[4]!)).toBeGreaterThanOrEqual(25);
  });

  it('the paralysis chance is the stage value at its start and rises smoothly with the bar, never falling', () => {
    expect(electricStage(0).chance).toBeCloseTo(0.04, 6);
    expect(electricStage(120).chance).toBeCloseTo(0.09, 6);
    expect(electricStage(320).chance).toBeCloseTo(0.15, 6);
    expect(electricStage(600).chance).toBeCloseTo(0.22, 6);
    expect(electricStage(950).chance).toBeCloseTo(0.3, 6);
    expect(electricStage(60).chance).toBeCloseTo(0.065, 6); // half way through stage 1
    let last = 0;
    for (let d = 0; d <= 1200; d += 10) {
      const c = electricStage(d).chance;
      expect(c).toBeGreaterThanOrEqual(last);
      last = c;
    }
  });

  it('shows progress to the next stage', () => {
    expect(electricStage(60).progress).toBeCloseTo(0.5, 5);
    expect(electricStage(120 + (320 - 120) / 4).progress).toBeCloseTo(0.25, 5);
  });
});
