import type { Graphics } from 'pixi.js';
import { shrub } from './foliage';
import { face, faceQuad, isoBlock, isoCylinder, shade, withMaterial } from './iso-draw';
import { iso } from './projection';
import {
  chip,
  collapsePit,
  type Fracture,
  growFracture,
  identityMap,
  type Mapper,
  mossPatch,
  paintFractures,
  seeded,
  tuft,
  vineHang,
} from './ruined-detail';

/**
 * Ruined City wreckage (owner, 20/12/2026): a crushed, burnt-out truck or car, and the remains of a partly collapsed building. Both are scenery drawn once into
 * the prop's own container, y-sorted with the actors like every other prop, and solid over exactly their footprint (the colliders come from the prop data).
 * Original designs; origin = centre of the footprint on the floor.
 */

const RUST = 0x7a4527;
const SOOT = 0x1a1815;
const CONCRETE = [0x9d998d, 0x8f8b80, 0xa8a398, 0x84807a];

type P = { x: number; y: number };

/** The long axis runs along x when the footprint is wider than deep, else along y; `a` is along it (front at +a), `b` across it. */
class Frame {
  readonly alongX: boolean;
  constructor(
    readonly g: Graphics,
    w: number,
    d: number,
  ) {
    this.alongX = w >= d;
  }
  pt = (a: number, b: number, z: number): P => (this.alongX ? iso(a, b, z) : iso(b, a, z));
  box(a0: number, a1: number, b0: number, b1: number, z0: number, z1: number, colour: number, edge = 0.5): void {
    if (this.alongX) isoBlock(this.g, a0, b0, a1, b1, z0, z1, { colour, edge });
    else isoBlock(this.g, b0, a0, b1, a1, z0, z1, { colour, edge });
  }
  /** The long side facing the camera: u runs along `a`, v is up; `b` is the plane's cross position. */
  side = (b: number): Mapper => (this.alongX ? face.left(b) : face.right(b));
  /** The end facing the camera (the front, +a): u runs across, v is up. */
  end = (a: number): Mapper => (this.alongX ? face.right(a) : face.left(a));
  poly(pts: P[], colour: number, alpha = 1): void {
    this.g.poly(pts.flatMap((p) => [p.x, p.y])).fill({ color: colour, alpha });
  }
}

function glassShards(g: Graphics, at: Mapper, u0: number, v0: number, u1: number, v1: number, r: () => number): void {
  faceQuad(g, at, u0, v0, u1, v1).fill({ color: 0x0b0e12, alpha: 0.96 });
  // A starburst of cracks from the impact, and a few teeth of glass left in the frame.
  const cu = u0 + (u1 - u0) * (0.3 + r() * 0.4);
  const cv = v0 + (v1 - v0) * (0.3 + r() * 0.4);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + r();
    const l = 0.1 + r() * 0.25;
    const p0 = at(cu, cv);
    const p1 = at(
      Math.max(u0, Math.min(u1, cu + Math.cos(a) * l)),
      Math.max(v0, Math.min(v1, cv + Math.sin(a) * l * 0.6)),
    );
    g.moveTo(p0.x, p0.y).lineTo(p1.x, p1.y).stroke({ width: 0.009, color: 0xdfe9ee, alpha: 0.7 });
  }
  for (let k = 0; k < 4; k++) {
    const u = u0 + ((k + r() * 0.6) / 4) * (u1 - u0);
    const a = at(u, v1);
    const b = at(u + 0.07, v1);
    const c = at(u + 0.035, v1 - 0.05 - r() * 0.07);
    g.poly([a.x, a.y, b.x, b.y, c.x, c.y]).fill({ color: 0xb9c9d2, alpha: 0.8 });
  }
}

function wheel(g: Graphics, at: Mapper, u: number, flat: boolean, missing: boolean, r: () => number): void {
  const ring = (cu: number, cv: number, ru: number, rv: number, colour: number, alpha = 1): void => {
    const pts: number[] = [];
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const p = at(cu + Math.cos(a) * ru, cv + Math.sin(a) * rv);
      pts.push(p.x, p.y);
    }
    g.poly(pts).fill({ color: colour, alpha });
  };
  if (missing) {
    // No wheel: a bare hub and a drip of rust on the ground.
    ring(u, 0.28, 0.1, 0.1, 0x2a2724);
    ring(u, 0.28, 0.05, 0.05, RUST);
    return;
  }
  const rad = flat ? 0.3 : 0.44;
  const cv = flat ? 0.27 : 0.43;
  ring(u, cv, rad + 0.05, rad * (flat ? 0.78 : 1) + 0.05, 0x050505, 0.7); // the arch's soot
  ring(u, cv, rad, rad * (flat ? 0.78 : 1), 0x151515);
  ring(u, cv, rad * 0.55, rad * 0.55 * (flat ? 0.8 : 1), 0x8a5a38); // a rusted rim
  ring(u, cv, rad * 0.18, rad * 0.18, 0x25231f);
  if (flat) {
    const p = at(u + r() * 0.1, 0.02);
    g.ellipse(p.x, p.y, 0.3, 0.05).fill({ color: 0x0a0a0a, alpha: 0.5 });
  }
}

