import type { Graphics } from 'pixi.js';
import type { Point, SolvedSkeleton } from '../animation/skeleton';

/**
 * Riftwalker's outfit, from the owner's reference sheet (TD-383): a black figure with a round black head split by one jagged cyan streak (no eyes, no
 * mouth), a high grey collar, a ring emblem on the chest, ringed bracers, black gloves, a grey belt with a cyan diamond, two short coat tails, and black
 * flared trousers and shoes lined with cyan. Drawn over the plain model in its local frame (x forward).
 */
export interface RiftPartsState {
  readonly t: number;
  /** The model's limb width, metres. */
  readonly w: number;
  readonly headRadius: number;
  /** A portal forming round the lead wrist, 0..1. */
  readonly charge: number;
  /** Space rippling round him as he dodges, 0..1. */
  readonly ripple: number;
  /** The select screen's idle portal: its place in the loop, 0..1. */
  readonly showcase?: number | null;
  /** Tint and hit flash applied to a colour. */
  readonly c: (colour: number) => number;
}

const BLACK = 0x121826;
const GLOVE = 0x0c111c;
const GREY = 0x3a4a66;
const GREY_LIT = 0x5b6d8c;
const EDGE = 0x05070d;
const CYAN = 0x12f0ff;
const BLUE = 0x1478ff;
const PALE = 0xbfe8ff;

const lerp = (a: Point, b: Point, k: number): Point => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });

/** Unit direction p→q and the normal on its +x side. */
function along(p: Point, q: Point): { ux: number; uy: number; nx: number; ny: number } {
  const l = Math.hypot(q.x - p.x, q.y - p.y) || 1;
  const ux = (q.x - p.x) / l;
  const uy = (q.y - p.y) / l;
  const flip = uy >= 0 ? 1 : -1;
  return { ux, uy, nx: uy * flip, ny: -ux * flip };
}

/** A point `a` of the way down p→q and `side` metres off it toward the front. */
function at(p: Point, q: Point, a: number, side: number): Point {
  const { nx, ny } = along(p, q);
  const m = lerp(p, q, a);
  return { x: m.x + nx * side, y: m.y + ny * side };
}

const shade = (colour: number, far: boolean): number =>
  far ? ((colour >> 1) & 0x7f7f7f) + ((colour >> 2) & 0x3f3f3f) : colour;

function shape(g: Graphics, pts: readonly Point[], fill: number, edge: number, edgeW: number): void {
  const flat = pts.flatMap((p) => [p.x, p.y]);
  g.poly(flat).fill(fill);
  g.poly(flat).stroke({ width: edgeW, color: edge, join: 'round' });
}

function stripe(g: Graphics, a: Point, b: Point, width: number, colour: number): void {
  g.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ width, color: colour, cap: 'round' });
}

/** The soft blue light round him, on the glow layer under nothing but itself. */
export function drawRiftAura(fire: Graphics, s: SolvedSkeleton, st: RiftPartsState): void {
  const pulse = 0.85 + 0.15 * Math.sin(st.t * 3);
  for (const [width, alpha] of [
    [st.w * 2.2, 0.04],
    [st.w * 1.5, 0.06],
  ] as const) {
    for (const limb of [s.armBack, s.armFront, s.legBack, s.legFront, [s.pelvis, s.neck]]) {
      fire.moveTo(limb[0]!.x, limb[0]!.y);
      for (const p of limb.slice(1)) fire.lineTo(p.x, p.y);
      fire.stroke({ width, color: BLUE, alpha: alpha * pulse, cap: 'round', join: 'round' });
    }
    fire.circle(s.head.x, s.head.y, st.headRadius + width * 0.3).fill({ color: BLUE, alpha: alpha * pulse });
  }
  // Slipping away: two thin ellipses of bent space left where he was.
  if (st.ripple > 0.02)
    for (const k of [1, 2]) {
      const x = s.chest.x - k * 0.24;
      fire
        .ellipse(x, s.chest.y + 0.12, 0.2 + k * 0.05, 0.5 + k * 0.08)
        .stroke({ width: 0.035, color: k === 1 ? CYAN : BLUE, alpha: (0.6 / k) * st.ripple });
    }
}

