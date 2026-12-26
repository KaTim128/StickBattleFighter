import { hand, handSize } from './hand.mjs';
import { athlete, B, BELLY_CELL, BONES, belly, rest } from './person.mjs';
import { addv, cap, cracks, ell, fbm, Model, mix, norm, reseed, rgb, rnd, smooth } from './solid.mjs';

/** Inferno: a molten body under charcoal armour, a faceless ball of a head and a crown of fire. */
export function inferno(bones) {
  reseed(11);
  const j = rest(bones);
  const m = new Model(BONES);
  const SKIN = rgb(0xd8551a);
  const core = addv(j.chest, [0.128, -0.075, 0]);
  /** Molten skin: burnt patches, dark cracks and, where it is hottest, light in the cracks. Zone 1 is what the blue fire recolours. */
  const skin = (p) => {
    const warp = [p[0] + fbm(p, 9) * 0.1, p[1] + fbm(p, 9) * 0.1, p[2] + fbm(p, 9) * 0.1];
    const c = cracks(warp, 7);
    const hot = smooth(0.38, 0.56, fbm(addv(p, [7, 7, 7]), 3.4));
    const k = mix(0.62, 1.12, smooth(0.25, 0.65, fbm(p, 6))) * mix(0.3, 1, smooth(0, 0.14, c));
    const dk = Math.hypot(p[0] - core[0], p[1] - core[1], p[2] - core[2]);
    const glow = Math.max(
      hot * (0.85 * (1 - smooth(0.012, 0.055, c)) + 0.12 * (1 - smooth(0, 0.15, c))),
      0.5 * Math.exp(-dk * dk * 260),
    );
    return { colour: SKIN.map((x) => x * k), mat: [mix(0.6, 0.36, fbm(p, 6)), 0, glow, 1] };
  };
  // Trunk and limbs are separate skins that run into each other, so a fist resting by a hip never grows into it.
  const parts = athlete(j);
  const of = (names) => parts.filter((q) => names.includes(BONES[q.bone]));
  const stomach = belly(j, 1, 1);
  m.body(of(['pelvis', 'chest']), BELLY_CELL, stomach.shade(skin), { clip: stomach.clip });
  for (const k of ['N', 'F']) {
    m.body(of([`ua${k}`, `fa${k}`]), 0.012, skin);
    hand(m, j[k], handSize(1), skin);
    m.body(of([`th${k}`, `sh${k}`]), 0.013, skin);
  }
  m.ball(
    B.head,
    j.head,
    bones.headRadius * 0.97,
    (p) => {
      const up = p[1] - j.head[1] + (fbm(p, 16) - 0.45) * 0.09;
      const h = smooth(0.05, 0.15, up);
      return { colour: SKIN.map((x) => x * mix(0.72, 1.12, fbm(p, 9))), mat: [0.28, 0, h * 0.85, 1] };
    },
    { rows: 28, around: 44 },
  );
  // ---- the crown and the fire in his fists
  const top = j.head;
  const R = bones.headRadius * 0.8;
  const crown = [
    [0, 0.29, 1.2],
    ...[0.24, 0.28, 0.21, 0.26, 0.2, 0.25].map((h) => [0.5, h, 1]),
    ...[0.17, 0.14, 0.18, 0.15, 0.16, 0.13].map((h) => [0.95, h, 0.82]),
  ];
  crown.forEach(([tilt, h, w], i) => {
    const a = i * 1.047 + (tilt > 0.9 ? 0.5 : 0);
    const d = [Math.sin(tilt) * Math.cos(a), Math.cos(tilt), Math.sin(tilt) * Math.sin(a)];
    m.flame(B.head, addv(top, d, R), [d[0] * 0.35 - 0.12, 1 + d[1] * 0.35, d[2] * 0.35], h, 0.05 * w, (i * 0.27) % 1);
  });
  for (const s of [j.N, j.F])
    for (let i = 0; i < 5; i++) {
      const a = i * 1.3 + s.z;
      // The fist hangs down in the modelling pose; its fire trails back along the forearm.
      m.flame(
        B[`ha${s.k}`],
        addv(s.hand, [Math.cos(a) * 0.042, -0.005, Math.sin(a) * 0.042]),
        [Math.cos(a) * 0.5, 0.9, Math.sin(a) * 0.5],
        0.09 + rnd() * 0.06,
        0.02,
        (i * 0.31) % 1,
      );
    }
  // ---- charcoal armour
  const PLATE = rgb(0x242126);
  const plate = (p) => ({
    colour: PLATE.map((x) => x * mix(0.75, 1.5, fbm(p, 24))),
    mat: [mix(0.3, 0.5, fbm(p, 40)), 0.75, 0, 0],
  });
  const steel = () => ({ colour: rgb(0x565055), mat: [0.3, 0.95, 0, 0] });
  const seam = () => ({ colour: [0.2, 0.06, 0.01], mat: [0.5, 0, 0.92, 1] });
  const shell = (bone, a, b, t0, t1, r0, r1) => {
    const d = norm(addv(b, a, -1));
    const L = Math.hypot(...addv(b, a, -1));
    const [y0, y1] = [t0 * L, t1 * L];
    m.lathe(
      bone,
      a,
      d,
      [
        [y0, r0 - 0.016],
        [y0, r0 + 0.004],
        [y0 + 0.008, r0 + 0.012],
        [y0 + 0.026, r0 + 0.012],
        [y0 + 0.034, r0 + 0.004],
        [mix(y0, y1, 0.5), (r0 + r1) / 2 + 0.005],
        [y1 - 0.034, r1 + 0.004],
        [y1 - 0.026, r1 + 0.012],
        [y1 - 0.008, r1 + 0.012],
        [y1, r1 + 0.004],
        [y1, r1 - 0.016],
      ],
      plate,
    );
    m.ring(bone, addv(a, d, y0 + 0.036), d, r0 + 0.006, 0.0048, seam);
    m.ring(bone, addv(a, d, y1 - 0.036), d, r1 + 0.006, 0.0048, seam);
  };
  for (const s of [j.N, j.F]) {
    shell(B[`fa${s.k}`], s.elbow, s.hand, 0.32, 0.9, 0.059, 0.047);
    shell(B[`sh${s.k}`], s.knee, s.ankle, 0.26, 1.02, 0.066, 0.052);
    m.ball(B[`sh${s.k}`], addv(s.knee, [0.016, 0, 0]), 0.062, plate, { dir: [1, 0, 0], from: 0.45, rows: 10 });
    m.ring(B[`sh${s.k}`], addv(s.knee, [0.069, 0, 0]), [1, 0, 0], 0.036, 0.005, seam);
    // The shoulder: three plates overlapping down the arm.
    for (let i = 0; i < 3; i++) {
      const dir = norm([0, 0.75 - i * 0.55, 0.85 * s.z]);
      const at = addv(s.shoulder, [0, -1, 0], i * 0.036);
      const r = 0.096 - i * 0.006;
      // The top plate sits on the shoulder itself; the lower two move with the arm.
      const on = i === 0 ? B.chest : B[`ua${s.k}`];
      m.ball(on, at, r, plate, { dir, from: 0.64, rows: 8 });
      if (i === 0) m.ring(on, addv(at, dir, Math.cos(0.8) * r), dir, Math.sin(0.8) * (r + 0.001), 0.0045, seam);
    }
    // A boot with a steel sole and a line of heat round it.
    const [x, y, z] = s.ankle;
    const ft = B[`ft${s.k}`];
    m.body(
      [
        cap(ft, [x - 0.004, y + 0.05, z], [x, y + 0.012, z], 0.053, 0.054, 0.03),
        cap(ft, [x - 0.03, y + 0.004, z], [x + 0.1, y - 0.004, z], 0.05, 0.046, 0.03),
        ell(ft, [x + 0.135, y - 0.008, z], [0.06, 0.042, 0.053], 0.03),
      ],
      0.0095,
      plate,
      { clip: (d, _x, yy) => Math.max(d, y - 0.03 - yy) },
    );
    const sole = (yy, h, r, paint, group) =>
      m.lathe(
        ft,
        [x + 0.054, yy, z],
        [0, 1, 0],
        [
          [0, 0],
          [0, r],
          [h, r],
          [h, 0],
        ],
        paint,
        { group, around: 32, squash: 1 },
      );
    // The sole is an oval: a circle drawn out along the foot.
    const from = m.v.length;
    sole(y - 0.046, 0.017, 0.062, steel, 'solid');
    sole(y - 0.03, 0.006, 0.064, seam, 'trim');
    for (let i = from; i < m.v.length; i++) m.v[i][0][0] = x + 0.054 + (m.v[i][0][0] - x - 0.054) * 2.5;
  }
  // The belt, its buckle and the molten core in a steel ring.
  const hipY = j.pelvis[1];
  m.lathe(
    B.pelvis,
    [0, hipY + 0.035, 0],
    [0, 1, 0],
    [
      [0, 0.1],
      [0, 0.116],
      [0.008, 0.124],
      [0.034, 0.124],
      [0.044, 0.115],
      [0.046, 0.095],
    ],
    plate,
    { around: 36, squash: 1.04 },
  );
  const buckle = [0.122, hipY + 0.058, 0];
  m.ball(B.pelvis, buckle, 0.031, steel, { dir: [1, 0, 0], from: 0.5, group: 'trim', rows: 5 });
  m.ball(B.pelvis, addv(buckle, [0.018, 0, 0]), 0.018, seam, { group: 'trim', rows: 6, around: 14 });
  m.ring(B.chest, core, [1, 0.1, 0], 0.036, 0.009, steel);
  m.ball(B.chest, core, 0.027, () => ({ colour: [1, 0.7, 0.3], mat: [0.4, 0, 1, 1] }), {
    group: 'trim',
    rows: 8,
    around: 16,
  });
  return m.file({ rest: bones, hand: handSize(1) });
}
