import type { Graphics } from 'pixi.js';
import type { Pillar, SurfRide, Tide, WaterWorld, WetPatch } from '../abilities/water-world';
import { WARD_RADIUS_M } from '../abilities/water-world';
import { VOLUME, type VolumeLayer } from './volume-layer';
import type { SheetPoint } from './water-sheet';

type Point = { x: number; y: number };
type Project = (x: number, y: number, z?: number) => Point;
/** Where the shaded water goes: sheets among the fighters, spray over them, puddles on the floor. */
export interface WaterArt {
  readonly sheet: (
    cols: readonly (readonly SheetPoint[])[],
    at: { x: number; y: number },
    bias: number,
    rush: number,
    clear: number,
  ) => void;
  readonly air: VolumeLayer;
  readonly pool: VolumeLayer;
  readonly floor: { add(x: number, y: number, r: number, full?: number): void };
}

/**
 * Aquaris's water, drawn from the water world's state every frame (owner, 16/12/2026): the surf's stream under his feet with a wake that lengthens as it
 * speeds up (and a long streak while he dashes), the rotating Water Vortex ring round a warded fighter, the pillars (ripples on the floor, then a
 * depth-sorted column with a splashing base) and Ocean's Wrath (a body of water with a curling crest at its front and foam behind it). Presentation only.
 */
const DEEP = 0x0b3a78;
const BODY = 0x1f7fe0;
const LIGHT = 0x5fd0ff;
const FOAM = 0xe6fbff;
const TONES = { deep: DEEP, hot: BODY, core: FOAM };
const TRAIL_POINTS = 14;

const ease = (k: number): number => 1 - (1 - Math.min(1, Math.max(0, k))) ** 3;
const clamp01 = (k: number): number => Math.min(1, Math.max(0, k));

/** Where each rider has been lately (presentation only: it feeds the wake and is dropped once the ride is gone). */
const wakes = new Map<string, Point[]>();

function drawRide(P: Project, art: WaterArt, r: SurfRide, at: Point | null, t: number): void {
  if (!at) return;
  const trail = wakes.get(r.casterId) ?? [];
  const last = trail[trail.length - 1];
  if (!last || Math.hypot(last.x - at.x, last.y - at.y) > 0.12) trail.push({ x: at.x, y: at.y });
  while (trail.length > TRAIL_POINTS) trail.shift();
  wakes.set(r.casterId, trail);
  const dash = r.phase !== 'arc';
  // The stream behind him: water running over the floor, thinning toward its tail, wider during the dash.
  if (trail.length > 2) {
    const lanes: SheetPoint[][] = [];
    for (let l = 0; l <= 4; l++) {
      const side = l / 2 - 1;
      lanes.push(
        trail.map((q, i) => {
          const k = i / (trail.length - 1);
          const [a, b] = [trail[Math.max(0, i - 1)]!, trail[Math.min(trail.length - 1, i + 1)]!];
          const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
          const off = side * (dash ? 0.62 : 0.45) * (0.25 + 0.75 * k) * (1 + 0.12 * Math.sin(t * 9 + i));
          return {
            x: q.x - ((b.y - a.y) / len) * off,
            y: q.y + ((b.x - a.x) / len) * off,
            z: 0.03 + 0.08 * (1 - side * side),
            foam: 0.2 + 0.6 * side ** 4,
            whole: Math.min(1, 0.15 + 1.6 * k) * (1.05 - 0.55 * side ** 4),
          };
        }),
      );
    }
    art.sheet(lanes, trail[0]!, -0.5, -4, 0.85);
  }
  const prev = trail.length > 1 ? trail[trail.length - 2]! : at;
  const hl = Math.hypot(at.x - prev.x, at.y - prev.y);
  const [ux, uy] = hl > 1e-4 ? [(at.x - prev.x) / hl, (at.y - prev.y) / hl] : [1, 0];
  const fast = clamp01(r.speedMps / 12);
  // The wave he rides: a low swell that rears up round the front of his feet and curls over, higher the faster he goes.
  const cols: SheetPoint[][] = [];
  for (let s = 0; s <= 18; s++) {
    const a = (s / 18 - 0.5) * 2.3;
    const lead = Math.max(0, Math.cos(a));
    const [ca, sa] = [Math.cos(a), Math.sin(a)];
    const [ox, oy] = [ux * ca - uy * sa, ux * sa + uy * ca];
    const tall = (0.04 + 0.3 * lead) * (0.8 + 0.5 * fast) * (1 + 0.14 * Math.sin(t * 9 + s * 1.3));
    const col: SheetPoint[] = [];
    for (let j = 0; j <= 7; j++) {
      const v = j / 7;
      const out = 0.42 + 0.36 * Math.sin(v * 1.9) + 0.08 * v;
      col.push({
        x: at.x + ox * out - ux * 0.15,
        y: at.y + oy * out - uy * 0.15,
        z: 0.02 + tall * Math.sin(Math.min(1, v * 1.25) * Math.PI * 0.62),
        foam: 0.15 + 0.7 * v ** 4,
        whole: Math.min(1, (0.6 + lead) * Math.min(1, (1 - v) * 4 + 0.35)),
      });
    }
    cols.push(col);
  }
  art.sheet(cols, at, 0.03, 3, 0.8);
  for (let k = 0; k < 7; k++) {
    const u = (t * 2.2 + k / 7) % 1;
    const side = (((k * 0.618) % 1) * 2 - 1) * 0.8;
    const q = P(
      at.x + ux * (0.7 - 1.7 * u) - uy * side,
      at.y + uy * (0.7 - 1.7 * u) + ux * side,
      0.2 + 1.6 * u * (1 - u),
    );
    const s = 0.05 + 0.05 * ((k * 0.37) % 1);
    art.air.add(VOLUME.liquid, q.x, q.y, s, s * 1.7, TONES, 1 - u, k * 0.23, 0, side);
  }
}

