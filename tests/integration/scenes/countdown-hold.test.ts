import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FIGHT_INTRO, FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

/** Owner, 23/12/2026: the count does not begin before its voice is ready, so the 3 is never lost. */
describe('a held countdown', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('stays before the 3, fighters locked, until released, then keeps its one-second steps', async () => {
    const scene = new FightArenaScene(TRAINING_YARD, new Container(), new PlayerIntents(), () => ({
      width: 1280,
      height: 720,
    }));
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    const run = (s: number) => {
      for (let i = 0; i < Math.round(s / STEP); i++) scenes.update(STEP);
    };
    scene.startIntro();
    scene.holdIntro();
    run(3);
    scene.catchUpCountdown(2);
    expect(scene.introState).toEqual({ t: 0, phase: 'lead-in' });
    scene.releaseIntro();
    run(FIGHT_INTRO.threeAtS + 0.05);
    expect(scene.introState?.phase).toBe('three');
    run(1);
    expect(scene.introState?.phase).toBe('two');
    scenes.clear();
  });
});
