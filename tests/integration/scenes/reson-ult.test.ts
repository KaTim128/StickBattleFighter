import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

/** Reson in the real fight scene, the training dummy put `(dx, dy)` metres from him, and the ultimate pressed. */
async function ult(dx: number, dy: number, flooredAtS?: number) {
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
  if (flooredAtS !== undefined) {
    run(flooredAtS);
    me.combatant.receive({ baseDamage: 20, attackerPower: 1, heavy: true, fromFront: true, critRoll: 1 });
    run(STEP);
    expect(me.combatant.state).toBe('knockdown');
  }
  run(4);
  const lost = hp - foe.combatant.hp;
  scenes.clear();
  return lost;
}

describe("Reson's Shatterwave (owner, 26/12/2026: back to the version before it came from his mouth)", () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it.each([
    ['in front, touching', 0.6],
    ['mid range', 5],
  ])(
    'all three waves reach a foe %s',
    async (_where, dx) => {
      expect(await ult(dx as number, 0)).toBeGreaterThan(300);
    },
    60_000,
  );

  it('no longer keeps him on his feet: a heavy blow floors him in the middle of it', async () => {
    expect(await ult(3, 0, 0.3)).toBeGreaterThan(0);
  }, 60_000);
});