/**
 * The Water Vortex (owner, 16/12/2026): a wide, full wall of spinning water standing `WARD_RADIUS_M` from the fighter, not a few thin lines. A pool on the
 * floor inside it, a faint translucent cylinder of water, six broad ribbons of water spiralling round it at different heights (each a filled band with a
 * bright top edge), and droplets thrown off its rim.
 */
function drawWard(P: Project, art: WaterArt, at: Point, t: number): void {
  const R = WARD_RADIUS_M;
  art.floor.add(at.x, at.y, R * 1.5);
  // The wall is laid in two halves so he stands inside it: the far half sorted behind him, the near half in front (owner, 16/12/2026).
  const from = P(at.x, at.y, 0);
  let spread = 0;
  let nearest = 0;
  for (let k = 0; k < 32; k++) {
    const ang = (k / 32) * Math.PI * 2;
    const low = P(at.x + Math.cos(ang) * R, at.y + Math.sin(ang) * R, 0).y - from.y;
    if (low > spread) [spread, nearest] = [low, ang];
  }
  // Three ribbons of water wind up round him one above another, broad in the middle and torn at both ends, with clear air between them.
  const rows = 14;
  for (const near of [false, true]) {
    const cols: SheetPoint[][] = [];
    for (let s = 0; s <= 40; s++) {
      const ang = nearest + (near ? 0 : Math.PI) + (s / 40 - 0.5) * Math.PI;
      const col: SheetPoint[] = [];
      for (let j = 0; j <= rows; j++) {
        const v = j / rows;
        const wind = v * 3 - (ang - t * 5) / (Math.PI * 2) + 0.08 * Math.sin(ang * 3 + t * 3);
        const lap = wind - Math.floor(wind);
        const body = Math.sin(lap * Math.PI);
        const rad = R * (0.92 + 0.16 * v + 0.09 * body);
        col.push({
          x: at.x + Math.cos(ang) * rad,
          y: at.y + Math.sin(ang) * rad,
          z: 0.04 + 1.85 * v + 0.07 * Math.sin(ang * 2 - t * 5),
          foam: 0.12 + 0.75 * lap ** 5,
          whole: clamp01(body * 1.5 - 0.25) * Math.min(1, 0.4 + (1 - v) * 3) * Math.min(1, 0.4 + v * 5),
        });
      }
      cols.push(col);
    }
    art.sheet(cols, at, near ? spread * 0.9 : -spread * 0.9, near ? 1.2 : -1.2, near ? 0.78 : 0.85);
  }
  for (let k = 0; k < 16; k++) {
    const ang = t * 2.6 + k * 0.45;
    const rise = (t * 1.4 + k * 0.37) % 1;
    const d = P(
      at.x + Math.cos(ang) * (R + rise * 0.45),
      at.y + Math.sin(ang) * (R + rise * 0.45),
      1.5 + ((k * 0.13) % 0.4) + rise * 0.6 - rise * rise * 0.8,
    );
    art.air.add(VOLUME.liquid, d.x, d.y, 0.05, 0.09, TONES, 1 - rise, k * 0.21, 0, Math.cos(ang) * 0.9);
  }
}

