import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

/** Owner (22/12/2026): the net holds its catch and stops guarding and normal attacks, but never abilities or the ultimate. */
describe("Hunter's Net in the real scene", () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('a netted fighter cannot move, jump, guard or attack, and can still cast every ability and the ultimate', async () => {
    const scene = new FightArenaScene(
      { ...TRAINING_YARD, playerStart: { x: 13, y: 13 }, dummyStart: { x: 16, y: 13 } },
      new Container(),
      new PlayerIntents(),
      () => ({ width: 1280, height: 720 }),
      false,
      { player: 'kahrok', opponent: 'kenshiro', fightBack: false },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    const run = (s: number) => {
      for (let i = 0; i < Math.round(s / STEP); i++) {
        scenes.update(STEP);
        scenes.render(1, STEP);
      }
    };
    run(0.2);
    scene.abilities!.tryCast(scene.playerFighter, 'a2');
    run(1.2);
    const foe = scene.dummyFighter;
    const c = foe.combatant;
    expect(c.netted).toBe(true);
    c.setGuard(true);
    expect(c.state).not.toBe('guarding');
    expect(c.tryDodge()).toBe(false);
    foe.combo.press({ airborne: false, falling: false, forward: false });
    run(STEP);
    expect(foe.combo.attack).toBeNull();
    foe.caster!.fillMeter();
    c.stamina = 100;
    const slots = ['a1', 'a2', 'a3', 'a4', 'ult'] as const;
    const refused = slots.filter(
      (s) => foe.caster!.check(s, { canAct: c.canAct, airborne: false, stamina: 100 }) !== null,
    );
    expect(refused).toEqual([]);
    const x = foe.x;
    // A travelling ability is accepted too, and leaves him where the net has him.
    expect(scene.abilities!.tryCast(foe, 'a4')).toBeNull();
    run(0.6);
    expect(foe.x).toBeCloseTo(x, 2);
    run(3);
    expect(c.netted).toBe(false);
    c.setGuard(true);
    expect(c.state).toBe('guarding');
    scenes.clear();
  }, 60_000);
});
