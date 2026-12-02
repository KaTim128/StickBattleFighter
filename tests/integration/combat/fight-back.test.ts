import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

async function run(fightBack: boolean): Promise<number> {
  const scene = new FightArenaScene(
    { ...TRAINING_YARD, props: [], interiorWalls: [] },
    new Container(),
    new PlayerIntents(),
    () => ({ width: 1280, height: 720 }),
    false,
    { player: 'inferno', opponent: 'shroud', difficulty: 'hard', fightBack },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  for (let i = 0; i < 60 * 14; i++) scenes.update(1 / 60);
  const lost = scene.playerFighter.combatant.stats.maxHp - scene.playerFighter.combatant.hp;
  scenes.clear();
  return lost;
}

describe('Open Zone Fight Back (spec 7.6)', () => {
  beforeAll(async () => {
    await initPhysics();
  });
  it('ON: the AI fighter attacks the player; OFF: it never starts an attack', async () => {
    expect(await run(true)).toBeGreaterThan(0);
    expect(await run(false)).toBe(0);
  }, 120_000);
});

/** One Open Zone toggle (owner, 02/12/2026): ON, any opponent moves and fights; OFF, it stands still and passive; flipping it takes effect at once. */
describe('Open Zone opponent toggle', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  async function setup(opponent: string, fightBack: boolean) {
    const scene = new FightArenaScene(
      { ...TRAINING_YARD, props: [], interiorWalls: [] },
      new Container(),
      new PlayerIntents(),
      () => ({ width: 1280, height: 720 }),
      false,
      { player: 'inferno', opponent, difficulty: 'hard', fightBack, dummyActive: fightBack },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    // Past the intro.
    for (let i = 0; i < 60 * 6; i++) scenes.update(1 / 60);
    return { scene, scenes };
  }
  const travelled = (scene: FightArenaScene, seconds: number, scenes: SceneManager): number => {
    const o = scene.dummyFighter;
    const x0 = o.x;
    const y0 = o.y;
    let far = 0;
    for (let i = 0; i < 60 * seconds; i++) {
      scenes.update(1 / 60);
      far = Math.max(far, Math.hypot(o.x - x0, o.y - y0));
    }
    return far;
  };

  it('OFF: a fighter opponent and the dummy both stay where they are; ON: they move', async () => {
    for (const opponent of ['training-dummy', 'shroud']) {
      const off = await setup(opponent, false);
      expect(travelled(off.scene, 6, off.scenes), `${opponent} off`).toBeLessThan(0.3);
      off.scenes.clear();
      const on = await setup(opponent, true);
      expect(travelled(on.scene, 6, on.scenes), `${opponent} on`).toBeGreaterThan(1);
      on.scenes.clear();
    }
  }, 240_000);

  it('flipping it mid-fight takes effect at once, both ways', async () => {
    const { scene, scenes } = await setup('shroud', true);
    expect(travelled(scene, 3, scenes)).toBeGreaterThan(0.5);
    scene.setOpponentActive(false);
    for (let i = 0; i < 30; i++) scenes.update(1 / 60); // let it settle
    expect(travelled(scene, 3, scenes)).toBeLessThan(0.3);
    scene.setOpponentActive(true);
    expect(travelled(scene, 4, scenes)).toBeGreaterThan(0.5);
    scenes.clear();
  }, 120_000);

  it('the two fighters start far enough apart that neither can attack at once', async () => {
    const scene = new FightArenaScene(
      { ...TRAINING_YARD, props: [], interiorWalls: [] },
      new Container(),
      new PlayerIntents(),
      () => ({ width: 1280, height: 720 }),
      false,
      { player: 'inferno', opponent: 'training-dummy', difficulty: 'normal' },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    // The training yard's floor is 30 x 20 m; a big arena like the Colosseum has room for the full 7.5 m (see FIGHT_START_GAP_M).
    expect(
      Math.hypot(scene.dummyFighter.x - scene.playerFighter.x, scene.dummyFighter.y - scene.playerFighter.y),
    ).toBeGreaterThan(4.9);
    scenes.clear();
  });
});
