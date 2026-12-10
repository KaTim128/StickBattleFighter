import { afterEach, describe, expect, it } from 'vitest';
import { ABILITY_KITS } from '../../../src/abilities/kits';
import {
  abilitiesInUse,
  type CustomAbility,
  cleanCustomAbility,
  compileAbility,
  compileNotes,
  DEFAULT_ABILITY,
  describeAbility,
  duplicateAbility,
  LIMITS,
  MECHANIC_IDS,
  mechanicApplies,
  newAbility,
  registerCustomAbilities,
} from '../../../src/builder/custom-ability';
import { abilityPool, cleanCustomFighter, registerCustomKits, startFrom } from '../../../src/builder/custom-fighter';
import { BUILT_IN_LIBRARY } from '../../../src/characters/library';

const lib = BUILT_IN_LIBRARY;
const base = (patch: Partial<CustomAbility> = {}): CustomAbility => ({ ...newAbility('Zap', new Set()), ...patch });
const mech = (a: CustomAbility, patch: Partial<Record<string, unknown>>): CustomAbility =>
  cleanCustomAbility({ ...a, mechanics: { ...a.mechanics, ...patch } })!;
afterEach(() => {
  registerCustomAbilities([]);
  registerCustomKits([], lib);
});

describe('custom ability record', () => {
  it('clamps every number to its range and keeps minimum damage at or below maximum', () => {
    const a = cleanCustomAbility({
      ...base(),
      timing: { cooldownS: 9999, castS: -4, staminaCost: 500 },
      mechanics: { damage: { on: true, max: 70, min: 900, fullWithinM: -3 } },
    })!;
    expect(a.timing.cooldownS).toBe(LIMITS.cooldownS.max);
    expect(a.timing.castS).toBe(LIMITS.castS.min);
    expect(a.timing.staminaCost).toBe(LIMITS.staminaCost.max);
    expect(a.mechanics.damage.max).toBe(70);
    expect(a.mechanics.damage.min).toBe(70);
    expect(a.mechanics.damage.fullWithinM).toBe(0);
  });

  it('rejects junk and unknown ids, and never trusts a sound id that is not a plain id', () => {
    expect(cleanCustomAbility(null)).toBeNull();
    expect(cleanCustomAbility({ ...base(), id: '../x' })).toBeNull();
    expect(cleanCustomAbility({ ...base(), name: '   ' })).toBeNull();
    expect(
      cleanCustomAbility({ ...base(), sounds: { cast: '<script>', release: 'a', impact: 'b' } })!.sounds.cast,
    ).toBe(DEFAULT_ABILITY.sounds.cast);
  });

  it('duplicates as a draft under a new id', () => {
    const a = base({ status: 'ready' });
    const d = duplicateAbility(a, new Set([a.id]));
    expect(d.id).not.toBe(a.id);
    expect(d.status).toBe('draft');
  });
});

