import { Container, Graphics, Matrix, Text } from 'pixi.js';
import { face, faceQuad, isoBlock, shade } from './iso-draw';
import { ISO_C, ISO_T, iso, isoBounds } from './projection';

/**
 * The buildings of Tokyo Streets (owner, 18/12/2026): rows of dark shopfronts along the back (north and west) walls, each with a lit shop front, a neon sign
 * board with Japanese lettering, a vertical blade sign, glowing windows, air-conditioning boxes, paper lanterns and overhead cables, and above them a dark city
 * with lit towers and red aircraft lights. Pure decoration drawn once in view space behind the actors: no bodies, no colliders. Deterministic.
 */
export type Side = 'north' | 'west';

export const NEON = {
  violet: 0xb06bff,
  pink: 0xff4fb0,
  cyan: 0x4fd8ff,
  amber: 0xffb36b,
  magenta: 0xe83fff,
  green: 0x7be0a0,
} as const;
/** Sign colours in the order they are dealt: mostly violet and pink (the street's palette), with a little of the others. */
const SIGN_COLOURS = [
  NEON.violet,
  NEON.pink,
  NEON.violet,
  NEON.cyan,
  NEON.pink,
  NEON.magenta,
  NEON.amber,
  NEON.violet,
  NEON.green,
  NEON.pink,
];

const SHOP_WORDS = [
  '居酒屋',
  'ラーメン',
  'カラオケ',
  '薬局',
  'バー',
  '焼肉',
  'ゲーム',
  '喫茶',
  '夜の街',
  'スナック',
  'ホテル',
  '寿司',
  '麺屋',
  '酒場',
];
const BLADE_WORDS = ['酒', '麺', '夜', '24', '宿', '湯', '焼', '飲'];
const FONT = '"Hiragino Sans", "Yu Gothic", "Meiryo", "Noto Sans CJK JP", "Noto Sans JP", sans-serif';

/** Small deterministic random generator. */
export function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

export interface SignNode {
  readonly node: Container;
  /** 0 = steady; above 0, how often it stutters. */
  readonly fault: number;
}

/** A sign's reflection on the wet road: which wall, where along it, its colour and how bright. */
export interface Reflection {
  readonly side: Side;
  readonly u0: number;
  readonly u1: number;
  readonly colour: number;
  readonly power: number;
  readonly sign: SignNode;
}

export interface Facades {
  readonly root: Container;
  readonly signs: SignNode[];
  readonly reflections: Reflection[];
  /** Where each shop door stands along its wall (metres from the corner): street furniture keeps clear of them. */
  readonly doors: { readonly side: Side; readonly u: number }[];
}

/** How far each side of a shop door (metres along the wall) and how far out from the wall (metres) must stay free of props. */
export const DOOR_CLEAR_ALONG_M = 1.3;
export const DOOR_CLEAR_OUT_M = 2.6;

type At = (u: number, v: number) => { x: number; y: number };

function wall(side: Side): At {
  return side === 'north' ? face.left(0) : face.right(0);
}

/**
 * Lettering on a wall: scaled to fit the box, centred in it, and laid on the wall's plane (a north-wall sign reads left to right on screen; a west-wall sign is
 * set so it reads the same way, which runs against the wall's own axis).
 */
function lettering(
  side: Side,
  text: string,
  colour: number,
  u0: number,
  v0: number,
  u1: number,
  v1: number,
  weight: '700' | '900' = '900',
): Text | null {
  // Lettering is drawn on a canvas: where there is none (the simulation run headless) the sign keeps its glowing panel and border only.
  if (typeof document === 'undefined') return null;
  const t = new Text({
    text,
    style: {
      fontFamily: FONT,
      fontSize: 72,
      fontWeight: weight,
      fill: 0xffffff,
      align: 'center',
      lineHeight: 76,
      dropShadow: { color: colour, alpha: 0.95, blur: 10, distance: 0, angle: 0 },
      padding: 12,
    },
    resolution: 2,
  });
  const tw = Math.max(1, t.width);
  const th = Math.max(1, t.height);
  const s = Math.min((u1 - u0) / tw, (v1 - v0) / th);
  const w = tw * s;
  const h = th * s;
  const uc = (u0 + u1) / 2;
  const top = (v0 + v1) / 2 + h / 2;
  if (side === 'north') {
    const p = iso(uc - w / 2, 0, top);
    t.setFromMatrix(new Matrix(ISO_C * s, ISO_C * ISO_T * s, 0, s, p.x, p.y));
  } else {
    const p = iso(0, uc + w / 2, top);
    t.setFromMatrix(new Matrix(ISO_C * s, -ISO_C * ISO_T * s, 0, s, p.x, p.y));
  }
  return t;
}

