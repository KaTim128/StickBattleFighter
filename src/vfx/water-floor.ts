import { Buffer, BufferUsage, Geometry, GlProgram, Mesh, type MeshGeometry, Shader, UniformGroup } from 'pixi.js';
import { HAS_SCREEN } from './volume-layer';

/**
 * Water lying on the floor (owner, 25/12/2026: the puddles looked like wet tissue). Every wet spot feeds one height field and the field is drawn once, so spots
 * that touch run together into a single pool with one smooth edge: clear and shallow, the floor showing through, with slow light lines and a few glints on it.
 */
export interface WetSpot {
  readonly x: number;
  readonly y: number;
  /** How far the spot reaches, metres. */
  readonly r: number;
  /** 1 full, falling to 0 as it dries: it draws in from its edge as it goes. */
  readonly full: number;
}

const MOST_SIDE = 64;
const CELL_M = 0.28;

/** The depth of the water over a grid laid across the spots, 0 where the floor is dry. */
export interface WetField {
  readonly x0: number;
  readonly y0: number;
  readonly cellM: number;
  /** Corners across and down. */
  readonly nx: number;
  readonly ny: number;
  readonly depth: Float32Array;
}

/** Adds the spots up into one field, or null when all is dry. Pure. */
export function wetField(spots: readonly WetSpot[], into = new Float32Array((MOST_SIDE + 1) ** 2)): WetField | null {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const s of spots) {
    if (s.full <= 0) continue;
    [x0, y0] = [Math.min(x0, s.x - s.r), Math.min(y0, s.y - s.r)];
    [x1, y1] = [Math.max(x1, s.x + s.r), Math.max(y1, s.y + s.r)];
  }
  if (x1 <= x0) return null;
  // On whole cells, so the field does not crawl as spots come and go.
  let cellM = CELL_M;
  while (Math.max(x1 - x0, y1 - y0) / cellM > MOST_SIDE - 1) cellM *= 1.25;
  x0 = Math.floor(x0 / cellM) * cellM;
  y0 = Math.floor(y0 / cellM) * cellM;
  const nx = Math.ceil((x1 - x0) / cellM) + 1;
  const ny = Math.ceil((y1 - y0) / cellM) + 1;
  into.fill(0, 0, nx * ny);
  for (const s of spots) {
    if (s.full <= 0) continue;
    const from = (v: number, o: number): number => Math.max(0, Math.floor((v - s.r - o) / cellM));
    const to = (v: number, o: number, n: number): number => Math.min(n - 1, Math.ceil((v + s.r - o) / cellM));
    for (let j = from(s.y, y0); j <= to(s.y, y0, ny); j++)
      for (let i = from(s.x, x0); i <= to(s.x, x0, nx); i++) {
        const d = ((x0 + i * cellM - s.x) ** 2 + (y0 + j * cellM - s.y) ** 2) / (s.r * s.r);
        if (d < 1) into[j * nx + i]! += s.full * (1 - d) ** 2;
      }
  }
  return { x0, y0, cellM, nx, ny, depth: into };
}

const VERTEX = `#version 300 es
in vec2 aPosition; in float aDepth;
uniform mat3 uProjectionMatrix; uniform mat3 uWorldTransformMatrix; uniform mat3 uTransformMatrix;
out vec2 vFloor; out float vDepth;
void main() {
  gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(aPosition, 1.0)).xy, 0.0, 1.0);
  vFloor = aPosition; vDepth = aDepth;
}`;

