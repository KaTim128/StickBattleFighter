import {
  Buffer,
  BufferUsage,
  type Container,
  Geometry,
  GlProgram,
  Mesh,
  type MeshGeometry,
  Shader,
  UniformGroup,
} from 'pixi.js';
import { iso } from '../rendering/projection';

/**
 * Large bodies of water (owner, 25/12/2026: no flat shapes): the tide, the wall of the vortex and an erupting column. Each is a curved sheet lit by the way
 * it faces, with currents running down it, wet highlights and foam where it is churned or torn.
 */
export interface SheetPoint {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** 0 clear water, 1 all foam. */
  readonly foam: number;
  /** 1 whole, falling to 0 where the water breaks up. */
  readonly whole: number;
}

const VERTEX = `#version 300 es
in vec2 aPosition; in vec2 aFlow; in vec3 aLook;
uniform mat3 uProjectionMatrix; uniform mat3 uWorldTransformMatrix; uniform mat3 uTransformMatrix;
out vec2 vFlow; out vec3 vLook;
void main() {
  gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(aPosition, 1.0)).xy, 0.0, 1.0);
  vFlow = aFlow; vLook = aLook;
}`;

const FRAGMENT = `#version 300 es
in vec2 vFlow; in vec3 vLook;
uniform float uTime; uniform float uRush; uniform float uClear;
out vec4 finalColor;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
/** The face of the water: long currents along the flow, chop on them. */
float face(vec2 p) { return noise(p * vec2(1.5, 0.42)) * 0.62 + noise(p * vec2(3.6, 1.1) + 7.0) * 0.28 + noise(p * vec2(7.5, 3.4) + 3.0) * 0.1; }
/** Drawn in a few painted tones with soft steps between them, like the fighters. */
float tones(float v) { float s = v * 4.0; return (floor(s) + smoothstep(0.3, 0.7, fract(s))) / 4.0; }
void main() {
  vec2 p = vFlow - vec2(0.0, uTime * uRush);
  p.x += (noise(p * 0.5) - 0.5) * 0.8;
  float h = face(p), e = 0.07;
  vec2 slope = vec2(face(p + vec2(e, 0.0)) - h, face(p + vec2(0.0, e)) - h) / e;
  float light = clamp(vLook.x * 1.05 - 0.12 + dot(slope, vec2(-0.3, 0.34)), 0.0, 1.0), k = tones(light);
  vec3 c = mix(vec3(0.035, 0.17, 0.4), vec3(0.09, 0.4, 0.78), smoothstep(0.0, 0.5, k));
  c = mix(c, vec3(0.33, 0.7, 0.95), smoothstep(0.5, 1.0, k) * 0.9);
  // Light coming through it where it is thin, up toward its edges.
  c = mix(c, vec3(0.28, 0.78, 0.9), (1.0 - vLook.z) * 0.35);
  // Foam: lacy patches where it is churned, and thin lines drawn along the currents.
  float lace = abs(noise(p * vec2(2.6, 1.5) + 11.0) - 0.5) * 1.5 + abs(noise(p * vec2(6.0, 4.0)) - 0.5) * 0.9;
  float foam = 1.0 - smoothstep(0.0, 0.09, lace - (vLook.y - 0.3) * 1.1);
  float line = 1.0 - smoothstep(0.0, 0.016, abs(fract(h * 3.5) - 0.5) / 3.5);
  foam = max(foam, line * 0.4 * smoothstep(0.25, 0.7, light));
  c = mix(c, vec3(0.93, 0.985, 1.0) * mix(0.72, 1.0, smoothstep(0.1, 0.6, light)), foam);
  float torn = vLook.z * 1.5 - noise(p * vec2(3.4, 1.6) + 5.0) * 0.85;
  // The ink edge round it.
  c = mix(c, vec3(0.02, 0.09, 0.22), (1.0 - smoothstep(0.03, 0.12, torn)) * 0.85);
  float a = smoothstep(0.0, 0.05, torn) * mix(uClear, 0.97, foam);
  if (a < 0.01) discard;
  finalColor = vec4(c * a, a);
}`;

const FLOATS = 7;
const MOST_POINTS = 1200;
/** Where the light comes from, and where the viewer is, in the arena's own axes. */
const unit = (x: number, y: number, z: number): [number, number, number] => {
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
};
const LIGHT = unit(-0.75, 0.25, 0.75);
const VIEW = unit(1, 1, 0.9);

let program: GlProgram | null = null;

class Sheet {
  readonly mesh: Mesh<MeshGeometry, Shader>;
  readonly points = new Float32Array(MOST_POINTS * FLOATS);
  readonly index = new Uint16Array(MOST_POINTS * 6);
  readonly corners = new Buffer({ data: this.points, usage: BufferUsage.VERTEX | BufferUsage.COPY_DST });
  readonly order = new Buffer({ data: this.index, usage: BufferUsage.INDEX | BufferUsage.COPY_DST });
  readonly uniforms = new UniformGroup({
    uTime: { value: 0, type: 'f32' },
    uRush: { value: 1, type: 'f32' },
    uClear: { value: 0.9, type: 'f32' },
  });
  used = false;

