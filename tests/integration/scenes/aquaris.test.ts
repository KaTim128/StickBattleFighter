import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { AbilityDef } from '../../../src/abilities/ability-def';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { AQUARIS_KIT as KIT } from '../../../src/data/abilities/aquaris';
import { INFERNO_KIT } from '../../../src/data/abilities/inferno';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import moveset from '../../../src/data/characters/aquaris/moveset.json';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

/** Aquaris in the real fight scene against a chosen opponent (rendered every frame so the water drawing runs too). */
async function setup(
  opponent = 'training-dummy',
  gap = 6,
  y = 13,
  props: typeof TRAINING_YARD.props = TRAINING_YARD.props,
) {
  const intents = new PlayerIntents();
  const scene = new FightArenaScene(
    { ...TRAINING_YARD, props, playerStart: { x: 10, y }, dummyStart: { x: 10 + gap, y } },
    new Container(),
    intents,
    () => ({ width: 1280, height: 720 }),
    false,
    { player: 'aquaris', opponent },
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
  const abilities = scene.abilities!;
  const me = scene.playerFighter;
  const foe = scene.dummyFighter;
  const hpLost = () => foe.combatant.stats.maxHp - foe.combatant.hp;
  const release = (def: AbilityDef, at: { x: number; y: number }, who = me.name) =>
    abilities.world.release(who, def, at, abilities);
  return { intents, scene, scenes, run, abilities, me, foe, hpLost, release };
}

describe('Aquaris (owner, 16/12/2026): the water martial artist', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('has five abilities and an ultimate on the shared framework, each its own delivery', () => {
    expect([KIT.a1, KIT.a2, KIT.a3, KIT.a4, KIT.a5!, KIT.ult].map((a) => a.id)).toEqual([
      'surf',
      'waterCannon',
      'waterVortex',
      'waterOrb',
      'risingCurrents',
      'oceansWrath',
    ]);
    expect([KIT.a1, KIT.a2, KIT.a3, KIT.a4, KIT.a5!, KIT.ult].map((a) => a.delivery.type)).toEqual([
      'surf',
      'beam',
      'buff',
      'projectile',
      'pillars',
      'tide',
    ]);
  });

  it('fights with a four-hit tai chi tap chain whose last hit knocks down, and a heavy with its own animation', () => {
    const chain: string[] = [];
    let id: string | undefined = moveset.starters.tap;
    while (id) {
      chain.push(id);
      const m = moveset.moves.find((x) => x.id === id) as { next?: { tap?: string } } | undefined;
      id = m?.next?.tap;
    }
    expect(chain).toHaveLength(4);
    const hits = chain.map((c) => moveset.moves.find((x) => x.id === c)!);
    expect(new Set(hits.map((h) => h.animationState)).size).toBe(4);
    expect(hits[3]!.heavy).toBe(true);
    const heavy = moveset.moves.find((x) => x.id === moveset.starters.heavy)!;
    expect(heavy.animationState).not.toBe(hits[3]!.animationState);
    expect(heavy.knockbackMps).toBeGreaterThan(hits[3]!.knockbackMps);
  });

  it('rides fast and calls a big tide (owner follow-up, 16/12/2026)', () => {
    const surf = KIT.a1.delivery as { speedMps: number };
    const tide = KIT.ult.delivery as { widthM: number; depthM: number; finish: { damage: number } };
    expect(surf.speedMps).toBeGreaterThanOrEqual(10);
    expect(tide.widthM).toBeGreaterThanOrEqual(8);
    expect(tide.depthM).toBeGreaterThanOrEqual(4);
    expect(tide.finish.damage).toBeGreaterThanOrEqual(140);
  });

  it('shoots a short pressurised water jet with the heavy palm and the last tap strike only', () => {
    const jets = moveset.moves.filter((m) => (m as { jet?: boolean }).jet).map((m) => m.id);
    expect(jets.sort()).toEqual(['tide-push', 'torrent-palm']);
  });

  describe('Surf', () => {
    it('curves in a half circle round the opponent, then dashes straight at him and hurts once', async () => {
      const { me, foe, abilities, run, release, hpLost, scenes } = await setup('training-dummy', 6);
      release(KIT.a1, { x: foe.x, y: foe.y });
      let sawArc = false;
      let sawDash = false;
      let farthestAngle = 0;
      const a0 = Math.atan2(me.y - foe.y, me.x - foe.x);
      for (let i = 0; i < 150; i++) {
        run(0.02);
        const ride = abilities.world.water.rideOf(me.name);
        if (!ride) break;
        if (ride.phase === 'arc') {
          sawArc = true;
          const d = Math.hypot(me.x - foe.x, me.y - foe.y);
          expect(d).toBeLessThan(7);
          let da = Math.atan2(me.y - foe.y, me.x - foe.x) - a0;
          while (da > Math.PI) da -= Math.PI * 2;
          while (da < -Math.PI) da += Math.PI * 2;
          farthestAngle = Math.max(farthestAngle, Math.abs(da));
          expect(hpLost()).toBe(0); // nothing is hit on the curve
        } else sawDash = true;
      }
      expect(sawArc).toBe(true);
      expect(sawDash).toBe(true);
      expect(farthestAngle).toBeGreaterThan(2.2); // about half a circle before the dash begins
      run(1);
      expect(abilities.world.water.rideOf(me.name)).toBeUndefined();
      expect(hpLost()).toBeGreaterThanOrEqual(KIT.a1.payload.damage * 0.8);
      expect(hpLost()).toBeLessThan(KIT.a1.payload.damage * 2.2); // one contact, not one per step
      scenes.clear();
    });

    it('knocks the opponent down on the spot without pushing him, and the tide runs on a short way and settles beside him', async () => {
      const { me, foe, abilities, run, release, scenes } = await setup('training-dummy', 6);
      release(KIT.a1, { x: foe.x, y: foe.y });
      let downAt: { x: number; y: number } | null = null;
      let glided = false;
      for (let i = 0; i < 400; i++) {
        run(0.02);
        if (!downAt && foe.combatant.state === 'knockdown') downAt = { x: foe.x, y: foe.y };
        const ride = abilities.world.water.rideOf(me.name);
        if (ride?.phase === 'glide') glided = true;
        if (!ride && downAt) break;
      }
      expect(downAt).not.toBeNull();
      expect(glided).toBe(true);
      expect(abilities.world.water.rideOf(me.name)).toBeUndefined();
      // Not pushed or launched: he is still where he fell, and the rider ends within a couple of metres of him.
      expect(Math.hypot(foe.x - downAt!.x, foe.y - downAt!.y)).toBeLessThan(0.4);
      expect(Math.hypot(me.x - foe.x, me.y - foe.y)).toBeLessThan(3.2);
      scenes.clear();
    });

    it('is a ride-then-dash with no second press: the button again while riding starts nothing new', async () => {
      const { me, foe, abilities, run, scenes } = await setup('training-dummy', 6);
      expect(abilities.tryCast(me, 'a1', { x: foe.x, y: foe.y })).toBeNull();
      run(0.3);
      expect(abilities.tryCast(me, 'a1')).not.toBeNull(); // cooling down; it does not trigger the dash early
      expect(abilities.world.water.rideOf(me.name)!.phase).toBe('arc');
      scenes.clear();
    });
  });

  describe('Water Cannon', () => {
    it('hurts less than Fire Beam, pushes, and slows only while the stream is on the target', async () => {
      const { me, foe, abilities, run, release, hpLost, scenes } = await setup('training-dummy', 4);
      release(KIT.a2, { x: foe.x, y: foe.y });
      run(0.6);
      expect(foe.combatant.slowed).toBe(true);
      run(3);
      expect(abilities.world.beams.length).toBe(0);
      const fire = INFERNO_KIT.a3;
      const fireTicks = fire.delivery.type === 'beam' ? fire.delivery.durationS / fire.delivery.tickS : 0;
      const cannon = KIT.a2.delivery.type === 'beam' ? KIT.a2.delivery.durationS / KIT.a2.delivery.tickS : 0;
      expect(KIT.a2.payload.damage * cannon).toBeLessThan(fire.payload.damage * fireTicks);
      expect(hpLost()).toBeGreaterThan(30);
      expect(foe.x).toBeGreaterThan(me.x + 4); // pushed back along the stream
      expect(foe.combatant.slowed).toBe(false); // out of the stream, the slow is gone
      scenes.clear();
    });
  });

  describe('Water Vortex', () => {
    it('lasts exactly four seconds when left alone, and stops shots and beams', async () => {
      const { me, foe, abilities, run, release, scenes } = await setup('training-dummy', 5);
      release(KIT.a3, { x: me.x, y: me.y });
      run(0.1);
      expect(me.buff?.shotWard).toBe(true);
      const hp = me.combatant.hp;
      release(INFERNO_KIT.a1, { x: me.x, y: me.y }, foe.name);
      run(1.2);
      expect(me.combatant.hp).toBe(hp); // the fireball broke against the water
      release(INFERNO_KIT.a3, { x: me.x, y: me.y }, foe.name);
      run(0.6);
      expect(me.combatant.hp).toBe(hp);
      run(3.7 - 0.1 - 1.2 - 0.6 + 0.1);
      expect(me.buff?.shotWard).toBe(true);
      run(0.3);
      expect(me.buff?.shotWard).toBeFalsy();
      scenes.clear();
    });
  });

  describe('Water Vortex distance and splash (owner, 16/12/2026)', () => {
    it('stands well clear of him: a shot breaks against the wall, far from his body, in a splash', async () => {
      const { me, foe, abilities, run, release, scenes } = await setup('training-dummy', 7);
      release(KIT.a3, { x: me.x, y: me.y });
      run(0.1);
      release(INFERNO_KIT.a1, { x: me.x, y: me.y }, foe.name);
      let nearest = Infinity;
      for (let i = 0; i < 80; i++) {
        run(0.02);
        for (const p of abilities.world.projectiles) nearest = Math.min(nearest, Math.hypot(p.x - me.x, p.y - me.y));
      }
      expect(nearest).toBeGreaterThan(1.3); // it never got close to his body
      expect(abilities.sfxLog).toContain('vortex-splash'); // the splash sound is the splash's own hook
      scenes.clear();
    });

    it('the Water Cannon wets the floor it pours onto, and the wet floor is gone six seconds after the stream stops', async () => {
      const { foe, abilities, run, release, scenes } = await setup('training-dummy', 5);
      release(KIT.a2, { x: foe.x, y: foe.y });
      run(1);
      expect(abilities.world.water.wets.length).toBeGreaterThan(3);
      run(2.6 + 6.2);
      expect(abilities.world.water.wets.length).toBe(0);
      scenes.clear();
    });
  });

  describe('Water Orb', () => {
    it('knocks down, blinds, slows and splashes the screen on a hit, and every effect expires', async () => {
      const { foe, run, release, hpLost, scenes } = await setup('training-dummy', 5);
      release(KIT.a4, { x: foe.x, y: foe.y });
      run(0.9);
      expect(hpLost()).toBeGreaterThanOrEqual(KIT.a4.payload.damage * 0.8);
      expect(foe.combatant.blindLeftS).toBeGreaterThan(1.8);
      expect(foe.combatant.slowed).toBe(true);
      expect(foe.combatant.inkSplatLeftS).toBeGreaterThan(1.8);
      run(3.5);
      expect(foe.combatant.blinded).toBe(false);
      expect(foe.combatant.slowed).toBe(false);
      expect(foe.combatant.inkSplatLeftS).toBe(0);
      scenes.clear();
    });
  });

  describe('Rising Currents', () => {
    it('erupts three pillars one after another that stand for four seconds and throw the opponent up once each', async () => {
      const { foe, abilities, run, release, hpLost, scenes } = await setup('training-dummy', 5);
      release(KIT.a5!, { x: foe.x, y: foe.y });
      expect(abilities.world.water.pillars).toHaveLength(3);
      let high = 0;
      let erupted = 0;
      const seen = new Set<string>();
      for (let i = 0; i < 6 * 60; i++) {
        run(STEP);
        high = Math.max(high, foe.abilityLift);
        for (const p of abilities.world.water.pillars) if (p.erupted) seen.add(p.id);
        erupted = Math.max(erupted, seen.size);
      }
      expect(erupted).toBe(3);
      expect(high).toBeGreaterThan(0.5);
      // At most one pillar hit per pillar plus the fall (the foe stands near one pillar only, so well under all three).
      expect(hpLost()).toBeGreaterThanOrEqual(KIT.a5!.payload.damage);
      const pillars = KIT.a5!.delivery as { lift: { fallDamage: number } };
      expect(hpLost()).toBeLessThanOrEqual((KIT.a5!.payload.damage + pillars.lift.fallDamage) * 3 + 1); // the ceiling is three pillars, each with its fall, from the real data
      expect(abilities.world.water.pillars).toHaveLength(0);
      scenes.clear();
    });

    it('keeps the outer pillars well clear of the opponent (owner, 18/12/2026)', async () => {
      const { foe, abilities, release, scenes } = await setup('training-dummy', 5);
      release(KIT.a5!, { x: foe.x, y: foe.y });
      const gaps = abilities.world.water.pillars.map((p) => Math.hypot(p.x - foe.x, p.y - foe.y)).sort((a, b) => a - b);
      expect(gaps.slice(1).every((g) => g >= 3)).toBe(true);
      scenes.clear();
    });

    it('launches a given opponent only once per pillar however long they stand in it', async () => {
      const { foe, abilities, run, release, scenes } = await setup('training-dummy', 5);
      release(KIT.a5!, { x: foe.x, y: foe.y });
      run(3);
      for (const p of abilities.world.water.pillars) expect(p.hitIds.size).toBeLessThanOrEqual(1);
      scenes.clear();
    });
  });

  describe("Ocean's Wrath", () => {
    it('hits several times, carries the opponent forward and ends in a knockdown', async () => {
      const { me, foe, run, release, hpLost, scenes } = await setup('training-dummy', 5);
      const x0 = foe.x;
      release(KIT.ult, { x: foe.x, y: foe.y });
      run(1.5);
      const mid = hpLost();
      expect(mid).toBeGreaterThanOrEqual(KIT.ult.payload.damage * 2);
      expect(foe.x).toBeGreaterThan(x0 + 1);
      run(2.5);
      const finish = KIT.ult.delivery.type === 'tide' ? KIT.ult.delivery.finish.damage : 0;
      expect(hpLost()).toBeGreaterThan(mid + finish * 0.5);
      expect(hpLost()).toBeLessThan(KIT.ult.payload.damage * 12 + finish + 40); // respectable, not excessive
      expect(foe.x).toBeGreaterThan(me.x);
      scenes.clear();
    });

    it('misses an opponent who is out of its path', async () => {
      const { me, foe, abilities, run, release, hpLost, scenes } = await setup('training-dummy', 5);
      release(KIT.ult, { x: me.x - 10, y: me.y });
      run(3);
      expect(hpLost()).toBe(0);
      expect(abilities.world.water.tides).toHaveLength(0);
      expect(foe.combatant.state).not.toBe('knockdown');
      scenes.clear();
    });
  });

  describe("Ocean's Wrath cover and dodging (owner, 18/12/2026)", () => {
    it('hits a foe in the open, but not one standing right behind a pillar', async () => {
      const open = await setup('training-dummy', 7, 13, []);
      open.release(KIT.ult, { x: open.foe.x, y: open.foe.y });
      open.run(1.5);
      const openLost = open.hpLost();
      expect(openLost).toBeGreaterThan(0);
      open.scenes.clear();

      const covered = await setup('training-dummy', 7, 13, [{ kind: 'training-pillar', x: 14, y: 13 }]);
      covered.release(KIT.ult, { x: covered.foe.x, y: covered.foe.y });
      covered.run(4);
      expect(covered.hpLost()).toBe(0);
      expect(covered.foe.combatant.state).not.toBe('knockdown');
      covered.scenes.clear();
    });

    it('still hits a foe the pillar does not shadow (off to the side of it)', async () => {
      const { foe, run, release, hpLost, scenes } = await setup('training-dummy', 7, 13, [
        { kind: 'training-pillar', x: 14, y: 10 },
      ]);
      release(KIT.ult, { x: foe.x, y: foe.y });
      run(1.5);
      expect(hpLost()).toBeGreaterThan(0);
      scenes.clear();
    });

    it('a foe in the middle of a dodge is neither hit nor carried', async () => {
      const { foe, abilities, run, release, hpLost, scenes } = await setup('training-dummy', 7, 13, []);
      release(KIT.ult, { x: foe.x, y: foe.y });
      run(0.3);
      const x0 = foe.x;
      const real = abilities.fighters.bind(abilities);
      const spy = vi
        .spyOn(abilities, 'fighters')
        .mockImplementation(() => real().map((t) => ({ ...t, dodging: t.id === foe.name })));
      run(0.5);
      spy.mockRestore();
      expect(hpLost()).toBe(0);
      expect(Math.abs(foe.x - x0)).toBeLessThan(0.5);
      scenes.clear();
    });
  });

  describe('a blow on Aquaris ends what he is doing (owner, 17/12/2026)', () => {
    const blow = { damage: 10, knockbackMps: 0, heavy: true, strength: 300 };

    it('ends the surf ride where it is', async () => {
      const { me, foe, abilities, run, release, scenes } = await setup('training-dummy', 6);
      release(KIT.a1, { x: foe.x, y: foe.y });
      run(0.4);
      expect(abilities.world.water.rideOf(me.name)).toBeDefined();
      abilities.hitFighter(foe.name, me.name, blow, { x: 1, y: 0 });
      run(0.1);
      expect(abilities.world.water.rideOf(me.name)).toBeUndefined();
      scenes.clear();
    });

    it('ends the Water Vortex', async () => {
      const { me, foe, abilities, run, release, scenes } = await setup('training-dummy', 5);
      release(KIT.a3, { x: me.x, y: me.y });
      run(0.1);
      expect(me.buff?.shotWard).toBe(true);
      abilities.hitFighter(foe.name, me.name, blow, { x: 1, y: 0 });
      run(0.1);
      expect(me.buff?.shotWard).not.toBe(true);
      scenes.clear();
    });
  });

  it('every effect is gone when the caster is knocked out or respawns', async () => {
    const { me, abilities, foe, run, release, scenes } = await setup('training-dummy', 5);
    release(KIT.a5!, { x: foe.x, y: foe.y });
    release(KIT.ult, { x: foe.x, y: foe.y });
    abilities.world.clearOf(me.name);
    run(0.1);
    expect(abilities.world.water.pillars).toHaveLength(0);
    expect(abilities.world.water.tides).toHaveLength(0);
    scenes.clear();
  });
});
