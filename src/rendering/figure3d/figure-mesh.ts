import {
  Color,
  GlProgram,
  Matrix,
  RenderContainer,
  type Renderer,
  Shader,
  State,
  UniformGroup,
  type WebGLRenderer,
} from 'pixi.js';
import type { Point, SolvedSkeleton } from '../../animation/skeleton';
import { graphicsDetail } from '../graphics-quality';
import { INK_GLSL } from '../painted-light';
import type { SpiritLook } from '../premium-model';
import type { FigureModel, FigureParts } from './figure-model';
import { drawnAt, FIGURE_BONES, FIGURE_VIEW, type Lay, layFlat, poseBones, type TailPose } from './figure-pose';
import { poseHands, tiltHand } from './hand-pose';
import { poseRabbit } from './rabbit-pose';

const BONES = FIGURE_BONES.length;
/** How many figures share the depth range of one frame before it is wiped: each has its own slice, so figures still cover each other in drawing order. */
const SLICES = 128;

/** Light from the upper left: how far right and down the floor a point one metre up throws its shadow (as `body-volume.ts` has it for flat figures). */
const THROW = [0.75, 0.2] as const;
/**
 * The layers of a cast shadow, widest first: how much wider than the body it starts, how much more it widens for each metre up, and how dark it is. Together
 * they are sharp and dark at the feet and soft and faint at the head.
 */
const CAST_SOFT = [
  [0.035, 0.075, 0.13],
  [0.016, 0.04, 0.15],
  [0.003, 0.012, 0.2],
] as const;

const VERTEX = `#version 300 es
in vec4 aPlace; in vec4 aNormal; in vec4 aColour; in vec4 aMaterial; in vec4 aBones;
uniform mat3 uProjectionMatrix; uniform mat3 uWorldTransformMatrix;
uniform mat3 uFigure; uniform vec4 uBone[${BONES * 3}]; uniform vec4 uView; uniform vec4 uShape; uniform vec2 uSlice; uniform float uFlip;
uniform vec4 uCast; uniform vec2 uCastAt;
out vec3 vNormal; out vec4 vColour; out vec4 vMaterial; out float vHeight; out vec3 vRest;
${INK_GLSL}
void main() {
  vec3 p = aPlace.xyz * 4.0;
  bool flame = uShape.x > 1.5 && uShape.x < 2.5;
  if (flame) {
    float t = aColour.r, phase = aMaterial.a * 6.283;
    p.xz += vec2(sin(uShape.y * 9.0 + phase - t * 5.0), cos(uShape.y * 7.3 + phase * 1.7 - t * 4.0)) * t * t * 0.045;
    p.y += t * 0.03 * sin(uShape.y * 13.0 + phase);
  }
  int a = int(aBones.x * 255.0 + 0.5) * 3, b = int(aBones.y * 255.0 + 0.5) * 3;
  vec4 r0 = mix(uBone[b], uBone[a], aBones.z), r1 = mix(uBone[b + 1], uBone[a + 1], aBones.z), r2 = mix(uBone[b + 2], uBone[a + 2], aBones.z);
  vec4 q = vec4(p, 1.0);
  vec3 w = vec3(dot(r0, q), dot(r1, q), dot(r2, q));
  // A limb pointing at the viewer is drawn shorter: its surface must turn with the squash, or the outline shows through its near side as a loose arc.
  vec3 c0 = cross(r1.xyz, r2.xyz), c1 = cross(r2.xyz, r0.xyz), c2 = cross(r0.xyz, r1.xyz);
  vec3 n = vec3(dot(c0, aNormal.xyz), dot(c1, aNormal.xyz), dot(c2, aNormal.xyz)) * sign(dot(r0.xyz, c0));
  n /= max(length(n), 1e-9);
  vRest = p;
  bool shadowed = uShape.x > 2.5;
  if (shadowed) w += n * (uShape.y + uShape.z * max(w.y, 0.0));
  if (uShape.x < 0.5) {
    // A pen line of one width.
    w += n * uShape.z;
  }
  // Fire rises whichever way the limb it burns on points.
  if (flame) w.y += aColour.r * aColour.r * 0.07;
  // Turned toward the viewer, then looked down on.
  float near = w.x * uView.y + w.z * uView.x;
  vec3 v = vec3(w.x * uView.x - w.z * uView.y, w.y * uView.z - near * uView.w, near * uView.z + w.y * uView.w);
  float nn = n.x * uView.y + n.z * uView.x;
  vNormal = vec3(n.x * uView.x - n.z * uView.y, n.y * uView.z - nn * uView.w, nn * uView.z + n.y * uView.w);
  vColour = aColour; vMaterial = aMaterial; vHeight = w.y;
  if (shadowed) {
    // Where the point is drawn (tilted, lifted and turned with the figure), how high above the floor that is, and where its shadow falls.
    float deep = near * uView.w;
    vec2 drawn = uCast.xy * v.x + uCast.zw * -v.y + uCastAt.xy;
    float up = max(0.0, deep - drawn.y);
    vHeight = up;
    vec3 flat_ = uProjectionMatrix * uWorldTransformMatrix * uFigure * vec3(drawn.x + up * ${THROW[0].toFixed(2)}, deep + up * ${THROW[1].toFixed(2)}, 1.0);
    // One depth for the whole layer: wherever limbs overlap, the floor is still darkened only once.
    gl_Position = vec4(flat_.xy, uSlice.x + (uShape.y - 0.02) * uSlice.y * 4.0, 1.0);
    return;
  }
  vec3 at = uProjectionMatrix * uWorldTransformMatrix * uFigure * vec3(v.x, -v.y, 1.0);
  // The unseen body that hides a see-through one's far side lies a hair behind it.
  float behind = uShape.x > 0.6 && uShape.x < 0.9 ? 0.003 : 0.0;
  gl_Position = vec4(at.xy, uSlice.x - (clamp(v.z / 6.0, -0.5, 0.5) - behind) * uSlice.y, 1.0);
}`;