/** A burst of splash where a shot broke on the vortex or a fighter slipped: droplets thrown up and out, and a ring on the floor. Presentation only. */
interface Splash {
  readonly x: number;
  readonly y: number;
  readonly dirX: number;
  readonly dirY: number;
  readonly size: number;
  born: number | null;
}
const splashes: Splash[] = [];
const SPLASH_LIFE_S = 0.55;

export function spawnWaterSplash(x: number, y: number, dirX: number, dirY: number, size: number): void {
  splashes.push({ x, y, dirX, dirY, size, born: null });
  if (splashes.length > 12) splashes.shift();
}

function drawSplash(P: Project, art: WaterArt, sp: Splash, t: number): boolean {
  sp.born ??= t;
  const age = t - sp.born;
  if (age >= SPLASH_LIFE_S) return true;
  const k = age / SPLASH_LIFE_S;
  const size = sp.size * (0.45 + 0.75 * ease(k));
  const mid = P(sp.x + sp.dirX * size * 0.4, sp.y + sp.dirY * size * 0.4, 0.95);
  art.air.add(VOLUME.splash, mid.x, mid.y, size, size, TONES, Math.min(1, 3 - 3 * k), sp.x * 0.37, k);
  art.pool.add(VOLUME.splash, sp.x, sp.y, size * 1.1, size * 1.1, TONES, 0.7 * (1 - k), sp.y * 0.31, 0.2 + 0.4 * k);
  return false;
}

/** The wet floor the cannon leaves: it spreads as it lands and draws in as it dries over its last two seconds. */
function drawWet(art: WaterArt, w: WetPatch): void {
  const full = clamp01(0.35 + w.ageS * 3) * clamp01((w.spec.durationS - w.ageS) / 2);
  // Neighbouring patches differ a little, so the edge of the pool they make is not a row of scallops.
  const vary = 1.35 + 0.3 * Math.sin(w.x * 5.1 + w.y * 3.7);
  art.floor.add(w.x, w.y, w.spec.radiusM * vary, full);
}

const PILLAR_RISE_S = 0.3;
/** How high the eruption shoots: about two and a half times the old straight column, so it towers over the fighters. */
const PILLAR_H_M = 6.5;
const STREAMS = 8;
const DROPS = 18;

const smooth = (k: number): number => {
  const c = clamp01(k);
  return c * c * (3 - 2 * c);
};

/**
 * One eruption of Rising Currents (owner, 16/12/2026): a burst of water breaking out of the ground, not a cylinder. It has a wide splashing base, narrows
 * to a neck and billows out into a ragged crown, with arcs of water thrown out and falling back, droplets, foam and turbulence. The streams are
 * split into a layer behind the column and one in front of it by which side of the base they fall on, so a fighter walking round it passes in front of
 * the far streams and behind the near ones. Presentation only: the hit circle, lift and damage live in the water world.
 */
