import type { ArenaLayout } from '../../data/arenas/arena-layout';
import type { PropPlacement } from '../../data/objects/props';
import { overlapS, type PadMotion, type PadSlide, type PadVanish } from './pad-motion';

/**
 * Parkour courses as pure data (owner, 09/12/2026: parkour on the real fight engine). A course is a chain of platforms over a pit: the platforms are `platform` props (the
 * fight arena's own climbable furniture), so the fighter walks, jumps, double-jumps and lands on them with the shared movement and physics. Touching the floor between
 * them is a fall. Metres; x to the right, y down the screen; a pad is a centred box.
 *
 * Obstacles (owner, 09/12/2026): small and narrow pads, long gaps, pads at different heights, ferries that slide, pads that vanish on a timer and walls that can be
 * kicked off for one extra jump. `gate` pads (every moving, vanishing, wall, small or narrow pad) have to be stood on: a movement ability that carries a fighter past
 * one is a shortcut, and the run sends the fighter back (see `run.ts`), so no kit is switched off and none can skip a section.
 *
 * Every course must be finishable by every fighter, the heavy ones included (their single hop only rises about 0.4 m and carries about 1.8 m standing, 2.4 m at a sprint):
 * `checkCourse` (and its unit test) holds each step of the intended route to those limits.
 */
export interface Pad extends PadMotion {
  readonly w: number;
  readonly d: number;
  /** Height of the top above the pit floor, metres. */
  readonly h: number;
  readonly tint?: number;
  /** Must be stood on: skipping it with a movement ability is a shortcut. */
  readonly gate: boolean;
  /** A wall: touching its side in the air gives one extra jump (a wall kick) until the next landing. */
  readonly wall?: boolean;
}

export type PadRole = 'start' | 'checkpoint' | 'finish' | 'plain';

export interface CourseDef {
  readonly id: string;
  readonly name: string;
  readonly blurb: string;
  /** 1 easy .. 3 hard. */
  readonly level: 1 | 2 | 3;
  readonly widthM: number;
  readonly heightM: number;
  /** The route, in order: `pads[0]` is the start, the last is the finish. */
  readonly pads: readonly Pad[];
  /** Indices into `pads` that save your place. */
  readonly checkpoints: readonly number[];
  /** Walls of crates across the route that have to be broken (attacks, abilities): placed as props. */
  readonly barricades: readonly PropPlacement[];
  /** Par times, seconds: gold, silver, bronze. */
  readonly medalsS: readonly [number, number, number];
  readonly look: ArenaLayout['look'];
  /** Platform colours. */
  readonly colours: {
    readonly start: number;
    readonly checkpoint: number;
    readonly finish: number;
    readonly pad: number;
  };
}

/** How far a hop can reach, for the heaviest fighters (metres). */
export const LIMITS = {
  /** The most a landing may be higher than the pad it left. */
  riseM: 0.38,
  /** The most a landing on a wall may be higher: one hop plus one wall kick. */
  kickRiseM: 0.5,
  /** The widest gap between two pads' edges. */
  gapM: 2.0,
  /** A wall must be this close to the pad before it for the kick to reach it. */
  kickGapM: 1.0,
  /** A hop between pads closer than this is just a walk (the engine steps over small gaps and heights). */
  walkGapM: 0.25,
  /** A pad this small (either way) is a precision pad: it is a gate. */
  smallM: 1.1,
  /** A pad no bigger than this either way is a precision pad, entered with a short hop (no sprint), so the gap to it is capped. */
  preciseM: 1.3,
  preciseGapM: 1.3,
  /** Two vanishing pads in a row must both be solid this long at once, so there is time to hop. */
  vanishOverlapS: 1.0,
  /** A pad stays solid at least this long (reading it, landing and moving on). */
  vanishOnMinS: 2.0,
} as const;

/**
 * The widest gap a heavy fighter can leap to a pad `riseM` higher (measured on the real engine): the hop only reaches a pad's height near its top, so the higher the pad the
 * shorter the leap. A pad at the same height or lower allows the full `LIMITS.gapM`.
 */
export function maxGapForRise(riseM: number): number {
  return riseM <= 0 ? LIMITS.gapM : Math.max(0.4, LIMITS.gapM - 3.4 * riseM);
}

interface StepExtras {
  readonly slide?: PadSlide;
  readonly vanish?: PadVanish;
  readonly wall?: boolean;
  readonly tag?: 'checkpoint' | 'crates';
}

