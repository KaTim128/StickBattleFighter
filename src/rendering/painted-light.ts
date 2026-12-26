/**
 * PAINTED LIGHT (owner, 25/12/2026, TD-416): one sun for the whole game, from the upper left, shared by furniture, props, walls and fighters. Colours are rich
 * where light falls and turn deep and violet in shade (`shade`), never grey; every surface is lit across its face and closes up where it meets the floor
 * (`paintFace`); shadows are soft with a dark line of contact (`SOFT_CAST`).
 *
 * Used by: figure3d/figure-mesh.ts (fighters' contour), iso-draw.ts and prism.ts (furniture, props, walls), body-volume.ts, stickman-view.ts, portrait-props.ts.
 */
import type { Graphics } from 'pixi.js';

export const INK = {
  /** Contours and pen strokes. */
  colour: 0x050307,
  /** Width of a furniture contour at its thickest, metres. */
  weight: 0.026,
  /** A fighter's contour on the shadow side, as a share of the model's outline width; `outlineLit` is the lit side. */
  outline: 1.35,
  outlineLit: 0.7,
} as const;

/** The colour every shadow leans to: skylight, not black. */
export const SHADOW = 0x120b1c;
/** Sunlight on an edge or a sheen. */
export const SUN = 0xfff1d6;

/** Soft layers of a cast shadow, widest first: share of its full reach, darkness. Together they fade out from the object. */
export const SOFT_CAST = [
  [1.1, 0.06],
  [0.88, 0.075],
  [0.66, 0.09],
  [0.44, 0.1],
  [0.24, 0.11],
] as const;

const channel = (v: number): number => Math.max(0, Math.min(255, Math.round(v)));

/** The colour with more (above 1) or less of its own hue. Greys stay grey. */
export function vivid(colour: number, k = 1.24): number {
  const [r, g, b] = [(colour >> 16) & 255, (colour >> 8) & 255, colour & 255];
  const l = r * 0.3 + g * 0.55 + b * 0.15;
  return (channel(l + (r - l) * k) << 16) | (channel(l + (g - l) * k) << 8) | channel(l + (b - l) * k);
}

/** A colour under `k` times the light: shade deepens it and leans to the violet of the sky, strong light warms it. */
export function shade(colour: number, k: number): number {
  const dark = Math.max(0, 1 - k);
  const bright = Math.max(0, k - 1);
  const c = dark > 0 ? vivid(colour, 1 + dark * 0.45) : colour;
  return (
    (channel(((c >> 16) & 255) * k * (1 - dark * 0.08) + bright * 10) << 16) |
    (channel(((c >> 8) & 255) * k * (1 - dark * 0.14) + bright * 6) << 8) |
    channel((c & 255) * k * (1 + dark * 0.2))
  );
}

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

/**
 * Light on a face: brightest along its top and toward the sun, falling into shade at its foot and in the corner away from the light, with a few scuffs
 * from use on bigger faces.
 */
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
  const steps = h > 1.2 ? 9 : 6;
  for (let i = 0; i < steps; i++) {
    const top = v0 + h * 0.8 * (1 - i / steps) ** 1.25;
    quad(g, at, u0, u1, v0, top, top).fill({ color: SHADOW, alpha: ((shadowSide ? 0.46 : 0.34) / steps) * a });
  }
  // Sun on the upper part, strongest at the edge.
  for (const [k, light] of [
    [0.62, 0.05],
    [0.8, 0.06],
    [0.92, 0.08],
  ] as const)
    quad(g, at, u0, u1, v0 + h * k, v1, v1).fill({ color: SUN, alpha: light * (shadowSide ? 0.35 : 1) * a });
  if (h < 0.14 || w < 0.1) return;
  // A long wall is built from many panels: turned corners and marks on each would read as stripes.
  if (h > 1.2) return;
  // The corner away from the sun turns away in soft steps.
  const reach = Math.min(w * (shadowSide ? 0.5 : 0.34), 0.9);
  for (let i = 0; i < 4; i++)
    quad(g, at, u1 - reach * (1 - i / 4), u1, v0, v1, v1).fill({
      color: SHADOW,
      alpha: (shadowSide ? 0.05 : 0.04) * a,
    });
  // Wear: short scratches and one water stain on bigger faces.
  const marks = Math.min(4, Math.floor(w * h * 4));
  for (let i = 0; i < marks; i++) {
    const [u, v] = [u0 + w * (0.1 + rng() * 0.75), v0 + h * (0.35 + rng() * 0.55)];
    const [du, dv] = [w * 0.1 * (rng() - 0.3), h * 0.1 * (rng() - 0.5)];
    inkStroke(g, at(u, v), at(Math.min(u1, u + du), Math.min(v1, v + dv)), 0.007, 0.28 * a);
  }
  if (w * h > 0.35) {
    const u = u0 + w * (0.15 + rng() * 0.5);
    const drip = h * (0.25 + rng() * 0.3);
    quad(g, at, u, u + Math.min(0.09, w * 0.1), v1 - drip, v1, v1).fill({ color: SHADOW, alpha: 0.07 * a });
  }
}

function quad(g: Graphics, at: FaceAt, u0: number, u1: number, v0: number, vl: number, vr: number): Graphics {
  return g.poly([at(u0, v0), at(u1, v0), at(u1, vr), at(u0, vl)].flatMap((p) => [p.x, p.y]));
}

const vec = (hex: number): string => `vec3(${[16, 8, 0].map((s) => (((hex >> s) & 255) / 255).toFixed(4)).join(', ')})`;

/** Shader helpers: smooth noise anchored to whatever place it is given, and the colour of a contour. */
export const INK_GLSL = `
const vec3 INK = ${vec(INK.colour)};
float inkHash(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float inkNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  vec4 a = vec4(inkHash(i), inkHash(i + vec3(1, 0, 0)), inkHash(i + vec3(0, 1, 0)), inkHash(i + vec3(1, 1, 0)));
  vec4 b = vec4(inkHash(i + vec3(0, 0, 1)), inkHash(i + vec3(1, 0, 1)), inkHash(i + vec3(0, 1, 1)), inkHash(i + vec3(1, 1, 1)));
  vec4 m = mix(a, b, f.z); vec2 n = mix(m.xz, m.yw, f.x); return mix(n.x, n.y, f.y);
}`;

/** An ellipse that stays round however small it is: things drawn in metres are so small that Pixi's own comes out as a diamond. */
export const oval = (g: Graphics, x: number, y: number, rx: number, ry = rx): Graphics =>
  g.poly(
    Array.from({ length: 28 }, (_, i) => {
      const a = (i / 28) * Math.PI * 2;
      return [x + Math.cos(a) * rx, y + Math.sin(a) * ry];
    }).flat(),
  );
