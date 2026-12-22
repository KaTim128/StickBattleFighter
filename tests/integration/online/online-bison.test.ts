import { beforeAll, describe, expect, it } from 'vitest';
import type { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { FightSim } from '../../../src/online/fight-sim';
import type { InputFrame } from '../../../src/online/protocol';
import { initPhysics } from '../../../src/physics/physics-world';

/** Call of the Ancients on the authoritative server: the same entrance from beyond the map as solo, then the same charge and damage. */
const STEP = 1 / 60;
const frame = (seq: number, over: Partial<InputFrame> = {}): InputFrame => ({
  seq,
  mx: 0,
  my: 0,
  melee: false,
  sprint: false,
  press: [],
  ...over,
});

describe('online Call of the Ancients', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('runs the bison in from outside on the server and it hurts the other player', async () => {
    const sim = await FightSim.create({ arena: 'colosseum', seats: [{ fighter: 'kahrok' }, { fighter: 'inferno' }] });
    const s = (sim as unknown as { scene: FightArenaScene }).scene;
    let seq = 0;
    const step = (a: Partial<InputFrame> = {}) => {
      sim.input(0, frame(++seq, a));
      sim.input(1, frame(seq));
      sim.advance(STEP);
    };
    for (let i = 0; i < 60 * 6 && s.introState; i++) step();
    s.playerFighter.caster!.fillMeter();
    step({ press: ['ult'] });
    const bulls = s.abilities!.world.ink.bulls;
    for (let i = 0; i < 90 && bulls.length === 0; i++) step();
    expect(bulls).toHaveLength(1);
    expect(bulls[0]!.shown).toBeLessThan(0.2);
    const hp = s.dummyFighter.combatant.hp;
    for (let i = 0; i < 60 * 8 && s.dummyFighter.combatant.hp >= hp; i++) step();
    expect(bulls[0]!.shown).toBe(1);
    expect(s.dummyFighter.combatant.hp).toBeLessThan(hp);
    sim.dispose();
  }, 60_000);
});
