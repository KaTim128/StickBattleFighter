import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

describe('Bohemeth Spin Cycle holds the opponent by the leg (spec 5.5)', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('the swung fighter hangs out level from the swinger while spun; a miss spins nothing', async () => {
    const scene = new FightArenaScene(
      { ...TRAINING_YARD, props: [], interiorWalls: [], playerStart: { x: 13, y: 13 }, dummyStart: { x: 14.2, y: 13 } },
      new Container(),
      new PlayerIntents(),
      () => ({ width: 1280, height: 720 }),
      false,
      { player: 'bohemeth', opponent: 'training-dummy' },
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
    const me = scene.playerFighter;
    const foe = scene.dummyFighter;
    me.combatant.stamina = 100;
    foe.combatant.setHpForDebug(foe.combatant.stats.maxHp);
    expect(scene.abilities!.tryCast(me, 'a1', { x: foe.x, y: foe.y })).toBeNull();
    let held = false;
    for (let i = 0; i < 240 && !held; i++) {
      run(STEP);
      const s = scene.abilities!.world.spunBy(foe.name, scene.abilities!);
      held = s !== null && s.hold >= 1;
    }
    expect(held, 'attached by the leg and spinning').toBe(true);
    run(0.3);
    expect(Math.abs(foe.tilt)).toBeGreaterThan(0.6); // hanging out level, not standing upright
    scenes.clear();

    // Nobody in reach: nothing is spun.
    const far = new FightArenaScene(
      { ...TRAINING_YARD, props: [], interiorWalls: [], playerStart: { x: 13, y: 13 }, dummyStart: { x: 24, y: 13 } },
      new Container(),
      new PlayerIntents(),
      () => ({ width: 1280, height: 720 }),
      false,
      { player: 'bohemeth', opponent: 'training-dummy' },
    );
    const scenes2 = new SceneManager();
    await scenes2.switchTo(() => far);
    for (let i = 0; i < 12; i++) scenes2.update(STEP);
    far.playerFighter.combatant.stamina = 100;
    far.abilities!.tryCast(far.playerFighter, 'a1', { x: far.dummyFighter.x, y: far.dummyFighter.y });
    for (let i = 0; i < 90; i++) {
      scenes2.update(STEP);
      expect(far.abilities!.world.spinOf(far.playerFighter.name)).toBeNull();
    }
    scenes2.clear();
  }, 60_000);
});
