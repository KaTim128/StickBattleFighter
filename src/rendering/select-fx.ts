import { type Graphics, Texture } from 'pixi.js';
import type { Mote, StanceFx } from '../data/presentation/select-acts';
import { oval } from './painted-light';

/**
 * The air round a fighter on the select screen (owner, 25/12/2026: "some could have aura, some look cool"): soft light, drifting things, lightning, rings,
 * a clock face, ribbons of water. Drawn in metres round the feet (up is negative), all of it from the loop's own phase, so the last frame leads into the first.
 */
const TAU = Math.PI * 2;
/** A steady 0..1 for the `i`th thing: the same every frame. */
const chance = (i: number, salt: number): number => {
  const s = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const MIDDLE = -0.95;

let dot: Texture | null = null;
/** A soft round light or puff of mist, `r` metres to where it has faded out. */
function soft(g: Graphics, x: number, y: number, rx: number, ry: number, colour: number, alpha: number): void {
  if (!dot) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const ctx = c.getContext('2d')!;
    const light = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [at, a] of [
      [0, 1],
      [0.3, 0.82],
      [0.55, 0.46],
      [0.8, 0.13],
      [1, 0],
    ] as const)
      light.addColorStop(at, `rgba(255,255,255,${a})`);
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, 128, 128);
    dot = Texture.from(c);
  }
  g.setFillStyle({ color: 0xffffff, alpha: Math.min(1, alpha) });
  g.texture(dot, colour, x - rx, y - ry, rx * 2, ry * 2);
}

function poly(g: Graphics, x: number, y: number, turn: number, pts: readonly (readonly [number, number])[]): Graphics {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  return g.poly(pts.flatMap(([px, py]) => [x + px * c - py * s, y + px * s + py * c]));
}

/** One thing in the air, `r` metres big, tumbling by `spin` radians. */
const MOTES: Readonly<
  Record<Mote, (g: Graphics, x: number, y: number, r: number, spin: number, colour: number, alpha: number) => void>
