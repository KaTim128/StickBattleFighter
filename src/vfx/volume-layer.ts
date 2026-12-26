import {
  Buffer,
  BufferUsage,
  Container,
  Geometry,
  GlProgram,
  Mesh,
  type MeshGeometry,
  Shader,
  UniformGroup,
} from 'pixi.js';

/**
 * Ability effects with volume (owner brief 25/12/2026: the same solid feel as the fighters, no flat circles). Every puff of fire, gas, energy, rock, water or
 * light is one square whose pixels are shaded as a lit, textured body: rounded by its own normals, broken up by moving noise and lit from the upper left like
 * the fighters. All of them go out in one draw call, in the order they were added.
 */
export const VOLUME = {
  /** A lump of burning rock: charred crust split by glowing cracks. `k` is how much of it is alight. */
  magma: 0,
  /** Smoke, poison gas, dust and mist: a lit billow. `k` thins it out from the edge inward. */
  gas: 1,
  /** A ball of energy: churning inside a bright rim. */
  orb: 2,
  /** A body of fire standing on the bottom of the square: many tongues that split, curl and break away. `k` is how far it has burnt out. */
  flame: 3,
  /** A round beam or jet along the square. */
  tube: 4,
  /** A lump of stone. */
  rock: 5,
  /** A streak of light, hottest at its head. */
  spark: 6,
  /** Light thrown on what is behind it. */
  light: 7,
  /** A faceted splinter of ice, glass or crystal, point up. */
  shard: 8,
  /** A shock wave: a round-bodied ring at 0.8 of the square. `k` is how thin it has worn. */
  ring: 9,
  /** Water, blood, venom or ink: a glossy drop, its thin end at the top. */
  liquid: 10,
  /** A round-ended glowing rod: a stretch of lightning, a taut line of energy. */
  rod: 11,
  /** Broken, charred floor seen flat, its cracks aglow. `k` is how hot they still are. */
  cracks: 12,
  /** A cut spark: a tiny bright diamond. */
  mote: 13,
  /** An explosion: a roiling ball of fire torn open into smoke as `k` goes from 0 to 1. */
  blast: 14,
  /** A fireball: a boiling head at the right end of the square, its flames streaming off to the left. */
  comet: 15,
  /** A roaring jet of fire along the square, ragged all the way down its sides. */
  jet: 16,
  /** A stroke of lightning from one end of the square to the other, with a side branch. `k` is how thick it is, as a part of the half height. */
  bolt: 17,
  /** Water thrown out of a point: one sheet at first, torn into fingers and drops as `k` goes from 0 to 1. */
  splash: 18,
  /** Rushing water along the square. `k` 0 is a steady spout, 1 a gout with its head at the right end and a ragged tail. */
  spout: 19,
  /** A held ball of water: clear, wobbling, currents and bubbles turning inside it, light gathered at the bottom. */
  waterball: 20,
  /** A laser along the square: a hard-edged beam with streaks racing down it. `k` is how far it has died away. */
  laser: 21,
  /** A stretch of iron chain along the square, its links lying flat and edge on by turns. `k` is how much chain, in half heights, came before it. */
  chain: 22,
  /**
   * A sphere of jade glass with runes turning in its rim. The whole part of `k` is 0 for the glass itself and 1 and up for a further shell outside it, the
   * rest how far the ripples of the last blow have run from the right end of the square; `seed` 0.5 is its far wall.
   */
  dome: 23,
  /** An open hand of jade light, fingers up, a seal burning in its palm; its wrist fades away below. `k` 1 is the other hand. */
  palm: 24,
} as const;
export type VolumeKind = (typeof VOLUME)[keyof typeof VOLUME];

/** Shadowed, body and hottest colours. */
export interface VolumeTones {
  readonly deep: number;
  readonly hot: number;
  readonly core: number;
}

const VERTEX = `#version 300 es
in vec2 aCorner; in vec4 aSpot; in vec4 aTurn; in vec2 aLook; in vec4 aDeep; in vec4 aHot; in vec4 aCore;
uniform mat3 uProjectionMatrix; uniform mat3 uWorldTransformMatrix; uniform mat3 uTransformMatrix;
out vec2 vAt; flat out vec4 vTurn; flat out vec4 vLook; flat out vec3 vDeep; flat out vec3 vHot; flat out vec3 vCore;
void main() {
  vec2 s = aCorner * aSpot.zw;
  vec2 p = aSpot.xy + vec2(s.x * aTurn.x - s.y * aTurn.y, s.x * aTurn.y + s.y * aTurn.x);
  gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(p, 1.0)).xy, 0.0, 1.0);
  vAt = vec2(aCorner.x, -aCorner.y);
  vTurn = aTurn;
  vLook = vec4(aLook, aSpot.z / max(aSpot.w, 1e-4), aSpot.z);
  vDeep = aDeep.rgb; vHot = aHot.rgb; vCore = aCore.rgb;
}`;

