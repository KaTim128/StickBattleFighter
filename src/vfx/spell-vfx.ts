/**
 * The Sorcerer's spells (owner, 24/12/2026: every spell its own gathering, projectile, trail and impact, no recolours, layered, never hiding a fighter).
 * An ability names its drawing in `look.spell`; nothing here decides a hit. Shots are drawn where the world says they are: only their ornaments wander.
 *
 * - `bolt`: a pointed core inside two twisting strands and turning rings of symbols; bursts into floating fragments and one ripple.
 * - `triad`: three different orbs that form round the hands, each with its own swirl, weave and burst.
 * - `cataclysm`: a dark, crushed sphere that pulls the air in; breaks in waves, stones and cracks, and bends the air.
 * - `barrage`: small stars that circle the raised hand, leave one by one and trail in four different ways.
 * - `rift`: threads of light drawn from both hands into the circle; the beam tears small rings open where it ends.
 * - `celestial`: a rayed star in two turning orbits; falls as a pillar, waves and a great sign on the floor.
 * - `umbra` (Zanei): shadow dragged off the floor and pressed into a black orb with a thin violet rim; drinks everything in, then blows it all out.
 */
import type { Graphics } from 'pixi.js';
import type { BeamDelivery, MagicLook, SpellStyle } from '../abilities/ability-def';
import type { Beam, Projectile } from '../abilities/ability-world';
import { inkStroke, seeded } from '../rendering/painted-light';
import type { ChargeFx } from './ability-vfx';
import { glyph } from './sorcerer-vfx';

type Palette = MagicLook['palette'];
type Pt = { x: number; y: number };
type Project = (x: number, y: number, z: number) => Pt;

/** A bend in the air: a ring at a place, this far out (metres) and this strong (0..1). */
export interface AirBend {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly radiusM: number;
  readonly strength: number;
}

interface Burst {
  readonly spell: SpellStyle;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly r: number;
  readonly pal: Palette;
  readonly seed: number;
  ageS: number;
}

const TAU = Math.PI * 2;
const RIM = 0x0d0a14;
/** How long each burst plays, and how long its sign stays on the floor (seconds). */
const BURST_S: Readonly<Record<SpellStyle, number>> = {
  bolt: 0.6,
  triad: 0.45,
  cataclysm: 1,
  barrage: 0.3,
  rift: 0.3,
  celestial: 1.25,
  umbra: 0.85,
};
const MARK_S: Readonly<Record<SpellStyle, number>> = {
  bolt: 2.6,
  triad: 1.8,
  cataclysm: 4,
  barrage: 1,
  rift: 0.9,
  celestial: 5,
  umbra: 1.8,
};
/** How far above a shot's own height the hand that throws it is (metres). */
const HAND_RISE_M: Readonly<Record<SpellStyle, number>> = {
  bolt: 0.3,
  triad: 0.35,
  cataclysm: 0.1,
  barrage: 0.55,
  rift: 0,
  celestial: 0.2,
  umbra: 0.15,
};
/** At most this many bursts and floor signs at once: with eight fighters the oldest go first. */
const MAX_BURSTS = 28;
/** A gap this long between shots of one caster starts the count again (seconds). */
const VOLLEY_GAP_S = 1;

/** The three orbs: violet, deep indigo and magenta, so each can be told from the others. */
const TRIAD: readonly Palette[] = [
  { deep: 0x2a0f52, hot: 0x8a46e8, bright: 0xd3a8ff, core: 0xfbf2ff },
  { deep: 0x16185e, hot: 0x4f5bea, bright: 0xaab8ff, core: 0xf2f5ff },
  { deep: 0x4a0d50, hot: 0xc23ad0, bright: 0xf6a6ff, core: 0xfff0ff },
];

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const easeOut = (k: number): number => 1 - (1 - k) * (1 - k);

/** A ribbon through `pts`, full width at the first and nothing at the last. */
function ribbon(g: Graphics, pts: readonly Pt[], width: number, colour: number, alpha: number): void {
  const left: number[] = [];
  const right: number[] = [];
  const n = pts.length;
  if (n < 2) return;
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)]!;
    const b = pts[Math.min(n - 1, i + 1)]!;
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const w = (width * 0.5 * (1 - i / (n - 1))) / l;
    const p = pts[i]!;
    left.push(p.x - (b.y - a.y) * w, p.y + (b.x - a.x) * w);
    right.unshift(p.x + (b.y - a.y) * w, p.y - (b.x - a.x) * w);
  }
  g.poly([...left, ...right]).fill({ color: colour, alpha });
}

/** A strand pointed at both ends, thickest in its middle. */
function crescent(g: Graphics, pts: readonly Pt[], width: number, colour: number, alpha: number): void {
  const n = pts.length - 1;
  const [left, right]: [number[], number[]] = [[], []];
  pts.forEach((p, i) => {
    const [a, b] = [pts[Math.max(0, i - 1)]!, pts[Math.min(n, i + 1)]!];
    const w = (width * 0.5 * Math.sin((Math.PI * i) / n)) / (Math.hypot(b.x - a.x, b.y - a.y) || 1);
    left.push(p.x - (b.y - a.y) * w, p.y + (b.x - a.x) * w);
    right.unshift(p.x + (b.y - a.y) * w, p.y - (b.x - a.x) * w);
  });
  g.poly([...left, ...right]).fill({ color: colour, alpha });
}

/** A star of `n` points; every other ray is `short` times as long. */
function star(c: Pt, r: number, inner: number, n: number, turn: number, short = 1): number[] {
  const out: number[] = [];
  for (let i = 0; i < n * 2; i++) {
    const a = turn + (i / (n * 2)) * TAU;
    const k = i % 2 ? inner : r * ((i / 2) % 2 ? short : 1);
    out.push(c.x + Math.cos(a) * k, c.y + Math.sin(a) * k);
  }
  return out;
}

/** An arc of a tilted ellipse, as a line of points. */
function arc(c: Pt, r: number, flat: number, tilt: number, from: number, sweep: number, n = 12): Pt[] {
  const [ct, st] = [Math.cos(tilt), Math.sin(tilt)];
  return Array.from({ length: n }, (_, i) => {
    const a = from + (i / (n - 1)) * sweep;
    const [x, y] = [Math.cos(a) * r, Math.sin(a) * r * flat];
    return { x: c.x + x * ct - y * st, y: c.y + x * st + y * ct };
  });
}

