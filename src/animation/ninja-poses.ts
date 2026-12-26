import type { ShadeBlow } from '../abilities/ability-def';
import type { CastShape } from './ability-poses';
import type { StrikeClip } from './clips';
import { deg, ease, limb } from './pose-track';
import { type BoneLengths, legIk, type Pose } from './skeleton';

/**
 * How Zanei moves (owner brief 23/12/2026): never upright. He waits folded low over both knees with one hand feeling the air before him, covers ground in
 * short level darts with his arms swept back, and turns, flips and rolls through his blows. The clones he calls fight with the same body in their own ways.
 */
const TAU = Math.PI * 2;

/** Low and wide, the leading hand open before him and the other fist closed at his chest. The weight creeps from foot to foot; the fingers never settle. */
export function shadeIdle(timeS: number, bones: BoneLengths): Pose {
  const breath = Math.sin(timeS * TAU * 0.42);
  const creep = Math.sin(timeS * TAU * 0.19);
  // Every few breaths his head tips, as if he had heard something.
  const listen = ease((Math.sin(timeS * TAU * 0.11 + 1) - 0.55) / 0.3);
  const drop = 0.585 - breath * 0.012;
  return {
    lean: deg(-15 - breath * 1.4 - creep * 2),
    head: deg(9 - listen * 11),
    armFront: limb(64 + breath * 3 + creep * 4, 36 - breath * 5),
    armBack: limb(4 - breath * 3, 104 + breath * 4),
    legFront: legIk(0.41 - creep * 0.03, drop, bones.thigh, bones.shin),
    legBack: legIk(-0.36 - creep * 0.03, drop, bones.thigh, bones.shin),
  };
}

/** Out of the fight he does not stand up: he squats on his heels, forearms over his knees, and watches. */
export function shadeRest(timeS: number, bones: BoneLengths): Pose {
  const breath = Math.sin(timeS * TAU * 0.26);
  const look = Math.sin(timeS * TAU * 0.09);
  const drop = 0.4 - breath * 0.008;
  return {
    lean: deg(-22 - breath * 1.5),
    head: deg(15 + look * 8),
    armFront: limb(58 + breath, 18),
    armBack: limb(30 - breath * 2, 62),
    legFront: legIk(0.24, drop, bones.thigh, bones.shin),
    legBack: legIk(-0.17, drop, bones.thigh, bones.shin),
  };
}

/** Running: the arms trail straight out behind him and only whip a little with the steps. */
export function shadeArms(phase: number, sprint: number): Partial<Pose> {
  const beat = Math.sin(phase * TAU);
  const back = 52 + sprint * 14;
  return {
    armFront: limb(-back - beat * 7, 10 + beat * 4),
    armBack: limb(-back - 14 + beat * 7, 14 - beat * 4),
  };
}

const LOW = { legFront: limb(72, -92), legBack: limb(-44, -34) };
const COILED = { legFront: limb(86, -120), legBack: limb(-14, -98) };
const LONG = { legFront: limb(70, -68), legBack: limb(-60, -4) };

