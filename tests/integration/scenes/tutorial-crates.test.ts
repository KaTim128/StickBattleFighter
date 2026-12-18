import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TUTORIAL_YARD } from '../../../src/data/tutorial-fighter';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

/** Owner, 04/12/2026: the tutorial has real crates to pick up and throw. */
describe('tutorial crates', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('three wooden crates stand on the tutorial mat and Inferno can pick one up and throw it', async () => {
    const intents = new PlayerIntents();
    const scene = new FightArenaScene(
      TUTORIAL_YARD,
      new Container(),
      intents,
      () => ({ width: 1280, height: 720 }),
      false,
      {
        player: 'inferno',
        fightBack: false,
      },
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
    // The tutorial's own three crates stand on the sparring mat near the start; the Tutorial Zone keeps two more in a corner bay (TD-311).
    const crates = scene.props!.props.filter(
      (p) =>
        p.kind.label === 'Practice crate' &&
        p.placement.x > 9 &&
        p.placement.x < 21 &&
        p.placement.y > 5 &&
        p.placement.y < 15,
    );
    expect(crates).toHaveLength(3);
    const f = scene.playerFighter;
    f.placeAt({ x: 13.1, y: 9 });
    f.faceToward(-1, 0);
    run(0.3);
    expect(f.carrying).toBeNull();
    intents.interactPress();
    run(0.1);
    intents.interactRelease();
    run(1.2);
    expect(f.carrying).not.toBeNull();
    intents.interactPress();
    run(0.1);
    intents.interactRelease();
    run(0.5);
    expect(f.carrying).toBeNull();
    scenes.clear();
  }, 60_000);
});
