/**
 * GRAPHIC BLACK (owner, 25/12/2026, TD-413): the hand-painted, inked graphic-novel look, shared by fighters, furniture, props and the arena.
 *
 * Compare before and after: open the game with `?graphicBlack=0` in the address, or set `GRAPHIC_BLACK_PASS` to false.
 *
 * Tuning (all in `INK` below):
 *  - weight        width of a furniture ink stroke at its thickest, metres
 *  - outline       a fighter's contour on the shadow side, as a share of the model's outline width; `outlineLit` is the lit side
 *  - shadow        where light turns to shadow on a fighter (-1 facing away from the light .. 1 facing it)
 *  - pool          where that shadow turns to solid black ink
 *  - hatch         hatch strokes per metre on a fighter; `hatchGapM` is the gap between strokes on furniture
 *  - grain         strength of the paper grain
 *  - mute          how far colours lean to grey; `castAlpha` how black the shadows on the floor are
 *
 * Used by: figure3d/figure-mesh.ts (fighters), portrait-props.ts (powers in portraits), graphic-black-filter.ts (whole scene: colour and paper), iso-draw.ts and prism.ts (furniture, props, walls),
 * stickman-view.ts and body-volume.ts (fighters' shadows on the floor), fight-arena-scene.ts (puts the scene pass on, off at Low lighting), strip-cache.ts (stored
 * select-screen pictures know which look they were drawn in).
 */
import type { Graphics } from 'pixi.js';

/** The debug switch: false brings back the look from before the pass everywhere. */
export const GRAPHIC_BLACK_PASS = true;

const asked = new URLSearchParams(globalThis.location?.search ?? '').get('graphicBlack');
/** Whether the pass is on for this page. */
export const inked: boolean = asked === null ? GRAPHIC_BLACK_PASS : asked !== '0';

export const INK = {
  colour: 0x121010,
  paper: 0xefe6d2,
  weight: 0.034,
  outline: 1.15,
  outlineLit: 0.3,
  shadow: 0.14,
  pool: -0.42,
  hatch: 34,
  hatchGapM: 0.055,
  grain: 0.05,
  mute: 0.2,
  castAlpha: 0.72,
} as const;

type P = { readonly x: number; readonly y: number };
/** A place on a face of a block: `u` along it and `v` up it. */
type FaceAt = (u: number, v: number) => P;

