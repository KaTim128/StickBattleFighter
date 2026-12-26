/** What a fighter wears: clothes, armour and headgear any of the bodies can put on. Every part hangs on bones from `person.mjs`. */
import { B } from './person.mjs';
import { addv, cap, cross, ell, fbm, lerp3, mix, norm, rgb, smooth, sub } from './solid.mjs';

const lit = (c, k) => c.map((x) => Math.min(1, x * k));
export const tone = (hex) => (Array.isArray(hex) ? hex : rgb(hex));

/** Surfaces. Each is `paint(place) → { colour, mat: [roughness, metal, glow, zone] }`. */
const clothDye = (c) => mix(0.62, 1, smooth(0.5, 0.95, Math.max(...c)));
export const SURFACE = {
  skin: (c) => (p) => ({ colour: lit(c, mix(0.9, 1.08, fbm(p, 14))), mat: [mix(0.5, 0.62, fbm(p, 30)), 0, 0, 0] }),
  // Cloth takes a darker dye: the lit scene is brighter than the drawn one was, and black has to stay black.
  cloth: (c) => (p) => ({
    colour: lit(c, clothDye(c) * mix(0.82, 1.12, fbm([p[0], p[1] * 0.4, p[2]], 26))),
    mat: [0.88, 0, 0, 0],
  }),
  leather: (c) => (p) => ({ colour: lit(c, mix(0.7, 1.2, fbm(p, 34))), mat: [mix(0.42, 0.62, fbm(p, 50)), 0, 0, 0] }),
  plate: (c) => (p) => ({
    colour: lit(c, mix(0.78, 1.35, fbm(p, 24))),
    mat: [mix(0.26, 0.46, fbm(p, 40)), 0.72, 0, 0],
  }),
  steel: (c) => (p) => ({ colour: lit(c, mix(0.9, 1.1, fbm(p, 20))), mat: [0.26, 0.92, 0, 0] }),
  stone: (c) => (p) => ({
    colour: lit(c, mix(0.6, 1.25, fbm(p, 11)) * mix(0.8, 1.1, fbm(p, 44))),
    mat: [0.92, 0, 0, 0],
  }),
  rot: (c) => (p) => ({
    colour: lit(c, mix(0.55, 1.35, smooth(0.3, 0.7, fbm(p, 9)))),
    mat: [mix(0.35, 0.8, fbm(p, 16)), 0, 0, 0],
  }),
  crystal: (c) => (p) => {
    const { tone: t, edge } = facet(p, 0.085);
    const k = mix(0.78, 1.28, t);
    // Pale, faintly blue lines where two cut faces meet.
    const line = smooth(0.006, 0.001, edge) * 0.35;
    return { colour: lit(c, k).map((x, i) => mix(x, [0.62, 0.8, 1][i], line)), mat: [mix(0.1, 0.3, t), 0.3, 0, 0] };
  },
  ink: (c) => (p) => ({ colour: lit(c, mix(0.8, 1.2, fbm(p, 8))), mat: [0.24, 0, 0, 0] }),
  glow: (c) => () => ({ colour: c, mat: [0.5, 0, 0.8, 0] }),
  bone: (c) => (p) => ({ colour: lit(c, mix(0.72, 1.08, fbm(p, 18))), mat: [0.66, 0, 0, 0] }),
};

/** Which cut face of a crystal a point lies on: that face's own `tone` (0..1) and `id`, and how far it is from the `edge` of the next face, metres. */
export function facet(p, size) {
  const q = p.map((x) => x / size);
  const of = q.map(Math.floor);
  let [near, next, tone, id] = [9, 9, 0, ''];
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++)
      for (let k = -1; k <= 1; k++) {
        const c = [of[0] + i, of[1] + j, of[2] + k];
        const r = (n) => {
          const x = Math.sin(c[0] * 127.1 + c[1] * 311.7 + c[2] * 74.7 + n * 53.3) * 43758.5453;
          return x - Math.floor(x);
        };
        const d = Math.hypot(c[0] + r(1) - q[0], c[1] + r(2) - q[1], c[2] + r(3) - q[2]);
        if (d < near) [near, next, tone, id] = [d, near, r(4), c.join()];
        else if (d < next) next = d;
      }
  return { tone, id, edge: ((next - near) / 2) * size };
}

