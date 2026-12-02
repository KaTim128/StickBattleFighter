import { Container, Graphics } from 'pixi.js';
import type { ArenaLayout } from '../data/arenas/arena-layout';
import { shade } from './iso-draw';
import { FLOOR_MATRIX, iso, isoBounds } from './projection';

/**
 * The ground beyond the playable area (owner, 02/12/2026): the Office and the Colosseum used to float as platforms in an empty dark void.
 * This is one static, cosmetic floor layer drawn once behind everything, in world metres through the floor projection, so it follows the
 * camera and its zoom exactly and can never show a gap: it reaches `MARGIN_M` past the arena on every side (the camera never frames more
 * than a few tens of metres). No bodies, no colliders, no per-frame work: it cannot touch movement, collision or the camera. Deterministic:
 * the same arena always gets the same ground.
 *
 * - `sky` (the Office): the floor stands high up in a tower, so the view all round it is daytime sky, soft clouds and hazy towers far below
 *   (screen-space, drawn once, never a floor).
 * - `sand`: continuous sandy ground round the Colosseum with drifts, ripples, stones and trails of footprints, darkening and settling into
 *   the wall base so the sand and the arena blend.
 */
export const GROUND_MARGIN_M = 48;

export type GroundKind = 'sky' | 'sand';

function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

/** How far down the tower is drawn (metres): well past the bottom of any view, fading into the haze. */
export const TOWER_DEPTH_M = 70;
const FLOOR_HEIGHT_M = 3.6;

/**
 * The tower under the Office (owner, 02/12/2026): the floor is the top storey of a skyscraper. The two faces the camera sees (south and east)
 * are drawn going down from the platform's edge: a slab at every storey, glass strips with mullions between, concrete columns, a few
 * lit offices, and a haze that thickens with depth. Flush with the outer wall, so the platform reads as joined to it, not floating. Purely
 * cosmetic: drawn in screen space behind everything, no bodies and no colliders.
 */
function officeTower(root: Container, arena: ArenaLayout): void {
  const t = arena.wallThicknessM;
  const xo = arena.widthM + t;
  const yo = arena.heightM + t;
  const r = rng(2203);
  const g = new Graphics();
  type P = { x: number; y: number };
  const quad = (a: P, b: P, c: P, d: P, colour: number, alpha = 1): void => {
    g.poly([a.x, a.y, b.x, b.y, c.x, c.y, d.x, d.y]).fill({ color: colour, alpha });
  };
  /** One face: `at(u, z)` gives the screen point at distance u along the face and height z. */
  const face = (len: number, at: (u: number, z: number) => P, k: number, colBase: number): void => {
    const top = -0.35; // just under the platform's edge
    const bottom = -TOWER_DEPTH_M;
    quad(at(0, top), at(len, top), at(len, bottom), at(0, bottom), shade(0x8f979f, k)); // the wall behind the glass
    const floors = Math.ceil(TOWER_DEPTH_M / FLOOR_HEIGHT_M);
    const bays = Math.round(len / 2);
    for (let f = 0; f < floors; f++) {
      const zTop = top - f * FLOOR_HEIGHT_M;
      const zSlab = zTop - 0.45; // the edge of the floor slab
      const zGlass = zSlab - (FLOOR_HEIGHT_M - 0.45);
      // Glass: a darker bottom and a lighter top so it reads as reflective.
      quad(at(0, zSlab), at(len, zSlab), at(len, zGlass), at(0, zGlass), shade(0x3f6f8c, k));
      quad(at(0, zSlab), at(len, zSlab), at(len, zSlab - 1.3), at(0, zSlab - 1.3), shade(0x7db6d6, k), 0.55);
      // A few offices with the lights on.
      for (let bay = 0; bay < bays; bay++) {
        if (r() < 0.16) {
          const u0 = (bay / bays) * len;
          const u1 = ((bay + 1) / bays) * len;
          quad(at(u0, zSlab - 0.2), at(u1, zSlab - 0.2), at(u1, zGlass + 0.2), at(u0, zGlass + 0.2), 0xffe7a8, 0.5);
        }
      }
      // Mullions.
      for (let bay = 1; bay < bays; bay++) {
        const u = (bay / bays) * len;
        quad(
          at(u - 0.04, zSlab),
          at(u + 0.04, zSlab),
          at(u + 0.04, zGlass),
          at(u - 0.04, zGlass),
          shade(0xdfe4e8, k * 0.85),
        );
      }
      // The slab and a darker line under it (its shadow).
      quad(at(0, zTop), at(len, zTop), at(len, zSlab), at(0, zSlab), shade(colBase, k));
      quad(at(0, zSlab), at(len, zSlab), at(len, zSlab - 0.22), at(0, zSlab - 0.22), 0x000000, 0.22);
    }
    // Columns every 6 m, standing proud of the glass, lit on one side.
    for (let u = 0; u <= len + 0.01; u += 6) {
      const w0 = u === 0 ? 0 : u - 0.45;
      const w1 = Math.min(len, u + 0.45);
      quad(at(w0, top), at(w1, top), at(w1, bottom), at(w0, bottom), shade(colBase, k * 0.92));
      quad(at(w0, top), at(w0 + 0.12, top), at(w0 + 0.12, bottom), at(w0, bottom), 0xffffff, 0.18);
    }
  };
  // East face: along y at x = xo. South face: along x at y = yo. Both start at the corner where they meet the platform's walls.
  face(yo, (u, z) => iso(xo, u, z), 0.82, 0xa6abb0);
  face(xo, (u, z) => iso(u, yo, z), 1.0, 0xc3c7cb);
  // The corner column where the two faces meet, and the roof edge ledge just under the platform.
  quad(
    iso(xo - 0.4, yo, -0.35),
    iso(xo, yo, -0.35),
    iso(xo, yo, -TOWER_DEPTH_M),
    iso(xo - 0.4, yo, -TOWER_DEPTH_M),
    0xd4d8db,
  );
  // Haze: the far depths dissolve into the sky, thicker the lower they are.
  const bands = 14;
  for (let i = 0; i < bands; i++) {
    const z0 = -0.35 - (i * TOWER_DEPTH_M) / bands;
    const z1 = -0.35 - ((i + 1) * TOWER_DEPTH_M) / bands;
    const al = ((i + 1) / bands) ** 1.8 * 0.9;
    for (const [len, at] of [
      [yo, (u: number, z: number) => iso(xo, u, z)],
      [xo, (u: number, z: number) => iso(u, yo, z)],
    ] as const)
      quad(at(0, z0), at(len, z0), at(len, z1), at(0, z1), 0xdcebf7, al);
  }
  root.addChild(g);
}

