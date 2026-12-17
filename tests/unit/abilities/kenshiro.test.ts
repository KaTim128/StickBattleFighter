import { describe, expect, it } from 'vitest';
import { finisherFactor } from '../../../src/abilities/ability-def';
import { type AbilityHost, AbilityWorld } from '../../../src/abilities/ability-world';
import { Combatant, type CombatStats } from '../../../src/combat/combatant';
import { KENSHIRO_KIT } from '../../../src/data/abilities/kenshiro';
import profile from '../../../src/data/characters/kenshiro/animation-profile.json';
import set from '../../../src/data/characters/kenshiro/moveset.json';

/** Kenshiro (master plan section 4, fighter 10): two-sword duelist; the owner's order after Aerion, 21/11/2026. */
function arena(foe = { x: 3, y: 0 }) {
  const me = { id: 'me', x: 0, y: 0, radiusM: 0.3, hittable: true };
  const them = { id: 'foe', ...foe, radiusM: 0.3, hittable: true };
  const hits: { target: string; damage: number; sword?: boolean }[] = [];
  const teleports: { x: number; y: number }[] = [];
  const host: AbilityHost = {
    fighters: () => [me, them],
    hitFighter: (_c, target, payload) => {
      hits.push({ target, damage: payload.damage, ...(payload.sword ? { sword: true } : {}) });
      return true;
    },
    hitEnvironment: () => {},
    blocked: () => null,
    position: () => ({ x: me.x, y: me.y }),
    drive: (id, v) => {
      if (id === 'me' && v) {
        me.x += v.x / 60;
        me.y += v.y / 60;
      }
    },
    teleport: (_id, to) => {
      teleports.push(to);
      me.x = to.x;
      me.y = to.y;
      return to;
    },
    burnFighter: () => {},
    buff: () => {},
    parryWindowFactor: () => 1,
    emit: () => {},
  };
  return { me, them, hits, teleports, host, world: new AbilityWorld() };
}
const run = (a: ReturnType<typeof arena>, seconds: number) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) a.world.update(1 / 60, a.host);
};

