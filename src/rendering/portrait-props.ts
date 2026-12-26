import type { Graphics } from 'pixi.js';
import type { Point } from '../animation/skeleton';
import type { BodyStyle } from '../characters/schema';
import { INK, oval, seeded } from './painted-light';

/** Where a posed fighter's hands and head are, in the drawing's metres: `near` is the arm on the viewer's side. */
export interface PortraitHands {
  readonly near: Point;
  readonly far: Point;
  readonly head: Point;
}
type Draw = (behind: Graphics, front: Graphics, h: PortraitHands) => void;

const flat = (pts: readonly Point[]): number[] => pts.flatMap((p) => [p.x, p.y]);
const mid = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const off = (p: Point, x: number, y: number): Point => ({ x: p.x + x, y: p.y + y });

/** A line painted in ink, colour and a pale core, thickest in the middle and tapering to its ends. */
function painted(g: Graphics, pts: readonly Point[], w: number, colour: number, core: number): void {
  const strip = (k: number): number[] => {
    const [up, down]: [Point[], Point[]] = [[], []];
    pts.forEach((p, i) => {
      const [a, b] = [pts[Math.max(0, i - 1)]!, pts[Math.min(pts.length - 1, i + 1)]!];
      const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const r = (w * k * (0.12 + 0.88 * Math.sin((Math.PI * i) / (pts.length - 1)))) / 2;
      up.push(off(p, (-(b.y - a.y) / l) * r, ((b.x - a.x) / l) * r));
      down.unshift(off(p, ((b.y - a.y) / l) * r, (-(b.x - a.x) / l) * r));
    });
    return flat([...up, ...down]);
  };
  g.poly(strip(1.7)).fill({ color: INK.colour, alpha: 0.9 });
  g.poly(strip(1)).fill(colour);
  g.poly(strip(0.4)).fill(core);
}

const curve = (n: number, at: (t: number) => Point): Point[] => Array.from({ length: n + 1 }, (_, i) => at(i / n));

/** A jagged bolt from `a` to `b`, with a fork. */
function bolt(g: Graphics, a: Point, b: Point, w: number, seed: number, fork = true): void {
  const rng = seeded(seed);
  const l = Math.hypot(b.x - a.x, b.y - a.y);
  const [nx, ny] = [-(b.y - a.y) / l, (b.x - a.x) / l];
  const pts = curve(7, (t) => {
    const k = t === 0 || t === 1 ? 0 : (rng() - 0.5) * l * 0.38;
    return { x: a.x + (b.x - a.x) * t + nx * k, y: a.y + (b.y - a.y) * t + ny * k };
  });
  painted(g, pts, w, 0xf4c93a, 0xfffbe6);
  if (fork)
    for (const i of [2, 5])
      bolt(g, pts[i]!, off(pts[i]!, (rng() - 0.3) * 0.26, -0.1 - rng() * 0.12), w * 0.6, seed + i, false);
}

/** A ball of power: an ink rim, two tones and a light. */
function orb(g: Graphics, p: Point, r: number, colour: number, dark: number, core: number): void {
  oval(g, p.x, p.y, r * 1.14).fill({ color: INK.colour, alpha: 0.9 });
  oval(g, p.x, p.y, r).fill(dark);
  oval(g, p.x - r * 0.14, p.y - r * 0.16, r * 0.78).fill(colour);
  oval(g, p.x - r * 0.24, p.y - r * 0.28, r * 0.34).fill(core);
}

/** A broken stone, held up by nothing. */
function rock(g: Graphics, p: Point, r: number, seed: number): void {
  const rng = seeded(seed);
  const rim = curve(6, (t) => {
    const [a, k] = [t * Math.PI * 2, r * (0.75 + rng() * 0.45)];
    return off(p, Math.cos(a) * k, Math.sin(a) * k);
  }).slice(0, -1);
  g.poly(flat(rim)).fill(0x8d86a0).stroke({ width: 0.012, color: INK.colour, join: 'round' });
  g.poly(flat([rim[0]!, rim[1]!, rim[2]!, off(p, -r * 0.1, -r * 0.05)])).fill(0x3d3850);
}

/** A playing card, its face to the viewer. */
function card(g: Graphics, p: Point, turn: number, size: number, red: boolean): void {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const at = (x: number, y: number): Point => off(p, (x * c - y * s) * size, (x * s + y * c) * size);
  g.poly(flat([at(-0.36, -0.5), at(0.36, -0.5), at(0.36, 0.5), at(-0.36, 0.5)]))
    .fill(0xf3ecdc)
    .stroke({ width: 0.01, color: INK.colour, join: 'round' });
  const ink = red ? 0xc02436 : INK.colour;
  g.poly(flat([at(0, -0.2), at(0.15, 0), at(0, 0.2), at(-0.15, 0)])).fill(ink);
  oval(g, at(-0.24, -0.36).x, at(-0.24, -0.36).y, size * 0.06).fill(ink);
  oval(g, at(0.24, 0.36).x, at(0.24, 0.36).y, size * 0.06).fill(ink);
}