/** A crushed, burnt-out and rusting truck or car: caved roof, smashed glass, torn panels, bent bumper, flat and missing wheels, debris round it. */
export function drawWreckedVehicle(
  g: Graphics,
  w: number,
  d: number,
  truck: boolean,
  paint: number,
  seed: number,
): void {
  withMaterial('metal', () => {
    const r = seeded(seed);
    const f = new Frame(g, w, d);
    const L = f.alongX ? w : d;
    const W = f.alongX ? d : w;
    const hb = W / 2 - 0.14;
    const body = shade(paint, 0.9);
    const burnt = 0x34302b;
    const a0 = -L / 2 + 0.1;
    const a1 = L / 2 - 0.1;
    const edgeB = W / 2; // the footprint's visible side, where the wheels stand
    const sideAt = f.side(edgeB - 0.12);
    const sideWheels = f.side(edgeB);

    // Ground shadow staining and oil.
    const sc = f.pt(0, 0, 0);
    g.ellipse(sc.x, sc.y + 0.05, (L / 2) * 0.9, W * 0.38).fill({ color: 0x000000, alpha: 0.18 });

    // Chassis rails.
    f.box(a0, a1, -hb + 0.1, hb - 0.1, 0.25, 0.5, 0x1d1b18, 0.4);

    // Wheels first: they sit under the body's lower edge.
    const axles = truck ? [a0 + 0.9, a0 + 2.2, a1 - 0.95] : [a0 + 0.85, a1 - 0.85];
    const states = axles.map((_, i) => ({ flat: r() < 0.6, missing: i === axles.length - 1 && r() < 0.7 }));
    for (const [i, u] of axles.entries()) wheel(g, sideWheels, u, states[i]!.flat, states[i]!.missing, r);

    if (truck) {
      const cabA0 = a1 - 1.7;
      // The cargo box: buckled, its roof caved in over the middle.
      f.box(a0, cabA0 - 0.1, -hb, hb, 0.5, 2.2, shade(body, 0.95));
      const mid0 = a0 + (cabA0 - a0) * 0.3;
      const mid1 = a0 + (cabA0 - a0) * 0.72;
      f.poly([f.pt(mid0, -hb, 2.2), f.pt(mid1, -hb, 2.2), f.pt(mid1, hb, 1.7), f.pt(mid0, hb, 1.6)], 0x22201b, 0.5); // the caved roof
      f.poly(
        [f.pt(mid0, -hb, 2.2), f.pt(mid0, hb, 1.6), f.pt(mid0 + 0.05, hb, 1.62), f.pt(mid0 + 0.05, -hb, 2.2)],
        0xe5dccb,
        0.35,
      );
      // A torn side panel: a dark opening with ribs and hanging, curled metal.
      const tu0 = a0 + 0.7;
      const tu1 = a0 + 2.3;
      const rag = (u: number, v: number, jit: number): P => sideAt(u + (r() - 0.5) * jit, v + (r() - 0.5) * jit * 0.6);
      f.poly(
        [rag(tu0, 0.8, 0.1), rag(tu1, 0.7, 0.15), rag(tu1 - 0.2, 1.9, 0.15), rag(tu0 + 0.1, 2.05, 0.1)],
        0x0c0b09,
        0.95,
      );
      for (let u = tu0 + 0.3; u < tu1 - 0.1; u += 0.4) {
        const p0 = sideAt(u, 0.8);
        const p1 = sideAt(u, 2.0);
        g.moveTo(p0.x, p0.y).lineTo(p1.x, p1.y).stroke({ width: 0.03, color: 0x4a3a2a, alpha: 0.9 });
      }
      const flap = [sideAt(tu1, 0.72), sideAt(tu1 + 0.35, 0.95), sideAt(tu1 + 0.1, 1.5), sideAt(tu1 - 0.02, 1.3)];
      f.poly(flap, shade(body, 1.1));
      // Rust streaks and dents down the cargo side.
      for (let i = 0; i < 9; i++) {
        const u = a0 + 0.3 + r() * (cabA0 - a0 - 0.7);
        const p0 = sideAt(u, 0.55 + r() * 1.4);
        const p1 = sideAt(u + (r() - 0.5) * 0.05, 0.55 + r() * 0.3);
        g.moveTo(p0.x, p0.y)
          .lineTo(p1.x, p1.y)
          .stroke({ width: 0.02 + r() * 0.03, color: RUST, alpha: 0.5 });
      }
      for (let i = 0; i < 5; i++) {
        const u = a0 + 0.4 + r() * (cabA0 - a0 - 0.9);
        const v = 0.7 + r() * 1.2;
        const dent = [sideAt(u, v), sideAt(u + 0.35, v + 0.05), sideAt(u + 0.3, v + 0.28), sideAt(u + 0.02, v + 0.2)];
        f.poly(dent, 0x000000, 0.22);
      }

      // The cab: crushed, the roof flattened toward one side.
      f.box(cabA0, a1 - 0.45, -hb, hb, 0.5, 1.75, body);
      f.poly(
        [f.pt(cabA0, -hb, 1.75), f.pt(a1 - 0.45, -hb, 1.75), f.pt(a1 - 0.45, hb, 1.52), f.pt(cabA0, hb, 1.45)],
        shade(body, 0.62),
        0.5,
      ); // roof pressed down on the near side
      glassShards(g, sideAt, cabA0 + 0.3, 1.0, a1 - 0.8, 1.45, r);
      // The bonnet, buckled and thrown up.
      f.box(a1 - 0.45, a1, -hb + 0.05, hb - 0.05, 0.5, 1.0, burnt);
      f.poly(
        [
          f.pt(a1 - 0.45, -hb + 0.1, 1.0),
          f.pt(a1 - 0.05, -hb + 0.1, 1.05),
          f.pt(a1 - 0.1, hb - 0.2, 1.55),
          f.pt(a1 - 0.5, hb - 0.2, 1.5),
        ],
        shade(body, 1.05),
        0.95,
      );
      // Windscreen on the front face.
      const endF = f.end(a1);
      glassShards(g, endF, -hb + 0.2, 1.05, hb - 0.2, 1.65, r);
      // The grille, bumper bent and hanging at one end.
      faceQuad(g, endF, -hb + 0.15, 0.55, hb - 0.15, 0.95).fill(0x0d0c0a);
      for (let u = -hb + 0.3; u < hb - 0.2; u += 0.14) {
        const p0 = endF(u, 0.58);
        const p1 = endF(u, 0.92);
        g.moveTo(p0.x, p0.y).lineTo(p1.x, p1.y).stroke({ width: 0.012, color: 0x55524b, alpha: 0.8 });
      }
      f.poly([endF(-hb, 0.3), endF(hb - 0.4, 0.3), endF(hb - 0.4, 0.52), endF(-hb, 0.46)], 0x6a6761);
      f.poly([endF(hb - 0.4, 0.3), endF(hb + 0.02, 0.12), endF(hb + 0.02, 0.3), endF(hb - 0.4, 0.52)], 0x55524b);
    } else {
      // A crushed car: low body, a caved cabin, doors gone.
      f.box(a0, a1, -hb, hb, 0.4, 0.85, body);
      f.box(a0 + 1.1, a1 - 1.1, -hb + 0.1, hb - 0.1, 0.85, 1.28, shade(body, 0.9));
      f.poly(
        [
          f.pt(a0 + 1.1, -hb + 0.1, 1.28),
          f.pt(a1 - 1.1, -hb + 0.1, 1.28),
          f.pt(a1 - 1.1, hb - 0.1, 1.05),
          f.pt(a0 + 1.1, hb - 0.1, 1.0),
        ],
        shade(body, 0.7),
        0.9,
      );
      glassShards(g, f.side(hb - 0.1), a0 + 1.3, 0.9, a1 - 1.3, 1.22, r);
      const endF = f.end(a1);
      glassShards(g, endF, -hb + 0.25, 0.9, hb - 0.25, 1.2, r);
      // Hood thrown open and a hanging door.
      f.poly(
        [
          f.pt(a1 - 1.1, -hb + 0.1, 0.85),
          f.pt(a1, -hb + 0.1, 0.85),
          f.pt(a1 - 0.1, hb - 0.1, 1.35),
          f.pt(a1 - 1.0, hb - 0.1, 1.3),
        ],
        shade(body, 1.1),
        0.95,
      );
      faceQuad(g, sideAt, a0 + 1.6, 0.45, a0 + 2.4, 0.82).fill({ color: 0x0c0b09, alpha: 0.9 }); // the door is gone
      for (let i = 0; i < 6; i++) {
        const u = a0 + 0.3 + r() * (L - 0.8);
        const p0 = sideAt(u, 0.45 + r() * 0.35);
        g.moveTo(p0.x, p0.y)
          .lineTo(p0.x + (r() - 0.5) * 0.03, p0.y + 0.1 + r() * 0.2)
          .stroke({ width: 0.025, color: RUST, alpha: 0.55 });
      }
    }

    // Scorch and soot over the front, grime at the foot and moss creeping up from the ground.
    g.ellipse(f.pt(a1 - 0.4, 0, 0.9).x, f.pt(a1 - 0.4, 0, 0.9).y, 0.6, 0.35).fill({ color: SOOT, alpha: 0.28 });
    mossPatch(g, sideAt, a0 + L * 0.3, 0.14, 0.8, r);
    mossPatch(g, sideAt, a0 + L * 0.7, 0.14, 0.6, r);
    // Vines over the roof and down the side, grass round the wheels.
    const vtop = truck ? 2.2 : 1.25;
    for (let i = 0; i < 3; i++) vineHang(g, sideAt, a0 + 0.6 + r() * (L * 0.5), vtop, 0.5 + r() * 0.6, r);
    for (let i = 0; i < 12; i++) {
      const u = a0 + r() * L;
      tuft(g, f.pt(u, edgeB - 0.05 + r() * 0.1, 0), 0.7 + r() * 0.6, r);
    }
    // Debris on the ground: glass glitter, torn sheet metal, chips.
    for (let i = 0; i < 6; i++) {
      const pa = a0 + r() * L;
      const pb = -hb + r() * (W - 0.3);
      const q0 = f.pt(pa, pb, 0.01);
      const q1 = f.pt(pa + 0.3 + r() * 0.3, pb + (r() - 0.5) * 0.3, 0.01);
      const q2 = f.pt(pa + 0.25, pb + 0.2, 0.01);
      g.poly([q0.x, q0.y, q1.x, q1.y, q2.x, q2.y]).fill({
        color: r() < 0.5 ? shade(body, 1.05) : 0x6a625a,
        alpha: 0.95,
      });
    }
    for (let i = 0; i < 16; i++) {
      const q = f.pt(a0 + r() * L, -hb + r() * (W - 0.2), 0.01);
      g.circle(q.x, q.y, 0.012 + r() * 0.012).fill({ color: 0xcfe6ee, alpha: 0.75 });
    }
    for (let i = 0; i < 8; i++) {
      const q = f.pt(a0 + r() * L, -hb + r() * (W - 0.2), 0);
      chip(g, (u, v) => ({ x: q.x + u * 0.5, y: q.y + v * 0.3 }), 0, 0, 0.06 + r() * 0.08, r);
    }
  });
}

