import type { SolvedSkeleton } from '../../animation/skeleton';
import { newSpring, stepSpring } from '../secondary-motion';
import type { TailPose } from './figure-pose';

/** A slack, heavy belly: it swings slowly and takes a while to settle. */
const SLACK = { stiffness: 85, damping: 6.5, intensity: 0.6 };
/** How far it swings at the most, radians. */
const SWING_RAD = 0.2;
/** Its slow, wet breath. */
const BREATH_RAD = 0.018;

/**
 * Gutrot's belly, hung from his hips on the bone a tail would use (owner, 26/12/2026): it drops and rebounds as each heavy step lands and lags behind when
 * his body throws itself into a blow. Driven only by the drawn skeleton, so it moves the same wherever he is drawn.
 */
export class BellySway {
  private readonly spring = newSpring();
  private at: { t: number; lean: number; high: number; vLean: number; vHigh: number } | null = null;

  pose(tS: number, s: SolvedSkeleton): TailPose {
    const lean = Math.atan2(s.chest.x - s.pelvis.x, s.pelvis.y - s.chest.y);
    const high = Math.max(s.legFront[2].y, s.legBack[2].y) - s.pelvis.y;
    const was = this.at;
    const dt = was ? tS - was.t : 0;
    if (!was || dt < 0 || dt > 0.5) {
      Object.assign(this.spring, newSpring());
      this.at = { t: tS, lean, high, vLean: 0, vHigh: 0 };
    } else if (dt > 1e-6) {
      const [vLean, vHigh] = [(lean - was.lean) / dt, (high - was.high) / dt];
      // Lean throws it back against the body, a landing throws it down.
      stepSpring(this.spring, (vLean - was.vLean) / dt, (vHigh - was.vHigh) / dt, dt, 1, SLACK);
      this.at = { t: tS, lean, high, vLean, vHigh };
    }
    const { x, y } = this.spring;
    return {
      lift: [(x * 0.6 - y) * SWING_RAD + Math.sin(tS * 1.9) * BREATH_RAD, 0, 0],
      sweep: [x * SWING_RAD * 0.4, 0, 0],
    };
  }
}
