import { beforeAll, describe, expect, it } from 'vitest';
import type { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { FightSim } from '../../../src/online/fight-sim';
import type { FightSnapshot } from '../../../src/online/snapshot';
import { initPhysics } from '../../../src/physics/physics-world';

/** Grand Illusion, Nerve Lock and Dead Arm are decided by the server and sent to every screen (owner, 24/12/2026). */
describe('online: illusions and weakenings reach the snapshot', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('sends the lock time, the cooldown tax and a running Grand Illusion', async () => {
    const sim = await FightSim.create({ arena: 'colosseum', seats: [{ fighter: 'magix' }, { fighter: 'puncture' }] });
    // The test reaches into the server's own scene to start the effects without playing a whole fight.
    const scene = (sim as unknown as { scene: FightArenaScene }).scene;
    let last: FightSnapshot | null = null;
    const run = (s: number) => {
      for (let i = 0; i < s * 60; i++) for (const snap of sim.advance(1 / 60)) last = snap;
    };
    run(6); // past the countdown
    const me = scene.playerFighter;
    me.caster!.sealAbilities(10);
    me.caster!.taxCooldowns(1.4);
    run(0.2);
    expect(last!.fighters[0]!.nl).toBeGreaterThan(9);
    expect(last!.fighters[0]!.da).toBeCloseTo(1.4, 5);
    expect(last!.fighters[1]!.nl).toBeUndefined();
    me.caster!.fillMeter();
    me.combatant.stamina = 100;
    const foe = scene.dummyFighter;
    me.body!.setTranslation({ x: foe.x - 2, y: foe.y }, true); // within the illusion's reach
    run(0.1);
    scene.abilities!.tryCast(me, 'ult');
    run(1.5);
    expect(last!.ill).toHaveLength(1);
    sim.dispose();
  }, 60_000);
});
