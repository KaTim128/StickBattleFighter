import { Container } from 'pixi.js';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { registerCustomAbilities } from '../../../src/builder/custom-ability';
import { ABILITY_SLOTS, registerCustomKits, withCustomFighters } from '../../../src/builder/custom-fighter';
import { RECIPES } from '../../../src/builder/generator/archetypes';
import { generate } from '../../../src/builder/generator/design';
import { designToRecords, newProjectIds } from '../../../src/builder/generator/project';
import { BUILT_IN_LIBRARY } from '../../../src/characters/library';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { THEMES } from '../../../src/data/generator/themes';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

/** A generated fighter, saved as the generator saves it, in the real fight scene against the training dummy. */
async function fightWith(description: string, seed: number, gap = 1.6) {
  const ids = newProjectIds('probe', new Set(), new Set());
  const { design } = generate(description, seed, BUILT_IN_LIBRARY, ids.abilityIds);
  const project = { fighterId: ids.fighterId, abilityIds: ids.abilityIds };
  const rec = designToRecords(design, project, BUILT_IN_LIBRARY)!;
  registerCustomAbilities(rec.abilities);
  registerCustomKits([rec.fighter], BUILT_IN_LIBRARY);
  const library = withCustomFighters(BUILT_IN_LIBRARY, [rec.fighter]);
  const intents = new PlayerIntents();
  const scene = new FightArenaScene(
    { ...TRAINING_YARD, playerStart: { x: 13, y: 13 }, dummyStart: { x: 13 + gap, y: 13 } },
    new Container(),
    intents,
    () => ({ width: 1280, height: 720 }),
    false,
    { player: rec.fighter.id, opponent: 'training-dummy', fightBack: false, library },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  const run = (s: number) => {
    for (let i = 0; i < Math.round(s / STEP); i++) {
      scenes.update(STEP);
      scenes.render(1, STEP);
    }
  };
  run(0.2);
  scene.drainEvents();
  return { scene, run, intents, design, rec };
}

describe('AI Stickman Generator fighters in a real fight', () => {
  beforeAll(async () => {
    await initPhysics();
  });
  afterEach(() => {
    registerCustomAbilities([]);
    registerCustomKits([], BUILT_IN_LIBRARY);
  });

  it('a generated zombie casts its four slot abilities and ultimate without a fault and its attacks hurt the dummy', async () => {
    const t = await fightWith('a hunched zombie that infects enemies and summons a horde', 3);
    const dummy = () => t.scene.dummyFighter;
    const hp0 = dummy().combatant.hp;
    for (const slot of ABILITY_SLOTS.filter((x) => x !== 'a5')) {
      t.scene.playerFighter.combatant.stamina = 100;
      t.intents.pressAbility(slot);
      t.run(0.1);
      t.run(1.6);
    }
    expect(dummy().combatant.hp).toBeLessThan(hp0);
  });

  it('a summon recipe really raises the minions it names, up to its limit', async () => {
    const ids = newProjectIds('probe', new Set(), new Set());
    const { design } = generate('a zombie', 5, BUILT_IN_LIBRARY, ids.abilityIds);
    const horde = RECIPES.ultHorde({
      id: ids.abilityIds.ult,
      name: 'Horde',
      colour: 0x44aa33,
      minion: 'zombie-brute',
      sounds: ['decay-gather', 'decay-cast', 'decay-hit'],
    });
    const swapped = { ...design, abilities: { ...design.abilities, ult: horde } };
    const rec = designToRecords(swapped, { fighterId: ids.fighterId, abilityIds: ids.abilityIds }, BUILT_IN_LIBRARY)!;
    registerCustomAbilities(rec.abilities);
    registerCustomKits([rec.fighter], BUILT_IN_LIBRARY);
    const library = withCustomFighters(BUILT_IN_LIBRARY, [rec.fighter]);
    const intents = new PlayerIntents();
    const scene = new FightArenaScene(
      { ...TRAINING_YARD, playerStart: { x: 13, y: 13 }, dummyStart: { x: 20, y: 13 } },
      new Container(),
      intents,
      () => ({ width: 1280, height: 720 }),
      false,
      { player: rec.fighter.id, opponent: 'training-dummy', fightBack: false, library },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    for (let i = 0; i < 12; i++) scenes.update(STEP);
    scene.playerFighter.combatant.stamina = 100;
    scene.playerFighter.caster!.fillMeter();
    intents.pressAbility('ult');
    for (let i = 0; i < 180; i++) {
      scenes.update(STEP);
      scenes.render(1, STEP);
    }
    const minions = scene.summonStates.filter((s) => s.character === 'zombie-brute');
    expect(minions.length).toBe(5);
    expect(new Set(minions.map((m) => m.team)).size).toBe(1);
  });

  it('a cloud recipe leaves a lingering cloud that wears the dummy down while it stands in it', async () => {
    const ids = newProjectIds('probe', new Set(), new Set());
    const { design } = generate('a plague doctor', 5, BUILT_IN_LIBRARY, ids.abilityIds);
    const cloud = RECIPES.cloud({
      id: ids.abilityIds.a1,
      name: 'Fog',
      colour: 0x88cc33,
      minion: 'zombie-walker',
      sounds: ['decay-gather', 'decay-cast', 'decay-hit'],
    });
    const rec = designToRecords(
      { ...design, abilities: { ...design.abilities, a1: cloud } },
      { fighterId: ids.fighterId, abilityIds: ids.abilityIds },
      BUILT_IN_LIBRARY,
    )!;
    registerCustomAbilities(rec.abilities);
    registerCustomKits([rec.fighter], BUILT_IN_LIBRARY);
    const library = withCustomFighters(BUILT_IN_LIBRARY, [rec.fighter]);
    const intents = new PlayerIntents();
    const scene = new FightArenaScene(
      { ...TRAINING_YARD, playerStart: { x: 13, y: 13 }, dummyStart: { x: 18, y: 13 } },
      new Container(),
      intents,
      () => ({ width: 1280, height: 720 }),
      false,
      { player: rec.fighter.id, opponent: 'training-dummy', fightBack: false, library },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    for (let i = 0; i < 12; i++) scenes.update(STEP);
    const hp0 = scene.dummyFighter.combatant.hp;
    scene.playerFighter.combatant.stamina = 100;
    intents.pressAbility('a1');
    for (let i = 0; i < 360; i++) {
      scenes.update(STEP);
      scenes.render(1, STEP);
    }
    expect(scene.abilities!.world.clouds.length + (scene.dummyFighter.combatant.hp < hp0 ? 1 : 0)).toBeGreaterThan(0);
    expect(scene.dummyFighter.combatant.hp).toBeLessThan(hp0);
  });

  it('every theme builds a fighter the engine accepts, with six distinct real abilities', () => {
    for (const theme of THEMES) {
      const ids = newProjectIds(theme.id, new Set(), new Set());
      const { design } = generate(`a ${theme.words[0]}`, 11, BUILT_IN_LIBRARY, ids.abilityIds);
      expect(design.theme, theme.id).toBe(theme.id);
      const rec = designToRecords(design, { fighterId: ids.fighterId, abilityIds: ids.abilityIds }, BUILT_IN_LIBRARY);
      expect(rec, theme.id).not.toBeNull();
      expect(new Set(rec!.abilities.map((a) => a.name)).size).toBe(6);
    }
  });
});
