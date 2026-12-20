import type { Graphics } from 'pixi.js';
import { face, faceQuad, isoBlock, shade } from './iso-draw';
import { iso } from './projection';

/**
 * The parked car's drawing (owner, 18/12/2026): a glossy sedan that takes visible damage as it is hit (dents, a cracked and then broken windscreen, a hanging
 * door, a crumpled front and flat tyres), ends as a charred hulk instead of vanishing, burns with growing flames and smoke, and after the explosion stands on
 * blackened with its roof buckled and its bonnet thrown open. Drawn once per damage stage (`drawCar`), with the flames and smoke redrawn each frame while it
 * burns (`drawCarFire`). Presentation only: everything comes from the prop's synced state (durability, wrecked, exploded, burning), so every phone draws the
 * same car. Original design; origin = centre of the footprint on the floor, the length runs along x with the front at +x.
 */
export interface CarLook {
  /** 0 pristine, 1 dented and a cracked windscreen, 2 broken windows and a hanging panel, 3 crumpled and on flat tyres. A wreck is always 3. */
  readonly stage: 0 | 1 | 2 | 3;
  readonly wrecked: boolean;
  readonly exploded: boolean;
}

export interface CarState {
  /** Durability left as a fraction of the full amount. */
  readonly hpFraction: number;
  readonly wrecked: boolean;
  readonly exploded: boolean;
  readonly burning: boolean;
  /** 0..1, how close the fire is to the explosion. */
  readonly fuse: number;
}

const PAINT = 0x3b2a9a;
const GLASS = 0x0b1530;
const SOOT = 0x0c0b10;

/** The damage stage a car at this state shows. */
export function carLook(s: Pick<CarState, 'hpFraction' | 'wrecked' | 'exploded'>): CarLook {
  const f = s.hpFraction;
  const stage = s.wrecked || f <= 0.25 ? 3 : f <= 0.5 ? 2 : f <= 0.75 ? 1 : 0;
  return { stage, wrecked: s.wrecked, exploded: s.exploded };
}

type At = (u: number, v: number) => { x: number; y: number };

/** An ellipse on a face (a wheel, a dent): `n` points round (u, v) with radii (ru, rv). */
function disc(g: Graphics, at: At, u: number, v: number, ru: number, rv: number, n = 16): Graphics {
  const pts: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const p = at(u + Math.cos(a) * ru, v + Math.sin(a) * rv);
    pts.push(p.x, p.y);
  }
  return g.poly(pts);
}

/** A jagged crack from (u0, v0) to (u1, v1) across a face. */
function crack(g: Graphics, at: At, u0: number, v0: number, u1: number, v1: number, alpha = 0.7): void {
  const a = at(u0, v0);
  const m = at((u0 + u1) / 2 + (v1 - v0) * 0.15, (v0 + v1) / 2 - (u1 - u0) * 0.1);
  const b = at(u1, v1);
  g.moveTo(a.x, a.y).lineTo(m.x, m.y).lineTo(b.x, b.y).stroke({ width: 0.012, color: 0xe8f4ff, alpha });
}

/** The dents, in the order they appear as the car is hit. */
const DENTS: readonly { u: number; v: number; ru: number; rv: number }[] = [
  { u: -0.5, v: 0.5, ru: 0.32, rv: 0.12 },
  { u: 0.95, v: 0.42, ru: 0.22, rv: 0.1 },
  { u: -1.7, v: 0.55, ru: 0.2, rv: 0.12 },
  { u: 0.3, v: 0.62, ru: 0.28, rv: 0.08 },
  { u: 1.65, v: 0.5, ru: 0.26, rv: 0.13 },
  { u: -0.95, v: 0.38, ru: 0.18, rv: 0.1 },
  { u: 0.6, v: 0.3, ru: 0.2, rv: 0.08 },
  { u: -1.25, v: 0.66, ru: 0.22, rv: 0.07 },
];
const DENT_COUNT = [0, 2, 5, 8] as const;