function drawPillar(f: Graphics, P: Project, art: WaterArt, p: Pillar, t: number): void {
  const d = p.spec;
  if (p.delayS > 0) return;
  const r = d.radiusM;
  if (!p.erupted) {
    // The ground ripples: rings pulling in toward where it will come up.
    const k = clamp01(p.ageS / d.warnS);
    for (let i = 0; i < 3; i++) {
      const u = (k * 1.5 + i / 3) % 1;
      f.circle(p.x, p.y, r * (1.8 - u * 1.1)).stroke({
        width: 0.04,
        color: LIGHT,
        alpha: 0.7 * u,
      });
    }
    f.circle(p.x, p.y, r).fill({ color: BODY, alpha: 0.25 * k });
    return;
  }
  const since = p.ageS - d.warnS;
  const left = d.lifeS - since;
  const rise = ease(since / PILLAR_RISE_S);
  const fall = left < 0.45 ? clamp01(left / 0.45) : 1;
  const h = Math.max(0.05, PILLAR_H_M * rise * fall * (1 + 0.05 * Math.sin(t * 7 + p.x)));
  const seed = p.x * 1.7 + p.y * 2.3;
  art.floor.add(p.x, p.y, r * 2.2, ease(since * 2) * fall);

  // The column: wide at the foot, pinched at the neck, billowing out into a ragged crown that topples outward, leaning and wobbling as it churns.
  const rows = 16;
  const cols: SheetPoint[][] = [];
  for (let s = 0; s <= 24; s++) {
    const ang = (s / 24) * Math.PI * 2;
    const col: SheetPoint[] = [];
    for (let j = 0; j <= rows; j++) {
      const u = j / rows;
      const flare = clamp01((u - 0.35) / 0.65) ** 1.7;
      const lobe = Math.sin(ang * 3 + seed + t * 2 + u * 5);
      const wide = r * (1.7 - 1.25 * smooth(u / 0.35) + 1.4 * flare) * (1 + (0.1 + 0.22 * u) * lobe);
      const lean = (Math.sin(t * 3 + seed + u * 3) * 0.5 + Math.sin(t * 5.3 + u * 4) * 0.12) * u * r;
      const curl = Math.max(0, u - 0.86) * 5; // the crown falls back over its own edge
      col.push({
        x: p.x + lean + Math.cos(ang) * wide * (1 + 0.35 * curl),
        y: p.y + lean * 0.4 + Math.sin(ang) * wide * (1 + 0.35 * curl),
        z: h * (u - 0.09 * curl * curl) * (1 + 0.05 * lobe * u),
        foam: 0.15 + 0.6 * flare ** 2 + 0.55 * (1 - u) ** 8,
        whole: Math.min(1, (1 - u) * 5 + 0.3) * (0.4 + 0.6 * fall),
      });
    }
    cols.push(col);
  }
  art.sheet(cols, p, 0, 5.5, 0.9);

  // Water bursting out round the foot of it, and gouts thrown out that fall back.
  for (let i = 0; i < 4; i++) {
    const beat = (t * 1.5 + i * 0.29) % 1;
    const a = i * 2.4 + seed;
    const q = P(p.x + Math.cos(a) * r * 1.1, p.y + Math.sin(a) * r * 1.1, 0.25 + 0.3 * beat);
    const s = r * (0.7 + 0.7 * beat);
    art.air.add(VOLUME.splash, q.x, q.y, s, s * 0.8, TONES, (1 - beat * beat) * fall, i * 0.27, 0.15 + 0.8 * beat);
  }
  for (let i = 0; i < STREAMS; i++) {
    const ang = (i / STREAMS) * Math.PI * 2 + seed + Math.sin(i * 3.1) * 0.35;
    const out = r * (1.6 + 1.1 * ((i * 0.618) % 1));
    const peak = h * (0.55 + 0.4 * ((i * 0.37) % 1));
    const head = ((t * 0.85 + i * 0.37 + seed * 0.13) % 1) * rise;
    const at = (s: number): Point =>
      P(
        p.x + Math.cos(ang) * (r * 0.3 + out * s),
        p.y + Math.sin(ang) * (r * 0.3 + out * s),
        Math.max(0.05, peak * (1 - (2 * s - 1) ** 2) * fall),
      );
    const [a, b] = [at(Math.max(0, head - 0.05)), at(head)];
    const turn = Math.atan2(b.y - a.y, b.x - a.x);
    const size = 0.11 + 0.08 * ((i * 0.41) % 1);
    art.air.add(VOLUME.liquid, b.x, b.y, size, size * 1.9, TONES, 0.95 * fall, i * 0.31, 0, turn + Math.PI / 2);
  }
  for (let i = 0; i < DROPS; i++) {
    const u = (t * 1.1 + i * 0.173 + seed * 0.07) % 1;
    const ang = i * 2.399 + seed;
    const dist = r * (0.6 + 2.2 * ((i * 0.41) % 1)) * u;
    const z = h * (0.2 + 0.7 * ((i * 0.29) % 1)) * 4 * u * (1 - u) * rise * fall;
    const q = P(p.x + Math.cos(ang) * dist, p.y + Math.sin(ang) * dist * 0.9, z);
    art.air.add(VOLUME.liquid, q.x, q.y, 0.05, 0.1, TONES, (1 - u * 0.5) * fall, i * 0.19);
  }
}