type Item = { key: number; draw: () => void };

/** A steel I-beam from p0 to p1 (screen points), rusted, with a lighter flange; `droop` bends it down in the middle. */
function beam(g: Graphics, p0: P, p1: P, droop: number): void {
  const m = { x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 + droop };
  for (const [w, c, a, dy] of [
    [0.13, 0x2a1d14, 0.55, 0.05],
    [0.09, 0x6b4a34, 1, 0],
    [0.03, 0xb98a5a, 0.75, -0.025],
  ] as const) {
    g.moveTo(p0.x, p0.y + dy)
      .quadraticCurveTo(m.x, m.y + dy, p1.x, p1.y + dy)
      .stroke({ width: w, color: c, alpha: a, cap: 'butt' });
  }
}

/**
 * The remains of a partly collapsed building: a cracked floor slab with holes broken through it, broken concrete walls of stepped, ragged height with rebar
 * sticking out, steel beams leaning and sagging, fallen floor slabs, heaps of rubble all round the edge, and plants and vines growing through it.
 */
export function drawCollapsedBuilding(
  g: Graphics,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  h: number,
  seed: number,
): void {
  withMaterial('stone', () => {
    const r = seeded(seed);
    const w = x1 - x0;
    const d = y1 - y0;
    const items: Item[] = [];
    const add = (cx: number, cy: number, draw: () => void): void => {
      items.push({ key: cx + cy, draw });
    };
    const top: Mapper = (u, v) => iso(u, v, 0.22);

    // ---- The broken floor: a slab, fractured, with holes where it has fallen through.
    isoBlock(g, x0, y0, x1, y1, 0, 0.22, { colour: 0x8c887d, noAo: true, edge: 0.4 });
    const fr: Fracture[] = [];
    const bounds = { x0: x0 + 0.1, y0: y0 + 0.1, x1: x1 - 0.1, y1: y1 - 0.1 };
    for (let i = 0; i < Math.round((w * d) / 7); i++)
      growFracture(
        r,
        fr,
        bounds,
        x0 + r() * w,
        y0 + r() * d,
        r() * 6.28,
        6 + Math.floor(r() * 8),
        0.4 + r() * 0.3,
        0.05 + r() * 0.04,
      );
    paintFractures(g, top, fr);
    const holes = Math.max(1, Math.round((w * d) / 40));
    for (let i = 0; i < holes; i++) {
      const rx = 0.7 + r() * 0.8;
      collapsePit(
        g,
        top,
        {
          x: x0 + 1.4 + r() * Math.max(0.1, w - 2.8),
          y: y0 + 1.2 + r() * Math.max(0.1, d - 2.4),
          rx,
          ry: rx * 0.8,
          seed: seed + i * 13,
        },
        0.8,
      );
    }
    for (let i = 0; i < Math.round(w * d * 0.5); i++) mossPatch(g, top, x0 + r() * w, y0 + r() * d, 0.4 + r() * 0.6, r);

    // ---- Wall remains: stepped columns of concrete, different heights, with gaps where the wall has gone.
    const column = (cx0: number, cy0: number, cx1: number, cy1: number, ch: number): void => {
      add((cx0 + cx1) / 2, (cy0 + cy1) / 2, () => {
        const tone = CONCRETE[Math.floor(r() * CONCRETE.length)]!;
        isoBlock(g, cx0, cy0, cx1, cy1, 0.22, 0.22 + ch, { colour: tone, edge: 0.5 });
        const L = face.left(cy1);
        const R = face.right(cx1);
        const lw = cx1 - cx0;
        const rw = cy1 - cy0;
        // Formwork lines, a long crack, stains and pitting.
        for (const [at, u0, u1] of [
          [L, cx0, cx1],
          [R, cy0, cy1],
        ] as const) {
          for (let v = 0.6; v < ch; v += 0.55 + r() * 0.3) {
            const p0 = at(u0, 0.22 + v);
            const p1 = at(u1, 0.22 + v + (r() - 0.5) * 0.05);
            g.moveTo(p0.x, p0.y).lineTo(p1.x, p1.y).stroke({ width: 0.01, color: 0x3a3832, alpha: 0.45 });
          }
          const uc = u0 + (u1 - u0) * (0.2 + r() * 0.6);
          let cu = uc;
          let cv = 0.22 + ch * 0.9;
          const q = at(cu, cv);
          g.moveTo(q.x, q.y);
          for (let i = 0; i < 6; i++) {
            cu += (r() - 0.5) * 0.18;
            cv -= (ch * 0.7) / 6;
            const p = at(cu, cv);
            g.lineTo(p.x, p.y);
          }
          g.stroke({ width: 0.014, color: 0x1e1d19, alpha: 0.7, join: 'round' });
          for (let i = 0; i < Math.round((u1 - u0) * ch * 10) + 3; i++) {
            const p = at(u0 + r() * (u1 - u0), 0.26 + r() * ch);
            g.circle(p.x, p.y, 0.006 + r() * 0.012).fill({ color: r() < 0.5 ? 0x2c2a25 : 0xd8d2c0, alpha: 0.35 });
          }
        }
        // A dark stain running down from the broken top.
        for (let i = 0; i < 2; i++) {
          const u = cx0 + r() * lw;
          const p0 = L(u, 0.22 + ch);
          const p1 = L(u + (r() - 0.5) * 0.05, 0.22 + ch * (0.3 + r() * 0.3));
          g.moveTo(p0.x, p0.y)
            .lineTo(p1.x, p1.y)
            .stroke({ width: 0.04 + r() * 0.05, color: 0x1f1d19, alpha: 0.18 });
        }
        // The broken top: a torn, lighter edge and rebar bent out of it.
        const tp = [iso(cx0, cy1, 0.22 + ch), iso(cx1, cy1, 0.22 + ch), iso(cx1, cy0, 0.22 + ch)];
        g.moveTo(tp[0]!.x, tp[0]!.y)
          .lineTo(tp[1]!.x, tp[1]!.y)
          .lineTo(tp[2]!.x, tp[2]!.y)
          .stroke({ width: 0.03, color: 0xe6e0d0, alpha: 0.4, join: 'round' });
        const bars = 2 + Math.floor((lw + rw) * 2);
        for (let i = 0; i < bars; i++) {
          const bx = cx0 + 0.06 + r() * Math.max(0.05, lw - 0.12);
          const by = cy0 + 0.06 + r() * Math.max(0.05, rw - 0.12);
          const b0 = iso(bx, by, 0.22 + ch);
          const b1 = iso(bx + (r() - 0.5) * 0.3, by, 0.22 + ch + 0.2 + r() * 0.3);
          const b2 = iso(bx + (r() - 0.5) * 0.5, by, 0.22 + ch + 0.35 + r() * 0.3);
          g.moveTo(b0.x, b0.y)
            .quadraticCurveTo(b1.x, b1.y, b2.x, b2.y)
            .stroke({ width: 0.02, color: RUST, cap: 'round' });
        }
        // Vines over the top and down the face, moss at the foot.
        if (r() < 0.8) vineHang(g, L, cx0 + r() * lw, 0.22 + ch, Math.min(ch * 0.9, 0.5 + r() * 1.0), r);
        if (r() < 0.5) vineHang(g, R, cy0 + r() * rw, 0.22 + ch, Math.min(ch * 0.9, 0.4 + r() * 0.8), r);
        mossPatch(g, L, cx0 + lw * 0.5, 0.3, 0.6, r);
      });
    };
    const t = 0.38;
    const run = (along: 'x' | 'y', fixed: number, from: number, to: number, hmax: number): void => {
      let p = from;
      while (p < to - 0.2) {
        const len = Math.min(to - p, 0.5 + r() * 1.1);
        if (r() < 0.2) {
          p += len; // a gap: this part of the wall has fallen
          continue;
        }
        const ch = Math.max(0.35, hmax * (0.3 + r() * 0.7));
        if (along === 'x') column(p, fixed, p + len, fixed + t, ch);
        else column(fixed, p, fixed + t, p + len, ch);
        p += len;
      }
    };
    run('x', y0 + 0.05, x0 + 0.1, x1 - 0.1, h); // the back wall: the tallest
    run('y', x0 + 0.05, y0 + 0.5, y1 - 0.1, h * 0.85); // the side wall
    run('y', x1 - t - 0.05, y0 + 0.5, y1 - 0.1, h * 0.6);
    // Inner partitions, lower.
    const parts = Math.max(1, Math.round(w / 9));
    for (let i = 0; i < parts; i++) {
      const px = x0 + 1.5 + r() * Math.max(0.1, w - 3);
      run('y', px, y0 + 0.6, y0 + 0.6 + Math.min(d - 1.4, 1.6 + r() * 2), h * 0.55);
    }
    // The front edge: only stubs, so the wreck is open to the street.
    run('x', y1 - t - 0.05, x0 + 0.2, x1 - 0.2, 0.5);

    // ---- Steel beams: some leaning from the floor to a wall top, one sagging across a gap.
    const nBeams = 2 + Math.floor(w / 12);
    for (let i = 0; i < nBeams; i++) {
      const bx = x0 + 1 + r() * Math.max(0.1, w - 2);
      const by = y0 + 1 + r() * Math.max(0.1, d - 2);
      const lean = (r() - 0.5) * 2.4;
      add(bx, by, () => {
        beam(
          g,
          iso(bx, by, 0.22),
          iso(Math.max(x0 + 0.2, Math.min(x1 - 0.2, bx + lean)), by - 0.4, 0.22 + h * (0.55 + r() * 0.35)),
          0,
        );
      });
    }
    add(x0 + w * 0.5, y0 + d * 0.4, () => {
      const ax = x0 + 1 + r() * Math.max(0.1, w * 0.3);
      beam(g, iso(ax, y0 + 1, 0.22 + h * 0.7), iso(ax + 2.5, y0 + 1, 0.22 + h * 0.45), 0.12);
    });

    // ---- Fallen floor slabs, leaning on the rubble.
    const slabs = Math.max(1, Math.round(w / 10));
    for (let i = 0; i < slabs; i++) {
      const sx = x0 + 1 + r() * Math.max(0.1, w - 3.6);
      const sy = y0 + 1.5 + r() * Math.max(0.1, d - 3.6);
      add(sx + 1.6, sy + 1.6, () => {
        const sw = 1.6 + r() * 1.2;
        const sd = 1.2 + r() * 0.8;
        const lift = 0.5 + r() * 0.4;
        const q = [
          iso(sx, sy + sd, 0.25),
          iso(sx + sw, sy + sd, 0.25),
          iso(sx + sw, sy, 0.25 + lift),
          iso(sx, sy, 0.25 + lift),
        ];
        const thick = [
          iso(sx, sy + sd, 0.1),
          iso(sx + sw, sy + sd, 0.1),
          iso(sx + sw, sy + sd, 0.25),
          iso(sx, sy + sd, 0.25),
        ];
        g.poly(thick.flatMap((p) => [p.x, p.y])).fill(0x5d5a52);
        g.poly(q.flatMap((p) => [p.x, p.y])).fill(0xa9a497);
        g.poly(q.flatMap((p) => [p.x, p.y])).stroke({ width: 0.015, color: 0x3a3832, alpha: 0.7 });
        for (let k = 0; k < 4; k++) {
          const a = iso(sx + r() * sw, sy + sd - r() * sd * 0.2, 0.25 + lift * 0.1);
          g.moveTo(a.x, a.y)
            .lineTo(a.x + (r() - 0.5) * 0.15, a.y - 0.1 - r() * 0.15)
            .stroke({ width: 0.02, color: RUST });
        }
        const c0 = iso(sx + sw * 0.2, sy + sd * 0.6, 0.25 + lift * 0.4);
        g.moveTo(c0.x, c0.y)
          .lineTo(c0.x + 0.3, c0.y - 0.12)
          .lineTo(c0.x + 0.5, c0.y + 0.03)
          .stroke({ width: 0.016, color: 0x1e1d19, alpha: 0.7 });
      });
    }

    // ---- Rubble: heaps along the whole front and sides so the ruin is closed to walkers, loose pieces inside.
    const heap = (cx: number, cy: number, size: number): void => {
      add(cx, cy, () => {
        const n = 4 + Math.floor(size * 3);
        for (let i = 0; i < n; i++) {
          const bw = 0.3 + r() * 0.55 * size;
          const bd = 0.3 + r() * 0.45 * size;
          const bx = Math.max(x0, Math.min(x1 - bw, cx + (r() - 0.5) * size * 1.3 - bw / 2));
          const by = Math.max(y0, Math.min(y1 - bd, cy + (r() - 0.5) * size * 0.9 - bd / 2));
          const bh = 0.18 + r() * 0.55 * size * (1 - Math.hypot(bx - cx, by - cy) * 0.4);
          isoBlock(g, bx, by, bx + bw, by + bd, 0.2, 0.2 + Math.max(0.12, bh), {
            colour: CONCRETE[Math.floor(r() * CONCRETE.length)]!,
            edge: 0.55,
          });
        }
        for (let i = 0; i < 3; i++)
          tuft(g, iso(cx + (r() - 0.5) * size, cy + (r() - 0.5) * size * 0.6, 0.7), 0.8 + r() * 0.6, r);
        // A twisted bar poking out of the heap.
        const b0 = iso(cx, cy, 0.5);
        g.moveTo(b0.x, b0.y)
          .quadraticCurveTo(b0.x + 0.15, b0.y - 0.3, b0.x + 0.35 * (r() - 0.5), b0.y - 0.55)
          .stroke({ width: 0.02, color: RUST, cap: 'round' });
      });
    };
    for (let p = x0 + 0.8; p < x1 - 0.5; p += 1.6 + r()) heap(p, y1 - 0.6, 0.9 + r() * 0.6); // the front
    for (let p = y0 + 1; p < y1 - 1; p += 1.8 + r()) heap(x1 - 0.6, p, 0.8 + r() * 0.5); // the east side
    for (let p = y0 + 1; p < y1 - 1; p += 2.2 + r()) heap(x0 + 0.5, p, 0.7 + r() * 0.4);
    for (let i = 0; i < Math.round(w * d * 0.12); i++)
      heap(x0 + 1 + r() * (w - 2), y0 + 1 + r() * (d - 2), 0.6 + r() * 0.5);

    // ---- A shrub taking over the floor.
    for (let i = 0; i < Math.max(1, Math.round(w / 9)); i++) {
      const bx = x0 + 1.5 + r() * Math.max(0.1, w - 3);
      const by = y0 + 1.5 + r() * Math.max(0.1, d - 3);
      add(bx, by, () => {
        const c = iso(bx, by, 0.22);
        shrub(g, c.x, c.y - 0.3, 0.9, r);
      });
    }

    for (const it of items.sort((a, b) => a.key - b.key)) it.draw();
  });
}