/** `paint` repaints the body (the Ruined City's dusty, rusted wrecks); absent, the street's own deep violet. */
export function drawCar(g: Graphics, w: number, d: number, look: CarLook, paint: number = PAINT): void {
  const x0 = -w / 2;
  const x1 = w / 2;
  const y0 = -d / 2;
  const y1 = d / 2;
  const { stage, wrecked, exploded } = look;
  const base = wrecked ? 0x2a2630 : paint;
  const roofTop = exploded ? 1.12 : stage >= 3 ? 1.3 : 1.42;
  const side = face.left(y1);
  const front = face.right(x1);

  // Wheels sit behind the body's lower edge: an arch, the tyre and a rim (flat and rusty once the car is wrecked).
  isoBlock(g, x0, y0, x1, y1, 0.2, 0.82, { colour: base, edge: 0.4 });
  const tyre = stage >= 3 ? 0.25 : 0.32;
  for (const u of [-1.45, 1.45]) {
    disc(g, side, u, 0.3, 0.4, 0.4).fill({ color: SOOT, alpha: 0.85 });
    disc(g, side, u, tyre, tyre, tyre).fill(0x121116);
    disc(g, side, u, tyre, tyre * 0.55, tyre * 0.55).fill(wrecked ? 0x6a3b22 : 0xb6bccb);
    disc(g, side, u, tyre, tyre * 0.18, tyre * 0.18).fill(0x2a2a30);
  }

  // The cabin, with its glass.
  isoBlock(g, -1.2, y0 + 0.14, 0.95, y1 - 0.14, 0.82, roofTop, { colour: base, edge: 0.4 });
  const cab = face.left(y1 - 0.14);
  const wind = face.right(0.95);
  const glass = (at: At, u0: number, v0: number, u1: number, v1: number, broken: boolean): void => {
    faceQuad(g, at, u0, v0, u1, v1).fill({ color: wrecked ? 0x050507 : GLASS, alpha: 0.95 });
    if (!broken) faceQuad(g, at, u0 + 0.05, v0 + 0.04, u0 + 0.28, v1 - 0.04).fill({ color: 0xc8b8ff, alpha: 0.1 });
  };
  const gv0 = 0.89;
  const gv1 = Math.max(gv0 + 0.18, roofTop - 0.08);
  const midU = (u0: number, u1: number): number => (u0 + u1) / 2;
  glass(cab, -1.12, gv0, -0.2, gv1, stage >= 2);
  glass(cab, -0.1, gv0, 0.86, gv1, stage >= 3);
  glass(wind, y0 + 0.24, gv0, y1 - 0.24, gv1, stage >= 2);
  if (stage >= 1 && !wrecked) {
    // A cracked windscreen, and a web of cracks on the side window.
    crack(g, wind, y0 + 0.3, gv0 + 0.02, midU(y0, y1), gv1 - 0.02);
    crack(g, wind, y1 - 0.3, gv0 + 0.04, midU(y0, y1) - 0.1, gv1 - 0.06);
    crack(g, wind, midU(y0, y1) - 0.2, gv0 + 0.02, midU(y0, y1) + 0.15, gv1 - 0.04, 0.5);
  }
  if (stage === 2) {
    // Broken glass: a jagged hole in the rear window with the shards still in its frame, and a spider crack on the front one.
    const hole = [cab(-1.0, gv0 + 0.03), cab(-0.55, gv0 + 0.12), cab(-0.72, gv1 - 0.05), cab(-1.04, gv1 - 0.02)];
    g.poly(hole.flatMap((p) => [p.x, p.y])).fill({ color: 0x03030a, alpha: 0.95 });
    crack(g, cab, -0.1, gv0 + 0.02, 0.4, gv1 - 0.02);
    crack(g, cab, 0.86, gv0 + 0.1, 0.35, gv1 - 0.1, 0.55);
  }
  if (stage >= 3) {
    // Glass gone: only jagged teeth along the frame.
    for (let u = -1.1; u < 0.85; u += 0.17) {
      const a = cab(u, gv0);
      const b = cab(u + 0.07, gv0 + 0.1 + ((u * 7) % 0.06));
      const c = cab(u + 0.14, gv0);
      g.poly([a.x, a.y, b.x, b.y, c.x, c.y]).fill({ color: 0xcfe4f6, alpha: wrecked ? 0.25 : 0.5 });
    }
  }

  // Doors, handles, the bumper and the neon in the paint.
  const seam = { width: 0.012, color: 0x15111f, alpha: 0.75 } as const;
  for (const u of [-0.7, 0.35]) {
    const a = side(u, 0.24);
    const b = side(u, 0.82);
    g.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke(seam);
  }
  if (!wrecked) {
    for (const u of [-0.5, 0.55]) faceQuad(g, side, u, 0.66, u + 0.16, 0.7).fill(0xb7b2cf);
    faceQuad(g, side, x0 + 0.2, 0.56, x1 - 0.2, 0.62).fill({ color: 0xff4fa8, alpha: 0.28 });
    faceQuad(g, side, x0 + 0.2, 0.62, x1 - 0.2, 0.66).fill({ color: 0x9a7bff, alpha: 0.22 });
  }
  faceQuad(g, front, y0 + 0.05, 0.2, y1 - 0.05, 0.3).fill(0x16141c);
  faceQuad(g, front, y0 + 0.45, 0.34, y1 - 0.45, 0.52).fill(0x0e0d13); // the grille
  for (const [a, b] of [
    [y0 + 0.1, y0 + 0.42],
    [y1 - 0.42, y1 - 0.1],
  ] as const) {
    const lit = !wrecked && !(stage >= 2 && a > 0);
    faceQuad(g, front, a, 0.52, b, 0.68).fill(lit ? 0xfff0b0 : 0x1a1820);
    if (lit) faceQuad(g, front, a - 0.04, 0.5, b + 0.04, 0.7).fill({ color: 0xfff0b0, alpha: 0.2 });
  }

  // Damage: dents (a dark hollow with a lit rim), scratches, a hanging door, a crumpled front.
  for (let i = 0; i < DENT_COUNT[stage]; i++) {
    const t = DENTS[i]!;
    disc(g, side, t.u, t.v, t.ru, t.rv).fill({ color: 0x07050c, alpha: 0.55 });
    disc(g, side, t.u - 0.02, t.v + 0.03, t.ru * 0.8, t.rv * 0.6).fill({ color: 0xffffff, alpha: 0.1 });
  }
  if (stage >= 1)
    for (const [u, v, l] of [
      [-1.4, 0.4, 0.5],
      [0.2, 0.7, 0.4],
      [1.1, 0.35, 0.45],
    ] as const) {
      const a = side(u, v);
      const b = side(u + l, v + 0.08);
      g.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ width: 0.012, color: 0xd9d4ea, alpha: 0.5 });
    }
  if (stage >= 2) {
    // The front door hangs open on one hinge, and the bumper sags.
    const door = [side(-0.7, 0.24), side(0.35, 0.24), side(0.55, 0.78), side(-0.5, 0.82)];
    g.poly(door.flatMap((p) => [p.x, p.y])).fill({ color: shade(base, 0.55), alpha: 0.95 });
    faceQuad(g, front, y0 + 0.02, 0.1, y1 + 0.1, 0.22).fill(0x1d1b24);
  }
  if (stage >= 3) {
    // Crumpled: the bonnet buckles and the front face is stove in.
    const top = face.top(0.82);
    for (let i = 0; i < 4; i++) {
      const a = top(1.0 + i * 0.3, y0 + 0.1);
      const b = top(1.15 + i * 0.3, y1 - 0.1);
      g.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ width: 0.03, color: 0x050409, alpha: 0.6 });
    }
    for (let i = 0; i < 5; i++) {
      const u = y0 + 0.2 + i * 0.36;
      const a = front(u, 0.3);
      const b = front(u + 0.14, 0.74);
      const c = front(u + 0.24, 0.32);
      g.poly([a.x, a.y, b.x, b.y, c.x, c.y]).fill({ color: 0x06050a, alpha: 0.5 });
    }
  }

  if (exploded) {
    // The bonnet is blown open and stands up on its hinge, the roof is pushed in, and the whole car is blackened.
    const hood = [
      iso(0.95, y0 + 0.1, 0.82),
      iso(0.95, y1 - 0.1, 0.82),
      iso(1.35, y1 - 0.1, 1.5),
      iso(1.35, y0 + 0.1, 1.5),
    ];
    g.poly(hood.flatMap((p) => [p.x, p.y])).fill({ color: 0x1b1820, alpha: 0.98 });
  }
  if (wrecked) {
    // A burnt hulk: soot over the faces, rust, and the doors' openings black.
    faceQuad(g, side, -0.62, 0.26, 0.28, 0.8).fill({ color: SOOT, alpha: 0.85 });
    faceQuad(g, side, x0, 0.2, x1, 0.82).fill({ color: SOOT, alpha: exploded ? 0.5 : 0.28 });
    faceQuad(g, front, y0, 0.2, y1, 0.82).fill({ color: SOOT, alpha: exploded ? 0.55 : 0.3 });
    for (const [u, v] of [
      [-1.9, 0.45],
      [-0.2, 0.3],
      [1.3, 0.6],
    ] as const)
      disc(g, side, u, v, 0.24, 0.1).fill({ color: 0x7a3d1d, alpha: 0.55 });
    const top = face.top(roofTop);
    const a = top(-1.2, y0 + 0.14);
    const b = top(0.95, y0 + 0.14);
    const c = top(0.95, y1 - 0.14);
    const e = top(-1.2, y1 - 0.14);
    g.poly([a.x, a.y, b.x, b.y, c.x, c.y, e.x, e.y]).fill({ color: SOOT, alpha: 0.6 });
  }
  if (exploded) {
    // The scorch on the road under it.
    const ring = Array.from({ length: 18 }, (_, i) => {
      const t = (i / 18) * Math.PI * 2;
      return iso(Math.cos(t) * (w / 2 + 0.7), Math.sin(t) * (d / 2 + 0.6), 0);
    });
    g.poly(ring.flatMap((p) => [p.x, p.y])).fill({ color: 0x000000, alpha: 0.28 });
  }
}

