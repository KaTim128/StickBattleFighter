import { Container, Graphics } from 'pixi.js';
import type { ArenaLayout } from '../data/arenas/arena-layout';
import { TOKYO_ROAD_NORTH_M, TOKYO_ROAD_SOUTH_M } from '../data/arenas/tokyo-streets';
import { isoBounds } from './projection';
import { buildBackdrop, buildFacades, NEON, type Reflection, rng, type SignNode } from './tokyo-facades';

/**
 * TOKYO STREETS' look and weather (owner, 18/12/2026): the wet road with its neon reflections (the most important detail), puddles with ripples, the painted
 * road, flickering signs and falling rain. Everything is drawn once except four small animated pieces (the reflections' shimmer, the flickering signs, the
 * ripples and the rain), which `update` moves with the real frame time. Deterministic: the same arena always gets the same street and the same weather.
 * Presentation only: no bodies, no colliders, nothing the simulation reads.
 */
export interface TokyoView {
  /** Sky and the city beyond the walls: view space, behind everything. */
  readonly backdrop: Container;
  /** Road paint, reflections, puddles and ripples: floor metres, inside the floor layer. */
  readonly floor: Container;
  /** The lit buildings on the back walls: view space, behind the actors. */
  readonly facades: Container;
  /** Falling rain: view space, over everything. */
  readonly rain: Container;
  update(dtS: number): void;
}

const ROAD_N = TOKYO_ROAD_NORTH_M;
const ROAD_S = TOKYO_ROAD_SOUTH_M;
const RAIN_DROPS = 320;
const MAX_RIPPLES = 44;

interface Puddle {
  readonly x: number;
  readonly y: number;
  readonly rx: number;
  readonly ry: number;
  readonly tint: number;
}

/** The puddles: spread over the road, some right where the fighters stand, none on the pavements. */
const PUDDLES: readonly Puddle[] = [
  { x: 9.5, y: 9.2, rx: 1.9, ry: 1.0, tint: NEON.violet },
  { x: 14.8, y: 11.6, rx: 1.3, ry: 0.75, tint: NEON.pink },
  { x: 20.5, y: 8.1, rx: 2.3, ry: 1.2, tint: NEON.violet },
  { x: 26.4, y: 11.4, rx: 1.7, ry: 0.9, tint: NEON.cyan },
  { x: 31.2, y: 8.6, rx: 1.4, ry: 0.8, tint: NEON.pink },
  { x: 5.6, y: 12.6, rx: 1.5, ry: 0.85, tint: NEON.magenta },
  { x: 17.2, y: 14.4, rx: 1.1, ry: 0.6, tint: NEON.violet },
  { x: 23.4, y: 5.6, rx: 1.2, ry: 0.7, tint: NEON.pink },
  { x: 12.4, y: 5.4, rx: 1.0, ry: 0.55, tint: NEON.cyan },
  { x: 29.6, y: 14.6, rx: 1.6, ry: 0.8, tint: NEON.violet },
];

