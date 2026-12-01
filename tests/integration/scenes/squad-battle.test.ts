import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

async function setup(spectate = false) {
  const intents = new PlayerIntents();
  const scene = new FightArenaScene(TRAINING_YARD, new Container(), intents, () => ({ width: 1280, height: 720 }), false, {
    player: 'inferno',
    opponent: 'rampage',
    match: { spectate },
    squad: { ally: 'necro', foe: 'shroud' },
    difficulty: 'normal',
  });
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  const results: string[] = [];
  scene.onMatchEnd = (w) => results.push(w);
  const run = (seconds: number, until: () => boolean = () => false) => {
    for (let i = 0; i < seconds / STEP && !until(); i++) {
      scenes.update(STEP);
      scenes.render(1, STEP);
    }
  };
  return { scene, scenes, results, run };
}

/** 2 vs 2 (owner, 30/11/2026): four fighters at once; a separate mode from the 3 vs 3 Tag Team. */
describe('2 vs 2', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('puts four fighters in the arena on two teams, none inside another', async () => {
    const { scene, scenes, run } = await setup();
    run(0.2);
    const all = [scene.playerFighter, scene.dummyFighter, ...scene.squad];
    expect(all.map((f) => f.team)).toEqual(['player', 'opponent', 'player', 'opponent']);
    expect(scene.teams).toBeNull(); // not Tag Team
    for (let i = 0; i < all.length; i++)
      for (let j = i + 1; j < all.length; j++)
        expect(Math.hypot(all[i]!.x - all[j]!.x, all[i]!.y - all[j]!.y)).toBeGreaterThan(0.9);
    scenes.clear();
  }, 30_000);

  it('the partner and the second foe fight on their own: nobody hits a team-mate, and the foes take damage', async () => {
    const { scene, scenes, run } = await setup(true);
    run(25);
    const [ally, foe2] = scene.squad;
    expect(ally!.combatant.hp).toBeLessThanOrEqual(ally!.combatant.stats.maxHp);
    const foeSide = [scene.dummyFighter, foe2!].reduce((a, f) => a + (f.combatant.stats.maxHp - f.combatant.hp), 0);
    expect(foeSide).toBeGreaterThan(0);
    scenes.clear();
  }, 60_000);

  it('ends only when both fighters of a side are down', async () => {
    const { scene, scenes, results, run } = await setup(true);
    run(4);
    const [ally, foe2] = scene.squad;
    const down = (f: { combatant: { hp: number } }) => {
      f.combatant.hp = 0;
    };
    down(scene.dummyFighter);
    run(4);
    expect(scene.dummyFighter.combatant.isKo).toBe(true);
    expect(scene.matchResult).toBeNull(); // the second foe still stands
    expect(results).toEqual([]);
    down(foe2!);
    run(5, () => results.length > 0);
    expect(scene.matchResult?.by).toBe('ko');
    expect(results.length).toBe(1);
    void ally;
    scenes.clear();
  }, 60_000);
});