/** Where the flames rise from: the bonnet, the roof, the engine bay and the boot. */
const FLAME_SPOTS: readonly [number, number, number][] = [
  [1.5, -0.4, 0.82],
  [1.7, 0.35, 0.82],
  [0.5, 0, 1.42],
  [-0.4, -0.2, 1.42],
  [-1.6, 0.25, 0.82],
  [1.2, 0.55, 0.82],
  [0.1, 0.5, 0.82],
  [-0.9, -0.5, 0.82],
  [2.0, 0, 0.55],
  [-2.0, 0.1, 0.55],
  [0.9, -0.55, 0.82],
  [-0.2, 0.0, 1.42],
];

/** The fire and smoke of a burning, smouldering or wrecked car: redrawn each frame, and cleared when there is nothing to show. Returns true while it draws. */
export function drawCarFire(g: Graphics, s: CarState, t: number): boolean {
  g.clear();
  const smoulder = s.wrecked && !s.burning;
  if (!s.burning && !s.wrecked) return false;
  const power = s.burning ? 0.45 + 0.55 * s.fuse : s.exploded ? 0.25 : 0.12;
  const count = s.burning ? 4 + Math.round(s.fuse * 8) : s.exploded ? 3 : 0;
  // A glow on the road and the car.
  if (s.burning) {
    const c = iso(0, 0, 0.6);
    for (let i = 0; i < 4; i++)
      g.ellipse(c.x, c.y, (1.2 + i * 0.9) * (0.8 + power * 0.5), (0.6 + i * 0.45) * (0.8 + power * 0.5)).fill({
        color: 0xff7a1c,
        alpha: 0.07 * power,
      });
  }
  for (let i = 0; i < count; i++) {
    const [x, y, z] = FLAME_SPOTS[i % FLAME_SPOTS.length]!;
    const flick = 0.7 + 0.3 * Math.sin(t * 9 + i * 1.7) + 0.1 * Math.sin(t * 17 + i);
    const hgt = (s.burning ? 0.5 + s.fuse * 0.9 : 0.3) * flick;
    const sway = Math.sin(t * 6 + i * 2.1) * 0.12;
    const base = 0.26 * (0.6 + power * 0.6);
    for (const [k, colour, alpha] of [
      [1, 0xff4d12, 0.8],
      [0.65, 0xff9a24, 0.9],
      [0.32, 0xfff0a8, 0.95],
    ] as const) {
      const l = iso(x - base * k, y, z);
      const r = iso(x + base * k, y, z);
      const tip = iso(x + sway * k, y, z + hgt * k);
      // A curved tongue: the sides bow out below the tip rather than running straight.
      const midL = iso(x - base * k * 1.1 + sway * k * 0.4, y, z + hgt * k * 0.5);
      const midR = iso(x + base * k * 0.9 + sway * k * 0.4, y, z + hgt * k * 0.55);
      g.poly([l.x, l.y, midL.x, midL.y, tip.x, tip.y, midR.x, midR.y, r.x, r.y]).fill({ color: colour, alpha });
    }
  }
  // Smoke: grey puffs rising and widening off the roof, thicker as it burns towards the blast.
  const puffs = s.burning ? 4 + Math.round(s.fuse * 4) : 3;
  for (let i = 0; i < puffs; i++) {
    const phase = (t * (s.burning ? 0.5 : 0.3) + i / puffs) % 1;
    const p = iso(-0.2 + phase * 1.2 + Math.sin(i * 3.1) * 0.4, Math.sin(i * 2.3) * 0.4, 1.5 + phase * 3.4);
    const a = (1 - phase) * (smoulder ? 0.18 : 0.12 + 0.3 * power);
    g.circle(p.x, p.y, 0.22 + phase * 0.7).fill({ color: s.burning ? 0x1a1820 : 0x2c2a33, alpha: a });
  }
  return true;
}
