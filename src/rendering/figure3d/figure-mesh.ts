import {
  Color,
  GlProgram,
  type Matrix,
  RenderContainer,
  type Renderer,
  Shader,
  State,
  UniformGroup,
  type WebGLRenderer,
} from 'pixi.js';
import type { SolvedSkeleton } from '../../animation/skeleton';
import { INK, INK_GLSL, inked } from '../graphic-black';
import type { FigureModel } from './figure-model';
import { FIGURE_BONES, FIGURE_VIEW, type Lay, layFlat, poseBones, shrinkHand } from './figure-pose';
import { poseRabbit } from './rabbit-pose';

const BONES = FIGURE_BONES.length;
/** How many figures share the depth range of one frame before it is wiped: each has its own slice, so figures still cover each other in drawing order. */
const SLICES = 64;

/**
 * The painted light (TD-413), in place of the soft one: a lit tone and a shadow tone with a brushed edge between them, black ink where the body turns right
 * away from the light, and short hatching along that edge, all fixed to the body's own surface so nothing swims as it moves. No shine.
 */
const PAINTED = `
  {
    vec3 own = vColour.rgb;
    own = mix(own, uSkin.rgb * 1.6, zone * uSkin.a);
    float brush = inkNoise(vRest * vec3(26.0, 9.0, 26.0)) - 0.5;
    float d = dot(m, normalize(vec3(-0.5, 0.62, 0.6))) + brush * 0.3;
    float light = smoothstep(${(INK.shadow - 0.05).toFixed(3)}, ${(INK.shadow + 0.05).toFixed(3)}, d);
    float high = smoothstep(0.72, 0.8, d);
    // Dark cloth keeps enough tone to be read against the ink.
    vec3 body = inkMute(own, ${INK.mute.toFixed(2)}) * 0.92 + 0.035;
    vec3 shade = body * vec3(0.40, 0.39, 0.44);
    vec3 paint = mix(shade, body * mix(0.95, 1.06, inkNoise(vRest * 17.0)), light);
    paint = mix(paint, mix(paint, PAPER, 0.16 + 0.12 * metal), high);
    // Hatching: slanted strokes that thin out as they reach into the light.
    float edge = smoothstep(${(INK.shadow - 0.34).toFixed(3)}, ${(INK.shadow - 0.1).toFixed(3)}, d) * (1.0 - smoothstep(${(INK.shadow + 0.02).toFixed(3)}, ${(INK.shadow + 0.2).toFixed(3)}, d));
    float line = abs(fract((vRest.y * 1.0 + (vRest.x + vRest.z) * 0.8) * ${INK.hatch.toFixed(1)} + brush * 0.5) - 0.5);
    float patches = smoothstep(0.48, 0.62, inkNoise(vRest * 6.0 + 3.0));
    paint = mix(paint, INK, (1.0 - smoothstep(0.1, 0.17, line)) * edge * patches * 0.85);
    paint = mix(paint, INK, smoothstep(${(INK.pool + 0.08).toFixed(3)}, ${(INK.pool - 0.04).toFixed(3)}, d) * 0.9);
    // A dry-brushed edge of light on the lit side lifts dark clothes off a dark street.
    paint = mix(paint, mix(body, PAPER, 0.45), faced * pow(1.0 - n.z, 2.2) * light * smoothstep(0.1, 0.5, d) * 0.6);
    paint *= 1.0 + (inkNoise(vRest * 160.0) - 0.5) * ${(INK.grain * 3).toFixed(3)};
    c = mix(paint, uTint.rgb * dot(paint, vec3(0.3, 0.55, 0.15)) * 1.3, uInk.a);
  }`;

