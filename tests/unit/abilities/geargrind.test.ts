import { describe, expect, it } from 'vitest';
import { type AbilityHost, AbilityWorld } from '../../../src/abilities/ability-world';
import { GEARGRIND_KIT } from '../../../src/data/abilities/geargrind';
import profile from '../../../src/data/characters/geargrind/animation-profile.json';
import set from '../../../src/data/characters/geargrind/moveset.json';

/** Geargrind (master plan section 4, fighter 5): the combat engineer; the owner's order after Psion, 21/11/2026. */
function arena(foe = { x: 3, y: 0 }, extra: { id: string; x: number; y: number }[] = []) {
  const me = { id: 'me', x: 0, y: 0, radiusM: 0.3, hittable: true, facing: { x: 1, y: 0 } };
  const them = { id: 'foe', ...foe, radiusM: 0.3, hittable: true };
  const others = extra.map((e) => ({ ...e, radiusM: 0.3, hittable: true }));
  const nudges: { x: number; y: number }[] = [];
  const hits: { target: string; damage: number; dirX: number; heavy: boolean; knockbackMps: number; stunS: number }[] =
    [];
  const holds: number[] = [];
  const pulls: { radiusM: number; strength: number }[] = [];
  const host: AbilityHost = {
    fighters: () => [me, them, ...others],
    hitFighter: (_c, target, payload, dir) => {
      hits.push({
        target,
        damage: payload.damage,
        dirX: dir.x,
        heavy: payload.heavy === true,
        knockbackMps: payload.knockbackMps,
        stunS: payload.stunS ?? 0,
      });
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
    nudge: (_id, v) => nudges.push(v),
    emit: () => {},
  };
  return { me, them, others, nudges, hits, holds, pulls, host, world: new AbilityWorld() };
}
const run = (a: ReturnType<typeof arena>, seconds: number) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) a.world.update(1 / 60, a.host);
};

