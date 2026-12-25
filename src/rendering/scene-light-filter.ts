import { Filter, GlProgram, type PointData, UniformGroup } from 'pixi.js';
import type { ArenaLight } from '../data/arenas/arena-layout';

/**
 * The light over the whole view (TD-416): a warm key from the upper left that sinks into cooler air toward the edges, so the fight in the middle stands out
 * from its surroundings, and the bends great spells put in the air. Colours are otherwise left as they were painted. One pass with a handful of sums and no
 * blur, so it is affordable on phones; Low lighting leaves it out.
 */
/** How many bends in the air are shown at once. */
const BENDS = 3;

const VERTEX = `
in vec2 aPosition;
out vec2 vTextureCoord; out vec2 vScreen; out vec2 vTexel; out vec2 vView;
uniform vec4 uInputSize; uniform vec4 uOutputFrame; uniform vec4 uOutputTexture;
void main() {
  vec2 p = aPosition * uOutputFrame.zw + uOutputFrame.xy;
  vScreen = p;
  p.x = p.x * (2.0 / uOutputTexture.x) - 1.0;
  p.y = p.y * (2.0 * uOutputTexture.z / uOutputTexture.y) - uOutputTexture.z;
  gl_Position = vec4(p, 0.0, 1.0);
  vTextureCoord = aPosition * (uOutputFrame.zw * uInputSize.zw);
  vTexel = uInputSize.zw;
  vView = aPosition * 2.0 - 1.0;
}`;

const FRAGMENT = `
in vec2 vTextureCoord; in vec2 vScreen; in vec2 vTexel; in vec2 vView;
uniform sampler2D uTexture; uniform vec3 uCamera; uniform vec4 uBends[${BENDS}];
uniform vec3 uKey; uniform vec3 uFill; uniform vec3 uEdge;
out vec4 finalColor;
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
  // The light falls from the upper left of the view and the far corner sinks into cooler air, so the fight in the middle stands out from its surroundings.
  float open_ = 1.0 - smoothstep(0.55, 1.5, length(vView * vec2(0.8, 0.9)));
  float key = clamp(0.5 - dot(vView, vec2(0.32, 0.38)), 0.0, 1.0);
  c *= mix(uEdge, mix(uFill, uKey, key), open_);
  finalColor = vec4(clamp(c, 0.0, 1.0) * t.a, t.a);
}`;

/** Light for an arena with none of its own. */
const PLAIN = { key: [1.08, 1.045, 0.985], fill: [0.95, 0.96, 1.02], edge: [0.74, 0.74, 0.86] } as const;

export class SceneLightFilter extends Filter {
  private readonly camera: UniformGroup;

  /** `light`: the arena's own (TD-418). */
  constructor(light: Pick<ArenaLight, 'key' | 'fill' | 'edge'> = PLAIN) {
    const camera = new UniformGroup({
      uCamera: { value: new Float32Array([0, 0, 100]), type: 'vec3<f32>' },
      uBends: { value: new Float32Array(BENDS * 4), type: 'vec4<f32>', size: BENDS },
      uKey: { value: new Float32Array(light.key), type: 'vec3<f32>' },
      uFill: { value: new Float32Array(light.fill), type: 'vec3<f32>' },
      uEdge: { value: new Float32Array(light.edge), type: 'vec3<f32>' },
    });
    super({
      glProgram: GlProgram.from({ vertex: VERTEX, fragment: FRAGMENT, name: 'scene-light' }),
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
