/**
 * The Sorcerer's set pieces (owner, 24/12/2026): the circle of light Arcane Rift fires through, and the sphere
 * Celestial Annihilation gathers above him. Presentation only: none of it decides a hit.
 */
import type { Graphics } from 'pixi.js';
import type { MagicLook } from '../abilities/ability-def';

type Palette = MagicLook['palette'];
type Project = (x: number, y: number, z: number) => { x: number; y: number };

export interface RiftCircle {
  readonly x: number;
  readonly y: number;
  readonly dirX: number;
  readonly dirY: number;
  /** 0 → 1 as it opens. */
  readonly open: number;
  readonly radiusM: number;
  readonly palette: Palette;
}

export interface SkyOrb {
  readonly x: number;
  readonly y: number;
  /** 0 → 1 through the wind-up. */
  readonly progress: number;
  readonly orb: NonNullable<MagicLook['skyOrb']>;
  readonly palette: Palette;
}

/** How far in front of the caster the rift stands, and how high its centre is (metres). */
const RIFT_AHEAD_M = 0.75;
const RIFT_HEIGHT_M = 0.95;
/** The share of the wind-up spent growing the sphere; the rest draws it down and crushes it. */
const FORM_UNTIL = 0.55;

/** A small angular symbol, different for each `n`, centred on (x, y). */
export function glyph(g: Graphics, x: number, y: number, s: number, n: number, colour: number, alpha: number): void {
  const k = n % 3;
  if (k === 0) g.poly([x, y - s, x + s * 0.8, y + s * 0.6, x - s * 0.8, y + s * 0.6]);
  else if (k === 1) g.poly([x, y - s, x + s * 0.7, y, x, y + s, x - s * 0.7, y]);
  else
    g.moveTo(x - s, y - s)
      .lineTo(x + s, y + s)
      .moveTo(x + s, y - s)
      .lineTo(x - s * 0.2, y + s * 0.2);
  g.stroke({ width: s * 0.35, color: colour, alpha });
}

/** The rift: an upright circle facing down the beam, with a gilt outer ring, turning symbols and a swirl inside. */
export function drawRiftCircle(g: Graphics, P: Project, c: RiftCircle, t: number): void {
  const cx = c.x + c.dirX * RIFT_AHEAD_M;
  const cy = c.y + c.dirY * RIFT_AHEAD_M;
  const radius = c.radiusM * c.open;
  if (radius <= 0.02) return;
  const at = (a: number, k: number) =>
    P(
      cx - c.dirY * Math.cos(a) * radius * k,
      cy + c.dirX * Math.cos(a) * radius * k,
      RIFT_HEIGHT_M + Math.sin(a) * radius * k,
    );
  const ring = (k: number): number[] => {
    const pts: number[] = [];
    for (let i = 0; i < 28; i++) {
      const q = at((i / 28) * Math.PI * 2, k);
      pts.push(q.x, q.y);
    }
    return pts;
  };
  g.poly(ring(1)).fill({ color: c.palette.deep, alpha: 0.6 * c.open });
  g.poly(ring(1.18)).stroke({ width: 0.035, color: 0xe0b552, alpha: 0.9 * c.open });
  g.poly(ring(1)).stroke({ width: 0.07, color: c.palette.hot, alpha: c.open });
  g.poly(ring(0.62)).stroke({ width: 0.025, color: c.palette.bright, alpha: 0.8 * c.open });
  for (let arm = 0; arm < 3; arm++) {
    const base = t * 4 + (arm / 3) * Math.PI * 2;
    const start = at(base, 0.9);
    g.moveTo(start.x, start.y);
    for (let i = 1; i <= 8; i++) {
      const q = at(base + i * 0.32, 0.9 * (1 - i / 9));
      g.lineTo(q.x, q.y);
    }
    g.stroke({ width: 0.03, color: c.palette.core, alpha: 0.75 * c.open });
  }
  for (let i = 0; i < 8; i++) {
    const q = at(-t * 1.6 + (i / 8) * Math.PI * 2, 1.09);
    glyph(g, q.x, q.y, 0.045, i, c.palette.core, c.open);
  }
}