describe('Geargrind kit', () => {
  it('has five distinct gadget abilities and the Laser Pylons ultimate, with Mechanical Efficiency to sharpen the next gadget', () => {
    const all = [GEARGRIND_KIT.a1, GEARGRIND_KIT.a2, GEARGRIND_KIT.a3, GEARGRIND_KIT.a4, GEARGRIND_KIT.a5!];
    expect(new Set(all.map((a) => a.id)).size).toBe(5);
    expect(GEARGRIND_KIT.ult.id).toBe('laserPylons');
    expect(GEARGRIND_KIT.a4.id).toBe('attackDrone');
    expect(GEARGRIND_KIT.a2.id).toBe('siegeProtocol');
    expect(GEARGRIND_KIT.a3.id).toBe('overdrive'); // owner 08/12/2026: Overdrive Protocol left the ultimate slot
    expect(GEARGRIND_KIT.a5!.id).toBe('repulseBlaster');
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

  it('Repulsion Blaster fires three blasts: two that push back, then a harder one that knocks down, each with its own sound and recoil', () => {
    const a = arena({ x: 4, y: 0 });
    const k = GEARGRIND_KIT.a5!;
    a.world.release('me', k, { x: 4, y: 0 }, a.host);
    run(a, 2);
    const foe = a.hits.filter((h) => h.target === 'foe');
    expect(foe).toHaveLength(3);
    expect(foe.map((h) => h.heavy)).toEqual([false, false, true]);
    expect(foe[0]!.damage).toBeCloseTo(k.payload.damage, 1);
    expect(foe[2]!.damage).toBeGreaterThan(foe[0]!.damage * 1.6);
    expect(a.nudges).toHaveLength(3);
    const d = k.delivery;
    expect(d.type === 'projectile' && new Set(d.burst?.shotSfx).size).toBe(3);
  });

  it('Repulsion Blaster blasts stop at their range and hit nobody beyond it', () => {
    const a = arena({ x: 30, y: 0 });
    a.world.release('me', GEARGRIND_KIT.a5!, { x: 4, y: 0 }, a.host);
    run(a, 2);
    expect(a.hits).toHaveLength(0);
  });

  it('Siege Protocol is a locked, piercing beam on a long charge and cooldown that never turns toward its target', () => {
    const k = GEARGRIND_KIT.a2;
    const d = k.delivery;
    expect(d.type === 'beam' && d.locked).toBe(true);
    expect(d.type === 'beam' && d.turnRadPerS).toBeUndefined();
    expect(k.castS).toBeGreaterThanOrEqual(2);
    expect(k.cooldownS).toBeGreaterThanOrEqual(20);
    expect(k.payload.heavy).toBe(true);
    expect(k.payload.knockbackMps).toBeGreaterThanOrEqual(12);
  });

  it('Siege Protocol hits every opponent on the line exactly once, and nobody off it', () => {
    const a = arena({ x: 4, y: 0 }, [
      { id: 'far', x: 9, y: 0.1 },
      { id: 'off', x: 5, y: 4 },
    ]);
    a.world.release('me', GEARGRIND_KIT.a2, { x: 20, y: 0 }, a.host);
    run(a, 1.5);
    expect(a.hits.filter((h) => h.target === 'foe')).toHaveLength(1);
    expect(a.hits.filter((h) => h.target === 'far')).toHaveLength(1);
    expect(a.hits.filter((h) => h.target === 'off')).toHaveLength(0);
  });

  it('Siege Protocol cannot follow a target that steps off the line once it is firing', () => {
    const a = arena({ x: 4, y: 0 });
    a.world.release('me', GEARGRIND_KIT.a2, { x: 20, y: 0 }, a.host);
    a.them.y = 3;
    run(a, 1.5);
    expect(a.hits).toHaveLength(0);
  });

  describe('Laser Pylons', () => {
    const k = GEARGRIND_KIT.ult;
    const spec = k.delivery.type === 'pylons' ? k.delivery : null;
    const deploy = (a: ReturnType<typeof arena>) => a.world.release('me', k, { x: 5, y: 0 }, a.host);
    const pylons = (a: ReturnType<typeof arena>) => a.world.pylons.pylons;
    /** A shot from the foe that reaches a pylon: `damage` worth of durability. */
    const shoot = (a: ReturnType<typeof arena>, p: { x: number; y: number }, damage: number) =>
      a.world.projectiles.push({
        casterId: 'foe',
        def: { ...GEARGRIND_KIT.a1, payload: { ...GEARGRIND_KIT.a1.payload, damage } },
        x: p.x,
        y: p.y,
        dir: { x: -1, y: 0 },
        travelledM: 0,
        trail: [],
      });

    it('is two 40-durability pylons that stay out for 12 seconds, firing quick medium-damage lasers across the whole arena', () => {
      expect(k.id).toBe('laserPylons');
      expect(spec?.count).toBe(2);
      expect(spec?.hp).toBe(40);
      expect(spec?.durationS).toBe(12);
      expect(spec!.lineM).toBeGreaterThanOrEqual(50);
      expect(spec!.telegraphS).toBeLessThanOrEqual(0.7); // quick, but with a window to dodge
      expect(k.payload.damage).toBeGreaterThanOrEqual(40);
      expect(k.payload.damage).toBeLessThanOrEqual(90);
    });

    it('two pylons fall from the sky and land in front of him, side by side', () => {
      const a = arena({ x: 12, y: 0 });
      deploy(a);
      expect(pylons(a)).toHaveLength(2);
      expect(pylons(a).every((p) => p.z > 5)).toBe(true);
      run(a, spec!.dropS + 0.1);
      expect(pylons(a).every((p) => p.phase === 'active' && p.z === 0)).toBe(true);
      const [p, q] = pylons(a);
      expect(p!.x).toBeGreaterThan(2);
      expect(Math.abs(p!.y - q!.y)).toBeGreaterThan(spec!.spreadM - 0.5);
    });

    it('each pylon shows its line first, then fires once along it: the target and everyone behind them on the line are hit, nobody off it', () => {
      const a = arena({ x: 8, y: 0 }, [
        { id: 'behind', x: 17, y: 5 },
        { id: 'off', x: 8, y: -9 },
      ]);
      deploy(a);
      run(a, spec!.dropS + 0.4 + 0.05);
      const first = pylons(a)[0]!;
      expect(first.laser).toBe('aim');
      expect(a.hits).toHaveLength(0); // nothing hurts during the warning
      run(a, spec!.telegraphS + 0.05);
      expect(a.hits.filter((h) => h.target === 'foe')).toHaveLength(1);
      expect(a.hits.filter((h) => h.target === 'behind')).toHaveLength(1);
      expect(a.hits.filter((h) => h.target === 'off')).toHaveLength(0);
      expect(a.hits[0]!.damage).toBeCloseTo(k.payload.damage, 0);
    });

    it('stepping off the marked line before it fires avoids the laser', () => {
      const a = arena({ x: 8, y: 0 });
      deploy(a);
      run(a, spec!.dropS + 0.45);
      expect(pylons(a)[0]!.laser).toBe('aim');
      a.them.y = 6;
      run(a, spec!.telegraphS + 0.05);
      expect(a.hits.filter((h) => h.target === 'foe')).toHaveLength(0);
    });

    it('the two pylons fire in turn, not together, and each keeps firing every few seconds', () => {
      const a = arena({ x: 8, y: 0 });
      deploy(a);
      const times: number[] = [];
      for (let i = 0; i < 10 * 60; i++) {
        const before = a.hits.length;
        a.world.update(1 / 60, a.host);
        if (a.hits.length > before) times.push(i / 60);
      }
      expect(times.length).toBeGreaterThanOrEqual(4);
      expect(times.length).toBeLessThanOrEqual(8);
      for (let i = 1; i < times.length; i++) expect(times[i]! - times[i - 1]!).toBeGreaterThan(0.5);
    });

    it('a shot or a blow can destroy a pylon (40 durability), and a destroyed pylon stops firing', () => {
      const a = arena({ x: 8, y: 0 });
      deploy(a);
      run(a, spec!.dropS + 0.1);
      const [p, q] = pylons(a);
      shoot(a, p!, 25);
      run(a, 0.05);
      expect(pylons(a)).toHaveLength(2);
      expect(p!.hp).toBeCloseTo(15, 0);
      shoot(a, p!, 25);
      run(a, 0.05);
      expect(pylons(a)).toEqual([q]);
      a.world.pylons.hurt(q!, 40, a.host);
      run(a, 0.05);
      expect(pylons(a)).toHaveLength(0);
      run(a, 10);
      expect(a.hits).toHaveLength(0);
    });

    it('destroying a pylon while it shows its line cancels that laser', () => {
      const a = arena({ x: 8, y: 0 });
      deploy(a);
      run(a, spec!.dropS + 0.45);
      const p = pylons(a)[0]!;
      expect(p.laser).toBe('aim');
      a.world.pylons.hurt(p, 40, a.host);
      run(a, spec!.telegraphS + 0.1);
      expect(a.hits.filter((h) => h.target === 'foe')).toHaveLength(0);
    });

    it('the pylons fold away when the time is up, and vanish at once when he can no longer fight', () => {
      const a = arena({ x: 8, y: 0 });
      deploy(a);
      run(a, spec!.durationS + 1.5);
      expect(pylons(a)).toHaveLength(0);
      deploy(a);
      run(a, 2);
      a.me.hittable = false;
      run(a, 0.1);
      expect(pylons(a)).toHaveLength(0);
    });

    it('a recast replaces the pair instead of adding to it', () => {
      const a = arena({ x: 8, y: 0 });
      deploy(a);
      run(a, 2);
      deploy(a);
      expect(pylons(a)).toHaveLength(2);
    });

    it('the ultimate stays on cooldown while any pylon stands', () => {
      const a = arena({ x: 8, y: 0 });
      deploy(a);
      expect(a.world.executingIds('me').has(k.id)).toBe(true);
    });
  });

  describe('Attack Drone', () => {
    const k = GEARGRIND_KIT.a4;
    const spec = k.delivery.type === 'drone' ? k.delivery : null;

    it('is one drone that chips for 10 seconds, with light shots well below his other attacks', () => {
      expect(k.id).toBe('attackDrone');
      expect(spec?.durationS).toBe(10);
      expect(spec?.maxAlive).toBe(1);
      expect(spec!.shot.payload.damage).toBeLessThanOrEqual(10);
      expect(spec!.shot.payload.damage).toBeLessThan(GEARGRIND_KIT.a5!.payload.damage);
    });

    it('fires light shots at the opponent, and a second cast does not add a second drone', () => {
      const a = arena({ x: 6, y: 0 });
      a.world.release('me', k, { x: 6, y: 0 }, a.host);
      a.world.release('me', k, { x: 6, y: 0 }, a.host);
      expect(a.world.drones).toHaveLength(1);
      run(a, 5);
      const foe = a.hits.filter((h) => h.target === 'foe');
      expect(foe.length).toBeGreaterThanOrEqual(3);
      expect(foe.every((h) => h.damage <= 10)).toBe(true);
    });

    it('is gone after its 10 seconds', () => {
      const a = arena({ x: 6, y: 0 });
      a.world.release('me', k, { x: 6, y: 0 }, a.host);
      run(a, 10.5);
      expect(a.world.drones).toHaveLength(0);
    });

    it('an opponent can destroy it with a shot or a blow', () => {
      const a = arena({ x: 6, y: 0 });
      a.world.release('me', k, { x: 6, y: 0 }, a.host);
      run(a, 0.3);
      const d = a.world.drones[0]!;
      a.world.hurtDrone(d, spec!.hp, a.host);
      run(a, 0.05);
      expect(a.world.drones).toHaveLength(0);
      a.world.release('me', k, { x: 6, y: 0 }, a.host);
      run(a, 0.3);
      const e = a.world.drones[0]!;
      a.world.projectiles.push({
        casterId: 'foe',
        def: { ...GEARGRIND_KIT.a1, payload: { ...GEARGRIND_KIT.a1.payload, damage: spec!.hp } },
        x: e.x,
        y: e.y,
        dir: { x: -1, y: 0 },
        travelledM: 0,
        trail: [],
      });
      run(a, 0.05);
      expect(a.world.drones).toHaveLength(0);
    });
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