/** Every body, fighter or animal, is flat ink art (owner, 25/12/2026: "for the stickmen turn it back to 2D but keep the details"; the animals and ink creatures the same day). */
const PAINT = `
  // Drawn, not modelled: ink-art tones with firm edges, over the texture of what it is made of.
  if (n.z < 0.0) n = -n;
  float zone = vMaterial.a, rough = max(vColour.a, 0.05), metal = vMaterial.g, glow = vMaterial.b;
  vec3 m = vec3(n.x * uFlip, n.y, n.z);
  vec3 base = mix(vColour.rgb, uSkin.rgb * dot(vColour.rgb, vec3(0.6, 0.3, 0.1)) * 3.0, zone * uSkin.a);
  base = max(mix(vec3(dot(base, vec3(0.3, 0.55, 0.15))), base, 1.2), 0.0);
  // Marks of the pen fixed to its own surface: threads of cloth, scratches on metal and leather, and a few dabs on skin and stone.
  float fine = clamp(1.4 - 90.0 * max(length(dFdx(vRest)), length(dFdy(vRest))), 0.0, 1.0);
  float woven = smoothstep(0.62, 0.86, rough) * (1.0 - metal);
  float thread = inkNoise(vRest * mix(vec3(60.0), mix(vec3(120.0, 22.0, 120.0), vec3(24.0, 170.0, 24.0), step(0.5, metal)), max(woven, step(0.5, metal))));
  float dab = inkNoise(vRest * vec3(13.0, 7.0, 13.0)) - 0.5;
  float turn = dot(m, vec3(-0.556, 0.654, 0.513)) + dab * 0.14;
  // Three flat paints with cut edges: shade, its own colour, light. Nothing blends from one to the next, so the body reads as a drawing with depth and not
  // as a model under a lamp.
  float edge = 0.012 + 0.6 * fwidth(turn);
  float shade = 1.0 - smoothstep(-edge, edge, turn - 0.05), deep = 1.0 - smoothstep(-edge, edge, turn + 0.46), light = smoothstep(-edge, edge, turn - 0.8);
  vec3 c = mix(base, base * vec3(0.55, 0.5, 0.66), shade);
  c = mix(c, base * vec3(0.36, 0.31, 0.46), deep);
  c = mix(c, mix(base * 1.2, vec3(1.0, 0.97, 0.88), 0.12 + 0.55 * metal), light);
  c *= 1.0 + 0.16 * (smoothstep(0.62, 0.68, thread) - smoothstep(0.38, 0.32, thread)) * fine * (0.55 + 0.45 * woven);
  // Hatching where the light runs out.
  float hatch = abs(fract((vRest.x * uFlip * 0.7 + vRest.y + vRest.z * 0.5) * 26.0 + dab * 0.5) - 0.5);
  c = mix(c, c * 0.68, smoothstep(0.2, 0.12, hatch) * fine * shade * (1.0 - deep) * smoothstep(-0.34, -0.1, turn) * 0.75);
  // The pen goes round each form again on its dark side, heavy where it turns away.
  float side = 0.5 + 0.5 * dot(normalize(m.xy + 1e-4), vec2(0.65, -0.76));
  c = mix(c, INK, smoothstep(0.02, 0.0, n.z - 0.1 - 0.2 * side * side) * 0.88);
`;

