import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import type { FighterEntity } from '../../../src/app/scenes/fighter-entity';
import type { SceneSummons } from '../../../src/app/scenes/scene-summons';
import { finalDefence } from '../../../src/characters/final-stats';
import { SceneManager } from '../../../src/core/scene';
import { JADE_MONKEY_KIT } from '../../../src/data/abilities/jade-spirits';
import { SPIRITUALMONK_KIT as K } from '../../../src/data/abilities/spiritualmonk';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

async function setup(foeAt = { x: 20, y: 13 }, opponent?: string) {
  const intents = new PlayerIntents();
  const scene = new FightArenaScene(
    { ...TRAINING_YARD, playerStart: { x: 12, y: 13 }, dummyStart: foeAt },
    new Container(),
    intents,
    () => ({ width: 1280, height: 720 }),
    false,
    { player: 'spiritualmonk', ...(opponent ? { opponent, difficulty: 'hard' } : {}) },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds / STEP); i++) {
      scenes.update(STEP);
      scenes.render(1, STEP);
    }
  };
  const runUntil = (done: () => boolean, limitS = 4) => {
    for (let i = 0; i < limitS / STEP && !done(); i++) run(STEP);
    return done();
  };
  run(0.2);
  const [me, foe] = [scene.playerFighter, scene.dummyFighter];
  const summons = (scene as unknown as { summons: SceneSummons }).summons;
  const spirit = (id: string): FighterEntity | undefined => summons.standing(me).find((f) => f.def.id === id);
  const cast = (slot: 'a1' | 'a2' | 'a3' | 'a4' | 'ult') => {
    me.combatant.stamina = me.combatant.stats.maxStamina;
    if (slot === 'ult') me.caster!.fillMeter();
    intents.pressAbility(slot);
    run(0.1);
    runUntil(() => me.caster!.cast === null, 4);
  };
  const strike = (damage = 100) =>
    me.combatant.receive({ baseDamage: damage, attackerPower: 1, heavy: false, fromFront: true, critRoll: 1 });
  return { intents, scene, scenes, run, runUntil, me, foe, spirit, cast, strike, summons };
}