const IRON = 0x585c6e;
const IRON_DARK = 0x3a3d4a;

/** A metal pole from screen point a to b as a lit tube: dark outline, body, a highlight. */
function pole(g: Graphics, a: P, b: P, width: number, colour = IRON): void {
  g.moveTo(a.x, a.y)
    .lineTo(b.x, b.y)
    .stroke({ width: width * 1.25, color: IRON_DARK, cap: 'round' });
  g.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ width, color: colour, cap: 'round' });
  g.moveTo(a.x - width * 0.2, a.y)
    .lineTo(b.x - width * 0.2, b.y)
    .stroke({ width: width * 0.25, color: shade(colour, 1.5), alpha: 0.5, cap: 'round' });
}

/** Rust streaks and scabs along a pole. */
function rustPole(g: Graphics, a: P, b: P, r: () => number): void {
  for (let i = 0; i < 4; i++) {
    const t = r();
    const x = a.x + (b.x - a.x) * t;
    const y = a.y + (b.y - a.y) * t;
    g.ellipse(x, y, 0.03 + r() * 0.03, 0.02).fill({ color: RUST, alpha: 0.8 });
  }
}

/**
 * A street lamp still standing on the pavement but ruined (owner, 20/12/2026): leaning post, its arm bent down toward the road (`toRoad`: +y or -y), the head
 * cracked and dangling by its wires with no light. Origin = the foot.
 */