/** The body of the sphere: flares torn off a dark-edged rim, bands of light turning at their own speeds, and a heart that takes it over as it is crushed. */
function sunBall(g: Graphics, c: { x: number; y: number }, r: number, t: number, crushed: number, pal: Palette): void {
  g.circle(c.x, c.y, r * 1.5).fill({ color: pal.hot, alpha: 0.13 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + t * 0.7;
    const long = 1.2 + 0.18 * Math.sin(t * 5 + i * 2.3);
    const p = (k: number, d: number): number[] => [c.x + Math.cos(a + k) * r * d, c.y + Math.sin(a + k) * r * d];
    g.poly([...p(-0.2, 0.95), ...p(0.12, 1.07), ...p(0.34, long), ...p(0.2, 0.95)]).fill({
      color: pal.hot,
      alpha: 0.85,
    });
  }
  g.circle(c.x, c.y, r).fill(pal.hot).stroke({ width: 0.03, color: pal.deep });
  // Bands across the ball, each a lens-shaped streak that slides round it.
  for (let i = 0; i < 7; i++) {
    const turn = 0.45 + (i % 2) * 0.12;
    const [ct, st] = [Math.cos(turn), Math.sin(turn)];
    const v = -0.78 + i * 0.26;
    const half = Math.sqrt(1 - v * v) * 0.96;
    const slide = Math.sin(t * (1.1 + i * 0.23) + i * 1.9) * half * 0.35;
    const p = (x: number, y: number): number[] => [c.x + (x * ct - y * st) * r, c.y + (x * st + y * ct) * r];
    const [a, b] = [Math.max(-half, slide - half * 0.75), Math.min(half, slide + half * 0.75)];
    g.poly([...p(a, v), ...p((a + b) / 2, v - 0.1), ...p(b, v), ...p((a + b) / 2, v + 0.07)]).fill({
      color: i % 3 === 1 ? pal.core : pal.bright,
      alpha: 0.9,
    });
  }
  const heart = 0.34 + 0.42 * crushed + 0.03 * Math.sin(t * 9);
  g.circle(c.x, c.y, r * heart * 1.25).fill({ color: pal.bright, alpha: 0.8 });
  g.circle(c.x, c.y, r * heart).fill(pal.core);
}

/**
 * The annihilation sphere: it swells high above him inside two turning rings of symbols while motes spiral in, then is drawn down between his hands,
 * shrinking and whitening as it is crushed. A circle of symbols on the floor under him warns of it from the first moment.
 */
export function drawSkyOrb(
  floor: Graphics,
  g: Graphics,
  P: Project,
  s: SkyOrb,
  t: number,
): { x: number; y: number; r: number } {
  const form = Math.min(1, s.progress / FORM_UNTIL);
  const pull = Math.max(0, (s.progress - FORM_UNTIL) / (1 - FORM_UNTIL));
  const ease = pull * pull * (3 - 2 * pull);
  const pal = s.palette;
  const radius = s.orb.radiusM * (0.2 + 0.8 * form) * (1 - 0.68 * ease);
  const height = s.orb.heightM + (1.5 - s.orb.heightM) * ease;
  const c = P(s.x, s.y, height);

  // The warning on the floor: two rings and symbols that turn faster as it nears.
  const spin = t * (1 + 3 * s.progress);
  for (const [k, w] of [
    [1.5, 0.05],
    [1.05, 0.03],
  ] as const) {
    floor.circle(s.x, s.y, k).stroke({ width: w, color: pal.bright, alpha: 0.3 + 0.5 * form });
  }
  for (let i = 0; i < 9; i++) {
    const a = spin + (i / 9) * Math.PI * 2;
    glyph(floor, s.x + Math.cos(a) * 1.28, s.y + Math.sin(a) * 1.28, 0.08, i, pal.core, 0.4 + 0.5 * form);
  }

  sunBall(g, c, radius, t, ease, pal);

  // Motes spiralling into the sphere.
  for (let i = 0; i < 26; i++) {
    const k = 1 - ((t * 0.9 + i * 0.137) % 1);
    const a = i * 2.4 + t * 3 + k * 4;
    const d = radius * (1 + 2.4 * k);
    g.circle(c.x + Math.cos(a) * d, c.y + Math.sin(a) * d * 0.7, 0.018 + 0.03 * (1 - k)).fill({
      color: i % 2 ? pal.core : pal.bright,
      alpha: 0.9 * (1 - k * 0.6),
    });
  }

  // Two tilted orbits of symbols.
  for (const [k, tilt, way] of [
    [1.7, 0.34, 1],
    [2.15, -0.5, -1],
  ] as const) {
    const rr = radius * k;
    const pt = (a: number) => ({
      x: c.x + Math.cos(a) * rr * Math.cos(tilt) - Math.sin(a) * rr * 0.34 * Math.sin(tilt),
      y: c.y + Math.cos(a) * rr * Math.sin(tilt) + Math.sin(a) * rr * 0.34 * Math.cos(tilt),
    });
    const pts: number[] = [];
    for (let i = 0; i < 28; i++) {
      const q = pt((i / 28) * Math.PI * 2);
      pts.push(q.x, q.y);
    }
    g.poly(pts).stroke({ width: 0.022, color: pal.bright, alpha: 0.6 });
    for (let i = 0; i < 6; i++) {
      const q = pt(way * t * 2.2 + (i / 6) * Math.PI * 2);
      glyph(g, q.x, q.y, 0.05 + radius * 0.06, i, pal.core, 0.95);
    }
  }
  return { ...c, r: radius };
}
