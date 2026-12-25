import type { Graphics } from 'pixi.js';
import type { MagicLook } from '../abilities/ability-def';

type Palette = MagicLook['palette'];

/**
 * Chronos's time (owner, 25/12/2026: every fighter's abilities drawn like the fighters, each its own design): brass clockwork in ink and flat paint. A field
 * is a clock laid on the floor under a turning ring of hour marks; a body out of its time is cut into thin slices, like a picture that has slipped; an aged
 * one runs out of sand; a stopped one stands in a stopped clock.
 */
type Project = (x: number, y: number, z?: number) => { x: number; y: number };
const TAU = Math.PI * 2;
const INK = 0x120f1c;
const BRASS = 0xd9a441;
const BRASS_LIT = 0xffe39a;
const SAND = 0xf2c25a;

/** A tapered clock hand from the middle toward `a`, with its ink line. */
function hand(g: Graphics, x: number, y: number, a: number, long: number, wide: number, fill: number, o: number): void {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const shape = (l: number, w: number) => [
    x - c * l * 0.16,
    y - s * l * 0.16,
    x - s * w + c * l * 0.3,
    y + c * w + s * l * 0.3,
    x + c * l,
    y + s * l,
    x + s * w + c * l * 0.3,
    y - c * w + s * l * 0.3,
  ];
  g.poly(shape(long + 0.05, wide + 0.035)).fill({ color: INK, alpha: o });
  g.poly(shape(long, wide)).fill({ color: fill, alpha: o });
}

/** One hour mark, a small wedge pointing at the middle. */
function mark(g: Graphics, x: number, y: number, a: number, r: number, long: number, wide: number, o: number): void {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const at = (d: number, w: number) => [x + c * d - s * w, y + s * d + c * w];
  g.poly([...at(r + 0.03, wide + 0.03), ...at(r - long - 0.05, 0), ...at(r + 0.03, -wide - 0.03)]).fill({
    color: INK,
    alpha: o,
  });
  g.poly([...at(r, wide), ...at(r - long, 0), ...at(r, -wide)]).fill({ color: BRASS_LIT, alpha: o });
}

/** The distorted field: a clock face on the floor, running backwards, and two rings of hour marks turning in the air above it. */
export function drawTimeField(
  f: Graphics,
  g: Graphics,
  P: Project,
  c: { x: number; y: number; ageS: number; armS: number },
  rad: number,
  pal: Palette,
  life: number,
  t: number,
): void {
  const armed = c.ageS >= c.armS;
  f.circle(c.x, c.y, rad).fill({ color: pal.deep, alpha: (armed ? 0.5 : 0.25) * life });
  // Sectors already passed by the slow hand are a flat shade lighter, as on a drawn dial.
  const slow = -t * 0.9;
  f.moveTo(c.x, c.y)
    .arc(c.x, c.y, rad * 0.88, slow, slow + 1.5)
    .lineTo(c.x, c.y)
    .fill({ color: pal.hot, alpha: 0.4 * life });
  for (const [r, w, col] of [
    [rad, 0.15, INK],
    [rad, 0.09, BRASS],
    [rad * 0.88, 0.07, INK],
    [rad * 0.88, 0.03, BRASS_LIT],
  ] as const)
    f.circle(c.x, c.y, r).stroke({ width: w, color: col, alpha: life });
  for (let i = 0; i < 12; i++)
    mark(f, c.x, c.y, (i / 12) * TAU, rad * 0.84, i % 3 ? 0.22 : 0.5, i % 3 ? 0.05 : 0.09, life);
  hand(f, c.x, c.y, slow, rad * 0.55, 0.11, BRASS, life);
  hand(f, c.x, c.y, slow * 12, rad * 0.76, 0.07, BRASS_LIT, life);
  f.circle(c.x, c.y, 0.16).fill({ color: INK, alpha: life });
  f.circle(c.x, c.y, 0.1).fill({ color: BRASS_LIT, alpha: life });
  if (!armed) return;
  for (const [z, way, n] of [
    [0.55, 1, 12],
    [1.15, -1, 8],
  ] as const) {
    const r = rad * (z > 1 ? 0.7 : 0.96);
    for (let i = 0; i < n; i++) {
      // The marks jerk on a beat, as an escapement does, instead of gliding.
      const beat = Math.floor(t * 2) + Math.min(1, ((t * 2) % 1) * 5);
      const a = (i / n) * TAU + way * beat * (TAU / n / 2);
      const bob = 0.06 * Math.sin(t * 2.4 + i * 1.7);
      const p = P(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r, z + bob);
      const tall = i % 3 ? 0.1 : 0.17;
      g.poly([p.x, p.y - tall - 0.03, p.x + 0.07, p.y, p.x, p.y + tall + 0.03, p.x - 0.07, p.y]).fill({
        color: INK,
        alpha: life,
      });
      g.poly([p.x, p.y - tall, p.x + 0.042, p.y, p.x, p.y + tall, p.x - 0.042, p.y]).fill({
        color: i % 3 ? BRASS : BRASS_LIT,
        alpha: life,
      });
    }
  }
}

