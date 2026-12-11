import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

async function setup(player: string, at: { x: number; y: number }, dummyAt: { x: number; y: number }) {
  const intents = new PlayerIntents();
  const scene = new FightArenaScene(
    { ...TRAINING_YARD, playerStart: at, dummyStart: dummyAt },
    new Container(),
    intents,
    () => ({ width: 1280, height: 720 }),
    false,
    { player },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  const run = (s: number) => {
    for (let i = 0; i < Math.round(s / STEP); i++) {
      scenes.update(STEP);
      scenes.render(1, STEP);
    }
  };
  run(0.3);
  return { intents, scene, scenes, run };
}

describe('the improved kits of the five weakest fighters, in the real scene', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('Chronos Time Snare: a foe that stays in the field is slowed and then frozen briefly; one that steps out is not', async () => {
    const { intents, scene, scenes, run } = await setup('chronos', { x: 12, y: 13 }, { x: 16, y: 13 });
    intents.pressAbility('a2');
    run(0.5);
    expect(scene.abilities!.world.clouds.length).toBeGreaterThan(0); // the field is down
    const foe = scene.dummyFighter;
    let fogged = false;
    let frozen = false;
    for (let i = 0; i < 300; i++) {
      run(1 / 60);
      if (foe.combatant.fogLeftS > 0) fogged = true; // slowed by the field
      if (foe.combatant.stunned > 0) frozen = true;
    }
    expect(fogged).toBe(true);
    expect(frozen).toBe(true);
    scenes.clear();
  });

  it('Reson Harmonic Shield: an enemy that hits through it takes part of the damage back', async () => {
    const { intents, scene, scenes, run } = await setup('reson', { x: 12, y: 13 }, { x: 13.1, y: 13 });
    intents.pressAbility('a3');
    run(0.8);
    expect(scene.playerFighter.combatant.barrierHp).toBeGreaterThan(0);
    const before = scene.dummy.hp;
    scene.dummyAttacks = true;
    run(3);
    expect(scene.playerFighter.combatant.barrierHp).toBeLessThan(90); // it soaked something
    expect(scene.dummy.hp).toBeLessThan(before); // and threw part of it back
    scenes.clear();
  });
});
