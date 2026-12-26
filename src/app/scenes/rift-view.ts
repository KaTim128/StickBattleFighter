import {
  DROP_SINK_M,
  EMERGE_HIT_S,
  EMERGE_SINK_M,
  emergeFade,
  emergeHeight,
  type RiftWorld,
} from '../../abilities/rift-world';
import {
  riftArrivePose,
  riftBackPunchPose,
  riftBackpedalPose,
  riftDivePose,
  riftFromPortalPose,
  riftGripPose,
  riftUppercutPose,
} from '../../animation/rift-poses';
import type { Pose } from '../../animation/skeleton';
import { iso } from '../../rendering/projection';

/** How a fighter is shown while a portal has hold of him (TD-383). */
export interface RiftBody {
  /** Inside a portal: nothing of him is drawn. */
  readonly hidden: boolean;
  /** Extra height off the floor (negative: going into a floor portal). */
  readonly liftM: number;
  /** The part of him still on this side of the portal, in metres round his feet on screen; null = all of him. */
  readonly clip: { minX: number; maxX: number; minY: number; maxY: number } | null;
  /** How solid he is drawn (he fades in as he comes out of a portal). */
  readonly alpha: number;
  /** Where to draw him when it is not where his body stands yet (coming out of Rift Emergence's exit). */
  readonly at: { x: number; y: number } | null;
}

const FAR = 30;
const WHOLE: RiftBody = { hidden: false, liftM: 0, clip: null, alpha: 1, at: null };
/** As he bursts out he closes the gap from the portal to where he lands over this long, rather than jumping there. */
const SETTLE_S = 0.12;

const BELOW_FLOOR = { minX: -FAR, maxX: FAR, minY: -FAR, maxY: 0.05 };

export function riftBody(world: RiftWorld, name: string, x: number, y: number): RiftBody {
  for (const r of world.list) {
    if (r.kind === 'drop' && r.targets.includes(name) && r.phase !== 'open' && r.phase !== 'close')
      // Out of the portal overhead and into the one in the floor: nothing shows above the one or below the other.
      return {
        ...WHOLE,
        hidden: r.z <= -DROP_SINK_M,
        liftM: r.z,
        clip: { minX: -FAR, maxX: FAR, minY: -r.heightM, maxY: 0.05 },
      };
    if (r.kind === 'emerge') {
      if (r.launched.includes(name)) return { ...WHOLE, liftM: r.z };
      if (r.casterId !== name || r.phase === 'air') continue;
      if (r.phase === 'inside') return { ...WHOLE, hidden: true };
      const liftM = emergeHeight(r);
      let at: RiftBody['at'] = null;
      if (r.phase === 'rise') at = { x: r.bx, y: r.by };
      else if (r.phase === 'strike' && r.t < SETTLE_S) {
        const k = r.t / SETTLE_S;
        at = { x: r.bx + (x - r.bx) * k, y: r.by + (y - r.by) * k };
      }
      return {
        hidden: liftM <= -EMERGE_SINK_M,
        liftM,
        clip: liftM < 0 ? BELOW_FLOOR : null,
        alpha: emergeFade(r),
        at,
      };
    }
    if (r.kind === 'kick' && r.target === name && r.phase === 'through') return { ...WHOLE, hidden: true };
    if (r.kind !== 'reverse' || r.casterId !== name) continue;
    if (r.phase === 'gone') return { ...WHOLE, hidden: true };
    if (r.phase !== 'walk') continue;
    // Backing through the entrance: whatever is past its plane is gone.
    const gap = iso(r.ax, r.ay).x - iso(x, y).x;
    const way = iso(-r.dx, -r.dy).x;
    if (Math.abs(way) < 0.2) continue;
    return {
      ...WHOLE,
      clip: { minX: way > 0 ? -FAR : gap, maxX: way > 0 ? gap : FAR, minY: -FAR, maxY: FAR },
    };
  }
  return WHOLE;
}

/** Riftwalker's pose from what his portals are doing (dropping into one, coming out, stepping in or out); `base` otherwise. */
export function riftCasterPose(world: RiftWorld, name: string, base: Pose): Pose {
  for (const r of world.list) {
    if (r.casterId !== name) continue;
    if (r.kind === 'arrive') return riftArrivePose(base, r.t);
    if (r.kind === 'mirror') {
      const lastIn = r.held.at(-1)?.inS ?? -9;
      const since = (at: number): number => (at < 0 ? -1 : r.t - at);
      return riftGripPose(base, r.t, r.t - lastIn, since(r.openedS), since(r.shutS));
    }
    if (r.kind === 'emerge') {
      if (r.phase === 'enter') return riftDivePose(base, r.t / r.enterS);
      // He comes up still folded, and unfolds into the blow.
      if (r.phase === 'rise') return riftDivePose(base, 1);
      if (r.phase !== 'strike') continue;
      const untilS = EMERGE_HIT_S - r.t;
      const blow = r.blow === 'punch' ? riftBackPunchPose(base, untilS) : riftUppercutPose(base, untilS);
      return riftFromPortalPose(base, blow, r.t / 0.08);
    }
    if (r.kind !== 'reverse') continue;
    if (r.phase === 'walk') return riftBackpedalPose(base, r.t);
    if (r.phase === 'punch') return riftBackPunchPose(base, Math.max(0, 0.3 - r.t));
    if (r.phase === 'done') return riftBackPunchPose(base, -r.t);
  }
  return base;
}
