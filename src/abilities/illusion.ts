/**
 * Illusion Surgery, Dr. Pulse's ultimate (owner brief 23/12/2026, TD-381): for its duration about ten false Dr. Pulses are loose in the arena, each on its
 * own: standing, walking, running, rushing at an enemy and straight through them, backing away, or getting out of the path of a beam or a shot. They never
 * hurt anyone. An enemy's blow that reaches one makes it vanish and stuns the striker; another takes its place. His own side sees them too.
 *
 * Finding the real one (owner, 23/12/2026, TD-378): an enemy's blow that lands on him makes him fade from that enemy's sight, and until the illusion ends
 * neither can touch the other.
 *
 * Decoys have no bodies. They keep to spots a body could stand on (or furniture low enough to jump), so they never walk through walls, and each picks a
 * new thing to do when it is done or cannot get on.
 */
export interface Point {
  readonly x: number;
  readonly y: number;
}

export type DecoyMode = 'stand' | 'walk' | 'run' | 'rush' | 'through' | 'retreat' | 'flee';

export interface Decoy {
  readonly id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** The way it faces (unit vector). */
  dx: number;
  dy: number;
  mode: DecoyMode;
  /** How much longer it keeps at this, seconds. */
  modeS: number;
  /** Where it is heading. */
  tx: number;
  ty: number;
  /** How long it has been getting nowhere. */
  stuckS: number;
  /** Which way round it goes when blocked: it sticks to one side until its next idea, so it does not dither against a desk. */
  side: 1 | -1;
  /** Seconds into fading away, or null while it stands. A fading figure can no longer be struck. */
  goneS: number | null;
  ageS: number;
}

export interface Illusion {
  readonly casterId: string;
  /** The caster's side: a figure belongs to it, so a team mode treats it as he is treated. */
  readonly team: string | number | undefined;
  leftS: number;
  readonly durationS: number;
  swapCdS: number;
  /** Goes up with every teleport, so an online screen can move the caster at once instead of easing him across. */
  swaps: number;
  readonly figures: Decoy[];
  nextId: number;
  /** Waits before a replacement for a figure that has gone, seconds each. */
  readonly pending: number[];
  /** Enemies who have struck the real one: he has faded from their sight. */
  readonly found: string[];
  /** Set within one step: who found him, and who struck a false image (settled at the next update). */
  readonly foundNow: string[];
  readonly wrong: string[];
  /** Time before another false image stuns the same striker again, seconds (one sweep through several counts once). */
  readonly penaltyS: Map<string, number>;
  /** The figure each computer-controlled enemy takes for the real one (its id, or -1 for the real one), and how long it keeps to that. */
  readonly believed: Map<string, { k: number; s: number }>;
  /** Where a false image was just struck, for the puff it leaves (seconds since). */
  readonly pops: { x: number; y: number; ageS: number }[];
}

const PREFIX = 'illusion:';

/** How long the puff of a struck image lasts, seconds. */
export const ILLUSION_POP_S = 0.45;
/** How long a figure takes to fade away, seconds. */
export const DECOY_FADE_S = 0.4;
/** How long before another takes its place, seconds; none is made this close to the end. */
const REPLACE_S = 0.8;
const NO_REPLACE_S = 1.2;
/** A rush that has reached its mark carries straight on this long, then fades. */
const THROUGH_S = 0.9;
/** How near a beam's or a shot's path a figure must be to get out of the way, metres, and how long it keeps running. */
const THREAT_NEAR_M = 1.6;
const FLEE_S = 0.9;
/** How far ahead a figure feels for walls and furniture, metres at least. */
const PROBE_M = 0.5;
/** The turns it tries round something in its way, radians, its favoured side first. */
const TURNS = [0, 0.55, 1.1, 1.65, 2.2, -0.55, -1.1, -1.65, -2.2] as const;
const STUCK_S = 0.4;

/** The target id of one false image (`caster` may itself hold any character but a tab). */
export const imageId = (casterId: string, id: number): string => `${PREFIX}${id}\t${casterId}`;

export function parseImageId(id: string): { casterId: string; k: number } | null {
  if (!id.startsWith(PREFIX)) return null;
  const tab = id.indexOf('\t');
  return { casterId: id.slice(tab + 1), k: Number(id.slice(PREFIX.length, tab)) };
}

