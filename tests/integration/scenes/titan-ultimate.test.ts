import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { OFFICE } from '../../../src/data/arenas/office';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

async function setup(gap: number, opponent = 'training-dummy', arena = TRAINING_YARD) {
  const intents = new PlayerIntents();
  const scene = new FightArenaScene(
    { ...arena, playerStart: { x: 13, y: 13 }, dummyStart: { x: 13 + gap, y: 13 } },
    new Container(),
    intents,
    () => ({ width: 1280, height: 720 }),
    false,
    { player: 'rampage', opponent, fightBack: false },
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
  scene.playerFighter.combatant.stamina = 100;
  return { intents, scene, scenes, run };
}

describe("Titan's ultimate and Ground Smash (owner, 09/12/2026)", () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('during Rampage Mode a heavy blow hurts him but never floors, stuns or staggers him', async () => {
    const t = await setup(3);
    t.scene.playerFighter.caster!.fillMeter();
    t.intents.pressAbility('ult');
    t.run(1.2);
    const c = t.scene.playerFighter.combatant;
    const before = c.hp;
    for (const heavy of [true, false]) {
      c.receive({ baseDamage: 30, attackerPower: 1, heavy, fromFront: true, critRoll: 0.99, staggers: true }, 0, 1);
      t.run(0.1);
      expect(c.state, `heavy ${heavy}`).toBe('free');
      expect(c.stunned).toBe(0);
    }
    expect(c.hp).toBeLessThan(before);
    t.scenes.clear();
  });

  it('after Rampage Mode ends he can be floored again', async () => {
    const t = await setup(3);
    t.scene.playerFighter.caster!.fillMeter();
    t.intents.pressAbility('ult');
    t.run(10.5);
    const c = t.scene.playerFighter.combatant;
    c.receive({ baseDamage: 30, attackerPower: 1, heavy: true, fromFront: true, critRoll: 0.99, staggers: true }, 0, 1);
    expect(c.stunned).toBeGreaterThan(0);
    t.scenes.clear();
  });

  it('lifts furniture much faster during Rampage Mode', async () => {
    const a = await setup(6, 'training-dummy', OFFICE);
    const prop = a.scene.props!.props.find((p) => p.kind.throwable && !p.broken)!;
    const f = a.scene.playerFighter;
    (a.scene as unknown as { liftProp(f: unknown, p: unknown): void }).liftProp(f, prop);
    const normal = f.liftTotalS;
    a.scenes.clear();
    const b = await setup(6, 'training-dummy', OFFICE);
    b.scene.playerFighter.caster!.fillMeter();
    b.intents.pressAbility('ult');
    b.run(1.2);
    const prop2 = b.scene.props!.props.find((p) => p.kind.throwable && !p.broken)!;
    (b.scene as unknown as { liftProp(f: unknown, p: unknown): void }).liftProp(b.scene.playerFighter, prop2);
    expect(b.scene.playerFighter.liftTotalS).toBeLessThan(normal * 0.5);
    b.scenes.clear();
  });

  for (const gap of [1.2, 2.5, 4, 5.2]) {
    it(`Ground Smash hurts and stuns an opponent ${gap} m away`, async () => {
      const t = await setup(gap);
      const foe = t.scene.dummyFighter;
      const hp = foe.combatant.hp;
      t.intents.pressAbility('a1');
      let stunned = 0;
      for (let i = 0; i < 90; i++) {
        t.run(STEP);
        stunned = Math.max(stunned, foe.combatant.stunned);
      }
      expect(foe.combatant.hp, 'damage').toBeLessThan(hp);
      expect(stunned, 'stun').toBeGreaterThan(0);
      t.scenes.clear();
    });
  }

  it('closer means harder: more damage at the centre than at the edge', async () => {
    const dmg = async (gap: number) => {
      const t = await setup(gap);
      const foe = t.scene.dummyFighter;
      const hp = foe.combatant.hp;
      t.intents.pressAbility('a1');
      t.run(1.5);
      t.scenes.clear();
      return hp - foe.combatant.hp;
    };
    expect(await dmg(1.2)).toBeGreaterThan(await dmg(5));
  });
});
