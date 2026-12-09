import { describe, expect, it } from 'vitest';
import { COURSES, type CourseDef, type Pad } from '../../../src/modes/parkour/course';
import { FALL_PENALTY_S, medalFor, ParkourRun, type PlayerSpot } from '../../../src/modes/parkour/run';

const course = COURSES[0]!;
const at = (padIndex: number, over: Partial<PlayerSpot> = {}): PlayerSpot => {
  const p = course.pads[padIndex]!;
  return { x: p.x, y: p.y, heightM: p.h, airborne: false, acting: true, ...over };
};
/** Walk the whole route up to a pad in order (what a player does), returning the events along the way. */
const walkTo = (r: ParkourRun, last: number): ReturnType<ParkourRun['step']> => {
  const events: ReturnType<ParkourRun['step']> = [];
  for (let i = 0; i <= last; i++) {
    const p = r.course.pads[i]!;
    const live = r.poses[i]!;
    events.push(...r.step(0.1, { x: live.x, y: live.y, heightM: p.h, airborne: false, acting: true }));
  }
  return events;
};

describe('parkour run', () => {
  it('waits at the start until the player moves, then the clock runs', () => {
    const r = new ParkourRun(course);
    expect(r.step(1, at(0, { acting: false }))).toEqual([]);
    expect(r.phase).toBe('ready');
    expect(r.runS).toBe(0);
    expect(r.step(0.5, at(0))).toEqual([{ kind: 'start' }]);
    expect(r.phase).toBe('running');
    r.step(0.5, at(0));
    expect(r.runS).toBeCloseTo(1, 5);
  });

  it('saves a checkpoint once, only going forward, and tracks progress', () => {
    const r = new ParkourRun(course);
    const cp = course.checkpoints[0]!;
    expect(walkTo(r, cp).filter((e) => e.kind === 'checkpoint')).toEqual([{ kind: 'checkpoint', pad: cp }]);
    expect(r.step(0.1, at(cp))).toEqual([]);
    expect(r.checkpoint).toBe(cp);
    r.step(0.1, at(1)); // back to an earlier pad
    expect(r.checkpoint).toBe(cp);
    expect(r.progress).toBe(cp);
  });

  it('a fall on the pit floor sends you back to the last checkpoint and costs time; a jump in the air does not', () => {
    const r = new ParkourRun(course);
    const cp = course.checkpoints[0]!;
    walkTo(r, cp);
    // Mid-jump over the gap: fine.
    for (let i = 0; i < 30; i++)
      expect(r.step(1 / 60, { x: 30, y: 12, heightM: 0.2, airborne: true, acting: true })).toEqual([]);
    // Landed on the pit floor: a fall after a moment.
    let ev: ReturnType<ParkourRun['step']> = [];
    for (let i = 0; i < 12 && ev.length === 0; i++)
      ev = r.step(1 / 60, { x: 30, y: 12, heightM: 0, airborne: false, acting: true });
    expect(ev).toEqual([{ kind: 'fall', respawnPad: cp }]);
    expect(r.falls).toBe(1);
    expect(r.timeS).toBeCloseTo(r.runS + FALL_PENALTY_S, 5);
  });

  it('finishing stops the clock and awards a medal by the final time', () => {
    const r = new ParkourRun(course);
    const last = course.pads.length - 1;
    walkTo(r, last - 1);
    const ev = r.step(30, at(last));
    expect(ev[0]).toMatchObject({ kind: 'finish', medal: 'gold' });
    expect(r.phase).toBe('finished');
    expect(r.step(5, at(last))).toEqual([]);
    expect(medalFor(course, course.medalsS[0])).toBe('gold');
    expect(medalFor(course, course.medalsS[1])).toBe('silver');
    expect(medalFor(course, course.medalsS[2])).toBe('bronze');
    expect(medalFor(course, course.medalsS[2] + 1)).toBe('none');
  });

  it('being above a pad in the air, or at the wrong height, is not standing on it', () => {
    const r = new ParkourRun(course);
    expect(r.padAt(at(3, { airborne: true }))).toBe(-1);
    expect(r.padAt(at(3, { heightM: 2 }))).toBe(-1);
    expect(r.padAt(at(3))).toBe(3);
  });

  it('a movement ability that carries you past a section is a shortcut: back to the last pad stood on, no time penalty', () => {
    const r = new ParkourRun(course);
    walkTo(r, 3);
    // Pad 4 is the checkpoint; landing on the far side of the course skips everything between.
    const far = course.pads.length - 2;
    expect(r.step(0.1, at(far))).toEqual([{ kind: 'skip', respawnPad: 3 }]);
    expect(r.falls).toBe(0);
    expect(r.checkpoint).toBe(0);
    expect(r.progress).toBe(3);
  });

  it('a short skip over an ordinary pad is allowed, over a gate pad it is not', () => {
    const pad = (i: number, over: Partial<Pad> = {}): Pad => ({
      x: 4 + i * 4,
      y: 10,
      w: 2,
      d: 2,
      h: 0.4,
      gate: false,
      ...over,
    });
    const c: CourseDef = {
      ...COURSES[0]!,
      pads: [pad(0), pad(1), pad(2), pad(3, { w: 0.9, gate: true }), pad(4), pad(5), pad(6)],
      checkpoints: [2, 4],
    };
    const there = (i: number): PlayerSpot => ({ x: c.pads[i]!.x, y: 10, heightM: 0.4, airborne: false, acting: true });
    const ok = new ParkourRun(c);
    ok.step(0.1, there(0));
    expect(ok.step(0.1, there(2)).map((e) => e.kind)).not.toContain('skip'); // over an ordinary pad
    const r = new ParkourRun(c);
    r.step(0.1, there(0));
    r.step(0.1, there(2));
    expect(r.step(0.1, there(4)).map((e) => e.kind)).toEqual(['skip']); // over the narrow gate pad
    expect(r.step(0.1, there(3)).map((e) => e.kind)).not.toContain('skip');
    expect(r.step(0.1, there(4)).map((e) => e.kind)).not.toContain('skip');
  });

  it('a ferry and a blinking pad are not stood on where they are not: the run reads their live place', () => {
    const c = COURSES[0]!;
    const ferryAt = c.pads.findIndex((p) => p.slide);
    const p = c.pads[ferryAt]!;
    const r = new ParkourRun(c);
    r.step(c.pads[ferryAt]!.slide!.periodS / 2, at(0, { acting: false }));
    const far = r.poses[ferryAt]!;
    expect(far.x).toBeGreaterThan(p.x + p.slide!.dx - 0.01);
    const onIt: PlayerSpot = { x: far.x, y: far.y, heightM: p.h, airborne: false, acting: true };
    expect(r.padAt(onIt)).toBe(ferryAt);
    expect(r.padAt({ ...onIt, x: p.x })).toBe(-1);
  });

  it('a skip never puts you back on a ferry or a blinking pad', () => {
    const c = COURSES[1]!;
    const there = (i: number): PlayerSpot => ({
      x: c.pads[i]!.x,
      y: c.pads[i]!.y,
      heightM: c.pads[i]!.h,
      airborne: false,
      acting: true,
    });
    const r = new ParkourRun(c);
    const fragileAt = c.pads.findIndex((p) => p.vanish);
    for (let i = 0; i <= fragileAt; i++) r.step(0.02, there(i));
    const ev = r.step(0.02, there(c.pads.length - 2));
    const e = ev[0];
    expect(e?.kind).toBe('skip');
    if (e?.kind === 'skip') {
      expect(c.pads[e.respawnPad]!.vanish).toBeUndefined();
      expect(c.pads[e.respawnPad]!.slide).toBeUndefined();
    }
  });
});
