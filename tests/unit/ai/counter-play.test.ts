import { describe, expect, it } from 'vitest';
import { type ChargedShot, planAgainstCharge } from '../../../src/ai/counter-play';

const me = { x: 0, y: 0 };
const base: ChargedShot = { x: 8, y: 0, leftS: 2, speedMps: 6, covered: false, coverSpot: { x: 0, y: 2 } };

describe('planAgainstCharge (owner, 24/12/2026)', () => {
  it('rushes him when there is time to reach him and break it', () => {
    expect(planAgainstCharge(me, 1.2, { ...base, x: 4 }).kind).toBe('rush');
  });
  it('otherwise runs for cover, or stays put when already covered', () => {
    expect(planAgainstCharge(me, 1.2, { ...base, leftS: 0.8 })).toEqual({ kind: 'hide', x: 0, y: 2 });
    expect(planAgainstCharge(me, 1.2, { ...base, leftS: 0.8, covered: true }).kind).toBe('hold');
  });
  it('with no cover in reach steps aside, and dodges only as the shot leaves', () => {
    const open = { ...base, coverSpot: null };
    expect(planAgainstCharge(me, 1.2, { ...open, leftS: 0.8 })).toEqual({ kind: 'sidestep', dodge: false });
    expect(planAgainstCharge(me, 1.2, { ...open, leftS: 0.1 })).toEqual({ kind: 'sidestep', dodge: true });
  });
});
