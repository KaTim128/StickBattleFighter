import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;
/** Owner, 04/12/2026: Goliath's ultimate hits all round him and turns to face the enemy he can see. */
async function setup(angleDeg: number, gap = 1.2) {
  const a = (angleDeg * Math.PI) / 180;
  const intents = new PlayerIntents();
  const scene = new FightArenaScene(
    {
      ...TRAINING_YARD,
      playerStart: { x: 13, y: 13 },
      dummyStart: { x: 13 + Math.cos(a) * gap, y: 13 + Math.sin(a) * gap },
    },
    new Container(),
    intents,
    () => ({ width: 1280, height: 720 }),
    false,
    { player: 'goliath', opponent: 'training-dummy', fightBack: false },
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
  scene.drainEvents();
  const me = scene.playerFighter;
  const foe = scene.dummyFighter;
  me.faceToward(1, 0); // he starts facing +x, whatever side the enemy is on
  me.caster!.fillMeter();
  intents.pressAbility('ult');
  run(STEP * 2);
  return { scene, scenes, run, me, foe };
}
const facing = (t: Awaited<ReturnType<typeof setup>>) => {
  const dx = t.foe.x - t.me.x;
  const dy = t.foe.y - t.me.y;
  const d = Math.hypot(dx, dy) || 1;
  return (t.me.aim.x * dx + t.me.aim.y * dy) / d;
};

describe("Goliath's ultimate all round him", () => {
  beforeAll(async () => {
    await initPhysics();
  });

  for (const [name, angle] of [
    ['in front', 0],
    ['behind', 180],
    ['on his left', 90],
    ['on his right', 270],
    ['behind and to a side', 135],
  ] as const) {
    it(`hits an enemy ${name}, turns to face them, and a blow hurts once`, async () => {
      const t = await setup(angle);
      const hp0 = t.foe.combatant.hp;
      // One blow, one hit: every step the enemy loses health is one blow landing, never two for the same punch.
      let drops = 0;
      let last = hp0;
      for (let i = 0; i < 96; i++) {
        t.run(STEP);
        if (t.foe.combatant.hp < last) drops++;
        last = t.foe.combatant.hp;
      }
      expect(t.me.caster?.cast?.def.id).toBe('relentlessBarrage');
      expect(t.foe.combatant.hp, 'the enemy is hurt').toBeLessThan(hp0);
      expect(facing(t), 'he faces them').toBeGreaterThan(0.85);
      const blows = t.scene.abilities!.world.flurryOf(t.me.name)?.blow ?? 0;
      expect(drops).toBeGreaterThan(0);
      expect(drops).toBeLessThanOrEqual(blows + 1);
      t.scenes.clear();
    }, 60_000);
  }

  it('turns with an enemy that moves round behind him while the ultimate goes on', async () => {
    const t = await setup(0, 1.3);
    t.run(0.8);
    t.foe.placeAt({ x: t.me.x - 1.2, y: t.me.y });
    t.run(0.6);
    expect(t.me.caster?.cast?.def.id).toBe('relentlessBarrage');
    expect(facing(t)).toBeGreaterThan(0.85);
    t.scenes.clear();
  }, 60_000);

  it('a blinded Goliath cannot find the enemy to turn to, but still hits what is within reach of his blows', async () => {
    const t = await setup(180);
    t.me.combatant.blind(6);
    const hp0 = t.foe.combatant.hp;
    t.run(1.4);
    expect(t.me.combatant.blinded).toBe(true);
    expect(facing(t), 'blinded: no tracking, he keeps the way he was facing').toBeLessThan(0);
    expect(t.foe.combatant.hp).toBeLessThan(hp0);
    t.scenes.clear();
  }, 60_000);

  it('does not swing at an enemy out of reach', async () => {
    const t = await setup(180, 4);
    const hp0 = t.foe.combatant.hp;
    t.run(1);
    expect(t.foe.combatant.hp).toBe(hp0);
    t.scenes.clear();
  }, 60_000);
});
