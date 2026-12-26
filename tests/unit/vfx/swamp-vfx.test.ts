import { describe, expect, it } from 'vitest';
import type { Telegraph } from '../../../src/abilities/ability-world';
import { RAWA_KIT } from '../../../src/data/abilities/rawa';
import type { ShadeLayers } from '../../../src/vfx/shade-vfx';
import { drawSwampRise, drawSwampSweep, SWEEP_S } from '../../../src/vfx/swamp-vfx';

/** Flat layers that remember the filled points on the floor, and how many depths among the fighters were used. */
function layers() {
  const floor: number[][] = [];
  let depths = 0;
  const graphics = (polys: number[][] | null): never => {
    const g: unknown = new Proxy(
      {},
      {
        get: (_, name) => (pts: number[]) => {
          if (name === 'poly') polys?.push(pts);
          return g;
        },
      },
    );
    return g as never;
  };
  const volume = { add: () => undefined } as never;
  const on: ShadeLayers = {
    floor: graphics(floor),
    pool: volume,
    air: graphics(null),
    strands: () => {
      depths++;
      return graphics(null);
    },
    mist: () => volume,
  };
  return { on, floor, depths: () => depths };
}
const P = (x: number, y: number, z = 0) => ({ x: x - y, y: (x + y) / 2 - z });
const ring = (ageS: number): Telegraph => ({
  casterId: 'a',
  def: RAWA_KIT.ult!,
  x: 0,
  y: 0,
  radiusM: 5.5,
  durationS: 1.5,
  ageS,
  onCaster: true,
});

describe('Raja Paya (owner, 26/12/2026: "Rawas ultimate should look nicer")', () => {
  it('draws the swamp no further out than the roots that grip', () => {
    for (const ageS of [0.4, 0.9, 1.5]) {
      const l = layers();
      drawSwampRise(P, l.on, ring(ageS), [], 1);
      const far = Math.max(...l.floor.flatMap((p) => p.flatMap((v, i) => (i % 2 ? [] : [Math.hypot(v, p[i + 1]!)]))));
      // Thin side roots may lie a little past the front of the root they grow from.
      expect(far).toBeLessThan((5.5 * ageS) / 1.5 + 0.9);
    }
  });

  it('winds round the legs of everyone held, behind them and in front', () => {
    const [none, two] = [layers(), layers()];
    drawSwampRise(P, none.on, ring(1.2), [], 1);
    drawSwampRise(
      P,
      two.on,
      ring(1.2),
      [
        { x: 1, y: 1 },
        { x: -2, y: 1 },
      ],
      1,
    );
    expect(two.depths() - none.depths()).toBe(4);
  });

  it('sweeps, and has sunk away again at the end', () => {
    const l = layers();
    drawSwampSweep(P, l.on, { x: 0, y: 0, r: 5.5, ageS: 0.2 }, 1);
    expect(l.depths()).toBeGreaterThan(8);
    const end = layers();
    drawSwampSweep(P, end.on, { x: 0, y: 0, r: 5.5, ageS: SWEEP_S }, 1);
    expect(end.depths()).toBeLessThan(l.depths());
  });
});
