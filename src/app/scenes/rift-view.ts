import { DROP_SINK_M, type RiftWorld, type StormRift, type StormStrike } from '../../abilities/rift-world';
import {
  type RiftLimbEntry,
  riftArrivePose,
  riftBackPunchPose,
  riftBackpedalPose,
  riftLimbEntries,
  riftStrikePose,
} from '../../animation/rift-poses';
import type { BoneLengths, Pose } from '../../animation/skeleton';
import { iso } from '../../rendering/projection';

/** How a fighter is shown while a portal has hold of him (TD-383). */
export interface RiftBody {
  /** Inside a portal: nothing of him is drawn. */
  readonly hidden: boolean;
  /** Extra height off the floor (negative: going into a floor portal). */
  readonly liftM: number;
  /** The part of him still on this side of the portal, in metres round his feet on screen; null = all of him. */
  readonly clip: { minX: number; maxX: number; minY: number; maxY: number } | null;
}

const FAR = 30;
const WHOLE: RiftBody = { hidden: false, liftM: 0, clip: null };

export function riftBody(world: RiftWorld, name: string, x: number, y: number): RiftBody {
  for (const r of world.list) {
    if (r.kind === 'drop' && r.target === name && r.phase === 'fall')
      // Out of the portal overhead and into the one in the floor: nothing shows above the one or below the other.
      return { hidden: r.z <= -DROP_SINK_M, liftM: r.z, clip: { minX: -FAR, maxX: FAR, minY: -r.heightM, maxY: 0.05 } };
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

/** The blow his body is carrying out: the earliest one not yet over (the next one's portal may already be open beside the target). */
function stormBlow(storm: StormRift): StormStrike | undefined {
  return storm.strikes.find((s) => s.atS - storm.t > -0.22) ?? storm.strikes[storm.strikes.length - 1];
}

/** The portals beside him that his limbs are going into right now. */
export function riftCasterEntries(world: RiftWorld, name: string, bones: BoneLengths): RiftLimbEntry[] {
  const storm = world.stormOf(name);
  const s = storm && stormBlow(storm);
  return storm && s ? riftLimbEntries(s.move, s.atS - storm.t, bones) : [];
}

/** Riftwalker's pose from what his portals are doing (a blow going through one, stepping in or out); `base` otherwise. */
export function riftCasterPose(world: RiftWorld, name: string, base: Pose): Pose {
  const storm = world.stormOf(name);
  if (storm) {
    const s = stormBlow(storm);
    return s ? riftStrikePose(base, s.move, s.atS - storm.t) : base;
  }
  for (const r of world.list) {
    if (r.casterId !== name) continue;
    if (r.kind === 'arrive') return riftArrivePose(base, r.t);
    if (r.kind !== 'reverse') continue;
    if (r.phase === 'walk') return riftBackpedalPose(base, r.t);
    if (r.phase === 'punch') return riftBackPunchPose(base, Math.max(0, 0.3 - r.t));
    if (r.phase === 'done') return riftBackPunchPose(base, -r.t);
  }
  return base;
}
