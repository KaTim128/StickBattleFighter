import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { COLOSSEUM } from '../../../src/data/arenas/colosseum';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;
const ROSTER = ['inferno', 'rampage', 'necro', 'shroud', 'voltar', 'kurojin', 'aerion', 'magix'];

async function four(spectate: boolean) {
  const intents = new PlayerIntents();
  const scene = new FightArenaScene(COLOSSEUM, new Container(), intents, () => ({ width: 1280, height: 720 }), false, {
    player: ROSTER[0],
    opponent: ROSTER[4],
    match: { spectate },
    squad: {
      ally: ROSTER[1]!,
      foe: ROSTER[5]!,
      more: { allies: [ROSTER[2]!, ROSTER[3]!], foes: [ROSTER[6]!, ROSTER[7]!] },
    },
  });
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  const run = (s: number) => {
    for (let i = 0; i < Math.round(s / STEP); i++) {
      scenes.update(STEP);
      scenes.render(1, STEP);
    }
  };
  return { scene, scenes, run, intents };
}

/** Owner, 17/12/2026: 4 vs 4, single player first (a fight, and a spectated one). */
describe('4 vs 4', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('puts four fighters on each side in lines across the two starts, all on the floor, blue against red', async () => {
    const { scene, scenes, run } = await four(false);
    scene.startIntro();
    run(0.2);
    const all = [scene.playerFighter, scene.dummyFighter, ...scene.squad];
    expect(all).toHaveLength(8);
    const mine = all.filter((f) => f.team === scene.playerFighter.team);
    const theirs = all.filter((f) => f.team !== scene.playerFighter.team);
    expect(mine).toHaveLength(4);
    expect(theirs).toHaveLength(4);
    for (const f of mine) expect(f.x).toBeLessThan(16);
    for (const f of theirs) expect(f.x).toBeGreaterThan(16);
    for (const a of all)
      for (const b of all) if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(1.5); // nobody stacked
    for (const f of all) expect(Math.hypot(f.x - 16, f.y - 16)).toBeLessThan(14);
    for (const f of all) expect(f.view?.aura?.strength).toBeGreaterThan(0); // the team glow
    // Your own fighter is gold, your three allies share blue, the four opponents share red (owner, 18/12/2026).
    const allies = mine.filter((f) => f !== scene.playerFighter);
    expect(scene.playerFighter.view?.aura?.colour).toBe(0xffd23f);
    expect(new Set(allies.map((f) => f.view?.aura?.colour))).toEqual(new Set([0x3b82f6]));
    expect(new Set(theirs.map((f) => f.view?.aura?.colour))).toEqual(new Set([0xef4444]));
    expect(scene.teamRoster?.filter((e) => e.own)).toHaveLength(1);
    scenes.clear();
  }, 60_000);

  it('a spectated 4 vs 4 plays itself to a result with eight AI fighters', async () => {
    const { scene, scenes, run } = await four(true);
    scene.startIntro();
    let ended: string | null = null;
    scene.onMatchEnd = (w) => {
      ended = w;
    };
    run(6);
    const hurt = [scene.playerFighter, scene.dummyFighter, ...scene.squad].some(
      (f) => f.combatant.hp < f.combatant.stats.maxHp,
    );
    expect(hurt).toBe(true); // the fight is on
    for (let i = 0; i < 240 && !ended; i++) run(1);
    expect(ended).not.toBeNull();
    scenes.clear();
  }, 300_000);
});
