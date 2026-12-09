import { describe, expect, it } from 'vitest';
import { accessoriesOf, mergeAccessories } from '../../../src/builder/copy-accessories';
import { customCharacter, startFrom } from '../../../src/builder/custom-fighter';
import { BUILT_IN_LIBRARY } from '../../../src/characters/library';
import { playableFighters } from '../../../src/characters/roster';

const lib = BUILT_IN_LIBRARY;

describe('copy accessories from an earlier stickman', () => {
  it("copies Vesper's cape with his own colours, and a fighter with no accessories gives none", () => {
    const vesper = lib.characters.vesper!;
    const copied = accessoriesOf(vesper, lib);
    expect(copied.cape).toBeDefined();
    expect(copied.cape?.collar).toBe(1);
    const some = playableFighters(lib).map((f) => Object.keys(accessoriesOf(f, lib)).length);
    expect(some.some((n) => n === 0)).toBe(true);
    expect(some.some((n) => n > 0)).toBe(true);
  });

  it('merges onto what is already worn, a copied part replacing the same part', () => {
    const merged = mergeAccessories(
      { hair: { colour: 1, shade: 2, strands: 5 } },
      { cape: { cloth: 3, shade: 4, lining: 5, collar: 1 } },
    );
    expect(Object.keys(merged).sort()).toEqual(['cape', 'hair']);
    expect(
      mergeAccessories(
        { cape: { cloth: 9, shade: 9, lining: 9, collar: 0 } },
        { cape: { cloth: 3, shade: 4, lining: 5, collar: 1 } },
      ).cape?.cloth,
    ).toBe(3);
  });

  it('copying from an earlier custom fighter takes the parts it wears, and never changes the source', () => {
    const base = playableFighters(lib)[0]!.id;
    const src = { ...startFrom(base, 'Source', new Set(), lib)!, parts: { glasses: { frame: 7, lens: 8 } } };
    const withSrc = { ...lib, characters: { ...lib.characters, [src.id]: customCharacter(src, lib) } };
    expect(accessoriesOf(withSrc.characters[src.id]!, withSrc).glasses).toEqual({ frame: 7, lens: 8 });
    expect(src.parts).toEqual({ glasses: { frame: 7, lens: 8 } });
  });
});
