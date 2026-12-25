import { feather, tube } from './parts.mjs';
import { B, BONES } from './person.mjs';
import { addv, cap, ell, fbm, Model, mix, reseed, rgb } from './solid.mjs';

/** Magix's rabbit: a round white bunny on four legs, long ears and a cotton tail. `at` is where its joints are (`rabbit-pose.ts`). */
export function rabbit(at) {
  reseed(31);
  const m = new Model(BONES);
  const [WHITE, SHADE, PINK] = [rgb(0xf6f3ee), rgb(0xcfc9d4), rgb(0xf0a0b2)];
  const fur = (p, n) => {
    const k = mix(0.86, 1, fbm(p, 34)) * mix(0.8, 1, Math.min(1, Math.max(0, n[1] * 0.6 + 0.62)));
    return { colour: WHITE.map((x, i) => mix(SHADE[i] * 0.9, x, k)), mat: [0.85, 0, 0, 0] };
  };
  const plain =
    (colour, rough = 0.8) =>
    () => ({ colour, mat: [rough, 0, 0, 0] });
  // Head, chest and rump run into one another as one soft body.
  m.body(
    [
      ell(B.pelvis, addv(at.pelvis.at, [-0.03, -0.01, 0]), [0.19, 0.2, 0.165], 0.06),
      ell(B.chest, addv(at.chest.at, [0.06, -0.01, 0]), [0.17, 0.155, 0.13], 0.08),
      ell(B.chest, [0.17, 0.27, 0], [0.095, 0.12, 0.095], 0.06),
      cap(B.head, [0.17, 0.35, 0], [0.24, 0.44, 0], 0.085, 0.095, 0.05),
      ell(B.head, [0.255, 0.485, 0], [0.135, 0.12, 0.112], 0.04),
      ell(B.head, [0.35, 0.445, 0], [0.068, 0.058, 0.062], 0.04),
      ...[-1, 1].map((z) => ell(B.head, [0.3, 0.44, 0.055 * z], [0.062, 0.055, 0.05], 0.03)),
    ],
    0.0115,
    fur,
  );
  for (const [k, z] of [
    ['N', 1],
    ['F', -1],
  ]) {
    // Folded haunches over long back feet, slim forelegs with round paws.
    m.body(
      [
        ell(B[`th${k}`], [-0.13, 0.19, 0.115 * z], [0.135, 0.145, 0.07], 0.04),
        cap(B[`ft${k}`], [-0.22, 0.055, 0.125 * z], [-0.05, 0.042, 0.13 * z], 0.044, 0.042, 0.03),
        ell(B[`ft${k}`], [-0.03, 0.04, 0.13 * z], [0.055, 0.04, 0.046], 0.02),
      ],
      0.0105,
      fur,
    );
    m.body(
      [
        cap(B[`ua${k}`], [0.17, 0.21, 0.075 * z], [0.185, 0.06, 0.08 * z], 0.056, 0.036, 0.03),
        ell(B[`ua${k}`], [0.205, 0.038, 0.08 * z], [0.052, 0.036, 0.04], 0.02),
      ],
      0.0095,
      fur,
    );
    // A long upright ear, pink inside.
    const [root, tip] = [
      [0.235, 0.565, 0.045 * z],
      [0.19, 0.93, 0.085 * z],
    ];
    m.body(
      [
        cap(B[`wg${k}`], root, addv(root, [-0.012, 0.13, 0.014 * z]), 0.036, 0.052, 0.03),
        cap(B[`wg${k}`], addv(root, [-0.012, 0.13, 0.014 * z]), tip, 0.052, 0.018, 0.03),
      ],
      0.0095,
      fur,
    );
    feather(
      m,
      B[`wg${k}`],
      addv(root, [0.045, 0.05, 0.012 * z]),
      addv(tip, [0.03, -0.05, 0.004 * z]),
      0.05,
      [0.35, 0, 1],
      plain(PINK),
      'trim',
    );
    m.ball(B.head, [0.325, 0.515, 0.082 * z], 0.026, plain([0.03, 0.02, 0.03], 0.12), { rows: 9, around: 16 });
    m.ball(B.head, [0.342, 0.526, 0.1 * z], 0.0075, () => ({ colour: [1, 1, 1], mat: [0.5, 0, 0.8, 0] }), {
      group: 'trim',
      rows: 6,
      around: 10,
    });
    for (const y of [-0.012, 0.006, 0.024])
      tube(
        m,
        () => B.head,
        [
          [0.375, 0.437, 0.04 * z],
          [0.395, 0.437 + y, 0.13 * z],
        ],
        0.0022,
        plain([0.55, 0.52, 0.55]),
        'trim',
        4,
      );
  }
  m.ball(B.head, [0.414, 0.464, 0], 0.02, plain(PINK, 0.4), { group: 'trim', rows: 7, around: 12 });
  // A cotton tail.
  m.body(
    [
      ell(B.pelvis, [-0.36, 0.27, 0], [0.075, 0.075, 0.07], 0.02),
      ell(B.pelvis, [-0.39, 0.3, 0], [0.045, 0.045, 0.045], 0.03),
    ],
    0.0105,
    plain([1, 1, 1], 0.95),
  );
  return m;
}
