import type { Graphics } from 'pixi.js';
import type { BeastKind } from '../abilities/ability-def';
import {
  BEAST_BODIES,
  type BoneName,
  type Coat,
  type Eye,
  type Flesh,
  type Lump,
  type Piece,
  type Stroke,
  type Tone,
  type V3,
} from '../data/presentation/beast-bodies';
import type { BeastPose } from './beast-pose';
import { type Affine, Skeleton } from './beast-skeleton';
import { vivid } from './painted-light';
import { ISO_C, ISO_T } from './projection';

/**
 * Draws Mimic's animals the way Kahrok's Ancient Bison is drawn (`vfx/bison-vfx.ts`): solid ellipsoids along every chain of flesh, so they have the same volume
 * from every side, under one dark outline, with the belly in shade, light along the back and a coat of angular locks laid over the hide.
 */
export interface BeastDrawing {
  readonly kind: BeastKind;
  readonly pose: BeastPose;
  /** Which way it faces on the map, radians, and which side leads (its striking paw): 1 or -1. */
  readonly heading: number;
  readonly lead: 1 | -1;
  readonly alpha: number;
  /** Drawn narrower and taller while it is still part man (1, 1 full grown). */
  readonly wide: number;
  readonly tall: number;
}

/** A rounded slice of a chain, carried by one bone or between two. */
interface Slice {
  readonly a: BoneName;
  readonly b: BoneName;
  /** How far from `a` to `b`. */
  readonly k: number;
  readonly at: V3;
  readonly long: number;
  readonly high: number;
  readonly wide: number;
  /** How much outline it wears: a limb's root melts into the body. */
  readonly rim: number;
}
interface Lock {
  readonly bone: BoneName;
  readonly root: V3;
  readonly under: V3;
  readonly tip: V3;
  readonly out: V3;
  readonly tone: Tone;
}
interface BuiltFlesh {
  readonly slices: readonly Slice[];
  readonly locks: readonly Lock[];
  readonly flesh: Flesh;
  readonly marks: readonly (Lump | Stroke)[];
}
interface BuiltPiece {
  readonly fleshes: readonly BuiltFlesh[];
  readonly behind: readonly (Lump | Stroke)[];
  readonly lumps: readonly (Lump | Stroke)[];
  readonly eyes: readonly Eye[];
  readonly over: number;
  /** The points it is put in order by. */
  readonly anchors: readonly { readonly bone: BoneName; readonly at: V3 }[];
}

const OUTLINE_M = 0.024;
const FACES = 14;
/** The jaws have parted this far: teeth show, radians. */
const ROARING = 0.12;
const ROUND: readonly number[] = Array.from({ length: FACES }, (_, i) => [
  Math.cos((i / FACES) * Math.PI * 2),
  Math.sin((i / FACES) * Math.PI * 2),
]).flat();
/** The way to the viewer, in (map x, height, map y): down the slope of the floor and up. */
const VIEW_FLOOR = 0.62;
const VIEW_UP = 0.48;

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const between = (a: V3, b: V3, k: number): V3 => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];

/** A smooth curve through the given values at `u` between the second and the third. */
const curve = (p0: number, p1: number, p2: number, p3: number, u: number): number =>
  0.5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (3 * p1 - p0 - 3 * p2 + p3) * u * u * u);

function slicesOf(f: Flesh): Slice[] {
  const s = f.sections;
  const out: Slice[] = [];
  const last = s.length - 1;
  const melt = f.melt ?? 0;
  for (let i = 0; i < last; i++) {
    const [p0, p1, p2, p3] = [s[Math.max(0, i - 1)]!, s[i]!, s[i + 1]!, s[Math.min(last, i + 2)]!];
    const gap = Math.hypot(p2[1] - p1[1], p2[2] - p1[2], p2[3] - p1[3]);
    const n = Math.max(2, Math.min(8, Math.ceil(gap / Math.max(0.03, Math.min(p1[4], p2[4]) * 0.55))));
    for (let j = 0; j < n + (i === last - 1 ? 1 : 0); j++) {
      const u = j / n;
      const c = (axis: 1 | 2 | 3 | 4 | 5) => curve(p0[axis], p1[axis], p2[axis], p3[axis], u);
      const along = (i + u) / last;
      const [high, wide] = [Math.max(0.01, c(4)), Math.max(0.01, c(5))];
      out.push({
        a: p1[0],
        b: p2[0],
        k: u,
        at: [c(1), c(2), c(3)],
        long: Math.max(gap / n, Math.min(high, wide) * 0.8),
        high,
        wide,
        rim: melt > 0 ? Math.min(1, Math.max(0, along / melt - 0.35)) : 1,
      });
    }
  }
  return out;
}

