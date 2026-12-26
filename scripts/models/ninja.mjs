/** Zanei's dress (his art: `docs/references/zanei/concept.jpg`): hood and mask, a sleeveless wrapped jacket, bound forearms, shin guards and tabi. */
import { round, wrapFront } from './jade.mjs';
import { arc, shell, skirt, tone, tube } from './parts.mjs';
import { B } from './person.mjs';
import { addv, cap, lerp3, mix, norm, smooth, sub } from './solid.mjs';

const TAU = Math.PI * 2;

/** Cloth wound round and round a limb: each turn overlaps the last at its own slant. */
function wound(m, bone, a, b, [t0, t1], [r0, r1], turns, wide, paint) {
  const along = sub(b, a);
  for (let i = 0; i < turns; i++) {
    const f = i / (turns - 1);
    m.ring(
      bone,
      addv(a, along, mix(t0, t1, f)),
      norm([i % 2 ? 0.34 : 0.12, 1, i % 3 ? 0.16 : -0.12]),
      mix(r0, r1, f),
      wide,
      paint,
      { group: 'solid', around: 20 },
    );
  }
}

/** A narrow loose end of cloth hanging off a limb, cut to a swallowtail. */
function looseEnd(m, bones, from, to, wide, paint) {
  const at = (u, v) => {
    const notch = u > 0.99 ? (0.5 - Math.abs(v - 0.5)) * 0.035 : 0;
    return [
      mix(from[0], to[0], u) + Math.sin(u * 5) * 0.012,
      mix(from[1], to[1], u) + notch,
      mix(from[2], to[2], u) + (v - 0.5) * wide * mix(0.8, 1.2, u),
    ];
  };
  m.sheet(at, 8, 4, () => bones, paint, { flip: true });
}

