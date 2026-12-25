import { Container, Graphics } from 'pixi.js';
import type { ArenaLayout, ArenaLight } from '../data/arenas/arena-layout';
import { SHADOW, seeded } from './painted-light';

/**
 * Light and material on an arena's floor (TD-416), in floor metres and drawn once: every plank and slab a slightly different tone, wide soft patches of wear,
 * and light that gathers in the middle and closes up along the walls. Fighters stand out against it, and no floor is one flat colour.
 */

/** Arenas with no light of their own. Light on a floor is warmer than on an edge, so it deepens wood and stone instead of bleaching them. */
const PLAIN = { glow: 0xffc878, middle: 1, grain: 'concrete', pools: [] } as const satisfies Partial<ArenaLight>;
/** Things that shine on the floor round them, in any arena: reach in metres, colour, brightness. */
const PROP_GLOW: Readonly<Record<string, readonly [reachM: number, colour: number, power: number]>> = {
  'street-lamp': [5.2, 0xffa550, 1.3],
  'neon-vending': [3.4, 0x9a5cff, 1.2],
  'sign-stand': [2.6, 0xff5fb0, 1],
  'floor-lamp': [3.6, 0xffc46a, 1],
  'vending-machine': [2.4, 0xbfe0ff, 0.7],
  'training-pillar': [2.2, 0x2fc4ff, 0.7],
};
/** Rings in one pool of light: enough that none shows. */
const POOL_STEPS = 14;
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
  const { glow } = look.light ?? PLAIN;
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
          color: dark ? 0x3a1a0c : glow,
          alpha: (dark ? 0.11 : 0.13) * (0.35 + rng() * 0.65),
        });
        // Its edge toward the light catches a thin line of it.
        g.rect(x0 + 0.03, y0 + 0.03, x1 - x0 - 0.06, 0.02).fill({ color: glow, alpha: 0.16 });
      }
  }
  return g;
}