const VERTEX = `
in vec4 aPlace; in vec4 aNormal; in vec4 aColour; in vec4 aMaterial; in vec4 aBones;
uniform mat3 uProjectionMatrix; uniform mat3 uWorldTransformMatrix;
uniform mat3 uFigure; uniform vec4 uBone[${BONES * 3}]; uniform vec4 uView; uniform vec4 uShape; uniform vec2 uSlice; uniform float uFlip;
out vec3 vNormal; out vec4 vColour; out vec4 vMaterial; out float vHeight; out vec3 vRest;
${inked ? INK_GLSL : ''}
void main() {
  vec3 p = aPlace.xyz * 4.0;
  bool flame = uShape.x > 1.5;
  if (flame) {
    float t = aColour.r, phase = aMaterial.a * 6.283;
    p.xz += vec2(sin(uShape.y * 9.0 + phase - t * 5.0), cos(uShape.y * 7.3 + phase * 1.7 - t * 4.0)) * t * t * 0.045;
    p.y += t * 0.03 * sin(uShape.y * 13.0 + phase);
  }
  int a = int(aBones.x * 255.0 + 0.5) * 3, b = int(aBones.y * 255.0 + 0.5) * 3;
  vec4 r0 = mix(uBone[b], uBone[a], aBones.z), r1 = mix(uBone[b + 1], uBone[a + 1], aBones.z), r2 = mix(uBone[b + 2], uBone[a + 2], aBones.z);
  vec4 q = vec4(p, 1.0);
  vec3 w = vec3(dot(r0, q), dot(r1, q), dot(r2, q));
  vec3 n = normalize(vec3(dot(r0.xyz, aNormal.xyz), dot(r1.xyz, aNormal.xyz), dot(r2.xyz, aNormal.xyz)));
  vRest = p;
  if (uShape.x < 0.5) {
    ${
      inked
        ? `// A brushed contour: heavy on the side away from the light, thin and broken on the lit side.
    float away = 0.5 - 0.5 * dot(n, vec3(-0.45 * uFlip, 0.8, 0.3));
    w += n * uShape.z * mix(${INK.outlineLit.toFixed(2)}, ${INK.outline.toFixed(2)}, smoothstep(0.25, 0.8, away)) * (0.55 + 0.9 * inkNoise(p * 11.0));`
        : 'w += n * uShape.z;'
    }
  }
  // Fire rises whichever way the limb it burns on points.
  if (flame) w.y += aColour.r * aColour.r * 0.07;
  // Turned toward the viewer, then looked down on.
  float near = w.x * uView.y + w.z * uView.x;
  vec3 v = vec3(w.x * uView.x - w.z * uView.y, w.y * uView.z - near * uView.w, near * uView.z + w.y * uView.w);
  float nn = n.x * uView.y + n.z * uView.x;
  vNormal = vec3(n.x * uView.x - n.z * uView.y, n.y * uView.z - nn * uView.w, nn * uView.z + n.y * uView.w);
  vColour = aColour; vMaterial = aMaterial; vHeight = w.y;
  vec3 at = uProjectionMatrix * uWorldTransformMatrix * uFigure * vec3(v.x, -v.y, 1.0);
  gl_Position = vec4(at.xy, uSlice.x - clamp(v.z / 6.0, -0.5, 0.5) * uSlice.y, 1.0);
}`;

