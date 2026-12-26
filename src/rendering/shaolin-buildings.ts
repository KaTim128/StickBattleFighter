import type { Graphics } from 'pixi.js';
import { face, faceQuad, isoBlock, isoCylinder, shade, withMaterial } from './iso-draw';
import { iso } from './projection';

/**
 * Chinese monastery buildings for the Shaolin Training Garden (owner, 26/12/2026): glazed roofs that sweep up at the corners, red walls and pillars, gold
 * trim and round lattice windows. Every piece is built in metres on the arena's own projection, back to front. Drawn once; presentation only.
 */
export const RED = 0xb23a2a;
export const RED_POST = 0xa52a20;
export const GOLD = 0xd9a83e;
export const GREEN_TILE = 0x3f7a58;
export const GREY_TILE = 0x6b7276;
export const PALE_STONE = 0xb4ae9f;
const INK = 0x1d1712;

type P = { x: number; y: number };
const flat = (ps: readonly P[]): number[] => ps.flatMap((p) => [p.x, p.y]);

export interface Roof {
  /** The eaves' outline and height, metres. */
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  readonly z: number;
  /** Eaves to ridge. */
  readonly riseM: number;
  /** How far the ridge's ends stand in from the eaves (half the width makes a pointed roof). */
  readonly hipM: number;
  readonly tile: number;
  /** How far the corners sweep up. */
  readonly sweepM?: number;
  /** A roof with another storey standing on it stops short of its ridge (0..1 of the way up). */
  readonly stop?: number;
}

