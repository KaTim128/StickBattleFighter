import { beforeAll, describe, expect, it } from 'vitest';
import type { AbilityPayload } from '../../../src/abilities/ability-def';
import { type AbilityHost, AbilityWorld } from '../../../src/abilities/ability-world';
import { NavGrid } from '../../../src/ai/nav-grid';
import { KAHROK_KIT } from '../../../src/data/abilities/kahrok';
import { initPhysics, PhysicsWorld } from '../../../src/physics/physics-world';

/** Owner (22/12/2026): the bison must not get stuck: it finds its way round what it cannot leap. Run against the real physics and walking map. */
describe('Ancient Bison round a wall', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('goes round a long partition between it and its target, without grinding against it', () => {
    const world = new PhysicsWorld();
    // A partition 0.1 m thick and 10 m long across the way, with an open end at the bottom.
    world.addPropBody({ position: { x: 10, y: 6 }, halfExtents: { x: 0.05, y: 5 }, massKg: 200 });
    world.step(1 / 60);
    const nav = new NavGrid(20, 16, 0.5);
    nav.rebuild((at) => !world.isFree(at, 0.55, true, 'leap'));
    const me = { id: 'me', x: 4, y: 6, radiusM: 0.3, hittable: true, team: 'a' };
    const foe = { id: 'foe', x: 16, y: 6, radiusM: 0.3, hittable: true, team: 'b' };
    let hits = 0;
    let bumps = 0;
    const ray = (a: { x: number; y: number }, b: { x: number; y: number }, leap: boolean) =>
      world.castWorldRay(a, b, true, false, leap ? 'leap' : undefined)?.fraction ?? null;
    const host: AbilityHost = {
      fighters: () => [me, foe],
      hitFighter: (_c, _t, _p: AbilityPayload) => ++hits > 0,
      hitEnvironment: () => {},
      blocked: (a, b) => ray(a, b, false),
      blockedLeaping: (a, b) => ray(a, b, true),
      route: (a, b) => (nav.clearLine(a, b) ? null : (nav.path(a, b)?.[0] ?? null)),
      position: () => ({ x: me.x, y: me.y }),
      drive: () => {},
      burnFighter: () => {},
      buff: () => {},
      emit: (e) => {
        if (e.kind === 'impact' && e.vfx === 'ink-splash') bumps++;
      },
      nudge: () => {},
      bind: () => {},
      summon: () => {},
    };
    const abilities = new AbilityWorld();
    abilities.release('me', KAHROK_KIT.ult, { x: 7, y: 6 }, host);
    for (let i = 0; i < 8 * 60 && hits === 0; i++) abilities.update(1 / 60, host);
    expect(hits).toBeGreaterThan(0);
    expect(bumps).toBeLessThanOrEqual(1);
  });
});