  constructor() {
    const stride = FLOATS * 4;
    program ??= GlProgram.from({
      vertex: VERTEX,
      fragment: FRAGMENT,
      name: 'water-sheet',
      preferredFragmentPrecision: 'highp',
    });
    this.mesh = new Mesh<MeshGeometry, Shader>({
      geometry: new Geometry({
        attributes: {
          aPosition: { buffer: this.corners, format: 'float32x2', stride, offset: 0 },
          aFlow: { buffer: this.corners, format: 'float32x2', stride, offset: 8 },
          aLook: { buffer: this.corners, format: 'float32x3', stride, offset: 16 },
        },
        indexBuffer: this.order,
      }) as MeshGeometry,
      shader: new Shader({ glProgram: program, resources: { sheetUniforms: this.uniforms } }),
    });
    this.mesh.label = 'water-sheet';
  }
}

export class WaterSheets {
  private readonly sheets: Sheet[] = [];

  begin(): void {
    for (const s of this.sheets) s.used = false;
  }

  /**
   * One sheet through `cols` (each a line of points the water runs along), sorted among the fighters as if it stood at `at`. `rush` is how fast the water
   * runs along the lines in metres a second, `clear` how much it hides what is behind it.
   */
  lay(
    actors: Container,
    cols: readonly (readonly SheetPoint[])[],
    at: { x: number; y: number },
    bias: number,
    t: number,
    rush: number,
    clear: number,
  ): void {
    const rows = cols[0]?.length ?? 0;
    if (cols.length < 2 || rows < 2 || cols.length * rows > MOST_POINTS) return;
    let sheet = this.sheets.find((s) => !s.used);
    if (!sheet) {
      sheet = new Sheet();
      this.sheets.push(sheet);
      actors.addChild(sheet.mesh);
    }
    sheet.used = true;
    const { points: f, index } = sheet;
    const ground: number[] = [];
    let across = 0;
    let o = 0;
    for (let i = 0; i < cols.length; i++) {
      const col = cols[i]!;
      const [before, after] = [cols[Math.max(0, i - 1)]!, cols[Math.min(cols.length - 1, i + 1)]!];
      if (i > 0) {
        const [a, b] = [col[rows >> 1]!, before[rows >> 1]!];
        across += Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
      }
      let along = 0;
      for (let j = 0; j < rows; j++) {
        const p = col[j]!;
        const [up, down] = [col[Math.max(0, j - 1)]!, col[Math.min(rows - 1, j + 1)]!];
        if (j > 0) along += Math.hypot(p.x - up.x, p.y - up.y, p.z - up.z);
        const [ax, ay, az] = [after[j]!.x - before[j]!.x, after[j]!.y - before[j]!.y, after[j]!.z - before[j]!.z];
        const [bx, by, bz] = [down.x - up.x, down.y - up.y, down.z - up.z];
        let [nx, ny, nz] = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
        const size = Math.hypot(nx, ny, nz) || 1;
        const facing = nx * VIEW[0] + ny * VIEW[1] + nz * VIEW[2] < 0 ? -1 / size : 1 / size;
        [nx, ny, nz] = [nx * facing, ny * facing, nz * facing];
        const c = iso(p.x, p.y, p.z);
        f[o++] = c.x;
        f[o++] = c.y;
        f[o++] = across;
        f[o++] = along;
        f[o++] = 0.45 + 0.6 * (nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);
        f[o++] = p.foam;
        f[o++] = p.whole;
        ground.push(iso(p.x, p.y, 0).y);
      }
    }
    // The far pieces first: the sheet folds over itself.
    const quads: { depth: number; a: number }[] = [];
    for (let i = 0; i < cols.length - 1; i++)
      for (let j = 0; j < rows - 1; j++) {
        const a = i * rows + j;
        quads.push({ a, depth: ground[a]! + ground[a + 1]! + ground[a + rows]! + ground[a + rows + 1]! });
      }
    quads.sort((x, y) => x.depth - y.depth);
    index.fill(0);
    let n = 0;
    for (const { a } of quads) {
      for (const v of [a, a + 1, a + rows, a + 1, a + rows + 1, a + rows]) index[n++] = v;
    }
    sheet.corners.update(o * 4);
    sheet.order.update();
    sheet.uniforms.uniforms.uTime = t % 1000;
    sheet.uniforms.uniforms.uRush = rush;
    sheet.uniforms.uniforms.uClear = clear;
    sheet.mesh.zIndex = iso(at.x, at.y, 0).y + bias;
  }

  end(): void {
    for (const s of this.sheets) s.mesh.visible = s.used;
  }
}
