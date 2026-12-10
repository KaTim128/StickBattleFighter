import { afterEach, describe, expect, it } from 'vitest';
import { ABILITY_KITS } from '../../../src/abilities/kits';
import {
  abilityPool,
  cleanCustomFighter,
  composeKit,
  customCharacter,
  customKitId,
  newCustomId,
  registerCustomKits,
  startFrom,
  withCustomFighters,
} from '../../../src/builder/custom-fighter';
import { loadCustomFighters, saveCustomFighters } from '../../../src/builder/custom-store';
import { BUILT_IN_LIBRARY } from '../../../src/characters/library';
import { playableFighters } from '../../../src/characters/roster';

const lib = BUILT_IN_LIBRARY;
const baseId = playableFighters(lib)[0]!.id;
const make = (name = 'Test Hero') => {
  const f = startFrom(baseId, name, new Set(), lib);
  if (!f) throw new Error('startFrom failed');
  return f;
};
const memory = (): Storage => {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
    clear: () => m.clear(),
    key: () => null,
    length: 0,
  };
};

afterEach(() => registerCustomKits([], lib));

describe('custom fighter', () => {
  it("starts as a valid copy of its base with the base fighter's own abilities", () => {
    const f = make();
    expect(f.id).toBe('custom-test-hero');
    expect(f.abilities.a1.kit).toBe(lib.characters[baseId]!.abilityKit);
    expect(cleanCustomFighter(f, lib)).toEqual(f);
  });

  it('rejects unknown bases, bad slots and empty names', () => {
    const f = make();
    expect(cleanCustomFighter({ ...f, base: 'nope' }, lib)).toBeNull();
    expect(cleanCustomFighter({ ...f, name: '   ' }, lib)).toBeNull();
    expect(cleanCustomFighter({ ...f, abilities: { ...f.abilities, ult: { kit: 'x', slot: 'ult' } } }, lib)).toBeNull();
    expect(cleanCustomFighter({ ...f, id: 'Bad Id' }, lib)).toBeNull();
    expect(cleanCustomFighter(null, lib)).toBeNull();
  });

  it('refuses a custom or summoned kit as an ability source and makes unique ids', () => {
    expect(abilityPool().every((p) => !p.ref.kit.startsWith('custom-') && !p.ref.kit.startsWith('ink-'))).toBe(true);
    expect(newCustomId('A', new Set(['custom-a']))).toBe('custom-a-2');
  });

  it('adds to the library without touching the built-in fighters', () => {
    const f = make();
    const merged = withCustomFighters(lib, [f]);
    expect(merged.characters[f.id]?.abilityKit).toBe(customKitId(f.id));
    for (const id of Object.keys(lib.characters)) expect(merged.characters[id]).toBe(lib.characters[id]);
    expect(withCustomFighters(lib, [])).toBe(lib);
    expect(customCharacter(f, lib).displayName).toBe('Test Hero');
  });

  it("composes a kit from borrowed abilities and keeps the base kit's ultimate charge", () => {
    const base = make();
    const donor = abilityPool().find((p) => p.ref.kit !== base.abilities.a1.kit)!;
    const f = { ...base, abilities: { ...base.abilities, a2: donor.ref } };
    const kit = composeKit(f, lib);
    // The borrowed ability keeps its identity and takes on the button it was moved to.
    expect(kit.a2.id).toBe(donor.def.id);
    expect(kit.a2.slot).toBe('a2');
    expect(kit.charge).toBe(ABILITY_KITS[lib.characters[baseId]!.abilityKit!]!.charge);
  });

  it('registers and removes custom kits, never touching built-in ones', () => {
    const f = make();
    const before = Object.keys(ABILITY_KITS).length;
    registerCustomKits([f], lib);
    expect(ABILITY_KITS[customKitId(f.id)]).toBeDefined();
    registerCustomKits([], lib);
    expect(Object.keys(ABILITY_KITS).length).toBe(before);
  });

  it('round-trips through storage and drops bad entries', () => {
    const s = memory();
    const f = make();
    expect(saveCustomFighters([f], s)).toBe(true);
    s.setItem('stickman-arena.custom-fighters.v1', JSON.stringify([f, { id: 'junk' }, f]));
    expect(loadCustomFighters(lib, s)).toEqual([f]);
    s.setItem('stickman-arena.custom-fighters.v1', '{bad');
    expect(loadCustomFighters(lib, s)).toEqual([]);
  });
});
