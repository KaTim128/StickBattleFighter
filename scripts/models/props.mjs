/**
 * Everything a fighter holds, as solid models (TD-415). Each item is modelled lying along +x in metres with the hand's end at the left, y DOWN and z
 * toward the viewer, on the same outline its flat drawing has: the game places it on exactly the line the flat one was drawn on. An item's moving
 * pieces are tied to slots (0, 1, 2 ...) that the game places one by one.
 */
import { SURFACE, tone } from './parts.mjs';
import { addv, cap, cross, cut, ell, fbm, Model, mix, norm, reseed, rnd, smooth, sub } from './solid.mjs';

const lit = (c, k) => c.map((x) => Math.min(1, x * k));
const flip = ([x, y, z = 0]) => [x, -y, z];

// ---- surfaces
const steel = SURFACE.steel(tone(0xb4bcc6));
const honed = SURFACE.steel(tone(0xeef2f6));
const darkSteel = SURFACE.plate(tone(0x3a3e49));
const blackSteel = SURFACE.plate(tone(0x1f222a));
const gold = SURFACE.steel(tone(0xc9a34a));
const red = SURFACE.cloth(tone(0xc02c20));
const tan = SURFACE.cloth(tone(0xd8b27c));
const rubber = SURFACE.leather(tone(0x18191f));
const bone = SURFACE.bone(tone(0xd8ccb2));
const stone = SURFACE.stone(tone(0x9c9890));
const inkBlack = SURFACE.ink(tone(0x14141b));
const crystal = SURFACE.crystal(tone(0x8478ff));
const crystalLit = SURFACE.crystal(tone(0xcfc8ff));
const [jadeDeep, jadeMid, jadeEdge] = [0x5a5a5a, 0x9c9c9c, 0xe6e6e6].map((c) => SURFACE.plate(tone(c)));
const jadeLight = SURFACE.glow(tone(0xffffff));
const glow = (hex) => SURFACE.glow(tone(hex));
/** Wood with its grain running along the item. */
const wood = (hex) => (p) => ({
  colour: lit(tone(hex), mix(0.62, 1.25, fbm([p[0] * 5, p[1] * 46, p[2] * 46 + 7]))),
  mat: [0.72, 0, 0, 0],
});
const oak = wood(0x8a5a32);
const dark = wood(0x5a3a26);

// ---- hard shapes
const quad = (m, group, v, a, b, c, d) => m.groups[group].push(v[a], v[b], v[c], v[a], v[c], v[d]);
/** Flat facets, lit as flat. */
function facet(m, slot, points, paint, group = 'trim') {
  const [a, b, c] = points;
  let n = norm(cross(sub(b, a), sub(c, a)));
  if (!Number.isFinite(n[0]) || Math.hypot(...n) < 0.5) n = [0, 0, 1];
  const v = points.map((p) => {
    const { colour, mat } = paint(p, n);
    return m.push(p, n, colour, mat, [slot, slot, 1]);
  });
  for (let i = 2; i < v.length; i++) m.groups[group].push(v[0], v[i - 1], v[i]);
}
/** The dark line round a flat shape: a sheet through its middle that only the outline pass draws, grown outward from its edge. */
function inkSheet(m, slot, rim) {
  const rows = rim.map(([edge, inner, out]) => [
    m.push(edge, norm([out[0], out[1], -0.5]), [0, 0, 0], [1, 0, 0, 0], [slot, slot, 1]),
    m.push(inner, [0, 0, -1], [0, 0, 0], [1, 0, 0, 0], [slot, slot, 1]),
  ]);
  for (let i = 0; i < rows.length; i++) {
    const [a, b] = [rows[i], rows[(i + 1) % rows.length]];
    quad(m, 'ink', [a[0], b[0], b[1], a[1]], 0, 1, 2, 3);
  }
}
/** Which way is out at each corner of a closed outline. */
function outward(points) {
  const n = points.length;
  let area = 0;
  for (let i = 0; i < n; i++) {
    const [a, b] = [points[i], points[(i + 1) % n]];
    area += a[0] * b[1] - b[0] * a[1];
  }
  const s = Math.sign(area) || 1;
  return points.map((p, i) => {
    const [a, b] = [points[(i + n - 1) % n], points[(i + 1) % n]];
    const e = norm([p[0] - a[0], p[1] - a[1], 0]);
    const f = norm([b[0] - p[0], b[1] - p[1], 0]);
    return norm([s * (e[1] + f[1]), -s * (e[0] + f[0]), 0]);
  });
}
/** A thick plate cut to an outline ([x, y] corners), its rim bevelled by `bevel`, `t` metres to each side; `at` shifts it toward the viewer. */
function slab(m, slot, outline, t, paint, { bevel = 0.008, rim = paint, at = 0 } = {}) {
  const pts = outline.map((p) => flip(p));
  const out = outward(pts);
  const c = pts.reduce((s, p) => addv(s, p, 1 / pts.length), [0, 0, 0]);
  const inner = pts.map((p, i) => addv(p, out[i], -bevel));
  const z = (p, d) => [p[0], p[1], at + d];
  for (const side of [1, -1])
    for (let i = 0; i < pts.length; i++) {
      const j = (i + 1) % pts.length;
      facet(m, slot, [z(c, t * side), z(inner[i], t * side), z(inner[j], t * side)], paint);
      facet(
        m,
        slot,
        [z(inner[i], t * side), z(pts[i], t * 0.55 * side), z(pts[j], t * 0.55 * side), z(inner[j], t * side)],
        rim,
      );
    }
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    facet(m, slot, [z(pts[i], t * 0.55), z(pts[i], -t * 0.55), z(pts[j], -t * 0.55), z(pts[j], t * 0.55)], rim);
  }
  inkSheet(
    m,
    slot,
    pts.map((p, i) => [z(p, 0), z(c, 0), out[i]]),
  );
}
/** Chipped stone or a ground head: an outline rising in flat faces to a ridge point `top` ([x, y, half thickness]) on both sides. */
function chipped(m, slot, outline, tops, paint, rim = 0.006) {
  const pts = outline.map((p) => flip(p));
  const out = outward(pts);
  const peaks = tops.map(([x, y, t]) => [x, -y, t]);
  const near = (p) =>
    peaks.reduce((a, b) => (Math.hypot(b[0] - p[0], b[1] - p[1]) < Math.hypot(a[0] - p[0], a[1] - p[1]) ? b : a));
  for (const side of [1, -1])
    for (let i = 0; i < pts.length; i++) {
      const j = (i + 1) % pts.length;
      const [a, b] = [pts[i], pts[j]];
      const [pa, pb] = [near(a), near(b)];
      const e = (p, d) => [p[0], p[1], d * side];
      facet(m, slot, [e(a, rim), e(b, rim), e(pb, pb[2])], paint);
      if (pa !== pb) facet(m, slot, [e(a, rim), e(pb, pb[2]), e(pa, pa[2])], paint);
      if (side > 0) facet(m, slot, [e(a, rim), e(a, -rim), e(b, -rim), e(b, rim)], paint);
    }
  if (peaks.length > 2)
    for (const side of [1, -1])
      facet(
        m,
        slot,
        peaks.map(([x, y, t]) => [x, y, t * side]),
        paint,
      );
  const c = pts.reduce((s, p) => addv(s, p, 1 / pts.length), [0, 0, 0]);
  inkSheet(
    m,
    slot,
    pts.map((p, i) => [p, c, out[i]]),
  );
}
/**
 * A blade along a run of stations [x, upper edge y, lower edge y, half thickness, place of the ridge between them 0..1]. `edges` says which sides are
 * ground sharp: their bevel is the bright one.
 */
function blade(m, slot, stations, flat, ground, edges = 'lower') {
  const S = stations.map(([x, hi, lo, t, r = 0.4]) => ({
    x,
    hi: [x, -hi, 0],
    lo: [x, -lo, 0],
    a: [x, -mix(hi, lo, r * 0.55), t],
    b: [x, -mix(hi, lo, r + (1 - r) * 0.45), t],
  }));
  const back = ([x, y, z]) => [x, y, -z];
  for (let i = 0; i < S.length - 1; i++) {
    const [p, q] = [S[i], S[i + 1]];
    const upper = edges === 'both' || edges === 'upper' ? ground : flat;
    const lower = edges === 'both' || edges === 'lower' ? ground : flat;
    for (const f of [(v) => v, back]) {
      facet(m, slot, [f(p.hi), f(q.hi), f(q.a), f(p.a)], upper);
      facet(m, slot, [f(p.a), f(q.a), f(q.b), f(p.b)], flat);
      facet(m, slot, [f(p.b), f(q.b), f(q.lo), f(p.lo)], lower);
    }
  }
  const mid = (s) => [s.x, (s.hi[1] + s.lo[1]) / 2, 0];
  const loop = [...S.map((s) => [s.hi, mid(s)]), ...[...S].reverse().map((s) => [s.lo, mid(s)])];
  const out = outward(loop.map(([e]) => e));
  inkSheet(
    m,
    slot,
    loop.map(([e, c], i) => [e, c, out[i]]),
  );
}
/** A curved blade: its outer edge on the `spine`, its cutting edge on `inner`, station by station; `thick` metres to each side at its root. */
function crescent(m, slot, spine, inner, thick, back, edge) {
  const P = spine.map(([x, y], i) => ({
    o: [x, -y, 0],
    i: [inner[i][0], -inner[i][1], 0],
    t: mix(thick, thick * 0.23, i / (spine.length - 1)),
  }));
  const mid = (s, k, z) => [mix(s.o[0], s.i[0], k), mix(s.o[1], s.i[1], k), z];
  for (let k = 0; k < P.length - 1; k++)
    for (const z of [1, -1]) {
      const [p, q] = [P[k], P[k + 1]];
      facet(m, slot, [p.o, q.o, mid(q, 0.2, q.t * z), mid(p, 0.2, p.t * z)], back);
      facet(m, slot, [mid(p, 0.2, p.t * z), mid(q, 0.2, q.t * z), mid(q, 0.62, q.t * z), mid(p, 0.62, p.t * z)], back);
      facet(m, slot, [mid(p, 0.62, p.t * z), mid(q, 0.62, q.t * z), q.i, p.i], edge);
    }
  const loop = [...P.map((s) => [s.o, mid(s, 0.5, 0)]), ...[...P].reverse().map((s) => [s.i, mid(s, 0.5, 0)])];
  const out = outward(loop.map(([e]) => e));
  inkSheet(
    m,
    slot,
    loop.map(([e, c], i) => [e, c, out[i]]),
  );
}
/** A round, bent bar through [x, y, z, radius] points. */
function tube(m, slot, path, paint, { group = 'solid', around = 10, steps = 3, squash = 1 } = {}) {
  const P = path.map(([x, y, z, r]) => [x, -y, z, r]);
  const n = (P.length - 1) * steps;
  const at = (t) => {
    const i = Math.min(P.length - 2, Math.floor(t * (P.length - 1)));
    const u = t * (P.length - 1) - i;
    const [a, b, c, d] = [P[Math.max(0, i - 1)], P[i], P[i + 1], P[Math.min(P.length - 1, i + 2)]];
    return [0, 1, 2, 3].map(
      (k) =>
        0.5 *
        (2 * b[k] +
          (c[k] - a[k]) * u +
          (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u +
          (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u ** 3),
    );
  };
  const rows = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const [x, y, z, r] = at(t);
    const d = norm(sub(at(Math.min(1, t + 0.01)).slice(0, 3), at(Math.max(0, t - 0.01)).slice(0, 3)));
    const u = norm(cross([0, 0, 1], d));
    const w = cross(d, u);
    const ring = (rad, tip) =>
      Array.from({ length: around + 1 }, (_, j) => {
        const a = (j / around) * Math.PI * 2;
        const o = addv([u[0] * Math.cos(a), u[1] * Math.cos(a), u[2] * Math.cos(a)], w, Math.sin(a) * squash);
        const p = addv([x, y, z], o, Math.max(0, rad));
        const nn = tip ? norm(addv(o, d, tip * 3)) : norm(o);
        const { colour, mat } = paint(p, nn);
        return m.push(p, nn, colour, mat, [slot, slot, 1]);
      });
    if (i === 0) rows.push(ring(0, -1));
    rows.push(ring(r));
    if (i === n) rows.push(ring(0, 1));
  }
  for (let i = 0; i < rows.length - 1; i++)
    for (let j = 0; j < around; j++) {
      const v = [rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]];
      quad(m, group, v, 0, 1, 2, 3);
    }
}
/** Something turned on a lathe about +x: [x, radius] pairs. */
const turned = (m, slot, profile, paint, opts = {}) =>
  m.lathe(slot, [0, 0, 0], [1, 0, 0], profile, paint, { around: 14, ...opts });
