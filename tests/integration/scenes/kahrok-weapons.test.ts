import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { KAHROK_KIT } from '../../../src/data/abilities/kahrok';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

/** Kahrok in the real fight scene, the training dummy `gap` metres to his right (rendered every frame so the held weapons are drawn). */
async function setup(gap: number) {
  const intents = new PlayerIntents();
  const scene = new FightArenaScene(
    { ...TRAINING_YARD, playerStart: { x: 10, y: 13 }, dummyStart: { x: 10 + gap, y: 13 } },
    new Container(),
    intents,
    () => ({ width: 1280, height: 720 }),
    false,
    { player: 'kahrok', opponent: 'training-dummy' },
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
  return { intents, scene, run, me: scene.playerFighter, foe: scene.dummyFighter };
}

describe('Kahrok weapons in the fight scene (owner, 21/12/2026)', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('holds the tomahawk by default', async () => {
    const { me } = await setup(6);
    expect(me.def.effects.held).toBe('tomahawk');
    expect(me.view?.castItem ?? null).toBeNull(); // no ability item: the default held weapon shows
  });

  it('the boomerang is in his hand for the throw, leaves it on release, and is back in it after a clean catch', async () => {
    // Far beyond its range, so the throw meets nobody and comes back.
    const { intents, run, me, scene } = await setup(14);
    intents.pressAbility('a1');
    run(KAHROK_KIT.a1.castS * 0.6);
    expect(me.view?.castItem).toBe('boomerang');
    run(KAHROK_KIT.a1.castS * 0.4 + 0.1);
    // Released: one boomerang in the air and none left in the hand (regression: it was drawn in both).
    expect(scene.abilities!.world.projectiles.length).toBe(1);
    expect(me.view?.castItem ?? null).toBeNull();
    let caught = false;
    for (let i = 0; i < 180 && !caught; i++) {
      run(STEP);
      caught = scene.abilities!.world.projectiles.length === 0;
    }
    expect(caught).toBe(true);
    run(STEP); // the catch reaches the caster on the next step
    expect(me.view?.castItem).toBe('boomerang'); // the catch
    expect(me.caster!.cooldown('a1')).toBeLessThanOrEqual(1);
  });
});
