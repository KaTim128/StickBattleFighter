import { describe, expect, it } from 'vitest';
import { ARENA_LABELS, ARENA_SHOWN } from '../../../src/data/arenas/arena-flags';
import {
  AVENUE,
  CROSS_STREET,
  DECK,
  DECK_HEIGHT_M,
  DECK_STEP_M,
  RUINED_CITY as R,
  RUINED_BLOCKS,
} from '../../../src/data/arenas/ruined-city';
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

  it('is wide and open: no alley, the buildings stand outside the walls and the middle of the map is clear', () => {
    // Tall city blocks are scenery beyond the north and west walls: none of them reaches into the playable ground.
    for (const b of RUINED_BLOCKS) expect(b.x1 <= 0 || b.y1 <= 0, `block ${b.x0},${b.y0}`).toBe(true);
    // The edges are closed by solid collapsed-building ruins (props, so they draw and collide like the other wreckage), not by plain walls.
    expect(R.interiorWalls ?? []).toHaveLength(0);
    const ruins = R.props.filter((p) => p.kind === 'collapsed-building');
    expect(ruins.length).toBeGreaterThanOrEqual(10);
    for (const p of ruins) {
      expect(kindOf(p.kind).solid).toBe(true);
      expect(kindOf(p.kind).climbable).toBe(false);
      expect(Math.max(footprint(p).w, footprint(p).d)).toBeLessThanOrEqual(8.01); // so only the covering piece fades
    }
    expect(R.props.filter((p) => p.kind === 'wrecked-truck')).not.toHaveLength(0);
    expect(R.props.some((p) => p.kind === 'parked-car')).toBe(false);
    // Every solid prop leaves the central crossing open (a fight needs room).
    for (const p of R.props) {
      if (!kindOf(p.kind).solid) continue;
      const { w, d } = footprint(p);
      const inCrossing = Math.abs(p.x - 56) < w / 2 + 6 && Math.abs(p.y - 36) < d / 2 + 6;
      expect(inCrossing, `${p.kind} at ${p.x},${p.y} fills the crossing`).toBe(false);
    }
  });

  it('only the designed platforms can be climbed: every platform is reachable by 0.35 m hops, scenery is not climbable', () => {
    const plats = R.props
      .filter((p) => p.kind === 'platform')
      .map((p) => {
        const { w, d } = footprint(p);
        return { x0: p.x - w / 2, x1: p.x + w / 2, y0: p.y - d / 2, y1: p.y + d / 2, top: p.h ?? kindOf('platform').h };
      });
    expect(plats.length).toBeGreaterThanOrEqual(10);
    const touching = (a: (typeof plats)[number], b: (typeof plats)[number]) =>
      a.x0 <= b.x1 + 0.05 && b.x0 <= a.x1 + 0.05 && a.y0 <= b.y1 + 0.05 && b.y0 <= a.y1 + 0.05;
    const reached = new Set(plats.filter((p) => p.top <= DECK_STEP_M + 1e-6));
    for (let grew = true; grew; ) {
      grew = false;
      for (const p of plats)
        if (!reached.has(p) && [...reached].some((q) => touching(p, q) && p.top - q.top <= DECK_STEP_M + 1e-6)) {
          reached.add(p);
          grew = true;
        }
    }
    expect(plats.filter((p) => !reached.has(p))).toEqual([]);
    // Four different heights to fight at.
    expect(new Set(plats.map((p) => p.top.toFixed(2))).size).toBeGreaterThanOrEqual(4);
    for (const kind of ['overturned-car', 'rubble-pile', 'tree', 'dead-tree', 'bush'] as const)
      expect(kindOf(kind).climbable, kind).not.toBe(true);
  });

  it('offers an elevated deck reached by steps no taller than the climb limit', () => {
    expect(DECK_HEIGHT_M).toBeGreaterThanOrEqual(1);
    expect(DECK_STEP_M).toBeLessThanOrEqual(0.4);
    const tops = R.props
      .filter(
        (p) =>
          p.kind === 'platform' && p.x >= DECK.x0 - 4 && p.x <= DECK.x1 && p.y >= DECK.y0 - 1 && p.y <= DECK.y1 + 3,
      )
      .map((p) => p.h ?? kindOf('platform').h);
    expect(Math.max(...tops)).toBeGreaterThanOrEqual(DECK_HEIGHT_M - 1e-6);
  });

  it('keeps standing street lamps, signs and trees off the roads (owner, 20/12/2026); only fallen lamps rest near the kerb', () => {
    const onRoad = (x: number, y: number): boolean =>
      (y > AVENUE.y0 && y < AVENUE.y1) || (x > CROSS_STREET.x0 && x < CROSS_STREET.x1);
    const upright = ['street-lamp', 'ruined-lamp', 'ruined-sign', 'sign-stand', 'tree', 'dead-tree', 'bush'];
    // Platforms of the designed raised road section are road too, but nothing stands there except a lamp at its edge.
    const offenders = R.props
      .filter((q) => upright.includes(q.kind) && !(q.x < 34 && q.y > 54) && onRoad(q.x, q.y))
      .map((q) => `${q.kind} ${q.x},${q.y}`);
    expect(offenders).toEqual([]);
    const fallen = R.props.filter((p) => p.kind === 'fallen-lamp');
    expect(fallen.length).toBeGreaterThanOrEqual(2);
    for (const p of fallen) {
      const toKerb = Math.min(Math.abs(p.y - AVENUE.y0), Math.abs(p.y - AVENUE.y1));
      expect(toKerb).toBeLessThan(2);
    }
    expect(R.props.some((p) => p.kind === 'ruined-sign')).toBe(true);
  });
});
