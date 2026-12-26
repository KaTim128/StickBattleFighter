import { beforeAll, describe, expect, it } from 'vitest';
import type { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { FightSim } from '../../../src/online/fight-sim';
import type { InputFrame } from '../../../src/online/protocol';
import type { FightSnapshot } from '../../../src/online/snapshot';
import { initPhysics } from '../../../src/physics/physics-world';

/** The Spiritual Monk online (owner, 26/12/2026): the server owns his barrier and his spirits, and tells both screens about them. */
describe('online: the Spiritual Monk', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('sends the Monkey King in the snapshot, takes the send order, and clears him when the barrier breaks', async () => {
    const sim = await FightSim.create({
      arena: 'colosseum',
      seats: [{ fighter: 'spiritualmonk' }, { fighter: 'inferno' }],
    });
    const scene = (sim as unknown as { scene: FightArenaScene }).scene;
    let last: FightSnapshot | null = null;
    const run = (s: number) => {
      for (let i = 0; i < s * 60; i++) for (const snap of sim.advance(1 / 60)) last = snap;
    };
    const spirits = () => last!.fighters[0]!.sp ?? [];
    let seq = 0;
    const press = () =>
      sim.input(0, { seq: ++seq, mx: 0, my: 0, melee: false, sprint: false, press: ['a1'] } as InputFrame);
    run(6); // past the countdown
    press();
    run(1.4);
    expect(spirits()).toHaveLength(1);
    const cost = scene.playerFighter.combatant.stamina;
    press();
    run(0.2);
    expect(spirits()).toHaveLength(1);
    expect(scene.playerFighter.combatant.stamina).toBeGreaterThanOrEqual(cost);
    scene.playerFighter.combatant.receive({
      baseDamage: 60,
      attackerPower: 1,
      heavy: false,
      fromFront: true,
      critRoll: 1,
    });
    run(0.5);
    expect(spirits()).toHaveLength(0);
    sim.dispose();
  }, 60_000);
});