const FRAGMENT = `#version 300 es
in vec3 vNormal; in vec4 vColour; in vec4 vMaterial; in float vHeight; in vec3 vRest;
uniform vec4 uWorldColorAlpha; uniform vec4 uShape; uniform vec4 uTint; uniform vec4 uFlash; uniform vec4 uInk; uniform vec3 uEmber; uniform vec3 uHot; uniform vec4 uSkin; uniform float uFlip;
uniform vec4 uSpirit; uniform vec3 uSpiritDeep; uniform vec3 uSpiritBright; uniform vec2 uSpiritAct;
out vec4 finalColor;
${INK_GLSL}
/** How hot the edge of a body of light burns where it is still taking shape, or -1 where nothing of it is there yet. */
float forming() {
  float edge = uSpiritAct.y * 2.7 - 0.12 + (inkNoise(vRest * 9.0 + uShape.y) - 0.5) * 0.35 - vHeight;
  return edge < 0.0 ? -1.0 : 1.0 - smoothstep(0.0, 0.3, edge);
}
void main() {
  float shown = uTint.a * uWorldColorAlpha.a;
  if (uShape.x > 2.5) {
    float a = uShape.w * shown * (1.0 - 0.6 * smoothstep(0.2, 2.2, vHeight));
    finalColor = vec4(vec3(0.045, 0.03, 0.075) * a, a);
    return;
  }
  vec3 n = normalize(vNormal);
  bool spirit = uSpirit.a > 0.0;
  float born = spirit && uSpiritAct.y < 1.0 ? forming() : 0.0;
  if (born < 0.0) discard;
  if (uShape.x > 0.6 && uShape.x < 0.9) {
    finalColor = vec4(0.0);
    return;
  }
  if (spirit && uShape.x < 0.5) {
    // A line of light instead of a line of ink; it burns brighter while the spirit is under orders.
    if (n.z > 0.0) discard;
    float beat = 0.86 + 0.14 * sin(uShape.y * 3.0 - vHeight * 4.0);
    vec3 line = mix(mix(uSpirit.rgb, uSpiritBright, 0.45 + 0.5 * uSpiritAct.x), uFlash.rgb, uFlash.a * 0.85);
    finalColor = vec4(line * beat, 0.9) * shown;
    return;
  }
  if (uShape.x < 0.5) {
    // The outline: only the far side of a slightly larger body shows past its edges.
    if (n.z > 0.0) discard;
    finalColor = vec4(mix(INK, uFlash.rgb, uFlash.a * 0.85), 1.0) * shown;
    return;
  }
  if (uShape.x > 1.5) {
    float t = vColour.r, heat = vColour.g, f = abs(n.z);
    vec3 c = mix(mix(uEmber, uHot, 0.35 + 0.65 * heat), uEmber * mix(0.75, 1.0, heat), smoothstep(0.1, 0.95, t));
    c *= mix(0.75, 1.2, f) * (1.0 + 0.25 * heat);
    float a = mix(0.8, 0.92, heat) * smoothstep(0.0, 0.5, f) * (1.0 - smoothstep(0.7, 1.05, t)) * uShape.w;
    finalColor = vec4(min(c, vec3(1.0)) * a, a * 0.85) * shown;
    return;
  }
${PAINT}  if (spirit) {
    // Its paint only says how light each part is: that picks the jade it glows in. Edges turned from the viewer gather light, slow bands rise through it, and
    // it is seen through most where it faces us.
    float lum = dot(c, vec3(0.3, 0.55, 0.15)), rim = pow(1.0 - n.z, 2.2), power = uSpiritAct.x;
    float band = smoothstep(0.55, 0.8, inkNoise(vec3(vRest.x * 3.0, vRest.y * 2.2 - uShape.y * 0.9, vRest.z * 3.0)));
    vec3 g = mix(uSpiritDeep, uSpirit.rgb, smoothstep(0.03, 0.42, lum));
    g = mix(g, uSpiritBright, smoothstep(0.5, 1.0, lum) * 0.75);
    g = mix(g, uSpiritBright, clamp(rim * 0.42 + band * 0.1 + step(0.6, glow) * 0.8 + power * 0.14, 0.0, 1.0));
    g = mix(g, vec3(0.93, 1.0, 0.96), born * 0.9);
    g = mix(g, uFlash.rgb, uFlash.a * 0.8);
    float a = clamp(uSpirit.a + 0.3 * smoothstep(0.3, 0.9, lum) + rim * 0.35 + band * 0.08 + power * 0.1 + born, 0.0, 1.0) * shown;
    // Lit from within: it adds a little of its own light to what is behind it.
    finalColor = vec4(min(g * (1.0 + 0.12 * power), vec3(1.0)) * a, a * (0.93 - 0.08 * power));
    return;
  }
  c = mix(c, uTint.rgb * dot(c, vec3(0.3, 0.55, 0.15)) * 1.3, uInk.a);
  float beat = 0.85 + 0.15 * sin(uShape.y * 4.0 + vHeight * 5.0);
  // Fire glows in the fire's colours, any other light in its own.
  vec3 fire = uEmber * smoothstep(0.0, 0.5, glow) * 0.75 + uHot * smoothstep(0.45, 1.0, glow) * 0.6;
  c = mix(c + fire * beat * zone * (1.0 - uInk.a), vColour.rgb * (0.8 + 0.3 * n.z) * beat, step(0.6, glow) * (1.0 - zone));
  c = mix(c, uFlash.rgb, uFlash.a);
  finalColor = vec4(min(c, vec3(1.0)), 1.0) * shown;
}`;

