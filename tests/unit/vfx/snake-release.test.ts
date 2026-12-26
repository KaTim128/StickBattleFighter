import { describe, expect, it } from 'vitest';
import type { Serpent } from '../../../src/abilities/ink-world';
import { layRings, snakeRings } from '../../../src/vfx/snake-path';

/** Owner, 26/12/2026: at the end of its wrap the snake floated back to where it was painted. It fades where it is coiled instead. */
describe('the ink snake letting go', () => {
  it('stays coiled round its prey to the very end of the hold, never back toward where it was painted', () => {
    const prey = { x: 14, y: 10 };
    const s = {
      phase: 'wrap',
      phaseS: 0,
      heading: 0,
      x: prey.x,
      y: prey.y,
      home: { x: 4, y: 10 },
      trail: [{ x: prey.x, y: prey.y }],
      spec: { formS: 0.6, restrainS: 2 },
    } as unknown as Serpent;
    for (const phaseS of [1, 1.6, 1.8, 1.95, 2]) {
      s.phaseS = phaseS;
      const rings = snakeRings();
      layRings(s, 0, prey, rings);
      for (const ring of rings) expect(Math.hypot(ring.at[0], ring.at[2]), `at ${phaseS}s`).toBeLessThan(1.5);
    }
  });
});
