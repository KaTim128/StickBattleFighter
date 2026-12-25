import { Buffer, BufferUsage } from 'pixi.js';
import { RINGS, type Ring, type Spot } from '../../vfx/snake-path';
import { ISO_T } from '../projection';
import { INK_TINT } from './beast-mesh';
import { FigureMesh } from './figure-mesh';
import { type FigureModel, figureGeometry, VERTEX_BYTES } from './figure-model';

/** Places round the body, and how many rings long one of the diamonds down its back is. */
const ROUND = 14;
const DIAMOND = 7;
const OUTLINE_M = 0.021;

type RGB = readonly [number, number, number];
const HIDE: RGB = [0.07, 0.07, 0.07];
const SCALE: RGB = [0.22, 0.22, 0.22];
const EDGE: RGB = [0.012, 0.012, 0.012];
const BELLY: RGB = [0.8, 0.8, 0.8];

const unit = (v: Spot): Spot => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const cross = (a: Spot, b: Spot): Spot => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

/** The way the body runs at a ring (toward the head), its back, and its side. */
export function ringFrame(rings: readonly Ring[], i: number): { ahead: Spot; up: Spot; side: Spot } {
  const [a, b] = [rings[Math.max(0, i - 1)]!.at, rings[Math.min(rings.length - 1, i + 1)]!.at];
  const ahead = unit([a[0] - b[0], a[1] - b[1], a[2] - b[2]]);
  const want = rings[i]!.up;
  const along = want[0] * ahead[0] + want[1] * ahead[1] + want[2] * ahead[2];
  let up: Spot = [want[0] - ahead[0] * along, want[1] - ahead[1] * along, want[2] - ahead[2] * along];
  // Rearing straight up: its back is whichever way it was leaning from.
  if (Math.hypot(...up) < 0.05) up = [-ahead[1], ahead[0], 0];
  up = unit(up);
  return { ahead, up, side: cross(ahead, up) };
}

/** Colours, gloss and bones never change; only where each point is does. */
function paint(data: DataView): void {
  for (let i = 0; i < RINGS; i++)
    for (let k = 0; k < ROUND; k++) {
      const o = (i * ROUND + k) * VERTEX_BYTES;
      const turn = (k / ROUND) * Math.PI * 2;
      const high = Math.sin(turn);
      const offTop = Math.abs(Math.atan2(Math.cos(turn), high));
      // A chain of diamonds down the back, black flanks, and a belly of broad pale plates.
      const cell = Math.abs(((i / DIAMOND) % 1) - 0.5) * 2 + offTop / 1.25;
      let c = cell < 0.62 ? SCALE : cell < 0.92 ? EDGE : HIDE;
      if (high < -0.35) c = i % 3 === 0 ? EDGE : BELLY;
      const shade = 0.86 + 0.28 * ((i * 7 + k * 5) % 4) * 0.33;
      for (let j = 0; j < 3; j++) data.setUint8(o + 12 + j, Math.round(Math.min(1, c[j]! * shade) * 255));
      data.setUint8(o + 15, 92); // wet: a clean highlight along the back
      data.setUint8(o + 22, 255);
    }
}

/** The snake's body for this frame. One set of points, drawn as one or two meshes: what is behind its prey and what is in front. */
class SnakeBody {
  private readonly data = new DataView(new ArrayBuffer(RINGS * ROUND * VERTEX_BYTES));
  private readonly points = new Buffer({
    data: new Uint8Array(this.data.buffer),
    usage: BufferUsage.VERTEX | BufferUsage.COPY_DST,
    label: 'snake',
  });
  readonly back = this.half();
  readonly front = this.half();

  constructor() {
    paint(this.data);
  }

  private half(): { index: Uint16Array; buffer: Buffer; model: FigureModel; count: number } {
    const index = new Uint16Array((RINGS - 1) * ROUND * 6);
    const buffer = new Buffer({ data: index, usage: BufferUsage.INDEX | BufferUsage.COPY_DST, label: 'snake' });
    const parts = { at: 0, solid: 0, near: 0, far: 0, trim: 0, flame: 0 };
    const model = {
      ...parts,
      version: 1,
      bones: ['body'],
      vertices: RINGS * ROUND,
      wide: false,
      rest: null as never,
      geometry: figureGeometry(this.points, buffer),
      full: parts,
      thin: parts,
      cast: parts,
    } satisfies FigureModel;
    return { index, buffer, model, count: 0 };
  }

  lay(rings: readonly Ring[]): void {
    const { data } = this;
    for (let i = 0; i < RINGS; i++) {
      const { at, r } = rings[i]!;
      const { ahead, up, side } = ringFrame(rings, i);
      for (let k = 0; k < ROUND; k++) {
        const turn = (k / ROUND) * Math.PI * 2;
        const [c, s] = [Math.cos(turn), Math.sin(turn)];
        // A low saw of spines runs down the back; each scale's edge stands off the next.
        const out = r * (s > 0.99 && i % 4 === 0 && i > 5 ? 1.34 : 1);
        const lip = (i + k) % 2 === 0 ? 0.3 : -0.22;
        const o = (i * ROUND + k) * VERTEX_BYTES;
        for (let j = 0; j < 3; j++) {
          const n = side[j]! * c + up[j]! * s;
          data.setInt16(o + j * 2, Math.max(-32767, Math.min(32767, ((at[j]! + n * out) / 4) * 32767)), true);
          data.setInt8(o + 8 + j, Math.max(-127, Math.min(127, (n + ahead[j]! * lip) * 118)));
        }
      }
    }
    this.points.update();
    for (const half of [this.back, this.front]) {
      let n = 0;
      for (let i = 0; i < RINGS - 1; i++) {
        if (rings[i]!.front !== (half === this.front)) continue;
        for (let k = 0; k < ROUND; k++) {
          const [a, b] = [i * ROUND + k, i * ROUND + ((k + 1) % ROUND)];
          half.index.set([a, a + ROUND, b, b, a + ROUND, b + ROUND], n);
          n += 6;
        }
      }
      half.buffer.update();
      (half.model.full as { solid: number }).solid = n;
      half.count = n;
    }
  }
}

/** One of the two halves in the scene. */
class SnakeHalf extends FigureMesh {
  constructor(model: FigureModel) {
    super(model);
    this.label = 'snake3d';
    this.bone.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]);
  }

  shine(t: number): void {
    this.seenFrom(Math.PI / 4, ISO_T);
    this.light({ t, facing: 1, flash: 0, flashColour: 0xffffff, outlineM: OUTLINE_M, tint: INK_TINT });
  }
}

export class SnakeMesh {
  private readonly body = new SnakeBody();
  readonly back = new SnakeHalf(this.body.back.model);
  readonly front = new SnakeHalf(this.body.front.model);

  lay(rings: readonly Ring[], t: number): void {
    this.body.lay(rings);
    this.back.visible = this.body.back.count > 0;
    this.front.visible = this.body.front.count > 0;
    this.back.shine(t);
    this.front.shine(t);
  }
}
