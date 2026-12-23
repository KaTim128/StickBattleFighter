import { describe, expect, it } from 'vitest';
import {
  DECOY_FADE_S,
  type Decoy,
  type DecoyWorld,
  findReal,
  type Illusion,
  newDecoy,
  popImage,
  stepDecoy,
  stepFigures,
  type Threat,
} from '../../../src/abilities/illusion';

/** Illusion Surgery's images as agents (owner brief 23/12/2026, TD-381). */
const STEP = 1 / 60;

function dice(seed = 7): () => number {
  let s = seed;
  return () => {
    s = (s * 48271) % 2147483647;
    return s / 2147483647;
  };
}

/** A 20 m square floor with a wall-like block in the middle. */
const inBlock = (x: number, y: number) => x > 8 && x < 12 && y > 8 && y < 12;
function world(over: Partial<DecoyWorld> = {}): DecoyWorld {
  return {
    walkMps: 3,
    runMps: 5,
    free: (p) => p.x > 0.3 && p.x < 19.7 && p.y > 0.3 && p.y < 19.7 && !inBlock(p.x, p.y),
    anywhere: (rng) => ({ x: rng() * 20, y: rng() * 20 }),
    enemies: [{ x: 3, y: 3 }],
    threats: [],
    rng: dice(),
    ...over,
  };
}

const illusion = (figures: Decoy[]): Illusion => ({
  casterId: 'caster',
  team: 'a',
  leftS: 8,
  durationS: 8,
  swapCdS: 0,
  swaps: 0,
  figures,
  nextId: figures.length,
  pending: [],
  found: [],
  foundNow: [],
  wrong: [],
  penaltyS: new Map(),
  believed: new Map(),
  pops: [],
});

describe('the images of Illusion Surgery', () => {
  it('never leave the floor or walk into a wall, do many different things and keep moving', () => {
    const w = world();
    const ill = illusion(Array.from({ length: 10 }, (_, i) => newDecoy(i, { x: 4 + i, y: 15 }, w)));
    const modes = new Set<string>();
    const travelled = new Map<number, number>();
    for (let t = 0; t < 8; t += STEP) {
      const before = ill.figures.map((d) => ({ id: d.id, x: d.x, y: d.y }));
      stepFigures(ill, w, STEP);
      for (const d of ill.figures) {
        expect(w.free(d)).toBe(true);
        modes.add(d.mode);
        const was = before.find((b) => b.id === d.id);
        if (was) travelled.set(d.id, (travelled.get(d.id) ?? 0) + Math.hypot(d.x - was.x, d.y - was.y));
      }
    }
    for (const mode of ['stand', 'walk', 'run', 'rush', 'through', 'retreat']) expect(modes).toContain(mode);
    // None is stuck for the whole time.
    for (const d of ill.figures) if (d.ageS > 6) expect(travelled.get(d.id)!).toBeGreaterThan(2);
  });

  it('a rush goes straight through the enemy, carries on and fades, and another takes its place', () => {
    const w = world({ enemies: [{ x: 6, y: 5 }] });
    const d = newDecoy(0, { x: 3, y: 5 }, w);
    d.mode = 'rush';
    d.modeS = 3;
    const ill = illusion([d]);
    let passed = 0;
    for (let t = 0; t < 2.5; t += STEP) {
      stepFigures(ill, w, STEP);
      passed = Math.max(passed, d.x - 6);
      if (!ill.figures.includes(d)) break;
    }
    expect(passed).toBeGreaterThan(1.5);
    expect(ill.figures).not.toContain(d);
    for (let t = 0; t < 1; t += STEP) stepFigures(ill, w, STEP);
    expect(ill.figures).toHaveLength(1);
    expect(ill.figures[0]!.id).toBe(1);
  });

  it("gets out of a beam's path", () => {
    const beam: Threat = { x0: 1, y0: 5, x1: 19, y1: 5, halfM: 0.4 };
    const w = world({ threats: [beam] });
    const d = newDecoy(0, { x: 4, y: 5.2 }, w);
    for (let t = 0; t < 0.8; t += STEP) stepDecoy(d, w, STEP);
    expect(Math.abs(d.y - 5)).toBeGreaterThan(1.8);
  });

  it('once struck is gone at once and cannot be struck again; a faded one cannot be struck at all', () => {
    const w = world();
    const ill = illusion([newDecoy(0, { x: 5, y: 15 }, w), newDecoy(1, { x: 15, y: 15 }, w)]);
    expect(popImage(ill, 0)).toBe(true);
    expect(popImage(ill, 0)).toBe(false);
    ill.figures[0]!.goneS = DECOY_FADE_S / 2;
    expect(popImage(ill, 1)).toBe(false);
    expect(ill.pops).toHaveLength(1);
  });

  it('finding the real one is remembered for each enemy once', () => {
    const ill = illusion([]);
    findReal(ill, 'x');
    findReal(ill, 'x');
    expect(ill.found).toEqual(['x']);
  });
});