function drawTide(P: Project, art: WaterArt, w: Tide, t: number): void {
  const d = w.spec;
  const { dir } = w;
  const nx = -dir.y;
  const ny = dir.x;
  const front = w.frontM;
  const back = Math.max(0, front - d.depthM);
  const at = (along: number, across: number): Point => ({
    x: w.x0 + dir.x * along + nx * across,
    y: w.y0 + dir.y * along + ny * across,
  });
  const half = d.widthM / 2;
  // The water it leaves on the floor.
  for (let i = 0; i < 6; i++) {
    const q = at(back + (front - back) * (0.2 + 0.5 * ((i * 0.618) % 1)), -half + ((i + 0.5) / 6) * d.widthM);
    art.floor.add(q.x, q.y, 1.7, 0.9);
  }
  // The wave itself (owner, 16/12/2026: a powerful ocean tide with a raised, curved back, a curling lip and flowing water). A real wave's cross-section runs
  // along its travel: a long swelling back that climbs in a curve to a crest, which throws a lip forward and curls it down over a hollow face. That
  // section is swept across the width, bowed forward in the middle and lower at both ends.
  const mid = at(front, 0);
  const H = 3.4 * (0.95 + 0.05 * Math.sin(t * 6));
  const depth = Math.max(2.5, front - back);
  const slices = 34;
  const crest = (u: number): number =>
    (0.4 + 0.6 * Math.max(0, Math.sin(((u + 1) / 2) * Math.PI)) ** 0.55) *
    (0.95 + 0.07 * Math.sin(t * 5 + u * 3) + 0.04 * Math.sin(t * 8.3 + u * 11));
  const cols: SheetPoint[][] = [];
  for (let i = 0; i <= slices; i++) {
    const u = (i / slices) * 2 - 1;
    const bow = 1.4 * (1 - u * u); // the middle runs ahead of the ends: a crescent
    const h = H * crest(u);
    const R = 0.95 * crest(u);
    const side = Math.min(1, (1 - Math.abs(u)) * 7); // it breaks up at both ends
    const col: SheetPoint[] = [];
    const put = (a: number, z: number, foam: number, whole: number): void => {
      const q = at(front - 1.4 + bow + a, u * half);
      col.push({ ...q, z, foam, whole: whole * side });
    };
    for (let k = 0; k <= 11; k++) {
      const q = k / 11;
      const swell = 0.1 * h * Math.sin(t * 5 + q * 9 + u * 4) * q * (1 - q) * 4;
      put(
        -depth + q * (depth - 0.3),
        h * q ** 1.8 + swell,
        0.12 + 0.6 * (1 - q) ** 4 + 0.5 * q ** 9,
        Math.min(1, q * 5),
      );
    }
    for (let k = 1; k <= 9; k++) {
      const th = (k / 9) * 2.95;
      put(-0.3 + R * 1.15 * Math.sin(th), h - R + R * Math.cos(th), 0.3 + 0.65 * (k / 9) ** 2, 1);
    }
    const tip = -0.3 + R * 1.15 * Math.sin(2.95);
    put(tip - 0.1, (h - 2 * R) * 0.6, 0.2, 1);
    put(tip + 0.1, (h - 2 * R) * 0.25, 0.4, 1);
    put(0.45, 0.02, 1, 0.75);
    cols.push(col);
  }
  art.sheet(cols, mid, 0, -2.6, 0.93);
  // The lip breaks into spray, and the toe tears up the floor in front of it.
  for (let i = 0; i < 15; i++) {
    const u = (((i + 0.5) / 15) * 2 - 1) * 0.92;
    const beat = (t * 1.9 + i * 0.37) % 1;
    const toe = at(front - 0.9 + 1.4 * (1 - u * u) + beat * 0.5, u * half);
    const q = P(toe.x, toe.y, 0.15 + 0.35 * beat);
    const s = 0.42 + 0.4 * beat;
    art.air.add(VOLUME.splash, q.x, q.y, s, s * 0.75, TONES, 1 - beat * beat, i * 0.23, 0.2 + 0.75 * beat);
  }
  for (let i = 0; i < 30; i++) {
    const u = ((i * 0.37 + t * 0.7) % 1) * 2 - 1;
    const rise = (t * 1.6 + i * 0.29) % 1;
    const q = at(front - 1.4 + 1.4 * (1 - u * u) + 0.9 + rise * 1.6, u * half);
    const pt = P(q.x, q.y, H * crest(u) * (0.9 - 0.6 * rise * rise) + 0.2 + Math.sin(i) * 0.25);
    const s = 0.05 + 0.06 * ((i * 0.53) % 1);
    art.air.add(VOLUME.liquid, pt.x, pt.y, s, s * 1.7, TONES, 1 - rise, i * 0.17, 0, -0.5);
  }
}

