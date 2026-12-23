import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import type { AbilitySlot } from '../../../src/abilities/ability-def';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import type { FighterEntity } from '../../../src/app/scenes/fighter-entity';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

/** Owner, 23/12/2026: a grab holds its victim until it ends, leaves both fighters stable, and only Rewind Time gets out of it. */
async function setup(player: string, opponent: string) {
  const intents = new PlayerIntents();
  const scene = new FightArenaScene(
    { ...TRAINING_YARD, playerStart: { x: 10, y: 13 }, dummyStart: { x: 11.2, y: 13 } },
    new Container(),
    intents,
    () => ({ width: 1280, height: 720 }),
    false,
    { player, opponent },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  // The opponent does only what the test tells it.
  const still = scene as unknown as {
    controlAi: (f: FighterEntity, stepS: number) => void;
    stepFighter: (f: FighterEntity, stepS: number, move: { x: number; y: number }, jump: boolean) => void;
  };
  still.controlAi = (f, stepS) => still.stepFighter(f, stepS, { x: 0, y: 0 }, false);
  const run = (n: number) => {
    for (let i = 0; i < n; i++) {
      scenes.update(STEP);
      scenes.render(1, STEP);
    }
  };
  run(12);
  const abilities = scene.abilities!;
  const seize = (grabber: FighterEntity, victim: FighterEntity, slot: AbilitySlot) => {
    grabber.faceToward(victim.x - grabber.x, victim.y - grabber.y);
    expect(abilities.tryCast(grabber, slot, { x: victim.x, y: victim.y })).toBeNull();
    for (let n = 0; n < 200 && !abilities.world.seizedBy(victim.name); n++) run(1);
    expect(abilities.world.seizedBy(victim.name)).toBe(grabber.name);
  };
  return { scene, scenes, run, intents, abilities, seize };
}

/** After a grip has gone, the victim is under nobody's forced movement and stays where they were left. */
function expectReleased(run: (n: number) => void, victim: FighterEntity): void {
  run(60);
  expect(victim.driveVelocity).toBeNull();
  expect(victim.abilityLift).toBe(0);
  const at = { x: victim.x, y: victim.y };
  run(60);
  expect(Math.hypot(victim.x - at.x, victim.y - at.y)).toBeLessThan(0.05);
  expect(victim.combatant.canAct).toBe(true);
}

describe('grabs', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  for (const [who, slot] of [
    ['rampage', 'a4'],
    ['bohemeth', 'a1'],
    ['bohemeth', 'a2'],
    ['gutrot', 'a4'],
  ] as const) {
    it(`${who} ${slot}: a grabber who drops out mid-grip leaves nobody sliding or stuck`, async () => {
      const { scene, scenes, run, seize } = await setup(who, 'inferno');
      const grabber = scene.playerFighter;
      const victim = scene.dummyFighter;
      seize(grabber, victim, slot);
      run(6);
      grabber.riftVeiled = true; // out of reach of everything, without having been hit
      run(2);
      grabber.riftVeiled = false;
      run(60); // the few frames of being caught off balance
      expectReleased(run, victim);
      scenes.clear();
    });

    it(`${who} ${slot}: the victim cannot walk, jump, attack or cast while held`, async () => {
      const { scene, scenes, run, intents, abilities, seize } = await setup('inferno', who);
      const victim = scene.playerFighter;
      const grabber = scene.dummyFighter;
      seize(grabber, victim, slot);
      for (let i = 0; i < 12 && abilities.world.seizedBy(victim.name); i++) {
        intents.setMove('keyboard', { x: 0, y: 1 });
        intents.pressJump();
        run(1);
        expect(victim.combatant.canAct).toBe(false);
        expect(victim.airborne).toBe(false);
        expect(victim.combo.attack).toBeNull();
        expect(abilities.tryCast(victim, 'a1')).not.toBeNull();
      }
      scenes.clear();
    });
  }

  it('Gutrot holds his victim for the whole infection, then both move freely', async () => {
    const { scene, scenes, run, abilities, seize } = await setup('gutrot', 'inferno');
    const victim = scene.dummyFighter;
    seize(scene.playerFighter, victim, 'a4');
    let held = 0;
    while (abilities.world.seizedBy(victim.name) && held < 600) {
      expect(victim.combatant.canAct).toBe(false);
      run(1);
      held++;
    }
    expect(held).toBeGreaterThan(300);
    expectReleased(run, victim);
    expect(scene.playerFighter.combatant.canAct).toBe(true);
    scenes.clear();
  });

  for (const [who, slot] of [
    ['rampage', 'a4'],
    ['bohemeth', 'a1'],
    ['gutrot', 'a4'],
  ] as const) {
    it(`Rewind Time gets Chronos out of the ${who} grab, back to where it took him`, async () => {
      const { scene, scenes, run, abilities, seize } = await setup('chronos', who);
      const chronos = scene.playerFighter;
      const grabber = scene.dummyFighter;
      const from = { x: chronos.x, y: chronos.y };
      seize(grabber, chronos, slot);
      run(10);
      expect(abilities.tryCast(chronos, 'a1')).toBeNull();
      expect(abilities.world.seizedBy(chronos.name)).toBeNull();
      expect(grabber.caster?.cast ?? null).toBeNull();
      run(2);
      expect(Math.hypot(chronos.x - from.x, chronos.y - from.y)).toBeLessThan(0.3);
      expectReleased(run, chronos);
      expect(grabber.driveVelocity).toBeNull();
      expect(grabber.combatant.canAct).toBe(true);
      scenes.clear();
    });
  }
});
