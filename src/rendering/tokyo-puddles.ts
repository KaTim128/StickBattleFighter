import { Container, Graphics } from 'pixi.js';

/**
 * Tokyo Streets' rainwater pools (owner, 18/12/2026: "no longer simple flat ovals ... realistic, naturally formed rainwater pools"). Each pool is an irregular
 * outline (a few uneven bulges, one lobe stretched along the road, ragged edges), drawn in layers so it sits in the road instead of on it: a soft damp halo that
 * fades into the tarmac, a thin film at the rim, deeper darker water towards the middle, then the reflections of the street's own lights clipped to the pool's
 * real outline: vertical bands of each nearby sign, lamp and vending machine (warm, violet, pink, cyan), the dim shapes of the buildings and their lit windows in
 * the top of the water, a pale sky sheen and a curved highlight along the rim. Everything is drawn once in floor metres; only the rain's rings and splashes
 * move (`tokyo-view.ts`). Deterministic. Presentation only.
 */
export interface LightSource {
  readonly x: number;
  readonly colour: number;
  /** 0..1 how bright. */
  readonly power: number;
}

export interface Pool {
  readonly x: number;
  readonly y: number;
  /** The outline, floor metres, clockwise. */
  readonly pts: readonly { x: number; y: number }[];
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly tint: number;
  /** Rain rings are spawned in proportion to this. */
  readonly weight: number;
}

export interface PoolSpec {
  readonly roadNorthM: number;
  readonly roadSouthM: number;
  readonly widthM: number;
  readonly count: number;
}

const TINTS = [0x9a6bff, 0xff4fa8, 0x6fe6ff, 0xd04fff, 0xffa24a];

/** A smooth organic outline round (cx, cy): a few harmonics of uneven bulges, an elongated lobe and ragged edges. */
function outline(cx: number, cy: number, rx: number, ry: number, rand: () => number): { x: number; y: number }[] {
  const n = 34;
  const harmonics = [2, 3, 5, 7].map((k) => ({
    k,
    a: (0.34 / k ** 0.8) * (0.4 + rand() * 0.9),
    p: rand() * Math.PI * 2,
  }));
  const lobe = rand() * Math.PI * 2;
  const lobeSize = 0.15 + rand() * 0.28;
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    let r = 1;
    for (const h of harmonics) r += h.a * Math.sin(h.k * t + h.p);
    r += lobeSize * Math.max(0, Math.cos(t - lobe)) ** 3; // a stretched lobe where the water ran into a dip
    r += (rand() - 0.5) * 0.07; // ragged edge
    r = Math.max(0.35, r);
    pts.push({ x: cx + Math.cos(t) * rx * r, y: cy + Math.sin(t) * ry * r });
  }
  return pts;
}

const flat = (pts: readonly { x: number; y: number }[]): number[] => pts.flatMap((p) => [p.x, p.y]);

/** The same outline shrunk (or grown) about a point. */
function scaled(
  pts: readonly { x: number; y: number }[],
  cx: number,
  cy: number,
  k: number,
  dx = 0,
  dy = 0,
): { x: number; y: number }[] {
  return pts.map((p) => ({ x: cx + (p.x - cx) * k + dx, y: cy + (p.y - cy) * k + dy }));
}

/** The x-intervals of a horizontal line through a polygon, as sorted [from, to] pairs. */
function spans(pts: readonly { x: number; y: number }[], y: number): [number, number][] {
  const xs: number[] = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]!;
    const b = pts[(i + 1) % pts.length]!;
    if ((a.y <= y && b.y > y) || (b.y <= y && a.y > y)) xs.push(a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x));
  }
  xs.sort((p, q) => p - q);
  const out: [number, number][] = [];
  for (let i = 0; i + 1 < xs.length; i += 2) out.push([xs[i]!, xs[i + 1]!]);
  return out;
}

/** Is the point inside the pool's outline? */
export function insidePool(pool: Pool, x: number, y: number): boolean {
  if (x < pool.minX || x > pool.maxX || y < pool.minY || y > pool.maxY) return false;
  return spans(pool.pts, y).some(([a, b]) => x >= a && x <= b);
}

/** A random point inside the pool (a rain drop landing). */
export function poolPoint(pool: Pool, rand: () => number): { x: number; y: number } {
  for (let i = 0; i < 12; i++) {
    const x = pool.minX + rand() * (pool.maxX - pool.minX);
    const y = pool.minY + rand() * (pool.maxY - pool.minY);
    if (insidePool(pool, x, y)) return { x, y };
  }
  return { x: pool.x, y: pool.y };
}

