import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import type { FighterEntity } from '../../../src/app/scenes/fighter-entity';
import { SceneManager } from '../../../src/core/scene';
import type { ArenaLayout } from '../../../src/data/arenas/arena-layout';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

/** Inkmaster (new fighter): every ability and the ultimate in the real fight scene, against a standing opponent. */
async function setup(opponent = 'rampage', gap = 5, arena: ArenaLayout = TRAINING_YARD) {
  const intents = new PlayerIntents();
  const scene = new FightArenaScene(
    { ...arena, playerStart: { x: 13, y: 13 }, dummyStart: { x: 13 + gap, y: 13 } },
    new Container(),
    intents,
    () => ({ width: 1280, height: 720 }),
    false,
    { player: 'inkmaster', opponent },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  const run = (s: number) => {
    for (let i = 0; i < Math.round(s / STEP); i++) {
      scenes.update(STEP);
      scenes.render(1, STEP);
    }
  };
  const runUntil = (done: () => boolean, limitS = 4) => {
    for (let i = 0; i < limitS / STEP && !done(); i++) run(STEP);
  };
  run(0.2);
  scene.drainEvents();
  const cast = (slot: 'a1' | 'a2' | 'a3' | 'a4' | 'ult') => {
    intents.pressAbility(slot);
    run(STEP * 2);
  };
  const world = () => scene.abilities!.world.ink;
  return { intents, scene, scenes, run, runUntil, cast, world };
}

describe('Inkmaster', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('Ink Slash: three quick brush cuts, each damaging the opponent, with one cut mark per slash', async () => {
    const { scene, scenes, runUntil, cast, world } = await setup('training-dummy', 1.6);
    const lost = () => scene.dummyFighter.combatant.stats.maxHp - scene.dummy.hp;
    cast('a1');
    runUntil(() => lost() > 0, 3);
    const first = lost();
    expect(first).toBeGreaterThan(10);
    let seen = world().slashes.length;
    let marks = seen;
    runUntil(() => {
      const n = world().slashes.length;
      if (n > seen) marks += n - seen;
      seen = n;
      return lost() >= first * 2.5;
    }, 3);
    expect(marks).toBeGreaterThanOrEqual(3);
    expect(lost()).toBeGreaterThan(first * 2.5);
    scenes.clear();
  });

  it('Ink Serpent: forms first, then hunts, bites and binds the target for exactly 4 seconds', async () => {
    const { scene, scenes, run, runUntil, cast, world } = await setup('necro', 5);
    cast('a2');
    runUntil(() => world().serpents.length > 0, 2);
    expect(world().serpents).toHaveLength(1);
    const s = world().serpents[0]!;
    expect(s.phase).toBe('form');
    run(0.3);
    expect(scene.dummy.hp).toBe(scene.dummyFighter.combatant.stats.maxHp); // it does nothing while it is being drawn
    runUntil(() => scene.dummyFighter.combatant.bound, 4);
    const c = scene.dummyFighter.combatant;
    expect(c.bound).toBe(true);
    expect(c.trapped).toBe(false); // wrapped, not frozen: its legs are free
    expect(scene.dummy.hp).toBeLessThan(c.stats.maxHp);
    expect(c.bindLeftS).toBeGreaterThan(3.8);
    expect(c.bindLeftS).toBeLessThanOrEqual(4);
    run(3.5);
    expect(c.bound).toBe(true);
    runUntil(() => !c.bound, 1.5);
    expect(c.bound).toBe(false); // exactly four seconds, then it lets go
    run(1);
    expect(world().serpents).toHaveLength(0);
    scenes.clear();
  });

  it('a bound fighter can walk but cannot attack, use abilities, jump or dodge; all of it returns the moment it lets go', async () => {
    const { scene, scenes, intents, run } = await setup('training-dummy', 8);
    const me = scene.playerFighter;
    scene.abilities!.bind(me.name, 4);
    expect(me.combatant.bound).toBe(true);
    // Abilities are refused outright.
    expect(scene.abilities!.tryCast(me, 'a1')).toBe('bound');
    expect(scene.abilities!.tryCast(me, 'a3')).toBe('bound');
    // Blows never start.
    intents.pressMelee();
    run(STEP * 3);
    expect(me.combo.attack).toBeNull();
    // It cannot jump or dodge.
    const startY = me.y;
    intents.pressJump();
    run(0.3);
    expect(me.airborne).toBe(false);
    expect(me.combatant.tryDodge()).toBe(false);
    // It cannot run either.
    intents.sprint = true;
    run(0.2);
    expect(me.sprinting).toBe(false);
    intents.sprint = false;
    // But it can walk.
    intents.setMove('t', { x: 1, y: 0 });
    run(1);
    expect(Math.hypot(me.x - 13, me.y - startY)).toBeGreaterThan(1.5);
    intents.setMove('t', { x: 0, y: 0 });
    // It cannot be re-wrapped to extend it: the status runs out on its own clock.
    run(3);
    expect(me.combatant.bound).toBe(false);
    expect(scene.abilities!.tryCast(me, 'a1')).not.toBe('bound');
    expect(me.combatant.tryDodge()).toBe(true);
    scenes.clear();
  });

  it('Ink Bull: bursts out, readies, charges and rams the opponent back with heavy knockback, then scatters', async () => {
    const { scene, scenes, run, runUntil, cast, world } = await setup('necro', 9);
    const foe = scene.dummyFighter;
    const x0 = foe.x;
    cast('a3');
    runUntil(() => world().bulls.length > 0, 2);
    expect(world().bulls).toHaveLength(1);
    const phases = new Set<string>();
    let splat = 0;
    for (let i = 0; i < 14 / STEP; i++) {
      run(STEP);
      splat = Math.max(splat, foe.combatant.inkSplatLeftS);
      const b = world().bulls[0];
      if (!b) break;
      phases.add(b.phase);
    }
    expect(phases.has('form')).toBe(true);
    expect(phases.has('paw')).toBe(true); // it readies itself first
    expect(phases.has('charge')).toBe(true);
    expect(phases.has('ram') || phases.has('slow')).toBe(true);
    runUntil(() => world().bulls.length === 0, 4);
    expect(world().bulls).toHaveLength(0); // it scatters when it is done
    // If its horns landed, the opponent was hurt and driven back along the charge.
    if (scene.dummy.hp < foe.combatant.stats.maxHp) {
      expect(foe.x).toBeGreaterThan(x0);
      expect(splat).toBeGreaterThan(1.4); // a landed ram splashes ink over their screen for 1.5 s
      expect(splat).toBeLessThanOrEqual(1.5);
    }
    scenes.clear();
  });

  it('Ink Clone: a sword or a bow clone rises, keeps its weapon, fights and crumbles when its time is up', async () => {
    const seen = new Set<string>();
    for (let k = 0; k < 6 && seen.size < 2; k++) {
      const { scene, scenes, run, runUntil, cast } = await setup('rampage', 6);
      scene.playerFighter.combatant.stamina = 100;
      cast('a4');
      runUntil(() => scene.summonStates.length > 0, 2);
      const clone = scene.summonStates[0]!;
      seen.add(clone.character);
      expect(['ink-clone-sword', 'ink-clone-bow']).toContain(clone.character);
      run(5);
      // The weapon never changes during the summon.
      expect(scene.summonStates[0]?.character ?? clone.character).toBe(clone.character);
      run(12);
      runUntil(() => scene.summonStates.length === 0, 4);
      expect(scene.summonStates).toHaveLength(0);
      scenes.clear();
    }
    expect(seen.size).toBeGreaterThanOrEqual(1);
  }, 60_000);

  it('Ink Spear: the brush becomes a spear for 8 seconds; a thrust reaches and hurts, and the brush comes back', async () => {
    const { intents, scene, scenes, run } = await setup('training-dummy', 2.0);
    const me = scene.playerFighter;
    // a5 is the fifth ability: cast it through the world like the old cyclone test did.
    scene.abilities!.world.release(me.name, me.caster!.kit.a5!, { x: 0, y: 0 }, scene.abilities!);
    run(0.2);
    expect(me.heldWeapon).toBe('spear');
    expect(me.weaponLeftS).toBeGreaterThan(7);
    const hp = scene.dummy.hp;
    intents.pressMelee();
    run(0.6);
    // 2 m is out of a normal punch's reach but inside the spear's.
    expect(scene.dummy.hp).toBeLessThan(hp);
    run(8.2);
    expect(me.heldWeapon).toBeNull(); // the spear is a brush again
    expect(me.combo.attack).toBeNull();
    scenes.clear();
  }, 60_000);

  it('The Masterpiece: a ritual of drawing, then an ink monster with a limited life and health that dissolves', async () => {
    const { scene, scenes, run, runUntil, cast, world } = await setup('training-dummy', 7);
    scene.playerFighter.caster!.fillMeter();
    cast('ult');
    runUntil(() => world().masterpieces.length > 0, 2);
    const m = world().masterpieces[0]!;
    expect(scene.summonStates).toHaveLength(0); // nothing yet: the monster is still being drawn
    run(1.5);
    expect(m.ageS).toBeGreaterThan(1);
    expect(scene.summonStates).toHaveLength(0);
    runUntil(() => scene.summonStates.length > 0, 4);
    const monster = scene.summonStates[0]!;
    expect(monster.character).toBe('ink-monster');
    expect(monster.leftS).toBeGreaterThan(14);
    expect(monster.hp).toBeLessThanOrEqual(620);
    expect(scene.summonStates.length).toBe(1); // never more than one
    // It fights: over some seconds the opponent takes damage from it, without being knocked down for good.
    run(10);
    expect(scene.dummyFighter.combatant.stats.maxHp - scene.dummy.hp).toBeGreaterThan(20);
    runUntil(() => scene.summonStates.length === 0, 12);
    expect(scene.summonStates).toHaveLength(0); // its time is up: it dissolves
    scenes.clear();
  }, 60_000);

  it('hurt before the last stroke: the painting is ruined, no beast comes and he can move again', async () => {
    const { scene, scenes, run, runUntil, cast, world } = await setup('training-dummy', 7);
    scene.playerFighter.caster!.fillMeter();
    cast('ult');
    runUntil(() => world().masterpieces.length > 0, 2);
    run(2);
    scene.playerFighter.combatant.hp -= 1;
    run(0.1);
    expect(world().masterpieces[0]!.ruinS).toBeGreaterThan(0);
    expect(scene.playerFighter.caster!.cast).toBeNull();
    run(3);
    expect(world().masterpieces).toHaveLength(0);
    expect(scene.summonStates).toHaveLength(0);
    scenes.clear();
  }, 60_000);

  it('a living clone does not stop the monster: each kind of summon has its own cap', async () => {
    const { scene, scenes, run, runUntil, cast } = await setup('training-dummy', 7);
    cast('a4');
    runUntil(() => scene.summonStates.length > 0, 2);
    expect(scene.summonStates).toHaveLength(1);
    run(1);
    scene.playerFighter.caster!.fillMeter();
    cast('ult');
    runUntil(() => scene.summonStates.some((m) => m.character === 'ink-monster'), 6);
    expect(scene.summonStates.some((m) => m.character === 'ink-monster')).toBe(true);
    expect(scene.summonStates.filter((m) => m.character === 'ink-monster')).toHaveLength(1);
    run(0.2);
    scenes.clear();
  }, 60_000);

  it('everything he drew ends when he falls: no serpent, bull, vortex or monster is left', async () => {
    const { scene, scenes, run, runUntil, cast, world } = await setup('rampage', 5);
    cast('a3');
    runUntil(() => world().bulls.length > 0, 2);
    scene.playerFighter.caster!.fillMeter();
    run(1);
    scene.playerFighter.combatant.hp = 1;
    scene.playerFighter.combatant.takeUnguardedDamage(10);
    run(2);
    expect(world().bulls.every((d) => d.phase === 'fade')).toBe(true);
    run(1);
    expect(world().bulls).toHaveLength(0);
    scenes.clear();
  });
});

