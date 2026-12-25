import { describe, expect, it } from 'vitest';
import { type WildAct, wildParts } from '../../../src/rendering/figure3d/wild-parts';

const act = (o: Partial<WildAct> = {}): WildAct => ({
  pace: 0,
  move: null,
  wound: 0,
  struck: 0,
  hurt: 0,
  ageS: 9,
  gone: 0,
  ...o,
});

describe("the ink monster's own way of moving (owner, 25/12/2026)", () => {
  it('is never still: head, jaw, back and every part of the tail move while it only stands there', () => {
    const over = (read: (p: ReturnType<typeof wildParts>) => number): number => {
      const all = Array.from({ length: 80 }, (_, i) => read(wildParts(i * 0.1, act())));
      return Math.max(...all) - Math.min(...all);
    };
    expect(over((p) => p.nod)).toBeGreaterThan(0.15);
    expect(over((p) => p.jaw)).toBeGreaterThan(0.2);
    expect(over((p) => p.stoop)).toBeGreaterThan(0.1);
    for (const i of [0, 1, 2]) expect(over((p) => p.tail.sweep[i]!)).toBeGreaterThan(0.3);
  });

  it('opens its jaws for the breath only while the breath pours', () => {
    const jaw = (o: Partial<WildAct>): number => wildParts(1, act({ move: 'breath', wound: 1, ...o })).jaw;
    expect(jaw({ struck: 0 })).toBeLessThan(0.3);
    for (const struck of [0.01, 0.3, 0.6, 0.85]) expect(jaw({ struck })).toBeGreaterThan(1.4);
    expect(jaw({ struck: 1 })).toBeLessThan(0.7);
  });

  it('snaps its jaws shut on the bite', () => {
    expect(wildParts(1, act({ move: 'bite', wound: 1 })).jaw).toBeGreaterThan(1.1);
    expect(wildParts(1, act({ move: 'bite', wound: 1, struck: 0.05 })).jaw).toBeLessThan(0.3);
  });
});