describe('mechanics are independent', () => {
  const strike = (a: Partial<CustomAbility> = {}) => base({ shape: 'strike', ...a });

  it('stun without damage or knockback', () => {
    const a = mech(strike(), {
      damage: { on: false, max: 60, min: 40, fullWithinM: 3 },
      knockback: { on: false, mps: 3 },
      stun: { on: true, durationS: 2 },
    });
    const p = compileAbility(a).payload;
    expect(p.damage).toBe(0);
    expect(p.knockbackMps).toBe(0);
    expect(p.heavy).toBe(false);
    expect(p.stunS).toBe(2);
  });

  it('damage without knockdown, and knockdown only when switched on', () => {
    expect(compileAbility(strike()).payload.heavy).toBe(false);
    expect(compileAbility(mech(strike(), { knockdown: { on: true } })).payload.heavy).toBe(true);
    expect(compileAbility(strike()).payload.damage).toBe(60);
  });

  it('minimum and maximum damage become a falloff from close range to the far end', () => {
    const p = compileAbility(strike()).payload;
    expect(p.damage).toBe(60);
    expect(p.falloff).toEqual({ fullWithinM: 3, minFactor: 40 / 60 });
    const flat = compileAbility(mech(strike(), { damage: { on: true, max: 50, min: 50, fullWithinM: 3 } })).payload;
    expect(flat.falloff).toBeUndefined();
  });

  it('each hit mechanic reaches the payload and nothing leaks when off', () => {
    const on = mech(strike(), {
      dot: { on: true, kind: 'bleed', dps: 12, durationS: 4 },
      lifesteal: { on: true, pct: 25 },
      pull: { on: true, speedMps: 10, stopM: 1 },
      immobilise: { on: true, durationS: 2 },
      execute: { on: true, belowHp: 0.3, bonusPct: 50 },
      furniture: { on: true, strength: 300, wallDamage: 100 },
    });
    const p = compileAbility(on).payload;
    expect(p).toMatchObject({
      bleed: true,
      bleedDps: 12,
      bleedS: 4,
      lifesteal: 0.25,
      pull: { speedMps: 10, stopM: 1 },
      slow: { durationS: 2 },
      finisher: { belowHp: 0.3, bonus: 0.5 },
      strength: 300,
      wallDamage: 100,
    });
    const off = compileAbility(strike()).payload;
    for (const k of ['bleed', 'burn', 'lifesteal', 'pull', 'slow', 'finisher', 'stunS', 'wallDamage'])
      expect(off).not.toHaveProperty(k);
  });

  it('shapes produce the matching delivery with their own settings', () => {
    const proj = compileAbility(
      mech(base({ shape: 'projectile' }), { launch: { on: true, heightM: 2, airS: 1, fallDamage: 7 } }),
    );
    expect(proj.delivery).toMatchObject({ type: 'projectile', lift: { liftM: 2, liftS: 1, fallDamage: 7 } });
    const fan = compileAbility(
      cleanCustomAbility({ ...base({ shape: 'projectile' }), behaviour: { ...base().behaviour, fanCount: 5 } })!,
    );
    expect(fan.delivery).toMatchObject({ fan: { count: 5 } });
    expect(compileAbility(base({ shape: 'nova' })).delivery.type).toBe('nova');
    expect(compileAbility(base({ shape: 'dash' })).delivery.type).toBe('dash');
    const multi = compileAbility(
      cleanCustomAbility({ ...base({ shape: 'strike' }), behaviour: { ...base().behaviour, repeatHits: 3 } })!,
    );
    expect(multi.delivery).toMatchObject({ type: 'strike', repeat: { extra: 3 } });
  });

  it('power-ups carry armour, shield, healing, invulnerability, speed and an until-hit duration', () => {
    const a = mech(base({ shape: 'buff' }), {
      armour: { on: true, takenPct: 50 },
      shield: { on: true, pctMaxHp: 20 },
      heal: { on: true, perS: 6 },
      invulnerable: { on: true },
      speedBoost: { on: true, factor: 1.5 },
      attackSpeed: { on: true, factor: 1.4 },
    });
    const d = compileAbility(a).delivery;
    expect(d).toMatchObject({
      type: 'buff',
      damageTakenFactor: 0.5,
      shieldFraction: 0.2,
      healPerS: 6,
      invulnerable: true,
      speedFactor: 1.5,
      attackSpeedFactor: 1.4,
    });
    const open = compileAbility(cleanCustomAbility({ ...a, timing: { ...a.timing, untilHit: true } })!).delivery;
    expect(open).toMatchObject({ durationS: 60, endsOnHit: true });
  });

  it('conditions compile to the ability start condition, and none means none', () => {
    expect(compileAbility(base()).condition).toBeUndefined();
    const c = compileAbility(
      cleanCustomAbility({ ...base(), conditions: { enemyWithinM: 3, ownHpBelowPct: 50, enemyHpBelowPct: null } })!,
    ).condition;
    expect(c).toEqual({ enemyWithinM: 3, ownHpBelow: 0.5 });
  });

  it('warns about mechanics that do nothing on the chosen shape', () => {
    expect(compileNotes(mech(base({ shape: 'strike' }), { heal: { on: true, perS: 5 } })).join()).toMatch(
      /Healing does nothing/,
    );
    expect(compileNotes(base({ shape: 'buff' })).join()).toMatch(/needs at least one effect/);
    expect(compileNotes(base())).toEqual([]);
    for (const id of MECHANIC_IDS)
      expect(['strike', 'projectile', 'nova', 'dash', 'buff'].some((s) => mechanicApplies(id, s as never))).toBe(true);
  });
});