/** The outer skin of a tube round a limb from `a` to `b`, between two shares of its length, with rolled edges and a thin line of `edge`. */
export function shell(m, bone, a, b, [t0, t1], [r0, r1], paint, edge) {
  const d = norm(sub(b, a));
  const L = Math.hypot(...sub(b, a));
  const [y0, y1] = [t0 * L, t1 * L];
  m.lathe(
    bone,
    a,
    d,
    [
      [y0, r0 - 0.014],
      [y0, r0 + 0.003],
      [y0 + 0.007, r0 + 0.009],
      [y0 + 0.022, r0 + 0.009],
      [y0 + 0.029, r0 + 0.002],
      [mix(y0, y1, 0.5), (r0 + r1) / 2 + 0.003],
      [y1 - 0.029, r1 + 0.002],
      [y1 - 0.022, r1 + 0.009],
      [y1 - 0.007, r1 + 0.009],
      [y1, r1 + 0.003],
      [y1, r1 - 0.014],
    ],
    paint,
    { around: 18, worn: true },
  );
  if (edge)
    for (const [y, r] of [
      [y0 + 0.031, r0],
      [y1 - 0.031, r1],
    ])
      m.ring(bone, addv(a, d, y), d, r + 0.004, 0.0042, edge, { around: 18 });
}

/** High heels: a slim pointed shoe sloping down from the heel, on a thin spike. */
export function heels(m, j, paint, heelM) {
  for (const s of [j.N, j.F]) {
    const [x, y, z] = s.ankle;
    const ft = B[`ft${s.k}`];
    const floor = y - Math.max(0.045, heelM);
    m.body(
      [
        cap(ft, [x - 0.012, y + 0.02, z], [x + 0.045, y - 0.012, z], 0.042, 0.034, 0.03),
        cap(ft, [x + 0.045, y - 0.012, z], [x + 0.135, floor + 0.018, z], 0.034, 0.013, 0.02),
        cap(ft, [x - 0.036, y, z], [x - 0.042, floor + 0.006, z], 0.018, 0.0075, 0.012),
      ],
      0.0095,
      paint,
    );
  }
}

export function boots(m, j, paint, sole, k = 1) {
  for (const s of [j.N, j.F]) {
    const [x, y, z] = s.ankle;
    const ft = B[`ft${s.k}`];
    m.body(
      [
        cap(ft, [x - 0.004, y + 0.045, z], [x, y + 0.012, z], 0.05 * k, 0.052 * k, 0.03),
        cap(ft, [x - 0.03, y + 0.004, z], [x + 0.1 * k, y - 0.004, z], 0.048 * k, 0.044 * k, 0.03),
        ell(ft, [x + 0.13 * k, y - 0.008, z], [0.058 * k, 0.04 * k, 0.05 * k], 0.03),
      ],
      0.013,
      paint,
      { clip: (d, _x, yy) => Math.max(d, y - 0.034 - yy) },
    );
    if (!sole) continue;
    const from = m.v.length;
    m.lathe(
      ft,
      [x + 0.05, y - 0.046, z],
      [0, 1, 0],
      [
        [0, 0],
        [0, 0.06 * k],
        [0.018, 0.06 * k],
        [0.018, 0],
      ],
      sole,
      { around: 24 },
    );
    // Drawn out to the length of the boot itself, heel to toe, so it never shows behind the heel.
    const [heel, toe] = [-0.03 - 0.048 * k, 0.188 * k];
    const stretch = (toe - heel) / 2 / (0.06 * k);
    for (let i = from; i < m.v.length; i++) m.v[i][0][0] = x + (heel + toe) / 2 + (m.v[i][0][0] - x - 0.05) * stretch;
  }
}

/** Bare feet: a heel, an arch and toes. */
export function feet(m, j, paint, k = 1) {
  for (const s of [j.N, j.F]) {
    const [x, y, z] = s.ankle;
    const ft = B[`ft${s.k}`];
    const toes = [-0.026, -0.009, 0.008, 0.024].map((o, i) =>
      cap(
        ft,
        [x + 0.11 * k, y - 0.022, z + o * k],
        [x + (0.158 - i * 0.004) * k, y - 0.028, z + o * 1.15 * k],
        0.013 * k,
        0.0115 * k,
        0.008,
      ),
    );
    m.body(
      [
        cap(ft, [x - 0.004, y + 0.03, z], [x - 0.012, y - 0.006, z], 0.04 * k, 0.04 * k, 0.03),
        cap(ft, [x - 0.01, y, z], [x + 0.1 * k, y - 0.02, z], 0.038 * k, 0.03 * k, 0.03),
        ...toes,
      ],
      0.011,
      paint,
      { clip: (d, _x, yy) => Math.max(d, y - 0.044 - yy) },
    );
  }
}

