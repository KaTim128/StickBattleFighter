import { beforeAll, describe, expect, it } from 'vitest';
import { PROP_KINDS, type PropKind } from '../../../src/data/objects/props';
import { initPhysics, PhysicsWorld } from '../../../src/physics/physics-world';

/** Owner (22/12/2026): the fallen lamp post lies on the ground: shots fly over it, bodies and blows still meet it. */
describe('shots over flat furniture', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  const lamp = (low: boolean) => {
    const world = new PhysicsWorld();
    const body = world.addPropBody({ position: { x: 10, y: 10 }, halfExtents: { x: 0.3, y: 2.2 }, massKg: 180, low });
    world.step(1 / 60);
    return { world, body, from: { x: 5, y: 10 }, to: { x: 15, y: 10 } };
  };

  it('the fallen lamp is marked flat and the standing one is not', () => {
    expect((PROP_KINDS['fallen-lamp'] as PropKind).shotsPassOver).toBe(true);
    expect((PROP_KINDS['street-lamp'] as PropKind).shotsPassOver).toBeUndefined();
  });

  it('a shot passes over it, while a body still cannot', () => {
    const t = lamp(true);
    expect(t.world.castWorldRay(t.from, t.to, true, true)).toBeNull();
    expect(t.world.castWorldRay(t.from, t.to)).not.toBeNull();
    expect(t.world.isFree({ x: 10, y: 10 }, 0.3)).toBe(false);
  });

  it('a standing obstacle still stops the shot', () => {
    const t = lamp(false);
    expect(t.world.castWorldRay(t.from, t.to, true, true)).not.toBeNull();
  });
});

/** Owner (22/12/2026): a leaping beast clears small furniture only. */
describe('leaping furniture', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('a leap passes over small furniture and is stopped by the rest', () => {
    for (const hurdle of [true, false]) {
      const world = new PhysicsWorld();
      world.addPropBody({ position: { x: 10, y: 10 }, halfExtents: { x: 0.4, y: 0.4 }, massKg: 30, hurdle });
      world.step(1 / 60);
      const ray = world.castWorldRay({ x: 5, y: 10 }, { x: 15, y: 10 }, true, false, 'leap');
      expect(ray === null).toBe(hurdle);
      expect(world.castWorldRay({ x: 5, y: 10 }, { x: 15, y: 10 })).not.toBeNull();
    }
  });
});
