import { describe, expect, it } from 'vitest';
import { type AbilityHost, AbilityWorld } from '../../../src/abilities/ability-world';
import { KAHROK_KIT } from '../../../src/data/abilities/kahrok';

/** Owner (22/12/2026): the bison charges in from beyond the map, fading in as it crosses the edge; it never comes up out of the floor. */
const SIZE = { w: 30, h: 20 };
const delivery = KAHROK_KIT.ult.delivery;
if (delivery.type !== 'bull' || !delivery.arrive) throw new Error('the Ancient Bison arrives from outside');

function cast(at: { x: number; y: number }, foeAt: { x: number; y: number }) {
  const me = { id: 'me', ...at, radiusM: 0.3, hittable: true, team: 'a' };
  const foe = { id: 'foe', ...foeAt, radiusM: 0.3, hittable: true, team: 'b' };
  const hits: number[] = [];
  const effects: string[] = [];
  let t = 0;
  const host: AbilityHost = {
    fighters: () => [me, foe],
    hitFighter: () => hits.push(t) > 0,
    hitEnvironment: () => {},
    blocked: () => null,
    bounds: () => SIZE,
    position: () => ({ x: me.x, y: me.y }),
    drive: () => {},
    burnFighter: () => {},
    buff: () => {},
    emit: (e) => effects.push(e.vfx),
    nudge: () => {},
    bind: () => {},
    summon: () => {},
  };
  const world = new AbilityWorld();
  world.release('me', KAHROK_KIT.ult, foeAt, host);
  const step = () => {
    t += 1 / 60;
    world.update(1 / 60, host);
  };
  return { world, step, hits, effects, bull: () => world.ink.bulls[0]! };
}

/** How far inside the map a point is, metres (negative outside). */
const inside = (p: { x: number; y: number }) => Math.min(p.x, p.y, SIZE.w - p.x, SIZE.h - p.y);

describe('Ancient Bison arrival', () => {
  it.each([
    ['west', { x: 4, y: 10 }],
    ['east', { x: 26, y: 10 }],
    ['north', { x: 15, y: 3 }],
    ['south', { x: 15, y: 17 }],
  ])('comes in from beyond the %s edge, unseen at first and solid once inside', (_side, at) => {
    const a = cast(at, { x: 15, y: 10 });
    const b = a.bull();
    expect(inside(b)).toBeLessThan(-4);
    expect(b.shown).toBe(0);
    let last = 0;
    let lastPos = { x: b.x, y: b.y };
    while (b.phase === 'form') {
      a.step();
      expect(b.shown).toBeGreaterThanOrEqual(last);
      expect(Math.hypot(b.x - lastPos.x, b.y - lastPos.y)).toBeLessThan(0.3); // no jump, no teleport
      // Solid only once its whole body is inside; unseen while wholly outside.
      if (inside(b) >= 1.7) expect(b.shown).toBe(1);
      if (inside(b) <= -1.7) expect(b.shown).toBe(0);
      last = b.shown;
      lastPos = { x: b.x, y: b.y };
    }
    expect(b.phase).toBe('paw');
    expect(b.shown).toBe(1);
    expect(inside(b)).toBeCloseTo(delivery.arrive!.insideM, 1);
    expect(a.effects).not.toContain('ink-bull-rise'); // nothing bursts up from the floor
  });

  it('is harmless while entering and charges as before once inside', () => {
    const a = cast({ x: 4, y: 10 }, { x: 15, y: 10 });
    while (a.bull().phase !== 'charge') a.step();
    expect(a.hits).toHaveLength(0);
    for (let i = 0; i < 180; i++) a.step();
    expect(a.hits.length).toBeGreaterThan(0);
  });
});
