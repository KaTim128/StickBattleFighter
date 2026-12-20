import type { Graphics } from 'pixi.js';
import { isoBlock, shade } from './iso-draw';
import { iso } from './projection';
import {
  chip,
  collapsePit,
  type Fracture,
  growFracture,
  type Mapper,
  mossPatch,
  paintFractures,
  seeded,
  tuft,
  vineHang,
} from './ruined-detail';

/**
 * A surviving piece of a destroyed building (owner, 20/12/2026): a broken floor slab, a collapsed stair or a raised road section, in place of a clean block.
 * The footprint (what you can stand on) is exactly the platform's rectangle; the damage is drawn inside it: the cut face shows its layers (wearing course,
 * aggregate, a dark gap where the base has crumbled), missing chunks and exposed, rusted reinforcement; the top is fractured, chipped at the edges and
 * collapsed in places, with moss, grass in the cracks and vines creeping over the edge.
 */
export function drawBrokenSlab(
  g: Graphics,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  h: number,
  tint: number,
  seed: number,
): void {
  const r = seeded(seed);
  const w = x1 - x0;
  const d = y1 - y0;
  isoBlock(g, x0, y0, x1, y1, 0, h, { colour: tint });
  const top: Mapper = (u, v) => iso(u, v, h);
  const left: Mapper = (u, v) => iso(u, y1, v); // along x, up
  const right: Mapper = (u, v) => iso(x1, u, v); // along y, up
  const area = w * d;

  // ---- The cut faces: layers, voids, grit.
  for (const [face, a0, a1, tone] of [
    [left, x0, x1, 1],
    [right, y0, y1, 0.9],
  ] as const) {
    const len = a1 - a0;
    if (h >= 0.3) {
      // Wearing course on top, a paler band; the aggregate below it; a darker, crumbled foot.
      const course = Math.min(0.14, h * 0.22);
      band(g, face, a0, a1, h - course, h, shade(tint, 1.32 * tone), 0.55);
      band(g, face, a0, a1, 0, Math.min(0.2, h * 0.3), 0x14120f, 0.35);
      for (const k of [0.4, 0.62]) {
        const v = h * k;
        const p0 = face(a0, v);
        g.moveTo(p0.x, p0.y);
        for (let u = a0; u < a1; u += 0.18) {
          const q = face(Math.min(a1, u + 0.18), v + (r() - 0.5) * 0.04);
          g.lineTo(q.x, q.y);
        }
        g.stroke({ width: 0.012, color: 0x2a2822, alpha: 0.5 });
      }
    }
    // Aggregate: stones embedded in the cut face.
    const stones = Math.round(len * h * 26) + 6;
    for (let i = 0; i < stones; i++) {
      const q = face(a0 + r() * len, 0.03 + r() * (h - 0.05));
      g.circle(q.x, q.y, 0.007 + r() * 0.016).fill({ color: r() < 0.5 ? 0xd8d2c0 : 0x4b4740, alpha: 0.5 });
    }
    // Missing chunks: ragged dark voids with a pale broken rim, deeper than the face.
    const voids = Math.max(1, Math.round(len * h * 1.1));
    for (let i = 0; i < voids; i++) {
      const cu = a0 + 0.25 + r() * Math.max(0.1, len - 0.5);
      const cv = h * (0.2 + r() * 0.55);
      const rw = 0.12 + r() * 0.26;
      const rh = Math.min(h * 0.28, 0.1 + r() * 0.2);
      const outline: number[] = [];
      const inner: number[] = [];
      const n = 7;
      for (let k = 0; k < n; k++) {
        const ang = (k / n) * Math.PI * 2;
        const j = 0.7 + r() * 0.6;
        const p = face(cu + Math.cos(ang) * rw * j, cv + Math.sin(ang) * rh * j);
        outline.push(p.x, p.y);
        const q = face(cu + Math.cos(ang) * rw * j * 0.7 + 0.015, cv + Math.sin(ang) * rh * j * 0.7 - 0.01);
        inner.push(q.x, q.y);
      }
      g.poly(outline).fill({ color: 0xd9d4c4, alpha: 0.5 });
      g.poly(outline).fill({ color: 0x3a372f, alpha: 0.9 });
      g.poly(inner).fill({ color: 0x15130f, alpha: 0.85 });
      g.poly(outline).stroke({ width: 0.014, color: 0xe8e3d3, alpha: 0.4, join: 'round' });
    }
    // Exposed reinforcement: rusted bars poking out of the top edge, bent.
    const bars = Math.max(1, Math.round(len * 0.9));
    for (let i = 0; i < bars; i++) {
      const u = a0 + 0.1 + r() * (len - 0.2);
      const p0 = face(u, h);
      const p1 = face(u + (r() - 0.5) * 0.1, h + 0.14 + r() * 0.2);
      const p2 = face(u + (r() - 0.5) * 0.25, h + 0.22 + r() * 0.2);
      g.moveTo(p0.x, p0.y)
        .quadraticCurveTo(p1.x, p1.y, p2.x, p2.y)
        .stroke({ width: 0.022, color: 0x7a4527, cap: 'round' });
      g.moveTo(p0.x, p0.y).lineTo(p1.x, p1.y).stroke({ width: 0.007, color: 0xd09a62, alpha: 0.7 });
    }
    // Vines creeping over the broken edge, and damp staining under them.
    const vines = Math.max(1, Math.round(len * 0.7));
    for (let i = 0; i < vines; i++) {
      const u = a0 + 0.1 + r() * (len - 0.2);
      vineHang(g, face, u, h + 0.01, Math.min(h * 0.9, 0.3 + r() * 0.8), r);
    }
  }
  // The near vertical corner is where a slab breaks first: a dark notch up its edge.
  const nc = (v: number) => iso(x1, y1, v);
  g.moveTo(nc(0).x, nc(0).y);
  for (let v = 0; v < h; v += 0.12) {
    const q = iso(x1 + (r() - 0.5) * 0.05, y1 + (r() - 0.5) * 0.05, v + 0.12);
    g.lineTo(q.x, q.y);
  }
  g.stroke({ width: 0.03, color: 0x1b1a16, alpha: 0.45 });

  // ---- The top: fractured, chipped, collapsed, overgrown.
  const bounds = { x0: x0 + 0.05, y0: y0 + 0.05, x1: x1 - 0.05, y1: y1 - 0.05 };
  const fr: Fracture[] = [];
  const nets = Math.max(2, Math.round(area / 13));
  for (let i = 0; i < nets; i++) {
    growFracture(
      r,
      fr,
      bounds,
      x0 + r() * w,
      y0 + r() * d,
      r() * 6.28,
      6 + Math.floor(r() * 9),
      0.3 + r() * 0.3,
      0.05 + r() * 0.04,
    );
  }
  // Hairline fractures everywhere.
  for (let i = 0; i < nets * 3; i++)
    growFracture(r, fr, bounds, x0 + r() * w, y0 + r() * d, r() * 6.28, 3 + Math.floor(r() * 4), 0.22, 0.022);
  // Lifted, uneven sections: a slab edge that has heaved and cast a shadow.
  for (let i = 0; i < Math.round(area / 6); i++) {
    const cu = x0 + 0.3 + r() * Math.max(0.1, w - 0.6);
    const cv = y0 + 0.3 + r() * Math.max(0.1, d - 0.6);
    const sw = 0.4 + r() * 0.8;
    const sd = 0.3 + r() * 0.6;
    const a = top(cu - sw / 2, cv + sd / 2);
    const b = top(cu + sw / 2, cv + sd / 2);
    const c = top(cu + sw / 2, cv - sd / 2);
    g.moveTo(a.x, a.y)
      .lineTo(b.x, b.y)
      .lineTo(c.x, c.y)
      .stroke({ width: 0.03, color: 0x15140f, alpha: 0.35, join: 'round' });
    const e = top(cu - sw / 2, cv - sd / 2);
    g.moveTo(a.x, a.y)
      .lineTo(e.x, e.y)
      .lineTo(c.x, c.y)
      .stroke({ width: 0.016, color: 0xefeadb, alpha: 0.3, join: 'round' });
  }
  paintFractures(g, top, fr);

  // Chipped edges and broken corners: dark bites with a pale broken rim, in from the edge.
  const bite = (u: number, v: number, s: number): void => {
    const n = 5;
    const pts: number[] = [];
    for (let k = 0; k < n; k++) {
      const ang = (k / n) * Math.PI * 2 + r();
      const j = 0.6 + r() * 0.7;
      const p = top(u + Math.cos(ang) * s * j, v + Math.sin(ang) * s * j * 0.8);
      pts.push(p.x, p.y);
    }
    g.poly(pts).fill({ color: 0xd9d4c4, alpha: 0.5 });
    g.poly(pts.map((c) => c)).fill({ color: 0x2c2a24, alpha: 0.8 });
    g.poly(pts).stroke({ width: 0.012, color: 0xefeadb, alpha: 0.4, join: 'round' });
  };
  for (const [cu, cv] of [
    [x0 + 0.05, y0 + 0.05],
    [x1 - 0.05, y0 + 0.05],
    [x0 + 0.05, y1 - 0.05],
    [x1 - 0.05, y1 - 0.05],
  ] as const)
    if (r() < 0.85) bite(cu, cv, 0.14 + r() * 0.16);
  for (let i = 0; i < Math.round((w + d) * 1.6); i++) {
    const side = Math.floor(r() * 4);
    const t = r();
    const u = side < 2 ? x0 + t * w : side === 2 ? x0 + 0.04 : x1 - 0.04;
    const v = side === 0 ? y0 + 0.04 : side === 1 ? y1 - 0.04 : y0 + t * d;
    bite(u, v, 0.05 + r() * 0.1);
  }

  // Collapsed sections: a hollow filled with rubble, on slabs large enough to have one.
  const pits = area > 14 ? 1 + Math.floor(area / 90) : 0;
  for (let i = 0; i < pits; i++) {
    const rx = 0.45 + r() * 0.5;
    collapsePit(
      g,
      top,
      {
        x: x0 + 1.2 + r() * Math.max(0.1, w - 2.4),
        y: y0 + 1 + r() * Math.max(0.1, d - 2),
        rx,
        ry: rx * 0.8,
        seed: seed * 7 + i,
      },
      0.4,
    );
  }

  // Rubble and loose chips on the surface, damp moss, and grass growing out of the cracks.
  for (let i = 0; i < Math.round(area * 1.6) + 3; i++) chip(g, top, x0 + r() * w, y0 + r() * d, 0.03 + r() * 0.07, r);
  for (let i = 0; i < Math.round(area / 3) + 1; i++) mossPatch(g, top, x0 + r() * w, y0 + r() * d, 0.3 + r() * 0.5, r);
  for (const f of fr) {
    if (f.w < 0.04 || r() > 0.3) continue;
    const p = top((f.ax + f.bx) / 2, (f.ay + f.by) / 2);
    tuft(g, p, 0.8 + r() * 0.7, r);
  }
  for (let i = 0; i < Math.round(area / 2.5); i++)
    tuft(g, top(x0 + r() * w, y0 + 0.1 + r() * (d - 0.2)), 0.7 + r() * 0.6, r);
}

/** A band across a face between two heights, in one colour. */
function band(
  g: Graphics,
  face: Mapper,
  a0: number,
  a1: number,
  v0: number,
  v1: number,
  colour: number,
  alpha: number,
): void {
  const q = [face(a0, v0), face(a1, v0), face(a1, v1), face(a0, v1)];
  g.poly(q.flatMap((p) => [p.x, p.y])).fill({ color: colour, alpha });
}
