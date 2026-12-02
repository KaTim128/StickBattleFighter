import { describe, expect, it } from 'vitest';
import {
  easeToward,
  type FighterSnap,
  type FightSnapshot,
  INTERP_DELAY_S,
  LAG_DEADZONE_M,
  roundSnap,
  SNAP_DISTANCE_M,
  SnapshotBuffer,
} from '../../../src/online/snapshot';

const f = (x: number, y = 0): FighterSnap => ({ x, y, h: 0, facing: 1, hp: 100, stamina: 50, state: 'idle' });
const snap = (tick: number, x0: number, x1: number): FightSnapshot => ({
  tick,
  timeS: tick * 0.05,
  fighters: [f(x0), f(x1)],
  acked: [tick, tick],
});

describe('SnapshotBuffer', () => {
  it('has nothing before the first snapshot', () => {
    expect(new SnapshotBuffer().sample(1, 1)).toBeNull();
  });
  it('blends between the two snapshots around the delayed time', () => {
    const b = new SnapshotBuffer();
    b.push(snap(2, 0, 0));
    b.push(snap(4, 2, 10)); // times 0.1 and 0.2
    // Draw time 0.15 = server 0.25 minus the delay.
    const o = b.sample(1, 0.15 + INTERP_DELAY_S)!;
    expect(o.x).toBeCloseTo(5, 5);
  });
  it('ignores late and duplicate snapshots', () => {
    const b = new SnapshotBuffer();
    b.push(snap(5, 1, 1));
    b.push(snap(4, 9, 9));
    b.push(snap(5, 9, 9));
    expect(b.latest!.tick).toBe(5);
    expect(b.latest!.fighters[0].x).toBe(1);
  });
  it('a stalled link holds the last pose; it never extrapolates past it', () => {
    const b = new SnapshotBuffer();
    b.push(snap(2, 0, 0));
    b.push(snap(4, 2, 10));
    expect(b.sample(1, 99)!.x).toBe(10);
    expect(b.serverTimeAt(10, 0)).toBeLessThanOrEqual(0.2 + 0.25 + 1e-9);
  });
  it('stays bounded however many snapshots arrive', () => {
    const b = new SnapshotBuffer();
    for (let i = 1; i < 500; i++) b.push(snap(i, i, i));
    expect(b.sample(0, 0)!.x).toBeGreaterThan(400);
  });
});

describe('easeToward (reconciliation)', () => {
  it('moves a small error away smoothly and never overshoots', () => {
    let p = { x: 0, y: 0 };
    const server = { x: 0.5, y: 0 };
    const first = easeToward(p, server, 1 / 60);
    expect(first.x).toBeGreaterThan(0);
    expect(first.x).toBeLessThan(0.2); // not a snap
    for (let i = 0; i < 60; i++) p = easeToward(p, server, 1 / 60);
    expect(p.x).toBeCloseTo(0.5, 2);
    expect(p.x).toBeLessThanOrEqual(0.5);
  });
  it('leaves a lag-sized gap alone and eases only what is beyond it', () => {
    expect(easeToward({ x: 0, y: 0 }, { x: 0.5, y: 0 }, 1 / 60, LAG_DEADZONE_M)).toEqual({ x: 0, y: 0 });
    let p = { x: 0, y: 0 };
    for (let i = 0; i < 120; i++) p = easeToward(p, { x: 1.5, y: 0 }, 1 / 60, LAG_DEADZONE_M);
    expect(p.x).toBeGreaterThan(0.7);
    expect(p.x).toBeLessThan(0.81); // settles with the deadzone left over, never past the server
  });
  it('takes a large displacement (knockback, teleport) at once', () => {
    expect(easeToward({ x: 0, y: 0 }, { x: SNAP_DISTANCE_M + 1, y: 0 }, 1 / 60)).toEqual({
      x: SNAP_DISTANCE_M + 1,
      y: 0,
    });
  });
});

describe('snapshot size', () => {
  it('one tick is small enough to send 20 times a second on a phone link', () => {
    const s: FightSnapshot = {
      tick: 123456,
      timeS: 6172.8,
      fighters: [roundSnap(f(12.3456789, -3.1234567)), roundSnap(f(-7.1, 4.2))],
      acked: [999, 998],
    };
    expect(JSON.stringify(s).length).toBeLessThan(420);
  });
});