/** A hipped roof with a hollow curve, swept-up corners, rows of tiles, thick ridges and gold finials. */
function drawRoof(g: Graphics, r: Roof): void {
  const { x0, y0, x1, y1, tile } = r;
  const sweep = r.sweepM ?? 0.55;
  const stop = r.stop ?? 1;
  const half = (y1 - y0) / 2;
  const rise = (t: number, u: number): number =>
    r.z + r.riseM * t ** 1.45 + sweep * Math.abs(u * 2 - 1) ** 5 * (1 - t) ** 2;
  // `u` runs along the eaves, `t` from the eaves up to the ridge.
  const south = (u: number, t: number): P =>
    iso(x0 + t * r.hipM + u * (x1 - x0 - 2 * t * r.hipM), y1 - t * half, rise(t, u));
  const east = (u: number, t: number): P =>
    iso(x1 - t * r.hipM, y0 + t * half + u * (y1 - y0 - 2 * t * half), rise(t, u));
  // The dark underside, showing past the wall as a deep shade.
  const under = 0.3;
  g.poly(
    flat([
      iso(x0, y1, r.z + sweep - under),
      iso(x0 + (x1 - x0) * 0.2, y1, r.z - under),
      iso(x1 - (x1 - x0) * 0.2, y1, r.z - under),
      iso(x1, y1, r.z + sweep - under),
      iso(x1, y0 + (y1 - y0) * 0.2, r.z - under),
      iso(x1, y0, r.z + sweep - under),
      iso(x0, y0, r.z),
    ]),
  ).fill(shade(tile, 0.3));
  for (const [at, length, light] of [
    [south, x1 - x0, 1.02],
    [east, y1 - y0, 0.72],
  ] as const) {
    const cols = Math.max(6, Math.round(length / 1.2));
    const rows = 7;
    for (let j = 0; j < rows; j++) {
      const [t0, t1] = [(j / rows) * stop, ((j + 1) / rows) * stop];
      const edge: P[] = [];
      for (let i = 0; i <= cols; i++) edge.push(at(i / cols, t0));
      for (let i = cols; i >= 0; i--) edge.push(at(i / cols, t1));
      g.poly(flat(edge)).fill(shade(tile, light * (0.82 + (j / rows) * 0.42)));
    }
    // Rows of round tiles running down the slope: a shaded gutter and a sunlit back each.
    const ribs = Math.round(length / 0.3);
    for (let i = 0; i <= ribs; i++) {
      const u = i / ribs;
      for (const [du, colour, width, alpha] of [
        [0, shade(tile, 0.42), 0.07, 0.75],
        [0.32 / ribs, shade(tile, 1.65), 0.045, 0.6],
      ] as const) {
        const a = at(Math.min(1, u + du), 0);
        g.moveTo(a.x, a.y);
        for (const t of [0.25, 0.5, 0.75, 1]) {
          const p = at(Math.min(1, u + du), t * stop);
          g.lineTo(p.x, p.y);
        }
        g.stroke({ width, color: colour, alpha: alpha * (light > 1 ? 1 : 0.8) });
      }
      // The eaves tile's round end.
      const e = at(u, 0);
      g.circle(e.x, e.y + 0.05, 0.075).fill(shade(tile, light * 1.25));
      g.circle(e.x, e.y + 0.05, 0.03).fill(shade(tile, 0.5));
    }
    // A gilded board along the eaves.
    const run: P[] = [];
    for (let i = 0; i <= 24; i++) run.push(at(i / 24, 0));
    g.moveTo(run[0]!.x, run[0]!.y + 0.15);
    for (const p of run.slice(1)) g.lineTo(p.x, p.y + 0.15);
    g.stroke({ width: 0.07, color: light > 1 ? GOLD : shade(GOLD, 0.65) });
  }
  const rail = (pts: readonly P[], width: number): void => {
    for (const [w, colour, up] of [
      [width * 1.35, INK, 0],
      [width, shade(tile, 0.8), 0.02],
      [width * 0.35, shade(tile, 1.8), width * 0.42],
    ] as const) {
      g.moveTo(pts[0]!.x, pts[0]!.y - up);
      for (const p of pts.slice(1)) g.lineTo(p.x, p.y - up);
      g.stroke({ width: w, color: colour, cap: 'round', join: 'round' });
    }
  };
  const steps = [0, 0.15, 0.3, 0.5, 0.75, 1].map((t) => t * stop);
  for (const hip of [steps.map((t) => south(0, t)), steps.map((t) => south(1, t)), steps.map((t) => east(0, t))]) {
    rail(hip, 0.2);
    const [tip, next] = [hip[0]!, hip[1]!];
    const [dx, dy] = [tip.x - next.x, tip.y - next.y];
    const n = Math.hypot(dx, dy) || 1;
    // The corner's upturned horn, tipped with gold.
    g.moveTo(tip.x, tip.y)
      .quadraticCurveTo(tip.x + (dx / n) * 0.3, tip.y + (dy / n) * 0.2, tip.x + (dx / n) * 0.42, tip.y - 0.3)
      .stroke({ width: 0.13, color: GOLD, cap: 'round' });
  }
  if (stop < 1) return;
  const [a, b] = [south(0, 1), south(1, 1)];
  if (Math.hypot(a.x - b.x, a.y - b.y) > 0.3) {
    rail([a, b], 0.32);
    for (const [p, side] of [
      [a, 1],
      [b, -1],
    ] as const) {
      // Ridge guardians: a curling tail at each end.
      g.moveTo(p.x, p.y)
        .quadraticCurveTo(p.x - side * 0.35, p.y - 0.35, p.x + side * 0.02, p.y - 0.8)
        .quadraticCurveTo(p.x + side * 0.4, p.y - 0.75, p.x + side * 0.5, p.y - 0.1)
        .closePath()
        .fill(GOLD)
        .stroke({ width: 0.03, color: INK });
    }
  }
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  g.circle(mid.x, mid.y - 0.28, 0.24)
    .fill(GOLD)
    .stroke({ width: 0.03, color: INK });
  g.circle(mid.x - 0.06, mid.y - 0.34, 0.08).fill({ color: 0xffffff, alpha: 0.5 });
  g.poly([mid.x - 0.09, mid.y - 0.45, mid.x + 0.09, mid.y - 0.45, mid.x, mid.y - 0.95]).fill(GOLD);
}

