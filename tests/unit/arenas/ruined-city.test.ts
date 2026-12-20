import { describe, expect, it } from 'vitest';
import { ARENA_LABELS, ARENA_SHOWN } from '../../../src/data/arenas/arena-flags';
import { DECK, DECK_HEIGHT_M, DECK_STEP_M, RUINED_CITY as R } from '../../../src/data/arenas/ruined-city';
import { AMBIENCES } from '../../../src/data/audio/ambiences';
import { footprint, kindOf } from '../../../src/data/objects/props';

describe('Ruined City (owner, 20/12/2026): the open daytime Zombie Survival street', () => {
  it('is a large arena, shown in the picker, with its own daytime ambience', () => {
    expect(R.widthM * R.heightM).toBeGreaterThan(4 * 40 * 30);
    expect(R.look.ruinedCity).toBe(true);
    expect(ARENA_SHOWN['ruined-city']).toBe(1);
    expect(ARENA_LABELS['ruined-city']).toBe('Ruined City');
    expect(AMBIENCES[R.ambience!]).toBeDefined();
    expect(R.ambience).not.toBe('tokyo-rain');
  });

  it('keeps every prop inside the map and both starts clear', () => {
    for (const p of R.props) {
      const { w, d } = footprint(p);
      expect(p.x - w / 2, p.kind).toBeGreaterThanOrEqual(0);
      expect(p.y - d / 2, p.kind).toBeGreaterThanOrEqual(0);
      expect(p.x + w / 2, p.kind).toBeLessThanOrEqual(R.widthM);
      expect(p.y + d / 2, p.kind).toBeLessThanOrEqual(R.heightM);
      if (!kindOf(p.kind).solid) continue;
      for (const s of [R.playerStart, R.dummyStart]) {
        const near = Math.abs(s.x - p.x) < w / 2 + 1.2 && Math.abs(s.y - p.y) < d / 2 + 1.2;
        expect(near, `${p.kind} at ${p.x},${p.y} crowds a start`).toBe(false);
      }
    }
  });

  it('offers an elevated deck reached by steps no taller than the climb limit', () => {
    expect(DECK_HEIGHT_M).toBeGreaterThanOrEqual(1);
    expect(DECK_STEP_M).toBeLessThanOrEqual(0.4);
    const tops = R.props
      .filter(
        (p) => p.kind === 'platform' && p.x >= DECK.x0 - 6 && p.x <= DECK.x1 && p.y >= DECK.y0 - 3 && p.y <= DECK.y1,
      )
      .map((p) => (p.elevationM ?? 0) + (p.h ?? kindOf('platform').h));
    const sorted = [...new Set(tops.map((t) => Math.round(t * 100) / 100))].sort((a, b) => a - b);
    expect(sorted[0]).toBeLessThanOrEqual(DECK_STEP_M + 1e-6);
    expect(sorted.at(-1)).toBeGreaterThanOrEqual(DECK_HEIGHT_M - 1e-6);
    for (let i = 1; i < sorted.length; i++) expect(sorted[i]! - sorted[i - 1]!).toBeLessThanOrEqual(DECK_STEP_M + 1e-6);
  });
});
