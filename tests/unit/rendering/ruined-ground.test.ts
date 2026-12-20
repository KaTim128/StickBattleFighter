import { Graphics } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { RUINED_CITY as R } from '../../../src/data/arenas/ruined-city';
import { footprint } from '../../../src/data/objects/props';
import { drawBrokenSlab } from '../../../src/rendering/broken-slab';
import { planGround } from '../../../src/rendering/ruined-city-view';
import { type Fracture, growFracture, seeded } from '../../../src/rendering/ruined-detail';

describe('Ruined City ground detail (owner, 20/12/2026): fractured, collapsed, overgrown', () => {
  const plan = planGround(R, R.widthM, R.heightM);
  const platforms = R.props.filter((p) => p.kind === 'platform');

  it('is deterministic: the same arena always breaks the same way', () => {
    const again = planGround(R, R.widthM, R.heightM);
    expect(again.pits).toEqual(plan.pits);
    expect(again.fractures.length).toBe(plan.fractures.length);
  });

  it('has many fractures of different widths and a good number of collapsed sections', () => {
    expect(plan.fractures.length).toBeGreaterThan(1500);
    const widths = new Set(plan.fractures.map((f) => Math.round(f.w * 100)));
    expect(widths.size).toBeGreaterThan(8);
    expect(plan.pits.length).toBeGreaterThanOrEqual(12);
    expect(new Set(plan.pits.map((p) => Math.round(p.rx * 10))).size).toBeGreaterThan(5);
  });

  it('never opens a collapse under a platform or on the start, and stays inside the map', () => {
    for (const q of plan.pits) {
      expect(Math.hypot(q.x - R.playerStart.x, q.y - R.playerStart.y)).toBeGreaterThanOrEqual(3);
      expect(q.x - q.rx).toBeGreaterThan(0);
      expect(q.x + q.rx).toBeLessThan(R.widthM);
      expect(q.y - q.ry).toBeGreaterThan(0);
      expect(q.y + q.ry).toBeLessThan(R.heightM);
      for (const p of platforms) {
        const { w, d } = footprint(p);
        expect(Math.abs(q.x - p.x) < w / 2 + q.rx && Math.abs(q.y - p.y) < d / 2 + q.rx).toBe(false);
      }
    }
  });

  it('grows a fracture only inside its bounds, thinning along its length', () => {
    const out: Fracture[] = [];
    const b = { x0: 0, y0: 0, x1: 4, y1: 4 };
    growFracture(seeded(3), out, b, 2, 2, 0.5, 20, 0.5, 0.12);
    expect(out.length).toBeGreaterThan(5);
    for (const f of out) {
      for (const [x, y] of [
        [f.ax, f.ay],
        [f.bx, f.by],
      ] as const) {
        expect(x).toBeGreaterThanOrEqual(b.x0);
        expect(x).toBeLessThanOrEqual(b.x1);
        expect(y).toBeGreaterThanOrEqual(b.y0);
        expect(y).toBeLessThanOrEqual(b.y1);
      }
    }
    expect(out[0]!.w).toBeGreaterThan(out[out.length - 1]!.w);
  });

  it('draws every ruined platform as a broken slab with the same footprint, and the slab painter runs for each', () => {
    expect(platforms.length).toBeGreaterThan(10);
    for (const p of platforms) {
      expect(p.broken).toBe(true);
      const { w, d } = footprint(p);
      const g = new Graphics();
      drawBrokenSlab(g, -w / 2, -d / 2, w / 2, d / 2, p.h ?? 0.35, p.tint ?? 0x8b877b, 7);
      expect(g.bounds.width).toBeGreaterThan(0);
    }
  });
});
