import { Container, Graphics } from 'pixi.js';
import type { ArenaLayout } from '../data/arenas/arena-layout';
import {
  AVENUE,
  CROSS_STREET,
  RUINED_BLOCKS,
  RUINED_CITY_HEIGHT_M,
  RUINED_CITY_WIDTH_M,
} from '../data/arenas/ruined-city';
import { face, faceQuad, isoBlock, shade, withMaterial } from './iso-draw';
import { iso, isoBounds } from './projection';
import {
  chip,
  collapsePit,
  tuft as detailTuft,
  type Fracture,
  growFracture,
  identityMap,
  mossPatch,
  type Pit,
  paintFractures,
  seeded,
} from './ruined-detail';
import { rng } from './tokyo-facades';

/**
 * THE RUINED CITY'S LOOK (owner, 20/12/2026): a muted daytime street of an abandoned city, taken back by nature. A pale hazy sky over far towers, tall ruined
 * buildings along the back with broken windows, collapsed floors and vines, a cracked road with faded paint, and grass and weeds pushing through every crack
 * and kerb. Drawn once; nothing here moves and nothing is read by the simulation. Deterministic: the same arena always gets the same city.
 */
export interface RuinedCityView {
  /** Sky and the far city: view space, behind everything. */
  readonly backdrop: Container;
  /** Road paint, cracks, potholes and stains: floor metres, inside the floor layer. */
  readonly floor: Container;
  /** Grass tufts and weeds standing on the ground: view space, over the floor and under the actors. */
  readonly decor: Container;
  /** The tall ruined buildings behind the street: view space, behind the actors. */
  readonly buildings: Container;
}

const CONCRETE_TONES = [0xa7a297, 0x9b968b, 0xb2ada0, 0x8f8b82];
const BRICK_TONES = [0x9a6f5c, 0x8c6553, 0xa57a64];
const GLASS = 0x4a5c66;
const VINE = [0x3f6a35, 0x55823f, 0x2f5a2d];

type At = (u: number, v: number) => { x: number; y: number };