/** A band of round cord or metal: `R` to its middle, `r` thick. */
function ring(m, slot, at, dir, R, r, paint, { around = 12 } = {}) {
  const profile = Array.from({ length: 6 }, (_, i) => [
    -Math.sin((i / 5) * Math.PI * 2) * r,
    R + Math.cos((i / 5) * Math.PI * 2) * r,
  ]);
  m.lathe(slot, at, dir, profile, paint, { group: 'trim', around: Math.min(around, 14) });
}
/** Cord or hide wound round a haft of radius `r`, leaning a little. */
function binding(m, slot, xs, r, paints, w = 0.013) {
  xs.forEach((x, i) => {
    const R = typeof r === 'function' ? r(x) : r;
    ring(m, slot, [x, 0, 0], [1, 0.28, 0], R + w * 0.25, w, paints[i % paints.length], { around: 12 });
  });
}
const ball = (m, slot, [x, y, z = 0], r, paint, opts = {}) =>
  m.ball(slot, [x, -y, z], r, paint, { rows: 7, around: 12, ...opts });
/** A feather or strip of cloth: a thin leaf from one point to another. */
const leaf = (m, slot, outline, paint, at = 0) => slab(m, slot, outline, 0.005, paint, { bevel: 0.004, at });

// ---- the items
const STONE_LEAF = [
  [0.56, -0.05],
  [0.7, -0.062],
  [0.8, -0.034],
  [0.9, 0],
  [0.8, 0.034],
  [0.7, 0.062],
  [0.56, 0.05],
];
const bristle = (p) => ({
  colour: lit([0.05, 0.05, 0.065], mix(0.6, 2.6, smooth(0.45, 0.75, fbm([p[0] * 3, p[1] * 60, p[2] * 60])))),
  mat: [0.3, 0, 0, 0],
});

/** A human skull, `size` metres from crown to chin, looking along +z: deep lit sockets, cheekbones, a nose hole and two rows of teeth. */
function deathsHead(m, slot, size, bone) {
  const paint = (p) => {
    const q = p.map((x) => x / size);
    const b = SURFACE.bone(tone(bone))(q);
    return { ...b, colour: lit(b.colour, mix(0.5, 1.1, smooth(-0.28, 0.12, q[2])) * mix(0.78, 1.08, fbm(q, 9))) };
  };
  const by = (v) => v.map((x) => x * size);
  const e = (p, r, k = 0.06) => ell(slot, by(p), by(r), k * size);
  const c = (a, b, r0, r1, k) => cap(slot, by(a), by(b), r0 * size, r1 * size, k * size);
  const hole = (p, r, k) => cut(by(p), by(r), k * size);
  m.body(
    [
      e([0, 0.16, -0.05], [0.36, 0.34, 0.33], 0.1),
      e([0, -0.08, 0.1], [0.24, 0.22, 0.2], 0.1),
      c([-0.23, 0.1, 0.2], [0.23, 0.1, 0.2], 0.075, 0.075, 0.07),
      e([-0.23, -0.1, 0.13], [0.1, 0.075, 0.12]),
      e([0.23, -0.1, 0.13], [0.1, 0.075, 0.12]),
      c([-0.23, -0.16, 0], [-0.12, -0.42, 0.14], 0.05, 0.055, 0.05),
      c([0.23, -0.16, 0], [0.12, -0.42, 0.14], 0.05, 0.055, 0.05),
      c([-0.1, -0.43, 0.17], [0.1, -0.43, 0.17], 0.065, 0.065, 0.05),
      hole([-0.135, 0.02, 0.3], [0.105, 0.095, 0.16], 0.03),
      hole([0.135, 0.02, 0.3], [0.105, 0.095, 0.16], 0.03),
      hole([0, -0.13, 0.32], [0.04, 0.065, 0.1], 0.02),
    ],
    0.028 * size,
    paint,
  );
  for (const y of [-0.27, -0.345])
    for (let i = -3; i <= 3; i++)
      ball(m, slot, by([i * 0.046, -y, 0.24 - Math.abs(i) * 0.018]), 0.026 * size, SURFACE.bone(tone(0xf0e8fa)), {
        rows: 4,
        around: 7,
      });
  for (const x of [-0.135, 0.135])
    ball(m, slot, by([x, -0.02, 0.17]), 0.05 * size, glow(0xb45cff), { rows: 5, around: 9, group: 'trim' });
}

