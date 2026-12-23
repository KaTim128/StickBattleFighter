import type { Graphics } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import type { Bull } from '../../../src/abilities/ink-world';
import { KAHROK_KIT } from '../../../src/data/abilities/kahrok';
import { iso } from '../../../src/rendering/projection';
import { drawBison } from '../../../src/vfx/bison-vfx';

const FUR = 0x452912;

const inside = (x: number, y: number, pts: readonly number[]): boolean => {
  let hit = false;
  for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) {
    const [xi, yi, xj, yj] = [pts[i]!, pts[i + 1]!, pts[j]!, pts[j + 1]!];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
};

/** Whether fur is painted over the middle of the trunk (between the legs, at the height of the ribs) at this heading. */
function trunkIsPainted(heading: number): boolean {
  let painted = false;
  let pts: number[] = [];
  const def = KAHROK_KIT.ult;
  const scale = (def.delivery as { scale?: number }).scale ?? 1;
  const ribs = iso(0, 0, 1.05 * scale);
  const g: unknown = new Proxy(
    {},
    {
      get: (_, name) => (arg: unknown) => {
        if (name === 'poly') pts = arg as number[];
        if (name === 'fill' && (arg as { color: number }).color === FUR) painted ||= inside(ribs.x, ribs.y, pts);
        return g;
      },
    },
  );
  const bull = { def, spec: def.delivery, x: 0, y: 0, heading, speed: 9, lean: 0, gait: 2, ageS: 3 };
  drawBison(
    g as Graphics,
    g as Graphics,
    iso,
    { ...bull, phase: 'charge', phaseS: 1, home: { x: 0, y: 0 }, trail: [] } as unknown as Bull,
    1,
  );
  return painted;
}

/** Owner (22/12/2026): charging in some directions the bison broke up into empty spaces and flat slivers. It must keep its bulk whichever way it runs. */
describe('Ancient Bison volume', () => {
  it('has a solid body at every heading', () => {
    for (let i = 0; i < 32; i++) expect(trunkIsPainted((i / 32) * Math.PI * 2), `heading ${i}`).toBe(true);
  });

  it('draws the coat with only real points, pawing and charging, at every heading', () => {
    const bad: string[] = [];
    let shapes = 0;
    const g: unknown = new Proxy(
      {},
      {
        get: (_, name) => (arg: unknown) => {
          if (name === 'poly') {
            shapes++;
            if (!(arg as number[]).every(Number.isFinite)) bad.push('poly');
          }
          return g;
        },
      },
    );
    const def = KAHROK_KIT.ult;
    for (const phase of ['paw', 'charge'])
      for (let i = 0; i < 16; i++) {
        const bull = { def, spec: def.delivery, x: 3, y: 4, heading: (i / 16) * Math.PI * 2, speed: 9, lean: 0.2 };
        const state = {
          ...bull,
          gait: 2,
          ageS: 3,
          phase,
          phaseS: 0.5,
          leapM: 0,
          shown: 1,
          trail: [],
          arc: { locked: true, curvature: 0.1, markM: 8 },
        };
        drawBison(g as Graphics, g as Graphics, iso, state as unknown as Bull, 1);
      }
    expect(bad).toEqual([]);
    expect(shapes).toBeGreaterThan(1000);
  });
});