> = {
  ember: (g, x, y, r, _, color, alpha) => {
    soft(g, x, y, r * 4, r * 4, color, alpha * 0.7);
    oval(g, x, y, r).fill({ color, alpha });
  },
  mist: (g, x, y, r, _, color, alpha) => soft(g, x, y, r * 1.9, r * 1.5, color, alpha * 1.9),
  feather: (g, x, y, r, spin, color, alpha) => {
    poly(g, x, y, spin, [
      [-r, 0],
      [-r * 0.4, -r * 0.24],
      [r * 0.5, -r * 0.2],
      [r, 0],
      [r * 0.4, r * 0.18],
      [-r * 0.5, r * 0.16],
    ]).fill({ color, alpha });
    const c = Math.cos(spin) * r;
    const s = Math.sin(spin) * r;
    g.moveTo(x - c * 1.25, y - s * 1.25)
      .lineTo(x + c * 0.8, y + s * 0.8)
      .stroke({ width: r * 0.07, color: 0x7f93a6, alpha });
  },
  petal: (g, x, y, r, spin, color, alpha) => {
    poly(g, x, y, spin, [
      [-r, 0],
      [-r * 0.2, -r * 0.55 * Math.abs(Math.cos(spin * 1.7)) - r * 0.12],
      [r * 0.8, -r * 0.2],
      [r * 0.6, r * 0.05],
      [r * 0.85, r * 0.25],
      [-r * 0.2, r * 0.45],
    ]).fill({ color, alpha });
  },
  leaf: (g, x, y, r, spin, color, alpha) => {
    const w = r * (0.2 + 0.35 * Math.abs(Math.sin(spin * 1.3)));
    poly(g, x, y, spin, [
      [-r, 0],
      [-r * 0.2, -w],
      [r, 0],
      [-r * 0.2, w],
    ])
      .fill({ color, alpha })
      .stroke({ width: r * 0.09, color: 0x1c140a, alpha: alpha * 0.7 });
  },
  card: (g, x, y, r, spin, color, alpha) => {
    // Turning on its long edge as it goes round, so it shows its face, its side and its back.
    const w = r * (0.12 + 0.5 * Math.abs(Math.cos(spin)));
    const face: [number, number][] = [
      [-w, -r * 0.85],
      [w, -r * 0.85],
      [w, r * 0.85],
      [-w, r * 0.85],
    ];
    poly(g, x, y, 0.25, face)
      .fill({ color, alpha })
      .stroke({ width: r * 0.09, color: 0x120c14, alpha });
    if (w > r * 0.3)
      poly(g, x, y, 0.25, [
        [0, -r * 0.36],
        [w * 0.5, 0],
        [0, r * 0.36],
        [-w * 0.5, 0],
      ]).fill({ color: color === 0xb3202e ? 0xf2d9a0 : 0xb3202e, alpha });
  },
  bat: (g, x, y, r, spin, color, alpha) => {
    const lift = Math.sin(spin * 3) * r * 0.55;
    g.poly([
      x - r * 1.2,
      y - lift,
      x - r * 0.55,
      y - r * 0.1 - lift * 0.3,
      x - r * 0.16,
      y - r * 0.14,
      x - r * 0.12,
      y - r * 0.34,
      x,
      y - r * 0.2,
      x + r * 0.12,
      y - r * 0.34,
      x + r * 0.16,
      y - r * 0.14,
      x + r * 0.55,
      y - r * 0.1 - lift * 0.3,
      x + r * 1.2,
      y - lift,
      x + r * 0.75,
      y + r * 0.16 - lift * 0.4,
      x + r * 0.35,
      y + r * 0.12,
      x,
      y + r * 0.34,
      x - r * 0.35,
      y + r * 0.12,
      x - r * 0.75,
      y + r * 0.16 - lift * 0.4,
    ])
      .fill({ color, alpha })
      .stroke({ width: r * 0.06, color: 0x8a2236, alpha: alpha * 0.8 });
  },
  shard: (g, x, y, r, spin, color, alpha) => {
    const w = r * (0.22 + 0.16 * Math.abs(Math.cos(spin)));
    const tilt = Math.sin(spin) * 0.35;
    poly(g, x, y, tilt, [
      [0, -r],
      [w, -r * 0.3],
      [w * 0.7, r * 0.7],
      [0, r],
      [-w * 0.8, r * 0.5],
      [-w, -r * 0.35],
    ])
      .fill({ color, alpha })
      .stroke({ width: r * 0.07, color: 0x14304a, alpha });
    poly(g, x, y, tilt, [
      [0, -r * 0.9],
      [w * 0.15, r * 0.8],
      [-w * 0.75, r * 0.42],
      [-w * 0.9, -r * 0.33],
    ]).fill({ color: 0xffffff, alpha: alpha * 0.45 });
  },
  stone: (g, x, y, r, spin, color, alpha) => {
    const at = (k: number, long: number): [number, number] => [
      Math.cos(k * 1.047) * r * long,
      Math.sin(k * 1.047) * r * long * 0.85,
    ];
    const rim = [at(0, 1), at(1, 0.86), at(2, 1.05), at(3, 0.9), at(4, 1.02), at(5, 0.82)];
    poly(g, x, y, spin, rim)
      .fill({ color, alpha })
      .stroke({ width: r * 0.14, color: 0x17120e, alpha });
    // Lit from above, whichever way it has tumbled.
    oval(g, x - r * 0.12, y - r * 0.34, r * 0.5, r * 0.26).fill({ color: 0xffffff, alpha: alpha * 0.2 });
  },
  drop: (g, x, y, r, _, color, alpha) => {
    oval(g, x, y, r * 0.8, r).fill({ color, alpha });
    oval(g, x - r * 0.25, y - r * 0.35, r * 0.24).fill({ color: 0xffffff, alpha: alpha * 0.75 });
  },
  bubble: (g, x, y, r, _, color, alpha) => {
    oval(g, x, y, r)
      .fill({ color, alpha: alpha * 0.4 })
      .stroke({ width: r * 0.16, color, alpha });
    oval(g, x - r * 0.35, y - r * 0.35, r * 0.2).fill({ color: 0xffffff, alpha: alpha * 0.8 });
  },
  heart: (g, x, y, r, spin, color, alpha) => {
    const pts: [number, number][] = [];
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * TAU;
      pts.push([
        Math.sin(a) ** 3 * r,
        -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * (r / 16),
      ]);
    }
    poly(g, x, y, Math.sin(spin) * 0.3, pts)
      .fill({ color, alpha })
      .stroke({ width: r * 0.12, color: 0x4a0f28, alpha: alpha * 0.8 });
  },
  star: (g, x, y, r, _, color, alpha) => {
    soft(g, x, y, r * 1.3, r * 1.3, color, alpha * 0.55);
    const k = r * 0.13;
    g.poly([x, y - r, x + k, y - k, x + r, y, x + k, y + k, x, y + r, x - k, y + k, x - r, y, x - k, y - k]).fill({
      color,
      alpha,
    });
  },
  spark: (g, x, y, r, spin, color, alpha) => {
    const [c, s] = [Math.cos(spin * 5) * r, Math.sin(spin * 5) * r];
    g.moveTo(x - c, y - s)
      .lineTo(x + c, y + s)
      .stroke({ width: r * 0.3, color, alpha, cap: 'round' });
  },
  needle: (g, x, y, r, spin, color, alpha) => {
    const lean = Math.sin(spin) * 0.3;
    const [dx, dy] = [Math.sin(lean) * r, Math.cos(lean) * r];
    g.moveTo(x - dx, y - dy)
      .lineTo(x + dx, y + dy)
      .stroke({ width: r * 0.1, color: 0x10242a, alpha, cap: 'round' });
    g.moveTo(x - dx, y - dy)
      .lineTo(x + dx, y + dy)
      .stroke({ width: r * 0.055, color, alpha, cap: 'round' });
    g.moveTo(x - dx, y - dy)
      .lineTo(x - dx * 0.45, y - dy * 0.45)
      .stroke({ width: r * 0.15, color: 0xc89a4a, alpha, cap: 'round' });
  },
  fly: (g, x, y, r, spin, color, alpha) => {
    const beat = Math.abs(Math.sin(spin * 9));
    for (const z of [-1, 1])
      oval(g, x + z * r * 0.8, y - r * 0.7 * beat, r, r * 0.4).fill({ color: 0xdfe8d0, alpha: alpha * 0.5 });
    oval(g, x, y, r * 0.9, r * 0.7).fill({ color, alpha });
  },
  gear: (g, x, y, r, spin, color, alpha) => {
    const pts: [number, number][] = [];
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * TAU;
      const out = i % 4 < 2 ? r : r * 0.78;
      pts.push([Math.cos(a) * out, Math.sin(a) * out]);
    }
    poly(g, x, y, spin, pts)
      .fill({ color, alpha })
      .stroke({ width: r * 0.1, color: 0x15110d, alpha });
    oval(g, x, y, r * 0.52).stroke({ width: r * 0.08, color: 0x15110d, alpha: alpha * 0.6 });
    oval(g, x, y, r * 0.26).fill({ color: 0x15110d, alpha });
  },
  eyes: (g, x, y, r, _, color, alpha) => {
    // They open as they appear and narrow again as they go.
    const open = r * 0.36 * Math.min(1, alpha * 1.3);
    for (const z of [-1, 1]) {
      const at = x + z * r * 0.62;
      soft(g, at, y, r * 1.1, r * 0.9, color, alpha * 0.45);
      g.poly([
        at - z * r * 0.42,
        y + open * 0.4,
        at + z * r * 0.1,
        y - open * 0.7,
        at + z * r * 0.46,
        y - open * 1.1,
        at + z * r * 0.2,
        y + open * 0.6,
      ]).fill({ color, alpha });
      oval(g, at + z * r * 0.06, y - open * 0.1, r * 0.055, open * 0.6).fill({ color: 0x0b0610, alpha });
    }
  },
};

