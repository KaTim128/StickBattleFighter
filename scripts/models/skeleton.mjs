/**
 * The skeletons Necro raises (owner, 25/12/2026: "a round head with a skeleton body"): a stickman's plain round head on bare bones. Ribs curve round an
 * empty chest from the spine to the breastbone, the pelvis is an open bowl, and every long bone swells at its ends where it meets the next.
 */
import { SURFACE, tone, tube } from './parts.mjs';
import { B, BONES, rest } from './person.mjs';
import { addv, cap, ell, fbm, lerp3, Model, mix, reseed, smooth } from './solid.mjs';

/** @param {{ bone: number, dark: number, wide?: number, armour?: number }} look */
export function skeleton(bones, { bone, dark, wide = 1, armour }) {
  reseed(31);
  const m = new Model(BONES);
  const j = rest(bones);
  const [c, h] = [j.chest, j.pelvis];
  const w = wide;
  const [pale, old] = [tone(bone), tone(dark)];
  /** Old bone: pitted, browner in patches and where two bones meet. */
  const paint = (p) => {
    const age = smooth(0.42, 0.75, fbm(p, 9)) * 0.55 + smooth(0.6, 0.72, fbm(p, 40)) * 0.35;
    return { colour: pale.map((x, i) => mix(x, old[i], age)), mat: [0.6, 0, 0, 0] };
  };
  const R = bones.headRadius * 0.97;
  m.ball(B.head, j.head, R, paint, { rows: 22, around: 40 });

  // ---- the spine: a stack of short blocks, with the neck running up into the head
  const spine = [];
  const from = h[1] + 0.03;
  const n = 11;
  for (let i = 0; i < n; i++) {
    const y = mix(from, c[1] - 0.02, i / (n - 1));
    const x = -0.032 - 0.018 * Math.sin((i / (n - 1)) * Math.PI);
    spine.push(ell(y < c[1] - 0.24 ? B.pelvis : B.chest, [x, y, 0], [0.032 * w, 0.0215, 0.036 * w], 0.008));
    spine.push(
      cap(y < c[1] - 0.24 ? B.pelvis : B.chest, [x - 0.02, y, 0], [x - 0.052, y - 0.016, 0], 0.011, 0.006, 0.01),
    );
  }
  for (let i = 0; i < 3; i++)
    spine.push(ell(B.chest, [-0.018, c[1] + 0.02 + i * 0.034, 0], [0.028, 0.016, 0.03], 0.01));
  m.body(spine, 0.0115, paint);

  // ---- the rib cage
  const girth = [0.62, 0.83, 0.96, 1, 0.97, 0.86];
  girth.forEach((g, i) => {
    const y = c[1] - 0.012 - i * 0.04;
    for (const z of [-1, 1]) {
      const [rx, rz] = [0.104 * g * w, 0.138 * g * w];
      // The lowest pairs stop short of the breastbone.
      const round = i < 4 ? 1 : i === 4 ? 0.86 : 0.7;
      const points = Array.from({ length: 15 }, (_, q) => {
        const t = (q / 14) * round;
        const a = Math.PI * (1 - t);
        return [Math.cos(a) * rx - 0.004, y - 0.052 * Math.sin(t * Math.PI * 0.62), Math.sin(a) * rz * z];
      });
      tube(
        m,
        () => B.chest,
        points,
        (t) => 0.0125 * w * (1 - 0.25 * t),
        paint,
        'solid',
        7,
      );
    }
  });
  const chest = [cap(B.chest, [0.098 * w * 0.66, c[1] - 0.03, 0], [0.105 * w, c[1] - 0.175, 0], 0.017, 0.012, 0.02)];
  for (const z of [-1, 1])
    chest.push(
      cap(B.chest, [0.062 * w, c[1] + 0.004, 0.02 * z], [0.01, c[1] + 0.022, 0.15 * z * w], 0.0125, 0.015, 0.02),
      ell(B.chest, [-0.075 * w, c[1] - 0.07, 0.092 * z * w], [0.013, 0.062, 0.045], 0.012),
      cap(B.chest, [-0.066 * w, c[1] - 0.022, 0.06 * z], [-0.02, c[1] + 0.012, 0.155 * z * w], 0.011, 0.016, 0.014),
    );
  m.body(chest, 0.0105, paint);

  // ---- the pelvis: two flared wings round an open bowl
  const bowl = [ell(B.pelvis, [-0.055, h[1] + 0.015, 0], [0.026, 0.055, 0.04], 0.02)];
  for (const z of [-1, 1])
    bowl.push(
      cap(B.pelvis, [-0.05, h[1] + 0.045, 0.035 * z], [-0.012, h[1] + 0.07, 0.115 * z * w], 0.022, 0.017, 0.02),
      cap(B.pelvis, [-0.012, h[1] + 0.07, 0.115 * z * w], [0.05, h[1] + 0.028, 0.092 * z * w], 0.017, 0.013, 0.02),
      cap(B.pelvis, [-0.004, h[1] + 0.05, 0.108 * z * w], [0, h[1] - 0.004, 0.08 * z], 0.02, 0.024, 0.02),
      cap(B.pelvis, [0, h[1] - 0.012, 0.075 * z], [0.052, h[1] - 0.04, 0.012 * z], 0.015, 0.012, 0.015),
      cap(B.pelvis, [-0.012, h[1] - 0.014, 0.07 * z], [-0.012, h[1] - 0.062, 0.05 * z], 0.014, 0.012, 0.015),
    );
  m.body(bowl, 0.0105, paint);

  for (const s of [j.N, j.F]) {
    const b = (name) => B[name + s.k];
    const { shoulder, elbow, hand, hip, knee, ankle, z } = s;
    const along = (a, q, t, x = 0, side = 0) => addv(lerp3(a, q, t), [x, 0, side]);
    // ---- the arm: one bone above, two below
    m.body(
      [
        ell(b('ua'), addv(shoulder, [0, -0.006, 0]), [0.033 * w, 0.033 * w, 0.033 * w], 0.02),
        cap(b('ua'), along(shoulder, elbow, 0.08), along(shoulder, elbow, 0.9), 0.021 * w, 0.017 * w, 0.02),
        ell(b('ua'), along(shoulder, elbow, 0.96), [0.024 * w, 0.02, 0.034 * w], 0.02),
      ],
      0.0095,
      paint,
    );
    m.body(
      [
        ell(b('fa'), along(elbow, hand, 0.06, -0.006), [0.024 * w, 0.028, 0.026 * w], 0.014),
        cap(
          b('fa'),
          along(elbow, hand, 0.06, -0.004, 0.014),
          along(elbow, hand, 0.82, -0.004, 0.017),
          0.013 * w,
          0.0125 * w,
          0.01,
        ),
        cap(
          b('fa'),
          along(elbow, hand, 0.08, 0.004, -0.014),
          along(elbow, hand, 0.82, 0.004, -0.017),
          0.0125 * w,
          0.014 * w,
          0.01,
        ),
        ell(b('fa'), along(elbow, hand, 0.84), [0.02 * w, 0.014, 0.03 * w], 0.014),
      ],
      0.0085,
      paint,
    );
    // ---- a fist closed round whatever crosses it: the palm on the outside, four fingers side by side curling under and up the inside, the thumb over them
    const at = (x, y, out) => addv(hand, [x * w, y, out * z]);
    const fist = [ell(b('ha'), at(0, 0.016, 0.012), [0.04 * w, 0.027, 0.02], 0.012)];
    for (let i = 0; i < 4; i++) {
      const x = -0.031 + i * 0.0205;
      fist.push(
        cap(b('ha'), at(x, 0.008, 0.026), at(x, -0.021, 0.022), 0.0125, 0.0115, 0.004),
        cap(b('ha'), at(x, -0.021, 0.022), at(x, -0.028, -0.012), 0.0112, 0.0108, 0.003),
        cap(b('ha'), at(x, -0.028, -0.012), at(x, -0.002, -0.024), 0.0105, 0.0098, 0.003),
      );
    }
    fist.push(
      cap(b('ha'), at(0.034, 0.022, 0), at(0.044, -0.002, -0.018), 0.012, 0.0115, 0.006),
      cap(b('ha'), at(0.044, -0.002, -0.018), at(0.022, -0.018, -0.036), 0.0112, 0.0095, 0.004),
    );
    m.body(fist, 0.0075, paint);
    // ---- the leg
    m.body(
      [
        ell(b('th'), addv(hip, [0, 0, -0.004 * z]), [0.034 * w, 0.034 * w, 0.034 * w], 0.02),
        cap(b('th'), along(hip, knee, 0.06, 0, 0.012 * z), along(hip, knee, 0.9), 0.025 * w, 0.021 * w, 0.02),
        ell(b('th'), along(hip, knee, 0.95, 0, 0.016), [0.032 * w, 0.028, 0.024 * w], 0.016),
        ell(b('th'), along(hip, knee, 0.95, 0, -0.016), [0.032 * w, 0.028, 0.024 * w], 0.016),
      ],
      0.01,
      paint,
    );
    m.body(
      [
        ell(b('sh'), along(knee, ankle, 0.055, 0.03 * w), [0.018, 0.026, 0.022], 0.01),
        ell(b('sh'), along(knee, ankle, 0.08), [0.03 * w, 0.022, 0.036 * w], 0.016),
        cap(b('sh'), along(knee, ankle, 0.1, 0.006), along(knee, ankle, 0.96, 0.002), 0.02 * w, 0.0165 * w, 0.014),
        cap(
          b('sh'),
          along(knee, ankle, 0.12, -0.012, 0.024 * z),
          along(knee, ankle, 0.96, -0.008, 0.02 * z),
          0.011 * w,
          0.0115 * w,
          0.008,
        ),
      ],
      0.0095,
      paint,
    );
    // ---- the foot: a heel, an instep and toes, flat to the floor
    const foot = [
      ell(b('ft'), addv(ankle, [0, 0.002, 0]), [0.026, 0.024, 0.03], 0.012),
      cap(b('ft'), addv(ankle, [-0.034, -0.026, 0]), addv(ankle, [0.02, -0.012, 0]), 0.021, 0.022, 0.016),
    ];
    for (let i = 0; i < 4; i++) {
      const at = -0.027 + i * 0.018;
      foot.push(
        cap(b('ft'), addv(ankle, [0.02, -0.014, at * 0.6]), addv(ankle, [0.1, -0.036, at]), 0.0125, 0.0105, 0.007),
        cap(
          b('ft'),
          addv(ankle, [0.106, -0.038, at]),
          addv(ankle, [0.142 - i * 0.004, -0.044, at * 1.1]),
          0.0105,
          0.009,
          0.004,
        ),
      );
    }
    m.body(foot, 0.008, paint, { clip: (d, _x, y) => Math.max(d, ankle[1] - 0.056 - y) });
    // ---- the brute's iron
    if (armour) {
      const iron = SURFACE.plate(tone(armour));
      const edge = SURFACE.steel(tone(0x8f86a8));
      const dir = [0, 0.75, 0.66 * z];
      const top = addv(shoulder, [0, -0.012, 0]);
      m.ball(B.chest, top, 0.092, iron, { dir, from: 0.54, rows: 9, around: 26 });
      m.ring(B.chest, addv(top, dir, 0.012), dir, 0.0915, 0.006, edge, { around: 30 });
      m.lathe(
        b('fa'),
        elbow,
        [0, -1, 0],
        [
          [0.075, 0.034],
          [0.08, 0.041],
          [0.2, 0.036],
          [0.205, 0.03],
        ],
        iron,
        { around: 20 },
      );
      for (const at of [0.082, 0.198]) m.ring(b('fa'), addv(elbow, [0, -at, 0]), [0, 1, 0], 0.04, 0.0045, edge);
    }
  }
  return m.file({ rest: bones, build: 1 });
}
