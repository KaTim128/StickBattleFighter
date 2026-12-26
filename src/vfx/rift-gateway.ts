import type { Graphics } from 'pixi.js';
import { iso } from '../rendering/projection';

/**
 * The one look of every portal Riftwalker opens (TD-391; for all of them since TD-460): a torn textured rim, turning dimensional rings, a well that goes
 * down in layers, spiralling energy and motes drawn into the middle. Nothing here allocates per point.
 */
export interface PortalTones {
  readonly deep: number;
  readonly abyss: number;
  readonly blue: number;
  readonly cyan: number;
  readonly white: number;
}
export const RIFT_TONES: PortalTones = {
  deep: 0x04204f,
  abyss: 0x010818,
  blue: 0x1668ff,
  cyan: 0x22e6ff,
  white: 0xeaffff,
};
const { cyan: CYAN, white: WHITE } = RIFT_TONES;
/** The lines are drawn for a portal this big (metres) and thin or thicken with it. */
const MADE_FOR_M = 0.78;
const TAU = Math.PI * 2;

/** A fixed raggedness round the rim, so the edge is torn the same way every frame. */
const tear = (i: number): number => 0.6 * Math.sin(i * 7.13) + 0.4 * Math.sin(i * 3.71 + 1.7);

function ragged(g: Graphics, x: number, y: number, r: number, depth: number, turn: number, timeS: number): void {
  const n = 40;
  for (let i = 0; i <= n; i++) {
    const k = i % n;
    const a = (k / n) * TAU + turn;
    const s = r * (1 + depth * tear(k) + depth * 0.45 * Math.sin(k * 2.2 + timeS * 9));
    const px = x + Math.cos(a) * s;
    const py = y + Math.sin(a) * s;
    if (i === 0) g.moveTo(px, py);
    else g.lineTo(px, py);
  }
}