type Of<K extends StanceFx['kind']> = Extract<StanceFx, { kind: K }>;

function motes(back: Graphics, front: Graphics, fx: Of<'motes'>, phase: number): void {
  const { count, sizeM, colours, mote } = fx;
  const cycles = fx.cycles ?? 1;
  for (let i = 0; i < count; i++) {
    const [a, b, c] = [chance(i, 1), chance(i, 2), chance(i, 3)];
    const life = (phase * cycles + (i + a * 0.6) / count) % 1;
    // A whole number of turns in the loop.
    const spin = TAU * (phase * (1 + (i % 2)) + b);
    let x: number;
    let y: number;
    let near = i % 3 === 0;
    let shown = Math.sin(Math.PI * life);
    if (fx.path === 'orbit') {
      const at = TAU * (phase * cycles + i / count);
      const reach = 0.66 + 0.16 * a;
      near = Math.sin(at) > 0;
      x = Math.cos(at) * reach;
      y = MIDDLE + (b - 0.5) * 1.1 + Math.sin(at) * 0.17 + Math.sin(TAU * phase + c * TAU) * 0.04;
      // Smaller and dimmer on the far side.
      shown = 0.78 + 0.22 * Math.sin(at);
    } else if (fx.path === 'whirl') {
      const at = TAU * (life * 1.5 + b);
      near = Math.sin(at) > 0;
      x = Math.cos(at) * (0.45 + 0.42 * life);
      y = -0.1 - life * 2.1 + Math.sin(at) * 0.14;
      shown = Math.min(1, shown * 1.8);
    } else if (fx.path === 'fall') {
      x = (((i * 0.618 + b * 0.25) % 1) - 0.5) * 1.8 + Math.sin(TAU * (life + c)) * 0.12 + (0.5 - life) * 0.3;
      y = -2.45 + life * 2.45;
      shown = Math.min(1, shown * 2.5);
    } else if (fx.path === 'linger') {
      // Never over the body: to one side of it or the other.
      const side = i % 2 === 0 ? 1 : -1;
      x = side * (0.42 + 0.42 * a);
      y = -0.3 - 1.9 * ((i + b * 0.8) / count);
      near = false;
      shown = Math.sin(Math.PI * life) ** 1.5;
    } else {
      x = (((i * 0.618 + b * 0.25) % 1) - 0.5) * 1.5 + Math.sin(TAU * (life + c)) * 0.09;
      y = 0.02 - life * (1.3 + 0.8 * c);
      shown = Math.min(1, shown * 1.5);
    }
    const r =
      sizeM *
      (0.75 + 0.5 * c) *
      (fx.path === 'orbit' ? 0.85 + 0.25 * shown : 1) *
      (mote === 'mist' ? 0.6 + 0.8 * life : 1);
    MOTES[mote](near ? front : back, x, y, r, spin, colours[i % colours.length]!, shown * (fx.alpha ?? 1));
  }
}

