/** The Spiritual Monk's robe, beads and sandals, and the plate of the jade spirits he calls (their art: `docs/references/spiritual-monk`). */
import { arc, skirt, spike, tone, tube } from './parts.mjs';
import { B } from './person.mjs';
import { addv, cap, ell, lerp3, mix, norm, smooth, sub } from './solid.mjs';

/** Where the trunk's own surface lies at a height, `a` radians round from straight ahead. */
export function round(parts, y, a, out = 0) {
  const d = [Math.cos(a), 0, Math.sin(a)];
  let r = 0.05;
  for (const q of parts) {
    if (q.p) {
      const h = (y - q.p[1]) / q.r[1];
      if (Math.abs(h) >= 1) continue;
      const w = Math.sqrt(1 - h * h);
      const c = q.p[0] * d[0] + q.p[2] * d[2];
      r = Math.max(r, c + w / Math.hypot(d[0] / q.r[0], d[2] / q.r[2]));
    } else if (y <= Math.max(q.a[1], q.b[1]) + 0.02 && y >= Math.min(q.a[1], q.b[1]) - 0.02)
      r = Math.max(r, Math.max(q.ra, q.rb) + q.a[0] * d[0]);
  }
  return [d[0] * (r + out), y, d[2] * (r + out)];
}

/** One band of a wrapped front, from a shoulder down to the other hip: `from` and `to` are where it lies round the body, radians from straight ahead. */
export function wrapFront(m, j, trunk, [from, to], out, half, paint) {
  const [cy, py] = [j.chest[1], j.pelvis[1]];
  const at = (u, v) => {
    const y = mix(cy + 0.075, py + 0.07, u);
    const a = mix(from, to, u ** 0.8) + (v - 0.5) * 2 * half;
    return round(trunk, y, a, out + 0.004 * Math.cos((v - 0.5) * 3));
  };
  m.sheet(at, 18, 5, (u) => [B.chest, B.pelvis, 1 - smooth(0.5, 1, u)], paint, { flip: true });
}

/** Round beads on a cord through `points`, evenly spaced. */
function beads(m, bone, points, r, paint, every = 1) {
  points.forEach((p, i) => {
    if (i % every === 0) m.ball(bone, p, r, paint, { group: 'trim', rows: 7, around: 10 });
  });
}

