import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import type { FighterEntity } from '../../../src/app/scenes/fighter-entity';
import type { SceneAbilities } from '../../../src/app/scenes/scene-abilities';
import type { SceneSummons } from '../../../src/app/scenes/scene-summons';
import { finalDefence } from '../../../src/characters/final-stats';
import { BUILT_IN_LIBRARY } from '../../../src/characters/library';
import { applyOverride } from '../../../src/characters/overrides';
import { resolveCharacter } from '../../../src/characters/resolve';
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
  const walk = (x: number, seconds: number) => {
    intents.setMove('t', { x, y: 0 });
    run(seconds);
    intents.setMove('t', { x: 0, y: 0 });
    run(0.2);
  };
  return { walk, intents, scene, scenes, run, runUntil, me, foe, spirit, cast, strike, summons };
}

describe('Spiritual Monk (owner, 26/12/2026)', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  // The owner's redesign of 26/12/2026: the king is his ultimate and the bubble belongs to it. The earlier always-on barrier is superseded (spec §22).
  it('without his ultimate he has 600 health, walks on his own feet with no bubble, and a blow hurts him without sending the guardian away', async () => {
    const { scenes, run, me, cast, strike, spirit, walk } = await setup();
    expect(me.combatant.healthMax).toBe(600);
    expect(me.combatant.seated).toBe(false);
    cast('a3');
    const x = me.x;
    walk(-1, 0.5);
    expect(x - me.x).toBeGreaterThan(0.5);
    const hp = me.combatant.hp;
    strike(60);
    run(STEP * 2);
    expect(me.combatant.hp).toBeLessThan(hp);
    expect(spirit('jade-guardian')).toBeDefined();
    scenes.clear();
  });

  it('his ultimate seats him in a 50 HP bubble and puts the player in control of a Monkey King with 450 health, not of the monk', async () => {
    const { scenes, intents, run, runUntil, me, foe, cast, spirit, walk } = await setup();
    cast('ult');
    const king = spirit('jade-monkey')!;
    expect(king.combatant.hp).toBe(450);
    expect(finalDefence(king.def)).toBeGreaterThan(1);
    expect(me.combatant.ward!.hp).toBe(50);
    const [monkX, kingX] = [me.x, king.x];
    walk(1, 0.6);
    expect(king.x - kingX).toBeGreaterThan(1);
    expect(me.x).toBeCloseTo(monkX, 3);
    // Left alone he waits for the player; he does not go off by himself.
    const [x, y] = [king.x, king.y];
    run(1);
    expect(Math.hypot(king.x - x, king.y - y)).toBeLessThan(0.3);
    // His staff answers the attack button.
    foe.placeAt({ x: king.x + 1.2, y: king.y });
    const hp = foe.combatant.hp;
    intents.pressMelee();
    run(STEP);
    expect(runUntil(() => foe.combatant.hp < hp, 1.5)).toBe(true);
    // Nor does jumping or dodging move the monk.
    intents.pressDodge();
    run(0.5);
    expect(me.x).toBeCloseTo(monkX, 3);
    scenes.clear();
  });

  it('his fourth button goes back to the monk, whose ultimate button goes out to the king again; the king fights by himself meanwhile', async () => {
    const { scenes, scene, intents, run, runUntil, me, foe, cast, spirit, walk } = await setup();
    cast('ult');
    const king = spirit('jade-monkey')!;
    const names = () => scene.abilityHud!.slots.map((s) => s.name);
    expect(names()).toEqual(['Reaching Staff', 'Cloud Somersault', 'Staff Cyclone', 'Back to Monk', 'Pillar Slam']);
    intents.pressAbility('a4');
    run(STEP * 2);
    expect(names()).toEqual([K.a1.name, K.a2.name, K.a3.name, K.a4.name, 'Take the King']);
    const x = me.x;
    walk(-1, 0.4);
    expect(me.x).toBeCloseTo(x, 3); // still in his bubble
    const hp = foe.combatant.hp;
    expect(runUntil(() => foe.combatant.hp < hp, 8)).toBe(true); // nobody else is fighting
    intents.pressAbility('ult');
    run(0.3); // past the pause of his blow
    expect(names()[3]).toBe('Back to Monk');
    king.combatant.reset();
    king.caster!.reset();
    runUntil(() => king.combo.attack === null && king.caster!.cast === null, 2);
    intents.pressAbility('ult');
    run(STEP * 2);
    expect(king.caster!.cast?.def.id).toBe('pillarSlam');
    scenes.clear();
  });

  it('the bubble takes the blows until its 50 HP are gone; then the king goes, he is on his feet and the meter starts from nothing', async () => {
    const { scenes, run, me, cast, strike, spirit, walk } = await setup();
    cast('ult');
    const hp = me.combatant.hp;
    me.caster!.onDamage(5000, 5000);
    run(1);
    expect(me.caster!.meter).toBe(0); // it does not charge while he stands
    strike(50);
    run(0.1);
    expect(me.combatant.ward!.up).toBe(true);
    expect(spirit('jade-monkey')).toBeDefined();
    strike(500);
    run(0.1);
    expect(me.combatant.ward!.up).toBe(false);
    expect(spirit('jade-monkey')).toBeUndefined();
    expect(me.combatant.hp).toBe(hp);
    expect(me.caster!.meter).toBeLessThan(5);
    run(0.6);
    const x = me.x;
    walk(-1, 0.5);
    expect(x - me.x).toBeGreaterThan(0.5);
    run(1);
    expect(me.caster!.meter).toBeGreaterThan(0);
    scenes.clear();
  });

  it('when the Monkey King falls the bubble bursts and the ultimate has to be charged again', async () => {
    const { scenes, run, me, cast, spirit } = await setup();
    cast('ult');
    const king = spirit('jade-monkey')!;
    king.combatant.hp = 1;
    king.combatant.receive({ baseDamage: 200, attackerPower: 1, heavy: false, fromFront: true, critRoll: 1 });
    run(0.2);
    expect(me.combatant.seated).toBe(false);
    expect(me.combatant.isKo).toBe(false);
    expect(me.caster!.meter).toBeLessThan(5);
    scenes.clear();
  });

  /** In the bubble with the king out of the way at half health, and the player back on the monk. */
  async function mender() {
    const t = await setup({ x: 15, y: 13 });
    t.cast('ult');
    const king = t.spirit('jade-monkey')!;
    t.intents.pressAbility('a4');
    t.run(STEP * 2);
    king.placeAt({ x: 4, y: 4 });
    king.combatant.hp = 400;
    return { ...t, king };
  }

  it('from the bubble a palm that lands mends the king a little', async () => {
    const { scenes, run, me, foe, cast, king } = await mender();
    foe.placeAt({ x: me.x + 3, y: me.y });
    cast('a2');
    run(0.5);
    const share = K.a2.payload.mendSpirits! * king.combatant.healthMax;
    expect(king.combatant.hp - 400).toBeGreaterThanOrEqual(share - 1);
    expect(king.combatant.hp - 400).toBeLessThan(share + 10);
    scenes.clear();
  });

  it('from the bubble Sanctuary mends the king by 15% of his health and takes the edge off blows on the bubble', async () => {
    const { scenes, run, me, foe, cast, strike, king } = await mender();
    foe.placeAt({ x: 28, y: 22 });
    cast('a4');
    const before = me.combatant.ward!.hp;
    strike(50);
    run(STEP * 2);
    expect(before - me.combatant.ward!.hp).toBeCloseTo((50 / finalDefence(me.def)) * 0.6, 0);
    run(8);
    expect(king.combatant.hp - 400).toBeGreaterThanOrEqual(0.1 * king.combatant.healthMax - 2);
    scenes.clear();
  });

  it('Jade Repulsion hurts and throws back everyone round him', async () => {
    const { scenes, run, me, foe, cast } = await setup({ x: 13.6, y: 13 });
    const [hp, was] = [foe.combatant.hp, foe.x - me.x];
    cast('a1');
    run(0.8);
    expect(foe.combatant.hp).toBeLessThan(hp);
    expect(foe.x - me.x).toBeGreaterThan(was + 1);
    scenes.clear();
  });

  // The staff is a real pole: what it draws is what it hits (owner, 26/12/2026).
  it('the staff strikes along its whole drawn length, in any direction, throws them away from it, and never reaches past it', async () => {
    const { scenes, run, foe, cast, spirit, scene } = await setup({ x: 13, y: 18 });
    cast('ult');
    const king = spirit('jade-monkey')!;
    const world = (scene as unknown as { abilities: SceneAbilities }).abilities.world;
    const staff = JADE_MONKEY_KIT.a1;
    const reach = staff.delivery.type === 'strike' ? staff.delivery.reachM : 0;
    const thrust = (angle: number, awayM: number) => {
      king.placeAt({ x: 14, y: 11 });
      foe.combatant.reset();
      foe.placeAt({ x: 14 + Math.cos(angle) * awayM, y: 11 + Math.sin(angle) * awayM });
      run(0.1);
      king.caster!.reset();
      king.combatant.stamina = king.combatant.stats.maxStamina;
      const hp = foe.combatant.hp;
      const far = Math.hypot(foe.x - king.x, foe.y - king.y);
      expect((scene as unknown as { abilities: SceneAbilities }).abilities.tryCast(king, 'a1', foe)).toBeNull();
      let drawn = 0;
      let struckAt = -1;
      for (let i = 0; i < 60; i++) {
        run(STEP);
        drawn = Math.max(drawn, world.poles.find((p) => p.casterId === king.name)?.lengthM ?? 0);
        if (struckAt < 0 && foe.combatant.hp < hp) struckAt = drawn;
      }
      return { hurt: hp - foe.combatant.hp, struckAt, drawn, pushed: Math.hypot(foe.x - 14, foe.y - 11) - far };
    };
    for (const angle of [0, 0.8, Math.PI / 2, 2.4, Math.PI, -0.8]) {
      const r = thrust(angle, reach - 0.4);
      expect(r.hurt, `angle ${angle}`).toBeGreaterThan(15);
      expect(r.pushed, `angle ${angle}`).toBeGreaterThan(0.8);
      expect(r.struckAt).toBeGreaterThan(reach - 1.6); // not before the tip has got there
      expect(thrust(angle, reach + 1.2).hurt).toBeLessThanOrEqual(0);
    }
    scenes.clear();
  }, 30_000);

  it('the admin’s bubble settings are the ones the bubble in play has', () => {
    const lib = applyOverride(BUILT_IN_LIBRARY, 'spiritualmonk', { stats: { 'ward.hp': 85, 'ward.breakStunS': 0.2 } });
    expect(resolveCharacter('spiritualmonk', lib).stats.ward).toEqual({ hp: 85, breakStunS: 0.2 });
  });

  it('a computer opponent goes for the bubble instead of the spirits, and gets rid of them by breaking it', async () => {
    const { scenes, run, me, foe, cast, spirit } = await setup({ x: 17, y: 13 }, 'inferno');
    foe.combatant.adoptVeil(null);
    cast('ult');
    let onBubble = 0;
    let looks = 0;
    let broken = false;
    for (let i = 0; i < 60 * 25 && !broken && !foe.combatant.isKo; i++) {
      run(STEP);
      foe.combatant.heal(5); // only who it goes for is asked here, not who wins
      looks++;
      if (foe.aiTargetId === me.name) onBubble++;
      broken = !me.combatant.seated;
    }
    expect(onBubble / looks).toBeGreaterThan(0.95);
    expect(broken).toBe(true);
    run(1.5);
    expect(spirit('jade-monkey')).toBeUndefined();
    scenes.clear();
  }, 60_000);

  it('Jade Palm does about 45 damage and drives the enemy far back', async () => {
    const { scenes, run, me, foe, cast } = await setup({ x: 15, y: 13 });
    const [hp, was] = [foe.combatant.hp, foe.x - me.x];
    cast('a2');
    run(1);
    expect(hp - foe.combatant.hp).toBeGreaterThan(30);
    expect(hp - foe.combatant.hp).toBeLessThan(65);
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
      cast('ult');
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

  it('the guardian stands between him and the threat', async () => {
    const { scenes, run, me, foe, cast, spirit } = await setup({ x: 16, y: 13 });
    cast('a3');
    run(1);
    const guard = spirit('jade-guardian')!;
    expect(guard.x).toBeGreaterThan(me.x);
    expect(guard.x).toBeLessThan(foe.x);
    scenes.clear();
  });

  it('when he falls his spirits go with him', async () => {
    const { scenes, run, me, cast, strike, summons } = await setup();
    cast('a3');
    me.combatant.hp = 1;
    strike(400);
    run(0.2);
    expect(me.combatant.isKo).toBe(true);
    expect(summons.standing(me)).toHaveLength(0);
    scenes.clear();
  });

  it('the computer calls his king when his meter is full, and the king fights by himself', async () => {
    const { scenes, scene, runUntil, me, summons } = await setup({ x: 18, y: 13 }, 'spiritualmonk');
    const foe = scene.dummyFighter;
    foe.caster!.fillMeter();
    expect(runUntil(() => foe.combatant.seated, 12)).toBe(true);
    const king = summons.standing(foe).find((f) => f.def.id === 'jade-monkey')!;
    expect(king.summon!.steered).toBeFalsy();
    const [hp, x] = [me.combatant.hp, foe.x];
    expect(runUntil(() => me.combatant.hp < hp, 8)).toBe(true);
    if (foe.combatant.seated) expect(foe.x).toBeCloseTo(x, 3);
    scenes.clear();
  });

  it('every ability but the ultimate costs stamina', () => {
    for (const s of ['a1', 'a2', 'a3', 'a4', 'a5'] as const) expect(K[s]!.staminaCost).toBeGreaterThan(0);
    expect(K.ult.staminaCost).toBe(0);
  });
});