/** A short, pressurised jet of water leaving his hands (the heavy palm and the last tap strike). Presentation only; ages from the first frame it is drawn. */
interface Jet {
  readonly x: number;
  readonly y: number;
  readonly dirX: number;
  readonly dirY: number;
  readonly reachM: number;
  born: number | null;
}
const jets: Jet[] = [];
const JET_LIFE_S = 0.34;

export function spawnWaterJet(x: number, y: number, dirX: number, dirY: number, reachM: number): void {
  const l = Math.hypot(dirX, dirY) || 1;
  jets.push({ x, y, dirX: dirX / l, dirY: dirY / l, reachM, born: null });
  if (jets.length > 6) jets.shift();
}

/** One jet: a tight stream that shoots out to full reach in the first third, thins as it goes, ends in a burst of spray, and fades. */
function drawJet(P: Project, art: WaterArt, j: Jet, t: number): boolean {
  j.born ??= t;
  const age = t - j.born;
  if (age >= JET_LIFE_S) return true;
  const k = age / JET_LIFE_S;
  const head = j.reachM * ease(k * 3);
  const fade = 1 - clamp01((k - 0.45) / 0.55);
  const a = P(j.x, j.y, 1.05);
  const b = P(j.x + j.dirX * head, j.y + j.dirY * head, 0.98);
  art.air.tube(a.x, a.y, b.x, b.y, 0.12 + 0.16 * fade, TONES, fade, 0.3, VOLUME.spout);
  const s = 0.3 + 0.45 * k;
  art.air.add(VOLUME.splash, b.x, b.y, s, s, TONES, fade, j.x * 0.31, k);
  return false;
}

/** Draws Aquaris's water: warnings on the floor into `f`, the water itself through `art`. */
export function drawWater(
  f: Graphics,
  P: Project,
  world: WaterWorld,
  t: number,
  art: WaterArt,
  at: (id: string) => Point | null,
  wards: readonly Point[],
): void {
  const live = new Set<string>();
  for (const r of world.rides) {
    live.add(r.casterId);
    drawRide(P, art, r, at(r.casterId), t);
  }
  for (const id of [...wakes.keys()]) if (!live.has(id)) wakes.delete(id);
  for (const w of wards) drawWard(P, art, w, t);
  for (const w of world.wets) drawWet(art, w);
  for (const p of world.pillars) drawPillar(f, P, art, p, t);
  for (const w of world.tides) drawTide(P, art, w, t);
  for (let i = jets.length - 1; i >= 0; i--) if (drawJet(P, art, jets[i]!, t)) jets.splice(i, 1);
  for (let i = splashes.length - 1; i >= 0; i--) if (drawSplash(P, art, splashes[i]!, t)) splashes.splice(i, 1);
}