/** The monk's dress over his bare, trained body: a wrapped green tunic open at the throat, short sleeves, a gilt sash, beads, wrapped shins and sandals. */
export function monkDress(m, j, w, S, k, trunk) {
  const [robe, dark, gold, inner, wood, wrap, sole] = [
    S.cloth(tone(w.robe)),
    S.cloth(tone(w.robeShade)),
    S.steel(tone(w.trim)),
    S.cloth(tone(w.inner)),
    S.leather(tone(w.bead)),
    S.cloth(tone(w.wrap)),
    S.leather(tone(w.sandal)),
  ];
  const [cy, py] = [j.chest[1], j.pelvis[1]];
  // The tunic's short skirt over the hips, slit in front, so that his folded legs are never lost under it.
  skirt(m, j, (p, n, _u, v) => (Math.sin(v * 58) > 0.55 ? dark : robe)(p, n), {
    to: py - 0.12,
    flare: 0.165,
    open: 0.6,
    trim: gold,
    k: k * 1.03,
    folds: 8,
    depth: 0.08,
  });
  // One long panel before him and a broader one behind: they hang straight from the sash, whether he stands or sits in the air.
  for (const [side, len, half] of [
    [1, 0.4, 0.085],
    [-1, 0.44, 0.15],
  ]) {
    const at = (u, v) => {
      const x = (v - 0.5) * 2;
      return [
        side * ((side > 0 ? 0.142 : 0.128) * k + u * 0.05 + Math.sin(u * 5 + 1) * 0.008) - side * x * x * 0.03,
        py + 0.05 - u * (len + (1 - Math.abs(x)) * 0.05),
        x * half * mix(0.85, 1.12, u) * k,
      ];
    };
    const mark = (u, v) => Math.abs(Math.hypot((v - 0.5) * 2 * half * 1.1, (u - 0.7) * len) - 0.04) < 0.008;
    m.sheet(
      at,
      22,
      17,
      (u) => [B.pelvis, side > 0 ? B.clA : B.clB, 1 - u * 0.3],
      (p, n, u, v) => (u > 0.93 || v < 0.08 || v > 0.92 || mark(u, v) ? gold : u > 0.86 ? dark : robe)(p, n),
      { flip: side > 0 },
    );
  }
  // A light stole that never settles: it stands in a loop behind his head and its ends float out past his arms.
  const loop = [
    [-0.34, -0.42, 0.52],
    [-0.2, -0.26, 0.42],
    [-0.15, -0.02, 0.35],
    [-0.2, 0.2, 0.3],
    [-0.23, 0.36, 0.16],
    [-0.235, 0.4, 0],
    [-0.23, 0.36, -0.16],
    [-0.2, 0.2, -0.3],
    [-0.15, -0.02, -0.35],
    [-0.2, -0.26, -0.42],
    [-0.34, -0.42, -0.52],
  ];
  const along = (u) => {
    const f = Math.min(loop.length - 1.001, u * (loop.length - 1));
    const [i, t] = [Math.floor(f), f % 1];
    const [a, b, c, d] = [loop[Math.max(0, i - 1)], loop[i], loop[i + 1], loop[Math.min(loop.length - 1, i + 2)]];
    return b.map(
      (_, n) =>
        0.5 *
        (2 * b[n] +
          (c[n] - a[n]) * t +
          (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t +
          (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t ** 3),
    );
  };
  m.sheet(
    (u, v) => {
      const [x, y, z] = along(u);
      const wide = 0.034 + 0.035 * Math.abs(u - 0.5) * 2;
      const lean = Math.sin(u * 9) * 0.6;
      return [
        x + (v - 0.5) * 2 * wide * Math.cos(lean),
        cy + y + (v - 0.5) * 2 * wide * Math.sin(lean) * 0.6 + (v - 0.5) * wide,
        z,
      ];
    },
    64,
    4,
    (u) => [B.chest, B.cape, 1 - Math.abs(u - 0.5) * 1.1],
    (p, n, u, v) => (v < 0.13 || v > 0.87 || u < 0.02 || u > 0.98 ? gold : Math.sin(u * 70) > 0.8 ? dark : robe)(p, n),
    { flip: true },
  );
  // Its two fronts cross over the chest: a broad band of white, then the gilt edge, running from each shoulder to the other hip.
  const across = (from, to, out, half, paint, edge) =>
    wrapFront(m, j, trunk, [from, to], out, half, (p, n, _u, v) =>
      (edge && (v < 0.24 || v > 0.76) ? gold : paint)(p, n),
    );
  across(-0.86, 0.62, 0.011, 0.17, inner, false);
  across(-1.12, 0.36, 0.016, 0.19, robe, true);
  across(0.86, -0.62, 0.017, 0.17, inner, false);
  across(1.12, -0.36, 0.022, 0.19, robe, true);
  // A stole over the shoulders and down the back, so the tunic has a collar from behind.
  const collar = arc([0.05, cy + 0.075, 0.11 * k], [-0.17 * k, cy + 0.135, 0], [0.05, cy + 0.075, -0.11 * k], 14);
  tube(m, () => B.chest, collar, 0.024 * k, inner, 'solid', 8);
  tube(
    m,
    () => B.chest,
    collar.map((p) => addv(p, [p[0] * 0.12, -0.026, p[2] * 0.12])),
    0.022 * k,
    gold,
    'solid',
    8,
  );
  // The sash, knotted in front, with two long tails.
  const sashY = py + 0.045;
  m.lathe(
    B.pelvis,
    [0, sashY, 0],
    [0, 1, 0],
    [
      [-0.004, 0.105 * k],
      [0, 0.126 * k],
      [0.03, 0.132 * k],
      [0.062, 0.125 * k],
      [0.066, 0.1 * k],
    ],
    gold,
    { around: 30, squash: 1.08 },
  );
  m.ball(B.pelvis, [0.137 * k, sashY + 0.03, 0.02], 0.03, robe, { rows: 8, around: 12 });
  for (const [z, len, out] of [
    [0.034, 0.4, 0.03],
    [-0.012, 0.31, 0.022],
  ]) {
    const at = (u, v) => [
      0.13 * k + out + u * 0.075 + 0.012 * Math.sin(u * 5),
      sashY + 0.02 - u * len,
      z + (v - 0.5) * mix(0.045, 0.075, u) + u * z * 0.8,
    ];
    m.sheet(
      at,
      10,
      3,
      (u) => [B.pelvis, B.clA, 1 - u * 0.9],
      (p, n, u, v) => (u > 0.9 || v < 0.1 || v > 0.9 ? gold : robe)(p, n),
      { flip: true },
    );
  }
  for (const s of [j.N, j.F]) {
    // Wide short sleeves with a gilt cuff over the white one.
    const ua = B[`ua${s.k}`];
    const dir = norm(sub(s.elbow, s.shoulder));
    const L = Math.hypot(...sub(s.elbow, s.shoulder));
    const sleeve = (from, to, r0, r1, paint) =>
      m.lathe(
        ua,
        s.shoulder,
        dir,
        [
          [from * L, r0 - 0.03],
          [from * L, r0],
          [mix(from, to, 0.5) * L, mix(r0, r1, 0.6)],
          [to * L, r1],
          [to * L, r1 - 0.022],
        ],
        paint,
        { around: 22 },
      );
    m.ball(B.chest, addv(s.shoulder, [0, 0.004, 0]), 0.088 * k, robe, {
      dir: norm([0, 0.8, 0.7 * s.z]),
      from: 0.1,
      rows: 9,
      around: 20,
    });
    sleeve(0.0, 0.66, 0.083 * k, 0.1 * k, robe);
    sleeve(0.6, 0.72, 0.097 * k, 0.094 * k, inner);
    m.ring(ua, addv(s.shoulder, dir, 0.645 * L), dir, 0.099 * k, 0.0085, gold, { around: 24 });
    // Prayer beads round the wrist.
    const fa = B[`fa${s.k}`];
    const at = lerp3(s.elbow, s.hand, 0.86);
    beads(
      m,
      fa,
      Array.from({ length: 10 }, (_, i) => {
        const a = (i / 10) * Math.PI * 2;
        return addv(at, [Math.cos(a) * 0.05 * k, 0.004 * Math.sin(a), Math.sin(a) * 0.05 * k]);
      }),
      0.0165,
      wood,
    );
    // Cloth wound round the shins, and the sandals' straps.
    const sh = B[`sh${s.k}`];
    const shin = sub(s.ankle, s.knee);
    for (let i = 0; i < 6; i++) {
      const t = 0.3 + i * 0.112;
      m.ring(
        sh,
        addv(s.knee, shin, t),
        norm([i % 2 ? 0.22 : -0.18, 1, 0.1]),
        mix(0.068, 0.05, (t - 0.3) / 0.6) * k,
        0.021,
        wrap,
        {
          group: 'solid',
          around: 20,
        },
      );
    }
    const [x, y, z] = s.ankle;
    const ft = B[`ft${s.k}`];
    m.body([cap(ft, [x - 0.045, y - 0.05, z], [x + 0.15, y - 0.05, z], 0.056, 0.056, 0.02)], 0.0105, sole, {
      clip: (d, _x, yy) => Math.max(d, Math.abs(yy - (y - 0.048)) - 0.013),
    });
    for (const [a, b] of [
      [0.095, 0.06],
      [0.04, 0.055],
    ])
      tube(
        m,
        () => ft,
        arc([x + a, y - 0.045, z - 0.058], [x + a - 0.03, y + b, z], [x + a, y - 0.045, z + 0.058], 8),
        0.0105,
        sole,
      );
  }
  // The long string of beads lying on his chest, a large one with a tassel at the bottom.
  const string = Array.from({ length: 27 }, (_, i) => {
    const t = i / 26;
    const a = mix(1.35, -1.35, t);
    const low = Math.sin(t * Math.PI) ** 1.3;
    return round(trunk, cy + 0.085 - 0.21 * low, a * (1 - low * 0.45), 0.034);
  });
  beads(m, B.chest, string, 0.0225, wood);
  const low = addv(string[13], [0.012, -0.04, 0]);
  m.ball(B.chest, low, 0.031, wood, { rows: 9, around: 14 });
  m.ring(B.chest, addv(low, [0.002, -0.03, 0]), [0, 1, 0], 0.012, 0.006, gold);
  tube(
    m,
    () => B.chest,
    [addv(low, [0, -0.03, 0]), addv(low, [0.006, -0.1, 0])],
    (t) => 0.012 + 0.008 * t,
    robe,
    'trim',
    7,
  );
}

/**
 * A spirit knight's plate over a big body. `horned` gives him the helm of the celestial: horns and a crown. `heavy` makes the plates deeper (the
 * guardian).
 */
export function jadePlate(m, j, w, S, k, bones) {
  const [plate, deep, edge, cloth, light] = [w.plate, w.deep, w.edge, w.cloth, w.light].map((c, i) =>
    (i < 3 ? S.plate : i === 3 ? S.cloth : S.glow)(tone(c)),
  );
  const big = w.heavy ? 1.12 : 1;
  const [cy, py] = [j.chest[1], j.pelvis[1]];
  // The breastplate: a deep chest with a keel, a waist of overlapping hoops.
  m.body(
    [
      ell(B.chest, [0.018, cy - 0.075, 0], [0.158 * k * big, 0.15, 0.192 * k * big], 0.05),
      ell(B.chest, [0.1 * k, cy - 0.06, 0], [0.085 * k * big, 0.11, 0.085], 0.05),
      cap(B.chest, [0, cy + 0.04, -0.14 * k], [0, cy + 0.04, 0.14 * k], 0.07 * k, 0.07 * k, 0.05),
    ],
    0.0165,
    (p, n) => (Math.abs(p[2]) < 0.009 && p[0] > 0.1 ? edge : p[1] < cy - 0.19 ? edge : plate)(p, n),
  );
  for (let i = 0; i < 3; i++)
    m.lathe(
      i < 1 ? B.chest : B.pelvis,
      [0, cy - 0.2 - i * 0.062, 0],
      [0, -1, 0],
      [
        [0, 0.09 * k],
        [0, (0.137 - i * 0.004) * k * big],
        [0.05, (0.146 - i * 0.004) * k * big],
        [0.066, (0.142 - i * 0.004) * k * big],
        [0.066, 0.09 * k],
      ],
      i % 2 ? deep : plate,
      { around: 28, squash: 1.1 },
    );
  // The collar round his neck.
  m.lathe(
    B.chest,
    [0.01, cy + 0.075, 0],
    [0.12, 1, 0],
    [
      [-0.01, 0.14 * k],
      [0.012, 0.142 * k],
      [0.05, 0.108 * k],
      [0.075, 0.112 * k],
      [0.075, 0.09 * k],
    ],
    edge,
    { around: 26 },
  );
  // A belt, and plates over the hips under it.
  m.lathe(
    B.pelvis,
    [0, py + 0.015, 0],
    [0, 1, 0],
    [
      [0, 0.1 * k],
      [0, 0.155 * k * big],
      [0.05, 0.155 * k * big],
      [0.05, 0.1 * k],
    ],
    edge,
    { around: 30, squash: 1.1 },
  );
  m.ball(B.pelvis, [0.16 * k * big, py + 0.04, 0], 0.036, light, { group: 'trim', rows: 8, around: 14 });
  for (const s of [j.N, j.F])
    for (let i = 0; i < 2; i++) {
      const at = (u, v) => {
        const a = s.z * (0.62 + (v - 0.5) * 1.05 + i * 0.95);
        const r = (0.155 + u * 0.075) * k * big;
        const point = (1 - Math.abs(v - 0.5) * 2) * 0.05;
        return [Math.cos(a) * r, py + 0.02 - u * (0.2 + point), Math.sin(a) * r * 1.12];
      };
      m.sheet(
        at,
        8,
        8,
        (u) => [B.pelvis, B[`th${s.k}`], 1 - u * 0.75],
        (p, n, u, v) => (u > 0.86 || v < 0.1 || v > 0.9 ? edge : plate)(p, n),
        { flip: s.z > 0 },
      );
    }
  // The tabard hanging before and behind, with a bright border and a stem of light down the middle.
  for (const back of [0, 1]) {
    const len = w.horned ? 0.62 : 0.52;
    const at = (u, v) => {
      const x = (v - 0.5) * 2;
      const tear = back ? 0.06 * Math.abs(Math.sin(v * 9)) : 0;
      return [
        (back ? -1 : 1) * (0.158 * k * big + 0.012 + u * 0.09),
        py + 0.02 - u * (len + (1 - Math.abs(x)) * 0.09 - tear),
        x * mix(0.085, 0.12, u) * k,
      ];
    };
    m.sheet(
      at,
      14,
      9,
      (u) => [B.pelvis, back ? B.clB : B.clA, 1 - u * 0.85],
      (p, n, u, v) =>
        (Math.abs(v - 0.5) < 0.05 && u > 0.12 && u < 0.86 ? light : u > 0.92 || v < 0.1 || v > 0.9 ? edge : cloth)(
          p,
          n,
        ),
      { flip: !back },
    );
  }
  for (const s of [j.N, j.F]) {
    const [ua, fa, sh] = ['ua', 'fa', 'sh'].map((b) => B[b + s.k]);
    // Three broad plates down each shoulder, the top one standing up as a guard for the neck.
    for (let i = 0; i < 3; i++) {
      const r = (0.15 - i * 0.016) * k * big;
      const dir = norm([0.06, 0.8 - i * 0.42, 0.85 * s.z]);
      const at = addv(s.shoulder, [0, 0.012 - i * 0.052, 0.014 * s.z]);
      m.ball(i ? ua : B.chest, at, r, i % 2 ? deep : plate, { dir, from: 0.3, rows: 9, around: 24 });
      m.ring(i ? ua : B.chest, addv(at, dir, Math.cos(1.22) * r), dir, Math.sin(1.22) * r, 0.0085, edge, {
        around: 28,
      });
    }
    if (w.horned)
      spike(
        m,
        B.chest,
        addv(s.shoulder, [0, 0.12, 0.05 * s.z]),
        addv(s.shoulder, [-0.02, 0.24, 0.1 * s.z]),
        addv(s.shoulder, [-0.06, 0.34, 0.2 * s.z]),
        0.045,
        edge,
      );
    // Gauntlets and greaves: a tapering tube with a flared cuff, a pointed guard at the elbow and the knee.
    const tubeOf = (bone, a, b, t0, t1, r0, r1) => {
      const d = norm(sub(b, a));
      const L = Math.hypot(...sub(b, a));
      m.lathe(
        bone,
        addv(a, d, t0 * L),
        d,
        [
          [0, r0 - 0.02],
          [0, r0 + 0.02],
          [0.02, r0 + 0.018],
          [0.034, r0 + 0.002],
          [(t1 - t0) * L - 0.02, r1],
          [(t1 - t0) * L, r1 + 0.007],
          [(t1 - t0) * L, r1 - 0.02],
        ],
        plate,
        { around: 22 },
      );
      m.ring(bone, addv(a, d, (t0 + 0.09) * L), d, r0 + 0.007, 0.006, edge, { around: 24 });
    };
    tubeOf(fa, s.elbow, s.hand, 0.18, 0.92, 0.074 * k * big, 0.057 * k * big);
    tubeOf(sh, s.knee, s.ankle, 0.14, 0.95, 0.09 * k * big, 0.066 * k * big);
    for (const [bone, at, r] of [
      [fa, addv(s.elbow, [-0.016, 0, 0]), 0.066],
      [sh, addv(s.knee, [0.02, 0.01, 0]), 0.085],
    ]) {
      const dir = bone === fa ? [-1, 0.1, 0] : [1, 0.1, 0];
      m.ball(bone, at, r * k * big, plate, { dir, from: 0.2, rows: 8, around: 18 });
      spike(
        m,
        bone,
        addv(at, dir, r * k * 0.8),
        addv(at, dir, r * k * 1.3),
        addv(addv(at, dir, r * k * 1.5), [0, 0.05, 0]),
        0.026,
        edge,
      );
    }
  }
  jadeHelm(m, j, w, bones, { plate, deep, edge, light, S });
}

/** A closed helm: a keeled visor with one lit slit, breaths cut in its cheek, a comb over the crown; or, for the celestial, horns and a ring of points. */
function jadeHelm(m, j, w, bones, { plate, deep, edge, light, S }) {
  const h = j.head;
  const R = bones.headRadius * (w.horned ? 1.08 : 1.12);
  const from = m.v.length;
  const dark = S.ink([0.01, 0.05, 0.035]);
  m.ball(
    B.head,
    h,
    R,
    (p, n) => {
      const [x, y, z] = [(p[0] - h[0]) / R, (p[1] - h[1]) / R, (p[2] - h[2]) / R];
      const yaw = Math.atan2(z, x);
      if (Math.abs(y - 0.12 - 0.05 * Math.abs(yaw)) < 0.075 && Math.abs(yaw) < 0.95)
        return Math.abs(yaw) > 0.1 ? (w.horned ? light : dark)(p, n) : edge(p, n);
      if (Math.abs(yaw) > 0.32 && Math.abs(yaw) < 0.86 && y < -0.2 && y > -0.72 && Math.sin(y * 34) > 0.35)
        return dark(p, n);
      if (Math.abs(Math.abs(yaw) - 1.12) < 0.045 || (y > 0.26 && y < 0.34)) return edge(p, n);
      return (y > 0.3 ? deep : plate)(p, n);
    },
    { rows: 40, around: 60 },
  );
  // The bowl is drawn out: taller, straight in the cheek and running to a keel in front.
  for (let i = from; i < m.v.length; i++) {
    const q = m.v[i][0];
    const [x, y, z] = [q[0] - h[0], q[1] - h[1], q[2] - h[2]];
    const low = smooth(0.1, -0.8, y / R);
    q[1] = h[1] + y * (y > 0 ? 1.1 : 1.16);
    q[0] = h[0] + x * (1 + (x > 0 ? 0.2 * (1 - Math.min(1, Math.abs(z / R) * 1.5)) + 0.16 * low : 0.1 * low));
    q[2] = h[2] + z * (0.95 + 0.14 * low);
  }
  m.lathe(
    B.head,
    addv(h, [0.008, -R * 1.12, 0]),
    [0, 1, 0],
    [
      [0, R * 0.6],
      [0, R * 0.8],
      [0.03, R * 0.78],
      [0.045, R * 0.6],
    ],
    edge,
    { around: 26 },
  );
  const over = (t, out) => addv(h, [Math.cos(t) * (R * 1.02 + out), Math.sin(t) * (R * 1.1 + out), 0]);
  tube(
    m,
    () => B.head,
    Array.from({ length: 16 }, (_, i) => over(mix(0.7, 2.7, i / 15), 0.004)),
    (t) => 0.012 + 0.018 * Math.sin(t * Math.PI),
    edge,
    'solid',
    8,
  );
  if (!w.horned) return;
  for (const z of [-1, 1]) {
    const root = addv(h, [-0.01, R * 0.55, R * 0.72 * z]);
    spike(m, B.head, root, addv(root, [-0.03, 0.05, 0.2 * z]), addv(root, [0.03, 0.36, 0.17 * z]), 0.052, edge);
  }
  // The crown standing on the brow.
  for (let i = 0; i < 9; i++) {
    const a = mix(-1.9, 1.9, i / 8);
    const tall = i % 2 ? 0.1 : 0.17;
    const foot = addv(h, [Math.cos(a) * R * 0.88, R * 0.58, Math.sin(a) * R * 0.86]);
    const out = [Math.cos(a) * 0.05, tall, Math.sin(a) * 0.05];
    spike(m, B.head, foot, addv(foot, out, 0.6), addv(foot, out), 0.028, i % 2 ? edge : light);
  }
  m.ring(B.head, addv(h, [0, R * 0.55, 0]), [0, 1, 0], R * 0.93, 0.016, edge, { group: 'solid', around: 34 });
  // Fire standing off his crown, shoulders and back.
  const burn = (bone, at, dir, tall, wide, i) => m.flame(bone, at, norm(dir), tall, wide, (i * 0.37) % 1);
  for (let i = 0; i < 9; i++) {
    const a = i * 0.7;
    burn(
      B.head,
      addv(h, [-0.03 + Math.cos(a) * R * 0.45, R * 0.95, Math.sin(a) * R * 0.5]),
      [-0.35, 1, Math.sin(a) * 0.4],
      0.2 + 0.1 * (i % 3),
      0.06,
      i,
    );
  }
  for (const s of [j.N, j.F])
    for (let i = 0; i < 6; i++)
      burn(
        B.chest,
        addv(s.shoulder, [0.05 - i * 0.035, 0.12, (0.01 + 0.02 * (i % 3)) * s.z]),
        [-0.3, 1, 0.35 * s.z],
        0.2 + 0.07 * ((i * 2) % 3),
        0.055,
        i + 11,
      );
}
