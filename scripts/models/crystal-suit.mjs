/**
 * Crystal Sovereign's armour (Prismor; owner, 25/12/2026: "more detailed, polished, dimensional, and properly integrated with his body"): a whole suit of cut
 * crystal on the fighter's own bones, so every plate bends with him, hides behind him and catches the light like the rest of him. Each plate is a shape with
 * flat sides, a pale worked rim and a dark line round it.
 */
import { tone } from './parts.mjs';
import { B } from './person.mjs';
import { addv, cross, mix, norm, sub } from './solid.mjs';

const lit = (c, k) => c.map((x) => Math.min(1, x * k));
/** One even colour to each cut face, a little different from the next. */
const cutStone = (hex) => {
  const c = tone(hex);
  return (id) => {
    const r = Math.abs(Math.sin(id[0] * 91.7 + id[1] * 47.3 + id[2] * 71.9) * 437.5) % 1;
    return { colour: lit(c, mix(0.82, 1.2, r)), mat: [mix(0.1, 0.28, r), 0.3, 0, 0] };
  };
};
const PLATE = cutStone(0x6a5cf0);
const DEEP = cutStone(0x2f2690);
const RIM = cutStone(0xd6cfff);
const LIGHT = () => ({ colour: tone(0xb4ecff), mat: [0.5, 0, 0.9, 0] });
const PEN = { colour: [0, 0, 0], mat: [1, 0, 0, 0] };

/** Joins rings of corners (`rings[i][j]`, closed round `j`) with flat faces; `hang` gives a ring's [bone, bone, share]. The first ring is the start of the axis. */
function loft(m, rings, hang, paintOf, { inked = true } = {}) {
  const mid = rings.map((r) => r.reduce((s, p) => addv(s, p, 1 / r.length), [0, 0, 0]));
  const sides = rings[0].length;
  for (let i = 0; i < rings.length - 1; i++)
    for (let j = 0; j < sides; j++) {
      const k = (j + 1) % sides;
      const [a, b, c, d] = [rings[i][j], rings[i][k], rings[i + 1][k], rings[i + 1][j]];
      let n = norm(cross(sub(c, a), sub(d, b)));
      const at = [a, b, c, d].reduce((s, p) => addv(s, p, 0.25), [0, 0, 0]);
      const out = sub(at, addv(mid[i], sub(mid[i + 1], mid[i]), 0.5));
      if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) n = n.map((x) => -x);
      const { colour, mat } = paintOf(i, j)(at);
      const v = [
        [a, i],
        [b, i],
        [c, i + 1],
        [d, i + 1],
      ].map(([p, row]) => m.push(p, n, colour, mat, hang(row)));
      m.groups.trim.push(v[0], v[1], v[2], v[0], v[2], v[3]);
    }
  if (!inked) return;
  // The same shape a hair smaller, smooth: the pen draws its line round this one.
  const inner = rings.map((r, i) =>
    r.map((p) => {
      const out = sub(p, mid[i]);
      const far = Math.hypot(...out);
      const n = far > 1e-4 ? out.map((x) => x / far) : norm(sub(mid[i], mid[i ? i - 1 : 1]));
      return m.push(addv(p, n, -Math.min(0.002, far)), n, PEN.colour, PEN.mat, hang(i));
    }),
  );
  for (let i = 0; i < rings.length - 1; i++)
    for (let j = 0; j < sides; j++) {
      const k = (j + 1) % sides;
      const [a, b, c, d] = [inner[i][j], inner[i][k], inner[i + 1][k], inner[i + 1][j]];
      m.groups.solid.push(a, b, c, a, c, d);
    }
}

/** A plate turned round a line from `a` to `b`: `rows` are [share of the way, radius ahead, radius across]. A corner always points ahead, which makes the ridge. */
function sleeve(m, bone, a, b, rows, { sides = 8, paint = PLATE, rims = true, ahead = [1, 0, 0] } = {}) {
  const d = norm(sub(b, a));
  const L = Math.hypot(...sub(b, a));
  const u = norm(addv(ahead, d, -(ahead[0] * d[0] + ahead[1] * d[1] + ahead[2] * d[2])));
  const w = cross(d, u);
  const rings = rows.map(([t, fore, across = fore]) =>
    Array.from({ length: sides }, (_, j) => {
      const q = (j / sides) * Math.PI * 2;
      return addv(addv(addv(a, d, t * L), u, Math.cos(q) * fore), w, Math.sin(q) * across);
    }),
  );
  const end = rows.length - 2;
  loft(
    m,
    rings,
    () => [bone, bone, 1],
    (i) => (rims && (i === 0 || i === end) ? RIM : paint),
  );
}

