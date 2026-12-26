import { readFileSync } from 'node:fs';
import { B } from './person.mjs';
import { addv, cap, ell, mix, norm, oval, smooth } from './solid.mjs';

/** Where a hand's joints are; the game bends them at the same places (`src/rendering/figure3d/hand-pose.ts`). */
const RIG = JSON.parse(readFileSync(new URL('../../src/rendering/figure3d/hand-rig.json', import.meta.url), 'utf8'));

/** A closed fist, for hands without finger bones of their own: folded at the knuckles and at the middle joint, radians. */
const CLOSED = { fingers: [1.5, 1.74], thumb: [-0.42, -0.62, -0.66], roll: 0.6 };

/** How large a body's hands are: they grow with it, but slim figures keep hands that can be read from a distance. */
export const handSize = (k, arms = 1) => (0.42 + 0.78 * k) * mix(1, arms, 0.4);

/**
 * One hand, open and flat, hanging from the wrist with its thumb to the front and its palm to the body: a palm with knuckles and the ball of the thumb, four
 * fingers of their own lengths in two parts, and a thumb. `fan` spreads the fingers further. `lower`: a hand of the second pair of arms, which only has one
 * bone, so it is modelled closed.
 */
export function hand(m, s, size, paint, { fan = 1, lower = null, tint = (c) => c } = {}) {
  const { z } = s;
  const wrist = lower ? addv(s.hand, lower.drop) : s.hand;
  const bone = (n) => (lower ? lower.bone : B[n + s.k]);
  const at = (x, y, out) => addv(wrist, [x * size, y * size, out * z * size]);
  const [ha, soft] = [bone('ha'), 0.014 * size];
  // The painter knows a body by the places on it: a hand of the lower pair is painted like the upper one's.
  const colour = (p, n) => paint(lower ? addv(p, lower.drop, -1) : p, n);
  const closed = lower ? closing(wrist, size, z) : null;
  const turned = closed ? (p, n) => colour(closed.back(p), n) : colour;
  const place = closed ? closed.palm : (p) => p;

  const K = RIG.knuckleM;
  const palm = [
    cap(ha, at(0, 0.03, 0), at(0, -0.02, 0), 0.0275 * size, 0.0265 * size, soft),
    oval(
      ha,
      at(0.001, -0.026, 0),
      at(0.001, -0.06, 0),
      [0.033 * size, 0.0205 * size],
      [0.0405 * size, 0.0185 * size],
      soft,
    ),
    ell(ha, at(0.025, -0.034, -0.011), [0.0175 * size, 0.028 * size, 0.0165 * size], soft),
    ell(ha, at(-0.027, -0.04, -0.008), [0.0135 * size, 0.028 * size, 0.0145 * size], soft),
    ...RIG.across.map((x) =>
      ell(
        ha,
        at(x, -K + 0.004, 0.006),
        [0.0125, 0.0135, 0.0125].map((r) => r * size),
        soft,
      ),
    ),
  ];
  const first = m.v.length;
  m.body(palm, 0.0078 * Math.max(0.8, size), turned);
  if (closed)
    for (let i = first; i < m.v.length; i++) {
      m.v[i][1] = closed.normal(m.v[i][1]);
      m.v[i][0] = place(m.v[i][0]);
    }

  /** A finger: rings round a line from `from` along `dir`, bent at `joints` ([how far along, the bone beyond it]). */
  const digit = (from, dir, long, wide, joints, root) => {
    const d = norm(dir);
    const u = norm([d[1], -d[0], 0]);
    const w = [u[1] * d[2] - u[2] * d[1], u[2] * d[0] - u[0] * d[2], u[0] * d[1] - u[1] * d[0]];
    const stops = [
      0,
      ...joints.flatMap(([t]) => [t - 0.0075, t, t + 0.0075]),
      long * 0.7,
      long * 0.88,
      long * 0.97,
      long,
    ]
      .filter((t, i, all) => i === 0 || t > all[i - 1] + 0.002)
      .map((t) => Math.min(t, long));
    const rows = stops.map((t) => {
      // Fuller at each joint, slimmer between, round at the tip.
      const near = Math.max(...joints.map(([j]) => Math.exp(-(((t - j) / 0.009) ** 2))), 0);
      const tip = Math.max(0, (t - (long - wide * 0.9)) / (wide * 0.9));
      const r = wide * mix(1, 0.84, t / long) * (0.95 + 0.07 * near) * Math.sqrt(Math.max(0.02, 1 - tip * tip * 0.98));
      const share = [];
      let on = root;
      for (const [j, next] of joints) {
        const k = smooth(j - 0.008, j + 0.008, t);
        if (k > 0 && k < 1) share.push([on, next, 1 - k]);
        if (k > 0.5) on = next;
      }
      const skin = share[0] ?? [on, on, 1];
      return Array.from({ length: 9 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2;
        const out = addv([u[0] * Math.cos(a), u[1] * Math.cos(a), u[2] * Math.cos(a)], w, Math.sin(a));
        const p = addv(addv(from, d, t * size), out, r * size);
        const n = tip > 0 ? norm(addv(out, d, tip * 1.4)) : out;
        const q = colour(p, n);
        // A nail on the back of the last joint.
        const nail = t > long * 0.72 && t < long * 0.96 && out[2] * z > 0.72;
        const shown = nail ? { ...q, colour: tint(q.colour) } : q;
        return closed
          ? m.push(closed.at(p, t, joints), closed.turn(n, t, joints), shown.colour, shown.mat, [ha, ha, 1])
          : m.push(p, n, shown.colour, shown.mat, skin);
      });
    });
    for (let i = 0; i < rows.length - 1; i++)
      for (let j = 0; j < 8; j++) {
        const [a, b, c, e] = [rows[i][j], rows[i + 1][j], rows[i][j + 1], rows[i + 1][j + 1]];
        m.groups.solid.push(a, b, c, c, b, e);
      }
    // Closed at the very tip, or the outline would have a hole there.
    const end = addv(from, d, long * size);
    const q = colour(end, d);
    const bone = joints.at(-1)[1];
    const tip = closed
      ? m.push(closed.at(end, long, joints), closed.turn(d, long, joints), q.colour, q.mat, [ha, ha, 1])
      : m.push(end, d, q.colour, q.mat, [bone, bone, 1]);
    const last = rows.at(-1);
    for (let j = 0; j < 8; j++) m.groups.solid.push(last[j], tip, last[j + 1]);
  };
  const start = 0.02;
  for (let i = 0; i < 4; i++) {
    const [one, two] = i < 2 ? ['f1', 'f2'] : ['g1', 'g2'];
    digit(
      at(RIG.across[i], -K + start, 0),
      [RIG.fan[i] * 0.55 * fan, -1, 0],
      start + (RIG.jointM + RIG.tipM) * (i === 3 ? 0.82 : 1) * mix(1, RIG.long[i], 0.9),
      RIG.fingerM * (i === 3 ? 0.88 : 1),
      [
        [start, bone(one)],
        [start + RIG.jointM, bone(two)],
      ],
      ha,
    );
  }
  const [tx, ty, tz] = RIG.thumbAt;
  digit(
    at(tx, ty, tz),
    [RIG.thumbDir[0], RIG.thumbDir[1], RIG.thumbDir[2] * z],
    RIG.thumbM,
    RIG.thumbWideM,
    [[0.004, bone('tm')]],
    ha,
  );
}

