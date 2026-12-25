import { feather, tube } from './parts.mjs';
import {
  addv,
  clamp,
  cracks,
  cross,
  dist,
  ell,
  fbm,
  Model,
  mix,
  norm,
  oval,
  reseed,
  rgb,
  rnd,
  smooth,
  sub,
} from './solid.mjs';

/**
 * Mimic's animals as solid bodies (TD-419), built from the same anatomy the flat drawing uses (`src/data/presentation/beast-bodies.ts`): the chains of flesh of
 * trunk and limbs grow into one skin, the jaw stays loose, and coat, plates, claws, teeth and feathers are set on it. The bones are the animal's own, so every pose
 * and move carries over unchanged.
 */
const lerp = (a, b, k) => a.map((x, i) => mix(x, b[i], k));
const lit = (c, k) => c.map((x) => clamp(x * k));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const swap = (name) => (/^n[fhw]/.test(name) ? `f${name.slice(1)}` : name);
const flip = (p) => [p[0], p[1], -p[2]];
const curve = (p0, p1, p2, p3, u) =>
  0.5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (3 * p1 - p0 - 3 * p2 + p3) * u ** 3);

/**
 * What each hide is like: how it is dyed, how rough, and how its tufts are set. They are drawn like the fighters (owner, 25/12/2026: "make it 2.5D ... use the
 * fighters as the reference"): plain hide in flat paints, with a few bold tufts for fur and not a pelt of fine hairs.
 */
const HIDE = {
  gorilla: { dye: 0.85, rough: 0.6, every: 0.17, long: 0.72, wide: 0.055, stand: 0.03 },
  bear: { dye: 1, rough: 0.6, every: 0.17, long: 0.78, wide: 0.06, stand: 0.03 },
  panther: { dye: 0.85, rough: 0.55 },
  crocodile: { dye: 1.15, rough: 0.5, scales: true },
  eagle: { dye: 1.2, rough: 0.6, every: 0.085, long: 1.3, wide: 0.05, stand: 0.1, leaf: true },
};

/** A chain of flesh as short oval stretches along a smooth curve through its sections. */
function stretches(flesh, sections, index, paint) {
  const last = sections.length - 1;
  const at = (i, u) => {
    const p = [i - 1, i, i + 1, i + 2].map((j) => sections[clamp(j, 0, last)]);
    return [1, 2, 3, 4, 5].map((k) => {
      const x = curve(p[0][k], p[1][k], p[2][k], p[3][k], u);
      return k > 3 ? Math.max(0.01, x) : x;
    });
  };
  const out = [];
  for (let i = 0; i < last; i++)
    for (let j = 0; j < 4; j++) {
      const [a, b] = [at(i, j / 4), at(i, (j + 1) / 4)];
      if (Math.hypot(...sub(b.slice(0, 3), a.slice(0, 3))) < 0.004) continue;
      const q = oval(
        index(sections[j < 2 ? i : i + 1][0]),
        a.slice(0, 3),
        b.slice(0, 3),
        a.slice(3),
        b.slice(3),
        0.035,
        paint,
      );
      out.push({ ...q, flesh, along: (i + (j + 0.5) / 4) / last });
    }
  return out;
}

/** Hairs (or small body feathers) rooted over a finished skin: `hair(p, n)` says how one grows there, or gives null for bare hide. */
export function coat(m, from, hair) {
  const roots = [];
  const taken = new Map();
  const cells = (p, size) => p.map((x) => Math.floor(x / size)).join();
  const end = m.v.length;
  for (let i = from; i < end; i++) {
    const [p, n, colour, mat, hang] = m.v[i];
    const h = hair(p, n);
    if (!h) continue;
    const key = cells(p, h.every);
    if (taken.has(key)) continue;
    taken.set(key, 1);
    roots.push([p, n, colour, mat, hang, h]);
  }
  for (const [p, n, colour, mat, hang, h] of roots) {
    const long = h.long * (0.7 + rnd() * 0.6);
    let lie = addv(h.flow, [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5], 0.55);
    lie = norm(addv(lie, n, -dot(lie, n)));
    const across = cross(n, lie);
    const w = h.wide * (0.75 + rnd() * 0.5);
    const tone = lit(lerp(colour, h.tone ?? colour, 0.3), 0.94 + rnd() * 0.12);
    const at = (t, side, rise) =>
      addv(addv(addv(p, lie, long * t), across, side * w), n, long * h.stand * rise - 0.003);
    const put = (t, side, rise, k) =>
      m.push(at(t, side, rise), norm(addv(addv(n, across, side * 0.2), lie, 0.12 * t)), lit(tone, k), mat, hang);
    if (h.leaf) {
      const v = [
        put(0, -0.7, 0, 0.8),
        put(0, 0.7, 0, 0.8),
        put(0.55, -1, 0.7, 1),
        put(0.55, 1, 0.7, 1),
        put(1, -0.4, 1, 1.12),
        put(1, 0.4, 1, 1.12),
      ];
      m.groups.solid.push(v[0], v[2], v[1], v[1], v[2], v[3], v[2], v[4], v[3], v[3], v[4], v[5]);
    } else {
      const v = [
        put(0, -0.8, 0, 0.95),
        put(0, 0.8, 0, 0.95),
        put(0.45, -1, 0.8, 1),
        put(0.45, 1, 0.8, 1),
        put(1, 0, 1, 1.1),
      ];
      m.groups.solid.push(v[0], v[2], v[1], v[1], v[2], v[3], v[2], v[4], v[3]);
    }
  }
}

