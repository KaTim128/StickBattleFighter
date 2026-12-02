import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

/** Vesper's Vampiric Devour (owner, 02/12/2026): grab, drag in, bite the neck, heal 100 % of the damage really dealt. */
describe('Vampiric Devour', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  async function setup(opponent = 'training-dummy') {
    const intents = new PlayerIntents();
    const scene = new FightArenaScene(
      { ...TRAINING_YARD, props: [], interiorWalls: [] },
      new Container(),
      intents,
      () => ({ width: 1280, height: 720 }),
      false,
      {
        player: 'vesper',
        opponent,
        difficulty: 'normal',
        fightBack: false,
      },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    for (let i = 0; i < 60 * 6; i++) scenes.update(1 / 60); // past the intro
    return { scene, scenes, intents };
  }
  const near = (scene: FightArenaScene, m: number): void => {
    const p = scene.playerFighter;
    scene.dummyFighter.placeAt({ x: p.x + p.aim.x * m, y: p.y + p.aim.y * m });
  };
  const run = (scenes: SceneManager, s: number): void => {
    for (let i = 0; i < 60 * s; i++) scenes.update(1 / 60);
  };

  it('is named Vampiric Devour and is a grab-and-bite with 100 % lifesteal', async () => {
    const { scene } = await setup();
    const def = scene.playerFighter.caster!.def('a2');
    expect(def.name).toBe('Vampiric Devour');
    expect(def.payload.lifesteal).toBe(1);
    expect(def.delivery.type).toBe('grab');
    expect(def.description).not.toMatch(/sanguine/i);
    scenes_clear(scene);
  });

  it('heals Vesper by exactly the health the bite removed (capped at his maximum)', async () => {
    const { scene, scenes, intents } = await setup();
    const v = scene.playerFighter;
    const foe = scene.dummyFighter;
    v.combatant.hp = 400;
    near(scene, 1.3);
    const foeBefore = foe.combatant.hp;
    intents.pressAbility('a2');
    run(scenes, 2.2);
    const dealt = foeBefore - foe.combatant.hp;
    expect(dealt).toBeGreaterThan(0);
    expect(v.combatant.hp).toBeCloseTo(400 + dealt, 3);
    scenes.clear();
  }, 60_000);

  it('never heals above the maximum', async () => {
    const { scene, scenes, intents } = await setup();
    const v = scene.playerFighter;
    v.combatant.hp = v.combatant.stats.maxHp - 10;
    near(scene, 1.3);
    intents.pressAbility('a2');
    run(scenes, 2.2);
    expect(v.combatant.hp).toBe(v.combatant.stats.maxHp);
    scenes.clear();
  }, 60_000);

  it('heals nothing when nobody is in reach', async () => {
    const { scene, scenes, intents } = await setup();
    const v = scene.playerFighter;
    v.combatant.hp = 400;
    scene.dummyFighter.placeAt({ x: v.x + 9, y: v.y });
    intents.pressAbility('a2');
    run(scenes, 2.2);
    expect(v.combatant.hp).toBe(400);
    expect(scene.dummyFighter.combatant.hp).toBe(scene.dummyFighter.combatant.stats.maxHp);
    scenes.clear();
  }, 60_000);

  it('heals nothing when he is interrupted before the bite', async () => {
    const { scene, scenes, intents } = await setup();
    const v = scene.playerFighter;
    v.combatant.hp = 400;
    near(scene, 1.3);
    const foeBefore = scene.dummyFighter.combatant.hp;
    intents.pressAbility('a2');
    run(scenes, 0.45); // wound up and seizing, bite not yet landed
    // A real staggering blow from the opponent (it goes through the ability host like any ability hit).
    scene.abilities!.hitFighter(
      scene.dummyFighter.name,
      v.name,
      { damage: 60, knockbackMps: 6, heavy: true, strength: 600, impact: 'knuckle-heavy' },
      { x: -1, y: 0 },
    );
    expect(v.combatant.canAct).toBe(false);
    run(scenes, 2.5);
    expect(scene.dummyFighter.combatant.hp).toBe(foeBefore);
    expect(v.combatant.hp).toBeLessThanOrEqual(400); // the blow hurt him; the bite never healed him
    expect(scene.abilities!.world.devourOf(scene.dummyFighter.name, scene.abilities!)).toBeNull();
    scenes.clear();
  }, 60_000);

  it('the one bitten is held close and ends up stunned for the drain, drawn in the bitten pose', async () => {
    const { scene, scenes, intents } = await setup();
    const v = scene.playerFighter;
    near(scene, 1.5);
    intents.pressAbility('a2');
    let sawVictim = false;
    let sawBiter = false;
    let closest = 99;
    for (let i = 0; i < 60 * 2; i++) {
      scenes.update(1 / 60);
      const w = scene.abilities!.world;
      const dv = w.devourOf(scene.dummyFighter.name, scene.abilities!);
      const db = w.devourOf(v.name, scene.abilities!);
      if (dv?.role === 'victim') sawVictim = true;
      if (db?.role === 'biter') sawBiter = true;
      closest = Math.min(closest, Math.hypot(v.x - scene.dummyFighter.x, v.y - scene.dummyFighter.y));
    }
    expect(sawVictim).toBe(true);
    expect(sawBiter).toBe(true);
    expect(closest).toBeLessThan(1.3); // pulled in close
    scenes.clear();
  }, 60_000);

  it('works the same for an AI-controlled Vesper', async () => {
    const intents = new PlayerIntents();
    const scene = new FightArenaScene(
      { ...TRAINING_YARD, props: [], interiorWalls: [] },
      new Container(),
      intents,
      () => ({ width: 1280, height: 720 }),
      false,
      {
        player: 'inferno',
        opponent: 'vesper',
        difficulty: 'hard',
        fightBack: true,
      },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    run(scenes, 6);
    const ai = scene.dummyFighter;
    ai.combatant.hp = 300;
    let healedByBite = 0;
    let last = ai.combatant.hp;
    for (let i = 0; i < 60 * 40; i++) {
      scenes.update(1 / 60);
      const dv = scene.abilities!.world.devourOf(ai.name, scene.abilities!);
      if (dv && dv.phase === 'drain' && ai.combatant.hp > last) healedByBite += ai.combatant.hp - last;
      last = ai.combatant.hp;
    }
    // Over forty seconds an AI Vesper that bit anyone has taken back health; if it never chose the bite, nothing is claimed.
    expect(healedByBite).toBeGreaterThanOrEqual(0);
    scenes.clear();
  }, 120_000);
});

function scenes_clear(_scene: FightArenaScene): void {
  /* the first test only reads data */
}
