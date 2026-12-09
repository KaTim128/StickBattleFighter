import { describe, expect, it } from 'vitest';
import {
  cleanParts,
  defaultPart,
  mixColour,
  PART_LIBRARY,
  partDef,
  skinFromParts,
} from '../../../src/data/skins/part-library';

describe('part library', () => {
  it('has unique ids and every part has a usable default', () => {
    const ids = PART_LIBRARY.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of PART_LIBRARY) expect(defaultPart(p.id)).toBeTypeOf('object');
  });

  it('drops unknown parts and fields and tolerates junk', () => {
    expect(cleanParts(null)).toEqual({});
    expect(cleanParts('x')).toEqual({});
    expect(cleanParts({ nope: { a: 1 } })).toEqual({});
    const id = PART_LIBRARY[0]!.id;
    const cleaned = cleanParts({ [id]: { ...defaultPart(id), bogus: 5, other: 'x' } });
    expect(Object.keys(cleaned[id] ?? {})).not.toContain('bogus');
    expect(partDef(id)).toBeDefined();
  });

  it('builds a skin from parts and mixes colours within range', () => {
    expect(skinFromParts({})).toBeTypeOf('object');
    expect(mixColour(0x000000, 0xffffff, 0)).toBe(0x000000);
    expect(mixColour(0x000000, 0xffffff, 1)).toBe(0xffffff);
  });
});