/** A neon sign: its halo, a dark panel with a glowing border, and the lettering. The whole node flickers together. */
function sign(
  side: Side,
  text: string,
  colour: number,
  u0: number,
  v0: number,
  u1: number,
  v1: number,
  fault: number,
): SignNode {
  const at = wall(side);
  const node = new Container();
  const g = new Graphics();
  faceQuad(g, at, u0 - 0.35, v0 - 0.3, u1 + 0.35, v1 + 0.3).fill({ color: colour, alpha: 0.07 });
  faceQuad(g, at, u0 - 0.16, v0 - 0.14, u1 + 0.16, v1 + 0.14).fill({ color: colour, alpha: 0.14 });
  faceQuad(g, at, u0, v0, u1, v1).fill({ color: 0x0b0716, alpha: 0.96 });
  faceQuad(g, at, u0 + 0.05, v0 + 0.05, u1 - 0.05, v1 - 0.05).fill({ color: colour, alpha: 0.1 });
  const edge = [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)].flatMap((p) => [p.x, p.y]);
  g.poly(edge).stroke({ width: 0.07, color: colour, alpha: 0.35 });
  g.poly(edge).stroke({ width: 0.03, color: shade(colour, 1.25), alpha: 0.95 });
  node.addChild(g);
  const letters = lettering(side, text, colour, u0 + 0.14, v0 + 0.1, u1 - 0.14, v1 - 0.1);
  if (letters) node.addChild(letters);
  return { node, fault };
}

