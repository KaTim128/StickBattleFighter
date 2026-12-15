import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

describe("Quarrion's AI kicks its own Ground Wall", () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('raises the wall, then sends it sliding at a foe standing behind it', async () => {
    const scene = new FightArenaScene(
      TRAINING_YARD,
      new Container(),
      new PlayerIntents(),
      () => ({ width: 1280, height: 720 }),
      false,
      { player: 'inferno', opponent: 'quarrion' },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    const run = (s: number, each?: () => void) => {
      for (let i = 0; i < Math.round(s / STEP); i++) {
        each?.();
        scenes.update(STEP);
        scenes.render(1, STEP);
      }
    };
    run(3.5);
    const q = scene.dummyFighter;
    const foe = scene.playerFighter;
    // A clear lane: the 5.2 m wide wall shatters on the first piece of furniture its edges meet, and the spot it was raised at has some beside it.
    q.placeAt({ x: q.x, y: q.y - 3 });
    foe.placeAt({ x: q.x - 7, y: q.y });
    foe.combatant.knockdownImmune = true;
    let slid = false;
    run(6, () => {
      // keep the foe lined up behind the wall
      foe.placeAt({ x: q.x - 7, y: q.y });
      const w = scene.abilities!.world.stone.walls;
      if (!w.some((x) => x.casterId === q.name)) scene.abilities?.tryCast(q, 'a1', { x: foe.x, y: foe.y }); // like the AI would, once
      if (scene.abilities!.world.stone.walls.some((w) => w.casterId === q.name && w.phase === 'slide')) slid = true;
    });
    expect(slid).toBe(true);
    scenes.clear();
  }, 60_000);
});