type At = (u: number, v: number) => P;

/** A round lattice window in a wall face. */
function moonWindow(g: Graphics, at: At, u: number, v: number, r: number): void {
  const ring = (k: number): number[] => {
    const pts: P[] = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      pts.push(at(u + Math.cos(a) * r * k, v + Math.sin(a) * r * k));
    }
    return flat(pts);
  };
  g.poly(ring(1.22)).fill(0x8f8a7e).stroke({ width: 0.025, color: INK });
  g.poly(ring(1)).fill(0x241a16);
  for (let i = -2; i <= 2; i++) {
    const k = (i / 3) * r;
    const reach = Math.sqrt(r * r - k * k);
    for (const [p, q] of [
      [at(u + k, v - reach), at(u + k, v + reach)],
      [at(u - reach, v + k), at(u + reach, v + k)],
    ] as const)
      g.moveTo(p.x, p.y).lineTo(q.x, q.y).stroke({ width: 0.05, color: 0x9a5a3a });
  }
}

/** A panel of wooden lattice doors, `n` leaves wide. */
function latticeDoors(g: Graphics, at: At, u0: number, u1: number, v0: number, v1: number, n: number): void {
  faceQuad(g, at, u0, v0, u1, v1).fill(0x3a1a12);
  const w = (u1 - u0) / n;
  for (let i = 0; i < n; i++) {
    const a = u0 + i * w + 0.05;
    const b = u0 + (i + 1) * w - 0.05;
    faceQuad(g, at, a, v0 + 0.05, b, v1 - 0.05).fill(0x8e2f22);
    faceQuad(g, at, a + 0.08, v0 + (v1 - v0) * 0.4, b - 0.08, v1 - 0.16).fill(0xe8c98a);
    for (let k = 1; k < 4; k++) {
      const m = a + 0.08 + ((b - a - 0.16) * k) / 4;
      faceQuad(g, at, m - 0.02, v0 + (v1 - v0) * 0.4, m + 0.02, v1 - 0.16).fill(0x7a2a1e);
    }
    for (let k = 1; k < 5; k++) {
      const z = v0 + (v1 - v0) * 0.4 + ((v1 - v0) * 0.6 - 0.16) * (k / 5);
      faceQuad(g, at, a + 0.08, z - 0.02, b - 0.08, z + 0.02).fill(0x7a2a1e);
    }
    faceQuad(g, at, a + 0.1, v0 + 0.15, b - 0.1, v0 + (v1 - v0) * 0.32).stroke({ width: 0.03, color: GOLD });
  }
}

/** A red lantern hanging with its top at screen point (x, y). */
export function redLantern(g: Graphics, x: number, y: number, k = 1): void {
  g.moveTo(x, y - 0.18 * k)
    .lineTo(x, y)
    .stroke({ width: 0.02 * k, color: INK });
  g.circle(x, y + 0.22 * k, 0.42 * k).fill({ color: 0xffb060, alpha: 0.14 });
  g.ellipse(x, y + 0.22 * k, 0.24 * k, 0.2 * k)
    .fill(0xd5301f)
    .stroke({ width: 0.02 * k, color: 0x5a120c });
  g.ellipse(x - 0.05 * k, y + 0.2 * k, 0.1 * k, 0.14 * k).fill({ color: 0xffb27a, alpha: 0.7 });
  for (const dx of [-0.12, 0, 0.12])
    g.moveTo(x + dx * k, y + 0.05 * k)
      .quadraticCurveTo(x + dx * 1.7 * k, y + 0.22 * k, x + dx * k, y + 0.39 * k)
      .stroke({ width: 0.012 * k, color: 0x7d160e, alpha: 0.8 });
  g.rect(x - 0.1 * k, y, 0.2 * k, 0.05 * k).fill(GOLD);
  g.rect(x - 0.1 * k, y + 0.39 * k, 0.2 * k, 0.05 * k).fill(GOLD);
  for (const dx of [-0.05, 0, 0.05])
    g.moveTo(x + dx * k, y + 0.44 * k)
      .lineTo(x + dx * 1.3 * k, y + 0.68 * k)
      .stroke({ width: 0.018 * k, color: 0xd9a83e });
}

