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
  it('has five distinct gadget abilities and the Drone Squadron ultimate, with Mechanical Efficiency to sharpen the next gadget', () => {
    const all = [GEARGRIND_KIT.a1, GEARGRIND_KIT.a2, GEARGRIND_KIT.a3, GEARGRIND_KIT.a4, GEARGRIND_KIT.a5!];
    expect(new Set(all.map((a) => a.id)).size).toBe(5);
    expect(GEARGRIND_KIT.ult.id).toBe('droneSquadron');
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

  describe('Drone Squadron', () => {
    const deploy = (a: ReturnType<typeof arena>) => a.world.release('me', GEARGRIND_KIT.ult, { x: 0, y: 0 }, a.host);
    const roles = (a: ReturnType<typeof arena>) => a.world.squadron.drones.map((d) => d.role).sort();

    it('three different drones descend and settle near him, spaced apart', () => {
      const a = arena({ x: 8, y: 0 });
      deploy(a);
      expect(roles(a)).toEqual(['aegiswing', 'strikewing', 'voltwing']);
      expect(a.world.squadron.drones.every((d) => d.z > 5)).toBe(true);
      run(a, 2.5);
      const ds = a.world.squadron.drones;
      expect(ds.every((d) => d.phase === 'active')).toBe(true);
      let gap = Infinity;
      for (const p of ds) {
        expect(Math.hypot(p.x - a.me.x, p.y - a.me.y)).toBeLessThan(12);
        for (const q of ds) if (p !== q) gap = Math.min(gap, Math.hypot(p.x - q.x, p.y - q.y));
      }
      expect(gap).toBeGreaterThan(0.9);
    });

    it('Voltwing stuns, Strikewing keeps firing, and there is no melee drone', () => {
      const a = arena({ x: 6, y: 0 });
      deploy(a);
      run(a, 8);
      const stuns = a.hits.filter((h) => h.stunS > 0);
      expect(stuns.length).toBeGreaterThan(0);
      expect(a.hits.filter((h) => h.stunS === 0 && h.damage <= 9).length).toBeGreaterThan(3);
      expect(a.hits.every((h) => h.damage < 17)).toBe(true);
    });

    it('Aegiswing shields enemy shots, breaks, comes back once at half strength, and never again', () => {
      const a = arena({ x: 6, y: 0 });
      deploy(a);
      run(a, 2.5);
      const g = a.world.squadron.drones.find((d) => d.role === 'aegiswing')!;
      expect(g.shieldHp).toBe(g.shieldMaxHp);
      g.shieldHp = 0;
      g.shieldBrokenS =
        GEARGRIND_KIT.ult.delivery.type === 'squadron' ? GEARGRIND_KIT.ult.delivery.aegiswing.brokenS : 6;
      run(a, 7);
      expect(g.shieldRestored).toBe(true);
      expect(g.shieldHp).toBeCloseTo(g.shieldMaxHp * 0.5, 0);
      g.shieldHp = 0;
      g.shieldBrokenS = 1;
      run(a, 3);
      expect(g.shieldHp).toBe(0);
    });

    it('Aegiswing stays directly in front of him and turns with him, never at his side', () => {
      const a = arena({ x: 8, y: 0 });
      const guard = GEARGRIND_KIT.ult.delivery.type === 'squadron' ? GEARGRIND_KIT.ult.delivery.aegiswing.guardM : 1.6;
      deploy(a);
      const g = a.world.squadron.drones.find((d) => d.role === 'aegiswing')!;
      const offAxis = () => {
        const dx = g.x - a.me.x;
        const dy = g.y - a.me.y;
        return {
          along: dx * a.me.facing.x + dy * a.me.facing.y,
          across: Math.abs(dx * a.me.facing.y - dy * a.me.facing.x),
        };
      };
      run(a, 3);
      for (const [fx, fy] of [
        [0, 1],
        [-1, 0],
        [0, -1],
      ] as const) {
        a.me.facing = { x: fx, y: fy };
        for (let i = 0; i < 120; i++) {
          a.me.x += fx * 0.05; // he is moving too
          a.me.y += fy * 0.05;
          a.world.update(1 / 60, a.host);
        }
        const o = offAxis();
        expect(o.along, `in front (${fx},${fy})`).toBeGreaterThan(guard * 0.6);
        expect(o.across, `not at his side (${fx},${fy})`).toBeLessThan(0.6);
      }
    });

    it('the attackers keep circling the opponent: the ranged drone far out, the stunner and the melee drone close', () => {
      const a = arena({ x: 9, y: 0 });
      deploy(a);
      run(a, 2.5);
      const sums = new Map<string, { r: number; n: number; turn: number; last: number }>();
      for (let i = 0; i < 6 * 60; i++) {
        a.world.update(1 / 60, a.host);
        for (const d of a.world.squadron.drones) {
          if (d.role === 'aegiswing') continue;
          const ang = Math.atan2(d.y - a.them.y, d.x - a.them.x);
          const e = sums.get(d.role) ?? { r: 0, n: 0, turn: 0, last: ang };
          let step = ang - e.last;
          if (step > Math.PI) step -= 2 * Math.PI;
          if (step < -Math.PI) step += 2 * Math.PI;
          sums.set(d.role, {
            r: e.r + Math.hypot(d.x - a.them.x, d.y - a.them.y),
            n: e.n + 1,
            turn: e.turn + step,
            last: ang,
          });
        }
      }
      const mean = (r: string) => sums.get(r)!.r / sums.get(r)!.n;
      for (const r of ['voltwing', 'strikewing'])
        expect(Math.abs(sums.get(r)!.turn), `${r} keeps going round`).toBeGreaterThan(1.5);
      expect(mean('strikewing')).toBeGreaterThan(5);
      expect(mean('strikewing')).toBeGreaterThan(mean('voltwing') + 1.5);
      expect(mean('voltwing')).toBeLessThan(5);
    });

    it('a stunned opponent cannot be stunned again for a while, but still takes the damage', () => {
      const a = arena({ x: 6, y: 0 });
      deploy(a);
      const d = GEARGRIND_KIT.ult.delivery;
      const immune = d.type === 'squadron' ? (d.voltwing.payload.stunImmuneS ?? 0) : 0;
      const stun = d.type === 'squadron' ? (d.voltwing.payload.stunS ?? 0) : 0;
      expect(immune).toBeGreaterThan(0);
      const at: number[] = [];
      let bolts = 0;
      for (let i = 0; i < 12 * 60; i++) {
        const before = a.hits.length;
        a.world.update(1 / 60, a.host);
        for (const h of a.hits.slice(before)) {
          if (h.stunS > 0) at.push(i / 60);
          if (h.damage === 14) bolts++;
        }
      }
      expect(at.length).toBeGreaterThan(0);
      for (let i = 1; i < at.length; i++)
        expect(at[i]! - at[i - 1]!, 'a breather between stuns').toBeGreaterThanOrEqual(stun + immune - 0.05);
      expect(bolts, 'bolts that land while immune still hurt').toBeGreaterThan(at.length);
    });

    it('the squadron stays out for 12 seconds, flies slowly, and every drone goes down to a single shot', () => {
      const d = GEARGRIND_KIT.ult.delivery;
      expect(d.type === 'squadron' && d.durationS).toBe(12);
      if (d.type !== 'squadron') throw new Error('squadron');
      expect(Math.max(d.voltwing.flyMps, d.strikewing.flyMps, d.aegiswing.speedMps)).toBeLessThanOrEqual(5);
      const a = arena({ x: 8, y: 0 });
      deploy(a);
      run(a, 2.5);
      expect(a.world.squadron.drones.every((x) => x.maxHp === 1)).toBe(true);
    });

    it('the drones fly away when the time is up', () => {
      const a = arena({ x: 8, y: 0 });
      deploy(a);
      const d = GEARGRIND_KIT.ult.delivery;
      run(a, (d.type === 'squadron' ? d.durationS + d.leaveS : 20) + 1);
      expect(a.world.squadron.drones).toHaveLength(0);
    });

    it('they vanish at once when he can no longer fight', () => {
      const a = arena({ x: 8, y: 0 });
      deploy(a);
      run(a, 3);
      a.me.hittable = false;
      run(a, 0.1);
      expect(a.world.squadron.drones).toHaveLength(0);
    });

    it('one shot, however weak, destroys a drone', () => {
      const a = arena({ x: 12, y: 0 });
      deploy(a);
      run(a, 2.5);
      const drone = a.world.squadron.drones.find((d) => d.role === 'strikewing')!;
      a.world.projectiles.push({
        casterId: 'foe',
        def: GEARGRIND_KIT.a1,
        x: drone.x - 0.1,
        y: drone.y,
        dir: { x: 1, y: 0 },
        travelledM: 0,
        damageFactor: 0.01,
        trail: [],
      });
      run(a, 0.2);
      expect(a.world.squadron.drones.some((d) => d.role === 'strikewing')).toBe(false);
      expect(a.world.squadron.drones).toHaveLength(2);
    });

    it('a recast replaces the squadron instead of adding to it', () => {
      const a = arena({ x: 8, y: 0 });
      deploy(a);
      run(a, 2);
      deploy(a);
      expect(a.world.squadron.drones).toHaveLength(3);
    });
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
