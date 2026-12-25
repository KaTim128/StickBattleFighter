import { Graphics } from 'pixi.js';
import type { ArenaLayout } from '../data/arenas/arena-layout';
import { SHADOW, seeded } from './painted-light';

/**
 * Light and material on an arena's floor (TD-416), in floor metres and drawn once: every plank and slab a slightly different tone, wide soft patches of wear,
 * and light that gathers in the middle and closes up along the walls. Fighters stand out against it, and no floor is one flat colour.
 */

/** Light lying on a floor is warmer than light on an edge, so it deepens wood and stone instead of bleaching them. */
const GLOW = 0xffc878;
/** Boards are this long (`floorLines` in arena-view.ts draws their joints). */
const PLANK_M = 2.2;
/** At most this many toned boards or slabs in one arena, so big maps stay cheap. */
const MOST_TILES = 900;

interface Zone {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  readonly lines: number | null;
  readonly lineSpacingM: number;
  readonly planks?: boolean;
}

/** Whether a tile lies on the floor (a round arena's corners do not). */
const onFloor = (arena: ArenaLayout, x: number, y: number, reach: number): boolean =>
  !arena.round || Math.hypot(x - arena.round.cx, y - arena.round.cy) < arena.round.radiusM - reach;

/** Boards and slabs, each its own tone, the odd one with a sheen. */
export function buildFloorTones(arena: ArenaLayout): Graphics {
  const g = new Graphics();
  const look = arena.look;
  const zones: readonly Zone[] = [
    ...(look.floorLines === null
      ? []
      : [
          {
            x0: 0,
            y0: 0,
            x1: arena.widthM,
            y1: arena.heightM,
            lines: look.floorLines,
            lineSpacingM: look.floorLineSpacingM,
          },
        ]),
    ...(arena.floorZones ?? []),
  ];
  // A cut-away house shares one grid between all its rooms; other floors start their own.
  const anchored = look.cutawayM !== undefined;
  for (const z of zones) {
    if (z.lines === null) continue;
    const deep = z.lineSpacingM;
    const wide = z.planks ? PLANK_M : deep;
    const [ox, oy] = anchored ? [Math.floor(z.x0 / wide) * wide, Math.floor(z.y0 / deep) * deep] : [z.x0, z.y0];
    const rng = seeded(z.x0, z.y0, z.x1, z.y1);
    const share = Math.min(0.7, MOST_TILES / (((z.x1 - z.x0) * (z.y1 - z.y0)) / (deep * wide)));
    for (let y = oy, row = Math.round(oy / deep); y < z.y1; y += deep, row++)
      for (let x = ox - (z.planks && row % 2 ? wide / 2 : 0); x < z.x1; x += wide) {
        if (rng() > share) continue;
        const [x0, x1] = [Math.max(x, z.x0), Math.min(x + wide, z.x1)];
        const [y0, y1] = [Math.max(y, z.y0), Math.min(y + deep, z.y1)];
        if (x1 - x0 < 0.05 || y1 - y0 < 0.05 || !onFloor(arena, (x0 + x1) / 2, (y0 + y1) / 2, wide)) continue;
        const dark = rng() < 0.55;
        g.rect(x0, y0, x1 - x0, y1 - y0).fill({
          color: dark ? 0x3a1a0c : GLOW,
          alpha: (dark ? 0.11 : 0.13) * (0.35 + rng() * 0.65),
        });
        // Its edge toward the light catches a thin line of it.
        g.rect(x0 + 0.03, y0 + 0.03, x1 - x0 - 0.06, 0.02).fill({ color: GLOW, alpha: 0.16 });
      }
  }
  return g;
}

/** Wear, the pool of light in the middle and the dark along the walls. `night` arenas have their own lamps, so only their edges close up. */
export function buildFloorLight(arena: ArenaLayout, night: boolean): Graphics {
  const g = new Graphics();
  const [w, h] = [arena.widthM, arena.heightM];
  const rng = seeded(w, h, 7);
  const patches = Math.min(110, Math.round((w * h) / 14));
  for (let i = 0; i < patches; i++) {
    const [x, y, r] = [rng() * w, rng() * h, 0.9 + rng() * 2.4];
    if (x < r || y < r || x > w - r || y > h - r || !onFloor(arena, x, y, r)) continue;
    const dark = night || rng() < 0.6;
    for (const k of [1, 0.72, 0.45])
      g.ellipse(x, y, r * k, r * k * (0.55 + (i % 5) * 0.09)).fill({
        color: dark ? SHADOW : GLOW,
        alpha: dark ? 0.022 : 0.02,
      });
  }
  const reach = Math.min(w, h) * 0.5;
  const [cx, cy] = arena.round ? [arena.round.cx, arena.round.cy] : [w / 2, h / 2];
  if (!night)
    for (let i = 1; i <= 16; i++) {
      const k = i / 16;
      g.ellipse(cx, cy, (arena.round ? reach : w * 0.5) * k * 0.92, reach * k * 0.92).fill({
        color: GLOW,
        alpha: 0.013,
      });
    }
  const depth = Math.min(3.2, reach * 0.4);
  for (let i = 0; i < 9; i++) {
    const wide = depth * (1 - i / 9) ** 1.4;
    if (arena.round)
      g.circle(cx, cy, arena.round.radiusM - wide / 2).stroke({ width: wide, color: SHADOW, alpha: 0.06 });
    else {
      // North and west lie under tall walls and are darkest; the near sides are open.
      g.rect(0, 0, w, wide).fill({ color: SHADOW, alpha: 0.055 });
      g.rect(0, 0, wide, h).fill({ color: SHADOW, alpha: 0.055 });
      g.rect(0, h - wide * 0.6, w, wide * 0.6).fill({ color: SHADOW, alpha: 0.022 });
      g.rect(w - wide * 0.6, 0, wide * 0.6, h).fill({ color: SHADOW, alpha: 0.022 });
    }
  }
  return g;
}