/** Locks rooted on the hide, laid out once: rows round the chain, uneven enough to look grown. */
function locksOf(slices: readonly Slice[], coat: Coat): Lock[] {
  const out: Lock[] = [];
  let run = 0;
  const length = slices.reduce(
    (sum, s, i) =>
      i
        ? sum +
          Math.hypot(s.at[0] - slices[i - 1]!.at[0], s.at[1] - slices[i - 1]!.at[1], s.at[2] - slices[i - 1]!.at[2])
        : 0,
    0,
  );
  coat.rows.forEach((around, row) => {
    let i = 0;
    run = 0;
    const steps = Math.floor(length / coat.gapM);
    for (let n = 0; n <= steps; n++) {
      const jitter = ((row * 7 + n * 13) % 10) / 10;
      const want = Math.min(length, (n + (row % 2) * 0.5 + (jitter - 0.5) * 0.4) * coat.gapM);
      const share = want / length;
      if (share < (coat.from ?? 0) || share > (coat.to ?? 1)) continue;
      while (i < slices.length - 2) {
        const gap = Math.hypot(
          slices[i + 1]!.at[0] - slices[i]!.at[0],
          slices[i + 1]!.at[1] - slices[i]!.at[1],
          slices[i + 1]!.at[2] - slices[i]!.at[2],
        );
        if (run + gap >= want) break;
        run += gap;
        i++;
      }
      const s = slices[i]!;
      const e = slices[i + 1]!;
      const gap = Math.hypot(e.at[0] - s.at[0], e.at[1] - s.at[1], e.at[2] - s.at[2]) || 1;
      const t: V3 = [(e.at[0] - s.at[0]) / gap, (e.at[1] - s.at[1]) / gap, (e.at[2] - s.at[2]) / gap];
      const mid = between(s.at, e.at, Math.min(1, Math.max(0, (want - run) / gap)));
      // Round the chain: `up` is square to it in the upright plane, the other way is across the body.
      const flat = Math.hypot(t[0], t[1]) || 1;
      const up: V3 = t[0] >= 0 ? [-t[1] / flat, t[0] / flat, 0] : [t[1] / flat, -t[0] / flat, 0];
      const angle = around + (jitter - 0.5) * 0.2;
      for (const sd of around < 0.1 ? [1] : [1, -1]) {
        const [cos, sin] = [Math.cos(angle), Math.sin(angle) * sd];
        const normal: V3 = [up[0] * cos, up[1] * cos, sin];
        const root: V3 = [mid[0] + up[0] * cos * s.high, mid[1] + up[1] * cos * s.high, mid[2] + sin * s.wide];
        const long = coat.longM * (0.8 + jitter * 0.45);
        const lie: [number, number, number] = [
          t[0] * coat.lie,
          t[1] * coat.lie - Math.abs(sin) * 0.45,
          t[2] * coat.lie,
        ];
        const size = Math.hypot(lie[0], lie[1], lie[2]) || 1;
        for (let axis = 0; axis < 3; axis++) lie[axis] = lie[axis]! / size;
        const half = coat.wideM * 0.55;
        // Set across the way it lies, on the surface.
        const across: V3 = [
          normal[1] * lie[2] - normal[2] * lie[1],
          normal[2] * lie[0] - normal[0] * lie[2],
          normal[0] * lie[1] - normal[1] * lie[0],
        ];
        out.push({
          bone: s.k < 0.5 ? s.a : s.b,
          root: [root[0] + across[0] * half, root[1] + across[1] * half, root[2] + across[2] * half],
          under: [root[0] - across[0] * half, root[1] - across[1] * half, root[2] - across[2] * half],
          tip: [
            root[0] + lie[0] * long + normal[0] * coat.standM,
            root[1] + lie[1] * long + normal[1] * coat.standM,
            root[2] + lie[2] * long + normal[2] * coat.standM,
          ],
          out: normal,
          tone: coat.tones[row % coat.tones.length]!,
        });
      }
    }
  });
  return out;
}

