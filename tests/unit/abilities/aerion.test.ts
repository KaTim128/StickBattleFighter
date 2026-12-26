import { describe, expect, it } from 'vitest';
import { type AbilityHost, AbilityWorld } from '../../../src/abilities/ability-world';
import { Combatant, type CombatStats } from '../../../src/combat/combatant';
import { AERION_KIT } from '../../../src/data/abilities/aerion';
import profile from '../../../src/data/characters/aerion/animation-profile.json';
import set from '../../../src/data/characters/aerion/moveset.json';

/** Aerion (master plan section 4, fighter 1): winged wind warrior; owner asked for him next, 21/11/2026. */
/** A fixed random sequence: the hail's spots are random, and a test must not depend on luck. */
const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
function arena(foe = { x: 3, y: 0 }, seed = 1) {
  const me = { id: 'me', x: 0, y: 0, radiusM: 0.3, hittable: true };
  const them = { id: 'foe', ...foe, radiusM: 0.3, hittable: true };
  const hits: { target: string; damage: number; dirX: number }[] = [];
  const lifts: number[] = [];
  const host: AbilityHost = {
    fighters: () => [me, them],
    hitFighter: (_c, target, payload, dir) => {
      hits.push({ target, damage: payload.damage, dirX: dir.x });
      return true;
    },
    hitEnvironment: () => {},
    blocked: () => null,
    position: () => ({ x: me.x, y: me.y }),
    drive: (id, v, h) => {
      if (id === 'foe') lifts.push(h);
      if (id === 'me' && v) {
        me.x += v.x / 60;
        me.y += v.y / 60;
      }
    },
    burnFighter: () => {},
    buff: () => {},
    hold: () => {},
    emit: () => {},
  };
  return { me, them, hits, lifts, host, world: new AbilityWorld(seeded(seed)) };
}
const run = (a: ReturnType<typeof arena>, seconds: number) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) a.world.update(1 / 60, a.host);
};