/** A path something dangerous is taking: figures near it get out of the way. */
export interface Threat {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  readonly halfM: number;
}

/** What the figures move among. */
export interface DecoyWorld {
  readonly walkMps: number;
  readonly runMps: number;
  /** Could a figure be here: clear floor, or furniture low enough to jump? */
  free(at: Point): boolean;
  /** A spot somewhere in the arena (it need not be free). */
  anywhere(rng: () => number): Point;
  /** The enemies the figures are fooling. */
  readonly enemies: readonly Point[];
  readonly threats: readonly Threat[];
  readonly rng: () => number;
}

const between = (rng: () => number, a: number, b: number) => a + (b - a) * rng();

function nearest(points: readonly Point[], at: Point): { p: Point; d: number } | null {
  let best: { p: Point; d: number } | null = null;
  for (const p of points) {
    const d = Math.hypot(p.x - at.x, p.y - at.y);
    if (!best || d < best.d) best = { p, d };
  }
  return best;
}

/** A free spot as far from `apart` as the best of a few tries, and no nearer an enemy than `clearM` if any try manages that. */
export function spreadSpot(world: DecoyWorld, apart: readonly Point[], clearM: number): Point | null {
  let best: Point | null = null;
  let score = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < 40; i++) {
    const p = world.anywhere(world.rng);
    if (!world.free(p)) continue;
    const gap = Math.min(nearest(apart, p)?.d ?? 30, 30);
    const s = gap - ((nearest(world.enemies, p)?.d ?? 30) < clearM ? 100 : 0);
    if (s > score) {
      score = s;
      best = p;
    }
  }
  return best;
}

/** A free spot some way off in about the direction `angle`, or anywhere free. */
function spotAlong(world: DecoyWorld, from: Point, angle: number, reachM: number): Point {
  for (let r = reachM; r > 1; r -= 1) {
    const p = { x: from.x + Math.cos(angle) * r, y: from.y + Math.sin(angle) * r };
    if (world.free(p)) return p;
  }
  return spreadSpot(world, [from], 0) ?? from;
}

function begin(d: Decoy, mode: DecoyMode, seconds: number, to: Point = d): void {
  d.mode = mode;
  d.modeS = seconds;
  d.tx = to.x;
  d.ty = to.y;
  d.stuckS = 0;
}

/** What a figure does next. */
export function decide(d: Decoy, world: DecoyWorld): void {
  const { rng } = world;
  const foe = nearest(world.enemies, d);
  const roll = rng();
  d.side = rng() < 0.5 ? 1 : -1;
  if (roll < 0.17) {
    begin(d, 'stand', between(rng, 0.8, 2));
    return;
  }
  if (roll < 0.42) {
    begin(d, 'walk', between(rng, 1.5, 3), spotAlong(world, d, rng() * Math.PI * 2, 6));
    return;
  }
  if (roll < 0.58) {
    begin(d, 'run', between(rng, 1, 2.2), spotAlong(world, d, rng() * Math.PI * 2, 8));
    return;
  }
  if (!foe) {
    begin(d, 'walk', between(rng, 1.5, 3), spotAlong(world, d, rng() * Math.PI * 2, 6));
    return;
  }
  if (roll < 0.8) {
    begin(d, 'rush', between(rng, 2, 3), foe.p);
    return;
  }
  // Walking up to an enemy as if it meant business.
  if (roll < 0.9) {
    begin(d, 'walk', between(rng, 1.2, 2.5), foe.p);
    return;
  }
  const away = Math.atan2(d.y - foe.p.y, d.x - foe.p.x) + between(rng, -0.7, 0.7);
  begin(d, 'retreat', between(rng, 0.8, 1.6), spotAlong(world, d, away, 5));
}

export function newDecoy(id: number, at: Point, world: DecoyWorld): Decoy {
  const angle = world.rng() * Math.PI * 2;
  const d: Decoy = {
    id,
    x: at.x,
    y: at.y,
    vx: 0,
    vy: 0,
    dx: Math.cos(angle),
    dy: Math.sin(angle),
    mode: 'stand',
    modeS: 0,
    tx: at.x,
    ty: at.y,
    stuckS: 0,
    side: 1,
    goneS: null,
    ageS: 0,
  };
  decide(d, world);
  return d;
}