/** An egg-shaped trim (a nose, a nostril, a tongue). */
export function egg(m, bone, at, r, paint, group = 'trim', rows = 9, around = 14) {
  const grid = Array.from({ length: rows + 1 }, (_, i) =>
    Array.from({ length: around + 1 }, (_, j) => {
      const [a, b] = [(i / rows) * Math.PI, (j / around) * Math.PI * 2];
      const o = [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)];
      const n = norm(o.map((x, k) => x / r[k]));
      const p = o.map((x, k) => at[k] + x * r[k]);
      const { colour, mat } = paint(p, n);
      return m.push(p, n, colour, mat, [bone, bone, 1]);
    }),
  );
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < around; j++)
      m.groups[group].push(
        grid[i][j],
        grid[i + 1][j],
        grid[i][j + 1],
        grid[i][j + 1],
        grid[i + 1][j],
        grid[i + 1][j + 1],
      );
}

const plain =
  (colour, rough = 0.6, glow = 0) =>
  () => ({ colour, mat: [rough, 0, glow, 0] });

const gaze = (at) => norm([0.45, 0.08, Math.sign(at[2]) * 0.9]);

/** The place on the skull an eye looks out of: from inside it outward until it is through the skin. */
export function onSkin(prims, bone, at, r) {
  const out = gaze(at);
  const skull = prims.filter((q) => q.bone === bone && !q.cut);
  let p = addv(at, out, -r * 2);
  for (let i = 0; i < 80 && Math.min(...skull.map((q) => dist(q, ...p))) < 0.003; i++) p = addv(p, out, 0.002);
  return p;
}

/** A burning eye in a dark socket, under a hard brow slanting down to the nose. A creature of ink has a `blank` one, with no pupil. */
export function eye(m, bone, at, r, iris, lid, blank = false) {
  const out = gaze(at);
  const on = (k) => addv(at, out, r * k);
  egg(m, bone, on(-0.35), [r * 1.75, r * 1.25, r * 1.2], plain([0.02, 0.012, 0.014], 0.5), 'trim', 8, 14);
  egg(m, bone, on(0.45), [r * 0.95, r * 0.9, r * 0.75], plain(iris, 0.2, 0.7), 'trim', 8, 14);
  if (!blank) {
    egg(m, bone, on(1.05), [r * 0.34, r * 0.55, r * 0.3], plain([0.01, 0.005, 0.01], 0.1), 'trim', 6, 10);
    egg(
      m,
      bone,
      addv(on(1.1), [0.1 * r, 0.4 * r, 0]),
      [r * 0.17, r * 0.17, r * 0.17],
      plain([1, 1, 1], 0.3, 0.8),
      'trim',
      5,
      8,
    );
  }
  const brow = [
    addv(on(-0.5), [-r * 1.9, r * 1.6, 0]),
    addv(on(0.35), [0, r * 1.35, 0]),
    addv(on(-0.2), [r * 1.8, r * 0.55, 0]),
  ];
  tube(
    m,
    () => bone,
    brow,
    (t) => r * (0.35 + 0.5 * Math.sin(Math.PI * t)),
    lid,
    'solid',
    8,
  );
}

