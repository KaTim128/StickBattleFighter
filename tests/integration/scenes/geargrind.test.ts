import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

async function setup(equipped?: string[]) {
  const intents = new PlayerIntents();
  const scene = new FightArenaScene(
    { ...TRAINING_YARD, playerStart: { x: 13, y: 13 }, dummyStart: { x: 17, y: 13 } },
    new Container(),
    intents,
    () => ({ width: 1280, height: 720 }),
    false,
    { player: 'geargrind', ...(equipped ? { loadouts: { player: { equipped } } } : {}), fightBack: false },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds / STEP); i++) {
      scenes.update(STEP);
      scenes.render(1, STEP);
    }
  };
  run(0.2);
  return { intents, scene, scenes, run };
}

type Strike = (a: unknown, t: unknown, s: unknown) => boolean;
const blow = (scene: unknown, by: unknown, target: unknown, damage: number) =>
  (scene as { applyStrike: Strike }).applyStrike(by, target, {
    damage,
    heavy: false,
    knockbackMps: 0,
    dir: { x: 1, y: 0 },
    melee: false,
    impact: 'knuckle-light',
    noFlinch: true,
  });

describe('Geargrind (owner, 08/12/2026): Auto Repair, Mechanical Upgrade and the reaching Rocket Fist', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('Auto Repair sets an engine behind him and mends him; shooting the engine apart ends it', async () => {
    const { scene, scenes, intents, run } = await setup([
      'rocketFist',
      'combatDrone',
      'autoRepair',
      'reinforcedPlating',
    ]);
    const me = scene.playerFighter;
    me.combatant.stamina = 100;
    me.combatant.hp = 500;
    intents.pressAbility('a3');
    run(1.2);
    const world = scene.abilities!.world;
    expect(world.repairs).toHaveLength(1);
    const hp0 = me.combatant.hp;
    run(4);
    expect(me.combatant.hp - hp0).toBeGreaterThan(40); // 15 a second
    world.repairs[0]!.hp = 0;
    run(0.2);
    expect(world.repairs).toHaveLength(0);
    const stopped = me.combatant.hp;
    run(2);
    expect(me.combatant.hp).toBe(stopped);
    scenes.clear();
  }, 60_000);

  it('Mechanical Upgrade: launchers soak a share of what he suffers and rockets land on the opponent', async () => {
    const { scene, scenes, run } = await setup();
    const me = scene.playerFighter;
    const foe = scene.dummyFighter;
    me.combatant.stamina = 100;
    me.caster!.fillMeter();
    expect(scene.abilities!.tryCast(me, 'ult')).toBeNull();
    run(1.2);
    const world = scene.abilities!.world;
    expect(world.launchers).toHaveLength(1);
    // A blow: the launchers took their share (less lost than without them).
    const before = me.combatant.hp;
    blow(scene, foe, me, 100);
    const lost = before - me.combatant.hp;
    const hp = world.launchers[0]!.hp;
    expect(lost).toBeGreaterThan(0);
    expect(hp[0]! + hp[1]!).toBeLessThan(160);
    // The rockets come for the opponent.
    const foeHp = foe.combatant.hp;
    run(6);
    expect(foe.combatant.hp).toBeLessThan(foeHp);
    // After 12 s it is over.
    run(8);
    expect(world.launchers).toHaveLength(0);
    scenes.clear();
  }, 60_000);

  it('Rocket Fist stretches the real front arm (no second arm): the pose gets a longer arm while the fist is out', async () => {
    const { scene, scenes, intents, run } = await setup();
    const me = scene.playerFighter;
    me.combatant.stamina = 100;
    intents.pressAbility('a1');
    let longest = 0;
    for (let i = 0; i < 60 * 1.2; i++) {
      run(STEP);
      const ext = scene.abilities!.world.fistOf(me.name)?.extentM ?? 0;
      longest = Math.max(longest, ext);
    }
    expect(longest).toBeGreaterThan(3);
    scenes.clear();
  }, 60_000);
});