/** A light's reflection down the wet road: bands that fade with distance, brightest where the light stands, plus thin bright shimmering lines. */
function streak(
  body: Graphics,
  lines: Graphics,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  colour: number,
  power: number,
  along: 'y' | 'x',
): void {
  const bands = 9;
  for (let i = 0; i < bands; i++) {
    const t0 = i / bands;
    const t1 = (i + 1) / bands;
    const a = power * 0.2 * (1 - t0) ** 1.7;
    const [bx0, by0, bx1, by1] =
      along === 'y'
        ? [x0, y0 + (y1 - y0) * t0, x1, y0 + (y1 - y0) * t1]
        : [x0 + (x1 - x0) * t0, y0, x0 + (x1 - x0) * t1, y1];
    body.rect(bx0, by0, bx1 - bx0, by1 - by0).fill({ color: colour, alpha: a });
    // A brighter core down the middle.
    const inset = along === 'y' ? (x1 - x0) * 0.28 : (y1 - y0) * 0.28;
    if (along === 'y')
      body.rect(bx0 + inset, by0, bx1 - bx0 - inset * 2, by1 - by0).fill({ color: 0xffffff, alpha: a * 0.28 });
    else body.rect(bx0, by0 + inset, bx1 - bx0, by1 - by0 - inset * 2).fill({ color: 0xffffff, alpha: a * 0.28 });
  }
  const n = Math.max(2, Math.round((along === 'y' ? x1 - x0 : y1 - y0) / 0.28));
  for (let i = 0; i < n; i++) {
    const f = (i + 0.5) / n;
    const len = 0.35 + ((i * 37) % 10) / 10;
    if (along === 'y') {
      const x = x0 + (x1 - x0) * f;
      const ys = y0 + (i % 3) * 0.5;
      lines
        .moveTo(x, ys)
        .lineTo(x, ys + (y1 - y0) * 0.5 * len)
        .stroke({ width: 0.035, color: colour, alpha: power * 0.5 });
    } else {
      const y = y0 + (y1 - y0) * f;
      const xs = x0 + (i % 3) * 0.5;
      lines
        .moveTo(xs, y)
        .lineTo(xs + (x1 - x0) * 0.5 * len, y)
        .stroke({ width: 0.035, color: colour, alpha: power * 0.5 });
    }
  }
}

interface Streak {
  readonly container: Container;
  readonly lines: Graphics;
  readonly sign: SignNode | null;
  readonly phase: number;
  readonly power: number;
}

interface Ripple {
  x: number;
  y: number;
  age: number;
  life: number;
  maxR: number;
  alpha: number;
  colour: number;
}

interface Flicker {
  readonly sign: SignNode;
  timeS: number;
  nextS: number;
  dimS: number;
}