/** A daytime sky all round the office floor, with soft clouds and hazy towers far below and beyond: the floor stands high up in a tower. */
function officeSky(root: Container, arena: ArenaLayout): void {
  const M = GROUND_MARGIN_M;
  const b = isoBounds(-M, -M, arena.widthM + M, arena.heightM + M, 0, 0);
  const g = new Graphics();
  const r = rng(4171);
  const stops = [0x3f86d6, 0x5b9de0, 0x7fb6ea, 0xa6cdf0, 0xcfe4f6, 0xe8f1f8];
  const bands = 30;
  const bh = (b.maxY - b.minY) / bands;
  for (let i = 0; i < bands; i++) {
    const t = (i / (bands - 1)) * (stops.length - 1);
    const k = Math.min(stops.length - 2, Math.floor(t));
    const f = t - k;
    const a = stops[k]!;
    const c = stops[k + 1]!;
    const mix = (sh: number) => Math.round(((a >> sh) & 255) * (1 - f) + ((c >> sh) & 255) * f);
    g.rect(b.minX, b.minY + i * bh, b.maxX - b.minX, bh + 0.05).fill((mix(16) << 16) | (mix(8) << 8) | mix(0));
  }
  // A pale sun glow high on the right.
  const sx = b.maxX - (b.maxX - b.minX) * 0.2;
  const sy = b.minY + (b.maxY - b.minY) * 0.18;
  for (const [rad, al] of [
    [22, 0.05],
    [15, 0.07],
    [9, 0.1],
    [4.5, 0.2],
  ] as const)
    g.circle(sx, sy, rad).fill({ color: 0xffffff, alpha: al });
  // Hazy towers far away, in two layers: the lower half of the view is a city seen from high up.
  for (const [layer, colour, alpha, top, hMax] of [
    [0, 0x9db6cf, 0.55, 0.52, 22],
    [1, 0x7f9bb8, 0.7, 0.64, 26],
  ] as const) {
    void layer;
    let x = b.minX;
    while (x < b.maxX) {
      const w = 4 + r() * 8;
      const hgt = 6 + r() * hMax;
      const y0 = b.minY + (b.maxY - b.minY) * top;
      g.rect(x, y0 - hgt * 0.4, w, b.maxY - y0 + hgt * 0.4).fill({ color: colour, alpha });
      for (let wy = y0 - hgt * 0.4 + 1.2; wy < y0 + 12; wy += 1.6)
        for (let wx = x + 0.8; wx < x + w - 0.6; wx += 1.3)
          if (r() < 0.35) g.rect(wx, wy, 0.5, 0.7).fill({ color: 0xffffff, alpha: 0.35 });
      x += w + r() * 1.5;
    }
  }
  // Soft clouds drifting everywhere, drawn over the towers.
  for (let i = 0; i < 46; i++) {
    const cx = b.minX + r() * (b.maxX - b.minX);
    const cy = b.minY + r() * (b.maxY - b.minY);
    const sz = 5 + r() * 10;
    for (let k = 0; k < 5; k++)
      g.ellipse(cx + (k - 2) * sz * 0.5, cy + (r() - 0.5) * sz * 0.2, sz * (0.6 + r() * 0.4), sz * 0.3).fill({
        color: 0xffffff,
        alpha: 0.5 + r() * 0.2,
      });
  }
  root.addChild(g);
}