/** A keeled plate on a crocodile's back: a low pyramid leaning tailward, lit face by face. */
function plate(m, bone, p, n, lie, long, wide, stand, colour) {
  const across = cross(n, lie);
  const at = (a, b, c) => addv(addv(addv(p, lie, a), across, b), n, c);
  const top = at(long * 0.62, 0, stand);
  const rim = [at(-long * 0.5, 0, -0.012), at(0, wide, -0.012), at(long * 0.7, 0, -0.012), at(0, -wide, -0.012)];
  for (let i = 0; i < 4; i++) {
    const [a, b] = [rim[i], rim[(i + 1) % 4]];
    let f = norm(cross(sub(b, a), sub(top, a)));
    if (dot(f, n) < 0) f = f.map((x) => -x);
    const v = [a, b, top].map((q, k) =>
      m.push(q, norm(addv(f, n, 0.35)), lit(colour, k === 2 ? 1.3 : 0.72), [0.48, 0, 0, 0], [bone, bone, 1]),
    );
    m.groups.solid.push(...v);
  }
}

const isFeather = (kind, d) => kind === 'eagle' && /^(tail1|[nf]w[12])$/.test(d.bone);
const TOOTHY = (d) => 'pts' in d && !d.out && d.w[d.w.length - 1] < 0.006;