/** A pad built from a step: `gap` is the real distance between the two pads' edges, with the new one `dy` metres across from the previous one. */
interface Step extends StepExtras {
  readonly gap: number;
  readonly dy?: number;
  readonly w: number;
  readonly d: number;
  readonly h: number;
}

/** Where a pad is when you leave it for the next one: a ferry's far end. */
const leavePose = (p: Pad): { x: number; y: number } => ({ x: p.x + (p.slide?.dx ?? 0), y: p.y + (p.slide?.dy ?? 0) });

interface Route {
  readonly pads: Pad[];
  readonly checkpoints: number[];
  readonly crates: number[];
}

function chain(start: { x: number; y: number; w: number; d: number; h: number }, steps: readonly Step[]): Route {
  const pads: Pad[] = [{ ...start, gate: false }];
  const checkpoints: number[] = [];
  const crates: number[] = [];
  for (const s of steps) {
    const p = pads[pads.length - 1]!;
    const from = leavePose(p);
    // A step up shortens the leap, and so does a precision pad: you land on it slowly, not at a sprint.
    const precise = Math.max(s.w, s.d) <= LIMITS.preciseM;
    const gap = s.wall
      ? s.gap
      : Math.min(s.gap, maxGapForRise(s.h - p.h), precise ? LIMITS.preciseGapM : Number.POSITIVE_INFINITY);
    // A sideways offset never makes the hop longer than `gap`.
    const reach = gap + (p.d + s.d) / 2;
    const dy = Math.max(-reach, Math.min(reach, s.dy ?? 0));
    const sideGap = Math.max(0, Math.abs(dy) - (p.d + s.d) / 2);
    const alongGap = Math.sqrt(Math.max(0, gap * gap - sideGap * sideGap));
    const gate = !!s.slide || !!s.vanish || !!s.wall || Math.min(s.w, s.d) <= LIMITS.smallM;
    pads.push({
      x: from.x + p.w / 2 + alongGap + s.w / 2,
      y: from.y + dy,
      w: s.w,
      d: s.d,
      h: s.h,
      gate,
      ...(s.slide ? { slide: s.slide } : {}),
      ...(s.vanish ? { vanish: s.vanish } : {}),
      ...(s.wall ? { wall: true } : {}),
    });
    if (s.tag === 'checkpoint') checkpoints.push(pads.length - 1);
    if (s.tag === 'crates') crates.push(pads.length - 1);
  }
  return { pads, checkpoints, crates };
}

const step = (gap: number, w: number, d: number, h: number, dy = 0, extras: StepExtras = {}): Step => ({
  gap,
  dy,
  w,
  d,
  h,
  ...extras,
});
const checkpoint: StepExtras = { tag: 'checkpoint' };
const crates: StepExtras = { tag: 'crates' };
/** A ferry that slides `dx` metres and back every `periodS` seconds. */
const ferry = (dx: number, periodS: number, dy = 0, phaseS = 0): StepExtras => ({ slide: { dx, dy, periodS, phaseS } });
/** A pad solid `onS` seconds, gone `offS`; `phaseS` staggers a row of them so each is solid just after the one before. */
const fragile = (onS: number, offS: number, phaseS = 0): StepExtras => ({ vanish: { onS, offS, phaseS } });
const kickWall: StepExtras = { wall: true };

/** The route of a course as the checks and the bot see it: each hop's gap, rise and whether it can be walked (from where a pad is left to where the next arrives). */
export function hops(c: CourseDef): { gapM: number; riseM: number }[] {
  const out: { gapM: number; riseM: number }[] = [];
  for (let i = 1; i < c.pads.length; i++) {
    const a = c.pads[i - 1]!;
    const b = c.pads[i]!;
    const from = leavePose(a);
    const dx = Math.max(0, Math.abs(from.x - b.x) - (a.w + b.w) / 2);
    const dy = Math.max(0, Math.abs(from.y - b.y) - (a.d + b.d) / 2);
    out.push({ gapM: Math.hypot(dx, dy), riseM: b.h - a.h });
  }
  return out;
}

