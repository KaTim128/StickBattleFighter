/**
 * The Jade Monkey King (owner, 26/12/2026: "a jade Monkey King with a staff, in Chinese style"): an original drawing of the old tale's hero as a spirit of
 * light. Scale mail with two mirror plates, a neck scarf, a striped hide kilt under a knotted sash, a gilt circlet with two pheasant plumes, a monkey's face
 * and a long curling tail. He is drawn as light, so only how light or dark each part is matters.
 */
import { arc, skirt, spike, tone, tube } from './parts.mjs';
import { B } from './person.mjs';
import { addv, cap, ell, lerp3, mix, norm, smooth, sub } from './solid.mjs';

export function monkeyKing(m, j, w, S, k, bones) {
  const [plate, deep, edge] = [w.plate, w.deep, w.edge].map((c) => S.plate(tone(c)));
  const [cloth, fur, furDark] = [w.cloth, w.fur, w.furDark].map((c) => S.cloth(tone(c)));
  const light = S.glow(tone(w.light));
  const [cy, py] = [j.chest[1], j.pelvis[1]];

  // Scale mail over the chest: rows of rounded scales, each lit along its lower rim.
  const scales = (p, n) => {
    const row = p[1] / 0.034;
    const a = Math.atan2(p[2], p[0]) * 7.5 + (Math.floor(row) % 2) * 0.5;
    const [u, v] = [(((a % 1) + 1) % 1) - 0.5, row - Math.floor(row)];
    return (v < 0.2 + 1.5 * u * u ? edge : v > 0.75 ? deep : plate)(p, n);
  };
  m.body(
    [
      ell(B.chest, [0.012, cy - 0.08, 0], [0.148 * k, 0.15, 0.18 * k], 0.05),
      cap(B.chest, [0, cy + 0.035, -0.12 * k], [0, cy + 0.035, 0.12 * k], 0.064 * k, 0.064 * k, 0.05),
      cap(B.chest, [0, cy - 0.2, 0], [0, cy - 0.26, 0], 0.115 * k, 0.112 * k, 0.06),
    ],
    0.0125,
    scales,
  );
  // The two mirrors on his breast, a rib of plate between them.
  for (const z of [-1, 1]) {
    const dir = norm([1, 0.12, 0.52 * z]);
    const at = [0.115 * k, cy - 0.045, 0.074 * k * z];
    m.lathe(
      B.chest,
      at,
      dir,
      [
        [-0.03, 0.07 * k],
        [0.012, 0.066 * k],
        [0.026, 0.05 * k],
        [0.03, 0.018 * k],
        [0.03, 0.0005],
      ],
      (p, n) => (Math.hypot(...sub(p, at)) < 0.045 * k ? edge : plate)(p, n),
      { around: 26 },
    );
    m.ring(B.chest, addv(at, dir, 0.012), dir, 0.066 * k, 0.0085, edge, { around: 28 });
  }
  tube(
    m,
    () => B.chest,
    arc([0.15 * k, cy + 0.05, 0], [0.19 * k, cy - 0.06, 0], [0.15 * k, cy - 0.2, 0], 8),
    0.011,
    edge,
  );

  // A scarf wound twice round his neck; its two ends fly out behind him.
  for (const [y, r, thick, paint] of [
    [0.085, 0.098, 0.034, cloth],
    [0.125, 0.082, 0.03, cloth],
    [0.052, 0.112, 0.012, edge],
  ])
    m.lathe(
      B.chest,
      [0.008, cy + y, 0],
      [0.14, 1, 0],
      Array.from({ length: 9 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2;
        return [-Math.sin(a) * thick, (r + Math.cos(a) * thick * 0.8) * k];
      }),
      paint,
      { around: 26 },
    );
  for (const [z, len, up] of [
    [0.05, 0.62, 0.1],
    [-0.045, 0.5, 0.02],
  ]) {
    const at = (u, v) => [
      -0.1 * k - u * len,
      cy + 0.1 + up * Math.sin(u * 2.4) - u * u * 0.42 + Math.sin(u * 7 + z * 40) * 0.024,
      z * (1 + u * 1.7) + (v - 0.5) * mix(0.05, 0.12, u),
    ];
    m.sheet(
      at,
      20,
      4,
      (u) => [B.chest, B.cape, 1 - u * 0.9],
      (p, n, u, v) => (u > 0.94 || v < 0.13 || v > 0.87 ? edge : cloth)(p, n),
      { flip: true },
    );
  }

  // The hide kilt, striped like a tiger's back, open in front.
  const stripes = (p, n, u, v) => {
    const wave = Math.sin(v * 9 + u * 2) * 0.35;
    const bar = Math.abs((((v * 15 + wave) % 1) + 1.5) % 1) - 0.5;
    return (Math.abs(bar) < 0.2 * Math.sin(Math.min(1, u * 1.15) * Math.PI) ? deep : fur)(p, n);
  };
  skirt(m, j, stripes, {
    to: py - 0.25,
    flare: 0.2,
    open: 0.42,
    trim: furDark,
    k: k * 1.06,
    folds: 7,
    depth: 0.07,
    torn: 0.05,
  });
  // Under it, the panel before him with a bright cloud on it.
  const panel = (u, v) => {
    const x = (v - 0.5) * 2;
    return [
      0.158 * k + 0.012 + u * 0.075 - x * x * 0.02,
      py + 0.03 - u * (0.46 + (1 - Math.abs(x)) * 0.07),
      x * mix(0.07, 0.1, u) * k,
    ];
  };
  const curl = (x, y) => Math.min(Math.abs(Math.hypot(x, y) - 0.03), Math.abs(Math.hypot(x - 0.02, y + 0.03) - 0.022));
  m.sheet(
    panel,
    20,
    14,
    (u) => [B.pelvis, B.clA, 1 - u * 0.85],
    (p, n, u, v) =>
      (u > 0.93 || v < 0.09 || v > 0.91 ? edge : curl((v - 0.5) * 0.24, (0.62 - u) * 0.46) < 0.007 ? light : cloth)(
        p,
        n,
      ),
    { flip: true },
  );
  // The sash with its great knot, two loops and two tails.
  m.lathe(
    B.pelvis,
    [0, py + 0.015, 0],
    [0, 1, 0],
    [
      [-0.004, 0.105 * k],
      [0, 0.142 * k],
      [0.028, 0.15 * k],
      [0.058, 0.146 * k],
      [0.082, 0.132 * k],
      [0.086, 0.1 * k],
    ],
    (p, n) => (Math.abs(p[1] - py - 0.057) < 0.008 ? edge : cloth)(p, n),
    { around: 32, squash: 1.08 },
  );
  const knot = [0.165 * k, py + 0.055, 0.02];
  m.ball(B.pelvis, knot, 0.034, edge, { rows: 9, around: 14 });
  for (const z of [-1, 1]) {
    tube(
      m,
      () => B.pelvis,
      arc(knot, addv(knot, [0.05, 0.075, 0.1 * z]), addv(knot, [-0.005, -0.012, 0.12 * z]), 9),
      (t) => 0.012 + 0.014 * Math.sin(t * Math.PI),
      cloth,
    );
    m.sheet(
      (u, v) => [
        knot[0] + 0.012 + u * 0.09 + Math.sin(u * 6 + z) * 0.012,
        knot[1] - u * (z > 0 ? 0.42 : 0.33),
        knot[2] + 0.035 * z + u * 0.05 * z + (v - 0.5) * mix(0.035, 0.07, u),
      ],
      12,
      3,
      (u) => [B.pelvis, B.clA, 1 - u * 0.9],
      (p, n, u, v) => (u > 0.92 || v < 0.14 || v > 0.86 ? edge : cloth)(p, n),
      { flip: true },
    );
  }

  for (const s of [j.N, j.F]) {
    const [ua, fa, sh, ft] = ['ua', 'fa', 'sh', 'ft'].map((b) => B[b + s.k]);
    // Each shoulder: one domed plate with a rolled rim and a scroll curling up off it, two rows of scales hanging under it.
    const dir = norm([0.05, 0.72, 0.9 * s.z]);
    const at = addv(s.shoulder, [0, 0.008, 0.012 * s.z]);
    for (let i = 0; i < 2; i++) {
      const low = norm([0.03, 0.2 - i * 0.24, 1 * s.z]);
      m.ball(ua, addv(s.shoulder, [0, -0.045 - i * 0.045, 0.004 * s.z]), (0.122 - i * 0.012) * k, scales, {
        dir: low,
        from: 0.42,
        rows: 7,
        around: 24,
      });
    }
    m.ball(B.chest, at, 0.132 * k, plate, { dir, from: 0.42, rows: 10, around: 26 });
    m.ring(B.chest, addv(at, dir, Math.cos(1.32) * 0.132 * k), dir, Math.sin(1.32) * 0.132 * k, 0.0125, edge, {
      around: 30,
    });
    const scroll = Array.from({ length: 16 }, (_, i) => {
      const t = i / 15;
      const a = -0.4 + t * 5.2;
      const r = 0.058 * (1 - t * 0.72);
      return addv(at, [Math.cos(a) * r, 0.14 * k + 0.02 + Math.sin(a) * r, 0.095 * k * s.z]);
    });
    tube(
      m,
      () => B.chest,
      scroll,
      (t) => 0.017 * (1 - t * 0.6),
      edge,
    );
    // Fur at the elbow, a bracer from there to the wrist with three gilt bands.
    const arm = norm(sub(s.hand, s.elbow));
    const L = Math.hypot(...sub(s.hand, s.elbow));
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const root = addv(addv(s.elbow, arm, 0.2 * L), [Math.cos(a) * 0.055 * k, 0, Math.sin(a) * 0.055 * k]);
      const tip = addv(root, [Math.cos(a) * 0.03, 0.075, Math.sin(a) * 0.03]);
      spike(m, fa, root, lerp3(root, tip, 0.5), tip, 0.024, i % 2 ? fur : furDark);
    }
    m.lathe(
      fa,
      addv(s.elbow, arm, 0.2 * L),
      arm,
      [
        [0, 0.05 * k],
        [0, 0.078 * k],
        [0.02, 0.076 * k],
        [0.68 * L, 0.056 * k],
        [0.7 * L, 0.066 * k],
        [0.74 * L, 0.066 * k],
        [0.74 * L, 0.04 * k],
      ],
      plate,
      { around: 22 },
    );
    for (const [t, r] of [
      [0.24, 0.078],
      [0.52, 0.069],
      [0.9, 0.067],
    ])
      m.ring(fa, addv(s.elbow, arm, t * L), arm, r * k, 0.0085, edge, { around: 24 });
    // Soft boots: cloth wound to the knee between two gilt rims, and a toe that curls up.
    const shin = norm(sub(s.ankle, s.knee));
    const H = Math.hypot(...sub(s.ankle, s.knee));
    m.lathe(
      sh,
      addv(s.knee, shin, 0.16 * H),
      shin,
      [
        [0, 0.05 * k],
        [-0.02, 0.098 * k],
        [0.02, 0.094 * k],
        [0.4 * H, 0.078 * k],
        [0.78 * H, 0.062 * k],
        [0.78 * H, 0.04 * k],
      ],
      (p, n) => (Math.sin((s.knee[1] - p[1]) * 105 + p[0] * 14) > 0.45 ? deep : cloth)(p, n),
      { around: 24 },
    );
    m.ring(sh, addv(s.knee, shin, 0.13 * H), shin, 0.096 * k, 0.0125, edge, { around: 26 });
    m.ring(sh, addv(s.knee, shin, 0.9 * H), shin, 0.063 * k, 0.0095, edge, { around: 24 });
    m.ball(sh, addv(s.knee, [0.03, 0.0, 0]), 0.072 * k, plate, { dir: [1, 0.15, 0], from: 0.42, rows: 7, around: 18 });
    const toe = addv(s.ankle, [0.155 * k ** 0.5, -0.03, 0]);
    spike(m, ft, toe, addv(toe, [0.07, 0.005, 0]), addv(toe, [0.06, 0.085, 0]), 0.034, edge);
  }

  // The tail: down off his hips, out behind him and round in a curl (its joints: `TAIL_AT` in figure-pose.ts).
  const line = [
    [-0.08, 0.02],
    [-0.24, -0.1],
    [-0.42, -0.13],
    [-0.58, -0.05],
    [-0.7, 0.11],
    [-0.72, 0.3],
    [-0.62, 0.43],
    [-0.49, 0.42],
    [-0.45, 0.31],
    [-0.52, 0.25],
  ];
  const tail = Array.from({ length: 46 }, (_, i) => {
    const f = (i / 45) * (line.length - 1.001);
    const [n, t] = [Math.floor(f), f % 1];
    const [a, b, c, d] = [line[Math.max(0, n - 1)], line[n], line[n + 1], line[Math.min(line.length - 1, n + 2)]];
    const q = (x) =>
      0.5 *
      (2 * b[x] +
        (c[x] - a[x]) * t +
        (2 * a[x] - 5 * b[x] + 4 * c[x] - d[x]) * t * t +
        (3 * b[x] - a[x] - 3 * c[x] + d[x]) * t ** 3);
    return [q(0), py + q(1), 0];
  });
  tube(
    m,
    (t) => (t < 0.24 ? [B.lua, B.lfa, 1 - smooth(0.14, 0.24, t)] : [B.lfa, B.lha, 1 - smooth(0.36, 0.52, t)]),
    tail,
    (t) => 0.04 - 0.012 * t + 0.012 * smooth(0.75, 0.95, t) * (1 - smooth(0.97, 1, t)),
    (p, n, t) => (t > 0.86 ? furDark : Math.sin(t * 90) > 0.86 ? furDark : fur)(p, n),
    'solid',
    10,
  );
  monkeyHead(m, j, bones, { fur, furDark, edge, deep, plate, light, S, w });
}

