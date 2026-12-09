import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { AERION_KIT } from '../../../src/data/abilities/aerion';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

async function setup() {
  const scene = new FightArenaScene(
    TRAINING_YARD,
    new Container(),
    new PlayerIntents(),
    () => ({ width: 1280, height: 720 }),
    false,
    { player: 'aerion' },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  const run = (s: number) => {
    for (let i = 0; i < Math.round(s / STEP); i++) {
      scenes.update(STEP);
      scenes.render(1, STEP);
    }
  };
  run(3.5);
  return { scene, scenes, run, p: scene.playerFighter, d: scene.dummyFighter };
}

/** B7 sound slots: the charge-up and melee-miss events are real, replaceable sound ids. */
describe('ability sound slots', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('plays the charge-up sound once when a long wind-up starts', async () => {
    const { scene, scenes, run, p, d } = await setup();
    expect(AERION_KIT.ult.castS).toBeGreaterThanOrEqual(0.3);
    d.placeAt({ x: p.x + 6, y: p.y });
    p.caster!.fillMeter();
    scene.drainSoundCues();
    expect(scene.abilities?.tryCast(p, 'ult', { x: d.x, y: d.y })).toBeNull();
    run(AERION_KIT.ult.castS * 0.9);
    const heard = scene.drainSoundCues().filter((c) => c.id === 'ability-charge');
    expect(heard).toHaveLength(1);
    scenes.clear();
  }, 60_000);
});