describe('Spiritual Monk (owner, 26/12/2026)', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('calls a Monkey King as big as Titan, with 800 health and a guard, who goes and fights with his staff', async () => {
    const { scenes, spirit, cast, foe, runUntil } = await setup();
    cast('a1');
    const king = spirit('jade-monkey')!;
    expect(king.combatant.hp).toBe(800);
    expect(finalDefence(king.def)).toBeGreaterThan(1);
    const hp = foe.combatant.hp;
    expect(runUntil(() => foe.combatant.hp < hp, 6)).toBe(true);
    scenes.clear();
  });

  it('one blow breaks the barrier, sends every spirit away and leaves only what the barrier did not soak up', async () => {
    const { scenes, run, me, cast, strike, summons } = await setup();
    cast('a1');
    cast('a3');
    expect(summons.standing(me)).toHaveLength(2);
    const hp = me.combatant.hp;
    strike(100);
    run(STEP * 2);
    const lost = hp - me.combatant.hp;
    expect(lost).toBeGreaterThan(0);
    expect(lost).toBeLessThan(60);
    expect(me.combatant.ward!.layers).toBe(0);
    expect(summons.standing(me)).toHaveLength(0);
    scenes.clear();
  });

  it('the barrier forms again only after he has gone unhurt long enough', async () => {
    const { scenes, run, me, strike } = await setup();
    strike();
    run(me.combatant.ward!.spec.reformS - 1);
    strike();
    run(2);
    expect(me.combatant.ward!.layers).toBe(0);
    run(me.combatant.ward!.spec.reformS);
    expect(me.combatant.ward!.layers).toBe(1);
    scenes.clear();
  });

  it('Spiritual Sanctuary mends his spirits by 15% of their health and its layers take blows without losing them', async () => {
    const { scenes, run, me, cast, strike, spirit } = await setup({ x: 30, y: 24 });
    cast('a1');
    const king = spirit('jade-monkey')!;
    king.combatant.hp = 400;
    cast('a4');
    const hp = me.combatant.hp;
    expect(me.combatant.ward!.layers).toBe(4);
    strike();
    run(STEP * 2);
    expect(me.combatant.hp).toBe(hp);
    expect(me.combatant.ward!.layers).toBe(3);
    expect(spirit('jade-monkey')).toBeDefined();
    run(8);
    expect(king.combatant.hp - 400).toBeGreaterThanOrEqual(0.15 * king.combatant.healthMax - 2);
    expect(king.combatant.hp - 400).toBeLessThan(0.15 * king.combatant.healthMax + 5);
    scenes.clear();
  });

  it('pressing the call again sends the Monkey King the way he faces, at no cost', async () => {
    const { scenes, intents, run, runUntil, me, cast, spirit } = await setup({ x: 30, y: 24 });
    cast('a1');
    const king = spirit('jade-monkey')!;
    me.faceToward(0, -1);
    const stamina = me.combatant.stamina;
    intents.pressAbility('a1');
    run(STEP * 3);
    expect(king.summon!.order).toBeDefined();
    expect(me.combatant.stamina).toBeGreaterThanOrEqual(stamina);
    const order = king.summon!.order!;
    expect(runUntil(() => Math.hypot(king.x - order.x, king.y - order.y) < 1, 4)).toBe(true);
    scenes.clear();
  });

  it('Jade Palm does about 20 damage and drives the enemy far from the barrier', async () => {
    const { scenes, run, me, foe, cast } = await setup({ x: 15, y: 13 });
    const [hp, was] = [foe.combatant.hp, foe.x - me.x];
    cast('a2');
    run(1);
    expect(hp - foe.combatant.hp).toBeGreaterThan(10);
    expect(hp - foe.combatant.hp).toBeLessThan(36);
    expect(foe.x - me.x).toBeGreaterThan(was + 2);
    scenes.clear();
  });

  for (const [slot, d] of [
    ['a1', 4.5],
    ['a2', 3],
    ['a3', 1.6],
    ['a4', 6],
  ] as const)
    it(`the Monkey King lands ${JADE_MONKEY_KIT[slot].name} from ${d} m`, async () => {
      const { scenes, scene, runUntil, foe, cast, spirit } = await setup();
      cast('a1');
      const king = spirit('jade-monkey')!;
      runUntil(() => king.caster!.cast === null && king.combo.attack === null, 3);
      foe.placeAt({ x: 20, y: 20 });
      king.placeAt({ x: 20 - d, y: 20 });
      king.combatant.reset();
      foe.combatant.reset();
      const hp = foe.combatant.hp;
      const own = king.def.abilities![slot];
      king.caster!.reset();
      expect(scene.abilities!.tryCast(king, slot, { x: foe.x, y: foe.y })).toBeNull();
      const ok = runUntil(() => foe.combatant.hp < hp, own.castS + 1.2);
      expect(ok).toBe(true);
      scenes.clear();
    });

  it('the guardian stands between him and the threat, and his ultimate walks the arena without being touched', async () => {
    const { scenes, run, runUntil, me, foe, cast, spirit } = await setup({ x: 16, y: 13 });
    cast('a3');
    run(1);
    const guard = spirit('jade-guardian')!;
    expect(guard.x).toBeGreaterThan(me.x);
    expect(guard.x).toBeLessThan(foe.x);
    cast('ult');
    const giant = spirit('jade-celestial')!;
    run(0.5);
    expect(giant.combatant.sheltered).toBe(true);
    const hp = foe.combatant.hp;
    expect(runUntil(() => foe.combatant.hp < hp - 20, 8)).toBe(true);
    scenes.clear();
  });

  it('when he falls his spirits go with him', async () => {
    const { scenes, run, me, cast, strike, summons } = await setup();
    cast('a1');
    me.combatant.hp = 1;
    strike(400);
    run(0.2);
    expect(me.combatant.isKo).toBe(true);
    expect(summons.standing(me)).toHaveLength(0);
    scenes.clear();
  });

  it('the computer calls his spirits and fights with them', async () => {
    const { scenes, scene, runUntil, summons } = await setup({ x: 18, y: 13 }, 'spiritualmonk');
    const foe = scene.dummyFighter;
    expect(runUntil(() => summons.standing(foe).length > 0, 12)).toBe(true);
    scenes.clear();
  });

  it('no ability costs nothing but the ultimate, and the send order is free', () => {
    for (const s of ['a1', 'a2', 'a3', 'a4', 'a5'] as const) expect(K[s]!.staminaCost).toBeGreaterThan(0);
    expect(K.ult.staminaCost).toBe(0);
  });
});
