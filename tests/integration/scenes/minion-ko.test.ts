import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { SummonSpec } from '../../../src/abilities/ability-def';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import type { FighterEntity } from '../../../src/app/scenes/fighter-entity';
import { SceneManager } from '../../../src/core/scene';
import { GUTROT_KIT } from '../../../src/data/abilities/gutrot';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { finisherFor } from '../../../src/data/finishers/finishers';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;
const POUNCER = GUTROT_KIT.a1.delivery as unknown as SummonSpec;

type Summons = { list: FighterEntity[]; spawn(owner: FighterEntity, spec: SummonSpec): number };

async function setup(player: string) {
  const scene = new FightArenaScene(
    { ...TRAINING_YARD, playerStart: { x: 8, y: 13 }, dummyStart: { x: 20, y: 13 } },
    new Container(),
    new PlayerIntents(),
    () => ({ width: 1280, height: 720 }),
    false,
    { player },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  const run = (s: number) => {
    for (let i = 0; i < Math.round(s / STEP); i++) scenes.update(STEP);
  };
  run(0.2);
  const summons = (scene as unknown as { summons: Summons }).summons;
  return { scene, scenes, run, summons };
}

describe('minions and zombies when they are hit down or put down (owner, 18/12/2026)', () => {
  vi.setConfig({ testTimeout: 30_000 });
  beforeAll(async () => {
    await initPhysics();
  });

  it('a pouncer knocked down in the middle of its leap stops where it fell instead of sliding on', async () => {
    const { scene, scenes, run, summons } = await setup('gutrot');
    const gutrot = scene.playerFighter;
    summons.spawn(gutrot, POUNCER);
    const ripper = summons.list[0]!;
    ripper.placeAt({ x: 12, y: 13 });
    // Wait for the leap to start (the minion crouches first, the foe is 8 m away).
    for (let i = 0; i < 6 / STEP && !ripper.driveVelocity; i++) run(STEP);
    expect(ripper.driveVelocity).not.toBeNull();
    scene.abilities!.hitFighter(
      scene.dummyFighter.name,
      ripper.name,
      { damage: 1, knockbackMps: 0, heavy: true, strength: 0 },
      { x: -1, y: 0 },
    );
    run(0.3); // the blow's hit-stop holds the step for a moment first
    expect(ripper.combatant.state).toBe('knockdown');
    expect(ripper.driveVelocity).toBeNull();
    const at = { x: ripper.x, y: ripper.y };
    run(1.2);
    expect(Math.hypot(ripper.x - at.x, ripper.y - at.y)).toBeLessThan(0.4);
    scenes.clear();
  });

  it('a pouncer knocked out in the middle of its leap does not slide across the arena either', async () => {
    const { scene, scenes, run, summons } = await setup('gutrot');
    summons.spawn(scene.playerFighter, POUNCER);
    const ripper = summons.list[0]!;
    ripper.placeAt({ x: 12, y: 13 });
    for (let i = 0; i < 6 / STEP && !ripper.driveVelocity; i++) run(STEP);
    expect(ripper.driveVelocity).not.toBeNull();
    ripper.combatant.hp = 0;
    scene.abilities!.hitFighter(
      scene.dummyFighter.name,
      ripper.name,
      { damage: 500, knockbackMps: 0, heavy: true, strength: 0 },
      { x: -1, y: 0 },
    );
    run(0.1);
    expect(ripper.combatant.isKo).toBe(true);
    const at = { x: ripper.x, y: ripper.y };
    run(1);
    expect(Math.hypot(ripper.x - at.x, ripper.y - at.y)).toBeLessThan(0.4);
    scenes.clear();
  });

  it("a minion put down by a fighter dies with that fighter's finisher, and stays long enough to play it", async () => {
    const { scene, scenes, run, summons } = await setup('inferno');
    const killer = scene.playerFighter;
    expect(finisherFor('inferno')).not.toBeNull();
    summons.spawn(scene.dummyFighter, POUNCER); // an enemy minion
    const minion = summons.list[0]!;
    minion.placeAt({ x: 10, y: 13 });
    scene.abilities!.hitFighter(
      killer.name,
      minion.name,
      { damage: 500, knockbackMps: 0, heavy: true, strength: 0 },
      { x: 1, y: 0 },
    );
    run(0.2);
    expect(minion.combatant.isKo).toBe(true);
    expect(minion.finisher).toBe('inferno');
    run(1.55); // past the plain 1.6 s crumble: a long finisher is still playing
    const setting = finisherFor('inferno')!;
    if (setting.durationS > 1.7) expect(summons.list.includes(minion)).toBe(true);
    run(4);
    expect(summons.list.includes(minion)).toBe(false);
    scenes.clear();
  });

  it('a minion whose time ran out just fades: no finisher', async () => {
    const { scene, scenes, run, summons } = await setup('inferno');
    summons.spawn(scene.dummyFighter, POUNCER);
    const minion = summons.list[0]!;
    minion.summon!.leftS = 0.1;
    run(0.5);
    expect(minion.combatant.expired).toBe(true);
    expect(minion.finisher).toBeUndefined();
    scenes.clear();
  });
});