describe('Aerion kit', () => {
  it('has five normal abilities (one an alternative), a unique ultimate and the Aerial Momentum passive', () => {
    const ids = [AERION_KIT.a1, AERION_KIT.a2, AERION_KIT.a3, AERION_KIT.a4, AERION_KIT.a5!].map((a) => a.id);
    expect(new Set(ids).size).toBe(5);
    expect(AERION_KIT.ult.id).toBe('hailingLight');
    expect(AERION_KIT.passive?.id).toBe('momentum');
    expect(AERION_KIT.a4.id).toBe('gustImpact'); // a fast gust that launches the target backwards
    expect(AERION_KIT.a4.payload.knockbackMps).toBeGreaterThan(12);
    expect(AERION_KIT.a5?.id).toBe('blindingLight');
  });

  it('Wind Blade is a spin on the spot: four wing slashes on everyone close, each pushing them away, and nobody far', () => {
    const a = arena({ x: 1.5, y: 0 });
    a.world.release('me', AERION_KIT.a2, { x: 1.5, y: 0 }, a.host);
    expect(a.world.whirlOf('me')).not.toBeNull();
    run(a, 1);
    expect(a.hits.filter((h) => h.target === 'foe')).toHaveLength(4);
    expect(a.hits.every((h) => h.dirX > 0.9)).toBe(true); // pushed away from him
    expect(a.world.whirlOf('me')).toBeNull();
    const far = arena({ x: 6, y: 0 });
    far.world.release('me', AERION_KIT.a2, { x: 6, y: 0 }, far.host);
    run(far, 1);
    expect(far.hits).toHaveLength(0);
  });

  it('Sky Dive climbs diagonally over most of the way, then stoops almost straight down onto the aimed spot, ever faster', () => {
    const a = arena({ x: 6, y: 0 });
    a.world.release('me', AERION_KIT.a1, { x: 6, y: 0 }, a.host);
    const d = AERION_KIT.a1.delivery;
    if (d.type !== 'leap' || !d.swoop) throw new Error('Sky Dive is a swoop');
    let peakAt = 0;
    let peak = 0;
    let xAtPeak = 0;
    const path: { x: number; h: number }[] = [];
    const steps = Math.round(d.airS * 60);
    for (let i = 0; i < steps - 1; i++) {
      a.world.update(1 / 60, a.host);
      const h = a.world.liftOf('me');
      path.push({ x: a.me.x, h });
      if (h > peak) {
        peak = h;
        peakAt = i / steps;
        xAtPeak = a.me.x;
      }
    }
    expect(peak).toBeGreaterThan(3.5);
    expect(peakAt).toBeGreaterThan(0.35);
    expect(xAtPeak).toBeGreaterThan(6 * 0.6); // the climb is the diagonal that carries him there
    const down = path.slice(Math.round(steps * 0.6));
    const [first, last] = [down[0]!, down.at(-1)!];
    expect((first.h - last.h) / Math.abs(last.x - first.x)).toBeGreaterThan(2.5); // steep: far more down than along
    expect(down[1]!.h - down[2]!.h).toBeLessThan(down.at(-2)!.h - last.h);
    run(a, 0.3);
    expect(a.me.x).toBeGreaterThan(5.4); // down onto the spot
    expect(a.hits.filter((h) => h.target === 'foe')).toHaveLength(1);
    expect(a.world.liftOf('me')).toBe(0);
  });

  it('Tornado Surge flies from his hands, lifts what it hits into the air, vanishes, and the fall hurts', () => {
    const a = arena({ x: 5, y: 0 });
    a.world.release('me', AERION_KIT.a3, { x: 5, y: 0 }, a.host);
    expect(a.world.funnels).toHaveLength(1); // the tornado in flight
    const d = AERION_KIT.a3.delivery;
    if (d.type !== 'projectile' || !d.lift) throw new Error('Tornado Surge lifts');
    let rose = false;
    let funnelWhileLifting = false;
    let funnelAfterRise = false;
    for (let i = 0; i < 60 * 3; i++) {
      a.world.update(1 / 60, a.host);
      if (Math.max(0, ...a.lifts) > 1) rose = true;
      const lifting = a.world.funnels.some((f) => f.size === 1);
      if (rose && lifting) funnelWhileLifting = true;
      if (i > 60 * 1.9 && a.world.funnels.length > 0) funnelAfterRise = true;
    }
    expect(rose).toBe(true);
    expect(Math.max(...a.lifts)).toBeCloseTo(d.lift.liftM, 0);
    expect(funnelWhileLifting).toBe(true);
    expect(funnelAfterRise).toBe(false); // the tornado disappears; they only fall
    const dmg = a.hits.filter((h) => h.target === 'foe').map((h) => h.damage);
    expect(dmg).toEqual([AERION_KIT.a3.payload.damage, d.lift.fallDamage]); // the touch, then the fall
    expect(a.lifts.at(-1)).toBe(0);
  });

  it('Hailing Light: he rises where he stands and comes back down, nothing steers him and there is no landing blast', () => {
    const a = arena({ x: -4, y: 0 }); // the foe stands at his feet side, outside the circle
    a.world.release('me', AERION_KIT.ult, { x: 6, y: 0 }, a.host);
    const d = AERION_KIT.ult.delivery;
    if (d.type !== 'leap' || !d.hail) throw new Error('the ultimate is a leap with a hail');
    let peak = 0;
    for (let i = 0; i < Math.round((d.airS + 0.3) * 60); i++) {
      a.world.update(1 / 60, a.host);
      peak = Math.max(peak, a.world.liftOf('me'));
    }
    expect(peak).toBeCloseTo(d.peakM, 1); // the scripted rise plays
    expect(a.me.x).toBeCloseTo(0, 5); // never left the spot
    expect(a.me.y).toBeCloseTo(0, 5);
    expect(a.world.liftOf('me')).toBe(0);
    expect(a.hits).toHaveLength(0); // nobody outside the circle was touched, and no landing slam
  });

  it('Hailing Light hurts only inside its circle: a fighter outside is never hit, one inside is', () => {
    const d = AERION_KIT.ult.delivery;
    if (d.type !== 'leap' || !d.hail) throw new Error('the ultimate is a leap with a hail');
    const inside = arena({ x: 6, y: 0 });
    inside.world.release('me', AERION_KIT.ult, { x: 6, y: 0 }, inside.host);
    run(inside, d.airS + 0.3);
    const dealt = inside.hits.filter((h) => h.target === 'foe');
    expect(dealt.length).toBeGreaterThan(0);
    for (const h of dealt) expect(h.damage).toBe(d.hail.payload.damage);
    expect(dealt.length).toBeLessThanOrEqual(d.hail.count);
    // Just beyond the circle's edge (the radius plus a body width): untouched by every bolt of the storm.
    const outside = arena({ x: 6 + d.radiusM + 0.5, y: 0 });
    outside.world.release('me', AERION_KIT.ult, { x: 6, y: 0 }, outside.host);
    run(outside, d.airS + 0.3);
    expect(outside.hits.filter((h) => h.target === 'foe')).toHaveLength(0);
  });

  it('Hailing Light judges a moving fighter where it is when each bolt lands (never outside the area)', () => {
    const d = AERION_KIT.ult.delivery;
    if (d.type !== 'leap' || !d.hail) throw new Error('the ultimate is a leap with a hail');
    const a = arena({ x: 6, y: 0 });
    const at: { x: number; y: number }[] = [];
    const base = a.host.hitFighter;
    a.host.hitFighter = (c, t, p, dir, ...rest) => {
      at.push({ x: a.them.x, y: a.them.y });
      return base(c, t, p, dir, ...rest);
    };
    a.world.release('me', AERION_KIT.ult, { x: 6, y: 0 }, a.host);
    // He walks steadily towards the far edge of the circle and out of it.
    for (let i = 0; i < Math.round((d.airS + 0.3) * 60); i++) {
      a.them.x += 2.5 / 60;
      a.world.update(1 / 60, a.host);
    }
    expect(at.length).toBeGreaterThan(0); // the first bolts caught him inside
    for (const p of at) expect(Math.hypot(p.x - 6, p.y - 0)).toBeLessThanOrEqual(d.radiusM); // every hit was inside the true area
    expect(a.world.hails).toHaveLength(0);
  });

  it('Hailing Light really hunts: a fighter standing in the circle is hit by many bolts, far more than the random spread alone gives', () => {
    const d = AERION_KIT.ult.delivery;
    if (d.type !== 'leap' || !d.hail) throw new Error('the ultimate is a leap with a hail');
    expect(d.hail.seekShare).toBeGreaterThanOrEqual(0.25);
    let total = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const a = arena({ x: 8.5, y: 1 }, seed); // well off-centre, where the random bolts rarely fall
      a.world.release('me', AERION_KIT.ult, { x: 6, y: 0 }, a.host);
      run(a, d.airS + 0.3);
      const n = a.hits.filter((h) => h.target === 'foe').length;
      expect(n, `seed ${seed}`).toBeGreaterThanOrEqual(Math.floor(d.hail.count * d.hail.seekShare!) - 1);
      total += n;
    }
    expect((total / 6) * d.hail.payload.damage).toBeGreaterThan(250);
  });

  it('a target that keeps walking is not simply stood on: the hunting bolts are shown first and miss a mover', () => {
    const d = AERION_KIT.ult.delivery;
    if (d.type !== 'leap' || !d.hail) throw new Error('the ultimate is a leap with a hail');
    const a = arena({ x: 6, y: 0 });
    a.world.release('me', AERION_KIT.ult, { x: 6, y: 0 }, a.host);
    for (let i = 0; i < Math.round((d.airS + 0.3) * 60); i++) {
      a.them.x = 6 + Math.cos(i / 12) * 4; // keeps weaving about inside the circle
      a.them.y = Math.sin(i / 12) * 4;
      a.world.update(1 / 60, a.host);
    }
    const hits = a.hits.filter((h) => h.target === 'foe').length;
    expect(hits).toBeLessThan(d.hail.count * d.hail.seekShare!);
  });

  it('Hailing Light is as wide as it is drawn: the telegraph ring has the area radius', () => {
    const a = arena({ x: 6, y: 0 });
    a.world.release('me', AERION_KIT.ult, { x: 6, y: 0 }, a.host);
    const d = AERION_KIT.ult.delivery;
    if (d.type !== 'leap') throw new Error('leap');
    expect(a.world.telegraphs).toHaveLength(1);
    expect(a.world.telegraphs[0]!.radiusM).toBe(d.radiusM);
    expect(a.world.telegraphs[0]!.x).toBeCloseTo(6, 5);
    expect(d.radiusM).toBeGreaterThanOrEqual(5); // much wider than before
  });
});

