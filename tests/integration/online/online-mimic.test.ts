import { beforeAll, describe, expect, it } from 'vitest';
import type { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { FightSim } from '../../../src/online/fight-sim';
import type { InputFrame } from '../../../src/online/protocol';
import type { FightSnapshot } from '../../../src/online/snapshot';
import { initPhysics } from '../../../src/physics/physics-world';

/** Mimic online (owner brief 24/12/2026): the server runs the forms from the players' presses and every snapshot says what shape he is in. */
describe('online: Mimic', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  async function fight() {
    const sim = await FightSim.create({ arena: 'colosseum', seats: [{ fighter: 'mimic' }, { fighter: 'inferno' }] });
    const scene = (sim as unknown as { scene: FightArenaScene }).scene;
    let last: FightSnapshot | null = null;
    const run = (s: number) => {
      for (let i = 0; i < s * 60; i++) for (const snap of sim.advance(1 / 60)) last = snap;
    };
    run(6); // past the countdown
    let seq = 0;
    const press = (slot: 'a2' | 'ult') =>
      sim.input(0, { seq: ++seq, mx: 0, my: 0, melee: false, sprint: false, press: [slot] } as InputFrame);
    return { sim, scene, run, press, snap: () => last!.fighters[0]! };
  }

  it('sends the animal he is, and drops it once he is himself again', async () => {
    const t = await fight();
    // Health and time are whatever is configured (the owner's saved values included).
    const form = t.scene.playerFighter.caster!.def('a2').delivery as { hp: number; durationS: number };
    t.press('a2');
    t.run(1.2);
    expect(t.snap().bs?.[0]).toBe('pantherForm');
    expect(t.snap().bs?.[5]).toBe(form.hp);
    expect(t.snap().hp).toBe(700);
    expect(t.snap().fc?.length).toBe(7);
    t.run(form.durationS + 1);
    expect(t.snap().bs).toBeUndefined();
    t.sim.dispose();
  }, 60_000);

  it('sends the stolen persona with its time and shield', async () => {
    const t = await fight();
    t.scene.playerFighter.caster!.fillMeter();
    t.press('ult');
    t.run(1);
    const [left, shield] = t.snap().pe!;
    expect(left).toBeGreaterThan(10);
    expect(left).toBeLessThan(12);
    expect(shield).toBeGreaterThan(0);
    expect(t.scene.playerFighter.def.id).toBe('inferno');
    t.run(12);
    expect(t.snap().pe).toBeUndefined();
    expect(t.scene.playerFighter.def.id).toBe('mimic');
    t.sim.dispose();
  }, 60_000);
});