const swap = (name: BoneName): BoneName => (/^n[fhw]/.test(name) ? (`f${name.slice(1)}` as BoneName) : name);
const over = (p: V3): V3 => [p[0], p[1], -p[2]];

/** The same thing on the other side of the body. */
const mirrored = <T extends Lump | Stroke | Eye>(d: T): T => ({
  ...d,
  bone: swap(d.bone),
  ...('at' in d ? { at: over(d.at) } : {}),
  ...('pts' in d ? { pts: d.pts.map(over) } : {}),
  ...('out' in d && d.out ? { out: over(d.out) } : {}),
});

/** Marks on a piece that is on the middle line come in twos where they say so. */
const twinned = (list: readonly (Lump | Stroke)[] | undefined): (Lump | Stroke)[] =>
  (list ?? []).flatMap((d) => (d.twin ? [mirrored(d), d] : [d]));

function build(p: Piece, far: boolean): BuiltPiece {
  const sides = (list: (Lump | Stroke)[]) => (far ? list.map(mirrored) : list);
  const fleshes = p.flesh.map((flesh): BuiltFlesh => {
    const sections = far
      ? flesh.sections.map(([b, f, z, s, h, w]) => [swap(b), f, z, -s, h, w] as const)
      : flesh.sections;
    const slices = slicesOf({ ...flesh, sections });
    return {
      flesh,
      slices,
      marks: twinned(flesh.marks),
      locks: (flesh.coats ?? []).flatMap((c) => locksOf(slices, c)),
    };
  });
  const behind = sides(p.twin ? [...(p.behind ?? [])] : twinned(p.behind));
  const lumps = sides(p.twin ? [...(p.lumps ?? [])] : twinned(p.lumps));
  const eyes = (p.eyes ?? []).flatMap((e) => [e, mirrored(e)]);
  const anchors = fleshes.length
    ? fleshes[fleshes.length - 1]!.slices.filter((_, i) => i % 3 === 0).map((s) => ({ bone: s.a, at: s.at }))
    : lumps.map((d) => ({ bone: d.bone, at: 'at' in d ? d.at : d.pts[0]! }));
  return { fleshes, behind, lumps, eyes, over: p.over ?? 0, anchors };
}

interface Built {
  readonly pieces: readonly BuiltPiece[];
  readonly skeleton: Skeleton;
}
const built = new Map<BeastKind, Built>();

function animal(kind: BeastKind): Built {
  let made = built.get(kind);
  if (!made) {
    const body = BEAST_BODIES[kind];
    made = {
      pieces: body.pieces.flatMap((p) => (p.twin ? [build(p, false), build(p, true)] : [build(p, false)])),
      skeleton: new Skeleton(body),
    };
    built.set(kind, made);
  }
  return made;
}

/** A bone between two others, for a slice at a joint. */
const joint: Affine = new Float64Array(12);

/** One animal being drawn: the view it is seen from, and the brushes. */
class Brush {
  private readonly pts: number[] = [];
  constructor(
    private readonly g: Graphics,
    private readonly bones: Readonly<Record<string, Affine>>,
    private readonly hx: number,
    private readonly hy: number,
    private readonly lead: number,
    /** Lifts it so no foot sinks into the floor. */
    private readonly up: number,
    private readonly ink: (tone: Tone) => number,
    private readonly roaring: boolean,
  ) {}

  x(f: number, side: number): number {
    const s = side * this.lead;
    return (this.hx * f - this.hy * s - this.hy * f - this.hx * s) * ISO_C;
  }
  /** Down the screen for a step along the floor. */
  y(f: number, side: number): number {
    const s = side * this.lead;
    return (this.hx * f - this.hy * s + this.hy * f + this.hx * s) * ISO_C * ISO_T;
  }

  bone(a: BoneName, b: BoneName, k: number): Affine {
    const p = this.bones[a]!;
    if (a === b || k <= 0) return p;
    const q = this.bones[b]!;
    // Bent over the middle of the joint rather than its whole length, so a limb keeps its thickness.
    const u = k < 0.5 ? 0 : (k - 0.5) * 2;
    if (u <= 0) return p;
    for (let i = 0; i < 12; i++) joint[i] = p[i]! + (q[i]! - p[i]!) * u;
    return joint;
  }