/** The flared trouser leg over the shin, its two cyan lines and the shoe's. */
export function drawRiftLeg(g: Graphics, pts: readonly Point[], far: boolean, st: RiftPartsState): void {
  const [hip, knee, ankle] = pts as [Point, Point, Point];
  const { w, c } = st;
  const cyan = c(shade(CYAN, far));
  const hem = lerp(knee, ankle, 0.92);
  shape(
    g,
    [
      at(knee, ankle, -0.06, w * 0.46),
      at(knee, ankle, 0.92, w * 0.62),
      at(knee, ankle, 0.86, -w * 0.82),
      at(knee, ankle, -0.06, -w * 0.46),
    ],
    c(shade(BLACK, far)),
    c(EDGE),
    w * 0.14,
  );
  stripe(g, at(hip, knee, 0.2, w * 0.36), at(hip, knee, 0.95, w * 0.18), w * 0.14, cyan);
  stripe(g, at(knee, ankle, 0.28, -w * 0.34), at(knee, ankle, 0.84, w * 0.5), w * 0.2, cyan);
  stripe(g, at(knee, hem, 1, -w * 0.72), at(knee, hem, 1, w * 0.72), w * 0.1, cyan);
  stripe(
    g,
    { x: ankle.x - w * 0.25, y: ankle.y - w * 0.08 },
    { x: ankle.x + w * 0.75, y: ankle.y - w * 0.08 },
    w * 0.15,
    cyan,
  );
}

/** Shoulder pad, ringed bracer and black glove. */
export function drawRiftArm(
  g: Graphics,
  fire: Graphics,
  pts: readonly Point[],
  far: boolean,
  st: RiftPartsState,
): void {
  const [sh, el, hand] = pts as [Point, Point, Point];
  const { w, c } = st;
  const cyan = c(shade(CYAN, far));
  shape(
    g,
    [at(sh, el, -0.1, w * 0.72), at(sh, el, 0.34, w * 0.54), at(sh, el, 0.26, -w * 0.54), at(sh, el, -0.12, -w * 0.66)],
    c(shade(BLACK, far)),
    c(shade(GREY_LIT, far)),
    w * 0.13,
  );
  stripe(g, at(sh, el, 0.3, w * 0.46), at(sh, el, 0.23, -w * 0.46), w * 0.11, cyan);
  shape(
    g,
    [
      at(el, hand, 0.4, w * 0.66),
      at(el, hand, 0.92, w * 0.6),
      at(el, hand, 0.92, -w * 0.6),
      at(el, hand, 0.4, -w * 0.66),
    ],
    c(shade(GREY, far)),
    c(EDGE),
    w * 0.13,
  );
  const ring = lerp(el, hand, 0.66);
  g.circle(ring.x, ring.y, w * 0.42).fill(c(BLACK));
  g.circle(ring.x, ring.y, w * 0.33).stroke({ width: w * 0.15, color: cyan });
  g.circle(hand.x, hand.y, w * 0.54).fill(c(shade(GLOVE, far)));
  g.circle(hand.x, hand.y, w * 0.54).stroke({ width: w * 0.12, color: c(EDGE) });
  drawRiftHand(fire, pts, far, st);
}

/** The energy at a wrist, and the portal he is opening there or idly keeping by his hand. */
export function drawRiftHand(fire: Graphics, pts: readonly Point[], far: boolean, st: RiftPartsState): void {
  const [el, hand] = [pts[1]!, pts[2]!];
  const { w } = st;
  // A little energy always turning at the wrist.
  const wrist = lerp(el, hand, 0.86);
  const spin = st.t * 4 + (far ? Math.PI : 0);
  fire
    .moveTo(wrist.x + Math.cos(spin) * w * 0.9, wrist.y + Math.sin(spin) * w * 0.9)
    .arc(wrist.x, wrist.y, w * 0.9, spin, spin + Math.PI * 1.1)
    .stroke({ width: w * 0.16, color: CYAN, alpha: far ? 0.3 : 0.55, cap: 'round' });
  if (!far && st.showcase !== null && st.showcase !== undefined)
    drawShowcasePortal(fire, hand, hand.x < el.x ? -1 : 1, w, st.showcase);
  // Preparing a portal: a ring grows round the lead wrist.
  if (!far && st.charge > 0.02) {
    const r = w * (0.9 + st.charge * 1.9);
    fire.circle(wrist.x, wrist.y, r).stroke({ width: w * 0.3, color: CYAN, alpha: 0.85 * st.charge });
    fire.circle(wrist.x, wrist.y, r * 0.68).stroke({ width: w * 0.14, color: PALE, alpha: 0.7 * st.charge });
  }
}