/** Problems that make a course unfair or broken (empty = good). */
export function checkCourse(c: CourseDef): string[] {
  const bad: string[] = [];
  hops(c).forEach((h, i) => {
    const to = c.pads[i + 1]!;
    if (h.gapM > LIMITS.gapM + 1e-6)
      bad.push(`hop ${i + 1}: gap ${h.gapM.toFixed(2)} m is wider than ${LIMITS.gapM} m`);
    if (Math.max(to.w, to.d) <= LIMITS.preciseM && h.gapM > LIMITS.preciseGapM + 1e-6)
      bad.push(`hop ${i + 1}: a precision pad is entered by a short hop (${h.gapM.toFixed(2)} m is too far)`);
    if (!to.wall && h.gapM > maxGapForRise(h.riseM) + 1e-6)
      bad.push(`hop ${i + 1}: a gap of ${h.gapM.toFixed(2)} m is too wide to leap up ${h.riseM.toFixed(2)} m`);
    const maxRise = to.wall ? LIMITS.kickRiseM : LIMITS.riseM;
    if (h.riseM > maxRise + 1e-6) bad.push(`hop ${i + 1}: rise ${h.riseM.toFixed(2)} m is higher than ${maxRise} m`);
    if (to.wall && h.gapM > LIMITS.kickGapM + 1e-6)
      bad.push(`hop ${i + 1}: a wall kick needs the wall within ${LIMITS.kickGapM} m`);
    if (to.wall && h.riseM < LIMITS.riseM) bad.push(`hop ${i + 1}: a wall that low is just a step`);
  });
  c.pads.forEach((p, i) => {
    const far = leavePose(p);
    const x0 = Math.min(p.x, far.x) - p.w / 2;
    const x1 = Math.max(p.x, far.x) + p.w / 2;
    const y0 = Math.min(p.y, far.y) - p.d / 2;
    const y1 = Math.max(p.y, far.y) + p.d / 2;
    if (x0 < 0.5 || x1 > c.widthM - 0.5 || y0 < 0.5 || y1 > c.heightM - 0.5) bad.push(`pad ${i} is outside the arena`);
    if (p.vanish && p.vanish.onS < LIMITS.vanishOnMinS) bad.push(`pad ${i} vanishes too soon`);
    if (p.gate !== (!!p.slide || !!p.vanish || !!p.wall || Math.min(p.w, p.d) <= LIMITS.smallM))
      bad.push(`pad ${i}: gate flag does not match its kind`);
    if (c.checkpoints.includes(i) || i === 0 || i === c.pads.length - 1)
      if (p.slide || p.vanish) bad.push(`pad ${i}: start, checkpoints and finish stay still`);
    const next = c.pads[i + 1];
    if (p.vanish && next?.vanish && overlapS(p, next) < LIMITS.vanishOverlapS)
      bad.push(`pads ${i} and ${i + 1} are solid together for less than ${LIMITS.vanishOverlapS} s`);
    if (p.slide && next?.slide) bad.push(`pads ${i} and ${i + 1}: two ferries in a row`);
    if (p.slide && p.slide.periodS < 4) bad.push(`pad ${i}: a ferry that fast cannot be boarded`);
  });
  // No two pads' paths cross (a ferry sweeps the whole way it travels).
  const sweeps = c.pads.map((p) => {
    const far = leavePose(p);
    return {
      x0: Math.min(p.x, far.x) - p.w / 2,
      x1: Math.max(p.x, far.x) + p.w / 2,
      y0: Math.min(p.y, far.y) - p.d / 2,
      y1: Math.max(p.y, far.y) + p.d / 2,
    };
  });
  for (let i = 0; i < sweeps.length; i++)
    for (let j = i + 1; j < sweeps.length; j++) {
      const a = sweeps[i]!;
      const b = sweeps[j]!;
      if (a.x0 < b.x1 + 0.05 && b.x0 < a.x1 + 0.05 && a.y0 < b.y1 + 0.05 && b.y0 < a.y1 + 0.05)
        bad.push(`pads ${i} and ${j} overlap`);
    }
  if (!c.checkpoints.every((k) => k > 0 && k < c.pads.length - 1))
    bad.push('a checkpoint is not between the start and the finish');
  return bad;
}

/** Pads that do something are coloured so they read at a glance: ferries cyan, vanishing pads amber, kick walls rust. */
export const FERRY_TINT = 0x3fc4c4;
export const FRAGILE_TINT = 0xe0a030;
export const WALL_TINT = 0xa4583c;

