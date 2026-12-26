import type { Graphics } from 'pixi.js';
import type { HomeArt, PropPlacement } from '../data/objects/props';
import { drawTrainedPine, leaf } from './foliage';
import {
  face,
  faceQuad,
  isoBlock,
  isoCylinder,
  isoRoundShadow,
  isoShadow,
  type SurfaceMaterial,
  shade,
  withMaterial,
} from './iso-draw';
import { iso } from './projection';
import { seeded } from './ruined-detail';

/**
 * THE HOUSE'S FURNITURE (owner, 26/12/2026: "completely wipe out and recreate the entire House Arena"): a modern home in bouclé, oak, travertine, brass and
 * black steel. Each piece is modelled round the middle of its own footprint in a frame of its own (across, from its back to its front), so one drawing turns to
 * all four sides, and its parts are laid from the far one to the near one. Drawn once; nothing here is read by the simulation.
 */
type P = { x: number; y: number };
const flat = (ps: readonly P[]): number[] => ps.flatMap((p) => [p.x, p.y]);
const INK = 0x231a14;

export const OAK = 0xb98d5e;
export const WALNUT = 0x6d4a33;
export const STONE = 0xd9d0c1;
const MARBLE = 0xf0ece4;
export const BRASS = 0xc79a4e;
export const BLACK = 0x2a2a2d;
const BOUCLE = 0xece3d3;
const RUST = 0xb5633c;
const SAGE = 0x7d8c70;
const INKBLUE = 0x3f5568;
const LINEN = 0xf6f1e7;

/** A part of a piece: its box in the piece's own frame, and how it is drawn once that box has been turned. */
interface Part {
  readonly box: readonly [x0: number, y0: number, x1: number, y1: number, z0: number, z1: number];
  readonly draw: () => void;
}
interface Skin {
  readonly c: number;
  readonly top?: number;
  /** Upholstery: rounded by this much. */
  readonly soft?: number;
  readonly m?: SurfaceMaterial;
  /** Drawn on its front face when the camera sees it: across from its left end, up from the floor. */
  readonly front?: (quad: Quad, u0: number, u1: number, z0: number, z1: number) => void;
}
type Quad = (u0: number, z0: number, u1: number, z1: number, colour: number, alpha?: number) => void;

/** A stuffed shape: one rounded outline, its three sides, and the light rolling over its top edge. */
function cushion(g: Graphics, [x0, y0, x1, y1, z0, z1]: Part['box'], colour: number, r: number): void {
  const q = (x: number, y: number, z: number, k = 1): P & { radius: number } => ({ ...iso(x, y, z), radius: r * k });
  const outline = [q(x0, y0, z1), q(x1, y0, z1), q(x1, y0, z0), q(x1, y1, z0), q(x0, y1, z0), q(x0, y1, z1)];
  g.roundShape(outline, r).fill(shade(colour, 0.72)).stroke({ width: 0.03, color: INK, alpha: 0.75 });
  g.roundShape([q(x0, y1, z0), q(x1, y1, z0), q(x1, y1, z1), q(x0, y1, z1)], r * 0.8).fill(shade(colour, 0.9));
  g.roundShape([q(x0, y0, z1), q(x1, y0, z1), q(x1, y1, z1), q(x0, y1, z1)], r).fill(shade(colour, 1.1));
  const inset = Math.min(x1 - x0, y1 - y0) * 0.16;
  g.roundShape(
    [
      q(x0 + inset, y0 + inset, z1),
      q(x1 - inset, y0 + inset, z1),
      q(x1 - inset, y1 - inset, z1),
      q(x0 + inset, y1 - inset, z1),
    ],
    r,
  ).fill({ color: 0xffffff, alpha: 0.16 });
  // Piping along the near edges catches the light, and a tuck of shade lies under it.
  const [a, b, c] = [iso(x0 + r * 0.5, y1, z1), iso(x1 - r * 0.3, y1, z1), iso(x1, y0 + r * 0.5, z1)];
  g.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ width: 0.018, color: 0xffffff, alpha: 0.35, cap: 'round' });
  g.moveTo(iso(x1, y1 - r * 0.3, z1).x, iso(x1, y1 - r * 0.3, z1).y)
    .lineTo(c.x, c.y)
    .stroke({ width: 0.016, color: 0xffffff, alpha: 0.2, cap: 'round' });
}

class Piece {
  private readonly parts: Part[] = [];
  constructor(
    readonly g: Graphics,
    private readonly facing: 'n' | 's' | 'e' | 'w',
  ) {}

  /** A point of the piece's own frame (u across, v toward its front) on the floor. */
  at(u: number, v: number): P {
    if (this.facing === 's') return { x: u, y: v };
    if (this.facing === 'n') return { x: -u, y: -v };
    if (this.facing === 'e') return { x: v, y: -u };
    return { x: -v, y: u };
  }
  private turned(u0: number, v0: number, u1: number, v1: number, z0: number, z1: number): Part['box'] {
    const [a, b] = [this.at(u0, v0), this.at(u1, v1)];
    return [Math.min(a.x, b.x), Math.min(a.y, b.y), Math.max(a.x, b.x), Math.max(a.y, b.y), z0, z1];
  }

  box(u0: number, v0: number, u1: number, v1: number, z0: number, z1: number, skin: Skin): this {
    const box = this.turned(u0, v0, u1, v1, z0, z1);
    const { g, facing } = this;
    this.parts.push({
      box,
      draw: () => {
        const [x0, y0, x1, y1] = box;
        if (skin.soft) cushion(g, box, skin.c, skin.soft);
        else
          withMaterial(skin.m ?? null, () =>
            isoBlock(g, x0, y0, x1, y1, z0, z1, {
              colour: skin.c,
              noAo: z0 > 0,
              ...(skin.top ? { top: skin.top } : {}),
            }),
          );
        if (!skin.front || facing === 'n' || facing === 'w') return;
        // Across the front as someone standing before it sees it, whichever of the two visible sides that is.
        const on = facing === 's' ? face.left(y1) : (u: number, z: number) => face.right(x1)(-u, z);
        skin.front(
          (a, b, c, d, colour, alpha = 1) => faceQuad(g, on, a, b, c, d).fill({ color: colour, alpha }),
          u0,
          u1,
          z0,
          z1,
        );
      },
    });
    return this;
  }

  /** Something drawn by hand that takes up this box. */
  shape(u0: number, v0: number, u1: number, v1: number, z0: number, z1: number, draw: (c: P) => void): this {
    this.parts.push({
      box: this.turned(u0, v0, u1, v1, z0, z1),
      draw: () => draw(this.at((u0 + u1) / 2, (v0 + v1) / 2)),
    });
    return this;
  }
  round(u: number, v: number, z: number, r: number, h: number, colour: number): this {
    return this.shape(u - r, v - r, u + r, v + r, z, z + h, (c) => isoCylinder(this.g, c.x, c.y, z, r, h, colour));
  }

  /** Lay the parts down, each after everything that lies behind or under it. */
  done(): void {
    const left = [...this.parts];
    const E = 1e-6;
    const before = (a: Part['box'], b: Part['box']): boolean =>
      a[5] <= b[4] + E || a[3] <= b[1] + E || a[2] <= b[0] + E;
    while (left.length) {
      let i = left.findIndex((p) => left.every((q) => q === p || before(p.box, q.box) || !before(q.box, p.box)));
      if (i < 0) i = 0;
      left.splice(i, 1)[0]!.draw();
    }
  }
}

