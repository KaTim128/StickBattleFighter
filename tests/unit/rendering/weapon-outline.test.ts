import type { Graphics } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { drawBoomerang, drawClub, drawSpear, drawTomahawk, weaponLine } from '../../../src/rendering/thrown-weapons';

const OUTLINE = 0x1c0f07;
const FIGHTER_OUTLINE = 0.034; // Kahrok's outlineWidthM

/** Every dark outline stroke a weapon asks for. */
function outlineWidths(draw: (g: Graphics) => void): number[] {
  const widths: number[] = [];
  const g: unknown = new Proxy(
    {},
    {
      get: (_, name) => (arg: { color?: number; width?: number }) => {
        if (name === 'stroke' && arg.color === OUTLINE) widths.push(arg.width ?? 0);
        return g;
      },
    },
  );
  draw(g as Graphics);
  return widths;
}

/** Owner (22/12/2026): a fine outline on Kahrok's weapons, so it never overpowers the blades. */
describe('weapon outlines', () => {
  for (const [name, draw] of [
    ['tomahawk', (g: Graphics) => drawTomahawk(g, 0, 0, 0, 1, FIGHTER_OUTLINE)],
    ['spear', (g: Graphics) => drawSpear(g, 0, 0, 0, 1, FIGHTER_OUTLINE)],
    ['boomerang', (g: Graphics) => drawBoomerang(g, 0, 0, 0, 1, FIGHTER_OUTLINE)],
    ['club', (g: Graphics) => drawClub(g, 0, 0, 0, weaponLine(FIGHTER_OUTLINE))],
  ] as const) {
    it(`${name} is outlined with a fine line`, () => {
      const widths = outlineWidths(draw);
      expect(widths.length).toBeGreaterThan(0);
      expect(Math.max(...widths)).toBeLessThanOrEqual(FIGHTER_OUTLINE / 2);
    });
  }
});