export function drawRuinedLamp(g: Graphics, h: number, towardPlusY: boolean, seed: number): void {
  const r = seeded(seed);
  const dir = towardPlusY ? 1 : -1;
  const foot = iso(0, 0, 0);
  isoCylinder(g, 0, 0, 0, 0.17, 0.12, IRON_DARK);
  const lean = (r() - 0.5) * 0.12;
  const top = { x: foot.x + lean, y: iso(0, 0, h - 0.35).y };
  pole(g, { x: foot.x, y: foot.y - 0.12 }, top, 0.1);
  rustPole(g, foot, top, r);
  // The arm: bent over and sagging.
  const elbow = iso(lean, dir * 0.28, h - 0.18);
  const end = iso(lean, dir * 0.55, h - 0.5);
  pole(g, top, elbow, 0.07);
  pole(g, elbow, end, 0.06);
  // The head hangs, tilted, one side smashed, glass gone, wires dangling.
  g.poly([end.x - 0.12, end.y, end.x + 0.1, end.y + 0.03, end.x + 0.07, end.y + 0.1, end.x - 0.1, end.y + 0.08]).fill(
    IRON_DARK,
  );
  g.poly([end.x - 0.1, end.y + 0.07, end.x + 0.05, end.y + 0.1, end.x - 0.02, end.y + 0.16]).fill(0x14151c);
  g.moveTo(end.x + 0.02, end.y + 0.1)
    .quadraticCurveTo(end.x + 0.08, end.y + 0.3, end.x - 0.02, end.y + 0.42)
    .stroke({ width: 0.012, color: 0x111111 });
  // A pale scar where the paint has gone, and ivy twisting up the post.
  g.moveTo(foot.x, foot.y - 0.4)
    .lineTo(foot.x, foot.y - 0.9)
    .stroke({ width: 0.03, color: 0x8a7a66, alpha: 0.6 });
}

/**
 * A street lamp that has come down (owner, 20/12/2026): it lies along the kerb, the pole kinked and bent in two places, the foot plate torn off its bolts with
 * concrete still on them, the head crushed and its cable trailing. Footprint long on x; origin = centre.
 */