export function beast(kind, body) {
  reseed(17);
  const m = new Model(body.bones.map((b) => b.name));
  const index = (name) => m.bones.indexOf(name);
  const hide = HIDE[kind];
  const tones = Object.fromEntries(Object.entries(body.hide).map(([k, c]) => [k, lit(rgb(c), hide.dye)]));
  const toneOf = (t) => (typeof t === 'number' ? rgb(t) : tones[t]);
  const coatTone = (t) => (typeof t === 'number' ? lit(rgb(t), mix(hide.dye, 1, 0.25)) : tones[t]);
  /** The paints of this body: what the skin over each chain or swell looks like. */
  const paints = [];
  const paintOf = (p) => paints.push(p) - 1;
  const [whole, loose, wings] = [[], [], []];
  const [trims, strokes, feathers, eyes] = [[], [], [], []];
  const plates = [];

  for (const piece of body.pieces)
    for (const far of piece.twin ? [false, true] : [false]) {
      const side = (d) =>
        far
          ? {
              ...d,
              bone: swap(d.bone),
              ...(d.at ? { at: flip(d.at) } : {}),
              ...(d.pts ? { pts: d.pts.map(flip) } : {}),
            }
          : d;
      const both = (list = []) =>
        list.flatMap((d) =>
          piece.twin
            ? [side(d)]
            : d.twin
              ? [
                  d,
                  {
                    ...d,
                    bone: swap(d.bone),
                    ...(d.at ? { at: flip(d.at) } : {}),
                    ...(d.pts ? { pts: d.pts.map(flip) } : {}),
                  },
                ]
              : [d],
        );
      for (const flesh of piece.flesh) {
        const sections = far ? flesh.sections.map(([b, f, z, s, h, w]) => [swap(b), f, z, -s, h, w]) : flesh.sections;
        const paint = paintOf({ flesh });
        const chain = stretches(flesh, sections, index, paint);
        const to = sections.every((s) => s[0] === 'jaw') ? loose : /^[nf]w/.test(sections[0][0]) ? wings : whole;
        to.push(...chain);
        for (const c of hide.scales ? (flesh.coats ?? []) : []) if (c.standM > 0.03) plates.push([chain, c]);
        trims.push(...both(flesh.marks));
      }
      for (const d of [...both(piece.behind), ...both(piece.lumps)]) trims.push(d);
      for (const e of piece.eyes ?? []) eyes.push(e, { ...e, at: flip(e.at) });
    }
  const seen = new Set();
  for (const d of trims) {
    if (d.tone === 'outline' && kind === 'eagle') continue;
    if ('pts' in d) {
      (isFeather(kind, d) ? feathers : strokes).push(d);
      continue;
    }
    const key = [d.bone, ...d.at.map((x) => x.toFixed(3)), ...d.r.map((x) => x.toFixed(3)).slice(0, 2)].join();
    if (seen.has(key)) continue;
    seen.add(key);
    // A gorilla's knuckles and toes stand out from the fist and foot.
    if (kind === 'gorilla' && /^[nf]f2$/.test(d.bone) && d.r[0] < 0.06) {
      const knuckle = (p) => ({ colour: lit(toneOf(d.tone), 0.5 * mix(0.8, 1.15, fbm(p, 30))), mat: [0.5, 0, 0, 0] });
      egg(m, index(d.bone), addv(d.at, [0.022, 0.012, 0]), [0.052, 0.062, 0.032], knuckle, 'solid');
      const toe = [d.at[0] - 0.82, 0.04, Math.sign(d.at[2]) * 0.32 + (Math.abs(d.at[2]) - 0.45) * 0.95];
      egg(m, index(d.bone.replace('f2', 'h2')), toe, [0.058, 0.036, 0.03], knuckle, 'solid');
      continue;
    }
    const inside = d.bone === 'jaw' || (d.bone === 'head' && !d.out && !d.rim);
    if (inside || Math.max(...d.r) < 0.052 || d.r[1] < 0.03) {
      egg(m, index(d.bone), d.at, d.r, plain(toneOf(d.tone), inside ? 0.35 : 0.5));
      continue;
    }
    // A swell of muscle or an ear: part of the skin.
    const q = ell(
      index(d.bone),
      d.at,
      d.r,
      d.rim ? 0.025 : 0.07,
      paintOf({ tone: toneOf(d.tone), k: d.rim ? 1 : (d.alpha ?? 1) * 0.55 }),
    );
    whole.push(q);
  }

  /** The hide's own colour at a point of one chain: dark or pale under it, lighter toward the back. */
  const hideAt = (p, n, flesh) => {
    const own = (k) => (flesh?.tones?.[k] !== undefined ? lit(rgb(flesh.tones[k]), mix(hide.dye, 1, 0.4)) : tones[k]);
    const base = lerp(own('base'), own('light'), 0.35 + 0.65 * smooth(-0.1, 0.9, n[1]));
    const under = flesh?.under !== undefined ? rgb(flesh.under) : lerp(own('base'), own('shade'), 0.6);
    return lerp(base, under, smooth(-0.15, -0.75, n[1]));
  };
  const paint = (p, n, by) => {
    let colour = [0, 0, 0];
    for (const [i, w] of Object.entries(by)) {
      const own = paints[i];
      const c = own.tone ? lerp(hideAt(p, n), own.tone, own.k) : hideAt(p, n, own.flesh);
      colour = addv(colour, c, w);
    }
    // The silver saddle of an old male, with an edge as clean as a painted panel's.
    if (kind === 'gorilla') {
      const saddle =
        smooth(0.2, 0.26, n[1]) * smooth(-1.15, -1.08, p[0]) * smooth(-0.02, -0.1, p[0] + (fbm(p, 7) - 0.5) * 0.3);
      colour = lerp(colour, [0.5, 0.48, 0.5], saddle * 0.8);
    }
    let k = mix(0.95, 1.05, fbm(p, 9));
    if (hide.scales) k *= mix(0.78, 1.03, smooth(0.02, 0.12, cracks(p, 11)));
    return { colour: lit(colour, k), mat: [hide.rough, 0, 0, 0] };
  };

  const cell = { eagle: 0.0125, gorilla: 0.022, bear: 0.022 }[kind] ?? (hide.scales ? 0.021 : 0.0195);
  for (const [prims, size] of [
    [whole, cell],
    [loose, cell * 0.7],
    [wings.filter((q) => q.a[2] > 0), cell * 0.8],
    [wings.filter((q) => q.a[2] < 0), cell * 0.8],
  ]) {
    if (!prims.length) continue;
    const from = m.v.length;
    m.body(prims, size, paint);
    if (!hide.every) continue;
    const chains = prims.filter((q) => q.flesh);
    coat(m, from, (p, n) => {
      let near = null;
      let d = 9;
      for (const q of chains) {
        const e = Math.abs(dist(q, ...p));
        if (e < d) [near, d] = [q, e];
      }
      const coats = (near.flesh.coats ?? []).filter(
        (c) => near.along >= (c.from ?? 0) - 0.04 && near.along <= (c.to ?? 1) + 0.04,
      );
      if (!coats.length || d > 0.05) return null;
      // Which row it is in, counted from the spine round to the belly.
      const round = Math.acos(clamp(dot(n, near.e[0] < 0 ? near.up.map((x) => -x) : near.up), -1, 1));
      let row = { off: 9 };
      for (const c of coats)
        c.rows.forEach((a, i) => {
          if (Math.abs(a - round) < row.off) row = { off: Math.abs(a - round), c, i };
        });
      const lie = near.e.map((x) => x * row.c.lie);
      return {
        every: hide.every,
        long: row.c.longM * hide.long,
        wide: hide.wide,
        stand: hide.stand + row.c.standM * 0.8,
        flow: addv(lie, [0, -1, 0], 0.45 * Math.abs(n[2])),
        tone: coatTone(row.c.tones[row.i % row.c.tones.length]),
        leaf: hide.leaf,
      };
    });
  }

  for (const [chain, c] of plates) {
    const spots = chain.filter((q) => q.along >= (c.from ?? 0) && q.along <= (c.to ?? 1));
    let run = 0;
    c.rows.forEach((round, r) => {
      run = (r % 2) * c.gapM * 0.5;
      for (const q of spots) {
        const length = Math.hypot(...sub(q.b, q.a));
        run += length;
        if (run < c.gapM * 0.8) continue;
        run = 0;
        const mid = addv(q.a, sub(q.b, q.a), 0.5);
        const up = q.up[1] < 0 ? q.up.map((x) => -x) : q.up;
        const [high, wide] = [(q.oval[0][0] + q.oval[1][0]) / 2, (q.oval[0][1] + q.oval[1][1]) / 2];
        for (const s of [1, -1]) {
          const n = norm(
            addv(
              up.map((x) => (x * Math.cos(round)) / high),
              [0, 0, 1],
              (Math.sin(round) * s) / wide,
            ),
          );
          const p = addv(addv(mid, up, Math.cos(round) * high), [0, 0, 1], Math.sin(round) * wide * s);
          const lie = norm(
            addv(
              q.e.map((x) => x * c.lie),
              n,
              -dot(q.e, n) * c.lie,
            ),
          );
          const small = clamp(high / 0.2, 0.45, 1);
          plate(
            m,
            q.bone,
            p,
            n,
            lie,
            c.gapM * 0.75 * small,
            c.wideM * 0.85 * small,
            c.standM * 0.8 * small,
            coatTone(c.tones[r % c.tones.length]),
          );
        }
      }
    });
  }

  for (const d of strokes) {
    const colour = toneOf(d.tone);
    const widest = Math.max(...d.w);
    // A line drawn on the hide lies flat on it; claws, teeth and beaks stand out.
    const line = d.out && widest < 0.03 && !TOOTHY(d) && d.w[d.w.length - 1] !== 0.004;
    if (line && d.tone === 'shade') continue;
    const smoothed = [];
    for (let i = 0; i < d.pts.length - 1; i++)
      for (let j = 0; j < 4; j++) {
        const q = [i - 1, i, i + 1, i + 2].map((x) => d.pts[clamp(x, 0, d.pts.length - 1)]);
        smoothed.push([0, 1, 2].map((k) => curve(q[0][k], q[1][k], q[2][k], q[3][k], j / 4)));
      }
    smoothed.push(d.pts[d.pts.length - 1]);
    const width = (t) => {
      const u = t * (d.w.length - 1);
      const i = Math.min(d.w.length - 2, Math.floor(u));
      return mix(d.w[i], d.w[i + 1], u - i) * 0.5;
    };
    tube(m, () => index(d.bone), smoothed, width, plain(colour, line ? 0.6 : 0.36), line ? 'trim' : 'solid', 8);
  }

  for (const d of feathers) {
    const [root, , tip] = d.pts;
    const along = norm(sub(tip, root));
    const across = norm(cross([0, 1, 0], along));
    const base = toneOf(d.tone);
    feather(m, index(d.bone), root, tip, d.w[1] * 0.72, across, (p, _n, u = 0, v = 0.5) => {
      const edge = Math.abs(v - 0.5) * 2;
      const quill = 1 - smooth(0, 0.18, edge) * 0.25;
      return {
        colour: lit(
          base,
          mix(0.8, 1.2, fbm(p, 40)) * quill * mix(1.05, 0.45, smooth(0.6, 1, edge)) * mix(0.85, 1.1, u),
        ),
        mat: [0.7, 0, 0, 0],
      };
    });
  }

  const lid = (p, n) => ({ colour: lit(tones.base, mix(0.7, 1, clamp(n[1]))), mat: [hide.rough, 0, 0, 0] });
  for (const e of eyes)
    eye(
      m,
      index(e.bone),
      onSkin(whole, index(e.bone), e.at, e.r),
      e.r,
      rgb(e.iris),
      kind === 'eagle' ? plain(rgb(0xb9b2a2), 0.7) : lid,
    );
  return m;
}
