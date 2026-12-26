import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

/** Reson in the real fight scene, the training dummy put `(dx, dy)` metres from him, and the ultimate pressed. */
async function ult(dx: number, dy: number, hurt?: { atS: number; how: 'punched' | 'floored' | 'grabbed' | 'bound' }) {
  const intents = new PlayerIntents();
  const scene = new FightArenaScene(
    { ...TRAINING_YARD, playerStart: { x: 12, y: 13 }, dummyStart: { x: 18, y: 13 } },
    new Container(),
    intents,
    () => ({ width: 1280, height: 720 }),
    false,
    { player: 'reson', opponent: 'training-dummy' },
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
  const [me, foe] = [scene.playerFighter, scene.dummyFighter];
  foe.body?.setTranslation({ x: me.x + dx, y: me.y + dy }, true);
  Object.assign(foe.curr, { x: me.x + dx, y: me.y + dy });
  Object.assign(foe.prev, { x: me.x + dx, y: me.y + dy });
  run(STEP);
  me.caster!.fillMeter();
  const hp = foe.combatant.hp;
  intents.pressAbility('ult');
  if (hurt) {
    run(hurt.atS);
    if (hurt.how === 'grabbed') scene.abilities!.hold(me.name, 2);
    else if (hurt.how === 'bound') scene.abilities!.bind(me.name, 2);
    else
      me.combatant.receive({
        baseDamage: 20,
        attackerPower: 1,
        heavy: hurt.how === 'floored',
        fromFront: true,
        critRoll: 1,
      });
    run(STEP);
    expect(me.combatant.state).toBe('free');
  }
  run(4);
  const lost = hp - foe.combatant.hp;
  scenes.clear();
  return lost;
}

describe("Reson's Shatterwave up close (owner, 26/12/2026: nothing happened with the opponent near him)", () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it.each([
    ['in front, touching', 0.6, 0],
    ['beside him', 0, 0.8],
    ['behind him', -0.8, 0],
    ['on top of him', 0.1, 0],
    ['mid range', 5, 0],
  ])(
    'hits a foe %s',
    async (_where, dx, dy) => {
      expect(await ult(dx as number, dy as number)).toBeGreaterThan(100);
    },
    60_000,
  );

  it.each([
    ['punched', 0.3],
    ['floored', 0.3],
    ['grabbed', 0.3],
    ['bound', 0.3],
    ['punched', 1.2],
    ['floored', 1.2],
    ['grabbed', 1.2],
  ] as const)(
    'cannot be %s out of it, %f s in',
    async (how, atS) => {
      expect(await ult(0.8, 0, { atS, how })).toBeGreaterThan(300);
    },
    60_000,
  );
});