describe('description follows the settings', () => {
  it('is written from the numbers and changes when they change', () => {
    const a = base({ shape: 'strike' });
    expect(describeAbility(a)).toContain('40 to 60 damage');
    const b = mech(a, { stun: { on: true, durationS: 1.5 } });
    expect(describeAbility(b)).toContain('stuns for 1.5 seconds');
    expect(compileAbility(b).description).toBe(describeAbility(b));
    expect(describeAbility({ ...b, description: 'My own words.' })).toBe('My own words.');
  });
});

describe('integration with fighters', () => {
  it('a ready ability is offered for slots, a draft is not, and built-in kits are untouched', () => {
    const before = Object.keys(ABILITY_KITS).length;
    const ready = base({ status: 'ready' });
    const draft = { ...base({ name: 'Other' }), id: 'cab-other' };
    registerCustomAbilities([ready, draft]);
    const pool = abilityPool();
    expect(pool.some((p) => p.ref.kit === ready.id)).toBe(true);
    expect(pool.some((p) => p.ref.kit === 'cab-other')).toBe(false);
    registerCustomAbilities([]);
    expect(Object.keys(ABILITY_KITS).length).toBe(before);
  });

  it('a custom fighter equipping it fights with that ability on its own button and the other fighters are unchanged', () => {
    const a = base({ status: 'ready' });
    registerCustomAbilities([a]);
    const start = startFrom('inferno', 'Holder', new Set(), lib)!;
    const f = cleanCustomFighter({ ...start, abilities: { ...start.abilities, ult: { kit: a.id, slot: 'a1' } } }, lib)!;
    expect(f.abilities.ult.kit).toBe(a.id);
    registerCustomKits([f], lib);
    const kit = ABILITY_KITS[`${f.id}-kit`]!;
    expect(kit.ult.id).toBe(a.id);
    expect(kit.ult.slot).toBe('ult');
    expect(ABILITY_KITS['inferno-kit']!.a1.id).toBe('fireball');
    expect(abilitiesInUse([{ name: f.name, abilities: f.abilities }]).get(a.id)).toEqual([f.name]);
  });
});

describe('summon, cloud and slow (AI Stickman Generator, TD-251)', () => {
  it('a summon compiles to the engine summon delivery, with its numbers clamped', () => {
    const a = cleanCustomAbility({
      ...base(),
      shape: 'summon',
      summon: { character: 'zombie-brute', count: 99, lifeS: 9999, maxAlive: 0, near: 'enemy' },
    })!;
    expect(a.summon.count).toBe(LIMITS.summonCount.max);
    expect(a.summon.lifeS).toBe(LIMITS.summonLifeS.max);
    expect(a.summon.maxAlive).toBe(LIMITS.summonMax.min);
    const d = compileAbility(a).delivery;
    expect(d).toMatchObject({ type: 'summon', character: 'zombie-brute', near: 'enemy', tag: a.id });
    expect(describeAbility(a)).toMatch(/zombie|minion|summon/i);
  });

  it('an unknown minion falls back to the default and cannot name an arbitrary character', () => {
    const a = cleanCustomAbility({ ...base(), shape: 'summon', summon: { character: 'inferno' } })!;
    expect(a.summon.character).toBe(DEFAULT_ABILITY.summon.character);
  });

  it('a cloud compiles to the lingering cloud delivery with its chip damage, slow and sight', () => {
    const a = cleanCustomAbility({
      ...base(),
      shape: 'cloud',
      cloud: { lifeS: 10, chipDps: 12, speedFactor: 0.5, sightM: 1.2 },
    })!;
    expect(compileAbility(a).delivery).toMatchObject({
      type: 'cloud',
      lifeS: 10,
      fog: { chipDps: 12, speedFactor: 0.5, sightM: 1.2 },
    });
  });

  it('slow applies to hits, is cleaned, and reaches the payload', () => {
    expect(mechanicApplies('slow', 'projectile')).toBe(true);
    expect(mechanicApplies('slow', 'buff')).toBe(false);
    const a = mech(base({ shape: 'projectile' }), { slow: { on: true, durationS: 99, factor: 0.01 } });
    expect(a.mechanics.slow.durationS).toBe(LIMITS.slowS.max);
    expect(a.mechanics.slow.factor).toBe(LIMITS.slowFactor.min);
    expect(compileAbility(a).payload).toMatchObject({ slow: { durationS: LIMITS.slowS.max } });
  });
});