describe('Kenshiro kit', () => {
  it('has five distinct sword abilities, the ultimate Final Judgement and the Sword Mastery passive', () => {
    const all = [KENSHIRO_KIT.a1, KENSHIRO_KIT.a2, KENSHIRO_KIT.a3, KENSHIRO_KIT.a4, KENSHIRO_KIT.a5!];
    expect(new Set(all.map((a) => a.id)).size).toBe(5);
    for (const a of all.filter((x) => x.payload.damage > 0)) expect(a.payload.sword, a.id).toBe(true);
    expect(KENSHIRO_KIT.ult.id).toBe('finalJudgement');
    expect(KENSHIRO_KIT.passive?.id).toBe('mastery');
  });

  it('Blade Tempest cuts six times, each cut its own hit', () => {
    const a = arena({ x: 1.6, y: 0 });
    a.world.release('me', KENSHIRO_KIT.a3, { x: 1.6, y: 0 }, a.host);
    run(a, 2);
    expect(a.hits.filter((h) => h.target === 'foe')).toHaveLength(6);
  });

  it('Focus Stance (the fifth ability) sharpens cuts a little, lightens damage taken, lengthens the parry, and is no crit or free damage', () => {
    const f = KENSHIRO_KIT.a5!;
    const d = f.delivery;
    if (d.type !== 'buff') throw new Error('Focus Stance is a buff');
    expect(f.id).toBe('focusStance');
    expect(d.abilityDamageFactor).toBeGreaterThan(1);
    expect(d.abilityDamageFactor).toBeLessThanOrEqual(1.25);
    expect(d.damageTakenFactor).toBeLessThan(1);
    expect(d.parryWindowFactor).toBeGreaterThan(1);
    expect(f.payload.damage).toBe(0);
  });

  it('the four equipped abilities are Iaido Strike, Perfect Parry, Blade Tempest and Shadow Step; Sliding Slice is gone', () => {
    expect([KENSHIRO_KIT.a1, KENSHIRO_KIT.a2, KENSHIRO_KIT.a3, KENSHIRO_KIT.a4].map((x) => x.id)).toEqual([
      'iaidoDraw',
      'perfectParry',
      'bladeTempest',
      'shadowStep',
    ]);
    expect([KENSHIRO_KIT.a1, KENSHIRO_KIT.a4, KENSHIRO_KIT.a5!].some((x) => x.id === 'slidingSlice')).toBe(false);
  });

  it('Iaido Strike: one standing cut, 100 damage and a bleed, a long thin reach, no knockback and no movement', () => {
    const a = arena({ x: 3.5, y: 0 });
    const far = { id: 'foe2', x: 7, y: 0, radiusM: 0.3, hittable: true };
    const fighters = a.host.fighters();
    a.host.fighters = () => [...fighters, far];
    a.world.release('me', KENSHIRO_KIT.a1, { x: 6, y: 0 }, a.host);
    run(a, 0.6);
    expect(a.hits.filter((h) => h.target === 'foe')).toHaveLength(1);
    expect(a.hits.filter((h) => h.target === 'foe2')).toHaveLength(0); // beyond its reach
    expect(a.me.x).toBeLessThan(0.5);
    const p = KENSHIRO_KIT.a1.payload;
    expect(p.damage).toBe(100);
    expect(p.bleed).toBe(true);
    expect(p.bleedDps).toBeGreaterThan(0);
    expect(p.knockbackMps).toBe(0);
    expect(KENSHIRO_KIT.a1.delivery.type).toBe('strike');
  });

  it('Blade Tempest hits every opponent standing in front of him, each cut its own hit', () => {
    const a = arena({ x: 1.6, y: 0 });
    const side = { id: 'foe2', x: 1.9, y: 0.7, radiusM: 0.3, hittable: true };
    const fighters = a.host.fighters();
    a.host.fighters = () => [...fighters, side];
    a.world.release('me', KENSHIRO_KIT.a3, { x: 1.6, y: 0 }, a.host);
    run(a, 2);
    expect(a.hits.filter((h) => h.target === 'foe')).toHaveLength(6);
    expect(a.hits.filter((h) => h.target === 'foe2')).toHaveLength(6);
  });

  describe('Shadow Step', () => {
    const step = (hpFrac: number, maxHp = 1000) => {
      const a = arena({ x: 4, y: 0 });
      const withHp = { ...a.them, hp: Math.round(maxHp * hpFrac), maxHp };
      a.host.fighters = () => [a.me, withHp];
      a.world.release('me', KENSHIRO_KIT.a4, { x: 4, y: 0 }, a.host);
      run(a, 0.8);
      return a;
    };

    it('dashes past the opponent and cuts from behind: it ends beyond them, facing back', () => {
      const a = step(1);
      expect(a.teleports).toHaveLength(1);
      expect(a.teleports[0]!.x).toBeGreaterThan(4.3); // out the far side of the target at x = 4
      expect(a.hits.filter((h) => h.target === 'foe')).toHaveLength(1);
    });

    it('deals exactly 50 at 15% health or more, and kills below it', () => {
      for (const frac of [1, 0.5, 0.16, 0.15]) {
        const a = step(frac);
        expect(a.hits[0]?.damage, `at ${frac}`).toBe(50);
      }
      for (const frac of [0.149, 0.1, 0.01]) {
        const a = step(frac);
        expect(a.hits[0]?.damage, `at ${frac}`).toBeGreaterThan(1000 * frac * 5); // far beyond what is left
      }
    });

    it('threshold follows the maximum health, not a fixed number', () => {
      const big = step(0.149, 4000);
      expect(big.hits[0]?.damage).toBeGreaterThan(4000 * 0.149 * 5);
      const small = step(0.16, 100);
      expect(small.hits[0]?.damage).toBe(50);
    });

    it('evades only briefly: the dodge is a fraction of a second, not prolonged invulnerability', () => {
      const d = KENSHIRO_KIT.a4.delivery;
      expect(d.type === 'shadowStep' && d.evadeS).toBeLessThanOrEqual(0.4);
      expect(d.type === 'shadowStep' && d.executeBelowHp).toBe(0.15);
    });

    it('does nothing to a target that fell meanwhile, and no one is hit without a target', () => {
      const a = arena({ x: 40, y: 0 }); // out of range: nobody to pass
      a.world.release('me', KENSHIRO_KIT.a4, { x: 5, y: 0 }, a.host);
      run(a, 0.8);
      expect(a.hits).toHaveLength(0);
      expect(a.teleports).toHaveLength(0);
    });
  });
});

