import { readdirSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { readModelFile, VERTEX_BYTES } from '../../../src/rendering/figure3d/figure-model';
import { thinned } from '../../../src/rendering/figure3d/thin-body';

const DIR = 'assets/models';
const read = (file: string) => {
  const raw = gunzipSync(readFileSync(`${DIR}/${file}`));
  return readModelFile(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer);
};
const bodies = readdirSync(DIR).filter((f) => f.endsWith('.bin') && f !== 'props.bin');

describe('light bodies for phones and shadows (TD-423)', () => {
  it.each(bodies)('%s loses much of its triangles but keeps its size, its fists and its fire', (file) => {
    const { header, vertices, index } = read(file);
    const { index: all, parts, cast } = thinned(vertices, index, header);
    // The full body is untouched, in front.
    expect(all.subarray(0, index.length)).toEqual(index);
    expect(parts.at).toBe(index.length);
    expect(cast.at).toBe(index.length + parts.solid + parts.trim + parts.flame);
    expect(all.length).toBe(cast.at + cast.solid);
    expect(cast.solid).toBeLessThan(header.solid * 0.25);
    expect(parts.solid + parts.trim).toBeLessThan((header.solid + header.trim) * 0.55);
    expect(parts.flame).toBe(header.flame);
    expect(parts.near > 0).toBe(header.near > 0);
    expect(parts.far > 0).toBe(header.far > 0);

    const view = new DataView(vertices.buffer, vertices.byteOffset, vertices.byteLength);
    const box = (start: number, n: number) => {
      const low = [9, 9, 9];
      const high = [-9, -9, -9];
      for (let i = start; i < start + n; i++)
        for (let a = 0; a < 3; a++) {
          const v = (view.getInt16(all[i]! * VERTEX_BYTES + a * 2, true) / 32767) * 4;
          low[a] = Math.min(low[a]!, v);
          high[a] = Math.max(high[a]!, v);
        }
      return [...low, ...high];
    };
    const was = box(0, header.solid);
    box(parts.at, parts.solid).forEach((v, i) => {
      expect(Math.abs(v - was[i]!)).toBeLessThan(0.07);
    });
  });

  it('held things are thinned one by one', () => {
    const { header, vertices, index } = read('props.bin');
    const { index: all, parts } = thinned(vertices, index, header);
    let end = index.length;
    for (const [id, [at, ink, solid, trim]] of Object.entries(parts.items!)) {
      const [, ...was] = header.items![id]!;
      expect(at, id).toBe(end);
      expect(ink + solid + trim, id).toBeGreaterThan(0);
      expect(ink + solid + trim, id).toBeLessThanOrEqual(was.reduce((a, b) => a + b));
      end = at + ink + solid + trim;
    }
    expect(end).toBe(all.length);
  });
});