/** The way out of the first threat's path it is in, or null when clear of them all. */
function dodgeSpot(d: Decoy, world: DecoyWorld): Point | null {
  for (const t of world.threats) {
    const lx = t.x1 - t.x0;
    const ly = t.y1 - t.y0;
    const len = Math.hypot(lx, ly);
    if (len < 1e-6) continue;
    const along = Math.max(0, Math.min(1, ((d.x - t.x0) * lx + (d.y - t.y0) * ly) / (len * len)));
    const ox = d.x - (t.x0 + lx * along);
    const oy = d.y - (t.y0 + ly * along);
    if (Math.hypot(ox, oy) > t.halfM + THREAT_NEAR_M) continue;
    // Straight out to whichever side it is already on; the other side if that way is blocked.
    const s = ox * -ly + oy * lx < 0 ? -1 : 1;
    const nx = (-ly / len) * s;
    const ny = (lx / len) * s;
    for (const side of [1, -1]) {
      const to = { x: d.x + nx * side * 3, y: d.y + ny * side * 3 };
      if (world.free(to)) return to;
    }
    return { x: d.x + nx * 3, y: d.y + ny * 3 };
  }
  return null;
}

function speedOf(mode: DecoyMode, world: DecoyWorld): number {
  if (mode === 'stand') return 0;
  return mode === 'walk' ? world.walkMps : world.runMps;
}

/** Move one figure on by `dtS`. */
export function stepDecoy(d: Decoy, world: DecoyWorld, dtS: number): void {
  d.ageS += dtS;
  if (d.goneS !== null) d.goneS += dtS;
  d.modeS -= dtS;
  if (d.mode !== 'through' && d.goneS === null) {
    const out = dodgeSpot(d, world);
    if (out) begin(d, 'flee', FLEE_S, out);
  }
  const foe = nearest(world.enemies, d);
  // A rush homes in until it is nearly on its mark, then keeps its line, straight through.
  if (d.mode === 'rush' && foe) {
    d.tx = foe.p.x;
    d.ty = foe.p.y;
    if (foe.d < 0.7) begin(d, 'through', THROUGH_S, { x: d.x + d.dx * 8, y: d.y + d.dy * 8 });
  }
  if (d.modeS <= 0) {
    if (d.mode === 'through') d.goneS ??= 0;
    // Having got clear, it usually comes back for another go.
    else if (d.mode === 'flee' && foe && world.rng() < 0.65) begin(d, 'rush', 2.5, foe.p);
    else decide(d, world);
  }
  const speed = speedOf(d.mode, world);
  let wx = d.tx - d.x;
  let wy = d.ty - d.y;
  const gap = Math.hypot(wx, wy);
  let wantX = 0;
  let wantY = 0;
  if (speed > 0 && gap > 0.25) {
    wx /= gap;
    wy /= gap;
    const ahead = Math.max(PROBE_M, speed * 0.2);
    for (const turn of TURNS) {
      const c = Math.cos(turn * d.side);
      const s = Math.sin(turn * d.side);
      const ux = wx * c - wy * s;
      const uy = wx * s + wy * c;
      if (!world.free({ x: d.x + ux * ahead, y: d.y + uy * ahead })) continue;
      wantX = ux * speed;
      wantY = uy * speed;
      break;
    }
  } else if (speed > 0 && d.mode !== 'rush' && d.mode !== 'through') d.modeS = 0;
  const ease = Math.min(1, dtS * 10);
  d.vx += (wantX - d.vx) * ease;
  d.vy += (wantY - d.vy) * ease;
  let nx = d.x + d.vx * dtS;
  let ny = d.y + d.vy * dtS;
  if (!world.free({ x: nx, y: ny })) {
    // Slide along whatever it met, or stop.
    if (world.free({ x: nx, y: d.y })) ny = d.y;
    else if (world.free({ x: d.x, y: ny })) nx = d.x;
    else {
      nx = d.x;
      ny = d.y;
    }
  }
  const moved = Math.hypot(nx - d.x, ny - d.y);
  d.x = nx;
  d.y = ny;
  if (speed > 0 && moved < speed * dtS * 0.3) d.stuckS += dtS;
  else d.stuckS = Math.max(0, d.stuckS - dtS);
  if (d.stuckS > STUCK_S) {
    if (d.mode === 'through') d.goneS ??= 0;
    else decide(d, world);
  }
  const going = Math.hypot(d.vx, d.vy);
  if (going > 0.3) {
    d.dx = d.vx / going;
    d.dy = d.vy / going;
  }
}