/** The capsules of a running body, metres across and up from its foot, facing right: from, to, half width. */
const BODY: readonly (readonly [number, number, number, number, number])[] = [
  [0.1, 1.62, 0.1, 1.62, 0.135],
  [0.06, 1.38, -0.02, 0.88, 0.1],
  [-0.02, 0.88, 0.24, 0.5, 0.075],
  [0.24, 0.5, 0.14, 0.04, 0.055],
  [-0.02, 0.88, -0.16, 0.46, 0.075],
  [-0.16, 0.46, -0.46, 0.3, 0.055],
  [0.06, 1.34, 0.26, 1.08, 0.055],
  [0.26, 1.08, 0.46, 1.24, 0.045],
  [0.06, 1.34, -0.2, 1.12, 0.055],
  [-0.2, 1.12, -0.3, 0.86, 0.045],
];
const SLICE = 0.075;

/** Where the body is `up` metres off the floor: merged stretches from left to right. */
function slices(up: number): [number, number][] {
  const cuts: [number, number][] = [];
  for (const [ax, ay, bx, by, w] of BODY) {
    let [lo, hi] = [1e9, -1e9];
    for (let i = 0; i <= 8; i++) {
      const [x, y] = [ax + ((bx - ax) * i) / 8, ay + ((by - ay) * i) / 8];
      const d = w * w - (y - up) ** 2;
      if (d <= 0) continue;
      lo = Math.min(lo, x - Math.sqrt(d));
      hi = Math.max(hi, x + Math.sqrt(d));
    }
    if (hi > lo) cuts.push([lo, hi]);
  }
  cuts.sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  for (const c of cuts) {
    const last = out[out.length - 1];
    if (last && c[0] <= last[1]) last[1] = Math.max(last[1], c[1]);
    else out.push([...c]);
  }
  return out;
}
const ROWS = Array.from({ length: 24 }, (_, i) => slices((i + 0.5) * SLICE));

/** A body left behind in time, cut into slices that slide apart as it fades. `left` is 1 when new, 0 when gone. */
export function drawEcho(
  g: Graphics,
  P: Project,
  x: number,
  y: number,
  facing: number,
  left: number,
  alpha: number,
  dark: number,
  light: number,
  t: number,
): void {
  const foot = P(x, y, 0);
  const slip = 0.015 + 0.22 * (1 - left) ** 2;
  for (const [pass, colour] of [dark, light].entries()) {
    ROWS.forEach((cuts, row) => {
      const off = slip * Math.sin(row * 0.8 + t * 9 + x * 5);
      const tall = SLICE * (0.4 + 0.5 * left) * (pass ? 0.72 : 1);
      for (const [a, b] of cuts) {
        const [l, r] = facing >= 0 ? [a, b] : [-b, -a];
        const [from, to] = pass ? [l + (r - l) * 0.25, r - 0.02] : [l, r];
        if (to > from) g.rect(foot.x + from + off, foot.y - (row + 0.5) * SLICE - tall / 2, to - from, tall);
      }
    });
    g.fill({ color: colour, alpha });
  }
}