export interface FigureState {
  /** What the near and the far hand's fingers do (`hand-pose.ts`); a body without finger bones ignores it. */
  readonly hands?: readonly [Float32Array, Float32Array];
  /** An animal moves by its own gait, not by a stickman's skeleton: how fast it is going (0..1). */
  readonly gait?: number | undefined;
  /** Seconds since that animal was knocked out. */
  readonly faintS?: number | undefined;
  /** Winged bodies: how far the wings are open, and how hard they beat (0..1 each). */
  readonly wings?: { readonly spread: number; readonly flap: number };
  /** How far a hinged jaw is open (0..1). */
  readonly jaw?: number;
  /** How fast the body is moving (0..1): long hair and ribbons stream behind it. */
  readonly motion?: number;
  /** How far the back is rounded over, radians. */
  readonly stoop?: number;
  /** How far a great belly holds the arms out, metres. */
  readonly girth?: number;
  /** The head tossed back or bowed, and how a tail is held, for a creature that has one. */
  readonly nod?: number | undefined;
  readonly tail?: TailPose | undefined;
  /** Render clock, seconds. */
  readonly t: number;
  /** 1 = drawn as modelled, -1 = the container mirrors it (the light must still come from the same side of the screen). */
  readonly facing: 1 | -1;
  readonly flash: number;
  readonly flashColour: number;
  /** 0 = its own fire, 1 = blue fire. */
  readonly blue?: number;
  /** The whole body leaning to one colour (aged, enraged). */
  readonly tint?: { readonly colour: number; readonly k: number } | undefined;
  /** Outline width, metres. */
  readonly outlineM: number;
  /** Flames on or off (0..1). */
  readonly fire?: number;
  /** A body of light: its colours, how strongly it burns under orders (0..1) and how much of it has taken shape from the ground up (0..1). */
  readonly spirit?: { readonly look: SpiritLook; readonly power: number; readonly formed: number } | undefined;
}