/** The body's own places that lightning jumps between. */
const POSTS: readonly (readonly [number, number])[] = [
  [0, -1.75],
  [-0.3, -1.35],
  [0.32, -1.3],
  [-0.5, -1.05],
  [0.22, -0.9],
  [-0.24, -0.45],
  [0.28, -0.4],
  [0.4, -0.05],
  [-0.38, -0.05],
];

function arcs(front: Graphics, fx: Of<'arcs'>, phase: number): void {
  // A new bolt every so often, always the same ones in the loop.
  const beat = Math.floor(phase * 20);
  for (let i = 0; i < fx.count; i++) {
    const seed = beat * 7 + i * 31;
    if (chance(seed, 4) < 0.45) continue;
    const from = POSTS[Math.floor(chance(seed, 5) * POSTS.length)]!;
    const to = POSTS[Math.floor(chance(seed, 6) * POSTS.length)]!;
    if (from === to) continue;
    const pts: [number, number][] = [];
    for (let k = 0; k <= 6; k++) {
      const u = k / 6;
      const off = k === 0 || k === 6 ? 0 : 0.17;
      pts.push([
        from[0] + (to[0] - from[0]) * u + (chance(seed + k, 7) - 0.5) * off,
        from[1] + (to[1] - from[1]) * u + (chance(seed + k, 8) - 0.5) * off,
      ]);
    }
    for (const [width, color, alpha] of [
      [0.05, fx.colour, 0.22],
      [0.022, fx.colour, 0.7],
      [0.009, 0xffffff, 1],
    ] as const) {
      front.moveTo(...pts[0]!);
      for (const p of pts.slice(1)) front.lineTo(...p);
      front.stroke({ width, color, alpha, join: 'round', cap: 'round' });
    }
  }
}

