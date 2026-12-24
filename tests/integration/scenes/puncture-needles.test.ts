import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { exploitFactor } from '../../../src/app/scenes/scene-abilities';
import { kitWithOverrides } from '../../../src/characters/overrides';
import { SceneManager } from '../../../src/core/scene';
import { PUNCTURE_KIT } from '../../../src/data/abilities/puncture';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

/** Dr. Puncture's refinement (owner brief 22/12/2026): stacking paralysis, and the weakening rework (owner 24/12/2026): Dead Arm, Nerve Lock, Nerve Pin. */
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
  const hit = (slot: 'a1' | 'a2' | 'a3' | 'a5') => {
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
    for (let i = 0; i < 5; i++) t.hit('a5');
    // 0.2 s a needle since 24/12/2026 (it was 0.3 s).
    expect(t.foe.combatant.paralysedLeftS).toBeCloseTo(1, 5);
    t.run(0.7);
    expect(t.foe.combatant.state).toBe('stunned');
    t.run(0.6);
    expect(t.foe.combatant.state).toBe('free');
    t.scenes.clear();
  });

  const ready = (t: Awaited<ReturnType<typeof setup>>) =>
    (['a1', 'a2', 'a3', 'a4'] as const).filter(
      (slot) => t.foe.caster!.check(slot, { canAct: true, airborne: false, stamina: 100 }) !== 'locked',
    );

  it('Dead Arm makes cooldowns 40% longer for the rest of the match, once, and leaves the ultimate alone', async () => {
    const t = await setup();
    const caster = t.foe.caster!;
    t.hit('a2');
    expect(t.foe.notice?.text).toContain('+40%');
    t.hit('a2');
    expect(caster.cooldownTax).toBeCloseTo(1.4, 6);
    t.run(30);
    expect(caster.cooldownTax).toBeCloseTo(1.4, 6);
    caster.start('a1');
    expect(caster.cooldown('a1')).toBeCloseTo(caster.def('a1').cooldownS * 1.4, 5);
    caster.interrupt(true);
    caster.fillMeter();
    caster.start('ult');
    expect(caster.cooldown('ult')).toBeCloseTo(caster.def('ult').cooldownS, 5);
    t.scenes.clear();
  }, 60_000);

  it('Nerve Lock locks every regular ability for ten seconds, never the ultimate, and cannot be renewed', async () => {
    const t = await setup();
    t.hit('a3');
    expect(ready(t)).toHaveLength(0);
    t.foe.caster!.fillMeter();
    expect(t.foe.caster!.check('ult', { canAct: true, airborne: false, stamina: 100 })).not.toBe('locked');
    t.run(2);
    t.hit('a3');
    // About eight left (hit-stop holds the clock for a few steps): the second hit added nothing.
    expect(t.foe.caster!.sealedLeftS).toBeLessThan(8.3);
    // Tap attacks stay his: only abilities are locked.
    t.foe.combo.press({ airborne: false, falling: false, forward: false });
    t.run(STEP);
    expect(t.foe.combo.attack).not.toBeNull();
    t.run(8.4);
    expect(t.foe.caster!.sealedLeftS).toBe(0);
    expect(ready(t)).toHaveLength(4);
    t.scenes.clear();
  }, 60_000);

  it('a Nerve Lock that meets nobody leaves him open', async () => {
    const t = await setup();
    const me = t.scene.playerFighter;
    me.body!.setTranslation({ x: t.foe.x - 7, y: t.foe.y }, true);
    t.run(0.1);
    me.faceToward(1, 0);
    me.combatant.stamina = 100;
    t.scene.abilities!.tryCast(me, 'a3');
    let open = false;
    for (let i = 0; i < 90 && !open; i++) {
      t.run(STEP);
      open = me.combatant.state === 'stunned';
    }
    expect(open).toBe(true);
    expect(t.foe.caster!.sealedLeftS).toBe(0);
    t.run(0.8);
    expect(me.combatant.canAct).toBe(true);
    t.scenes.clear();
  }, 60_000);

  it('Nerve Pin reaches across the floor, and a weakened opponent takes more from what he lands', async () => {
    const t = await setup();
    const me = t.scene.playerFighter;
    me.body!.setTranslation({ x: t.foe.x - 7, y: t.foe.y }, true);
    t.run(0.1);
    me.faceToward(1, 0);
    me.combatant.stamina = 100;
    const full = t.foe.combatant.hp;
    t.scene.abilities!.tryCast(me, 'a1');
    t.run(0.8);
    expect(t.foe.combatant.hp).toBeLessThan(full);
    expect(t.foe.combatant.slowed).toBe(true);
    expect(exploitFactor(me, t.foe)).toBeCloseTo(1.12, 6);
    t.run(3);
    expect(exploitFactor(me, t.foe)).toBe(1);
    t.scenes.clear();
  }, 60_000);

  it('a value saved for the replaced third ability does not give its successor the old steering scramble', () => {
    const kit = kitWithOverrides('puncture', PUNCTURE_KIT, {
      puncture: { abilities: { a3: { 'payload.disrupt.durationS': 5 } } },
    });
    expect(kit.a3.payload.disrupt).toBeUndefined();
  });
});