/** The pale sky and the far, hazy city beyond the streets. */
function buildBackdrop(w: number, h: number): Container {
  const root = new Container();
  root.label = 'ruined-backdrop';
  const r = rng(2012);
  const m = 70;
  const b = isoBounds(-m, -m, w + m, h + m, -2, 80);
  const sky = new Graphics();
  const stops = [0xaebcc4, 0xc3cdd1, 0xd9dcd3, 0xe8e4d0, 0xdcd7c3];
  const bands = 24;
  const bh = (b.maxY - b.minY) / bands;
  for (let i = 0; i < bands; i++) {
    const t = (i / (bands - 1)) * (stops.length - 1);
    const k = Math.min(stops.length - 2, Math.floor(t));
    const f = t - k;
    const a = stops[k]!;
    const c = stops[k + 1]!;
    const mix = (s: number) => Math.round(((a >> s) & 255) * (1 - f) + ((c >> s) & 255) * f);
    sky.rect(b.minX, b.minY + i * bh, b.maxX - b.minX, bh + 0.05).fill((mix(16) << 16) | (mix(8) << 8) | mix(0));
  }
  root.addChild(sky);
  // A pale sun low in the haze, and a few streaks of thin cloud.
  const sun = new Graphics();
  const at = iso(-10, -10, 26);
  for (const [rad, a] of [
    [26, 0.07],
    [16, 0.1],
    [8, 0.18],
  ] as const)
    sun.ellipse(at.x, at.y, rad * 1.6, rad).fill({ color: 0xfff3d2, alpha: a });
  for (let i = 0; i < 9; i++) {
    const c = iso(-30 + r() * (w + 60), -35 - r() * 25, 30 + r() * 30);
    sun.ellipse(c.x, c.y, 9 + r() * 14, 1 + r() * 1.4).fill({ color: 0xffffff, alpha: 0.16 });
  }
  root.addChild(sun);

  const g = new Graphics();
  // Rows of far towers, paler and bluer the further they stand, with the odd broken crown.
  for (const row of [-12, -22, -34]) {
    const haze = row === -12 ? 0.94 : row === -22 ? 1.04 : 1.12;
    for (const north of [true, false]) {
      let u = north ? -30 : row - 4;
      const end = (north ? w : h) + 30;
      while (u < end) {
        const span = 4 + r() * 6;
        const height = 16 + r() * 34;
        const tone = shade([0x8f9aa2, 0x9aa5ab, 0x86939b][Math.floor(r() * 3)]!, haze);
        const depth = 6 + r() * 2;
        const [x0, y0, x1, y1] = north ? [u, row, u + span, row + depth] : [row, u, row + depth, u + span];
        isoBlock(g, x0, y0, x1, y1, -2, height, { colour: tone, top: shade(tone, 1.15), edge: 0.15 });
        for (const [face_, a0, a1] of [
          [face.left(y1), x0, x1],
          [face.right(x1), y0, y1],
        ] as const)
          for (let z = 3; z < height - 2; z += 2.4) {
            if (r() < 0.35) continue;
            const s0 = a0 + 0.4 + r() * Math.max(0.1, a1 - a0 - 1.8);
            faceQuad(g, face_, s0, z, s0 + 0.6 + r() * 0.9, z + 0.9).fill({ color: 0x4b5961, alpha: 0.55 });
          }
        if (height > 30 && r() < 0.5) {
          // A broken crown: a jagged tooth of the roof gone.
          const p = iso((x0 + x1) / 2, (y0 + y1) / 2, height);
          g.poly([
            p.x - 0.8,
            p.y,
            p.x - 0.2,
            p.y - 0.9,
            p.x + 0.3,
            p.y - 0.3,
            p.x + 0.8,
            p.y - 1.1,
            p.x + 1.2,
            p.y,
          ]).fill(shade(tone, 0.9));
        }
        u += span + 0.6 + r() * 1.6;
      }
    }
  }
  // Low collapsed roofs and treetops beyond the south and east, so the street never ends against bare sky.
  for (const south of [true, false]) {
    let u = -10;
    const end = (south ? w : h) + 16;
    while (u < end) {
      const span = 3 + r() * 5;
      const height = 1.4 + r() * 3.4;
      const tone = shade([0x8a867c, 0x9a9488, 0x7d8a6e][Math.floor(r() * 3)]!, 0.95);
      const [x0, y0, x1, y1] = south ? [u, h + 7, u + span, h + 12] : [w + 7, u, w + 12, u + span];
      isoBlock(g, x0, y0, x1, y1, -2, height, { colour: tone, top: shade(tone, 1.1), edge: 0.15 });
      if (r() < 0.55) {
        const c = iso((x0 + x1) / 2, (y0 + y1) / 2, height + 1.2);
        for (let i = 0; i < 4; i++)
          g.ellipse(c.x + (r() - 0.5) * 2.4, c.y + (r() - 0.5) * 0.8, 1.2 + r() * 0.8, 0.9 + r() * 0.5).fill(
            r() < 0.5 ? 0x4e6c3e : 0x62803f,
          );
      }
      u += span + 0.8;
    }
  }
  root.addChild(g);
  // Haze over the far city.
  const haze = new Graphics();
  haze.rect(b.minX, b.minY, b.maxX - b.minX, b.maxY - b.minY).fill({ color: 0xe6e2d2, alpha: 0.12 });
  root.addChild(haze);
  return root;
}