/** One side's row of buildings. */
function buildWall(
  side: Side,
  length: number,
  seed: number,
  signs: SignNode[],
  reflections: Reflection[],
  root: Container,
  doors: { side: Side; u: number }[],
): void {
  const r = rng(seed);
  const at = wall(side);
  const g = new Graphics();
  root.addChild(g);
  const tones = [0x1a1430, 0x20183a, 0x171230, 0x241a40, 0x1c1736];
  let u = 0;
  let k = 0;
  while (u < length - 0.5) {
    const span = Math.min(length - u, 4.2 + r() * 3);
    const u0 = u;
    const u1 = u + span;
    const top = 9 + r() * 7;
    const tone = tones[Math.floor(r() * tones.length)]!;
    faceQuad(g, at, u0, 0, u1, top).fill(tone);
    faceQuad(g, at, u0, 0, u0 + 0.08, top).fill(shade(tone, 0.55));
    faceQuad(g, at, u0, top - 0.3, u1, top).fill(shade(tone, 1.25));
    // A faint violet wash climbing from the street's lights.
    faceQuad(g, at, u0, 0, u1, 4.5).fill({ color: NEON.violet, alpha: 0.05 });
    faceQuad(g, at, u0, 0, u1, 2).fill({ color: NEON.pink, alpha: 0.04 });

    // The shop: a dark frame, a glowing interior behind glass, a door and, now and then, a closed roller shutter.
    faceQuad(g, at, u0 + 0.3, 0, u1 - 0.3, 3.2).fill(0x0d0a18);
    const shutter = r() < 0.22;
    if (shutter) {
      faceQuad(g, at, u0 + 0.4, 0.1, u1 - 0.4, 3.0).fill(0x3a3450);
      for (let z = 0.25; z < 3.0; z += 0.17)
        faceQuad(g, at, u0 + 0.4, z, u1 - 0.4, z + 0.03).fill({ color: 0x151222, alpha: 0.8 });
    } else {
      // The glow inside: deep amber, rose, violet or teal, kept dark enough that the signs stay the brightest things on the wall.
      const warm = [0xc98a46, 0xc2468a, 0x7a4ad8, 0x2f9aa8][Math.floor(r() * 4)]!;
      faceQuad(g, at, u0 + 0.4, 0.15, u1 - 0.4, 3.0).fill({ color: warm, alpha: 0.78 });
      faceQuad(g, at, u0 + 0.4, 1.7, u1 - 0.4, 3.0).fill({ color: 0x000000, alpha: 0.22 });
      faceQuad(g, at, u0 + 0.4, 0.15, u1 - 0.4, 0.9).fill({ color: 0xffffff, alpha: 0.08 });
      const mid = (u0 + u1) / 2;
      doors.push({ side, u: mid });
      faceQuad(g, at, mid - 0.45, 0.15, mid + 0.45, 2.5).fill(shade(warm, 0.5));
      for (let m = u0 + 0.4; m <= u1 - 0.35; m += (span - 0.8) / 3)
        faceQuad(g, at, m - 0.03, 0.15, m + 0.03, 3.0).fill(0x0d0a18);
      // Short curtains (noren) over the door, and a few figures' worth of shelves behind the glass.
      for (let c = 0; c < 4; c++)
        faceQuad(g, at, mid - 0.4 + c * 0.2, 1.8, mid - 0.24 + c * 0.2, 2.5).fill({
          color: [0x7a1f3a, 0x2f3f7a][k % 2]!,
          alpha: 0.95,
        });
      for (let z = 0.8; z < 2.6; z += 0.55)
        faceQuad(g, at, u0 + 0.5, z, mid - 0.55, z + 0.05).fill({ color: 0x3a2a40, alpha: 0.7 });
    }
    // An awning above the glass.
    faceQuad(g, at, u0 + 0.25, 3.0, u1 - 0.25, 3.25).fill([0x5a1730, 0x1d2f6a, 0x4a1a5c][k % 3]!);
    for (let a = u0 + 0.25; a < u1 - 0.3; a += 0.5)
      faceQuad(g, at, a, 3.0, a + 0.25, 3.25).fill({ color: 0xffffff, alpha: 0.08 });

    // The sign board over the shop.
    const colour = SIGN_COLOURS[(k * 3 + Math.floor(r() * 4)) % SIGN_COLOURS.length]!;
    const word = SHOP_WORDS[(k * 5 + Math.floor(r() * 3)) % SHOP_WORDS.length]!;
    const s = sign(side, word, colour, u0 + 0.5, 3.4, u1 - 0.5, 4.6, r() < 0.3 ? 1 : 0);
    signs.push(s);
    reflections.push({ side, u0: u0 + 0.7, u1: u1 - 0.7, colour, power: 0.9, sign: s });

    // A vertical blade sign standing out from the wall.
    if (span > 4.6 && r() < 0.75) {
      const bu = r() < 0.5 ? u0 + 0.55 : u1 - 1.45;
      const bc = SIGN_COLOURS[(k * 2 + 5) % SIGN_COLOURS.length]!;
      const bt = BLADE_WORDS[(k + 3) % BLADE_WORDS.length]!.split('').join('\n');
      const b = sign(side, bt, bc, bu, 5.0, bu + 0.9, 8.4, r() < 0.35 ? 1 : 0);
      signs.push(b);
      reflections.push({ side, u0: bu, u1: bu + 0.9, colour: bc, power: 0.55, sign: b });
    }

    // Windows in rows up the building: a few lit warm, pink or violet, the rest dark glass.
    const cols = Math.max(2, Math.floor((span - 0.6) / 1.3));
    const cw = (span - 0.6) / cols;
    for (let z = 5.2; z < top - 1.2; z += 1.6) {
      for (let c = 0; c < cols; c++) {
        const wu = u0 + 0.3 + c * cw + 0.18;
        const lit = r() < 0.3;
        const wc = lit ? [0xd9a050, 0xd8509a, 0x9a70f0, 0x48b8d0][Math.floor(r() * 4)]! : 0x120e24;
        faceQuad(g, at, wu, z, wu + cw - 0.36, z + 1.0).fill({ color: wc, alpha: lit ? 0.8 : 0.95 });
        if (lit) faceQuad(g, at, wu - 0.06, z - 0.06, wu + cw - 0.3, z + 1.06).fill({ color: wc, alpha: 0.1 });
        faceQuad(g, at, wu, z - 0.07, wu + cw - 0.36, z).fill(shade(tone, 1.5));
        if (r() < 0.12) faceQuad(g, at, wu + 0.1, z - 0.4, wu + cw - 0.5, z - 0.08).fill(0x4a4660); // an air-conditioning box
      }
    }
    // A pipe down the building's edge.
    faceQuad(g, at, u1 - 0.22, 0, u1 - 0.16, top).fill({ color: 0x08060f, alpha: 0.8 });

    // A bright rooftop sign on some buildings.
    if (r() < 0.4 && span > 4.4) {
      const rc = SIGN_COLOURS[(k * 7 + 1) % SIGN_COLOURS.length]!;
      const rs = sign(
        side,
        ['ホテル', 'BAR', 'カラオケ', 'HOTEL'][k % 4]!,
        rc,
        u0 + 0.7,
        top + 0.5,
        u1 - 0.7,
        top + 1.9,
        r() < 0.4 ? 1 : 0,
      );
      signs.push(rs);
      faceQuad(g, at, u0 + 1.0, top, u0 + 1.08, top + 0.5).fill(0x08060f);
      faceQuad(g, at, u1 - 1.08, top, u1 - 1.0, top + 0.5).fill(0x08060f);
    }

    // Paper lanterns by the door of some shops.
    if (!shutter && r() < 0.6) {
      for (const lu of [u0 + 0.55, u1 - 0.55]) {
        const p = at(lu, 2.85);
        g.ellipse(p.x, p.y, 0.5, 0.5).fill({ color: 0xff4a4a, alpha: 0.1 });
        g.ellipse(p.x, p.y, 0.2, 0.26).fill(0xe6323a);
        g.ellipse(p.x, p.y, 0.2, 0.26).stroke({ width: 0.015, color: 0x6a1018 });
        g.moveTo(p.x - 0.19, p.y)
          .lineTo(p.x + 0.19, p.y)
          .stroke({ width: 0.012, color: 0x6a1018, alpha: 0.7 });
      }
    }
    u += span + 0.12;
    k++;
  }

  // Overhead cables strung between poles along the wall, sagging, with a few hanging pennants.
  const cables = new Graphics();
  const plane = (a: number, z: number) => (side === 'north' ? iso(a, 0.35, z) : iso(0.35, a, z));
  for (let pole = 2; pole < length; pole += 9) {
    const base = plane(pole, 0);
    const head = plane(pole, 7);
    cables.moveTo(base.x, base.y).lineTo(head.x, head.y).stroke({ width: 0.06, color: 0x07050e, alpha: 0.9 });
    for (const dz of [0, 0.35, 0.7]) {
      const a = plane(pole, 6.9 - dz);
      cables.moveTo(a.x, a.y);
      for (let t = 1; t <= 12; t++) {
        const p = plane(pole + (9 * t) / 12, 6.9 - dz - 0.55 * Math.sin((Math.PI * t) / 12));
        cables.lineTo(p.x, p.y);
      }
      cables.stroke({ width: 0.025, color: 0x0a0814, alpha: 0.9 });
    }
  }
  root.addChild(cables);
}

