import type { Graphics } from 'pixi.js';
import {
  type Bull,
  COLLAPSE_S,
  type DrawnFigure,
  type InkSlash,
  type InkWorld,
  type Masterpiece,
  RUIN_S,
  type Serpent,
  type Vortex,
} from '../abilities/ink-world';
import { smoothPath } from '../rendering/ink-parts';
import { ISO_T } from '../rendering/projection';
import { drawBison, floorOval } from './bison-vfx';
import { drawBatVortex } from './creature-vfx';
import { BLACK, brush, clamp01, ease, floorCircle, INK_LIT, PALE, ribbon } from './ink-strokes';

type Point = { x: number; y: number };
type Project = (x: number, y: number, z?: number) => Point;
/** Where a serpent's prey stands, how high its feet are off the floor (a jump), and how far it leans (-1..1, the way it faces). */
export interface Prey {
  readonly x: number;
  readonly y: number;
  readonly lift?: number;
  readonly lean?: number;
  /** How far the prey lies on the floor (0 standing .. 1 flat), and the way it faces (-1 left, 1 right): it falls on its back, head away from that way. */
  readonly lie?: number;
  readonly facing?: number;
  /** The target's depth key (its feet y): the coils behind it sort just under it and the coils in front just over it. */
  readonly depth?: number;
}

/**
 * Inkmaster's living ink, drawn from the ink world's state every frame: the serpent being brushed into existence and then hunting, the
 * dragon with its wings, legs, whiskers and its warned breath, the swirling cyclone and its collapse, and The Masterpiece: the dimmed
 * arena, the hanging scroll and the monster drawn on it stroke by stroke. Everything is a layered ink stroke (black body, pale rim
 * light, wet highlights) so it reads on any floor.
 */
const INK = 0x15151b;
const PAPER = 0xe9dfc6;
const PAPER_SHADE = 0xc9bd9c;
const WOOD = 0x4a2c18;
/** The scroll is a modest hanging picture, not a wall: about a metre wide and two high. */
const SCROLL_W_M = 1.05;
const SCROLL_H_M = 1.9;

/** A spray of tiny ink drops flung from `at` (deterministic from `seed` and the clock, so it needs no state). */
function splatter(g: Graphics, at: Point, radius: number, k: number, seed: number, count = 12): void {
  for (let i = 0; i < count; i++) {
    const a = ((i * 2.399 + seed) % (Math.PI * 2)) + 0.3;
    const d = radius * (0.35 + ((i * 0.37 + seed * 0.13) % 1)) * ease(k);
    const r = 0.02 + ((i * 0.53) % 1) * 0.035;
    g.circle(at.x + Math.cos(a) * d, at.y + Math.sin(a) * d * ISO_T * 1.4, r * (1 - k * 0.5)).fill({
      color: BLACK,
      alpha: 1 - k * 0.8,
    });
  }
}

/** What the snake does to the floor: a brush circle painted round it as it is drawn up out of its pool, and the wet stroke it leaves as it slithers. */
function snakeTracks(f: Graphics, s: Serpent): void {
  const { home } = s;
  if (s.phase === 'form' || (s.phase === 'hunt' && s.phaseS < 0.5)) {
    const k = s.phase === 'form' ? ease(clamp01(s.phaseS / (s.spec.formS * 0.8))) : 1;
    const left = s.phase === 'form' ? 1 : 1 - s.phaseS / 0.5;
    f.circle(home.x, home.y, 0.85 * k).fill({ color: BLACK, alpha: 0.5 * left });
    floorCircle(f, home.x, home.y, 1.05, 0.2, s.heading + 2.4, k, left);
  }
  if (s.phase === 'hunt' && s.trail.length > 3) brush(f, s.trail, 0.34, 0.4, 0);
}

