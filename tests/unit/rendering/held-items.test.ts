import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { FIGURE_BONES, layFlat, toDrawing } from '../../../src/rendering/figure3d/figure-pose';

const raw = gunzipSync(readFileSync('assets/models/props.bin'));
const head = 4 + raw.readUInt32LE(0);
const header = JSON.parse(raw.subarray(4, head).toString()) as {
  solid: number;
  items: Record<string, [number, number, number, number]>;
};

const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? sources(join(dir, e.name)) : e.name.endsWith('.ts') ? [join(dir, e.name)] : [],
  );

describe('held items as solid models (TD-415)', () => {
  it('has a model for every item the game asks for', () => {
    const asked = new Set<string>(['brush', 'ink-spear']);
    for (const file of sources('src/rendering'))
      for (const [, id] of readFileSync(file, 'utf8').matchAll(/(?:solidProp|rack\.take|st\.solid\?\.)\('([a-z-]+)'/g))
        asked.add(id!);
    expect(asked.size).toBeGreaterThan(20);
    expect([...asked].filter((id) => !header.items[id])).toEqual([]);
  });

  it('gives each item its own run of triangles, one after the other, with nothing left over', () => {
    let at = 0;
    for (const [id, [start, ink, solid, trim]] of Object.entries(header.items)) {
      expect(start, id).toBe(at);
      expect(solid + trim, id).toBeGreaterThan(0);
      for (const n of [ink, solid, trim]) expect(n % 3, id).toBe(0);
      at += ink + solid + trim;
    }
    expect(at).toBe(header.solid);
  });

  it('lies exactly on the line of the flat drawing, however it is rolled to show its side', () => {
    const bone = new Float32Array(FIGURE_BONES.length * 12);
    const slot = 2;
    for (const angle of [-2.4, -0.7, 0, 0.9, 3])
      for (const roll of [0, 0.36, -0.6]) {
        layFlat({ x: 0.3, y: -1.1, angle, long: 1.4, wide: 0.8, roll, depth: 0.12 }, bone, slot);
        for (const along of [0, 0.5, 1]) {
          const row = (r: number) => bone[slot * 12 + r * 4]! * along + bone[slot * 12 + r * 4 + 3]!;
          const seen = toDrawing([row(0), row(1), row(2)]);
          expect(seen.x).toBeCloseTo(0.3 + Math.cos(angle) * along * 1.4, 4);
          expect(seen.y).toBeCloseTo(-1.1 + Math.sin(angle) * along * 1.4, 4);
        }
      }
  });
});
