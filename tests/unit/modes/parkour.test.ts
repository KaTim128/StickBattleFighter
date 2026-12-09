import { describe, expect, it } from 'vitest';
import { type Course, FIRST_STEPS } from '../../../src/modes/parkour/course';
import { isNewBest, PARKOUR, type ParkourInput, ParkourSim, surfaceAt } from '../../../src/modes/parkour/sim';

const DT = 1 / 60;
const idle: ParkourInput = { mx: 0, my: 0, jump: false };

/** A scripted player: walks right, jumps at each edge (waiting for a moving surface to come level), to prove the course can be finished. */
function bot(sim: ParkourSim, maxS: number): void {
  for (let t = 0; t < maxS && !sim.state.finished; t += DT) {
    const s = sim.state;
    const aheadX = s.x + 0.35;
    const floorAhead = sim.course.surfaces.some((f, i) => {
      const r = surfaceAt(f, sim.clock);
      return (
        aheadX >= r.x &&
        aheadX <= r.x + r.w &&
        s.y >= r.y &&
        s.y <= r.y + r.h &&
        f.height <= s.z + PARKOUR.stepM &&
        i >= 0
      );
    });
    if (!s.grounded || floorAhead) {
      sim.step(DT, { mx: 1, my: 0, jump: false });
      continue;
    }
    const target = sim.course.surfaces
      .map((f) => ({ f, r: surfaceAt(f, sim.clock + 0.6) }))
      .filter(({ r }) => r.x > s.x && r.x - s.x < 3.4)
      .sort((a, b) => a.r.x - b.r.x)[0];
    const ready = !!target && s.y >= target.r.y && s.y <= target.r.y + target.r.h;
    const centre = target ? target.r.y + target.r.h / 2 : s.y;
    const steer = ready ? 0 : Math.sign(centre - s.y);
    sim.step(DT, { mx: ready ? 1 : 0, my: steer, jump: ready });
  }
}

describe('parkour course', () => {
  it('can be finished: a scripted run reaches both checkpoints and the finish without falling', () => {
    const sim = new ParkourSim(FIRST_STEPS);
    bot(sim, 120);
    expect(sim.state.finished).toBe(true);
    expect(sim.state.checkpoint).toBe(FIRST_STEPS.checkpoints.length - 1);
    expect(sim.state.timeS).toBeGreaterThan(5);
  });

  it('is deterministic: the same inputs give the same finishing time', () => {
    const a = new ParkourSim(FIRST_STEPS);
    const b = new ParkourSim(FIRST_STEPS);
    bot(a, 120);
    bot(b, 120);
    expect(a.state.timeS).toBe(b.state.timeS);
  });
});

describe('parkour rules', () => {
  it('starts the clock on the first input only', () => {
    const sim = new ParkourSim(FIRST_STEPS);
    for (let i = 0; i < 60; i++) sim.step(DT, idle);
    expect(sim.state.timeS).toBe(0);
    sim.step(DT, { mx: 1, my: 0, jump: false });
    expect(sim.state.timeS).toBeGreaterThan(0);
  });

  it('falls into the pit and returns to the last checkpoint', () => {
    const sim = new ParkourSim(FIRST_STEPS);
    sim.state.checkpoint = 0;
    sim.state.x = 100;
    sim.state.y = 100;
    sim.state.grounded = false;
    for (let i = 0; i < 240 && sim.state.falls === 0; i++) sim.step(DT, idle);
    expect(sim.state.falls).toBe(1);
    const p = sim.respawnPoint();
    expect(sim.state.x).toBeCloseTo(p.x);
    expect(sim.state.y).toBeCloseTo(p.y);
    expect(sim.state.checkpoint).toBe(0);
  });

  it('is stopped by the side of a high surface and can step up a low one', () => {
    const course: Course = {
      ...FIRST_STEPS,
      surfaces: [
        { x: 0, y: -2, w: 4, h: 4, height: 0 },
        { x: 4, y: -2, w: 2, h: 4, height: 0.2 },
        { x: 6, y: -2, w: 2, h: 4, height: 1.5 },
      ],
      checkpoints: [],
      start: { x: 1, y: 0 },
    };
    const sim = new ParkourSim(course);
    for (let i = 0; i < 300; i++) sim.step(DT, { mx: 1, my: 0, jump: false });
    expect(sim.state.z).toBeCloseTo(0.2);
    expect(sim.state.x).toBeLessThan(6);
  });

  it('carries the player with a moving surface', () => {
    const course: Course = {
      ...FIRST_STEPS,
      surfaces: [{ x: 0, y: -1, w: 2, h: 2, height: 0, move: { ax: 0, ay: 3, periodS: 4 } }],
      checkpoints: [],
      start: { x: 1, y: 0 },
    };
    const sim = new ParkourSim(course);
    sim.step(DT, idle);
    for (let i = 0; i < 60; i++) sim.step(DT, idle);
    expect(sim.state.y).toBeGreaterThan(1);
    expect(sim.state.grounded).toBe(true);
  });

  it('restart returns everything to the start', () => {
    const sim = new ParkourSim(FIRST_STEPS);
    bot(sim, 5);
    sim.restart();
    expect(sim.state).toMatchObject({ checkpoint: -1, timeS: 0, finished: false, falls: 0 });
  });

  it('only a faster time is a new best', () => {
    expect(isNewBest(30, null)).toBe(true);
    expect(isNewBest(30, 31)).toBe(true);
    expect(isNewBest(31, 30)).toBe(false);
  });
});