/** Four slim legs. */
function legs(p: Piece, w: number, d: number, h: number, colour: number, t = 0.045, inset = 0.05): void {
  for (const u of [-w / 2 + inset, w / 2 - inset - t])
    for (const v of [-d / 2 + inset, d / 2 - inset - t]) p.box(u, v, u + t, v + t, 0, h, { c: colour, m: 'metal' });
}

const slats =
  (n: number, colour = INK, alpha = 0.32): NonNullable<Skin['front']> =>
  (quad, u0, u1, z0, z1) => {
    const s = (u1 - u0) / n;
    for (let i = 0; i < n; i++) {
      quad(u0 + s * i + s * 0.72, z0 + 0.02, u0 + s * (i + 1), z1 - 0.02, colour, alpha);
      quad(u0 + s * i, z0 + 0.02, u0 + s * i + s * 0.12, z1 - 0.02, 0xffffff, 0.16);
    }
  };

/** Handleless cabinet doors: a shadow gap round each and a finger rail along the top. */
const doors =
  (n: number, rail = BRASS): NonNullable<Skin['front']> =>
  (quad, u0, u1, z0, z1) => {
    const s = (u1 - u0) / n;
    quad(u0, z1 - 0.075, u1, z1 - 0.05, rail, 0.9);
    for (let i = 1; i < n; i++) quad(u0 + s * i - 0.009, z0 + 0.03, u0 + s * i + 0.009, z1 - 0.07, INK, 0.55);
  };

/** Drawers over one another. */
const drawers =
  (n: number): NonNullable<Skin['front']> =>
  (quad, u0, u1, z0, z1) => {
    const s = (z1 - z0) / n;
    for (let i = 0; i < n; i++) {
      quad(u0 + 0.02, z0 + s * (i + 1) - 0.035, u1 - 0.02, z0 + s * (i + 1) - 0.015, INK, 0.55);
      quad((u0 + u1) / 2 - 0.09, z0 + s * i + s * 0.62, (u0 + u1) / 2 + 0.09, z0 + s * i + s * 0.62 + 0.022, BRASS);
    }
  };

function books(p: Piece, u: number, v: number, z: number, tones: readonly number[]): void {
  tones.forEach((c, i) => {
    const k = 0.02 * (i % 2);
    p.box(u - 0.15 + k, v - 0.1, u + 0.15 - k, v + 0.1, z + i * 0.04, z + (i + 1) * 0.04, { c });
  });
}

/** A cup, a bowl or a vase turned from clay: radii from the foot up. */
function pot(
  p: Piece,
  u: number,
  v: number,
  z: number,
  profile: readonly (readonly [number, number])[],
  colour: number,
): void {
  const [r, h] = [Math.max(...profile.map(([a]) => a)), profile.at(-1)![1]];
  p.shape(u - r, v - r, u + r, v + r, z, z + h, (c) => {
    const o = iso(c.x, c.y, z);
    const side = (s: number): P[] => profile.map(([a, y]) => ({ x: o.x + s * a, y: o.y - y }));
    const [foot, mouth] = [profile[0]![0], profile.at(-1)![0]];
    p.g.ellipse(o.x + 0.03, o.y + 0.01, foot * 1.5, foot * 0.7).fill({ color: 0x140c06, alpha: 0.2 });
    p.g
      .poly(flat([{ x: o.x, y: o.y + foot * 0.5 }, ...side(1), ...side(-1).reverse()]))
      .fill(shade(colour, 0.84))
      .stroke({ width: 0.016, color: INK, alpha: 0.65, join: 'round' });
    p.g
      .poly(
        flat([
          ...profile.map(([a, y]) => ({ x: o.x - a * 0.92, y: o.y - y })),
          ...profile.map(([a, y]) => ({ x: o.x - a * 0.2, y: o.y - y })).reverse(),
        ]),
      )
      .fill({ color: 0xffffff, alpha: 0.24 });
    p.g
      .ellipse(o.x, o.y - h, mouth, mouth * 0.5)
      .fill(shade(colour, 0.42))
      .stroke({ width: 0.014, color: shade(colour, 1.2) });
  });
}

/** A fabric lampshade lit from inside. */
function lampshade(g: Graphics, x: number, y: number, r: number, h: number): void {
  for (const [k, a] of [
    [2.6, 0.05],
    [1.9, 0.08],
    [1.4, 0.1],
  ] as const)
    g.circle(x, y - h / 2, r * k).fill({ color: 0xffd48a, alpha: a });
  g.poly([x - r, y, x - r * 0.74, y - h, x + r * 0.74, y - h, x + r, y])
    .fill(0xfbe3b0)
    .stroke({ width: 0.018, color: 0x6b4a24, alpha: 0.8 });
  g.ellipse(x, y, r, r * 0.42).fill(0xfff3cf);
  g.poly([x - r * 0.4, y + r * 0.3, x - r * 0.3, y - h, x + r * 0.2, y - h, x + r * 0.25, y + r * 0.3]).fill({
    color: 0xffffff,
    alpha: 0.35,
  });
  g.ellipse(x, y - h, r * 0.74, r * 0.3)
    .fill(0xe9c98c)
    .stroke({ width: 0.012, color: 0x6b4a24, alpha: 0.6 });
}

/** One module of the big sofa: which of its ends carry an arm. */
function sofa(p: Piece, w: number, d: number, art: HomeArt): void {
  const [a, b] = [-w / 2, w / 2];
  const back = art === 'ottoman' ? 0 : 0.27;
  p.box(a + 0.04, -d / 2 + 0.04, b - 0.04, d / 2 - 0.04, 0, 0.1, { c: WALNUT });
  p.box(a, -d / 2, b, d / 2, 0.08, 0.27, { c: shade(BOUCLE, 0.95), soft: 0.05 });
  const [l, r] = [art === 'sofa-left' ? 0.22 : 0, art === 'sofa-right' ? 0.22 : 0];
  if (back) p.box(a, -d / 2, b, -d / 2 + back, 0.24, 0.78, { c: BOUCLE, soft: 0.1 });
  if (l) p.box(a, -d / 2 + back, a + l, d / 2, 0.24, 0.6, { c: BOUCLE, soft: 0.09 });
  if (r) p.box(b - r, -d / 2 + back, b, d / 2, 0.24, 0.6, { c: BOUCLE, soft: 0.09 });
  p.box(a + l + 0.01, -d / 2 + back, b - r - 0.01, d / 2 - 0.01, 0.25, 0.45, { c: shade(BOUCLE, 1.02), soft: 0.08 });
  const throwPillow = (u: number, c: number): void => {
    p.box(u - 0.2, -d / 2 + back, u + 0.2, -d / 2 + back + 0.15, 0.45, 0.82, { c, soft: 0.09 });
  };
  if (art === 'sofa-left') throwPillow(a + l + 0.24, RUST);
  if (art === 'sofa-right') throwPillow(b - r - 0.24, SAGE);
  if (art === 'sofa') throwPillow(0.16, INKBLUE);
  if (art === 'ottoman') {
    // A knitted throw someone left over the corner, and a tray with a mug.
    p.box(a - 0.01, d / 2 - 0.42, b + 0.012, d / 2 - 0.06, 0.45, 0.475, { c: RUST, soft: 0.02 });
    p.box(-0.26, -0.34, 0.2, -0.02, 0.45, 0.48, { c: WALNUT, m: 'wood' });
    pot(
      p,
      0.06,
      -0.18,
      0.48,
      [
        [0.04, 0],
        [0.05, 0.09],
      ],
      0xe9e2d2,
    );
  }
}