function arc(g: Graphics, x: number, y: number, r: number, from: number, sweep: number): void {
  const n = 10;
  g.moveTo(x + Math.cos(from) * r, y + Math.sin(from) * r);
  for (let i = 1; i <= n; i++) {
    const a = from + (sweep * i) / n;
    g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
}

export interface PortalLook {
  /** 0..1: how solid it is (it fades in as he comes out). Default 1. */
  readonly alpha?: number;
  /** 0..1: brighter as something is about to come through. */
  readonly hot?: number;
  readonly tones?: PortalTones;
  /** The energy turns outward instead of in. */
  readonly pours?: boolean;
}

/**
 * One portal centred on (x, y), `rx` by `ry`: a circle on the floor layer (which is projected), an ellipse for one that stands up or hangs overhead.
 * `open` is its size; past 1 it springs a little beyond it, and it seals by shrinking to nothing.
 */
export function drawPortal(
  g: Graphics,
  x: number,
  y: number,
  rx: number,
  ry: number,
  open: number,
  timeS: number,
  look: PortalLook = {},
): void {
  const { alpha = 1, hot = 0, tones = RIFT_TONES, pours = false } = look;
  if (open <= 0 || alpha <= 0) return;
  // Drawn as a circle of its height, squeezed to its width, then set in place (each step applies after the last, so the squeeze comes first).
  g.save();
  g.scaleTransform(rx / ry, 1);
  g.translateTransform(x, y);
  swirl(g, ry * open, open, pours ? -timeS : timeS, timeS, alpha, hot, tones, Math.sqrt(rx * ry) / MADE_FOR_M);
  g.restore();
}

function swirl(
  g: Graphics,
  r: number,
  k: number,
  timeS: number,
  clockS: number,
  alpha: number,
  hot: number,
  { deep: DEEP, abyss: ABYSS, blue: BLUE, cyan: CYAN, white: WHITE }: PortalTones,
  size: number,
): void {
  const [x, y] = [0, 0];
  // The last sliver thins out as well as shrinking, so it seals without a pop.
  const a = alpha * Math.min(1, k * 4);
  const line = Math.min(1, k * 2) * Math.max(0.6, Math.min(1.5, size));

  // Light spilling onto the floor round it.
  for (let i = 3; i > 0; i--) g.circle(x, y, r * (1 + i * 0.14)).fill({ color: CYAN, alpha: a * (0.035 + 0.02 * hot) });
  // The torn edge: a dark lip, then a bright broken rim over it.
  ragged(g, x, y, r * 1.1, 0.07, timeS * 0.25, timeS);
  g.fill({ color: DEEP, alpha: a * 0.95 });
  ragged(g, x, y, r * 1.06, 0.06, timeS * 0.25, timeS);
  g.stroke({ width: 0.05 * line, color: CYAN, alpha: a, join: 'round' });
  ragged(g, x, y, r * 0.98, 0.045, -timeS * 0.4, timeS);
  g.stroke({ width: 0.02 * line, color: WHITE, alpha: a * 0.6, join: 'round' });

  // The well: darker and narrower ring by ring, each set a little lower on screen so it reads as going down.
  for (let i = 0; i < 6; i++) {
    const u = i / 5;
    const sink = r * 0.16 * u;
    const cx = x + sink;
    const cy = y + sink;
    g.circle(cx, cy, r * (0.94 - u * 0.68)).fill({ color: i < 2 ? DEEP : ABYSS, alpha: a * (0.55 + u * 0.4) });
    g.circle(cx, cy, r * (0.94 - u * 0.68)).stroke({
      width: 0.018 * line,
      color: i % 2 === 0 ? BLUE : CYAN,
      alpha: a * (0.55 - u * 0.4),
    });
  }

  // Dimensional rings in broken arcs, turning against each other.
  for (let ring = 0; ring < 4; ring++) {
    const rr = r * (0.86 - ring * 0.17);
    const spin = timeS * (1.6 + ring * 0.7) * (ring % 2 === 0 ? 1 : -1);
    const pieces = 3 + ring;
    for (let i = 0; i < pieces; i++) {
      arc(g, x, y, rr, spin + (i / pieces) * TAU, (TAU / pieces) * 0.62);
      g.stroke({
        width: (0.038 - ring * 0.006) * line,
        color: ring % 2 === 0 ? CYAN : BLUE,
        alpha: a * 0.85,
        cap: 'round',
      });
    }
  }
  // Marks round the edge.
  for (let i = 0; i < 16; i++) {
    const t = (i / 16) * TAU - timeS * 0.6;
    const long = i % 4 === 0 ? 1.3 : 1.22;
    g.moveTo(x + Math.cos(t) * r * 1.15, y + Math.sin(t) * r * 1.15)
      .lineTo(x + Math.cos(t + 0.05) * r * long, y + Math.sin(t + 0.05) * r * long)
      .stroke({ width: 0.028 * line, color: CYAN, alpha: a * 0.65, cap: 'round' });
  }

  // The swirl: arms of energy that thin as they wind into the middle, bending as they go.
  for (let arm = 0; arm < 5; arm++) {
    const start = timeS * 4 + (arm / 5) * TAU;
    let px = x + Math.cos(start) * r * 0.9;
    let py = y + Math.sin(start) * r * 0.9;
    for (let i = 1; i <= 9; i++) {
      const u = i / 9;
      const t = start + u * 3 + Math.sin(u * 9 - timeS * 7 + arm) * 0.14;
      const rr = r * (0.9 - u * 0.82);
      const nx = x + Math.cos(t) * rr;
      const ny = y + Math.sin(t) * rr;
      g.moveTo(px, py)
        .lineTo(nx, ny)
        .stroke({
          width: 0.075 * (1 - u * 0.85) * line,
          color: arm % 2 === 0 ? CYAN : BLUE,
          alpha: a * (0.9 - u * 0.35),
          cap: 'round',
        });
      px = nx;
      py = ny;
    }
  }

  // Motes pulled in from outside, leaving short tails.
  for (let i = 0; i < 22; i++) {
    const u = (((timeS * (0.7 + (i % 5) * 0.09) + i * 0.618) % 1) + 1) % 1;
    const t = i * 2.39996 + u * 2.6;
    const rr = r * (1.55 - u * 1.48);
    const back = t - 0.22;
    const far = rr + r * 0.14;
    g.moveTo(x + Math.cos(back) * far, y + Math.sin(back) * far)
      .lineTo(x + Math.cos(t) * rr, y + Math.sin(t) * rr)
      .stroke({ width: 0.022 * line, color: CYAN, alpha: a * 0.6 * Math.min(1, u * 4), cap: 'round' });
    g.circle(x + Math.cos(t) * rr, y + Math.sin(t) * rr, 0.026 * (1 - u * 0.5) * line).fill({
      color: WHITE,
      alpha: a * Math.min(1, u * 4),
    });
  }

  // The bright heart of it.
  g.circle(x + r * 0.16, y + r * 0.16, r * 0.17).fill({ color: BLUE, alpha: a * 0.45 });
  g.circle(x + r * 0.16, y + r * 0.16, r * (0.07 + 0.015 * Math.sin(timeS * 11))).fill({
    color: WHITE,
    alpha: a * (0.7 + 0.3 * hot),
  });
}

/**
 * The near side of the rim and the light rising off it, on a layer in front of whoever is in the gateway, so a body goes down into it (and comes up
 * out of it) rather than being cut off by a flat line.
 */
export function drawGatewayFront(
  g: Graphics,
  x: number,
  y: number,
  radiusM: number,
  open: number,
  timeS: number,
  alpha: number,
): void {
  const k = Math.max(0, Math.min(1, open));
  if (k <= 0 || alpha <= 0) return;
  const r = radiusM * k;
  const a = alpha * Math.min(1, k * 4);
  // The half of the circle nearer the camera runs from -45° to 135° on the floor.
  for (let pass = 0; pass < 2; pass++) {
    const rr = pass === 0 ? r * 0.62 : r * 0.44;
    for (let i = 0; i <= 16; i++) {
      const t = -Math.PI / 4 + (i / 16) * Math.PI;
      const wave = 1 + 0.06 * Math.sin(i * 1.9 + timeS * 10 + pass * 2);
      const p = iso(x + Math.cos(t) * rr * wave, y + Math.sin(t) * rr * wave);
      if (i === 0) g.moveTo(p.x, p.y);
      else g.lineTo(p.x, p.y);
    }
    g.stroke({
      width: pass === 0 ? 0.05 : 0.025,
      color: pass === 0 ? CYAN : WHITE,
      alpha: a * (pass === 0 ? 0.8 : 0.55),
      cap: 'round',
    });
  }
  for (let i = 0; i < 10; i++) {
    const u = (timeS * 1.3 + i * 0.37) % 1;
    const t = i * 2.39996 + timeS * 1.5;
    const rr = r * 0.6 * (1 - u * 0.8);
    const p = iso(x + Math.cos(t) * rr, y + Math.sin(t) * rr, 0.75 * (1 - u));
    g.circle(p.x, p.y, 0.025 * k).fill({ color: i % 3 === 0 ? WHITE : CYAN, alpha: a * Math.sin(u * Math.PI) });
  }
}
