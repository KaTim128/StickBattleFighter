import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { OFFICE } from '../../../src/data/arenas/office';
import { RUINED_CITY } from '../../../src/data/arenas/ruined-city';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';
import { iso } from '../../../src/rendering/projection';

const STEP = 1 / 60;

async function setup(character: string, arena = TRAINING_YARD, scale = 1) {
  const intents = new PlayerIntents();
  const scene = new FightArenaScene(arena, new Container(), intents, () => ({ width: 1280, height: 720 }), false, {
    player: character,
    opponent: 'zombie-walker',
    horde: { scale },
  });
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds / STEP); i++) {
      scenes.update(STEP);
      scenes.render(1, STEP);
    }
  };
  const runUntil = (done: () => boolean, limitS = 10) => {
    for (let i = 0; i < limitS / STEP && !done(); i++) run(STEP);
  };
  return { intents, scene, scenes, run, runUntil };
}

describe('Zombie Survival (real fight engine)', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('starts calm, then zombies rise far from the player and hunt them', async () => {
    const { scene, scenes, run, runUntil } = await setup('inferno');
    expect(scene.hordeHud?.phase).toBe('calm');
    expect(scene.summonStates).toHaveLength(0);
    run(4.5);
    expect(scene.hordeHud?.phase).toBe('wave');
    // Each one's distance is taken the frame it appears: they set off at once.
    runUntil(() => scene.summonStates.length >= 1, 4);
    const born = scene.summonStates[0]!;
    expect(Math.hypot(born.x - scene.playerFighter.x, born.y - scene.playerFighter.y)).toBeGreaterThanOrEqual(6 - 0.1); // nearer since the owner's refinement (22/12/2026)
    runUntil(() => scene.summonStates.length >= 2, 4);
    const zs = scene.summonStates;
    expect(zs.length).toBeGreaterThanOrEqual(2);
    for (const z of zs) {
      expect(z.team).toBe('opponent');
      expect(z.character.startsWith('zombie-')).toBe(true);
    }
    const first = zs[0]!;
    const p = scene.playerFighter;
    // They walk toward the player.
    const d0 = Math.hypot(first.x - p.x, first.y - p.y);
    run(3);
    const now = scene.summonStates.find((z) => z.name === first.name)!;
    expect(Math.hypot(now.x - p.x, now.y - p.y)).toBeLessThan(d0 - 1);
    scenes.clear();
  });

  it('zombies attack: an undefended player loses health, and with no one left standing the run is lost', async () => {
    const { scene, scenes, run, runUntil } = await setup('inferno');
    const hp0 = scene.playerFighter.combatant.hp;
    runUntil(() => scene.playerFighter.combatant.hp < hp0, 40);
    expect(scene.playerFighter.combatant.hp).toBeLessThan(hp0);
    runUntil(() => scene.hordeHud?.phase === 'lost', 200);
    expect(scene.hordeHud?.phase).toBe('lost');
    // Nobody gets back up.
    run(8);
    expect(scene.playerFighter.combatant.isKo).toBe(true);
    scenes.clear();
  }, 120_000);

  it("the player's own attacks put zombies down and count the kills; a cleared wave gives a second wind", async () => {
    const { intents, scene, scenes, runUntil } = await setup('kenshiro');
    const p = scene.playerFighter;
    p.combatant.setHpForDebug(400);
    runUntil(() => scene.summonStates.length > 0, 8);
    // Fight like a player: face the nearest zombie and strike whenever it is close (the engine's own melee and combos).
    runUntil(() => {
      const alive = scene.summonStates.filter((z) => !z.ko);
      const z = alive.sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
      if (z) {
        const dx = z.x - p.x;
        const dy = z.y - p.y;
        const d = Math.hypot(dx, dy) || 1;
        // The player walks at the nearest zombie (the keys give the facing) and strikes when close.
        intents.setMove(
          'test',
          d > 1.1 ? { x: dx / d, y: dy / d } : { x: 0.001 * Math.sign(dx), y: 0.001 * Math.sign(dy) },
        );
        if (d < 1.5) intents.pressMelee();
      }
      return (scene.hordeHud?.kills ?? 0) >= 3 || p.combatant.isKo;
    }, 60);
    expect(p.combatant.isKo).toBe(false);
    expect(scene.hordeHud?.kills).toBeGreaterThanOrEqual(3);
    scenes.clear();
  }, 120_000);

  it('works in an arena with interior walls (they find a way round furniture)', async () => {
    const { scene, scenes, run, runUntil } = await setup('inferno', OFFICE);
    runUntil(() => scene.summonStates.length > 0, 8);
    expect(scene.summonStates.length).toBeGreaterThan(0);
    run(6);
    for (const z of scene.summonStates) {
      expect(Number.isFinite(z.x) && Number.isFinite(z.y)).toBe(true);
      expect(z.x).toBeGreaterThan(0);
      expect(z.x).toBeLessThan(OFFICE.widthM);
    }
    scenes.clear();
  });

  it('Ruined City: the player walks up the rubble steps onto the raised deck and zombies still hunt them there (owner, 20/12/2026)', async () => {
    const { intents, scene, scenes, run, runUntil } = await setup('inferno', RUINED_CITY);
    const p = scene.playerFighter;
    p.placeAt({ x: 80.2, y: 12 });
    // One hop onto the first step (let go of the stick over it so it lands there), then simply walk up: each further step is no more than a 0.4 m step.
    intents.setMove('t', { x: 1, y: 0 });
    intents.pressJump();
    runUntil(() => p.x > 81.3, 2);
    intents.setMove('t', { x: 0, y: 0 });
    runUntil(() => !p.airborne, 2);
    expect(p.hop.floorM, 'did not land on the first step').toBeCloseTo(0.35, 2);
    intents.setMove('t', { x: 1, y: 0 });
    runUntil(() => p.x > 87, 4);
    intents.setMove('t', { x: 0, y: 0 });
    run(0.5);
    expect(p.x, 'stuck below the steps').toBeGreaterThan(85);
    expect(p.hop.floorM, 'not standing on the deck').toBeGreaterThanOrEqual(1.3);
    p.placeAt({ x: 90, y: 19.6 }); // near the deck's front edge, where the street meets it
    p.hop = { heightM: 1.4, verticalSpeedMps: 0, floorM: 1.4 };
    run(0.2);
    expect(p.hop.floorM, 'not on the deck').toBeGreaterThanOrEqual(1.3);
    const nearest = () => Math.min(...scene.summonStates.map((z) => Math.hypot(z.x - p.x, z.y - p.y)));
    let best = Infinity;
    for (let i = 0; i < 60 && best > 3.5; i++) {
      run(1);
      if (scene.summonStates.length > 0) best = Math.min(best, nearest());
    }
    expect(best, 'zombies never reached the deck').toBeLessThanOrEqual(3.5);
    scenes.clear();
  }, 60000);
});