function chair(p: Piece, w: number, d: number, art: HomeArt): void {
  if (art === 'bar-stool') {
    legs(p, w, d, 0.68, BLACK, 0.035, 0.03);
    p.box(-w / 2 + 0.03, d / 2 - 0.08, w / 2 - 0.03, d / 2 - 0.05, 0.24, 0.27, { c: BRASS, m: 'metal' });
    p.box(-w / 2, -d / 2, w / 2, d / 2, 0.66, 0.76, { c: 0x8b5a38, soft: 0.05 });
    p.box(-w / 2, -d / 2, w / 2, -d / 2 + 0.08, 0.74, 0.98, { c: 0x8b5a38, soft: 0.05 });
    return;
  }
  if (art === 'office-chair') {
    p.round(0, 0, 0, 0.24, 0.05, BLACK).round(0, 0, 0.05, 0.035, 0.36, 0x8c8c90);
    p.box(-w / 2 + 0.03, -d / 2 + 0.06, w / 2 - 0.03, d / 2 - 0.02, 0.4, 0.52, { c: 0x4a4a4e, soft: 0.06 });
    p.box(-w / 2 + 0.05, -d / 2, w / 2 - 0.05, -d / 2 + 0.1, 0.5, 1.08, { c: 0x4a4a4e, soft: 0.07 });
    return;
  }
  legs(p, w, d, 0.42, WALNUT, 0.04, 0.04);
  p.box(-w / 2 + 0.01, -d / 2 + 0.02, w / 2 - 0.01, d / 2 - 0.01, 0.4, 0.51, { c: 0xe2d6c1, soft: 0.05 });
  p.box(-w / 2 + 0.01, -d / 2, w / 2 - 0.01, -d / 2 + 0.09, 0.5, 0.92, { c: 0xe2d6c1, soft: 0.06 });
}

/** A low, round lounge chair on a brass swivel: a shell wrapped round a deep seat. */
function tub(p: Piece, w: number, d: number): void {
  p.round(0, 0, 0, 0.3, 0.07, BRASS);
  p.box(-w / 2, -d / 2, w / 2, -d / 2 + 0.24, 0.14, 0.8, { c: SAGE, soft: 0.14 });
  p.box(-w / 2, -d / 2 + 0.2, -w / 2 + 0.2, d / 2 - 0.08, 0.14, 0.62, { c: SAGE, soft: 0.1 });
  p.box(w / 2 - 0.2, -d / 2 + 0.2, w / 2, d / 2 - 0.08, 0.14, 0.62, { c: SAGE, soft: 0.1 });
  p.box(-w / 2 + 0.19, -d / 2 + 0.22, w / 2 - 0.19, d / 2, 0.14, 0.46, { c: shade(SAGE, 1.1), soft: 0.09 });
  p.box(-0.19, -d / 2 + 0.23, 0.19, -d / 2 + 0.36, 0.46, 0.78, { c: LINEN, soft: 0.07 });
}

/** A round top on a fluted drum. */
function roundTable(p: Piece, r: number, h: number, drum: number, top: number): void {
  const { g } = p;
  p.shape(-drum, -drum, drum, drum, 0, h - 0.06, () => {
    isoCylinder(g, 0, 0, 0, drum, h - 0.06, OAK);
    const [b, t] = [iso(0, 0, 0), iso(0, 0, h - 0.06)];
    for (let i = 1; i < 14; i++) {
      const a = (i / 14) * Math.PI;
      const [x, y] = [-Math.cos(a) * drum, Math.sin(a) * drum * 0.5];
      g.moveTo(b.x + x, b.y + y)
        .lineTo(t.x + x, t.y + y)
        .stroke({ width: 0.022, color: 0x3b2414, alpha: 0.38 });
    }
  });
  p.shape(-r, -r, r, r, h - 0.06, h, () => {
    const under = iso(0, 0, h - 0.06);
    g.ellipse(under.x, under.y + 0.05, r * 0.97, r * 0.485).fill({ color: 0x140c06, alpha: 0.3 });
    isoCylinder(g, 0, 0, h - 0.06, r, 0.06, top);
    const c = iso(0, 0, h);
    g.ellipse(c.x, c.y, r, r * 0.5)
      .fill(shade(top, 1.04))
      .stroke({ width: 0.02, color: INK, alpha: 0.5 });
    const v = seeded(Math.round(r * 91));
    for (let i = 0; i < 5; i++) {
      const y = (v() - 0.5) * r * 0.7;
      const x = Math.sqrt(Math.max(0, 1 - (y / (r * 0.5)) ** 2)) * r * 0.8;
      g.moveTo(c.x - x, c.y + y)
        .bezierCurveTo(c.x - x * 0.3, c.y + y - 0.07, c.x + x * 0.2, c.y + y + 0.08, c.x + x, c.y + y - 0.03)
        .stroke({ width: 0.014, color: 0xa99a84, alpha: 0.5 });
    }
    g.ellipse(c.x - r * 0.3, c.y - r * 0.16, r * 0.46, r * 0.13).fill({ color: 0xffffff, alpha: 0.35 });
  });
}