/** The brush strokes on the temple's board, each on a 1 by 1 square: read from the camera's left to right. */
const BOARD: readonly (readonly (readonly number[])[])[] = [
  [
    [0.5, 1, 0.5, 0.45],
    [0.28, 0.78, 0.1, 0.5],
    [0.72, 0.78, 0.9, 0.55],
    [0.8, 0.45, 0.5, 0.15, 0.1, 0],
  ],
  [
    [0.02, 0.68, 0.46, 0.68],
    [0.25, 1, 0.25, 0],
    [0.24, 0.66, 0.02, 0.25],
    [0.27, 0.6, 0.44, 0.35],
    [0.52, 0.68, 0.98, 0.68],
    [0.75, 1, 0.75, 0],
    [0.74, 0.66, 0.52, 0.25],
    [0.77, 0.66, 0.99, 0.2],
  ],
  [
    [0.2, 0.86, 0.8, 0.86],
    [0.5, 1, 0.5, 0.66],
    [0.05, 0.66, 0.95, 0.66],
    [0.08, 0.4, 0.92, 0.4],
    [0.66, 0.54, 0.66, 0.04, 0.5, 0.1],
    [0.3, 0.28, 0.4, 0.16],
  ],
];

/** The great hall: a stone terrace with steps, red pillars, lattice doors and a double green roof. Its front faces the courtyard (south). */
export function drawTemple(g: Graphics, cx: number): void {
  const at = face.left;
  const w = 11;
  const top = 1.5;
  withMaterial('stone', () => {
    isoBlock(g, cx - w - 1, -10, cx + w + 1, -2.6, 0, top, { colour: PALE_STONE, edge: 0.6 });
    // Steps down to the courtyard, between two sloping cheeks.
    for (let i = 0; i < 7; i++)
      isoBlock(g, cx - 3.6, -2.6, cx + 3.6, -2.6 + (7 - i) * 0.36, (i * top) / 7, ((i + 1) * top) / 7, {
        colour: 0xbdb7a8,
        edge: 0.5,
      });
    for (const s of [-1, 1])
      isoBlock(g, cx + s * 3.95 - 0.35, -2.6, cx + s * 3.95 + 0.35, -0.1, 0, 0.55, { colour: 0xa7a193, edge: 0.6 });
  });
  const stone = at(-2.6);
  for (let u = cx - w - 0.6; u < cx + w + 0.5; u += 1.5) {
    if (Math.abs(u + 0.6 - cx) < 4.6) continue;
    faceQuad(g, stone, u, 0.25, u + 1.2, 1.15).stroke({ width: 0.03, color: 0x7d7668, alpha: 0.7 });
  }
  // Walls, doors and round windows.
  const wall = -4.4;
  isoBlock(g, cx - w + 0.8, -9, cx + w - 0.8, wall, top, 5.4, { colour: RED, edge: 0.4 });
  const front = at(wall);
  faceQuad(g, front, cx - w + 0.8, top, cx + w - 0.8, top + 0.5).fill(0x8d8779);
  latticeDoors(g, front, cx - 3, cx + 3, top + 0.12, 4.3, 6);
  for (const s of [-1, 1]) moonWindow(g, front, cx + s * 6.6, 3.1, 0.85);
  // The roof's shade on the wall, the painted beam and the pillars before it.
  faceQuad(g, front, cx - w + 0.8, 4.45, cx + w - 0.8, 5.4).fill({ color: 0x2a0f0a, alpha: 0.45 });
  const pillars = [-w + 0.5, -7.4, -3.9, 3.9, 7.4, w - 0.5];
  const beam = at(-3);
  for (const x of pillars) {
    isoCylinder(g, cx + x, -3.2, top, 0.42, 0.22, 0x9a9486);
    isoCylinder(g, cx + x, -3.2, top + 0.22, 0.26, 3.5, RED_POST);
  }
  isoBlock(g, cx - w + 0.2, -3.4, cx + w - 0.2, -3, 4.75, 5.35, { colour: 0x2f6a56, edge: 0.4 });
  for (let u = cx - w + 0.5; u < cx + w - 0.9; u += 1.15) {
    faceQuad(g, beam, u, 4.85, u + 0.85, 5.25)
      .fill(0x274f86)
      .stroke({ width: 0.04, color: GOLD });
    const m = beam(u + 0.42, 5.05);
    g.circle(m.x, m.y, 0.09).fill(GOLD);
  }
  drawRoof(g, {
    x0: cx - w - 1.4,
    x1: cx + w + 1.4,
    y0: -11,
    y1: -1.7,
    z: 5.5,
    riseM: 2.9,
    hipM: 4.6,
    tile: GREEN_TILE,
    sweepM: 0.8,
    stop: 0.56,
  });
  // The upper storey, with the name board under its eaves.
  isoBlock(g, cx - 7.6, -8.6, cx + 7.6, -4.7, 6.3, 9.5, { colour: RED, edge: 0.4 });
  const upper = at(-4.7);
  for (let u = cx - 7.2; u < cx + 7; u += 1.44) {
    if (Math.abs(u + 0.6 - cx) < 2.6) continue;
    latticeDoors(g, upper, u, u + 1.25, 7.3, 9, 2);
  }
  faceQuad(g, upper, cx - 7.6, 9, cx + 7.6, 9.5).fill({ color: 0x2a0f0a, alpha: 0.4 });
  isoBlock(g, cx - 2.2, -4.7, cx + 2.2, -4.5, 7.25, 8.75, { colour: 0x24201c, top: GOLD, edge: 0.4 });
  const board = at(-4.5);
  faceQuad(g, board, cx - 2.12, 7.33, cx + 2.12, 8.67).stroke({ width: 0.09, color: GOLD });
  BOARD.forEach((strokes, i) => {
    for (const s of strokes) {
      for (let k = 0; k < s.length; k += 2) {
        const p = board(cx - 1.85 + i * 1.28 + s[k]! * 1.05, 7.55 + s[k + 1]! * 0.9);
        if (k === 0) g.moveTo(p.x, p.y);
        else g.lineTo(p.x, p.y);
      }
      g.stroke({ width: 0.11, color: 0xf3cd6a, cap: 'round', join: 'round' });
    }
  });
  drawRoof(g, {
    x0: cx - 9.4,
    x1: cx + 9.4,
    y0: -10,
    y1: -3.2,
    z: 9.6,
    riseM: 3.1,
    hipM: 3.6,
    tile: GREEN_TILE,
    sweepM: 1,
  });
  for (const x of [-9.4, -5.6, 5.6, 9.4]) {
    const p = iso(cx + x, -2, 5.1);
    redLantern(g, p.x, p.y, 1.5);
  }
}