function rings(back: Graphics, fx: Of<'rings'>, phase: number): void {
  for (let i = 0; i < fx.count; i++) {
    const k = (phase * fx.cycles + i / fx.count) % 1;
    const alpha = (1 - k) * Math.min(1, k * 6) * 0.75;
    const r = 0.15 + k * 0.8;
    const [ry, y] = fx.floor ? [r * 0.3, -0.02] : [r, -1.15];
    oval(back, 0, y, r, ry).stroke({ width: 0.07 * (1 - k * 0.6), color: fx.colour, alpha: alpha * 0.3 });
    oval(back, 0, y, r, ry).stroke({ width: 0.022 * (1 - k * 0.5), color: fx.colour, alpha });
  }
}

function dial(back: Graphics, fx: Of<'dial'>, phase: number): void {
  const [cy, r] = [-1.25, 0.86];
  const hand = (turn: number, long: number, width: number) => {
    const a = TAU * turn - Math.PI / 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    back.moveTo(-c * 0.09, cy - s * 0.09).lineTo(c * long, cy + s * long);
    back.stroke({ width, color: fx.colour, alpha: 0.85, cap: 'round' });
  };
  oval(back, 0, cy, r).fill({ color: fx.dark, alpha: 0.34 }).stroke({ width: 0.03, color: fx.colour, alpha: 0.8 });
  oval(back, 0, cy, r * 0.8).stroke({ width: 0.01, color: fx.colour, alpha: 0.6 });
  for (let i = 0; i < 60; i++) {
    // The ring of minutes slips back one mark at a time, against the hands.
    const a = TAU * ((i - ((phase * 5) % 5)) / 60);
    const long = i % 5 === 0 ? 0.12 : 0.05;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    back.moveTo(c * r * 0.96, cy + s * r * 0.96).lineTo(c * r * (0.96 - long), cy + s * r * (0.96 - long));
    back.stroke({ width: i % 5 === 0 ? 0.024 : 0.009, color: fx.colour, alpha: 0.8 });
  }
  // The second hand ticks; the others sweep back.
  hand(Math.floor(phase * 12) / 12, r * 0.88, 0.012);
  hand(1 - phase, r * 0.7, 0.026);
  hand(0.82, r * 0.46, 0.036);
}