/** Overlapping plates down each shoulder. */
export function shoulderGuards(m, j, paint, edge, k = 1) {
  for (const s of [j.N, j.F])
    for (let i = 0; i < 3; i++) {
      const dir = norm([0, 0.75 - i * 0.55, 0.85 * s.z]);
      const at = addv(s.shoulder, [0, -1, 0], i * 0.036 * k);
      const r = (0.096 - i * 0.006) * k;
      const on = i === 0 ? B.chest : B[`ua${s.k}`];
      // It lies on the shoulder, inside the arm's own outline.
      m.ball(on, at, r, paint, { dir, from: 0.64, rows: 7, around: 20, group: 'trim' });
      if (i === 0 && edge) m.ring(on, addv(at, dir, Math.cos(0.8) * r), dir, Math.sin(0.8) * (r + 0.001), 0.0045, edge);
    }
}

export function kneeGuards(m, j, paint, edge, k = 1) {
  for (const s of [j.N, j.F]) {
    m.ball(B[`sh${s.k}`], addv(s.knee, [0.014, 0, 0]), 0.062 * k, paint, {
      dir: [1, 0, 0],
      from: 0.45,
      rows: 8,
      around: 18,
    });
    if (edge) m.ring(B[`sh${s.k}`], addv(s.knee, [0.014 + 0.053 * k, 0, 0]), [1, 0, 0], 0.036 * k, 0.005, edge);
  }
}

export function belt(m, j, paint, buckle, k = 1, tall = 0.046) {
  const y = j.pelvis[1] + 0.03;
  m.lathe(
    B.pelvis,
    [0, y, 0],
    [0, 1, 0],
    [
      [0, 0.1 * k],
      [0, 0.114 * k],
      [0.007, 0.121 * k],
      [tall * 0.8, 0.12 * k],
      [tall, 0.112 * k],
      [tall, 0.092 * k],
    ],
    paint,
    { around: 30, squash: 1.06 },
  );
  if (buckle)
    m.ball(B.pelvis, [0.112 * k, y + tall / 2, 0], 0.028, buckle, {
      dir: [1, 0, 0],
      from: 0.5,
      group: 'trim',
      rows: 5,
      around: 14,
    });
}

export const hangs = (_u, _v, p) => {
  const n = smooth(-0.13, 0.13, p[0]);
  return [B.clA, B.clB, n];
};

/**
 * Cloth from the waist round both legs. `open` leaves a gap in front (radians each side of straight ahead): a coat. `torn` makes a ragged hem, `trim` a
 * coloured one.
 */
export function skirt(
  m,
  j,
  paint,
  { to = 0.1, flare = 0.27, short = false, open = 0, torn = 0, trim, k = 1, top = 0.05, folds = 9, depth = 0.09 } = {},
) {
  const y0 = j.pelvis[1] + top;
  const [a0, a1] = [open, Math.PI * 2 - open];
  const tear = (a) => (Math.abs(((a * 4.3) % 1) - 0.5) + Math.abs(((a * 2.1 + 0.3) % 1) - 0.5)) * torn;
  const at = (u, v) => {
    const a = mix(a0, a1, v);
    const drop = u * (y0 - to - tear(a));
    const fold = 1 + Math.cos(a * folds) * depth * u;
    // It falls straight from the hips, only as wide as the legs under it need.
    const rx = mix(0.124 * k, flare, u ** 0.62) * fold;
    const rz = mix(0.15 * k, short ? flare : Math.max(0.235 * k ** 0.5, flare), Math.min(1, u * 4.5) ** 0.7) * fold;
    return [Math.cos(a) * rx - u * 0.015, y0 - drop, Math.sin(a) * rz];
  };
  m.sheet(
    at,
    16,
    44,
    hangs,
    (p, n, u, v) =>
      trim && u > 0.945 ? trim(p) : trim && open && (v < 0.02 || v > 0.98) ? trim(p) : paint(p, n, u, v),
    {
      flip: true,
    },
  );
  return at;
}

