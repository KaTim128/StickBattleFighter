import { describe, expect, it } from 'vitest';
import { type AbilityHost, AbilityWorld } from '../../../src/abilities/ability-world';
import { GEARGRIND_KIT } from '../../../src/data/abilities/geargrind';
import profile from '../../../src/data/characters/geargrind/animation-profile.json';
import set from '../../../src/data/characters/geargrind/moveset.json';

/** Geargrind (master plan section 4, fighter 5): the combat engineer; the owner's order after Psion, 21/11/2026. */
function arena(foe = { x: 3, y: 0 }) {
  const me = { id: 'me', x: 0, y: 0, radiusM: 0.3, hittable: true };
  const them = { id: 'foe', ...foe, radiusM: 0.3, hittable: true };
  const hits: { target: string; damage: number; dirX: number }[] = [];
  const holds: number[] = [];
  const pulls: { radiusM: number; strength: number }[] = [];
  const host: AbilityHost = {
    fighters: () => [me, them],
    hitFighter: (_c, target, payload, dir) => {
      hits.push({ target, damage: payload.damage, dirX: dir.x });
      return true;
    },
    hitEnvironment: () => {},
    blocked: () => null,
    position: () => ({ x: me.x, y: me.y }),
    drive: (id, v) => {
      if (id === 'me' && v) me.x += v.x / 60; // the world steps at 60 Hz in these tests
    },
    burnFighter: () => {},
    buff: () => {},
    hold: (_id, s) => holds.push(s),
    attract: (_at, radiusM, strength) => pulls.push({ radiusM, strength }),
    emit: () => {},
  };
  return { me, them, hits, holds, pulls, host, world: new AbilityWorld() };
}
const run = (a: ReturnType<typeof arena>, seconds: number) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) a.world.update(1 / 60, a.host);
};