/** A thin splinter of light with an ink edge. */
function splinter(g: Graphics, c: Pt, s: number, turn: number, pal: Palette, alpha: number): void {
  const p = (a: number, k: number): number[] => [c.x + Math.cos(turn + a) * s * k, c.y + Math.sin(turn + a) * s * k];
  const shape = [...p(0, 1.3), ...p(2, 0.55), ...p(3.4, 0.9), ...p(4.6, 0.45)];
  g.poly(shape).fill({ color: pal.bright, alpha }).stroke({ width: 0.012, color: RIM, alpha, join: 'round' });
  g.poly([...p(0, 1.3), ...p(2, 0.55), c.x, c.y]).fill({ color: pal.core, alpha });
}

/** One of the three orbs: an inked ball with arms swirling the way and at the speed of its own number, round a heart of its own shape. */
function triadOrb(g: Graphics, c: Pt, r: number, index: number, t: number): void {
  if (r < 0.01) return;
  const pal = TRIAD[index % 3]!;
  const way = index % 3 === 1 ? -1 : 1;
  const turn = way * t * (5 + index * 1.7) + index;
  g.circle(c.x, c.y, r * 1.7).fill({ color: pal.hot, alpha: 0.2 });
  g.circle(c.x, c.y, r * 1.1).fill(RIM);
  g.circle(c.x, c.y, r).fill(pal.deep);
  const arms = 2 + (index % 3);
  for (let i = 0; i < arms; i++) {
    const pts = Array.from({ length: 7 }, (_, k) => {
      const a = turn + (i / arms) * TAU + way * k * 0.42;
      const d = r * (1.28 - k * 0.17);
      return { x: c.x + Math.cos(a) * d, y: c.y + Math.sin(a) * d };
    });
    ribbon(g, pts.reverse(), r * 0.62, i % 2 ? pal.bright : pal.hot, 0.95);
  }
  if (index % 3 === 0) g.circle(c.x, c.y, r * 0.4).fill(pal.core);
  else if (index % 3 === 1) {
    const ring = arc(c, r * 0.5, 1, turn, 0, TAU * 0.75, 10);
    ribbon(g, ring, r * 0.42, pal.core, 1);
    g.circle(c.x, c.y, r * 0.18).fill(pal.core);
  } else g.poly(star(c, r * 0.62, r * 0.22, 4, -turn * 0.6)).fill(pal.core);
}

/** The crushed sphere: dark inside, a torn bright edge, a white heart and three orbits running round it. */
function crushedSphere(g: Graphics, c: Pt, r: number, t: number, pal: Palette): void {
  if (r < 0.02) return;
  g.circle(c.x, c.y, r * 1.55).fill({ color: pal.deep, alpha: 0.35 });
  // Tongues torn off its edge, each its own length, curling back the way it turns.
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + t * 1.6 + Math.sin(i * 5.1) * 0.25;
    const long = 0.34 + 0.24 * Math.sin(t * 7 + i * 2.7);
    const tongue = Array.from({ length: 6 }, (_, n) => {
      const d = r * (0.88 + long * (n / 5));
      return { x: c.x + Math.cos(a - n * 0.13) * d, y: c.y + Math.sin(a - n * 0.13) * d };
    });
    ribbon(g, tongue, r * 0.62, RIM, 1);
    ribbon(g, tongue, r * 0.5, i % 3 ? pal.hot : pal.bright, 1);
  }
  g.circle(c.x, c.y, r).fill(pal.hot).stroke({ width: 0.02, color: RIM });
  g.circle(c.x, c.y, r * 0.86).fill(0x1c0612);
  for (let i = 0; i < 3; i++)
    ribbon(
      g,
      arc(c, r * (0.78 - i * 0.16), 1, 0, -t * (3 + i) + i * 2.1, 2.6),
      r * 0.2,
      i % 2 ? pal.bright : pal.hot,
      0.9,
    );
  const beat = 1 + 0.12 * Math.sin(t * 24);
  g.circle(c.x, c.y, r * 0.36 * beat).fill(pal.bright);
  g.circle(c.x, c.y, r * 0.22 * beat).fill(pal.core);
  for (let i = 0; i < 3; i++) {
    const at = t * (4.5 + i) * (i === 1 ? -1 : 1) + i * 2;
    ribbon(g, arc(c, r * (1.5 + 0.18 * i), 0.3, i * 1.05 - 0.5, at, -2.2), r * 0.11, pal.bright, 0.95);
  }
}

/** A small star of the barrage: four points, an ink edge and a turning pair of symbols. */
function dart(g: Graphics, c: Pt, r: number, turn: number, index: number, pal: Palette, symbols: boolean): void {
  g.circle(c.x, c.y, r * 1.7).fill({ color: pal.hot, alpha: 0.22 });
  g.poly(star(c, r * 1.45, r * 0.5, 4, turn))
    .fill(index % 2 ? pal.bright : pal.hot)
    .stroke({ width: 0.009, color: RIM, join: 'round' });
  g.poly(star(c, r * 0.8, r * 0.3, 4, turn)).fill(pal.core);
  if (!symbols) return;
  for (let i = 0; i < 2; i++) {
    const a = -turn * 1.3 + i * Math.PI;
    glyph(g, c.x + Math.cos(a) * r * 2, c.y + Math.sin(a) * r * 1.1, r * 0.36, index + i, pal.core, 0.9);
  }
}

/** The rayed star of the ultimate: `r` is its ball; the rays reach further. */
function celestialStar(g: Graphics, c: Pt, r: number, t: number, pal: Palette): void {
  g.circle(c.x, c.y, r * 1.8).fill({ color: pal.hot, alpha: 0.22 });
  g.poly(star(c, r * 2.1, r * 0.8, 8, t * 1.5, 0.66)).fill({ color: pal.hot, alpha: 0.75 });
  g.poly(star(c, r * 1.7, r * 0.7, 8, -t * 2.1, 0.6)).fill({ color: pal.bright, alpha: 0.9 });
  g.circle(c.x, c.y, r).fill(pal.bright).stroke({ width: 0.022, color: pal.deep });
  g.circle(c.x, c.y, r * 0.72).fill(pal.core);
  for (const [k, tilt, way] of [
    [1.75, 0.4, 1],
    [2.15, -0.55, -1],
  ] as const) {
    const path = arc(c, r * k, 0.34, tilt, way * t * 5, -way * 4.4, 18);
    ribbon(g, path, r * 0.12, pal.core, 0.95);
    for (let i = 0; i < 3; i++) {
      const q = arc(c, r * k, 0.34, tilt, way * t * 3 + (i / 3) * TAU, 0.01, 2)[0]!;
      glyph(g, q.x, q.y, r * 0.2, i, pal.core, 1);
    }
  }
}

const VOID = 0x050308;