/** A smaller hall behind the wall: grey roof, wooden front, facing south. */
export function drawSideHall(g: Graphics, x0: number, x1: number, y0: number, y1: number, tile: number): void {
  withMaterial('stone', () => isoBlock(g, x0 - 0.5, y0, x1 + 0.5, y1 + 0.9, 0, 0.5, { colour: 0x9f998b, edge: 0.5 }));
  isoBlock(g, x0, y0, x1, y1, 0.5, 4.4, { colour: 0xe6dcc6, edge: 0.4 });
  const front = face.left(y1);
  const bays = Math.max(3, Math.round((x1 - x0) / 2.6));
  for (let i = 0; i < bays; i++) {
    const u = x0 + ((x1 - x0) * i) / bays;
    latticeDoors(g, front, u + 0.35, u + (x1 - x0) / bays - 0.35, 0.65, 3.4, 3);
  }
  faceQuad(g, front, x0, 3.5, x1, 4.4).fill({ color: 0x2a180f, alpha: 0.45 });
  for (let i = 0; i <= bays; i++) isoCylinder(g, x0 + ((x1 - x0) * i) / bays, y1 + 0.5, 0.5, 0.18, 3.7, RED_POST);
  isoBlock(g, x0 - 0.1, y1 + 0.35, x1 + 0.1, y1 + 0.65, 4, 4.4, { colour: 0x6e2a1e, edge: 0.4 });
  drawRoof(g, {
    x0: x0 - 1.3,
    x1: x1 + 1.3,
    y0: y0 - 1,
    y1: y1 + 1.6,
    z: 4.5,
    riseM: 2.6,
    hipM: (y1 - y0 + 2.6) / 2,
    tile,
    sweepM: 0.6,
  });
}