export function ninjaDress(m, j, w, S, k, trunk, under) {
  const [jacket, shade, trim, strap, wrap, sole, guard] = [
    S.cloth(tone(w.jacket)),
    S.cloth(tone(w.jacketShade)),
    S.cloth(tone(w.trim)),
    S.leather(tone(w.strap)),
    S.cloth(tone(w.wrap)),
    S.leather(tone(w.sole)),
    S.leather(tone(w.guard)),
  ];
  const [cy, py] = [j.chest[1], j.pelvis[1]];

  // The jacket's skirt: short, open in front, its hem frayed and its front edges bound in violet.
  skirt(
    m,
    j,
    (p, n, u, v) => (v < 0.05 || v > 0.95 ? trim : Math.sin(v * 44) > 0.82 && u > 0.2 ? shade : jacket)(p, n),
    {
      to: py - 0.17,
      flare: 0.17,
      open: 0.16,
      torn: 0.018,
      k: k * 1.04,
      folds: 7,
      depth: 0.09,
    },
  );
  // Two fronts crossed over the chest, each with a broad violet edge.
  const front = (from, to, out) => {
    wrapFront(m, j, trunk, [from, to], out, 0.24, jacket);
    wrapFront(m, j, trunk, [from * 0.74, to * 0.74 - Math.sign(from) * 0.1], out + 0.013, 0.13, trim);
  };
  front(-1.0, 0.5, 0.01);
  front(1.0, -0.5, 0.017);
  // The collar carries the same edge round the back of the neck.
  tube(
    m,
    () => B.chest,
    arc([0.05, cy + 0.075, 0.115 * k], [-0.17 * k, cy + 0.125, 0], [0.05, cy + 0.075, -0.115 * k], 14),
    0.024 * k,
    trim,
    'solid',
    8,
  );
  // A strap from the near shoulder to the far hip.
  tube(
    m,
    (t) => (t < 0.7 ? B.chest : B.pelvis),
    Array.from({ length: 12 }, (_, i) => {
      const u = i / 11;
      return round(trunk, mix(cy + 0.07, py + 0.1, u), mix(1.15, -0.95, u), 0.03);
    }),
    0.0125,
    strap,
    'solid',
    6,
  );

  // The sash: folds wound one over another, tied at his side with one short end.
  for (const [y, r, tall, lean] of [
    [0.012, 0.128, 0.034, 0.05],
    [0.044, 0.13, 0.032, -0.06],
    [0.074, 0.124, 0.028, 0.04],
  ])
    m.lathe(
      B.pelvis,
      [0, py + y, 0],
      norm([0.02, 1, lean]),
      [
        [-0.004, (r - 0.022) * k],
        [0.002, (r + 0.003) * k],
        [tall * 0.5, (r + 0.009) * k],
        [tall, (r + 0.002) * k],
        [tall + 0.004, (r - 0.022) * k],
      ],
      strap,
      { around: 30, squash: 1.08 },
    );
  m.ball(B.pelvis, [0.085 * k, py + 0.05, 0.112 * k], 0.026, strap, { rows: 8, around: 12 });
  looseEnd(m, [B.pelvis, B.clA, 0.5], [0.1 * k, py + 0.04, 0.12 * k], [0.13 * k, py - 0.13, 0.15 * k], 0.045, strap);

  for (const s of [j.N, j.F]) {
    // The jacket's shoulder, and the violet binding of the armhole.
    const out = norm([0, 0.35, s.z]);
    m.ball(B.chest, addv(s.shoulder, [0, 0.002, -0.012 * s.z]), 0.082 * k, jacket, {
      dir: norm([0, 0.95, 0.35 * s.z]),
      from: 0.2,
      rows: 8,
      around: 20,
    });
    m.ring(B.chest, addv(s.shoulder, [0, -0.012, 0.006 * s.z]), out, 0.075 * k, 0.017, trim, { around: 24 });

    // Bound forearms, from below the elbow over the back of the hand.
    const fa = B[`fa${s.k}`];
    wound(m, fa, s.elbow, s.hand, [0.16, 0.93], [0.052 * k, 0.04 * k], 9, 0.0185, wrap);
    const end = lerp3(s.elbow, s.hand, 0.2);
    looseEnd(m, [fa, fa, 1], addv(end, [-0.045 * k, 0, 0.01]), addv(end, [-0.1, -0.13, 0.02]), 0.024, wrap);

    // Baggy trousers, gathered over the guards just under the knee.
    const [th, sh] = [B[`th${s.k}`], B[`sh${s.k}`]];
    const cuff = lerp3(s.knee, s.ankle, 0.2);
    m.body(
      [
        cap(th, lerp3(s.hip, s.knee, 0.12), lerp3(s.hip, s.knee, 0.86), 0.094 * k, 0.104 * k, 0.05),
        cap(sh, lerp3(s.knee, s.ankle, 0.04), cuff, 0.106 * k, 0.076 * k, 0.05),
      ],
      0.0125,
      (p, n) => {
        const a = Math.atan2(p[2] - s.hip[2], p[0]);
        const q = under(p, n);
        // Creases that run down into the gather.
        const crease = smooth(0.86, 1, Math.sin(a * 6 + p[1] * 9)) * 0.34;
        return { ...q, colour: q.colour.map((x) => x * (1 - crease)) };
      },
    );
    m.ring(sh, cuff, [0.05, 1, 0], 0.066 * k, 0.012, S.cloth(tone(w.hood)), { group: 'solid', around: 20 });

    // Leather over the shin, held by straps that cross.
    shell(m, sh, s.knee, s.ankle, [0.27, 0.88], [0.063 * k, 0.05 * k], guard, strap);
    const shin = sub(s.ankle, s.knee);
    for (const [t, lean] of [
      [0.36, 0.42],
      [0.44, -0.4],
      [0.68, 0.4],
      [0.76, -0.38],
    ])
      m.ring(sh, addv(s.knee, shin, t), norm([lean, 1, 0.1]), mix(0.071, 0.057, t) * k, 0.0105, strap, {
        group: 'solid',
        around: 22,
      });

    // Tabi: the big toe apart from the rest, a sole under it, two violet straps over the foot.
    const [x, y, z] = s.ankle;
    const ft = B[`ft${s.k}`];
    const inner = -s.z;
    m.body(
      [
        cap(ft, [x - 0.004, y + 0.04, z], [x - 0.012, y - 0.004, z], 0.045, 0.044, 0.03),
        cap(ft, [x - 0.012, y, z], [x + 0.09, y - 0.018, z], 0.042, 0.036, 0.03),
        cap(
          ft,
          [x + 0.095, y - 0.02, z + inner * 0.02],
          [x + 0.16, y - 0.027, z + inner * 0.024],
          0.021,
          0.0185,
          0.006,
        ),
        cap(
          ft,
          [x + 0.095, y - 0.02, z - inner * 0.014],
          [x + 0.148, y - 0.026, z - inner * 0.021],
          0.027,
          0.023,
          0.006,
        ),
      ],
      0.0105,
      under,
      { clip: (d, _x, yy) => Math.max(d, y - 0.046 - yy) },
    );
    m.body([cap(ft, [x - 0.045, y - 0.05, z], [x + 0.148, y - 0.05, z], 0.053, 0.053, 0.02)], 0.0105, sole, {
      clip: (d, _x, yy) => Math.max(d, Math.abs(yy - (y - 0.049)) - 0.011),
    });
    for (const [a, b, back] of [
      [0.1, 0.045, 0.01],
      [0.045, 0.072, 0.04],
    ])
      tube(
        m,
        () => ft,
        arc([x + a, y - 0.044, z - 0.054], [x + a - back, y + b, z], [x + a, y - 0.044, z + 0.054], 9),
        0.0095,
        trim,
      );
  }
}