/** A repeatable pseudo-random number in 0..1. */
function noise(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

type Local = readonly [number, number, number?]; // forward, height, side (metres, in the bull's own frame)

/**
 * The Ink Bull, painted the way a Chinese ink brush would: a big, bulky black body with a high shoulder hump, thick neck, broad
 * lowered head with long curved horns, and four heavy legs. Edges are rough and uneven, the ink is denser in places (dry-brush
 * streaks and washes), and ink splashes and ground dust follow it. Its eyes are small, sharp, curved triangular slits with no
 * pupils. It rises out of a burst of ink on the ground, lowers its head and paws the earth, gallops leaning into its turns, drives its
 * horns in on a hit, and scatters into ink when it is done.
 */
/** How big the Ink Bull is drawn, relative to its first design. */
const BULL_SCALE = 0.84;

function bull(f: Graphics, g: Graphics, P: Project, b: Bull, t: number): void {
  const spec = b.spec;
  // Kahrok's Ancient Bison is the same charging beast in a shaggy brown coat, rising out of dust instead of an ink pool.
  const bison = spec.style === 'bison';
  const BODY = bison ? 0x8a5a20 : BLACK;
  const BODY2 = bison ? 0xc08a30 : INK;
  const BODY_LIT = bison ? 0xeebd5a : INK_LIT;
  const hx = Math.cos(b.heading);
  const hy = Math.sin(b.heading);
  // How much of the bull there is: it wells up out of its pool, and dissolves at the end.
  const rise = b.phase === 'form' ? ease(clamp01(b.phaseS / spec.formS)) : 1;
  const fadeOut =
    b.phase === 'fade' ? clamp01(b.phaseS / 0.6) : b.phase === 'ram' ? ease(clamp01((b.phaseS - 0.15) / 0.4)) : 0;
  const alpha = Math.min(1, 0.15 + rise) * (1 - fadeOut);
  const sink = (1 - rise) * 1.1;
  // A little smaller than first drawn (still heavy and bulky): everything is placed through this scale.
  const S = BULL_SCALE * (spec.scale ?? 1);
  // The gallop's rhythm: the whole body bobs and pitches with each stride, the head and neck dipping a beat behind.
  const running = b.phase === 'charge' || b.phase === 'slow' || b.phase === 'ram';
  const stride = running ? b.gait * 2 : 0;
  const bob = running && b.speed > 0.6 ? Math.sin(stride) * 0.055 : 0;
  const pitch = running && b.speed > 0.6 ? Math.sin(stride + 0.9) * 0.05 : 0;
  const L = (fw0: number, z0: number, side0 = 0): Point => {
    const fw = fw0 * S;
    const z = (z0 + bob + pitch * fw0) * S;
    // Turning bends the whole spine: the shoulders lean into the corner while the haunch swings the other way.
    const lean = b.lean * 0.28 * z - b.lean * 0.12 * fw;
    const side = side0 * S + lean;
    return P(b.x + hx * fw - hy * side, b.y + hy * fw + hx * side, Math.max(0, z - sink));
  };
  const rough = (i: number, k = 0.045): number => (noise(i * 7.31 + b.ageS * 0.0) - 0.5) * k;
  /** A closed, smoothed, slightly ragged blob through local control points. */
  const blob = (ctrl: readonly Local[], seed: number, colour: number, a = alpha, raggedness = 0.02): void => {
    if (a <= 0.01) return;
    const pts = ctrl.map((c, i) => {
      const p = L(c[0] + rough(seed + i, raggedness), c[1] + rough(seed + i + 40, raggedness), c[2] ?? 0);
      return p;
    });
    const { pts: sm } = smoothPath([...pts, pts[0]!, pts[1]!, pts[2]!], new Array(pts.length + 3).fill(0.1), 6);
    g.poly(sm.flatMap((p) => [p.x, p.y])).fill({ color: colour, alpha: a });
  };
  const stroke = (ctrl: readonly Local[], widths: readonly number[], colour: number, a = alpha): void => {
    if (a <= 0.01) return;
    ribbon(
      g,
      ctrl.map((c) => L(c[0], c[1], c[2] ?? 0)),
      widths.map((w) => w * S),
      colour,
      a,
    );
  };
  const phase = b.phase;
  const pawing = phase === 'paw';
  const charging = phase === 'charge' || phase === 'slow' || phase === 'ram';
  const headLow = pawing || charging ? 1 : phase === 'form' ? 0.4 : 0;
  const heave = pawing ? Math.sin(t * 9) * 0.03 : charging ? Math.sin(b.gait * 2) * 0.05 : Math.sin(t * 2) * 0.015;

  // The shadow.
  f.poly(floorOval(b.x, b.y, Math.cos(b.heading), Math.sin(b.heading), 1.1 * S, 0.5 * S)).fill({
    color: BODY,
    alpha: 0.3 * alpha,
  });

  // Legs: a gallop cycle while charging, a scraping front hoof while it paws, still otherwise.
  const hips: ReadonlyArray<{ fw: number; side: number; front: boolean; offs: number }> = [
    { fw: 0.8, side: -0.13, front: true, offs: 0 },
    { fw: -0.8, side: -0.13, front: false, offs: Math.PI * 0.7 },
    { fw: 0.8, side: 0.13, front: true, offs: 0.35 },
    { fw: -0.8, side: 0.13, front: false, offs: Math.PI * 0.7 + 0.35 },
  ];
  const leg = (h: (typeof hips)[number], near: boolean): void => {
    const hipZ = 1.2 + heave; // the leg starts well inside the body, so it is always joined to it
    let foot: [number, number];
    let kneeBend = h.front ? 0.14 : -0.16;
    if (pawing && h.front && near) {
      // One front hoof drags back across the ground, again and again, lifting on the return.
      const s = (t * 3.2) % 1;
      const back = s < 0.5 ? -0.55 * (s / 0.5) : -0.55 * (1 - (s - 0.5) / 0.5);
      foot = [h.fw + 0.35 + back, s < 0.5 ? 0.04 : 0.28 * Math.sin(((s - 0.5) / 0.5) * Math.PI)];
      kneeBend = 0.28;
    } else if (charging && b.speed > 0.6) {
      const ph = b.gait + h.offs;
      // The planted foot slides back steadily, then the leg swings forward quickly and lifts in a smooth arc (not a plain sine).
      const c = (((ph / (Math.PI * 2)) % 1) + 1) % 1;
      const reach = c < 0.6 ? 0.6 - (c / 0.6) * 1.2 : -0.6 + ease((c - 0.6) / 0.4) * 1.2;
      const lift = c < 0.6 ? 0 : Math.sin(((c - 0.6) / 0.4) * Math.PI) * 0.5;
      foot = [h.fw + reach, lift];
    } else foot = [h.fw + (h.front ? 0.05 : -0.05), 0];
    const hip: Local = [h.fw, hipZ, h.side];
    const knee: Local = [(h.fw + foot[0]) / 2 + kneeBend, (hipZ + foot[1]) / 2 - 0.05, h.side];
    const hoof: Local = [foot[0], foot[1], h.side];
    // A thigh/shoulder mass where the leg joins, so no gap can show between the leg and the body.
    const top = L(h.fw, hipZ - 0.15, h.side);
    g.ellipse(top.x, top.y, 0.3 * S, 0.26 * S).fill({ color: near ? BODY : BODY2, alpha });
    stroke([hip, knee, hoof], [0.5, 0.3, 0.2], near ? BODY : BODY2, alpha * (near ? 1 : 0.85));
    // The hoof: a small cloven wedge.
    const hp = L(foot[0], foot[1], h.side);
    g.poly([
      hp.x - 0.09 * S,
      hp.y + 0.02,
      hp.x + 0.1 * S,
      hp.y + 0.02,
      hp.x + 0.07 * S,
      hp.y - 0.07 * S,
      hp.x - 0.06 * S,
      hp.y - 0.07 * S,
    ]).fill({
      color: BODY,
      alpha,
    });
  };
  for (const h of hips) if (h.side < 0) leg(h, false);

  // The far horn and the tail sit behind the body.
  const headF = 1.3 + 0.05 * headLow;
  const headZ = 1.55 - 0.7 * headLow + heave;
  const horn = (side: number, a: number): void => {
    // Each horn grows out of a thick root buried inside the skull (so it can never float free of the head), sweeps out and up, then
    // curves forward to a fine point, with a pale ridge of light along its upper edge and growth rings across it.
    const rf = headF + 0.1;
    const rz = headZ + 0.3;
    const pts: Local[] = [
      [rf - 0.08, rz - 0.1, side * 0.06],
      [rf + 0.1, rz + 0.04, side * 0.28],
      [rf + 0.36, rz + 0.06 + 0.04 * headLow, side * 0.5],
      [rf + 0.66, rz + 0.2 + 0.12 * headLow, side * 0.52],
      [rf + 0.9, rz + 0.46 + 0.24 * headLow, side * 0.4],
    ];
    const w = [0.36, 0.32, 0.22, 0.12, 0.02];
    stroke(pts, w, BODY, a);
    stroke(
      pts.map((p) => [p[0], p[1] + 0.045, p[2]] as Local),
      w.map((x) => x * 0.18),
      PALE,
      a * 0.6,
    );
    for (let i = 1; i < 4; i++) {
      const p = pts[i]!;
      const ring = [L(p[0] - 0.02, p[1] + w[i]! * 0.5, p[2] ?? 0), L(p[0] + 0.02, p[1] - w[i]! * 0.5, p[2] ?? 0)];
      g.moveTo(ring[0]!.x, ring[0]!.y)
        .lineTo(ring[1]!.x, ring[1]!.y)
        .stroke({ width: 0.012, color: BODY_LIT, alpha: 0.7 * a });
    }
    // The root boss: a swelling of horn where it meets the head.
    const root = L(rf, rz - 0.02, side * 0.12);
    g.ellipse(root.x, root.y, 0.17 * S, 0.14 * S).fill({ color: BODY, alpha: a });
    g.ellipse(root.x - 0.02, root.y - 0.03, 0.09 * S, 0.06 * S).fill({ color: BODY_LIT, alpha: 0.55 * a });
  };
  horn(-1, alpha * 0.8);
  const tailSwing = Math.sin(t * 3 + b.gait) * 0.22 * (charging ? 1.5 : 1);
  stroke(
    [
      [-1.1, 1.2 + heave],
      [-1.45, 1.1, tailSwing * 0.4],
      [-1.7, 0.7, tailSwing],
      [-1.75, 0.3, tailSwing * 1.3],
    ],
    [0.14, 0.1, 0.07, 0.01],
    BODY,
  );
  // The tuft at the tail's end: a wet brush flick.
  const tip = L(-1.75, 0.3, tailSwing * 1.3);
  g.poly([tip.x, tip.y, tip.x - 0.08, tip.y + 0.2, tip.x + 0.04, tip.y + 0.26, tip.x + 0.1, tip.y + 0.12]).fill({
    color: BODY,
    alpha,
  });

  // The body: a deep chest, the high hump over the shoulders, a heavy neck, a tapering haunch.
  blob(
    [
      [-1.25, 1.1 + heave],
      [-0.9, 1.45 + heave],
      [-0.2, 1.5 + heave],
      [0.45, 1.78 + heave],
      [0.95, 1.62 + heave * 0.5],
      [1.3, 1.3 - 0.35 * headLow],
      [1.25, 0.8 - 0.25 * headLow],
      [0.9, 0.62],
      [0.2, 0.62],
      [-0.5, 0.68],
      [-1.1, 0.75],
      [-1.32, 0.95],
    ],
    1,
    BODY,
    alpha,
    0.06,
  );
  // Uneven density: washes of lighter ink in patches, dry-brush streaks along the flanks, and a pale rim over the hump.
  for (let i = 0; i < 6; i++) {
    const c = L(-0.9 + noise(i * 3.1) * 2.1, 0.8 + noise(i * 1.7) * 0.7);
    g.ellipse(c.x, c.y, 0.2 + noise(i) * 0.2, 0.1 + noise(i * 2) * 0.1).fill({ color: BODY_LIT, alpha: 0.28 * alpha });
  }
  for (let i = 0; i < 7; i++) {
    const z = 0.78 + i * 0.13 + heave;
    const f0 = -1.0 + noise(i * 4.3) * 0.5;
    stroke(
      [
        [f0, z],
        [f0 + 0.6, z + 0.05 + noise(i) * 0.05],
        [f0 + 1.3, z - 0.03],
        [f0 + 1.9, z + 0.02],
      ],
      [0.015, 0.035, 0.03, 0.005],
      BODY_LIT,
      (0.4 + noise(i * 9) * 0.35) * alpha,
    );
  }
  stroke(
    [
      [-1.0, 1.5 + heave],
      [-0.2, 1.57 + heave],
      [0.45, 1.82 + heave],
      [1.0, 1.65 + heave * 0.5],
    ],
    [0.02, 0.04, 0.04, 0.012],
    PALE,
    0.3 * alpha,
  );
  // Heavy shoulder muscle: a swirling brush stroke over the near shoulder and another over the haunch.
  for (const [cf, cz, r] of [
    [0.5, 1.15, 0.38],
    [-0.8, 1.05, 0.34],
  ] as const) {
    stroke(
      [0, 1, 2, 3, 4, 5].map(
        (i) =>
          [
            cf + Math.cos(i * 1.0 + 0.5) * r * (1 - i * 0.12),
            cz + Math.sin(i * 1.0 + 0.5) * r * (1 - i * 0.12),
            0.3,
          ] as Local,
      ),
      [0.07, 0.065, 0.05, 0.035, 0.02, 0.006],
      BODY_LIT,
      0.6 * alpha,
    );
  }

  for (const h of hips) if (h.side > 0) leg(h, true);

  // The head: broad and heavy, the forehead lowered, a short blunt muzzle, the jaw set.
  blob(
    [
      [headF - 0.2, headZ + 0.5],
      [headF + 0.15, headZ + 0.52],
      [headF + 0.5, headZ + 0.3],
      [headF + 0.72, headZ + 0.0],
      [headF + 0.68, headZ - 0.28],
      [headF + 0.3, headZ - 0.36],
      [headF - 0.1, headZ - 0.22],
      [headF - 0.28, headZ + 0.1],
    ],
    60,
    BODY,
    alpha,
    0.035,
  );
  stroke(
    [
      [headF - 0.1, headZ + 0.48],
      [headF + 0.3, headZ + 0.42],
      [headF + 0.6, headZ + 0.14],
    ],
    [0.02, 0.035, 0.01],
    BODY_LIT,
    0.7 * alpha,
  );
  // The heavy brow: a thick ridge across the top of the skull that both horns grow from, so the pair is one joined piece with the head.
  stroke(
    [
      [headF + 0.04, headZ + 0.28, -0.3],
      [headF + 0.1, headZ + 0.34, 0],
      [headF + 0.04, headZ + 0.28, 0.3],
    ],
    [0.2, 0.26, 0.2],
    BODY,
    alpha,
  );
  // Short ears under the horns, and a coarse mane of jagged brush tufts down the neck and over the hump.
  for (const sd of [-1, 1]) {
    const e = L(headF - 0.12, headZ + 0.36, sd * 0.3);
    g.poly([e.x, e.y, e.x - 0.1 * S, e.y - 0.2 * S, e.x + 0.07 * S, e.y - 0.05 * S]).fill({ color: BODY, alpha });
  }
  for (let i = 0; i < 9; i++) {
    const u = i / 8;
    const bf = 1.15 - u * 1.05;
    const bz = 1.52 + 0.26 * Math.sin(u * Math.PI * 0.9) + heave * 0.6 - 0.3 * headLow * (1 - u);
    const tuft = L(bf, bz);
    const flick = 0.11 + noise(i * 2.2) * 0.1 + (charging ? 0.07 : 0);
    g.poly([
      tuft.x - 0.05 * S,
      tuft.y + 0.04,
      tuft.x - (0.06 + flick) * S,
      tuft.y - flick * S,
      tuft.x + 0.05 * S,
      tuft.y,
    ]).fill({ color: BODY, alpha });
  }
  // The nostril and a steaming snort while it readies itself.
  const nose = L(headF + 0.66, headZ - 0.1);
  g.ellipse(nose.x, nose.y, 0.03, 0.02).fill({ color: BODY_LIT, alpha });
  if (pawing || phase === 'form') {
    for (let i = 0; i < 4; i++) {
      const k = (t * 1.3 + i * 0.25) % 1;
      const sp = L(headF + 0.7 + k * 0.5, headZ - 0.1 + k * 0.3 + noise(i) * 0.1);
      g.circle(sp.x, sp.y, 0.05 + k * 0.14).fill({ color: 0x3a3a46, alpha: 0.4 * (1 - k) * alpha });
    }
  }
  // The eye: a small, sharp, curved triangular slit with no pupil, slanted down toward the nose so the brow reads as angry. A thin
  // ink brow stroke presses over it.
  const e0 = L(headF + 0.5, headZ + 0.12, 0.02);
  const e1 = L(headF + 0.22, headZ + 0.24, 0.02);
  const e2 = L(headF + 0.28, headZ + 0.08, 0.02);
  const e3 = L(headF + 0.36, headZ + 0.1, 0.02);
  g.poly([e0.x, e0.y, e3.x, e3.y - 0.015, e2.x, e2.y, e1.x, e1.y]).fill({ color: 0xeaf3ff, alpha });
  g.moveTo(e1.x - 0.02, e1.y - 0.04)
    .lineTo(e0.x + 0.03, e0.y + 0.02)
    .stroke({ width: 0.03, color: BODY, alpha, cap: 'round' });
  horn(1, alpha);
}

/** What the bull does to the floor: a brush circle painted round it as it is drawn up, and strokes of ink left by its hooves as it charges. */
function bullTracks(f: Graphics, g: Graphics, P: Project, b: Bull): void {
  const spec = b.spec;
  if (b.phase === 'form' || b.phase === 'paw') {
    const k = b.phase === 'form' ? clamp01(b.phaseS / spec.formS) : 1;
    const gone = b.phase === 'paw' ? ease(clamp01(b.phaseS / (spec.pawS * 0.8))) : 0;
    f.circle(b.home.x, b.home.y, 1.5 * ease(k)).fill({ color: BLACK, alpha: 0.4 * (1 - gone) });
    floorCircle(f, b.home.x, b.home.y, 1.75, 0.3, b.heading + 2.4, ease(k), 1 - gone);
  }
  if (b.phase === 'charge' && b.speed > 1) {
    const [hx, hy] = [Math.cos(b.heading), Math.sin(b.heading)];
    const trail = b.trail.slice(0, 14);
    for (const side of [-0.42, 0, 0.42]) {
      const pts = trail.map((p) => ({ x: p.x - hy * side - hx * 0.7, y: p.y + hx * side - hy * 0.7 }));
      if (pts.length > 2) brush(f, pts, side === 0 ? 0.34 : 0.2, 0.85, 0);
    }
    // Speed strokes in the air on both flanks.
    for (const [side, z, i] of [
      [-0.75, 0.7, 0],
      [0.75, 1.0, 1],
      [-0.75, 1.35, 2],
    ] as const) {
      const from = 0.5 + ((b.gait * 0.35 + i * 0.33) % 1) * 0.9;
      const pts = [0, 0.5, 1].map((u) =>
        P(b.x - hx * (from + u * 1.5) - hy * side, b.y - hy * (from + u * 1.5) + hx * side, z),
      );
      brush(g, pts, 0.1, 0.9, 1);
    }
  }
}

/** The cyclone: spiralling ink arms, a dark pool at the heart, rising drops; it caves in at the end and bursts. */
function vortex(f: Graphics, g: Graphics, P: Project, v: Vortex, t: number): void {
  const spec = v.spec;
  // Inkmaster's cyclone was black ink; Psion's gravity vortex is the same swirl in deep violet with a pale lilac rim.
  const psy = v.def.vfx === 'gravity-vortex';
  const dark = psy ? 0x1a0b30 : BLACK;
  const rim = psy ? 0xc7a1ff : PALE;
  if (v.def.vfx === 'nocturne-cage' && v.def.look) {
    // Vesper's cage is a flock of bats circling, not ink.
    const bats = v.collapsed ? null : 1;
    drawBatVortex(
      f,
      g,
      v.x,
      v.y,
      spec.radiusM,
      spec.collapseRadiusM,
      ease(clamp01(v.ageS / 0.35)),
      clamp01((spec.durationS - v.ageS) / 0.5),
      bats === null ? clamp01(v.collapseS / COLLAPSE_S) : null,
      v.def.look.palette,
      t,
    );
    return;
  }
  if (v.collapsed) {
    const k = clamp01(v.collapseS / COLLAPSE_S);
    const r = spec.collapseRadiusM * ease(k);
    f.circle(v.x, v.y, r).fill({ color: dark, alpha: 0.4 * (1 - k) });
    f.circle(v.x, v.y, r).stroke({ width: 0.25 * (1 - k) + 0.03, color: dark, alpha: 0.9 * (1 - k) });
    f.circle(v.x, v.y, r * 0.8).stroke({ width: 0.05, color: rim, alpha: 0.5 * (1 - k) });
    const c = P(v.x, v.y, 0.4);
    splatter(g, c, spec.collapseRadiusM * 0.9, k, v.x * 5, 28);
    return;
  }
  const open = ease(clamp01(v.ageS / 0.35));
  const closing = clamp01((spec.durationS - v.ageS) / 0.5);
  const R = spec.radiusM * open;
  f.circle(v.x, v.y, R).fill({ color: dark, alpha: 0.2 * open });
  f.circle(v.x, v.y, R * 0.45).fill({ color: dark, alpha: 0.45 * open });
  f.circle(v.x, v.y, R).stroke({ width: 0.05, color: rim, alpha: 0.25 * open });
  // Spiral arms on the floor, spinning faster toward the centre.
  const arms = 4;
  for (let a = 0; a < arms; a++) {
    const pts: Point[] = [];
    const widths: number[] = [];
    for (let i = 0; i < 18; i++) {
      const u = i / 17;
      const ang = (a / arms) * Math.PI * 2 + t * 3.2 + u * 4.2;
      const rad = R * (1 - u * 0.9);
      pts.push({ x: v.x + Math.cos(ang) * rad, y: v.y + Math.sin(ang) * rad });
      widths.push(0.28 * (1 - u * 0.8) + 0.02);
    }
    ribbon(f, pts, widths, dark, 0.75 * open);
    ribbon(
      f,
      pts,
      widths.map((w) => w * 0.18),
      rim,
      0.28 * open,
    );
  }
  // A rising column of ink above the centre, with flung drops circling it.
  for (let i = 0; i < 4; i++) {
    const h = 0.4 + i * 0.5;
    const c = P(v.x, v.y, h);
    const w = (R * (0.8 - i * 0.15) + Math.sin(t * 4 + i) * 0.1) * open * closing;
    g.ellipse(c.x, c.y, w, w * ISO_T * 1.3).stroke({ width: 0.12 - i * 0.02, color: dark, alpha: 0.7 * open });
  }
  for (let i = 0; i < 16; i++) {
    const ang = t * 4 + i * 0.7;
    const rad = R * (0.35 + ((i * 0.37) % 0.6));
    const h = 0.2 + ((t * 0.9 + i * 0.13) % 1) * 2;
    const c = P(v.x + Math.cos(ang) * rad, v.y + Math.sin(ang) * rad, h);
    g.circle(c.x, c.y, 0.035 + (i % 3) * 0.015).fill({ color: dark, alpha: 0.85 * open });
  }
}

/**
 * Ink Slash: one fast calligraphy brush swipe. The stroke is thin where the brush lands, swells to a heavy belly, then tapers to
 * a fine tail, with one crisp pale edge, two dry hairs beside it and a bright wet leading tip.
 */
function inkSlash(g: Graphics, P: Project, sl: InkSlash): void {
  const k = clamp01(sl.ageS / 0.4);
  const ang = Math.atan2(sl.dirY, sl.dirX);
  const sweep = ease(Math.min(1, k * 3.2));
  // Three cuts: across one way, back the other way, then a wider, heavier finishing sweep.
  const flip = sl.index === 1 ? -1 : 1;
  const a0 = ang - 1.15 * flip - (sl.index === 2 ? 0.1 : 0);
  const span = (sl.index === 2 ? 2.6 : 2.3) * flip;
  const reachMul = sl.index === 2 ? 1.12 : 1;
  const heavy = sl.index === 2 ? 1.3 : 1;
  const head = a0 + span * sweep;
  const n = 18;
  const fade = 1 - ease(clamp01((k - 0.35) / 0.65));
  const stroke = (rOff: number, lift: number): Point[] =>
    Array.from({ length: n }, (_, i) => {
      const u = i / (n - 1);
      const a = a0 + (head - a0) * u;
      const r = sl.reachM * reachMul * (0.8 + 0.2 * Math.sin(u * Math.PI)) + rOff;
      return P(sl.x + Math.cos(a) * r, sl.y + Math.sin(a) * r, 1.0 + lift + 0.12 * Math.sin(u * Math.PI));
    });
  const main = stroke(0, 0);
  brush(g, main, 0.34 * heavy, fade, flip > 0 ? -1 : 1);
  // Two dry hairs of the brush following inside the stroke.
  brush(g, stroke(-0.26, 0.02), 0.06 * heavy, fade, 0);
  brush(g, stroke(-0.38, 0.03), 0.035 * heavy, fade, 0);
  // The wet tip where the brush is now.
  const tip = main[main.length - 1]!;
  if (sweep < 1) g.circle(tip.x, tip.y, 0.08).fill({ color: PALE, alpha: 0.9 });
}

/** A stick figure brushed onto the floor in quick strokes: head, body, arms, then legs, inside a brush circle on the floor. */
function drawnFigure(f: Graphics, g: Graphics, P: Project, fig: DrawnFigure): void {
  const total = fig.spec.drawS ?? 0.5;
  const k = clamp01(fig.ageS / total);
  floorCircle(f, fig.x, fig.y, 0.85, 0.2, -2.2, k, 1);
  const strokes: Point[][] = [
    // head (a loop), body, both arms in one stroke, then the legs
    Array.from({ length: 9 }, (_, i) => ({
      x: Math.cos((i / 8) * Math.PI * 2) * 0.16,
      y: 1.3 + Math.sin((i / 8) * Math.PI * 2) * 0.16,
    })),
    [
      { x: 0, y: 1.12 },
      { x: 0, y: 0.58 },
    ],
    [
      { x: -0.36, y: 0.78 },
      { x: 0, y: 0.96 },
      { x: 0.36, y: 0.78 },
    ],
    [
      { x: -0.2, y: 0 },
      { x: 0, y: 0.58 },
      { x: 0.2, y: 0 },
    ],
  ];
  const progress = k * strokes.length;
  let tip: Point | null = null;
  strokes.forEach((st, i) => {
    const done = clamp01(progress - i);
    if (done <= 0) return;
    const count = Math.max(2, Math.ceil(st.length * done));
    const pts = st.slice(0, count).map((p) => P(fig.x + p.x, fig.y, p.y));
    ribbon(
      g,
      pts,
      pts.map(() => 0.075),
      BLACK,
    );
    ribbon(
      g,
      pts,
      pts.map(() => 0.02),
      PALE,
      0.5,
    );
    if (done < 1) tip = pts[pts.length - 1]!;
  });
  if (tip) {
    const p: Point = tip;
    g.circle(p.x, p.y, 0.06).fill({ color: PALE, alpha: 0.9 });
  }
}

/** One stroke of the monster's drawing: points in scroll units (u right, v up, both about -1..1) and a brush width. */
interface Stroke {
  readonly pts: readonly (readonly [number, number])[];
  readonly w: number;
}

/**
 * The monster as it is drawn on the scroll, in the order the brush draws it: head, great horns, the muscular torso, arms with claws,
 * legs and the long serpentine tail. Facing right.
 */
const MONSTER_STROKES: readonly Stroke[] = [
  {
    pts: [
      [0.28, 0.62],
      [0.42, 0.74],
      [0.62, 0.74],
      [0.78, 0.66],
      [0.72, 0.56],
      [0.52, 0.5],
      [0.34, 0.5],
      [0.28, 0.62],
    ],
    w: 0.07,
  }, // head
  {
    pts: [
      [0.76, 0.6],
      [0.92, 0.55],
      [0.88, 0.46],
      [0.72, 0.5],
    ],
    w: 0.05,
  }, // jaw
  {
    pts: [
      [0.34, 0.74],
      [0.18, 0.86],
      [0.02, 0.84],
      [-0.08, 0.7],
    ],
    w: 0.06,
  }, // horn
  {
    pts: [
      [0.4, 0.76],
      [0.3, 0.96],
      [0.14, 0.98],
    ],
    w: 0.05,
  }, // horn 2
  {
    pts: [
      [0.3, 0.52],
      [0.18, 0.28],
      [0.1, 0.1],
      [0.14, -0.14],
      [0.26, -0.18],
    ],
    w: 0.09,
  }, // chest and belly
  {
    pts: [
      [0.28, 0.58],
      [0.06, 0.52],
      [-0.12, 0.36],
      [-0.2, 0.1],
      [-0.12, -0.12],
    ],
    w: 0.09,
  }, // back
  {
    pts: [
      [0.2, 0.4],
      [0.4, 0.3],
      [0.56, 0.16],
      [0.7, 0.08],
    ],
    w: 0.08,
  }, // reaching arm
  {
    pts: [
      [0.7, 0.08],
      [0.82, 0.12],
      [0.76, 0.02],
      [0.84, 0.0],
      [0.74, -0.06],
    ],
    w: 0.04,
  }, // claws
  {
    pts: [
      [0.02, 0.36],
      [-0.14, 0.24],
      [-0.18, 0.04],
    ],
    w: 0.07,
  }, // far arm
  {
    pts: [
      [0.26, -0.16],
      [0.34, -0.42],
      [0.3, -0.7],
      [0.38, -0.8],
    ],
    w: 0.08,
  }, // front leg
  {
    pts: [
      [-0.1, -0.12],
      [-0.18, -0.4],
      [-0.1, -0.66],
      [-0.2, -0.8],
    ],
    w: 0.08,
  }, // rear leg
  {
    pts: [
      [-0.12, -0.04],
      [-0.4, -0.1],
      [-0.62, 0.0],
      [-0.8, -0.18],
      [-0.92, -0.04],
    ],
    w: 0.07,
  }, // the long tail
];

/** The beast has burst through the page: its two halves are thrown aside, turning over as they fall, and are gone in a moment. */
function tornPage(g: Graphics, cx: number, top: number, H: number, ageS: number): void {
  const k = clamp01(ageS / 0.42);
  if (k >= 1) return;
  const alpha = 1 - k ** 3;
  for (const side of [-1, 1]) {
    const turn = side * 1.5 * k;
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const away = side * 1.5 * (1 - (1 - k) ** 2);
    /** From half of the page (0 at the tear, 1 at the outer edge; down it 0 to 1) to the screen. */
    const at = (u: number, v: number): Point => {
      const x = side * (u - 0.5) * (SCROLL_W_M / 2);
      const y = (v - 0.5) * H;
      return {
        x: cx + side * (SCROLL_W_M / 4) + away + x * c - y * s,
        y: top + H / 2 - 0.5 * Math.sin(k * 2.4) + 0.7 * k * k + x * s + y * c,
      };
    };
    const page: Point[] = [at(1, 0), at(1, 1)];
    for (let i = 7; i >= 0; i--) page.push(at(i % 2 ? 0.2 : 0, i / 7));
    g.poly(page).fill({ color: PAPER, alpha });
    for (const v of [0, 1]) {
      const [a, b] = [at(0.05, v), at(1.12, v)];
      g.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ width: 0.13, color: WOOD, alpha, cap: 'round' });
    }
  }
}