/** Dark towers and a hazy glow beyond the back walls, and low roofs beyond the front: the city carrying on past the street. */
export function buildBackdrop(w: number, h: number): Container {
  const root = new Container();
  root.label = 'tokyo-backdrop';
  const r = rng(77);
  const m = 60;
  const b = isoBounds(-m, -m, w + m, h + m, -2, 70);
  const sky = new Graphics();
  const stops = [0x03020f, 0x0a0620, 0x170a36, 0x2a0f4c, 0x3d1560, 0x261240];
  const bands = 28;
  const bh = (b.maxY - b.minY) / bands;
  for (let i = 0; i < bands; i++) {
    const t = (i / (bands - 1)) * (stops.length - 1);
    const kk = Math.min(stops.length - 2, Math.floor(t));
    const f = t - kk;
    const a = stops[kk]!;
    const c = stops[kk + 1]!;
    const mix = (s: number) => Math.round(((a >> s) & 255) * (1 - f) + ((c >> s) & 255) * f);
    sky.rect(b.minX, b.minY + i * bh, b.maxX - b.minX, bh + 0.05).fill((mix(16) << 16) | (mix(8) << 8) | mix(0));
  }
  root.addChild(sky);
  // The glow of the city on the low cloud.
  const glow = new Graphics();
  const horizon = iso(w / 2, -20, 12);
  for (const [rad, a] of [
    [34, 0.05],
    [24, 0.06],
    [15, 0.08],
    [8, 0.1],
  ] as const)
    glow.ellipse(horizon.x, horizon.y, rad * 1.8, rad * 0.8).fill({ color: NEON.pink, alpha: a });
  root.addChild(glow);

  const g = new Graphics();
  const towerTones = [0x0e0a22, 0x120c2a, 0x0b081c, 0x15102e];
  // Rows of towers beyond the back walls.
  for (const row of [-9, -17, -26]) {
    const haze = row === -9 ? 1 : row === -17 ? 1.15 : 1.35;
    for (const north of [true, false]) {
      let u = north ? -22 : row - 4;
      const end = (north ? w : h) + 24;
      while (u < end) {
        const span = 3.5 + r() * 5;
        const height = 18 + r() * 26;
        const tone = shade(towerTones[Math.floor(r() * towerTones.length)]!, haze);
        const depth = 5 + r() * 2;
        const [x0, y0, x1, y1] = north ? [u, row, u + span, row + depth] : [row, u, row + depth, u + span];
        isoBlock(g, x0, y0, x1, y1, -2, height, { colour: tone, top: shade(tone, 1.4), edge: 0.2 });
        // Lit bands on both faces.
        for (let z = 2; z < height - 1; z += 1.9) {
          for (const [at, a0, a1] of [
            [face.left(y1), x0, x1],
            [face.right(x1), y0, y1],
          ] as const) {
            if (r() < 0.45) continue;
            const s0 = a0 + 0.4 + r() * (a1 - a0 - 1.6);
            const c = r() < 0.7 ? 0xffd9a0 : r() < 0.5 ? NEON.pink : NEON.violet;
            faceQuad(g, at, s0, z, s0 + 0.5 + r() * 0.9, z + 0.5).fill({ color: c, alpha: 0.55 + r() * 0.3 });
          }
        }
        if (height > 36 || r() < 0.2) {
          const lamp = iso((x0 + x1) / 2, (y0 + y1) / 2, height + 1.4);
          g.rect(lamp.x - 0.02, lamp.y, 0.04, 1.4).fill(0x08060f);
          g.circle(lamp.x, lamp.y, 0.35).fill({ color: 0xff3a3a, alpha: 0.2 });
          g.circle(lamp.x, lamp.y, 0.09).fill(0xff6a6a);
        }
        u += span + 0.6 + r() * 1.4;
      }
    }
  }
  // Low roofs beyond the south and east edges, with a lit window or two, so the street does not end against nothing.
  for (const south of [true, false]) {
    let u = -10;
    const end = (south ? w : h) + 14;
    while (u < end) {
      const span = 3 + r() * 4;
      const height = 1.6 + r() * 2;
      const tone = shade(towerTones[Math.floor(r() * towerTones.length)]!, 0.75);
      const [x0, y0, x1, y1] = south ? [u, h + 12, u + span, h + 17] : [w + 12, u, w + 17, u + span];
      isoBlock(g, x0, y0, x1, y1, -2, height, { colour: tone, top: shade(tone, 1.5), edge: 0.2 });
      const at = south ? face.left(y1) : face.right(x1);
      const a0 = south ? x0 : y0;
      const a1 = south ? x1 : y1;
      for (let s = a0 + 0.5; s < a1 - 0.8; s += 1.1) {
        if (r() < 0.5)
          faceQuad(g, at, s, 0.8, s + 0.6, 1.6).fill({ color: r() < 0.6 ? 0xffd9a0 : NEON.violet, alpha: 0.7 });
      }
      u += span + 0.8;
    }
  }
  root.addChild(g);
  return root;
}

/** Both rows of buildings. */
export function buildFacades(w: number, h: number): Facades {
  const root = new Container();
  root.label = 'tokyo-facades';
  const signs: SignNode[] = [];
  const reflections: Reflection[] = [];
  const north = new Container();
  const west = new Container();
  root.addChild(north, west);
  const doors: { side: Side; u: number }[] = [];
  buildWall('north', w, 11, signs, reflections, north, doors);
  buildWall('west', h, 29, signs, reflections, west, doors);
  for (const s of signs) (s.node.parent ?? root).addChild(s.node);
  return { root, signs, reflections, doors };
}