const FACE = 0xe9e1d2;
/** A 60 cm deep run of kitchen: plinth, doors, a stone top, and what stands on it. */
function kitchen(p: Piece, w: number, d: number, h: number, art: HomeArt): void {
  const [a, b] = [-w / 2, w / 2];
  const island = art.startsWith('island');
  const v1 = island ? d / 2 - 0.24 : d / 2 - 0.02;
  p.box(a, -d / 2 + 0.03, b, v1 - 0.06, 0, 0.1, { c: 0x3a322b });
  const front: Skin['front'] =
    art === 'hob'
      ? (quad, u0, u1, z0, z1) => {
          // The oven, its window warm.
          quad(u0 + 0.12, z0 + 0.06, u1 - 0.12, z1 - 0.05, BLACK);
          quad(u0 + 0.2, z0 + 0.13, u1 - 0.2, z1 - 0.24, 0x5a3417);
          quad(u0 + 0.2, z0 + 0.13, u1 - 0.2, z0 + 0.32, 0xd98a3a, 0.55);
          quad(u0 + 0.2, z1 - 0.2, u1 - 0.2, z1 - 0.17, 0xc9c9cc);
        }
      : island
        ? slats(Math.round(w / 0.085), 0x3b2414, 0.42)
        : art === 'sink'
          ? doors(2)
          : drawers(3);
  p.box(a, -d / 2 + 0.01, b, v1, 0.1, h - 0.06, { c: island ? OAK : FACE, m: island ? 'wood' : null!, front });
  p.box(a, -d / 2, b, d / 2, h - 0.06, h, { c: MARBLE, top: 0xf7f4ee });
  const r = seeded(Math.round(w * 100) + art.length);
  p.shape(a, -d / 2, b, d / 2, h, h + 0.001, () => {
    for (let i = 0; i < 3; i++) {
      const v = -d / 2 + d * (0.2 + 0.28 * i + r() * 0.1);
      const pts = [a, a + w * 0.35, a + w * 0.7, b].map((u, k) => {
        const q = p.at(u, k === 0 || k === 3 ? v : v + (r() - 0.5) * 0.16);
        return iso(q.x, q.y, h);
      });
      p.g.moveTo(pts[0]!.x, pts[0]!.y);
      for (const q of pts.slice(1)) p.g.lineTo(q.x, q.y);
      p.g.stroke({ width: 0.012, color: 0xa89a86, alpha: 0.45 });
    }
  });
  if (art === 'hob') {
    p.box(-0.42, -d / 2 + 0.1, 0.42, d / 2 - 0.12, h, h + 0.012, { c: 0x1d1d20 });
    for (const [u, v] of [
      [-0.22, -0.1],
      [0.2, -0.1],
      [-0.22, 0.12],
      [0.2, 0.12],
    ] as const)
      p.shape(u - 0.09, v - 0.06, u + 0.09, v + 0.06, h + 0.013, h + 0.014, (c) => {
        const o = iso(c.x, c.y, h + 0.013);
        p.g.ellipse(o.x, o.y, 0.1, 0.05).stroke({ width: 0.012, color: 0x8a8a92 });
      });
    // A pan on the back ring.
    pot(
      p,
      0.2,
      -0.1,
      h + 0.015,
      [
        [0.11, 0],
        [0.12, 0.13],
      ],
      0xb5562f,
    );
  } else if (art === 'sink' || art === 'island-sink') {
    p.box(-0.28, -0.16, 0.28, 0.16, h, h + 0.008, { c: 0xb9bcc0, m: 'metal' });
    p.box(-0.24, -0.13, 0.24, 0.13, h + 0.008, h + 0.012, { c: 0x6c7075 });
    p.shape(-0.02, -0.22, 0.02, -0.18, h, h + 0.34, (c) => {
      const o = iso(c.x, c.y, h);
      const e = p.at(0, 0.02);
      const t = iso(e.x, e.y, h + 0.24);
      for (const [k, tone] of [
        [0.045, 0x5b431e],
        [0.03, BRASS],
      ] as const)
        p.g
          .moveTo(o.x, o.y)
          .lineTo(o.x, o.y - 0.28)
          .quadraticCurveTo((o.x + t.x) / 2, o.y - 0.42, t.x, t.y)
          .stroke({ width: k, color: tone, cap: 'round' });
    });
  } else if (art === 'counter-coffee') {
    p.box(-0.42, -0.2, -0.06, 0.12, h, h + 0.36, {
      c: 0xc9ccd0,
      m: 'metal',
      front: (quad, u0, u1, z0) => {
        quad(u0 + 0.04, z0 + 0.03, u1 - 0.04, z0 + 0.19, BLACK);
        quad(u0 + 0.13, z0 + 0.13, u1 - 0.13, z0 + 0.2, 0x9a9da2);
      },
    });
    pot(
      p,
      0.1,
      0.06,
      h,
      [
        [0.035, 0],
        [0.045, 0.08],
      ],
      LINEN,
    );
    pot(
      p,
      0.24,
      -0.02,
      h,
      [
        [0.035, 0],
        [0.045, 0.08],
      ],
      0xb7c0b0,
    );
  } else if (art === 'counter') {
    p.box(-0.4, -0.16, 0.02, 0.1, h, h + 0.03, { c: OAK, m: 'wood' });
    p.box(-0.3, -0.08, -0.08, 0.04, h + 0.03, h + 0.12, { c: 0xc98a4a, soft: 0.05 });
    pot(
      p,
      0.3,
      -0.1,
      h,
      [
        [0.05, 0],
        [0.09, 0.12],
        [0.05, 0.24],
        [0.055, 0.28],
      ],
      0x9aa58f,
    );
  } else if (art === 'island-bowl') {
    pot(
      p,
      0.05,
      -0.05,
      h,
      [
        [0.09, 0],
        [0.24, 0.12],
      ],
      WALNUT,
    );
    p.shape(-0.15, -0.25, 0.25, 0.15, h + 0.12, h + 0.24, (c) => {
      const o = iso(c.x, c.y, h + 0.12);
      for (const [x, y, k] of [
        [-0.12, -0.02, 0xd98a2a],
        [0.1, -0.03, 0xb83a2a],
        [0, -0.06, 0xe0a63a],
        [-0.03, 0.02, 0x7f9a3c],
        [0.08, 0.03, 0xd98a2a],
      ] as const) {
        p.g
          .circle(o.x + x, o.y + y, 0.075)
          .fill(k)
          .stroke({ width: 0.012, color: INK, alpha: 0.6 });
        p.g.circle(o.x + x - 0.025, o.y + y - 0.03, 0.022).fill({ color: 0xffffff, alpha: 0.5 });
      }
    });
  } else if (art === 'island') books(p, -0.1, 0, h, [0x6d7f74, 0xd8c8ab]);
}

/** A broad-leaved indoor tree in a stone pot, a sheaf of tall blades, or a clipped olive. */
function planter(p: Piece, art: HomeArt, seed: number): void {
  const { g } = p;
  const r = seeded(seed);
  const clay = [0xe6ddcd, 0x5a5650, 0xc7a27c][seed % 3]!;
  if (art === 'olive') {
    p.box(-0.3, -0.3, 0.3, 0.3, 0, 0.44, { c: STONE, m: 'stone' });
    p.box(-0.25, -0.25, 0.25, 0.25, 0.44, 0.45, { c: 0x3b2a1c });
    p.shape(-0.2, -0.2, 0.2, 0.2, 0.46, 2, () => drawTrainedPine(g, 0, -0.45, 0.62, seed));
    return;
  }
  pot(
    p,
    0,
    0,
    0,
    [
      [0.17, 0],
      [0.24, 0.14],
      [0.25, 0.34],
      [0.22, 0.4],
    ],
    clay,
  );
  p.shape(-0.2, -0.2, 0.2, 0.2, 0.41, 1.9, () => {
    const o = iso(0, 0, 0.4);
    g.ellipse(o.x, o.y, 0.19, 0.09).fill(0x35261a);
    if (art === 'snake-plant') {
      for (let i = 0; i < 13; i++) {
        const k = (i / 12 - 0.5) * 2;
        const [h, x] = [0.55 + r() * 0.4 - Math.abs(k) * 0.12, o.x + k * 0.13];
        const tip = { x: x + k * 0.16, y: o.y - h };
        const c = [0x2f5a3a, 0x3f7048, 0x4f8354][i % 3]!;
        g.poly([
          x - 0.035,
          o.y,
          x - 0.05 + k * 0.06,
          o.y - h * 0.5,
          tip.x,
          tip.y,
          x + 0.05 + k * 0.06,
          o.y - h * 0.5,
          x + 0.035,
          o.y,
        ])
          .fill(c)
          .stroke({ width: 0.016, color: 0xc9c36a, alpha: 0.85, join: 'round' });
        for (const t of [0.25, 0.45, 0.65])
          g.moveTo(x - 0.03 + k * 0.05 * t, o.y - h * t)
            .lineTo(x + 0.035 + k * 0.07 * t, o.y - h * (t + 0.03))
            .stroke({ width: 0.012, color: 0x9ab88a, alpha: 0.6 });
      }
      return;
    }
    // A fig: a slim trunk that forks, and big glossy leaves round each fork, the far ones darkest.
    const tall = art === 'fig' ? 1.35 : 0.5;
    if (art === 'fig')
      g.moveTo(o.x, o.y)
        .bezierCurveTo(o.x + 0.05, o.y - 0.4, o.x - 0.06, o.y - 0.7, o.x, o.y - tall)
        .stroke({ width: 0.06, color: 0x4e3826, cap: 'round' });
    const n = art === 'fig' ? 30 : 17;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const a = i * 2.4;
      const near = Math.sin(a);
      const low = art === 'fig' ? 0.45 + 0.6 * ((i * 0.37) % 1) : 0.2 + 0.4 * ((i * 0.37) % 1);
      const from = { x: o.x, y: o.y - (art === 'fig' ? tall * low : 0) };
      const out = (art === 'fig' ? 0.3 : 0.42) * (0.65 + r() * 0.5);
      const to = {
        x: from.x + Math.cos(a) * out,
        y: from.y - (art === 'fig' ? 0.16 : 0.52 * (0.6 + r() * 0.5)) + near * 0.1,
      };
      g.moveTo(from.x, from.y)
        .quadraticCurveTo((from.x + to.x) / 2, Math.min(from.y, to.y) - 0.04, to.x, to.y)
        .stroke({ width: 0.016, color: 0x3a5a34 });
      const c = shade([0x35633a, 0x427546, 0x528a50, 0x67a05a][i % 4]!, 0.78 + 0.32 * t);
      leaf(g, to.x, to.y, Math.atan2(near * 0.3 + 0.2, Math.cos(a)), 0.27 + r() * 0.08, c, true);
    }
  });
}