/** Where the pools lie: spread over the road, a few big irregular ones with small satellites, none on the pavements. */
export function layoutPools(spec: PoolSpec, rand: () => number): Pool[] {
  const pools: Pool[] = [];
  const road = spec.roadSouthM - spec.roadNorthM;
  let attempts = 0;
  while (pools.length < spec.count && attempts++ < spec.count * 30) {
    const big = pools.length % 4 === 0;
    const rx = big ? 1.7 + rand() * 1.5 : 0.55 + rand() * 1.0;
    const ry = rx * (0.4 + rand() * 0.3); // wider than deep: the road runs along x
    const x = 2 + rand() * (spec.widthM - 4);
    const y = spec.roadNorthM + 1.1 + ry + rand() * (road - 2.2 - ry * 2);
    // Not on top of another pool.
    if (pools.some((p) => Math.hypot(p.x - x, (p.y - y) * 1.6) < (rx + 1.6) * 0.95)) continue;
    const pts = outline(x, y, rx, ry, rand);
    pools.push({
      x,
      y,
      pts,
      minX: Math.min(...pts.map((p) => p.x)),
      maxX: Math.max(...pts.map((p) => p.x)),
      minY: Math.min(...pts.map((p) => p.y)),
      maxY: Math.max(...pts.map((p) => p.y)),
      tint: TINTS[Math.floor(rand() * TINTS.length)]!,
      weight: rx * ry,
    });
    // A small puddle or two nearby where the water ran off (satellites).
    if (big)
      for (let s = 0; s < 2; s++) {
        const sx = x + (rand() - 0.5) * (rx * 3.4);
        const sy = y + (rand() < 0.5 ? -1 : 1) * (ry + 0.5 + rand() * 0.6);
        if (sy < spec.roadNorthM + 0.8 || sy > spec.roadSouthM - 0.8) continue;
        const srx = 0.3 + rand() * 0.35;
        const sry = srx * (0.5 + rand() * 0.3);
        const sp = outline(sx, sy, srx, sry, rand);
        pools.push({
          x: sx,
          y: sy,
          pts: sp,
          minX: Math.min(...sp.map((p) => p.x)),
          maxX: Math.max(...sp.map((p) => p.x)),
          minY: Math.min(...sp.map((p) => p.y)),
          maxY: Math.max(...sp.map((p) => p.y)),
          tint: TINTS[Math.floor(rand() * TINTS.length)]!,
          weight: srx * sry,
        });
      }
  }
  return pools;
}

/** Wide, faint patches of damp road: the wet that the pools grow out of, so no edge is a hard line. */
export function dampPatches(spec: PoolSpec, rand: () => number): Container {
  const root = new Container();
  const g = new Graphics();
  const road = spec.roadSouthM - spec.roadNorthM;
  const n = Math.round(spec.widthM / 3.2);
  for (let i = 0; i < n; i++) {
    const x = rand() * spec.widthM;
    const y = spec.roadNorthM + 0.6 + rand() * (road - 1.2);
    const pts = outline(x, y, 2.4 + rand() * 3.2, 0.9 + rand() * 1.6, rand);
    g.poly(flat(pts)).fill({ color: 0x0a0716, alpha: 0.2 });
    g.poly(flat(scaled(pts, x, y, 0.6))).fill({ color: 0x0a0716, alpha: 0.12 });
  }
  root.addChild(g);
  return root;
}