/** Where the page hangs on the screen this moment: its middle, its top and its bottom. */
function pageOf(m: Masterpiece, P: Project): { cx: number; top: number; bottom: number; H: number } {
  const base = P(m.x, m.y, 0);
  const H = SCROLL_H_M * (m.awakenS > 0 ? 1 : ease(clamp01(m.ageS / 0.8)));
  const bottom = base.y - 0.2 + clamp01(m.ruinS / RUIN_S) ** 3 * 0.5;
  return { cx: base.x, top: bottom - H, bottom, H };
}
/** A point of the drawing on the page. */
const onPage = (p: ReturnType<typeof pageOf>, [u, v]: readonly [number, number]): Point => ({
  x: p.cx + u * (SCROLL_W_M * 0.46),
  y: (p.top + p.bottom) / 2 - v * (p.H * 0.44),
});
/** The first part of each stroke's time goes to lifting the brush across to where it starts. */
const LIFTED = 0.22;
/** How much of stroke `i` is on the page when the drawing is `k` done. */
const drawnOf = (k: number, i: number): number =>
  clamp01((k * (MONSTER_STROKES.length + 0.25) - i - LIFTED) / (1 - LIFTED));
/** The point a share `u` of the way along a stroke. */
function alongStroke(st: Stroke, u: number): readonly [number, number] {
  const at = clamp01(u) * (st.pts.length - 1);
  const i = Math.min(st.pts.length - 2, Math.floor(at));
  const [a, b] = [st.pts[i]!, st.pts[i + 1]!];
  return [a[0] + (b[0] - a[0]) * (at - i), a[1] + (b[1] - a[1]) * (at - i)];
}

