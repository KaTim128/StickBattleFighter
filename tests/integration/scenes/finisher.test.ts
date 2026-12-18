import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import type { AbilityPayload } from '../../../src/abilities/ability-def';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import type { FighterEntity } from '../../../src/app/scenes/fighter-entity';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { FINISHERS } from '../../../src/data/finishers/finishers';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;
const KILL: AbilityPayload = { damage: 99999, knockbackMps: 0, heavy: false, strength: 0 };

type Hit = { hitFighter(a: string, t: string, p: AbilityPayload, d: { x: number; y: number }, c: number): void };

async function setup(player: string, opponent: string) {
  const scene = new FightArenaScene(
    { ...TRAINING_YARD, playerStart: { x: 12, y: 13 }, dummyStart: { x: 16, y: 13 } },
    new Container(),
    new PlayerIntents(),
    () => ({ width: 1280, height: 720 }),
    false,
    { player, opponent },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  const run = (s: number) => {
    for (let i = 0; i < Math.round(s / STEP); i++) {
      scenes.update(STEP);
      scenes.render(1, STEP);
    }
  };
  run(0.3);
  const hit = (a: FighterEntity, t: FighterEntity) =>
    (scene as unknown as { abilities: Hit }).abilities.hitFighter(a.name, t.name, KILL, { x: 1, y: 0 }, 0xffffff);
  return { scene, scenes, run, hit };
}

describe('finishers in a fight (owner, 10/12/2026)', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('the fighter who lands the knock-out gets his own finisher on the loser, decided once', async () => {
    const { scene, scenes, run, hit } = await setup('inferno', 'necro');
    expect(scene.dummyFighter.finisher).toBeUndefined();
    hit(scene.playerFighter, scene.dummyFighter);
    run(0.7); // the knock-out hit-stop freezes the fight for a moment first
    expect(scene.dummyFighter.combatant.isKo).toBe(true);
    expect(scene.dummyFighter.finisher).toBe('inferno');
    // A later hit on the fallen body (or the winner swapping anything) never changes or repeats it.
    hit(scene.playerFighter, scene.dummyFighter);
    run(1);
    expect(scene.dummyFighter.finisher).toBe('inferno');
    expect(scene.playerFighter.finisher).toBeUndefined();
    scenes.clear();
  });

  it('a fighter who falls after the other one was already down just fades (no finisher)', async () => {
    const { scene, scenes, run, hit } = await setup('inferno', 'necro');
    hit(scene.dummyFighter, scene.playerFighter); // Necro floors Inferno first
    run(0.7); // the knock-out hit-stop freezes the fight for a moment first
    expect(scene.playerFighter.finisher).toBe('necro');
    hit(scene.playerFighter, scene.dummyFighter); // Inferno (already down) has landed a late blow that kills Necro
    run(0.7); // the knock-out hit-stop freezes the fight for a moment first
    expect(scene.dummyFighter.combatant.isKo).toBe(true);
    expect(scene.dummyFighter.finisher).toBeNull();
    scenes.clear();
  });

  it('a minion earns the finisher for the fighter who raised it, and a minion nobody put down gets the plain fade', async () => {
    const { scene, scenes, run } = await setup('gutrot', 'necro');
    const g = scene.playerFighter;
    const summons = (
      scene as unknown as {
        summons: {
          list: FighterEntity[];
          spawnHunter(o: FighterEntity, c: string, at: { x: number; y: number }): FighterEntity;
        };
      }
    ).summons;
    const z = summons.spawnHunter(g, 'zombie-walker', { x: 20, y: 13 });
    run(0.7); // the knock-out hit-stop freezes the fight for a moment first
    z.combatant.takeUnguardedDamage(99999);
    run(0.7); // the knock-out hit-stop freezes the fight for a moment first
    expect(z.combatant.isKo).toBe(true);
    // Owner, 18/12/2026: a minion put down by a fighter dies with that fighter's finisher (see minion-ko.test.ts); one nobody put down has no winner, so it fades.
    expect(z.finisher).toBeNull();
    // A zombie's bite that floors the enemy counts for Gutrot.
    scene.dummyFighter.lastDamager = null;
    (
      scene as unknown as {
        minionStrike(f: FighterEntity, t: FighterEntity, p: AbilityPayload, d: { x: number; y: number }): void;
      }
    ).minionStrike(summons.spawnHunter(g, 'zombie-walker', { x: 15, y: 13 }), scene.dummyFighter, KILL, { x: 1, y: 0 });
    run(0.7); // the knock-out hit-stop freezes the fight for a moment first
    expect(scene.dummyFighter.finisher).toBe('gutrot');
    scenes.clear();
  });

  it('a finisher that is switched off leaves the usual fade, and the finisher resets when the fighter gets back up', async () => {
    const { scene, scenes, run, hit } = await setup('inferno', 'necro');
    FINISHERS.inferno!.enabled = 0;
    hit(scene.playerFighter, scene.dummyFighter);
    run(0.7); // the knock-out hit-stop freezes the fight for a moment first
    expect(scene.dummyFighter.finisher).toBeNull();
    FINISHERS.inferno!.enabled = 1;
    scene.dummyFighter.respawn();
    expect(scene.dummyFighter.finisher).toBeUndefined();
    run(1.5);
    hit(scene.playerFighter, scene.dummyFighter);
    run(0.7); // the knock-out hit-stop freezes the fight for a moment first
    expect(scene.dummyFighter.combatant.isKo).toBe(true);
    expect(scene.dummyFighter.finisher).toBe('inferno');
    scenes.clear();
  });

  it('the finisher is only drawn: it ends with the body gone and never changes the knock-out', async () => {
    const { scene, scenes, run, hit } = await setup('vesper', 'inferno');
    hit(scene.playerFighter, scene.dummyFighter);
    run(0.7);
    expect(scene.dummyFighter.finisher).toBe('vesper');
    expect(scene.dummyFighter.combatant.hp).toBe(0);
    while (scene.dummyFighter.combatant.koAge >= 0 && scene.dummyFighter.combatant.koAge < 2.8) run(STEP);
    expect(scene.dummyFighter.combatant.isKo).toBe(true); // still down (it only gets up at 3 s)
    expect(scene.dummyFighter.combatant.hp).toBe(0);
    expect(scene.dummyFighter.view?.root.alpha).toBe(0); // the finisher is over and the body is gone
    scenes.clear();
  });

  it('every fighter finisher draws through to the end without errors, leaves the loser gone, and uses the loser view only', async () => {
    for (const id of Object.keys(FINISHERS)) {
      const { scene, scenes, run, hit } = await setup(id, 'training-dummy');
      hit(scene.playerFighter, scene.dummyFighter);
      run(0.7);
      expect(scene.dummyFighter.finisher, id).toBe(id);
      let sawEffect = false;
      while (scene.dummyFighter.combatant.koAge >= 0 && scene.dummyFighter.combatant.koAge < 2.85) {
        run(1 / 30);
        const v = scene.dummyFighter.view!;
        if (v.root.alpha < 1 || scene.dummyFighter.finisherTint) sawEffect = true;
        expect(v.root.alpha).toBeGreaterThanOrEqual(0);
      }
      expect(sawEffect, id).toBe(true);
      expect(scene.dummyFighter.view?.root.alpha, id).toBe(0);
      expect(scene.playerFighter.view?.root.alpha, id).toBe(1); // the winner is untouched
      scenes.clear();
    }
  }, 120_000);

  it('a fighter whose finisher shrank the body to nothing is full size again after every respawn (Open Zone dummy invisible)', async () => {
    const { scene, scenes, run, hit } = await setup('necro', 'inferno');
    const scaleOf = () => (scene.dummyFighter.view as unknown as { scaled: { scale: { x: number } } }).scaled.scale.x;
    run(0.3);
    const normal = scaleOf();
    for (let round = 0; round < 3; round++) {
      hit(scene.playerFighter, scene.dummyFighter);
      run(0.7);
      expect(scene.dummyFighter.finisher).toBe('necro');
      while (scene.dummyFighter.combatant.isKo && scene.dummyFighter.combatant.koAge < 2.6) run(STEP);
      expect(scaleOf()).toBeLessThan(normal * 0.5); // the void finisher drew it down to a speck
      run(1.2); // it gets up on its own
      expect(scene.dummyFighter.combatant.isKo).toBe(false);
      expect(scene.dummyFighter.view?.root.alpha).toBe(1);
      expect(scaleOf()).toBeCloseTo(normal, 5);
    }
    scenes.clear();
  });
});
