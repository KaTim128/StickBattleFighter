import type { Graphics } from 'pixi.js';
import type { MagicLook } from '../abilities/ability-def';
import { type SoundWave, type SoundWorld, SPOKES, spokeDir } from '../abilities/sound-world';
import { VOLUME, type VolumeLayer } from './volume-layer';

/**
 * Reson's Shatterwave (TD-428): each front is a tall sweeping crescent of sound in clean bands, brightest along its trembling crest, with two fainter echoes
 * close behind it. Flat see-through paint, a thin ink line round the crest only, and a little dust shaken off the floor where it passes.
 */
type Project = (x: number, y: number, z?: number) => { x: number; y: number };
const INK = 0x07202b;
const DUST = { deep: 0x6f5a48, hot: 0xb39a80, core: 0xe6d6bf };
/** The echoes behind the front: how far back, how tall and how solid beside it. */
const ECHOES = [
  { backM: 0.95, high: 0.5, alpha: 0.4 },
  { backM: 0.5, high: 0.74, alpha: 0.6 },
  { backM: 0, high: 1, alpha: 1 },
] as const;
const STEPS = (SPOKES - 1) * 3;

export function drawSound(f: Graphics, g: Graphics, v: VolumeLayer, P: Project, world: SoundWorld, t: number): void {
  // The furthest front is drawn first where it is further up the screen, so nearer ones overlap it properly.
  const order = world.waves.filter((w) => w.delayS <= 0).sort((a, b) => (b.frontM - a.frontM) * -(a.dir.x + a.dir.y));
  for (const w of order) if (w.def.look) drawFront(f, g, v, P, w, w.def.look.palette, t);
}

function drawFront(
  f: Graphics,
  g: Graphics,
  v: VolumeLayer,
  P: Project,
  w: SoundWave,
  pal: MagicLook['palette'],
  t: number,
): void {
  const d = w.spec;
  const last = w.index === d.count - 1;
  const life = w.frontM / d.rangeM;
  const fade = Math.min(1, w.ageS / 0.08) * Math.min(1, (1 - life) / 0.18);
  if (fade <= 0) return;
  const tall = (last ? 2.5 : 1.9) * Math.min(1, 0.35 + life * 3);
  const crestTone = last ? pal.core : pal.bright;
  for (const e of ECHOES) {
    const r = w.frontM - e.backM;
    if (r < 0.3) continue;
    // Each column of the wall: its foot, and how tall it stands there.
    const cols: { x: number; y: number; z: number; u: number }[] = [];
    for (let i = 0; i <= STEPS; i++) {
      const u = i / STEPS;
      const k = Math.min(SPOKES - 2, Math.floor(u * (SPOKES - 1)));
      const m = u * (SPOKES - 1) - k;
      const [a, b] = [spokeDir(w, k), spokeDir(w, k + 1)];
      const out = Math.min(r, w.reach[k]! + (w.reach[k + 1]! - w.reach[k]!) * m);
      const z =
        tall * e.high * Math.sin(Math.PI * u) ** 0.6 * (0.95 + 0.05 * Math.sin(u * 22 - t * 26)) * (out < r ? 0.4 : 1);
      cols.push({ x: w.x0 + (a.x + (b.x - a.x) * m) * out, y: w.y0 + (a.y + (b.y - a.y) * m) * out, z, u });
    }
    const o = fade * e.alpha;
    // A band across the wall between two heights (0 the floor, 1 the crest), thinning to nothing at both ends.
    const band = (low: number, high: number, grow: number, color: number, alpha: number) => {
      const edge = (h: number, by: number) =>
        cols.map((c) => {
          const at = P(c.x, c.y, c.z * h);
          return { x: at.x, y: at.y - by * Math.min(1, Math.sin(Math.PI * c.u) * 4) };
        });
      const shape = [...edge(high, grow), ...edge(low, -grow).reverse()];
      g.poly(shape.flatMap((q) => [q.x, q.y])).fill({ color, alpha });
    };
    band(0, 1, 0, pal.hot, 0.26 * o);
    band(0.14, 0.24, 0, pal.bright, 0.45 * o);
    band(0.4, 0.54, 0, pal.bright, 0.6 * o);
    if (e.backM === 0) band(0.74, 1, 0.035, INK, 0.85 * o);
    band(0.74, 1, 0, crestTone, o);
    if (!last) band(0.9, 0.97, 0, pal.core, 0.9 * o);
    if (e.backM > 0) continue;
    for (const [n, c] of cols.entries()) {
      if (n % 8 !== 4) continue;
      const low = P(c.x, c.y, 0);
      const puff = 0.13 + 0.05 * Math.sin(n * 2.3);
      v.add(VOLUME.gas, low.x, low.y - 0.05, puff * 1.7, puff, DUST, 0.6 * fade, n * 0.17, 0.12);
    }
    f.poly(
      cols.flatMap((c) => [c.x, c.y]),
      false,
    ).stroke({ width: 0.09, color: pal.deep, alpha: 0.4 * o, join: 'round', cap: 'round' });
  }
}