/** Cloth down the back from the shoulders. `lining` colours the side seen from the front, `hem` its edges (the lining's own colour if left out). */
export function cape(
  m,
  j,
  paint,
  { to = 0.12, wide = 1.25, flare = 0.34, lining, hem = lining, torn = 0, k = 1 } = {},
) {
  const y0 = j.chest[1] + 0.045;
  const tear = (v) => (Math.abs(((v * 7.3) % 1) - 0.5) + Math.abs(((v * 4.1 + 0.3) % 1) - 0.5)) * torn;
  const at = (out) => (u, v) => {
    const a = Math.PI + (v - 0.5) * 2 * wide;
    const r = mix(0.155 * k, flare, u ** 0.9) * (1 + Math.cos(v * 25) * 0.06 * u);
    return [
      Math.cos(a) * (r + out) * 0.95 - 0.02 - u * 0.05,
      y0 - u * (y0 - to - tear(v)),
      Math.sin(a) * (r + out) * 1.12,
    ];
  };
  const hang = (u) => (u < 0.1 ? [B.chest, B.cape, 1 - u * 5] : [B.cape, B.cape, 1]);
  const edge = (p, n, u, v) => (hem && (u > 0.95 || v < 0.04 || v > 0.96) ? hem(p) : paint(p, n, u, v));
  m.sheet(at(0), 16, 30, hang, edge, { flip: true });
  if (lining) m.sheet(at(-0.012), 16, 30, hang, lining, { group: 'trim' });
}

/**
 * How a hood is cut. All sit close round the head: `peak` is the height of its point (kept low), `slack` metres of cloth sag back off the crown, `arch`
 * draws the top of the opening up and forward to a point, `flare` pushes the cheeks of the opening out, `narrow` pinches it, `loose` is the depth of its
 * folds. `panels` hoods are stiff cloth in flat panels with a lit line along the creases (the main menu's art). The cloth goes on over the shoulders as a
 * mantle `drape` wide and `fall` long, `torn` along its hem.
 */
const HOODS = {
  /** Shroud's: tight and sharp. */
  assassin: {
    r: 1.2,
    peak: 0.075,
    slack: 0.03,
    arch: 0.05,
    flare: 0.012,
    narrow: 0,
    loose: 0,
    panels: true,
    drape: 0.165,
    fall: 0.045,
    torn: 0,
  },
  /** Necro's: deep and heavy, wide at the cheeks, a torn cape under it. */
  necromancer: {
    r: 1.27,
    peak: 0.075,
    slack: 0.045,
    arch: 0.045,
    flare: 0.045,
    narrow: 0,
    loose: 0,
    panels: true,
    drape: 0.225,
    fall: 0.12,
    torn: 0.09,
  },
  /** Hexon's: compact and sharply peaked, a gilt edge round it and on the mantle's points. */
  warlock: {
    r: 1.2,
    peak: 0.06,
    slack: 0.03,
    arch: 0.06,
    flare: 0.02,
    narrow: 0.04,
    loose: 0,
    panels: true,
    // It ends at the collar: his shoulder plates are the layer outside it, and the two never share a place (owner, 26/12/2026).
    drape: 0.128,
    fall: 0.012,
    torn: 0.03,
  },
  /** The Sorcerer's court robes: smooth and full, a band of gold over the crown and round a neat capelet. */
  regal: {
    r: 1.17,
    peak: 0,
    slack: 0.05,
    arch: 0.035,
    flare: 0,
    narrow: 0.05,
    loose: 0,
    panels: false,
    drape: 0.2,
    fall: 0.085,
    torn: 0,
  },
};

/** Where a hood of flat panels is folded, from its opening to the nape. */
const FOLDS = [0, 0.2, 0.46, 0.72, 1];

/** No light reaches it: drawn in its own near-black whatever shines on it. */
const HOLLOW = () => ({ colour: [0.006, 0.004, 0.012], mat: [1, 0, 0.8, 0] });