const ITEMS = {
  tomahawk(m) {
    tube(
      m,
      0,
      [
        [-0.31, 0.004, 0, 0.03],
        [-0.27, 0.004, 0, 0.026],
        [-0.05, -0.004, 0, 0.026],
        [0.12, 0, 0, 0.03],
        [0.2, 0, 0, 0.032],
      ],
      oak,
      { squash: 0.8 },
    );
    binding(m, 0, [-0.255, -0.225, -0.195, -0.165, -0.135], 0.026, [red, red, tan, red, red], 0.0115);
    // The bearded blade: thick where it is lashed on, ground to a bright edge.
    chipped(
      m,
      0,
      [
        [0.14, -0.045],
        [0.3, -0.2],
        [0.362, -0.12],
        [0.366, 0],
        [0.34, 0.1],
        [0.3, 0.17],
        [0.14, 0.045],
      ],
      [
        [0.17, 0, 0.034],
        [0.318, -0.09, 0.013],
        [0.312, 0.075, 0.013],
      ],
      (p) => (p[0] > 0.33 || Math.abs(p[1]) > 0.14 ? honed(p) : steel(p)),
      0.0015,
    );
    chipped(
      m,
      0,
      [
        [0.11, -0.036],
        [0.03, -0.072],
        [-0.004, -0.01],
        [0.04, 0.054],
        [0.11, 0.036],
      ],
      [[0.055, -0.008, 0.052]],
      stone,
      0.02,
    );
    binding(m, 0, [0.1, 0.122, 0.144], 0.036, [red, tan, red], 0.012);
    leaf(
      m,
      0,
      [
        [-0.3, 0.01],
        [-0.36, 0.05],
        [-0.41, 0.13],
        [-0.35, 0.1],
        [-0.29, 0.03],
      ],
      red,
      0.02,
    );
  },
  spear(m) {
    tube(
      m,
      0,
      [
        [-0.79, 0, 0, 0.018],
        [-0.3, 0.004, 0, 0.021],
        [0.2, -0.003, 0, 0.022],
        [0.62, 0, 0, 0.021],
      ],
      oak,
      { steps: 4 },
    );
    binding(m, 0, [-0.1, -0.075, -0.05, -0.025, 0, 0.025, 0.05], 0.022, [red, red, tan, red, tan, red, red], 0.0095);
    for (const [side, paint] of [
      [-1, red],
      [1, SURFACE.cloth(tone(0xf1e6d0))],
    ])
      leaf(
        m,
        0,
        [
          [-0.76, 0],
          [-0.69, side * 0.066],
          [-0.55, side * 0.056],
          [-0.49, side * 0.03],
          [-0.56, 0],
        ],
        paint,
      );
    chipped(
      m,
      0,
      STONE_LEAF,
      [
        [0.6, 0, 0.028],
        [0.72, 0, 0.026],
        [0.8, 0, 0.016],
      ],
      stone,
      0.002,
    );
    binding(m, 0, [0.52, 0.542, 0.564, 0.586], 0.024, [red, tan, red, red], 0.011);
  },
  club(m) {
    tube(
      m,
      0,
      [
        [-0.17, 0, 0, 0.034],
        [-0.1, 0, 0, 0.03],
        [0.14, 0, 0, 0.034],
        [0.24, 0.006, 0, 0.056],
        [0.32, 0, 0, 0.05],
        [0.5, 0, 0, 0.058],
      ],
      oak,
    );
    ball(m, 0, [-0.165, 0], 0.043, dark);
    binding(m, 0, [-0.11, -0.075, -0.04, -0.005, 0.03, 0.065], 0.03, [red, tan], 0.013);
    // A great knapped stone: flat faces meeting in hard ridges, round enough to be heavy from every side.
    reseed(11);
    const N = 8;
    const rows = [
      [0.4, 0.075],
      [0.5, 0.155],
      [0.68, 0.195],
      [0.86, 0.155],
      [0.97, 0.05],
    ].map(([x, r], i) =>
      Array.from({ length: N }, (_, j) => {
        const a = ((j + (i % 2) * 0.5) / N) * Math.PI * 2;
        const k = r * mix(0.88, 1.1, rnd());
        return [x + (rnd() - 0.5) * 0.035, Math.sin(a) * k, Math.cos(a) * k * 0.86];
      }),
    );
    const chip = (p, n) => {
      const s = stone(p);
      return { ...s, colour: lit(s.colour, mix(0.82, 1.16, fbm(n, 3))) };
    };
    for (let i = 0; i < rows.length - 1; i++)
      for (let j = 0; j < N; j++) {
        const [a, b] = [rows[i], rows[i + 1]];
        const k = (j + 1) % N;
        const o = i % 2;
        facet(m, 0, [a[j], a[k], b[o ? k : j]], chip, 'solid');
        facet(m, 0, [b[j], b[k], a[o ? j : k]].reverse(), chip, 'solid');
      }
    for (const [row, x, back] of [
      [rows[0], 0.39, true],
      [rows.at(-1), 0.985, false],
    ])
      for (let j = 0; j < N; j++) {
        const f = [row[j], row[(j + 1) % N], [x, 0, 0]];
        facet(m, 0, back ? f.reverse() : f, chip, 'solid');
      }
    for (const lean of [0.55, -0.55])
      for (const x of [0.4, 0.44])
        ring(m, 0, [x, 0, 0], [1, lean, 0], 0.088, 0.0125, lean > 0 ? red : tan, { around: 14 });
    for (const [x, y, paint] of [
      [0.29, 0.19, red],
      [0.36, 0.22, SURFACE.cloth(tone(0xf1e6d0))],
    ])
      tube(
        m,
        0,
        [
          [0.41, 0.08, 0.02, 0.009],
          [(x + 0.41) / 2, y * 0.72, 0.03, 0.011],
          [x, y, 0.02, 0.004],
        ],
        paint,
        { around: 6, steps: 2 },
      );
  },
  boomerang(m) {
    for (const s of [-1, 1]) {
      const arm = [
        [0.065, 0],
        [-0.02, s * 0.085],
        [-0.16, s * 0.205],
        [-0.3, s * 0.272],
        [-0.335, s * 0.24],
        [-0.2, s * 0.125],
        [-0.055, s * 0.022],
      ];
      chipped(
        m,
        0,
        s > 0 ? arm : [...arm].reverse(),
        [
          [-0.01, s * 0.03, 0.03],
          [-0.15, s * 0.155, 0.026],
          [-0.26, s * 0.225, 0.018],
        ],
        (p) => {
          // The honed bone edge runs along the leading side.
          const along = (-p[0] + 0.065) * 0.78 - Math.abs(p[1]);
          return along < -0.006 ? bone(p) : oak(p);
        },
        0.003,
      );
    }
    binding(m, 0, [-0.03, -0.008, 0.014], 0.036, [red, tan, red], 0.012);
  },
  horn(m) {
    const at = (k) => [
      (1 - k) ** 2 * -0.17 + 2 * k * (1 - k) * 0.18 + k * k * 0.52,
      (1 - k) ** 2 * -0.08 + 2 * k * (1 - k) * 0.17 + k * k * -0.24,
    ];
    const R = (k) => 0.021 + 0.085 * k * k;
    const horn = (p) => {
      const b = bone(p);
      return { ...b, colour: lit(b.colour, mix(0.62, 1.1, smooth(0.35, 0.7, fbm([p[0] * 9, p[1] * 9, p[2] * 40])))) };
    };
    tube(
      m,
      0,
      Array.from({ length: 9 }, (_, i) => [...at(i / 8), 0, R(i / 8)]),
      horn,
      { around: 14, steps: 2 },
    );
    const band = (k, w, paint) => {
      const [a, b] = [at(k - 0.03), at(k + 0.03)];
      ring(m, 0, flip(at(k)), flip([b[0] - a[0], b[1] - a[1]]), R(k) + 0.003, w, paint, { around: 16 });
    };
    band(0.3, 0.012, tan);
    band(0.52, 0.012, red);
    band(0.57, 0.012, red);
    band(0.86, 0.013, tan);
    band(0.97, 0.012, gold);
    // The dark mouth of the bell.
    const [e, f] = [at(0.9), at(1)];
    m.lathe(
      0,
      flip([...f]),
      flip([f[0] - e[0], f[1] - e[1]]),
      [
        [0.004, 0],
        [0.004, 0.09],
      ],
      rubber,
      { group: 'trim', around: 16 },
    );
  },
  syringe(m) {
    turned(
      m,
      0,
      [
        [0.24, 0.007],
        [0.44, 0.006],
        [0.5, 0.0005],
      ],
      honed,
      { around: 8 },
    );
    // A clear barrel cannot be seen through here: the liquid is its colour, the empty end and the edges are glass.
    const barrel = (p) => {
      const mark = Math.abs(((p[0] + 0.12) / 0.07) % 1) < 0.13 && p[0] > -0.13 && p[0] < 0.18 && p[1] < -0.01;
      const full = p[0] > -0.13;
      return {
        colour: mark ? tone(0x1f3a36) : full ? tone(0x58e0a0) : tone(0xd6eef0),
        mat: [0.15, 0, mark ? 0 : full ? 0.12 : 0, 0],
      };
    };
    const rows = [
      [-0.2, 0.0],
      [-0.2, 0.05],
    ];
    for (let x = -0.19; x < 0.2; x += 0.013) rows.push([x, 0.052]);
    turned(m, 0, [...rows, [0.205, 0.05], [0.24, 0.02], [0.245, 0]], barrel, { around: 16 });
    turned(
      m,
      0,
      [
        [0.195, 0.056],
        [0.215, 0.05],
        [0.24, 0.026],
        [0.25, 0.012],
      ],
      steel,
    );
    slab(
      m,
      0,
      [
        [-0.225, -0.115],
        [-0.198, -0.115],
        [-0.198, 0.115],
        [-0.225, 0.115],
      ],
      0.03,
      steel,
    );
    turned(
      m,
      0,
      [
        [-0.4, 0.013],
        [-0.2, 0.013],
      ],
      SURFACE.plate(tone(0xdfe5ea)),
      { around: 8 },
    );
    turned(
      m,
      0,
      [
        [-0.425, 0],
        [-0.425, 0.06],
        [-0.405, 0.062],
        [-0.4, 0],
      ],
      SURFACE.plate(tone(0xe9eef2)),
    );
    turned(
      m,
      0,
      [
        [-0.155, 0.0535],
        [-0.13, 0.0535],
      ],
      rubber,
    );
  },
  'sickle-handle'(m) {
    turned(
      m,
      0,
      [
        [-0.1, 0],
        [-0.1, 0.024],
        [-0.085, 0.029],
        [-0.05, 0.022],
        [0.12, 0.021],
        [0.18, 0.026],
        [0.2, 0.026],
        [0.205, 0],
      ],
      dark,
    );
    binding(m, 0, [-0.03, 0.0, 0.03, 0.06, 0.09], 0.021, [SURFACE.leather(tone(0x7a5a38))], 0.008);
    turned(
      m,
      0,
      [
        [0.165, 0.029],
        [0.175, 0.032],
        [0.2, 0.031],
        [0.205, 0.024],
      ],
      steel,
    );
  },
  /** The crescent on the end of the handle (and of the chain): its handle runs from 0 to 0.21. Slot 1 is that short handle. */
  kama(m) {
    const spine = [
      [0.2, -0.028, 0.028],
      [0.262, -0.047, 0.03],
      [0.33, -0.05, 0.034],
      [0.395, -0.03, 0.046],
      [0.445, 0.014, 0.075],
      [0.478, 0.075, 0.118],
      [0.492, 0.14, 0.168],
      [0.494, 0.21, 0.2105],
    ];
    // Stations run along the curve: outer edge on the spine, inner edge on the cut.
    const inner = [
      [0.2, 0.028],
      [0.25, 0.036],
      [0.305, 0.044],
      [0.352, 0.064],
      [0.39, 0.094],
      [0.427, 0.132],
      [0.463, 0.172],
      [0.4945, 0.212],
    ];
    crescent(m, 0, spine, inner, 0.013, SURFACE.plate(tone(0x565c6a)), honed);
    turned(
      m,
      0,
      [
        [0.185, 0.026],
        [0.205, 0.032],
        [0.225, 0.026],
      ],
      steel,
    );
    turned(
      m,
      1,
      [
        [0.02, 0],
        [0.02, 0.02],
        [0.04, 0.023],
        [0.19, 0.023],
        [0.2, 0],
      ],
      dark,
    );
    binding(m, 1, [0.07, 0.1, 0.13, 0.16], 0.022, [SURFACE.leather(tone(0x4a3a2c))], 0.006);
    ring(m, 1, [0, 0, 0], [0, 0, 1], 0.016, 0.006, steel, { around: 12 });
  },
  /** Slot 0: the shaft from its foot (0) to the hand's end (1). Slot 1: the great knot on top. */
  cane(m) {
    const gnarl = (p) => ({
      colour: lit(tone(0x6b5a45), mix(0.45, 1.35, smooth(0.3, 0.7, fbm([p[0] * 4, p[1] * 40, p[2] * 40])))),
      mat: [0.85, 0, 0, 0],
    });
    tube(
      m,
      0,
      [
        [0, 0, 0, 0.018],
        [0.14, 0.008, 0.004, 0.021],
        [0.32, -0.01, -0.006, 0.026],
        [0.4, -0.006, 0, 0.034],
        [0.5, 0.009, 0.006, 0.026],
        [0.68, -0.007, 0, 0.029],
        [0.76, 0.003, 0, 0.037],
        [0.88, 0.006, 0, 0.032],
        [1, 0, 0, 0.036],
      ],
      gnarl,
    );
    m.body(
      [
        cap(1, [-0.1, 0, 0], [0, 0.006, 0], 0.035, 0.05, 0.04),
        ell(1, [0.0, 0.03, 0.02], [0.058, 0.044, 0.046], 0.03),
        ell(1, [0.035, -0.025, -0.012], [0.05, 0.05, 0.046], 0.03),
        ell(1, [-0.035, -0.04, 0.026], [0.034, 0.026, 0.026], 0.02),
        cut([0.02, 0.012, 0.062], [0.022, 0.014, 0.022], 0.012),
      ],
      0.0115,
      gnarl,
    );
  },
  /** Necro's cursed staff. Slot 0: the shaft and claws, from its foot along +x. */
  staff(m) {
    const L = 1.95;
    const old = (p) => ({
      colour: lit(tone(0x3f2b22), mix(0.35, 1.5, smooth(0.28, 0.72, fbm([p[0] * 9, p[1] * 38, p[2] * 38])))),
      mat: [0.7, 0, 0, 0],
    });
    const S = [
      [0, 0, 0.02],
      [0.1, 0.006, 0.028],
      [0.2, 0.012, 0.04],
      [0.29, 0.002, 0.029],
      [0.42, -0.014, 0.044],
      [0.5, -0.006, 0.031],
      [0.63, 0.012, 0.042],
      [0.72, 0.002, 0.033],
      [0.82, -0.01, 0.048],
      [0.91, -0.004, 0.036],
      [1, 0, 0.046],
    ];
    tube(
      m,
      0,
      S.map(([k, y, r], i) => [k * L, y, (i % 2 ? 1 : -1) * 0.006, r]),
      old,
      { around: 12, steps: 3 },
    );
    // A vine of bone twisting up the shaft.
    tube(
      m,
      0,
      Array.from({ length: 23 }, (_, i) => {
        const k = 0.05 + (i / 22) * 0.88;
        const a = i * 0.98;
        return [k * L, Math.cos(a) * 0.034, Math.sin(a) * 0.034, 0.009];
      }),
      SURFACE.bone(tone(0xc9a878)),
      { around: 5, steps: 1, group: 'trim' },
    );
    for (let i = 0; i < 4; i++)
      ring(m, 0, [(0.54 + i * 0.055) * L, 0, 0], [1, i % 2 ? 0.3 : -0.3, 0], 0.041, 0.009, glow(0xa445ff), {
        around: 14,
      });
    binding(
      m,
      0,
      [0.462, 0.476, 0.49, 0.504, 0.518, 0.532].map((k) => k * L),
      0.034,
      [SURFACE.cloth(tone(0x7a24d8))],
      0.016,
    );
    for (const [y, z] of [
      [-1, 0.1],
      [1, 0.1],
      [-0.75, -0.65],
      [0.75, -0.65],
      [0, -1],
    ])
      tube(
        m,
        0,
        [
          [L - 0.06, y * 0.03, z * 0.03, 0.022],
          [L + 0.03, y * 0.1, z * 0.1, 0.022],
          [L + 0.11, y * 0.15, z * 0.14, 0.014],
          [L + 0.19, y * 0.15, z * 0.13, 0.002],
        ],
        old,
        { around: 7, steps: 3 },
      );
  },
  knife(m) {
    tube(
      m,
      0,
      [
        [-0.115, 0.012, 0, 0.026],
        [-0.09, 0.004, 0, 0.021],
        [-0.04, 0, 0, 0.024],
        [0.02, 0, 0, 0.02],
      ],
      SURFACE.leather(tone(0x24242c)),
      { squash: 0.75 },
    );
    slab(
      m,
      0,
      [
        [0.024, -0.042],
        [0.046, -0.038],
        [0.046, 0.044],
        [0.024, 0.048],
      ],
      0.016,
      steel,
    );
    const stained = (paint) => (p) => {
      const s = paint(p);
      const k = smooth(0.17, 0.24, p[0] + (fbm(p, 40) - 0.5) * 0.09);
      return { colour: s.colour.map((c, i) => mix(c, tone(0x9a101a)[i], k * 0.9)), mat: s.mat };
    };
    blade(
      m,
      0,
      [
        [0.044, -0.02, 0.027, 0.009],
        [0.12, -0.019, 0.03, 0.009],
        [0.2, -0.016, 0.027, 0.008],
        [0.26, -0.007, 0.018, 0.005],
        [0.302, 0.003, 0.0045, 0.0005],
      ],
      stained(steel),
      stained(honed),
    );
  },
  /** Slot 0: the hilt, from the pommel (0) to the guard (1). Slot 1: the blade, x from the lead hand. Slot 2: the round guard. */
  katana(m) {
    const grip = (p) => {
      // Red cord crossed over dark ray skin.
      const a = Math.atan2(p[2], p[1]) / Math.PI;
      const x = p[0] * 9;
      const on = Math.min(Math.abs(((x + a + 40) % 1) - 0.5), Math.abs(((x - a + 40) % 1) - 0.5)) < 0.26;
      return SURFACE.cloth(tone(on ? 0xb8202e : 0x3a0c14))(p);
    };
    const rows = Array.from({ length: 25 }, (_, i) => [
      mix(0.03, 0.96, i / 24),
      mix(0.0235, 0.0215, Math.sin((i / 24) * Math.PI)),
    ]);
    turned(m, 0, [[0, 0], [0, 0.021], [0.03, 0.026], ...rows], grip, { squash: 0.8, around: 16 });
    turned(
      m,
      0,
      [
        [-0.01, 0],
        [-0.01, 0.02],
        [0.02, 0.0275],
        [0.05, 0.026],
      ],
      gold,
      { squash: 0.8 },
    );
    turned(
      m,
      0,
      [
        [0.93, 0.0245],
        [0.985, 0.025],
      ],
      gold,
      { squash: 0.8 },
    );
    const L = 0.95;
    const bow = L * 0.035;
    blade(
      m,
      1,
      [
        [0.055, -0.016, 0.022, 0.0075, 0.35],
        [0.2, -0.013 + bow * 0.28, 0.0215 + bow * 0.4, 0.0075, 0.35],
        [0.36, -0.011 + bow * 0.52, 0.021 + bow * 0.75, 0.0072, 0.35],
        [0.52, -0.009 + bow * 0.72, 0.02 + bow, 0.007, 0.35],
        [0.7, -0.005 + bow * 0.95, 0.017 + bow * 1.22, 0.0062, 0.35],
        [0.86, 0.002 + bow * 1.15, 0.012 + bow * 1.38, 0.005, 0.35],
        [L, bow * 1.4, bow * 1.42, 0.0004, 0.35],
      ],
      SURFACE.steel(tone(0x8d96a3)),
      honed,
    );
    turned(
      m,
      1,
      [
        [0.05, 0.02],
        [0.075, 0.019],
      ],
      gold,
      { squash: 0.55 },
    );
    turned(
      m,
      2,
      [
        [-0.007, 0],
        [-0.007, 0.044],
        [0, 0.048],
        [0.007, 0.044],
        [0.007, 0],
      ],
      SURFACE.plate(tone(0x2a1a1c)),
      { around: 20 },
    );
    ring(m, 2, [0, 0, 0], [1, 0, 0], 0.046, 0.0065, gold, { around: 20 });
  },
  /** The scabbard, from its mouth (0) down to its tip. */
  saya(m) {
    const L = 0.95;
    const bow = (x) => -L * 0.035 * 4 * (x / L) * (1 - x / L);
    const run = (a, b, r, paint, n = 6, group = 'solid') =>
      tube(
        m,
        0,
        Array.from({ length: n + 1 }, (_, i) => [mix(a, b, i / n), bow(mix(a, b, i / n)), 0, r]),
        paint,
        { squash: 0.7, group, steps: 2, around: 12 },
      );
    run(0, L, 0.0255, SURFACE.plate(tone(0x1b1922)));
    run(0, 0.05, 0.029, SURFACE.steel(tone(0xc9ced8)), 2);
    run(L - 0.055, L + 0.004, 0.028, SURFACE.steel(tone(0xaeb3be)), 2);
    const cord = SURFACE.cloth(tone(0x6a6478));
    for (let i = 0; i < 4; i++)
      ring(m, 0, flip([0.155 + i * 0.019, bow(0.16 + i * 0.019)]), [1, 0.25, 0], 0.026, 0.0085, cord, { around: 12 });
    ball(m, 0, [0.15, bow(0.15) - 0.012, 0.024], 0.016, SURFACE.plate(tone(0x3b3844)));
    tube(
      m,
      0,
      [
        [0.16, -0.02, 0.026, 0.0075],
        [0.12, 0.07, 0.034, 0.0075],
        [0.2, 0.12, 0.034, 0.0075],
        [0.27, 0.05, 0.03, 0.0075],
        [0.24, -0.005, 0.024, 0.0075],
      ],
      cord,
      { around: 6 },
    );
  },
  /** Kurojin's great brush. Slot 0: the handle, butt (0) to socket (1). Slot 1: the collar and bristles. */
  brush(m) {
    lacquer(m);
    turned(
      m,
      1,
      [
        [-0.02, 0.022],
        [0, 0.031],
        [0.02, 0.028],
        [0.08, 0.034],
        [0.1, 0.031],
        [0.12, 0.037],
        [0.125, 0.03],
      ],
      gold,
      { around: 16 },
    );
    turned(
      m,
      1,
      [
        [0.11, 0.032],
        [0.16, 0.05],
        [0.22, 0.071],
        [0.28, 0.078],
        [0.34, 0.072],
        [0.42, 0.052],
        [0.5, 0.028],
        [0.57, 0.011],
        [0.62, 0],
      ],
      bristle,
      { around: 18 },
    );
    // Strands that part from the head.
    reseed(5);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const end = 0.5 + rnd() * 0.14;
      tube(
        m,
        1,
        [
          [0.24, c * 0.07, s * 0.07, 0.008],
          [0.38, c * 0.06, s * 0.06, 0.007],
          [end, c * 0.02, s * 0.02, 0.001],
        ],
        bristle,
        { around: 5, steps: 2 },
      );
    }
  },
  /** The brush grown into a spear. Slot 0: the handle. Slot 1: the collar, tassel and blade of set ink. */
  'ink-spear'(m) {
    lacquer(m);
    turned(
      m,
      1,
      [
        [-0.03, 0.024],
        [0, 0.032],
        [0.03, 0.026],
        [0.05, 0.03],
      ],
      gold,
      { around: 14 },
    );
    blade(
      m,
      1,
      [
        [0.03, -0.028, 0.028, 0.016, 0.5],
        [0.14, -0.082, 0.082, 0.02, 0.5],
        [0.26, -0.076, 0.076, 0.018, 0.5],
        [0.44, -0.046, 0.046, 0.013, 0.5],
        [0.65, -0.001, 0.001, 0.001, 0.5],
      ],
      inkBlack,
      SURFACE.ink(tone(0xcfcabd)),
      'both',
    );
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      tube(
        m,
        1,
        [
          [-0.01, Math.cos(a) * 0.02, Math.sin(a) * 0.02, 0.009],
          [-0.1, Math.cos(a) * 0.05 + 0.02, Math.sin(a) * 0.05, 0.009],
          [-0.21, Math.cos(a) * 0.045 + 0.05, Math.sin(a) * 0.04, 0.002],
        ],
        red,
        { around: 5, steps: 2 },
      );
    }
  },
  wand(m) {
    const black = SURFACE.plate(tone(0x23232c));
    const white = SURFACE.bone(tone(0xf4efe6));
    turned(
      m,
      0,
      [
        [-0.012, 0.0185],
        [0.46, 0.0155],
      ],
      black,
      { around: 12 },
    );
    turned(
      m,
      0,
      [
        [-0.085, 0],
        [-0.085, 0.017],
        [-0.07, 0.022],
        [-0.02, 0.02],
        [-0.01, 0.0185],
      ],
      white,
      { around: 12 },
    );
    turned(
      m,
      0,
      [
        [0.455, 0.017],
        [0.535, 0.0165],
        [0.55, 0.011],
        [0.553, 0],
      ],
      white,
      { around: 12 },
    );
    for (const x of [-0.012, 0.455]) ring(m, 0, [x, 0, 0], [1, 0, 0], 0.018, 0.0045, gold, { around: 12 });
  },
  /** The skeletons' sword: violet obsidian with a pale edge on a bone hilt, gripped at the origin. */
  'grave-blade'(m) {
    turned(
      m,
      0,
      [
        [-0.12, 0],
        [-0.12, 0.018],
        [-0.1, 0.026],
        [-0.08, 0.018],
        [-0.02, 0.0165],
        [0.05, 0.018],
      ],
      bone,
    );
    binding(m, 0, [-0.055, -0.03, -0.005, 0.02], 0.017, [SURFACE.leather(tone(0x3a2b22))], 0.009);
    slab(
      m,
      0,
      [
        [0.045, -0.085],
        [0.072, -0.07],
        [0.076, 0],
        [0.072, 0.07],
        [0.045, 0.085],
        [0.05, 0],
      ],
      0.018,
      bone,
    );
    blade(
      m,
      0,
      [
        [0.07, -0.034, 0.034, 0.013, 0.5],
        [0.3, -0.036, 0.034, 0.012, 0.5],
        [0.48, -0.03, 0.028, 0.01, 0.5],
        [0.62, -0.001, 0.001, 0.0005, 0.5],
      ],
      SURFACE.crystal(tone(0x4a3a78)),
      SURFACE.crystal(tone(0xcdbcff)),
      'upper',
    );
  },
  /** The brute's round shield, seen face on: iron over bone, with a rim and a boss. */
  'bone-shield'(m) {
    const iron = SURFACE.plate(tone(0x54467a));
    const rim = SURFACE.steel(tone(0x8f86a8));
    m.lathe(
      0,
      [0, 0, 0],
      [0, 0, 1],
      [
        [-0.03, 0.001],
        [-0.03, 0.19],
        [0.0, 0.2],
        [0.012, 0.19],
        [0.034, 0.11],
        [0.042, 0.001],
      ],
      iron,
      { around: 40 },
    );
    m.ring(0, [0, 0, 0.002], [0, 0, 1], 0.192, 0.012, rim, { around: 40 });
    m.ring(0, [0, 0, 0.032], [0, 0, 1], 0.12, 0.006, rim, { around: 36 });
    m.ball(0, [0, 0, 0.032], 0.05, bone, { rows: 10, around: 24 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      m.ball(0, [Math.cos(a) * 0.157, Math.sin(a) * 0.157, 0.02], 0.013, bone, { rows: 6, around: 12 });
    }
  },
  'ink-sword'(m) {
    turned(
      m,
      0,
      [
        [-0.115, 0],
        [-0.115, 0.022],
        [-0.09, 0.026],
        [-0.07, 0.018],
        [0.045, 0.018],
      ],
      dark,
    );
    binding(m, 0, [-0.05, -0.02, 0.01], 0.018, [inkBlack], 0.007);
    slab(
      m,
      0,
      [
        [0.038, -0.075],
        [0.062, -0.07],
        [0.062, 0.07],
        [0.038, 0.075],
      ],
      0.018,
      inkBlack,
    );
    blade(
      m,
      0,
      [
        [0.062, -0.027, 0.025, 0.011, 0.5],
        [0.3, -0.032, 0.026, 0.0105, 0.5],
        [0.5, -0.032, 0.026, 0.009, 0.5],
        [0.7, -0.02, 0.018, 0.006, 0.5],
        [0.85, -0.001, 0.001, 0.0005, 0.5],
      ],
      inkBlack,
      SURFACE.ink(tone(0xcfcabd)),
      'upper',
    );
  },
  /** The bow, upright with its grip at the hand; the string is drawn by the game. x is how far it bellies out. */
  'ink-bow'(m) {
    const at = (k) => {
      const u = k * 2 - 1;
      return [-0.02 + 0.18 * (1 - u * u), u * 0.5];
    };
    tube(
      m,
      0,
      Array.from({ length: 11 }, (_, i) => [...at(i / 10), 0, mix(0.011, 0.02, Math.sin((i / 10) * Math.PI))]),
      dark,
      { around: 9, steps: 2 },
    );
    for (const k of [0.42, 0.46, 0.5, 0.54, 0.58])
      ring(m, 0, flip(at(k)), [0, 1, 0], 0.02, 0.009, inkBlack, { around: 10 });
    for (const k of [0.02, 0.98]) ring(m, 0, flip(at(k)), [0.6, 1, 0], 0.012, 0.006, gold, { around: 8 });
  },
  pistol(m) {
    const walnut = wood(0x7c4a24);
    slab(
      m,
      0,
      [
        [-0.07, 0.0],
        [0.05, 0.0],
        [0.03, 0.1],
        [0.02, 0.2],
        [-0.1, 0.19],
        [-0.095, 0.1],
      ],
      0.04,
      walnut,
      { bevel: 0.014 },
    );
    for (const z of [1, -1]) ball(m, 0, [-0.036, 0.11, 0.041 * z], 0.012, gold, { rows: 4, around: 8 });
    ring(m, 0, flip([0.1, 0.04]), [0, 0, 1], 0.047, 0.0085, blackSteel, { around: 14 });
    slab(
      m,
      0,
      [
        [0.09, 0.02],
        [0.107, 0.02],
        [0.1, 0.07],
        [0.088, 0.068],
      ],
      0.01,
      steel,
      { bevel: 0.003 },
    );
    slab(
      m,
      0,
      [
        [-0.085, -0.03],
        [0.19, -0.03],
        [0.19, 0.03],
        [0.06, 0.036],
        [-0.085, 0.036],
      ],
      0.034,
      darkSteel,
    );
    slab(
      m,
      0,
      [
        [-0.105, -0.1],
        [0.36, -0.1],
        [0.36, -0.02],
        [-0.105, -0.02],
      ],
      0.04,
      SURFACE.steel(tone(0x9aa0ae)),
      { bevel: 0.012, rim: SURFACE.steel(tone(0xc9cfda)) },
    );
    for (let i = 0; i < 5; i++)
      slab(
        m,
        0,
        [
          [-0.092 + i * 0.019, -0.094],
          [-0.083 + i * 0.019, -0.094],
          [-0.089 + i * 0.019, -0.028],
          [-0.098 + i * 0.019, -0.028],
        ],
        0.043,
        blackSteel,
        { bevel: 0.002 },
      );
    slab(
      m,
      0,
      [
        [0.09, -0.094],
        [0.2, -0.094],
        [0.2, -0.058],
        [0.09, -0.058],
      ],
      0.042,
      blackSteel,
      { bevel: 0.004 },
    );
    m.lathe(
      0,
      flip([0.35, -0.0625]),
      [1, 0, 0],
      [
        [0, 0.024],
        [0.105, 0.024],
        [0.112, 0.021],
        [0.112, 0.0135],
      ],
      darkSteel,
      { around: 14 },
    );
    m.lathe(
      0,
      flip([0.461, -0.0625]),
      [1, 0, 0],
      [
        [0, 0],
        [0, 0.014],
      ],
      rubber,
      { around: 12, group: 'trim' },
    );
    slab(
      m,
      0,
      [
        [0.325, -0.125],
        [0.348, -0.12],
        [0.352, -0.098],
        [0.32, -0.098],
      ],
      0.008,
      blackSteel,
      { bevel: 0.003 },
    );
    slab(
      m,
      0,
      [
        [-0.1, -0.128],
        [-0.072, -0.128],
        [-0.068, -0.098],
        [-0.104, -0.098],
      ],
      0.02,
      blackSteel,
      { bevel: 0.004 },
    );
    slab(
      m,
      0,
      [
        [-0.1, -0.05],
        [-0.1, -0.085],
        [-0.143, -0.128],
        [-0.155, -0.112],
        [-0.125, -0.06],
      ],
      0.012,
      blackSteel,
      { bevel: 0.004 },
    );
  },
  shotgun(m) {
    const walnut = wood(0x7c4e2a);
    slab(
      m,
      0,
      [
        [-0.23, 0.02],
        [-0.2, -0.045],
        [0.3, -0.075],
        [0.51, -0.06],
        [0.51, 0.07],
        [0.32, 0.095],
        [-0.21, 0.2],
      ],
      0.045,
      walnut,
      { bevel: 0.02 },
    );
    slab(
      m,
      0,
      [
        [-0.27, 0.0],
        [-0.205, -0.05],
        [-0.205, 0.2],
        [-0.27, 0.19],
      ],
      0.046,
      rubber,
      { bevel: 0.012 },
    );
    slab(
      m,
      0,
      [
        [0.5, -0.092],
        [0.95, -0.092],
        [0.95, 0.06],
        [0.5, 0.06],
      ],
      0.05,
      darkSteel,
      { bevel: 0.016 },
    );
    slab(
      m,
      0,
      [
        [0.62, -0.05],
        [0.84, -0.05],
        [0.84, 0.002],
        [0.62, 0.002],
      ],
      0.053,
      blackSteel,
      { bevel: 0.006 },
    );
    ring(m, 0, flip([0.62, 0.085]), [0, 0, 1], 0.05, 0.009, blackSteel, { around: 14 });
    slab(
      m,
      0,
      [
        [0.61, 0.05],
        [0.632, 0.05],
        [0.62, 0.115],
        [0.604, 0.112],
      ],
      0.011,
      steel,
      { bevel: 0.003 },
    );
    const bar = (y, r, a, b, paint, around = 14) =>
      m.lathe(
        0,
        flip([a, y]),
        [1, 0, 0],
        [
          [0, 0],
          [0, r],
          [b - a, r],
          [b - a, r * 0.6],
        ],
        paint,
        { around },
      );
    bar(-0.042, 0.034, 0.94, 1.8, SURFACE.plate(tone(0x424651)));
    bar(0.02, 0.027, 0.94, 1.7, blackSteel);
    const pump = Array.from({ length: 17 }, (_, i) => [0.36 * (i / 16), i % 2 ? 0.054 : 0.046]);
    m.lathe(0, flip([1.02, 0.06]), [1, 0, 0], [[0, 0], ...pump, [0.36, 0]], walnut, { around: 14, squash: 0.9 });
    m.lathe(
      0,
      flip([1.74, -0.042]),
      [1, 0, 0],
      [
        [0, 0.036],
        [0.02, 0.046],
        [0.1, 0.05],
        [0.105, 0.028],
      ],
      darkSteel,
      { around: 14 },
    );
    m.lathe(
      0,
      flip([1.84, -0.042]),
      [1, 0, 0],
      [
        [0, 0],
        [0, 0.03],
      ],
      rubber,
      { around: 12, group: 'trim' },
    );
    ball(m, 0, [1.68, -0.085], 0.014, gold);
  },
  'machine-gun'(m) {
    const box = (x0, y0, x1, y1, t, paint, bevel = 0.008, at = 0) =>
      slab(
        m,
        0,
        [
          [x0, y0],
          [x1, y0],
          [x1, y1],
          [x0, y1],
        ],
        t,
        paint,
        { bevel, at },
      );
    slab(
      m,
      0,
      [
        [-0.36, 0],
        [-0.34, -0.07],
        [0.02, -0.08],
        [0.02, 0.05],
        [-0.3, 0.085],
      ],
      0.036,
      blackSteel,
      { bevel: 0.014 },
    );
    slab(
      m,
      0,
      [
        [-0.385, -0.08],
        [-0.335, -0.08],
        [-0.315, 0.09],
        [-0.37, 0.075],
      ],
      0.04,
      rubber,
      { bevel: 0.01 },
    );
    slab(
      m,
      0,
      [
        [0.1, 0.03],
        [0.22, 0.03],
        [0.18, 0.26],
        [0.05, 0.25],
      ],
      0.034,
      rubber,
      { bevel: 0.014 },
    );
    slab(
      m,
      0,
      [
        [0.27, 0.03],
        [0.4, 0.03],
        [0.41, 0.17],
        [0.45, 0.3],
        [0.31, 0.33],
        [0.275, 0.18],
      ],
      0.03,
      blackSteel,
      { bevel: 0.01 },
    );
    for (let i = 0; i < 4; i++) box(0.285 + i * 0.026, 0.045, 0.302 + i * 0.026, 0.06, 0.034, gold, 0.004);
    box(0, -0.1, 0.6, 0.05, 0.046, darkSteel, 0.014);
    box(0.34, -0.065, 0.5, -0.008, 0.049, blackSteel, 0.006);
    box(0.02, -0.02, 0.28, 0.0, 0.049, blackSteel, 0.004);
    box(0.02, -0.128, 0.58, -0.098, 0.018, blackSteel, 0.004);
    for (let i = 0; i < 8; i++) box(0.04 + i * 0.066, -0.14, 0.075 + i * 0.066, -0.125, 0.022, darkSteel, 0.003);
    box(0.06, -0.175, 0.17, -0.138, 0.02, blackSteel, 0.008);
    ring(m, 0, flip([0.265, 0.075]), [0, 0, 1], 0.045, 0.008, blackSteel, { around: 12 });
    const tubeAt = (a, y, rows, paint, opts = {}) =>
      m.lathe(0, flip([a, y]), [1, 0, 0], rows, paint, { around: 14, ...opts });
    tubeAt(
      0.6,
      -0.043,
      [
        [0, 0],
        [0, 0.046],
        [0.37, 0.044],
        [0.38, 0.03],
      ],
      SURFACE.plate(tone(0x4a4e5a)),
    );
    for (let i = 0; i < 5; i++)
      for (const z of [1, -1]) {
        ball(m, 0, [0.65 + i * 0.07, -0.043, 0.036 * z], 0.0155, rubber, { rows: 4, around: 8, group: 'trim' });
        ball(m, 0, [0.65 + i * 0.07, -0.079, 0.012 * z], 0.0125, rubber, { rows: 4, around: 8, group: 'trim' });
      }
    tubeAt(
      0.97,
      -0.03,
      [
        [0, 0.02],
        [0.14, 0.02],
      ],
      blackSteel,
    );
    tubeAt(
      1.09,
      -0.03,
      [
        [0, 0.02],
        [0.005, 0.036],
        [0.03, 0.036],
        [0.034, 0.028],
        [0.044, 0.028],
        [0.048, 0.036],
        [0.09, 0.036],
        [0.092, 0.018],
      ],
      darkSteel,
    );
    tubeAt(
      1.18,
      -0.03,
      [
        [0, 0],
        [0, 0.02],
      ],
      rubber,
      { group: 'trim' },
    );
    box(0.9, -0.14, 0.935, -0.08, 0.009, blackSteel, 0.003);
    slab(
      m,
      0,
      [
        [0.695, -0.01],
        [0.785, -0.01],
        [0.77, 0.16],
        [0.71, 0.16],
      ],
      0.026,
      rubber,
      { bevel: 0.012 },
    );
  },
  /** One of Stacey's pompoms: two hundred streamers standing out from a knot. */
  pompom(m) {
    reseed(3);
    const shades = [0xff4f97, 0xff86b8, 0xffd0e2, 0xf02d7d].map((c) => SURFACE.cloth(tone(c)));
    ball(m, 0, [0, 0], 0.135, SURFACE.cloth(tone(0xd42a6e)), { rows: 9, around: 14 });
    const N = 150;
    for (let i = 0; i < N; i++) {
      const y = 1 - (2 * (i + 0.5)) / N;
      const a = i * 2.39996;
      const s = Math.sqrt(1 - y * y);
      const d = norm([
        Math.cos(a) * s + (rnd() - 0.5) * 0.3,
        y + (rnd() - 0.5) * 0.3,
        Math.sin(a) * s + (rnd() - 0.5) * 0.3,
      ]);
      const u = norm(cross(d, Math.abs(d[1]) > 0.8 ? [1, 0, 0] : [0, 1, 0]));
      const w = cross(d, u);
      const L = 0.185 + rnd() * 0.05;
      const paint = shades[i % 4];
      const p = (k, sx, bend = 0) => addv(addv([d[0] * k, d[1] * k, d[2] * k], u, sx), w, bend);
      const b = (rnd() - 0.5) * 0.05;
      facet(
        m,
        0,
        [p(0.09, -0.017), p(0.09, 0.017), p(L * 0.8, 0.02, b * 0.5), p(L, 0, b), p(L * 0.8, -0.02, b * 0.5)],
        (q) => {
          const f = paint(q);
          return { ...f, colour: lit(f.colour, mix(0.55, 1.15, smooth(0.1, 0.2, Math.hypot(...q)))) };
        },
        'solid',
      );
    }
  },
  /** Hexon's chain blade: a gilt eye the chain runs through, then a black crescent with a pale ground edge and a barb on its back. */
  'reaper-blade'(m) {
    const black = SURFACE.plate(tone(0x3a2f2a));
    const pale = SURFACE.steel(tone(0xffe9b0));
    ring(m, 0, [0.03, 0, 0], [0, 0, 1], 0.036, 0.013, gold, { around: 14 });
    turned(
      m,
      0,
      [
        [0.06, 0],
        [0.06, 0.03],
        [0.09, 0.041],
        [0.12, 0.03],
        [0.16, 0.034],
        [0.19, 0.044],
        [0.21, 0],
      ],
      gold,
    );
    const spine = [
      [0.17, -0.05],
      [0.25, -0.088],
      [0.35, -0.1],
      [0.45, -0.078],
      [0.535, -0.022],
      [0.59, 0.058],
      [0.612, 0.15],
      [0.598, 0.25],
    ];
    const inner = [
      [0.17, 0.05],
      [0.225, 0.052],
      [0.29, 0.052],
      [0.355, 0.066],
      [0.42, 0.098],
      [0.48, 0.142],
      [0.54, 0.194],
      [0.597, 0.251],
    ];
    crescent(m, 0, spine, inner, 0.024, black, pale);
    // A gilt rib laid along the back of the blade, and the barb that stops it pulling free.
    for (const z of [1, -1])
      tube(
        m,
        0,
        spine
          .slice(0, 7)
          .map(([x, y], i) => [
            mix(x, inner[i][0], 0.2),
            mix(y, inner[i][1], 0.2),
            z * mix(0.021, 0.007, i / 7),
            mix(0.011, 0.004, i / 6),
          ]),
        gold,
        { around: 7, steps: 2 },
      );
    blade(
      m,
      0,
      [
        [0.3, -0.09, -0.06, 0.014, 0.5],
        [0.35, -0.15, -0.08, 0.011, 0.5],
        [0.385, -0.205, -0.2, 0.001, 0.5],
      ],
      black,
      pale,
      'upper',
    );
  },
  /** The death's head at the heart of Necro's Soul Tether symbol, one metre from crown to chin, looking at the viewer. */
  'soul-skull'(m) {
    deathsHead(m, 0, 1, 0xd9cdea);
  },
  /** The nailed bat of Heartbreaker. */
  bat(m) {
    turned(
      m,
      0,
      [
        [-0.1, 0],
        [-0.1, 0.036],
        [-0.085, 0.043],
        [-0.068, 0.036],
        [-0.055, 0.031],
        [0.2, 0.033],
        [0.38, 0.046],
        [0.56, 0.064],
        [0.88, 0.071],
        [0.98, 0.062],
        [1.015, 0.036],
        [1.02, 0],
      ],
      wood(0xe0b67c),
      { around: 18 },
    );
    for (let i = 0; i < 9; i++)
      ring(
        m,
        0,
        [-0.045 + i * 0.027, 0, 0],
        [1, 0.2, 0],
        0.031,
        0.0105,
        SURFACE.cloth(tone(i % 3 ? 0xff3d8b : 0xff86b8)),
        { around: 14 },
      );
    const rust = SURFACE.plate(tone(0xa89c90));
    for (let i = 0; i < 12; i++) {
      const a = i * 2.2;
      const d = [0, Math.cos(a), Math.sin(a)];
      m.lathe(
        0,
        [0.5 + i * 0.038, 0, 0],
        d,
        [
          [0.05, 0.011],
          [0.12, 0.009],
          [0.155, 0.0005],
        ],
        rust,
        { around: 6 },
      );
      m.lathe(
        0,
        [0.5 + i * 0.038, 0, 0],
        [0, -d[1], -d[2]],
        [
          [0.05, 0.02],
          [0.077, 0.02],
          [0.079, 0],
        ],
        rust,
        { around: 8 },
      );
    }
  },
  /** The two fingers Dr. Puncture strikes with, and the thumb over the rest, drawn for a limb one metre wide. */
  'needle-fingers'(m) {
    const skin = SURFACE.skin(tone(0xf1e7da));
    const k = 0.1;
    // Written y down like the drawings; the solver's own y runs up.
    const bone = (a, b, ra, rb, soft = 0.05) =>
      cap(0, [a[0] * k, -a[1] * k, a[2] * k], [b[0] * k, -b[1] * k, b[2] * k], ra * k, rb * k, soft * k);
    // Index over middle, straight and side by side, each knuckle a little thicker than the bone after it and the last joint drawn to a point.
    const finger = (y, tip, reach) => [
      bone([0.8, y, 0.02], [1.38, y * 0.96, 0.02], 0.205, 0.17),
      bone([1.38, y * 0.96, 0.02], [1.9, (y + tip) / 2, 0.02], 0.178, 0.145),
      bone([1.9, (y + tip) / 2, 0.02], [reach, tip, 0.02], 0.15, 0.045),
    ];
    m.body(
      [
        // The back of the hand, from the wrist to the knuckles.
        bone([-0.35, 0, 0], [0.72, -0.1, 0], 0.3, 0.34, 0.16),
        bone([-0.2, 0.06, 0], [0.62, 0.28, 0], 0.27, 0.28, 0.16),
        ...finger(-0.27, -0.13, 2.68),
        ...finger(0.1, 0.03, 2.82),
        // His near hand is seen from its back: the ring and little fingers fold away from the viewer into a palm turned in to his body, so only
        // their knuckles show, and the thumb lies along the body side.
        bone([0.6, 0.3, 0.02], [0.98, 0.36, -0.08], 0.2, 0.18, 0.05),
        bone([0.98, 0.36, -0.08], [0.72, 0.38, -0.4], 0.17, 0.15, 0.02),
        bone([0.48, 0.42, -0.06], [0.8, 0.49, -0.16], 0.18, 0.155, 0.05),
        bone([0.8, 0.49, -0.16], [0.58, 0.48, -0.42], 0.15, 0.13, 0.02),
        bone([-0.05, -0.2, -0.08], [0.42, -0.46, -0.2], 0.2, 0.165, 0.08),
        bone([0.42, -0.46, -0.2], [0.92, -0.4, -0.36], 0.16, 0.11, 0.02),
        // The two knuckles the straight fingers grow from.
        bone([0.7, -0.26, 0.2], [0.8, -0.27, 0.18], 0.13, 0.12, 0.1),
        bone([0.7, 0.1, 0.22], [0.8, 0.1, 0.19], 0.13, 0.12, 0.1),
      ],
      0.0062,
      skin,
    );
  },
  /** The gathered net: rope over a loose bundle, four stones hanging from it. */
  net(m) {
    const rope = SURFACE.cloth(tone(0xa57c48));
    ball(m, 0, [0, 0], 0.095, SURFACE.cloth(tone(0x5a3e22)), { rows: 8 });
    reseed(9);
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI;
      const c = [(rnd() - 0.5) * 0.04, (rnd() - 0.5) * 0.04, (rnd() - 0.5) * 0.04];
      ring(m, 0, c, [Math.cos(a), i % 2 ? 0.35 : -0.55, Math.sin(a)], 0.095 + rnd() * 0.02, 0.0085, rope, {
        around: 16,
      });
    }
    for (const [x, z, l] of [
      [-0.09, 0.05, 0.17],
      [-0.03, 0.09, 0.22],
      [0.05, 0.08, 0.19],
      [0.1, 0.0, 0.15],
    ]) {
      tube(
        m,
        0,
        [
          [x * 0.8, 0.05, z * 0.7, 0.008],
          [x, l - 0.02, z, 0.008],
        ],
        rope,
        { around: 5, steps: 2 },
      );
      ball(m, 0, [x, l, z], 0.029, stone, { rows: 5, around: 7 });
    }
  },
  /** Siege Protocol's arm: slot 0 the barrel from elbow (0) to muzzle (1), slot 1 the breech, slot 2 the muzzle, slots 3 to 8 its plates. */
  'siege-cannon'(m) {
    const grey = SURFACE.plate(tone(0x6a7384));
    const pale = SURFACE.plate(tone(0xc9ced8));
    turned(
      m,
      0,
      [
        [0, 0.1],
        [0.3, 0.115],
        [0.98, 0.1],
        [1, 0.08],
      ],
      grey,
      { around: 16 },
    );
    turned(
      m,
      1,
      [
        [-0.1, 0],
        [-0.1, 0.07],
        [-0.06, 0.12],
        [0.02, 0.135],
        [0.1, 0.13],
        [0.12, 0.11],
      ],
      darkSteel,
      { around: 16 },
    );
    for (const x of [0.17, 0.35, 0.53]) ring(m, 1, [x, 0, 0], [1, 0, 0], 0.112, 0.022, blackSteel, { around: 18 });
    turned(
      m,
      2,
      [
        [-0.1, 0.1],
        [-0.08, 0.13],
        [0, 0.138],
        [0.02, 0.12],
        [0.02, 0.075],
        [-0.06, 0.06],
        [-0.06, 0],
      ],
      darkSteel,
      { around: 18 },
    );
    turned(
      m,
      2,
      [
        [-0.05, 0],
        [-0.05, 0.06],
      ],
      glow(0xffb455),
      { around: 14, group: 'trim' },
    );
    for (let i = 0; i < 6; i++)
      slab(
        m,
        3 + i,
        [
          [0, -0.05],
          [0.82, -0.062],
          [1, -0.02],
          [0.94, 0.05],
          [0, 0.05],
        ],
        0.07,
        i % 2 ? pale : grey,
        { bevel: 0.014 },
      );
  },
  /**
   * One of Overdrive Protocol's hammer arms, in the very metals Geargrind is made of (his `mechanic` skin: dark armour, steel joints, thin orange seams): slot 0
   * the boom from his backpack (0) to the elbow (1), slot 1 the elbow, slot 2 the hydraulic cylinder, slot 3 the rod from the elbow (0) to the hammer (1),
   * slot 4 the hammer, its middle at 0 and its striking face forward, slot 5 the turret on the backpack.
   */
  'hydraulic-arm'(m) {
    const shell = SURFACE.plate(tone(0x3a3f48));
    const armour = SURFACE.plate(tone(0x2f343c));
    const joint = SURFACE.steel(tone(0x586070));
    const seam = glow(0xff7a1a);
    const line = (slot, x, r) => ring(m, slot, [x, 0, 0], [1, 0, 0], r, 0.007, seam, { around: 14 });
    const smoothly = { around: 18 };
    turned(
      m,
      0,
      [
        [0, 0],
        [0, 0.05],
        [0.1, 0.06],
        [0.86, 0.05],
        [1, 0.042],
        [1, 0],
      ],
      shell,
      smoothly,
    );
    turned(
      m,
      0,
      [
        [0.2, 0.056],
        [0.24, 0.074],
        [0.4, 0.08],
        [0.68, 0.07],
        [0.74, 0.054],
      ],
      armour,
      smoothly,
    );
    line(0, 0.22, 0.067);
    line(0, 0.72, 0.06);
    ball(m, 1, [0, 0, 0], 0.078, joint, { rows: 10, around: 16 });
    for (const z of [1, -1]) ring(m, 1, [0, 0, 0.066 * z], [0, 0, z], 0.042, 0.007, seam, { around: 14 });
    turned(
      m,
      2,
      [
        [0.03, 0],
        [0.03, 0.05],
        [0.08, 0.07],
        [0.2, 0.074],
        [0.3, 0.06],
        [0.32, 0.03],
      ],
      armour,
      smoothly,
    );
    line(2, 0.27, 0.067);
    turned(
      m,
      3,
      [
        [0, 0.032],
        [1, 0.032],
      ],
      joint,
      { around: 12 },
    );
    turned(
      m,
      4,
      [
        [-0.19, 0],
        [-0.19, 0.06],
        [-0.15, 0.105],
        [-0.08, 0.13],
        [0.03, 0.14],
        [0.07, 0.128],
        [0.07, 0],
      ],
      shell,
      smoothly,
    );
    turned(
      m,
      4,
      [
        [-0.1, 0.12],
        [-0.08, 0.142],
        [0, 0.152],
        [0.03, 0.14],
      ],
      armour,
      smoothly,
    );
    line(4, -0.11, 0.122);
    line(4, 0.06, 0.134);
    turned(
      m,
      4,
      [
        [0.07, 0.12],
        [0.085, 0.158],
        [0.15, 0.162],
        [0.18, 0.135],
        [0.18, 0],
      ],
      joint,
      smoothly,
    );
    ball(m, 5, [0, 0, 0], 0.098, armour, { rows: 10, around: 18 });
    ring(m, 5, [0.03, 0, 0], [1, 0, 0], 0.092, 0.008, seam, { around: 14 });
  },
  /**
   * A Laser Pylon standing along +x, its foot at 0: slot 0 the foot and the tower, slot 1 the turning ring (its middle at 0), slot 2 the head, which looks
   * along +x from its neck at 0, slot 3 the barrel, sliding in the head, its lens at 0.
   */
  pylon(m) {
    const plate = SURFACE.plate(tone(0x69748a));
    const pale = SURFACE.plate(tone(0xc4cbd8));
    const orange = SURFACE.plate(tone(0xff7a1a));
    const hot = glow(0xffa53a);
    const eighth = { sides: 8, turn: Math.PI / 8 };
    // Foot: an eight-sided slab with an orange band, and four braced claws gripping the floor.
    gem(
      m,
      0,
      [
        [0, 0.5],
        [0.05, 0.54],
        [0.12, 0.5],
        [0.12, 0],
      ],
      darkSteel,
      eighth,
    );
    gem(
      m,
      0,
      [
        [0.12, 0.42],
        [0.17, 0.42],
        [0.21, 0.36],
        [0.21, 0],
      ],
      orange,
      eighth,
    );
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      const [y, z] = [Math.cos(a), Math.sin(a)];
      tube(
        m,
        0,
        [
          [0.5, y * 0.24, z * 0.24, 0.05],
          [0.36, y * 0.52, z * 0.52, 0.06],
          [0.02, y * 0.68, z * 0.68, 0.075],
        ],
        plate,
        { around: 8 },
      );
      ball(m, 0, [0.36, y * 0.52, z * 0.52], 0.075, darkSteel, { rows: 6, around: 8 });
    }
    // Tower: a heavy lower block, a waist, and a flared shoulder, with lit slots up its corners.
    const six = { sides: 6 };
    gem(
      m,
      0,
      [
        [0.21, 0.33],
        [0.3, 0.36],
        [0.62, 0.31],
        [0.68, 0.25],
      ],
      plate,
      six,
    );
    gem(
      m,
      0,
      [
        [0.66, 0.2],
        [1.2, 0.17],
      ],
      darkSteel,
      six,
    );
    gem(
      m,
      0,
      [
        [1.16, 0.2],
        [1.26, 0.3],
        [1.42, 0.31],
        [1.48, 0.25],
        [1.48, 0],
      ],
      plate,
      six,
    );
    gem(
      m,
      0,
      [
        [1.3, 0.318],
        [1.36, 0.32],
      ],
      orange,
      six,
    );
    for (let i = 0; i < 6; i++) {
      const a = ((i + 0.5) / 6) * Math.PI * 2;
      const [y, z] = [Math.cos(a), Math.sin(a)];
      const slot = [
        [0.36, 0.318],
        [0.56, 0.285],
      ].map(([x, r]) => [x, y * r, z * r, 0.02]);
      tube(m, 0, slot, hot, { group: 'trim', around: 6, steps: 1 });
      const vein = [
        [0.74, 0.176],
        [1.14, 0.155],
      ].map(([x, r]) => [x, y * r, z * r, 0.016]);
      tube(m, 0, vein, hot, { group: 'trim', around: 6, steps: 1 });
    }
    // The ring: a steel hoop carrying three weights with lit faces.
    m.lathe(
      1,
      [0, 0, 0],
      [1, 0, 0],
      Array.from({ length: 7 }, (_, i) => [
        -Math.sin((i / 6) * Math.PI * 2) * 0.045,
        0.42 + Math.cos((i / 6) * Math.PI * 2) * 0.03,
      ]),
      pale,
      { group: 'solid', around: 28 },
    );
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const dir = [0, Math.cos(a), Math.sin(a)];
      gem(
        m,
        1,
        [
          [0.36, 0.07],
          [0.4, 0.09],
          [0.49, 0.09],
          [0.52, 0.06],
          [0.52, 0],
        ],
        darkSteel,
        { dir, sides: 4, turn: Math.PI / 4 },
      );
      gem(
        m,
        1,
        [
          [0.52, 0.05],
          [0.535, 0.04],
          [0.535, 0],
        ],
        hot,
        { dir, sides: 4, turn: Math.PI / 4 },
      );
    }
    // Head: an armoured housing with cheek plates, cooling fins behind and a crest on top.
    gem(
      m,
      2,
      [
        [-0.34, 0],
        [-0.34, 0.13],
        [-0.24, 0.22],
        [0.06, 0.27],
        [0.24, 0.23],
        [0.34, 0.16],
        [0.34, 0],
      ],
      plate,
      { ...eighth, squash: 0.85 },
    );
    gem(
      m,
      2,
      [
        [0.02, 0.28],
        [0.08, 0.283],
      ],
      orange,
      { ...eighth, squash: 0.86 },
    );
    for (const x of [-0.3, -0.24, -0.18])
      ring(m, 2, [x, 0, 0], [1, 0, 0], 0.17 + (x + 0.3) * 0.5, 0.016, blackSteel, { around: 14 });
    slab(
      m,
      2,
      [
        [-0.36, -0.2],
        [-0.1, -0.44],
        [0.02, -0.42],
        [0.16, -0.2],
      ],
      0.03,
      pale,
      { bevel: 0.012 },
    );
    // Barrel: a sleeve, two bands, and four prongs closing round the lens.
    turned(
      m,
      3,
      [
        [-0.5, 0.1],
        [-0.12, 0.11],
        [-0.08, 0.15],
        [0, 0.155],
        [0.02, 0.13],
        [0.02, 0.09],
        [-0.03, 0.085],
      ],
      darkSteel,
      { around: 16 },
    );
    for (const x of [-0.3, -0.2]) ring(m, 3, [x, 0, 0], [1, 0, 0], 0.112, 0.017, hot, { around: 14 });
    turned(
      m,
      3,
      [
        [-0.02, 0],
        [-0.02, 0.09],
      ],
      hot,
      { around: 14, group: 'trim' },
    );
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      const [y, z] = [Math.cos(a), Math.sin(a)];
      tube(
        m,
        3,
        [
          [-0.06, y * 0.14, z * 0.14, 0.036],
          [0.1, y * 0.24, z * 0.24, 0.04],
          [0.3, y * 0.17, z * 0.17, 0.014],
        ],
        pale,
        { around: 7 },
      );
    }
  },
  /** The Repulsion Blaster's arm: slot 0 the housing from its back (0) to the palm (1), slot 1 the collar, slot 2 the emitter. */
  repulsor(m) {
    turned(
      m,
      0,
      [
        [0, 0.085],
        [0.12, 0.118],
        [0.9, 0.112],
        [1, 0.1],
      ],
      SURFACE.plate(tone(0x7a8596)),
      { around: 16 },
    );
    turned(
      m,
      1,
      [
        [-0.03, 0],
        [-0.03, 0.09],
        [0, 0.112],
        [0.13, 0.126],
        [0.15, 0.11],
      ],
      SURFACE.plate(tone(0xc9ced8)),
      { around: 16 },
    );
    ring(m, 1, [0.2, 0, 0], [1, 0, 0], 0.112, 0.012, glow(0x7fd6ff), { around: 18 });
    turned(
      m,
      2,
      [
        [-0.06, 0.1],
        [-0.02, 0.135],
        [0.02, 0.13],
        [0.025, 0.095],
        [-0.01, 0.085],
        [-0.01, 0],
      ],
      darkSteel,
      { around: 18 },
    );
    turned(
      m,
      2,
      [
        [0, 0],
        [0, 0.085],
      ],
      glow(0xbff0ff),
      { around: 16, group: 'trim' },
    );
    ring(m, 2, [0.022, 0, 0], [1, 0, 0], 0.11, 0.012, glow(0x7fd6ff), { around: 18 });
  },
  /** The blade a fist turns into, one metre long and one wide: the game stretches it. */
  'crystal-blade': (m) => {
    crystalBlade(m, [
      [0, -0.26, 0.26, 0.24],
      [0.1, -0.5, 0.4, 0.26],
      [0.34, -0.4, 0.5, 0.22],
      [0.7, -0.3, 0.32, 0.16],
      [1, -0.004, 0.004, 0.004],
    ]);
  },
  /** One of the twin swords, with the middle of its grip in the hand: slot 0 the blade from the guard on, slot 1 the hilt. */
  'crystal-sword'(m) {
    crystalBlade(m, [
      [0, -0.03, 0.03, 0.017],
      [0.07, -0.058, 0.048, 0.021],
      [0.2, -0.05, 0.062, 0.02],
      [0.46, -0.046, 0.05, 0.017],
      [0.68, -0.052, 0.036, 0.013],
      [0.88, -0.002, 0.004, 0.002],
    ]);
    crystalHilt(m, 0.075, 0.075, 0.1, 0.019);
  },
  /** The two-handed longsword: slot 0 the blade, slot 1 the hilt, the leading hand just behind its guard. */
  'crystal-longsword'(m) {
    crystalBlade(m, [
      [0, -0.045, 0.045, 0.026],
      [0.09, -0.095, 0.08, 0.034],
      [0.3, -0.078, 0.102, 0.033],
      [0.72, -0.075, 0.08, 0.028],
      [1.12, -0.084, 0.06, 0.021],
      [1.46, -0.003, 0.006, 0.003],
    ]);
    crystalHilt(m, 0.075, 0.36, 0.19, 0.022);
  },
  /**
   * The greatsword of the jade spirits: slot 0 the blade from its guard, slot 1 the hilt round the leading hand. A broad fullered blade waisted above a
   * winged guard with a cut stone in it. It is drawn as light, so only how light or dark each face is matters.
   */
  greatsword(m) {
    blade(
      m,
      0,
      [
        [0, -0.07, 0.07, 0.03, 0.5],
        [0.07, -0.082, 0.082, 0.036, 0.5],
        [0.13, -0.16, 0.16, 0.026, 0.5],
        [0.2, -0.105, 0.105, 0.034, 0.5],
        [0.9, -0.122, 0.122, 0.03, 0.5],
        [1.26, -0.128, 0.128, 0.024, 0.5],
        [1.58, -0.002, 0.002, 0.003, 0.5],
      ],
      jadeMid,
      jadeEdge,
      'both',
    );
    for (const z of [1, -1]) {
      const at = (x, y) => [x, y, z * 0.0365];
      facet(m, 0, [at(0.2, -0.016), at(1.12, -0.011), at(1.2, 0), at(1.12, 0.011), at(0.2, 0.016)], jadeLight);
    }
    turned(
      m,
      1,
      [
        [-0.4, 0],
        [-0.4, 0.026],
        [-0.37, 0.024],
        [0.05, 0.027],
      ],
      jadeDeep,
      { around: 12 },
    );
    for (let x = -0.35; x < 0.04; x += 0.036) ring(m, 1, [x, 0, 0], [1, 0.25, 0], 0.027, 0.007, jadeMid);
    gem(
      m,
      1,
      [
        [-0.52, 0],
        [-0.45, 0.06],
        [-0.395, 0.03],
      ],
      jadeEdge,
      { sides: 6 },
    );
    // The guard: two wings swept toward the point, each with a barb.
    for (const y of [1, -1])
      slab(
        m,
        1,
        [
          [0.03, 0],
          [0.02, 0.1 * y],
          [0.05, 0.2 * y],
          [0.15, 0.315 * y],
          [0.135, 0.2 * y],
          [0.19, 0.17 * y],
          [0.125, 0.11 * y],
          [0.13, 0],
        ],
        0.03,
        jadeMid,
        { bevel: 0.016, rim: jadeEdge },
      );
    for (const z of [1, -1])
      gem(
        m,
        1,
        [
          [0.02, 0.055],
          [0.052, 0.034],
          [0.06, 0],
        ],
        jadeLight,
        { at: [0.08, 0, 0], dir: [0, 0, z], sides: 4 },
      );
  },
  /**
   * The Monkey King's staff: slot 0 the shaft (one metre long, stretched to fit), slots 1 and 2 the bright sleeve over either end, each measured inward from
   * its own tip. A dragon-scale band and cloud rings are cut into the sleeves.
   */
  'jade-staff'(m) {
    turned(
      m,
      0,
      [
        [0, 0],
        [0, 0.029],
        [1, 0.029],
        [1, 0],
      ],
      (p, n) => (Math.sin(Math.atan2(p[2], p[1]) * 3 + p[0] * 60) > 0.86 ? jadeMid : jadeDeep)(p, n),
      { around: 14 },
    );
    for (const slot of [1, 2]) {
      turned(
        m,
        slot,
        [
          [0, 0],
          [0, 0.036],
          [0.012, 0.047],
          [0.05, 0.047],
          [0.058, 0.041],
          [0.28, 0.039],
          [0.288, 0.047],
          [0.318, 0.047],
          [0.33, 0.028],
        ],
        (p, n) => {
          const scale = Math.sin(p[0] * 150) * Math.cos(Math.atan2(p[2], p[1]) * 5) > 0.35;
          return (p[0] > 0.06 && p[0] < 0.28 && scale ? jadeMid : jadeEdge)(p, n);
        },
        { around: 18 },
      );
      for (const x of [0.03, 0.17, 0.302])
        ring(m, slot, [x, 0, 0], [1, 0, 0], 0.046, 0.0075, jadeLight, { around: 14 });
    }
  },
  /** The guardian's tower shield, upright, its face toward the viewer and its middle at the hand: a kite-shaped plate rising to a cut stone. */
  'tower-shield'(m) {
    const rim = [
      [-0.27, -0.47],
      [0, -0.56],
      [0.27, -0.47],
      [0.31, -0.36],
      [0.29, 0.1],
      [0.2, 0.42],
      [0, 0.66],
      [-0.2, 0.42],
      [-0.29, 0.1],
      [-0.31, -0.36],
    ];
    const inner = (k, lift = 0) => rim.map(([x, y]) => [x * k, y * k + lift]);
    slab(m, 0, rim, 0.028, jadeEdge, { bevel: 0.022, rim: jadeMid });
    slab(m, 0, inner(0.86), 0.04, jadeDeep, { bevel: 0.012 });
    chipped(m, 0, inner(0.8), [[0, -0.02, 0.095]], jadeMid, 0.042);
    for (const z of [1, -1])
      gem(
        m,
        0,
        [
          [0.05, 0.15],
          [0.105, 0.125],
          [0.13, 0.07],
          [0.14, 0],
        ],
        (p, n) => (Math.abs(n[2]) > 0.8 ? jadeLight : jadeEdge)(p, n),
        { at: [0, -0.02 * -1, 0], dir: [0, 0, z], sides: 4, squash: 1.45 },
      );
    // Bolts round the rim, and a crack of light across the face.
    for (const [x, y] of [
      [-0.24, -0.4],
      [0.24, -0.4],
      [0.24, 0.12],
      [-0.24, 0.12],
      [0, 0.56],
      [0, -0.5],
    ])
      ball(m, 0, [x, y, 0.036], 0.017, jadeEdge);
  },
  /** The war hammer: slot 0 its haft from the butt (0) to the head (1 m on), slot 1 the head, centred on the end of the haft and striking both ways. */
  'crystal-hammer'(m) {
    gem(
      m,
      0,
      [
        [0, 0.012],
        [0.03, 0.042],
        [0.075, 0.03],
        [0.1, 0.021],
        [0.4, 0.024],
        [0.72, 0.024],
        [0.8, 0.04],
        [0.98, 0.05],
      ],
      crystalDeep,
      { sides: 6 },
    );
    for (const x of [0.13, 0.17, 0.21, 0.5, 0.54, 0.58]) ring(m, 0, [x, 0, 0], [1, 0.2, 0], 0.026, 0.0085, crystalLit);
    // Two cut blocks back to back, waisted where the haft goes through, each with a flat striking face.
    const block = [
      [0, 0.12],
      [0.05, 0.15],
      [0.11, 0.2],
      [0.24, 0.225],
      [0.3, 0.17],
      [0.315, 0],
    ];
    for (const y of [1, -1]) gem(m, 1, block, crystal, { dir: [0, y, 0], sides: 8, squash: 0.82, turn: Math.PI / 8 });
    for (const y of [1, -1]) {
      const at = [0, y * 0.235, 0];
      gem(
        m,
        1,
        [
          [-0.016, 0.232],
          [0.016, 0.232],
        ],
        crystalLit,
        { at, dir: [0, y, 0], sides: 8, squash: 0.82, turn: Math.PI / 8 },
      );
    }
    // The glowing heart that shows through at the waist, and a spike standing out past the haft.
    for (const z of [1, -1])
      gem(
        m,
        1,
        [
          [0.1, 0.075],
          [0.135, 0.05],
          [0.155, 0],
        ],
        heart,
        { dir: [0, 0, z], sides: 6, group: 'trim' },
      );
    gem(
      m,
      1,
      [
        [0.1, 0.095],
        [0.17, 0.07],
        [0.36, 0],
      ],
      crystalLit,
      { sides: 5 },
    );
    for (const [x, y, dx, dy, l] of [
      [0.12, 0.12, 0.8, 0.6, 0.2],
      [0.12, -0.12, 0.8, -0.6, 0.17],
      [-0.12, 0.13, -0.8, 0.6, 0.15],
      [-0.12, -0.13, -0.8, -0.6, 0.19],
    ])
      gem(
        m,
        1,
        [
          [0, 0.06],
          [l * 0.5, 0.045],
          [l, 0],
        ],
        crystal,
        { at: [x, y, 0], dir: [dx, dy, 0], sides: 5 },
      );
  },
};