/** Hood, brow band and mask, with nothing at all to be seen in the gap between them. */
export function ninjaHead(m, j, h, R, w, S) {
  const [hood, fold, band] = [S.cloth(tone(w.hood)), S.cloth(tone(w.hoodShade)), S.cloth(tone(w.band))];
  const head = (a, y, r) => {
    const s = Math.sqrt(Math.max(0, 1 - y * y));
    return [h[0] + Math.cos(a) * s * r, h[1] + y * r, h[2] + Math.sin(a) * s * r];
  };
  const on = () => [B.head, B.head, 1];
  // The gap: empty dark.
  m.ball(B.head, h, R * 1.025, () => ({ colour: [0.008, 0.007, 0.014], mat: [1, 0, 0, 0] }), {
    dir: [1, 0.02, 0],
    from: 0.42,
    rows: 12,
    around: 26,
  });
  // The mask: up over the bridge of the nose, down under the chin.
  const mask = (u, v) => {
    const a = (v - 0.5) * 2 * 1.5;
    const top = -0.2 + 0.13 * Math.exp(-((a / 0.3) ** 2)) + 0.1 * Math.abs(a / 1.5);
    const y = mix(top, -0.985, u);
    const nose = 0.085 * Math.exp(-((a / 0.2) ** 2)) * smooth(0.6, 0.05, u);
    const crease = 0.012 * Math.sin(u * 15 + Math.abs(a) * 3) * smooth(0, 0.2, u);
    return head(a, y, R * (1.05 + nose + crease));
  };
  m.sheet(
    mask,
    18,
    30,
    on,
    (p, n, u, v) => (u < 0.055 || Math.sin(u * 15 + Math.abs(v - 0.5) * 9) > 0.9 ? fold : hood)(p, n),
    { flip: true },
  );
  // The hood round the sides and back; its edge stands beside the eyes.
  const cowl = (u, v) => {
    const a = mix(1.0, TAU - 1.0, v);
    const y = mix(0.42, -0.97, u);
    const edge = 0.02 * smooth(0.08, 0, Math.min(v, 1 - v));
    return head(a, y, R * (1.075 + edge + 0.008 * Math.sin(u * 8 + a * 5)));
  };
  m.sheet(
    cowl,
    14,
    34,
    on,
    (p, n, u, v) => (v < 0.02 || v > 0.98 || Math.sin(u * 8 + v * 26) > 0.94 ? fold : hood)(p, n),
    { flip: true },
  );
  m.ball(B.head, h, R * 1.07, hood, { dir: [-0.04, 1, 0], from: 0.65, rows: 12, around: 34 });
  // The brow band, wound twice and pulled lower at the back.
  for (const [y, r, half, lean, paint] of [
    [0.52, 0.94, 0.024, 0.1, band],
    [0.72, 0.79, 0.026, 0.02, band],
    [0.62, 0.885, 0.007, 0.07, fold],
  ])
    m.lathe(
      B.head,
      addv(h, [0, y * R, 0]),
      norm([lean, 1, 0.03]),
      [
        [-half, r * R * 1.0],
        [-half * 0.9, r * R * 1.085],
        [0, r * R * 1.105],
        [half * 0.9, r * R * 1.06],
        [half, r * R * 0.95],
      ],
      paint,
      { around: 34 },
    );
  // Cloth gathered round the neck.
  for (const [y, r, thick, lean, paint] of [
    [0.05, 0.106, 0.03, 0.12, hood],
    [0.088, 0.094, 0.028, 0.02, fold],
    [0.122, 0.084, 0.025, 0.16, hood],
  ])
    m.lathe(
      B.chest,
      [0.006, j.chest[1] + y, 0],
      norm([lean, 1, 0]),
      Array.from({ length: 9 }, (_, i) => {
        const a = (i / 8) * TAU;
        return [-Math.sin(a) * thick, r + Math.cos(a) * thick * 0.8];
      }),
      paint,
      { around: 26 },
    );
}