function monkeyHead(m, j, bones, { fur, furDark, edge, deep, plate, light, S, w }) {
  const h = j.head;
  const R = bones.headRadius;
  const skin = S.skin(tone(w.face));
  const dark = S.ink([0.01, 0.05, 0.035]);
  const on = (x, y, z) => addv(h, [x * R, y * R, z * R]);
  // The skull, a heart-shaped bare face let into the fur.
  m.ball(
    B.head,
    h,
    R,
    (p, n) => {
      const [x, y, z] = [(p[0] - h[0]) / R, (p[1] - h[1]) / R, Math.abs(p[2] - h[2]) / R];
      const face =
        x > 0.2 &&
        z < 0.68 - 0.42 * Math.max(0, -y - 0.1) - 0.5 * Math.max(0, y - 0.1) &&
        y < 0.42 - 0.3 * smooth(0.22, 0, z);
      if (!face) return (Math.sin(z * 26 + y * 9) > 0.72 ? furDark : fur)(p, n);
      // Two almond eyes burning under the brow, each in its dark ring.
      const e = Math.hypot((z - 0.3 + (y - 0.12) * 0.25) / 0.165, (y - 0.12 - (z - 0.3) * 0.35) / 0.1);
      if (e < 0.72) return light(p, n);
      if (e < 1.35) return dark(p, n);
      return skin(p, n);
    },
    { rows: 44, around: 64 },
  );
  // Brow ridge, flat nose, and the broad muzzle with its long mouth.
  for (const z of [-1, 1])
    tube(
      m,
      () => B.head,
      arc(on(0.99, 0.2, 0.03 * z), on(1.0, 0.42, 0.34 * z), on(0.72, 0.3, 0.7 * z), 9),
      (t) => 0.022 - 0.01 * t,
      furDark,
    );
  const muzzle = on(0.62, -0.36, 0);
  m.body(
    [
      ell(B.head, muzzle, [0.52 * R, 0.33 * R, 0.5 * R], 0.03),
      ell(B.head, on(0.96, -0.08, 0), [0.12 * R, 0.14 * R, 0.13 * R], 0.04),
    ],
    0.009,
    (p, n) => {
      const [y, z] = [(p[1] - muzzle[1]) / R, Math.abs(p[2] - h[2]) / R];
      const [ny, nz] = [(p[1] - h[1]) / R + 0.17, z - 0.07];
      if (Math.hypot(ny, nz) < 0.04) return dark(p, n);
      return Math.abs(y + 0.07 - z * z * 0.7) < 0.026 && z < 0.42 ? dark(p, n) : skin(p, n);
    },
  );
  // Ears set wide, and the ruff of fur standing off his cheeks and jaw.
  for (const z of [-1, 1]) {
    const dir = norm([0.55, 0.05, 1 * z]);
    m.lathe(
      B.head,
      on(-0.06, 0.02, 0.92 * z),
      dir,
      [
        [-0.02, 0.2 * R],
        [0.02, 0.34 * R],
        [0.032, 0.32 * R],
        [0.022, 0.2 * R],
        [0.014, 0.0005],
      ],
      (p, n) => (Math.hypot(...sub(p, on(-0.06, 0.02, 0.92 * z))) < 0.24 * R ? skin : fur)(p, n),
      { around: 22 },
    );
    for (let i = 0; i < 9; i++) {
      const a = mix(0.35, -1.32, i / 8);
      const root = on(0.3 - 0.1 * Math.abs(a), Math.sin(a) * 0.82, Math.cos(a) * 0.78 * z);
      const tip = on(0.02 - 0.1 * (i % 2), Math.sin(a) * 1.28 - 0.18, (Math.cos(a) * 1.18 + 0.05) * z);
      spike(m, B.head, root, addv(lerp3(root, tip, 0.55), [0.02, 0.012, 0]), tip, 0.036, i % 2 ? furDark : fur);
    }
  }
  // Tufts over the crown behind the circlet.
  for (let i = 0; i < 9; i++) {
    const a = (i / 8 - 0.5) * 2.4;
    const root = on(-0.35, 0.82 * Math.cos(a * 0.8), Math.sin(a) * 0.72);
    spike(
      m,
      B.head,
      root,
      addv(root, [-0.07, 0.03, 0.01 * a]),
      addv(root, [-0.13, -0.01, 0.03 * a]),
      0.04,
      i % 2 ? furDark : fur,
    );
  }
  // The circlet: a gilt band whose two ends meet over the brow in a pair of scrolls, with a cut stone between them.
  const band = norm([0.16, 1, 0]);
  m.ring(B.head, on(0.02, 0.46, 0), band, R * 0.92, 0.021, edge, { group: 'solid', around: 40 });
  m.ring(B.head, on(0.02, 0.56, 0), band, R * 0.85, 0.009, plate, { around: 36 });
  for (const z of [-1, 1]) {
    const c = on(0.9, 0.62, 0.17 * z);
    const curl = Array.from({ length: 14 }, (_, i) => {
      const t = i / 13;
      const a = -1.9 + t * 5;
      const r = 0.036 * (1 - 0.6 * t);
      return addv(c, [0.004 * i * 0.3, Math.sin(a) * r, Math.cos(a) * r * z]);
    });
    tube(
      m,
      () => B.head,
      curl,
      (t) => 0.014 * (1 - 0.5 * t),
      edge,
    );
  }
  m.ball(B.head, on(0.98, 0.42, 0), 0.026, light, { group: 'trim', rows: 7, around: 12 });
  // Two pheasant plumes standing up from it and sweeping back far behind him.
  for (const z of [-1, 1]) {
    const root = on(0.1, 0.92, 0.42 * z);
    m.ball(B.head, root, 0.03, edge, { rows: 7, around: 12 });
    const way = Array.from({ length: 27 }, (_, i) => {
      const t = i / 26;
      return addv(root, [
        0.09 * Math.sin(t * 3) - 0.78 * t ** 1.7,
        0.5 * Math.sin(Math.min(1, t * 1.05) * 2.2) + 0.03 * t,
        (0.05 + 0.2 * t) * z,
      ]);
    });
    const at = (u, v) => {
      const f = u * 25.99;
      const [n, t] = [Math.floor(f), f % 1];
      const p = lerp3(way[n], way[n + 1], t);
      const d = norm(sub(way[n + 1], way[n]));
      const wide = 0.024 + 0.014 * Math.sin(u * Math.PI) - 0.022 * smooth(0.86, 1, u);
      const x = (v - 0.5) * 2;
      return addv(addv(p, [-d[1], d[0], 0], x * wide), [0, 0, 1], (1 - Math.abs(x)) * 0.011 * z);
    };
    m.sheet(
      at,
      52,
      4,
      () => [B.hair, B.hair, 1],
      (p, n, u, v) => (Math.abs(v - 0.5) < 0.1 ? light : (u * 11) % 1 < 0.3 ? deep : edge)(p, n),
      { flip: z > 0 },
    );
  }
}