/** Wear, the arena's texture, the pools of light and the dark along the walls. */
export function buildFloorLight(arena: ArenaLayout): Container {
  const root = new Container();
  const g = new Graphics();
  root.addChild(g);
  const light = arena.look.light ?? PLAIN;
  const [w, h] = [arena.widthM, arena.heightM];
  const rng = seeded(w, h, 7);
  const patches = Math.min(110, Math.round((w * h) / 14));
  for (let i = 0; i < patches; i++) {
    const [x, y, r] = [rng() * w, rng() * h, 0.9 + rng() * 2.4];
    if (x < r || y < r || x > w - r || y > h - r || !onFloor(arena, x, y, r)) continue;
    const dark = rng() < 0.6;
    for (const k of [1, 0.72, 0.45])
      g.ellipse(x, y, r * k, r * k * (0.55 + (i % 5) * 0.09)).fill({
        color: dark ? SHADOW : light.glow,
        alpha: dark ? 0.022 : 0.02,
      });
  }
  drawGrain(g, arena, light.grain);
  const reach = Math.min(w, h) * 0.5;
  const [cx, cy] = arena.round ? [arena.round.cx, arena.round.cy] : [w / 2, h / 2];
  for (let i = 1; i <= 16; i++) {
    const k = i / 16;
    g.ellipse(cx, cy, (arena.round ? reach : w * 0.5) * k * 0.92, reach * k * 0.92).fill({
      color: light.glow,
      alpha: 0.013 * light.middle,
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
  // Coloured light adds to what it falls on, so a floor under it keeps its texture.
  const pools = new Graphics();
  pools.blendMode = 'add';
  const pool = (x: number, y: number, reachM: number, colour: number, power: number): void => {
    for (let i = 1; i <= POOL_STEPS; i++)
      pools.circle(x, y, reachM * (i / POOL_STEPS) ** 0.8).fill({ color: colour, alpha: (0.2 / POOL_STEPS) * power });
  };
  for (const p of light.pools) pool(p.at[0] * w, p.at[1] * h, p.reachM, p.colour, p.power);
  for (const p of arena.props) {
    const lit = PROP_GLOW[p.kind];
    if (lit) pool(p.x, p.y, ...lit);
  }
  // Light stops at the walls (a round arena's pools all lie well inside).
  if (!arena.round) {
    const inside = new Graphics().rect(0, 0, w, h).fill(0xffffff);
    root.addChild(inside);
    pools.mask = inside;
  }
  root.addChild(pools);
  return root;
}

/** What the floor is made of, up close: fine marks, drawn once. Big arenas get no more of them than small ones can afford. */
function drawGrain(g: Graphics, arena: ArenaLayout, grain: ArenaLight['grain']): void {
  const [w, h] = [arena.widthM, arena.heightM];
  const rng = seeded(w, h, 19);
  const marks = Math.min(1500, Math.round(w * h * 1.6));
  for (let i = 0; i < marks; i++) {
    const [x, y] = [0.3 + rng() * (w - 1.2), 0.3 + rng() * (h - 1.2)];
    const [a, b] = [rng(), rng()];
    if (!onFloor(arena, x, y, 0.9)) continue;
    const lit = i % 3 === 0;
    const pen = { width: 0.012 + b * 0.012, color: lit ? 0xffffff : SHADOW, alpha: lit ? 0.1 : 0.16 };
    if (grain === 'wood') {
      // Grain running along the boards, with a knot here and there.
      g.moveTo(x, y)
        .lineTo(x + 0.25 + a * 0.6, y + (b - 0.5) * 0.02)
        .stroke(pen);
      if (i % 23 === 0) g.ellipse(x, y, 0.05, 0.025).fill({ color: 0x3a1a0c, alpha: 0.3 });
    } else if (grain === 'sand') {
      // Wind ripples and grit.
      if (i % 4 === 0)
        g.moveTo(x, y)
          .quadraticCurveTo(x + 0.3, y - 0.08 - a * 0.08, x + 0.6 + a * 0.2, y + 0.03)
          .stroke({ ...pen, width: 0.02 });
      else g.circle(x, y, 0.012 + a * 0.022).fill({ color: lit ? 0xffe2a8 : 0x4a2c14, alpha: 0.4 });
    } else if (grain === 'asphalt') {
      // Chippings, and now and then a hairline crack.
      g.circle(x, y, 0.014 + a * 0.024).fill({ color: lit ? 0xffffff : SHADOW, alpha: lit ? 0.16 : 0.3 });
      if (i % 29 === 0) crack(g, x, y, rng);
    } else if (grain === 'concrete') {
      // Trowel marks, pits and cracks.
      if (i % 3) g.circle(x, y, 0.01 + a * 0.02).fill({ color: SHADOW, alpha: 0.3 });
      else
        g.moveTo(x, y)
          .quadraticCurveTo(x + 0.25, y + (a - 0.5) * 0.4, x + 0.5, y + (b - 0.5) * 0.3)
          .stroke(pen);
      if (i % 31 === 0) crack(g, x, y, rng);
    } else {
      // Polished panels: thin slanting lights and small scuffs.
      const long = i % 5 === 0 ? 0.4 + a * 0.4 : 0.06 + a * 0.08;
      g.moveTo(x, y)
        .lineTo(x + long, y + long * 0.5)
        .stroke(pen);
    }
  }
}

function crack(g: Graphics, x: number, y: number, rng: () => number): void {
  g.moveTo(x, y);
  const turn = rng() * Math.PI * 2;
  for (let k = 0; k < 4; k++) {
    x += Math.cos(turn + (rng() - 0.5) * 1.6) * 0.16;
    y += Math.sin(turn + (rng() - 0.5) * 1.6) * 0.16;
    g.lineTo(x, y);
  }
  g.stroke({ width: 0.018, color: SHADOW, alpha: 0.42 });
}
