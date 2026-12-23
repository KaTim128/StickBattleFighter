import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

/**
 * Owner (21/12/2026): a blow only counts when it reaches the opponent's body ("the doctor should connect with the opponent's body to register as a hit").
 * Doctor Puncture's finger pokes and syringe, and Kahrok's tomahawk, land at touching distance and miss from a step further away.
 */
async function setup(player: string, gap: number) {
  const intents = new PlayerIntents();
  const scene = new FightArenaScene(
    { ...TRAINING_YARD, playerStart: { x: 10, y: 13 }, dummyStart: { x: 10 + gap, y: 13 } },
    new Container(),
    intents,
    () => ({ width: 1280, height: 720 }),
    false,
    { player, opponent: 'training-dummy' },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  const run = (s: number) => {
    for (let i = 0; i < Math.round(s / STEP); i++) scenes.update(STEP);
  };
  run(0.3);
  const foe = scene.dummyFighter;
  return { intents, run, lost: () => foe.combatant.stats.maxHp - foe.combatant.hp };
}

describe('touch attacks register only on contact (owner, 21/12/2026)', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  for (const [player, near, far] of [
    ['puncture', 0.75, 1.5],
    ['kahrok', 1.0, 1.9],
  ] as const) {
    it(`${player}: the tap attack lands at ${near} m and misses at ${far} m`, async () => {
      const close = await setup(player, near);
      close.intents.pressMelee();
      close.run(0.6);
      expect(close.lost()).toBeGreaterThan(0);
      const away = await setup(player, far);
      away.intents.pressMelee();
      away.run(0.6);
      expect(away.lost()).toBe(0);
    });
  }

  it('puncture: the syringe (Dead Arm) needs the needle to reach the body', async () => {
    const close = await setup('puncture', 0.75);
    close.intents.pressAbility('a2');
    close.run(1);
    expect(close.lost()).toBeGreaterThan(0);
    // He now darts up to 2 m before jabbing (owner, 22/12/2026), so the miss is measured from beyond the dart and the needle together.
    const away = await setup('puncture', 4);
    away.intents.pressAbility('a2');
    away.run(1);
    expect(away.lost()).toBe(0);
  });
});
