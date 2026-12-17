import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

/** Owner, 02/12/2026: nothing reaches through a wall, however transparent it is drawn. */
describe('a wall between two fighters stops close-range hits', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  async function setup(withWall: boolean, gapM = 1.6) {
    const scene = new FightArenaScene(
      { ...TRAINING_YARD, props: [], interiorWalls: withWall ? [{ x0: 14.9, y0: 5, x1: 15.1, y1: 15 }] : [] },
      new Container(),
      new PlayerIntents(),
      () => ({ width: 1280, height: 720 }),
      false,
      { player: 'inferno', opponent: 'training-dummy', difficulty: 'normal', fightBack: false },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    for (let i = 0; i < 60 * 6; i++) scenes.update(1 / 60);
    scene.playerFighter.placeAt({ x: 15 - gapM / 2, y: 10 });
    scene.dummyFighter.placeAt({ x: 15 + gapM / 2, y: 10 });
    for (let i = 0; i < 30; i++) scenes.update(1 / 60);
    return { scene, scenes };
  }
  const blow = { damage: 80, knockbackMps: 3, heavy: false, strength: 400, impact: 'knuckle-light' as const };

  it('an ability blow lands with open floor between them and does nothing with a wall between them', async () => {
    const open = await setup(false);
    const hp0 = open.scene.dummyFighter.combatant.hp;
    expect(
      open.scene.abilities!.hitFighter(open.scene.playerFighter.name, open.scene.dummyFighter.name, blow, {
        x: 1,
        y: 0,
      }),
    ).toBe(true);
    expect(open.scene.dummyFighter.combatant.hp).toBeLessThan(hp0);
    open.scenes.clear();

    const walled = await setup(true);
    const hp1 = walled.scene.dummyFighter.combatant.hp;
    expect(
      walled.scene.abilities!.hitFighter(walled.scene.playerFighter.name, walled.scene.dummyFighter.name, blow, {
        x: 1,
        y: 0,
      }),
    ).toBe(false);
    expect(walled.scene.dummyFighter.combatant.hp).toBe(hp1);
    walled.scenes.clear();
  }, 60_000);

  it('a melee punch does not land through the wall either, but does once the wall is out of the way', async () => {
    for (const withWall of [true, false]) {
      const { scene, scenes } = await setup(withWall);
      const p = scene.playerFighter;
      const d = scene.dummyFighter;
      const hp0 = d.combatant.hp;
      const intents = (scene as unknown as { intents: PlayerIntents }).intents;
      for (let i = 0; i < 60 * 4; i++) {
        p.faceToward(1, 0);
        if (i % 15 === 0) intents.pressMelee();
        scenes.update(1 / 60);
      }
      if (withWall) expect(d.combatant.hp).toBe(hp0);
      else expect(d.combatant.hp).toBeLessThan(hp0);
      scenes.clear();
    }
  }, 120_000);

  it('a wide ability from the far side of a wall, up to 8 m away, does nothing; with the floor open it lands', async () => {
    for (const withWall of [true, false]) {
      const { scene, scenes } = await setup(withWall, 8);
      const d = scene.dummyFighter;
      const hp0 = d.combatant.hp;
      const landed = scene.abilities!.hitFighter(scene.playerFighter.name, d.name, blow, { x: 1, y: 0 });
      expect(landed).toBe(!withWall);
      if (withWall) expect(d.combatant.hp).toBe(hp0);
      else expect(d.combatant.hp).toBeLessThan(hp0);
      scenes.clear();
    }
  }, 120_000);

  it('a wall that is drawn faded still blocks the blow: the fade is presentation only', async () => {
    const { scene, scenes } = await setup(true, 3);
    // Render every frame while both fighters stand beside the wall, so the occlusion fader runs fully.
    for (let i = 0; i < 90; i++) {
      scenes.update(1 / 60);
      scenes.render(1, 1 / 60);
    }
    const d = scene.dummyFighter;
    const hp0 = d.combatant.hp;
    expect(scene.abilities!.hitFighter(scene.playerFighter.name, d.name, blow, { x: 1, y: 0 })).toBe(false);
    expect(d.combatant.hp).toBe(hp0);
    scenes.clear();
  }, 60_000);
});