const crystalDeep = SURFACE.crystal(tone(0x4c3fb8));
const heart = glow(0x9fe4ff);

/** A cut stone: a turned shape with flat sides, every face lit as one plane. `profile` is [along, radius] from `at` toward `dir`. */
function gem(
  m,
  slot,
  profile,
  paint,
  { at = [0, 0, 0], dir = [1, 0, 0], sides = 6, squash = 1, turn = 0, group = 'trim' } = {},
) {
  const d = norm(dir);
  const u = norm(cross(Math.abs(d[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1], d));
  const w = cross(d, u);
  const corner = (along, r, j) => {
    const a = (j / sides) * Math.PI * 2 + turn;
    return addv(addv(addv(at, d, along), u, Math.cos(a) * r), w, Math.sin(a) * r * squash);
  };
  for (let i = 0; i < profile.length - 1; i++)
    for (let j = 0; j < sides; j++) {
      const [[a0, r0], [a1, r1]] = [profile[i], profile[i + 1]];
      const q = [corner(a0, r0, j), corner(a1, r1, j), corner(a1, r1, j + 1), corner(a0, r0, j + 1)];
      facet(m, slot, r1 < 1e-4 ? [q[0], q[1], q[3]] : r0 < 1e-4 ? [q[0], q[1], q[2]] : q, paint, group);
    }
  // Its dark line: the same shape once more, a hair smaller, that only the pen sees.
  m.lathe(
    slot,
    at,
    d,
    profile.map(([a, r]) => [a, Math.max(0, r * 0.97)]),
    () => ({ colour: [0, 0, 0], mat: [1, 0, 0, 0] }),
    {
      group: 'ink',
      around: sides * 2,
      squash,
    },
  );
}

/** A two-edged blade of crystal in slot 0: pale ground edges, two flats to a ridge that wanders, and a seam of light down the middle. */
function crystalBlade(m, stations) {
  blade(
    m,
    0,
    stations.map(([x, hi, lo, t], i) => [x, hi, lo, t, i % 2 ? 0.36 : 0.56]),
    (p, n) => (n[1] > 0 ? crystalLit(p, n) : crystal(p, n)),
    crystalLit,
    'both',
  );
  const last = stations.length - 1;
  for (const z of [1, -1])
    for (let i = 0; i < last; i++) {
      const [p, q] = [stations[i], stations[i + 1]];
      const at = (s, side) => [
        s[0],
        side * (s[2] - s[1]) * 0.045 * (s === stations[last] ? 0 : 1),
        z * (s[3] + 0.0012),
      ];
      facet(m, 0, [at(p, -1), at(q, -1), at(q, 1), at(p, 1)], heart);
    }
}

/** The hilt of a crystal sword in slot 1: the guard `guardX` ahead of the hand, the pommel `tail` behind it, swept quillons `reach` to each side. */
function crystalHilt(m, guardX, tail, reach, r) {
  gem(
    m,
    1,
    [
      [-tail, r],
      [guardX, r * 1.1],
    ],
    crystalDeep,
    { sides: 6 },
  );
  for (let x = -tail + 0.025; x < guardX - 0.02; x += 0.03)
    ring(m, 1, [x, 0, 0], [1, 0.25, 0], r * 1.08, 0.006, crystal);
  gem(
    m,
    1,
    [
      [-tail - 0.055, 0],
      [-tail - 0.02, r * 1.9],
      [-tail + 0.012, r * 1.1],
    ],
    crystalLit,
    { sides: 6 },
  );
  for (const y of [1, -1])
    gem(
      m,
      1,
      [
        [-0.01, r * 1.5],
        [reach * 0.55, r * 1.25],
        [reach, 0],
      ],
      crystal,
      { at: [guardX - 0.004, 0, 0], dir: [0.42, y, 0], sides: 5 },
    );
  gem(
    m,
    1,
    [
      [-0.03, r * 1.2],
      [0, r * 1.9],
      [0.03, r * 1.2],
    ],
    heart,
    { at: [guardX, 0, 0], sides: 6 },
  );
}

/** The brush's and the ink spear's handle, butt (0) to socket (1): black-brown lacquer with gold bands. */
function lacquer(m) {
  const lacq = (p) => {
    const s = wood(0x4a2e1c)([p[0] * 1.4, p[1], p[2]]);
    return { colour: s.colour, mat: [0.3, 0, 0, 0] };
  };
  turned(
    m,
    0,
    [
      [0, 0],
      [0, 0.02],
      [0.012, 0.026],
      [0.03, 0.021],
      [0.5, 0.0215],
      [1, 0.022],
    ],
    lacq,
    { around: 14 },
  );
  for (const x of [0.045, 0.06, 0.94])
    turned(
      m,
      0,
      [
        [x - 0.005, 0.022],
        [x - 0.004, 0.0265],
        [x + 0.004, 0.0265],
        [x + 0.005, 0.022],
      ],
      gold,
      { around: 14 },
    );
}

/** One file with every item: the triangles of each are [outline only, solids, no outline], and `items` says where they start and how many there are. */
export function props() {
  const all = new Model([]);
  const index = [];
  const items = {};
  for (const [id, make] of Object.entries(ITEMS)) {
    const m = new Model([]);
    m.groups.ink = [];
    make(m);
    const base = all.v.length;
    all.v.push(...m.v);
    const { ink, solid, trim } = m.groups;
    items[id] = [index.length, ink.length, solid.length, trim.length];
    for (const i of [...ink, ...solid, ...trim]) index.push(base + i);
  }
  all.groups.solid = index;
  return all.file({ items, rest: null });
}
