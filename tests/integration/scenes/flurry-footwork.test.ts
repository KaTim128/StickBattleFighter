import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

/** Owner (22/12/2026): a heavy weapon swing is never rooted: the fighter steps at the target and can shift a little with the stick. */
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
  scene.playerFighter.combatant.stamina = 100;
  const foe = scene.dummyFighter;
  return {
    scene,
    intents,
    run,
    me: scene.playerFighter,
    foe,
    lost: () => foe.combatant.stats.maxHp - foe.combatant.hp,
  };
}

describe('flurry footwork (owner, 22/12/2026)', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  // Dr. Puncture's ultimate was a flurry too until X-Ray Precision replaced it (owner, 22/12/2026).
  for (const [player, slot] of [['kahrok', 'a4']] as const) {
    it(`${player}: the flurry runs in from a distance and connects`, async () => {
      const t = await setup(player, 4);
      t.me.caster!.fillMeter();
      expect(t.scene.abilities!.tryCast(t.me, slot)).toBeNull();
      t.run(3.5);
      expect(t.me.x).toBeGreaterThan(11.5);
      expect(t.lost()).toBeGreaterThan(0);
    });
  }

  it('Whirling Club: the stick shifts him a little while he swings, never a dash', async () => {
    const t = await setup('kahrok', 1.2);
    expect(t.scene.abilities!.tryCast(t.me, 'a4')).toBeNull();
    t.intents.setMove('keyboard', { x: 0, y: 1 });
    const from = { x: t.me.x, y: t.me.y };
    t.run(1.5);
    const moved = Math.hypot(t.me.x - from.x, t.me.y - from.y);
    expect(moved).toBeGreaterThan(0.5);
    expect(moved).toBeLessThan(3);
  });
});
