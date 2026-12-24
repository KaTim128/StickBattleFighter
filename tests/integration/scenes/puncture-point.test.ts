import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { PUNCTURE_KIT } from '../../../src/data/abilities/puncture';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

/** Puncture Point (owner brief 24/12/2026): a dodgeable injection that locks all abilities and the ultimate for exactly 12 s. */
describe('Puncture Point', { timeout: 60_000 }, () => {
  beforeAll(async () => {
    await initPhysics();
  });

  async function setup(player: string, opponent: string, gapM: number, fightBack = true) {
    const intents = new PlayerIntents();
    const scene = new FightArenaScene(
      { ...TRAINING_YARD, playerStart: { x: 13, y: 13 }, dummyStart: { x: 13 + gapM, y: 13 } },
      new Container(),
      intents,
      () => ({ width: 1280, height: 720 }),
      false,
      { player, opponent, fightBack },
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
    return { scene, scenes, run, me: scene.playerFighter, foe: scene.dummyFighter };
  }

  async function duel(gapM: number) {
    const { scene, scenes, run, me, foe } = await setup('puncture', 'inferno', gapM, false);
    foe.body!.setTranslation({ x: me.x + gapM, y: me.y }, true);
    run(0.05);
    me.faceToward(1, 0);
    me.caster!.fillMeter();
    const cast = () => scene.abilities!.tryCast(me, 'ult');
    const apart = () => {
      me.body!.setTranslation({ x: 4, y: 4 }, true);
      foe.body!.setTranslation({ x: 22, y: 22 }, true);
      run(0.3);
    };
    return { t: { scene, scenes, run, cast, apart }, me, foe };
  }

  it('injects for its damage and locks every ability and the ultimate for 12 seconds, but not the blows', async () => {
    const { t, foe } = await duel(3);
    const hp = foe.combatant.hp;
    expect(t.cast()).toBeNull();
    t.run(1);
    expect(hp - foe.combatant.hp).toBeGreaterThan(100);
    const c = foe.caster!;
    expect(c.sealedAll).toBe(true);
    expect(c.sealedLeftS).toBeGreaterThan(11);
    expect(c.sealedLeftS).toBeLessThanOrEqual(12);
    c.fillMeter();
    for (const slot of ['a1', 'a2', 'a3', 'a4', 'ult'] as const)
      expect(t.scene.abilities!.tryCast(foe, slot)).toBe('locked');
    expect(foe.combatant.canAct).toBe(true);
    // Keep them apart from here, so no hit pause stretches the measured time.
    t.apart();
    t.run(c.sealedLeftS - 0.2);
    expect(t.scene.abilities!.tryCast(foe, 'a1')).toBe('locked');
    t.run(0.4);
    expect(c.sealedAll).toBe(false);
    expect(c.check('a1', { canAct: true, airborne: false, stamina: 999 })).toBeNull();
    expect(c.check('ult', { canAct: true, airborne: false, stamina: 999 })).toBeNull();
    t.scenes.clear();
  });

  it('does nothing when the lunge is dodged', async () => {
    const { t, foe } = await duel(4);
    const hp = foe.combatant.hp;
    t.cast();
    // The focused stance is the warning; the line of the lunge is set as it ends, so step off it then.
    t.run(PUNCTURE_KIT.ult.castS + STEP * 2);
    foe.body!.setTranslation({ x: foe.x, y: foe.y + 3 }, true);
    t.run(1.5);
    expect(foe.combatant.hp).toBe(hp);
    expect(foe.caster!.sealedLeftS).toBe(0);
    t.scenes.clear();
  });

  it('is used by the computer player on a foe in reach whose abilities are free', async () => {
    const t = await setup('inferno', 'puncture', 3.5);
    const ai = t.foe;
    ai.caster!.fillMeter();
    let locked = false;
    for (let i = 0; i < 20 && !locked; i++) {
      t.run(1);
      ai.caster!.fillMeter();
      locked = t.me.caster!.sealedAll;
      t.me.combatant.heal(t.me.combatant.stats.maxHp);
    }
    expect(locked).toBe(true);
    t.scenes.clear();
  });
});
