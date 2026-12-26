import type { WitchView } from '../abilities/witch-world';
import { deg, ease, limb, mix } from './pose-track';
import type { Pose } from './skeleton';

/** Hexon at work with his chains: what his body does after the cast itself, while the chain, the seal or the captives are still moving. */
const HAUL_A: Partial<Pose> = {
  lean: deg(16),
  head: deg(-6),
  armFront: limb(74, 30),
  armBack: limb(20, 108),
  legFront: limb(54, -40),
  legBack: limb(-20, -62),
};
const HAUL_B: Partial<Pose> = { ...HAUL_A, lean: deg(22), armFront: limb(18, 112), armBack: limb(78, 26) };
/** Turning away with the kicking leg wound up behind him, then the heel coming round at chest height. */
const KICK_WOUND: Partial<Pose> = {
  lean: deg(-14),
  head: deg(14),
  armFront: limb(-30, 80),
  armBack: limb(50, 90),
  legFront: limb(62, -118),
  legBack: limb(-6, -24),
};
const KICK_OUT: Partial<Pose> = {
  lean: deg(34),
  head: deg(-18),
  armFront: limb(-20, 50),
  armBack: limb(-62, 50),
  legFront: limb(102, -4),
  legBack: limb(-8, -6),
};
/** Dragged through the air by his own chain, then the knee going in. */
const DRAGGED: Partial<Pose> = {
  lean: deg(-52),
  head: deg(34),
  armFront: limb(104, 6),
  armBack: limb(70, 44),
  legFront: limb(-6, -56),
  legBack: limb(-30, -30),
};
const FLYING_KNEE: Partial<Pose> = {
  lean: deg(6),
  head: deg(4),
  armFront: limb(48, 96),
  armBack: limb(-46, 70),
  legFront: limb(112, -126),
  legBack: limb(-34, -34),
};
/** The rite: arms wide over the seal, both hands clawed up with the captives, held, and both fists brought down. */
const RITE: Partial<Pose> = {
  lean: deg(6),
  head: deg(-6),
  armFront: limb(96, 34),
  armBack: limb(-84, -30),
  legFront: limb(24, -20),
  legBack: limb(-26, -16),
};
const RAISED: Partial<Pose> = {
  ...RITE,
  lean: deg(12),
  head: deg(-16),
  armFront: limb(158, 18),
  armBack: limb(150, 24),
};
const CRUSHED: Partial<Pose> = {
  lean: deg(-46),
  head: deg(18),
  armFront: limb(46, 10),
  armBack: limb(34, 18),
  legFront: limb(66, -92),
  legBack: limb(-30, -50),
};

export function witchCasterPose(casts: readonly WitchView[], casterId: string, base: Pose, timeS: number): Pose {
  const c = casts.find((x) => x.casterId === casterId);
  if (!c || c.kind === 'grave') return base;
  const at = (p: Partial<Pose>): Pose => ({ ...base, ...p });
  const k = c.t / Math.max(0.01, c.dur);
  if (c.kind === 'hook') {
    const zip = c.zip === true;
    const [wound, out] = c.ability === 'hexboundPursuit' ? [DRAGGED, FLYING_KNEE] : [KICK_WOUND, KICK_OUT];
    if (c.phase === 'reel')
      return zip
        ? mix(base, at(DRAGGED), ease(c.t / 0.1))
        : mix(at(HAUL_A), at(HAUL_B), 0.5 - 0.5 * Math.cos(timeS * 24));
    if (c.phase === 'wind') return mix(at(zip ? DRAGGED : HAUL_B), at(wound), ease(k * 1.4));
    if (c.phase === 'strike')
      return k < 0.25 ? mix(at(wound), at(out), ease(k * 4)) : mix(at(out), base, ease((k - 0.55) / 0.45));
    return base;
  }
  if (c.phase === 'grow') return mix(base, at(RITE), ease(k * 2));
  if (c.phase === 'warn') {
    const sway = Math.sin(timeS * 3) * deg(2);
    const rite = at(RITE);
    return { ...rite, lean: rite.lean + sway };
  }
  if (c.phase === 'gather') return mix(at(RITE), at(RAISED), ease(k));
  if (c.phase === 'hang') return at(RAISED);
  if (c.phase === 'slam') return mix(at(RAISED), at(CRUSHED), ease(k));
  return c.phase === 'aftermath' && c.ids.length ? mix(at(CRUSHED), base, ease((k - 0.35) / 0.65)) : base;
}
