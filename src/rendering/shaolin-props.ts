import type { Graphics } from 'pixi.js';
import type { PropKindId } from '../data/objects/props';
import { drawBlossomTree, drawTrainedPine } from './foliage';
import { face, faceQuad, isoBlock, isoCylinder, shade } from './iso-draw';
import { iso } from './projection';
import { GOLD, GREEN_TILE, RED_POST, redLantern } from './shaolin-buildings';
import { drawBoulder } from './shaolin-view';

/** What stands in the Shaolin Training Garden (owner, 26/12/2026), each drawn round its own centre in the arena's projection. */
const WOOD = 0x8a5a34;
const DARK_WOOD = 0x5e3a22;
const STONE = 0xa39e92;
const INK = 0x1d1712;

type P = { x: number; y: number };

/** A round bar between two points in space, shaded along its lower side. */
function bar(g: Graphics, a: P, b: P, width: number, colour: number): void {
  for (const [w, c, dy] of [
    [width * 1.25, shade(colour, 0.4), 0.01],
    [width, colour, 0],
    [width * 0.34, shade(colour, 1.6), -width * 0.24],
  ] as const)
    g.moveTo(a.x, a.y + dy)
      .lineTo(b.x, b.y + dy)
      .stroke({ width: w, color: c, cap: 'round' });
}

/** A guardian lion sitting on its plinth, facing the courtyard; `side` mirrors it. */
function lion(g: Graphics, z: number, side: number): void {
  const o = iso(0, 0, z);
  const s = side;
  const el = (x: number, y: number, rx: number, ry: number, k: number): void => {
    g.ellipse(o.x + x * s, o.y - y, rx, ry)
      .fill(shade(0xaaa496, k))
      .stroke({ width: 0.025, color: 0x2c2a25, alpha: 0.7 });
  };
  el(0.2, 0.2, 0.34, 0.24, 0.72); // haunch
  el(0.08, 0.42, 0.26, 0.36, 0.9); // back
  el(-0.14, 0.12, 0.1, 0.24, 1.02); // forelegs
  el(0.1, 0.1, 0.1, 0.2, 0.85);
  el(-0.17, -0.06, 0.13, 0.07, 1.1);
  g.circle(o.x + 0.12 * s, o.y + 0.03, 0.12)
    .fill(0x8f897b)
    .stroke({ width: 0.02, color: 0x2c2a25 }); // the ball under its paw
  el(-0.06, 0.52, 0.22, 0.26, 1.1); // chest
  for (let i = 0; i < 11; i++) {
    // Mane: tight stone curls round the head.
    const a = (i / 11) * Math.PI * 2;
    el(-0.05 + Math.cos(a) * 0.23, 0.82 + Math.sin(a) * 0.21, 0.1, 0.09, 0.78 + 0.2 * Math.max(0, Math.sin(a)));
  }
  el(-0.08, 0.82, 0.21, 0.19, 1.16);
  el(-0.13, 0.74, 0.14, 0.09, 1.24); // muzzle
  g.moveTo(o.x - 0.24 * s, o.y - 0.7)
    .quadraticCurveTo(o.x - 0.13 * s, o.y - 0.64, o.x - 0.02 * s, o.y - 0.7)
    .stroke({ width: 0.035, color: 0x2c2a25, cap: 'round' });
  for (const x of [-0.18, -0.03]) g.circle(o.x + x * s, o.y - 0.87, 0.026).fill(0x23211d);
  g.ellipse(o.x - 0.13 * s, o.y - 0.79, 0.045, 0.028).fill(0x4c483f);
}