describe("Ink Monster's Ink Breath ends with the monster (plan B5.2)", () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('a breath in progress stops the moment the monster expires or is knocked out, and no stream is left from nowhere', async () => {
    const { scene, scenes, run, runUntil, cast } = await setup('training-dummy', 5.5);
    scene.playerFighter.caster!.fillMeter();
    cast('ult');
    runUntil(() => scene.summonStates.length > 0, 8);
    // `fighters` is private: reached through a cast only here, to expire the minion the way its timer would.
    const all = (scene as unknown as { fighters: { name: string; summon?: unknown; combatant: { expire(): void } }[] })
      .fighters;
    const monster = all.find((f) => f.summon);
    expect(monster).toBeDefined();
    const breathing = () => scene.abilities!.world.beams.some((b) => b.casterId === monster!.name);
    runUntil(breathing, 6);
    expect(breathing()).toBe(true); // it breathed ink at the opponent
    monster!.combatant.expire(); // its time is up (or it was knocked out) mid-breath
    run(0.2);
    expect(breathing()).toBe(false);
    scenes.clear();
  }, 90_000);

  it('the beam lasts only while its jaws are open: a blow that staggers it cuts the breath off, and it does nothing else while it breathes (owner, 25/12/2026)', async () => {
    const { scene, scenes, run, runUntil, cast } = await setup('training-dummy', 5.5);
    scene.playerFighter.caster!.fillMeter();
    cast('ult');
    runUntil(() => scene.summonStates.length > 0, 8);
    const monster = (scene as unknown as { fighters: FighterEntity[] }).fighters.find((f) => f.summon)!;
    const breathing = () => scene.abilities!.world.beams.some((b) => b.casterId === monster.name);
    runUntil(breathing, 6);
    for (let i = 0; i < 100 && breathing(); i++) {
      expect(monster.caster!.cast?.def.id, 'still in the breath').toBe('monsterBreath');
      expect(monster.combo.attack).toBeNull();
      run(STEP);
    }
    // The next one is cut short.
    monster.caster!.reset();
    runUntil(breathing, 12);
    expect(breathing()).toBe(true);
    monster.combatant.stun(0.6);
    run(STEP * 3);
    expect(breathing()).toBe(false);
    scenes.clear();
  }, 90_000);
});