/** A bat in flight, wings spread. */
function bat(g: Graphics, p: Point, size: number, tilt: number): void {
  const [c, s] = [Math.cos(tilt), Math.sin(tilt)];
  const half: readonly (readonly [number, number])[] = [
    [0.1, -0.12],
    [0.45, -0.42],
    [1, -0.2],
    [0.72, -0.08],
    [0.62, 0.16],
    [0.4, 0.02],
    [0.22, 0.24],
  ];
  const at = (x: number, y: number): Point => off(p, (x * c - y * s) * size, (x * s + y * c) * size);
  const wing = half.map(([x, y]) => at(x, y));
  const other = [...half].reverse().map(([x, y]) => at(-x, y));
  g.poly(flat([at(0.08, -0.3), ...wing, at(0, 0.34), ...other, at(-0.08, -0.3), at(0, -0.18)]))
    .fill(INK.colour)
    .stroke({ width: 0.007, color: 0xd23a48, join: 'round' });
}

const spiral = (c: Point, r0: number, r1: number, from: number, turns: number, squash = 1): Point[] =>
  curve(26, (t) => {
    const [a, r] = [from + t * turns * Math.PI * 2, r0 + (r1 - r0) * t];
    return off(c, Math.cos(a) * r, Math.sin(a) * r * squash);
  });

/** A heart, for someone who means harm by it. */
function heart(g: Graphics, p: Point, r: number): void {
  for (const [k, c] of [
    [1.22, INK.colour],
    [1, 0xe8347a],
  ] as const) {
    const q = r * k;
    g.moveTo(p.x, p.y + q)
      .bezierCurveTo(p.x - q * 1.7, p.y - q * 0.1, p.x - q * 0.9, p.y - q * 1.3, p.x, p.y - q * 0.45)
      .bezierCurveTo(p.x + q * 0.9, p.y - q * 1.3, p.x + q * 1.7, p.y - q * 0.1, p.x, p.y + q)
      .fill(c);
  }
  oval(g, p.x - r * 0.42, p.y - r * 0.42, r * 0.2, r * 0.13).fill(0xffd6e6);
}

/** A sweep of a blade or an arm: part of a circle round `c`, angles in radians (0 = ahead, up is negative). */
const sweep = (
  g: Graphics,
  c: Point,
  r: number,
  from: number,
  to: number,
  w: number,
  colour: number,
  core: number,
): void =>
  painted(
    g,
    curve(18, (t) => off(c, Math.cos(from + (to - from) * t) * r, Math.sin(from + (to - from) * t) * r)),
    w,
    colour,
    core,
  );

/** A tongue of fire, soul or poison standing on `p`: ink, colour and a hot heart. */
function flame(g: Graphics, p: Point, h: number, colour: number, core: number, bend = 0): void {
  for (const [k, c] of [
    [1.16, INK.colour],
    [1, colour],
    [0.55, core],
  ] as const) {
    const [H, w] = [h * k, h * 0.3 * k];
    g.moveTo(p.x, p.y + w * 0.7)
      .bezierCurveTo(p.x - w * 1.7, p.y + w * 0.5, p.x - w * 0.9, p.y - H * 0.45, p.x + bend * H, p.y - H)
      .bezierCurveTo(p.x + w * 0.2, p.y - H * 0.5, p.x + w * 1.8, p.y + w * 0.2, p.x, p.y + w * 0.7)
      .fill(c);
  }
}

/** The star of a heavy blow landing. */
function burst(g: Graphics, p: Point, r: number, colour: number, core: number, seed: number): void {
  for (const [k, c] of [
    [1.18, INK.colour],
    [1, colour],
    [0.55, core],
  ] as const) {
    const rng = seeded(seed);
    const rim = curve(18, (t) => {
      const i = Math.round(t * 18);
      const d = r * k * (i % 2 === 0 ? 0.75 + rng() * 0.5 : 0.4);
      return off(p, Math.cos(t * Math.PI * 2) * d, Math.sin(t * Math.PI * 2) * d);
    }).slice(0, -1);
    g.poly(flat(rim)).fill(c);
  }
}

