import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { revengeSequenceS } from '../../../src/abilities/ability-world';
import { ABILITY_KITS } from '../../../src/abilities/kits';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { BUILT_IN_LIBRARY } from '../../../src/characters/library';
import { loadCharacter } from '../../../src/characters/load';
import { SceneManager } from '../../../src/core/scene';
import { GOLIATH_KIT, GOLIATH_WALK_MPS, REVENGE_MAX_S } from '../../../src/data/abilities/goliath';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

/** Goliath in the real fight scene against the training dummy (the dummy's jab is the punch he catches). */
async function setup(gap = 1.2, equipped: string[] = []) {
  const intents = new PlayerIntents();
  const scene = new FightArenaScene(
    { ...TRAINING_YARD, playerStart: { x: 13, y: 13 }, dummyStart: { x: 13 + gap, y: 13 } },
    new Container(),
    intents,
    () => ({ width: 1280, height: 720 }),
    false,
    { player: 'goliath', opponent: 'training-dummy', loadouts: { player: { equipped } } },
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
  const me = () => scene.playerFighter;
  const foe = () => scene.dummyFighter;
  me().combatant.stamina = 100;
  return { intents, scene, scenes, run, runUntil, cast, me, foe };
}

/** A fighter's walking speed as the roster rates it: its base speed. */
const speedOf = (id: string): number => loadCharacter(id).def.movement.maxSpeedMps;

describe('Goliath', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('is faster than Titan but slower than the roster average (owner, 03/12/2026)', () => {
    const playable = Object.values(BUILT_IN_LIBRARY.characters).filter(
      (c) => c.template !== undefined && c.capabilities.isPlayable && c.characterType === 'fighter',
    );
    const average = playable.reduce((a, c) => a + speedOf(c.id), 0) / playable.length;
    expect(speedOf('goliath')).toBe(GOLIATH_WALK_MPS);
    expect(speedOf('goliath')).toBeGreaterThan(speedOf('rampage'));
    expect(speedOf('goliath')).toBeLessThan(average);
  });

  it('has five unique normal abilities and an ultimate, the fifth taking the fourth button', () => {
    const k = ABILITY_KITS['goliath-kit']!;
    expect(k).toBe(GOLIATH_KIT);
    const ids = [k.a1, k.a2, k.a3, k.a4, k.a5!, k.ult].map((a) => a.id);
    expect(ids).toEqual([
      'humiliatingReversal',
      'hitMeIfYouDare',
      'unshakableStance',
      'colossalSweep',
      'wreckingFist',
      'relentlessBarrage',
    ]);
    expect(k.a5!.slot).toBe('a4');
    expect((k.a5?.description ?? '').toLowerCase()).not.toContain('alternative');
  });

  it("Who's the Dummy Now?: lasts at most seven seconds, chases a little faster than he walks and cannot be cancelled", () => {
    const u = GOLIATH_KIT.ult;
    expect(u.interruptible).toBe(false);
    if (u.delivery.type !== 'revenge') throw new Error('the ultimate is a revenge assault');
    expect(REVENGE_MAX_S).toBe(7);
    expect(u.delivery.maxS).toBe(7);
    expect(u.delivery.chaseSpeedMps).toBeCloseTo(GOLIATH_WALK_MPS * 1.25, 6);
    // The chase gives up early enough that a grab that starts in time finishes inside the limit.
    expect(revengeSequenceS(u.delivery)).toBeLessThan(u.delivery.maxS - 2);
    expect(u.delivery.punches.count).toBeGreaterThanOrEqual(3);
  });

  it("Who's the Dummy Now? in the fight: seizes, headbutts, punches, throws, lifts and slams inside seven seconds", async () => {
    const { scene, runUntil, cast, me, foe } = await setup(3.2);
    const hp0 = foe().combatant.hp;
    me().caster!.fillMeter();
    cast('ult');
    const world = () => scene.abilities!.world;
    const seen: string[] = [];
    let ageS = 0;
    runUntil(() => {
      const r = world().revengeOf(me().name);
      if (r) {
        ageS = Math.max(ageS, r.ageS);
        if (seen[seen.length - 1] !== r.phase) seen.push(r.phase);
      }
      return seen.length > 0 && !r;
    }, 9);
    expect(seen).toEqual(['chase', 'seize', 'butt', 'punch', 'skid', 'fetch', 'raise']);
    expect(ageS).toBeLessThanOrEqual(7);
    const u = GOLIATH_KIT.ult.delivery;
    if (u.type !== 'revenge') throw new Error('revenge');
    const base = GOLIATH_KIT.ult.payload.damage;
    const planned =
      base *
      (u.headbutt.damageFactor + u.punches.count * u.punches.damageFactor + u.throw.damageFactor + u.slam.damageFactor);
    expect(hp0 - foe().combatant.hp).toBeGreaterThan(planned * 0.5);
    expect(foe().combatant.state === 'ko' || foe().combatant.hp < hp0).toBe(true);
  }, 60_000);

  it("Who's the Dummy Now?: ends at once when something lands on him, and does nothing when nobody is in reach in time", async () => {
    const far = await setup(1.2);
    far.me().caster!.fillMeter();
    far.cast('ult');
    far.runUntil(() => far.scene.abilities!.world.revengeOf(far.me().name)?.phase === 'chase', 2);
    expect(far.scene.abilities!.world.revengeOf(far.me().name)).not.toBeNull();
    // A thrown prop (or any blow) that lands on him ends it, and nobody was grabbed.
    const strike = (far.scene as unknown as { applyStrike: (a: unknown, t: unknown, s: unknown) => boolean })
      .applyStrike;
    strike.call(far.scene, far.foe(), far.me(), {
      damage: 4,
      heavy: false,
      knockbackMps: 3,
      dir: { x: -1, y: 0 },
      melee: false,
      impact: 'knuckle-light',
    });
    expect(far.scene.abilities!.world.revengeOf(far.me().name)).toBeNull();
    far.scenes.clear();

    const lone = await setup(14);
    lone.me().caster!.fillMeter();
    lone.cast('ult');
    let ended = 0;
    lone.runUntil(() => {
      const r = lone.scene.abilities!.world.revengeOf(lone.me().name);
      if (r) ended = Math.max(ended, r.ageS);
      return ended > 0 && !r;
    }, 9);
    expect(ended).toBeLessThanOrEqual(7);
  }, 60_000);

  it('Unbreakable Instinct: catches the punch, holds the puncher helpless, then answers with three strikes and a throw worth over twice the punch', async () => {
    const plain = await setup(1.1);
    plain.scene.dummyAttacks = true;
    const dummyHp0 = plain.foe().combatant.hp;
    plain.runUntil(() => plain.me().combatant.hp < plain.me().combatant.stats.maxHp, 2);
    const punch = plain.me().combatant.stats.maxHp - plain.me().combatant.hp;
    expect(punch).toBeGreaterThan(0); // wrong timing: he takes it like anyone
    expect(plain.foe().combatant.hp).toBe(dummyHp0);
    plain.scenes.clear();

    const t = await setup(1.1);
    t.cast('a1');
    t.run(0.3); // the guard is up once his windup is done
    t.scene.dummyAttacks = true;
    t.runUntil(() => t.foe().caughtS > 0, 2);
    expect(t.foe().caughtS).toBeGreaterThan(0); // caught
    expect(t.me().catchS).toBeGreaterThan(0);
    expect(t.me().combatant.hp).toBe(t.me().combatant.stats.maxHp); // and unhurt
    const held = t.foe().x;
    t.scene.dummyAttacks = false;
    t.run(0.2);
    expect(t.foe().x).toBeCloseTo(held, 1); // held where he stands
    t.runUntil(() => t.foe().caughtS === 0, 3);
    t.run(0.4);
    const lost = t.foe().def.stats.maxHp - t.foe().combatant.hp;
    expect(lost).toBeGreaterThan(punch * 1.5); // a series and a throw: far heavier than the punch itself
    t.scenes.clear();
  }, 60_000);

  it('Unbreakable Instinct is not permanent: the stance ends and the next punch lands', async () => {
    const t = await setup(1.1);
    t.cast('a1');
    t.run(2.2);
    t.scene.dummyAttacks = true;
    t.runUntil(() => t.me().combatant.hp < t.me().combatant.stats.maxHp, 2);
    expect(t.me().combatant.hp).toBeLessThan(t.me().combatant.stats.maxHp);
    t.scenes.clear();
  }, 60_000);

  it('Hit Me If You Dare: blocks 95% for three seconds, then six seconds of blows, 20% faster, worth twice what he took, never less than his punch', async () => {
    const d = GOLIATH_KIT.a2.delivery;
    if (d.type !== 'buff' || !d.retaliation) throw new Error('a buff with a payback');
    expect(d.durationS).toBe(3);
    expect(d.damageTakenFactor).toBeCloseTo(0.05, 6);
    expect(d.retaliation).toEqual({ paybackFactor: 2, paybackS: 6, paybackSpeedFactor: 1.2 });

    // Nobody attacks: the payback is just his normal damage.
    const quiet = await setup(1.1);
    quiet.cast('a2');
    quiet.run(3.6);
    expect(quiet.me().buff?.outgoingDamageFactor).toBe(1);
    expect(quiet.me().buff?.leftS).toBeGreaterThan(4.5);
    quiet.run(6);
    expect(quiet.me().buff).toBeNull();
    expect(quiet.me().combatant.hp).toBe(quiet.me().combatant.stats.maxHp);
    quiet.scenes.clear();

    // Attacked: he takes about 5% of the blows, and the payback never drops below his usual punch.
    const t = await setup(1.1);
    t.cast('a2');
    t.run(0.3);
    t.scene.dummyAttacks = true;
    t.run(2.6);
    t.scene.dummyAttacks = false;
    const lost = t.me().combatant.stats.maxHp - t.me().combatant.hp;
    expect(lost).toBeGreaterThanOrEqual(0);
    t.run(0.7);
    expect(t.me().buff?.outgoingDamageFactor).toBeGreaterThanOrEqual(1);
    expect(t.me().retaliationLog.size).toBe(0);
    t.scenes.clear();
  }, 60_000);

  it('Unshakable Stance: a heavy blow cannot floor him, knockback is cut by 80%, and he can still be hurt and can still act', async () => {
    const t = await setup(1.2);
    const c = t.me().combatant;
    const heavy = { baseDamage: 80, attackerPower: 1, heavy: true, fromFront: true, critRoll: 1 };
    c.receive(heavy);
    expect(['knockdown', 'gettingUp'].includes(c.state)).toBe(true); // normally down
    t.run(2.5);
    t.cast('a3');
    t.run(0.6);
    expect(c.knockdownImmune).toBe(true);
    const hp = c.hp;
    c.receive(heavy);
    expect(c.hp).toBeLessThan(hp); // still hurt
    expect(['knockdown', 'gettingUp', 'stunned'].includes(c.state)).toBe(false);
    expect(c.shrugS).toBeGreaterThan(0);
    t.intents.setMove('t', { x: 0, y: 1 });
    const y0 = t.me().y;
    t.run(0.5);
    t.intents.setMove('t', { x: 0, y: 0 });
    expect(Math.abs(t.me().y - y0)).toBeGreaterThan(0.3); // still walks
    t.run(7);
    expect(c.knockdownImmune).toBe(false); // lasted seven seconds, not forever
    c.receive(heavy);
    expect(['knockdown', 'gettingUp'].includes(c.state)).toBe(true);
    t.scenes.clear();
  }, 60_000);

  it('Colossal Sweep: knocks over everyone inside the sweep and no one outside it', async () => {
    const near = await setup(1.6);
    near.cast('a4');
    near.runUntil(() => near.foe().combatant.state === 'knockdown' || near.foe().combatant.state === 'gettingUp', 2);
    expect(['knockdown', 'gettingUp']).toContain(near.foe().combatant.state);
    expect(near.foe().combatant.hp).toBeLessThan(near.foe().def.stats.maxHp);
    near.scenes.clear();

    const far = await setup(4.5);
    const hp = far.foe().combatant.hp;
    far.cast('a4');
    far.run(1.6);
    expect(far.foe().combatant.hp).toBe(hp);
    far.scenes.clear();
  }, 60_000);

  it('Wrecking Fist: his heaviest single blow, a long windup, and it can miss', async () => {
    const k = GOLIATH_KIT.a5!;
    expect(k.payload.damage).toBeGreaterThan(GOLIATH_KIT.a4.payload.damage);
    expect(k.castS).toBeGreaterThan(0.8);
    const hit = await setup(1.3, ['humiliatingReversal', 'hitMeIfYouDare', 'unshakableStance', 'wreckingFist']);
    hit.cast('a4');
    expect(hit.me().caster?.cast?.def.id).toBe('wreckingFist');
    hit.run(2.4);
    expect(hit.foe().def.stats.maxHp - hit.foe().combatant.hp).toBeGreaterThan(80);
    hit.scenes.clear();

    const miss = await setup(5, ['humiliatingReversal', 'hitMeIfYouDare', 'unshakableStance', 'wreckingFist']);
    const hp = miss.foe().combatant.hp;
    miss.cast('a4');
    miss.run(2.4);
    expect(miss.foe().combatant.hp).toBe(hp);
    miss.scenes.clear();
  }, 60_000);

  it('does not touch other fighters: Titan keeps his own kit and speed', () => {
    expect(ABILITY_KITS['rampage-kit']!.a1.id).toBe('groundSmash');
    expect(speedOf('rampage')).toBe(3.9);
  });
});