/** Where the painter's brush is, on the screen: on the end of the stroke being drawn, or on its way over to the next one. Null when nothing is being painted. */
export function brushOnPage(m: Masterpiece, P: Project): Point | null {
  if (m.awakenS > 0 || m.ruinS > 0) return null;
  const last = MONSTER_STROKES.length - 1;
  const progress = clamp01(m.ageS / m.drawS) * (last + 1.25);
  const i = Math.min(last, Math.floor(progress));
  const st = MONSTER_STROKES[i]!;
  const k = progress - i;
  const page = pageOf(m, P);
  if (k >= LIFTED) return onPage(page, alongStroke(st, (k - LIFTED) / (1 - LIFTED)));
  const from = onPage(page, i > 0 ? alongStroke(MONSTER_STROKES[i - 1]!, 1) : [-0.6, 0.9]);
  const to = onPage(page, st.pts[0]!);
  const u = ease(k / LIFTED);
  return { x: from.x + (to.x - from.x) * u, y: from.y + (to.y - from.y) * u - 0.1 * Math.sin(Math.PI * u) };
}

/** The scroll: two wooden rollers, cream paper that unrolls, and the monster painted on it stroke by stroke as the brush works. */
function masterpiece(f: Graphics, g: Graphics, P: Project, m: Masterpiece, t: number): void {
  const awakening = m.awakenS > 0;
  const k = awakening ? 1 : clamp01(m.ageS / m.drawS);
  // Spoilt: the wet ink runs down off the page, the page goes grey, and the scroll drops.
  const ruin = clamp01(m.ruinS / RUIN_S);
  // The arena dims for the ritual, brightens as the monster tears free.
  const dim = awakening ? clamp01(1 - m.awakenS / 0.7) : ease(clamp01(m.ageS / 0.6)) * (1 - ruin);
  // How far the painting has come, for both fighters to read: the brush circle under it closes with the last stroke.
  if (!awakening) floorCircle(f, m.x, m.y, 1.25, 0.22, -2.2, k, 1 - ease(ruin));
  f.circle(m.x, m.y, 12).fill({ color: BLACK, alpha: 0.3 * dim });
  f.circle(m.x, m.y, 6).fill({ color: BLACK, alpha: 0.2 * dim });
  const base = P(m.x, m.y, 0);
  const page = pageOf(m, P);
  const { cx, top, bottom, H } = page;
  const W = SCROLL_W_M;
  g.ellipse(cx, base.y, 0.7, 0.22).fill({ color: BLACK, alpha: 0.3 * (awakening ? 0 : 1 - ruin) });
  if (awakening) {
    tornPage(g, cx, top, H, m.awakenS);
    return;
  }
  // The scroll hangs in the air, a brocade border down each side and a roller with its knobs at each end.
  const alpha = 1 - ease(clamp01((ruin - 0.55) / 0.45));
  g.rect(cx - W / 2, top, W, H).fill({ color: PAPER, alpha });
  g.rect(cx - W / 2, top, W, Math.min(H, 0.12)).fill({ color: PAPER_SHADE, alpha });
  for (const x of [-W / 2 - 0.02, W / 2 - 0.03]) g.rect(cx + x, top, 0.05, H).fill({ color: 0x7a1d1d, alpha });
  for (const y of [top, bottom]) {
    g.roundRect(cx - W / 2 - 0.12, y - 0.07, W + 0.24, 0.14, 0.05).fill({ color: WOOD, alpha });
    g.circle(cx - W / 2 - 0.16, y, 0.075).fill({ color: 0xb99347, alpha });
    g.circle(cx + W / 2 + 0.16, y, 0.075).fill({ color: 0xb99347, alpha });
  }
  // The painting: strokes appear one by one in order, each drawn out by the brush.
  const progress = k * (MONSTER_STROKES.length + 0.25);
  for (const [i, st] of MONSTER_STROKES.entries()) {
    const done = drawnOf(k, i);
    if (done <= 0) continue;
    const whole = Math.floor(done * (st.pts.length - 1));
    const pts = st.pts.slice(0, whole + 1).map((p) => onPage(page, p));
    if (done < 1) pts.push(onPage(page, alongStroke(st, done)));
    if (ruin > 0) {
      // Every stroke sags and runs, some of it faster, in straight drips to the bottom of the page.
      for (const [j, p] of pts.entries()) {
        const run = Math.min(bottom - 0.05, p.y + H * ease(ruin) * (0.35 + 0.8 * noise(i * 5 + j)));
        if (j % 2 === 0)
          ribbon(g, [p, { x: p.x, y: (p.y + run) / 2 }, { x: p.x, y: run }], [0.04, 0.03, 0.05], BLACK, alpha);
        p.y = Math.min(bottom - 0.05, p.y + H * 0.12 * ease(ruin));
      }
    }
    const wid = pts.map((_, j) => st.w * 1.25 * (0.7 + 0.5 * Math.sin((j / Math.max(1, pts.length - 1)) * Math.PI)));
    ribbon(g, pts, wid, BLACK, alpha);
  }
  // The glowing white eye appears with the head and brightens as the drawing completes.
  if (progress > 0.7 && ruin === 0) {
    const e = onPage(page, [0.62, 0.67]);
    const glow = clamp01((progress - 0.7) / 3) * (0.5 + 0.5 * Math.sin(t * 6));
    g.circle(e.x, e.y, 0.05).fill({ color: PALE, alpha: (0.3 + 0.7 * glow) * alpha });
    g.circle(e.x, e.y, 0.14).fill({ color: PALE, alpha: 0.2 * glow * alpha });
  }
}

