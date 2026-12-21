import { SECONDARY_MOTION } from '../data/combat/secondary-motion';

/**
 * A spring-driven offset (owner, 11/12/2026): a ponytail or a chest that lags behind the body and settles. The spring is integrated in fixed
 * sub-steps, so the motion is the same at 30, 60 or 144 frames a second, and every offset is clamped so a part can never swing through the body
 * or off the figure. Pure maths with no drawing, so it can be tested on its own.
 */
export interface SpringState {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export const SUBSTEP_S = 1 / 120;
/** A frame longer than this (a paused tab, a hitch) is cut short instead of exploding the spring. */
export const MAX_FRAME_S = 0.05;
/** The farthest a spring may stray from rest, in the part's own units. */
export const MAX_OFFSET = 1;

export const newSpring = (): SpringState => ({ x: 0, y: 0, vx: 0, vy: 0 });

/**
 * Advance one spring over `dtS` seconds under the body's acceleration (`ax`, `ay`, in metres per second squared; the spring is thrown the opposite
 * way). `scale` converts that acceleration into the part's own units.
 */
export function stepSpring(
  s: SpringState,
  ax: number,
  ay: number,
  dtS: number,
  scale: number,
  cfg: { stiffness: number; damping: number; intensity: number } = SECONDARY_MOTION,
): void {
  let left = Math.min(Math.max(dtS, 0), MAX_FRAME_S);
  while (left > 1e-9) {
    const h = Math.min(SUBSTEP_S, left);
    left -= h;
    const fx = -cfg.stiffness * s.x - cfg.damping * s.vx - ax * scale * cfg.intensity;
    const fy = -cfg.stiffness * s.y - cfg.damping * s.vy - ay * scale * cfg.intensity;
    s.vx += fx * h;
    s.vy += fy * h;
    s.x += s.vx * h;
    s.y += s.vy * h;
    const r = Math.hypot(s.x, s.y);
    if (r > MAX_OFFSET) {
      s.x *= MAX_OFFSET / r;
      s.y *= MAX_OFFSET / r;
      s.vx *= 0.5;
      s.vy *= 0.5;
    }
  }
}

/**
 * The motion of one figure: it watches the body's position from frame to frame, works out its acceleration, and drives the springs of two ponytails and
 * the chest. Call `update` once per drawn frame with the render clock and the body's position.
 */
export class SecondaryMotion {
  readonly ponytails: [SpringState, SpringState] = [newSpring(), newSpring()];
  readonly chest = newSpring();
  private lastT: number | null = null;
  private px = 0;
  private py = 0;
  private vx = 0;
  private vy = 0;
  private pl = 0;
  private vl = 0;

  /** `liftM` is the hop height: a jump or a landing jolts the chest even though the body's floor position barely moves. */
  update(tS: number, x: number, y: number, liftM = 0): void {
    if (this.lastT === null || tS < this.lastT || tS - this.lastT > 0.5) {
      // First frame, a clock that ran back, or a long gap: start at rest.
      this.lastT = tS;
      this.px = x;
      this.py = y;
      this.vx = 0;
      this.vy = 0;
      this.pl = liftM;
      this.vl = 0;
      for (const p of this.ponytails) Object.assign(p, newSpring());
      Object.assign(this.chest, newSpring());
      return;
    }
    const dt = tS - this.lastT;
    if (dt <= 1e-6) return;
    this.lastT = tS;
    if (SECONDARY_MOTION.enabled < 0.5) {
      for (const p of this.ponytails) Object.assign(p, newSpring());
      Object.assign(this.chest, newSpring());
      this.px = x;
      this.py = y;
      this.pl = liftM;
      return;
    }
    const nvx = (x - this.px) / dt;
    const nvy = (y - this.py) / dt;
    const ax = Math.max(-60, Math.min(60, (nvx - this.vx) / dt));
    const ay = Math.max(-60, Math.min(60, (nvy - this.vy) / dt));
    const nvl = (liftM - this.pl) / dt;
    const al = Math.max(-60, Math.min(60, (nvl - this.vl) / dt));
    this.pl = liftM;
    this.vl = nvl;
    this.px = x;
    this.py = y;
    this.vx = nvx;
    this.vy = nvy;
    // Ponytails swing mostly sideways and trail the run; the chest bobs up and down.
    stepSpring(this.ponytails[0], ax, ay, dt, 0.018);
    stepSpring(this.ponytails[1], ax, ay, dt, 0.014);
    // Screen y points down, so an upward hop acceleration is a negative y acceleration; the chest also sways a little sideways.
    stepSpring(this.chest, ax * 0.5, ay - al, dt, 0.04);
  }
}
