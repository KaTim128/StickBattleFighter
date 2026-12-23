import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import type { FighterEntity } from '../../../src/app/scenes/fighter-entity';
import { SceneManager } from '../../../src/core/scene';
import { VESPER_KIT } from '../../../src/data/abilities/vesper';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

/** Owner, 23/12/2026: the Bat Tornado never moves anyone; it hurts inside, costs one blow to leave, and nothing after. */
async function setup() {
  const scene = new FightArenaScene(
    { ...TRAINING_YARD, playerStart: { x: 8, y: 13 }, dummyStart: { x: 13, y: 13 } },
    new Container(),
    new PlayerIntents(),
    () => ({ width: 1280, height: 720 }),
    false,
    { player: 'vesper' },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds / STEP); i++) scenes.update(STEP);
  };
  run(0.2);
  const vesper = scene.playerFighter;
  const foe = scene.dummyFighter;
  // The dummy stays where the test puts it.
  const place = (x: number, y: number) => foe.placeAt({ x, y });
  place(20, 13); // well clear while the cage forms
  expect(scene.abilities!.tryCast(vesper, 'a4', { x: 13, y: 13 })).toBeNull();
  const ink = scene.abilities!.world.ink;
  for (let i = 0; i < 120 && ink.vortices.length === 0; i++) run(STEP);
  const cage = ink.vortices[0]!;
  return { scene, scenes, run, vesper, foe, cage, place };
}

const lost = (f: FighterEntity, before: number) => Math.round(before - f.combatant.hp);

describe('Nocturne Cage', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('hurts on its ticks while the foe stays inside and never pulls or throws them', async () => {
    const { scenes, run, foe, cage, place } = await setup();
    place(cage.x + 1.2, cage.y);
    const at = { x: foe.x, y: foe.y };
    const hp = foe.combatant.hp;
    run(1.6);
    expect(lost(foe, hp)).toBeGreaterThan(0);
    expect(Math.hypot(foe.x - at.x, foe.y - at.y)).toBeLessThan(0.05);
    run(2.4); // the collapse
    expect(Math.hypot(foe.x - at.x, foe.y - at.y)).toBeLessThan(0.05);
    scenes.clear();
  });

  it('crossing out costs one parting blow, and nothing more, even going back in', async () => {
    const { scenes, run, foe, cage, place } = await setup();
    place(cage.x + 1, cage.y);
    run(0.1);
    const inside = foe.combatant.hp;
    place(cage.x + cage.spec.radiusM + 0.4, cage.y);
    run(0.1);
    const parting = lost(foe, inside);
    const esc = (VESPER_KIT.a4.delivery as { cage: { escapeDamage: number } }).cage.escapeDamage;
    expect(parting).toBeGreaterThan(esc * 0.4);
    expect(parting).toBeLessThan(esc * 2);
    const out = foe.combatant.hp;
    run(1);
    expect(foe.combatant.hp).toBe(out);
    place(cage.x, cage.y);
    run(3); // through the collapse
    expect(foe.combatant.hp).toBe(out);
    scenes.clear();
  });

  it('someone who was never inside is never touched', async () => {
    const { scenes, run, foe, cage, place } = await setup();
    place(cage.x + cage.spec.radiusM + 0.4, cage.y);
    const hp = foe.combatant.hp;
    run(4);
    expect(foe.combatant.hp).toBe(hp);
    scenes.clear();
  });
});
