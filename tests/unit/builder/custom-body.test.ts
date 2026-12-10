import { afterEach, describe, expect, it } from 'vitest';
import {
  ATTRIBUTE_KEYS,
  ATTRIBUTE_RANGES,
  BODY_KEYS,
  BODY_RANGES,
  cleanAttributes,
  cleanBody,
  NEUTRAL_ATTRIBUTES,
  NEUTRAL_BODY,
} from '../../../src/builder/custom-body';
import {
  cleanCustomFighter,
  registerCustomKits,
  startFrom,
  withCustomFighters,
} from '../../../src/builder/custom-fighter';
import { BUILT_IN_LIBRARY } from '../../../src/characters/library';
import { resolveCharacter } from '../../../src/characters/resolve';
import { playableFighters } from '../../../src/characters/roster';
import { Combatant } from '../../../src/combat/combatant';

const lib = BUILT_IN_LIBRARY;
const baseId = playableFighters(lib)[0]!.id;
const make = () => startFrom(baseId, 'Shaper', new Set(), lib)!;
afterEach(() => registerCustomKits([], lib));

/** The resolved fighter a body and attribute set produces. */
function resolved(patch: Partial<Pick<ReturnType<typeof make>, 'body' | 'attributes'>>) {
  const f = { ...make(), ...patch };
  const l = withCustomFighters(lib, [f]);
  return { f, def: resolveCharacter(f.id, l), base: resolveCharacter(baseId, lib) };
}

