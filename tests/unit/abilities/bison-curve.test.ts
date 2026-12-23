import { describe, expect, it } from 'vitest';
import type { AbilityPayload } from '../../../src/abilities/ability-def';
import { type AbilityHost, AbilityWorld } from '../../../src/abilities/ability-world';
import { KAHROK_KIT } from '../../../src/data/abilities/kahrok';

/** Owner (23/12/2026): the bison charges a curve it commits to, instead of following its opponent like a missile. */
function setup() {
  const me = { id: 'me', x: 0, y: 0, radiusM: 0.3, hittable: true, team: 'a' };
  const foe = { id: 'foe', x: 14, y: 0, radiusM: 0.3, hittable: true, team: 'b', feetM: 0 };
  let hits = 0;
  const host: AbilityHost = {
    fighters: () => [me, foe],
    hitFighter: (_c, _t, _p: AbilityPayload) => ++hits > 0,
    hitEnvironment: () => {},
    blocked: () => null,
    position: () => ({ x: me.x, y: me.y }),
    drive: () => {},
    burnFighter: () => {},
    buff: () => {},
    emit: () => {},
    nudge: () => {},
    bind: () => {},
    summon: () => {},
  };
  const world = new AbilityWorld();
  world.release('me', KAHROK_KIT.ult, { x: 14, y: 0 }, host);
  const bull = () => world.ink.bulls[0]!;
  const step = () => world.update(1 / 60, host);
  const until = (done: () => boolean, maxS = 8) => {
    for (let i = 0; i < maxS * 60 && !done(); i++) step();
    expect(done()).toBe(true);
  };
  return { foe, bull, step, until, hits: () => hits };
}

const d = KAHROK_KIT.ult.delivery;
if (d.type !== 'bull' || !d.curve) throw new Error('expected a curving bull');
const curve = d.curve;

describe('Ancient Bison curved charge', () => {
  it('shows its arc before it runs, bulging off the straight line and ending on the mark', () => {
    const a = setup();
    a.until(() => a.bull().arc.locked);
    expect(a.bull().phase).toBe('paw');
    const chord = Math.atan2(a.foe.y - a.bull().y, a.foe.x - a.bull().x);
    expect(Math.abs(a.bull().heading - chord)).toBeGreaterThan(0.4);
    expect(a.bull().arc.curvature).not.toBe(0);
    const heading = a.bull().heading;
    a.foe.y = 5; // too late to re-aim
    a.until(() => a.bull().phase === 'charge');
    expect(a.bull().heading).toBeCloseTo(heading);
  });

  it('lands on an opponent who stands still', () => {
    const a = setup();
    a.until(() => a.hits() > 0, 5);
    expect(a.bull().arc.correctedRad).toBeLessThan(0.03);
  });

  it('misses one who steps off the line, correcting only a little', () => {
    const a = setup();
    a.until(() => a.bull().phase === 'charge');
    a.foe.y = 5;
    a.until(() => a.bull().phase !== 'charge', 4);
    expect(a.hits()).toBe(0);
    expect(a.bull().arc.correctedRad).toBeLessThanOrEqual(curve.correctRad + 1e-9);
  });

  it('after a miss runs on along its curve, slows, then walks round before lining up again: never an instant reversal', () => {
    const a = setup();
    a.until(() => a.bull().phase === 'charge');
    a.foe.y = 6;
    a.foe.x = 6;
    const seen: string[] = [];
    let last = a.bull().heading;
    let worst = 0;
    for (let i = 0; i < 6 * 60; i++) {
      a.step();
      const b = a.bull();
      if (b.phase !== seen.at(-1)) seen.push(b.phase);
      // At a run the body swings no faster than its arc and its small correction allow.
      if (b.phase === 'charge' || b.phase === 'slow') worst = Math.max(worst, Math.abs(b.heading - last) * 60);
      last = b.heading;
      if (seen.length >= 5) break;
    }
    expect(seen.slice(0, 5)).toEqual(['charge', 'slow', 'turn', 'paw', 'charge']);
    expect(worst).toBeLessThan(d.speedMps / curve.minRadiusM + curve.correctRadPerS + 0.05);
  });

  it('can be jumped', () => {
    const a = setup();
    a.foe.feetM = curve.jumpOverM + 0.1;
    a.until(() => a.bull().phase === 'slow', 6);
    expect(a.hits()).toBe(0);
  });
});
