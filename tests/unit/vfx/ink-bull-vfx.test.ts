import { Graphics } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import type { Bull, InkWorld } from '../../../src/abilities/ink-world';
import { drawInk } from '../../../src/vfx/ink-vfx';

const project = (x: number, y: number) => ({ x, y });

function drawn(phase: Bull['phase']): number {
  const bull = {
    casterId: 'c',
    def: { id: 'x' },
    spec: { formS: 0.5, pawS: 0.5, speedMps: 10, slowS: 0.6 },
    phase,
    phaseS: 0.3,
    ageS: 1,
    x: 5,
    y: 5,
    heading: 0,
    speed: 4,
    lean: 0,
    gait: 1,
    targetId: null,
    passed: new Set(),
    burstAt: null,
    home: { x: 4, y: 5 },
    trail: [
      { x: 5, y: 5 },
      { x: 4, y: 5 },
    ],
  } as unknown as Bull;
  const world = {
    slashes: [],
    figures: [],
    vortices: [],
    masterpieces: [],
    serpents: [],
    bulls: [bull],
  } as unknown as InkWorld;
  const f = new Graphics();
  const g = new Graphics();
  drawInk(f, g, project, world, 1, () => null);
  return f.context.instructions.length + g.context.instructions.length;
}

describe('Kurojin bull afterimage (owner 26/11/2026)', () => {
  it('draws the bull while it charges, and nothing once it has connected or finished its charge', () => {
    expect(drawn('charge')).toBeGreaterThan(0);
    for (const phase of ['ram', 'slow', 'fade'] as const) expect(drawn(phase)).toBe(0);
  });
});