const FRAGMENT = `#version 300 es
in vec2 vAt; flat in vec4 vTurn; flat in vec4 vLook; flat in vec3 vDeep; flat in vec3 vHot; flat in vec3 vCore;
uniform float uTime;
out vec4 finalColor;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
const mat2 TURN = mat2(1.6, 1.2, -1.2, 1.6);
float fbm(vec2 p) { vec2 q = TURN * p + 17.0; return noise(p) * 0.52 + noise(q) * 0.3 + noise(TURN * q + 5.0) * 0.18; }
float rodAt(vec2 p, vec2 a, vec2 b, float r0, float r1) { vec2 e = b - a; float h = clamp(dot(p - a, e) / dot(e, e), 0.0, 1.0); return length(p - a - e * h) - mix(r0, r1, h); }
float melt(float a, float b) { float h = max(0.08 - abs(a - b), 0.0) / 0.08; return min(a, b) - h * h * 0.02; }
/** The outline of an open hand, below 0 inside it. */
float palmAt(vec2 p) {
  vec2 q = abs(p - vec2(0.02, -0.26)) - vec2(0.17, 0.17);
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.16;
  float f = min(rodAt(p, vec2(-0.21, 0.02), vec2(-0.33, 0.66), 0.105, 0.08), rodAt(p, vec2(-0.04, 0.08), vec2(-0.07, 0.86), 0.108, 0.082));
  f = min(f, min(rodAt(p, vec2(0.13, 0.05), vec2(0.18, 0.76), 0.103, 0.078), rodAt(p, vec2(0.28, -0.04), vec2(0.42, 0.52), 0.09, 0.068)));
  d = melt(d, f);
  d = melt(d, melt(rodAt(p, vec2(-0.2, -0.36), vec2(-0.5, -0.12), 0.13, 0.11), rodAt(p, vec2(-0.5, -0.12), vec2(-0.66, 0.16), 0.1, 0.08)));
  return melt(d, rodAt(p, vec2(0.02, -0.5), vec2(0.02, -1.1), 0.21, 0.17));
}
/** How far a point is from the nearest crack, the cracks running between scattered cells. */
float cracks(vec2 p) {
  vec2 i = floor(p), f = fract(p), near; float d = 9.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 o = vec2(x, y), q = o + vec2(hash(i + o), hash(i + o + 31.7)) * 0.86 - f; float e = dot(q, q); if (e < d) { d = e; near = q; }
  }
  float edge = 9.0;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    vec2 o = vec2(x, y), q = o + vec2(hash(i + o), hash(i + o + 31.7)) * 0.86 - f, w = q - near;
    if (dot(w, w) > 1e-4) edge = min(edge, dot(0.5 * (q + near), normalize(w)));
  }
  return edge;
}
/** A jagged line, -1 to 1: sharp corners at three sizes. */
float bend(float x, float s) { float i = floor(x); return mix(hash(vec2(i, s)), hash(vec2(i + 1.0, s)), x - i) - 0.5; }
float jag(float x, float s) { return bend(x * 5.0, s) * 1.05 + bend(x * 13.0, s + 3.0) * 0.42 + bend(x * 31.0, s + 7.0) * 0.16; }
/** A cut edge between two flat paints: 0 below \`at\`, 1 above it, only as soft as the screen needs. */
float cut(float at, float v) { float w = fwidth(v) * 0.75 + 1e-4; return smoothstep(at - w, at + w, v); }
/** How many pixels inside a shape a point is, from any measure that is 0 on its edge. */
float inside(float v) { return v / max(fwidth(v), 1e-5); }
/** Four flat paints, 0 to 1: dark, body, hot, nearly white. */
vec3 ramp(float h) {
  vec3 c = mix(mix(vDeep, vHot, 0.12), vHot, cut(0.26, h));
  c = mix(c, mix(vHot, vCore, 0.6), cut(0.52, h));
  return mix(c, mix(vCore, vec3(1.0), 0.35), cut(0.76, h));
}
/** Fire by how hot it is, painted in the same way: its darkest colour where it dies, its own, a lighter one, the core. */
vec3 burn(float h) {
  vec3 c = mix(mix(vDeep, vHot, 0.3), vHot, cut(0.17, h));
  c = mix(c, mix(vHot, vCore, 0.35), cut(0.36, h));
  c = mix(c, mix(vHot, vCore, 0.75), cut(0.54, h));
  return mix(c, mix(vCore, vec3(1.0), 0.45), cut(0.76, h));
}
/** How deep water thrown out of a point is at p. */
float splashAt(vec2 p, float seed, float k) {
  float r = length(p); vec2 way = p / max(r, 1e-3);
  // Long rounded fingers thrown out of a middle that empties, their ends letting go as drops.
  float finger = mix(0.5, noise(way * 2.6 + seed * 50.0) * 0.55 + noise(way * 5.6 + seed * 90.0) * 0.45, smoothstep(0.05, 0.4, r)), reach = 0.62 - 0.34 * k + (0.18 + 0.82 * k) * (smoothstep(0.3, 0.72, finger) - 0.25);
  float drops = noise(p * (5.2 - 2.0 * k) - way * k * 2.2 + seed * 29.0) - 0.5;
  return reach - r + drops * (0.3 + 1.5 * k) * smoothstep(0.05, 0.5, r) - 0.35 * k * k * (1.4 - r) - 2.0 * smoothstep(0.8, 1.0, r);
}
/** How deep rushing water is at p: a is its length in half heights, k how much of a head and tail it has. */
float spoutAt(vec2 p, float a, float seed, float k, float t) {
  float x = (1.0 - p.x) * a - 1.0, back = k * clamp(x / max(0.5, 2.0 * a - 2.0), 0.0, 1.0);
  float y = p.y + (noise(vec2(x * 0.7 - t * 5.0, seed * 30.0)) - 0.5) * (0.35 + 0.7 * back);
  float wide = (0.55 + 0.3 * noise(vec2(x * 0.9 + t * 9.0, seed * 17.0))) * (1.0 - 0.55 * back);
  float n = noise(vec2(x * 0.8 + t * 9.0, y * 3.4 + seed * 9.0)), d = mix(abs(y), length(vec2(min(x, 0.0), y)), k);
  float h = 1.0 - d * d / (wide * wide) + (n - 0.5) * (0.6 + 2.4 * back) - back * 0.5 - smoothstep(0.7, 1.0, back);
  return min(min(h, (1.0 - abs(p.y)) * 3.0), min((1.0 + p.x) * a * 2.5, (1.0 - p.x) * a * 2.5 + 9.0 * k));
}
/** Water painted flat: its own blue, a darker shape where it turns from the light, a lighter one where it faces it, and white foam lining its edge. */
vec3 wet(vec2 slope, vec3 L, float rim, float foam) {
  float l = dot(normalize(vec3(-slope, 1.0)), L);
  vec3 c = mix(mix(vDeep, vHot, 0.4), vHot, cut(0.3, l));
  c = mix(c, mix(vHot, vCore, 0.5), cut(0.8, l));
  return mix(c, mix(vCore, vec3(1.0), 0.6), max(smoothstep(0.13, 0.11, rim), foam));
}
/** Fire streaming along -y through \`q\`: long, pointed and curling. x is the tongues, y the folds inside them. */
vec2 streams(vec2 q, float speed) {
  vec2 w = vec2(noise(q * vec2(0.9, 0.7) - vec2(0.0, speed * 0.7)), noise(q * vec2(0.9, 0.7) + vec2(19.0, -speed * 0.8))) - 0.5;
  vec2 u = q * vec2(1.15, 0.4) - vec2(0.0, speed) + w * vec2(1.5, 0.8);
  float a = noise(u), b = noise(u * 2.0 + vec2(7.0, -speed * 0.6));
  return vec2(a * 0.84 + b * 0.16, 1.0 - abs(2.0 * noise(u * vec2(1.5, 1.2) + w * 2.0 + 3.0) - 1.0));
}
void main() {
  int kind = int(vTurn.z + 0.5);
  float seed = vTurn.w, alpha = vLook.x, k = vLook.y, t = uTime;
  vec2 p = vAt; float r = length(p);
  // The light comes from the upper left of the screen however the piece is turned.
  vec2 lit = vec2(-0.55 * vTurn.x - 0.62 * vTurn.y, -0.55 * vTurn.y + 0.62 * vTurn.x);
  vec3 L = normalize(vec3(lit, 0.62));
  vec2 s = p + seed * 13.7;
  vec3 c = vHot; float a = 0.0, solid = 1.0;
  // The pen line round a piece is as wide as the one round the fighters. \`line\` is how many pixels inside its edge the point is; 0 for things with no line.
  float metre = vLook.w / max(length(vec2(dFdx(p.x), dFdy(p.x))), 1e-5), pen = clamp(metre * 0.018, 0.8, max(0.8, min(7.0, metre * vLook.w / max(vLook.z, 1.0) * 0.13))), line = 0.0, warm = 0.0;
  if (kind == 0) {
    float ang = atan(p.y, p.x), edge = 0.93 + 0.07 * cos(ang * 7.0 + seed * 30.0) * (0.6 + 0.4 * sin(ang * 3.0 + seed * 9.0));
    if (r > edge) discard;
    float z = sqrt(max(0.0, 1.0 - (r * r) / (edge * edge)));
    vec2 q = p / (0.6 + z) * 2.5 + seed * 40.0;
    float gap = cracks(q + (fbm(q * 1.4) - 0.5) * 0.8), glow = (1.0 - smoothstep(0.02, 0.04 + 0.12 * k, gap)) * smoothstep(0.3, 0.6, noise(q * 0.9 + t * 0.6) + k * 0.35);
    vec3 N = normalize(vec3(p + (vec2(noise(floor(q)), noise(floor(q) + 9.0)) - 0.5) * 0.7, z));
    vec3 crust = mix(vDeep * 0.34, vDeep * 0.72 + 0.05, cut(0.5, dot(N, L)));
    c = mix(crust, mix(vHot, vCore, 0.35) * (0.75 + 0.4 * z), smoothstep(0.1, 1.0, k) * 0.9);
    c = mix(c, vHot, (1.0 - smoothstep(0.0, 0.3, gap)) * (0.25 + 0.45 * k));
    c = mix(c, mix(vCore, vec3(1.0), 0.3 * k), glow);
    a = 1.0; line = inside(edge - r); warm = 0.7;
  } else if (kind == 1) {
    // A drawn puff: a rim of round lobes, lit on top, with a curl or two of shadow inside.
    float ang = atan(p.y, p.x) + 0.12 * sin(t * 0.9 + seed * 20.0), n = noise(s * 1.4 + vec2(t * 0.1, -t * 0.2));
    float lobes = abs(sin(ang * 2.5 + seed * 6.0)), body = 0.66 + 0.2 * sqrt(lobes) + (n - 0.5) * 0.24 - 0.5 * k - r;
    if (body < 0.0) discard;
    float fold = length(p - vec2(0.18, 0.1) * (1.0 + sin(seed * 40.0))) - 0.3 - 0.18 * abs(sin(ang * 1.5 + seed * 9.0));
    float l = 0.55 - p.y * 0.75 - p.x * 0.35 + (n - 0.5) * 0.7 - 0.35 * smoothstep(0.1, 0.0, abs(fold)) * step(0.0, p.y + p.x + 0.3);
    c = mix(mix(vDeep, vHot, 0.4), vHot, cut(0.32, l));
    c = mix(c, mix(vHot, vCore, 0.4), cut(0.95, l));
    a = 0.92; line = inside(body); pen *= 0.55;
  } else if (kind == 2) {
    if (r > 1.0) discard;
    float z = sqrt(1.0 - r * r);
    vec3 N = vec3(p, z);
    float turn = t * 1.8 + seed * 6.0;
    vec2 q = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * p / (0.55 + z) * 1.7;
    float n = fbm(q + s * 0.3), v = 1.0 - abs(2.0 * fbm(q * 1.5 + n * 2.2 - t * 0.7) - 1.0);
    float rim = pow(1.0 - z, 2.0);
    float heat = 0.1 + 0.3 * dot(N, L) + 0.4 * cut(0.62, v) + 0.5 * pow(z, 7.0) + 0.4 * rim;
    c = ramp(clamp(heat, 0.0, 1.0));
    c = mix(c, vec3(1.0), cut(0.97, dot(N, normalize(L + vec3(0, 0, 1)))) * 0.85);
    a = 1.0; line = inside(1.0 - r);
  } else if (kind == 3) {
    float y = p.y * 0.5 + 0.5, up = y * 2.0 / vLook.z, off = seed * 37.0;
    float x = p.x - (noise(vec2(off, up * 0.45 - t * 1.7)) - 0.5) * 1.2 * y;
    vec2 f = streams(vec2(x * 3.4 + off, up * 1.25), t * 3.0);
    float tongue = noise(vec2(x * 4.4 + off * 3.0 + (f.x - 0.5) * 0.9, t * 1.3)), top = mix(0.2, 1.1, tongue * 1.35 - 0.15) * (1.0 - 0.7 * p.x * p.x);
    float e = 1.0 - abs(x) / (0.88 - 0.5 * y), v = 1.0 - y / top;
    float h = min(e * 1.2, v * 0.95) + (f.x - 0.5) * (0.6 + 1.7 * y) - 0.06 - k * 0.85;
    h -= 1.6 * smoothstep(0.72, 1.0, y) + 1.2 * smoothstep(0.75, 1.0, abs(p.x));
    float foot = smoothstep(0.0, 0.2, y - p.x * p.x * 0.08 + (f.x - 0.5) * 0.15);
    if (h < 0.0) discard;
    a = foot; line = inside(h); warm = 1.0;
    c = burn(h * (1.05 - 0.45 * y) + 0.16 * (1.0 - y) * smoothstep(0.0, 0.25, h) - f.y * f.y * 0.16);
  } else if (kind == 4) {
    float along = (p.x * 0.5 + 0.5) * vLook.z;
    float n = fbm(vec2(along * 0.8 - t * 5.0, p.y * 2.4 + seed * 7.0)), y = p.y + (n - 0.5) * 0.2, d = abs(y);
    float edge = 0.9 * smoothstep(0.0, 0.4, along) * smoothstep(0.0, 0.25, (1.0 - p.x) * 0.5 * vLook.z);
    if (d > edge) discard;
    float z = sqrt(max(0.0, 1.0 - (d * d) / max(edge * edge, 1e-3)));
    float grain = smoothstep(0.35, 0.65, n);
    c = mix(mix(vDeep, vHot, 0.25), vHot, cut(0.5, z + grain * 0.25));
    c = mix(c, mix(vHot, vCore, 0.8), cut(0.95, z + grain * 0.12));
    a = 1.0; line = inside(edge - d);
  } else if (kind == 5) {
    float ang = atan(p.y, p.x), sides = 6.0 + floor(hash(vec2(seed, 3.0)) * 3.0);
    float cell = floor(ang / 6.2832 * sides + seed * 5.0), mid = (cell + 0.5 - seed * 5.0) / sides * 6.2832;
    float half1 = 3.1416 / sides, lean = (hash(vec2(cell, seed * 9.0)) - 0.5) * 0.12;
    float d = r * (cos(ang - mid) + sin(ang - mid) * lean * cos((ang - mid) / half1 * 1.5708)) / (0.9 * cos(half1));
    d *= 1.0 + 0.16 * (noise(p * 2.2 + seed * 31.0) - 0.5);
    if (d > 1.0) discard;
    float top = step(d, 0.5 + 0.12 * hash(vec2(cell, 2.0)));
    vec3 N = normalize(mix(vec3(cos(mid), sin(mid), 0.55), vec3((hash(vec2(seed, 1.0)) - 0.5) * 0.6, 0.35, 1.0), top));
    float l = dot(N, L) + (noise(s * 5.0) - 0.5) * 0.3;
    c = mix(vDeep * 0.75, mix(vDeep, vHot, 0.75), cut(0.12, l));
    c = mix(c, mix(vHot, vCore, 0.35), cut(0.7, l));
    a = 1.0; line = inside(1.0 - d);
  } else if (kind == 6) {
    float x = p.x * 0.5 + 0.5, w = 0.9 * pow(x, 1.4) * smoothstep(1.0, 0.86, x), d = abs(p.y) / max(w, 1e-3);
    float halo = exp(-dot(p * vec2(1.2, 1.8), p * vec2(1.2, 1.8)) * 2.4);
    float body = smoothstep(1.0, 0.25, d) * step(0.001, w);
    c = mix(vHot, mix(vCore, vec3(1.0), 0.5), body * x);
    a = max(body, halo * 0.22);
    solid = body * 0.7;
  } else if (kind == 7) {
    float g = max(0.0, 1.0 - r);
    a = g * g * (0.55 + 0.45 * g);
    c = mix(vHot, vCore, g * g * 0.5);
    solid = 0.0;
  } else if (kind == 8) {
    float y = p.y, w = y > -0.35 ? (1.0 - y) / 1.35 * 0.8 : (y + 1.0) / 0.65 * 0.8;
    float d = abs(p.x) / max(w, 1e-3);
    if (d > 1.0) discard;
    float ridge = (hash(vec2(seed, 7.0)) - 0.5) * 0.5 * w;
    vec3 N = normalize(vec3(p.x < ridge ? -0.75 : 0.75, y > -0.35 ? 0.3 : -0.5, 0.6));
    float l = clamp(dot(N, L) * 0.6 + 0.42, 0.0, 1.0) + (fbm(s * vec2(5.0, 1.6)) - 0.5) * 0.35;
    c = mix(mix(vDeep, vHot, 0.35), vHot, cut(0.32, l));
    c = mix(c, mix(vHot, vCore, 0.8), cut(0.66, l));
    c = mix(c, vec3(1.0), smoothstep(0.05, 0.0, abs(p.x - ridge)) * 0.55);
    a = 1.0; line = inside(1.0 - d);
  } else if (kind == 9) {
    float ang = atan(p.y, p.x), n = fbm(vec2(cos(ang), sin(ang)) * 3.2 + vec2(seed * 9.0, r * 3.0 - t * 2.2));
    float thick = 0.2 * (1.0 - 0.94 * k) * (0.7 + 0.6 * n), d = (r - 0.8) / thick;
    if (abs(d) > 1.0) discard;
    float z = sqrt(1.0 - d * d);
    vec3 N = normalize(vec3(p / max(r, 1e-3) * d, z));
    // A thin ring has no room for a dark side or an ink line: it is one bright stroke.
    float thin = smoothstep(0.55, 0.85, k);
    c = ramp(mix(clamp(0.02 + 0.4 * z + 0.4 * dot(N, L) + (n - 0.5) * 0.9, 0.0, 1.0), 0.72, thin));
    a = 1.0; line = inside(1.0 - abs(d)); pen *= 0.6 * (1.0 - thin); if (thin > 0.5) line = 1e3;
  } else if (kind == 11) {
    float d = length(vec2(max(abs(p.x) * vLook.z - max(vLook.z - 1.0, 0.0), 0.0), p.y));
    if (d > 1.0) discard;
    float z = sqrt(1.0 - d * d);
    c = ramp(clamp(0.12 + 1.1 * z * z * z + 0.12 * p.y, 0.0, 1.0));
    a = 1.0; line = inside(1.0 - d) + pen * 0.4;
  } else if (kind == 12) {
    vec2 q = s + p * vLook.w * 2.1;
    float body = 1.0 - r - (fbm(q * 1.3) - 0.45) * 0.55;
    a = smoothstep(0.0, 0.28, body) * 0.9;
    if (a < 0.01) discard;
    float gap = cracks(q + (fbm(q * 2.0) - 0.5) * 0.35), hot = k * smoothstep(0.02, 0.4, body);
    float lip = clamp(cracks(q + vec2(-0.05, 0.05)) - gap, -0.05, 0.05) * 8.0;
    c = vDeep * 0.12 + vec3(0.075, 0.066, 0.062) * (0.8 + lip + fbm(q * 6.0) * 0.5);
    c = mix(c, vDeep, (1.0 - smoothstep(0.0, 0.24, gap)) * hot * 0.75);
    c = mix(c, mix(vHot, vCore, hot), (1.0 - smoothstep(0.02, 0.075, gap)) * min(1.0, hot * 1.4));
    c = mix(c, vec3(0.02), (1.0 - smoothstep(0.015, 0.05, gap)) * (1.0 - min(1.0, hot * 2.0)) * 0.8);
  } else if (kind == 13) {
    float d = abs(p.x) + abs(p.y);
    if (d > 1.0) discard;
    c = mix(vHot, vCore, 0.45 + 0.45 * step(p.x * 0.6, p.y)) * 1.1;
    a = smoothstep(1.0, 0.8, d);
    solid = 0.9;
  } else if (kind == 14) {
    float ang = atan(p.y, p.x);
    vec2 q = p * (2.6 - k * 1.1) + seed * 23.0;
    vec2 w = vec2(fbm(q + vec2(0.0, -t * 0.7)), fbm(q + vec2(11.0, t * 0.5))) - 0.5;
    float n = noise(q * 1.1 + w * 2.2 - p * k * 2.0), rays = noise(vec2(cos(ang), sin(ang)) * 3.2 + seed * 50.0);
    float edge = 0.62 + 0.3 * rays + (n - 0.5) * 0.5, d = r / edge;
    if (d > 1.0) discard;
    float z = sqrt(1.0 - d * d), hole = smoothstep(0.35, 1.0, k) * 1.15;
    vec3 N = normalize(vec3(p + w * 1.5, z + 0.25));
    float h = z * 0.8 + (n - 0.5) * 1.9 + dot(N, L) * 0.22 - k * 1.25 + 0.12;
    float left = smoothstep(0.0, 0.16, z + (n - 0.5) * 1.4 + 0.5 - hole);
    float l = dot(N, L);
    vec3 smoke = mix(mix(vec3(0.24, 0.19, 0.18), vDeep, 0.12), mix(vec3(0.42, 0.36, 0.33), vHot, 0.1), cut(0.35, l));
    // Rolling fire: hot folds broken by redder ones running out from the middle, never one blank sheet.
    float fold = 1.0 - abs(2.0 * noise(q * 1.9 + w * 3.2 - p * k * 3.0 + 5.0) - 1.0);
    c = mix(smoke, burn(min(h, 0.95) - fold * fold * 0.42), cut(-0.02, h));
    if (left < 0.5) discard;
    a = 1.0; line = min(inside(1.0 - d), inside(left - 0.5)); warm = 0.35 + 0.65 * cut(-0.02, h);
  } else if (kind == 15) {
    float x = (1.0 - p.x) * vLook.z - 1.0, back = max(0.0, x) / max(0.5, 2.0 * vLook.z - 2.0);
    float y = p.y + (noise(vec2(x * 0.5 - t * 4.0, seed * 30.0)) - 0.5) * 1.1 * back;
    vec2 f = streams(vec2(y * 3.6 + seed * 37.0, x * 1.1), t * 6.5);
    float head = length(vec2(min(x, 0.0), y)), e = 1.0 - head / mix(0.74, 0.5, sqrt(back));
    float h = e * 1.05 + (f.x - 0.5) * (0.6 + 3.0 * back) - back * 0.55 + 0.08;
    h *= smoothstep(1.0, 0.86, back) * smoothstep(1.0, 0.8, abs(p.y));
    if (h < 0.02) discard;
    a = 1.0; line = inside(h - 0.02); warm = 1.0;
    c = burn(h * (1.12 - 0.7 * back) - f.y * f.y * 0.18);
  } else if (kind == 16) {
    // Pouring fire: the middle runs ahead of the sides, so every lick is swept back off a bright heart that never breaks.
    float along = (p.x * 0.5 + 0.5) * 2.0 * vLook.z, left = (1.0 - p.x) * vLook.z, off = seed * 37.0;
    float y = p.y + (noise(vec2(along * 0.3 - t * 5.0, off)) - 0.5) * 0.22, d = abs(y), run = along + d * 1.7 - t * 11.0;
    float big = noise(vec2(run * 0.55, y * 1.3 + off)), small = noise(vec2(run * 1.5 + 9.0, y * 3.0 + off * 1.7));
    float wide = mix(0.42, 0.8, smoothstep(0.0, 3.0, along)) * mix(0.55, 1.0, smoothstep(0.0, 1.6, left));
    float h = 1.0 - d / wide + (big - 0.5) * (0.35 + 0.95 * d) + (small - 0.5) * (0.12 + 0.5 * d);
    h *= smoothstep(1.0, 0.82, abs(p.y)) * smoothstep(0.0, 0.35, along + 0.1);
    if (h < 0.02) discard;
    a = 1.0; line = inside(h - 0.02); warm = 1.0;
    c = burn(h * 0.98 - 0.02);
  } else if (kind == 17) {
    float x = p.x * 0.5 + 0.5, beat = floor(t * 20.0 + seed * 7.0) * 3.7 + seed * 91.0;
    float path = jag(x, beat) * min(1.0, 9.0 * x * (1.0 - x)), from = 0.2 + 0.45 * hash(vec2(beat, 1.0));
    float way = hash(vec2(beat, 2.0)) < 0.5 ? -1.0 : 1.0, u = (x - from) / 0.34;
    float d = abs(p.y - path) / (1.0 + 1.2 * k), side = 9.0;
    if (u > 0.0 && u < 1.0) side = abs(p.y - path - way * u * (0.5 + 0.3 * jag(x + 0.3, beat + 5.0))) + k * (0.6 * u + 6.0 * smoothstep(0.7, 1.0, u));
    float w = k * (0.75 + 0.5 * noise(vec2(x * 9.0, beat))), core = max(smoothstep(w, w * 0.35, d), smoothstep(w * 0.7, w * 0.2, side) * 0.9);
    float near = min(d / max(w, 1e-4), side / max(w * 0.6, 1e-4)), glow = exp(-min(d, side * 1.3) / (k * 2.6)) * smoothstep(1.0, 0.6, abs(p.y)) * smoothstep(0.0, 0.06, x) * smoothstep(1.0, 0.94, x);
    // A white bolt with a band of its colour and a dark line round it, over a faint glow.
    float body = 1.0 - cut(2.1, near), dark = 1.0 - cut(2.9, near);
    c = mix(vHot, mix(vDeep * 0.5, mix(vHot, mix(vCore, vec3(1.0), 0.7), 1.0 - cut(0.9, near)), body), dark);
    a = max(dark, glow * 0.4);
    solid = dark;
  } else if (kind == 18) {
    float h = splashAt(p, seed, k), e = 0.05;
    if (h < 0.004) discard;
    vec2 slope = vec2(splashAt(p + vec2(e, 0.0), seed, k) - h, splashAt(p + vec2(0.0, e), seed, k) - h) / e;
    a = 0.94; line = inside(h - 0.004);
    c = wet(slope * 0.55 * smoothstep(0.75, 0.15, h), L, h * 1.5, 0.0);
  } else if (kind == 19) {
    float h = spoutAt(p, vLook.z, seed, k, t), e = 0.07;
    if (h < 0.004) discard;
    vec2 slope = vec2(spoutAt(p + vec2(e / vLook.z, 0.0), vLook.z, seed, k, t) - h, spoutAt(p + vec2(0.0, e), vLook.z, seed, k, t) - h) / e;
    a = 0.94; line = inside(h - 0.004);
    float current = noise(vec2((1.0 - p.x) * vLook.z * 0.45 + t * 8.0, p.y * 3.4 + seed * 3.0));
    c = wet(slope * 0.55, L, h * 0.8, cut(0.72, current));
  } else if (kind == 20) {
    float ang = atan(p.y, p.x), edge = 0.86 + 0.035 * sin(ang * 3.0 + t * 7.0 + seed * 20.0) + 0.025 * sin(ang * 5.0 - t * 9.0) + 0.09 * (noise(vec2(cos(ang), sin(ang)) * 2.4 + vec2(t * 1.6, seed * 9.0)) - 0.5);
    float d = r / edge;
    if (d > 1.0) discard;
    float z = sqrt(1.0 - d * d), turn = t * 2.2 + seed * 6.0;
    // Currents seen through the near face, wound round a turning core.
    vec2 q = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * p * (1.5 - 0.55 * z);
    float spin = atan(q.y, q.x) * 1.5 + length(q) * 6.0 - t * 5.0;
    float flow = noise(vec2(spin, length(q) * 3.5)), l = dot(vec3(p, z), L), bright = 0.0;
    c = mix(mix(vDeep, vHot, 0.45), mix(vHot, vCore, 0.15), cut(0.12, l + (flow - 0.5) * 0.3));
    a = 0.6;
    // Two pale currents, the light gathered along the far edge, a few bubbles and one crisp highlight.
    bright = cut(0.68, flow) * 0.75;
    bright = max(bright, cut(0.8, d) * cut(0.35, dot(p, -L.xy)) * 0.9);
    vec2 cell = q * 2.2 + vec2(0.0, -t * 1.1); float b = hash(floor(cell));
    float bub = length(fract(cell) - 0.5 - (vec2(b, fract(b * 7.3)) - 0.5) * 0.5) / (0.07 + 0.12 * fract(b * 3.7));
    bright = max(bright, (1.0 - cut(1.0, bub)) * cut(0.6, bub) * step(0.5, b) * z);
    vec2 g = mat2(0.78, 0.62, -0.62, 0.78) * (p - L.xy * 0.62) / vec2(0.1, 0.22);
    bright = max(bright, 1.0 - cut(1.0, length(g)));
    c = mix(c, mix(vCore, vec3(1.0), 0.65), bright);
    a = mix(a, 0.95, bright);
    line = inside(1.0 - d);
  } else if (kind == 21) {
    // In half heights from where it starts. Swellings race down it; as it dies it thins and tears into threads.
    float x = (p.x * 0.5 + 0.5) * 2.0 * vLook.z, left = (1.0 - p.x) * vLook.z;
    float w = 0.64 + 0.05 * sin(x * 0.7 - t * 46.0) + 0.03 * sin(x * 2.3 - t * 71.0);
    w *= sqrt(clamp(x / 0.7, 0.0, 1.0)) * smoothstep(0.0, 1.5, left + 0.2);
    w -= k * (0.3 + 0.75 * noise(vec2(x * 0.9 - t * 9.0, seed * 31.0)));
    if (w < 0.01) discard;
    float h = 1.0 - abs(p.y) / w;
    if (h < 0.0) discard;
    // Painted from the edge in: its deep colour, its own, a light one and white, their borders pulled long by the streaks.
    float g = h + (noise(vec2(x * 0.32 - t * 26.0, p.y * 7.0 + seed * 9.0)) - 0.5) * 0.34 * (1.0 - h * 0.5);
    c = mix(mix(vDeep, vHot, 0.25), vHot, cut(0.13, g));
    c = mix(c, mix(vHot, vCore, 0.65), cut(0.36, g));
    c = mix(c, mix(vCore, vec3(1.0), 0.75), cut(0.55, g));
    a = 1.0; line = inside(h); warm = 1.0;
  } else if (kind == 22) {
    // Two links make one repeat: a round-barred oval seen from above, then the next one edge on, threaded through both its neighbours.
    float x = (p.x + 1.0) * vLook.z + k, step1 = 1.75, bar = 0.23;
    float at = mod(x + step1, 2.0 * step1) - step1, on = mod(x, 2.0 * step1) - step1;
    vec2 q = vec2(sign(at) * max(abs(at) - 0.72, 0.0), p.y), e = vec2(sign(on) * max(abs(on) - 1.12, 0.0), p.y);
    float away = length(q), u = (away - 0.66) / bar, v = length(e) / (bar + 0.05), wear = (noise(vec2(x * 2.6, p.y * 3.0) + seed * 9.0) - 0.5) * 0.25;
    float flat1 = 1.0 - abs(u), edge1 = 1.0 - v;
    if (flat1 < 0.0 && edge1 < 0.0) discard;
    bool over = edge1 > 0.0 && (flat1 < 0.0 || on > 0.0);
    vec3 N = over ? vec3(e / (bar + 0.05), sqrt(max(0.0, 1.0 - v * v))) : vec3(q / max(away, 1e-3) * u, sqrt(max(0.0, 1.0 - u * u)));
    float l = dot(N, L) + wear;
    c = mix(mix(vDeep, vHot, 0.2), vHot, cut(0.3, l));
    c = mix(c, mix(vHot, vCore, 0.5), cut(0.72, l));
    c = mix(c, mix(vCore, vec3(1.0), 0.6), cut(1.0, l));
    a = 1.0; pen = clamp(metre * 0.016, 0.8, 4.0); line = over ? inside(edge1) : inside(flat1);
  } else if (kind == 24) {
    if (k > 0.5) p.x = -p.x;
    float d = palmAt(p), e = 0.012;
    if (d > 0.0) discard;
    vec2 g = vec2(palmAt(p + vec2(e, 0.0)) - d, palmAt(p + vec2(0.0, e)) - d) / e;
    if (k > 0.5) g.x = -g.x;
    float depth = clamp(-d / 0.1, 0.0, 1.0), tall = sqrt(1.0 - (1.0 - depth) * (1.0 - depth));
    vec3 N = normalize(vec3(g * (1.0 - tall) * 1.4, 0.35 + tall));
    float l = dot(N, L) + (fbm(p * 3.0 + s + vec2(0.0, -t * 0.6)) - 0.5) * 0.35;
    vec2 q = p - vec2(0.02, -0.26); float w = length(q), turn = atan(q.y, q.x) + t * 0.8;
    // The seal: two rings and an eight-pointed star between them.
    float star = abs(w * cos(mod(turn, 0.7854) - 0.3927) - 0.115);
    float seal = max(max(1.0 - cut(0.012, abs(w - 0.21)), 1.0 - cut(0.009, abs(w - 0.05))), (1.0 - cut(0.009, star)) * step(w, 0.21));
    // The creases where the fingers bend.
    float crease = (1.0 - cut(0.01, abs(p.y - 0.36 - 0.05 * cos(p.x * 5.0)))) * step(-0.45, p.x);
    c = mix(mix(vDeep, vHot, 0.45), vHot, cut(0.3, l));
    c = mix(c, mix(vHot, vCore, 0.55), cut(0.7, l));
    c = mix(c, vCore, cut(1.02, l));
    c = mix(c, mix(vDeep, vHot, 0.5), crease * 0.6);
    c = mix(c, mix(vCore, vec3(1.0), 0.5), seal);
    float edge = 1.0 - smoothstep(0.012, 0.03, -d);
    c = mix(c, mix(vCore, vec3(1.0), 0.4), edge);
    a = mix(0.62, 0.95, max(max(seal, edge), 0.35 * cut(0.7, l))) * smoothstep(-0.98, -0.55, p.y);
    line = 0.0; solid = 0.55;
  } else if (kind == 23) {
    if (r > 1.0) discard;
    float shell = floor(k), hit = fract(k), far = step(0.25, seed), z = sqrt(1.0 - r * r), rim = 1.0 - z;
    // Runes keep their place on the glass however the square was turned toward the blow.
    float ang = atan(p.x * vTurn.y + p.y * vTurn.x, p.x * vTurn.x - p.y * vTurn.y), way = mod(shell, 2.0) < 0.5 ? 1.0 : -1.0;
    float runes = shell > 0.5 ? 30.0 : 20.0, u = (ang / 6.2832 + t * 0.022 * way) * runes, band0 = shell > 0.5 ? 0.93 : 0.79, band1 = shell > 0.5 ? 0.985 : 0.92;
    float v = (r - band0) / (band1 - band0), id = floor(u);
    vec2 g = vec2(fract(u) - 0.5, v - 0.5) * vec2(1.5, 1.0);
    float ink = 9.0;
    for (int i = 0; i < 4; i++) {
      float f = float(i), h1 = hash(vec2(mod(id, runes) + 3.0, f + 1.0 + shell * 7.0)), h2 = hash(vec2(mod(id, runes) + 9.0, f * 3.0 + 2.0));
      vec2 q0 = (vec2(floor(h1 * 3.0), floor(fract(h1 * 9.0) * 3.0)) - 1.0) * 0.3, q1 = (vec2(floor(h2 * 3.0), floor(fract(h2 * 9.0) * 3.0)) - 1.0) * 0.3;
      if (i == 0) { q0 = vec2(0.0, -0.32); q1 = vec2(0.0, 0.32); }
      vec2 e = q1 - q0; ink = min(ink, length(g - q0 - e * clamp(dot(g - q0, e) / max(dot(e, e), 1e-3), 0.0, 1.0)));
    }
    float rune = (1.0 - cut(0.085, ink)) * step(0.0, v) * step(v, 1.0);
    float lines = max(1.0 - cut(0.007, abs(r - band0)), 1.0 - cut(0.007, abs(r - band1)));
    // Slow veils of light inside the glass, brighter where it curves away.
    vec2 q = p / (0.5 + z); float veil = smoothstep(0.55, 0.8, 1.0 - abs(2.0 * fbm(q * 1.5 + vec2(t * 0.12, -t * 0.09)) - 1.0));
    float ripple = 0.0, away = length(p - vec2(0.8, 0.0));
    if (hit < 0.98) ripple = smoothstep(0.16, 0.0, abs(away - hit * 2.4)) + 0.6 * smoothstep(0.1, 0.0, abs(away - hit * 2.4 + 0.3)) + 0.35 * smoothstep(0.08, 0.0, abs(away - hit * 2.4 + 0.55));
    ripple *= 1.0 - hit;
    float edge = 1.0 - cut(shell > 0.5 ? 0.012 : 0.022, 1.0 - r);
    vec2 up = mat2(0.8, 0.6, -0.6, 0.8) * (vec2(p.x * vTurn.x - p.y * vTurn.y, p.x * vTurn.y + p.y * vTurn.x) - vec2(-0.42, 0.5));
    float shine = max(1.0 - cut(1.0, length(up / vec2(0.1, 0.25))), (1.0 - cut(1.0, length((up - vec2(0.02, -0.36)) / vec2(0.045, 0.07)))) * 0.8);
    float glass = shell > 0.5 ? 0.03 : 0.02 + 0.5 * pow(rim, 1.5) + 0.1 * veil * smoothstep(0.35, 0.7, r);
    if (far > 0.5) { c = mix(vDeep, vHot, 0.35 + 0.5 * rim); a = 0.2 + 0.3 * rim; solid = 0.8; }
    else {
      c = mix(vHot, vCore, 0.25 * veil + 0.35 * rim);
      a = glass + ripple * 0.5;
      float bright = max(max(rune * 0.95, lines * 0.6), max(edge, shell > 0.5 ? 0.0 : shine * 0.75));
      c = mix(c, mix(vHot, vCore, max(0.75, max(shine, edge * 0.9))), max(bright, ripple * 0.7));
      a = max(a, bright * (shell > 0.5 ? 0.8 : 0.95)); solid = 0.45;
    }
    line = 0.0;
  } else {
    p = vec2(p.x / (0.62 - 0.34 * p.y), p.y); r = length(p);
    if (r > 1.0) discard;
    float z = sqrt(1.0 - r * r);
    vec3 N = normalize(vec3(p + (vec2(noise(s * 3.0 + t), noise(s * 3.0 - t)) - 0.5) * 0.35, z));
    float l = dot(N, L);
    c = mix(mix(vDeep, vHot, 0.35), vHot, cut(0.25, l));
    c = mix(c, mix(vCore, vec3(1.0), 0.5), cut(0.93, dot(N, normalize(L + vec3(0, 0, 1)))));
    a = 1.0; line = inside(1.0 - r);
  }
  if (line > 0.0) {
    // Water has no black line, only a hair of its own dark blue (owner, 25/12/2026).
    bool water = kind == 10 || (kind >= 18 && kind <= 20);
    if (water) pen *= 0.4;
    // Fire has no black line either: its edge is its own deep red (owner, 25/12/2026).
    pen *= 1.0 - 0.45 * warm;
    vec3 edge = mix(vDeep * 0.22 + vec3(0.02, 0.012, 0.03), mix(vDeep, vHot, 0.12), warm);
    float ink = (1.0 - smoothstep(pen - 0.6, pen + 0.6, line)) * smoothstep(0.3, 0.9, pen);
    c = mix(c, water ? vDeep : edge, water ? ink * 0.8 : ink);
    a = max(a, ink * 0.95) * min(line, 1.0);
  }
  a *= alpha;
  if (a < 0.004) discard;
  // Hot things add their light to what is behind them; solid ones cover it.
  finalColor = vec4(min(c, vec3(1.0)) * a, a * solid);
}`;