/** A long cut stone from `at` along `dir`, thickest a third of the way up. */
function shard(m, bone, at, dir, long, r, paint = RIM) {
  sleeve(
    m,
    bone,
    at,
    addv(at, norm(dir), long),
    [
      [0, r * 0.7],
      [0.35, r],
      [1, 0.0004],
    ],
    { sides: 5, paint, rims: false, ahead: [0.3, 0.2, 1] },
  );
}

/** A glowing stone set into a plate. */
function heart(m, bone, at, dir, r) {
  const d = norm(dir);
  sleeve(
    m,
    bone,
    addv(at, d, -0.01),
    addv(at, d, r * 0.9),
    [
      [0, r * 1.25],
      [0.3, r * 1.3],
      [0.45, r],
    ],
    { sides: 6, paint: RIM, rims: false, ahead: [0, 1, 0] },
  );
  sleeve(
    m,
    bone,
    at,
    addv(at, d, r * 0.9),
    [
      [0, r * 0.95],
      [0.55, r * 0.8],
      [1, 0.0004],
    ],
    { sides: 6, paint: LIGHT, rims: false, ahead: [0, 1, 0] },
  );
}

/** Rings lying level round the trunk: [height, forward reach, backward reach, half width, pelvis share]. */
function trunk(m, rows, { sides = 10, paint = PLATE, inked = true } = {}) {
  const rings = rows.map(([y, fore, back, across]) =>
    Array.from({ length: sides }, (_, j) => {
      const q = (j / sides) * Math.PI * 2;
      const c = Math.cos(q);
      return [c * (c > 0 ? fore : back), y, Math.sin(q) * across];
    }),
  );
  const end = rows.length - 2;
  loft(
    m,
    rings,
    (i) => [B.pelvis, B.chest, rows[i][4] ?? 0],
    (i) => (i === 0 || i === end ? RIM : paint),
    { inked },
  );
}

