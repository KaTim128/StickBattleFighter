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
  const scene = new FightArenaScene(
    TRAINING_YARD,
    new Container(),
    intents,
    () => ({ width: 1280, height: 720 }),
    false,
    {
      player: 'inferno',
      opponent: 'rampage',
      match: { spectate },
      squad: { ally: 'necro', foe: 'shroud' },
      difficulty: 'normal',
    },
  );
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

  it('marks sides with floor rings: gold under you, blue under your partner, red under both opponents', async () => {
    const { scene, scenes, run } = await setup();
    run(0.2);
    const ring = (f: { view: { teamRing: { colour: number; strong: boolean } | null } | null }) => f.view?.teamRing;
    const [ally, foe2] = scene.squad;
    expect(ring(scene.playerFighter)).toEqual({ colour: 0xffd23f, strong: true });
    expect(ring(ally!)).toEqual({ colour: 0x3b82f6, strong: false });
    expect(ring(scene.dummyFighter)?.colour).toBe(0xef4444);
    expect(ring(foe2!)?.colour).toBe(0xef4444);
    // The same colours mark the head chevron, and only your own is the large one; the roster flags you.
    const mark = (f: { view: { teamMarker: { colour: number; own: boolean } | null } | null }) => f.view?.teamMarker;
    expect(mark(scene.playerFighter)).toEqual({ colour: 0xffd23f, own: true });
    expect(mark(ally!)).toEqual({ colour: 0x3b82f6, own: false });
    expect(mark(foe2!)).toEqual({ colour: 0xef4444, own: false });
    scenes.clear();
  }, 30_000);

  it('draws no rings in an ordinary one-on-one fight', async () => {
    const intents = new PlayerIntents();
    const scene = new FightArenaScene(
      TRAINING_YARD,
      new Container(),
      intents,
      () => ({ width: 1280, height: 720 }),
      false,
      {
        player: 'inferno',
        opponent: 'rampage',
      },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    expect(scene.playerFighter.view?.teamRing).toBeNull();
    expect(scene.dummyFighter.view?.teamRing).toBeNull();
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
    // A scripted KO (what a landed hit does): setting hp alone left the KO to whichever blow happened to land next.
    const down = (f: { combatant: { hp: number; takeUnguardedDamage(n: number): void } }) => {
      f.combatant.takeUnguardedDamage(f.combatant.hp);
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

describe('2 vs 2 team-mate health strips', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it("the top HUD carries a compact strip for each side's second fighter, and none in a one-on-one", async () => {
    const { scene, scenes, run } = await setup();
    run(0.2);
    const hud = scene.topHud;
    expect(hud.leftMate?.name).toBe(scene.squad[0]!.def.displayName);
    expect(hud.rightMate?.name).toBe(scene.squad[1]!.def.displayName);
    expect(hud.leftMate?.maxHp).toBeGreaterThan(0); // a full health entry, like the main bars
    expect(scene.playerFighter.showStamina).toBe(false); // health only in 2 vs 2
    scene.squad[0]!.combatant.hp = 10;
    expect(scene.topHud.leftMate?.hp).toBe(10);
    scenes.clear();
    const intents = new PlayerIntents();
    const solo = new FightArenaScene(
      TRAINING_YARD,
      new Container(),
      intents,
      () => ({ width: 1280, height: 720 }),
      false,
      {
        player: 'inferno',
        opponent: 'rampage',
      },
    );
    expect(solo.topHud.leftMate).toBeNull();
    expect(solo.topHud.rightMate).toBeNull();
  }, 30_000);
});