const FLOATS = 13;
/** Never more than this in one frame: past it the last ones are left out rather than slowing the fight. */
const MOST = 1400;

const abgr = (c: number): number => (((c & 255) << 16) | (c & 0xff00) | ((c >> 16) & 255) | 0xff000000) >>> 0;

let program: GlProgram | null = null;

/** A fight run without a screen (the online server, the automated tests) has no canvas to compile a shader with, and draws nothing. */
export const HAS_SCREEN = typeof document !== 'undefined';

export class VolumeLayer {
  /** Goes wherever the effects are drawn. */
  readonly root = new Container({ label: 'vfx-volume' });
  private readonly floats = new Float32Array(MOST * FLOATS);
  private readonly words = new Uint32Array(this.floats.buffer);
  private readonly buffer = new Buffer({
    data: this.floats,
    label: 'vfx-volume',
    usage: BufferUsage.VERTEX | BufferUsage.COPY_DST,
  });
  private readonly geometry: Geometry;
  private readonly uniforms = new UniformGroup({
    uTime: { value: 0, type: 'f32' },
  });
  private mesh: Mesh<MeshGeometry, Shader> | null = null;
  private n = 0;

  constructor() {
    const stride = FLOATS * 4;
    const each = (offset: number, format: 'float32x4' | 'float32x2' | 'unorm8x4') => ({
      buffer: this.buffer,
      format,
      stride,
      offset: offset * 4,
      instance: true,
    });
    this.geometry = new Geometry({
      attributes: {
        aCorner: { buffer: new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]), format: 'float32x2' },
        aSpot: each(0, 'float32x4'),
        aTurn: each(4, 'float32x4'),
        aLook: each(8, 'float32x2'),
        aDeep: each(10, 'unorm8x4'),
        aHot: each(11, 'unorm8x4'),
        aCore: each(12, 'unorm8x4'),
      },
      indexBuffer: new Uint16Array([0, 1, 2, 0, 2, 3]),
      instanceCount: 0,
    });
  }

  /** Built with the first thing drawn: compiling the shader needs the browser's canvas. */
  private build(): Mesh<MeshGeometry, Shader> {
    program ??= GlProgram.from({
      vertex: VERTEX,
      fragment: FRAGMENT,
      name: 'vfx-volume',
      preferredFragmentPrecision: 'highp',
    });
    const mesh = new Mesh<MeshGeometry, Shader>({
      geometry: this.geometry as MeshGeometry,
      shader: new Shader({ glProgram: program, resources: { volumeUniforms: this.uniforms } }),
    });
    this.root.addChild(mesh);
    return mesh;
  }

  /** How many are in this frame. */
  get count(): number {
    return this.n;
  }

  begin(timeS: number): void {
    this.n = 0;
    this.uniforms.uniforms.uTime = timeS % 1000;
  }

  /** One body centred on (x, y), `hw` by `hh` metres to its edges, turned by `angle` (clockwise on the screen). */
  add(
    kind: VolumeKind,
    x: number,
    y: number,
    hw: number,
    hh: number,
    tones: VolumeTones,
    alpha = 1,
    seed = 0,
    k = 0,
    angle = 0,
  ): void {
    if (this.n >= MOST || alpha <= 0.004 || hw <= 0.002 || hh <= 0.002) return;
    const o = this.n++ * FLOATS;
    const { floats: f, words: w } = this;
    f[o] = x;
    f[o + 1] = y;
    f[o + 2] = hw;
    f[o + 3] = hh;
    f[o + 4] = Math.cos(angle);
    f[o + 5] = Math.sin(angle);
    f[o + 6] = kind;
    f[o + 7] = seed - Math.floor(seed);
    f[o + 8] = Math.min(1, alpha);
    f[o + 9] = k;
    w[o + 10] = abgr(tones.deep);
    w[o + 11] = abgr(tones.hot);
    w[o + 12] = abgr(tones.core);
  }

  /** A body of fire with its foot at (x, y), `spent` (0 to 1) of the way to burning out. */
  flame(
    x: number,
    y: number,
    wide: number,
    tall: number,
    tones: VolumeTones,
    alpha = 1,
    seed = 0,
    lean = 0,
    spent = 0,
  ): void {
    this.add(
      VOLUME.flame,
      x + (Math.sin(lean) * tall) / 2,
      y - (Math.cos(lean) * tall) / 2,
      wide,
      tall / 2,
      tones,
      alpha,
      seed,
      spent,
      lean,
    );
  }

  /** A round beam from one point to another, `wide` metres to its edge. */
  tube(
    ax: number,
    ay: number,
    bx: number,
    by: number,
    wide: number,
    tones: VolumeTones,
    alpha = 1,
    seed = 0,
    kind: VolumeKind = VOLUME.tube,
  ): void {
    const len = Math.hypot(bx - ax, by - ay);
    this.add(kind, (ax + bx) / 2, (ay + by) / 2, len / 2, wide, tones, alpha, seed, 0, Math.atan2(by - ay, bx - ax));
  }

  /** A round-bodied ring `rad` metres out (and `flat` of that up the screen), its body `wide` metres across. */
  ring(x: number, y: number, rad: number, flat: number, wide: number, tones: VolumeTones, alpha = 1, seed = 0): void {
    const reach = rad / 0.8;
    const k = Math.min(1, Math.max(0, (1 - wide / 2 / (reach * 0.2)) / 0.94));
    this.add(VOLUME.ring, x, y, reach, reach * flat, tones, alpha, seed, k);
  }

  /** A chain through these points, `half` metres to its edge, `run` metres of it already past the first point (so its links travel). */
  chain(pts: readonly { x: number; y: number }[], half: number, tones: VolumeTones, alpha = 1, run = 0): void {
    let gone = run / half;
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1]!, pts[i]!];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      const turn = Math.atan2(b.y - a.y, b.x - a.x);
      this.add(VOLUME.chain, (a.x + b.x) / 2, (a.y + b.y) / 2, len / 2, half, tones, alpha, 0, gone, turn);
      gone = (gone + len / half) % 7;
    }
  }

  /** Light falling on whatever is behind it. */
  light(x: number, y: number, r: number, tones: VolumeTones, alpha: number, flat = 1): void {
    this.add(VOLUME.light, x, y, r, r * flat, tones, alpha);
  }

  /** Hands the frame's bodies to the GPU. */
  end(): void {
    if (this.n > 0 && HAS_SCREEN) this.mesh ??= this.build();
    if (this.mesh) this.mesh.visible = this.n > 0;
    if (this.n === 0) return;
    this.geometry.instanceCount = this.n;
    this.buffer.update(this.n * FLOATS * 4);
  }

  destroy(): void {
    this.root.destroy({ children: true });
    this.geometry.destroy(true);
  }
}

const tint = (c: number, to: number, k: number): number => {
  const ch = (shift: number) => Math.round(((c >> shift) & 255) * (1 - k) + to * k) << shift;
  return ch(16) | ch(8) | ch(0);
};
const made = new Map<number, VolumeTones>();

/** The shadowed, body and lit colours of something of one colour. */
export function tonesOf(colour: number): VolumeTones {
  let t = made.get(colour);
  if (!t) {
    t = { deep: tint(colour, 0, 0.58), hot: colour, core: tint(colour, 255, 0.62) };
    made.set(colour, t);
  }
  return t;
}