/** How he works each of his arts. Zanei's hands are always the first thing to move. */
export const SHADE_CASTS: Record<string, CastShape> = {
  // Folded down over his own knees, arms wrapped round him; he comes out of it low behind them with a hand already out.
  shadowVeil: {
    windup: { lean: deg(-34), head: deg(24), armFront: limb(34, 118), armBack: limb(20, 126), ...COILED },
    release: { lean: deg(-20), head: deg(8), twist: 0.5, armFront: limb(82, 14), armBack: limb(-58, 30), ...LONG },
    settle: 0.4,
  },
  // One seal, then another, faster than they can be read; the last is thrust out from the chest.
  shadowJutsu: {
    aim: { lean: deg(-8), head: deg(12), armFront: limb(38, 92), armBack: limb(26, 104), ...LOW },
    windup: { lean: deg(-14), head: deg(18), armFront: limb(54, 74), armBack: limb(44, 86), ...LOW },
    tremble: deg(2.6),
    release: { lean: deg(-22), head: deg(12), armFront: limb(84, 22), armBack: limb(74, 34), ...LOW },
    settle: 0.4,
  },
  // A backward bend out of the way: the husk keeps this pose's place, he is already gone.
  shadowSubstitution: {
    windup: { lean: deg(24), head: deg(-12), armFront: limb(72, 40), armBack: limb(-40, 44), ...COILED },
    release: { lean: deg(-26), head: deg(16), armFront: limb(46, 74), armBack: limb(-46, 36), ...COILED },
    settle: 0.5,
  },
  // Both palms close round the orb at his hip and press; then the whole body turns behind one hand.
  shadowOrb: {
    aim: { lean: deg(6), head: deg(-4), twist: -0.5, armFront: limb(30, 74), armBack: limb(6, 92), ...LOW },
    windup: { lean: deg(8), head: deg(-4), twist: -0.9, armFront: limb(-6, 96), armBack: limb(-24, 108), ...COILED },
    tremble: deg(3),
    release: { lean: deg(-28), head: deg(16), twist: 0.9, armFront: limb(94, 2), armBack: limb(-52, 18), ...LONG },
    settle: 0.4,
  },
  // Lifts the dark up by handfuls, then lays both hands flat on it.
  shadowZone: {
    windup: { lean: deg(10), head: deg(-14), armFront: limb(118, 42), armBack: limb(-104, -30), ...LOW },
    release: { lean: deg(-32), head: deg(22), armFront: limb(66, 6), armBack: limb(-62, -6), ...COILED },
    settle: 0.35,
  },
  // Wound right round with his arms about him, then flung open: one storm from each hand.
  shadowStorm: {
    windup: { lean: deg(-18), head: deg(16), twist: -1, armFront: limb(28, 112), armBack: limb(-26, 104), ...COILED },
    tremble: deg(2),
    release: { lean: deg(8), head: deg(-10), twist: 0.6, armFront: limb(112, 8), armBack: limb(-112, -8), ...LOW },
    settle: 0.35,
  },
  // Two fingers before his face and a half step that somebody else finishes.
  shadowStepFeint: {
    windup: { lean: deg(-6), head: deg(10), armFront: limb(50, 116), armBack: limb(-24, 70), ...LOW },
    release: { lean: deg(-14), head: deg(8), armFront: limb(58, 104), armBack: limb(-40, 48), ...COILED },
    settle: 0.5,
  },
  // One hand comes up slowly, palm to the sky, dragging the floor with it.
  shadowImpale: {
    aim: { lean: deg(-28), head: deg(20), armFront: limb(38, 6), armBack: limb(-34, 60), ...COILED },
    windup: { lean: deg(-12), head: deg(8), armFront: limb(76, 30), armBack: limb(-30, 78), ...LOW },
    release: { lean: deg(9), head: deg(-12), armFront: limb(128, 24), armBack: limb(-44, 58), ...LOW },
    settle: 0.45,
  },
  // Down on one knee, the hand laid on the ground, and his head goes down after it.
  shadowRealm: {
    aim: { lean: deg(4), head: deg(-6), armFront: limb(120, 34), armBack: limb(-20, 96), ...LOW },
    windup: {
      lean: deg(-44),
      head: deg(30),
      armFront: limb(34, 6),
      armBack: limb(-48, 52),
      legFront: limb(82, -98),
      legBack: limb(-8, -84),
    },
    tremble: deg(1.6),
    release: {
      lean: deg(-50),
      head: deg(8),
      armFront: limb(30, 4),
      armBack: limb(-76, 20),
      legFront: limb(82, -98),
      legBack: limb(-8, -84),
    },
    settle: 0.35,
    kneels: true,
  },
};

const strike = (chamber: Partial<Pose>, hit: Partial<Pose>, turn?: StrikeClip['turn']): StrikeClip => ({
  kind: 'strike',
  chamber,
  strike: hit,
  ...(turn ? { turn } : {}),
});