type Draw = (pass: number, start: number, size: number, shape?: readonly [number, number, number]) => void;
/** The pass that only marks where a body is. */
const HIDE = 0.75;

type RGB = readonly [number, number, number];
const mix3 = (a: RGB, b: RGB, k: number): [number, number, number] => [
  a[0] + (b[0] - a[0]) * k,
  a[1] + (b[1] - a[1]) * k,
  a[2] + (b[2] - a[2]) * k,
];
const FIRE = { ember: [1, 0.3, 0.03], hot: [1, 0.78, 0.3], ink: [0.1, 0.02, 0.01] } as const;
const BLUE = { ember: [0.04, 0.3, 1], hot: [0.5, 0.88, 1], ink: [0.01, 0.03, 0.12], skin: [0.03, 0.05, 0.13] } as const;

/** Whole bodies on High lighting and in pictures, light ones in a fight on anything less. */
let everyTriangle = false;
const partsOf = (m: FigureModel): FigureParts =>
  everyTriangle || graphicsDetail().lighting === 'high' ? m.full : m.thin;

/** Draw something with every triangle the bodies have, whatever the settings: for portraits and the select screen. */
export function inFullDetail<T>(draw: () => T): T {
  everyTriangle = true;
  try {
    return draw();
  } finally {
    everyTriangle = false;
  }
}

let program: GlProgram | null = null;
function figureProgram(): GlProgram {
  program ??= GlProgram.from({
    vertex: VERTEX,
    fragment: FRAGMENT,
    name: 'figure3d',
    preferredFragmentPrecision: 'highp',
  });
  return program;
}
let slice = 0;

/** One body in the scene: a stickman or an animal, drawn as flat ink art. It is an ordinary Pixi child: its container's place, size, mirroring, turn, masks and fading all apply. */
export class FigureMesh extends RenderContainer {
  protected readonly bone = new Float32Array(BONES * 12);
  private readonly uniforms = new UniformGroup({
    uFigure: { value: new Float32Array(9), type: 'mat3x3<f32>' },
    uBone: { value: this.bone, type: 'vec4<f32>', size: BONES * 3 },
    uView: {
      value: new Float32Array([
        Math.cos(FIGURE_VIEW.turnRad),
        Math.sin(FIGURE_VIEW.turnRad),
        Math.cos(FIGURE_VIEW.pitchRad),
        Math.sin(FIGURE_VIEW.pitchRad),
      ]),
      type: 'vec4<f32>',
    },
    uShape: { value: new Float32Array(4), type: 'vec4<f32>' },
    uSlice: { value: new Float32Array(2), type: 'vec2<f32>' },
    uTint: { value: new Float32Array(4), type: 'vec4<f32>' },
    uFlash: { value: new Float32Array(4), type: 'vec4<f32>' },
    uInk: { value: new Float32Array(4), type: 'vec4<f32>' },
    uEmber: { value: new Float32Array(3), type: 'vec3<f32>' },
    uHot: { value: new Float32Array(3), type: 'vec3<f32>' },
    uSkin: { value: new Float32Array(4), type: 'vec4<f32>' },
    uFlip: { value: 1, type: 'f32' },
    uSpirit: { value: new Float32Array(4), type: 'vec4<f32>' },
    uSpiritDeep: { value: new Float32Array(3), type: 'vec3<f32>' },
    uSpiritBright: { value: new Float32Array(3), type: 'vec3<f32>' },
    uSpiritAct: { value: new Float32Array([0, 1]), type: 'vec2<f32>' },
    uCast: { value: new Float32Array([1, 0, 0, 1]), type: 'vec4<f32>' },
    uCastAt: { value: new Float32Array(2), type: 'vec2<f32>' },
  });
  private shader: Shader | null = null;
  private readonly solid = new State();
  private readonly glow = new State();
  private fire = 1;
  private spirit = false;
  private outlineM = 0.012;
  private t = 0;

