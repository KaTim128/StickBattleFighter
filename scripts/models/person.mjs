import { addv, cap, ell, lerp3, mix } from './solid.mjs';

/** The bones every fighter's body hangs on, in the order the game poses them (`src/rendering/figure3d/figure-pose.ts`). N is the near side, F the far. */
export const BONES = [
  'pelvis',
  'chest',
  'head',
  'uaN',
  'faN',
  'haN',
  'uaF',
  'faF',
  'haF',
  'thN',
  'shN',
  'ftN',
  'thF',
  'shF',
  'ftF',
  // Cloth over the legs (its front follows the leg ahead, its back the one behind), a cape from the shoulders, and a second pair of arms.
  'clA',
  'clB',
  'cape',
  'lua',
  'lfa',
  'lha',
  'luaF',
  'lfaF',
  'lhaF',
  // A pair of wings, turning about their roots.
  'wgN',
  'wgF',
  // A hinged jaw, and hair or ribbons tied at the back of the head.
  'jaw',
  'hair',
];
export const B = Object.fromEntries(BONES.map((b, i) => [b, i]));

/** Where the joints are while the body is modelled: standing straight, arms down, facing +x, near side +z. */
export function rest(bones, { shoulder = 0.175, hip = 0.085 } = {}) {
  const hipY = bones.thigh + bones.shin;
  const chestY = hipY + bones.spine;
  const side = (z, w) => ({
    shoulder: [0, chestY, shoulder * z],
    elbow: [0, chestY - bones.upperArm, (shoulder + 0.012) * z],
    hand: [0, chestY - bones.upperArm - bones.foreArm, (shoulder + 0.012) * z],
    hip: [0, hipY, hip * z],
    knee: [0, bones.shin, hip * z],
    ankle: [0, 0, hip * z],
    k: w,
    z,
  });
  return {
    pelvis: [0, hipY, 0],
    chest: [0, chestY, 0],
    head: [0, chestY + bones.neck + bones.headRadius, 0],
    N: side(1, 'N'),
    F: side(-1, 'F'),
    shoulder,
    hip,
  };
}

/** An athletic stickman body without a head: the muscles under every fighter's own armour or clothes. `k` thickens it. */
export function athlete(j, k = 1, paint = 0, muscle = 1) {
  return muscle < 0 ? plain(j, k, paint) : muscled(j, k, paint, muscle);
}

/** A stickman's smooth body: rounded limbs and trunk with no muscles on them. */
function plain(j, k, paint) {
  const [c, h] = [j.chest, j.pelvis];
  const P = [
    cap(B.chest, addv(c, [-0.02, -0.04, 0]), addv(c, [0, -0.26, 0]), 0.128 * k, 0.112 * k, 0.06, paint),
    cap(B.pelvis, addv(h, [0, 0.2, 0]), h, 0.112 * k, 0.112 * k, 0.06, paint),
    cap(B.chest, addv(c, [0.01, 0, 0]), addv(c, [0.1, 0.05, 0]), 0.06 * k, 0.05 * k, 0.05, paint),
  ];
  for (const s of [j.N, j.F]) {
    const b = (n) => B[n + s.k];
    P.push(
      cap(B.chest, addv(c, [0, -0.01, 0]), s.shoulder, 0.07 * k, 0.058 * k, 0.05, paint),
      cap(b('ua'), s.shoulder, s.elbow, 0.058 * k, 0.05 * k, 0.025, paint),
      cap(b('fa'), s.elbow, s.hand, 0.05 * k, 0.042 * k, 0.02, paint),
      ell(b('ha'), addv(s.hand, [0, -0.03, 0]), [0.056 * k, 0.054 * k, 0.054 * k], 0.02, paint),
      cap(b('th'), s.hip, s.knee, 0.078 * k, 0.06 * k, 0.035, paint),
      cap(b('sh'), s.knee, s.ankle, 0.058 * k, 0.044 * k, 0.03, paint),
    );
  }
  return P;
}