export function drawShaolinProp(g: Graphics, kind: PropKindId, w: number, d: number, h: number, seed: number): void {
  const [x0, y0, x1, y1] = [-w / 2, -d / 2, w / 2, d / 2];
  switch (kind) {
    case 'stone-parapet': {
      // A gently arched balustrade: posts with rounded caps, panels between them and a rail that rises to the middle.
      const n = Math.max(2, Math.round(w / 1.2));
      const top = (u: number): number => h * (0.72 + 0.28 * Math.sin(((u - x0) / w) * Math.PI));
      isoBlock(g, x0, y0, x1, y1, 0, 0.16, { colour: 0x8f897b });
      const f = face.left(y1 - 0.06);
      for (let i = 0; i < n; i++) {
        const [a, b] = [x0 + (w * i) / n, x0 + (w * (i + 1)) / n];
        const pts = [f(a, 0.16), f(b, 0.16), f(b, top(b) - 0.08), f(a, top(a) - 0.08)];
        g.poly(pts.flatMap((p) => [p.x, p.y]))
          .fill(shade(STONE, 0.98))
          .stroke({ width: 0.025, color: 0x3a372f, alpha: 0.6 });
        const c = f((a + b) / 2, (0.16 + top((a + b) / 2)) / 2);
        g.circle(c.x, c.y, 0.14).stroke({ width: 0.035, color: 0x6d685c });
      }
      for (let i = 0; i < n; i++) {
        const [a, b] = [x0 + (w * i) / n, x0 + (w * (i + 1)) / n];
        bar(g, iso(a, 0, top(a)), iso(b, 0, top(b)), 0.15, 0xbab4a4);
      }
      for (let i = 0; i <= n; i++) {
        const u = x0 + (w * i) / n;
        isoCylinder(g, u, 0, 0, 0.13, top(u) + 0.1, 0xaea898);
        const p = iso(u, 0, top(u) + 0.2);
        g.circle(p.x, p.y, 0.13).fill(0xc2bcab).stroke({ width: 0.025, color: 0x3a372f });
        g.circle(p.x - 0.04, p.y - 0.04, 0.045).fill({ color: 0xffffff, alpha: 0.4 });
      }
      break;
    }
    case 'scholar-rock': {
      const o = iso(0, 0);
      drawBoulder(g, o.x + 0.42, o.y - 0.02, 0.62, h * 0.72, seed + 1, 0x8b8e88);
      drawBoulder(g, o.x - 0.22, o.y + 0.02, 0.78, h, seed, 0x9a9a92);
      drawBoulder(g, o.x + 0.2, o.y + 0.22, 0.42, h * 0.38, seed + 2, 0x7f837d);
      break;
    }
    case 'guardian-lion': {
      isoBlock(g, x0, y0, x1, y1, 0, 0.16, { colour: 0x8f897b });
      isoBlock(g, x0 + 0.09, y0 + 0.09, x1 - 0.09, y1 - 0.09, 0.16, 0.66, { colour: STONE });
      for (const at of [face.left(y1 - 0.09), face.right(x1 - 0.09)])
        faceQuad(g, at, -0.32, 0.25, 0.32, 0.57).stroke({ width: 0.04, color: 0x726d60 });
      isoBlock(g, x0 + 0.02, y0 + 0.02, x1 - 0.02, y1 - 0.02, 0.66, 0.78, { colour: 0xb5afa0 });
      lion(g, 0.85, seed % 2 ? 1 : -1);
      break;
    }
    case 'incense-burner': {
      const bronze = 0x7d6236;
      isoCylinder(g, 0, 0, 0, 0.55, 0.14, 0x8f897b);
      for (const [x, y] of [
        [-0.28, 0.1],
        [0.28, 0.1],
        [0.02, 0.32],
      ] as const)
        isoCylinder(g, x, y, 0.14, 0.09, 0.3, shade(bronze, 0.8));
      isoCylinder(g, 0, 0, 0.36, 0.4, 0.2, shade(bronze, 0.85));
      isoCylinder(g, 0, 0, 0.5, 0.5, 0.42, bronze);
      isoCylinder(g, 0, 0, 0.92, 0.54, 0.08, 0xa8874c);
      for (const s of [-1, 1]) {
        const p = iso(s * 0.38, -s * 0.38, 0.98);
        g.moveTo(p.x, p.y)
          .quadraticCurveTo(p.x + s * 0.28, p.y - 0.08, p.x + s * 0.12, p.y - 0.36)
          .stroke({ width: 0.1, color: 0x4f3c1e, cap: 'round' });
        g.moveTo(p.x, p.y)
          .quadraticCurveTo(p.x + s * 0.28, p.y - 0.08, p.x + s * 0.12, p.y - 0.36)
          .stroke({ width: 0.055, color: 0xb0904f, cap: 'round' });
      }
      const ash = iso(0, 0, 1);
      g.ellipse(ash.x, ash.y, 0.42, 0.2).fill(0xb9ac98);
      for (let i = 0; i < 9; i++) {
        const x = ash.x - 0.26 + i * 0.065;
        const y = ash.y + Math.sin(i * 2.3) * 0.08;
        g.moveTo(x, y)
          .lineTo(x + 0.01, y - 0.34)
          .stroke({ width: 0.022, color: 0x9a3020 });
        g.circle(x + 0.01, y - 0.35, 0.02).fill(0xff9a3c);
      }
      const f = iso(0.36, 0.36, 0.7);
      g.circle(f.x, f.y - 0.02, 0.12).stroke({ width: 0.03, color: 0xd1ab62 });
      break;
    }
    case 'lantern-post': {
      isoBlock(g, -0.24, -0.24, 0.24, 0.24, 0, 0.28, { colour: 0x8f897b });
      isoCylinder(g, 0, 0, 0.28, 0.1, h - 0.5, RED_POST);
      for (const z of [0.5, h - 0.8]) isoCylinder(g, 0, 0, z, 0.115, 0.07, GOLD);
      const [a, b] = [iso(-0.62, 0.62, h - 0.34), iso(0.62, -0.62, h - 0.34)];
      bar(g, a, b, 0.1, RED_POST);
      for (const p of [a, b]) {
        g.moveTo(p.x, p.y)
          .quadraticCurveTo(p.x + Math.sign(p.x) * 0.16, p.y, p.x + Math.sign(p.x) * 0.2, p.y - 0.17)
          .stroke({ width: 0.08, color: GOLD, cap: 'round' });
        redLantern(g, p.x, p.y + 0.24, 1.15);
      }
      const cap = iso(0, 0, h - 0.12);
      g.poly([cap.x - 0.24, cap.y, cap.x, cap.y - 0.2, cap.x + 0.24, cap.y])
        .fill(GREEN_TILE)
        .stroke({ width: 0.025, color: INK });
      g.circle(cap.x, cap.y - 0.23, 0.055).fill(GOLD);
      break;
    }
    case 'stone-lantern': {
      isoBlock(g, x0, y0, x1, y1, 0, 0.14, { colour: 0x8f897b });
      isoCylinder(g, 0, 0, 0.14, 0.15, 0.5, STONE);
      isoBlock(g, -0.27, -0.27, 0.27, 0.27, 0.64, 0.74, { colour: 0xb5afa0 });
      isoBlock(g, -0.2, -0.2, 0.2, 0.2, 0.74, 1.08, { colour: STONE });
      for (const at of [face.left(0.2), face.right(0.2)]) {
        faceQuad(g, at, -0.11, 0.8, 0.11, 1.02).fill(0xffc873);
        faceQuad(g, at, -0.05, 0.84, 0.05, 0.98).fill(0xfff2c4);
        faceQuad(g, at, -0.015, 0.8, 0.015, 1.02).fill(0x5d584d);
      }
      const e = iso(0, 0, 1.08);
      g.moveTo(e.x - 0.5, e.y - 0.1)
        .quadraticCurveTo(e.x - 0.2, e.y - 0.02, e.x, e.y + 0.18)
        .quadraticCurveTo(e.x + 0.2, e.y - 0.02, e.x + 0.5, e.y - 0.1)
        .quadraticCurveTo(e.x + 0.14, e.y - 0.16, e.x, e.y - 0.36)
        .quadraticCurveTo(e.x - 0.14, e.y - 0.16, e.x - 0.5, e.y - 0.1)
        .fill(0xada797)
        .stroke({ width: 0.03, color: 0x2c2a25 });
      g.poly([e.x, e.y + 0.18, e.x + 0.5, e.y - 0.1, e.x, e.y - 0.36]).fill({ color: 0x2a2822, alpha: 0.28 });
      g.circle(e.x, e.y - 0.4, 0.07)
        .fill(0xbcb6a6)
        .stroke({ width: 0.02, color: 0x2c2a25 });
      break;
    }
    case 'bonsai': {
      isoBlock(g, x0 + 0.1, y0 + 0.12, x0 + 0.34, y1 - 0.12, 0, 0.42, { colour: 0x8f897b });
      isoBlock(g, x1 - 0.34, y0 + 0.12, x1 - 0.1, y1 - 0.12, 0, 0.42, { colour: 0x8f897b });
      isoBlock(g, x0, y0, x1, y1, 0.42, 0.54, { colour: 0xb5afa0 });
      isoBlock(g, -0.36, -0.22, 0.36, 0.22, 0.54, 0.72, { colour: 0x2f5a78 });
      const p = iso(0, 0, 0.74);
      g.ellipse(p.x, p.y, 0.36, 0.17).fill(0x5d7a3a);
      drawTrainedPine(g, p.x, p.y, 0.95, seed);
      break;
    }
    case 'blossom-tree':
      drawBlossomTree(g, h, seed);
      break;
    case 'wing-chun-dummy': {
      // The training stand's two uprights and slats, then the trunk with three arms and a bent leg.
      isoBlock(g, -0.72, -0.2, -0.56, -0.04, 0, h + 0.05, { colour: DARK_WOOD });
      isoBlock(g, 0.56, -0.2, 0.72, -0.04, 0, h + 0.05, { colour: DARK_WOOD });
      for (const z of [0.42, 1.32]) isoBlock(g, -0.8, -0.16, 0.8, -0.08, z, z + 0.1, { colour: 0x74492b });
      isoCylinder(g, 0, 0.04, 0.12, 0.17, h - 0.16, WOOD);
      for (const z of [0.5, 1.02, h - 0.2]) isoCylinder(g, 0, 0.04, z, 0.176, 0.035, 0x5a3820);
      const arm = (dx: number, z: number, len: number, up: number): void =>
        bar(g, iso(dx, 0.16, z), iso(dx * 3.4, 0.16 + len, z + up), 0.085, 0xb07a48);
      arm(-0.1, 1.38, 0.62, 0.06);
      arm(0.1, 1.38, 0.62, 0.06);
      arm(0, 1.02, 0.66, 0);
      const knee = iso(0.02, 0.62, 0.62);
      bar(g, iso(0, 0.16, 0.66), knee, 0.1, 0xa66f3f);
      bar(g, knee, iso(0.02, 0.8, 0.04), 0.1, 0xa66f3f);
      break;
    }
    case 'weapon-rack': {
      // Two trestles and two rails; staffs, spears, a halberd and broadswords leaning in a row.
      const long = w >= d;
      const at = (u: number, v: number, z: number): P => (long ? iso(u, v, z) : iso(v, u, z));
      const half = Math.max(w, d) / 2;
      const post = (u: number): void =>
        long
          ? void isoBlock(g, u - 0.07, y0 + 0.05, u + 0.07, y1 - 0.05, 0, 1.15, { colour: DARK_WOOD })
          : void isoBlock(g, x0 + 0.05, u - 0.07, x1 - 0.05, u + 0.07, 0, 1.15, { colour: DARK_WOOD });
      post(-half + 0.1);
      bar(g, at(-half + 0.05, 0, 0.35), at(half - 0.05, 0, 0.35), 0.09, RED_POST);
      const n = 7;
      for (let i = 0; i < n; i++) {
        const u = -half + 0.3 + ((half * 2 - 0.6) * i) / (n - 1);
        const [foot, tip] = [at(u, 0.14, 0.04), at(u, -0.1, h - 0.05 + (i % 2) * 0.22)];
        const blade = [0, 1, 2, 0, 3, 1, 0][i]!;
        bar(g, foot, tip, 0.055, blade === 0 ? 0xb98a55 : [0x7a4a2a, 0x8e2f22, 0x5a3a24][i % 3]!);
        if (blade === 1) {
          g.poly([tip.x - 0.06, tip.y, tip.x, tip.y - 0.34, tip.x + 0.06, tip.y])
            .fill(0xd6dbdc)
            .stroke({ width: 0.018, color: INK });
          g.moveTo(tip.x, tip.y)
            .lineTo(tip.x - 0.08, tip.y + 0.2)
            .lineTo(tip.x + 0.07, tip.y + 0.2)
            .fill(0xc8281c);
        } else if (blade === 2) {
          g.moveTo(tip.x, tip.y + 0.12)
            .quadraticCurveTo(tip.x + 0.34, tip.y - 0.06, tip.x + 0.1, tip.y - 0.5)
            .quadraticCurveTo(tip.x + 0.02, tip.y - 0.2, tip.x - 0.03, tip.y + 0.04)
            .fill(0xd6dbdc)
            .stroke({ width: 0.018, color: INK });
        } else if (blade === 3) {
          g.ellipse(tip.x, tip.y - 0.02, 0.13, 0.13)
            .fill(0xb08a3c)
            .stroke({ width: 0.02, color: INK });
        } else g.circle(tip.x, tip.y, 0.04).fill(GOLD);
      }
      bar(g, at(-half + 0.05, 0.06, 1.02), at(half - 0.05, 0.06, 1.02), 0.1, RED_POST);
      post(half - 0.1);
      break;
    }
    case 'training-post': {
      isoCylinder(g, 0, 0, 0, 0.2, 0.08, 0x7a6242);
      isoCylinder(g, 0, 0, 0.06, 0.155, h - 0.06, WOOD);
      const t = iso(0, 0, h);
      for (const k of [0.1, 0.06])
        g.ellipse(t.x, t.y, k, k * 0.5).stroke({ width: 0.012, color: 0x5a3820, alpha: 0.7 });
      isoCylinder(g, 0, 0, h * 0.45, 0.163, 0.1, 0xc9b184);
      break;
    }
    case 'stone-platform': {
      isoBlock(g, x0 - 0.1, y0 - 0.1, x1 + 0.1, y1 + 0.1, 0, 0.14, { colour: 0x8f897b });
      isoBlock(g, x0, y0, x1, y1, 0.14, h, { colour: STONE });
      const top = face.top(h);
      faceQuad(g, top, x0 + 0.22, y0 + 0.22, x1 - 0.22, y1 - 0.22).stroke({ width: 0.06, color: 0x6d685c });
      for (const x of [-0.72, 0.72]) {
        const [a, b] = [top(x, y0 + 0.22), top(x, y1 - 0.22)];
        g.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ width: 0.03, color: 0x6d685c, alpha: 0.8 });
      }
      const f = face.left(y1);
      for (let u = x0 + 0.15; u < x1 - 0.6; u += 0.85)
        faceQuad(g, f, u, 0.2, u + 0.7, h - 0.07).stroke({ width: 0.025, color: 0x6d685c });
      break;
    }
    case 'hanging-bag': {
      for (const x of [x0 + 0.08, x1 - 0.08]) {
        isoBlock(g, x - 0.16, y0, x + 0.16, y1, 0, 0.1, { colour: DARK_WOOD });
        isoCylinder(g, x, 0, 0.1, 0.075, h - 0.2, RED_POST);
      }
      isoBlock(g, x0 - 0.14, -0.08, x1 + 0.14, 0.08, h - 0.16, h, { colour: 0x7a2a1c });
      const [t, k] = [iso(0, 0, h - 0.12), iso(0, 0, h - 0.5)];
      for (const s of [-0.13, 0.13])
        g.moveTo(t.x, t.y)
          .lineTo(k.x + s, k.y)
          .stroke({ width: 0.03, color: 0x2c2a25 });
      isoCylinder(g, 0, 0, 0.55, 0.23, h - 1.05, 0xb08a58);
      for (const z of [0.62, 1.05, h - 0.62]) isoCylinder(g, 0, 0, z, 0.24, 0.06, 0x6a4526);
      break;
    }
    case 'clay-jar': {
      isoCylinder(g, 0, 0, 0, 0.17, 0.12, 0x7c4527);
      isoCylinder(g, 0, 0, 0.1, 0.25, 0.36, 0x9c5a33);
      isoCylinder(g, 0, 0, 0.44, 0.18, 0.12, 0x8a4d2c);
      isoCylinder(g, 0, 0, 0.55, 0.21, 0.07, 0xb06a3e);
      const p = iso(0, 0, h - 0.06);
      g.ellipse(p.x, p.y, 0.16, 0.08).fill(0xa8281c).stroke({ width: 0.02, color: INK });
      const f = iso(0.18, 0.18, 0.28);
      g.poly([f.x, f.y - 0.13, f.x + 0.12, f.y, f.x, f.y + 0.13, f.x - 0.12, f.y]).fill(0xd2402c);
      break;
    }
  }
}