function bed(p: Piece, w: number, d: number): void {
  // An oak platform with a headboard of padded panels, a deep mattress, layered linen, and a throw across the foot.
  p.box(-w / 2, -d / 2, w / 2, d / 2, 0.06, 0.24, { c: WALNUT, m: 'wood' });
  p.box(-w / 2 + 0.08, -d / 2 + 0.05, w / 2 - 0.08, d / 2 - 0.08, 0, 0.06, { c: 0x231a14 });
  for (let i = 0; i < 4; i++) {
    const u = -w / 2 + (w * i) / 4;
    p.box(u, -d / 2, u + w / 4, -d / 2 + 0.13, 0.24, 1.08, { c: 0xcbb89c, soft: 0.05 });
  }
  p.box(-w / 2 + 0.08, -d / 2 + 0.14, w / 2 - 0.08, d / 2 - 0.05, 0.24, 0.46, { c: LINEN, soft: 0.06 });
  p.box(-w / 2 + 0.04, -d / 2 + 0.78, w / 2 - 0.04, d / 2 - 0.03, 0.34, 0.55, { c: 0xe9e0d0, soft: 0.09 });
  p.box(-w / 2 + 0.03, d / 2 - 0.62, w / 2 - 0.03, d / 2 - 0.1, 0.54, 0.585, { c: 0x8d6d55, soft: 0.02 });
  for (const s of [-1, 1]) {
    const c = s * w * 0.225;
    p.box(c - 0.4, -d / 2 + 0.17, c + 0.4, -d / 2 + 0.4, 0.45, 0.82, { c: LINEN, soft: 0.1 });
    p.box(c - 0.3, -d / 2 + 0.41, c + 0.3, -d / 2 + 0.57, 0.45, 0.72, { c: s < 0 ? SAGE : 0xc9a98a, soft: 0.09 });
  }
}