/** Puts the whole suit on: `j` the joints at rest, `k` how thick the body under it is, `R` the size of the head. */
export function crystalSuit(m, j, k, R) {
  const [cy, py] = [j.chest[1], j.pelvis[1]];
  const mid = mix(py, cy, 0.42);
  // Waist lames, each tucked under the next, then the breastplate over them with its keel down the front.
  trunk(
    m,
    [
      [py - 0.01, 0.118, 0.105, 0.122, 1],
      [py + 0.012, 0.13, 0.115, 0.132, 1],
      [mix(py, mid, 0.5), 0.126, 0.112, 0.128, 0.9],
      [mix(py, mid, 0.62), 0.116, 0.104, 0.118, 0.85],
    ],
    { paint: DEEP, inked: false }, // tucked under the plates: their lines are enough
  );
  trunk(
    m,
    [
      [mix(py, mid, 0.5), 0.124, 0.11, 0.126, 0.75],
      [mix(py, mid, 0.62), 0.134, 0.118, 0.136, 0.7],
      [mix(py, mid, 1.08), 0.13, 0.116, 0.138, 0.45],
      [mix(py, mid, 1.2), 0.12, 0.108, 0.128, 0.4],
    ],
    { paint: DEEP, inked: false }, // tucked under the plates: their lines are enough
  );
  trunk(m, [
    [mid + 0.005, 0.122, 0.112, 0.13, 0.25],
    [mid + 0.024, 0.138, 0.124, 0.146, 0.2],
    [mix(mid, cy, 0.52), 0.182, 0.142, 0.176],
    [cy - 0.025, 0.164, 0.14, 0.196],
    [cy + 0.045, 0.112, 0.112, 0.142],
    [cy + 0.068, 0.092, 0.096, 0.108],
  ]);
  // A high collar behind and beside the neck.
  trunk(
    m,
    [
      [cy + 0.05, 0.082, 0.1, 0.1],
      [cy + 0.075, 0.09, 0.118, 0.118],
      [cy + 0.112, 0.072, 0.128, 0.122],
      [cy + 0.12, 0.066, 0.118, 0.112],
    ],
    { paint: DEEP, sides: 8 },
  );
  heart(m, B.chest, [0.168, mix(mid, cy, 0.62), 0], [1, 0.12, 0], 0.036);
  for (const z of [1, -1]) {
    // Ribs of pale crystal sweeping from the heart stone up to the shoulders.
    shard(m, B.chest, [0.158, mix(mid, cy, 0.68), 0.03 * z], [-0.28, 0.55, 0.9 * z], 0.17, 0.015);
    shard(m, B.chest, [0.158, mix(mid, cy, 0.5), 0.03 * z], [-0.5, 0.12, 0.9 * z], 0.14, 0.012);
  }
  // A belt, and pointed plates hanging from it before and behind.
  trunk(m, [
    [py - 0.05, 0.12, 0.11, 0.128, 1],
    [py - 0.036, 0.136, 0.122, 0.142, 1],
    [py - 0.002, 0.134, 0.12, 0.14, 1],
    [py + 0.01, 0.118, 0.108, 0.126, 1],
  ]);
  heart(m, B.pelvis, [0.132, py - 0.02, 0], [1, 0, 0], 0.02);
  for (const [x, long] of [
    [0.112, 0.2],
    [-0.1, 0.18],
  ])
    sleeve(
      m,
      B.pelvis,
      [x, py - 0.035, 0],
      [x * 1.25, py - 0.035 - long, 0],
      [
        [0, 0.018, 0.055],
        [0.1, 0.026, 0.066],
        [0.6, 0.022, 0.05],
        [1, 0.0004],
      ],
      { sides: 6, paint: PLATE },
    );

  for (const s of [j.N, j.F]) {
    const b = (n) => B[n + s.k];
    const z = s.z;
    // Shoulders: a peaked cap over two lames that ride on the arm, and a blade of crystal standing out of it.
    const up = norm([-0.06, 0.72, 0.62 * z]);
    const top = addv(s.shoulder, [0, 0.005, 0.012 * z]);
    sleeve(
      m,
      B.chest,
      addv(top, up, -0.03),
      addv(top, up, 0.13),
      [
        [0, 0.112 * k + 0.012, 0.1 * k + 0.012],
        [0.14, 0.128 * k + 0.012, 0.114 * k + 0.012],
        [0.55, 0.1 * k + 0.008, 0.088 * k + 0.008],
        [1, 0.0004],
      ],
      { sides: 7 },
    );
    shard(m, B.chest, addv(top, up, 0.05), [-0.42, 0.8, 0.5 * z], 0.21, 0.03);
    shard(m, B.chest, addv(addv(top, up, 0.04), [0.045, 0, 0], 1), [0.25, 0.8, 0.6 * z], 0.13, 0.022);
    for (const [t, r] of [
      [0.1, 0.098],
      [0.3, 0.086],
    ])
      sleeve(
        m,
        b('ua'),
        addv(s.shoulder, sub(s.elbow, s.shoulder), t),
        addv(s.shoulder, sub(s.elbow, s.shoulder), t + 0.3),
        [
          [0, r * k],
          [0.7, r * k + 0.012],
          [1, r * k + 0.004],
          [1.02, r * k - 0.012],
        ],
        { sides: 7, paint: t < 0.2 ? PLATE : DEEP },
      );
    // Forearms: a flared guard with a fin swept back past the elbow, and a plate over the knuckles.
    sleeve(
      m,
      b('fa'),
      s.elbow,
      s.hand,
      [
        [0.06, 0.066 * k + 0.004],
        [0.12, 0.09 * k + 0.004],
        [0.42, 0.084 * k + 0.004],
        [0.86, 0.066 * k + 0.004],
        [0.93, 0.052 * k + 0.004],
      ],
      { sides: 7 },
    );
    shard(
      m,
      b('fa'),
      addv(addv(s.elbow, sub(s.hand, s.elbow), 0.3), [-0.04, 0, 0.03 * z]),
      [-0.55, 0.85, 0.25 * z],
      0.2,
      0.026,
    );
    heart(m, b('fa'), addv(addv(s.elbow, sub(s.hand, s.elbow), 0.42), [0.02, 0, 0.072 * k * z]), [0.2, 0, z], 0.016);
    // Legs: a thigh plate, a peaked knee and a ridged greave down to the boot.
    sleeve(
      m,
      b('th'),
      s.hip,
      s.knee,
      [
        [0.12, 0.098 * k, 0.092 * k],
        [0.18, 0.118 * k, 0.108 * k],
        [0.5, 0.112 * k, 0.1 * k],
        [0.8, 0.088 * k, 0.082 * k],
        [0.86, 0.074 * k, 0.07 * k],
      ],
      { sides: 8, paint: DEEP },
    );
    sleeve(
      m,
      b('sh'),
      addv(s.knee, [0.0, 0.005, 0]),
      addv(s.knee, [0.125 * k + 0.01, 0.03, 0]),
      [
        [0, 0.074 * k + 0.004],
        [0.25, 0.086 * k + 0.004],
        [0.6, 0.06 * k],
        [1, 0.0004],
      ],
      { sides: 6, ahead: [0, 1, 0] },
    );
    sleeve(
      m,
      b('sh'),
      s.knee,
      s.ankle,
      [
        [0.14, 0.078 * k, 0.074 * k],
        [0.2, 0.1 * k, 0.09 * k],
        [0.48, 0.1 * k, 0.084 * k],
        [0.86, 0.07 * k, 0.062 * k],
        [0.95, 0.056 * k, 0.05 * k],
      ],
      { sides: 7 },
    );
    const [x, y] = s.ankle;
    // The boot: a pointed toe cap over the instep.
    sleeve(
      m,
      b('ft'),
      [x - 0.01, y - 0.002, s.ankle[2]],
      [x + 0.2, y - 0.03, s.ankle[2]],
      [
        [0, 0.05, 0.056],
        [0.12, 0.058, 0.064],
        [0.6, 0.036, 0.05],
        [1, 0.0004],
      ],
      { sides: 6, ahead: [0, 1, 0] },
    );
  }

  // The helm: a cut dome closed at the cheeks, a slit of light to see through, and a crest running back over it.
  const h = j.head;
  const face = (rows, paint) =>
    loft(
      m,
      rows.map(([y, fore, back, across]) =>
        Array.from({ length: 10 }, (_, q) => {
          const a = (q / 10) * Math.PI * 2;
          const c = Math.cos(a);
          return addv(h, [c * (c > 0 ? fore : back) * R, y * R, Math.sin(a) * across * R]);
        }),
      ),
      () => [B.head, B.head, 1],
      paint,
    );
  face(
    [
      [-0.95, 0.72, 0.62, 0.6],
      [-0.82, 0.92, 0.82, 0.78],
      [-0.12, 1.16, 1.1, 1.08],
      [0.1, 1.12, 1.12, 1.1],
    ],
    (i) => (i === 0 ? RIM : PLATE),
  );
  face(
    [
      [0.06, 1.12, 1.1, 1.08],
      [0.36, 1.1, 1.1, 1.08],
    ],
    (_i, q) => (q <= 1 || q >= 8 ? LIGHT : DEEP),
  );
  face(
    [
      [0.34, 1.16, 1.14, 1.12],
      [0.46, 1.16, 1.14, 1.12],
      [0.86, 0.84, 0.86, 0.8],
      [1.16, 0.02, 0.02, 0.02],
    ],
    (i) => (i === 0 ? RIM : PLATE),
  );
  shard(m, B.head, addv(h, [R * 0.62, R * 0.72, 0]), [-0.35, 1, 0], R * 1.5, R * 0.24);
  shard(m, B.head, addv(h, [R * 0.05, R * 1.0, 0]), [-0.55, 0.9, 0], R * 1.45, R * 0.22);
  shard(m, B.head, addv(h, [-R * 0.5, R * 0.86, 0]), [-0.9, 0.7, 0], R * 1.2, R * 0.18);
}