  place(m: Affine, p: V3): { x: number; y: number } {
    const f = m[0]! * p[0] + m[1]! * p[1] + m[2]! * p[2] + m[3]!;
    const z = m[4]! * p[0] + m[5]! * p[1] + m[6]! * p[2] + m[7]!;
    const s = m[8]! * p[0] + m[9]! * p[1] + m[10]! * p[2] + m[11]!;
    return { x: this.x(f, s), y: this.y(f, s) - z - this.up };
  }

  /** How near the viewer a point is. */
  near(m: Affine, p: V3): number {
    const f = m[0]! * p[0] + m[1]! * p[1] + m[2]! * p[2] + m[3]!;
    const z = m[4]! * p[0] + m[5]! * p[1] + m[6]! * p[2] + m[7]!;
    const s = m[8]! * p[0] + m[9]! * p[1] + m[10]! * p[2] + m[11]!;
    return (this.y(f, s) / (ISO_C * ISO_T)) * VIEW_FLOOR + z * VIEW_UP;
  }

  /** How far a surface facing `n` is turned to the viewer: 1 full on, below 0 away. */
  facing(m: Affine, n: V3): number {
    const f = m[0]! * n[0] + m[1]! * n[1] + m[2]! * n[2];
    const z = m[4]! * n[0] + m[5]! * n[1] + m[6]! * n[2];
    const s = m[8]! * n[0] + m[9]! * n[1] + m[10]! * n[2];
    return ((this.y(f, s) / (ISO_C * ISO_T)) * VIEW_FLOOR + z * VIEW_UP) / Math.hypot(n[0], n[1], n[2]);
  }

  /** The outline, on screen, of an ellipsoid with these radii along the bone's own axes: added to the path, for one fill to colour many. */
  private solid(m: Affine, at: V3, long: number, high: number, wide: number): void {
    const c = this.place(m, at);
    let [xx, yy, xy] = [0, 0, 0];
    for (let axis = 0; axis < 3; axis++) {
      const r = axis === 0 ? long : axis === 1 ? high : wide;
      const dx = this.x(m[axis]!, m[8 + axis]!) * r;
      const dy = (this.y(m[axis]!, m[8 + axis]!) - m[4 + axis]!) * r;
      xx += dx * dx;
      yy += dy * dy;
      xy += dx * dy;
    }
    const mid = (xx + yy) / 2;
    const spread = Math.hypot((xx - yy) / 2, xy);
    const major = Math.sqrt(mid + spread);
    const minor = Math.sqrt(Math.max(0, mid - spread));
    const angle = Math.atan2(2 * xy, xx - yy) / 2;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const { pts } = this;
    pts.length = 0;
    for (let k = 0; k < ROUND.length; k += 2) {
      const u = ROUND[k]! * major;
      const v = ROUND[k + 1]! * minor;
      pts.push(c.x + u * cos - v * sin, c.y + u * sin + v * cos);
    }
    this.g.poly(pts.slice());
  }

  private fill(tone: Tone, alpha = 1): void {
    this.g.fill({ color: this.ink(tone), alpha });
  }

  /** A tapering stroke through points carried by one bone. */
  stroke(d: Stroke): void {
    if (d.roar && !this.roaring) return;
    const m = this.bones[d.bone]!;
    if (d.out && this.facing(m, d.out) < 0.08) return;
    const p = d.pts.map((q) => this.place(m, q));
    const left: number[] = [];
    const right: number[] = [];
    for (let i = 0; i < p.length; i++) {
      const a = p[Math.max(0, i - 1)]!;
      const b = p[Math.min(p.length - 1, i + 1)]!;
      const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const w = (d.w[i] ?? 0.01) / 2;
      const [nx, ny] = [(-(b.y - a.y) / l) * w, ((b.x - a.x) / l) * w];
      left.push(p[i]!.x + nx, p[i]!.y + ny);
      right.unshift(p[i]!.x - nx, p[i]!.y - ny);
    }
    this.g.poly([...left, ...right]).fill({ color: this.ink(d.tone), alpha: d.alpha ?? 1 });
  }