const FRAGMENT = `
in vec3 vNormal; in vec4 vColour; in vec4 vMaterial; in float vHeight; in vec3 vRest;
uniform vec4 uShape; uniform vec4 uTint; uniform vec4 uFlash; uniform vec4 uInk; uniform vec3 uEmber; uniform vec3 uHot; uniform vec4 uSkin; uniform float uFlip;
out vec4 finalColor;
${inked ? INK_GLSL : ''}
vec3 lit(vec3 n, vec3 l, vec3 base, float rough, float metal, vec3 light) {
  float d = max(dot(n, l), 0.0);
  vec3 h = normalize(l + vec3(0.0, 0.0, 1.0));
  float a = max(rough * rough, 0.02), a2 = a * a, nh = max(dot(n, h), 0.0);
  float g = nh * nh * (a2 - 1.0) + 1.0;
  float s = min(a2 / (3.1416 * g * g) * 0.25, 6.0);
  vec3 f0 = mix(vec3(0.04), base, metal);
  vec3 f = f0 + (1.0 - f0) * pow(1.0 - max(h.z, 0.0), 5.0);
  return light * d * (base * (1.0 - metal) + f * s);
}
void main() {
  vec3 n = normalize(vNormal);
  float shown = uTint.a;
  if (uShape.x < 0.5) {
    // The outline: only the far side of a slightly larger body shows past its edges.
    if (n.z > 0.0) discard;
    finalColor = vec4(mix(${inked ? 'INK' : 'uInk.rgb'}, uFlash.rgb, uFlash.a * 0.85), 1.0) * shown;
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
  // The far side of a sheet of cloth: lit like any other cloth, but it catches no edge of light (that made it look like glass).
  float faced = step(0.0, n.z);
  if (n.z < 0.0) n = -n;
  // White keeps room for light and shade.
  vec3 base = pow(vColour.rgb, vec3(2.2));
  base /= 1.0 + 1.2 * max(max(base.r, base.g), base.b);
  float zone = vMaterial.a, rough = max(vColour.a, 0.05), metal = vMaterial.g, glow = vMaterial.b;
  base = mix(base, uSkin.rgb * dot(base, vec3(0.6, 0.3, 0.1)) * 3.0, zone * uSkin.a);
  vec3 m = vec3(n.x * uFlip, n.y, n.z);
  vec3 c = base * (1.0 - 0.6 * metal) * mix(vec3(0.16, 0.14, 0.16), vec3(0.5, 0.55, 0.66), m.y * 0.5 + 0.5);
  c += lit(m, normalize(vec3(-0.52, 0.72, 0.56)), base, rough, metal, vec3(2.6, 2.4, 2.15));
  c += lit(m, normalize(vec3(0.85, 0.2, -0.05)), base, rough, metal, vec3(0.7, 0.85, 1.25));
  // Polished parts pick up the sky, everything a thin edge of light.
  c += metal * mix(vec3(0.05), vec3(0.95, 1.0, 1.1), smoothstep(0.05, 0.75, m.y)) * (1.0 - rough) * (base * 1.5 + 0.06);
  c += faced * pow(1.0 - n.z, 3.0) * vec3(0.1, 0.12, 0.17) * (0.4 + 0.6 * max(m.y, 0.0));
  c *= 1.18;
  c = c / (1.0 + max(max(c.r, c.g), c.b) * 0.3);
  c = pow(max(c, 0.0), vec3(1.0 / 2.2));
  c = mix(c, uTint.rgb * dot(c, vec3(0.3, 0.55, 0.15)) * 1.3, uInk.a);
  ${inked ? PAINTED : ''}
  float beat = 0.85 + 0.15 * sin(uShape.y * 4.0 + vHeight * 5.0);
  // Fire glows in the fire's colours, any other light in its own.
  vec3 fire = uEmber * smoothstep(0.0, 0.5, glow) * 0.75 + uHot * smoothstep(0.45, 1.0, glow) * 0.6;
  c = mix(c + fire * beat * zone * (1.0 - uInk.a), vColour.rgb * (0.8 + 0.3 * n.z) * beat, step(0.6, glow) * (1.0 - zone));
  c = mix(c, uFlash.rgb, uFlash.a);
  finalColor = vec4(min(c, vec3(1.0)), 1.0) * shown;
}`;

export interface FigureState {
  /** The near hand's size when a modelled hand is laid over it. */
  readonly handSize?: number | undefined;
  /** An animal moves by its own gait, not by a stickman's skeleton: how fast it is going (0..1). */
  readonly gait?: number | undefined;
  /** Winged bodies: how far the wings are open, and how hard they beat (0..1 each). */
  readonly wings?: { readonly spread: number; readonly flap: number };
  /** How far a hinged jaw is open (0..1). */
  readonly jaw?: number;
  /** How fast the body is moving (0..1): long hair and ribbons stream behind it. */
  readonly motion?: number;
  /** How far the back is rounded over, radians. */
  readonly stoop?: number;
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
}

