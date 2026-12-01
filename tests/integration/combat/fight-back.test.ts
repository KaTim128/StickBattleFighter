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