/** A stone pagoda, storey over storey, each a little smaller. */
export function drawPagoda(g: Graphics, cx: number, cy: number, half: number, storeys: number, tile: number): void {
  let z = 0;
  withMaterial('stone', () =>
    isoBlock(g, cx - half - 0.6, cy - half - 0.6, cx + half + 0.6, cy + half + 0.6, 0, 0.8, { colour: PALE_STONE }),
  );
  z = 0.8;
  for (let i = 0; i < storeys; i++) {
    const s = half * (1 - i * 0.12);
    const h = 2.5 - i * 0.14;
    isoBlock(g, cx - s, cy - s, cx + s, cy + s, z, z + h, { colour: 0xc9b690, edge: 0.5 });
    for (const [at, c, light] of [
      [face.left(cy + s), cx, 1],
      [face.right(cx + s), cy, 0.7],
    ] as const) {
      faceQuad(g, at, c - s * 0.32, z + 0.2, c + s * 0.32, z + h * 0.72).fill(0x2a1b14);
      faceQuad(g, at, c - s * 0.32, z + 0.2, c + s * 0.32, z + h * 0.72).stroke({
        width: 0.07,
        color: shade(RED, light),
      });
      for (const k of [-0.85, 0.85])
        faceQuad(g, at, c + s * k - 0.08, z, c + s * k + 0.08, z + h).fill(shade(RED, light));
    }
    const e = s + 0.95;
    const last = i === storeys - 1;
    drawRoof(g, {
      x0: cx - e,
      x1: cx + e,
      y0: cy - e,
      y1: cy + e,
      z: z + h,
      riseM: last ? 2.2 : 1.3,
      hipM: e,
      tile,
      sweepM: 0.5,
      ...(last ? {} : { stop: 0.42 }),
    });
    z += h + 0.35;
  }
}