type RGB = readonly [number, number, number];
const mix3 = (a: RGB, b: RGB, k: number): [number, number, number] => [
  a[0] + (b[0] - a[0]) * k,
  a[1] + (b[1] - a[1]) * k,
  a[2] + (b[2] - a[2]) * k,
];
const FIRE = { ember: [1, 0.3, 0.03], hot: [1, 0.78, 0.3], ink: [0.1, 0.02, 0.01] } as const;
const BLUE = { ember: [0.04, 0.3, 1], hot: [0.5, 0.88, 1], ink: [0.01, 0.03, 0.12], skin: [0.03, 0.05, 0.13] } as const;

let program: GlProgram | null = null;
let slice = 0;

/** One 3D body in the scene. It is an ordinary Pixi child: its container's place, size, mirroring, turn, masks and fading all apply. */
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
  });
  private shader: Shader | null = null;
  private readonly solid = new State();
  private readonly glow = new State();
  private fire = 1;
  private outlineM = 0.012;
  private t = 0;

  /** Something worn, drawn with the body so that limbs in front of it cover it. */
  worn: PropMesh | null = null;

  constructor(private readonly model: FigureModel) {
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
    if (look.gait !== undefined) poseRabbit(look.t, look.gait, this.bone);
    else
      poseBones(s, this.model.rest, this.bone, {
        wings: { spread, lift: (0.3 - spread) * 1.25 + 0.55 + beat },
        stoop: look.stoop ?? 0,
        jaw: (look.jaw ?? 0) * 0.6,
        hair: Math.sin(look.t * 2.4) * 0.06 + (look.motion ?? 0) * (0.4 + 0.1 * Math.sin(look.t * 9)),
      });
    if (look.handSize !== undefined) shrinkHand(s.armFront[2], look.handSize, this.bone);
    this.light(look);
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
    this.fire = look.fire ?? 1;
    this.outlineM = look.outlineM;
    this.t = look.t;
  }

  override render(any: Renderer): void {
    const { solid, trim, flame } = this.model;
    this.paint(any, this, (draw) => {
      draw(0, 0, solid);
      draw(1, 0, solid + trim);
      if (this.fire > 0.01) draw(2, solid + trim, flame);
    });
    if (this.worn?.visible) this.worn.paintItem(any, this, true);
  }

  /** Draw the fists again, over whatever they hold. */
  paintFists(any: Renderer, from: RenderContainer, near: boolean, far: boolean): void {
    const m = this.model;
    const start = m.solid - m.near - m.far;
    this.paint(any, from, (draw) => {
      for (const pass of [0, 1]) {
        if (near) draw(pass, start, m.near);
        if (far) draw(pass, start + m.near, m.far);
      }
    });
  }

  protected paint(
    any: Renderer,
    from: RenderContainer,
    passes: (draw: (pass: number, start: number, size: number) => void) => void,
    /** Drawn at the same depths as the figure before it, not over it. */
    among = false,
  ): void {
    const renderer = any as WebGLRenderer;
    const gl = renderer.gl;
    if (!gl) return;
    program ??= GlProgram.from({
      vertex: VERTEX,
      fragment: FRAGMENT,
      name: 'figure3d',
      preferredFragmentPrecision: 'highp',
    });
    this.shader ??= new Shader({ glProgram: program, resources: { figureUniforms: this.uniforms } });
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
    passes((pass, start, size) => {
      if (size === 0) return;
      (u.uShape as Float32Array).set([pass, this.t, this.outlineM, this.fire]);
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
  private readonly item: readonly [number, number, number, number];

  constructor(model: FigureModel, id: string) {
    super(model);
    this.label = `prop-${id}`;
    const item = model.items?.[id];
    if (!item) throw new Error(`no such held item: ${id}`);
    this.item = item;
  }

  /** Lay one of its moving pieces (0 is the whole of a one-piece item). */
  lay(at: Lay, slot = 0): this {
    layFlat(at, this.bone, slot);
    return this;
  }

  override render(any: Renderer): void {
    this.paintItem(any, this, false);
  }

  paintItem(any: Renderer, from: RenderContainer, among: boolean): void {
    const [start, ink, solid, trim] = this.item;
    this.paint(
      any,
      from,
      (draw) => {
        draw(0, start, ink + solid);
        draw(1, start + ink, solid + trim);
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