export function buildTokyo(arena: ArenaLayout): TokyoView {
  const w = arena.widthM;
  const h = arena.heightM;
  const rand = rng(404);

  const backdrop = buildBackdrop(w, h);
  const { root: facades, signs, reflections } = buildFacades(w, h);

  // ---- The road: paint, then reflections, then puddles, then ripples (all in floor metres).
  const floor = new Container();
  floor.label = 'tokyo-floor';
  const paint = new Graphics();
  // A wet gloss over the whole road: broad soft bands lighter towards the middle.
  for (let i = 0; i < 6; i++) {
    const y = ROAD_N + ((ROAD_S - ROAD_N) * (i + 0.5)) / 6;
    paint.rect(0, y - 0.9, w, 1.8).fill({ color: NEON.violet, alpha: 0.018 + 0.012 * (i % 2) });
  }
  // The kerbs: a pale line, and a yellow dotted guide strip along each pavement edge.
  for (const y of [ROAD_N, ROAD_S]) {
    paint.rect(0, y - 0.05, w, 0.1).fill({ color: 0xb59cff, alpha: 0.45 });
    for (let x = 0.4; x < w; x += 0.45)
      paint.rect(x, y + (y === ROAD_N ? -0.42 : 0.2), 0.22, 0.22).fill({ color: 0xc9a640, alpha: 0.3 });
  }
  // Lane lines: a dashed centre line and solid edge lines, a zebra crossing across the road.
  for (let x = 0.5; x < w; x += 4) paint.rect(x, 9.93, 2.2, 0.14).fill({ color: 0xe9defc, alpha: 0.5 });
  for (const y of [ROAD_N + 0.5, ROAD_S - 0.5]) paint.rect(0, y - 0.04, w, 0.08).fill({ color: 0xe9defc, alpha: 0.32 });
  for (let x = 15.4; x < 20.6; x += 0.8)
    paint.rect(x, ROAD_N + 0.9, 0.45, ROAD_S - ROAD_N - 1.8).fill({ color: 0xe9defc, alpha: 0.4 });
  // Manhole covers and drains.
  for (const [x, y] of [
    [7.5, 7.4],
    [28.5, 12.6],
  ] as const) {
    paint.circle(x, y, 0.55).fill({ color: 0x07050e, alpha: 0.7 }).stroke({ width: 0.05, color: 0x4a3f68, alpha: 0.7 });
    paint.circle(x, y, 0.3).stroke({ width: 0.03, color: 0x4a3f68, alpha: 0.5 });
  }
  for (let x = 3; x < w; x += 7) paint.rect(x, ROAD_N + 0.02, 0.8, 0.14).fill({ color: 0x050309, alpha: 0.85 });
  floor.addChild(paint);

  // Neon reflections: one streak per sign down the road (a north-wall sign streaks south, a west-wall sign east), plus the lamps, vending machines and signs
  // standing on the pavements. Added to the floor additively, so they brighten the dark road like light on wet tarmac.
  const streaks: Streak[] = [];
  const addStreak = (
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    colour: number,
    power: number,
    along: 'y' | 'x',
    sign: SignNode | null,
  ): void => {
    const container = new Container();
    const body = new Graphics();
    const lines = new Graphics();
    body.blendMode = 'add';
    lines.blendMode = 'add';
    streak(body, lines, x0, x1, y0, y1, colour, power, along);
    container.addChild(body, lines);
    floor.addChild(container);
    streaks.push({ container, lines, sign, phase: rand() * Math.PI * 2, power });
  };
  const fromSign = (rf: Reflection): void => {
    if (rf.side === 'north') addStreak(rf.u0, rf.u1, 1.6, 1.6 + 8.5 * rf.power + 2, rf.colour, rf.power, 'y', rf.sign);
    else addStreak(1.6, 1.6 + 7 * rf.power + 2, rf.u0, rf.u1, rf.colour, rf.power, 'x', rf.sign);
  };
  for (const rf of reflections) fromSign(rf);
  for (const p of arena.props) {
    if (p.kind === 'street-lamp') addStreak(p.x + 0.1, p.x + 0.6, p.y + 0.2, p.y + 6.5, 0xffb36b, 0.8, 'y', null);
    else if (p.kind === 'neon-vending')
      addStreak(p.x - 0.4, p.x + 0.4, p.y + 0.3, p.y + 3.8, NEON.violet, 0.7, 'y', null);
    else if (p.kind === 'sign-stand') addStreak(p.x - 0.3, p.x + 0.3, p.y + 0.2, p.y + 3, NEON.pink, 0.5, 'y', null);
  }

  // Puddles: dark glossy pools that hold the sign colours, each with a bright rim and a streak of light.
  const puddles = new Graphics();
  for (const p of PUDDLES) {
    puddles.ellipse(p.x, p.y, p.rx * 1.08, p.ry * 1.08).fill({ color: 0x050309, alpha: 0.35 });
    puddles.ellipse(p.x, p.y, p.rx, p.ry).fill({ color: 0x07050f, alpha: 0.6 });
    puddles.ellipse(p.x, p.y + p.ry * 0.12, p.rx * 0.82, p.ry * 0.7).fill({ color: p.tint, alpha: 0.2 });
    puddles
      .ellipse(p.x - p.rx * 0.15, p.y + p.ry * 0.2, p.rx * 0.45, p.ry * 0.38)
      .fill({ color: 0xffffff, alpha: 0.1 });
    puddles.ellipse(p.x, p.y, p.rx, p.ry).stroke({ width: 0.05, color: p.tint, alpha: 0.3 });
  }
  floor.addChild(puddles);
  const ripples = new Graphics();
  floor.addChild(ripples);

  // ---- Rain over everything, in view space.
  const rain = new Container();
  rain.label = 'tokyo-rain';
  const box = isoBounds(-2, -2, w + 2, h + 2, 0, 14);
  const rainG = new Graphics();
  rain.addChild(rainG);
  const drops = Array.from({ length: RAIN_DROPS }, () => ({
    x: box.minX + rand() * (box.maxX - box.minX),
    y: box.minY + rand() * (box.maxY - box.minY),
    speed: 15 + rand() * 9,
    near: rand() < 0.4,
  }));

  const flickers: Flicker[] = signs
    .filter((s) => s.fault > 0)
    .map((sign) => ({ sign, timeS: 0, nextS: 0.5 + rand() * 4, dimS: 0 }));
  const live: Ripple[] = [];
  let clockS = 0;
  let puddleSpawnS = 0;
  let splashSpawnS = 0;

  const spawn = (x: number, y: number, maxR: number, life: number, alpha: number, colour: number): void => {
    if (live.length >= MAX_RIPPLES) live.shift();
    live.push({ x, y, age: 0, life, maxR, alpha, colour });
  };

  function update(dtS: number): void {
    const dt = Math.min(dtS, 0.1);
    clockS += dt;
    // Flickering signs: now and then one stutters dark for a moment, and a reflection follows its sign.
    for (const f of flickers) {
      f.timeS += dt;
      if (f.dimS > 0) {
        f.dimS -= dt;
        f.sign.node.alpha = f.dimS > 0 ? 0.28 + 0.4 * Math.abs(Math.sin(f.timeS * 60)) : 1;
      } else if (f.timeS >= f.nextS) {
        f.timeS = 0;
        f.nextS = 0.8 + rand() * 5;
        f.dimS = 0.06 + rand() * 0.22;
      }
    }
    for (const s of streaks) {
      const shimmer = 0.75 + 0.25 * Math.sin(clockS * 2.2 + s.phase);
      s.lines.alpha = shimmer;
      s.container.alpha = s.sign
        ? s.sign.node.alpha * (0.9 + 0.1 * Math.sin(clockS * 1.3 + s.phase))
        : 0.92 + 0.08 * Math.sin(clockS * 1.7 + s.phase);
    }
    // Rain landing: rings spread in the puddles (larger, slower) and small splashes on the road.
    puddleSpawnS -= dt;
    if (puddleSpawnS <= 0) {
      puddleSpawnS = 0.05 + rand() * 0.1;
      const p = PUDDLES[Math.floor(rand() * PUDDLES.length)]!;
      const a = rand() * Math.PI * 2;
      const d = Math.sqrt(rand()) * 0.85;
      spawn(
        p.x + Math.cos(a) * p.rx * d,
        p.y + Math.sin(a) * p.ry * d,
        0.28 + rand() * 0.3,
        0.7 + rand() * 0.5,
        0.5,
        p.tint,
      );
    }
    splashSpawnS -= dt;
    if (splashSpawnS <= 0) {
      splashSpawnS = 0.04 + rand() * 0.08;
      spawn(rand() * w, ROAD_N + rand() * (ROAD_S - ROAD_N), 0.1 + rand() * 0.12, 0.3 + rand() * 0.2, 0.3, 0xcbb8ff);
    }
    ripples.clear();
    for (let i = live.length - 1; i >= 0; i--) {
      const r = live[i]!;
      r.age += dt;
      if (r.age >= r.life) {
        live.splice(i, 1);
        continue;
      }
      const t = r.age / r.life;
      ripples
        .circle(r.x, r.y, r.maxR * (0.15 + 0.85 * t))
        .stroke({ width: 0.025, color: r.colour, alpha: r.alpha * (1 - t) });
    }
    // Rain: a slanted streak per drop, falling down the screen and wrapping at the bottom.
    const span = box.maxY - box.minY;
    rainG.clear();
    for (const near of [false, true]) {
      for (const d of drops) {
        if (d.near !== near) continue;
        d.y += d.speed * dt;
        d.x -= d.speed * dt * 0.16;
        if (d.y > box.maxY) {
          d.y -= span;
          d.x = box.minX + rand() * (box.maxX - box.minX);
        }
        if (d.x < box.minX) d.x += box.maxX - box.minX;
        const len = near ? 1.3 : 0.8;
        rainG.moveTo(d.x, d.y).lineTo(d.x - len * 0.16, d.y + len);
      }
      rainG.stroke({ width: near ? 0.035 : 0.02, color: near ? 0xd7cfff : 0xaaa0e8, alpha: near ? 0.34 : 0.2 });
    }
  }
  update(0);

  return { backdrop, floor, facades, rain, update };
}