/**
 * The little door he keeps open beside his hand on the select screen: a tilted oval of dark space, turning arcs, the space round it bent into
 * broken rings, motes drifting from the hand up into it. Everything turns a whole number of times in `p` 0..1, so the strip loops without a jump.
 */
function drawShowcasePortal(fire: Graphics, hand: Point, ahead: 1 | -1, w: number, p: number): void {
  const turn = p * Math.PI * 2;
  // Out past his palm and a little above it, well clear of his head.
  const at0 = { x: hand.x + ahead * w * 2.6, y: hand.y - w * 1.9 + Math.sin(turn) * w * 0.3 };
  const rx = w * 1.55;
  const ry = w * 2.25;
  const oval = (a: number, k: number): Point => ({
    x: at0.x + Math.cos(a) * rx * k + Math.sin(a) * ry * k * 0.22,
    y: at0.y + Math.sin(a) * ry * k,
  });
  const arc = (from: number, sweep: number, k: number, width: number, color: number, alpha: number): void => {
    const first = oval(from, k);
    fire.moveTo(first.x, first.y);
    for (let i = 1; i <= 10; i++) {
      const q = oval(from + (sweep * i) / 10, k);
      fire.lineTo(q.x, q.y);
    }
    fire.stroke({ width, color, alpha, cap: 'round' });
  };
  const rim = Array.from({ length: 24 }, (_, i) => oval((i / 24) * Math.PI * 2, 1));
  fire.poly(rim.flatMap((q) => [q.x, q.y])).fill({ color: 0x050817, alpha: 0.92 });
  arc(0, Math.PI * 2, 1, w * 0.34, CYAN, 0.9);
  for (let i = 0; i < 3; i++) {
    arc(turn * 2 + (i * Math.PI * 2) / 3, 1.3, 0.68, w * 0.18, PALE, 0.75);
    arc(-turn + (i * Math.PI * 2) / 3, 0.9, 1.28, w * 0.13, CYAN, 0.45);
    arc(turn + (i * Math.PI * 2) / 3 + 1, 0.45, 1.55, w * 0.09, PALE, 0.28);
  }
  fire.circle(at0.x, at0.y, w * (0.45 + 0.1 * Math.sin(turn * 2))).fill({ color: PALE, alpha: 0.55 });
  // Motes rising from his palm into the door, and a few loose ones circling it.
  for (let i = 0; i < 6; i++) {
    const k = (p * 2 + i / 6) % 1;
    const x = hand.x + (at0.x - hand.x) * k + Math.sin(k * Math.PI * 2 + i) * w * 0.8;
    const y = hand.y + (at0.y - hand.y) * k;
    fire.circle(x, y, w * 0.2 * Math.sin(k * Math.PI)).fill({ color: i % 2 ? PALE : CYAN, alpha: 0.9 });
  }
  for (let i = 0; i < 5; i++) {
    const q = oval(turn + i * 1.26, 1.45 + 0.18 * Math.sin(turn + i * 2));
    const d = w * (0.12 + 0.06 * (i % 3));
    fire.poly([q.x, q.y - d * 1.6, q.x + d, q.y, q.x, q.y + d * 1.6, q.x - d, q.y]).fill({ color: CYAN, alpha: 0.8 });
  }
}