  /** Something worn, drawn with the body so that limbs in front of it cover it. */
  worn: PropMesh | null = null;

  /** Change into another body on the same bones. */
  wear(model: FigureModel): void {
    this.model = model;
  }

  constructor(
    protected model: FigureModel,
    /** Flat ink art, or (animals) rounded by the light. */
  ) {
    super({});
    this.label = 'figure3d';
    for (const s of [this.solid, this.glow]) {
      s.blend = true;
      s.depthTest = true;
      s.culling = false;
    }
    this.solid.depthMask = true;
    this.glow.depthMask = false;
  }

  /** Put the body in this frame's pose. */
  pose(s: SolvedSkeleton, look: FigureState): void {
    const { spread, flap } = look.wings ?? { spread: 0.3, flap: 0 };
    // The same beat as ever: a slow breath at rest, quick strokes in flight.
    const beat = Math.sin(look.t * (1.6 + flap * 5)) * (0.07 + flap * 0.2);
    if (look.gait !== undefined) poseRabbit(look.t, look.gait, this.bone, look.faintS);
    else
      poseBones(s, this.model.rest, this.bone, {
        wings: { spread, lift: (0.3 - spread) * 1.25 + 0.55 + beat },
        stoop: look.stoop ?? 0,
        girth: look.girth ?? 0,
        nod: look.nod ?? 0,
        ...(look.tail && { tail: look.tail }),
        jaw: (look.jaw ?? 0) * 0.6,
        hair: Math.sin(look.t * 2.4) * 0.06 + (look.motion ?? 0) * (0.4 + 0.1 * Math.sin(look.t * 9)),
      });
    const { hand, rest } = this.model;
    if (hand !== undefined && look.hands) poseHands(look.hands, rest, hand, this.bone);
    this.light(look);
  }

  /** Bring a posed hand (0 near, 1 far) round to a handle drawn along `angle`. */
  grasp(which: 0 | 1, angle: number): void {
    if (this.model.hand !== undefined) tiltHand(which, angle, this.model.rest, this.bone);
  }

  /** Where a point of the head is in this pose: so far ahead of its middle and above it, in head radii. */
  onHead(ahead: number, up: number): { x: number; y: number } {
    const { rest } = this.model;
    const r = rest.headRadius;
    const middle = rest.thigh + rest.shin + rest.spine + rest.neck + r;
    return drawnAt(this.bone, 'head', [ahead * r, middle + up * r, 0]);
  }

  /** Seen from another side: turned `rad` from a pure side view toward the viewer, `down` metres down the screen for each metre nearer (the floor's own slope). */
  protected seenFrom(rad: number, down: number): void {
    (this.uniforms.uniforms.uView as Float32Array).set([Math.cos(rad), Math.sin(rad), 1, down]);
  }

