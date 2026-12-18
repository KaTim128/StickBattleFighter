import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { COLOSSEUM } from '../../../src/data/arenas/colosseum';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const R = ['inferno', 'rampage', 'necro', 'shroud', 'voltar', 'kurojin', 'aerion', 'magix'];

/**
 * Frame-cost guard (18/12/2026): a spectated 4 vs 4 costs about 5 ms of scene CPU per frame in node (update plus render, no GPU). The budget is ten times
 * that, so only a real regression (an accidental per-frame loop over everything) trips it, not a slow machine.
 */
describe('frame cost', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('a spectated 4 vs 4 stays far inside a frame budget', async () => {
    const scene = new FightArenaScene(
      COLOSSEUM,
      new Container(),
      new PlayerIntents(),
      () => ({ width: 1280, height: 720 }),
      false,
      {
        player: R[0],
        opponent: R[4],
        match: { spectate: true },
        squad: { ally: R[1]!, foe: R[5]!, more: { allies: [R[2]!, R[3]!], foes: [R[6]!, R[7]!] } },
      },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    scene.startIntro();
    for (let i = 0; i < 300; i++) {
      scenes.update(1 / 60);
      scenes.render(1, 1 / 60);
    }
    const frames = 300;
    const t0 = performance.now();
    for (let i = 0; i < frames; i++) {
      scenes.update(1 / 60);
      scenes.render(1, 1 / 60);
    }
    const perFrameMs = (performance.now() - t0) / frames;
    expect(perFrameMs).toBeLessThan(50);
    scenes.clear();
  }, 120_000);
});