  mark(d: Lump | Stroke): void {
    if ('pts' in d) {
      this.stroke(d);
      return;
    }
    const m = this.bones[d.bone]!;
    if (d.out && this.facing(m, d.out) < 0.08) return;
    if (d.rim) {
      this.solid(m, d.at, d.r[0] + 0.016, d.r[1] + 0.016, d.r[2] + 0.016);
      this.fill('outline');
    }
    this.solid(m, d.at, d.r[0], d.r[1], d.r[2]);
    this.fill(d.tone, d.alpha);
  }

  /** One tone along a chain, set above or below its middle. */
  private band(slices: readonly Slice[], rise: number, high: number, wide: number, tone: Tone, alpha = 1): void {
    for (const s of slices)
      this.solid(
        this.bone(s.a, s.b, s.k),
        [s.at[0], s.at[1] + s.high * rise, s.at[2]],
        s.long * 0.82,
        s.high * high,
        s.wide * wide,
      );
    this.fill(tone, alpha);
  }

  flesh({ slices, locks, flesh }: BuiltFlesh): void {
    const { tones, under } = flesh;
    for (const s of slices)
      if (s.rim > 0) {
        const o = OUTLINE_M * s.rim;
        this.solid(this.bone(s.a, s.b, s.k), s.at, s.long + o, s.high + o, s.wide + o);
      }
    this.fill('outline');
    for (const s of slices) this.solid(this.bone(s.a, s.b, s.k), s.at, s.long, s.high, s.wide);
    this.fill(tones?.base ?? 'base');
    // The underside (shade, or a pale belly) and the light along the back: whichever is turned to the viewer goes on last.
    const upright = this.facing(this.bones[slices[Math.floor(slices.length / 2)]!.a]!, [0, 1, 0]) >= 0;
    const below = () => {
      this.band(slices, -0.26, upright ? 0.62 : 0.72, 0.9, tones?.shade ?? 'shade', 0.4);
      this.band(slices, -0.5, upright ? 0.46 : 0.6, upright ? 0.8 : 0.72, under ?? tones?.shade ?? 'shade');
      // No light reaches right under it.
      if (upright) this.band(slices, -0.74, 0.22, 0.58, 'outline', 0.4);
    };
    const above = () => {
      this.band(slices, 0.26, 0.6, 0.78, tones?.light ?? 'light', 0.45);
      this.band(slices, 0.42, 0.45, 0.62, tones?.light ?? 'light');
      // The sun along the top of the back and limbs.
      this.band(slices, 0.62, 0.22, 0.34, 'lit', 0.6);
    };
    if (upright) {
      below();
      above();
    } else {
      above();
      below();
    }
    let tone: Tone | null = null;
    for (const l of locks) {
      const m = this.bones[l.bone]!;
      if (this.facing(m, l.out) < 0.02) continue;
      if (tone !== null && tone !== l.tone) this.fill(tone);
      tone = l.tone;
      const a = this.place(m, l.root);
      const b = this.place(m, l.under);
      const t = this.place(m, l.tip);
      this.g.poly([a.x, a.y, b.x, b.y, t.x, t.y]);
    }
    if (tone !== null) this.fill(tone);
  }

  /** The bison's stare: a dark almond, a burning iris and a hard brow slanting down to the nose. */
  eye(e: Eye): void {
    const m = this.bones[e.bone]!;
    if (this.facing(m, [0.45, 0.1, Math.sign(e.at[2]) * 0.85]) < 0.05) return;
    const q = this.place(m, e.at);
    const nose = this.place(m, [e.at[0] + 1, e.at[1], e.at[2]]);
    const dir = Math.sign(nose.x - q.x) || 1;
    const r = e.r;
    const { g } = this;
    g.poly([
      q.x - r * 1.7 * dir,
      q.y - r * 0.5,
      q.x,
      q.y - r * 1.1,
      q.x + r * 1.8 * dir,
      q.y + r * 0.4,
      q.x,
      q.y + r * 0.9,
    ]).fill({
      color: this.ink('outline'),
    });
    g.circle(q.x, q.y, r * 0.72).fill({ color: this.ink(e.iris) });
    g.circle(q.x + r * 0.15 * dir, q.y, r * 0.32).fill({ color: this.ink(0x080506) });
    g.moveTo(q.x - r * 2 * dir, q.y - r * 1.5)
      .lineTo(q.x + r * 1.9 * dir, q.y - r * 0.4)
      .stroke({ width: r * 0.8, color: this.ink('outline'), cap: 'round' });
  }
}

