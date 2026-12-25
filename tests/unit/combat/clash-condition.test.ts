import { describe, expect, it } from 'vitest';
import { type ConditionInput, clashCondition, extraTaps, STEADY } from '../../../src/combat/clash-condition';
import { simulateClashes } from '../../../src/combat/clash-sim';
import { CLASH_MODEL } from '../../../src/data/combat/clash-model';
import { clashDifficulty } from '../../../src/interface/clash-hud';

const FRESH: ConditionInput = { health: 1, power: 1, speed: 1, guard: 1, blind: false, hurting: false };
const of = (c: Partial<ConditionInput>) => clashCondition({ ...FRESH, ...c });
const WORST = of({ health: 0, power: 0.2, speed: 0.2, guard: 0.2, blind: true, hurting: true });
const BEST = of({ power: 3, speed: 2, guard: 3 });

describe('a clash depends on the shape the fighters are in (owner, 26/12/2026)', () => {
  it('a healthy fighter with nothing on him is as strong as ever', () => {
    expect(clashCondition(FRESH)).toEqual(STEADY);
    expect(of({ health: 0.7 }).factor).toBe(1);
  });

  it('low health costs more the lower it is; weakness costs and raised power helps; each is named', () => {
    expect(of({ health: 0.1 }).factor).toBeLessThan(of({ health: 0.4 }).factor);
    expect(of({ health: 0.4 }).factor).toBeLessThan(1);
    expect(of({ power: 0.7 }).factor).toBeLessThan(1);
    expect(of({ power: 1.3 }).factor).toBeGreaterThan(1);
    expect(of({ health: 0.1, power: 0.7, blind: true, hurting: true }).lines.map((l) => l.text)).toEqual([
      'Low HP',
      'Weakened',
      'Blinded',
      'In pain',
    ]);
    expect(of({ power: 1.3 }).lines.map((l) => l.text)).toEqual(['Power up']);
  });

  it('everything together never comes to more than the limit', () => {
    expect(WORST.factor).toBeCloseTo(1 - CLASH_MODEL.condition.limit, 9);
    expect(BEST.factor).toBeLessThanOrEqual(1 + CLASH_MODEL.condition.limit);
    expect(extraTaps(WORST, BEST)).toBeLessThan(0.5);
  });

  it('bad shape loses more often, but still wins its share; the very worst is not hopeless either', () => {
    const wins = (a: number, b: number) => {
      const r = simulateClashes({ factor: a, tapRate: 6.5 }, { factor: b, tapRate: 6.5 }, 600, 7);
      return { a: r.winsA / r.runs, b: r.winsB / r.runs };
    };
    const even = wins(1, 1);
    const tired = wins(of({ health: 0.15 }).factor, 1);
    const weak = wins(of({ health: 0.15, power: 0.75 }).factor, 1);
    expect(Math.abs(even.a - even.b)).toBeLessThan(0.1);
    expect(tired.a).toBeLessThan(even.a);
    expect(weak.a).toBeLessThan(tired.a);
    expect(tired.a).toBeGreaterThan(0.15);
    expect(weak.a).toBeGreaterThan(0.03);
    expect(weak.b).toBeLessThan(0.95);
  });

  it('the HUD says how many more or fewer taps it takes', () => {
    expect(clashDifficulty(0.142)).toEqual({ text: 'HARDER: 14% MORE TAPS', kind: 'hard' });
    expect(clashDifficulty(-0.09)).toEqual({ text: 'EASIER: 9% FEWER TAPS', kind: 'easy' });
    expect(clashDifficulty(0.004).text).toBe('');
  });
});