/** Zanei's orb: a ball of nothing. Its surface crawls with darker and lighter folds, a thin violet edge catches on one side, and tendrils lick off it. */
function umbraOrb(g: Graphics, c: Pt, r: number, t: number, pal: Palette): void {
  if (r < 0.02) return;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU - t * 2.2 + Math.sin(i * 4.3) * 0.3;
    const long = 0.4 + 0.3 * Math.sin(t * 6 + i * 2.1);
    const lick = Array.from({ length: 7 }, (_, n) => {
      const d = r * (0.85 + long * (n / 6));
      return { x: c.x + Math.cos(a + n * 0.17) * d, y: c.y + Math.sin(a + n * 0.17) * d };
    });
    ribbon(g, lick, r * 0.5, VOID, 1);
    if (i % 3 === 0) ribbon(g, lick, r * 0.12, pal.bright, 0.55);
  }
  g.circle(c.x, c.y, r).fill(VOID);
  for (let i = 0; i < 4; i++)
    ribbon(
      g,
      arc(c, r * (0.86 - i * 0.18), 0.92, i * 0.7, t * (2.4 + i) + i * 1.9, 2.3),
      r * 0.2,
      i % 2 ? pal.hot : pal.deep,
      0.9,
    );
  g.circle(c.x + r * 0.08, c.y + r * 0.05, r * 0.42).fill(VOID);
  ribbon(g, arc(c, r * 0.97, 1, 0, Math.PI * 1.55 + Math.sin(t * 3) * 0.2, -1.9, 14), r * 0.13, pal.bright, 0.9);
  g.circle(c.x - r * 0.42, c.y - r * 0.5, r * 0.07).fill({ color: pal.core, alpha: 0.85 });
}

export class SpellFx {
  private readonly bursts: Burst[] = [];
  /** Which shot of its volley each projectile is: given out as they are first seen. */
  private readonly numbers = new WeakMap<Projectile, number>();
  private readonly volleys = new Map<string, { next: number; atS: number }>();
  private readonly bends: AirBend[] = [];
  private seed = 0;

  /** The bends in the air this frame (a charging or breaking great spell): the scene passes them to the page filter. */
  get airBends(): readonly AirBend[] {
    return this.bends;
  }

