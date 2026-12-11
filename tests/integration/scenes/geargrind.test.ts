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

describe('Geargrind (owner, 11/12/2026): Repulsion Blaster, Siege Protocol, Laser Pylons, Attack Drone and the reaching Rocket Fist', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('Repulsion Blaster fires three blasts through his hands: the third hurts most and knocks the opponent down; he is pushed back', async () => {
    const { scene, scenes, intents, run } = await setup([
      'rocketFist',
      'siegeProtocol',
      'repulseBlaster',
      'attackDrone',
    ]);
    const me = scene.playerFighter;
    const foe = scene.dummyFighter;
    me.combatant.stamina = 100;
    const x0 = me.x;
    const hp0 = foe.combatant.hp;
    intents.pressAbility('a3');
    run(0.6);
    const afterTwo = hp0 - foe.combatant.hp;
    expect(afterTwo).toBeGreaterThan(0);
    run(1.5);
    const total = hp0 - foe.combatant.hp;
    expect(total).toBeGreaterThan(afterTwo * 1.4);
    expect(me.x).toBeLessThan(x0 + 0.01); // the recoil never pushes him forward
    scenes.clear();
  }, 60_000);

  it('Siege Protocol: he kneels through a long charge, then the locked laser hits the opponent on the line and he cannot move meanwhile', async () => {
    const { scene, scenes, intents, run } = await setup([
      'rocketFist',
      'siegeProtocol',
      'repulseBlaster',
      'attackDrone',
    ]);
    const me = scene.playerFighter;
    const foe = scene.dummyFighter;
    me.combatant.stamina = 100;
    const hp0 = foe.combatant.hp;
    intents.pressAbility('a2');
    run(1.2);
    expect(foe.combatant.hp).toBe(hp0); // still charging
    const spot = { x: me.x, y: me.y };
    intents.move.x = -1; // trying to walk away or turn does nothing while he fires
    run(2);
    expect(foe.combatant.hp).toBeLessThan(hp0 - 50);
    expect(Math.hypot(me.x - spot.x, me.y - spot.y)).toBeLessThan(0.3);
    scenes.clear();
  }, 60_000);

  it('Laser Pylons: two pylons come down in front of him and their lasers hurt the opponent; a blow destroys one; they are gone when it ends or the moment he is knocked out', async () => {
    const { scene, scenes, run } = await setup();
    const me = scene.playerFighter;
    const foe = scene.dummyFighter;
    me.combatant.stamina = 100;
    me.caster!.fillMeter();
    expect(scene.abilities!.tryCast(me, 'ult')).toBeNull();
    run(2.5);
    const pylons = scene.abilities!.world.pylons;
    expect(pylons.pylons).toHaveLength(2);
    for (const p of pylons.pylons) {
      const ahead = me.aim.x * (p.x - me.x) + me.aim.y * (p.y - me.y);
      expect(ahead, 'in front of him').toBeGreaterThan(1.5);
    }
    const foeHp = foe.combatant.hp;
    run(8);
    expect(foe.combatant.hp, 'the lasers reach the opponent').toBeLessThan(foeHp - 40);
    // A blow from the opponent destroys a pylon (40 durability).
    const target = pylons.pylons[0]!;
    pylons.hurt(target, 40, scene.abilities!);
    run(0.1);
    expect(pylons.pylons).not.toContain(target);
    run(12);
    expect(pylons.pylons).toHaveLength(0);
    // And a second time, cut short by his defeat.
    me.combatant.stamina = 100;
    me.caster!.fillMeter();
    run(2);
    expect(scene.abilities!.tryCast(me, 'ult')).toBeNull();
    run(2);
    expect(pylons.pylons.length).toBe(2);
    blow(scene, foe, me, 99999);
    run(0.5);
    expect(pylons.pylons).toHaveLength(0);
    scenes.clear();
  }, 90_000);

  it('an AI opponent knows a pylon can be broken: standing near one, far from Geargrind, it walks up and destroys it', async () => {
    const intents = new PlayerIntents();
    const scene = new FightArenaScene(
      { ...TRAINING_YARD, playerStart: { x: 4, y: 13 }, dummyStart: { x: 20, y: 13 } },
      new Container(),
      intents,
      () => ({ width: 1280, height: 720 }),
      false,
      { player: 'geargrind', opponent: 'rampage' },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    const run = (seconds: number, each?: () => void) => {
      for (let i = 0; i < Math.round(seconds / STEP); i++) {
        each?.();
        scenes.update(STEP);
        scenes.render(1, STEP);
      }
    };
    run(0.3);
    const me = scene.playerFighter;
    const ai = scene.dummyFighter;
    me.combatant.stamina = 100;
    me.caster!.fillMeter();
    expect(scene.abilities!.tryCast(me, 'ult')).toBeNull();
    const hold = () => me.placeAt({ x: 4, y: 13 });
    run(1.5, hold);
    const pylons = scene.abilities!.world.pylons;
    expect(pylons.pylons).toHaveLength(2);
    const first = pylons.pylons[0]!;
    // He stands a few metres from one pylon and well away from its owner.
    ai.placeAt({ x: first.x + 3.5, y: first.y });
    let destroyed = false;
    let targeted = false;
    run(10, () => {
      hold();
      if ((scene as unknown as { aiOnPylon: Set<string> }).aiOnPylon.size > 0) targeted = true;
      if (!pylons.pylons.includes(first)) destroyed = true;
    });
    expect(targeted, 'it chose the pylon as its target').toBe(true);
    expect(destroyed || first.hp < first.maxHp, 'it hit the pylon').toBe(true);
    scenes.clear();
  }, 90_000);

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