/** The jacket over the torso: tails from the belt, the belt and its diamond, the chest ring and the high collar. */
export function drawRiftJacket(g: Graphics, s: SolvedSkeleton, st: RiftPartsState): void {
  const { w, c, headRadius: r } = st;
  const { pelvis, chest, neck } = s;
  const up = along(pelvis, chest);
  const swing = Math.sin(st.t * 4) * w * 0.14;
  for (const [side, drop] of [
    [-1, 0.34],
    [1, 0.28],
  ] as const) {
    const tail = [
      { x: pelvis.x + side * w * 0.2, y: pelvis.y - w * 0.1 },
      { x: pelvis.x + side * w * 0.92, y: pelvis.y },
      { x: pelvis.x + side * (w * 1.2) - swing, y: pelvis.y + drop },
      { x: pelvis.x + side * w * 0.5 - swing * 0.5, y: pelvis.y + drop * 0.62 },
    ];
    shape(g, tail, c(BLACK), c(EDGE), w * 0.14);
    stripe(g, tail[1]!, tail[2]!, w * 0.13, c(CYAN));
  }
  // The belt, grey, with the cyan diamond at the front.
  const belt = lerp(pelvis, chest, 0.1);
  stripe(g, { x: belt.x - w * 0.8, y: belt.y }, { x: belt.x + w * 0.8, y: belt.y }, w * 0.34, c(GREY_LIT));
  const d = { x: belt.x + w * 0.45, y: belt.y };
  const k = w * 0.3;
  shape(
    g,
    [
      { x: d.x, y: d.y - k },
      { x: d.x + k, y: d.y },
      { x: d.x, y: d.y + k },
      { x: d.x - k, y: d.y },
    ],
    c(CYAN),
    c(EDGE),
    w * 0.09,
  );
  // Two seams of light down the front.
  stripe(g, at(pelvis, chest, 0.92, w * 0.66), at(pelvis, chest, 0.24, w * 0.24), w * 0.12, c(BLUE));
  stripe(g, at(pelvis, chest, 0.8, -w * 0.6), at(pelvis, chest, 0.3, -w * 0.42), w * 0.1, c(BLUE));
  const emblem = at(pelvis, chest, 0.72, w * 0.3);
  g.circle(emblem.x, emblem.y, w * 0.52).fill(c(GREY));
  g.circle(emblem.x, emblem.y, w * 0.33).stroke({ width: w * 0.17, color: c(CYAN) });
  // The collar: two stiff grey points rising past the neck, behind the head.
  const foot = { x: neck.x + up.ux * r * 0.05, y: neck.y + up.uy * r * 0.05 };
  for (const [side, rise, out] of [
    [-1, 0.95, 1.2],
    [1, 0.55, 0.95],
  ] as const) {
    shape(
      g,
      [
        { x: foot.x, y: foot.y + r * 0.45 },
        { x: foot.x + side * r * 0.75, y: foot.y + r * 0.35 },
        { x: foot.x + side * r * out, y: foot.y - r * rise * 0.55 },
        { x: foot.x + side * r * 0.3, y: foot.y },
      ],
      c(GREY),
      c(EDGE),
      w * 0.14,
    );
    stripe(
      g,
      { x: foot.x + side * r * 0.75, y: foot.y + r * 0.35 },
      { x: foot.x + side * r * out, y: foot.y - r * rise * 0.55 },
      w * 0.1,
      c(GREY_LIT),
    );
  }
}

/** The black head and the one jagged streak of light down the front of it. */
export function drawRiftHead(g: Graphics, fire: Graphics, s: SolvedSkeleton, st: RiftPartsState): void {
  const { c, headRadius: base } = st;
  const r = base * 1.02;
  const h = s.head;
  g.circle(h.x, h.y, r).fill(c(0x0a0d15));
  g.circle(h.x, h.y, r).stroke({ width: r * 0.12, color: c(EDGE) });
  g.ellipse(h.x - r * 0.32, h.y - r * 0.45, r * 0.3, r * 0.16).fill({ color: c(GREY_LIT), alpha: 0.55 });
  const crack = (
    [
      [0.22, -0.9],
      [0.62, -0.62],
      [0.93, -0.18],
      [0.94, 0.22],
      [0.72, 0.6],
      [0.7, 0.12],
      [0.48, 0.02],
      [0.58, -0.36],
    ] as const
  ).map(([x, y]) => ({ x: h.x + x * r, y: h.y + y * r }));
  const flat = crack.flatMap((p) => [p.x, p.y]);
  g.poly(flat).fill(c(CYAN));
  stripe(g, crack[1]!, crack[2]!, r * 0.09, c(PALE));
  fire.poly(flat).stroke({ width: r * 0.3, color: CYAN, alpha: 0.18 + 0.07 * Math.sin(st.t * 5), join: 'round' });
}