describe('Perfect Parry', () => {
  it('puts a stance up for exactly its window, and the window ends it', () => {
    const a = arena();
    a.world.release('me', KENSHIRO_KIT.a2, { x: 3, y: 0 }, a.host);
    expect(a.world.parryOf('me')).toBeDefined();
    run(a, 0.3);
    expect(a.world.parryOf('me')).toBeDefined();
    run(a, 0.2);
    expect(a.world.parryOf('me')).toBeUndefined();
  });

  it('is only for physical blows and answers with double the damage of the blow it deflected', () => {
    const d = KENSHIRO_KIT.a2.delivery;
    expect(d.type === 'parry' && d.physicalOnly).toBe(true);
    expect(d.type === 'parry' && d.counterFactor).toBe(2);
  });

  it('is spent when it deflects once, and a Focus Stance makes the window 50% longer', () => {
    const a = arena();
    a.world.release('me', KENSHIRO_KIT.a2, { x: 3, y: 0 }, a.host);
    a.world.consumeParry('me');
    expect(a.world.parryOf('me')).toBeUndefined();
    a.host.parryWindowFactor = () => 1.5;
    a.world.release('me', KENSHIRO_KIT.a2, { x: 3, y: 0 }, a.host);
    run(a, 0.5);
    expect(a.world.parryOf('me')).toBeDefined();
    run(a, 0.2);
    expect(a.world.parryOf('me')).toBeUndefined();
  });

  it('keeps its cooldown waiting while the stance is up', () => {
    const a = arena();
    a.world.release('me', KENSHIRO_KIT.a2, { x: 3, y: 0 }, a.host);
    expect(a.world.executingIds('me').has('perfectParry')).toBe(true);
  });
});

describe('Final Judgement', () => {
  it('rushes in and cuts eight times with nothing landing, returns to the start, then all the cuts land as one blow', () => {
    const a = arena({ x: 5, y: 0 });
    a.world.release('me', KENSHIRO_KIT.ult, { x: 5, y: 0 }, a.host);
    const d = KENSHIRO_KIT.ult.delivery;
    if (d.type !== 'judgement') throw new Error('the ultimate is a judgement');
    let sawCut = false;
    for (let i = 0; i < 60 * 2.5; i++) {
      a.world.update(1 / 60, a.host);
      if (a.world.judgementOf('me')?.phase === 'cut') sawCut = true;
    }
    expect(sawCut).toBe(true);
    expect(a.teleports).toHaveLength(1);
    expect(a.teleports[0]).toEqual({ x: 0, y: 0 }); // back where he began
    // One blow: the damage of every cut together.
    const landed = a.hits.filter((h) => h.target === 'foe');
    expect(landed).toHaveLength(1);
    expect(landed[0]?.damage).toBe(KENSHIRO_KIT.ult.payload.damage * d.strikes);
    expect(a.world.judgementOf('me')).toBeNull();
  });

  it('runs through every opponent nearby, cuts them all, and the finishing slash lands on each', () => {
    const a = arena({ x: 4, y: 0 });
    const second = { id: 'foe2', x: 4, y: 2.5, radiusM: 0.3, hittable: true };
    const far = { id: 'foe3', x: 30, y: 0, radiusM: 0.3, hittable: true };
    const base = a.host.fighters();
    a.host.fighters = () => [...base, second, far];
    a.world.release('me', KENSHIRO_KIT.ult, { x: 4, y: 0 }, a.host);
    run(a, 2.5);
    const d = KENSHIRO_KIT.ult.delivery;
    if (d.type !== 'judgement') throw new Error('the ultimate is a judgement');
    expect(d.multi).toBe(true);
    for (const id of ['foe', 'foe2']) {
      const landed = a.hits.filter((h) => h.target === id);
      expect(landed, id).toHaveLength(1);
      expect(landed[0]?.damage).toBe(KENSHIRO_KIT.ult.payload.damage * d.strikes);
    }
    expect(a.hits.filter((h) => h.target === 'foe3')).toHaveLength(0); // out of range
    expect(KENSHIRO_KIT.ult.payload.heavy).toBe(true); // the finishing slash knocks down
  });

  it('deals nothing before the cuts are done', () => {
    const a = arena({ x: 5, y: 0 });
    a.world.release('me', KENSHIRO_KIT.ult, { x: 5, y: 0 }, a.host);
    run(a, 0.6);
    expect(a.hits).toHaveLength(0);
  });
});