function sandGround(g: Graphics, arena: ArenaLayout): void {
  const w = arena.widthM;
  const h = arena.heightM;
  const M = GROUND_MARGIN_M;
  const cx = arena.round?.cx ?? w / 2;
  const cy = arena.round?.cy ?? h / 2;
  const R = arena.round?.radiusM ?? Math.min(w, h) / 2;
  const r = rng(7919);
  const sand = 0xcbb083;
  g.rect(-M, -M, w + 2 * M, h + 2 * M).fill(sand);
  const reach = M + Math.max(w, h) * 0.5;
  // Wide soft drifts, lighter and darker, so the ground is never one flat colour.
  for (let i = 0; i < 150; i++) {
    const a = r() * Math.PI * 2;
    const d = R * 0.9 + r() * reach;
    const x = cx + Math.cos(a) * d;
    const y = cy + Math.sin(a) * d;
    const size = 2.5 + r() * 7;
    const pts: number[] = [];
    const n = 12;
    for (let k = 0; k < n; k++) {
      const t = (k / n) * Math.PI * 2;
      const wob = 0.6 + r() * 0.7;
      pts.push(x + Math.cos(t) * size * wob * 1.4, y + Math.sin(t) * size * wob);
    }
    g.poly(pts).fill({ color: r() < 0.5 ? 0xe2cd9f : 0xb89a6c, alpha: 0.2 + r() * 0.16 });
  }
  // Wind ripples: short, thin curved strokes lying across the dunes.
  for (let i = 0; i < 260; i++) {
    const a = r() * Math.PI * 2;
    const d = R * 0.95 + r() * reach;
    const x = cx + Math.cos(a) * d;
    const y = cy + Math.sin(a) * d;
    const len = 1.2 + r() * 3;
    const ang = a + Math.PI / 2 + (r() - 0.5) * 0.7;
    g.moveTo(x - Math.cos(ang) * len, y - Math.sin(ang) * len)
      .quadraticCurveTo(
        x + Math.sin(ang) * 0.35,
        y - Math.cos(ang) * 0.35,
        x + Math.cos(ang) * len,
        y + Math.sin(ang) * len,
      )
      .stroke({ width: 0.07, color: r() < 0.5 ? 0x9c7f55 : 0xf0e0b8, alpha: 0.4 });
  }
  // Small stones and tufts scattered in the sand.
  for (let i = 0; i < 160; i++) {
    const a = r() * Math.PI * 2;
    const d = R * 1.05 + r() * reach;
    const x = cx + Math.cos(a) * d;
    const y = cy + Math.sin(a) * d;
    const s = 0.1 + r() * 0.28;
    g.ellipse(x + 0.05, y + 0.05, s * 1.2, s * 0.8).fill({ color: 0x000000, alpha: 0.18 });
    g.ellipse(x, y, s, s * 0.75).fill(r() < 0.5 ? 0x8f8271 : 0xa89a85);
  }
  // Trails of footprints: pairs of small prints, left and right, walking away from the wall.
  for (let t = 0; t < 9; t++) {
    const a0 = r() * Math.PI * 2;
    const dir = a0 + (r() < 0.5 ? 1 : -1) * (0.15 + r() * 0.3);
    let d = R * 1.04 + r() * 6;
    let a = a0;
    for (let s = 0; s < 14; s++) {
      a += 0.012 * Math.sign(dir - a0);
      d += 0.75 + r() * 0.1;
      const x = cx + Math.cos(a) * d;
      const y = cy + Math.sin(a) * d;
      const ox = -Math.sin(a) * 0.18 * (s % 2 ? 1 : -1);
      const oy = Math.cos(a) * 0.18 * (s % 2 ? 1 : -1);
      g.ellipse(x + ox, y + oy, 0.12, 0.2).fill({ color: 0x6f5a3a, alpha: 0.38 });
      g.ellipse(x + ox - 0.02, y + oy - 0.02, 0.08, 0.15).fill({ color: 0xe6d3a6, alpha: 0.22 });
    }
  }
  // The ground darkens and settles towards the wall's foot, and fades off towards the edge of the world.
  for (let i = 0; i < 9; i++) {
    g.circle(cx, cy, R + 0.4 + i * 1.6).stroke({ width: 1.7, color: 0x2a1d0e, alpha: 0.2 - i * 0.02 });
  }
  const far = 12;
  for (let i = 0; i < far; i++) {
    const d = R + 6 + i * ((M - 6) / far);
    g.circle(cx, cy, d + M / far)
      .fill({ color: 0x2a1d0e, alpha: 0.05 + i * 0.03 })
      .circle(cx, cy, d)
      .cut();
  }
}

/** The ground layer for an arena (drawn in world metres; add it behind everything else in the world). */
export function buildGround(arena: ArenaLayout, kind: GroundKind): Container {
  const root = new Container();
  root.label = `ground-${kind}`;
  if (kind === 'sky') {
    officeSky(root, arena);
    officeTower(root, arena);
    return root;
  }
  root.setFromMatrix(FLOOR_MATRIX);
  const g = new Graphics();
  sandGround(g, arena);
  root.addChild(g);
  return root;
}