/** One facade bay's windows: grids of glass, some broken, some gone, some boarded. */
function windows(
  g: Graphics,
  at: At,
  u0: number,
  u1: number,
  z0: number,
  z1: number,
  r: () => number,
  tone: number,
): void {
  const cols = Math.max(1, Math.floor((u1 - u0 - 0.5) / 1.5));
  const cw = (u1 - u0 - 0.5) / cols;
  for (let z = z0 + 1.1; z < z1 - 1.5; z += 3.1) {
    for (let c = 0; c < cols; c++) {
      const wu = u0 + 0.25 + c * cw + 0.2;
      const ww = cw - 0.4;
      const state = r();
      // Sill and lintel.
      faceQuad(g, at, wu - 0.06, z - 0.09, wu + ww + 0.06, z).fill(shade(tone, 1.2));
      if (state < 0.4) {
        // Intact, dirty glass with a bright reflection.
        faceQuad(g, at, wu, z, wu + ww, z + 1.6).fill(GLASS);
        faceQuad(g, at, wu + ww * 0.1, z + 0.9, wu + ww * 0.45, z + 1.5).fill({ color: 0xd8e6ee, alpha: 0.22 });
        faceQuad(g, at, wu + ww * 0.5, z, wu + ww * 0.54, z + 1.6).fill({ color: 0x1d2a31, alpha: 0.7 });
      } else if (state < 0.75) {
        // Broken: a dark opening with shards left in the frame.
        faceQuad(g, at, wu, z, wu + ww, z + 1.6).fill(0x1b2226);
        const a = at(wu, z + 1.6);
        const b = at(wu + ww * 0.4, z + 1.0);
        const c2 = at(wu + ww * 0.2, z + 1.6);
        g.poly([a.x, a.y, b.x, b.y, c2.x, c2.y]).fill({ color: GLASS, alpha: 0.85 });
        const d = at(wu + ww, z);
        const e = at(wu + ww * 0.62, z + 0.6);
        const f2 = at(wu + ww * 0.85, z + 0.05);
        g.poly([d.x, d.y, e.x, e.y, f2.x, f2.y]).fill({ color: GLASS, alpha: 0.8 });
      } else if (state < 0.9) {
        // Boarded up with planks.
        faceQuad(g, at, wu, z, wu + ww, z + 1.6).fill(0x1b2226);
        for (const pz of [0.15, 0.7, 1.2])
          faceQuad(g, at, wu - 0.05, z + pz, wu + ww + 0.05, z + pz + 0.3).fill(0x7a6244);
      } else {
        // The whole wall gone: a dark room with the floor slab sticking out.
        faceQuad(g, at, wu - 0.2, z - 0.2, wu + ww + 0.2, z + 1.9).fill(0x161b1e);
        faceQuad(g, at, wu - 0.3, z - 0.28, wu + ww + 0.3, z - 0.15).fill(shade(tone, 0.8));
      }
    }
  }
}

/** Vines hanging down a facade, and creeping up from its foot. */
function vines(g: Graphics, at: At, u0: number, u1: number, top: number, r: () => number, count: number): void {
  for (let i = 0; i < count; i++) {
    const u = u0 + 0.3 + r() * (u1 - u0 - 0.6);
    const fromTop = r() < 0.4;
    const len = 2.5 + r() * (fromTop ? 5 : 7);
    const z0 = fromTop ? top : 0;
    const dir = fromTop ? -1 : 1;
    const colour = VINE[Math.floor(r() * VINE.length)]!;
    let prev = at(u, z0);
    g.moveTo(prev.x, prev.y);
    const n = 9;
    for (let s = 1; s <= n; s++) {
      const p = at(u + Math.sin(s * 1.3 + i) * 0.22, z0 + (dir * (len * s)) / n);
      g.lineTo(p.x, p.y);
      prev = p;
    }
    g.stroke({ width: 0.05, color: shade(colour, 0.75), cap: 'round' });
    // Leaves along the vine.
    for (let s = 1; s <= n; s++) {
      const p = at(u + Math.sin(s * 1.3 + i) * 0.22 + (r() - 0.5) * 0.4, z0 + (dir * (len * s)) / n);
      g.ellipse(p.x, p.y, 0.1 + r() * 0.08, 0.07 + r() * 0.05).fill(colour);
      if (r() < 0.5) g.ellipse(p.x + 0.12, p.y + 0.06, 0.08, 0.05).fill(shade(colour, 1.2));
    }
  }
}