/** Zanei's own blows. */
export const SHADE_STRIKES = {
  // Straight out from where the leading hand already hangs.
  'zanei.needle-jab': strike(
    { lean: deg(-12), head: deg(9), armFront: limb(34, 112), armBack: limb(2, 110), ...LOW },
    { lean: deg(-24), head: deg(16), armFront: limb(88, 4), armBack: limb(-12, 122), ...LONG },
  ),
  // The heel of the other hand up under the chin.
  'zanei.palm-heel': strike(
    { lean: deg(-14), head: deg(9), armFront: limb(72, 34), armBack: limb(-40, 122), ...COILED },
    { lean: deg(-18), head: deg(6), armFront: limb(-20, 116), armBack: limb(104, 6), ...LOW },
  ),
  // In close: the elbow comes round like a hook, the hand folded back at his own ear.
  'zanei.reaping-elbow': strike(
    { lean: deg(2), head: deg(2), armFront: limb(-46, 104), armBack: limb(40, 82), ...LOW },
    { lean: deg(-26), head: deg(18), armFront: limb(98, 146), armBack: limb(-30, 104), ...LONG },
  ),
  // Once round on the ball of the foot, the heel following his eyes.
  'zanei.crescent-spin': strike(
    {
      lean: deg(-22),
      head: deg(14),
      armFront: limb(30, 104),
      armBack: limb(-20, 100),
      legFront: limb(50, -78),
      legBack: limb(24, -112),
    },
    {
      lean: deg(30),
      head: deg(-20),
      armFront: limb(-34, 62),
      armBack: limb(-68, 24),
      legFront: limb(-6, -30),
      legBack: limb(104, -4),
    },
    'spin',
  ),
  // Dropped nearly to the floor, the leading leg shot out along it.
  'zanei.shin-cutter': strike(
    { lean: deg(-20), head: deg(14), armFront: limb(44, 78), armBack: limb(-20, 92), ...COILED },
    {
      lean: deg(18),
      head: deg(-10),
      armFront: limb(38, 70),
      armBack: limb(-66, -6),
      legFront: limb(78, -4),
      legBack: limb(34, -124),
    },
  ),
  // Up out of the low kick with the far arm whipped round straight.
  'zanei.backfist': strike(
    { lean: deg(-18), head: deg(12), armFront: limb(48, 60), armBack: limb(30, 134), ...COILED },
    { lean: deg(-8), head: deg(4), armFront: limb(-46, 74), armBack: limb(98, -4), ...LOW },
  ),
  // Both hands pull down as the knee comes up between them.
  'zanei.rising-knee': strike(
    { lean: deg(-10), head: deg(6), armFront: limb(104, 24), armBack: limb(88, 34), ...LONG },
    {
      lean: deg(12),
      head: deg(-6),
      armFront: limb(-24, 74),
      armBack: limb(-48, 66),
      legFront: limb(2, -16),
      legBack: limb(112, -132),
    },
  ),
  // Head over heels off both feet, and the heel comes down out of the turn.
  'zanei.moonwheel': strike(
    { lean: deg(-40), head: deg(26), armFront: limb(24, 78), armBack: limb(-20, 86), ...COILED },
    {
      lean: deg(-10),
      head: deg(8),
      armFront: limb(-40, 40),
      armBack: limb(-84, 12),
      legFront: limb(88, -6),
      legBack: limb(-18, -84),
    },
    'flip',
  ),
  'zanei.falling-heel': strike(
    {
      lean: deg(20),
      head: deg(-8),
      armFront: limb(64, 72),
      armBack: limb(-60, 40),
      legFront: limb(126, -24),
      legBack: limb(18, -118),
    },
    {
      lean: deg(-16),
      head: deg(14),
      armFront: limb(-50, 48),
      armBack: limb(-84, 10),
      legFront: limb(36, -4),
      legBack: limb(-8, -124),
    },
  ),
} satisfies Record<string, StrikeClip>;

/** The blows of the clones, and the one the feint never throws. */
export const SHADE_BLOWS: Readonly<Record<ShadeBlow | 'feint', StrikeClip>> = {
  straight: strike(
    { lean: deg(-4), head: deg(4), armFront: limb(18, 86), armBack: limb(-46, 118), ...LOW },
    { lean: deg(-28), head: deg(18), armFront: limb(-26, 112), armBack: limb(92, 2), ...LONG },
  ),
  elbow: SHADE_STRIKES['zanei.reaping-elbow'],
  hook: strike(
    { lean: deg(-6), head: deg(4), armFront: limb(-58, 72), armBack: limb(28, 108), ...LOW },
    { lean: deg(-20), head: deg(12), armFront: limb(84, 58), armBack: limb(-16, 116), ...LOW },
  ),
  spinKick: SHADE_STRIKES['zanei.crescent-spin'],
  roundhouse: strike(
    {
      lean: deg(6),
      head: deg(-4),
      armFront: limb(56, 84),
      armBack: limb(-10, 104),
      legFront: limb(6, -22),
      legBack: limb(62, -118),
    },
    {
      lean: deg(36),
      head: deg(-22),
      armFront: limb(-20, 50),
      armBack: limb(-74, 18),
      legFront: limb(-4, -14),
      legBack: limb(122, -6),
    },
  ),
  dive: SHADE_STRIKES['zanei.moonwheel'],
  // An overhead blow drawn back as far as it goes.
  feint: strike(
    { lean: deg(12), head: deg(-4), armFront: limb(60, 54), armBack: limb(-128, -58), ...LONG },
    { lean: deg(12), head: deg(-4), armFront: limb(60, 54), armBack: limb(-128, -58), ...LONG },
  ),
};
