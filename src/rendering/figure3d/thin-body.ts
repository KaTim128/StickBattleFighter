import type { FigureParts } from './figure-model';

/** Bytes per vertex and metres per step of a packed place: as `figure-model.ts` and the vertex shader read them. */
const STRIDE = 24;
const PLACE_M = 4 / 32767;
/** Points nearer to each other than this become one. A fighter 1.8 m tall is about 300 pixels on a phone, so this is under four of them. */
const CELL_M = 0.026;
/** A beast is seen from as far away as a fighter, so it can lose bigger pieces: this share of its longest side. */
const CELL_OF_SIZE = 0.016;
/** A shadow is one soft dark shape. */
const CAST_CELL_M = 0.05;
const CAST_CELL_OF_SIZE = 0.035;
const HAND_CELL_M = 0.0115;
/** Small things keep more of their shape. */
const ITEM_CELL_M = 0.012;

/** The longest side of the box round a body, metres. */
function longestSide(vertices: Uint8Array, view: DataView): number {
  const low = [0, 0, 0];
  const high = [0, 0, 0];
  for (let o = 0; o < vertices.byteLength; o += STRIDE)
    for (let i = 0; i < 3; i++) {
      const v = view.getInt16(o + i * 2, true);
      low[i] = Math.min(low[i]!, v);
      high[i] = Math.max(high[i]!, v);
    }
  return Math.max(...high.map((h, i) => h - low[i]!)) * PLACE_M;
}

type Index = Uint16Array | Uint32Array;
type Corners = Omit<FigureParts, 'at'>;

/**
 * A lighter version of a baked body (owner, 25/12/2026: phones ran hot). Bodies are modelled in about 38,000 triangles and each is drawn several times a
 * frame, which is far more than a phone can show or afford. Points of one colour, on one bone and close together are merged into the one nearest their middle;
 * triangles that collapse are dropped. It uses the vertices already there, so it costs only a second index list. Fire is left alone: it is nearly all edge.
 */
export function thinned(
  vertices: Uint8Array,
  index: Index,
  header: Corners,
): { index: Index; parts: FigureParts; cast: Pick<FigureParts, 'at' | 'solid'> } {
  const view = new DataView(vertices.buffer, vertices.byteOffset, vertices.byteLength);
  const count = vertices.byteLength / STRIDE;
  const out: number[] = [];

  /** For each vertex, the one that stands for it. */
  const merge = (cellM: number, detail: 'shape' | 'body' | 'fine'): Uint32Array => {
    const step = cellM / PLACE_M;
    const groupOf = new Uint32Array(count);
    const groups = new Map<number, number>();
    const sum: number[] = [];
    for (let v = 0; v < count; v++) {
      const o = v * STRIDE;
      let key = 17;
      for (let i = 0; i < 3; i++) key = key * 1009 + Math.round(view.getInt16(o + i * 2, true) / step) + 500;
      // Its colour and glow, what it is made of, and the bone that moves it most.
      const bone = vertices[o + 22]! >= 128 ? vertices[o + 20]! : vertices[o + 21]!;
      key = key * 64 + bone;
      let look = 0;
      const bits = detail === 'fine' ? 2 : 1;
      if (detail !== 'shape')
        for (const at of [12, 13, 14, 17, 18]) look = (look << bits) + (vertices[o + at]! >> (8 - bits));
      // Muscles are folds in the surface: points that face well apart stay apart.
      if (detail === 'body') for (const at of [8, 9, 10]) look = look * 3 + 1 + Math.round(view.getInt8(o + at) / 105);
      key = (key % 274877906944) * 32768 + look;
      let g = groups.get(key);
      if (g === undefined) {
        g = groups.size;
        groups.set(key, g);
        sum.push(0, 0, 0, 0);
      }
      groupOf[v] = g;
      for (let i = 0; i < 3; i++) sum[g * 4 + i]! += view.getInt16(o + i * 2, true);
      sum[g * 4 + 3]!++;
    }
    const best = new Uint32Array(groups.size);
    const far = new Float64Array(groups.size).fill(Number.POSITIVE_INFINITY);
    for (let v = 0; v < count; v++) {
      const g = groupOf[v]!;
      const n = sum[g * 4 + 3]!;
      let d = 0;
      for (let i = 0; i < 3; i++) d += (view.getInt16(v * STRIDE + i * 2, true) - sum[g * 4 + i]! / n) ** 2;
      if (d < far[g]!) {
        far[g] = d;
        best[g] = v;
      }
    }
    return groupOf.map((g) => best[g]!);
  };

  /** Copy one run of triangles, thinned, and give its new number of corners. */
  const run = (to: Uint32Array | null, start: number, corners: number): number => {
    const before = out.length;
    const seen = new Set<string>();
    for (let i = start; i < start + corners; i += 3) {
      let [a, b, c] = [index[i]!, index[i + 1]!, index[i + 2]!];
      if (to) {
        a = to[a]!;
        b = to[b]!;
        c = to[c]!;
        if (a === b || b === c || c === a) continue;
        const key = [a, b, c].sort((x, y) => x - y).join();
        if (seen.has(key)) continue;
        seen.add(key);
      }
      out.push(a, b, c);
    }
    return out.length - before;
  };

  const size = longestSide(vertices, view);
  const { solid, near, far, trim, flame, items } = header;
  let parts: FigureParts;
  if (items) {
    const to = merge(ITEM_CELL_M, 'fine');
    const kept: Record<string, readonly [number, number, number, number]> = {};
    for (const [id, [start, ink, own, edge]] of Object.entries(items)) {
      const at = index.length + out.length;
      kept[id] = [at, run(to, start, ink), run(to, start + ink, own), run(to, start + ink + own, edge)];
    }
    parts = { at: 0, solid, near, far, trim, flame, items: kept };
  } else {
    const cellM = Math.max(CELL_M, size * CELL_OF_SIZE);
    const to = merge(cellM, 'body');
    const fists = solid - near - far;
    const body = run(to, 0, fists);
    // Fingers are thinner than the cell: hands keep more of their points, or they would melt into a lump.
    const fingers = merge(HAND_CELL_M, 'fine');
    const nearFist = run(fingers, fists, near);
    const farFist = run(fingers, fists + near, far);
    parts = {
      at: index.length,
      solid: body + nearFist + farFist,
      near: nearFist,
      far: farFist,
      trim: run(merge(cellM / 2, 'fine'), solid, trim),
      flame: run(null, solid + trim, flame),
    };
  }
  const cast = {
    at: index.length + out.length,
    solid: items ? 0 : run(merge(Math.max(CAST_CELL_M, size * CAST_CELL_OF_SIZE), 'shape'), 0, solid),
  };
  const all: Index =
    index instanceof Uint16Array
      ? new Uint16Array(index.length + out.length)
      : new Uint32Array(index.length + out.length);
  all.set(index);
  all.set(out, index.length);
  return { index: all, parts, cast };
}