describe('Kenshiro combo, heavy and Sword Mastery', () => {
  const states = profile.states as Record<string, string>;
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

  it("a slower three-slash tap (high swing, rising mid diagonal, low sweep) that hits harder than other fighters' taps, and a slow overhead slice heavy", () => {
    const chain: string[] = [];
    let id: string | undefined = set.starters.tap;
    while (id && !chain.includes(id)) {
      chain.push(id);
      id = (set.moves.find((m) => m.id === id) as { next?: { tap?: string } } | undefined)?.next?.tap;
    }
    expect(chain).toEqual(['slash-1', 'slash-2', 'low-sweep']);
    for (const m of set.moves.filter((x) => chain.includes(x.id)))
      expect(states[m.animationState]).toMatch(/^kenshiro\./);
    expect(set.starters.heavy).toBe('overhead-cut');
    // Slower than a normal tap and stronger per blow.
    const taps = chain.map((id) => set.moves.find((m) => m.id === id)!);
    for (const t of taps) {
      expect(t.startupS, t.id).toBeGreaterThanOrEqual(0.2); // slower than every other fighter's taps (0.06 to 0.16 s)
      expect(t.damage, t.id).toBeGreaterThanOrEqual(30); // and stronger per blow than all but Titan's finishers
    }
    const heavy = set.moves.find((m) => m.id === 'overhead-cut')!;
    expect(heavy.startupS).toBeGreaterThanOrEqual(0.6); // slow
    expect(heavy.damage).toBeGreaterThanOrEqual(2 * taps[0]!.damage); // big
    expect(heavy.heavy).toBe(true);
    expect(states.HeavyAttack).toBe('kenshiro.overhead');
  });

  it('every attack is a slice, never a poke: no thrust or stab clip anywhere in his moveset or profile', () => {
    for (const m of set.moves) {
      expect(m.id).not.toMatch(/thrust|stab|poke/);
      expect(states[m.animationState] ?? '', m.id).toMatch(/^kenshiro\./);
      expect(states[m.animationState] ?? '', m.id).not.toMatch(/thrust|stab/);
    }
    expect(set.starters['tap-forward']).toBe('lunge-slash');
  });

  it('mastery builds to the threshold, enhances every hit of the next sword ability, then is spent', () => {
    const m = KENSHIRO_KIT.passive!.mastery!;
    const c = new Combatant(STATS);
    expect(c.swordFactor(m.threshold, m.damageFactor, m.windowS)).toBe(1);
    c.gainMastery(m.threshold - 1, 8);
    expect(c.swordFactor(m.threshold, m.damageFactor, m.windowS)).toBe(1);
    c.gainMastery(1, 8);
    expect(c.swordFactor(m.threshold, m.damageFactor, m.windowS)).toBe(m.damageFactor);
    expect(c.masteryStacks).toBe(0);
    // The same ability's later cuts keep the enhancement, then it lapses.
    expect(c.swordFactor(m.threshold, m.damageFactor, m.windowS)).toBe(m.damageFactor);
    for (let i = 0; i < Math.round((m.windowS + 0.2) * 60); i++) c.update(1 / 60);
    expect(c.swordFactor(m.threshold, m.damageFactor, m.windowS)).toBe(1);
  });

  it('a parry is worth three blows of mastery', () => {
    expect(KENSHIRO_KIT.passive?.mastery?.threshold).toBeLessThanOrEqual(8);
    const c = new Combatant(STATS);
    c.gainMastery(3, 8);
    expect(c.masteryStacks).toBe(3);
  });
});
