import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TUTORIAL_ZONE } from '../../../src/data/arenas/tutorial-zone';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

describe('the Tutorial Zone as an arena (owner, 18/12/2026)', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('any fighter picks up a sandbag from a corner bay and throws it; the pillars stay put', async () => {
    const intents = new PlayerIntents();
    // Stand just north of the south-east bay's top sandbag, the dummy out on the open floor.
    const arena = { ...TUTORIAL_ZONE, playerStart: { x: 26.6, y: 16.4 }, dummyStart: { x: 22, y: 12.5 } };
    const scene = new FightArenaScene(arena, new Container(), intents, () => ({ width: 1280, height: 720 }), false, {
      player: 'inferno',
    });
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    const run = (s: number) => {
      for (let i = 0; i < Math.round(s / STEP); i++) {
        scenes.update(STEP);
        scenes.render(1, STEP);
      }
    };
    run(0.1);
    expect(scene.player.utility).toBe('pickup');
    intents.interactPress();
    run(STEP * 2);
    intents.interactRelease();
    for (let i = 0; i < 120 && scene.player.lifting; i++) run(STEP);
    expect(scene.player.carrying).toBe('sandbag');
    intents.interactPress();
    run(STEP * 2);
    intents.interactRelease();
    for (let i = 0; i < 120 && scene.player.carrying !== null; i++) run(STEP);
    expect(scene.player.carrying).toBeNull();
    const pillars = scene.propStates.filter((p) => p.kind === 'training-pillar');
    expect(pillars.length).toBe(6);
    for (const p of pillars)
      expect(
        TUTORIAL_ZONE.props.some((q) => q.kind === 'training-pillar' && Math.hypot(q.x - p.x, q.y - p.y) < 0.01),
      ).toBe(true);
    scenes.clear();
  }, 30_000);
});