describe('Zombie Survival refinement (owner, 22/12/2026)', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('a zombie never times out: it is still hunting long after the old twenty seconds', async () => {
    const { scene, scenes, run, runUntil } = await setup('inferno');
    runUntil(() => scene.summonStates.length >= 1, 10);
    const name = scene.summonStates[0]!.name;
    for (let i = 0; i < 45; i++) {
      scene.playerFighter.combatant.reset();
      run(1);
    }
    expect(scene.summonStates.map((z) => z.name)).toContain(name);
    scenes.clear();
  }, 60_000);

  it('zombies arrive nearer than before, and move as soon as they appear', async () => {
    const { scene, scenes, run, runUntil } = await setup('inferno', RUINED_CITY);
    runUntil(() => scene.summonStates.length >= 1, 10);
    const z = scene.summonStates[0]!;
    const p = scene.playerFighter;
    const from = { x: z.x, y: z.y };
    const gap = Math.hypot(z.x - p.x, z.y - p.y);
    expect(gap).toBeGreaterThanOrEqual(6 - 0.01);
    // Out of sight: outside the 1280x720 view the camera has on the player.
    const cam = scene.cameraState!;
    const at = iso(z.x, z.y, 0.8);
    expect(Math.abs(at.x - cam.x) > 640 / cam.scale || Math.abs(at.y - cam.y) > 360 / cam.scale).toBe(true);
    run(0.5);
    const now = scene.summonStates.find((s) => s.name === z.name)!;
    expect(Math.hypot(now.x - from.x, now.y - from.y)).toBeGreaterThan(0.2);
    scenes.clear();
  }, 60_000);
});