/** The same numbers for the same thing, every time: strokes and grime never move between frames. */
export function seeded(...of: readonly number[]): () => number {
  let h = 2166136261;
  for (const n of of) h = Math.imul(h ^ Math.round(n * 1000), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822519);
    h = Math.imul(h ^ (h >>> 13), 3266489917);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

/** A brush stroke: full in the middle, tapering to nothing at the ends (`from` and `to` = share of full width kept there). */
export function inkStroke(g: Graphics, a: P, b: P, width: number, alpha = 1, from = 0.1, to = 0.1): void {
  const l = Math.hypot(b.x - a.x, b.y - a.y);
  if (l < 1e-4) return;
  const [nx, ny] = [(-(b.y - a.y) / l) * width * 0.5, ((b.x - a.x) / l) * width * 0.5];
  const at = (t: number, k: number): number[] => [a.x + (b.x - a.x) * t + nx * k, a.y + (b.y - a.y) * t + ny * k];
  g.poly([
    ...at(0, from),
    ...at(0.35, 1),
    ...at(0.7, 0.85),
    ...at(1, to),
    ...at(1, -to),
    ...at(0.7, -0.85),
    ...at(0.35, -1),
    ...at(0, -from),
  ]).fill({
    color: INK.colour,
    alpha,
  });
}

/** Short parallel strokes gathered in the corner of a face, longest in the corner. */
export function hatch(
  g: Graphics,
  at: FaceAt,
  u0: number,
  u1: number,
  v0: number,
  v1: number,
  rng: () => number,
): void {
  const way = Math.sign(u1 - u0);
  const n = Math.min(12, Math.floor(Math.abs(u1 - u0) / INK.hatchGapM));
  for (let i = 0; i < n; i++) {
    const u = u0 + way * i * INK.hatchGapM;
    const len = Math.min(v1 - v0, 0.3) * (1 - i / n) * (0.65 + rng() * 0.5);
    const slant = Math.min(Math.abs(u1 - u), len * 0.5);
    inkStroke(g, at(u, v0), at(u + way * slant, v0 + len), 0.011, 0.75, 1, 0.1);
  }
}

/** Painted light on a face: tones falling into shadow toward its foot, a pool of ink in one lower corner with hatching at its edge, and a few scuffs. */
export function paintFace(
  g: Graphics,
  at: FaceAt,
  u0: number,
  u1: number,
  v0: number,
  v1: number,
  shadowSide: boolean,
  a: number,
): void {
  const [w, h] = [u1 - u0, v1 - v0];
  const rng = seeded(u0, u1, v0, v1, w * h);
  const steps = h > 1.2 ? 9 : 5;
  for (let i = 0; i < steps; i++) {
    const top = v0 + h * 0.74 * (1 - i / steps) * (0.94 + rng() * 0.12);
    const sag = h * 0.05 * (rng() - 0.5);
    quad(g, at, u0, u1, v0, top, top + sag).fill({ color: INK.colour, alpha: ((shadowSide ? 0.5 : 0.3) / steps) * a });
  }
  if (h < 0.14 || w < 0.1) return;
  // Furniture only: along the foot of a wall, panel after panel, pools and hatching read as grass.
  if (h <= 1.2) {
    // The pool: black in the corner away from the light, with a slanted, brushed edge.
    const reach = Math.min(w * (shadowSide ? 0.62 : 0.26), 1.1);
    const rise = Math.min(h * (shadowSide ? 0.55 : 0.3), 0.5);
    const e = [
      at(u1, v0),
      at(u1 - reach, v0),
      at(u1 - reach * 0.52, v0 + rise * (0.3 + rng() * 0.12)),
      at(u1 - reach * 0.2, v0 + rise * 0.72),
      at(u1, v0 + rise),
    ];
    g.poly(e.flatMap((p) => [p.x, p.y])).fill({ color: INK.colour, alpha: (shadowSide ? 0.62 : 0.42) * a });
    // Furniture only: along the foot of a wall, panel after panel, it reads as grass.
    if (h <= 1.2)
      hatch(g, at, u1 - reach * 0.55, Math.max(u0 + w * 0.12, u1 - reach - 0.14), v0 + 0.012, v0 + rise * 0.7, rng);
  }
  // Wear: short scratches and one water stain on bigger faces.
  const marks = Math.min(5, Math.floor(w * h * 7));
  for (let i = 0; i < marks; i++) {
    const [u, v] = [u0 + w * (0.1 + rng() * 0.75), v0 + h * (0.35 + rng() * 0.55)];
    const [du, dv] = [w * 0.1 * (rng() - 0.3), h * 0.1 * (rng() - 0.5)];
    inkStroke(g, at(u, v), at(Math.min(u1, u + du), Math.min(v1, v + dv)), 0.008, 0.45 * a);
  }
  if (w * h > 0.35) {
    const u = u0 + w * (0.15 + rng() * 0.5);
    const drip = h * (0.25 + rng() * 0.3);
    quad(g, at, u, u + Math.min(0.09, w * 0.1), v1 - drip, v1, v1).fill({ color: INK.colour, alpha: 0.12 * a });
  }
}

function quad(g: Graphics, at: FaceAt, u0: number, u1: number, v0: number, vl: number, vr: number): Graphics {
  return g.poly([at(u0, v0), at(u1, v0), at(u1, vr), at(u0, vl)].flatMap((p) => [p.x, p.y]));
}

const vec = (hex: number): string => `vec3(${[16, 8, 0].map((s) => (((hex >> s) & 255) / 255).toFixed(4)).join(', ')})`;

/** Shader helpers: smooth noise anchored to whatever place it is given, the ink and paper colours, and muting toward overcast light. */
export const INK_GLSL = `
const vec3 INK = ${vec(INK.colour)};
const vec3 PAPER = ${vec(INK.paper)};
float inkHash(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float inkNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  vec4 a = vec4(inkHash(i), inkHash(i + vec3(1, 0, 0)), inkHash(i + vec3(0, 1, 0)), inkHash(i + vec3(1, 1, 0)));
  vec4 b = vec4(inkHash(i + vec3(0, 0, 1)), inkHash(i + vec3(1, 0, 1)), inkHash(i + vec3(0, 1, 1)), inkHash(i + vec3(1, 1, 1)));
  vec4 m = mix(a, b, f.z); vec2 n = mix(m.xz, m.yw, f.x); return mix(n.x, n.y, f.y);
}
vec3 inkMute(vec3 c, float k) {
  float l = dot(c, vec3(0.3, 0.55, 0.15));
  return mix(c, l * vec3(1.05, 1.0, 0.92), k);
}`;