describe('Aerion combo and heavy', () => {
  const states = profile.states as Record<string, string>;
  it('a four-hit light combo with the owner’s four moves, the last a heavy launcher', () => {
    const chain: string[] = [];
    let id: string | undefined = set.starters.tap;
    while (id && !chain.includes(id)) {
      chain.push(id);
      id = (set.moves.find((m) => m.id === id) as { next?: { tap?: string } } | undefined)?.next?.tap;
    }
    expect(chain).toEqual(['palm-strike', 'spin-kick', 'wing-slash', 'rising-strike']);
    expect(set.moves.find((m) => m.id === 'rising-strike')?.heavy).toBe(true);
    for (const m of set.moves.filter((x) => chain.includes(x.id)))
      expect(states[m.animationState]).toMatch(/^aerion\./);
  });

  it('the heavy is the wing smash with its own clip, effect and sound', () => {
    const heavy = set.moves.find((m) => m.id === set.starters.heavy);
    expect(heavy?.id).toBe('wing-smash');
    expect(states[heavy?.animationState ?? '']).toBe('aerion.wing-smash');
    expect((heavy as { effect?: string }).effect).toBe('wind-smash');
  });
});

describe('Aerial Momentum', () => {
  const STATS: CombatStats = {
    maxHp: 1000,
    maxStamina: 100,
    staminaRegenPerS: 30,
    staminaRegenDelayS: 0.7,
    power: 1,
    defence: 1,
    critChance: 0.05,
    critMultiplier: 1.5,
    knockbackResistance: 0,
  };
  const p = AERION_KIT.passive!;

  it('each landed blow adds a 4% speed stack up to the cap, and all lapse together', () => {
    const c = new Combatant(STATS);
    for (let i = 0; i < 9; i++) c.gainMomentum(p.speedPerStack, p.maxStacks, p.durationS);
    expect(c.momentumStacks).toBe(p.maxStacks);
    expect(c.status.speedFactor).toBeCloseTo(1.04 ** p.maxStacks, 5);
    for (let i = 0; i < Math.round((p.durationS + 0.2) * 60); i++) c.update(1 / 60);
    expect(c.momentumStacks).toBe(0);
    expect(c.status.speedFactor).toBe(1);
  });

  it('blows at the cap keep it alive', () => {
    const c = new Combatant(STATS);
    for (let i = 0; i < p.maxStacks; i++) c.gainMomentum(p.speedPerStack, p.maxStacks, p.durationS);
    for (let k = 0; k < 8; k++) {
      for (let i = 0; i < 120; i++) c.update(1 / 60);
      c.gainMomentum(p.speedPerStack, p.maxStacks, p.durationS);
    }
    expect(c.momentumStacks).toBe(p.maxStacks);
  });
});

