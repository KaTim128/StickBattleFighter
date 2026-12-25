import { coat, egg, eye, onSkin } from './beast.mjs';
import { arc, tube } from './parts.mjs';
import { addv, cap, clamp, cut, ell, fbm, Model, mix, reseed, rgb, rnd, smooth } from './solid.mjs';

/**
 * Kahrok's Ancient Bison as a solid body (TD-419): a great hump over short thick forelegs, a dark shaggy mane, a golden saddle, a smaller brown rump with red war
 * paint, a low heavy head with curved horns and a beard. `rest` says where its joints stand (`src/rendering/figure3d/bison-rig.ts`).
 */
/** Kahrok's own beast: brown and golden, painted for war. */
const ANCIENT = {
  hide: [0x3a200d, 0x1c0e05, 0x5a3414, 0x120a08, 0x1a0e06, 0x2c180b],
  paint: 0xc01c12,
  coat: 1,
  horn: { root: 0xcbb98a, tip: 0x17100a, thick: 0.088, reach: 1 },
  eye: 0xff2a10,
};
/** Kurojin's bull (owner, 25/12/2026: "make ink bull ... look better"): the same weight of beast in sleek ink, black and white only, with long pale horns and blank white eyes. */
export const INK_BULL = {
  hide: [0x161616, 0x0f0f0f, 0x232323, 0x070707, 0x111111, 0x171717],
  paint: null,
  coat: 0.42,
  horn: { root: 0x0a0a0a, tip: 0xffffff, thick: 0.098, reach: 1.4 },
  eye: 0xffffff,
};
const lit = (c, k) => c.map((x) => clamp(x * k));
const lerp = (a, b, k) => a.map((x, i) => mix(x, b[i], k));