export function drawFallenLamp(g: Graphics, w: number, d: number, seed: number): void {
  const r = seeded(seed);
  const x0 = -w / 2;
  const y = (r() - 0.5) * d * 0.4;
  // The foot, end-on to the camera side: a round plate, torn bolts and a lump of concrete.
  const f = iso(x0 + 0.1, y, 0.1);
  g.ellipse(f.x, f.y + 0.03, 0.24, 0.13).fill(0x3a3d4a);
  g.ellipse(f.x, f.y, 0.2, 0.1).fill(0x585c6e);
  for (const a of [0.8, 2.4, 4.0, 5.5])
    g.circle(f.x + Math.cos(a) * 0.14, f.y + Math.sin(a) * 0.07, 0.025).fill(0xb0b0b8);
  chip(g, identityMap, f.x - 0.18, f.y + 0.06, 0.1, r);
  // The pole: three straight lengths kinked at two bends.
  const a = iso(x0 + 0.2, y, 0.12);
  const b = iso(x0 + w * 0.42, y + 0.1, 0.1);
  const c = iso(x0 + w * 0.75, y - 0.12, 0.14);
  const e = iso(x0 + w - 0.25, y + 0.05, 0.1);
  pole(g, a, b, 0.11);
  pole(g, b, c, 0.1);
  pole(g, c, e, 0.08);
  for (const k of [b, c]) g.circle(k.x, k.y, 0.07).fill({ color: IRON_DARK, alpha: 0.9 });
  rustPole(g, a, c, r);
  // The head: a crushed housing with a shattered glass and a cable trailing.
  g.poly([e.x - 0.04, e.y - 0.1, e.x + 0.3, e.y - 0.05, e.x + 0.28, e.y + 0.12, e.x, e.y + 0.14]).fill(IRON_DARK);
  g.poly([e.x + 0.02, e.y - 0.06, e.x + 0.2, e.y - 0.03, e.x + 0.12, e.y + 0.06]).fill(0x20222c);
  for (let i = 0; i < 6; i++)
    g.poly([
      e.x + 0.2 + r() * 0.5,
      e.y + 0.1 + r() * 0.1,
      e.x + 0.26 + r() * 0.5,
      e.y + 0.08 + r() * 0.1,
      e.x + 0.23 + r() * 0.5,
      e.y + 0.14,
    ]).fill({
      color: 0xbfd6dd,
      alpha: 0.55,
    });
  g.moveTo(e.x + 0.1, e.y + 0.1)
    .bezierCurveTo(e.x + 0.4, e.y + 0.3, e.x + 0.7, e.y, e.x + 1.0, e.y + 0.2)
    .stroke({ width: 0.015, color: 0x111111 });
  // Weeds and a bit of ivy around the foot, and dust.
  tuft(g, iso(x0 + 0.5, y + 0.15, 0.05), 0.9, r);
  tuft(g, iso(x0 + w * 0.6, y + 0.18, 0.05), 0.7, r);
}

/**
 * A roadside signboard ruined (owner, 20/12/2026): two posts, one snapped and one bent over, the board hanging crooked from a single bolt, a corner broken off, a
 * crack across it, faded peeling paint and rust, moss on the lower edge. Faces the camera along x; origin = centre of the foot.
 */
export function drawRuinedSign(g: Graphics, w: number, h: number, seed: number): void {
  const r = seeded(seed);
  const l = iso(-w * 0.38, 0, 0);
  const rt = iso(w * 0.38, 0, 0);
  const lTop = iso(-w * 0.4, 0, h * 0.95);
  // The left post stands but leans; the right one is snapped low and its top lies bent across the ground.
  pole(g, l, { x: lTop.x - 0.1, y: lTop.y }, 0.07);
  const rBreak = iso(w * 0.38, 0, h * 0.35);
  pole(g, rt, rBreak, 0.07);
  g.poly([rBreak.x - 0.05, rBreak.y, rBreak.x - 0.02, rBreak.y - 0.1, rBreak.x + 0.05, rBreak.y - 0.02]).fill(0x9a8a6a);
  const fallen = iso(w * 0.48, 0.25, 0.05);
  pole(g, { x: fallen.x - 0.5, y: fallen.y - 0.05 }, fallen, 0.06);
  // The board: hung from the left post by one bolt, swung crooked.
  const cx = lTop.x + w * 0.38;
  const cy = lTop.y + h * 0.3;
  const tilt = 0.22 + r() * 0.1;
  const hw = w * 0.42;
  const hh = h * 0.24;
  const corner = (sx: number, sy: number): P => ({
    x: cx + sx * hw * Math.cos(tilt) - sy * hh * Math.sin(tilt),
    y: cy + sx * hw * Math.sin(tilt) + sy * hh * Math.cos(tilt),
  });
  const A = corner(-1, -1);
  const B = corner(1, -1);
  const C = corner(1, 1);
  const D = corner(-1, 1);
  // The lower-right corner is broken off in a jagged bite.
  const bite1 = { x: C.x - (C.x - B.x) * 0.3, y: C.y - (C.y - B.y) * 0.3 };
  const bite2 = { x: C.x - (C.x - D.x) * 0.28, y: C.y - (C.y - D.y) * 0.28 };
  const bite3 = { x: (bite1.x + bite2.x) / 2 + 0.05, y: (bite1.y + bite2.y) / 2 - 0.06 };
  const board = [A, B, bite1, bite3, { x: bite3.x - 0.06, y: bite3.y + 0.03 }, bite2, D];
  g.poly(board.flatMap((q) => [q.x + 0.04, q.y + 0.05])).fill({ color: 0x000000, alpha: 0.25 });
  g.poly(board.flatMap((q) => [q.x, q.y]))
    .fill(0x6b7c86)
    .stroke({ width: 0.03, color: 0x3c474e });
  // Faded face, peeling paint patches and lettering stubs.
  const face = [corner(-0.86, -0.7), corner(0.86, -0.7), corner(0.86, 0.15), corner(-0.86, 0.15)];
  g.poly(face.flatMap((q) => [q.x, q.y])).fill({ color: 0xc9c3a8, alpha: 0.85 });
  for (let i = 0; i < 4; i++) {
    const t0 = corner(-0.7 + i * 0.4, -0.45);
    const t1 = corner(-0.45 + i * 0.4, -0.45);
    g.moveTo(t0.x, t0.y).lineTo(t1.x, t1.y).stroke({ width: 0.05, color: 0x7a2f2a, alpha: 0.7 });
  }
  for (let i = 0; i < 5; i++) {
    const q = corner(-0.8 + r() * 1.6, -0.75 + r() * 1.5);
    g.ellipse(q.x, q.y, 0.05 + r() * 0.08, 0.03 + r() * 0.04).fill({ color: 0x6b7c86, alpha: 0.9 });
  }
  // A long crack and rust running down from the bolt.
  const k0 = corner(-0.1, -1);
  const k1 = corner(0.1, -0.2);
  const k2 = corner(-0.15, 0.3);
  const k3 = corner(0.2, 1);
  g.moveTo(k0.x, k0.y)
    .lineTo(k1.x, k1.y)
    .lineTo(k2.x, k2.y)
    .lineTo(k3.x, k3.y)
    .stroke({ width: 0.016, color: 0x1a1d20 });
  g.moveTo(A.x + 0.05, A.y + 0.04)
    .lineTo(A.x + 0.07, A.y + 0.4)
    .stroke({ width: 0.04, color: RUST, alpha: 0.5 });
  g.circle(A.x + 0.05, A.y + 0.04, 0.03).fill(0xb0a090);
  // Moss on the lower edge and ivy hanging from the post.
  for (let i = 0; i < 5; i++) {
    const q = corner(-0.9 + r() * 1.5, 0.9);
    g.ellipse(q.x, q.y, 0.07, 0.03).fill({ color: 0x4f7a3a, alpha: 0.85 });
  }
  tuft(g, rt, 0.8, r);
}

