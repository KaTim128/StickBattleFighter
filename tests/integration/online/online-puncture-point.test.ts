import { beforeAll, describe, expect, it } from 'vitest';
import type { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { FightSim } from '../../../src/online/fight-sim';
import type { InputFrame } from '../../../src/online/protocol';
import type { FightSnapshot } from '../../../src/online/snapshot';
import { initPhysics } from '../../../src/physics/physics-world';

/** Puncture Point online (owner brief 24/12/2026): the server lands the injection and every snapshot says how long the lock has left and that it is total. */
describe('online: Puncture Point', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('sends the hit, the damage and the full lock, and lifts it after 12 s', async () => {
    const sim = await FightSim.create({ arena: 'colosseum', seats: [{ fighter: 'puncture' }, { fighter: 'inferno' }] });
    const scene = (sim as unknown as { scene: FightArenaScene }).scene;
    let last: FightSnapshot | null = null;
    const run = (s: number) => {
      for (let i = 0; i < s * 60; i++) for (const snap of sim.advance(1 / 60)) last = snap;
    };
    run(6); // past the countdown
    const me = scene.playerFighter;
    const foe = scene.dummyFighter;
    me.body!.setTranslation({ x: foe.x - 3, y: foe.y }, true);
    run(0.1);
    const hp = foe.combatant.hp;
    me.caster!.fillMeter();
    sim.input(0, { seq: 1, mx: 0, my: 0, melee: false, sprint: false, press: ['ult'] } as InputFrame);
    run(1);
    const hit = last!.fighters[1]!;
    expect(hit.hp).toBeLessThan(hp);
    expect(hit.nu).toBe(1);
    expect(hit.nl).toBeGreaterThan(11);
    run(14); // hit pauses only add to the wait
    expect(last!.fighters[1]!.nl).toBeUndefined();
    expect(last!.fighters[1]!.nu).toBeUndefined();
    sim.dispose();
  }, 60_000);
});