/** A stretch of the monastery's boundary wall on the north (`along` x) or the west (`along` y): stone foot, red plaster and a green tiled coping. */
export function drawGardenWall(g: Graphics, along: 'x' | 'y', a0: number, a1: number, windows = true): void {
  const h = 2.7;
  const box = (d0: number, d1: number, z0: number, z1: number, colour: number, top?: number): void =>
    along === 'x'
      ? void isoBlock(g, a0, -d1, a1, -d0, z0, z1, { colour, ...(top ? { top } : {}), edge: 0.4 })
      : void isoBlock(g, -d1, a0, -d0, a1, z0, z1, { colour, ...(top ? { top } : {}), edge: 0.4 });
  withMaterial('stone', () => box(0.04, 0.6, 0, 0.55, 0x928c7e));
  box(0.1, 0.55, 0.55, h, RED);
  const at = along === 'x' ? face.left(-0.1) : face.right(-0.1);
  faceQuad(g, at, a0, h - 0.4, a1, h).fill({ color: 0x2a0f0a, alpha: 0.4 });
  faceQuad(g, at, a0, 0.55, a1, 0.95).fill({ color: 0x3a1a10, alpha: 0.22 });
  if (windows && a1 - a0 > 3) {
    const n = Math.floor((a1 - a0) / 4.6);
    for (let i = 0; i < n; i++) moonWindow(g, at, a0 + ((a1 - a0) * (i + 0.5)) / n, 1.55, 0.52);
  }
  // The coping: a little roof along the wall, tiles running down toward the garden.
  const line = (u: number, d: number, z: number): P => (along === 'x' ? iso(u, -d, z) : iso(-d, u, z));
  g.poly(flat([line(a0, -0.35, h), line(a1, -0.35, h), line(a1, 0.35, h + 0.42), line(a0, 0.35, h + 0.42)])).fill(
    shade(GREEN_TILE, along === 'x' ? 1.05 : 0.78),
  );
  for (let u = a0; u <= a1 + 1e-6; u += 0.32) {
    const [p, q] = [line(u, -0.35, h), line(u, 0.35, h + 0.42)];
    g.moveTo(p.x, p.y)
      .lineTo(q.x, q.y)
      .stroke({ width: 0.06, color: shade(GREEN_TILE, 0.5), alpha: 0.8 });
    g.circle(p.x, p.y + 0.02, 0.07).fill(shade(GREEN_TILE, 1.25));
  }
  const [p, q] = [line(a0, 0.35, h + 0.5), line(a1, 0.35, h + 0.5)];
  g.moveTo(p.x, p.y)
    .lineTo(q.x, q.y)
    .stroke({ width: 0.2, color: shade(GREEN_TILE, 0.55), cap: 'round' });
  g.moveTo(p.x, p.y - 0.05)
    .lineTo(q.x, q.y - 0.05)
    .stroke({ width: 0.06, color: shade(GREEN_TILE, 1.6) });
}

/** A gate in the west wall with a perfectly round opening, looking out on the bamboo. */
export function drawMoonGate(g: Graphics, y0: number, y1: number): void {
  const h = 4;
  withMaterial('stone', () => isoBlock(g, -0.8, y0, -0.04, y1, 0, 0.55, { colour: 0x928c7e, edge: 0.4 }));
  isoBlock(g, -0.8, y0, -0.04, y1, 0.55, h, { colour: 0xe9dfca, edge: 0.4 });
  const at = face.right(-0.04);
  const mid = (y0 + y1) / 2;
  const ring = (r: number): number[] => {
    const pts: P[] = [];
    for (let i = 0; i <= 28; i++) {
      const a = -0.32 * Math.PI + (i / 28) * Math.PI * 1.64;
      pts.push(at(mid + Math.cos(a) * r, 1.75 + Math.sin(a) * r));
    }
    pts.push(at(mid - r * 0.53, 0), at(mid + r * 0.53, 0));
    return flat(pts);
  };
  g.poly(ring(1.72)).fill(0x8f8a7e).stroke({ width: 0.04, color: INK });
  g.poly(ring(1.5)).fill(0x35512c);
  for (let i = 0; i < 9; i++) {
    const u = mid - 1.1 + i * 0.27;
    const reach = Math.sqrt(Math.max(0, 1.4 ** 2 - (u - mid) ** 2));
    const [p, q] = [at(u, i % 2 ? 0.2 : 0.6), at(u + 0.08, 1.75 + reach)];
    g.moveTo(p.x, p.y)
      .lineTo(q.x, q.y)
      .stroke({ width: 0.07, color: i % 2 ? 0x7aa64c : 0x567f38 });
  }
  g.poly(ring(1.5)).fill({ color: 0xe8f0c8, alpha: 0.12 });
  drawRoof(g, {
    x0: -2.1,
    x1: 0.75,
    y0: y0 - 0.6,
    y1: y1 + 0.6,
    z: h,
    riseM: 1.1,
    hipM: 1.42,
    tile: GREEN_TILE,
    sweepM: 0.35,
  });
}
