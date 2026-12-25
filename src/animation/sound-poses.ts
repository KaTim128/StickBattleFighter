import type { SoundWorld } from '../abilities/sound-world';
import { deg, ease, limb, mix } from './pose-track';
import type { Pose } from './skeleton';

/** Reson's Shatterwave: before each wave he winds both gauntlets back, then throws them forward together; for the last he puts his whole body behind it. */
const DRAWN: Partial<Pose> = {
  lean: deg(14),
  head: deg(-8),
  armFront: limb(-38, 112),
  armBack: limb(-52, 104),
  legFront: limb(30, -26),
  legBack: limb(-24, -48),
};
const THRUST: Partial<Pose> = {
  lean: deg(-24),
  head: deg(12),
  armFront: limb(112, 4),
  armBack: limb(104, 10),
  legFront: limb(50, -54),
  legBack: limb(-40, -8),
};
const LAST: Partial<Pose> = { ...THRUST, lean: deg(-36), legFront: limb(68, -76), legBack: limb(-54, -4) };

export function soundCasterPose(world: SoundWorld, casterId: string, base: Pose): Pose {
  const mine = world.waves.filter((w) => w.casterId === casterId);
  if (mine.length === 0) return base;
  const next = mine.reduce((a, b) => (b.delayS > 0 && (a.delayS <= 0 || b.delayS < a.delayS) ? b : a));
  if (next.delayS > 0 && next.delayS < 0.25)
    return mix({ ...base, ...THRUST }, { ...base, ...DRAWN }, ease((0.25 - next.delayS) / 0.18));
  const out = mine.filter((w) => w.delayS <= 0).sort((a, b) => a.ageS - b.ageS)[0];
  if (!out) return base;
  const last = out.index === out.spec.count - 1;
  const thrown = mix({ ...base, ...DRAWN }, { ...base, ...(last ? LAST : THRUST) }, ease(out.ageS / 0.08));
  return last ? mix(thrown, base, ease((out.ageS - 0.45) / 0.35)) : thrown;
}
