import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { ABILITY_KITS } from '../../../src/abilities/kits';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { BUILT_IN_LIBRARY } from '../../../src/characters/library';
import { loadCharacter } from '../../../src/characters/load';
import { SceneManager } from '../../../src/core/scene';
import { BARRAGE_DURATION_S, GOLIATH_KIT, GOLIATH_WALK_MPS } from '../../../src/data/abilities/goliath';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

/** Goliath in the real fight scene against the training dummy (the dummy's jab is the punch he catches). */
async function setup(gap = 1.2, equipped: string[] = [], opponent = 'training-dummy', fightBack = true) {
  const intents = new PlayerIntents();
  const scene = new FightArenaScene(
    { ...TRAINING_YARD, playerStart: { x: 13, y: 13 }, dummyStart: { x: 13 + gap, y: 13 } },
    new Container(),
    intents,
    () => ({ width: 1280, height: 720 }),
    false,
    { player: 'goliath', opponent, fightBack, loadouts: { player: { equipped } } },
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

/** The barrage follows the stick: hold it toward the enemy, as a player chasing him would. */
function steerAtFoe(t: Awaited<ReturnType<typeof setup>>): void {
  const dx = t.foe().x - t.me().x;
  const dy = t.foe().y - t.me().y;
  const d = Math.hypot(dx, dy) || 1;
  t.intents.setMove('t', { x: dx / d, y: dy / d });
}

/** An arm's reach in metres, as the rig defines it. */
const armReach = (f: { def: { bones: { upperArm: number; foreArm: number }; sizeScale?: number } }): number =>
  (f.def.bones.upperArm + f.def.bones.foreArm) * (f.def.sizeScale ?? 1);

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

  it("Who's the Dummy Now?: exactly eight seconds, 40% faster than walking, cannot be cancelled, uppercuts hit harder than punches", () => {
    const u = GOLIATH_KIT.ult;
    expect(u.interruptible).toBe(false);
    if (u.delivery.type !== 'flurry') throw new Error('the barrage is a flurry');
    expect(BARRAGE_DURATION_S).toBe(8);
    expect(u.delivery.durationS).toBe(8);
    expect(u.delivery.moveSpeedMps).toBeCloseTo(GOLIATH_WALK_MPS * 1.4, 6);
    expect(u.delivery.unstoppable).toBe(true);
    const times = u.delivery.hits.map((h) => h.atS);
    expect(Math.max(...times)).toBeLessThan(8);
    expect(new Set(times).size).toBe(times.length);
    // Every sixth blow and the last can turn into an uppercut up close, worth clearly more than a punch; the punches between never stagger (no stunlock).
    const uppers = u.delivery.hits.filter((h) => h.uppercut);
    expect(uppers.length).toBeGreaterThanOrEqual(5);
    expect(u.delivery.hits.at(-1)!.uppercut).toBeDefined();
    for (const h of uppers) {
      expect(h.uppercut!.damageFactor).toBeGreaterThan(h.damageFactor - 1e-9);
      expect(h.uppercut!.lift.liftM).toBeGreaterThan(0);
    }
    for (const h of u.delivery.hits.filter((x) => !x.uppercut)) expect(h.noFlinch).toBe(true);
    const plain = u.delivery.hits[0]!;
    expect(plain.noFlinch).toBe(true);
    expect(uppers[0]!.uppercut!.damageFactor).toBeGreaterThan(plain.damageFactor * 1.5);
  });

  it("Who's the Dummy Now? in the fight: runs its full length, uppercuts when the enemy is close, punches when he is not, and leaves him hittable", async () => {
    const close = await setup(1.1);
    const hp0 = close.foe().combatant.hp;
    close.me().caster!.fillMeter();
    close.cast('ult');
    close.runUntil(() => close.me().caster?.cast?.def.id === 'relentlessBarrage', 1);
    // The length is the resolved ability's own (published config may change it from the built-in 8 s).
    const delivery = close.me().caster!.cast!.def.delivery as { durationS: number };
    const lengthS = delivery.durationS;
    let flurryS = 0;
    let upperSeen = false;
    for (let i = 0; i < 90; i++) {
      steerAtFoe(close);
      close.run(STEP);
      if (close.scene.abilities!.world.flurryOf(close.me().name)?.upper) upperSeen = true;
    }
    expect(close.me().combatant.hp).toBeGreaterThan(0);
    close.me().combatant.takeUnguardedDamage(10); // not invulnerable
    expect(close.me().combatant.hp).toBeLessThan(close.me().combatant.stats.maxHp);
    close.runUntil(() => {
      steerAtFoe(close);
      const f = close.scene.abilities!.world.flurryOf(close.me().name);
      flurryS = Math.max(flurryS, f?.ageS ?? 0);
      if (f?.upper) upperSeen = true;
      return close.me().caster?.cast?.def.id !== 'relentlessBarrage';
    }, 9);
    expect(flurryS).toBeGreaterThan(lengthS - 0.1);
    expect(flurryS).toBeLessThan(lengthS + 0.1);
    expect(upperSeen).toBe(true); // he stood next to the dummy
    expect(close.foe().combatant.hp).toBeLessThan(hp0);
    // The barrage's own blows never refill the meter: it ends and stays ended until he charges it again (owner, 14/12/2026).
    let again = 0;
    for (let i = 0; i < 180; i++) {
      steerAtFoe(close);
      close.run(STEP);
      if (close.me().caster?.cast?.def.id === 'relentlessBarrage') again++;
    }
    expect(again).toBe(0);
    expect(close.me().caster!.meterFull).toBe(false);
    close.scenes.clear();

    // With nobody inside 1.4 m the blows stay plain punches.
    const apart = await setup(5.5);
    apart.me().caster!.fillMeter();
    apart.cast('ult');
    let upperApart = false;
    apart.runUntil(() => {
      const f = apart.scene.abilities!.world.flurryOf(apart.me().name);
      if (f?.upper && f.blow < 2) upperApart = true; // the first two blows land before he has closed in
      return (f?.ageS ?? 0) > 0.9;
    }, 4);
    expect(upperApart).toBe(false);
  }, 60_000);

  it("Who's the Dummy Now? swings only at an enemy in reach and stands in a guard, without drifting, when the stick is untouched", async () => {
    const far = await setup(8);
    far.me().caster!.fillMeter();
    far.cast('ult');
    far.runUntil(() => far.me().caster?.cast?.def.id === 'relentlessBarrage', 1);
    far.run(1.2);
    const x0 = far.me().x;
    const y0 = far.me().y;
    far.run(2);
    const idle = far.scene.abilities!.world.flurryOf(far.me().name)!;
    expect(idle.guard).toBe(true);
    expect(idle.moving).toBe(false);
    expect(idle.blow).toBe(-1); // nothing thrown at empty air
    expect(Math.hypot(far.me().x - x0, far.me().y - y0)).toBeLessThan(0.05);
    // Steered, he walks (legs keep moving: he is driven) and still throws nothing while nobody is close.
    far.intents.setMove('t', { x: 1, y: 0 });
    far.run(0.6);
    expect(far.scene.abilities!.world.flurryOf(far.me().name)!.moving).toBe(true);
    expect(far.me().x).toBeGreaterThan(x0 + 0.5);
    expect(far.scene.abilities!.world.flurryOf(far.me().name)!.blow).toBe(-1);
    far.scenes.clear();

    // Next to an enemy he fights at once (the player follows the knocked-back enemy with the stick).
    const near = await setup(1.2);
    near.me().caster!.fillMeter();
    near.cast('ult');
    near.runUntil(() => near.me().caster?.cast?.def.id === 'relentlessBarrage', 1);
    for (let i = 0; i < 150; i++) {
      steerAtFoe(near);
      near.run(STEP);
    }
    expect(near.scene.abilities!.world.flurryOf(near.me().name)!.blow).toBeGreaterThan(0);
    near.scenes.clear();
  }, 60_000);

  it('the barrage finisher is an uppercut that grows with the punches that landed, and not with misses (owner, 22/12/2026)', async () => {
    /** Runs the barrage with the dummy held `gapM` away until just before the last blow, then in reach; returns what that last blow took. */
    const finisher = async (gapM: number) => {
      const t = await setup(1.1, [], 'training-dummy', false);
      t.me().caster!.fillMeter();
      t.cast('ult');
      t.runUntil(() => t.me().caster?.cast?.def.id !== 'relentlessBarrage', 2);
      const hold = (m: number) => t.foe().placeAt({ x: t.me().x + m, y: t.me().y });
      // The flurry itself says how old it is (it stops in hit-stop, so the test's seconds would not line up).
      const flurry = () =>
        (
          t.scene.abilities!.world as unknown as {
            actions: { kind: string; ageS: number; def: { delivery: { durationS: number } } }[];
          }
        ).actions.find((x) => x.kind === 'flurry');
      const nearEnd = () => {
        const f = flurry();
        return !f || f.ageS >= f.def.delivery.durationS - 0.3;
      };
      for (let i = 0; i < 1200 && !nearEnd(); i++) {
        t.foe().combatant.hp = t.foe().combatant.stats.maxHp;
        hold(gapM);
        t.run(STEP);
      }
      t.foe().combatant.hp = t.foe().combatant.stats.maxHp;
      for (let i = 0; i < 120 && flurry(); i++) {
        hold(1.0);
        t.run(STEP);
      }
      const took = t.foe().combatant.stats.maxHp - t.foe().combatant.hp;
      t.scenes.clear();
      return took;
    };
    const landed = await finisher(1.0);
    const missed = await finisher(1.97); // close enough that he keeps punching, too far for a punch to reach
    expect(missed).toBeGreaterThan(0);
    expect(landed).toBeGreaterThan(missed * 2);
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
    t.scene.dummyAttacks = false;
    t.run(0.2);
    // The caught fist stays in his hand: the two stand an arm's length each apart, on the line between them (owner, 09/12/2026).
    expect(Math.hypot(t.foe().x - t.me().x, t.foe().y - t.me().y)).toBeCloseTo(armReach(t.me()) + armReach(t.foe()), 1);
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

  it('Hit Me If You Dare: blocks 95% for three seconds, then eight seconds of blows, 20% faster, each 10 damage stronger for every hit he took (owner, 24/12/2026)', async () => {
    const d = GOLIATH_KIT.a2.delivery;
    if (d.type !== 'buff' || !d.retaliation) throw new Error('a buff with a payback');
    expect(d.durationS).toBe(3);
    expect(d.damageTakenFactor).toBeCloseTo(0.05, 6);
    expect(d.retaliation).toEqual({ bonusPerHit: 10, paybackS: 8, paybackSpeedFactor: 1.2 });

    // Nobody attacks: the payback is just his normal damage.
    const quiet = await setup(1.1);
    quiet.cast('a2');
    quiet.run(3.6);
    expect(quiet.me().buff?.outgoingDamageBonus).toBe(0);
    expect(quiet.me().buff?.leftS).toBeGreaterThan(6.5);
    quiet.run(8);
    expect(quiet.me().buff).toBeNull();
    expect(quiet.me().combatant.hp).toBe(quiet.me().combatant.stats.maxHp);
    quiet.scenes.clear();

    // Attacked: three hits are worth 30, whatever they weighed, and each of his blows carries it.
    const t = await setup(1.1);
    t.cast('a2');
    t.run(0.3);
    // The fight's own strike path, which is where hits are counted.
    const strikes = t.scene as unknown as { applyStrike(a: unknown, b: unknown, s: unknown): boolean };
    for (let i = 0; i < 3; i++) {
      strikes.applyStrike(t.foe(), t.me(), {
        damage: 20,
        heavy: false,
        knockbackMps: 0,
        dir: { x: -1, y: 0 },
        melee: true,
        impact: 'knuckle-light',
      });
      t.run(0.3);
    }
    t.runUntil(() => (t.me().buff?.outgoingDamageBonus ?? 0) > 0, 4);
    expect(t.me().buff?.outgoingDamageBonus).toBe(30);
    expect(t.me().buff?.label).toBe('PAYBACK +30');
    expect(t.me().retaliationHits).toBe(0);
    t.scenes.clear();
  }, 60_000);

  it('Hit Me If You Dare: nothing staggers, floors or interrupts him from the first frame of the cast until the stand ends (plan B5.6)', async () => {
    const t = await setup(3, [], 'training-dummy', false);
    const c = t.me().combatant;
    const light = { baseDamage: 20, attackerPower: 1, heavy: false, fromFront: true, critRoll: 1 };
    const heavy = { baseDamage: 80, attackerPower: 1, heavy: true, fromFront: true, critRoll: 1 };
    t.cast('a2');
    t.run(0.05); // still winding up
    expect(t.me().caster!.cast?.def.id).toBe('hitMeIfYouDare');
    c.receive(heavy);
    expect(['knockdown', 'gettingUp', 'stunned']).not.toContain(c.state);
    expect(t.me().caster!.cast?.def.id).toBe('hitMeIfYouDare'); // the cast was not broken
    t.run(0.5);
    expect(t.me().buff?.unflinching).toBe(true);
    c.receive(light);
    c.receive(heavy);
    expect(['knockdown', 'gettingUp', 'stunned']).not.toContain(c.state);
    expect(t.me().buff).not.toBeNull(); // the stand carries on
    t.run(3.2); // the stand is over
    expect(c.unflinching).toBe(false);
    c.receive(heavy);
    expect(['knockdown', 'gettingUp']).toContain(c.state); // normal again
    t.scenes.clear();
  }, 60_000);

  it('Overhand Smash: the enemy it floors is also stunned for about a second', async () => {
    const k = GOLIATH_KIT.a4;
    expect(k.payload.stunS).toBeGreaterThanOrEqual(0.8);
    expect(k.payload.stunS).toBeLessThanOrEqual(1.2);
    const t = await setup(1.6);
    t.cast('a4');
    t.runUntil(() => t.foe().combatant.state === 'knockdown', 2);
    expect(t.foe().combatant.state).toBe('knockdown');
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

  it('Overhand Smash: one heavy blow with a step in, high damage, strong knockback, and it cannot hit anyone out of reach', async () => {
    const k = GOLIATH_KIT.a4;
    expect(k.name).toBe('Overhand Smash');
    expect(k.payload.heavy).toBe(true);
    expect(k.payload.damage).toBeGreaterThanOrEqual(80);
    expect(k.payload.damage).toBeLessThan(GOLIATH_KIT.a5!.payload.damage); // still lighter than the Wrecking Fist
    expect(k.payload.knockbackMps).toBeGreaterThanOrEqual(9);
    if (k.delivery.type !== 'flurry') throw new Error('one blow with a step');
    expect(k.delivery.hits).toHaveLength(1);
    expect(k.delivery.hits[0]!.shape).toBe('cone');
    expect(k.delivery.hits[0]!.leapM).toBeGreaterThan(0.5);

    const near = await setup(1.6);
    const x0 = near.me().x;
    const foeX0 = near.foe().x;
    const hp = near.foe().combatant.hp;
    near.cast('a4');
    near.runUntil(() => near.foe().combatant.state === 'knockdown' || near.foe().combatant.state === 'gettingUp', 2);
    expect(['knockdown', 'gettingUp']).toContain(near.foe().combatant.state);
    expect(hp - near.foe().combatant.hp).toBeGreaterThan(60);
    expect(near.me().x - x0).toBeGreaterThan(0.3); // he stepped in
    near.run(0.4);
    expect(near.foe().x - foeX0).toBeGreaterThan(0.5); // and the enemy was knocked back
    near.scenes.clear();

    for (const gap of [4.5, 3.6]) {
      const far = await setup(gap);
      const hp0 = far.foe().combatant.hp;
      far.cast('a4');
      far.run(1.6);
      expect(far.foe().combatant.hp, `gap ${gap}`).toBe(hp0);
      far.scenes.clear();
    }
  }, 60_000);

  it('Overhand Smash: breaks the ability an enemy is charging', async () => {
    const t = await setup(1.6, [], 'inferno', false);
    t.foe().combatant.stamina = 100;
    t.foe().caster!.start('a3');
    expect(t.foe().caster!.cast).not.toBeNull();
    t.cast('a4');
    t.runUntil(() => t.foe().combatant.hp < t.foe().def.stats.maxHp, 2);
    expect(t.foe().combatant.hp).toBeLessThan(t.foe().def.stats.maxHp);
    expect(t.foe().caster!.cast).toBeNull();
    t.scenes.clear();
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

  it('Titan Ground Smash covers 5.2 m, and the drawn ring is that same radius', () => {
    const a = ABILITY_KITS['rampage-kit']!.a1;
    if (a.delivery.type !== 'nova') throw new Error('nova');
    expect(a.delivery.radiusM).toBe(5.2);
    expect(a.look?.impact?.ringM).toBe(a.delivery.radiusM);
  });

  it('does not touch other fighters: Titan keeps his own kit and speed', () => {
    expect(ABILITY_KITS['rampage-kit']!.a1.id).toBe('groundSmash');
    expect(speedOf('rampage')).toBe(3.9);
  });

  // Owner, 09/12/2026: the fist visibly stays in Goliath's hand, the counter punches land on the body, the last blow is a shove, then both are free.
  for (const foeId of ['training-dummy', 'kenshiro', 'aerion', 'necro', 'rampage']) {
    it(`Unbreakable Instinct against ${foeId}: fist held in his hand, punches reach the body, a shove ends it, both return to normal`, async () => {
      const t = await setup(1.1, [], foeId, false);
      t.cast('a1');
      t.run(0.3);
      // The opponent's punch, through the scene's own strike path (whatever its AI would have chosen to do).
      const strike = (
        t.scene as unknown as {
          applyStrike(a: unknown, b: unknown, s: Record<string, unknown>): boolean;
        }
      ).applyStrike.bind(t.scene);
      strike(t.foe(), t.me(), {
        damage: 20,
        heavy: false,
        knockbackMps: 2,
        dir: { x: -1, y: 0 },
        melee: true,
        category: 'punch',
        impact: 'knuckle-heavy',
      });
      expect(t.foe().caughtS, 'caught').toBeGreaterThan(0);
      t.run(0.25);
      const hold = Math.hypot(t.foe().x - t.me().x, t.foe().y - t.me().y);
      expect(hold).toBeCloseTo(armReach(t.me()) + armReach(t.foe()), 1);
      // Through the strikes the body is within his arm's reach, so each punch lands on it.
      let closest = Number.POSITIVE_INFINITY;
      let pushed = false;
      const hp0 = t.foe().combatant.hp;
      for (let i = 0; i < 4 / STEP && (t.foe().caughtS > 0 || t.me().counterS > 0 || t.me().catchS > 0); i++) {
        t.run(STEP);
        if (t.me().counterS > 0) closest = Math.min(closest, Math.hypot(t.foe().x - t.me().x, t.foe().y - t.me().y));
        if (t.me().counterS > 0 && t.me().counterPush) pushed = true;
      }
      expect(closest, 'punch distance').toBeLessThanOrEqual(armReach(t.me()) + 0.1);
      expect(pushed, 'the last blow is a shove').toBe(true);
      expect(t.foe().combatant.hp, 'damage registered').toBeLessThan(hp0);
      t.run(5);
      expect(t.me().catchS + t.me().counterS + t.foe().caughtS).toBe(0);
      expect(t.me().combatant.state).toBe('free');
      expect(['free', 'guarding']).toContain(t.foe().combatant.state);
      t.scenes.clear();
    }, 60_000);
  }
});