describe('Gust Impact', () => {
  const gust = AERION_KIT.a4;
  /** The same little arena, but one that records what the world says happened. */
  function gustArena(foe: { x: number; y: number }) {
    const a = arena(foe);
    const events: { vfx: string; kind: string; dirX?: number; dirY?: number; x: number; y: number }[] = [];
    const knock: number[] = [];
    const host: AbilityHost = {
      ...a.host,
      hitFighter: (c, target, payload, dir, flash) => {
        knock.push(payload.knockbackMps);
        return a.host.hitFighter(c, target, payload, dir, flash);
      },
      emit: (fx) => events.push(fx),
    };
    return { ...a, host, events, knock };
  }

  it('replaces Tailwind and keeps the rest of the kit', () => {
    expect(gust.id).toBe('gustImpact');
    expect([AERION_KIT.a1.id, AERION_KIT.a2.id, AERION_KIT.a3.id, AERION_KIT.a5!.id]).toEqual([
      'skyDive',
      AERION_KIT.a2.id,
      'tornadoSurge',
      'blindingLight',
    ]);
  });

  it('is a fast concentrated shot with moderate damage and powerful knockback, gathered in the hand first', () => {
    expect(gust.delivery.type === 'projectile' && gust.delivery.speedMps).toBeGreaterThan(25);
    expect(gust.payload.damage).toBeGreaterThan(30);
    expect(gust.payload.damage).toBeLessThan(70);
    expect(gust.payload.knockbackMps).toBeGreaterThan(14);
    expect(gust.look?.charge).toBeDefined();
  });

  it('hits the opponent in its path once, with the knockback, and the impact carries the shot direction for the cocoon', () => {
    const a = gustArena({ x: 6, y: 0 });
    a.world.release('me', gust, { x: 6, y: 0 }, a.host);
    run(a, 1);
    expect(a.hits.filter((h) => h.target === 'foe')).toHaveLength(1);
    expect(a.knock[0]).toBe(gust.payload.knockbackMps);
    const hit = a.events.find((e) => e.kind === 'impact' && e.vfx === 'gust-impact');
    expect(hit?.dirX).toBeCloseTo(1, 1);
    expect(hit?.x).toBeCloseTo(6, 0);
  });

  it('misses an opponent who is off to the side, and stops at its range', () => {
    const side = gustArena({ x: 6, y: 3 });
    side.world.release('me', gust, { x: 6, y: 0 }, side.host);
    run(side, 1);
    expect(side.hits).toHaveLength(0);
    const far = gustArena({ x: 30, y: 0 });
    far.world.release('me', gust, { x: 30, y: 0 }, far.host);
    run(far, 2);
    expect(far.hits).toHaveLength(0);
  });
});