export function roleOf(c: CourseDef, index: number): PadRole {
  if (index === 0) return 'start';
  if (index === c.pads.length - 1) return 'finish';
  return c.checkpoints.includes(index) ? 'checkpoint' : 'plain';
}

/** The fight arena for a course (one ordinary arena layout, so the whole engine runs on it). */
export function courseArena(c: CourseDef): ArenaLayout {
  const props: PropPlacement[] = c.pads.map((p, i) => {
    const role = roleOf(c, i);
    return {
      kind: 'platform',
      x: p.x,
      y: p.y,
      w: p.w,
      d: p.d,
      h: p.h,
      tint:
        p.tint ??
        (role === 'start'
          ? c.colours.start
          : role === 'checkpoint'
            ? c.colours.checkpoint
            : role === 'finish'
              ? c.colours.finish
              : p.slide
                ? FERRY_TINT
                : p.vanish
                  ? FRAGILE_TINT
                  : p.wall
                    ? WALL_TINT
                    : c.colours.pad),
    };
  });
  props.push(...c.barricades);
  const first = c.pads[0]!;
  return {
    id: c.id,
    name: c.name,
    widthM: c.widthM,
    heightM: c.heightM,
    wallThicknessM: 0.5,
    props,
    playerStart: { x: first.x, y: first.y },
    // The opponent slot is parked in this mode; this is only where its (unused) body would be.
    dummyStart: { x: first.x, y: first.y + 1 },
    look: c.look,
    music: 'japanese-boss',
    greybox: false,
  };
}

const LAVA_LOOK: ArenaLayout['look'] = {
  background: 0x120605,
  floor: 0x3b0f08,
  floorLines: 0x8a2a10,
  floorLineSpacingM: 1.5,
  wall: 0x2a1410,
  wallEdge: 0x7a3a22,
};
const SKY_LOOK: ArenaLayout['look'] = {
  background: 0x0a1020,
  floor: 0x16264a,
  floorLines: 0x2c4a86,
  floorLineSpacingM: 1.5,
  wall: 0x1b2540,
  wallEdge: 0x5a74b0,
};
const NIGHT_LOOK: ArenaLayout['look'] = {
  background: 0x090612,
  floor: 0x1c1030,
  floorLines: 0x5a2a8a,
  floorLineSpacingM: 1.5,
  wall: 0x1c1430,
  wallEdge: 0x6a48a0,
};

/** A wall of crates, `high` metres tall, across a bridge `d` metres wide, centred at (x, y): it has to be broken (or, for the tall ones, it blocks every jump). */
function crateWall(x: number, y: number, d: number, high: number, baseH: number): PropPlacement[] {
  const n = Math.max(1, Math.round(d / 0.9));
  return Array.from({ length: n }, (_, i) => ({
    kind: 'crate' as const,
    x,
    y: y - d / 2 + (i + 0.5) * (d / n),
    w: 0.9,
    d: d / n,
    h: high,
    elevationM: 0,
    sortY: baseH,
  }));
}

/** Course 1, easy: wide stones, gentle steps, a ferry, a crate wall and one wall kick. */
const MOLTEN_RUINS: CourseDef = (() => {
  const r = chain({ x: 3.5, y: 12, w: 4, d: 4, h: 0.4 }, [
    step(1.2, 2.4, 2.4, 0.4),
    step(1.4, 2.4, 2.4, 0.4, 1.2),
    step(1.4, 2.4, 2.4, 0.4, -2.2),
    step(1.6, 3.2, 3.2, 0.4, 1.4, checkpoint),
    step(0.2, 2.2, 2.6, 0.78),
    step(0.2, 2.2, 2.6, 1.16),
    step(0.2, 2.2, 2.6, 1.54),
    step(0.2, 7, 1.6, 1.54), // the ridge
    step(1.4, 2.2, 2.2, 1.16),
    step(1.6, 2.2, 2.2, 0.78, 1),
    step(1.6, 2.2, 2.2, 0.4, -1.2),
    step(1.4, 3.2, 3.2, 0.4, 0, checkpoint),
    step(1.2, 2.6, 2.6, 0.4, 0, ferry(5, 6)), // a stone ferry across the lava
    step(1.2, 3.2, 3.2, 0.4, 0, checkpoint),
    step(0.2, 9, 1.8, 0.4, 0, crates), // the bridge with the crate wall
    step(0.2, 3.2, 3.2, 0.4, 0, checkpoint),
    step(1.5, 2, 2, 0.78, 1.5),
    step(1.7, 2, 2, 1.16, -1.5),
    step(0.9, 2.2, 2.2, 1.66, 0, kickWall), // a wall: hop, kick off it, climb on
    step(0.2, 2, 2, 2.02),
    step(0.2, 4.4, 4.4, 2.3), // finish
  ]);
  return {
    id: 'parkour-molten-ruins',
    name: 'Molten Ruins',
    blurb: 'Stepping stones over lava, a ferry, a barricade to smash and a wall to kick off. A friendly first run.',
    level: 1,
    widthM: 110,
    heightM: 24,
    pads: r.pads,
    checkpoints: r.checkpoints,
    barricades: crateWall(r.pads[r.crates[0]!]!.x, r.pads[r.crates[0]!]!.y, 1.8, 1.7, 0.4),
    medalsS: [70, 100, 150],
    look: LAVA_LOOK,
    colours: { start: 0x4f9a5a, checkpoint: 0x3f8fc4, finish: 0xd9a92e, pad: 0x8a6f5a },
  };
})();