/** One ruined building: columns of different heights (the collapsed ones low), windows, vines, exposed slabs and rebar. */
function building(
  g: Graphics,
  b: { x0: number; y0: number; x1: number; y1: number; heightM: number },
  seed: number,
): void {
  const r = rng(seed);
  const alongX = b.x1 - b.x0 >= b.y1 - b.y0;
  const len = alongX ? b.x1 - b.x0 : b.y1 - b.y0;
  let u = 0;
  while (u < len - 0.3) {
    const span = Math.min(len - u, 4 + r() * 3.5);
    const collapsed = r() < 0.28;
    const height = collapsed ? b.heightM * (0.35 + r() * 0.25) : b.heightM * (0.8 + r() * 0.2);
    const brick = r() < 0.4;
    const tone = (brick ? BRICK_TONES : CONCRETE_TONES)[
      Math.floor(r() * (brick ? BRICK_TONES.length : CONCRETE_TONES.length))
    ]!;
    const [x0, y0, x1, y1] = alongX ? [b.x0 + u, b.y0, b.x0 + u + span, b.y1] : [b.x0, b.y0 + u, b.x1, b.y0 + u + span];
    withMaterial(brick ? 'stone' : 'stone', () =>
      isoBlock(g, x0, y0, x1, y1, 0, height, { colour: tone, top: shade(tone, 1.12), edge: 0.5 }),
    );
    // The faces the camera sees: south (+y) on the left of the screen, east (+x) on the right.
    const south = face.left(y1);
    const east = face.right(x1);
    windows(g, south, x0, x1, 0, height, r, tone);
    if (alongX || b.x1 - b.x0 > 1) windows(g, east, y0, y1, 0, height, r, tone);
    // Weathering: dark streaks under every sill, a grimy foot.
    faceQuad(g, south, x0, 0, x1, 0.9).fill({ color: 0x2a261c, alpha: 0.28 });
    for (let i = 0; i < 6; i++) {
      const su = x0 + r() * (x1 - x0);
      faceQuad(g, south, su, height * (0.2 + r() * 0.4), su + 0.12 + r() * 0.2, height * (0.8 + r() * 0.2)).fill({
        color: 0x2a261c,
        alpha: 0.14,
      });
    }
    vines(g, south, x0, x1, height, r, 1 + Math.floor(r() * 3));
    vines(g, east, y0, y1, height, r, Math.floor(r() * 2));
    if (collapsed) {
      // Broken top: rebar sticking up and a heap of fallen rubble against the foot.
      for (let i = 0; i < 5; i++) {
        const p = iso(x0 + 0.5 + r() * (x1 - x0 - 1), y0 + (y1 - y0) * (0.2 + r() * 0.6), height);
        g.moveTo(p.x, p.y)
          .lineTo(p.x + (r() - 0.5) * 0.5, p.y - 0.6 - r() * 0.9)
          .stroke({ width: 0.03, color: 0x6b3a22 });
      }
    }
    u += span;
  }
}

/** The tall ruined buildings behind the street. */
function buildBuildings(): Container {
  const root = new Container();
  root.label = 'ruined-buildings';
  const g = new Graphics();
  for (const [i, b] of RUINED_BLOCKS.entries()) building(g, b, 300 + i * 17);
  root.addChild(g);
  return root;
}

/** Where the ground is broken: the fracture network and the collapsed pits, planned once and shared by the floor and the grass that grows in it. */
export interface GroundPlan {
  readonly fractures: readonly Fracture[];
  readonly pits: readonly Pit[];
}

export function planGround(arena: ArenaLayout, w: number, h: number): GroundPlan {
  const r = seeded(4471);
  const solid = arena.props
    .filter((p) => p.kind === 'platform')
    .map((p) => ({ x: p.x, y: p.y, w: p.w ?? 1, d: p.d ?? 1 }));
  const covered = (x: number, y: number, pad = 0): boolean =>
    solid.some((q) => Math.abs(x - q.x) < q.w / 2 + pad && Math.abs(y - q.y) < q.d / 2 + pad);
  const start = arena.playerStart;
  const pits: Pit[] = [];
  for (let tries = 0; tries < 400 && pits.length < 26; tries++) {
    const x = 3 + r() * (w - 6);
    const y = 3 + r() * (h - 6);
    const rx = 1.2 + r() ** 1.3 * 2.6;
    if (covered(x, y, rx + 0.6) || Math.hypot(x - start.x, y - start.y) < 3) continue;
    if (pits.some((q) => Math.hypot(q.x - x, q.y - y) < (q.rx + rx) * 1.6 + 1)) continue;
    pits.push({ x, y, rx, ry: rx * (0.65 + r() * 0.25), seed: 900 + pits.length * 31 });
  }
  const fractures: Fracture[] = [];
  const bounds = { x0: 0.3, y0: 0.3, x1: w - 0.3, y1: h - 0.3 };
  // Long structural fractures that run across whole streets.
  for (let i = 0; i < 8; i++) {
    growFracture(
      r,
      fractures,
      bounds,
      r() * w,
      r() * h,
      r() * 6.28,
      10 + Math.floor(r() * 14),
      0.7 + r() * 0.6,
      0.09 + r() * 0.06,
    );
  }
  // Mid-size networks, and a scatter of small crazing.
  for (let i = 0; i < 40; i++)
    growFracture(
      r,
      fractures,
      bounds,
      r() * w,
      r() * h,
      r() * 6.28,
      6 + Math.floor(r() * 9),
      0.4 + r() * 0.4,
      0.07 + r() * 0.05,
    );
  for (let i = 0; i < 110; i++)
    growFracture(
      r,
      fractures,
      bounds,
      r() * w,
      r() * h,
      r() * 6.28,
      3 + Math.floor(r() * 5),
      0.3 + r() * 0.25,
      0.035 + r() * 0.03,
    );
  // Every collapse is ringed by radiating cracks.
  for (const q of pits) {
    const n = 4 + Math.floor(q.rx * 2.5);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + r() * 0.5;
      growFracture(
        r,
        fractures,
        bounds,
        q.x + Math.cos(a) * q.rx,
        q.y + Math.sin(a) * q.ry,
        a,
        4 + Math.floor(r() * 7),
        0.4 + r() * 0.4,
        0.04 + r() * 0.04,
      );
    }
  }
  return { fractures: fractures.filter((f) => !covered((f.ax + f.bx) / 2, (f.ay + f.by) / 2)), pits };
}