  /** This frame's colours, flash, outline and clock. */
  light(look: FigureState): void {
    const u = this.uniforms.uniforms;
    const blue = look.blue ?? 0;
    const set = (to: Float32Array, rgb: RGB, a?: number): void => {
      to.set(rgb);
      if (a !== undefined) to[3] = a;
    };
    set(u.uEmber as Float32Array, mix3(FIRE.ember, BLUE.ember, blue));
    set(u.uHot as Float32Array, mix3(FIRE.hot, BLUE.hot, blue));
    set(u.uSkin as Float32Array, BLUE.skin, blue);
    set(u.uInk as Float32Array, mix3(FIRE.ink, BLUE.ink, blue), look.tint?.k ?? 0);
    set(u.uFlash as Float32Array, rgbOf(look.flashColour), Math.min(1, look.flash));
    set(u.uTint as Float32Array, rgbOf(look.tint?.colour ?? 0xffffff));
    u.uFlip = look.facing;
    this.spirit = look.spirit !== undefined;
    if (look.spirit) {
      const { look: jade, power, formed } = look.spirit;
      set(u.uSpirit as Float32Array, rgbOf(jade.body), jade.solid);
      set(u.uSpiritDeep as Float32Array, rgbOf(jade.deep));
      set(u.uSpiritBright as Float32Array, rgbOf(jade.bright));
      (u.uSpiritAct as Float32Array).set([power, formed]);
      // Its flames are of the same light.
      set(u.uEmber as Float32Array, rgbOf(jade.body));
      set(u.uHot as Float32Array, rgbOf(jade.bright));
    } else (u.uSpirit as Float32Array)[3] = 0;
    this.fire = look.fire ?? 1;
    this.outlineM = look.outlineM;
    this.t = look.t;
  }

  override render(any: Renderer): void {
    const { at, solid, trim, flame } = partsOf(this.model);
    this.paint(any, this, (draw) => {
      this.passes(draw, [at, solid], [at, solid + trim]);
      if (this.fire > 0.01) draw(2, at + solid + trim, flame);
    });
    if (this.worn?.visible) this.worn.paintItem(any, this, true);
  }

  /** Draw the fists again, over whatever they hold. */
  paintFists(any: Renderer, from: RenderContainer, near: boolean, far: boolean): void {
    const m = partsOf(this.model);
    const start = m.at + m.solid - m.near - m.far;
    this.paint(any, from, (draw) => {
      if (near) this.passes(draw, [start, m.near], [start, m.near]);
      if (far) this.passes(draw, [start + m.near, m.far], [start + m.near, m.far]);
    });
  }

  /**
   * Throw the body's own shadow on the floor in `layers` soft layers. `placed` is how the figure stands in the shadow's own space, whose
   * origin is on the floor.
   */
  paintCast(any: Renderer, from: RenderContainer, placed: Matrix, layers: number, dark: number): void {
    const u = this.uniforms.uniforms;
    (u.uCast as Float32Array).set([placed.a, placed.b, placed.c, placed.d]);
    (u.uCastAt as Float32Array).set([placed.tx, placed.ty]);
    const used = CAST_SOFT.slice(-layers);
    const share = dark / used.reduce((sum, l) => sum + l[2], 0);
    this.paint(any, from, (draw) => {
      for (const [wide, more, alpha] of used)
        draw(3, this.model.cast.at, this.model.cast.solid, [wide, more, alpha * share]);
    });
  }

  /**
   * The pen line round some triangles and their paint. A body that is seen through hides its own far side first (`HIDE`), and its line goes on last, so that
   * neither shows through its front.
   */
  protected passes(draw: Draw, line: readonly [number, number], body: readonly [number, number]): void {
    if (this.spirit) draw(HIDE, ...body);
    else draw(0, ...line);
    draw(1, ...body);
    if (this.spirit) draw(0, ...line);
  }