/** Someone growing old: an hourglass emptying over the head, and their sand running off them onto the floor. */
export function drawAging(
  f: Graphics,
  g: Graphics,
  P: Project,
  a: { x: number; y: number; heightM: number },
  fade: number,
  t: number,
): void {
  f.ellipse(a.x, a.y, 0.55, 0.55).fill({ color: 0x7a5418, alpha: 0.45 * fade });
  f.ellipse(a.x, a.y, 0.36, 0.36).fill({ color: SAND, alpha: 0.8 * fade });
  for (let i = 0; i < 12; i++) {
    const k = (t * 0.9 + i / 12) % 1;
    const p = P(a.x + Math.sin(i * 2.1) * 0.3, a.y + Math.cos(i * 1.7) * 0.2, a.heightM * 0.9 * (1 - k * k));
    g.rect(p.x - 0.012, p.y - 0.05, 0.024, 0.1);
  }
  g.fill({ color: SAND, alpha: 0.95 * fade });
  const c = P(a.x, a.y, a.heightM + 0.78);
  const run = (t * 0.45) % 1;
  const glass = (o: number) => {
    const [w, h] = [0.13 + o, 0.2 + o];
    return [
      c.x - w,
      c.y - h,
      c.x + w,
      c.y - h,
      c.x + 0.02 + o,
      c.y,
      c.x + w,
      c.y + h,
      c.x - w,
      c.y + h,
      c.x - 0.02 - o,
      c.y,
    ];
  };
  g.poly(glass(0.03)).fill({ color: INK, alpha: fade });
  g.poly(glass(0)).fill({ color: 0xcfe6f2, alpha: fade });
  const top = 0.17 * (1 - run);
  g.poly([c.x - top * 0.62, c.y - top, c.x + top * 0.62, c.y - top, c.x, c.y]).fill({ color: SAND, alpha: fade });
  const pile = 0.13 * run + 0.02;
  g.poly([c.x - 0.12, c.y + 0.19, c.x, c.y + 0.19 - pile, c.x + 0.12, c.y + 0.19]).fill({ color: SAND, alpha: fade });
  g.rect(c.x - 0.008, c.y, 0.016, 0.19).fill({ color: SAND, alpha: fade });
  for (const side of [-1, 1]) {
    g.rect(c.x - 0.18, c.y + side * 0.225 - 0.035, 0.36, 0.07).fill({ color: INK, alpha: fade });
    g.rect(c.x - 0.155, c.y + side * 0.225 - 0.016, 0.31, 0.032).fill({ color: BRASS, alpha: fade });
  }
}

/** Someone held by Time Stop: a clock stopped under them, and one brass tick overhead for every blow waiting to land. */
export function drawHeld(
  f: Graphics,
  g: Graphics,
  P: Project,
  a: { x: number; y: number; heightM: number; heldHits: number },
  t: number,
): void {
  f.circle(a.x, a.y, 0.95).fill({ color: 0x1c2f66, alpha: 0.55 });
  f.circle(a.x, a.y, 0.95).stroke({ width: 0.13, color: INK });
  f.circle(a.x, a.y, 0.95).stroke({ width: 0.07, color: BRASS });
  for (let i = 0; i < 12; i++) mark(f, a.x, a.y, (i / 12) * TAU, 0.88, i % 3 ? 0.14 : 0.24, i % 3 ? 0.03 : 0.05, 1);
  // The hand strains forward and is thrown back: time is trying to start again.
  const pull = (t * 1.3) % 1;
  hand(f, a.x, a.y, -Math.PI / 2 + 0.22 * (pull < 0.8 ? pull / 0.8 : (1 - pull) / 0.2), 0.72, 0.05, BRASS_LIT, 1);
  const n = Math.min(12, a.heldHits);
  for (let i = 0; i < n; i++) {
    const c = P(a.x, a.y, a.heightM + 0.7);
    const x = c.x + (i - (n - 1) / 2) * 0.12;
    g.rect(x - 0.045, c.y - 0.11, 0.09, 0.22).fill(INK);
    g.rect(x - 0.022, c.y - 0.085, 0.044, 0.17).fill(BRASS_LIT);
  }
}