/** Road paint, cracks, potholes and stains, in floor metres. */
function buildFloor(w: number, h: number, plan: GroundPlan): Container {
  const root = new Container();
  root.label = 'ruined-floor';
  const r = rng(1220);
  // Stains and dirt first, so the paint and cracks lie over them.
  const dirt = new Graphics();
  for (let i = 0; i < 90; i++) {
    const x = r() * w;
    const y = r() * h;
    dirt
      .ellipse(x, y, 0.8 + r() * 2.8, 0.5 + r() * 1.6)
      .fill({ color: r() < 0.5 ? 0x3d3b36 : 0xa6a08f, alpha: 0.07 + r() * 0.06 });
  }
  root.addChild(dirt);

  const paint = new Graphics();
  const faded = (c: number, a: number) => ({ color: c, alpha: a });
  // The avenue: a faded double yellow line down the middle, dashed white lane lines either side, stop lines at the crossing.
  const mid = (AVENUE.y0 + AVENUE.y1) / 2;
  for (const dy of [-0.18, 0.18]) paint.moveTo(0, mid + dy).lineTo(w, mid + dy);
  paint.stroke({ width: 0.12, ...faded(0xd2b24a, 0.6) });
  for (const y of [AVENUE.y0 + 4, AVENUE.y1 - 4])
    for (let x = 0; x < w; x += 4) {
      if (r() < 0.25) continue; // worn away
      paint.moveTo(x, y).lineTo(x + 2.2, y);
    }
  paint.stroke({ width: 0.14, ...faded(0xe8e4d8, 0.5) });
  // The cross street: a dashed centre line.
  for (const cx of [(CROSS_STREET.x0 + CROSS_STREET.x1) / 2])
    for (let y = 0; y < h; y += 4) {
      if ((y > AVENUE.y0 - 2 && y < AVENUE.y1 + 2) || r() < 0.25) continue;
      paint.moveTo(cx, y).lineTo(cx, y + 2.2);
    }
  paint.stroke({ width: 0.14, ...faded(0xe8e4d8, 0.5) });
  // Zebra crossings on the cross street's mouths and stop lines.
  for (const [x0, x1] of [[CROSS_STREET.x0, CROSS_STREET.x1]] as const)
    for (const y0 of [AVENUE.y0 - 2.4, AVENUE.y1 + 0.6])
      for (let x = x0 + 0.5; x < x1 - 0.3; x += 0.9) {
        if (r() < 0.18) continue;
        paint.rect(x, y0, 0.45, 1.8);
      }
  paint.fill({ color: 0xe8e4d8, alpha: 0.42 });
  root.addChild(paint);

  // Paving seams and uneven sections: slabs that have settled or heaved, with a lit lip and a shadow.
  const seams = new Graphics();
  const roadAt = (x: number, y: number): boolean =>
    (y > AVENUE.y0 && y < AVENUE.y1) || (x > CROSS_STREET.x0 && x < CROSS_STREET.x1);
  for (let x = 1.6; x < w; x += 3.2)
    for (let y = 0; y < h; y += 1.4) {
      if (roadAt(x, y + 0.7) || r() < 0.3) continue;
      seams.moveTo(x, y).lineTo(x + (r() - 0.5) * 0.12, y + 1.4);
    }
  for (let y = 1.6; y < h; y += 3.2)
    for (let x = 0; x < w; x += 1.4) {
      if (roadAt(x + 0.7, y) || r() < 0.3) continue;
      seams.moveTo(x, y).lineTo(x + 1.4, y + (r() - 0.5) * 0.12);
    }
  seams.stroke({ width: 0.04, color: 0x24231f, alpha: 0.42 });
  for (let i = 0; i < 120; i++) {
    const cx = r() * w;
    const cy = r() * h;
    const sw = 0.8 + r() * 1.8;
    const sd = 0.8 + r() * 1.5;
    seams
      .poly([cx - sw / 2, cy + sd / 2, cx + sw / 2, cy + sd / 2, cx + sw / 2, cy - sd / 2], false)
      .stroke({ width: 0.05, color: 0x14130f, alpha: 0.25, join: 'round' });
    seams
      .poly([cx - sw / 2, cy + sd / 2, cx - sw / 2, cy - sd / 2, cx + sw / 2, cy - sd / 2], false)
      .stroke({ width: 0.03, color: 0xf0ebdc, alpha: 0.22, join: 'round' });
  }
  root.addChild(seams);

  // Fractures: dark recessed grooves with chipped, lighter lips.
  const cracks = new Graphics();
  paintFractures(cracks, identityMap, plan.fractures);
  root.addChild(cracks);

  // Damp and moss gather along the larger fractures.
  const damp = new Graphics();
  const rm = seeded(77);
  for (const f of plan.fractures)
    if (f.w > 0.05 && rm() < 0.3)
      mossPatch(damp, identityMap, (f.ax + f.bx) / 2, (f.ay + f.by) / 2, 0.5 + rm() * 0.9, rm);
  root.addChild(damp);

  // Collapsed sections: the surface has fallen in, showing the layers beneath.
  const pitG = new Graphics();
  for (const q of plan.pits) collapsePit(pitG, identityMap, q);
  root.addChild(pitG);

  // Rubble and chips scattered over the ground, clustered round the collapses.
  const debris = new Graphics();
  const rd = seeded(5);
  for (let i = 0; i < 900; i++) chip(debris, identityMap, rd() * w, rd() * h, 0.03 + rd() * 0.08, rd);
  for (const q of plan.pits)
    for (let i = 0; i < 14 + q.rx * 10; i++) {
      const a = rd() * 6.28;
      const d = q.rx * (1.1 + rd() * 0.9);
      chip(debris, identityMap, q.x + Math.cos(a) * d, q.y + Math.sin(a) * d * 0.8, 0.04 + rd() * 0.1, rd);
    }
  root.addChild(debris);

  // Potholes and sunken patches of dark asphalt, and a few manhole covers.
  const holes = new Graphics();
  for (let i = 0; i < 16; i++) {
    const x = 3 + r() * (w - 6);
    const y = AVENUE.y0 + 1 + r() * (AVENUE.y1 - AVENUE.y0 - 2);
    const rx = 0.35 + r() * 0.5;
    holes.ellipse(x, y, rx, rx * 0.7).fill({ color: 0x2b2c2d, alpha: 0.7 });
    holes.ellipse(x - 0.04, y - 0.03, rx * 0.8, rx * 0.55).fill({ color: 0x1c1d1e, alpha: 0.6 });
    holes.ellipse(x, y, rx + 0.08, rx * 0.7 + 0.06).stroke({ width: 0.04, color: 0x8a8a86, alpha: 0.4 });
  }
  for (const [x, y] of [
    [36, 34],
    [76, 38],
    [56, 16],
    [20, 40],
  ] as const) {
    holes.circle(x, y, 0.42).fill(0x4f504d).stroke({ width: 0.05, color: 0x2a2a28 });
    holes.circle(x, y, 0.28).stroke({ width: 0.03, color: 0x2a2a28, alpha: 0.7 });
  }
  root.addChild(holes);
  return root;
}

