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

  it('Siege Protocol is one very fast, very long shot behind a long aimable charge and a long cooldown', () => {
    const k = GEARGRIND_KIT.a2;
    const d = k.delivery;
    expect(d.type).toBe('projectile');
    if (d.type !== 'projectile') return;
    expect(d.chargeAim?.turnRadPerS).toBeGreaterThan(0); // the aim stays free while it charges
    expect(d.maxRangeM).toBeGreaterThanOrEqual(80); // across the whole arena
    expect(d.speedMps).toBeGreaterThanOrEqual(60);
    expect(d.fan).toBeUndefined(); // a single shot
    expect(k.castS).toBeGreaterThanOrEqual(2);
    expect(k.cooldownS).toBeGreaterThanOrEqual(20);
    expect(k.payload.heavy).toBe(true);
    expect(k.payload.knockbackMps).toBeGreaterThanOrEqual(12);
  });

  it.each([
    ['close', 4],
    ['medium', 20],
    ['maximum practical', 70],
  ])('Siege Protocol hits an opponent at %s range (%d m) once, and only the first one on its line', (_n, dist) => {
    const a = arena({ x: dist, y: 0 }, [{ id: 'behind', x: dist + 4, y: 0.1 }]);
    a.world.release('me', GEARGRIND_KIT.a2, { x: dist + 10, y: 0 }, a.host);
    run(a, 2);
    expect(a.hits.filter((h) => h.target === 'foe')).toHaveLength(1);
    expect(a.hits).toHaveLength(1); // one shot, spent on the first fighter it meets
    expect(a.hits[0]!.damage).toBe(GEARGRIND_KIT.a2.payload.damage);
  });

  it('Siege Protocol misses a target off its line and is a single shot: nothing is fired afterwards', () => {
    const a = arena({ x: 12, y: 0 });
    a.world.release('me', GEARGRIND_KIT.a2, { x: 20, y: 0 }, a.host);
    a.them.y = 3;
    run(a, 3);
    expect(a.hits).toHaveLength(0);
    expect(a.world.projectiles).toHaveLength(0);
  });

  it('Siege Protocol aimed in another direction fires that way, not at the nearest opponent', () => {
    const a = arena({ x: 8, y: 0 }, [{ id: 'side', x: 0, y: 8 }]);
    a.world.release('me', GEARGRIND_KIT.a2, { x: 0, y: 30 }, a.host);
    run(a, 2);
    expect(a.hits.map((h) => h.target)).toEqual(['side']);
  });

  describe('Laser Pylons', () => {
    const k = GEARGRIND_KIT.ult;
    const spec = k.delivery.type === 'pylons' ? k.delivery : null;
    const W = 40;
    const H = 24;
    /** An arena 40 x 24 m: its middle is (20, 12); `blockers` are spots with no room (furniture), `walls` are never in the way of a laser. */
    const open = (foe = { x: 28, y: 12 }, extra: { id: string; x: number; y: number }[] = []) => {
      const a = arena(foe, extra);
      a.me.x = 4;
      a.me.y = 12;
      const blockers: { x: number; y: number; r: number }[] = [];
      a.host.bounds = () => ({ w: W, h: H });
      a.host.standable = (c) =>
        c.x > 0.5 &&
        c.y > 0.5 &&
        c.x < W - 0.5 &&
        c.y < H - 0.5 &&
        !blockers.some((b) => Math.hypot(c.x - b.x, c.y - b.y) < b.r);
      return Object.assign(a, { blockers });
    };
    const deploy = (a: ReturnType<typeof open>) => a.world.release('me', k, { x: 20, y: 12 }, a.host);
    const pylons = (a: ReturnType<typeof open>) => a.world.pylons.pylons;
    /** A shot from the foe that reaches a pylon: `damage` worth of durability. */
    const shoot = (a: ReturnType<typeof open>, p: { x: number; y: number }, damage: number) =>
      a.world.projectiles.push({
        casterId: 'foe',
        def: { ...GEARGRIND_KIT.a1, payload: { ...GEARGRIND_KIT.a1.payload, damage } },
        x: p.x,
        y: p.y,
        dir: { x: -1, y: 0 },
        travelledM: 0,
        trail: [],
      });

    it('is two 80-durability pylons that charge for exactly 4 seconds and fire one huge laser each', () => {
      expect(k.id).toBe('laserPylons');
      expect(spec?.count).toBe(2);
      expect(spec?.hp).toBe(80);
      expect(spec?.telegraphS).toBe(4);
      expect(spec!.lockS).toBeLessThanOrEqual(0.5); // only a split second of warning
      expect(spec!.lineM).toBeGreaterThanOrEqual(50);
      expect(k.payload.damage).toBeGreaterThanOrEqual(90);
    });

    it('with the middle clear, the pair stands across it a decent gap apart', () => {
      const a = open();
      deploy(a);
      expect(pylons(a)).toHaveLength(2);
      expect(pylons(a).every((p) => p.z > 5)).toBe(true);
      run(a, spec!.dropS + 0.1);
      expect(pylons(a).every((p) => p.phase === 'active' && p.z === 0)).toBe(true);
      const [p, q] = pylons(a);
      expect((p!.x + q!.x) / 2).toBeCloseTo(W / 2, 1);
      expect((p!.y + q!.y) / 2).toBeCloseTo(H / 2, 1);
      const gap = Math.hypot(p!.x - q!.x, p!.y - q!.y);
      expect(gap).toBeGreaterThan(spec!.spreadM * 0.6);
      expect(gap).toBeLessThan(spec!.spreadM * 1.5); // together, not far apart
    });

    it('when furniture is in the way the pylon moves to the nearest clear spot, still near the middle, and never inside it', () => {
      const a = open();
      for (const dy of [-3, 3]) a.blockers.push({ x: W / 2, y: H / 2 + dy, r: 1.8 });
      deploy(a);
      for (const p of pylons(a)) {
        expect(a.blockers.every((b) => Math.hypot(p.x - b.x, p.y - b.y) >= b.r + 0.9)).toBe(true);
        expect(Math.hypot(p.x - W / 2, p.y - H / 2)).toBeLessThan(10);
      }
      const [p, q] = pylons(a);
      expect(Math.hypot(p!.x - q!.x, p!.y - q!.y)).toBeGreaterThan(spec!.spreadM * 0.6);
    });

    it('a pylon never lands in a wall or off the edge of the arena', () => {
      const a = open();
      a.host.bounds = () => ({ w: 6, h: 6 }); // a tiny arena: the middle is near every wall
      a.host.standable = (c) => c.x > 0.5 && c.y > 0.5 && c.x < 5.5 && c.y < 5.5;
      deploy(a);
      for (const p of pylons(a)) {
        expect(p.x).toBeGreaterThan(0.5);
        expect(p.x).toBeLessThan(5.5);
        expect(p.y).toBeGreaterThan(0.5);
        expect(p.y).toBeLessThan(5.5);
      }
    });

    it('each pylon charges for exactly 4 seconds, then fires once: the target and everyone behind them on the line are hit, nobody off it', () => {
      const a = open({ x: 30, y: 12 }, [
        { id: 'behind', x: 38, y: 12.2 },
        { id: 'off', x: 30, y: 2 },
      ]);
      deploy(a);
      const first0 = pylons(a)[0]!;
      const behind = a.others.find((o) => o.id === 'behind')!;
      const k0 = (38 - first0.x) / (30 - first0.x);
      behind.y = first0.y + (12 - first0.y) * k0; // on the same line, farther out

      run(a, spec!.dropS + 0.05);
      const first = pylons(a)[0]!;
      run(a, first.cdS + 0.1); // its rest is over: it starts charging
      expect(first.laser).toBe('aim');
      const startedAt = first.laserS;
      expect(a.hits).toHaveLength(0);
      // Just short of 4 seconds nothing has fired; just after, it has.
      run(a, spec!.telegraphS - startedAt - 0.1);
      expect(first.laser).toBe('aim');
      expect(a.hits.filter((h) => h.target === 'foe')).toHaveLength(0);
      run(a, 0.2);
      expect(first.laser).toBe('fire');
      expect(a.hits.filter((h) => h.target === 'foe')).toHaveLength(1);
      expect(a.hits.filter((h) => h.target === 'behind')).toHaveLength(1);
      expect(a.hits.filter((h) => h.target === 'off')).toHaveLength(0);
      expect(a.hits[0]!.damage).toBe(k.payload.damage);
    });

    it('the line is shown (locked) only for the last split second of the charge', () => {
      const a = open({ x: 30, y: 12 });
      deploy(a);
      run(a, spec!.dropS + 0.05);
      const first = pylons(a)[0]!;
      run(a, first.cdS + 0.1);
      expect(first.locked).toBe(false);
      run(a, spec!.telegraphS - spec!.lockS - first.laserS - 0.05);
      expect(first.locked).toBe(false);
      run(a, 0.1);
      expect(first.locked).toBe(true);
    });

    it('while charging it follows the opponent; once locked, stepping off the line avoids the laser', () => {
      const a = open({ x: 30, y: 12 });
      deploy(a);
      run(a, spec!.dropS + 0.05);
      const first = pylons(a)[0]!;
      run(a, first.cdS + 0.1);
      a.them.y = 14; // moves during the charge: the line follows
      run(a, 1);
      const before = Math.atan2(first.dirY, first.dirX);
      a.them.y = 16;
      run(a, 0.5);
      expect(Math.atan2(first.dirY, first.dirX)).not.toBeCloseTo(before, 3);
      run(a, spec!.telegraphS - first.laserS - spec!.lockS + 0.05);
      expect(first.locked).toBe(true);
      a.them.y = 6; // out of the locked line in the split second left
      run(a, spec!.lockS + 0.1);
      expect(a.hits.filter((h) => h.target === 'foe')).toHaveLength(0);
    });

    it('the laser passes through walls and furniture: nothing on the way stops it', () => {
      const a = open({ x: 30, y: 12 });
      a.host.blocked = () => 0.1; // a wall right at the muzzle
      deploy(a);
      run(a, spec!.dropS + spec!.telegraphS + 2.5);
      expect(a.hits.filter((h) => h.target === 'foe').length).toBeGreaterThanOrEqual(1);
      const first = pylons(a)[0];
      expect(Math.hypot((first?.endX ?? 0) - (first?.x ?? 0), (first?.endY ?? 0) - (first?.y ?? 0))).toBeGreaterThan(
        40,
      );
    });

    it('the two pylons fire in turn, not together, and each keeps firing', () => {
      const a = open({ x: 30, y: 12 });
      deploy(a);
      const times: number[] = [];
      for (let i = 0; i < 16 * 60; i++) {
        const before = a.hits.length;
        a.world.update(1 / 60, a.host);
        if (a.hits.length > before) times.push(i / 60);
      }
      expect(times.length).toBeGreaterThanOrEqual(3);
      expect(times.length).toBeLessThanOrEqual(6);
      for (let i = 1; i < times.length; i++) expect(times[i]! - times[i - 1]!).toBeGreaterThan(0.5);
    });

    it('an opponent can destroy a pylon (80 durability), and a destroyed pylon stops firing', () => {
      const a = open();
      deploy(a);
      run(a, spec!.dropS + 0.1);
      const [p, q] = pylons(a);
      expect(p!.hp).toBe(80);
      shoot(a, p!, 50);
      run(a, 0.05);
      expect(pylons(a)).toHaveLength(2);
      expect(p!.hp).toBeCloseTo(30, 0);
      shoot(a, p!, 50);
      run(a, 0.05);
      expect(pylons(a)).toEqual([q]);
      a.world.pylons.hurt(q!, 80, a.host);
      run(a, 0.05);
      expect(pylons(a)).toHaveLength(0);
      run(a, 12);
      expect(a.hits).toHaveLength(0);
    });

    it('destroying a pylon while it charges cancels that laser', () => {
      const a = open({ x: 30, y: 12 });
      deploy(a);
      run(a, spec!.dropS + 0.05);
      const p = pylons(a)[0]!;
      run(a, p.cdS + 0.5);
      expect(p.laser).toBe('aim');
      a.world.pylons.hurt(p, 80, a.host);
      run(a, spec!.telegraphS + 0.1);
      expect(a.hits.filter((h) => h.target === 'foe').length).toBeLessThanOrEqual(1); // only the other pylon can fire
      expect(pylons(a).includes(p)).toBe(false);
    });

    it('the pylons fold away when the time is up, and vanish at once when he can no longer fight', () => {
      const a = open({ x: 30, y: 12 });
      deploy(a);
      run(a, spec!.durationS + 1.5);
      expect(pylons(a)).toHaveLength(0);
      deploy(a);
      run(a, 2);
      a.me.hittable = false;
      run(a, 0.1);
      expect(pylons(a)).toHaveLength(0);
    });

    it('a recast replaces the pair instead of adding to it: there are never more than two', () => {
      const a = open({ x: 30, y: 12 });
      deploy(a);
      run(a, 2);
      deploy(a);
      deploy(a);
      expect(pylons(a)).toHaveLength(2);
    });

    it('the ultimate stays on cooldown while any pylon stands', () => {
      const a = open({ x: 30, y: 12 });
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
