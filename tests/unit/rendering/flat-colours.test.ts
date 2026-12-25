import { describe, expect, it } from 'vitest';
import { BISON_MODEL, beastModel, isAnimal } from '../../../src/rendering/figure3d/cast-models';
import { flatColours } from '../../../src/rendering/figure3d/flat-colours';

type Colour = readonly [number, number, number];
/** Vertices with only a colour: 24 bytes each, the colour at byte 12. */
const body = (colours: readonly Colour[]): Uint8Array => {
  const out = new Uint8Array(colours.length * 24);
  colours.forEach((c, i) => {
    out.set(c, i * 24 + 12);
  });
  return out;
};
const colourOf = (v: Uint8Array, i: number): number[] => [...v.subarray(i * 24 + 12, i * 24 + 15)];

describe('stickmen as flat 2D art (owner, 25/12/2026)', () => {
  it('turns lighter and darker patches of one skin into one fill', () => {
    const v = body([...Array<Colour>(20).fill([120, 124, 134]), [104, 108, 118], [138, 142, 152]]);
    flatColours(v, []);
    expect(colourOf(v, 20)).toEqual([120, 124, 134]);
    expect(colourOf(v, 21)).toEqual([120, 124, 134]);
  });

  it('keeps details in another hue, however dark: a wine-red robe does not turn black', () => {
    const v = body([...Array<Colour>(20).fill([26, 26, 30]), [66, 12, 22], [240, 40, 50]]);
    flatColours(v, []);
    expect(colourOf(v, 20)).toEqual([66, 12, 22]);
    expect(colourOf(v, 21)).toEqual([240, 40, 50]);
  });

  it('leaves fire its fade', () => {
    const v = body([...Array<Colour>(20).fill([120, 120, 120]), [110, 110, 110]]);
    flatColours(v, [20]);
    expect(colourOf(v, 20)).toEqual([110, 110, 110]);
  });

  it('is for stickmen and what they hold, not for animals', () => {
    expect([BISON_MODEL, beastModel('gorilla'), beastModel('bear')].every(isAnimal)).toBe(true);
    expect(['magma', 'props', 'rabbit', 'bones'].some(isAnimal)).toBe(false);
  });
});
