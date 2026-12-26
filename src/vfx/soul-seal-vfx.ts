import type { SoulSealView } from '../abilities/soul-seal-world';
import { ribbon } from './ink-strokes';
import type { Project, SealLayers } from './seal-layers';
import { drawFloorSeal } from './seal-layers';
import { VOLUME, type VolumeTones } from './volume-layer';

const DARK = 0x12041c;
const SOUL: VolumeTones = { deep: 0x2b0a52, hot: 0x7a1fe0, core: 0xf2e4ff };
/** Lines of light on the floor, bright enough to read on any ground. */
const LIT: VolumeTones = { deep: 0x3d0f78, hot: 0xa64dff, core: 0xf2e4ff };
const DIM: VolumeTones = { deep: 0x1c0638, hot: 0x4a1a86, core: 0x8d5ad6 };
const TAU = Math.PI * 2;
/** A linked symbol under a fighter is a little smaller than the one that had to be escaped. */
const LINK_SCALE = 0.75;

/**
 * Soul Tether's death symbol: a scorched floor cut with a five-pointed star, a bone skull lying at its heart, and soul fire standing round its rim.
 * While it charges, the star is drawn a stroke at a time and the fire closes round the rim; once linked it rides under the bound fighter, burning
 * all the way round, with drawn souls streaming up off it.
 */
export function drawSoulSeals(P: Project, on: SealLayers, seals: readonly SoulSealView[], t: number): void {
  for (const s of seals) {
    const k = Math.min(1, s.t / Math.max(0.01, s.dur));
    const linked = s.phase === 'link';
    const alpha = s.phase === 'fade' ? 1 - k : 1;
    const charge = s.phase === 'charge' ? k : 1;
    const r = s.radiusM * (linked ? LINK_SCALE : 1);
    const beat = linked ? 0.5 + 0.5 * Math.sin(t * 7) : 0;
    const turn = t * (linked ? 0.9 : 0.35);
    drawFloorSeal(on.floor, on.pool, s, r, {
      points: 5,
      turn,
      ink: DARK,
      dark: 0.35 + 0.35 * charge,
      drawn: charge,
      lit: LIT,
      dim: DIM,
      alpha,
      heat: 0.35 + 0.5 * charge + 0.15 * beat,
    });
    // The skull lies on the near half of the star, clear of the feet of whoever stands there, its eyes waking with the charge.
    const c = P(s.x + r * 0.3, s.y + r * 0.3, 0.05);
    const size = r * 0.5 * (0.8 + 0.2 * charge) * (1 + 0.05 * beat);
    on.solid(
      'soul-skull',
      { ...c, depth: P(s.x, s.y, 0).y - 0.06 },
      size,
      { angle: 0, roll: -0.5 },
      alpha * (0.45 + 0.55 * charge),
    );
    on.air.light(c.x, c.y - 0.1, r * (0.8 + 0.25 * beat), SOUL, 0.28 * charge * alpha, 0.7);
    // Soul fire round the rim, lit from the first flame to the last as the count runs; the far half stands behind the fighters.
    const flames = 16;
    for (let i = 0; i < flames; i++) {
      const lit = Math.min(1, Math.max(0, charge * flames - i));
      if (lit <= 0) continue;
      const a = -Math.PI / 2 + (i / flames) * TAU;
      const p = P(s.x + Math.cos(a) * r, s.y + Math.sin(a) * r, 0);
      const tall = (linked ? 0.46 + 0.12 * beat : 0.34) * (0.8 + 0.35 * Math.sin(i * 2.7) ** 2) * lit;
      (Math.cos(a) + Math.sin(a) > 0 ? on.air : on.rear).flame(
        p.x,
        p.y,
        0.13,
        tall,
        SOUL,
        alpha,
        i * 0.23,
        0,
        1 - alpha,
      );
    }
    // Souls torn upward: a bright head with its fire streaming down behind it.
    const souls = linked ? 5 : s.phase === 'charge' ? 2 : 0;
    for (let i = 0; i < souls; i++) {
      const life = (t * (linked ? 0.55 : 0.8) + i * 0.37) % 1;
      const a = i * 2.4 + turn * 1.6 + life * 2.2;
      const out = r * (0.85 - 0.35 * life);
      const at = (l: number) => {
        const w = a - (life - l) * 2.2;
        return P(s.x + Math.cos(w) * out, s.y + Math.sin(w) * out, l * (linked ? 1.7 : 0.8));
      };
      const [head, tail] = [at(life), at(Math.max(0, life - 0.16))];
      const show = Math.min(1, life * 6) * (1 - life) * alpha;
      ribbon(on.paint, [tail, head], [0.01, 0.1 * (1 - life * 0.5)], SOUL.hot, 0.7 * show);
      on.air.add(
        VOLUME.orb,
        head.x,
        head.y,
        0.075 * (1 - life * 0.5),
        0.075 * (1 - life * 0.5),
        LIT,
        show * 1.6,
        i * 0.31,
      );
      on.air.light(head.x, head.y, 0.24, SOUL, 0.7 * show);
    }
  }
}