describe('custom body and attributes (owner, 09/12/2026)', () => {
  it('a new fighter is neutral: identical to its base in rig and stats', () => {
    const { def, base } = resolved({});
    expect(def.bones).toEqual(base.bones);
    expect(def.sizeScale).toBe(base.sizeScale);
    expect(def.stats.maxHp).toBe(base.stats.maxHp);
    expect(def.stats.power).toBe(base.stats.power);
    expect(def.movement.maxSpeedMps).toBe(base.movement.maxSpeedMps);
  });

  it('clamps every value into its range and ignores anything that is not a finite number', () => {
    const b = cleanBody({ height: 99, head: -5, torso: 'tall', arms: Number.NaN, legs: 1.234, extra: 3 });
    expect(b.height).toBe(BODY_RANGES.height.max);
    expect(b.head).toBe(BODY_RANGES.head.min);
    expect(b.torso).toBe(1);
    expect(b.arms).toBe(1);
    expect(b.legs).toBe(1.23);
    expect(Object.keys(b).sort()).toEqual([...BODY_KEYS].sort());
    const a = cleanAttributes({ hp: 10, speed: 0 });
    expect(a.hp).toBe(ATTRIBUTE_RANGES.hp.max);
    expect(a.speed).toBe(ATTRIBUTE_RANGES.speed.min);
    expect(cleanBody(null)).toEqual(NEUTRAL_BODY);
    expect(cleanAttributes('x')).toEqual(NEUTRAL_ATTRIBUTES);
    expect(Object.keys(a).sort()).toEqual([...ATTRIBUTE_KEYS].sort());
  });

  it('saved data from before these options existed loads as neutral', () => {
    const f = make();
    const old = { ...f } as Record<string, unknown>;
    old.body = undefined;
    old.attributes = undefined;
    const back = cleanCustomFighter(JSON.parse(JSON.stringify(old)), lib)!;
    expect(back.body).toEqual(NEUTRAL_BODY);
    expect(back.attributes).toEqual(NEUTRAL_ATTRIBUTES);
  });

  it('each body part changes only its own bones, so unusual builds are possible', () => {
    const { def, base } = resolved({
      body: { ...NEUTRAL_BODY, arms: 1.8, legs: 0.6, torso: 1.5, head: 1.6, thickness: 2 },
    });
    expect(def.bones.upperArm).toBeCloseTo(base.bones.upperArm * 1.8, 5);
    expect(def.bones.foreArm).toBeCloseTo(base.bones.foreArm * 1.8, 5);
    expect(def.bones.thigh).toBeCloseTo(base.bones.thigh * 0.6, 5);
    expect(def.bones.spine).toBeCloseTo(base.bones.spine * 1.5, 5);
    expect(def.bones.headRadius).toBeCloseTo(base.bones.headRadius * 1.6, 5);
    expect(def.bones.neck).toBe(base.bones.neck);
    expect(def.look.limbWidthM).toBeCloseTo(base.look.limbWidthM * 2, 5);
  });

  it('overall height scales the drawn figure and gives a taller body a wider footprint (within limits)', () => {
    const tall = resolved({ body: { ...NEUTRAL_BODY, height: 1.5 } });
    expect(tall.def.sizeScale).toBeCloseTo((tall.base.sizeScale ?? 1) * 1.5, 5);
    expect(tall.def.body.footRadiusM).toBeGreaterThan(tall.base.body.footRadiusM);
    expect(tall.def.body.footRadiusM).toBeLessThanOrEqual(tall.base.body.footRadiusM * 1.3 + 1e-6);
  });

  it('every attribute changes the stat the combat engine reads for it', () => {
    const x = resolved({
      attributes: { hp: 1.5, speed: 1.3, weight: 2, power: 1.4, stamina: 1.5, defence: 1.5, avoid: 1.5 },
    });
    expect(x.def.stats.maxHp).toBe(Math.round(x.base.stats.maxHp * 1.5));
    expect(x.def.movement.maxSpeedMps).toBeGreaterThan(x.base.movement.maxSpeedMps);
    expect(x.def.stats.massKg).toBe(Math.round((x.base.stats.massKg ?? 70) * 2));
    expect(x.def.stats.power).toBeCloseTo(x.base.stats.power * 1.4, 5);
    expect(x.def.stats.maxStamina).toBe(Math.round(x.base.stats.maxStamina * 1.5));
    expect(x.def.stats.staminaRegenPerS).toBeCloseTo(x.base.stats.staminaRegenPerS * 1.5, 5);
    expect(x.def.stats.defence).toBeCloseTo(x.base.stats.defence * 1.5, 5);
    expect(x.def.stats.avoid).toBeCloseTo(1.5, 5);
  });

  it('defence takes damage off and power adds to it, in the real combat maths', () => {
    const hit = {
      baseDamage: 100,
      attackerPower: 1,
      heavy: false,
      fromFront: true,
      critRoll: 0.99,
      staggers: true,
    } as const;
    const lost = (def: ReturnType<typeof resolved>['def']) => {
      const c = new Combatant(def.stats);
      const before = c.hp;
      c.receive(hit, 0, 1);
      return before - c.hp;
    };
    const tough = resolved({ attributes: { ...NEUTRAL_ATTRIBUTES, defence: 1.6 } });
    const frail = resolved({ attributes: { ...NEUTRAL_ATTRIBUTES, defence: 0.5 } });
    expect(lost(tough.def)).toBeLessThan(lost(tough.base));
    expect(lost(frail.def)).toBeGreaterThan(lost(frail.base));
  });

  it('avoid makes the dodge come back sooner and stay untouchable longer; weight slows it', () => {
    const quick = resolved({ attributes: { ...NEUTRAL_ATTRIBUTES, avoid: 1.6 } });
    const heavy = resolved({ attributes: { ...NEUTRAL_ATTRIBUTES, weight: 2 } });
    const cd = (d: ReturnType<typeof resolved>['def']) => new Combatant(d.stats).dodgeCooldownTotalS;
    expect(cd(quick.def)).toBeLessThan(cd(quick.base));
    expect(cd(heavy.def)).toBeGreaterThan(cd(heavy.base));
    const invuln = (d: ReturnType<typeof resolved>['def']) => {
      const c = new Combatant(d.stats);
      c.stamina = 100;
      c.tryDodge();
      let t = 0; // how long it stays untouchable
      while (c.invulnerable && t < 2) {
        c.update(1 / 120);
        t += 1 / 120;
      }
      return t;
    };
    expect(invuln(quick.def)).toBeGreaterThan(invuln(quick.base));
  });

  it('never touches the built-in fighters', () => {
    const before = JSON.stringify(lib.stats[lib.characters[baseId]!.profiles.stats]);
    resolved({ attributes: { ...NEUTRAL_ATTRIBUTES, hp: 1.6 }, body: { ...NEUTRAL_BODY, height: 1.5 } });
    expect(JSON.stringify(lib.stats[lib.characters[baseId]!.profiles.stats])).toBe(before);
  });
});

describe('look and head (the bulky Titan build)', () => {
  it("is kept only when it is an offered style, and null keeps the base fighter's own", () => {
    const f = make();
    expect(cleanCustomFighter({ ...f, look: 'muscle', head: 'brute' }, lib)).toMatchObject({
      look: 'muscle',
      head: 'brute',
    });
    expect(cleanCustomFighter({ ...f, look: 'inkbeast', head: 'nonsense' }, lib)).toMatchObject({
      look: null,
      head: null,
    });
    expect(f.look).toBeNull();
  });

  it('gives the custom fighter its own effects profile with that body, and leaves the base untouched', () => {
    const f = { ...make(), look: 'muscle' as const, head: 'brute' as const };
    const withIt = withCustomFighters(lib, [f]);
    const fx = withIt.effects[withIt.characters[f.id]!.profiles.effects]!;
    expect(fx.body).toBe('muscle');
    expect(fx.head).toBe('brute');
    expect(lib.effects[lib.characters[baseId]!.profiles.effects]!.body).toBe(
      withIt.effects[lib.characters[baseId]!.profiles.effects]!.body,
    );
    const plain = withCustomFighters(lib, [make()]);
    expect(plain.characters[make().id]!.profiles.effects).toBe(lib.characters[baseId]!.profiles.effects);
  });
});