  step(dtS: number): void {
    this.bends.length = 0;
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i]!;
      b.ageS += dtS;
      if (b.ageS >= Math.max(BURST_S[b.spell], MARK_S[b.spell])) this.bursts.splice(i, 1);
    }
  }

  /** A spell lands: on a fighter, a wall or furniture alike. `r` is the size of the burst in metres. */
  land(spell: SpellStyle, x: number, y: number, r: number, pal: Palette): void {
    const seed = ++this.seed;
    const great = spell === 'cataclysm' || spell === 'celestial' || spell === 'umbra';
    this.bursts.push({
      spell,
      x,
      y,
      z: great ? 0.55 : 1,
      r,
      pal: spell === 'triad' ? TRIAD[seed % 3]! : pal,
      seed,
      ageS: 0,
    });
    if (this.bursts.length > MAX_BURSTS) this.bursts.shift();
  }

  private numberOf(p: Projectile, t: number): number {
    const known = this.numbers.get(p);
    if (known !== undefined) return known;
    const key = `${p.casterId}/${p.def.id}`;
    const v = this.volleys.get(key);
    const n = v && t - v.atS < VOLLEY_GAP_S ? v.next : 0;
    this.volleys.set(key, { next: n + 1, atS: t });
    this.numbers.set(p, n);
    return n;
  }

  /** The power gathering in his hands. */
  charge(f: Graphics, g: Graphics, P: Project, c: ChargeFx, t: number): void {
    const spell = c.look.spell;
    const pal = c.look.palette;
    const k = c.progress;
    const hands = c.hands ?? [c.hand];
    const h = P(hands[0]!.x, hands[0]!.y, hands[0]!.z);
    const far = hands[1] ?? hands[0]!;
    const h2 = P(far.x, far.y, far.z);
    const mid = { x: (h.x + h2.x) / 2, y: (h.y + h2.y) / 2 };
    if (spell === 'bolt') {
      // Three streaks wind into the palm while a ring of symbols closes on it.
      for (let i = 0; i < 3; i++) {
        const from = t * 9 + (i / 3) * TAU;
        const pts = Array.from({ length: 9 }, (_, n) => {
          const d = 0.06 + n * 0.055 * (1.25 - 0.5 * k);
          const a = from - n * 0.42;
          return { x: h.x + Math.cos(a) * d, y: h.y + Math.sin(a) * d * 0.8 };
        });
        ribbon(g, pts, 0.075, i === 0 ? pal.bright : pal.hot, 0.5 + 0.5 * k);
      }
      const ring = 0.52 - 0.3 * k;
      for (let i = 0; i < 5; i++) {
        const a = -t * 6 + (i / 5) * TAU;
        glyph(g, h.x + Math.cos(a) * ring, h.y + Math.sin(a) * ring * 0.55, 0.045, i, pal.core, 0.4 + 0.6 * k);
      }
      g.poly(star(h, 0.09 + 0.13 * k, 0.05 + 0.05 * k, 4, t * 5)).fill(pal.bright);
      g.circle(h.x, h.y, 0.04 + 0.06 * k).fill(pal.core);
      return;
    }
    if (spell === 'triad') {
      // The orbs form one after another round the hands; those already thrown are gone.
      const left = c.left ?? 3;
      for (let i = 3 - left; i < 3; i++) {
        const grown = clamp01(k * 2.4 - i * 0.55);
        const a = t * 3.2 + (i / 3) * TAU;
        const q = { x: mid.x + Math.cos(a) * 0.36, y: mid.y + Math.sin(a) * 0.2 - 0.05 };
        triadOrb(g, q, 0.16 * grown, i, t);
      }
      return;
    }
    if (spell === 'barrage') {
      // Little stars appear one by one on a tilted ring round the raised hand, and leave it one by one.
      const all = c.all ?? 8;
      const left = c.left ?? all;
      const ring = arc(h, 0.34, 0.42, 0.35, 0, TAU, 22);
      g.poly(
        ring.flatMap((p) => [p.x, p.y]),
        true,
      ).stroke({ width: 0.014, color: pal.bright, alpha: 0.55 });
      for (let i = all - left; i < all; i++) {
        const grown = clamp01(k * all - i * 0.7);
        if (grown <= 0) continue;
        const q = arc(h, 0.34, 0.42, 0.35, t * 5 + (i / all) * TAU, 0.01, 2)[0]!;
        dart(g, q, 0.055 * grown, t * 8 + i, i, pal, false);
      }
      return;
    }
    if (spell === 'cataclysm') {
      const grow = k * k * (3 - 2 * k);
      // The floor feels it: a dark pool, cracks of light reaching out, and chips lifting off.
      f.circle(c.x, c.y, 0.5 + 0.8 * grow).fill({ color: pal.deep, alpha: 0.28 * grow });
      const rnd = seeded(c.x, c.y, 5);
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU + rnd() * 0.5;
        const reach = (0.5 + rnd() * 0.9) * grow;
        const bend = a + (rnd() - 0.5) * 0.7;
        const m = { x: c.x + Math.cos(a) * reach * 0.55, y: c.y + Math.sin(a) * reach * 0.55 };
        const e = { x: m.x + Math.cos(bend) * reach * 0.5, y: m.y + Math.sin(bend) * reach * 0.5 };
        inkStroke(f, { x: c.x + Math.cos(a) * 0.2, y: c.y + Math.sin(a) * 0.2 }, m, 0.05, 0.9);
        f.moveTo(m.x, m.y)
          .lineTo(e.x, e.y)
          .stroke({ width: 0.025, color: pal.hot, alpha: 0.75 * grow });
        const lift = (t * 0.8 + rnd()) % 1;
        const chip = P(c.x + Math.cos(a) * 0.95, c.y + Math.sin(a) * 0.95, lift * 0.9);
        splinter(g, chip, 0.045 * grow, t * 3 + i, pal, (1 - lift) * grow);
      }
      // Streaks of light dragged in from all round, bending as they are pulled.
      for (let i = 0; i < 12; i++) {
        const u = (t * (0.9 + 0.9 * k) + i * 0.29) % 1;
        const d = 1.5 * (1 - u) ** 1.4 + 0.12;
        const a = i * 2.4 + (1 - u) * 1.3;
        const pts = Array.from({ length: 5 }, (_, n) => {
          const dd = d + n * 0.08 * (0.6 + k);
          return { x: mid.x + Math.cos(a + n * 0.12) * dd, y: mid.y + Math.sin(a + n * 0.12) * dd * 0.75 };
        });
        ribbon(g, pts, 0.05 + 0.03 * k, i % 3 ? pal.hot : pal.core, (0.25 + 0.75 * u) * (0.35 + 0.65 * k));
      }
      crushedSphere(g, mid, 0.08 + 0.3 * grow, t, pal);
      this.bends.push({ x: c.x, y: c.y, z: hands[0]!.z, radiusM: 0.75 + 0.25 * grow, strength: -0.55 * grow });
      return;
    }
    if (spell === 'umbra') {
      const grow = k * k * (3 - 2 * k);
      // His own shadow and those of the things round him run over the floor to him, climb and are pressed together between his palms.
      f.circle(c.x, c.y, 0.45 + 0.3 * grow).fill({ color: VOID, alpha: 0.26 * grow });
      for (let i = 0; i < 9; i++) {
        const u = (t * (0.7 + 0.8 * k) + i * 0.37) % 1;
        const a = i * 2.4 + u * 0.8;
        const d = 1.7 * (1 - u);
        const creep = Array.from({ length: 6 }, (_, n) => {
          const dd = d + n * 0.1;
          const b = a + Math.sin(n * 1.3 + i + t * 4) * 0.09;
          return { x: c.x + Math.cos(b) * dd, y: c.y + Math.sin(b) * dd };
        });
        ribbon(f, creep, 0.17, VOID, 0.75 * Math.min(1, u * 3));
      }
      for (let i = 0; i < 7; i++) {
        const u = (t * (1.1 + 0.8 * k) + i * 0.31) % 1;
        const from = P(c.x + Math.cos(i * 2.4) * 0.5, c.y + Math.sin(i * 2.4) * 0.5, 0);
        const rope = Array.from({ length: 7 }, (_, n) => {
          const v = Math.max(0, u - n * 0.06);
          const swing = Math.sin(v * Math.PI) * 0.3 * (i % 2 ? 1 : -1);
          return { x: from.x + (mid.x - from.x) * v + swing, y: from.y + (mid.y - from.y) * v };
        });
        ribbon(g, rope, 0.13, i % 3 ? VOID : pal.hot, 0.85 * Math.min(1, u * 4) * (0.4 + 0.6 * k));
      }
      // The harder he presses, the smaller and blacker it gets.
      umbraOrb(g, mid, 0.08 + 0.2 * grow - 0.05 * clamp01(k * 4 - 3), t, pal);
      this.bends.push({ x: c.x, y: c.y, z: hands[0]!.z, radiusM: 0.55 + 0.2 * grow, strength: -0.4 * grow });
      return;
    }
    if (spell === 'rift') {
      // Threads of light run from both hands into the opening circle ahead of him.
      const to = P(c.x + c.dir.x * 0.75, c.y + c.dir.y * 0.75, 0.95);
      hands.forEach((_, n) => {
        const a = n === 0 ? h : h2;
        for (let i = 0; i < 3; i++) {
          const pts = Array.from({ length: 10 }, (_, m) => {
            const u = m / 9;
            const w = Math.sin(u * Math.PI) * 0.16 * Math.sin(t * 7 + i * 2.1 + n * 3 + u * 5);
            return { x: a.x + (to.x - a.x) * u + w * 0.4, y: a.y + (to.y - a.y) * u + w };
          });
          ribbon(g, pts, 0.04, i === 0 ? pal.core : pal.hot, 0.4 + 0.5 * k);
        }
        g.poly(star(a, 0.12 + 0.05 * k, 0.05, 6, t * 4 * (n ? -1 : 1))).fill({ color: pal.bright, alpha: 0.9 });
        g.circle(a.x, a.y, 0.05).fill(pal.core);
      });
    }
  }

  /** A spell in the air. */
  shot(f: Graphics, g: Graphics, P: Project, p: Projectile, look: MagicLook, t: number): void {
    const pal = look.palette;
    const z = p.z ?? 1;
    const flown = p.travelledM;
    // It leaves the hand, then settles onto its true height within a couple of metres.
    const rise = HAND_RISE_M[look.spell ?? 'bolt'];
    /** A place `s` metres behind the shot, `side` beside its path and `up` above it. */
    const at = (s: number, side = 0, up = 0): Pt =>
      P(
        p.x - p.dir.x * s - p.dir.y * side,
        p.y - p.dir.y * s + p.dir.x * side,
        z + up + rise * Math.max(0, 1 - Math.max(0, flown - s) / 1.8) ** 2,
      );
    const path = (length: number, n: number, off: (s: number) => [number, number]): Pt[] => {
      const l = Math.min(length, flown + 0.15);
      return Array.from({ length: n }, (_, i) => at((i / (n - 1)) * l, ...off((i / (n - 1)) * l)));
    };
    const glow = (r: number, alpha: number) => f.circle(p.x, p.y, r).fill({ color: pal.hot, alpha });
    if (look.spell === 'bolt') {
      glow(0.42, 0.16);
      for (const way of [0, Math.PI]) {
        const strand = path(1.7, 16, (s) => {
          const a = s * 8 - t * 24 + way;
          const w = 0.07 + 0.1 * Math.min(1, s);
          return [Math.cos(a) * w, Math.sin(a) * w];
        });
        ribbon(g, strand, 0.1, way ? pal.hot : pal.bright, 0.9);
      }
      const spear = (k: number) => [at(-0.34 * k), at(0, 0.13 * k), at(0.62 * k), at(0, -0.13 * k)];
      const tall = (k: number) => [at(-0.34 * k), at(0, 0, 0.12 * k), at(0.62 * k), at(0, 0, -0.12 * k)];
      for (const [k, colour] of [
        [1.12, RIM],
        [1, pal.hot],
        [0.74, pal.bright],
        [0.44, pal.core],
      ] as const)
        for (const shape of [spear(k), tall(k)]) g.poly(shape.flatMap((q) => [q.x, q.y])).fill(colour);
      for (const [s, r, way] of [
        [0.08, 0.27, 1],
        [0.5, 0.19, -1],
      ] as const) {
        const ring = Array.from({ length: 18 }, (_, i) => {
          const a = (i / 18) * TAU;
          return at(s, Math.cos(a) * r, Math.sin(a) * r);
        });
        g.poly(ring.flatMap((q) => [q.x, q.y])).stroke({ width: 0.02, color: pal.bright, alpha: 0.85 });
        for (let i = 0; i < 4; i++) {
          const a = way * t * 11 + (i / 4) * TAU;
          const q = at(s, Math.cos(a) * r, Math.sin(a) * r);
          glyph(g, q.x, q.y, 0.045, i, pal.core, 1);
        }
      }
      return;
    }
    if (look.spell === 'triad') {
      const n = this.numberOf(p, t) % 3;
      const own = TRIAD[n]!;
      // Each leaves the hands on its own side and weaves its own way round the true line.
      const settle = Math.max(0, 1 - flown / 1.6);
      const off = (s: number): [number, number] => {
        const u = flown - s;
        const w = Math.sin(u * 1.7 + n * 2.1) * 0.13;
        return n === 1 ? [w * 0.3, w + 0.18 * settle] : [(n ? -1 : 1) * (Math.abs(w) + 0.16 * settle), w * 0.35];
      };
      f.circle(p.x, p.y, 0.3).fill({ color: own.hot, alpha: 0.18 });
      if (n === 0)
        ribbon(
          g,
          path(1.2, 12, (s) => {
            const [a, b] = off(s);
            return [a + Math.sin(s * 9 - t * 10) * 0.06, b];
          }),
          0.24,
          own.hot,
          0.75,
        );
      else if (n === 1)
        for (const way of [-1, 1])
          ribbon(
            g,
            path(1.3, 12, (s) => {
              const [a, b] = off(s);
              return [a, b + way * 0.12 * Math.min(1, s * 2.5)];
            }),
            0.09,
            own.bright,
            0.9,
          );
      else
        for (let i = 1; i <= 5; i++) {
          const s = i * 0.2;
          if (s > flown) break;
          const q = at(s, ...off(s));
          g.circle(q.x, q.y, 0.05 + 0.028 * i).stroke({ width: 0.026, color: own.bright, alpha: 0.95 - i * 0.16 });
        }
      triadOrb(g, at(0, ...off(0)), 0.21, n, t);
      return;
    }
    if (look.spell === 'cataclysm') {
      const r = 0.42;
      glow(0.95, 0.2);
      // It drags dust and light along the floor under it.
      for (const side of [-0.25, 0.25]) {
        const l = Math.min(1.6, flown);
        const tail = { x: p.x - p.dir.x * l, y: p.y - p.dir.y * l };
        inkStroke(f, { x: p.x - p.dir.y * side, y: p.y + p.dir.x * side }, tail, 0.12, 0.35, 0.8, 0);
      }
      for (let i = 0; i < 4; i++)
        ribbon(
          g,
          path(1.9 - 0.2 * i, 12, (s) => [
            Math.sin(s * 4 - t * 12 + i * 1.6) * (0.1 + 0.1 * s),
            (i - 1.5) * 0.14 + Math.cos(s * 5 - t * 9 + i) * 0.06,
          ]),
          0.34 - 0.05 * i,
          [pal.deep, pal.hot, pal.hot, pal.bright][i]!,
          0.8,
        );
      crushedSphere(g, at(0), r, t, pal);
      this.bends.push({ x: p.x, y: p.y, z, radiusM: 0.85, strength: 0.35 });
      return;
    }
    if (look.spell === 'barrage') {
      const n = this.numberOf(p, t);
      // Four ways to trail: a wave, a pair, a zigzag and a line of sparks.
      const kind = n % 4;
      if (kind === 0)
        ribbon(
          g,
          path(1, 10, (s) => [Math.sin(s * 13 - t * 22) * 0.07, 0]),
          0.09,
          pal.hot,
          0.9,
        );
      else if (kind === 1)
        for (const way of [-1, 1])
          ribbon(
            g,
            path(0.9, 8, (s) => [way * 0.09 * Math.sin(s * 3.4), 0]),
            0.05,
            pal.bright,
            0.9,
          );
      else if (kind === 2)
        ribbon(
          g,
          path(1, 9, (s) => [0, (Math.round(s * 8 - 0.01) % 2 ? 1 : -1) * 0.055]),
          0.08,
          pal.bright,
          0.9,
        );
      else
        for (let i = 1; i <= 4; i++) {
          if (i * 0.2 > flown) break;
          g.poly(star(at(i * 0.2), 0.07 - i * 0.011, 0.02, 4, t * 6 + i)).fill({
            color: pal.bright,
            alpha: 1 - i * 0.18,
          });
        }
      dart(g, at(0), 0.11, t * 13 + n, n, pal, true);
      return;
    }
    if (look.spell === 'umbra') {
      f.circle(p.x, p.y, 0.62).fill({ color: VOID, alpha: 0.3 });
      // It pulls a wake out of the floor under it and drags its own dark after it.
      for (const side of [-0.2, 0.2]) {
        const l = Math.min(2, flown);
        const tail = { x: p.x - p.dir.x * l, y: p.y - p.dir.y * l };
        inkStroke(f, { x: p.x - p.dir.y * side, y: p.y + p.dir.x * side }, tail, 0.18, 0.5, 0.9, 0);
      }
      for (let i = 0; i < 6; i++) {
        const way = i % 2 ? 1 : -1;
        ribbon(
          g,
          path(2.3 - 0.22 * i, 13, (s) => [
            way * Math.sin(s * 3.4 - t * 11 + i * 1.3) * (0.08 + 0.13 * s),
            Math.cos(s * 4.1 - t * 8 + i * 2) * (0.1 + 0.08 * s),
          ]),
          i === 5 ? 0.07 : 0.36 - 0.045 * i,
          i === 5 ? pal.bright : i % 3 === 1 ? pal.hot : i % 3 ? pal.deep : VOID,
          i === 5 ? 0.7 : 0.85,
        );
      }
      umbraOrb(g, at(0), 0.34, t, pal);
      this.bends.push({ x: p.x, y: p.y, z, radiusM: 0.75, strength: -0.3 });
      return;
    }
    // The ultimate's star.
    glow(1.1, 0.22);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + t * 3;
      ribbon(
        g,
        path(2.6 - 0.15 * i, 14, (s) => [
          Math.cos(a - s * 2.4) * 0.22 * (1 + s * 0.3),
          Math.sin(a - s * 2.4) * 0.22 * (1 + s * 0.3),
        ]),
        0.2,
        i % 2 ? pal.bright : pal.hot,
        0.8,
      );
    }
    celestialStar(g, at(0), 0.36, t, pal);
    this.bends.push({ x: p.x, y: p.y, z, radiusM: 0.95, strength: 0.3 });
  }

  /**
   * Arcane Rift's beam: a narrow braid of light out of the circle's middle, inside rings that run down it. Its full reach across is a soft band with two
   * bright edges on the floor, so whoever stands in it is seen through it.
   */
  beam(f: Graphics, g: Graphics, P: Project, b: Beam, d: BeamDelivery, pal: Palette, t: number): void {
    const amount = clamp01(Math.min(b.ageS / 0.12, (d.durationS - b.ageS) / 0.2));
    const long = Math.hypot(b.to.x - b.from.x, b.to.y - b.from.y);
    const start = Math.min(0.75, long * 0.5);
    const run = long - start;
    if (run < 0.05 || amount <= 0) return;
    const half = d.widthM / 2;
    const floorAt = (s: number, side: number): number[] => [
      b.from.x + b.dir.x * s - b.dir.y * side,
      b.from.y + b.dir.y * s + b.dir.x * side,
    ];
    const at = (s: number, side = 0, up = 0): Pt => {
      const [x, y] = floorAt(s, side);
      return P(x!, y!, 1 + up);
    };
    f.poly([...floorAt(start, -half), ...floorAt(long, -half), ...floorAt(long, half), ...floorAt(start, half)]).fill({
      color: pal.hot,
      alpha: 0.16 * amount,
    });
    for (const side of [-half, half]) {
      const [x0, y0] = floorAt(start, side);
      const [x1, y1] = floorAt(long, side);
      f.moveTo(x0!, y0!)
        .lineTo(x1!, y1!)
        .stroke({ width: 0.03, color: pal.bright, alpha: 0.6 * amount });
    }
    // Strands plaited round the middle, each a run of points with its own turn.
    const strand = (phase: number, wide: number, width: number, colour: number, alpha: number) => {
      const n = Math.max(6, Math.round(run * 4));
      const first = at(start);
      g.moveTo(first.x, first.y);
      for (let i = 1; i <= n; i++) {
        const u = i / n;
        const a = phase + u * run * 2.6 - t * 17;
        const w = wide * Math.min(1, u * 5) * amount;
        const q = at(start + u * run, Math.cos(a) * w, Math.sin(a) * w);
        g.lineTo(q.x, q.y);
      }
      g.stroke({ width: width * amount, color: colour, alpha, cap: 'round', join: 'round' });
    };
    strand(0, 0.2, 0.09, pal.hot, 0.85);
    strand(Math.PI, 0.2, 0.09, pal.hot, 0.85);
    strand(Math.PI / 2, 0.02, 0.17, pal.bright, 0.8);
    strand(Math.PI / 2, 0.02, 0.07, pal.core, 1);
    strand(1.1, 0.3, 0.025, pal.core, 0.9);
    // Rings with a symbol on each, running from the circle to where it ends.
    const rings = Math.max(2, Math.round(run / 1.3));
    for (let i = 0; i < rings; i++) {
      const u = (i / rings + t * 1.3) % 1;
      const r = (0.24 + 0.14 * u) * amount;
      const ring = Array.from({ length: 16 }, (_, n) => {
        const a = (n / 16) * TAU;
        return at(start + u * run, Math.cos(a) * r, Math.sin(a) * r);
      });
      g.poly(ring.flatMap((q) => [q.x, q.y])).stroke({
        width: 0.028,
        color: pal.bright,
        alpha: amount * (1 - u * 0.5),
      });
      const q = at(start + u * run, 0, r);
      glyph(g, q.x, q.y, 0.06, i, pal.core, amount);
    }
    const end = at(long);
    g.poly(star(end, 0.4 * amount * (0.85 + 0.15 * Math.sin(t * 31)), 0.12, 7, t * 6, 0.6)).fill({
      color: pal.bright,
      alpha: 0.9,
    });
    g.circle(end.x, end.y, 0.1 * amount).fill(pal.core);
  }

  /** Every burst, and the sign it left on the floor. */
  draw(f: Graphics, g: Graphics, P: Project): void {
    for (const b of this.bursts) {
      const mark = 1 - b.ageS / MARK_S[b.spell];
      if (mark > 0) this.sign(f, b, mark);
      const k = b.ageS / BURST_S[b.spell];
      if (k < 1) this.burst(f, g, P, b, k);
    }
  }

  /** What stays on the floor: a different sign for each spell, fading. */
  private sign(f: Graphics, b: Burst, left: number): void {
    const { x, y, pal } = b;
    const a = Math.min(1, left * 1.6);
    const ring = (r: number, w: number, colour: number, alpha: number) =>
      f.circle(x, y, r).stroke({ width: w, color: colour, alpha });
    if (b.spell === 'bolt') {
      f.circle(x, y, 0.3).fill({ color: RIM, alpha: 0.28 * a });
      ring(0.34, 0.03, pal.hot, 0.6 * a);
      f.poly(star({ x, y }, 0.34, 0.17, 3, b.seed)).stroke({ width: 0.025, color: pal.bright, alpha: 0.6 * a });
    } else if (b.spell === 'triad') {
      ribbon(f, arc({ x, y }, 0.24, 1, 0, b.seed, 4.4, 12), 0.12, pal.deep, 0.6 * a);
      ribbon(f, arc({ x, y }, 0.24, 1, 0, b.seed, 4.4, 12), 0.05, pal.hot, 0.7 * a);
    } else if (b.spell === 'barrage') f.circle(x, y, 0.09).fill({ color: RIM, alpha: 0.35 * a });
    else if (b.spell === 'cataclysm') {
      const rnd = seeded(b.seed, 3);
      f.circle(x, y, b.r * 0.42).fill({ color: RIM, alpha: 0.3 * a });
      for (let i = 0; i < 11; i++) {
        const t0 = (i / 11) * TAU + rnd() * 0.4;
        const t1 = t0 + (rnd() - 0.5) * 0.5;
        const far = b.r * (0.45 + rnd() * 0.4);
        const m = { x: x + Math.cos(t0) * far * 0.5, y: y + Math.sin(t0) * far * 0.5 };
        const e = { x: x + Math.cos(t1) * far, y: y + Math.sin(t1) * far };
        inkStroke(f, { x, y }, m, 0.1, 0.8 * a, 0.7, 0.7);
        inkStroke(f, m, e, 0.07, 0.8 * a, 0.9, 0);
        // The cracks glow, then cool.
        const heat = clamp01(left * 2 - 0.9);
        if (heat > 0) f.moveTo(m.x, m.y).lineTo(e.x, e.y).stroke({ width: 0.03, color: pal.hot, alpha: heat });
      }
    } else if (b.spell === 'umbra') {
      // A stain that creeps back into itself, with no glow in it.
      const rnd = seeded(b.seed, 5);
      const phase = rnd() * TAU;
      for (const [size, dark] of [
        [0.62, 0.3],
        [0.44, 0.35],
      ] as const) {
        const blot: number[] = [];
        for (let i = 0; i < 40; i++) {
          const at0 = (i / 40) * TAU;
          const lobes = 1 + 0.1 * Math.sin(at0 * 4 + phase) + 0.07 * Math.sin(at0 * 9 - phase * 2);
          const d = b.r * size * lobes * (0.35 + 0.65 * left);
          blot.push(x + Math.cos(at0) * d, y + Math.sin(at0) * d);
        }
        f.poly(blot).fill({ color: VOID, alpha: dark * a });
      }
    } else if (b.spell === 'celestial') {
      ring(b.r * 0.5, 0.05, pal.hot, 0.6 * a);
      ring(b.r * 0.4, 0.025, pal.bright, 0.6 * a);
      f.poly(star({ x, y }, b.r * 0.5, b.r * 0.21, 4, 0.4)).stroke({
        width: 0.035,
        color: pal.bright,
        alpha: 0.65 * a,
      });
      for (let i = 0; i < 8; i++) {
        const t0 = (i / 8) * TAU;
        glyph(f, x + Math.cos(t0) * b.r * 0.45, y + Math.sin(t0) * b.r * 0.45, 0.09, i, pal.core, 0.7 * a);
      }
    }
  }

  private burst(f: Graphics, g: Graphics, P: Project, b: Burst, k: number): void {
    const { pal } = b;
    const c = P(b.x, b.y, b.z);
    const out = easeOut(k);
    const fade = 1 - k;
    const rnd = seeded(b.seed, 11);
    const wave = (from: number, r: number, w: number, colour: number) => {
      const u = (k - from) / (1 - from);
      if (u <= 0 || u >= 1) return;
      f.circle(b.x, b.y, r * easeOut(u)).stroke({ width: w * (1 - u) + 0.015, color: colour, alpha: 1 - u });
    };
    const flash = (untilK: number, r: number, points: number) => {
      const u = k / untilK;
      if (u >= 1) return;
      g.poly(star(c, r * (1.1 - 0.7 * u), r * 0.24 * (1 - u), points, b.seed * 1.3, 0.6)).fill(pal.bright);
      g.poly(star(c, r * (0.7 - 0.5 * u), r * 0.18 * (1 - u), points, b.seed * 1.3, 0.6)).fill(pal.core);
    };
    if (b.spell === 'bolt') {
      // Fragments and symbols fly out, then hang and drift up; one ripple stands in the air, one runs over the floor.
      g.ellipse(c.x, c.y, b.r * 0.75 * out, b.r * 0.6 * out).stroke({
        width: 0.07 * fade + 0.01,
        color: pal.bright,
        alpha: fade,
      });
      wave(0, b.r, 0.09, pal.hot);
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU + rnd();
        const d = (0.3 + 0.55 * rnd()) * b.r * easeOut(Math.min(1, k * 2.2));
        const q = { x: c.x + Math.cos(a) * d, y: c.y + Math.sin(a) * d * 0.8 - 0.35 * k * k };
        if (i % 3 === 0) glyph(g, q.x, q.y, 0.06, i, pal.core, fade);
        else splinter(g, q, 0.05 + 0.05 * rnd(), a + k * 4, pal, fade);
      }
      flash(0.24, 0.62, 6);
    } else if (b.spell === 'triad') {
      // The swirl lets go: its arms unwind outwards.
      const way = b.seed % 3 === 1 ? -1 : 1;
      const arms = 3 + (b.seed % 3);
      for (let i = 0; i < arms; i++) {
        const pts = Array.from({ length: 8 }, (_, n) => {
          const a = (i / arms) * TAU + way * (k * 2.4 - n * 0.24);
          const d = b.r * out * (1 - n * 0.09);
          return { x: c.x + Math.cos(a) * d, y: c.y + Math.sin(a) * d * 0.85 };
        });
        ribbon(g, pts, 0.15 * fade, i % 2 ? pal.bright : pal.hot, 0.95 * fade + 0.05);
      }
      wave(0, b.r * 0.9, 0.06, pal.hot);
      flash(0.28, 0.34, 4);
    } else if (b.spell === 'barrage') {
      g.poly(star(c, b.r * (0.5 + 0.6 * out), 0.05 * fade + 0.005, 4, b.seed + k)).fill({
        color: pal.bright,
        alpha: fade,
      });
      for (let i = 0; i < 4; i++) {
        const a = b.seed + (i / 4) * TAU + 0.78;
        g.circle(c.x + Math.cos(a) * b.r * out, c.y + Math.sin(a) * b.r * out, 0.03 * fade + 0.005).fill(pal.core);
      }
      g.circle(c.x, c.y, 0.08 * fade).fill(pal.core);
    } else if (b.spell === 'rift') {
      g.poly(
        arc(c, b.r * (0.4 + out), 0.6, b.seed, 0, TAU * 0.9, 14).flatMap((q) => [q.x, q.y]),
        false,
      ).stroke({
        width: 0.05 * fade,
        color: pal.bright,
        alpha: fade,
      });
      for (let i = 0; i < 3; i++) {
        const a = b.seed * 2 + (i / 3) * TAU;
        splinter(g, { x: c.x + Math.cos(a) * b.r * out, y: c.y + Math.sin(a) * b.r * out }, 0.05, a, pal, fade);
      }
    } else if (b.spell === 'cataclysm') {
      wave(0.04, b.r, 0.34, pal.hot);
      wave(0.14, b.r * 0.94, 0.2, pal.bright);
      wave(0.28, b.r * 0.86, 0.12, pal.core);
      this.torn(f, b, k);
      this.stones(g, P, b, k, 13, 2.6);
      if (k < 0.5) this.bends.push({ ...b, radiusM: 0.4 + b.r * 1.2 * easeOut(k * 2), strength: 1 - k * 2 });
      flash(0.2, 1.05, 9);
    } else if (b.spell === 'umbra') {
      const IN = 0.2;
      if (k < IN) {
        // First it swallows: everything near is dragged into it.
        const u = k / IN;
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * TAU + rnd();
          const d = b.r * (1 - u) * (0.8 + 0.4 * rnd());
          const streak = Array.from({ length: 5 }, (_, n) => ({
            x: c.x + Math.cos(a + n * 0.12) * (d + n * 0.1),
            y: c.y + Math.sin(a + n * 0.12) * (d + n * 0.1) * 0.75,
          }));
          ribbon(g, streak, 0.12, i % 3 ? VOID : pal.bright, 0.9 * u);
        }
        umbraOrb(g, c, 0.4 - 0.22 * u, k * 9, pal);
        this.bends.push({ ...b, radiusM: 0.4 + b.r * 0.6 * (1 - u), strength: -0.7 * u });
      } else {
        // Then it all comes out at once: arms of dark curling as they thin, one violet edge racing ahead of them.
        const u = (k - IN) / (1 - IN);
        const far = b.r * 1.15 * easeOut(u);
        wave(IN + 0.05, b.r, 0.07, pal.bright);
        for (let i = 0; i < 13; i++) {
          const a = (i / 13) * TAU + rnd() * 0.4;
          const long = 0.6 + 0.5 * rnd();
          const curl = (i % 2 ? 1 : -1) * (0.5 + rnd() * 0.5);
          const arm = Array.from({ length: 9 }, (_, n) => {
            const v = n / 8;
            const d = far * (1 - v * 0.75) * long;
            return { x: c.x + Math.cos(a - v * curl) * d, y: c.y + Math.sin(a - v * curl) * d * 0.75 - 0.25 * u * v };
          }).reverse();
          crescent(
            g,
            arm,
            0.36 * (1 - u) + 0.02,
            i % 4 === 1 ? pal.hot : i % 4 === 3 ? pal.deep : VOID,
            0.95 * (1 - u * u),
          );
          if (i % 4 === 0) crescent(g, arm, 0.08 * (1 - u), pal.bright, 0.9 * (1 - u));
        }
        this.stones(g, P, b, k, 7, 2.4);
        if (u < 0.5) this.bends.push({ ...b, radiusM: 0.4 + b.r * easeOut(u * 2), strength: 0.8 * (1 - u * 2) });
      }
    } else {
      wave(0, b.r, 0.4, pal.hot);
      wave(0.12, b.r * 0.97, 0.22, pal.bright);
      wave(0.26, b.r * 0.9, 0.12, pal.core);
      wave(0.4, b.r * 0.8, 0.08, pal.bright);
      // A pillar of light that thins to a thread, and symbols climbing round it.
      const thin = Math.max(0, 1 - k / 0.32);
      if (thin > 0) {
        const base = P(b.x, b.y, 0);
        for (const [w, colour, alpha] of [
          [0.36, pal.hot, 0.3],
          [0.2, pal.bright, 0.55],
          [0.08, pal.core, 0.95],
        ] as const)
          g.poly([
            base.x - w * thin,
            base.y,
            base.x + w * thin,
            base.y,
            base.x + w * thin * 0.4,
            base.y - 3.6,
            base.x - w * thin * 0.4,
            base.y - 3.6,
          ]).fill({
            color: colour,
            alpha,
          });
      }
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU + k * 1.6;
        const q = P(b.x + Math.cos(a) * b.r * 0.62 * out, b.y + Math.sin(a) * b.r * 0.62 * out, 0.1 + 1.5 * k);
        glyph(g, q.x, q.y, 0.09, i, i % 2 ? pal.core : pal.bright, fade);
      }
      this.stones(g, P, b, k, 10, 3.2);
      if (k < 0.45) this.bends.push({ ...b, radiusM: 0.5 + b.r * 1.15 * easeOut(k / 0.45), strength: 1 - k / 0.45 });
      flash(0.16, 1.5, 12);
    }
  }

  /** A torn edge racing out over the floor, on the floor layer so it never hides anyone. */
  private torn(f: Graphics, b: Burst, k: number): void {
    const u = Math.min(1, k * 2.2);
    if (u >= 1) return;
    const r = b.r * easeOut(u);
    const pts: number[] = [];
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * TAU;
      const d = r * (i % 2 ? 0.8 : 1);
      pts.push(b.x + Math.cos(a) * d, b.y + Math.sin(a) * d);
    }
    f.poly(pts).fill({ color: b.pal.deep, alpha: 0.4 * (1 - u) });
    f.poly(pts).stroke({ width: 0.04, color: b.pal.bright, alpha: 1 - u, join: 'round' });
  }

  /** Splinters thrown up and out, falling back to the floor. */
  private stones(g: Graphics, P: Project, b: Burst, k: number, count: number, speed: number): void {
    const s = k * BURST_S[b.spell];
    const rnd = seeded(b.seed, 23);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + rnd() * 0.5;
      const v = speed * (0.45 + 0.55 * rnd());
      const up = 2.2 + 2.6 * rnd();
      const z = b.z + up * s - 4.6 * s * s;
      if (z < 0) continue;
      const q = P(b.x + Math.cos(a) * v * s, b.y + Math.sin(a) * v * s, z);
      splinter(g, q, 0.07 + 0.06 * rnd(), a + s * 9, b.pal, 1 - k * 0.7);
    }
  }
}