/** Course 2, medium: small and narrow pads, vanishing pads, a ferry, tall walkways and wall kicks. */
const SKYLINE_RUN: CourseDef = (() => {
  const r = chain({ x: 3.5, y: 12, w: 4, d: 4, h: 0.4 }, [
    step(1.5, 2, 2, 0.4, 0.8),
    step(1.7, 1.8, 1.8, 0.78, -1.6),
    step(1.7, 1.8, 1.8, 0.4, 1.4),
    step(1.8, 1.8, 1.8, 0.78, 1.2),
    step(1.8, 3, 3, 0.78, -2.6, checkpoint),
    step(0.2, 1.6, 6, 1.16), // a tall walkway across the arena (side to side is the pit)
    step(0.2, 1.6, 6, 1.54),
    step(1.9, 1.6, 1.6, 1.16, 1.6),
    step(1.9, 1.6, 1.6, 1.54, -2.2),
    step(1.9, 1.6, 1.6, 1.16, 2.2),
    step(1.9, 3, 3, 0.78, -1.2, checkpoint),
    step(1.6, 1.8, 1.8, 0.78, 0, fragile(3, 1.8, 0)), // three pads that blink out one after another: keep moving
    step(1.6, 1.8, 1.8, 0.78, 0, fragile(3, 1.8, -1.4)),
    step(1.6, 1.8, 1.8, 0.78, 0, fragile(3, 1.8, -2.8)),
    step(1.6, 3, 3, 0.78, 0, checkpoint),
    step(1.6, 1, 1, 0.4, 1.2), // precision pads, one metre square
    step(1.7, 1, 1, 0.78, -1.8),
    step(1.8, 1, 1, 0.4, 1.8),
    step(1.8, 1, 1, 0.78, -1.8),
    step(1.5, 5.5, 0.9, 0.78, 0), // a narrow beam
    step(1.5, 3, 3, 0.78, 0, checkpoint),
    step(1.2, 2.6, 2.6, 0.78, 0, ferry(5.5, 6.4)),
    step(1.2, 2.6, 2.6, 0.78),
    step(0.9, 2.2, 2.2, 1.28, 0, kickWall),
    step(0.2, 2, 2, 1.66),
    step(0.9, 2.2, 2.2, 2.16, 0, kickWall),
    step(0.2, 9, 1.6, 2.16, 0, crates), // the bridge with a crate wall
    step(0.2, 3, 3, 2.16, 0, checkpoint),
    step(1.9, 1.8, 1.8, 2.54, 1.4),
    step(1.9, 1.8, 1.8, 2.92, -2),
    step(1.9, 1.8, 1.8, 2.54, 2),
    step(0.2, 4.6, 4.6, 2.92),
  ]);
  return {
    id: 'parkour-skyline-run',
    name: 'Skyline Run',
    blurb: 'Narrow rooftops, blinking pads, precision hops and a ferry high above the dark. Sprint the long gaps.',
    level: 2,
    widthM: 145,
    heightM: 28,
    pads: r.pads,
    checkpoints: r.checkpoints,
    barricades: crateWall(r.pads[r.crates[0]!]!.x, r.pads[r.crates[0]!]!.y, 1.6, 1.7, 2.16),
    medalsS: [110, 150, 210],
    look: SKY_LOOK,
    colours: { start: 0x4f9a5a, checkpoint: 0x3f8fc4, finish: 0xd9a92e, pad: 0x5a6a8a },
  };
})();