const TRAILER_PAINTS = [0xc8cdc9, 0x8fa5b4, 0x9db38f, 0xb9a98e];

/**
 * A wrecked box trailer (owner, 20/12/2026: a real truck trailer, not a generic container): corrugated, dented and rusting side panels with a faded stripe and
 * a peeling logo, a caved and torn roof with the hoops showing, two rear doors (one hanging off its hinges, one buckled) on the end facing the camera, a bumper
 * bar and dead tail lights, tandem axles of dual wheels (flat, half sunk or missing), mud flaps, landing legs and the bare kingpin plate at the front, overgrown.
 * The footprint's long axis runs along x (or y when rotated); the doors are on the +a end. Origin = centre of the footprint on the floor.
 */
export function drawWreckedTrailer(g: Graphics, w: number, d: number, paint: number, seed: number): void {
  withMaterial('metal', () => {
    const r = seeded(seed);
    const f = new Frame(g, w, d);
    const L = f.alongX ? w : d;
    const W = f.alongX ? d : w;
    const hb = W / 2 - 0.12;
    const a0 = -L / 2 + 0.05;
    const a1 = L / 2 - 0.05;
    const floorZ = 0.95;
    const topZ = 2.85;
    const body = shade(paint, 0.92);
    const edgeB = W / 2;
    const sideAt = f.side(hb);
    const sideWheels = f.side(edgeB);
    const endF = f.end(a1);

    const sc = f.pt(0, 0, 0);
    g.ellipse(sc.x, sc.y + 0.05, (L / 2) * 0.95, W * 0.4).fill({ color: 0x000000, alpha: 0.2 });

    // Chassis: two I-beams, cross members, landing legs at the front, the kingpin plate.
    f.box(a0, a1, -hb + 0.25, -hb + 0.45, 0.5, floorZ, 0x1c1a17, 0.4);
    f.box(a0, a1, hb - 0.45, hb - 0.25, 0.5, floorZ, 0x1c1a17, 0.4);
    for (let u = a0 + 0.6; u < a1; u += 1.5) f.box(u, u + 0.12, -hb + 0.3, hb - 0.3, 0.55, 0.72, 0x23201c, 0.4);
    for (const b of [-hb + 0.45, hb - 0.55]) f.box(a0 + 0.7, a0 + 0.9, b, b + 0.12, 0, 0.9, 0x6b5d4a, 0.5); // landing legs
    f.box(a0 + 0.6, a0 + 1.0, hb - 0.7, hb - 0.12, 0, 0.06, 0x2a2824, 0.4); // a sunk foot plate
    f.box(a0, a0 + 0.9, -hb + 0.5, hb - 0.5, 0.88, 0.97, 0x3a352e, 0.4); // the kingpin plate, bare

    // Two axles under the rear, each wheel tucked into a dark wheel arch under the box with a mudguard, so they read as part of the trailer (owner, 20/12/2026: no
    // loose-looking tyres). One tyre is soft and sagging; none are missing or doubled.
    const axles = [a1 - 1.3, a1 - 2.6];
    for (const [i, u] of axles.entries()) {
      faceQuad(g, sideWheels, u - 0.62, 0.38, u + 0.62, floorZ + 0.02).fill(0x0c0b0a);
      wheel(g, sideWheels, u, i === 1, false, r);
      faceQuad(g, sideWheels, u - 0.6, 0.86, u + 0.6, 0.97).fill(shade(body, 0.6));
    }

    // The box.
    f.box(a0, a1, -hb, hb, floorZ, topZ, body, 0.55);
    // Corrugation: vertical ribs, a light and a dark line each.
    for (let u = a0 + 0.2; u < a1 - 0.1; u += 0.32) {
      const p0 = sideAt(u, floorZ + 0.1);
      const p1 = sideAt(u, topZ - 0.1);
      g.moveTo(p0.x, p0.y)
        .lineTo(p1.x, p1.y)
        .stroke({ width: 0.016, color: shade(body, 0.62), alpha: 0.75 });
      g.moveTo(p0.x + 0.05, p0.y)
        .lineTo(p1.x + 0.05, p1.y)
        .stroke({ width: 0.01, color: shade(body, 1.25), alpha: 0.5 });
    }
    // Top and bottom rails, a faded stripe and a half-peeled logo panel.
    faceQuad(g, sideAt, a0, topZ - 0.14, a1, topZ).fill(shade(body, 0.7));
    faceQuad(g, sideAt, a0, floorZ, a1, floorZ + 0.14).fill(shade(body, 0.7));
    faceQuad(g, sideAt, a0, 1.75, a1, 1.95).fill({ color: 0x8a2f26, alpha: 0.6 });
    faceQuad(g, sideAt, a0 + 1.4, 2.05, a0 + 4.4, 2.6).fill({ color: 0xf0ece0, alpha: 0.55 });
    for (let i = 0; i < 7; i++) {
      const u = a0 + 1.6 + i * 0.4;
      faceQuad(g, sideAt, u, 2.2 + (i % 2) * 0.08, u + 0.22, 2.42).fill({ color: 0x7a2f26, alpha: 0.5 });
    }
    // The panel's torn corner: bare, rusted steel where the paint came away.
    f.poly(
      [
        sideAt(a0 + 3.4, 2.08),
        sideAt(a0 + 4.4, 2.08),
        sideAt(a0 + 4.4, 2.58),
        sideAt(a0 + 3.9, 2.5),
        sideAt(a0 + 3.6, 2.3),
      ],
      RUST,
      0.55,
    );
    // Big dents and rust streaks, a long scrape.
    for (let i = 0; i < 6; i++) {
      const u = a0 + 0.5 + r() * (L - 1.6);
      const v = floorZ + 0.3 + r() * 1.2;
      f.poly(
        [sideAt(u, v), sideAt(u + 0.5, v + 0.05), sideAt(u + 0.42, v + 0.4), sideAt(u + 0.04, v + 0.3)],
        0x000000,
        0.2,
      );
    }
    for (let i = 0; i < 14; i++) {
      const u = a0 + 0.3 + r() * (L - 0.6);
      const p0 = sideAt(u, topZ - 0.15);
      const p1 = sideAt(u + (r() - 0.5) * 0.05, topZ - 0.5 - r() * 1.0);
      g.moveTo(p0.x, p0.y)
        .lineTo(p1.x, p1.y)
        .stroke({ width: 0.02 + r() * 0.03, color: RUST, alpha: 0.45 });
    }

    // The roof: caved over the middle, a torn opening with hoops showing.
    const roofTop = f.pt;
    f.poly(
      [roofTop(a0, -hb, topZ), roofTop(a1, -hb, topZ), roofTop(a1, hb, topZ), roofTop(a0, hb, topZ)],
      shade(body, 1.08),
    );
    const m0 = a0 + L * 0.3;
    const m1 = a0 + L * 0.62;
    f.poly(
      [
        roofTop(m0, -hb + 0.2, topZ),
        roofTop(m1, -hb + 0.1, topZ),
        roofTop(m1 - 0.2, hb - 0.2, topZ - 0.3),
        roofTop(m0 + 0.1, hb - 0.15, topZ - 0.35),
      ],
      0x0b0a09,
      0.92,
    );
    for (let u = m0 + 0.35; u < m1 - 0.1; u += 0.5) {
      const p0 = roofTop(u, -hb + 0.15, topZ - 0.02);
      const p1 = roofTop(u - 0.05, hb - 0.2, topZ - 0.3);
      g.moveTo(p0.x, p0.y).lineTo(p1.x, p1.y).stroke({ width: 0.035, color: 0x6a4a34, alpha: 0.95 });
    }
    const flap = [
      roofTop(m1 - 0.05, -hb + 0.1, topZ),
      roofTop(m1 + 0.5, -hb + 0.3, topZ + 0.25),
      roofTop(m1 + 0.4, hb - 0.4, topZ + 0.1),
      roofTop(m1 - 0.1, hb - 0.2, topZ - 0.15),
    ];
    f.poly(flap, shade(body, 1.2), 0.95);
    for (let u = a0 + 0.4; u < a1; u += 0.9) {
      const p0 = roofTop(u, -hb, topZ);
      const p1 = roofTop(u, hb, topZ);
      g.moveTo(p0.x, p0.y)
        .lineTo(p1.x, p1.y)
        .stroke({ width: 0.012, color: shade(body, 0.7), alpha: 0.5 });
    }

    // The rear end with its doors, facing the camera.
    faceQuad(g, endF, -hb, floorZ, hb, topZ).fill(shade(body, 0.8));
    faceQuad(g, endF, -hb + 0.04, floorZ + 0.12, 0.02, topZ - 0.12).fill(shade(body, 0.95)); // the closed leaf, buckled
    faceQuad(g, endF, 0.04, floorZ + 0.12, hb - 0.04, topZ - 0.12).fill(0x0a0908); // the open side: dark inside
    // Crates inside and a bar of light through the roof tear.
    faceQuad(g, endF, 0.25, floorZ + 0.12, 0.9, floorZ + 0.75).fill({ color: 0x6a5a3e, alpha: 0.9 });
    faceQuad(g, endF, 0.55, floorZ + 0.75, 0.95, floorZ + 1.15).fill({ color: 0x594b33, alpha: 0.9 });
    for (const u of [-hb * 0.7, -hb * 0.35]) {
      const p0 = endF(u, floorZ + 0.15);
      const p1 = endF(u, topZ - 0.15);
      g.moveTo(p0.x, p0.y).lineTo(p1.x, p1.y).stroke({ width: 0.03, color: 0x8a8d90, alpha: 0.9 }); // locking bars
    }
    // The other door swung wide off its hinges: a slab out in front, dented, hanging at an angle.
    const hinge = hb;
    f.poly(
      [
        f.pt(a1, hinge, floorZ + 0.12),
        f.pt(a1 + 0.35, hinge + 0.3, floorZ + 0.05),
        f.pt(a1 + 0.35, hinge + 0.3, topZ - 0.3),
        f.pt(a1, hinge, topZ - 0.12),
      ],
      shade(body, 1.05),
    );
    f.poly(
      [
        f.pt(a1 + 0.05, hinge + 0.05, floorZ + 0.4),
        f.pt(a1 + 0.3, hinge + 0.27, floorZ + 0.35),
        f.pt(a1 + 0.3, hinge + 0.27, floorZ + 0.9),
        f.pt(a1 + 0.05, hinge + 0.05, floorZ + 0.95),
      ],
      0x000000,
      0.25,
    );
    // Bumper bar, tail lights, a plate.
    f.box(a1 - 0.05, a1 + 0.14, -hb, hb, 0.5, 0.72, 0x45433f, 0.5);
    faceQuad(g, endF, -hb + 0.05, 0.78, -hb + 0.3, 0.98).fill(0x6a1a14);
    faceQuad(g, endF, hb - 0.3, 0.78, hb - 0.05, 0.98).fill(0x2a0e0c);
    faceQuad(g, endF, -0.3, 0.78, 0.2, 0.95).fill(0xcfc9b0);
    // Mud flaps behind the wheels.
    for (const u of axles) faceQuad(g, sideWheels, u + 0.58, 0.1, u + 0.62, 0.7).fill(0x1c1b19);
    // Hanging cables and hoses between the cab-end legs.
    const c0 = sideAt(a0 + 0.2, floorZ);
    g.moveTo(c0.x, c0.y)
      .bezierCurveTo(c0.x - 0.2, c0.y + 0.5, c0.x - 0.1, c0.y + 0.7, c0.x - 0.3, c0.y + 0.85)
      .stroke({ width: 0.025, color: 0x151515 });

    // The ground: oil, moss and vines, grass round the wheels, debris.
    mossPatch(g, sideAt, a0 + L * 0.25, floorZ + 0.05, 0.9, r);
    mossPatch(g, sideAt, a0 + L * 0.7, floorZ + 0.05, 0.7, r);
    for (let i = 0; i < 4; i++) vineHang(g, sideAt, a0 + 0.6 + r() * (L - 1.2), topZ, 0.8 + r() * 1.1, r);
    for (let i = 0; i < 16; i++) tuft(g, f.pt(a0 + r() * L, edgeB - 0.05 + r() * 0.12, 0), 0.7 + r() * 0.6, r);
    for (let i = 0; i < 4; i++) {
      const c = f.pt(a0 + 0.6 + r() * (L - 1.2), -hb + r() * (W - 0.4), topZ);
      shrub(g, c.x, c.y - 0.1, 0.5, r);
    }
    for (let i = 0; i < 7; i++) {
      const q = f.pt(a1 + 0.2 + r() * 0.9, -hb + r() * W, 0);
      chip(g, (u, v) => ({ x: q.x + u * 0.5, y: q.y + v * 0.3 }), 0, 0, 0.06 + r() * 0.08, r);
    }
  });
}

export { TRAILER_PAINTS };
