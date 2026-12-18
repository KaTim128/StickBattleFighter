import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { COLOSSEUM } from '../../../src/data/arenas/colosseum';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

async function build(opts: ConstructorParameters<typeof FightArenaScene>[5]) {
  const scene = new FightArenaScene(
    COLOSSEUM,
    new Container(),
    new PlayerIntents(),
    () => ({ width: 1280, height: 720 }),
    false,
    opts,
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  const run = (s: number) => {
    for (let i = 0; i < Math.round(s / STEP); i++) {
      scenes.update(STEP);
      scenes.render(1, STEP);
    }
  };
  return { scene, scenes, run };
}

/** Owner, 18/12/2026: the same fighter may stand on either team, any number of times, in 1v1, 2v2 and 4v4. */
describe('duplicate fighters in team battles', () => {
  vi.setConfig({ testTimeout: 120_000 }); // real fights, and CI machines are slower than this one
  beforeAll(async () => {
    await initPhysics();
  });

  it('a 1 vs 1 mirror match (the same fighter on both sides) fights and tells the sides apart', async () => {
    const { scene, scenes, run } = await build({ player: 'rampage', opponent: 'rampage' });
    scene.startIntro();
    run(10);
    expect(scene.playerFighter.def.id).toBe(scene.dummyFighter.def.id);
    expect(scene.playerFighter.team).not.toBe(scene.dummyFighter.team);
    scenes.clear();
  });

  it('a 2 vs 2 of four identical fighters has four separate, living fighters, two on a side, that all fight', async () => {
    const { scene, scenes, run } = await build({
      player: 'inferno',
      opponent: 'inferno',
      match: { spectate: false },
      squad: { ally: 'inferno', foe: 'inferno' },
    });
    scene.startIntro();
    run(20);
    const all = [scene.playerFighter, scene.dummyFighter, ...scene.squad];
    expect(all).toHaveLength(4);
    expect(all.filter((f) => f.team === scene.playerFighter.team)).toHaveLength(2);
    expect(new Set(all.map((f) => f.name)).size).toBe(4); // each its own fighter, never merged by sharing a character
    expect(all.some((f) => f.combatant.hp < f.combatant.stats.maxHp)).toBe(true);
    scenes.clear();
  });

  it('a 4 vs 4 of eight identical fighters keeps eight separate fighters, four a side, drawn and fighting', async () => {
    const { scene, scenes, run } = await build({
      player: 'rampage',
      opponent: 'rampage',
      match: { spectate: false },
      squad: {
        ally: 'rampage',
        foe: 'rampage',
        more: { allies: ['rampage', 'rampage'], foes: ['rampage', 'rampage'] },
      },
    });
    scene.startIntro();
    run(20);
    const all = [scene.playerFighter, scene.dummyFighter, ...scene.squad];
    expect(all).toHaveLength(8);
    expect(new Set(all.map((f) => f.name)).size).toBe(8);
    expect(all.filter((f) => f.team === scene.playerFighter.team)).toHaveLength(4);
    for (const f of all) expect(f.view).toBeTruthy();
    expect(all.some((f) => f.combatant.hp < f.combatant.stats.maxHp)).toBe(true);
    scenes.clear();
  });
});