/** A gob of something wet with its drips. */
function splat(g: Graphics, p: Point, r: number, colour: number, core: number, seed: number): void {
  const rng = seeded(seed);
  const drops = Array.from({ length: 6 }, () => {
    const [a, d] = [rng() * Math.PI * 2, r * (1.1 + rng() * 0.9)];
    return { at: off(p, Math.cos(a) * d, Math.sin(a) * d), r: r * (0.14 + rng() * 0.22) };
  });
  for (const d of drops) oval(g, d.at.x, d.at.y, d.r + 0.009).fill(INK.colour);
  oval(g, p.x, p.y, r * 1.12, r * 0.95).fill(INK.colour);
  for (const d of drops) oval(g, d.at.x, d.at.y, d.r).fill(colour);
  oval(g, p.x, p.y, r, r * 0.84).fill(colour);
  oval(g, p.x - r * 0.3, p.y - r * 0.3, r * 0.34, r * 0.2).fill(core);
}

type Facets = readonly [edge: number, dark: number, body: number, lit: number, glint: number];
const SHARD: Facets = [0x0a0628, 0x2b34c8, 0x5a7bff, 0x9fe4ff, 0xffffff];
/** The same crystal, far back in the gloom. */
const SPIRE: Facets = [0x07041c, 0x140f4a, 0x221c78, 0x3a35a8, 0x6a78e0];

/** A cut crystal standing on `at`, `long` high and `wide` across, leaning by `tilt` radians: three faces, each in its own light. */
function shard(
  g: Graphics,
  at: Point,
  long: number,
  wide: number,
  tilt: number,
  [edge, dark, body, lit, glint]: Facets,
): void {
  const p = (x: number, y: number): [number, number] => [
    at.x + x * wide * Math.cos(tilt) + y * long * Math.sin(tilt),
    at.y + x * wide * Math.sin(tilt) - y * long * Math.cos(tilt),
  ];
  const [tip, left, right, foot] = [p(0.06, 1), p(-0.5, 0.68), p(0.5, 0.74), p(0, -0.06)];
  const [footL, footR, neck, base] = [p(-0.34, 0.08), p(0.34, 0.1), p(-0.08, 0.62), p(-0.04, 0.02)];
  g.poly([...tip, ...right, ...footR, ...foot, ...footL, ...left])
    .fill(body)
    .stroke({ width: 0.024, color: edge, join: 'round' });
  g.poly([...tip, ...right, ...footR, ...foot, ...base, ...neck]).fill(dark);
  g.poly([...tip, ...left, ...neck]).fill(lit);
  g.moveTo(...tip)
    .lineTo(...neck)
    .lineTo(...base)
    .stroke({ width: 0.009, color: glint, alpha: 0.85, join: 'round' });
}