/** A hood: an open shell round the head with a deep dark inside. `rim` edges the opening; `band` (if any) runs over the crown and round the mantle's hem. */
export function hood(m, j, paint, rim, { cut = 'regal', headRadius = 0.15, wide = 0.8, band } = {}) {
  const k = HOODS[cut];
  const c = j.head;
  const r = headRadius * k.r;
  const jag = (v) => Math.abs(((v * 11) % 1) - 0.5) + Math.abs(((v * 7 + 0.4) % 1) - 0.5) - 0.5;
  // From the edge of the opening (in front) round to the back, where the crown sags into its fold.
  const at = (grow) => (u, v) => {
    const th = mix(wide, Math.PI, u);
    const a = v * Math.PI * 2;
    const up = Math.sin(th) * Math.cos(a);
    const back = -Math.cos(th);
    const front = (1 - u) ** 3;
    const top = Math.max(0, Math.cos(a));
    const q = r + grow;
    const fold = Math.max(0, up + 0.25) ** 1.5 * Math.max(0, back) ** 2 * k.slack;
    // (The lining stays well under the point.)
    const point = k.peak * (1 + grow * 25) * top ** 5 * Math.exp(-(((th - 1.8) / 0.55) ** 2));
    const arch = front * top ** 4 * k.arch;
    const cheek =
      front *
      Math.max(0, Math.cos(Math.abs(Math.sin(a) < 0 ? a - Math.PI * 1.42 : a - Math.PI * 0.58) * 1.6)) ** 2 *
      k.flare;
    return [
      c[0] - back * q * 1.04 - fold * 2.2 + arch * 0.7 - point * 0.35 + cheek * 0.4,
      c[1] + up * q * 1.04 - fold * 0.5 + point + arch * (k.panels ? 0.6 : 0.3),
      c[2] + Math.sin(th) * Math.sin(a) * q * (1 - k.narrow * (1 - u)) + Math.sign(Math.sin(a)) * cheek,
    ];
  };
  const on = () => [B.head, B.head, 1];
  const crown = (p, n, u, v) => (band && Math.cos(v * Math.PI * 2) > 0.975 ? band(p) : paint(p, n, u, v));
  // Under flat panels lies a shell folded the same way: it carries the outline.
  const folded = (grow) => (u, v) => {
    const f = u * (FOLDS.length - 1);
    const i = Math.min(FOLDS.length - 2, Math.floor(f));
    return at(grow)(mix(FOLDS[i], FOLDS[i + 1], f - i), v);
  };
  if (k.panels) m.sheet(folded(-0.002), FOLDS.length - 1, 10, on, paint);
  else m.sheet(at(0), 16, 48, on, crown);
  m.sheet(k.panels ? folded(-0.024) : at(-0.014), 12, 30, on, HOLLOW, { group: 'trim', flip: true });
  if (k.panels) {
    panels(m, at(0), FOLDS, 10, on(), paint);
    // The creases catch the light: over the crown to the point, and from the point down either side.
    const crease = (pts) =>
      tube(
        m,
        () => B.head,
        pts.map(([u, v]) => at(0.001)(u, v)),
        0.0042,
        rim ?? paint,
        'trim',
        6,
      );
    crease([
      [0, 0],
      [0.2, 0],
      [0.46, 0],
      [0.72, 0],
    ]);
    for (const z of [1, 9])
      crease([
        [0.46, 0],
        [0.46, z / 10],
        [0.72, (z === 1 ? 2 : 8) / 10],
      ]);
  }
  // The opening's rolled edge.
  const n = k.panels ? 10 : 48;
  const ring = Array.from({ length: n + 1 }, (_, i) => at(k.panels ? 0 : -0.005)(0, i / n));
  tube(m, () => B.head, ring, cut === 'regal' ? 0.0125 : 0.009, rim ?? paint, 'trim');
  // The mantle over the shoulders.
  const mantle = (u, v) => {
    const a = v * Math.PI * 2;
    const q = mix(headRadius * 0.89, k.drape, u ** 0.7) * (1 + (k.panels ? 0.05 : 0) * Math.sin(a * 8) * u);
    return [
      Math.cos(a) * q * 0.85 - 0.01,
      mix(c[1] - headRadius * 0.86, j.chest[1] - 0.02 - k.fall + Math.abs(Math.sin(a)) * k.fall * 0.3, u) -
        k.torn * u * jag(v),
      Math.sin(a) * q * mix(1, 1.25, u),
    ];
  };
  m.sheet(
    mantle,
    9,
    48,
    (u) => [B.chest, B.head, 0.35 + 0.65 * u],
    (p, n, u, v) => (u > 0.9 && (band ?? (k.torn && rim)) ? (band ?? rim)(p) : paint(p, n, u, v)),
    { flip: true },
  );
  // The clasp at the throat.
  if (k.panels && rim)
    m.ball(B.chest, addv(mantle(0.35, 0), [0.012, 0, 0]), 0.024, rim, { group: 'trim', rows: 4, around: 4 });
}

