import { describe, expect, it } from 'vitest';
import type { AbilityPayload } from '../../../src/abilities/ability-def';
import { type AbilityHost, AbilityWorld } from '../../../src/abilities/ability-world';
import { KAHROK_KIT } from '../../../src/data/abilities/kahrok';

/** Kahrok's Acupuncture Side Dodge (owner brief 21/12/2026): a real movement that strikes only if he connects, never teleports. */
function arena(foeAt: { x: number; y: number }, wallAtX?: number) {
  const me = { id: 'me', x: 0, y: 0, radiusM: 0.3, hittable: true, team: 'a' };
  const foe = { id: 'foe', ...foeAt, radiusM: 0.3, hittable: true, team: 'b' };
  const hits: AbilityPayload[] = [];
  const steps: number[] = [];
  let vel = { x: 0, y: 0 };
  const host: AbilityHost = {
    fighters: () => [me, foe],
    hitFighter: (_c, _t, p: AbilityPayload) => {
      hits.push(p);
      return true;
    },
    hitEnvironment: () => {},
    blocked: () => null,
    position: () => ({ x: me.x, y: me.y }),
    drive: (_id, v) => {
      vel = v ?? { x: 0, y: 0 };
    },
    burnFighter: () => {},
    buff: () => {},
    emit: () => {},
    nudge: () => {},
    bind: () => {},
    summon: () => {},
  };
  const world = new AbilityWorld();
  const tick = () => {
    world.update(1 / 60, host);
    const nx = me.x + vel.x / 60;
    // a wall stops him like any floor movement
    me.x = wallAtX !== undefined && nx > wallAtX ? wallAtX : nx;
    me.y += vel.y / 60;
    steps.push(Math.hypot(vel.x, vel.y) / 60);
  };
  return { me, foe, hits, steps, world, host, tick };
}

describe('Acupuncture Side Dodge', () => {
  const def = KAHROK_KIT.a5;
  if (def?.id !== 'acupunctureStep') throw new Error('the fifth ability is the side dodge');
  it('lands its pressure-point strike once when he reaches the opponent, and goes round the side, not straight through', () => {
    const a = arena({ x: 3.5, y: 0 });
    a.world.release('me', def, { x: 3.5, y: 0 }, a.host);
    for (let i = 0; i < 45; i++) a.tick();
    expect(a.hits).toHaveLength(1);
    expect(a.hits[0]!.stunS).toBeGreaterThan(0);
    expect(Math.abs(a.me.y)).toBeGreaterThan(0.3); // he went to a flank
  });
  it('a miss deals nothing and he never moves faster than the dash (no teleport)', () => {
    const a = arena({ x: 5.8, y: 0 });
    a.world.release('me', def, { x: 5.8, y: 0 }, a.host);
    for (let i = 0; i < 45; i++) {
      a.foe.x += 0.3; // the opponent backs off as fast as he runs
      a.tick();
    }
    expect(a.hits).toHaveLength(0);
    const d = def.delivery;
    if (d.type !== 'sideStep') throw new Error('expected a side step');
    expect(Math.max(...a.steps)).toBeLessThanOrEqual(d.speedMps / 60 + 1e-6);
  });
  it('a wall in the way stops him (driven movement only)', () => {
    const a = arena({ x: 5, y: 0 }, 1.5);
    a.world.release('me', def, { x: 5, y: 0 }, a.host);
    for (let i = 0; i < 45; i++) a.tick();
    expect(a.me.x).toBeLessThanOrEqual(1.5);
  });
});