function muscled(j, k, paint, muscle) {
  const c = j.chest;
  const h = j.pelvis;
  const at = (o, x, y, z) => [o[0] + x, o[1] + y, o[2] + z];
  const r = (...v) => v.map((x) => x * k);
  /** Muscles stand out less on a softer body. */
  const m = (...v) => v.map((x) => x * k * mix(0.86, 1, Math.min(1, muscle)));
  const P = [
    ell(B.chest, at(c, 0, -0.09, 0), r(0.108, 0.14, 0.148), 0.05, paint),
    cap(B.chest, at(c, 0, -0.22, 0), at(c, 0, -0.26, 0), 0.092 * k, 0.09 * k, 0.06, paint),
    cap(B.pelvis, at(h, 0, 0.2, 0), at(h, 0, 0.08, 0), 0.09 * k, 0.094 * k, 0.06, paint),
    ell(B.pelvis, h, r(0.108, 0.088, 0.13), 0.06, paint),
    cap(B.chest, at(c, 0, 0.02, 0), at(c, 0, 0.1, 0), 0.066 * k, 0.056 * k, 0.05, paint),
  ];
  for (const z of [-1, 1]) {
    P.push(
      ell(B.chest, at(c, 0.076 * k, -0.045, 0.07 * z * k), m(0.054, 0.058, 0.08), 0.024, paint),
      ell(B.chest, at(c, -0.012, -0.14, 0.108 * z * k), m(0.07, 0.115, 0.05), 0.05, paint),
      ell(B.chest, at(c, -0.07, -0.05, 0.075 * z), r(0.05, 0.088, 0.072), 0.04, paint),
      cap(B.chest, at(c, 0, 0.05, 0), at(c, 0, 0, 0.14 * z), 0.054 * k, 0.05 * k, 0.05, paint),
      ell(B.pelvis, at(h, -0.05, -0.02, 0.06 * z), r(0.07, 0.075, 0.07), 0.04, paint),
    );
    // The belly's muscles show on a bare, trained body only.
    if (muscle < 0.35) continue;
    for (const y of [-0.19, -0.255])
      P.push(ell(B.chest, at(c, 0.09 * k, y, 0.033 * z), m(0.022, 0.03, 0.031), 0.012, paint));
    P.push(ell(B.pelvis, at(h, 0.09 * k, 0.17, 0.033 * z), m(0.022, 0.032, 0.03), 0.012, paint));
  }
  for (const s of [j.N, j.F]) {
    const b = (n) => B[n + s.k];
    const u = (t) => lerp3(s.shoulder, s.elbow, t);
    const f = (t) => lerp3(s.elbow, s.hand, t);
    const t = (q) => lerp3(s.hip, s.knee, q);
    const c2 = (q) => lerp3(s.knee, s.ankle, q);
    P.push(
      ell(b('ua'), s.shoulder, r(0.076, 0.08, 0.074), 0.025, paint),
      cap(b('ua'), s.shoulder, s.elbow, 0.051 * k, 0.043 * k, 0.025, paint),
      ell(b('ua'), addv(u(0.52), [1, 0, 0], 0.018), m(0.05, 0.062, 0.05), 0.03, paint),
      ell(b('ua'), addv(u(0.45), [1, 0, 0], -0.018), m(0.047, 0.065, 0.048), 0.03, paint),
      cap(b('fa'), s.elbow, s.hand, 0.05 * k, 0.036 * k, 0.02, paint),
      ell(b('fa'), f(0.26), r(0.056, 0.07, 0.056), 0.04, paint),
      ell(b('ha'), addv(s.hand, [0, -1, 0], 0.03), r(0.054, 0.052, 0.052), 0.02, paint),
      cap(
        b('ha'),
        addv(s.hand, [0.045, -0.02, 0]),
        addv(s.hand, [0.05, -0.062, 0]),
        0.018 * k,
        0.016 * k,
        0.008,
        paint,
      ),
      cap(b('th'), t(0.02), s.knee, 0.084 * k, 0.055 * k, 0.035, paint),
      ell(b('th'), addv(t(0.42), [1, 0, 0], 0.024), m(0.072, 0.11, 0.07), 0.035, paint),
      cap(b('sh'), s.knee, s.ankle, 0.051 * k, 0.04 * k, 0.03, paint),
      ell(b('sh'), addv(c2(0.3), [1, 0, 0], -0.023), m(0.053, 0.085, 0.049), 0.03, paint),
    );
    // Four curled fingers across the front of the fist.
    for (let i = 0; i < 4; i++) {
      const z = (-0.034 + i * 0.0225) * k;
      P.push(
        cap(
          b('ha'),
          addv(s.hand, [0.032, -0.066, z]),
          addv(s.hand, [-0.014, -0.072, z]),
          0.0155 * k,
          0.0145 * k,
          0.006,
          paint,
        ),
      );
    }
  }
  return P;
}
