import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

async function play(dummyActive: boolean, seconds: number) {
  const scene = new FightArenaScene(
    TRAINING_YARD,
    new Container(),
    new PlayerIntents(),
    () => ({ width: 1280, height: 720 }),
    false,
    {
      player: 'inferno',
      dummyActive,
    },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  const d = scene.dummyFighter;
  const start = { x: d.x, y: d.y };
  let travelled = 0;
  let last = { ...start };
  for (let i = 0; i < seconds / STEP; i++) {
    scenes.update(STEP);
    scenes.render(1, STEP);
    travelled += Math.hypot(d.x - last.x, d.y - last.y);
    last = { x: d.x, y: d.y };
  }
  const out = {
    travelled,
    playerHp: scene.playerFighter.combatant.hp,
    maxHp: scene.playerFighter.combatant.stats.maxHp,
    noCaster: !d.caster,
  };
  scenes.clear();
  return out;
}

/** Open Zone "Moving dummy" (owner, 02/12/2026): the training dummy walks around the arena and fights. */
describe('Open Zone moving dummy', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('stands still and never hits by default', async () => {
    const r = await play(false, 8);
    expect(r.noCaster).toBe(true);
    expect(r.travelled).toBeLessThan(0.2);
    expect(r.playerHp).toBe(r.maxHp);
  }, 30_000);

  it('walks around the arena and hits the player when the toggle is on', async () => {
    const r = await play(true, 10);
    expect(r.noCaster).toBe(true);
    expect(r.travelled).toBeGreaterThan(3);
    expect(r.playerHp).toBeLessThan(r.maxHp);
  }, 30_000);
});