function piano(p: Piece, w: number, d: number): void {
  const { g } = p;
  const BLACK_LACQUER = 0x1b1b20;
  for (const [u, v] of [
    [-w / 2 + 0.16, d / 2 - 0.3],
    [w / 2 - 0.16, d / 2 - 0.3],
    [-w / 2 + 0.4, -d / 2 + 0.22],
  ] as const)
    p.round(u, v, 0, 0.055, 0.62, BLACK_LACQUER);
  // The case: straight along the bass side, curved in on the other, as a grand is.
  const curve: [number, number][] = [[-w / 2, d / 2 - 0.28]];
  curve.push([-w / 2, -d / 2 + 0.12], [-w / 2 + 0.1, -d / 2], [-0.12, -d / 2]);
  for (let i = 1; i <= 8; i++) {
    const t = i / 8;
    curve.push([mix(-0.12, w / 2, t), -d / 2 + (d - 0.75) * (t * t * (3 - 2 * t))]);
  }
  curve.push([w / 2, d / 2 - 0.28]);
  const ring = (z: number): P[] =>
    curve.map(([u, v]) => {
      const q = p.at(u, v);
      return iso(q.x, q.y, z);
    });
  p.shape(-w / 2, -d / 2, w / 2, d / 2 - 0.28, 0.62, 0.98, () => {
    const [lo, hi] = [ring(0.62), ring(0.94)];
    for (let i = 0; i < lo.length; i++) {
      const k = (i + 1) % lo.length;
      if ((lo[k]!.x - lo[i]!.x) * (hi[i]!.y - lo[i]!.y) - (lo[k]!.y - lo[i]!.y) * (hi[i]!.x - lo[i]!.x) > 0) continue;
      g.poly(flat([lo[i]!, lo[k]!, hi[k]!, hi[i]!])).fill(lo[k]!.x > lo[i]!.x ? 0x26262c : 0x131317);
    }
    g.poly(flat(hi)).fill(0x2d2d34).stroke({ width: 0.025, color: 0x0c0c0f, join: 'round' });
    // Harp and strings, and the lid's shine.
    const inner = curve.map(([u, v]) => {
      const q = p.at(u * 0.86, (v + 0.12) * 0.84 - 0.1);
      return iso(q.x, q.y, 0.945);
    });
    g.poly(flat(inner)).fill(0x9b7434).stroke({ width: 0.018, color: 0xdcb566 });
    for (let i = 0; i < 9; i++) {
      const u = -w / 2 + 0.2 + i * 0.12;
      const [q0, q1] = [p.at(u, d / 2 - 0.5), p.at(u * 0.8 - 0.06, -d / 2 + 0.24 + Math.max(0, u) * 1.2)];
      const [s0, s1] = [iso(q0.x, q0.y, 0.95), iso(q1.x, q1.y, 0.95)];
      g.moveTo(s0.x, s0.y).lineTo(s1.x, s1.y).stroke({ width: 0.008, color: 0xf0dba4, alpha: 0.8 });
    }
  });
  p.box(-w / 2, d / 2 - 0.28, w / 2, d / 2, 0.6, 0.74, { c: BLACK_LACQUER });
  p.box(-w / 2 + 0.08, d / 2 - 0.24, w / 2 - 0.08, d / 2 - 0.04, 0.74, 0.76, { c: 0xf6f2e8 });
  p.shape(-w / 2 + 0.08, d / 2 - 0.24, w / 2 - 0.08, d / 2 - 0.04, 0.761, 0.77, () => {
    const n = 26;
    for (let i = 1; i < n; i++) {
      const u = -w / 2 + 0.08 + ((w - 0.16) * i) / n;
      const [q0, q1] = [p.at(u, d / 2 - 0.24), p.at(u, [0, 3].includes(i % 7) ? d / 2 - 0.05 : d / 2 - 0.12)];
      const [s0, s1] = [iso(q0.x, q0.y, 0.765), iso(q1.x, q1.y, 0.765)];
      const thin = [0, 3].includes(i % 7);
      g.moveTo(s0.x, s0.y)
        .lineTo(s1.x, s1.y)
        .stroke({ width: thin ? 0.006 : 0.024, color: 0x15151a, alpha: thin ? 0.4 : 1 });
    }
  });
}

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Draw one piece round its own centre. */
export function drawHomePiece(
  g: Graphics,
  prop: PropPlacement,
  art: HomeArt,
  wide: number,
  deep: number,
  h: number,
): void {
  const facing = prop.facing ?? 's';
  // In its own frame: across, and from back to front.
  const [w, d] = facing === 'e' || facing === 'w' ? [deep, wide] : [wide, deep];
  const p = new Piece(g, facing);
  const seed = Math.round(prop.x * 13 + prop.y * 29);
  const standing = ROUND[art];
  if (standing) isoRoundShadow(g, standing, h);
  else isoShadow(g, -wide / 2, -deep / 2, wide / 2, deep / 2, Math.min(h, 1.3));
  switch (art) {
    case 'sofa':
    case 'sofa-left':
    case 'sofa-right':
    case 'ottoman':
      sofa(p, w, d, art);
      break;
    case 'tub-chair':
      tub(p, w, d);
      break;
    case 'dining-chair':
    case 'bar-stool':
    case 'office-chair':
      chair(p, w, d, art);
      break;
    case 'coffee-table':
      roundTable(p, w / 2, h, w * 0.3, 0xe7ddcb);
      books(p, -0.12, -0.1, h, [0xb5633c, 0x3f5568, 0xe4d9c2]);
      pot(
        p,
        0.26,
        0.16,
        h,
        [
          [0.05, 0],
          [0.13, 0.07],
        ],
        WALNUT,
      );
      break;
    case 'dining-table':
      roundTable(p, w / 2, h, 0.34, MARBLE);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const [u, v] = [Math.cos(a) * w * 0.33, Math.sin(a) * w * 0.33];
        p.shape(u - 0.13, v - 0.13, u + 0.13, v + 0.13, h + 0.001, h + 0.01, (c) => {
          const o = iso(c.x, c.y, h);
          g.ellipse(o.x, o.y, 0.16, 0.08).fill(0xb9ad97).stroke({ width: 0.01, color: 0x6d6352, alpha: 0.7 });
          g.ellipse(o.x, o.y - 0.012, 0.115, 0.057).fill(0xfbf8f1);
          g.ellipse(o.x, o.y - 0.012, 0.07, 0.034).stroke({ width: 0.008, color: 0xb7ab95 });
        });
      }
      pot(
        p,
        0,
        0,
        h,
        [
          [0.06, 0],
          [0.11, 0.12],
          [0.05, 0.28],
          [0.06, 0.32],
        ],
        0xcab79a,
      );
      p.shape(-0.05, -0.05, 0.05, 0.05, h + 0.33, h + 0.95, () => {
        const o = iso(0, 0, h + 0.32);
        const r = seeded(4);
        for (let i = 0; i < 9; i++) {
          const [x, y] = [(i / 8 - 0.5) * 0.75, 0.38 + r() * 0.3 - Math.abs(i - 4) * 0.04];
          g.moveTo(o.x, o.y)
            .quadraticCurveTo(o.x + x * 0.3, o.y - y * 0.7, o.x + x, o.y - y)
            .stroke({ width: 0.014, color: 0x6d5338 });
          for (let k = 1; k < 6; k++)
            g.circle(o.x + x * (0.4 + k * 0.12) + (k % 2 ? 0.03 : -0.03), o.y - y * (0.52 + k * 0.1), 0.028).fill(
              k % 2 ? 0xf5e9d6 : 0xe5c9ae,
            );
        }
      });
      break;
    case 'side-table':
      p.round(0, 0, 0, w * 0.32, 0.03, BRASS)
        .round(0, 0, 0.03, 0.025, h - 0.07, BRASS)
        .round(0, 0, h - 0.04, w / 2, 0.04, WALNUT);
      books(p, 0, 0, h, [0x7d8c70, 0xe4d9c2]);
      break;
    case 'nightstand':
      p.box(-w / 2, -d / 2, w / 2, d / 2, 0.1, h, { c: WALNUT, m: 'wood', front: drawers(2) });
      p.box(-w / 2 + 0.05, -d / 2 + 0.05, w / 2 - 0.05, d / 2 - 0.05, 0, 0.1, { c: BLACK });
      p.round(0, -0.04, h, 0.06, 0.14, BRASS);
      p.shape(-0.16, -0.2, 0.16, 0.12, h + 0.15, h + 0.44, (c) => {
        const o = iso(c.x, c.y, h + 0.16);
        lampshade(g, o.x, o.y, 0.18, 0.24);
      });
      break;
    case 'arc-lamp': {
      p.round(0, 0, 0, 0.2, 0.06, MARBLE);
      p.shape(-0.1, -0.1, 0.1, 0.1, 0.07, h, () => {
        const o = iso(0, 0, 0.06);
        for (const [k, c] of [
          [0.05, 0x5b431e],
          [0.03, BRASS],
        ] as const)
          g.moveTo(o.x, o.y)
            .lineTo(o.x, o.y - h + 0.3)
            .stroke({ width: k, color: c, cap: 'round' });
        lampshade(g, o.x, o.y - h + 0.36, 0.27, 0.34);
      });
      break;
    }
    case 'floor-vase':
      pot(
        p,
        0,
        0,
        0,
        [
          [0.11, 0],
          [0.2, 0.2],
          [0.17, 0.42],
          [0.08, 0.56],
          [0.09, 0.62],
        ],
        0xb98f6c,
      );
      p.shape(-0.05, -0.05, 0.05, 0.05, 0.63, 1.4, () => {
        // Pampas grass.
        const o = iso(0, 0, 0.62);
        for (let i = 0; i < 7; i++) {
          const x = (i / 6 - 0.5) * 0.6;
          const y = 0.66 - Math.abs(x) * 0.5;
          g.moveTo(o.x, o.y)
            .quadraticCurveTo(o.x + x * 0.2, o.y - y * 0.6, o.x + x, o.y - y)
            .stroke({ width: 0.014, color: 0xa88b5e });
          for (let k = 0; k < 7; k++)
            leaf(
              g,
              o.x + x * (0.62 + k * 0.06),
              o.y - y * (0.7 + k * 0.045),
              -Math.PI / 2 + x + (k % 2 ? 0.5 : -0.5),
              0.13,
              k % 2 ? 0xe9d8b4 : 0xd8c195,
            );
        }
      });
      break;
    case 'pouf':
      p.box(-w / 2, -d / 2, w / 2, d / 2, 0, h, { c: RUST, soft: 0.14 });
      break;
    case 'counter':
    case 'counter-coffee':
    case 'counter-plain':
    case 'sink':
    case 'hob':
    case 'island':
    case 'island-sink':
    case 'island-bowl':
      kitchen(p, w, d, h, art);
      break;
    case 'fridge':
      p.box(-w / 2, -d / 2, w / 2, d / 2, 0, h, {
        c: 0xb9bcbf,
        m: 'metal',
        front: (quad, u0, u1) => {
          quad(-0.01, 0.62, 0.01, h - 0.05, INK, 0.7);
          quad(u0 + 0.02, 0.6, u1 - 0.02, 0.625, INK, 0.7);
          for (const s of [-1, 1]) quad(s * 0.07 - 0.015, 0.95, s * 0.07 + 0.015, 1.65, 0x6f7276);
          quad(-0.3, 0.5, 0.3, 0.53, 0x6f7276);
          quad(-w * 0.36, 1.22, -w * 0.16, 1.52, BLACK);
          quad(-w * 0.33, 1.42, -w * 0.19, 1.48, 0x9fd8e6);
          // A drawing and a note under magnets.
          quad(0.16, 1.3, 0.36, 1.55, 0xfdfaf0);
          quad(0.2, 1.36, 0.27, 1.44, 0xd97a4a);
          quad(0.28, 1.4, 0.33, 1.5, 0x5f8f6a);
          quad(0.38, 1.12, 0.48, 1.24, 0xf2d873);
        },
      });
      break;
    case 'oven-tower':
      p.box(-w / 2, -d / 2, w / 2, d / 2, 0, h, {
        c: FACE,
        front: (quad, u0, u1) => {
          for (const [z0, z1] of [
            [0.72, 1.2],
            [1.25, 1.62],
          ] as const) {
            quad(u0 + 0.06, z0, u1 - 0.06, z1, BLACK);
            quad(u0 + 0.14, z0 + 0.06, u1 - 0.14, z1 - 0.13, 0x3a2c22);
            quad(u0 + 0.12, z1 - 0.09, u1 - 0.12, z1 - 0.06, 0xc9c9cc);
          }
          quad(u0, 0.68, u1, 0.695, INK, 0.5);
          quad(u0, 1.66, u1, 1.675, INK, 0.5);
          quad(-0.006, 1.68, 0.006, h - 0.02, INK, 0.5);
        },
      });
      break;
    case 'bed':
      bed(p, w, d);
      break;
    case 'wardrobe':
      p.box(-w / 2, -d / 2, w / 2, d / 2, 0, h, {
        c: OAK,
        m: 'wood',
        front: (quad, u0, u1, z0, z1) => {
          slats(Math.round(w / 0.09))(quad, u0, u1, z0 + 0.06, z1 - 0.06);
          quad(-0.012, 0.05, 0.012, h - 0.05, INK, 0.8);
          for (const s of [-1, 1]) quad(s * 0.07 - 0.014, 0.85, s * 0.07 + 0.014, 1.25, BRASS);
        },
      });
      break;
    case 'bench':
      for (const s of [-1, 1])
        p.box(s * (w / 2 - 0.16) - 0.04, -d / 2 + 0.05, s * (w / 2 - 0.16) + 0.04, d / 2 - 0.05, 0, h - 0.13, {
          c: BRASS,
          m: 'metal',
        });
      p.box(-w / 2, -d / 2, w / 2, d / 2, h - 0.15, h, { c: 0xd8c4a5, soft: 0.06 });
      break;
    case 'console':
      p.box(-w / 2, -d / 2, w / 2, d / 2, 0.12, h, { c: OAK, m: 'wood', front: slats(Math.round(w / 0.07)) });
      p.box(-w / 2 + 0.06, -d / 2 + 0.05, w / 2 - 0.06, d / 2 - 0.05, 0, 0.12, { c: BLACK });
      pot(
        p,
        -w * 0.3,
        0,
        h,
        [
          [0.06, 0],
          [0.12, 0.14],
          [0.04, 0.3],
          [0.05, 0.34],
        ],
        0xe9e2d4,
      );
      books(p, w * 0.08, 0, h, [0x3f5568, 0xd8c8ab, 0xb5633c]);
      pot(
        p,
        w * 0.34,
        0,
        h,
        [
          [0.05, 0],
          [0.09, 0.1],
          [0.07, 0.16],
        ],
        0x5a5650,
      );
      break;
    case 'bookcase': {
      const tones = [0xb5633c, 0x3f5568, 0x7d8c70, 0xe4d9c2, 0x8d6d55, 0x2f3d46, 0xc9a24a, 0xf2ece0];
      p.box(-w / 2, -d / 2, w / 2, d / 2, 0, h, {
        c: WALNUT,
        m: 'wood',
        front: (quad, u0, u1) => {
          const r = seeded(seed);
          const n = 5;
          const s = (h - 0.12) / n;
          for (let i = 0; i < n; i++) {
            const z = 0.08 + s * i;
            quad(u0 + 0.05, z, u1 - 0.05, z + s - 0.05, 0x2b1c12);
            quad(u0 + 0.05, z + s - 0.09, u1 - 0.05, z + s - 0.05, 0xffd99a, 0.75);
            let u = u0 + 0.07;
            const stop = i % 2 ? u1 - 0.34 : u1 - 0.1;
            while (u < stop) {
              const wd = 0.03 + r() * 0.035;
              quad(u, z, u + wd, z + s * (0.52 + r() * 0.25), tones[Math.floor(r() * tones.length)]!);
              u += wd + 0.006;
            }
            if (i % 2) {
              quad(u1 - 0.27, z, u1 - 0.13, z + s * 0.4, 0xd8c4a5);
              quad(u1 - 0.23, z + s * 0.4, u1 - 0.17, z + s * 0.55, 0xd8c4a5);
            }
          }
        },
      });
      break;
    }
    case 'desk':
      p.box(-w / 2, -d / 2, -w / 2 + 0.42, d / 2, 0, h - 0.05, { c: OAK, m: 'wood', front: drawers(3) });
      p.box(w / 2 - 0.05, -d / 2, w / 2, d / 2, 0, h - 0.05, { c: BLACK, m: 'metal' });
      p.box(-w / 2, -d / 2, w / 2, d / 2, h - 0.05, h, { c: OAK, m: 'wood' });
      p.box(-0.1, -d / 2 + 0.16, 0.06, -d / 2 + 0.26, h, h + 0.12, { c: BLACK });
      p.box(-0.38, -d / 2 + 0.17, 0.34, -d / 2 + 0.21, h + 0.1, h + 0.5, {
        c: BLACK,
        front: (quad, u0, u1, z0, z1) => {
          quad(u0 + 0.02, z0 + 0.02, u1 - 0.02, z1 - 0.02, 0x2a4f63);
          quad(u0 + 0.06, z0 + 0.2, u0 + 0.36, z1 - 0.06, 0x7fb7c4, 0.8);
          quad(u0 + 0.4, z0 + 0.08, u1 - 0.06, z1 - 0.12, 0xe7d4a6, 0.7);
        },
      });
      p.box(-0.28, 0.02, 0.16, 0.16, h, h + 0.02, { c: 0xe9e6df });
      books(p, w / 2 - 0.3, -0.06, h, [0x7d8c70, 0xb5633c]);
      break;
    case 'bath':
      p.shape(-w / 2, -d / 2, w / 2, d / 2, 0, h, () => {
        // A freestanding stone tub: an oval lip, its belly drawn in to the foot, and still water.
        const o = iso(0, 0, 0);
        const long = facing === 'e' || facing === 'w' ? -1 : 1;
        const oval = (z: number, k: number, grow = 0): P[] =>
          Array.from({ length: 40 }, (_, i) => {
            const a = (i / 40) * Math.PI * 2;
            const q = p.at(Math.cos(a) * (w / 2 - grow) * k, Math.sin(a) * (d / 2 - grow) * k);
            return iso(q.x, q.y, z);
          });
        void o;
        const [foot, mid, lip] = [oval(0, 0.72), oval(h * 0.5, 0.92), oval(h, 1)];
        for (const [lo, hi] of [
          [foot, mid],
          [mid, lip],
        ] as const)
          for (let i = 0; i < 40; i++) {
            const k = (i + 1) % 40;
            const [a, b] = [lo[i]!, lo[k]!];
            if ((b.x - a.x) * -1 < 0 === false && b.x === a.x) continue;
            const sun = 0.86 - 0.16 * ((a.x + b.x) / (w * 1.2)) * long * long;
            g.poly(flat([a, b, hi[k]!, hi[i]!])).fill(shade(0xf2eee6, sun));
          }
        g.poly(flat(lip)).fill(0xfaf8f3).stroke({ width: 0.025, color: INK, alpha: 0.6 });
        g.poly(flat(oval(h, 1, 0.07)))
          .fill(0xa8bcc0)
          .stroke({ width: 0.02, color: 0x8a8478, alpha: 0.7 });
        g.poly(flat(oval(h - 0.07, 0.94, 0.1))).fill(0x9fd0d6);
        for (const k of [0.6, 0.34])
          g.poly(flat(oval(h - 0.07, k))).stroke({ width: 0.014, color: 0xffffff, alpha: 0.5 });
      });
      break;
    case 'vanity':
      p.box(-w / 2, -d / 2, w / 2, d / 2, 0.22, h - 0.05, { c: WALNUT, m: 'wood', front: drawers(2) });
      p.box(-w / 2, -d / 2, w / 2, d / 2, h - 0.05, h, { c: MARBLE });
      for (const s of w > 1.3 ? [-1, 1] : [0]) {
        pot(
          p,
          s * w * 0.25,
          0.03,
          h,
          [
            [0.1, 0],
            [0.19, 0.11],
          ],
          0xfaf8f3,
        );
        p.box(s * w * 0.25 - 0.015, -d / 2 + 0.04, s * w * 0.25 + 0.015, -d / 2 + 0.07, h, h + 0.24, {
          c: BRASS,
          m: 'metal',
        });
      }
      break;
    case 'toilet':
      p.box(-w / 2 + 0.02, -d / 2, w / 2 - 0.02, -d / 2 + 0.17, 0, 0.8, { c: 0xe9e4da });
      p.box(-w / 2 + 0.05, -d / 2 + 0.17, w / 2 - 0.05, d / 2, 0.08, 0.38, { c: 0xfaf8f3, soft: 0.1 });
      p.box(-w / 2 + 0.03, -d / 2 + 0.17, w / 2 - 0.03, d / 2, 0.38, 0.43, { c: 0xffffff, soft: 0.02 });
      break;
    case 'piano':
      piano(p, w, d);
      break;
    case 'piano-stool':
      legs(p, w, d, h - 0.1, 0x1b1b20, 0.05, 0.03);
      p.box(-w / 2, -d / 2, w / 2, d / 2, h - 0.12, h, { c: 0x33333a, soft: 0.05 });
      break;
    case 'fig':
    case 'monstera':
    case 'snake-plant':
    case 'olive':
      planter(p, art, seed);
      break;
    case 'rug-living':
    case 'rug-bed':
    case 'rug-dining':
    case 'rug-hall':
      break;
  }
  p.done();
}

