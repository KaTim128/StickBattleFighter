import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { kitWithOverrides } from '../../../src/characters/overrides';
import { SceneManager } from '../../../src/core/scene';
import { PUNCTURE_KIT } from '../../../src/data/abilities/puncture';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

/** Dr. Puncture's refinement (owner brief 22/12/2026): stacking paralysis, the syringe's lasting slow, Dead Arm and Nerve Lock. */
const STEP = 1 / 60;

async function setup() {
  const intents = new PlayerIntents();
  const scene = new FightArenaScene(
    { ...TRAINING_YARD, playerStart: { x: 13, y: 13 }, dummyStart: { x: 13.9, y: 13 } },
    new Container(),
    intents,
    () => ({ width: 1280, height: 720 }),
    false,
    { player: 'puncture', opponent: 'inferno', fightBack: false },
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
  const hit = (slot: 'a2' | 'a3' | 'a5') => {
    const def = PUNCTURE_KIT[slot]!;
    scene.abilities!.hitFighter('player', scene.dummyFighter.name, def.payload, { x: 1, y: 0 });
  };
  return { scene, scenes, run, hit, foe: scene.dummyFighter };
}

describe("Dr. Puncture's needles", () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('each needle adds its paralysis to the time left', async () => {
    const t = await setup();
    for (let i = 0; i < 5; i++) t.hit('a3');
    // 0.3 s a needle since 23/12/2026 (it was 1.5 s, 7.5 s for the fan).
    expect(t.foe.combatant.paralysedLeftS).toBeCloseTo(1.5, 5);
    t.run(1.2);
    expect(t.foe.combatant.state).toBe('stunned');
    t.run(0.6);
    expect(t.foe.combatant.state).toBe('free');
    t.scenes.clear();
  });

  it('each syringe dose slows a little more, and the third takes one regular ability for the match', async () => {
    const t = await setup();
    t.hit('a2');
    t.hit('a2');
    // 5 % of movement speed a dose since 23/12/2026, adding up, and one dose a jab.
    expect(t.foe.combatant.numbShare).toBeCloseTo(0.1, 6);
    expect(t.foe.combatant.status.speedFactor).toBeCloseTo(0.9, 6);
    expect(t.foe.notice?.text).toBe('DEAD ARM 2/3');
    const slots = ['a1', 'a2', 'a3', 'a4'] as const;
    const ready = () =>
      slots.filter((s) => t.foe.caster!.check(s, { canAct: true, airborne: false, stamina: 100 }) !== 'disabled');
    expect(ready()).toHaveLength(4);
    t.hit('a2');
    expect(ready()).toHaveLength(3);
    expect(t.foe.notice?.text).toContain('LOST');
    for (let i = 0; i < 6; i++) t.hit('a2');
    expect(ready()).toHaveLength(3);
    t.run(30);
    expect(ready()).toHaveLength(3);
    expect(t.foe.combatant.numbShare).toBeCloseTo(0.45, 6);
    t.scenes.clear();
  }, 60_000);

  it('Nerve Lock stops taps and heavy attacks for eight seconds and cannot be renewed', async () => {
    const t = await setup();
    t.hit('a5');
    t.run(1); // the hit's own flinch passes
    t.hit('a5');
    expect(t.foe.combatant.strikesSealedLeftS).toBeLessThan(7.2);
    t.run(1);
    t.foe.combo.press({ airborne: false, falling: false, forward: false });
    t.run(STEP);
    expect(t.foe.combo.attack).toBeNull();
    t.run(6.5);
    expect(t.foe.combatant.strikesSealedLeftS).toBe(0);
    t.foe.combo.press({ airborne: false, falling: false, forward: false });
    t.run(STEP);
    expect(t.foe.combo.attack).not.toBeNull();
    t.scenes.clear();
  }, 60_000);

  it('a value saved for the replaced third ability does not give its successor the old steering scramble', () => {
    const kit = kitWithOverrides('puncture', PUNCTURE_KIT, {
      puncture: { abilities: { a3: { 'payload.disrupt.durationS': 5 } } },
    });
    expect(kit.a3.payload.disrupt).toBeUndefined();
  });

  it('one syringe jab is one dose, however long the fighters stay touching', async () => {
    const t = await setup();
    const me = t.scene.playerFighter;
    me.body!.setTranslation({ x: t.foe.x - 1.2, y: t.foe.y }, true);
    t.run(0.1);
    me.faceToward(t.foe.x - me.x, t.foe.y - me.y);
    me.combatant.stamina = 100;
    t.scene.abilities!.tryCast(me, 'a2');
    t.run(2);
    expect(t.foe.combatant.status.stacks('numb')).toBe(1);
    t.scenes.clear();
  });
});