/** Course 3, hard: tiny pads, thin beams, quick blinking pads, a vertical ferry, wall kicks and three crate walls. */
const NIGHTFALL_GAUNTLET: CourseDef = (() => {
  const r = chain({ x: 3.5, y: 14, w: 4, d: 4, h: 0.4 }, [
    step(1.8, 1.4, 1.4, 0.4, -1),
    step(1.9, 1.2, 1.2, 0.78, 1.8),
    step(1.9, 1.2, 1.2, 0.4, -2.6),
    step(1.9, 1.2, 1.2, 0.78, 1.9),
    step(1.9, 1.2, 1.2, 1.16, -1.9),
    step(1.9, 3, 3, 1.16, 1.4, checkpoint),
    step(0.2, 8, 1.4, 1.16, 0, crates), // narrow bridge, crate wall
    step(1.8, 1.4, 1.4, 0.78, 2),
    step(1.8, 1.4, 1.4, 0.78, 0, fragile(2.8, 1.8, 0)),
    step(1.8, 1.4, 1.4, 0.78, 0, fragile(2.8, 1.8, -1.4)),
    step(1.8, 1.4, 1.4, 0.78, 0, fragile(2.8, 1.8, -2.8)),
    step(1.8, 1.4, 1.4, 1.16, 0, fragile(2.8, 1.8, -4.2)),
    step(1.8, 3, 3, 1.16, 0, checkpoint),
    step(1.4, 2.4, 2.4, 1.16, 0, ferry(0, 6, 7)), // a ferry that rises and falls down the screen
    step(1.4, 3, 3, 1.16, 0),
    step(0.9, 2, 2, 1.66, 0, kickWall),
    step(0.2, 0.8, 8, 1.66), // a hair-thin beam running down the screen
    step(1.8, 1.2, 1.2, 1.28, 4),
    step(1.8, 1.2, 1.2, 0.9, -2.4),
    step(1.8, 3, 3, 0.9, 2.4, checkpoint),
    step(0.2, 9, 1.4, 0.9, 0, crates), // bridge with a crate wall
    step(0.2, 1.4, 1.4, 1.28),
    step(1.8, 1.2, 1.2, 1.66, 2),
    step(1.8, 1.2, 1.2, 1.28, -2),
    step(1.8, 1.2, 1.2, 1.66, 2),
    step(0.9, 2, 2, 2.16, 0, kickWall),
    step(1.8, 1.2, 1.2, 2.54, -2),
    step(1.8, 1.2, 1.2, 2.16, 2),
    step(1.8, 1.2, 1.2, 2.54, -2),
    step(1.8, 3, 3, 2.54, 0, checkpoint),
    step(0.2, 6, 1.4, 2.54, 0, crates),
    step(1.8, 1.2, 1.2, 2.92, 1.5),
    step(0.2, 4.6, 4.6, 2.92),
  ]);
  const wall = (i: number, d: number, high: number, base: number) =>
    crateWall(r.pads[r.crates[i]!]!.x, r.pads[r.crates[i]!]!.y, d, high, base);
  return {
    id: 'parkour-nightfall-gauntlet',
    name: 'Nightfall Gauntlet',
    blurb:
      'Tiny pads, hair-thin beams, quick blinking pads, a rising ferry and three crate walls. Only for the sure-footed.',
    level: 3,
    widthM: 140,
    heightM: 36,
    pads: r.pads,
    checkpoints: r.checkpoints,
    barricades: [...wall(0, 1.4, 1.7, 1.16), ...wall(1, 1.4, 1.7, 0.9), ...wall(2, 1.4, 1.7, 2.54)],
    medalsS: [150, 210, 290],
    look: NIGHT_LOOK,
    colours: { start: 0x4f9a5a, checkpoint: 0x3f8fc4, finish: 0xd9a92e, pad: 0x6a5a8a },
  };
})();

export const COURSES: readonly CourseDef[] = [MOLTEN_RUINS, SKYLINE_RUN, NIGHTFALL_GAUNTLET];

export function courseById(id: string): CourseDef | undefined {
  return COURSES.find((c) => c.id === id);
}
