import { deg, ease, limb } from './pose-track';
import { armIk, type BoneLengths, blendPose, type Limb, legIk, type Pose } from './skeleton';

/**
 * Kurojin's archer of ink (owner, 26/12/2026: "Make sure ink creature bow holders hold and pull the bow right"). The bow is in the far hand, so that the
 * hand on the string is the near one and the whole pull is seen: side on to the enemy, bow arm out, fingers hooked round the string, elbow high and back,
 * the knuckles at the jaw; then only the fingers open and the hand flies back past the ear.
 */
const TAU = Math.PI * 2;

/** Side on and tall, the bow held low before him and the other hand hanging ready beside the hip. */
export function archerIdle(timeS: number, bones: BoneLengths): Pose {
  const breath = Math.sin(timeS * TAU * 0.35);
  const legs = bones.thigh + bones.shin;
  return {
    lean: deg(1 - breath),
    head: deg(4 + breath),
    ...archerArms(0),
    armFront: limb(-8 + breath * 2, 38 - breath * 4),
    legFront: legIk(0.24, legs * 0.95 - breath * 0.006, bones.thigh, bones.shin),
    legBack: legIk(-0.24, legs * 0.95 - breath * 0.006, bones.thigh, bones.shin),
  };
}

/** On the move the bow is carried quietly in front and only the free arm swings. */
export function archerArms(phase: number): Pick<Pose, 'armFront' | 'armBack'> {
  const beat = Math.sin(phase * TAU);
  return { armFront: limb(-6 - beat * 26, 34 + beat * 8), armBack: limb(50 + beat * 4, 24) };
}

/** Shares of the wind-up: the bow is up and the fingers on the string by the first, the string at the jaw by the second. */
const HOOKED = 0.3;
const DRAWN = 0.82;
/** How far the bow is drawn through its wind-up: 0 before the fingers have the string, 1 with it at the jaw. */
export function bowDrawAt(progress: number): number {
  return progress < HOOKED ? 0 : Math.max(0.01, ease(Math.min(1, (progress - HOOKED) / (DRAWN - HOOKED))));
}

/** How far along the arm's reach the string stands before it is pulled. */
const STRING_AT = 0.68;
/** An arm's proportions, metres: only their ratio matters to the angles. */
const [UPPER, FORE] = [0.28, 0.26];
const JAW: Limb = limb(-80, 184);

/** The hand on the string, `pull` (0 to 1) of the way back: straight along the arrow, then the elbow lifts out behind. */
function stringArm(pull: number): Limb {
  const on = (at: number): Limb => armIk((UPPER + FORE) * at, -0.05, UPPER, FORE);
  const half = on(0.42);
  if (pull < 0.4) return on(STRING_AT + (0.42 - STRING_AT) * (pull / 0.4));
  const k = (pull - 0.4) / 0.6;
  return { root: half.root + (JAW.root - half.root) * k, bend: half.bend + (JAW.bend - half.bend) * k };
}

export function archerShot(base: Pose, phase: 'windup' | 'recovery', progress: number): Pose {
  const legs = { legFront: limb(26, -14), legBack: limb(-24, -8) };
  const aimed = (pull: number): Pose => ({
    ...base,
    lean: deg(2 + pull * 3),
    head: deg(2),
    armBack: limb(88 - pull * 3, 3),
    armFront: stringArm(pull),
    ...legs,
  });
  if (phase === 'windup') {
    if (progress < HOOKED) return blendPose(base, aimed(0), ease(progress / HOOKED));
    // Held at full draw, the arms tremble a little with the weight of it.
    const strain = Math.sin(progress * 90) * deg(0.7) * bowDrawAt(progress) ** 4;
    const pose = aimed(bowDrawAt(progress));
    return { ...pose, armBack: { ...pose.armBack, root: pose.armBack.root + strain } };
  }
  // Let go: the hand is thrown back past the ear and the bow arm kicks up a touch, then both come home.
  const loosed: Pose = { ...aimed(1), lean: deg(6), armBack: limb(91, 2), armFront: limb(-100, 266) };
  if (progress < 0.15) return blendPose(aimed(1), loosed, ease(progress / 0.15));
  if (progress < 0.5) return loosed;
  return blendPose(loosed, base, ease((progress - 0.5) / 0.5));
}
