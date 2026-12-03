import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

/** Owner, 04/12/2026: Spin Cycle on a fighter already on the ground sent both of them swinging round the map. */
async function run(opponent: string, down: boolean) {
  const scene = new FightArenaScene(
    { ...TRAINING_YARD, props: [], interiorWalls: [], playerStart: { x: 13, y: 13 }, dummyStart: { x: 14.3, y: 13 } },
    new Container(),
    new PlayerIntents(),
    () => ({ width: 1280, height: 720 }),
    false,
    { player: 'bohemeth', opponent, fightBack: false },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  const step = () => {
    scenes.update(STEP);
    scenes.render(1, STEP);
  };
  for (let i = 0; i < 12; i++) step();
  const me = scene.playerFighter;
  const foe = scene.dummyFighter;
  me.combatant.stamina = 100;
  if (down) (foe.combatant as unknown as { knockdownS: number }).knockdownS = 4;
  const start = { x: me.x, y: me.y };
  scene.abilities!.tryCast(me, 'a1', { x: foe.x, y: foe.y });
  let maxFar = 0;
  let maxSpeed = 0;
  let spun = false;
  const orbit: number[] = [];
  for (let i = 0; i < 60 * 9; i++) {
    const px = [me.x, me.y, foe.x, foe.y];
    step();
    maxFar = Math.max(maxFar, Math.hypot(me.x - start.x, me.y - start.y));
    maxSpeed = Math.max(maxSpeed, Math.hypot(me.x - px[0]!, me.y - px[1]!) / STEP);
    const s = scene.abilities!.world.spunBy(foe.name, scene.abilities!);
    if (s && s.hold >= 1) {
      spun = true;
      orbit.push(Math.hypot(foe.x - me.x, foe.y - me.y));
    }
  }
  scenes.clear();
  return { maxFar, maxSpeed, spun, orbit, end: Math.hypot(me.x - start.x, me.y - start.y) };
}

describe('Spin Cycle on a fighter who is already down', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it.each([
    ['goliath', true],
    ['goliath', false],
    ['training-dummy', true],
  ])(
    '%s (down: %s): the swinger stays put while swinging',
    async (opponent, down) => {
      const r = await run(opponent, down);
      console.log(
        opponent,
        down,
        JSON.stringify({ ...r, orbit: [Math.min(...r.orbit), Math.max(...r.orbit), r.orbit.length] }),
      );
      expect(r.maxFar).toBeLessThan(2.5);
      expect(r.maxSpeed).toBeLessThan(12);
    },
    60_000,
  );
});
