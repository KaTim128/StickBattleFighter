import { hand, handSize } from './hand.mjs';
import { feet, SURFACE, tone } from './parts.mjs';
import { B, BONES, rest } from './person.mjs';
import { addv, cap, cracks, cut, ell, fbm, lerp3, Model, mix, norm, reseed, smooth } from './solid.mjs';

/** How big his hands are: swollen like the rest of him. */
const HAND = handSize(1.12, 1.15);

/**
 * Gutrot (owner, 26/12/2026: "look better as a fat zombie, ensure limbs look well made"): a bloated corpse, all slack weight and no muscle. A great belly
 * hangs over his hips in two folds and swings on a bone of its own (`lua`, turned by `sway` in `src/rendering/figure3d/belly-sway.ts`), flesh rolls down
 * his sides and back, his arms and legs are thick from end to end with creases at the joints, and his bare feet carry it all. The skin is pale and mottled
 * with dark veins and livid patches; it has split over his belly and his ribs. What is left of a vest and a pair of trousers clings to him.
 */
export function gutrot(bones, skin) {
  reseed(23);
  const j = rest(bones);
  const m = new Model(BONES);
  const P = skin.palette;
  const [FLESH, PALE, LIVID] = [tone(P.skin), tone(P.skinLit), [0.3, 0.17, 0.24]];
  const [RAW, DEEP, BILE] = [tone(skin.belly.exposed), [0.17, 0.03, 0.035], [0.68, 0.62, 0.24]];
  const VEST = SURFACE.cloth([0.66, 0.6, 0.47]);
  const TROUSERS = SURFACE.cloth(tone(P.armour));
  const [hip, top] = [j.pelvis[1], j.chest[1]];
  const BELLY = B.lua;

  // ---- where he has split open: a tear low on the near side of the belly and one over the ribs
  const tear = [0.36, hip + 0.17, 0.12];
  const flank = [0.03, top - 0.245, 0.262];
  const off = (p, q, [a, b, c]) => Math.hypot((p[0] - q[0]) / a, (p[1] - q[1]) / b, (p[2] - q[2]) / c);
  const ragged = (p) => 0.26 * (fbm(p, 26) - 0.5);
  let split = true;
  const wound = (p) =>
    split ? Math.min(off(p, tear, [0.11, 0.088, 0.12]), off(p, flank, [0.1, 0.088, 0.09])) + ragged(p) : 9;

  const rot = (p, n) => {
    const blotch = smooth(0.46, 0.62, fbm(p, 7));
    const pale = smooth(0.5, 0.7, fbm(addv(p, [5, 1, 2]), 5));
    // Blood settles in the dead: whatever faces the floor is darker and livid.
    const low = smooth(0.1, 0.85, -n[1]) * 0.55 + smooth(0.58, 0.72, fbm(addv(p, [1, 7, 3]), 9)) * 0.5;
    const warp = addv(p, [fbm(p, 8), fbm(addv(p, [3, 0, 0]), 8), fbm(addv(p, [0, 3, 0]), 8)], 0.12);
    const vein = (1 - smooth(0.008, 0.034, cracks(warp, 4.6))) * smooth(0.42, 0.6, fbm(addv(p, [9, 9, 9]), 4));
    const w = wound(p);
    const sore = 1 - smooth(1, 1.38, w);
    const grime = mix(0.8, 1.1, fbm(p, 30));
    let c = lerp3(FLESH, PALE, pale * 0.75);
    c = lerp3(
      c,
      FLESH.map((x) => x * 0.62),
      blotch * 0.55,
    );
    c = lerp3(c, LIVID, Math.min(0.7, low));
    c = lerp3(c, [0.13, 0.13, 0.17], vein * 0.62);
    c = lerp3(c, [0.36, 0.12, 0.13], sore * 0.8);
    if (w < 1) c = lerp3(DEEP, RAW, smooth(0.35, 1, w) * mix(0.6, 1.1, fbm(p, 24)));
    return {
      colour: c.map((x) => Math.min(1, x * grime)),
      mat: [w < 1 ? 0.24 : mix(0.42, 0.7, fbm(p, 16)), 0, 0, 0],
    };
  };

  // ---- the vest: torn off above the belly, holed, and hanging from two straps
  const inVest = ([x, y, z]) => {
    const side = Math.abs(z);
    const tatter = 0.055 * Math.sin(Math.atan2(z, x) * 9) + 0.12 * (fbm([x, y, z], 17) - 0.5);
    const hem = top - 0.235 + (x < 0 ? -0.1 : 0) + tatter;
    const neck = top - 0.02 - 0.5 * Math.max(0, 0.13 - side) * (x > 0 ? 1 : 0.4);
    const strap = side < 0.165 - 0.05 * smooth(top - 0.09, top + 0.03, y);
    if (y < hem || (y > neck && side < 0.075) || (y > top - 0.09 && !strap) || y > top + 0.09) return false;
    return fbm([x + 4, y, z], 11) < 0.7 && off([x, y, z], flank, [0.125, 0.11, 0.12]) > 1;
  };
  const waist = (p) => hip - 0.035 + 0.02 * Math.sin(Math.atan2(p[2], p[0]) * 3);
  const trunk = (p, n) => {
    if (p[1] < waist(p)) return TROUSERS(p);
    if (!inVest(p)) return rot(p, n);
    const q = VEST(p);
    const filth = smooth(0.46, 0.7, fbm(addv(p, [2, 6, 1]), 6)) * 0.6;
    return { ...q, colour: lerp3(q.colour, [0.2, 0.13, 0.07], filth) };
  };
  const guts = [
    [0.0, 0.03, -0.05],
    [0.016, 0.034, 0.012],
    [0.008, -0.004, 0.05],
    [0.02, -0.02, -0.012],
    [0.0, -0.046, 0.02],
  ];
  const prims = [
    // The belly: a great drum, and the fold of it that hangs over the hips.
    ell(BELLY, [0.15, hip + 0.16, 0], [0.275, 0.222, 0.276], 0.05),
    ell(BELLY, [0.2, hip + 0.005, 0], [0.205, 0.138, 0.238], 0.03),
    // The trunk under it, the flesh over his hips and his seat.
    cap(B.pelvis, [0, hip + 0.24, 0], [-0.01, hip + 0.02, 0], 0.2, 0.19, 0.06),
    ell(B.pelvis, [-0.02, hip - 0.02, 0], [0.18, 0.13, 0.225], 0.05),
    ...[-1, 1].flatMap((z) => [
      ell(B.pelvis, [-0.035, hip + 0.12, 0.155 * z], [0.15, 0.085, 0.115], 0.03),
      ell(B.chest, [-0.05, top - 0.25, 0.15 * z], [0.15, 0.075, 0.105], 0.03),
      ell(B.pelvis, [-0.13, hip - 0.02, 0.095 * z], [0.13, 0.135, 0.12], 0.04),
      // Slack flesh hanging off the chest.
      ell(B.chest, [0.128, top - 0.128, 0.098 * z], [0.108, 0.082, 0.108], 0.022),
      cap(B.chest, [-0.02, top + 0.045, 0.03 * z], [-0.01, top - 0.005, 0.18 * z], 0.105, 0.105, 0.06),
    ]),
    ell(B.chest, [0.0, top - 0.13, 0], [0.19, 0.17, 0.225], 0.06),
    ell(B.chest, [-0.09, top - 0.01, 0], [0.15, 0.13, 0.2], 0.07),
    // No neck to speak of: a collar of fat the head sinks into.
    ell(B.chest, [0.035, top + 0.06, 0], [0.145, 0.062, 0.15], 0.035),
    // Boils along the back and the shoulder.
    ...[
      [-0.2, top - 0.06, 0.09, 0.03],
      [-0.215, top - 0.13, 0.03, 0.022],
      [-0.12, top + 0.095, 0.11, 0.026],
      [0.2, hip + 0.3, 0.2, 0.02],
    ].map(([x, y, z, r]) => ell(y > hip + 0.35 ? B.chest : BELLY, [x, y, z], [r, r, r], 0.012, 1)),
    cut(tear, [0.074, 0.056, 0.078], 0.02),
    cut(flank, [0.074, 0.064, 0.052], 0.018),
  ];
  m.body(
    prims,
    0.015,
    (p, n, paints) => {
      const q = trunk(p, n);
      const boil = smooth(0.45, 0.85, paints[1] ?? 0);
      return boil > 0 ? { colour: lerp3(q.colour, BILE, boil), mat: [mix(q.mat[0], 0.2, boil), 0, 0, 0] } : q;
    },
    // Cloth has a thickness: its torn edge stands off the skin. A navel sinks into the belly.
    {
      clip: (d, x, y, z) => {
        if (Math.abs(d) > 0.05) return d;
        const navel = 0.03 * Math.exp(-((Math.hypot(y - hip - 0.075, z + 0.02) / 0.021) ** 2)) * (x > 0.2 ? 1 : 0);
        return d - (y > hip + 0.1 && inVest([x, y, z]) ? 0.009 : 0) + navel;
      },
    },
  );
  // What shows in the tears: loops of gut, and three ribs.
  const gut = (p) => ({
    colour: lerp3([0.62, 0.3, 0.27], [0.4, 0.13, 0.15], fbm(p, 18)),
    mat: [0.2, 0, 0, 0],
  });
  for (let i = 0; i < guts.length - 1; i++) {
    const [a, b] = [guts[i], guts[i + 1]].map((o) => addv(addv(tear, o), [-0.026, 0, 0]));
    m.body([cap(BELLY, a, b, 0.02, 0.019, 0.01)], 0.009, gut, { group: 'trim' });
  }
  for (const [i, y] of [0.036, 0.002, -0.032].entries()) {
    const at = (t) => addv(flank, [0.07 * t, y - 0.012 * t, -0.012 - 0.018 * Math.abs(t)]);
    m.body(
      [cap(B.chest, at(-1), at(0), 0.0095, 0.012, 0.008), cap(B.chest, at(0), at(1), 0.012, 0.009, 0.008)],
      0.008,
      (p) => ({ ...SURFACE.bone([0.8, 0.74, 0.58])(p), mat: [0.5 + i * 0.05, 0, 0, 0] }),
      { group: 'trim' },
    );
  }

  // The tears are in the trunk only.
  split = false;
  // ---- arms and legs: thick from end to end, creased at the joints, slack on the underside
  for (const s of [j.N, j.F]) {
    const [ua, fa, th, sh] = ['ua', 'fa', 'th', 'sh'].map((n) => B[n + s.k]);
    const out = (p, x, y, z) => [p[0] + x, p[1] + y, p[2] + z * s.z];
    const arm = (t) => lerp3(s.shoulder, s.elbow, t);
    const fore = (t) => lerp3(s.elbow, s.hand, t);
    m.body(
      [
        ell(ua, out(s.shoulder, -0.005, -0.015, 0.026), [0.118, 0.115, 0.104], 0.04),
        cap(ua, out(arm(0.15), 0, 0, 0.024), out(arm(0.88), 0, 0, 0.012), 0.104, 0.086, 0.035),
        // The flesh that hangs off the back of the upper arm.
        ell(ua, out(arm(0.56), -0.052, 0, 0.014), [0.075, 0.1, 0.08], 0.03),
        ell(fa, out(fore(0.2), 0.004, 0, 0.012), [0.094, 0.088, 0.088], 0.022),
        cap(fa, out(fore(0.3), 0, 0, 0.008), fore(0.8), 0.086, 0.064, 0.03),
        ell(fa, fore(0.84), [0.068, 0.034, 0.064], 0.014),
        cap(fa, fore(0.84), fore(0.97), 0.046, 0.043, 0.02),
      ],
      0.015,
      rot,
    );
    hand(m, s, HAND, rot, { fan: 1.25, tint: (c) => c.map((x, i) => x * [0.42, 0.38, 0.3][i]) });

    const leg = (t) => out(lerp3(s.hip, s.knee, t), 0, 0, mix(0.05, 0.03, t));
    const calf = (t) => out(lerp3(s.knee, s.ankle, t), 0, 0, mix(0.03, 0.008, t));
    // The trousers are rags below the knee, and one knee has gone through.
    const torn = (p) => {
      const a = Math.atan2(p[2] - s.knee[2], p[0]);
      const edge = s.knee[1] * (s.k === 'N' ? 0.52 : 0.78) + 0.04 * Math.sin(a * 7 + s.z) + 0.09 * (fbm(p, 15) - 0.5);
      const hole = s.k === 'N' && off(p, out(s.knee, 0.13, 0.045, 0.05), [0.09, 0.062, 0.07]) + ragged(p) < 1;
      return p[1] < edge || hole;
    };
    m.body(
      [
        cap(th, leg(0.02), leg(0.62), 0.152, 0.14, 0.05),
        ell(th, out(leg(0.36), -0.02, 0, 0.022), [0.155, 0.13, 0.128], 0.04),
        ell(th, out(leg(0.82), 0.012, 0, 0), [0.136, 0.066, 0.126], 0.024),
        cap(sh, calf(0.02), calf(0.5), 0.112, 0.12, 0.024),
        ell(sh, out(calf(0.38), -0.03, 0, 0), [0.112, 0.105, 0.112], 0.035),
        cap(sh, calf(0.5), calf(0.86), 0.112, 0.082, 0.04),
        // The shin's fat settles over the foot.
        ell(sh, out(calf(0.82), 0.004, 0, 0), [0.094, 0.038, 0.088], 0.016),
        cap(sh, calf(0.84), s.ankle, 0.066, 0.058, 0.02),
      ],
      0.016,
      (p, n) => (torn(p) ? rot(p, n) : TROUSERS(p)),
      { clip: (d, x, y, z) => (Math.abs(d) < 0.05 && !torn([x, y, z]) ? d - 0.008 : d) },
    );
  }
  feet(m, j, rot, 1.8);

  // ---- the head: round and faceless like every fighter's, sunk into its own chins, slime running down from the crown
  const [h, R] = [j.head, bones.headRadius];
  const slime = tone(skin.slimed.drip);
  m.body(
    [
      ell(B.head, h, [R, R, R], 0.03),
      ell(B.head, addv(h, [0.03, -R * 0.66, 0]), [R * 0.86, R * 0.4, R * 0.94], 0.02),
      ell(B.head, addv(h, [0.012, -R * 0.98, 0]), [R * 0.84, R * 0.3, R * 0.92], 0.016),
    ],
    0.0115,
    (p, n) => {
      const q = rot(p, n);
      const a = Math.atan2(p[2], p[0] - h[0]);
      const run = smooth(-0.02, 0.05, (p[1] - h[1]) / R - 0.3 + 0.36 * Math.sin(a * 5) * Math.sin(a * 3 + 1));
      // A flap of the scalp is gone, down to the bone.
      const bare = off(p, addv(h, norm([-0.1, 0.62, 0.78]), R), [0.085, 0.075, 0.085]) + ragged(p);
      if (bare < 1)
        return { colour: lerp3([0.76, 0.7, 0.55], [0.35, 0.1, 0.1], smooth(0.62, 0.95, bare)), mat: [0.45, 0, 0, 0] };
      return { colour: lerp3(q.colour, slime, run * 0.8), mat: [mix(q.mat[0], 0.16, run), 0, 0, 0] };
    },
  );
  return m.file({ rest: bones, hand: HAND });
}
