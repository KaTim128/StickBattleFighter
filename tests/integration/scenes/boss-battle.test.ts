import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { BOSS_AURA_COLOUR, BOSS_RULES } from '../../../src/data/modes/boss-rules';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

async function setup(boss: boolean) {
  const scene = new FightArenaScene(
    TRAINING_YARD,
    new Container(),
    new PlayerIntents(),
    () => ({ width: 1280, height: 720 }),
    false,
    { player: 'inferno', opponent: 'rampage', match: { spectate: false }, boss },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  for (let i = 0; i < 12; i++) {
    scenes.update(1 / 60);
    scenes.render(1, 1 / 60);
  }
  return scene;
}

type Entity = {
  def: { sizeScale?: number; stats: { maxHp: number }; movement: { maxSpeedMps: number } };
  view?: { aura: { colour: number } | null };
};

describe('Boss Battle in the arena', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('the opponent is a large, slower, tougher boss with a red aura; the player is a normal fighter', async () => {
    const plain = (await setup(false)) as unknown as { dummyFighter: Entity; playerFighter: Entity };
    const boss = (await setup(true)) as unknown as { dummyFighter: Entity; playerFighter: Entity };
    expect(boss.dummyFighter.def.sizeScale).toBeCloseTo(
      (plain.dummyFighter.def.sizeScale ?? 1) * BOSS_RULES.sizeMultiplier,
      10,
    );
    expect(boss.dummyFighter.def.stats.maxHp).toBeGreaterThan(plain.dummyFighter.def.stats.maxHp);
    expect(boss.dummyFighter.def.movement.maxSpeedMps).toBeLessThan(plain.dummyFighter.def.movement.maxSpeedMps);
    expect(boss.dummyFighter.view?.aura?.colour).toBe(BOSS_AURA_COLOUR);
    expect(plain.dummyFighter.view?.aura).toBeNull();
    expect(boss.playerFighter.def.stats.maxHp).toBe(plain.playerFighter.def.stats.maxHp);
    expect(boss.playerFighter.view?.aura).toBeNull();
  });
});
