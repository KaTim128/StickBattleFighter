import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

/** Geargrind (the player, standing still) against an Expert computer fighter. */
async function setup(at: { x: number; y: number }, foeAt: { x: number; y: number }) {
  const intents = new PlayerIntents();
  const scene = new FightArenaScene(
    { ...TRAINING_YARD, playerStart: at, dummyStart: foeAt },
    new Container(),
    intents,
    () => ({ width: 1280, height: 720 }),
    false,
    { player: 'geargrind', opponent: 'inferno', fightBack: true, difficulty: 'expert' },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  const me = scene.playerFighter;
  const ai = scene.dummyFighter;
  const run = (seconds: number, each?: () => void) => {
    for (let i = 0; i < Math.round(seconds / STEP); i++) {
      each?.();
      scenes.update(STEP);
      scenes.render(1, STEP);
    }
  };
  return { intents, scene, scenes, me, ai, run };
}

/** TD-402 (owner, 24/12/2026): the computer knows how to fight Geargrind's Siege Protocol and Laser Pylons. */
describe('AI against Geargrind', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('Siege Protocol charged within reach: it goes in and breaks the charge', async () => {
    const { intents, scene, scenes, me, run } = await setup({ x: 9, y: 10 }, { x: 12, y: 10 });
    me.combatant.stamina = 100;
    intents.pressAbility('a2');
    run(0.1);
    expect(me.caster!.cast?.def.id).toBe('siegeProtocol');
    run(1.9); // the charge is 2.4 s: broken before the shot could leave
    expect(me.caster!.cast?.def.id).not.toBe('siegeProtocol');
    expect(scene.abilities!.world.projectiles.filter((p) => p.def.id === 'siegeProtocol')).toHaveLength(0);
    scenes.clear();
  }, 60_000);

  it('Siege Protocol charged out of reach: it gets behind cover and the shot misses it', async () => {
    // A pillar at (13, 12.5) stands just off the line between the two.
    const { intents, scene, scenes, me, ai, run } = await setup({ x: 1.5, y: 11 }, { x: 15.5, y: 11 });
    me.combatant.stamina = 100;
    const hp0 = ai.combatant.hp;
    intents.pressAbility('a2');
    const track = () => {
      scene.abilities!.steerSource = () => ({ x: ai.x - me.x, y: ai.y - me.y });
    };
    run(3.2, track);
    expect(ai.combatant.hp).toBe(hp0);
    scenes.clear();
  }, 60_000);

  it('Laser Pylons: close to them, it cuts them down', async () => {
    const { scene, scenes, me, ai, run } = await setup({ x: 3, y: 10 }, { x: 17, y: 10 });
    const hp0 = ai.combatant.hp;
    me.caster!.fillMeter();
    expect(scene.abilities!.tryCast(me, 'ult')).toBeNull();
    const pylons = scene.abilities!.world.pylons;
    run(2);
    expect(pylons.pylons).toHaveLength(2);
    run(12); // they would stand for 16 s on their own
    expect(pylons.pylons.length).toBeLessThan(2);
    expect(hp0 - ai.combatant.hp, 'mostly off the laser lines').toBeLessThan(250);
    scenes.clear();
  }, 60_000);
});