  protected paint(
    any: Renderer,
    from: RenderContainer,
    passes: (draw: Draw) => void,
    /** Drawn at the same depths as the figure before it, not over it. */
    among = false,
  ): void {
    const renderer = any as WebGLRenderer;
    const gl = renderer.gl;
    if (!gl) return;
    this.shader ??= new Shader({
      glProgram: figureProgram(),
      resources: { figureUniforms: this.uniforms },
    });
    renderer.renderTarget.ensureDepthStencil();
    if (!among && ++slice >= SLICES) {
      slice = 0;
      gl.depthMask(true);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      renderer.state.resetState();
    }
    const u = this.uniforms.uniforms;
    matrix(from.relativeGroupTransform, u.uFigure as Float32Array);
    (u.uTint as Float32Array)[3] = from.groupAlpha;
    const deep = 2 / SLICES;
    (u.uSlice as Float32Array).set([1 - (slice + 0.5) * deep, deep * 0.98]);
    this.shader.groups[100] = renderer.globalUniforms.bindGroup;
    passes((pass, start, size, shape) => {
      if (size === 0) return;
      (u.uShape as Float32Array).set([pass, ...(shape ?? [this.t, this.outlineM, this.fire])]);
      this.uniforms.update();
      renderer.encoder.draw({
        geometry: this.model.geometry,
        shader: this.shader!,
        state: pass === 2 ? this.glow : this.solid,
        topology: 'triangle-list',
        start,
        size,
      });
    });
  }

  override destroy(): void {
    this.shader?.destroy();
    this.shader = null;
    super.destroy();
  }
}

/** One held or worn thing out of the `props` file, laid piece by piece on the line its flat drawing has. */
export class PropMesh extends FigureMesh {
  /** Where its pieces lie this frame. */
  private readonly lies: Lay[] = [];

  constructor(
    model: FigureModel,
    readonly id: string,
  ) {
    super(model);
    this.label = `prop-${id}`;
    if (!model.items?.[id]) throw new Error(`no such held item: ${id}`);
  }

  /** Lay one of its moving pieces (0 is the whole of a one-piece item). */
  lay(at: Lay, slot = 0): this {
    layFlat(at, this.bone, slot);
    this.lies[slot] = at;
    return this;
  }

  /** The angle of the piece whose line passes nearest `hand`, and by how much it misses it. */
  through(hand: Point): { readonly angle: number; readonly missM: number } {
    let best = { angle: 0, missM: Number.POSITIVE_INFINITY };
    for (const { x, y, angle } of this.lies) {
      const [dx, dy] = [hand.x - x, hand.y - y];
      const missM = Math.abs(dy * Math.cos(angle) - dx * Math.sin(angle)) + 0.02 * Math.hypot(dx, dy);
      if (missM < best.missM) best = { angle, missM };
    }
    return best;
  }

  override render(any: Renderer): void {
    this.paintItem(any, this, false);
  }

  paintItem(any: Renderer, from: RenderContainer, among: boolean): void {
    const [start, ink, solid, trim] = partsOf(this.model).items![this.id]!;
    this.paint(
      any,
      from,
      (draw) => {
        this.passes(draw, [start, ink + solid], [start + ink, solid + trim]);
      },
      among,
    );
  }
}

/** The fists of a body once more, placed in the scene above the thing they hold. */
export class FigureFists extends RenderContainer {
  near = false;
  far = false;

  constructor(private readonly body: FigureMesh) {
    super({});
    this.label = 'figure3d-fists';
  }

  override render(renderer: Renderer): void {
    if (this.near || this.far) this.body.paintFists(renderer, this, this.near, this.far);
  }
}

/** The body's shadow on the floor, placed in the scene under everything that stands there. */
export class FigureCast extends RenderContainer {
  /** How the figure stands in this node's space. */
  readonly placed = new Matrix();
  /** Soft layers (1 to 3) and how dark they are together. */
  layers = 2;
  dark = 0.5;

  constructor(private readonly body: FigureMesh) {
    super({});
    this.label = 'figure3d-cast';
  }

  override render(renderer: Renderer): void {
    if (this.dark > 0.01) this.body.paintCast(renderer, this, this.placed, this.layers, this.dark);
  }
}

const rgbCache = new Map<number, RGB>();
function rgbOf(colour: number): RGB {
  let c = rgbCache.get(colour);
  if (!c) {
    const [r = 1, g = 1, b = 1] = new Color(colour).toRgbArray() as number[];
    c = [r, g, b];
    rgbCache.set(colour, c);
  }
  return c;
}

function matrix(m: Matrix, to: Float32Array): void {
  to.set([m.a, m.b, 0, m.c, m.d, 0, m.tx, m.ty, 1]);
}