function sigil(back: Graphics, fx: Of<'sigil'>, phase: number): void {
  const n = fx.points;
  const [r, cy, flat] = fx.floor ? [0.82, -0.02, 0.32] : [0.8, -1.2, 1];
  const beat = 0.7 + 0.3 * Math.sin(TAU * phase * 2);
  // A turn by one point of the star looks like none at all.
  const turn = (TAU * phase) / n;
  const at = (k: number, long: number, dir = 1): [number, number] => {
    const a = (k / n) * TAU + turn * dir - Math.PI / 2;
    return [Math.cos(a) * r * long, cy + Math.sin(a) * r * long * flat];
  };
  for (const [long, width] of [
    [1, 0.02],
    [0.9, 0.009],
    [0.46, 0.012],
  ] as const)
    oval(back, 0, cy, r * long, r * long * flat).stroke({ width, color: fx.colour, alpha: 0.75 * beat });
  const skip = n % 2 === 0 ? n / 2 - 1 : 2;
  for (let k = 0; k < n; k++) {
    back
      .moveTo(...at(k, 0.9))
      .lineTo(...at(k + skip, 0.9))
      .stroke({ width: 0.013, color: fx.colour, alpha: 0.7 * beat });
    const [x, y] = at(k + 0.5, 0.95, -1);
    oval(back, x, y, 0.022).fill({ color: 0xffffff, alpha: 0.8 * beat });
  }
}

function ribbon(back: Graphics, front: Graphics, fx: Of<'ribbon'>, phase: number): void {
  const N = 72;
  const at = (k: number): { x: number; y: number; deep: number; w: number } => {
    const a = TAU * (fx.turns * k - phase);
    return {
      x: Math.cos(a) * (0.5 + 0.22 * k),
      y: -0.12 - k * 1.75 + Math.sin(a) * 0.15,
      deep: Math.sin(a),
      w: fx.widthM * Math.sin(Math.PI * k) ** 0.6 * (0.8 + 0.3 * Math.sin(TAU * (k * 3 - phase))),
    };
  };
  fx.colours.forEach((color, layer) => {
    const thin = 1 - layer / fx.colours.length;
    for (let i = 0; i < N; i++) {
      const [p, q] = [at(i / N), at((i + 1) / N)];
      const g = p.deep + q.deep > 0 ? front : back;
      const [dx, dy] = [q.x - p.x, q.y - p.y];
      const l = Math.hypot(dx, dy) || 1;
      const [nx, ny] = [-dy / l, dx / l];
      // A hair of overlap, so no seam shows between one length and the next.
      const [ex, ey] = [dx * 0.12, dy * 0.12];
      g.poly([
        p.x + nx * p.w * thin,
        p.y + ny * p.w * thin,
        q.x + nx * q.w * thin + ex,
        q.y + ny * q.w * thin + ey,
        q.x - nx * q.w * thin + ex,
        q.y - ny * q.w * thin + ey,
        p.x - nx * p.w * thin,
        p.y - ny * p.w * thin,
      ]).fill({ color, alpha: 0.92 });
    }
  });
}

function glow(back: Graphics, fx: Of<'glow'>, phase: number, room: number): void {
  const beat = 0.82 + 0.18 * Math.sin(TAU * phase * (fx.beats ?? 1));
  soft(back, 0, MIDDLE - 0.1, Math.min(1.04, room), 1.38, fx.colour, fx.strength * beat * 1.5);
  // And the pool of it on the floor.
  soft(back, 0, -0.02, Math.min(0.9, room), 0.2, fx.colour, fx.strength * beat);
}

/** Draws every effect at `phase` (0..1 of the loop), behind the fighter and in front of it. `room`: metres to the nearer side of the picture, where a glow has faded out. */
export function drawSelectFx(
  back: Graphics,
  front: Graphics,
  list: readonly StanceFx[],
  phase: number,
  room = Number.POSITIVE_INFINITY,
): void {
  for (const fx of list) {
    if (fx.kind === 'glow') glow(back, fx, phase, room);
    else if (fx.kind === 'motes') motes(back, front, fx, phase);
    else if (fx.kind === 'arcs') arcs(front, fx, phase);
    else if (fx.kind === 'rings') rings(back, fx, phase);
    else if (fx.kind === 'dial') dial(back, fx, phase);
    else if (fx.kind === 'sigil') sigil(back, fx, phase);
    else ribbon(back, front, fx, phase);
  }
}