const FRAGMENT = `#version 300 es
in vec2 vFloor; in float vDepth;
uniform float uTime;
out vec4 finalColor;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  // The outline wanders gently, as water finds its way over an uneven floor.
  float depth = vDepth + (noise(vFloor * 0.9) - 0.5) * 0.16;
  float edge = (depth - 0.2) / max(fwidth(depth), 1e-5);
  if (edge < 0.0) discard;
  float deep = smoothstep(0.2, 1.1, depth);
  vec3 c = mix(vec3(0.26, 0.58, 0.84), vec3(0.09, 0.36, 0.72), deep);
  float a = mix(0.34, 0.62, deep);
  // Across the screen and up it: light lies in flat streaks on water seen from the side.
  vec2 s = vec2(vFloor.x - vFloor.y, vFloor.x + vFloor.y);
  vec2 sway = vec2(noise(s * 0.7 + uTime * 0.22), noise(s * 0.7 + 17.0 - uTime * 0.19)) - 0.5;
  // Broad soft swells, one tone lighter.
  float swell = noise(s * vec2(0.42, 0.95) + sway * 1.6 + vec2(uTime * 0.12, 0.0));
  float lit = smoothstep(0.54, 0.6, swell);
  c = mix(c, vec3(0.30, 0.66, 0.93), lit * 0.6);
  // Glints of sky: few, long and flat.
  float glint = noise(s * vec2(0.9, 4.2) + sway * 2.0 + vec2(uTime * 0.3, 9.0));
  glint = smoothstep(0.83, 0.86, glint) * smoothstep(0.35, 0.6, depth);
  float shine = glint * 0.9;
  c = mix(c, vec3(0.88, 0.97, 1.0), shine);
  a = max(a, shine * 0.85);
  // The lip of the water: a fine light line just inside the edge, on a soft dark foot.
  float px = 1.0 - smoothstep(1.4, 2.6, edge);
  float lip = (1.0 - smoothstep(2.4, 4.6, edge)) * (1.0 - px);
  c = mix(c, vec3(0.62, 0.86, 0.98), lip * 0.7);
  c = mix(c, vec3(0.06, 0.24, 0.46), px * 0.7);
  a = max(a, lip * 0.6) * smoothstep(0.0, 1.2, edge);
  finalColor = vec4(c * a, a);
}`;

const FLOATS = 3;

export class WaterFloor {
  readonly mesh: Mesh<MeshGeometry, Shader> | null = null;
  private readonly spots: WetSpot[] = [];
  private readonly depth = new Float32Array((MOST_SIDE + 1) ** 2);
  private readonly points = new Float32Array((MOST_SIDE + 1) ** 2 * FLOATS);
  private readonly index = new Uint16Array(MOST_SIDE ** 2 * 6);
  private readonly corners = new Buffer({ data: this.points, usage: BufferUsage.VERTEX | BufferUsage.COPY_DST });
  private readonly order = new Buffer({ data: this.index, usage: BufferUsage.INDEX | BufferUsage.COPY_DST });
  private readonly uniforms = new UniformGroup({ uTime: { value: 0, type: 'f32' } });

  constructor() {
    if (!HAS_SCREEN) return;
    const stride = FLOATS * 4;
    this.mesh = new Mesh<MeshGeometry, Shader>({
      geometry: new Geometry({
        attributes: {
          aPosition: { buffer: this.corners, format: 'float32x2', stride, offset: 0 },
          aDepth: { buffer: this.corners, format: 'float32', stride, offset: 8 },
        },
        indexBuffer: this.order,
      }) as MeshGeometry,
      shader: new Shader({
        glProgram: GlProgram.from({
          vertex: VERTEX,
          fragment: FRAGMENT,
          name: 'water-floor',
          preferredFragmentPrecision: 'highp',
        }),
        resources: { floorUniforms: this.uniforms },
      }),
    });
    this.mesh.label = 'water-floor';
    this.mesh.visible = false;
  }

  begin(): void {
    this.spots.length = 0;
  }

  add(x: number, y: number, r: number, full = 1): void {
    this.spots.push({ x, y, r, full });
  }

  end(t: number): void {
    if (!this.mesh) return;
    const w = this.spots.length ? wetField(this.spots, this.depth) : null;
    this.mesh.visible = w !== null;
    if (!w) return;
    const { points: f, index } = this;
    let o = 0;
    for (let j = 0; j < w.ny; j++)
      for (let i = 0; i < w.nx; i++) {
        f[o++] = w.x0 + i * w.cellM;
        f[o++] = w.y0 + j * w.cellM;
        f[o++] = w.depth[j * w.nx + i]!;
      }
    // Only the cells with water in them are drawn.
    let n = 0;
    for (let j = 0; j < w.ny - 1; j++)
      for (let i = 0; i < w.nx - 1; i++) {
        const a = j * w.nx + i;
        const [b, c, d] = [a + 1, a + w.nx, a + w.nx + 1];
        if (w.depth[a]! + w.depth[b]! + w.depth[c]! + w.depth[d]! <= 0.4) continue;
        for (const v of [a, b, c, b, d, c]) index[n++] = v;
      }
    index.fill(0, n);
    this.corners.update(o * 4);
    this.order.update();
    this.uniforms.uniforms.uTime = t % 1000;
  }

  destroy(): void {
    this.mesh?.destroy();
    this.corners.destroy();
    this.order.destroy();
  }
}