/** A standing figure by its id (one already fading cannot be struck). */
export const figureOf = (ill: Illusion, id: number): Decoy | null =>
  ill.figures.find((d) => d.id === id && d.goneS === null) ?? null;

/** Move every figure, drop the faded ones and make their replacements. */
export function stepFigures(ill: Illusion, world: DecoyWorld, dtS: number): void {
  for (let i = ill.figures.length - 1; i >= 0; i--) {
    const d = ill.figures[i]!;
    stepDecoy(d, world, dtS);
    if (d.goneS !== null && d.goneS >= DECOY_FADE_S) {
      ill.figures.splice(i, 1);
      ill.pending.push(REPLACE_S);
    }
  }
  for (let i = ill.pending.length - 1; i >= 0; i--) {
    ill.pending[i]! -= dtS;
    if (ill.pending[i]! > 0 || ill.leftS < NO_REPLACE_S) continue;
    const at = spreadSpot(world, ill.figures, 4);
    if (at) ill.figures.push(newDecoy(ill.nextId++, at, world));
    ill.pending.splice(i, 1);
  }
}

/** A struck image is gone, and another will take its place. */
export function popImage(ill: Illusion, id: number): boolean {
  const d = figureOf(ill, id);
  if (!d) return false;
  ill.pops.push({ x: d.x, y: d.y, ageS: 0 });
  ill.figures.splice(ill.figures.indexOf(d), 1);
  ill.pending.push(REPLACE_S);
  return true;
}

/** `enemy` struck the real one: he fades from its sight. */
export function findReal(ill: Illusion, enemy: string): void {
  if (ill.found.includes(enemy)) return;
  ill.found.push(enemy);
  ill.foundNow.push(enemy);
  ill.believed.delete(enemy);
}

/** What a computer-controlled enemy takes for the real one: a figure picked at random, thought again now and then or when it goes. */
export function believe(ill: Illusion, enemy: string, rng: () => number, dtS: number): number {
  const had = ill.believed.get(enemy);
  if (had) {
    had.s -= dtS;
    if (had.s > 0 && (had.k < 0 ? !ill.found.includes(enemy) : figureOf(ill, had.k) !== null)) return had.k;
  }
  const standing = ill.figures.filter((d) => d.goneS === null).map((d) => d.id);
  if (!ill.found.includes(enemy)) standing.push(-1);
  const k = standing[Math.floor(rng() * standing.length)] ?? -1;
  ill.believed.set(enemy, { k, s: between(rng, 1.2, 2.6) });
  return k;
}

/**
 * The figure to trade places with: the standing one most in the direction `want` points from the caster, or one at random when no direction is held. Null
 * when none is left.
 */
export function swapChoice(ill: Illusion, caster: Point, want: Point | null, rng: () => number): Decoy | null {
  const standing = ill.figures.filter((d) => d.goneS === null);
  if (standing.length === 0) return null;
  if (!want || Math.hypot(want.x, want.y) < 0.2) return standing[Math.floor(rng() * standing.length)]!;
  const aim = (d: Decoy) =>
    ((d.x - caster.x) * want.x + (d.y - caster.y) * want.y) / (Math.hypot(d.x - caster.x, d.y - caster.y) || 1);
  return standing.reduce((best, d) => (aim(d) > aim(best) ? d : best));
}

/** The illusion as the online snapshot carries it: seats instead of names, each figure as [id, x, y, vx, vy, dx, dy, fading seconds or -1]. */
export interface IllusionSnap {
  readonly c: number;
  readonly left: number;
  readonly dur: number;
  readonly n: number;
  readonly found: readonly number[];
  readonly d: readonly (readonly number[])[];
}
