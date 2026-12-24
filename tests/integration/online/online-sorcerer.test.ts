import { beforeAll, describe, expect, it } from 'vitest';
import type { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { FightSim } from '../../../src/online/fight-sim';
import type { InputFrame } from '../../../src/online/protocol';
import type { FightSnapshot } from '../../../src/online/snapshot';
import { initPhysics } from '../../../src/physics/physics-world';

/** The Sorcerer online (owner, 24/12/2026): the server casts from the players' inputs, so the second press that lets a charge go travels like any press. */
describe('online: the Sorcerer', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('charges on one press and lets go on the next, for both screens to replay', async () => {
    const sim = await FightSim.create({ arena: 'colosseum', seats: [{ fighter: 'sorcerer' }, { fighter: 'inferno' }] });
    const scene = (sim as unknown as { scene: FightArenaScene }).scene;
    let last: FightSnapshot | null = null;
    const run = (s: number) => {
      for (let i = 0; i < s * 60; i++) for (const snap of sim.advance(1 / 60)) last = snap;
    };
    run(6); // past the countdown
    const me = scene.playerFighter;
    const foe = scene.dummyFighter;
    me.body!.setTranslation({ x: foe.x - 4, y: foe.y }, true);
    run(0.1);
    let seq = 0;
    const press = () =>
      sim.input(0, { seq: ++seq, mx: 0, my: 0, melee: false, sprint: false, press: ['a3'] } as InputFrame);
    press();
    run(0.8);
    expect(me.caster!.cast?.phase).toBe('windup');
    press();
    run(0.1);
    expect(me.caster!.cast?.phase).not.toBe('windup');
    expect(sim.takeRelay(0).filter((f) => f.press.includes('a3'))).toHaveLength(2);
    run(1.5);
    expect(last!.fighters[1]!.hp).toBeLessThan(foe.combatant.stats.maxHp);
    sim.dispose();
  }, 60_000);
});