/** What a fighter holds or summons in its portrait: its own power, so the picture says how it fights (owner, 25/12/2026). */
const PROPS: Partial<Record<BodyStyle, Draw>> = {
  // Inferno: a fireball burning in his open hand.
  magma: (_, g, { near }) => {
    flame(g, off(near, 0.02, -0.04), 0.3, 0xf0641e, 0xffe08a, 0.12);
    flame(g, off(near, 0.12, -0.02), 0.17, 0xf08a1e, 0xfff0b4, 0.3);
    flame(g, off(near, -0.08, 0), 0.15, 0xd8431a, 0xffc45a, -0.25);
    for (const [x, y] of [
      [0.2, -0.2],
      [-0.06, -0.3],
      [0.14, -0.36],
    ] as const)
      oval(g, near.x + x, near.y + y, 0.014).fill(0xffb347);
  },
  // Titan: the force of a crushing fist.
  muscle: (behind, g, { near }) => {
    burst(behind, off(near, 0.03, -0.01), 0.24, 0x4c9ce0, 0xe6f5ff, 4);
    sweep(g, near, 0.26, -0.9, 0.4, 0.03, 0x8cc8f5, 0xffffff);
  },
  // Goliath: blows breaking on him while he waves for more.
  weathered: (behind, _, { near, far }) => {
    burst(behind, off(far, 0.12, -0.16), 0.16, 0xe8a23c, 0xfff0c2, 6);
    burst(behind, off(near, 0.14, 0.22), 0.12, 0xe8a23c, 0xfff0c2, 13);
  },
  // Gutrot: slime roping off his reaching arms, and spores drifting out of the dark behind them.
  rotten: (behind, g, { near, far, head }) => {
    const rng = seeded(11);
    for (let i = 0; i < 16; i++) {
      const at = off(head, 0.22 + rng() * 0.75, -0.2 + rng() * 0.85);
      const r = 0.008 + rng() * 0.02;
      oval(behind, at.x, at.y, r).fill({ color: 0xd8f27a, alpha: 0.35 + rng() * 0.45 });
    }
    const rope = (p: Point, long: number, w: number): void => {
      const line = curve(8, (t) => off(p, Math.sin(t * 3 + long * 20) * 0.012, t * long));
      painted(g, line, w, 0x86b030, 0xdcf28e);
      const drop = line.at(-1)!;
      oval(g, drop.x, drop.y, w * 0.95, w * 1.2).fill({ color: INK.colour, alpha: 0.9 });
      oval(g, drop.x, drop.y, w * 0.62, w * 0.85).fill(0x9bc43a);
      oval(g, drop.x - w * 0.2, drop.y - w * 0.25, w * 0.18, w * 0.26).fill(0xf0ffc0);
    };
    for (const [p, x, l, w] of [
      [near, 0.035, 0.16, 0.026],
      [near, -0.03, 0.24, 0.03],
      [far, 0.02, 0.13, 0.024],
      [far, -0.045, 0.07, 0.018],
    ] as const)
      rope(off(p, x, 0.03), l, w);
  },
  // Stacey: a heartbreaker blown from the pom-pom.
  cheer: (_, g, { far }) => {
    for (const [x, y, r] of [
      [0.42, -0.2, 0.085],
      [0.56, 0.02, 0.055],
      [0.36, 0.06, 0.04],
    ] as const)
      heart(g, off(far, x, y), r);
  },
  // Dr. Pulse: the point his two fingers are about to press, and needles ready in the other hand.
  doctor: (_, g, { near, far }) => {
    const p = off(near, 0.31, -0.1);
    for (const [r, w] of [
      [0.055, 0.014],
      [0.105, 0.01],
    ] as const)
      oval(g, p.x, p.y, r).stroke({ width: w, color: 0x7ff2da });
    oval(g, p.x, p.y, 0.022).fill(0xffffff);
    for (const a of [-2.0, -1.65, -1.3]) {
      const at = (d: number): Point => off(far, Math.cos(a) * d, Math.sin(a) * d);
      painted(g, [at(0.03), at(0.14), at(0.25)], 0.016, 0xcfe8e6, 0xffffff);
      oval(g, at(0.07).x, at(0.07).y, 0.014).fill(0x17b59a);
    }
  },
  // Hexon: gold rings burning round the open hand, and the chain he throws from it.
  witch: (behind, g, { near }) => {
    for (const [r, w, colour] of [
      [0.27, 0.03, INK.colour],
      [0.27, 0.014, 0xffc14a],
      [0.19, 0.008, 0xffe6a6],
    ] as const)
      oval(behind, near.x, near.y, r, r * 0.92).stroke({ width: w, color: colour });
    for (let i = 0; i < 6; i++) {
      const [a, b] = [i, i + 2].map((n) => (n / 6) * Math.PI * 2 + 0.3) as [number, number];
      const [p, q] = [a, b].map((t) => off(near, Math.cos(t) * 0.27, Math.sin(t) * 0.25)) as [Point, Point];
      behind.moveTo(p.x, p.y).lineTo(q.x, q.y).stroke({ width: 0.01, color: 0xe09a2a });
    }
    // Links turned flat and edge on by turns, sagging out of the frame.
    const at = (t: number): Point => off(near, 0.03 + t * 0.5, 0.03 + t * 0.62 - t * t * 0.18);
    for (let i = 0; i < 9; i++) {
      const [p, q] = [at(i / 9), at((i + 1.15) / 9)];
      const [c, turn] = [mid(p, q), Math.atan2(q.y - p.y, q.x - p.x)];
      const [long, thick] = [0.052, i % 2 ? 0.012 : 0.03];
      const link = curve(16, (t) => {
        const [x, y] = [Math.cos(t * Math.PI * 2) * long, Math.sin(t * Math.PI * 2) * thick];
        return off(c, x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn));
      });
      g.poly(flat(link)).stroke({ width: 0.036, color: INK.colour });
      g.poly(flat(link)).stroke({ width: 0.02, color: 0xc9952f });
      g.poly(flat(link)).stroke({ width: 0.006, color: 0xffe6a6 });
    }
  },
  // The Spiritual Monk: the curve of his barrier behind him with its runes, and jade light in both claws.
  monk: (behind, g, { near, far, head }) => {
    const c = off(head, 0.02, 0.3);
    for (const [r, w, colour] of [
      [0.62, 0.05, INK.colour],
      [0.62, 0.026, 0x2fe39a],
      [0.52, 0.01, 0xbfffe0],
    ] as const)
      oval(behind, c.x, c.y, r).stroke({ width: w, color: colour });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + 0.1;
      const at = (r: number, turn = 0): Point => off(c, Math.cos(a + turn) * r, Math.sin(a + turn) * r);
      const [p, q, s] = [at(0.545), at(0.595), at(0.57, i % 2 ? 0.05 : -0.05)];
      behind.moveTo(p.x, p.y).lineTo(q.x, q.y).stroke({ width: 0.012, color: 0xbfffe0 });
      behind.moveTo(q.x, q.y).lineTo(s.x, s.y).stroke({ width: 0.01, color: 0xbfffe0 });
    }
    for (const hand of [near, far])
      for (let i = 0; i < 4; i++) {
        // Four short claws of light raking off the fingers.
        const from = off(hand, 0.05, -0.05 + i * 0.03);
        const to = off(hand, 0.19 - Math.abs(i - 1.5) * 0.02, -0.1 + i * 0.05);
        painted(g, [from, mid(from, to), to], 0.013, 0x5ff0b0, 0xf0fff8);
      }
  },
  // Zanei: tongues of shadow curling up behind him, and a thread of it round each bound forearm.
  ninja: (behind, g, { near, far, head }) => {
    for (let i = 0; i < 7; i++) {
      const side = i - 3;
      const from = off(head, side * 0.2, 0.95);
      const line = curve(14, (t) =>
        off(from, Math.sin(t * 4.2 + i * 1.7) * 0.11 * (0.4 + t) + side * 0.05 * t, -t * (0.95 + (i % 3) * 0.24)),
      );
      line.forEach((p, n) => {
        const w = 0.085 * (1 - n / line.length) + 0.006;
        behind.circle(p.x, p.y, w).fill({ color: i % 2 ? 0x17121f : 0x0b0912, alpha: 0.85 });
      });
      behind.poly(flat(line), false).stroke({ width: 0.008, color: 0x8f74c8, alpha: 0.6 });
    }
    for (const hand of [near, far]) {
      const line = curve(18, (t) => off(hand, -0.16 + Math.cos(t * 8) * 0.09 * (1 - t * 0.3), 0.1 - t * 0.3));
      g.poly(flat(line), false).stroke({ width: 0.012, color: 0x6d55a6, alpha: 0.75 });
      g.poly(flat(line), false).stroke({ width: 0.004, color: 0xd9ccf2, alpha: 0.9 });
    }
  },
  // The Sorcerer: a ring of runes turning round the spell in his hands.
  sorcerer: (behind, g, { near, far }) => {
    const c = off(mid(near, far), 0.04, -0.03);
    behind
      .circle(c.x, c.y, 0.25)
      .stroke({ width: 0.03, color: INK.colour })
      .circle(c.x, c.y, 0.25)
      .stroke({ width: 0.014, color: 0x8fc7f2 });
    oval(behind, c.x, c.y, 0.18).stroke({ width: 0.008, color: 0x8fc7f2 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      const q = off(c, Math.cos(a) * 0.25, Math.sin(a) * 0.25);
      g.poly(flat([off(q, 0, -0.04), off(q, 0.028, 0), off(q, 0, 0.04), off(q, -0.028, 0)]))
        .fill(0xd6ecff)
        .stroke({ width: 0.008, color: INK.colour });
    }
  },
  // Mimic: the beasts he can become, watching from the dark behind him.
  elder: (behind, _, { head }) => {
    for (const [x, y, k, c] of [
      [-0.5, 0.02, 1.1, 0xf2c14a],
      [-0.42, -0.2, 0.8, 0x9be06a],
      [0.36, -0.16, 1, 0xf07a3c],
      [0.44, 0.1, 0.75, 0xc79bff],
    ] as const) {
      const p = off(head, x, y);
      for (const side of [-1, 1])
        behind
          .poly(
            flat([
              off(p, side * 0.02 * k, 0.02 * k),
              off(p, side * 0.09 * k, -0.04 * k),
              off(p, side * 0.075 * k, 0.025 * k),
            ]),
          )
          .fill(c);
    }
  },
  // Kahrok: the sharp boomerang swing of the tomahawk.
  hunter: (behind, _, { near }) => {
    sweep(behind, off(near, -0.18, 0.06), 0.42, -1.9, 0.35, 0.06, 0xe2a24a, 0xfff0cc);
    sweep(behind, off(near, -0.18, 0.06), 0.33, -1.7, 0.1, 0.03, 0xe2a24a, 0xfff0cc);
  },
  // Necro: souls drawn to the free hand.
  robe: (behind, g, { near, far }) => {
    flame(g, off(far, 0.02, -0.05), 0.2, 0x7a35d8, 0xe9d2ff, 0.2);
    flame(behind, off(near, 0.16, -0.1), 0.16, 0x7a35d8, 0xe9d2ff, -0.3);
    painted(behind, spiral(off(far, 0, 0), 0.06, 0.3, 0.6, 1.2, 0.6), 0.03, 0x9a5cf0, 0xf1e4ff);
  },
  // Shroud: a cut left hanging in the air.
  cloak: (behind, g, { near }) => {
    sweep(g, off(near, -0.16, 0.24), 0.36, -1.0, 0.7, 0.05, 0xb01224, 0xffb8b8);
    sweep(behind, off(near, -0.16, 0.24), 0.27, -0.8, 0.6, 0.03, 0xb01224, 0xffb8b8);
  },
  // Kenshiro: one cut.
  samurai: (behind, _, { near }) => {
    sweep(behind, off(near, -0.24, 0.08), 0.5, -1.7, 0.6, 0.07, 0xd8303c, 0xffffff);
  },
  // Vexoris: a toxic jar ready to throw, already leaking.
  soldier: (behind, g, { near, far }) => {
    const p = off(near, 0.03, -0.09);
    g.roundRect(p.x - 0.07, p.y - 0.09, 0.14, 0.18, 0.03)
      .fill(0x8ee03a)
      .stroke({ width: 0.016, color: INK.colour });
    g.roundRect(p.x - 0.05, p.y - 0.13, 0.1, 0.05, 0.012)
      .fill(0x5b6355)
      .stroke({ width: 0.012, color: INK.colour });
    g.roundRect(p.x - 0.05, p.y - 0.06, 0.026, 0.11, 0.012).fill(0xf0ffc4);
    for (const [x, y, r] of [
      [0.12, -0.2, 0.05],
      [0.2, -0.3, 0.035],
      [0.03, -0.28, 0.028],
    ] as const)
      orb(g, off(near, x, y), r, 0x9bea48, 0x4b8a1c, 0xf2ffd8);
    splat(behind, off(far, 0.16, 0.04), 0.07, 0x7fd032, 0xe4ffb0, 17);
  },
  // Geargrind: the rocket fist leaving on its fire.
  mechanic: (behind, g, { near }) => {
    for (const [y, l] of [
      [-0.05, 0.2],
      [0, 0.3],
      [0.05, 0.2],
    ] as const)
      painted(
        behind,
        [off(near, 0.06, y), off(near, 0.06 + l / 2, y * 1.5), off(near, 0.06 + l, y * 2.4)],
        0.07,
        0xf07a1e,
        0xfff0b4,
      );
    burst(g, off(near, 0.08, 0), 0.085, 0xf59a2a, 0xfff6d0, 8);
  },
  // DX07: a shot leaving the raised pistol, and the brass falling.
  gunslinger: (_, g, { near }) => {
    for (const [x, y, a] of [
      [-0.1, -0.2, 0.6],
      [-0.2, -0.08, -0.5],
      [0.26, 0.18, 1.1],
    ] as const) {
      const q = off(near, x, y);
      const [c, n] = [Math.cos(a), Math.sin(a)];
      painted(g, [off(q, -c * 0.04, -n * 0.04), q, off(q, c * 0.04, n * 0.04)], 0.034, 0xe0a83a, 0xfff0c0);
    }
    burst(g, off(near, 0.17, -0.27), 0.11, 0xf5a02a, 0xfff6d0, 3);
  },
  // Inkmaster Kurojin: a stroke of living ink following the brush.
  ink: (behind, g, { near }) => {
    const c = off(near, -0.05, 0.02);
    painted(behind, spiral(c, 0.4, 0.3, 2.6, 0.75, 0.85), 0.09, INK.colour, 0x5d6170);
    splat(g, off(near, 0.2, 0.18), 0.06, 0x17171c, 0x9aa0b4, 14);
    splat(g, off(near, 0.16, -0.26), 0.045, 0x17171c, 0x9aa0b4, 19);
  },
  // Rawa: the swamp's roots climbing at his call.
  kelp: (behind, g, { near }) => {
    for (const [x, h, b] of [
      [0.16, 0.62, 0.14],
      [0.3, 0.44, -0.12],
      [-0.52, 0.55, 0.12],
    ] as const) {
      const root = off(near, x, 0.5);
      const stem = curve(14, (t) => off(root, Math.sin(t * 5) * b * (0.4 + t * 0.6), -h * t));
      painted(x > 0.2 ? g : behind, stem, 0.06, 0x4f8a34, 0xc6e88c);
      const tip = stem[10]!;
      oval(g, tip.x + 0.03, tip.y, 0.04, 0.018)
        .fill(0x7fbf4a)
        .stroke({ width: 0.008, color: INK.colour });
    }
  },
  // Bohemeth: thunder clapped between four fists.
  bohemeth: (behind, _, { near }) => {
    burst(behind, off(near, 0.06, 0.02), 0.27, 0xe05a24, 0xffe2b0, 12);
    sweep(behind, off(near, 0.04, 0), 0.34, -1.1, 0.9, 0.035, 0xf0954a, 0xfff0d8);
  },
  // Chronos: time held still in an hourglass.
  temporal: (_, g, { near }) => {
    const p = off(near, 0.05, -0.17);
    for (const k of [-1, 1]) {
      g.poly(flat([p, off(p, -0.075, k * 0.12), off(p, 0.075, k * 0.12)]))
        .fill(0xc8f2f5)
        .stroke({ width: 0.014, color: INK.colour, join: 'round' });
      g.roundRect(p.x - 0.095, p.y + k * 0.13 - 0.016, 0.19, 0.032, 0.01)
        .fill(0xc48a3e)
        .stroke({ width: 0.01, color: INK.colour });
    }
    g.poly(flat([p, off(p, -0.035, -0.06), off(p, 0.035, -0.06)])).fill(0xf0c45a);
    g.poly(flat([off(p, 0, 0.05), off(p, -0.055, 0.11), off(p, 0.055, 0.11)])).fill(0xf0c45a);
    sweep(g, p, 0.22, -0.9, 0.8, 0.024, 0x35c9d8, 0xffffff);
  },
  // Voltar: lightning caught between his hands.
  storm: (_, g, { near, far }) => {
    bolt(g, near, far, 0.06, 11);
    bolt(g, off(near, 0.02, -0.02), off(far, -0.02, 0.03), 0.034, 29);
    bolt(g, far, off(far, 0.16, -0.24), 0.045, 5, false);
    bolt(g, near, off(near, 0.2, 0.18), 0.04, 8, false);
  },
  // Aerion: the wind turning round his raised hand, and blades of it cut loose.
  winged: (behind, g, { near, far }) => {
    painted(behind, spiral(off(far, 0, -0.04), 0.06, 0.27, 0.4, 1.35, 0.5), 0.045, 0xbfe0ef, 0xffffff);
    painted(g, spiral(off(far, 0, 0.02), 0.05, 0.2, 3.4, 1.1, 0.45), 0.035, 0xbfe0ef, 0xffffff);
    for (const [x, y, r] of [
      [0.0, 0.34, 0.2],
      [0.02, 0.5, 0.15],
    ] as const)
      painted(
        g,
        curve(12, (t) => off(far, x + Math.cos(-1.1 + t * 2.2) * r, y + Math.sin(-1.1 + t * 2.2) * r)),
        0.04,
        0x9fd0e6,
        0xffffff,
      );
  },
  // Psion: broken stone held in the air by thought alone.
  psychic: (behind, g, { near, far, head }) => {
    const c = off(mid(near, far), 0.09, -0.06);
    painted(behind, spiral(c, 0.2, 0.21, 0.3, 0.95, 0.36), 0.018, 0xa77bf0, 0xefe2ff);
    orb(g, c, 0.1, 0xa77bf0, 0x4b2a8c, 0xf6eeff);
    rock(g, off(c, 0.1, -0.24), 0.075, 3);
    rock(g, off(c, -0.09, -0.3), 0.05, 7);
    rock(g, off(c, 0.2, 0.1), 0.045, 9);
    rock(behind, off(head, -0.34, 0.02), 0.06, 12);
    rock(g, off(near, -0.36, 0.14), 0.05, 15);
    painted(g, spiral(c, 0.13, 0.14, 2.9, 0.8, 0.4), 0.016, 0xc7a4ff, 0xffffff);
  },
  // Magix: a fan of cards in one hand, more of them already in the air.
  magix: (behind, g, { near, far }) => {
    [-0.75, -0.38, 0, 0.38, 0.75].forEach((a, i) => {
      card(g, off(far, Math.sin(a) * 0.13, -Math.cos(a) * 0.13), a, 0.17, i % 2 === 0);
    });
    card(behind, off(far, -0.55, 0.02), -0.6, 0.15, false);
    card(behind, off(far, -0.62, 0.26), 0.5, 0.13, true);
    card(g, off(near, 0.05, 0.22), 1.0, 0.14, true);
    card(g, off(near, -0.2, 0.3), -0.4, 0.12, false);
  },
  // Aquaris: a ribbon of water drawn from hand to hand.
  tide: (behind, g, { near, far }) => {
    const ribbon = curve(24, (t) => ({
      x: near.x + (far.x - near.x) * t + Math.sin(t * Math.PI) * 0.16,
      y: near.y + (far.y - near.y) * t + Math.sin(t * Math.PI * 2) * 0.12,
    }));
    painted(g, ribbon, 0.055, 0x3f9be0, 0xdff4ff);
    painted(behind, spiral(off(far, 0.02, -0.02), 0.06, 0.2, 2, 1.1, 0.7), 0.04, 0x2f7fc6, 0xbfe6ff);
    orb(g, off(far, 0.05, -0.1), 0.06, 0x5cb4ee, 0x1f5f9e, 0xffffff);
  },
  // Brock: the ground breaking up round his fist.
  stone: (behind, g, { near }) => {
    rock(g, off(near, 0.14, -0.16), 0.075, 21);
    rock(g, off(near, 0.02, -0.24), 0.05, 24);
    rock(g, off(near, 0.18, 0.1), 0.055, 27);
    rock(behind, off(near, 0.24, -0.02), 0.045, 31);
    rock(g, off(near, 0.05, 0.24), 0.04, 33);
  },
  // Riftwalker: a portal opening on his hand.
  rift: (behind, _, { near }) => {
    const c = off(near, 0.03, 0);
    oval(behind, c.x, c.y, 0.15, 0.27).fill({ color: INK.colour, alpha: 0.95 });
    oval(behind, c.x, c.y, 0.11, 0.22).fill(0x123a5c);
    oval(behind, c.x + 0.01, c.y, 0.06, 0.14).fill(0x2fb4e8);
    for (const [r, from] of [
      [0.27, 0.4],
      [0.23, 3.3],
    ] as const)
      painted(
        behind,
        curve(20, (t) => off(c, Math.cos(from + t * 4.6) * r * 0.55, Math.sin(from + t * 4.6) * r)),
        0.035,
        0x35c3f2,
        0xe6fbff,
      );
  },
  // Prismor: shards hanging over the open hand, and the great crystals he raises standing behind him.
  crystal: (behind, g, { near }) => {
    for (const [x, y, long, wide, tilt] of [
      [-1.02, 0.95, 1.5, 0.26, -0.16],
      [-0.72, 0.95, 1.05, 0.2, -0.3],
      [0.3, 0.95, 1.35, 0.24, 0.14],
      [0.02, 0.95, 0.95, 0.2, -0.05],
    ] as const)
      shard(behind, off(near, x, y), long, wide, tilt, SPIRE);
    for (const [r, alpha] of [
      [0.3, 0.05],
      [0.24, 0.07],
      [0.18, 0.1],
      [0.12, 0.14],
    ] as const)
      oval(g, near.x + 0.04, near.y - 0.2, r).fill({ color: 0x39b6ff, alpha });
    for (const [x, y, long, wide, tilt] of [
      [-0.12, -0.1, 0.19, 0.065, -0.5],
      [0.19, -0.1, 0.2, 0.07, 0.5],
      [0.04, -0.08, 0.4, 0.13, 0.05],
    ] as const)
      shard(g, off(near, x, y), long, wide, tilt, SHARD);
    for (const [x, y, r] of [
      [-0.12, -0.36, 0.012],
      [0.2, -0.4, 0.015],
      [0.26, -0.2, 0.01],
      [-0.03, -0.46, 0.01],
    ] as const)
      oval(g, near.x + x, near.y + y, r).fill(0xe6fbff);
  },
  // Vesper: bats let loose from the raised hand.
  vampire: (_, g, { near }) => {
    for (const [x, y, k, tilt] of [
      [0.14, -0.2, 1, -0.2],
      [0.26, 0.04, 0.75, 0.25],
      [0.12, 0.24, 0.6, -0.35],
    ] as const)
      bat(g, off(near, x, y), 0.15 * k, tilt);
  },
  // Reson: a wave of sound leaving the open palm.
  sonic: (_, g, { near }) => {
    for (const i of [0, 1, 2])
      painted(
        g,
        curve(14, (t) =>
          off(near, 0.02 + i * 0.075 + Math.cos(-1 + t * 2) * 0.09, Math.sin(-1 + t * 2) * (0.1 + i * 0.055)),
        ),
        0.042 - i * 0.006,
        0x2fc6d8,
        0xe8fdff,
      );
  },
};

/** How far those portraits look ahead of the fighter so the power fits in the frame, metres. */
const LEAD_M = 0.13;

/** Draw the fighter's power in its portrait: `behind` its body and in `front` of it. Returns how far to move the frame toward it. */
export function drawPortraitProps(style: BodyStyle, behind: Graphics, front: Graphics, hands: PortraitHands): number {
  const draw = PROPS[style];
  draw?.(behind, front, hands);
  return draw ? LEAD_M : 0;
}