describe('Geargrind kit', () => {
  it('has five distinct gadget abilities and the Mechanical Upgrade ultimate, with Mechanical Efficiency to sharpen the next gadget', () => {
    const all = [GEARGRIND_KIT.a1, GEARGRIND_KIT.a2, GEARGRIND_KIT.a3, GEARGRIND_KIT.a4, GEARGRIND_KIT.a5!];
    expect(new Set(all.map((a) => a.id)).size).toBe(5);
    expect(GEARGRIND_KIT.ult.id).toBe('mechanicalUpgrade');
    expect(GEARGRIND_KIT.a3.id).toBe('overdrive'); // owner 08/12/2026: Overdrive Protocol left the ultimate slot
    expect(GEARGRIND_KIT.a5!.id).toBe('autoRepair');
    expect(GEARGRIND_KIT.passive?.id).toBe('efficiency');
    for (const a of [GEARGRIND_KIT.a1, GEARGRIND_KIT.a2, GEARGRIND_KIT.a3]) expect(a.payload.gadget, a.id).toBe(true);
  });

  it('Rocket Fist extends, hits the first foe once, and comes back', () => {
    const a = arena({ x: 3, y: 0 });
    a.world.release('me', GEARGRIND_KIT.a1, { x: 5, y: 0 }, a.host);
    run(a, 0.1);
    expect(a.world.fistOf('me')?.extentM).toBeGreaterThan(0);
    run(a, 0.3);
    expect(a.hits.filter((h) => h.target === 'foe')).toHaveLength(1);
    run(a, 1);
    expect(a.world.fistOf('me')).toBeNull();
    expect(a.hits).toHaveLength(1); // retracting never hits again
  });

  it('Rocket Fist does not reach beyond its arm', () => {
    const a = arena({ x: 7, y: 0 });
    a.world.release('me', GEARGRIND_KIT.a1, { x: 7, y: 0 }, a.host);
    run(a, 1.2);
    expect(a.hits).toHaveLength(0);
  });

  it('Combat Drone shoots the nearest foe, lasts 10 seconds, is limited to two at once, and is worn down by enemy shots', () => {
    const a = arena({ x: 4, y: 0 });
    const d = GEARGRIND_KIT.a2.delivery;
    if (d.type !== 'drone') throw new Error('Combat Drone is a drone');
    a.world.release('me', GEARGRIND_KIT.a2, { x: 4, y: 0 }, a.host);
    a.world.release('me', GEARGRIND_KIT.a2, { x: 4, y: 0 }, a.host);
    a.world.release('me', GEARGRIND_KIT.a2, { x: 4, y: 0 }, a.host);
    expect(a.world.drones).toHaveLength(2); // a third replaces the oldest
    run(a, 3);
    const shots = a.hits.filter((h) => h.damage === d.shot.payload.damage);
    expect(shots.length).toBeGreaterThanOrEqual(2);
    run(a, d.durationS);
    expect(a.world.drones).toHaveLength(0);
  });

  it('an enemy shot that reaches the drone damages it, and enough of them bring it down', () => {
    const a = arena({ x: 40, y: 0 }); // out of range: it never fires
    const d = GEARGRIND_KIT.a2.delivery;
    if (d.type !== 'drone') throw new Error('drone');
    a.world.release('me', GEARGRIND_KIT.a2, { x: 3, y: 0 }, a.host);
    run(a, 1);
    const drone = a.world.drones[0]!;
    for (let i = 0; i < 6 && a.world.drones.length > 0; i++) {
      a.world.projectiles.push({
        casterId: 'foe',
        def: { ...GEARGRIND_KIT.a1, payload: { ...GEARGRIND_KIT.a1.payload, damage: 12 } },
        x: drone.x,
        y: drone.y,
        dir: { x: 1, y: 0 },
        travelledM: 0,
        trail: [],
      });
      run(a, 0.05);
    }
    expect(a.world.drones).toHaveLength(0);
    expect(drone.hp).toBeLessThanOrEqual(0);
  });

  it('Reinforced Plating is a timed armour buff that cuts damage taken', () => {
    const d = GEARGRIND_KIT.a4.delivery;
    expect(d.type === 'buff' && d.plating).toBe(true);
    expect(d.type === 'buff' && d.damageTakenFactor).toBeLessThan(0.7);
    expect(d.type === 'buff' && d.durationS).toBeGreaterThanOrEqual(6);
  });

  it('Overdrive Protocol (now an ordinary ability at about 80% of its old power) rushes in, lands four blows and finishes with a far bigger blast', () => {
    const a = arena({ x: 4, y: 0 });
    expect(GEARGRIND_KIT.a3.slot).toBe('a3');
    expect(GEARGRIND_KIT.a3.payload.damage).toBeCloseTo(24 * 0.8, 0);
    a.world.release('me', GEARGRIND_KIT.a3, { x: 4, y: 0 }, a.host);
    run(a, 4);
    const foe = a.hits.filter((h) => h.target === 'foe');
    expect(foe).toHaveLength(4);
    expect(foe[3]!.damage).toBeGreaterThanOrEqual(foe[0]!.damage * 2.5);
  });

  describe('Auto Repair', () => {
    const d = GEARGRIND_KIT.a5!.delivery;
    if (d.type !== 'repair') throw new Error('repair');
    const arenaHealing = () => {
      const a = arena();
      const healed = { hp: 0 };
      a.host.heal = (_id, amount) => {
        healed.hp += amount;
        return true;
      };
      return { ...a, healed };
    };

    it('mends 15 health a second for 20 seconds, then the engine goes quiet', () => {
      const a = arenaHealing();
      a.world.release('me', GEARGRIND_KIT.a5!, { x: 0, y: 0 }, a.host);
      expect(a.world.repairs).toHaveLength(1);
      run(a, 10);
      expect(a.healed.hp).toBeCloseTo(150, 0);
      run(a, 11);
      expect(a.world.repairs).toHaveLength(0);
      expect(a.healed.hp).toBeCloseTo(300, 0);
    });

    it('a blow that reaches the engine wears it down until it goes quiet', () => {
      const a = arenaHealing();
      a.world.release('me', GEARGRIND_KIT.a5!, { x: 1, y: 0 }, a.host);
      const engine = a.world.repairs[0]!;
      a.world.hurtEngine('me', 50, a.host);
      expect(engine.hp).toBe(d.engineHp - 50);
      a.world.hurtEngine('me', 500, a.host);
      run(a, 0.1);
      expect(a.world.repairs).toHaveLength(0);
    });

    it('stops when the engine is destroyed by enemy shots', () => {
      const a = arenaHealing();
      a.world.release('me', GEARGRIND_KIT.a5!, { x: 1, y: 0 }, a.host);
      const engine = a.world.repairs[0]!;
      run(a, 1);
      const before = a.healed.hp;
      for (let i = 0; i < 6 && engine.hp > 0; i++) {
        a.world.projectiles.push({
          casterId: 'foe',
          def: { ...GEARGRIND_KIT.a1, payload: { ...GEARGRIND_KIT.a1.payload, damage: 30 } },
          x: engine.x,
          y: engine.y,
          dir: { x: 1, y: 0 },
          travelledM: 0,
          trail: [],
        } as never);
        run(a, 0.05);
      }
      expect(engine.hp).toBeLessThanOrEqual(0);
      run(a, 0.1);
      expect(a.world.repairs).toHaveLength(0);
      const stopped = a.healed.hp;
      run(a, 2);
      expect(a.healed.hp).toBe(stopped);
      expect(stopped).toBeGreaterThan(before);
    });

    it('stops when the wire is cut by a shot crossing it, or when he strays too far from the engine', () => {
      const a = arenaHealing();
      a.world.release('me', GEARGRIND_KIT.a5!, { x: 1, y: 0 }, a.host);
      const engine = a.world.repairs[0]!;
      a.world.projectiles.push({
        casterId: 'foe',
        def: GEARGRIND_KIT.a1,
        x: (a.me.x + engine.x) / 2,
        y: 0.05,
        dir: { x: 1, y: 0 },
        travelledM: 0,
        trail: [],
      } as never);
      run(a, 0.05);
      expect(engine.wireCut).toBe(true);
      run(a, 0.1);
      const stopped = a.healed.hp;
      run(a, 2);
      expect(a.healed.hp).toBe(stopped);
      // Straying: a fresh engine, then he walks off.
      const b = arenaHealing();
      b.world.release('me', GEARGRIND_KIT.a5!, { x: 1, y: 0 }, b.host);
      b.me.x = d.wireMaxM + 3;
      run(b, 0.1);
      expect(b.world.repairs).toHaveLength(0);
    });
  });

  describe('Mechanical Upgrade', () => {
    const u = GEARGRIND_KIT.ult.delivery;
    if (u.type !== 'buff' || !u.launchers) throw new Error('upgrade');
    const rockets = (a: ReturnType<typeof arena>) =>
      a.world.telegraphs.filter((t) => t.def.id === 'mechanicalUpgrade-rocket');

    it('upgrades his armour for 12 s and fires a ground-marked rocket from his single back launcher every 4 s', () => {
      const a = arena({ x: 5, y: 0 });
      let buffed = 0;
      a.host.buff = () => {
        buffed++;
      };
      a.world.release('me', GEARGRIND_KIT.ult, { x: 0, y: 0 }, a.host);
      expect(buffed).toBe(1);
      expect(u.durationS).toBe(12);
      expect(u.launchers!.intervalS).toBe(4);
      run(a, 3.95);
      expect(a.world.launchers[0]!.hp).toHaveLength(1);
      const firedAt: number[] = [];
      const seen = new Set<unknown>();
      for (let i = 0; i < 9 * 60; i++) {
        a.world.update(1 / 60, a.host);
        for (const t of rockets(a))
          if (!seen.has(t)) {
            seen.add(t);
            firedAt.push(i / 60);
          }
      }
      // One launcher: a rocket about every 4 s of the remaining 8 s.
      expect(firedAt.length).toBeGreaterThanOrEqual(2);
      expect(firedAt.length).toBeLessThanOrEqual(3);
      // A foe a rocket was just sent at is spared long enough to stand up and get away.
      for (let i = 1; i < firedAt.length; i++)
        expect(firedAt[i]! - firedAt[i - 1]!).toBeGreaterThanOrEqual(
          u.launchers!.rocket.telegraphS + u.launchers!.foeRecoveryS - 0.05,
        );
      // After the 12 s the launchers are gone.
      run(a, 1);
      expect(a.world.launchers).toHaveLength(0);
    });

    it('the launchers take a share of the damage and, once wrecked, stop firing', () => {
      const a = arena({ x: 5, y: 0 });
      a.world.release('me', GEARGRIND_KIT.ult, { x: 0, y: 0 }, a.host);
      const set = a.world.launchers[0]!;
      const back = a.world.launcherShare('me', 100);
      expect(back).toBeCloseTo(100 * u.launchers!.share, 5);
      expect(set.hp[0]!).toBeCloseTo(u.launchers!.hp - back, 5);
      // Soak until both are gone: it never gives back more than they had.
      let total = back;
      for (let i = 0; i < 20; i++) total += a.world.launcherShare('me', 200);
      expect(total).toBeCloseTo(u.launchers!.hp, 5);
      expect(set.hp).toEqual([0]);
      run(a, 10);
      expect(rockets(a)).toHaveLength(0);
    });
  });
});

describe('Geargrind combo and heavy', () => {
  it('a four-hit mechanical combo, a hydraulic smash heavy, each with its own clip', () => {
    const chain: string[] = [];
    let id: string | undefined = set.starters.tap;
    while (id && !chain.includes(id)) {
      chain.push(id);
      id = (set.moves.find((m) => m.id === id) as { next?: { tap?: string } } | undefined)?.next?.tap;
    }
    expect(chain).toEqual(['mechanical-jab', 'reinforced-cross', 'rotating-elbow', 'hydraulic-uppercut']);
    const states = profile.states as Record<string, string>;
    for (const m of set.moves) expect(states[m.animationState] ?? '', m.id).toMatch(/^gear\./);
    const heavy = set.moves.find((m) => m.id === set.starters.heavy)!;
    expect(heavy.id).toBe('hydraulic-smash');
    expect(heavy.startupS).toBeGreaterThanOrEqual(0.5); // the hydraulic fist compresses first
  });
});