export function bison(rest, bones, beast = ANCIENT) {
  reseed(5);
  const m = new Model(bones);
  const B = Object.fromEntries(bones.map((name, i) => [name, i]));
  const [RUMP, MANE, GOLD, NOSE, LEG, FACE] = beast.hide.map(rgb);
  const PALETTE = [RUMP, MANE, GOLD, NOSE, LEG, FACE];
  const RED = rgb(beast.paint ?? 0);
  const { neck: H } = rest;
  const h = (x, y, z) => [H[0] + x, H[1] + y, z];

  /** Three slashes of war paint down each flank, worn away in places. */
  const slashed = (p) => {
    if (beast.paint === null || Math.abs(p[2]) < 0.2 || p[1] < 0.72 || p[1] > 1.42) return 0;
    let k = 0;
    for (const x of [-1.1, -0.85, -0.6]) {
      const along = p[0] - x - (p[1] - 1.05) * 0.22;
      const thick = 0.062 * smooth(0.72, 0.95, p[1]) * smooth(1.42, 1.25, p[1]) + 0.004;
      k = Math.max(k, smooth(thick, thick * 0.6, Math.abs(along)));
    }
    return k * smooth(0.28, 0.42, fbm(p, 16));
  };
  const paint = (p, n, by) => {
    let c = [0, 0, 0];
    for (const [i, w] of Object.entries(by)) c = addv(c, PALETTE[i], w);
    c = lit(c, 1.3 * mix(0.94, 1.06, fbm(p, 9)) * mix(0.88, 1.06, smooth(-0.6, 0.6, n[1])));
    const red = slashed(p);
    return { colour: lerp(c, RED, red), mat: [0.6, 0, 0, 0] };
  };

  const trunk = [
    ell(B.rump, [-0.98, 1.1, 0], [0.42, 0.44, 0.4], 0.2, 0),
    ell(B.rump, [-0.5, 1.12, 0], [0.55, 0.5, 0.45], 0.25, 0),
    ell(B.chest, [0.02, 1.22, 0], [0.55, 0.62, 0.5], 0.25, 2),
    ell(B.chest, [0.38, 1.42, 0], [0.5, 0.64, 0.42], 0.25, 2),
    ell(B.chest, [0.42, 1.15, 0], [0.5, 0.62, 0.5], 0.2, 1),
    ...[1, -1].flatMap((s) => [
      ell(B.chest, [0.42, 1.1, 0.27 * s], [0.32, 0.46, 0.22], 0.12, 1),
      ell(B.rump, [-0.92, 1.02, 0.26 * s], [0.3, 0.4, 0.17], 0.12, 0),
    ]),
    ell(B.chest, [0.72, 0.75, 0], [0.24, 0.32, 0.2], 0.15, 1),
    cap(B.chest, [0.66, 1.28, 0], [H[0] - 0.12, H[1] + 0.02, 0], 0.42, 0.36, 0.2, 1),
    // The head: a broad brow falling to a blunt muzzle, cheeks and ears.
    cap(B.head, h(-0.06, 0, 0), h(0.1, -0.06, 0), 0.31, 0.27, 0.14, 1),
    ell(B.head, h(0.14, -0.02, 0), [0.25, 0.27, 0.25], 0.1, 5),
    cap(B.head, h(0.18, -0.12, 0), h(0.36, -0.38, 0), 0.2, 0.135, 0.08, 5),
    ell(B.head, h(0.4, -0.42, 0), [0.1, 0.095, 0.135], 0.05, 3),
    ...[1, -1].flatMap((s) => [
      ell(B.head, h(0.255, 0.005, 0.15 * s), [0.1, 0.045, 0.08], 0.04, 1),
      cap(B.head, h(0.02, -0.02, 0.24 * s), h(-0.03, -0.09, 0.43 * s), 0.05, 0.04, 0.04, 1),
      cut(h(0.49, -0.4, 0.065 * s), [0.035, 0.03, 0.033], 0.02),
    ]),
  ];
  for (const leg of rest.legs) {
    const [top, joint, ankle] = leg.at;
    const [a, b, c] = leg.bones.map((name) => B[name]);
    const r = leg.fore ? [0.23, 0.108, 0.075] : [0.24, 0.104, 0.07];
    const own = leg.fore ? 1 : 0;
    trunk.push(
      cap(a, top, joint, r[0], r[1], 0.12, own),
      // The knob of the knee or hock, the lean shank below it and the thick fetlock over the hoof.
      ell(b, joint, [r[1] * 1.16, r[1] * 1.22, r[1] * 1.1], 0.05, 4),
      cap(b, joint, ankle, r[1] * 0.9, r[2], 0.04, 4),
      ell(c, ankle, [r[2] * 1.32, r[2] * 1.15, r[2] * 1.3], 0.04, 4),
    );
  }
  const hide = m.v.length;
  m.body(trunk, 0.026, paint, { soft: 28 });
  // The loose lower jaw: deep at the cheek, blunt at the chin.
  m.body(
    [
      cap(B.jaw, h(0.1, -0.24, 0), h(0.3, -0.46, 0), 0.14, 0.095, 0.05, 5),
      ell(B.jaw, h(0.345, -0.505, 0), [0.085, 0.055, 0.1], 0.04, 3),
    ],
    0.02,
    paint,
  );

  // How long the coat is and which way it lies: short and sleek on the rump, deep over the hump and chest, hanging in chaps, crown and beard.
  const ankle = rest.legs[0].at[2][1];
  const hair = (p, n) => {
    const [x, y, z] = [p[0] - H[0], p[1] - H[1], Math.abs(p[2])];
    const head = smooth(-0.2, 0.05, x) * smooth(-0.7, -0.5, y);
    const muzzle = smooth(0.2, 0.36, x + (y < -0.1 ? 0 : -0.06));
    if (muzzle > 0.6 || p[1] < ankle + 0.02 || Math.hypot(x - 0.27, y + 0.06, z - 0.22) < 0.13) return null;
    const mane = smooth(-0.15, 0.35, p[0]) * (1 - head) * smooth(0.42, 0.75, p[1]);
    const crown = head * smooth(0.0, 0.16, y) * (1 - smooth(0.1, 0.24, x));
    const beard = head * smooth(-0.22, -0.4, y) * (z < 0.17 ? 1 : 0);
    const chaps = (p[0] > 0.2 && p[0] < 1 ? 1 : 0) * smooth(0.4, 0.62, p[1]) * (1 - smooth(0.8, 1, p[1]));
    const shank = 1 - smooth(0.3, 0.6, p[1]);
    const red = slashed(p);
    return {
      every: mix(0.17, 0.15, mane),
      long:
        beast.coat *
        1.25 *
        (0.11 - red * 0.05 + mane * 0.12 + crown * 0.1 + beard * 0.2 + chaps * 0.14) *
        (1 - shank * 0.55),
      wide: mix(0.045, 0.06, Math.max(mane, beard, crown)),
      stand: 0.05 + mane * 0.08 + crown * 0.2,
      flow: [-0.75 + head * 0.9, -0.5 - beard - chaps * 0.6 - mane * 0.3 - (1 - n[1]) * 0.3, 0],
      ...(red > 0.6 ? { tone: RED } : {}),
    };
  };
  coat(m, hide, hair);

  // Thick locks of beard under the chin and long hair down the chest.
  const dark = (p, _n, t = 0) => ({
    colour: lit(lerp(MANE, FACE, t), mix(0.8, 1.3, fbm(p, 20))),
    mat: [0.85, 0, 0, 0],
  });
  for (let i = 0; i < 16; i++) {
    const u = i / 15;
    const root = h(0.1 + u * 0.22, -0.4 - u * 0.1, (rnd() - 0.5) * 0.17);
    const long = 0.2 + Math.sin(u * Math.PI) * 0.13;
    tube(
      m,
      () => B.jaw,
      arc(root, addv(root, [-0.02, -long * 0.6, 0]), addv(root, [-0.1, -long, (rnd() - 0.5) * 0.06]), 4),
      (t) => 0.034 * (1 - t) ** 0.7 + 0.002,
      dark,
      'solid',
      5,
    );
  }

  // Horns, ridged at the root and dark and polished at the tip, out of a bony boss.
  const horn = (p, _n, t = 0) => {
    const ridge = 0.82 + 0.18 * Math.sin(t * 70) * (1 - smooth(0.2, 0.55, t));
    return {
      colour: lit(
        lerp(rgb(beast.horn.root), rgb(beast.horn.tip), smooth(0.55, 0.92, t)),
        ridge * mix(0.85, 1.1, fbm(p, 30)),
      ),
      mat: [mix(0.5, 0.25, t), 0, 0, 0],
    };
  };
  for (const s of [1, -1]) {
    const line = [
      [0.02, 0.14, 0.15],
      [0.03, 0.15, 0.33],
      [0.08, 0.21, 0.47],
      [0.15, 0.36, 0.52],
      [0.23, 0.52, 0.45],
      [0.28, 0.61, 0.36],
    ].map(([x, y, z], i) => {
      // Longer horns grow out from the same boss.
      const k = i < 2 ? 1 : beast.horn.reach;
      return h(0.03 + (x - 0.03) * k * k, 0.15 + (y - 0.15) * k, z * (1 + (k - 1) * 0.35) * s);
    });
    const fine = [];
    for (let i = 0; i < line.length - 1; i++)
      for (let j = 0; j < 5; j++) {
        const [a, b, c, d] = [i - 1, i, i + 1, i + 2].map((k) => line[clamp(k, 0, line.length - 1)]);
        const u = j / 5;
        fine.push(
          b.map(
            (_, k) =>
              0.5 *
              (2 * b[k] +
                (c[k] - a[k]) * u +
                (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u +
                (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u ** 3),
          ),
        );
      }
    fine.push(line[line.length - 1]);
    tube(
      m,
      () => B.head,
      fine,
      (t) => beast.horn.thick * (1 - t) ** 0.72 + 0.003,
      horn,
      'solid',
      12,
    );
    eye(
      m,
      B.head,
      onSkin(trunk, B.head, h(0.25, -0.05, 0.16 * s), 0.04),
      0.04,
      rgb(beast.eye),
      (p) => dark(p),
      beast.paint === null,
    );
    egg(m, B.head, h(0.475, -0.4, 0.066 * s), [0.03, 0.026, 0.03], () => ({
      colour: [0.01, 0.005, 0.005],
      mat: [0.4, 0, 0, 0],
    }));
  }
  // A cloven hoof on each foot.
  const nail = (p, n) => ({
    colour: lit(rgb(beast.paint === null ? 0x101010 : 0x17110d), mix(0.6, 1.5, fbm(p, 26)) * (n[1] > 0.5 ? 1.2 : 1)),
    mat: [0.36, 0, 0, 0],
  });
  for (const leg of rest.legs) {
    const foot = leg.at[2];
    for (const s of [1, -1]) {
      const at = [foot[0] + 0.03, 0, foot[2] + 0.043 * s];
      m.body(
        [
          cap(B[leg.bones[2]], addv(at, [-0.03, 0.1, 0]), addv(at, [0.03, 0.03, 0]), 0.042, 0.054, 0.03),
          ell(B[leg.bones[2]], addv(at, [0.075, 0.025, -0.004 * s]), [0.06, 0.042, 0.038], 0.03),
        ],
        0.015,
        nail,
        { clip: (d, _x, y) => Math.max(d, -y) },
      );
    }
  }
  // A thin tail with a brush at its end.
  const [t0, t1, t2] = rest.tail;
  const brown = (p) => ({ colour: lit(RUMP, mix(0.7, 1.2, fbm(p, 24))), mat: [0.8, 0, 0, 0] });
  const hang = (t) => (t < 0.45 ? B.tail1 : B.tail2);
  tube(
    m,
    hang,
    [...arc(t0, addv(t0, [-0.14, 0.04, 0]), t1, 5), ...arc(t1, addv(t1, [-0.05, -0.1, 0]), t2, 5).slice(1)],
    (t) => mix(0.05, 0.026, t),
    brown,
    'solid',
    7,
  );
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const o = [Math.cos(a) * 0.03, 0, Math.sin(a) * 0.03];
    const long = 0.26 + rnd() * 0.1;
    tube(
      m,
      () => B.tail2,
      arc(
        addv(t2, [0, 0.03, 0]),
        addv(addv(t2, o, 1.6), [0, -long * 0.5, 0]),
        addv(addv(t2, o, 0.6), [-0.03, -long, 0]),
        4,
      ),
      (t) => 0.017 * Math.sin(Math.PI * (0.25 + t * 0.74)) + 0.001,
      dark,
      'solid',
      5,
    );
  }
  return m;
}
