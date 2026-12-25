import { Container, Graphics } from 'pixi.js';
import type { ArenaLayout } from '../data/arenas/arena-layout';
import { TOKYO_ROAD_NORTH_M, TOKYO_ROAD_SOUTH_M } from '../data/arenas/tokyo-streets';
import { iso, isoBounds } from './projection';
import { buildBackdrop, buildFacades, NEON, type Reflection, rng, type SignNode } from './tokyo-facades';
import { dampPatches, drawPool, type LightSource, layoutPools, type Pool, poolPoint } from './tokyo-puddles';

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
/** Rain drops per square metre of arena (capped: the streak count is the rain's whole cost, and a phone shows only part of a large street). */
const RAIN_PER_M2 = 0.45;
const RAIN_MAX = 460;
const MAX_RIPPLES = 60;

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
  /** A drop landing in a pool: two rings and a crown of tiny splashes; or a plain ring on the road. */
  crown: boolean;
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
  const midY = (ROAD_N + ROAD_S) / 2;
  for (let x = 0.5; x < w; x += 4) paint.rect(x, midY - 0.07, 2.2, 0.14).fill({ color: 0xe9defc, alpha: 0.5 });
  for (const y of [ROAD_N + 0.5, ROAD_S - 0.5]) paint.rect(0, y - 0.04, w, 0.08).fill({ color: 0xe9defc, alpha: 0.32 });
  for (const start of [w * 0.27, w * 0.72])
    for (let x = start; x < start + 5.2; x += 0.8)
      paint.rect(x, ROAD_N + 0.9, 0.45, ROAD_S - ROAD_N - 1.8).fill({ color: 0xe9defc, alpha: 0.4 });
  // Manhole covers and drains.
  const manholes = [
    [w * 0.2, ROAD_N + 3.4],
    [w * 0.52, ROAD_S - 3.6],
    [w * 0.86, ROAD_N + 4.2],
  ] as const;
  for (const [x, y] of manholes) {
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
    if (p.kind === 'street-lamp') {
      // The lamp hangs over the road, so its streak runs out across the road from its own pavement.
      const south = p.y > (TOKYO_ROAD_NORTH_M + TOKYO_ROAD_SOUTH_M) / 2;
      addStreak(
        p.x - 0.2,
        p.x + 0.3,
        south ? p.y - 6.5 : p.y + 0.2,
        south ? p.y - 0.2 : p.y + 6.5,
        0xffb36b,
        0.8,
        'y',
        null,
      );
    } else if (p.kind === 'neon-vending')
      addStreak(p.x - 0.4, p.x + 0.4, p.y + 0.3, p.y + 3.8, NEON.violet, 0.7, 'y', null);
    else if (p.kind === 'sign-stand') addStreak(p.x - 0.3, p.x + 0.3, p.y + 0.2, p.y + 3, NEON.pink, 0.5, 'y', null);
  }

  // Puddles (see tokyo-puddles.ts): irregular pools that mirror the nearest signs, lamps and machines.
  const lights: LightSource[] = [];
  for (const rf of reflections)
    if (rf.side === 'north') lights.push({ x: (rf.u0 + rf.u1) / 2, colour: rf.colour, power: Math.min(1, rf.power) });
  for (const p of arena.props) {
    if (p.kind === 'street-lamp') lights.push({ x: p.x, colour: 0xffb36b, power: 0.8 });
    else if (p.kind === 'neon-vending') lights.push({ x: p.x, colour: NEON.violet, power: 0.6 });
    else if (p.kind === 'sign-stand') lights.push({ x: p.x, colour: NEON.pink, power: 0.45 });
  }
  const spec = { roadNorthM: ROAD_N, roadSouthM: ROAD_S, widthM: w, count: Math.round(w / 3.1) };
  const pools: Pool[] = layoutPools(spec, rand);
  floor.addChild(dampPatches(spec, rand));
  const shimmer: { reflection: Graphics; phase: number }[] = [];
  for (const pool of pools) {
    const { body, reflection } = drawPool(pool, lights, rand);
    floor.addChild(body, reflection);
    shimmer.push({ reflection, phase: rand() * Math.PI * 2 });
  }
  // Total pool area, so rain falls into the pools in proportion to their size.
  const poolWeight = pools.reduce((n, p) => n + p.weight, 0);
  const pickPool = (): Pool => {
    let r = rand() * poolWeight;
    for (const p of pools) {
      r -= p.weight;
      if (r <= 0) return p;
    }
    return pools[0]!;
  };
  const ripples = new Graphics();
  floor.addChild(ripples);
  // Each lamp, machine and lit sign throws a pool of its own colour on the wet ground round it.
  const pooled = new Graphics();
  pooled.blendMode = 'add';
  for (const p of arena.props) {
    const [colour, reach] =
      p.kind === 'street-lamp'
        ? [0xff9a45, 4.6]
        : p.kind === 'neon-vending'
          ? [NEON.violet, 2.8]
          : p.kind === 'sign-stand'
            ? [NEON.pink, 2.2]
            : [0, 0];
    for (let i = 1; i <= 8 && reach; i++) pooled.circle(p.x, p.y, (reach * i) / 8).fill({ color: colour, alpha: 0.03 });
  }
  floor.addChild(pooled);

  // ---- Rain over everything, in view space.
  const rain = new Container();
  rain.label = 'tokyo-rain';
  const box = isoBounds(-2, -2, w + 2, h + 2, 0, 14);
  const rainG = new Graphics();
  rain.addChild(rainG);
  // Steam curling up out of the manholes in the cold wet night.
  const steam = new Graphics();
  rain.addChild(steam);
  const dropCount = Math.min(RAIN_MAX, Math.round(w * h * RAIN_PER_M2));
  const drops = Array.from({ length: dropCount }, () => ({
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

  const spawn = (
    x: number,
    y: number,
    maxR: number,
    life: number,
    alpha: number,
    colour: number,
    crown = false,
  ): void => {
    if (live.length >= MAX_RIPPLES) live.shift();
    live.push({ crown, x, y, age: 0, life, maxR, alpha, colour });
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
    // Rain landing in the pools: two rings spreading, and now and then a bigger drop that throws up a crown of splashes.
    puddleSpawnS -= dt;
    if (puddleSpawnS <= 0) {
      puddleSpawnS = 0.045 + rand() * 0.09;
      const pool = pickPool();
      const at = poolPoint(pool, rand);
      const big = rand() < 0.18;
      spawn(
        at.x,
        at.y,
        big ? 0.34 + rand() * 0.2 : 0.16 + rand() * 0.2,
        big ? 1 + rand() * 0.5 : 0.65 + rand() * 0.45,
        0.55,
        pool.tint,
        big,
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
      const radius = r.maxR * (0.12 + 0.88 * Math.sqrt(t));
      ripples.circle(r.x, r.y, radius).stroke({ width: 0.022, color: r.colour, alpha: r.alpha * (1 - t) });
      if (t > 0.18)
        ripples
          .circle(r.x, r.y, radius * 0.62)
          .stroke({ width: 0.016, color: 0xe8defc, alpha: r.alpha * 0.55 * (1 - t) });
      if (r.crown && t < 0.3) {
        // The crown: short bright ticks flung outwards from the drop in its first moments.
        const k = t / 0.3;
        for (let j = 0; j < 7; j++) {
          const a0 = (j / 7) * Math.PI * 2 + r.x * 3;
          const near = 0.05 + k * r.maxR * 0.5;
          ripples
            .moveTo(r.x + Math.cos(a0) * near, r.y + Math.sin(a0) * near * 0.9)
            .lineTo(r.x + Math.cos(a0) * (near + 0.07), r.y + Math.sin(a0) * (near + 0.07) * 0.9)
            .stroke({ width: 0.02, color: 0xffffff, alpha: 0.7 * (1 - k) });
        }
      }
    }
    // Steam out of the manholes: grey puffs rising and widening.
    steam.clear();
    for (const [mx, my] of manholes) {
      for (let i = 0; i < 5; i++) {
        const phase = (clockS * 0.22 + i / 5 + mx * 0.13) % 1;
        const p = iso(mx + Math.sin(i * 2.7 + clockS * 0.3) * 0.18, my, 0.1 + phase * 1.9);
        steam.circle(p.x, p.y, 0.1 + phase * 0.42).fill({ color: 0xb9aee0, alpha: (1 - phase) * 0.1 });
      }
    }
    for (const sh of shimmer) sh.reflection.alpha = 0.82 + 0.18 * Math.sin(clockS * 1.9 + sh.phase);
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