/** A plain rounded hand, without fingers or thumb. */
export function plainHand(m, s, size, paint) {
  const at = (y) => addv(s.hand, [0, y * size, 0]);
  const parts = [
    cap(B[`ha${s.k}`], at(0.03), at(-0.02), 0.0275 * size, 0.032 * size, 0.014 * size),
    ell(
      B[`ha${s.k}`],
      at(-0.052),
      [0.044, 0.05, 0.042].map((r) => r * size),
      0.02 * size,
    ),
  ];
  m.body(parts, 0.0085 * Math.max(0.8, size), paint);
}

/** The places of an open hand's points once it is closed for good. */
function closing(wrist, size, z) {
  const x = (a) => (p) => [p[0], p[1] * Math.cos(a) - p[2] * Math.sin(a), p[1] * Math.sin(a) + p[2] * Math.cos(a)];
  const y = (a) => (p) => [p[0] * Math.cos(a) + p[2] * Math.sin(a), p[1], -p[0] * Math.sin(a) + p[2] * Math.cos(a)];
  const round = (turn, c) => (p) => addv(turn(addv(p, c, -1)), c);
  const knuckle = addv(wrist, [0, -RIG.knuckleM * size, 0]);
  const joint = addv(knuckle, [0, -RIG.jointM * size, 0]);
  const [t1, t2, roll] = [x(CLOSED.fingers[0] * z), x(CLOSED.fingers[1] * z), y(CLOSED.roll * z)];
  const palm = round(roll, wrist);
  const thumbAt = addv(wrist, [RIG.thumbAt[0] * size, RIG.thumbAt[1] * size, RIG.thumbAt[2] * size * z]);
  const thumb = swing(
    norm([RIG.thumbDir[0], RIG.thumbDir[1], RIG.thumbDir[2] * z]),
    norm([CLOSED.thumb[0], CLOSED.thumb[1], CLOSED.thumb[2] * z]),
  );
  const past = (t, [j]) => t > j;
  return {
    palm,
    back: (p) => p,
    normal: roll,
    at: (p, t, joints) => {
      if (joints.length === 1) return palm(past(t, joints[0]) ? round(thumb, thumbAt)(p) : p);
      if (past(t, joints[1])) p = round(t2, joint)(p);
      if (past(t, joints[0])) p = round(t1, knuckle)(p);
      return palm(p);
    },
    turn: (n, t, joints) => {
      if (joints.length === 1) return roll(past(t, joints[0]) ? thumb(n) : n);
      if (past(t, joints[1])) n = t2(n);
      if (past(t, joints[0])) n = t1(n);
      return roll(n);
    },
  };
}
/** The shortest turn from one direction to another. */
function swing(a, b) {
  const v = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const c = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  return (p) => {
    const q = [v[1] * p[2] - v[2] * p[1], v[2] * p[0] - v[0] * p[2], v[0] * p[1] - v[1] * p[0]];
    const h = (v[0] * p[0] + v[1] * p[1] + v[2] * p[2]) / Math.max(1e-3, 1 + c);
    return p.map((x, i) => x * c + q[i] + v[i] * h);
  };
}
