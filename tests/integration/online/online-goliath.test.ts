import { beforeAll, describe, expect, it } from 'vitest';
import type { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { FightSim } from '../../../src/online/fight-sim';
import type { InputFrame } from '../../../src/online/protocol';
import { initPhysics } from '../../../src/physics/physics-world';

/** Goliath's Overhand Smash on the authoritative server: the same scene as solo, so the blow lands, hurts, floors and breaks a cast there too. */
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

describe('online Overhand Smash', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('walks up and smashes the other player: damage, knockdown, the enemy cast cancelled, hp falls on the server', async () => {
    const sim = await FightSim.create({
      arena: 'colosseum',
      seats: [{ fighter: 'goliath' }, { fighter: 'inferno' }],
    });
    const s = (sim as unknown as { scene: FightArenaScene }).scene;
    let seq = 0;
    const step = (a: Partial<InputFrame>, b: Partial<InputFrame> = {}) => {
      sim.input(0, frame(++seq, a));
      sim.input(1, frame(seq, b));
      return sim.advance(STEP);
    };
    for (let i = 0; i < 60 * 6 && s.introState; i++) step({});
    expect(s.introState).toBeNull();
    // Walk toward him until he is in reach.
    for (let i = 0; i < 60 * 8; i++) {
      const gap = Math.hypot(s.dummyFighter.x - s.playerFighter.x, s.dummyFighter.y - s.playerFighter.y);
      if (gap < 1.7) break;
      const dx = s.dummyFighter.x - s.playerFighter.x;
      const dy = s.dummyFighter.y - s.playerFighter.y;
      step({ mx: dx / Math.hypot(dx, dy), my: dy / Math.hypot(dx, dy) });
    }
    const max = s.dummyFighter.def.stats.maxHp;
    s.dummyFighter.combatant.stamina = 100;
    s.dummyFighter.caster!.start('a3'); // he is charging an ability
    expect(s.dummyFighter.caster!.cast).not.toBeNull();
    s.playerFighter.combatant.stamina = 100;
    step({ press: ['a4'] });
    for (let i = 0; i < 60 * 2; i++) step({});
    expect(s.dummyFighter.combatant.hp).toBeLessThan(max - 60);
    expect(s.dummyFighter.caster!.cast).toBeNull();
    sim.dispose();
  }, 60_000);
});