const whiter = (colour: number, k: number): number => {
  const ch = (shift: number) => Math.round(mix((colour >> shift) & 255, 255, k)) << shift;
  return ch(16) | ch(8) | ch(0);
};

/** How far the lowest foot has sunk under the floor, metres (0: none has). */
export function sunk(kind: BeastKind, skeleton: Skeleton): number {
  let low = 0;
  for (const p of animal(kind).pieces)
    for (const f of p.fleshes)
      for (const s of f.slices) low = Math.min(low, skeleton.at(s.a, s.at)[1] - Math.min(s.high, s.wide));
  return -low;
}

/** Where a crocodile's teeth meet, on the jaw's own bone. */
const BITE: V3 = [1.16, 0.37, 0];

/**
 * Someone held across a rolling crocodile's jaws: where their waist is on the screen (metres from the animal's own spot), how far round their body has been
 * turned, clockwise from upright, and how long it looks from here (1 square on, less as it points at the viewer).
 */
export function heldInJaws(d: BeastDrawing): { x: number; y: number; angle: number; length: number } {
  const { skeleton } = animal(d.kind);
  skeleton.bend(d.pose, d.wide, d.tall);
  const [hx, hy] = [Math.cos(d.heading), Math.sin(d.heading)];
  const [f, z, side] = skeleton.at('head', BITE);
  const s = side * d.lead;
  const roll = d.pose.body.roll;
  // Upright to begin with, their body goes round the crocodile's own length as it does.
  const over = -Math.sin(roll) * d.lead;
  const across = { x: -(hy + hx) * ISO_C * over, y: (hx - hy) * ISO_C * ISO_T * over - Math.cos(roll) };
  return {
    x: (hx * f - hy * s - hy * f - hx * s) * ISO_C,
    y: (hx * f - hy * s + hy * f + hx * s) * ISO_C * ISO_T - z - sunk(d.kind, skeleton),
    angle: Math.atan2(across.x, -across.y),
    length: Math.max(0.45, Math.hypot(across.x, across.y)),
  };
}

/** How this animal's bones lie, and how far it must be raised so no foot sinks into the floor. */
export function standBeast(d: BeastDrawing): { bones: Readonly<Record<string, Affine>>; upM: number } {
  const { skeleton } = animal(d.kind);
  skeleton.bend(d.pose, d.wide, d.tall);
  return { bones: skeleton.bones, upM: sunk(d.kind, skeleton) };
}

export function drawBeast(g: Graphics, d: BeastDrawing, flash: number): void {
  const { pieces, skeleton } = animal(d.kind);
  const { hide } = BEAST_BODIES[d.kind];
  skeleton.bend(d.pose, d.wide, d.tall);
  const ink = (tone: Tone): number => {
    const colour = vivid(typeof tone === 'number' ? tone : hide[tone], 1.35);
    return flash > 0.01 ? whiter(colour, flash * 0.75) : colour;
  };
  const brush = new Brush(
    g,
    skeleton.bones,
    Math.cos(d.heading),
    Math.sin(d.heading),
    d.lead,
    sunk(d.kind, skeleton),
    ink,
    (d.pose.bones.jaw ?? 0) > ROARING,
  );
  const depth = (p: BuiltPiece): number =>
    p.anchors.reduce((sum, a) => sum + brush.near(skeleton.bones[a.bone]!, a.at), 0) / Math.max(1, p.anchors.length) +
    p.over;
  for (const { p } of pieces.map((p) => ({ p, at: depth(p) })).sort((a, b) => a.at - b.at)) {
    for (const m of p.behind) brush.mark(m);
    for (const f of p.fleshes) {
      brush.flesh(f);
      for (const m of f.marks) brush.mark(m);
    }
    for (const m of p.lumps) brush.mark(m);
    for (const e of p.eyes) brush.eye(e);
  }
  g.alpha = d.alpha;
}
