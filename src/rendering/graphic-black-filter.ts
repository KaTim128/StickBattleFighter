import { Filter, GlProgram, type PointData, UniformGroup } from 'pixi.js';
import { INK, INK_GLSL } from './graphic-black';

/**
 * The whole scene as a printed page (TD-413): colours pulled toward an overcast, weathered palette, blacks made ink, and paper grain that is fixed to the
 * arena, so it stays put when the camera moves. One pass with a handful of sums and no blur, so it is affordable on phones; Low lighting leaves it out.
 */
/** How many bends in the air are shown at once. */
const BENDS = 3;

const VERTEX = `
in vec2 aPosition;
out vec2 vTextureCoord; out vec2 vScreen; out vec2 vTexel;
uniform vec4 uInputSize; uniform vec4 uOutputFrame; uniform vec4 uOutputTexture;
void main() {
  vec2 p = aPosition * uOutputFrame.zw + uOutputFrame.xy;
  vScreen = p;
  p.x = p.x * (2.0 / uOutputTexture.x) - 1.0;
  p.y = p.y * (2.0 * uOutputTexture.z / uOutputTexture.y) - uOutputTexture.z;
  gl_Position = vec4(p, 0.0, 1.0);
  vTextureCoord = aPosition * (uOutputFrame.zw * uInputSize.zw);
  vTexel = uInputSize.zw;
}`;

const FRAGMENT = `
in vec2 vTextureCoord; in vec2 vScreen; in vec2 vTexel;
uniform sampler2D uTexture; uniform vec3 uCamera; uniform vec4 uBends[${BENDS}];
out vec4 finalColor;
${INK_GLSL}
void main() {
  // Great spells bend the air: the picture is pushed outwards (or drawn in) along a ring.
  vec2 push = vec2(0.0);
  for (int i = 0; i < ${BENDS}; i++) {
    vec4 b = uBends[i];
    if (b.w == 0.0) continue;
    vec2 d = vScreen - b.xy;
    float far = length(d);
    float ring = max(0.0, 1.0 - abs(far - b.z) / (uCamera.z * 0.45));
    push += d / max(far, 1.0) * ring * ring * b.w * uCamera.z * 0.16;
  }
  vec4 t = texture(uTexture, vTextureCoord - push * vTexel);
  if (t.a < 0.004) { finalColor = t; return; }
  vec3 c = t.rgb / t.a;
  float hi = max(max(c.r, c.g), c.b), sat = hi - min(min(c.r, c.g), c.b);
  // Bright, strong colour is an ability or a warning: it keeps most of its colour.
  c = inkMute(c, ${INK.mute.toFixed(2)} * (1.0 - 0.75 * smoothstep(0.45, 0.8, sat) * smoothstep(0.6, 0.95, hi)));
  float l = dot(c, vec3(0.3, 0.55, 0.15));
  c = mix(c, c * vec3(1.03, 1.0, 0.94), smoothstep(0.3, 0.8, l));
  c = mix(c, PAPER * hi, 0.35 * smoothstep(0.82, 1.0, l));
  c = max(mix(INK, c, smoothstep(0.0, 0.14, l)), INK * 0.98);
  vec2 at = (vScreen - uCamera.xy) / uCamera.z;
  float fibre = inkNoise(vec3(at * vec2(38.0, 61.0), 1.0)) * 0.6 + inkNoise(vec3(at * 9.0, 7.0)) * 0.4 - 0.5;
  c *= 1.0 + fibre * ${(INK.grain * 2.4).toFixed(3)};
  finalColor = vec4(clamp(c, 0.0, 1.0) * t.a, t.a);
}`;

export class GraphicBlackFilter extends Filter {
  private readonly camera: UniformGroup;

  constructor() {
    const camera = new UniformGroup({
      uCamera: { value: new Float32Array([0, 0, 100]), type: 'vec3<f32>' },
      uBends: { value: new Float32Array(BENDS * 4), type: 'vec4<f32>', size: BENDS },
    });
    super({
      glProgram: GlProgram.from({ vertex: VERTEX, fragment: FRAGMENT, name: 'graphic-black' }),
      resources: { cameraUniforms: camera },
      antialias: 'on',
      resolution: 'inherit',
    });
    this.camera = camera;
  }

  /** Follow the camera: where the arena's origin is on the screen, and how many pixels a metre takes. */
  follow(origin: PointData, scale: number): void {
    (this.camera.uniforms.uCamera as Float32Array).set([origin.x, origin.y, scale]);
  }

  /** Bends in the air this frame, in arena metres as they stand on screen: a ring this far out, pushing (or pulling, below 0) this hard. */
  bend(list: readonly { at: PointData; radiusM: number; strength: number }[]): void {
    const { uCamera, uBends } = this.camera.uniforms as { uCamera: Float32Array; uBends: Float32Array };
    const [x, y, scale] = uCamera as unknown as [number, number, number];
    uBends.fill(0);
    // The latest ones win when there are more than fit.
    list.slice(-BENDS).forEach((b, i) => {
      uBends.set([x + b.at.x * scale, y + b.at.y * scale, b.radiusM * scale, b.strength], i * 4);
    });
  }
}