/** A surface folded into flat panels, each lit as one plane: `rows` down it (u), `around` across it. Sits over a smooth shell that carries the outline. */
function panels(m, at, rows, around, hang, paint) {
  const middle = at(0.5, 0.25).map((x, i) => (x + at(0.5, 0.75)[i]) / 2);
  for (let i = 0; i < rows.length - 1; i++)
    for (let s = 0; s < around; s++) {
      const q = [
        at(rows[i], s / around),
        at(rows[i], (s + 1) / around),
        at(rows[i + 1], (s + 1) / around),
        at(rows[i + 1], s / around),
      ];
      for (const tri of [
        [q[0], q[1], q[2]],
        [q[0], q[2], q[3]],
      ]) {
        const face = cross(sub(tri[1], tri[0]), sub(tri[2], tri[0]));
        if (Math.hypot(...face) < 1e-7) continue;
        let n = norm(face);
        const out = sub(tri[0], middle);
        if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) n = n.map((x) => -x);
        m.groups.trim.push(
          ...tri.map((p) => {
            const { colour, mat } = paint(p, n, 0.5, 0.5);
            return m.push(p, n, colour, mat, hang);
          }),
        );
      }
    }
}

/** A round tube through `points` (hair, horns, straps); `r` may be a function of how far along (0..1). */
export function tube(m, bone, points, r, paint, group = 'solid', sides = 8) {
  const N = points.length - 1;
  let u = null;
  const rows = points.map((p, i) => {
    const d = norm(sub(points[Math.min(N, i + 1)], points[Math.max(0, i - 1)]));
    // The first ring's direction is carried along, so a tube never twists where it turns upright.
    const from = u ?? (Math.abs(d[1]) < 0.9 ? cross(d, [0, 1, 0]) : cross(d, [1, 0, 0]));
    u = norm(addv(from, d, -(from[0] * d[0] + from[1] * d[1] + from[2] * d[2])));
    const [side, w] = [u, cross(d, u)];
    const q = typeof r === 'function' ? r(i / N) : r;
    const hang = bone(i / N);
    return Array.from({ length: sides + 1 }, (_, s) => {
      const a = (s / sides) * Math.PI * 2;
      const n = addv([side[0] * Math.cos(a), side[1] * Math.cos(a), side[2] * Math.cos(a)], w, Math.sin(a));
      const at = addv(p, n, q);
      const { colour, mat } = paint(at, n, i / N);
      return m.push(at, n, colour, mat, Array.isArray(hang) ? hang : [hang, hang, 1]);
    });
  });
  for (let i = 0; i < N; i++)
    for (let s = 0; s < sides; s++)
      m.groups[group].push(
        rows[i][s],
        rows[i + 1][s],
        rows[i][s + 1],
        rows[i][s + 1],
        rows[i + 1][s],
        rows[i + 1][s + 1],
      );
}

/** A curved line from `a` through `via` to `b`. */
export const arc = (a, via, b, n = 10) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    return lerp3(lerp3(a, via, t), lerp3(via, b, t), t);
  });

/** A feather or a leaf-shaped blade: flat, ridged down the middle, from `a` toward `b`. `side` is its width direction. */
export function feather(m, bone, a, b, width, side, paint, group = 'solid') {
  const s = norm(side);
  const d = sub(b, a);
  const n = norm(cross(d, s));
  const at = (u, v) => {
    const w = (v - 0.5) * 2;
    const q = width * Math.sin(Math.PI * Math.min(1, 0.12 + u * 0.88)) ** 0.6;
    return addv(addv(addv(a, d, u), s, w * q), n, (1 - Math.abs(w)) * width * 0.22 + Math.sin(u * 2.4) * width * 0.35);
  };
  m.sheet(at, 7, 4, () => [bone, bone, 1], paint, { group });
}

/** Horns, spikes and crown points: a cone that bends from `a` toward `b`. */
export const spike = (m, bone, a, via, b, r, paint, group = 'solid') =>
  tube(
    m,
    () => bone,
    arc(a, via, b, 9),
    (t) => r * (1 - t) ** 0.8 + 0.0012,
    paint,
    group,
  );