/** Draw everything Inkmaster has in the ink world this frame. `preyAt` finds where a serpent's target stands. */
export function drawInk(
  f: Graphics,
  g: Graphics,
  P: Project,
  ink: InkWorld,
  t: number,
  preyAt: (id: string | null) => Prey | null,
  /** What hangs in the arena behind its painter, not over everyone. */
  pages: Graphics = g,
  /** Puts a charging beast's solid body in the scene; false while it has none. */
  solidBody: (b: Bull) => boolean = () => false,
  /** Puts a snake's solid body in the scene, round its prey if it has caught one. */
  solidSnake: (s: Serpent, prey: Prey | null) => void = () => {},
): void {
  for (const sl of ink.slashes) inkSlash(g, P, sl);
  for (const fig of ink.figures) drawnFigure(f, g, P, fig);
  for (const v of ink.vortices) vortex(f, g, P, v, t);
  for (const m of ink.masterpieces) masterpiece(f, pages, P, m, t);
  for (const s of ink.serpents) {
    snakeTracks(f, s);
    solidSnake(s, s.phase === 'wrap' ? preyAt(s.targetId) : null);
  }
  // Kurojin's bull is gone the moment its horns land or its charge runs out (owner, 26/11/2026): no stationary bull is left standing, slowing or fading.
  for (const b of ink.bulls) {
    if (b.spec.style === 'bison') {
      // The Ancient Bison is its own animal (bison-vfx.ts), and stays on the field the whole time, fading only when its time is up.
      drawBison(f, g, P, b, t, solidBody(b));
      continue;
    }
    if (b.phase !== 'form' && b.phase !== 'paw' && b.phase !== 'charge') continue;
    bullTracks(f, g, P, b);
    if (!solidBody(b)) bull(f, g, P, b, t);
  }
}