const ROUND: Partial<Record<HomeArt, number>> = {
  'dining-table': 0.6,
  'coffee-table': 0.55,
  'side-table': 0.2,
  'arc-lamp': 0.2,
  'floor-vase': 0.18,
  fig: 0.26,
  monstera: 0.26,
  'snake-plant': 0.24,
};

/** A rug, flat on the floor in plain metres: a bound edge, a woven field and a quiet pattern. */
export function drawHomeRug(g: Graphics, art: HomeArt, w: number, d: number): void {
  const [x0, y0] = [-w / 2, -d / 2];
  const r = seeded(Math.round(w * 17 + d * 5));
  if (art === 'rug-dining') {
    g.circle(0, 0, w / 2 + 0.05).fill({ color: 0x1c120a, alpha: 0.25 });
    g.circle(0, 0, w / 2).fill(0xcdbb9b);
    for (let k = 1; k < 18; k++)
      g.circle(0, 0, (w / 2) * (k / 18)).stroke({ width: 0.03, color: k % 2 ? 0xb39d78 : 0xe0d2b6, alpha: 0.55 });
    g.circle(0, 0, w / 2 - 0.1).stroke({ width: 0.07, color: 0x8d6d55, alpha: 0.8 });
    return;
  }
  const [field, line] =
    art === 'rug-living' ? [0xeae0ce, 0x9a8468] : art === 'rug-bed' ? [0xd9ccb7, 0x8f9a84] : [0xb9a487, 0x5f4a38];
  g.roundRect(x0 - 0.04, y0 - 0.02, w + 0.1, d + 0.1, 0.08).fill({ color: 0x1c120a, alpha: 0.25 });
  g.roundRect(x0, y0, w, d, 0.06)
    .fill(field)
    .stroke({ width: 0.05, color: shade(field, 0.72) });
  // The weave.
  for (let y = y0 + 0.08; y < -y0 - 0.05; y += 0.09)
    g.moveTo(x0 + 0.06, y)
      .lineTo(-x0 - 0.06, y)
      .stroke({ width: 0.03, color: r() < 0.5 ? 0xffffff : 0x6d5a42, alpha: 0.07 + r() * 0.06 });
  if (art === 'rug-living') {
    // Hand-drawn arcs crossing it.
    for (let i = 0; i < 6; i++) {
      const k = 0.5 + i * 0.34;
      g.arc(x0 + 0.2, y0 + d - 0.2, k, -Math.PI / 2, 0).stroke({ width: 0.045, color: line, alpha: 0.6 });
      g.moveTo(-x0 - 0.2 - k, y0 + 0.2)
        .arc(-x0 - 0.2, y0 + 0.2, k, Math.PI, Math.PI / 2, true)
        .stroke({ width: 0.045, color: line, alpha: 0.6 });
    }
  } else {
    for (const i of [0.16, 0.26])
      g.roundRect(x0 + i, y0 + i, w - i * 2, d - i * 2, 0.04).stroke({ width: 0.035, color: line, alpha: 0.7 });
    const n = Math.floor((w - 1) / 0.5);
    for (let i = 0; i < n; i++) {
      const [x, y] = [x0 + 0.5 + ((w - 1) * (i + 0.5)) / n, 0];
      g.poly([x - 0.2, y, x, y - 0.26, x + 0.2, y, x, y + 0.26]).stroke({ width: 0.035, color: line, alpha: 0.6 });
    }
  }
  // Fringe at both ends.
  for (let y = y0 + 0.06; y < -y0; y += 0.085)
    for (const s of [-1, 1])
      g.moveTo((s * w) / 2, y)
        .lineTo((s * w) / 2 + s * 0.09, y + 0.01)
        .stroke({ width: 0.02, color: shade(field, 0.92) });
}