/** One pool's picture: everything static, so it is built once. The reflection layer is separate so it can shimmer. */
export function drawPool(
  pool: Pool,
  lights: readonly LightSource[],
  rand: () => number,
): { body: Graphics; reflection: Graphics } {
  const body = new Graphics();
  const refl = new Graphics();
  refl.blendMode = 'add';
  const { x: cx, y: cy, pts } = pool;

  // The damp halo fading into the road, then the thin film at the rim.
  body.poly(flat(scaled(pts, cx, cy, 1.5))).fill({ color: 0x07050f, alpha: 0.1 });
  body.poly(flat(scaled(pts, cx, cy, 1.28))).fill({ color: 0x07050f, alpha: 0.16 });
  body.poly(flat(scaled(pts, cx, cy, 1.12))).fill({ color: 0x06040d, alpha: 0.25 });
  body.poly(flat(pts)).fill({ color: 0x080614, alpha: 0.55 });
  // Depth: deeper, darker water towards the middle and a little to the far side.
  body.poly(flat(scaled(pts, cx, cy, 0.78, 0, 0.04))).fill({ color: 0x04030b, alpha: 0.4 });
  body.poly(flat(scaled(pts, cx, cy, 0.5, 0, 0.07))).fill({ color: 0x020108, alpha: 0.4 });
  // The tint of the nearest neon, a sheen over the whole water.
  body.poly(flat(scaled(pts, cx, cy, 0.9, 0, 0.05))).fill({ color: pool.tint, alpha: 0.07 });

  // Reflections: one smooth band per nearby light, cut to the pool's own outline row by row (so each stops exactly at the water's edge, with no seams).
  const step = 0.07;
  const height = pool.maxY - pool.minY;
  const near = lights
    .map((l) => ({ l, d: Math.abs(l.x - cx) }))
    .filter((e) => e.d < 16)
    .sort((a, b) => a.d - b.d)
    .slice(0, 5);
  // The sky's pale violet sheen over the whole water, a little stronger towards the far edge.
  refl.poly(flat(pts)).fill({ color: 0x5a3aa8, alpha: 0.09 });
  refl.poly(flat(scaled(pts, cx, cy - height * 0.12, 0.6))).fill({ color: 0x7a55d6, alpha: 0.06 });
  for (const e of near) {
    const phase = rand() * Math.PI * 2;
    const hw = 0.11 + e.l.power * 0.2;
    const xc0 = cx + (e.l.x - cx) * 0.4;
    // The rows of this band: where it meets the water, left edge and right edge.
    const rows: { y: number; l: number; r: number; xc: number }[] = [];
    for (let y = pool.minY + step / 2; y < pool.maxY; y += step) {
      const t = (y - pool.minY) / height;
      const xc = xc0 + Math.sin(y * 11 + phase) * 0.05 * (0.4 + t);
      const run =
        spans(pts, y).find(([a, b]) => xc >= a && xc <= b) ??
        spans(pts, y).find(([a, b]) => b > xc - hw && a < xc + hw);
      if (!run) continue;
      const l = Math.max(run[0], xc - hw);
      const r = Math.min(run[1], xc + hw);
      if (r > l) rows.push({ y, l, r, xc });
    }
    if (rows.length < 3) continue;
    const band = (from: number, to: number, shrink: number, colour: number, alpha: number): void => {
      const part = rows.filter((_, i) => i >= Math.floor(rows.length * from) && i <= Math.ceil(rows.length * to) - 1);
      if (part.length < 3) return;
      const left = part.map((q) => ({ x: q.xc + (q.l - q.xc) * shrink, y: q.y }));
      const right = part.map((q) => ({ x: q.xc + (q.r - q.xc) * shrink, y: q.y })).reverse();
      refl.poly(flat([...left, ...right])).fill({ color: colour, alpha });
    };
    // Fades along its length: a wide faint base, a stronger middle and a bright core.
    band(0, 1, 1, e.l.colour, e.l.power * 0.16);
    band(0.12, 0.9, 0.78, e.l.colour, e.l.power * 0.2);
    band(0.25, 0.75, 0.5, e.l.colour, e.l.power * 0.22);
    band(0.3, 0.7, 0.22, 0xffffff, e.l.power * 0.2);
  }
  // Lit windows mirrored in the far edge of the water.
  const wins = 2 + Math.round(pool.weight * 2.5);
  for (let i = 0; i < wins; i++) {
    const y = pool.minY + height * (0.04 + rand() * 0.22);
    const runs = spans(pts, y);
    const run = runs[Math.floor(rand() * runs.length)];
    if (!run) continue;
    const x = run[0] + (run[1] - run[0]) * (0.1 + rand() * 0.8);
    refl.rect(x, y, 0.06 + rand() * 0.1, 0.045).fill({ color: rand() < 0.5 ? 0xffc97a : 0xff6fb8, alpha: 0.5 });
  }

  // The rim: a bright wet edge that breaks up (some stretches lit, some in shadow), and a curved highlight just inside the far side.
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]!;
    const b = pts[(i + 1) % pts.length]!;
    const lit = rand();
    if (lit < 0.3) continue;
    body
      .moveTo(a.x, a.y)
      .lineTo(b.x, b.y)
      .stroke({ width: 0.025, color: pool.tint, alpha: 0.12 + lit * 0.28 });
  }
  const hi = scaled(pts, cx, cy, 0.9, 0, 0.02);
  for (let i = 0; i < hi.length; i++) {
    const a = hi[i]!;
    const b = hi[(i + 1) % hi.length]!;
    const far = a.y < cy - pool.weight * 0.0 && b.y < cy; // the far half only
    if (!far) continue;
    refl.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ width: 0.03, color: 0xe8defc, alpha: 0.22 });
  }
  return { body, reflection: refl };
}
