import { beforeAll, describe, expect, it } from 'vitest';
import type { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { FightSim } from '../../../src/online/fight-sim';
import type { InputFrame } from '../../../src/online/protocol';
import type { FightSnapshot } from '../../../src/online/snapshot';
import { initPhysics } from '../../../src/physics/physics-world';

/** The Spiritual Monk online (owner, 26/12/2026): the server owns his bubble and his spirits, and tells both screens about them and whom he is moving. */
describe('online: the Spiritual Monk', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('moves the king, not the monk, says so in the snapshot, hands back on the fourth button and clears both when the bubble breaks', async () => {
    const sim = await FightSim.create({
      arena: 'colosseum',
      seats: [{ fighter: 'spiritualmonk' }, { fighter: 'inferno' }],
    });
    const { playerFighter: me } = (sim as unknown as { scene: FightArenaScene }).scene;
    let last: FightSnapshot | null = null;
    const run = (s: number) => {
      for (let i = 0; i < s * 60; i++) for (const snap of sim.advance(1 / 60)) last = snap;
    };
    const mine = () => last!.fighters[0]!;
    let seq = 0;
    const input = (over: Partial<InputFrame>) =>
      sim.input(0, { seq: ++seq, mx: 0, my: 0, melee: false, sprint: false, press: [], ...over } as InputFrame);
    run(6); // past the countdown
    expect(mine().wd).toBeUndefined();
    me.caster!.fillMeter();
    input({ press: ['ult'] });
    run(1.4);
    expect(mine().sp).toHaveLength(1);
    expect(mine().wd).toBe(100);
    expect(mine().kh).toBeDefined();
    const monkX = me.x;
    const before = JSON.stringify(mine().sp![0]);
    input({ mx: 0, my: 1 });
    run(0.6);
    input({});
    expect(me.x).toBeCloseTo(monkX, 3);
    expect(JSON.stringify(mine().sp![0])).not.toBe(before);
    input({ press: ['a4'] });
    run(0.3);
    expect(mine().kh).toBeUndefined();
    expect(mine().sp).toHaveLength(1);
    input({ press: ['ult'] });
    run(0.3);
    expect(mine().kh).toBeDefined();
    me.combatant.receive({ baseDamage: 500, attackerPower: 1, heavy: false, fromFront: true, critRoll: 1 });
    run(0.5);
    expect(mine().sp ?? []).toHaveLength(0);
    expect(mine().wd).toBeUndefined();
    expect(mine().kh).toBeUndefined();
    sim.dispose();
  }, 60_000);
});
