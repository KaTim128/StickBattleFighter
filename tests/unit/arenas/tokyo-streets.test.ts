import { describe, expect, it } from 'vitest';
import { ARENA_LABELS, ARENA_SHOWN } from '../../../src/data/arenas/arena-flags';
import { TOKYO_STREETS as T, TOKYO_ROAD_NORTH_M, TOKYO_ROAD_SOUTH_M } from '../../../src/data/arenas/tokyo-streets';
import { AMBIENCES } from '../../../src/data/audio/ambiences';
import { footprint, kindOf } from '../../../src/data/objects/props';
import { buildFacades, DOOR_CLEAR_ALONG_M, DOOR_CLEAR_OUT_M } from '../../../src/rendering/tokyo-facades';

describe('Tokyo Streets (owner, 18/12/2026)', () => {
  it('is the arena called TOKYO STREETS, a neon night street with its own rain ambience', () => {
    expect(T.name).toBe('Tokyo Streets');
    expect(T.look.neonStreet).toBe(true);
    expect(AMBIENCES[T.ambience!]).toBeDefined();
    expect(ARENA_SHOWN['tokyo-streets']).toBe(1);
    expect(ARENA_LABELS['tokyo-streets']).toBe('Tokyo Streets');
  });

  it('keeps every shop door on the back walls clear: no prop stands in front of one, (owner, 18/12/2026)', () => {
    const { doors } = buildFacades(T.widthM, T.heightM);
    expect(doors.length).toBeGreaterThan(8);
    for (const p of T.props) {
      const { w, d } = footprint(p);
      const x0 = p.x - w / 2;
      const x1 = p.x + w / 2;
      const y0 = p.y - d / 2;
      const y1 = p.y + d / 2;
      for (const door of doors) {
        const inZone =
          door.side === 'north'
            ? x1 > door.u - DOOR_CLEAR_ALONG_M && x0 < door.u + DOOR_CLEAR_ALONG_M && y0 < DOOR_CLEAR_OUT_M
            : y1 > door.u - DOOR_CLEAR_ALONG_M && y0 < door.u + DOOR_CLEAR_ALONG_M && x0 < DOOR_CLEAR_OUT_M;
        expect(inZone, `${p.kind} at ${p.x},${p.y} blocks the ${door.side} door at ${door.u.toFixed(1)}`).toBe(false);
      }
    }
    expect(T.props.filter((p) => p.kind === 'neon-vending' && p.y > T.heightM / 2)).toHaveLength(1); // the two on the near pavement are gone; one stays far right
  });

  it('keeps every prop inside the street, off the starts and off the middle of the road', () => {
    const boxes = T.props.map((p) => {
      const { w, d } = footprint(p);
      return { p, f: { x0: p.x - w / 2, x1: p.x + w / 2, y0: p.y - d / 2, y1: p.y + d / 2 } };
    });
    for (const { p, f } of boxes) {
      expect(f.x0, p.kind).toBeGreaterThanOrEqual(0);
      expect(f.y0, p.kind).toBeGreaterThanOrEqual(0);
      expect(f.x1, p.kind).toBeLessThanOrEqual(T.widthM);
      expect(f.y1, p.kind).toBeLessThanOrEqual(T.heightM);
      for (const s of [T.playerStart, T.dummyStart]) {
        const near = s.x > f.x0 - 2.4 && s.x < f.x1 + 2.4 && s.y > f.y0 - 2.4 && s.y < f.y1 + 2.4;
        expect(near, `${p.kind} at ${p.x},${p.y} crowds a start`).toBe(false);
      }
      // The fighting lane down the middle of the road stays open.
      const mid = (TOKYO_ROAD_NORTH_M + TOKYO_ROAD_SOUTH_M) / 2;
      expect(
        f.y1 < mid - 2.6 || f.y0 > mid + 2.6 || !kindOf(p.kind).solid,
        `${p.kind} at ${p.x},${p.y} blocks the lane`,
      ).toBe(true);
    }
  });

  it('puts solid cover on both pavements and at the road edges, and every kind in the street collides', () => {
    const solid = T.props.filter((p) => kindOf(p.kind).solid);
    expect(solid).toHaveLength(T.props.length);
    expect(T.props.filter((p) => p.y < TOKYO_ROAD_NORTH_M).length).toBeGreaterThanOrEqual(6);
    expect(T.props.filter((p) => p.y > TOKYO_ROAD_SOUTH_M).length).toBeGreaterThanOrEqual(6);
    expect(T.props.filter((p) => p.kind === 'road-barrier').length).toBeGreaterThanOrEqual(2);
  });

  it('is a much bigger street than the first version (36 x 20 m), with two parked cars at the road edges', () => {
    expect(T.widthM * T.heightM).toBeGreaterThanOrEqual(2 * 36 * 20);
    const cars = T.props.filter((p) => p.kind === 'parked-car');
    expect(cars).toHaveLength(2);
    for (const c of cars) {
      const { d } = footprint(c);
      expect(c.y + d / 2 < TOKYO_ROAD_NORTH_M + 4 || c.y - d / 2 > TOKYO_ROAD_SOUTH_M - 4).toBe(true);
    }
  });

  it('starts the two fighters on the open road, twelve metres apart', () => {
    for (const s of [T.playerStart, T.dummyStart]) {
      expect(s.y).toBeGreaterThan(TOKYO_ROAD_NORTH_M + 3);
      expect(s.y).toBeLessThan(TOKYO_ROAD_SOUTH_M - 3);
    }
    expect(Math.hypot(T.dummyStart.x - T.playerStart.x, T.dummyStart.y - T.playerStart.y)).toBeGreaterThanOrEqual(11);
  });
});