/** Tufts of grass and weeds standing along the kerbs and cracks, the odd flower, and leaf litter. */
function buildDecor(w: number, h: number, plan: GroundPlan): Container {
  const root = new Container();
  root.label = 'ruined-decor';
  const r = rng(808);
  const g = new Graphics();
  const greens = [0x4a7a3a, 0x5f8f45, 0x6f9a4c, 0x7c8f3e, 0x8a9a52];
  const tuft = (x: number, y: number, size: number): void => {
    const p = iso(x, y, 0);
    const blades = 4 + Math.floor(r() * 4);
    for (let i = 0; i < blades; i++) {
      const lean = (r() - 0.5) * 0.35 * size;
      const hgt = (0.14 + r() * 0.2) * size;
      g.moveTo(p.x + (i - blades / 2) * 0.03 * size, p.y)
        .quadraticCurveTo(p.x + lean * 0.4, p.y - hgt * 0.6, p.x + lean, p.y - hgt)
        .stroke({ width: 0.022 * size, color: greens[Math.floor(r() * greens.length)]!, cap: 'round' });
    }
    if (r() < 0.06) g.circle(p.x + 0.04, p.y - 0.18 * size, 0.035).fill(r() < 0.5 ? 0xf2e6a0 : 0xe8b0c0);
  };
  // Along every kerb between the roads and their pavements.
  const kerbs: readonly (readonly [number, number, number, number])[] = [
    [0, AVENUE.y0, w, AVENUE.y0],
    [0, AVENUE.y1, w, AVENUE.y1],
    [CROSS_STREET.x0, 0, CROSS_STREET.x0, AVENUE.y0],
    [CROSS_STREET.x1, 0, CROSS_STREET.x1, AVENUE.y0],
    [CROSS_STREET.x0, AVENUE.y1, CROSS_STREET.x0, h],
    [CROSS_STREET.x1, AVENUE.y1, CROSS_STREET.x1, h],
  ];
  for (const [x0, y0, x1, y1] of kerbs) {
    const len = Math.hypot(x1 - x0, y1 - y0);
    for (let s = 0; s < len; s += 0.55 + r() * 0.7) {
      const t = s / len;
      const k = (r() - 0.5) * 0.7;
      tuft(x0 + (x1 - x0) * t + (y1 === y0 ? 0 : k), y0 + (y1 - y0) * t + (y1 === y0 ? k : 0), 0.7 + r() * 0.7);
    }
  }
  // Random weeds pushing up through the cracked road and the plaza, thicker near the buildings.
  for (let i = 0; i < 420; i++) {
    const x = r() * w;
    const y = r() * h;
    const onAvenue = y > AVENUE.y0 + 1.5 && y < AVENUE.y1 - 1.5;
    if (onAvenue && r() < 0.8) continue; // keep the fighting ground mostly clear
    tuft(x, y, 0.5 + r() * 0.8);
  }
  // Grass and weeds growing straight out of the fractures, and thick round every collapse.
  const rg = seeded(31);
  for (const f of plan.fractures) {
    if (f.w < 0.035 || rg() > 0.22) continue;
    detailTuft(g, iso((f.ax + f.bx) / 2, (f.ay + f.by) / 2, 0), 0.6 + rg() * 0.9, rg);
  }
  for (const q of plan.pits)
    for (let i = 0; i < 6 + q.rx * 7; i++) {
      const a = rg() * 6.28;
      const d = q.rx * (0.95 + rg() * 0.35);
      detailTuft(g, iso(q.x + Math.cos(a) * d, q.y + Math.sin(a) * d * 0.8, 0), 0.9 + rg() * 1.1, rg);
    }
  // Leaf litter and dead grass: small flat flecks on the ground.
  const litter = new Graphics();
  for (let i = 0; i < 260; i++) {
    const p = iso(r() * w, r() * h, 0);
    litter
      .ellipse(p.x, p.y, 0.05 + r() * 0.05, 0.025)
      .fill({ color: [0x8a6a38, 0x6f7a3a, 0xa08a52][Math.floor(r() * 3)]!, alpha: 0.5 });
  }
  root.addChild(litter, g);
  return root;
}

export function buildRuinedCity(arena: ArenaLayout): RuinedCityView {
  const w = arena.widthM || RUINED_CITY_WIDTH_M;
  const h = arena.heightM || RUINED_CITY_HEIGHT_M;
  const plan = planGround(arena, w, h);
  return {
    backdrop: buildBackdrop(w, h),
    floor: buildFloor(w, h, plan),
    decor: buildDecor(w, h, plan),
    buildings: buildBuildings(),
  };
}
