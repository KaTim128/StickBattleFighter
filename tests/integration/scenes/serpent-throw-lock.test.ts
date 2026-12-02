import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import type { ArenaLayout } from '../../../src/data/arenas/arena-layout';
import { OFFICE } from '../../../src/data/arenas/office';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;
const ROOM: ArenaLayout = {
  ...OFFICE,
  id: 'lock-room',
  widthM: 14,
  heightM: 8,
  windows: [],
  floorZones: [],
  interiorWalls: [],
  doors: [],
  props: [{ kind: 'office-chair', x: 4.2, y: 4 }],
  playerStart: { x: 3.4, y: 4 },
  dummyStart: { x: 8.5, y: 4 },
};

describe('Kurojin Serpent item-throw lock (spec 5.5, D7: the wrapped fighter only)', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('a wrapped fighter cannot pick up or throw; it can again as soon as the wrap ends', async () => {
    const intents = new PlayerIntents();
    const scene = new FightArenaScene(ROOM, new Container(), intents, () => ({ width: 1280, height: 720 }), false, {
      player: 'base-stickman',
    });
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    const run = (s: number) => {
      for (let i = 0; i < Math.round(s / STEP); i++) {
        scenes.update(STEP);
        scenes.render(1, STEP);
      }
    };
    const tap = () => {
      intents.interactPress();
      run(STEP * 2);
      intents.interactRelease();
      run(STEP * 2);
    };
    run(0.2);
    scene.abilities!.bind(scene.playerFighter.name, 1.5); // the Serpent wraps him
    expect(scene.playerFighter.combatant.bound).toBe(true);
    tap();
    run(0.5);
    expect(scene.player.carrying, 'no pickup while wrapped').toBeNull();
    run(1.6); // the wrap runs out
    expect(scene.playerFighter.combatant.bound).toBe(false);
    run(0.3);
    tap();
    expect(scene.player.carrying, 'item handling is back').toBe('office-chair');
    // Wrapped again while carrying: it falls, and nothing is thrown.
    run(1.2);
    scene.abilities!.bind(scene.playerFighter.name, 1);
    run(0.1);
    expect(scene.player.carrying).toBeNull();
    scenes.clear();
  }, 60_000);
});
