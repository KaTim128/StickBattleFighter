import { type Blow, blowOf, bodyTurn, carryOn, deliver, planted, recover } from './body-mechanics';
import { strikeHands } from './hands';
import { SHADE_STRIKES } from './ninja-poses';
import { blendPose, type Limb, type Pose } from './skeleton';
import { wristTo } from './wield';

/**
 * CLIP LIBRARY: the animation assets of this 2D engine (TD-022, TD-039).
 * Animation Profiles map gameplay states to these clip ids; adding a clip
 * here makes it assignable from data. Two kinds:
 *  - `strike` clips: keyframed shapes (anticipation chamber → snap to the
 *    strike → ease back), played over the move's own timing data, layered on
 *    the current stance so footwork keeps going;
 *  - `procedural` clips: code-driven motions (stances, gait, jumps, guard,
 *    reactions, falls), chosen by id.
 * Facing right: armFront/legFront = lead side.
 */
const deg = (d: number): number => (d * Math.PI) / 180;
const limb = (root: number, bend: number): Limb => ({ root: deg(root), bend: deg(bend) });
const ease = (x: number): number => {
  const c = Math.min(1, Math.max(0, x));
  return c * c * (3 - 2 * c);
};

export interface StrikeClip {
  readonly kind: 'strike';
  readonly chamber: Partial<Pose>;
  readonly strike: Partial<Pose>;
  /**
   * An optional first keyframe before the chamber (Vexoris's jar smash: the rear hand reaches behind into the coat
   * pocket, then comes up into the cocked swing). The first part of the wind-up goes base -> prelude, the rest
   * prelude -> chamber.
   */
  readonly prelude?: Partial<Pose>;
  /** The whole body goes once round as the blow is let go: about its own height (`spin`) or head over heels (`flip`). */
  readonly turn?: 'spin' | 'flip';
}

/** Built-in code-driven motions (the animator and reaction code implement them). */
export const PROCEDURAL_CLIPS = [
  'proc.idle.boxer',
  'proc.idle.taekwondo',
  'proc.idle.mage',
  'proc.idle.lotus',
  'proc.idle.sage',
  'proc.idle.greatsword',
  'proc.idle.monkey-king',
  'proc.idle.bulwark',
  'proc.idle.elder',
  'proc.idle.heavyweight',
  'proc.idle.stalker',
  'proc.idle.samurai',
  'proc.idle.karate',
  'proc.idle.aerial',
  'proc.idle.pyro',
  'proc.idle.psychic',
  'proc.idle.mechanic',
  'proc.idle.sonic',
  'proc.idle.temporal',
  'proc.idle.crystal',
  'proc.idle.calligrapher',
  'proc.idle.magician',
  'proc.idle.fourarm',
  'proc.idle.storm',
  'proc.idle.vampire',
  'proc.idle.silat',
  'proc.idle.gunslinger',
  'proc.idle.crawler',
  'proc.idle.bruiser',
  'proc.idle.rotting',
  'proc.idle.kungfu',
  'proc.idle.cheer',
  'proc.idle.tide',
  'proc.idle.prowl',
  'proc.idle.looming',
  'proc.idle.reacher',
  'proc.idle.acupuncture',
  'proc.idle.sorcerer',
  'proc.idle.binder',
  'proc.idle.hunter',
  'proc.idle.rift',
  'proc.idle.shade',
  'proc.idle.archer',
  'proc.idle.swordsman',
  'proc.walk',
  'proc.run',
  'proc.air.rise',
  'proc.air.fall',
  'proc.land',
  'proc.block',
  'proc.flinch',
  'proc.knockdown',
  'proc.getup',
  'proc.safe',
  // Dodges (owner, 11/11/2026): a quick dash by default (it replaced the roll, which stays
  // available to profiles); Inferno turns into a streaking flame.
  'proc.dodge.quick',
  'proc.dodge.roll',
  'proc.dodge.slip',
  'proc.dodge.flame',
  // Shroud (owner, 12/11/2026): a low, skittering backward slide that trails dark smoke.
  'proc.dodge.shade',
] as const;
export type ProceduralClipId = (typeof PROCEDURAL_CLIPS)[number];

export interface ProceduralClip {
  readonly kind: 'procedural';
  readonly id: ProceduralClipId;
}

export type Clip = StrikeClip | ProceduralClip;

const strike = (chamber: Partial<Pose>, hit: Partial<Pose>, prelude?: Partial<Pose>): StrikeClip => ({
  kind: 'strike',
  chamber,
  strike: hit,
  ...(prelude ? { prelude } : {}),
});

/** A blow thrown out of a whole turn of the body. */
const turning = (turn: 'spin' | 'flip', chamber: Partial<Pose>, hit: Partial<Pose>): StrikeClip => ({
  ...strike(chamber, hit),
  turn,
});

/** A pose with where the blade in each hand points, degrees (`wristTo`). */
const held = (
  pose: Partial<Pose> & Pick<Pose, 'armFront' | 'armBack'>,
  front: number,
  back: number,
): Partial<Pose> => ({
  ...pose,
  wristFront: wristTo(pose.armFront, front),
  wristBack: wristTo(pose.armBack, back),
});

/** Keyframed strikes. */
const STRIKES = {
  ...SHADE_STRIKES,
  // ---- Boxing (the existing greybox set, unchanged).
  'boxing.jab.straight': strike(
    { lean: deg(-14), armFront: limb(70, 105) },
    { lean: deg(-22), armFront: limb(92, 4), armBack: limb(40, 140) },
  ),
  'boxing.jab.body': strike(
    { lean: deg(-20), armFront: limb(55, 110) },
    { lean: deg(-34), head: deg(24), armFront: limb(72, 6), armBack: limb(50, 135) },
  ),
  'boxing.jab.high': strike(
    { lean: deg(-10), head: deg(10), armFront: limb(85, 120) },
    { lean: deg(-18), head: deg(12), armFront: limb(104, 8), armBack: limb(30, 145) },
  ),
  'boxing.cross': strike(
    { lean: deg(-6), armBack: limb(20, 120), armFront: limb(70, 110) },
    { lean: deg(-28), head: deg(18), armBack: limb(94, 4), armFront: limb(40, 125) },
  ),
  'boxing.hook.rear': strike(
    { lean: deg(-6), armBack: limb(-15, 95), armFront: limb(60, 120) },
    { lean: deg(-32), armBack: limb(96, 42), armFront: limb(35, 130), head: deg(22) },
  ),
  'boxing.uppercut': strike(
    { lean: deg(4), armBack: limb(5, 120), armFront: limb(65, 120) },
    { lean: deg(-20), head: deg(-8), armBack: limb(128, 78), armFront: limb(45, 125) },
  ),
  'boxing.hook.lead': strike(
    { lean: deg(-4), armFront: limb(30, 110), armBack: limb(60, 130) },
    { lean: deg(-30), head: deg(20), armFront: limb(98, 48), armBack: limb(55, 135) },
  ),
  'boxing.straight.rear': strike(
    { lean: deg(-4), head: deg(8), armBack: limb(-10, 125), armFront: limb(80, 95) },
    { lean: deg(-32), head: deg(22), armBack: limb(98, 0), armFront: limb(30, 120), legBack: limb(-40, -8) },
  ),
  'boxing.overhand': strike(
    { lean: deg(8), head: deg(-4), armBack: limb(160, 70), armFront: limb(70, 110) },
    { lean: deg(-40), head: deg(30), armBack: limb(105, 8), armFront: limb(25, 120), legBack: limb(-35, -10) },
  ),

  // ---- Vexoris (owner, 20/11/2026): sharp, angular karate: tight guard, snapping limbs, no flourishes. The tap string is
  // a knife-hand chop, a spinning backfist, a side kick and a roundhouse; the heavy is the back-pocket jar smash.
  'vexoris.knife-hand': strike(
    { lean: deg(-8), head: deg(6), armFront: limb(112, 124), armBack: limb(52, 120), legFront: limb(30, -34) },
    {
      lean: deg(-26),
      head: deg(10),
      armFront: limb(96, 4),
      armBack: limb(18, 138),
      legFront: limb(40, -36),
      legBack: limb(-28, -10),
    },
  ),
  'vexoris.backfist': strike(
    {
      lean: deg(-34),
      head: deg(28),
      armFront: limb(-64, 96),
      armBack: limb(34, 118),
      legFront: limb(28, -44),
      legBack: limb(-30, -30),
    },
    {
      lean: deg(22),
      head: deg(-16),
      armFront: limb(102, 6),
      armBack: limb(-54, 44),
      legFront: limb(46, -50),
      legBack: limb(-34, -18),
    },
  ),
  'vexoris.side-kick': strike(
    { lean: deg(22), head: deg(-4), legFront: limb(96, -138), armFront: limb(60, 104), armBack: limb(-6, 70) },
    { lean: deg(42), head: deg(-20), legFront: limb(100, -2), armFront: limb(-4, 56), armBack: limb(-64, 40) },
  ),
  'vexoris.roundhouse': strike(
    { lean: deg(12), legFront: limb(78, -138), armFront: limb(74, 100), armBack: limb(24, 112) },
    { lean: deg(34), head: deg(-16), legFront: limb(116, -8), armFront: limb(-14, 66), armBack: limb(-66, 38) },
  ),
  // Heavy: the rear hand reaches behind into the coat pocket, comes up with the jar cocked high behind the head
  // (the lead arm braces forward for balance), then swings the jar down and across in one wide arc.
  'vexoris.jar-smash': strike(
    {
      lean: deg(14),
      head: deg(-6),
      armBack: limb(168, 62),
      armFront: limb(76, 44),
      legFront: limb(34, -30),
      legBack: limb(-22, -22),
    },
    {
      lean: deg(-44),
      head: deg(22),
      armBack: limb(104, 8),
      armFront: limb(-22, 64),
      legFront: limb(58, -64),
      legBack: limb(-44, -18),
    },
    { lean: deg(-6), head: deg(4), armBack: limb(-78, 22), armFront: limb(60, 56), legFront: limb(30, -26) },
  ),

  // ---- Aerion's combo (spec section 4): light, sweeping, a lot of arm and wing. Each pose shows the wings' work.
  // 1. Wing-assisted palm strike: the rear shoulder drives through, an open palm thrust forward.
  'aerion.palm': strike(
    { lean: deg(6), head: deg(-2), armFront: limb(60, 130), armBack: limb(120, 50), legFront: limb(26, -28) },
    {
      lean: deg(-22),
      head: deg(8),
      armFront: limb(92, 4),
      armBack: limb(-30, 40),
      legFront: limb(42, -34),
      legBack: limb(-30, -8),
    },
  ),
  // 2. Spinning kick: a full turn of the body whipping the rear leg round.
  'aerion.spin-kick': strike(
    {
      lean: deg(-30),
      head: deg(22),
      armFront: limb(-40, 90),
      armBack: limb(80, 70),
      legFront: limb(20, -50),
      legBack: limb(-34, -50),
    },
    {
      lean: deg(24),
      head: deg(-16),
      armFront: limb(120, 50),
      armBack: limb(-60, 30),
      legFront: limb(36, -20),
      legBack: limb(100, -8),
    },
  ),
  // 3. Horizontal wing slash: the arm flung out level, the whole wing cutting through the air in one flat arc.
  'aerion.wing-slash': strike(
    { lean: deg(-24), head: deg(14), armFront: limb(-80, 40), armBack: limb(40, 100), legFront: limb(30, -40) },
    {
      lean: deg(18),
      head: deg(-12),
      armFront: limb(100, 4),
      armBack: limb(20, 110),
      legFront: limb(46, -34),
      legBack: limb(-34, -10),
    },
  ),
  // 4. Upward launching strike: crouching low, then driving the fist up and the body off the ground.
  'aerion.rising-strike': strike(
    {
      lean: deg(-18),
      head: deg(16),
      armFront: limb(30, 120),
      armBack: limb(60, 120),
      legFront: limb(56, -96),
      legBack: limb(-18, -74),
    },
    {
      lean: deg(14),
      head: deg(-22),
      armFront: limb(168, 8),
      armBack: limb(-40, 50),
      legFront: limb(14, -12),
      legBack: limb(-14, -8),
    },
  ),
  // Heavy: both arms spread wide (the wings with them) and brought down together in one great downward smash.
  'aerion.wing-smash': strike(
    {
      lean: deg(10),
      head: deg(-8),
      armFront: limb(170, 20),
      armBack: limb(160, 26),
      legFront: limb(30, -30),
      legBack: limb(-24, -22),
    },
    {
      lean: deg(-40),
      head: deg(22),
      armFront: limb(40, 8),
      armBack: limb(30, 12),
      legFront: limb(56, -60),
      legBack: limb(-40, -18),
    },
    { lean: deg(-4), head: deg(-4), armFront: limb(120, 40), armBack: limb(120, 40), legFront: limb(26, -22) },
  ),

  // ---- Kenshiro's sword clips (owner 21/11/2026): one katana held in both hands, only the lead arm is posed (the view puts
  // the rear hand on the hilt). Each cut is its own motion; none is shared with another fighter.
  // The tap combo (owner, 21/11/2026): three lateral sword swings across the fighting plane, never a thrust toward the camera.
  // Each travels forward through the opponent at its own height, with the body turning into it. Owner, 23/12/2026 ("why is it moving back when
  // swinging?"): no wind-up takes the sword behind him; each is cocked in front of the body, so the blade only ever goes forward.
  // 1. High swing: the blade starts upright before the face and is brought down through head height, the chest turning.
  'kenshiro.slash-1': strike(
    { lean: deg(2), head: deg(-4), armFront: limb(96, 40), legFront: limb(22, -28), legBack: limb(-26, -22) },
    { lean: deg(-26), head: deg(10), armFront: limb(96, 2), legFront: limb(42, -36), legBack: limb(-36, -12) },
  ),
  // 2. Mid-height diagonal swing: from low in front, up and across the body on a rising diagonal, standing tall.
  'kenshiro.slash-2': strike(
    { lean: deg(-14), head: deg(4), armFront: limb(22, 20), legFront: limb(40, -36), legBack: limb(-34, -12) },
    { lean: deg(16), head: deg(-4), armFront: limb(72, 4), legFront: limb(30, -34), legBack: limb(-42, -22) },
  ),
  // 3. Finishing cut: the blade lifted high in front and cut down through to knee height as he steps deep. The back leans into the cut, never
  // back (owner, 23/12/2026: the old crouched sweep, leaning back with the sword at his waist, looked wrong).
  'kenshiro.low-sweep': strike(
    { lean: deg(-4), head: deg(0), armFront: limb(122, 24), legFront: limb(30, -34), legBack: limb(-28, -16) },
    { lean: deg(-30), head: deg(12), armFront: limb(48, 2), legFront: limb(52, -50), legBack: limb(-44, -10) },
  ),
  // Heavy: a slow, deliberate overhead slice from a high stance, the blade drawn back behind the head, held, then dropped through the target in a deep step.
  'kenshiro.overhead': strike(
    { lean: deg(18), head: deg(-12), armFront: limb(150, 80), legFront: limb(24, -26), legBack: limb(-20, -18) },
    { lean: deg(-44), head: deg(20), armFront: limb(76, 4), legFront: limb(58, -56), legBack: limb(-44, -16) },
    { lean: deg(8), head: deg(-6), armFront: limb(168, 30), legFront: limb(26, -24) },
  ),
  // Forward tap: a lunging diagonal slash, the sword raised high behind the shoulder then cut down across the body in a deep step.
  'kenshiro.lunge-slash': strike(
    { lean: deg(8), head: deg(-4), armFront: limb(150, 50), legFront: limb(24, -26), legBack: limb(-22, -20) },
    { lean: deg(-48), head: deg(16), armFront: limb(70, 4), legFront: limb(64, -48), legBack: limb(-48, -10) },
  ),
  // In the air: a diagonal cut carried through the jump.
  'kenshiro.air-slash': strike(
    { lean: deg(-10), head: deg(4), armFront: limb(150, 30), legFront: limb(60, -110), legBack: limb(30, -100) },
    { lean: deg(-34), head: deg(14), armFront: limb(76, 4), legFront: limb(50, -90), legBack: limb(10, -80) },
  ),
  // Falling: a downward slash, the sword brought up over the head and cut down across the fall.
  'kenshiro.plunge': strike(
    { lean: deg(-8), head: deg(0), armFront: limb(170, 30), legFront: limb(50, -100), legBack: limb(20, -90) },
    { lean: deg(-30), head: deg(16), armFront: limb(56, 4), legFront: limb(34, -80), legBack: limb(-4, -70) },
  ),

  // ---- Inferno's fire style (spec REQ-ANI-7: no fighter shares a clip): hot, direct, explosive.
  'inferno.jab-1': strike(
    { lean: deg(-4), armFront: limb(60, 120), armBack: limb(40, 130), legFront: limb(24, -26) },
    {
      lean: deg(-26),
      head: deg(6),
      armFront: limb(94, 2),
      armBack: limb(30, 130),
      legFront: limb(40, -32),
      legBack: limb(-26, -10),
    },
  ),
  'inferno.jab-2': strike(
    { lean: deg(0), armFront: limb(30, 110), armBack: limb(50, 120), legFront: limb(20, -24) },
    {
      lean: deg(-22),
      head: deg(4),
      armFront: limb(104, 10),
      armBack: limb(36, 126),
      legFront: limb(36, -30),
      legBack: limb(-20, -8),
    },
  ),
  'inferno.cross': strike(
    {
      lean: deg(8),
      armFront: limb(40, 120),
      armBack: limb(-20, 100),
      legFront: limb(22, -24),
      legBack: limb(-26, -26),
    },
    {
      lean: deg(-34),
      head: deg(10),
      armFront: limb(54, 124),
      armBack: limb(96, 2),
      legFront: limb(36, -26),
      legBack: limb(-34, -6),
    },
  ),
  'inferno.hook-1': strike(
    { lean: deg(-18), armFront: limb(30, 90), armBack: limb(70, 100), legFront: limb(30, -30) },
    {
      lean: deg(16),
      head: deg(-6),
      armFront: limb(100, 60),
      armBack: limb(44, 120),
      legFront: limb(36, -30),
      legBack: limb(-30, -18),
    },
  ),
  'inferno.hook-2': strike(
    { lean: deg(-22), armFront: limb(-10, 80), armBack: limb(60, 100), legFront: limb(28, -28) },
    {
      lean: deg(20),
      head: deg(-8),
      armFront: limb(110, 50),
      armBack: limb(40, 120),
      legFront: limb(40, -32),
      legBack: limb(-36, -16),
    },
  ),
  'inferno.front-kick': strike(
    { lean: deg(6), legFront: limb(70, -120), armFront: limb(80, 100), armBack: limb(30, 120) },
    { lean: deg(-18), legFront: limb(96, -4), legBack: limb(-8, -10), armFront: limb(60, 110), armBack: limb(20, 130) },
  ),
  'inferno.side-kick': strike(
    { lean: deg(-8), legFront: limb(80, -118), armFront: limb(90, 100), armBack: limb(20, 120) },
    {
      lean: deg(-26),
      legFront: limb(92, -2),
      legBack: limb(-14, -16),
      armFront: limb(100, 90),
      armBack: limb(-10, 120),
    },
  ),
  'inferno.spin-kick': strike(
    {
      lean: deg(-32),
      head: deg(20),
      legFront: limb(26, -50),
      legBack: limb(-30, -60),
      armFront: limb(-30, 90),
      armBack: limb(60, 90),
    },
    {
      lean: deg(22),
      head: deg(-14),
      legFront: limb(30, -20),
      legBack: limb(104, -6),
      armFront: limb(110, 40),
      armBack: limb(-60, 40),
    },
  ),
  'inferno.jump-kick': strike(
    {
      lean: deg(-6),
      legFront: limb(76, -120),
      legBack: limb(40, -110),
      armFront: limb(80, 100),
      armBack: limb(40, 120),
    },
    {
      lean: deg(-22),
      legFront: limb(98, -6),
      legBack: limb(34, -100),
      armFront: limb(60, 110),
      armBack: limb(20, 130),
    },
  ),

  // ---- Vexoris's karate: grounded, short, hard.
  'vexoris.front-kick': strike(
    { lean: deg(-4), legFront: limb(60, -110), armFront: limb(84, 40), armBack: limb(-2, 130) },
    { lean: deg(-14), legFront: limb(88, -2), legBack: limb(-10, -8), armFront: limb(70, 40), armBack: limb(0, 130) },
  ),
  'vexoris.jump-kick': strike(
    { lean: deg(-4), legFront: limb(70, -116), legBack: limb(34, -104), armFront: limb(90, 50), armBack: limb(0, 120) },
    { lean: deg(-18), legFront: limb(94, -2), legBack: limb(30, -96), armFront: limb(80, 50), armBack: limb(4, 124) },
  ),
  'vexoris.stomp': strike(
    { lean: deg(-6), legFront: limb(50, -118), legBack: limb(24, -100), armFront: limb(70, 60), armBack: limb(0, 120) },
    { lean: deg(-20), legFront: limb(70, -6), legBack: limb(10, -80), armFront: limb(60, 70), armBack: limb(0, 124) },
  ),

  // ---- Aerion's air style: light, sweeping, with the wings.
  'aerion.front-kick': strike(
    { lean: deg(4), legFront: limb(64, -112), armFront: limb(120, 40), armBack: limb(-50, 40) },
    {
      lean: deg(-16),
      legFront: limb(92, -4),
      legBack: limb(-14, -14),
      armFront: limb(140, 30),
      armBack: limb(-70, 30),
    },
  ),
  'aerion.jump-kick': strike(
    {
      lean: deg(8),
      legFront: limb(72, -118),
      legBack: limb(40, -108),
      armFront: limb(130, 40),
      armBack: limb(-60, 40),
    },
    { lean: deg(-12), legFront: limb(98, -6), legBack: limb(20, -90), armFront: limb(150, 30), armBack: limb(-80, 30) },
  ),
  'aerion.dive-kick': strike(
    { lean: deg(0), legFront: limb(50, -100), legBack: limb(26, -90), armFront: limb(150, 30), armBack: limb(-60, 30) },
    {
      lean: deg(-44),
      legFront: limb(30, -10),
      legBack: limb(14, -12),
      armFront: limb(-30, 20),
      armBack: limb(-40, 20),
    },
  ),

  // ---- Psion's psychic style: spare, slow-burning movements, the hands glowing, the body floating through them.
  // 1. Psychic palm strike: one open palm pushed out.
  'psion.palm': strike(
    { lean: deg(4), head: deg(6), armFront: limb(50, 90), armBack: limb(-20, 70), legFront: limb(14, -20) },
    {
      lean: deg(-18),
      head: deg(10),
      armFront: limb(96, 4),
      armBack: limb(-30, 60),
      legFront: limb(26, -26),
      legBack: limb(-18, -20),
    },
  ),
  // 2. Telekinetic elbow: the elbow driven forward and the hand turning over.
  'psion.elbow': strike(
    { lean: deg(8), head: deg(4), armFront: limb(-20, 130), armBack: limb(30, 100), legFront: limb(16, -22) },
    {
      lean: deg(-22),
      head: deg(12),
      armFront: limb(86, 118),
      armBack: limb(-20, 80),
      legFront: limb(30, -30),
      legBack: limb(-24, -24),
    },
  ),
  // 3. Floating spin kick: he turns in the air, the rear leg swept round with nothing under him.
  'psion.spin-kick': strike(
    {
      lean: deg(-24),
      head: deg(16),
      armFront: limb(60, 60),
      armBack: limb(-40, 70),
      legFront: limb(16, -50),
      legBack: limb(-30, -70),
    },
    {
      lean: deg(18),
      head: deg(-12),
      armFront: limb(110, 40),
      armBack: limb(-70, 30),
      legFront: limb(20, -24),
      legBack: limb(96, -8),
    },
  ),
  // 4. Double palm energy blast: both palms drawn to the hip then thrust out together.
  'psion.double-palm': strike(
    {
      lean: deg(12),
      head: deg(4),
      armFront: limb(-10, 100),
      armBack: limb(-10, 100),
      legFront: limb(16, -26),
      legBack: limb(-22, -22),
    },
    {
      lean: deg(-34),
      head: deg(14),
      armFront: limb(94, 2),
      armBack: limb(88, 4),
      legFront: limb(34, -32),
      legBack: limb(-30, -14),
    },
  ),
  // Heavy: the hands gathered high and together, the energy built, then both arms swept out and down in a wide wave.
  'psion.force-wave': strike(
    {
      lean: deg(6),
      head: deg(-6),
      armFront: limb(150, 90),
      armBack: limb(146, 92),
      legFront: limb(14, -24),
      legBack: limb(-18, -22),
    },
    {
      lean: deg(-30),
      head: deg(10),
      armFront: limb(84, 4),
      armBack: limb(70, 8),
      legFront: limb(30, -30),
      legBack: limb(-30, -16),
    },
    { lean: deg(-4), head: deg(-2), armFront: limb(120, 70), armBack: limb(116, 72), legFront: limb(16, -22) },
  ),
  // Forward tap: a flat push, the palm striking the air in front of him.
  'psion.push': strike(
    { lean: deg(0), head: deg(4), armFront: limb(60, 100), armBack: limb(-10, 90), legFront: limb(14, -22) },
    {
      lean: deg(-26),
      head: deg(10),
      armFront: limb(100, 6),
      armBack: limb(-20, 70),
      legFront: limb(30, -28),
      legBack: limb(-26, -18),
    },
  ),
  // In the air: a downward-angled palm thrust.
  'psion.air-palm': strike(
    {
      lean: deg(-6),
      head: deg(6),
      armFront: limb(90, 80),
      armBack: limb(-30, 70),
      legFront: limb(30, -60),
      legBack: limb(10, -50),
    },
    {
      lean: deg(-22),
      head: deg(12),
      armFront: limb(60, 4),
      armBack: limb(-40, 60),
      legFront: limb(36, -50),
      legBack: limb(0, -40),
    },
  ),
  // Falling: both palms pressed down, driving the air beneath him.
  'psion.down-slam': strike(
    {
      lean: deg(-4),
      head: deg(6),
      armFront: limb(130, 60),
      armBack: limb(120, 60),
      legFront: limb(20, -50),
      legBack: limb(0, -44),
    },
    {
      lean: deg(-20),
      head: deg(14),
      armFront: limb(20, 4),
      armBack: limb(10, 6),
      legFront: limb(30, -44),
      legBack: limb(-6, -40),
    },
  ),

  // ---- Geargrind's engineer style: short, heavy, piston-driven blows from a braced stance, the machine arm leading.
  // 1. Mechanical jab: the machine arm punched straight out like a piston.
  'gear.jab': strike(
    {
      lean: deg(-2),
      head: deg(-2),
      armFront: limb(70, 100),
      armBack: limb(10, 100),
      legFront: limb(18, -26),
      legBack: limb(-22, -24),
    },
    {
      lean: deg(-14),
      head: deg(-4),
      armFront: limb(88, 2),
      armBack: limb(0, 100),
      legFront: limb(28, -30),
      legBack: limb(-24, -22),
    },
  ),
  // 2. Reinforced cross: the rear arm drives across with the hips turned into it.
  'gear.cross': strike(
    {
      lean: deg(6),
      head: deg(-4),
      armFront: limb(60, 110),
      armBack: limb(-30, 120),
      legFront: limb(20, -28),
      legBack: limb(-24, -26),
    },
    {
      lean: deg(-24),
      head: deg(-6),
      armFront: limb(30, 90),
      armBack: limb(92, 4),
      legFront: limb(30, -30),
      legBack: limb(-14, -30),
    },
  ),
  // 3. Rotating elbow: the whole upper body winds round and the elbow comes through flat, with the forearm locked.
  'gear.elbow': strike(
    {
      lean: deg(-14),
      head: deg(8),
      armFront: limb(-40, 130),
      armBack: limb(20, 110),
      legFront: limb(22, -30),
      legBack: limb(-26, -28),
    },
    {
      lean: deg(22),
      head: deg(-10),
      armFront: limb(100, 126),
      armBack: limb(-30, 90),
      legFront: limb(30, -34),
      legBack: limb(-20, -30),
    },
  ),
  // 4. Hydraulic uppercut: dropped low, then the machine arm driven up from the hip with the whole body rising.
  'gear.uppercut': strike(
    {
      lean: deg(14),
      head: deg(2),
      armFront: limb(-30, 90),
      armBack: limb(30, 110),
      legFront: limb(26, -50),
      legBack: limb(-28, -44),
    },
    {
      lean: deg(-26),
      head: deg(-14),
      armFront: limb(150, 16),
      armBack: limb(-10, 100),
      legFront: limb(16, -16),
      legBack: limb(-14, -14),
    },
  ),
  // Heavy: the arm compresses back and in, shuddering, then the hydraulic fist smashes down in front of him.
  'gear.smash': strike(
    {
      lean: deg(16),
      head: deg(6),
      armFront: limb(160, 120),
      armBack: limb(40, 110),
      legFront: limb(24, -44),
      legBack: limb(-30, -40),
    },
    {
      lean: deg(-34),
      head: deg(-6),
      armFront: limb(46, 6),
      armBack: limb(10, 96),
      legFront: limb(34, -34),
      legBack: limb(-28, -22),
    },
    { lean: deg(-18), head: deg(-2), armFront: limb(60, 20), armBack: limb(10, 96), legFront: limb(28, -30) },
  ),
  // Forward tap: a piston shove, the machine arm straight out, the shoulder behind it.
  'gear.shove': strike(
    { lean: deg(4), head: deg(-2), armFront: limb(50, 120), armBack: limb(10, 100), legFront: limb(20, -26) },
    {
      lean: deg(-30),
      head: deg(-4),
      armFront: limb(94, 0),
      armBack: limb(0, 96),
      legFront: limb(34, -34),
      legBack: limb(-28, -18),
    },
  ),
  // In the air: a rocket-boosted knee driven up and forward, the arm swung back for balance.
  'gear.rocket-knee': strike(
    {
      lean: deg(4),
      head: deg(2),
      armFront: limb(60, 100),
      armBack: limb(-40, 90),
      legFront: limb(50, -90),
      legBack: limb(-10, -40),
    },
    {
      lean: deg(-12),
      head: deg(-4),
      armFront: limb(40, 80),
      armBack: limb(-50, 80),
      legFront: limb(100, -100),
      legBack: limb(-14, -30),
    },
  ),
  // Falling: both fists clasped overhead and driven down like a drop hammer.
  'gear.drop-hammer': strike(
    {
      lean: deg(-2),
      head: deg(-6),
      armFront: limb(160, 70),
      armBack: limb(156, 74),
      legFront: limb(20, -46),
      legBack: limb(-4, -42),
    },
    {
      lean: deg(-24),
      head: deg(8),
      armFront: limb(30, 6),
      armBack: limb(24, 8),
      legFront: limb(30, -40),
      legBack: limb(-8, -36),
    },
  ),

  // ---- Reson's sonic style: short rhythmic blows from a bouncing stance, the gauntlets leading, each with a snap of recoil.
  // ---- Gunsmith: two pistols. Every tap raises one gun and fires, alternating hands; the recoil kicks the arm and the body back a little.
  // Two punches and a boot (owner, 26/11/2026). Each blow shifts the weight differently: the left jab steps in off the front foot, the right
  // cross turns the whole body through from the rear hip, and the finisher leans back and drives the front boot out with the rear foot planted.
  'gunsmith.snap': strike(
    {
      lean: deg(3),
      head: deg(1),
      armFront: limb(40, 104),
      armBack: limb(34, 96),
      legFront: limb(22, -34),
      legBack: limb(-30, -26),
    },
    {
      lean: deg(-15),
      head: deg(-3),
      armFront: limb(94, 6),
      armBack: limb(28, 100),
      legFront: limb(40, -30),
      legBack: limb(-22, -24),
    },
  ),
  'gunsmith.cross': strike(
    {
      lean: deg(8),
      head: deg(2),
      armFront: limb(46, 92),
      armBack: limb(20, 118),
      legFront: limb(20, -30),
      legBack: limb(-34, -32),
    },
    {
      lean: deg(-20),
      head: deg(-5),
      armFront: limb(30, 110),
      armBack: limb(100, 4),
      legFront: limb(34, -40),
      legBack: limb(-14, -34),
    },
  ),
  'gunsmith.boot': strike(
    {
      lean: deg(12),
      head: deg(3),
      armFront: limb(70, 80),
      armBack: limb(30, 90),
      legFront: limb(64, -120),
      legBack: limb(-26, -20),
    },
    {
      lean: deg(22),
      head: deg(4),
      armFront: limb(-30, 40),
      armBack: limb(70, 50),
      legFront: limb(96, -4),
      legBack: limb(-18, -14),
    },
  ),
  'gunsmith.holster-kick': strike(
    {
      lean: deg(0),
      head: deg(0),
      armFront: limb(60, 70),
      armBack: limb(40, 80),
      legFront: limb(50, -90),
      legBack: limb(-20, -28),
    },
    {
      lean: deg(-8),
      head: deg(-2),
      armFront: limb(70, 60),
      armBack: limb(36, 80),
      legFront: limb(88, -6),
      legBack: limb(-22, -30),
    },
  ),
  'gunsmith.air': strike(
    {
      lean: deg(-2),
      head: deg(0),
      armFront: limb(76, 50),
      armBack: limb(70, 56),
      legFront: limb(50, -90),
      legBack: limb(-24, -60),
    },
    {
      lean: deg(-14),
      head: deg(-4),
      armFront: limb(100, 4),
      armBack: limb(100, 6),
      legFront: limb(60, -70),
      legBack: limb(-30, -60),
    },
  ),
  'gunsmith.point-blank': strike(
    {
      lean: deg(4),
      head: deg(-2),
      armFront: limb(140, 40),
      armBack: limb(130, 50),
      legFront: limb(30, -60),
      legBack: limb(-24, -50),
    },
    {
      lean: deg(-30),
      head: deg(10),
      armFront: limb(30, 8),
      armBack: limb(24, 12),
      legFront: limb(40, -30),
      legBack: limb(-20, -60),
    },
  ),
  'gunsmith.draw': strike(
    {
      lean: deg(8),
      head: deg(-4),
      armFront: limb(-20, 60),
      armBack: limb(-26, 60),
      legFront: limb(28, -34),
      legBack: limb(-28, -32),
    },
    {
      lean: deg(-18),
      head: deg(0),
      armFront: limb(100, 2),
      armBack: limb(98, 4),
      legFront: limb(36, -38),
      legBack: limb(-30, -34),
    },
  ),
  'sickle.low': strike(
    {
      lean: deg(-38),
      head: deg(22),
      armFront: limb(10, 30),
      armBack: limb(14, 40),
      legFront: limb(40, -90),
      legBack: limb(-24, -80),
    },
    {
      lean: deg(-48),
      head: deg(26),
      armFront: limb(70, 8),
      armBack: limb(14, 40),
      legFront: limb(50, -90),
      legBack: limb(-26, -80),
    },
  ),
  'sickle.sweep': strike(
    {
      lean: deg(-34),
      head: deg(20),
      armFront: limb(-30, 40),
      armBack: limb(20, 50),
      legFront: limb(44, -96),
      legBack: limb(-24, -84),
    },
    {
      lean: deg(-52),
      head: deg(26),
      armFront: limb(100, 6),
      armBack: limb(30, 50),
      legFront: limb(54, -90),
      legBack: limb(-30, -80),
    },
  ),
  'sickle.rising': strike(
    {
      lean: deg(-54),
      head: deg(26),
      armFront: limb(0, 40),
      armBack: limb(16, 50),
      legFront: limb(40, -100),
      legBack: limb(-26, -84),
    },
    {
      lean: deg(-30),
      head: deg(10),
      armFront: limb(150, 10),
      armBack: limb(20, 50),
      legFront: limb(48, -80),
      legBack: limb(-30, -70),
    },
  ),
  'sickle.spin': strike(
    {
      lean: deg(-44),
      head: deg(24),
      armFront: limb(-50, 40),
      armBack: limb(40, 60),
      legFront: limb(46, -96),
      legBack: limb(-30, -84),
    },
    {
      lean: deg(-50),
      head: deg(26),
      armFront: limb(110, 6),
      armBack: limb(-60, 50),
      legFront: limb(60, -90),
      legBack: limb(-34, -84),
    },
  ),
  'sickle.lunge': strike(
    {
      lean: deg(-50),
      head: deg(24),
      armFront: limb(14, 36),
      armBack: limb(8, 40),
      legFront: limb(34, -100),
      legBack: limb(-20, -90),
    },
    {
      lean: deg(-60),
      head: deg(30),
      armFront: limb(84, 6),
      armBack: limb(70, 10),
      legFront: limb(62, -80),
      legBack: limb(-30, -70),
    },
  ),
  'sickle.leap': strike(
    {
      lean: deg(-40),
      head: deg(22),
      armFront: limb(30, 40),
      armBack: limb(20, 50),
      legFront: limb(40, -100),
      legBack: limb(-24, -90),
    },
    {
      lean: deg(-24),
      head: deg(10),
      armFront: limb(120, 10),
      armBack: limb(60, 40),
      legFront: limb(60, -70),
      legBack: limb(-34, -70),
    },
  ),
  'sickle.stab': strike(
    {
      lean: deg(-20),
      head: deg(10),
      armFront: limb(150, 40),
      armBack: limb(60, 60),
      legFront: limb(40, -90),
      legBack: limb(-24, -80),
    },
    {
      lean: deg(-56),
      head: deg(30),
      armFront: limb(30, 6),
      armBack: limb(20, 30),
      legFront: limb(50, -100),
      legBack: limb(-26, -90),
    },
  ),
  'sickle.dig': strike(
    {
      lean: deg(-60),
      head: deg(30),
      armFront: limb(-40, 40),
      armBack: limb(10, 50),
      legFront: limb(40, -110),
      legBack: limb(-24, -100),
    },
    {
      lean: deg(-30),
      head: deg(8),
      armFront: limb(160, 8),
      armBack: limb(30, 50),
      legFront: limb(50, -90),
      legBack: limb(-30, -80),
    },
  ),
  // ---- Voltar fights Wing Chun (owner, 26/11/2026): a narrow, knees-in stance, short blows straight down the centreline from a tight guard, fists
  // turning over at the end, elbows kept low and in, quick low kicks, and a pak sao (parrying slap) leading the elbow. Always forward, never wide.
  'voltar.jab': strike(
    {
      lean: deg(-6),
      head: deg(2),
      armFront: limb(52, 126),
      armBack: limb(46, 122),
      legFront: limb(16, -30),
      legBack: limb(-14, -28),
    },
    {
      lean: deg(-14),
      head: deg(-2),
      armFront: limb(86, 4),
      armBack: limb(50, 124),
      legFront: limb(20, -32),
      legBack: limb(-16, -28),
    },
  ),
  'voltar.cross': strike(
    {
      lean: deg(-8),
      head: deg(2),
      armFront: limb(48, 128),
      armBack: limb(62, 118),
      legFront: limb(18, -30),
      legBack: limb(-14, -28),
    },
    {
      lean: deg(-18),
      head: deg(-4),
      armFront: limb(50, 126),
      armBack: limb(88, 4),
      legFront: limb(22, -34),
      legBack: limb(-12, -30),
    },
  ),
  'voltar.elbow': strike(
    {
      lean: deg(-4),
      head: deg(0),
      armFront: limb(96, 60),
      armBack: limb(40, 126),
      legFront: limb(18, -30),
      legBack: limb(-14, -28),
    },
    {
      lean: deg(-20),
      head: deg(-4),
      armFront: limb(52, 150),
      armBack: limb(76, 70),
      legFront: limb(26, -36),
      legBack: limb(-16, -30),
    },
  ),
  'voltar.spin-kick': strike(
    {
      lean: deg(2),
      head: deg(2),
      armFront: limb(60, 120),
      armBack: limb(54, 122),
      legFront: limb(36, -78),
      legBack: limb(-14, -30),
    },
    {
      lean: deg(-12),
      head: deg(-2),
      armFront: limb(76, 100),
      armBack: limb(48, 120),
      legFront: limb(86, -8),
      legBack: limb(-16, -34),
    },
  ),
  'voltar.dart': strike(
    {
      lean: deg(-4),
      head: deg(0),
      armFront: limb(60, 118),
      armBack: limb(50, 120),
      legFront: limb(40, -84),
      legBack: limb(-14, -30),
    },
    {
      lean: deg(-10),
      head: deg(-2),
      armFront: limb(70, 104),
      armBack: limb(52, 118),
      legFront: limb(70, -14),
      legBack: limb(-14, -34),
    },
  ),
  'voltar.air-bolt': strike(
    {
      lean: deg(-2),
      head: deg(0),
      armFront: limb(56, 124),
      armBack: limb(50, 122),
      legFront: limb(50, -90),
      legBack: limb(-24, -56),
    },
    {
      lean: deg(-16),
      head: deg(-4),
      armFront: limb(88, 6),
      armBack: limb(52, 120),
      legFront: limb(72, -14),
      legBack: limb(-30, -60),
    },
  ),
  'voltar.down-strike': strike(
    {
      lean: deg(4),
      head: deg(-4),
      armFront: limb(120, 70),
      armBack: limb(110, 76),
      legFront: limb(30, -84),
      legBack: limb(-24, -64),
    },
    {
      lean: deg(-34),
      head: deg(12),
      armFront: limb(36, 18),
      armBack: limb(30, 24),
      legFront: limb(50, -8),
      legBack: limb(-18, -74),
    },
  ),
  'voltar.surge': strike(
    {
      lean: deg(6),
      head: deg(-4),
      armFront: limb(54, 130),
      armBack: limb(50, 130),
      legFront: limb(20, -40),
      legBack: limb(-18, -36),
    },
    {
      lean: deg(-28),
      head: deg(-2),
      armFront: limb(90, 4),
      armBack: limb(88, 6),
      legFront: limb(40, -44),
      legBack: limb(-26, -34),
    },
  ),
  // 1. Sonic jab: a quick jab with the forearm ring turned to face the target.
  'reson.jab': strike(
    {
      lean: deg(-2),
      head: deg(-2),
      armFront: limb(62, 112),
      armBack: limb(44, 120),
      legFront: limb(20, -26),
      legBack: limb(-24, -24),
    },
    {
      lean: deg(-12),
      head: deg(-4),
      armFront: limb(86, 6),
      armBack: limb(46, 118),
      legFront: limb(28, -30),
      legBack: limb(-26, -22),
    },
  ),
  // 2. Resonance cross: the rear gauntlet driven through, the chest turning with it.
  'reson.cross': strike(
    {
      lean: deg(8),
      head: deg(-4),
      armFront: limb(70, 120),
      armBack: limb(-10, 124),
      legFront: limb(22, -28),
      legBack: limb(-26, -26),
    },
    {
      lean: deg(-22),
      head: deg(-6),
      armFront: limb(44, 110),
      armBack: limb(90, 4),
      legFront: limb(30, -32),
      legBack: limb(-16, -30),
    },
  ),
  // 3. Vibrating elbow: the elbow shaken as it drives in, the forearm held tight to the body.
  'reson.elbow': strike(
    {
      lean: deg(-8),
      head: deg(4),
      armFront: limb(-26, 132),
      armBack: limb(40, 116),
      legFront: limb(22, -30),
      legBack: limb(-26, -28),
    },
    {
      lean: deg(18),
      head: deg(-6),
      armFront: limb(96, 122),
      armBack: limb(30, 110),
      legFront: limb(30, -34),
      legBack: limb(-22, -28),
    },
  ),
  // 4. Double palm shockwave: both gauntlets drawn back to the ribs, then thrust together palms out.
  'reson.double-palm': strike(
    {
      lean: deg(10),
      head: deg(2),
      armFront: limb(-14, 112),
      armBack: limb(-14, 112),
      legFront: limb(20, -30),
      legBack: limb(-24, -26),
    },
    {
      lean: deg(-26),
      head: deg(-4),
      armFront: limb(90, 2),
      armBack: limb(82, 4),
      legFront: limb(34, -34),
      legBack: limb(-26, -22),
    },
  ),
  // Heavy: both gauntlets brought together at the chest and held, shaking, then thrown apart and out in a short blast.
  'reson.gauntlet-blast': strike(
    {
      lean: deg(12),
      head: deg(4),
      armFront: limb(74, 128),
      armBack: limb(66, 130),
      legFront: limb(22, -40),
      legBack: limb(-28, -36),
    },
    {
      lean: deg(-30),
      head: deg(-6),
      armFront: limb(100, 6),
      armBack: limb(60, 8),
      legFront: limb(34, -32),
      legBack: limb(-30, -20),
    },
    { lean: deg(0), head: deg(-2), armFront: limb(84, 138), armBack: limb(80, 140), legFront: limb(22, -34) },
  ),
  // Forward tap: a flat shove with the heel of the gauntlet, shoulder behind it.
  'reson.shove': strike(
    { lean: deg(2), head: deg(-2), armFront: limb(52, 118), armBack: limb(36, 120), legFront: limb(20, -26) },
    {
      lean: deg(-26),
      head: deg(-4),
      armFront: limb(98, 4),
      armBack: limb(40, 114),
      legFront: limb(34, -32),
      legBack: limb(-28, -18),
    },
  ),
  // In the air: a ringing downward-angled palm strike, the other gauntlet held back.
  'reson.air-chime': strike(
    {
      lean: deg(-4),
      head: deg(2),
      armFront: limb(110, 90),
      armBack: limb(-20, 100),
      legFront: limb(30, -62),
      legBack: limb(10, -52),
    },
    {
      lean: deg(-20),
      head: deg(8),
      armFront: limb(54, 4),
      armBack: limb(-30, 90),
      legFront: limb(34, -56),
      legBack: limb(0, -44),
    },
  ),
  // Falling: both gauntlets slammed down together, the shockwave dropped under him.
  'reson.bass-drop': strike(
    {
      lean: deg(-2),
      head: deg(-2),
      armFront: limb(140, 80),
      armBack: limb(134, 84),
      legFront: limb(22, -48),
      legBack: limb(0, -44),
    },
    {
      lean: deg(-22),
      head: deg(10),
      armFront: limb(14, 6),
      armBack: limb(8, 8),
      legFront: limb(30, -42),
      legBack: limb(-6, -38),
    },
  ),

  // ---- Chronos's temporal style: exact, economical movements; each blow lands a hair late or early, like a stuttering clock.
  // 1. Forward jab: the dial arm snapped straight out, dead level.
  'chrono.jab': strike(
    {
      lean: deg(-2),
      head: deg(0),
      armFront: limb(74, 70),
      armBack: limb(-14, 112),
      legFront: limb(16, -24),
      legBack: limb(-20, -22),
    },
    {
      lean: deg(-10),
      head: deg(0),
      armFront: limb(90, 2),
      armBack: limb(-18, 114),
      legFront: limb(22, -26),
      legBack: limb(-22, -22),
    },
  ),
  // 2. Reverse palm strike: the rear hand swept across and out, the hips turned a quarter.
  'chrono.palm': strike(
    {
      lean: deg(6),
      head: deg(-2),
      armFront: limb(60, 90),
      armBack: limb(-40, 100),
      legFront: limb(18, -26),
      legBack: limb(-24, -24),
    },
    {
      lean: deg(-18),
      head: deg(-2),
      armFront: limb(30, 100),
      armBack: limb(92, 6),
      legFront: limb(26, -30),
      legBack: limb(-18, -26),
    },
  ),
  // 3. Temporal spinning kick: a full turn on the standing foot with the other leg swept flat, the arms held in.
  'chrono.spin-kick': strike(
    {
      lean: deg(-26),
      head: deg(14),
      armFront: limb(50, 90),
      armBack: limb(-30, 90),
      legFront: limb(14, -44),
      legBack: limb(-28, -66),
    },
    {
      lean: deg(20),
      head: deg(-12),
      armFront: limb(70, 80),
      armBack: limb(-50, 70),
      legFront: limb(18, -22),
      legBack: limb(98, -6),
    },
  ),
  // 4. Delayed impact: the palm drawn back, held a beat, and then driven out after the body has already stopped.
  'chrono.echo-impact': strike(
    {
      lean: deg(8),
      head: deg(2),
      armFront: limb(-20, 120),
      armBack: limb(-10, 112),
      legFront: limb(20, -28),
      legBack: limb(-22, -26),
    },
    {
      lean: deg(-22),
      head: deg(-2),
      armFront: limb(88, 4),
      armBack: limb(76, 10),
      legFront: limb(30, -30),
      legBack: limb(-24, -24),
    },
    { lean: deg(0), head: deg(0), armFront: limb(40, 100), armBack: limb(30, 104), legFront: limb(18, -26) },
  ),
  // Heavy: the fist drawn up and back with energy gathering, a long held pause, then the whole arm thrown straight through.
  'chrono.temporal-fist': strike(
    {
      lean: deg(14),
      head: deg(4),
      armFront: limb(-34, 132),
      armBack: limb(30, 110),
      legFront: limb(22, -36),
      legBack: limb(-28, -32),
    },
    {
      lean: deg(-32),
      head: deg(-6),
      armFront: limb(96, 2),
      armBack: limb(40, 112),
      legFront: limb(36, -34),
      legBack: limb(-30, -20),
    },
    { lean: deg(2), head: deg(0), armFront: limb(24, 126), armBack: limb(30, 110), legFront: limb(20, -30) },
  ),
  // Forward tap: a step that skips a moment, the dial arm reaching with the foot.
  'chrono.lunge': strike(
    { lean: deg(4), head: deg(0), armFront: limb(60, 100), armBack: limb(-10, 108), legFront: limb(20, -26) },
    {
      lean: deg(-28),
      head: deg(-2),
      armFront: limb(90, 2),
      armBack: limb(-20, 100),
      legFront: limb(40, -30),
      legBack: limb(-34, -18),
    },
  ),
  // In the air: a kick that arrives from nowhere, the leg snapped out forward.
  'chrono.slip-kick': strike(
    {
      lean: deg(0),
      head: deg(0),
      armFront: limb(50, 90),
      armBack: limb(-20, 100),
      legFront: limb(40, -100),
      legBack: limb(0, -70),
    },
    {
      lean: deg(-12),
      head: deg(-4),
      armFront: limb(40, 80),
      armBack: limb(-30, 90),
      legFront: limb(94, -8),
      legBack: limb(-4, -60),
    },
  ),
  // Falling: a hard drop, the whole body folded and extended straight down in an instant.
  'chrono.drop': strike(
    {
      lean: deg(10),
      head: deg(4),
      armFront: limb(120, 90),
      armBack: limb(110, 92),
      legFront: limb(30, -70),
      legBack: limb(6, -60),
    },
    {
      lean: deg(-18),
      head: deg(8),
      armFront: limb(20, 6),
      armBack: limb(12, 8),
      legFront: limb(26, -30),
      legBack: limb(-8, -26),
    },
  ),

  // ---- Prismor's unarmed fighting (owner 22/11/2026: ordinary stickman punches with proper arm extension, body turn and recovery).
  // 1. Lead punch: a straight jab from the guard, the shoulder turning in behind it, the other fist kept up by the chin.
  'prism.jab': strike(
    {
      lean: deg(-4),
      head: deg(-2),
      armFront: limb(46, 104),
      armBack: limb(40, 112),
      legFront: limb(24, -28),
      legBack: limb(-28, -24),
    },
    {
      lean: deg(-16),
      head: deg(-4),
      armFront: limb(92, 4),
      armBack: limb(44, 110),
      legFront: limb(32, -30),
      legBack: limb(-32, -22),
    },
  ),
  // 2. Rear cross: the back fist drives through with the hips and shoulders, the lead hand guarding.
  'prism.hook': strike(
    {
      lean: deg(6),
      head: deg(0),
      armFront: limb(56, 104),
      armBack: limb(18, 122),
      legFront: limb(26, -30),
      legBack: limb(-30, -28),
    },
    {
      lean: deg(-26),
      head: deg(6),
      armFront: limb(50, 108),
      armBack: limb(96, 6),
      legFront: limb(36, -34),
      legBack: limb(-36, -22),
    },
  ),
  // 3. Swinging hook: the lead arm pulled wide and swung round in a flat arc, the body turning with it.
  'prism.elbow': strike(
    {
      lean: deg(10),
      head: deg(2),
      armFront: limb(-30, 96),
      armBack: limb(44, 112),
      legFront: limb(26, -30),
      legBack: limb(-30, -28),
    },
    {
      lean: deg(-22),
      head: deg(-6),
      armFront: limb(100, 66),
      armBack: limb(46, 112),
      legFront: limb(34, -34),
      legBack: limb(-34, -26),
    },
  ),
  // Heavy overhand: the fist cocked high and held, then thrown down on the target with the whole body behind it.
  'prism.crush': strike(
    {
      lean: deg(16),
      head: deg(-12),
      armFront: limb(170, 40),
      armBack: limb(30, 60),
      legFront: limb(24, -36),
      legBack: limb(-30, -32),
    },
    {
      lean: deg(-42),
      head: deg(16),
      armFront: limb(36, 4),
      armBack: limb(-30, 50),
      legFront: limb(56, -56),
      legBack: limb(-44, -28),
    },
    { lean: deg(-6), head: deg(-4), armFront: limb(120, 50), armBack: limb(10, 60), legFront: limb(24, -30) },
  ),
  // Forward tap: a shoulder shove, the arm braced across the body.
  'prism.shove': strike(
    { lean: deg(2), head: deg(-2), armFront: limb(50, 90), armBack: limb(10, 60), legFront: limb(22, -28) },
    {
      lean: deg(-28),
      head: deg(-4),
      armFront: limb(70, 100),
      armBack: limb(-10, 50),
      legFront: limb(36, -32),
      legBack: limb(-34, -20),
    },
  ),
  // In the air: a rising uppercut thrown up and forward.
  'prism.air-spike': strike(
    {
      lean: deg(-4),
      head: deg(0),
      armFront: limb(40, 70),
      armBack: limb(-20, 60),
      legFront: limb(26, -50),
      legBack: limb(0, -40),
    },
    {
      lean: deg(-18),
      head: deg(-4),
      armFront: limb(120, 6),
      armBack: limb(-30, 50),
      legFront: limb(30, -46),
      legBack: limb(-6, -36),
    },
  ),
  // Falling: the fist driven straight down in a hammer-fist drop.
  'prism.drop': strike(
    {
      lean: deg(0),
      head: deg(-4),
      armFront: limb(160, 60),
      armBack: limb(20, 60),
      legFront: limb(24, -44),
      legBack: limb(-2, -40),
    },
    {
      lean: deg(-24),
      head: deg(10),
      armFront: limb(10, 6),
      armBack: limb(-20, 50),
      legFront: limb(30, -38),
      legBack: limb(-8, -34),
    },
  ),

  // ---- Prismor's Shard Blade (owner 22/11/2026, swung properly 25/12/2026): a five-blow dual-sword combo and a two-handed hammer slam. `held` says where
  // each blade points (`wristTo`): cocked behind the hand before a cut, past it after.
  // Blade A: the front blade from over the shoulder, down and across in front of him.
  'prism.blade-a': strike(
    held(
      {
        lean: deg(10),
        head: deg(-8),
        armFront: limb(158, 62),
        armBack: limb(24, 84),
        legFront: limb(22, -36),
        legBack: limb(-32, -30),
      },
      268,
      128,
    ),
    held(
      {
        lean: deg(-22),
        head: deg(10),
        armFront: limb(52, 6),
        armBack: limb(-46, 58),
        legFront: limb(48, -48),
        legBack: limb(-42, -14),
      },
      52,
      66,
    ),
  ),
  // Blade B: out of that, the rear blade swings up and across from behind the hip.
  'prism.blade-b': strike(
    held(
      {
        lean: deg(-14),
        head: deg(6),
        armBack: limb(-58, 26),
        armFront: limb(48, 40),
        legFront: limb(44, -56),
        legBack: limb(-36, -34),
      },
      96,
      -96,
    ),
    held(
      {
        lean: deg(4),
        head: deg(-4),
        armBack: limb(122, 6),
        armFront: limb(-34, 62),
        legFront: limb(40, -30),
        legBack: limb(-44, -18),
      },
      70,
      146,
    ),
  ),
  // Crossing blades: one high, one low, thrown wide open; then both shear shut in front of him.
  'prism.blade-cross': strike(
    held(
      {
        lean: deg(12),
        head: deg(-10),
        armFront: limb(148, 48),
        armBack: limb(-64, 30),
        legFront: limb(20, -40),
        legBack: limb(-34, -36),
      },
      252,
      -84,
    ),
    held(
      {
        lean: deg(-20),
        head: deg(8),
        armFront: limb(70, 22),
        armBack: limb(92, 14),
        legFront: limb(50, -50),
        legBack: limb(-44, -14),
      },
      54,
      134,
    ),
  ),
  // Twin thrust: both hilts drawn back to the hips with the points already on him, then driven out together behind a long lunge.
  'prism.blade-thrust': strike(
    held(
      {
        lean: deg(8),
        head: deg(-6),
        armFront: limb(-46, 124),
        armBack: limb(-62, 132),
        legFront: limb(18, -44),
        legBack: limb(-30, -42),
      },
      84,
      88,
    ),
    held(
      {
        lean: deg(-28),
        head: deg(16),
        armFront: limb(118, 2),
        armBack: limb(106, 8),
        legFront: limb(62, -60),
        legBack: limb(-52, -8),
      },
      118,
      112,
    ),
  ),
  // Blade punch: the back fist wound up past the hip, then driven straight out as the hand turns into a blade.
  'prism.blade-finale': strike(
    held(
      {
        lean: deg(12),
        head: deg(-8),
        armBack: limb(-66, 96),
        armFront: limb(58, 34),
        legFront: limb(20, -42),
        legBack: limb(-36, -44),
      },
      112,
      30,
    ),
    held(
      {
        lean: deg(-26),
        head: deg(14),
        armBack: limb(116, 2),
        armFront: limb(-38, 60),
        legFront: limb(60, -56),
        legBack: limb(-52, -8),
      },
      64,
      118,
    ),
  ),
  // Crystal hammer: it grows between both hands held low before him, is heaved back over the shoulder until its weight pulls him upright, and comes down
  // over the top with his whole body behind it. The rear hand slides along the haft (`secondHand`).
  'prism.hammer': strike(
    held(
      {
        lean: deg(20),
        head: deg(-14),
        armFront: limb(150, 66),
        armBack: limb(146, 60),
        legFront: limb(14, -46),
        legBack: limb(-38, -44),
      },
      262,
      262,
    ),
    held(
      {
        lean: deg(-46),
        head: deg(28),
        armFront: limb(82, 4),
        armBack: limb(66, 18),
        legFront: limb(72, -84),
        legBack: limb(-54, -10),
      },
      84,
      84,
    ),
    held(
      {
        lean: deg(-14),
        head: deg(6),
        armFront: limb(34, 40),
        armBack: limb(8, 56),
        legFront: limb(34, -58),
        legBack: limb(-30, -50),
      },
      108,
      108,
    ),
  ),

  // ---- Prismor's Crystal Longsword (owner 16/12/2026; its arcs 25/12/2026): both hands on one long hilt, the whole body carrying the weight (wide stance,
  // long wind-ups, the hips driving each cut).
  // Falling cut: the sword hauled up and back over the shoulder, then pulled down across the body with the weight stepping forward.
  'prism.long-a': strike(
    held(
      {
        lean: deg(16),
        head: deg(-12),
        armFront: limb(152, 58),
        armBack: limb(146, 64),
        legFront: limb(16, -38),
        legBack: limb(-36, -36),
      },
      258,
      258,
    ),
    held(
      {
        lean: deg(-28),
        head: deg(14),
        armFront: limb(82, 8),
        armBack: limb(66, 24),
        legFront: limb(58, -62),
        legBack: limb(-48, -8),
      },
      88,
      88,
    ),
  ),
  // Rising backhand cut: the blade dropped behind the rear hip with the shoulders turned, then swung up and through.
  'prism.long-b': strike(
    held(
      {
        lean: deg(-18),
        head: deg(8),
        armFront: limb(-6, 34),
        armBack: limb(-34, 30),
        legFront: limb(46, -66),
        legBack: limb(-36, -38),
      },
      -72,
      -72,
    ),
    held(
      {
        lean: deg(10),
        head: deg(-10),
        armFront: limb(134, 8),
        armBack: limb(120, 28),
        legFront: limb(40, -26),
        legBack: limb(-48, -18),
      },
      158,
      158,
    ),
  ),
  // Spinning cut: crouched with the blade drawn in tight, then both arms flung out level as the body turns a full circle (the turn is the view's).
  'prism.long-spin': turning(
    'spin',
    held(
      {
        lean: deg(-10),
        head: deg(6),
        armFront: limb(30, 92),
        armBack: limb(12, 104),
        legFront: limb(40, -70),
        legBack: limb(-38, -58),
      },
      196,
      196,
    ),
    held(
      {
        lean: deg(-8),
        head: deg(2),
        armFront: limb(96, 4),
        armBack: limb(88, 10),
        legFront: limb(38, -52),
        legBack: limb(-42, -34),
      },
      98,
      98,
    ),
  ),
  // Sweeping cut: the blade wound all the way back behind the hip with the body coiled, then released in one long, wide arc.
  'prism.long-sweep': strike(
    held(
      {
        lean: deg(18),
        head: deg(-14),
        armFront: limb(-34, 34),
        armBack: limb(-62, 30),
        legFront: limb(12, -52),
        legBack: limb(-46, -50),
      },
      -104,
      -104,
    ),
    held(
      {
        lean: deg(-32),
        head: deg(18),
        armFront: limb(120, 4),
        armBack: limb(106, 16),
        legFront: limb(68, -64),
        legBack: limb(-56, -6),
      },
      128,
      128,
    ),
  ),

  // ---- Standard kicks (shared default: a plain, readable version of each).
  // Hexon: heavy, committed brawling. Every blow loads through the hips and follows through past the body.
  'wraithwitch.gauntlet-jab': strike(
    { lean: deg(-6), armFront: limb(10, 135), armBack: limb(30, 110), legFront: limb(24, -30) },
    { lean: deg(-20), armFront: limb(92, 6), armBack: limb(5, 120), legFront: limb(34, -34), legBack: limb(-28, -10) },
  ),
  'wraithwitch.grave-hook': strike(
    { lean: deg(6), armBack: limb(-55, 95), armFront: limb(55, 115), legBack: limb(-20, -34) },
    {
      lean: deg(-30),
      head: deg(8),
      armBack: limb(104, 55),
      armFront: limb(0, 115),
      legFront: limb(42, -48),
      legBack: limb(-34, -6),
    },
  ),
  'wraithwitch.boot': strike(
    { lean: deg(10), legFront: limb(84, -122), armFront: limb(45, 100), armBack: limb(-20, 100) },
    { lean: deg(24), head: deg(-10), legFront: limb(98, -4), armFront: limb(-5, 70), armBack: limb(-45, 75) },
  ),
  'wraithwitch.spur-knee': strike(
    { lean: deg(-14), armFront: limb(110, 40), armBack: limb(90, 60), legBack: limb(-30, -20) },
    {
      lean: deg(14),
      head: deg(-6),
      legFront: limb(112, -140),
      armFront: limb(35, 115),
      armBack: limb(-20, 100),
      legBack: limb(-14, -2),
    },
  ),
  // The finisher: both fists up behind the head, then everything he has, down.
  'wraithwitch.hex-hammer': strike(
    { lean: deg(22), head: deg(-12), armFront: limb(150, 55), armBack: limb(140, 70), legFront: limb(20, -20) },
    {
      lean: deg(-46),
      head: deg(16),
      armFront: limb(48, 12),
      armBack: limb(36, 24),
      legFront: limb(62, -82),
      legBack: limb(-30, -40),
    },
  ),
  'wraithwitch.tombstone': strike(
    {
      lean: deg(20),
      head: deg(-8),
      armFront: limb(-60, 110),
      armBack: limb(60, 90),
      legBack: limb(-26, -44),
      legFront: limb(36, -40),
    },
    {
      lean: deg(-40),
      head: deg(12),
      armFront: limb(86, 4),
      armBack: limb(-40, 90),
      legFront: limb(56, -64),
      legBack: limb(-38, -4),
    },
    { lean: deg(6), armFront: limb(-20, 100), legBack: limb(-20, -40) },
  ),
  'wraithwitch.falling-heel': strike(
    {
      lean: deg(10),
      legFront: limb(120, -30),
      legBack: limb(10, -100),
      armFront: limb(120, 50),
      armBack: limb(-40, 70),
    },
    {
      lean: deg(-12),
      legFront: limb(44, -6),
      legBack: limb(-20, -110),
      armFront: limb(40, 90),
      armBack: limb(-60, 60),
    },
  ),
  // The Spiritual Monk's tiger style: every claw starts from the ribs or the shoulder and rakes down through the mark, the other hand always home.
  // On his feet he sinks onto the rear leg and drives off it into a long bow stance; in the air his legs stay folded (`seated`).
  'monk.tiger-paw': strike(
    {
      lean: deg(5),
      twist: -0.4,
      armFront: limb(-28, 126),
      armBack: limb(30, 78),
      legFront: limb(58, -92),
      legBack: limb(-14, -70),
    },
    {
      lean: deg(-13),
      twist: 0.4,
      armFront: limb(84, 8),
      armBack: limb(-34, 116),
      legFront: limb(64, -80),
      legBack: limb(-50, -8),
    },
  ),
  // The far claw comes over the top and rakes down.
  'monk.raking-claw': strike(
    {
      lean: deg(4),
      twist: 0.5,
      head: deg(-4),
      armFront: limb(48, 60),
      armBack: limb(116, 62),
      legFront: limb(64, -80),
      legBack: limb(-50, -8),
    },
    {
      lean: deg(-17),
      twist: -0.6,
      head: deg(6),
      armFront: limb(-32, 118),
      armBack: limb(64, 12),
      legFront: limb(72, -96),
      legBack: limb(-58, -6),
    },
  ),
  // One claw at the throat and one at the belly, together.
  'monk.tiger-jaws': strike(
    {
      lean: deg(9),
      head: deg(-4),
      armFront: limb(-20, 134),
      armBack: limb(-36, 122),
      legFront: limb(58, -92),
      legBack: limb(-14, -70),
    },
    {
      lean: deg(-18),
      head: deg(8),
      armFront: limb(98, 10),
      armBack: limb(52, 20),
      legFront: limb(64, -80),
      legBack: limb(-50, -8),
    },
  ),
  // Rears up with both claws over his head and drops his whole weight behind them.
  'monk.tiger-pounce': strike(
    {
      lean: deg(14),
      head: deg(-12),
      armFront: limb(136, 44),
      armBack: limb(122, 54),
      legFront: limb(92, -112),
      legBack: limb(-6, -34),
    },
    {
      lean: deg(-28),
      head: deg(12),
      armFront: limb(74, 8),
      armBack: limb(60, 12),
      legFront: limb(72, -96),
      legBack: limb(-58, -6),
    },
    { lean: deg(-8), armFront: limb(20, 104), armBack: limb(4, 112), legFront: limb(64, -80), legBack: limb(-50, -8) },
  ),
  // The far claw wound back beside the ear while the near one measures the distance; then hip, shoulder and claw go through in one line.
  'monk.descending-tiger': strike(
    {
      lean: deg(15),
      head: deg(-8),
      twist: 0.8,
      armFront: limb(76, 14),
      armBack: limb(-52, 138),
      legFront: limb(58, -92),
      legBack: limb(-14, -70),
    },
    {
      lean: deg(-26),
      head: deg(12),
      twist: -0.8,
      armFront: limb(-34, 118),
      armBack: limb(88, 4),
      legFront: limb(72, -96),
      legBack: limb(-58, -6),
    },
    {
      lean: deg(3),
      twist: 0.3,
      armFront: limb(62, 34),
      armBack: limb(-20, 124),
      legFront: limb(64, -80),
      legBack: limb(-50, -8),
    },
  ),
  'monk.falling-tiger': strike(
    { lean: deg(12), head: deg(-12), armFront: limb(148, 30), armBack: limb(128, 46) },
    { lean: deg(-32), head: deg(14), armFront: limb(48, 8), armBack: limb(30, 16) },
  ),
  // The Jade Monkey King's staff: a wide sweep, the butt swung up from under it as he turns through, and a thrust with his whole length behind it.
  'staff.sweep': strike(
    held(
      {
        lean: deg(8),
        head: deg(-4),
        twist: -0.9,
        armFront: limb(-6, 96),
        armBack: limb(-34, 108),
        legFront: limb(40, -62),
        legBack: limb(-26, -58),
      },
      238,
      238,
    ),
    held(
      {
        lean: deg(-22),
        head: deg(12),
        twist: 0.9,
        armFront: limb(84, 12),
        armBack: limb(52, 46),
        legFront: limb(58, -76),
        legBack: limb(-48, -14),
      },
      78,
      78,
    ),
  ),
  'staff.butt': strike(
    held(
      {
        lean: deg(-26),
        head: deg(16),
        twist: 0.7,
        armFront: limb(64, 34),
        armBack: limb(24, 80),
        legFront: limb(66, -98),
        legBack: limb(-30, -56),
      },
      112,
      112,
    ),
    held(
      {
        lean: deg(-6),
        head: deg(-6),
        twist: -0.8,
        armFront: limb(46, 74),
        armBack: limb(92, 24),
        legFront: limb(44, -40),
        legBack: limb(-34, -10),
      },
      288,
      288,
    ),
  ),
  'staff.thrust': strike(
    held(
      {
        lean: deg(12),
        head: deg(-6),
        twist: -0.8,
        armFront: limb(-22, 108),
        armBack: limb(-54, 104),
        legFront: limb(62, -108),
        legBack: limb(-22, -52),
      },
      90,
      90,
    ),
    held(
      {
        lean: deg(-34),
        head: deg(22),
        twist: 0.8,
        armFront: limb(90, 2),
        armBack: limb(62, 34),
        legFront: limb(70, -72),
        legBack: limb(-56, -2),
      },
      90,
      90,
    ),
  ),
  // Up on one leg with it whirled right back over his head, and the whole of him comes down after it.
  'staff.smash': strike(
    held(
      {
        lean: deg(16),
        head: deg(-14),
        armFront: limb(150, 46),
        armBack: limb(138, 62),
        legFront: limb(86, -112),
        legBack: limb(-8, -14),
      },
      238,
      238,
    ),
    held(
      {
        lean: deg(-42),
        head: deg(22),
        armFront: limb(62, 6),
        armBack: limb(40, 28),
        legFront: limb(72, -92),
        legBack: limb(-46, -20),
      },
      92,
      92,
    ),
    held({ lean: deg(4), armFront: limb(74, 84), armBack: limb(54, 98) }, 150, 150),
  ),
  'std.front-kick': strike(
    { lean: deg(8), legFront: limb(80, -115), armFront: limb(70, 110), armBack: limb(50, 130) },
    { lean: deg(16), head: deg(-6), legFront: limb(96, -4), armFront: limb(40, 90), armBack: limb(-30, 60) },
  ),
  'std.side-kick': strike(
    { lean: deg(14), legFront: limb(95, -125), armFront: limb(60, 100) },
    { lean: deg(30), head: deg(-14), legFront: limb(98, -2), armFront: limb(10, 60), armBack: limb(-40, 40) },
  ),
  'std.roundhouse': strike(
    { lean: deg(10), legFront: limb(70, -120), armFront: limb(80, 100), armBack: limb(30, 120) },
    { lean: deg(24), head: deg(-10), legFront: limb(104, -18), armFront: limb(20, 70), armBack: limb(-30, 50) },
  ),
  'std.back-kick': strike(
    { lean: deg(-30), head: deg(20), legBack: limb(-20, -110), armFront: limb(70, 110) },
    { lean: deg(-44), head: deg(30), legBack: limb(-95, -4), armFront: limb(60, 100), armBack: limb(20, 90) },
  ),
  'std.axe-kick': strike(
    { lean: deg(18), legFront: limb(150, -10), armFront: limb(40, 80), armBack: limb(-20, 60) },
    { lean: deg(-10), head: deg(18), legFront: limb(60, -4), armFront: limb(70, 110), armBack: limb(40, 120) },
  ),
  'std.spinning-kick': strike(
    { lean: deg(-26), head: deg(24), legBack: limb(-40, -100), armFront: limb(100, 40), armBack: limb(-60, 30) },
    {
      lean: deg(28),
      head: deg(-16),
      legFront: limb(102, -6),
      legBack: limb(10, -60),
      armFront: limb(-30, 40),
      armBack: limb(-80, 30),
    },
  ),
  'std.jump-front-kick': strike(
    { lean: deg(4), legFront: limb(85, -120), legBack: limb(20, -110), armFront: limb(60, 70) },
    {
      lean: deg(12),
      head: deg(-4),
      legFront: limb(92, -4),
      legBack: limb(10, -120),
      armFront: limb(40, 40),
      armBack: limb(-70, 30),
    },
  ),
  'std.jump-knee': strike(
    { lean: deg(-2), legFront: limb(70, -130), legBack: limb(15, -100), armFront: limb(70, 60) },
    {
      lean: deg(-14),
      head: deg(10),
      legFront: limb(105, -125),
      legBack: limb(5, -110),
      armFront: limb(100, 40),
      armBack: limb(80, 50),
    },
  ),
  'std.jump-side-kick': strike(
    { lean: deg(10), legFront: limb(95, -125), legBack: limb(25, -100) },
    {
      lean: deg(28),
      head: deg(-14),
      legFront: limb(98, -2),
      legBack: limb(30, -90),
      armFront: limb(10, 60),
      armBack: limb(-40, 40),
    },
  ),
  'std.jump-roundhouse': strike(
    { lean: deg(6), legFront: limb(60, -125), legBack: limb(20, -110), armFront: limb(70, 60) },
    {
      lean: deg(22),
      head: deg(-8),
      legFront: limb(100, -20),
      legBack: limb(15, -115),
      armFront: limb(10, 50),
      armBack: limb(-50, 40),
    },
  ),
  'std.downward-kick': strike(
    {
      lean: deg(16),
      legFront: limb(140, -30),
      legBack: limb(20, -100),
      armFront: limb(30, 60),
      armBack: limb(-30, 50),
    },
    {
      lean: deg(-12),
      head: deg(16),
      legFront: limb(40, -6),
      legBack: limb(10, -110),
      armFront: limb(80, 70),
      armBack: limb(50, 80),
    },
  ),
  'std.aerial-spin': strike(
    { lean: deg(-20), legBack: limb(-30, -100), legFront: limb(30, -110), armFront: limb(100, 40) },
    {
      lean: deg(26),
      head: deg(-12),
      legFront: limb(100, -10),
      legBack: limb(0, -100),
      armFront: limb(-20, 40),
      armBack: limb(-70, 30),
    },
  ),

  // ---- Taekwondo (crisper chambers, higher knees, more turn of the hips).
  'tkd.front-kick': strike(
    { lean: deg(10), legFront: limb(95, -135), armFront: limb(55, 95), armBack: limb(40, 125) },
    { lean: deg(18), head: deg(-8), legFront: limb(100, -2), armFront: limb(30, 80), armBack: limb(-20, 70) },
  ),
  'tkd.side-kick': strike(
    { lean: deg(20), legFront: limb(105, -135), armFront: limb(50, 90), armBack: limb(-10, 60) },
    { lean: deg(36), head: deg(-18), legFront: limb(100, 0), armFront: limb(0, 50), armBack: limb(-50, 40) },
  ),
  'tkd.roundhouse': strike(
    { lean: deg(14), legFront: limb(85, -135), armFront: limb(70, 90), armBack: limb(20, 110) },
    { lean: deg(30), head: deg(-14), legFront: limb(112, -12), armFront: limb(5, 60), armBack: limb(-40, 45) },
  ),
  'tkd.spinning-hook': strike(
    { lean: deg(-30), head: deg(26), legBack: limb(-50, -110), armFront: limb(110, 40), armBack: limb(-70, 30) },
    {
      lean: deg(32),
      head: deg(-18),
      legFront: limb(115, -30),
      legBack: limb(15, -50),
      armFront: limb(-40, 40),
      armBack: limb(-90, 30),
    },
  ),
  'tkd.jump-front-kick': strike(
    { lean: deg(2), legFront: limb(95, -135), legBack: limb(35, -120), armFront: limb(80, 60), armBack: limb(-20, 50) },
    {
      lean: deg(14),
      head: deg(-6),
      legFront: limb(98, -2),
      legBack: limb(20, -125),
      armFront: limb(30, 40),
      armBack: limb(-80, 30),
    },
  ),

  // ---- Inferno's own (fire, taekwondo-based; more lift and lean for drama).
  'inferno.fire-roundhouse': strike(
    { lean: deg(18), head: deg(-4), legFront: limb(95, -140), armFront: limb(80, 80), armBack: limb(10, 100) },
    { lean: deg(36), head: deg(-18), legFront: limb(118, -8), armFront: limb(-10, 50), armBack: limb(-55, 40) },
  ),
  'inferno.meteor-kick': strike(
    {
      lean: deg(24),
      legFront: limb(160, -20),
      legBack: limb(30, -110),
      armFront: limb(140, 30),
      armBack: limb(120, 40),
    },
    {
      lean: deg(-18),
      head: deg(22),
      legFront: limb(30, -4),
      legBack: limb(10, -115),
      armFront: limb(90, 60),
      armBack: limb(70, 70),
    },
  ),
  'inferno.flame-uppercut': strike(
    { lean: deg(10), head: deg(-6), armBack: limb(-5, 130), armFront: limb(70, 110), legFront: limb(40, -80) },
    { lean: deg(-26), head: deg(-14), armBack: limb(150, 30), armFront: limb(40, 120), legBack: limb(-45, -6) },
  ),

  // ---- Heavy Attacks (owner, 12/11/2026): one per fighter, in its own style.
  // Inferno: the lead leg swung high overhead, then axed down through the target in a blaze.
  'inferno.blazing-axe-kick': strike(
    {
      lean: deg(16),
      legFront: limb(168, -18),
      legBack: limb(-8, -30),
      armFront: limb(120, 60),
      armBack: limb(-30, 50),
    },
    { lean: deg(-22), legFront: limb(48, -6), legBack: limb(-30, -40), armFront: limb(40, 80), armBack: limb(-50, 60) },
  ),
  // Braxon: both fists raised far overhead, the whole body arched back, then hammered down together.
  'rampage.sledgehammer': strike(
    { lean: deg(22), armFront: limb(176, 36), armBack: limb(170, 44), legFront: limb(30, -40) },
    { lean: deg(-56), armFront: limb(46, 6), armBack: limb(38, 12), legFront: limb(72, -118), legBack: limb(-22, -90) },
  ),
  // Necro: the staff swept back over his shoulder, then driven forward in a soul-charged thrust.
  // Inkmaster: the brush is held in the lead hand like a calligrapher's, and every blow is a stroke written in the air.
  // Kung fu (owner, 26/11/2026): the taps borrow the forms of a martial art. The sweep is a crane-stance palm strike (knee lifted, open palm
  // driven out while the brush arcs), the flick a tiger-claw rake from a turned horse stance, the heavy stroke a dragon-form lunge in a deep bow stance.
  'inkmaster.brush-sweep': strike(
    {
      lean: deg(6),
      head: deg(4),
      armBack: limb(-20, 108),
      armFront: limb(8, 64),
      legFront: limb(58, -104),
      legBack: limb(-8, -14),
    },
    {
      lean: deg(-14),
      head: deg(10),
      armBack: limb(92, 12),
      armFront: limb(70, 14),
      legFront: limb(34, -22),
      legBack: limb(-30, -26),
    },
  ),
  'inkmaster.brush-flick': strike(
    {
      lean: deg(14),
      head: deg(0),
      armBack: limb(30, 84),
      armFront: limb(112, 72),
      legFront: limb(30, -44),
      legBack: limb(-36, -44),
    },
    {
      lean: deg(-24),
      head: deg(12),
      armBack: limb(88, 90),
      armFront: limb(24, 8),
      legFront: limb(42, -36),
      legBack: limb(-44, -30),
    },
  ),
  'inkmaster.heavy-stroke': strike(
    {
      lean: deg(14),
      head: deg(-4),
      armBack: limb(-60, 96),
      armFront: limb(150, 50),
      legFront: limb(24, -60),
      legBack: limb(-34, -56),
    },
    {
      lean: deg(-34),
      head: deg(16),
      armBack: limb(100, 6),
      armFront: limb(52, 6),
      legFront: limb(58, -74),
      legBack: limb(-40, -14),
    },
  ),
  'inkmaster.plunge': strike(
    { lean: deg(8), armBack: limb(60, 90), armFront: limb(170, 40) },
    { lean: deg(-26), head: deg(14), armBack: limb(30, 80), armFront: limb(10, 4), legFront: limb(50, -70) },
  ),
  // Ink Spear: the spear drawn back along the hip, then driven straight out (a thrust), deeper (a lunge) or down from above (the impale).
  'inkmaster.spear-thrust': strike(
    {
      lean: deg(6),
      head: deg(-2),
      armFront: limb(-20, 70),
      armBack: limb(-44, 80),
      legFront: limb(26, -30),
      legBack: limb(-30, -26),
    },
    {
      lean: deg(-18),
      head: deg(-6),
      armFront: limb(88, 4),
      armBack: limb(72, 10),
      legFront: limb(42, -44),
      legBack: limb(-38, -22),
    },
  ),
  'inkmaster.spear-lunge': strike(
    {
      lean: deg(10),
      head: deg(-4),
      armFront: limb(-30, 64),
      armBack: limb(-50, 78),
      legFront: limb(28, -30),
      legBack: limb(-34, -26),
    },
    {
      lean: deg(-30),
      head: deg(-8),
      armFront: limb(94, 2),
      armBack: limb(80, 6),
      legFront: limb(54, -58),
      legBack: limb(-44, -14),
    },
  ),
  'inkmaster.spear-impale': strike(
    {
      lean: deg(16),
      head: deg(-8),
      armFront: limb(160, 40),
      armBack: limb(150, 50),
      legFront: limb(26, -32),
      legBack: limb(-32, -30),
    },
    {
      lean: deg(-38),
      head: deg(16),
      armFront: limb(60, 6),
      armBack: limb(50, 12),
      legFront: limb(56, -64),
      legBack: limb(-40, -12),
    },
  ),
  // ---- Magix's showman style: flourishes, flicks of the wrist and a theatrical finish.
  // Card flick: the hand whipped across and the card snapped out toward the target.
  'magix.card-flick': strike(
    {
      lean: deg(-2),
      head: deg(4),
      armFront: limb(40, 120),
      armBack: limb(-20, 100),
      legFront: limb(22, -26),
      legBack: limb(-24, -22),
    },
    {
      lean: deg(-14),
      head: deg(-2),
      armFront: limb(88, 10),
      armBack: limb(-30, 100),
      legFront: limb(32, -30),
      legBack: limb(-28, -22),
    },
  ),
  // Wand sweep: the wand drawn back over the shoulder, then swept down and across in a long arc.
  'magix.wand-sweep': strike(
    {
      lean: deg(8),
      head: deg(6),
      armFront: limb(150, 50),
      armBack: limb(-30, 96),
      legFront: limb(24, -28),
      legBack: limb(-30, -24),
    },
    {
      lean: deg(-24),
      head: deg(-6),
      armFront: limb(72, 6),
      armBack: limb(-20, 90),
      legFront: limb(40, -42),
      legBack: limb(-36, -20),
    },
  ),
  // Grand finale: both arms thrown wide for the audience, then snapped forward in a showman's flourish.
  'magix.grand-finale': strike(
    {
      lean: deg(12),
      head: deg(8),
      armFront: limb(120, 20),
      armBack: limb(120, 20),
      legFront: limb(26, -30),
      legBack: limb(-30, -28),
    },
    {
      lean: deg(-34),
      head: deg(-4),
      armFront: limb(100, 4),
      armBack: limb(96, 8),
      legFront: limb(50, -56),
      legBack: limb(-40, -14),
    },
  ),
  // Magix's kicks: a showman's footwork. Each has its own wind-up and a flourish of the free hand.
  'magix.tap-kick': strike(
    {
      lean: deg(4),
      armFront: limb(70, 100),
      armBack: limb(-40, 90),
      legFront: limb(-10, -30),
      legBack: limb(-26, -20),
    },
    {
      lean: deg(-12),
      head: deg(-4),
      armFront: limb(-30, 60),
      armBack: limb(50, 20),
      legFront: limb(80, -6),
      legBack: limb(-30, -22),
    },
  ),
  'magix.side-flick': strike(
    { lean: deg(10), armFront: limb(90, 40), armBack: limb(-60, 90), legFront: limb(20, -70), legBack: limb(-20, -20) },
    {
      lean: deg(-22),
      head: deg(-6),
      armFront: limb(140, 30),
      armBack: limb(-70, 60),
      legFront: limb(96, -4),
      legBack: limb(-34, -24),
    },
  ),
  'magix.spin-flourish': strike(
    {
      lean: deg(16),
      head: deg(8),
      armFront: limb(120, 30),
      armBack: limb(-90, 40),
      legFront: limb(30, -50),
      legBack: limb(-36, -30),
    },
    {
      lean: deg(-30),
      head: deg(-10),
      armFront: limb(60, 10),
      armBack: limb(110, 20),
      legFront: limb(110, -10),
      legBack: limb(-40, -26),
    },
  ),
  'magix.leap-kick': strike(
    {
      lean: deg(-6),
      armFront: limb(150, 60),
      armBack: limb(-60, 90),
      legFront: limb(50, -90),
      legBack: limb(-20, -50),
    },
    {
      lean: deg(-24),
      head: deg(-6),
      armFront: limb(100, 20),
      armBack: limb(-50, 70),
      legFront: limb(100, -8),
      legBack: limb(-44, -40),
    },
  ),
  'magix.curtain-drop': strike(
    { lean: deg(10), armBack: limb(60, 90), armFront: limb(170, 40) },
    { lean: deg(-28), head: deg(14), armBack: limb(30, 80), armFront: limb(10, 4), legFront: limb(54, -74) },
  ),
  // ---- Bohemeth's four arms: every tap is thrown by a different arm while the others stay up in a guard, so all four read as working.
  // Upper jab: the near upper arm snaps out; the three others hold a boxer's guard and the lower pair keeps low.
  'bohemeth.upper-jab': strike(
    { lean: deg(-6), armFront: limb(58, 118), armBack: limb(36, 112), armFront2: limb(24, 100), armBack2: limb(8, 96) },
    {
      lean: deg(-18),
      head: deg(-2),
      armFront: limb(94, 4),
      armBack: limb(40, 116),
      armFront2: limb(30, 98),
      armBack2: limb(10, 94),
    },
  ),
  // Upper cross: the far upper arm follows, the body turning behind it; the first arm pulls back to guard.
  'bohemeth.upper-cross': strike(
    { lean: deg(-4), armBack: limb(14, 120), armFront: limb(50, 118), armFront2: limb(28, 100), armBack2: limb(6, 96) },
    {
      lean: deg(-26),
      head: deg(6),
      armBack: limb(98, 2),
      armFront: limb(46, 122),
      armFront2: limb(34, 96),
      armBack2: limb(8, 92),
    },
  ),
  // Lower body punch: he drops his weight and the near lower arm drives into the body, both upper arms held high over it.
  'bohemeth.lower-body-punch': strike(
    {
      lean: deg(2),
      armFront: limb(70, 100),
      armBack: limb(60, 104),
      armFront2: limb(-10, 112),
      armBack2: limb(0, 100),
      legFront: limb(30, -34),
    },
    {
      lean: deg(-32),
      head: deg(14),
      armFront: limb(76, 96),
      armBack: limb(64, 100),
      armFront2: limb(88, 22),
      armBack2: limb(6, 96),
      legFront: limb(46, -52),
    },
  ),
  // Lower finisher: the far lower arm swings the whole body behind it; the upper pair drops to guard the throw.
  'bohemeth.lower-finisher': strike(
    {
      lean: deg(10),
      head: deg(4),
      armFront: limb(56, 110),
      armBack: limb(48, 108),
      armFront2: limb(16, 100),
      armBack2: limb(-34, 96),
      legFront: limb(26, -28),
    },
    {
      lean: deg(-40),
      head: deg(18),
      armFront: limb(60, 104),
      armBack: limb(52, 106),
      armFront2: limb(30, 96),
      armBack2: limb(104, 2),
      legFront: limb(52, -58),
      legBack: limb(-40, -14),
    },
  ),
  // Heavy attack: both upper arms brought together at his right side, the body wound back, then both fists driven across and forward as one.
  'bohemeth.double-fist': strike(
    {
      lean: deg(14),
      head: deg(8),
      armFront: limb(-34, 88),
      armBack: limb(-40, 92),
      armFront2: limb(26, 100),
      armBack2: limb(10, 96),
      legFront: limb(24, -30),
      legBack: limb(-34, -24),
    },
    {
      lean: deg(-38),
      head: deg(-2),
      armFront: limb(100, 4),
      armBack: limb(102, 6),
      armFront2: limb(40, 96),
      armBack2: limb(30, 98),
      legFront: limb(52, -58),
      legBack: limb(-40, -14),
    },
  ),
  // Leaping body slam: all four arms thrown down together.
  'bohemeth.body-slam': strike(
    {
      lean: deg(8),
      armFront: limb(168, 30),
      armBack: limb(160, 36),
      armFront2: limb(150, 40),
      armBack2: limb(140, 44),
    },
    {
      lean: deg(-26),
      head: deg(14),
      armFront: limb(40, 20),
      armBack: limb(30, 30),
      armFront2: limb(36, 30),
      armBack2: limb(24, 40),
      legFront: limb(50, -70),
    },
  ),
  'inkmaster.grand-sweep': strike(
    { lean: deg(20), head: deg(-6), armBack: limb(-50, 120), armFront: limb(-40, 36), legFront: limb(26, -26) },
    {
      lean: deg(-36),
      head: deg(18),
      armBack: limb(104, 10),
      armFront: limb(100, 4),
      legFront: limb(46, -62),
      legBack: limb(-36, -10),
    },
  ),
  // The ink clone's sword: a plain slash, a crossing slash and an overhead chop.
  // A tribal warrior's spear poke: drawn back with both hands, driven forward off the front leg, then pulled back to the guard.
  'spear.poke': strike(
    { lean: deg(8), armFront: limb(20, 80), armBack: limb(-50, 140), legFront: limb(20, -20), legBack: limb(-22, -16) },
    { lean: deg(-18), armFront: limb(82, 8), armBack: limb(-10, 116), legFront: limb(46, -46), legBack: limb(-30, -4) },
  ),
  'inkclone.slash': strike(
    { lean: deg(6), armBack: limb(-10, 90), armFront: limb(30, 70) },
    { lean: deg(-16), armBack: limb(60, 40), armFront: limb(86, 10), legBack: limb(-24, -8) },
  ),
  'inkclone.cross-slash': strike(
    { lean: deg(-4), armBack: limb(30, 100), armFront: limb(100, 60) },
    { lean: deg(-20), armBack: limb(20, 110), armFront: limb(14, 8), legFront: limb(36, -30) },
  ),
  'inkclone.overhead': strike(
    { lean: deg(14), armBack: limb(-60, 100), armFront: limb(170, 40) },
    { lean: deg(-28), armBack: limb(90, 30), armFront: limb(50, 4), legFront: limb(42, -52) },
  ),
  // The ink monster. Its claw: it hauls the near arm right back over its shoulder, the far claw stretched out at its prey and its weight on the hind leg, then rakes
  // down and across with the whole body thrown after it.
  'inkbeast.claw': strike(
    {
      lean: deg(26),
      head: deg(-10),
      armBack: limb(84, 26),
      armFront: limb(-150, 44),
      legFront: limb(52, -46),
      legBack: limb(-12, -58),
      hips: -0.06,
    },
    {
      lean: deg(-48),
      head: deg(20),
      armBack: limb(-78, 34),
      armFront: limb(46, 6),
      legFront: limb(64, -76),
      legBack: limb(-52, -8),
      hips: -0.1,
    },
  ),
  // Its bite: both claws spread wide as it sinks back on its haunches, then it springs, claws clapping shut round its prey behind the jaws.
  'inkbeast.bite': strike(
    {
      lean: deg(16),
      head: deg(-28),
      armBack: limb(-104, 40),
      armFront: limb(128, 40),
      legFront: limb(58, -96),
      legBack: limb(-22, -84),
      hips: -0.14,
    },
    {
      lean: deg(-62),
      head: deg(34),
      armBack: limb(60, 62),
      armFront: limb(74, 54),
      legFront: limb(66, -70),
      legBack: limb(-58, -4),
      hips: -0.06,
    },
  ),
  'necro.soul-rend': strike(
    { lean: deg(14), armBack: limb(-60, 110), armFront: limb(150, 40), legFront: limb(26, -24) },
    { lean: deg(-30), armBack: limb(96, 4), armFront: limb(90, 10), legFront: limb(46, -60), legBack: limb(-34, -10) },
  ),
  // Shroud: sinking low with the knife drawn back to the hip, then an upward, gutting stab.
  'shroud.gutting-stab': strike(
    {
      lean: deg(-44),
      armFront: limb(-40, 120),
      armBack: limb(20, 60),
      legFront: limb(60, -100),
      legBack: limb(-20, -80),
    },
    {
      lean: deg(-18),
      armFront: limb(110, 20),
      armBack: limb(-30, 50),
      legFront: limb(40, -50),
      legBack: limb(-40, -20),
    },
  ),

  // ---- Shroud's own (owner, 12/11/2026): a hunched knife fighter. The knife is in his lead hand;
  // every strike starts low and close, the body staying bent over (never upright).
  'shroud.knife-slash': strike(
    { lean: deg(-18), armFront: limb(-10, 120), armBack: limb(20, 60), legFront: limb(30, -40) },
    { lean: deg(-30), armFront: limb(100, 10), armBack: limb(-10, 50), legFront: limb(40, -50) },
  ),
  'shroud.backhand-slash': strike(
    { lean: deg(-28), armFront: limb(130, 120), armBack: limb(30, 70), legFront: limb(36, -46) },
    { lean: deg(-20), armFront: limb(20, 20), armBack: limb(50, 80), legBack: limb(-30, -30) },
  ),
  // The third and fourth cuts of the five-hit string (B15): a low rising cut, then a crossing slash.
  'shroud.rising-cut': strike(
    {
      lean: deg(-34),
      armFront: limb(-30, 60),
      armBack: limb(30, 80),
      legFront: limb(34, -56),
      legBack: limb(-20, -50),
    },
    { lean: deg(-22), armFront: limb(130, 15), armBack: limb(-20, 60), legFront: limb(44, -46) },
  ),
  'shroud.cross-slash': strike(
    { lean: deg(-24), armFront: limb(120, 130), armBack: limb(40, 80), legFront: limb(30, -50) },
    {
      lean: deg(-34),
      armFront: limb(-20, 10),
      armBack: limb(60, 70),
      legFront: limb(50, -50),
      legBack: limb(-36, -24),
    },
  ),
  'shroud.lunging-stab': strike(
    {
      lean: deg(-12),
      armFront: limb(-40, 140),
      armBack: limb(40, 90),
      legFront: limb(30, -70),
      legBack: limb(-10, -60),
    },
    { lean: deg(-44), armFront: limb(92, 2), armBack: limb(-40, 40), legFront: limb(70, -60), legBack: limb(-40, -10) },
  ),
  'shroud.knife-plunge': strike(
    {
      lean: deg(-10),
      armFront: limb(170, 40),
      armBack: limb(120, 50),
      legFront: limb(60, -100),
      legBack: limb(20, -90),
    },
    { lean: deg(-40), armFront: limb(40, 6), armBack: limb(30, 60), legFront: limb(50, -80) },
  ),

  // ---- Vesper's own (02/12/2026): an upright, elegant vampire. Wide, raking claw sweeps with the lead hand, the cape arm trailing, light on his feet.
  'vesper.claw-swipe': strike(
    { lean: deg(4), armFront: limb(-50, 40), armBack: limb(30, 70), legFront: limb(22, -30) },
    {
      lean: deg(-16),
      armFront: limb(100, 6),
      armBack: limb(-20, 60),
      legFront: limb(36, -40),
      legBack: limb(-26, -14),
    },
  ),
  'vesper.back-claw': strike(
    { lean: deg(-6), armFront: limb(120, 30), armBack: limb(40, 80), legFront: limb(28, -36) },
    { lean: deg(-18), armFront: limb(-10, 14), armBack: limb(60, 70), legBack: limb(-30, -26) },
  ),
  'vesper.rising-claw': strike(
    {
      lean: deg(-22),
      armFront: limb(-34, 70),
      armBack: limb(24, 80),
      legFront: limb(30, -50),
      legBack: limb(-16, -40),
    },
    { lean: deg(-6), armFront: limb(150, 10), armBack: limb(-30, 60), legFront: limb(44, -40) },
  ),
  'vesper.cross-claw': strike(
    { lean: deg(-2), armFront: limb(110, 100), armBack: limb(40, 70), legFront: limb(28, -44) },
    { lean: deg(-22), armFront: limb(-30, 8), armBack: limb(70, 60), legFront: limb(52, -46), legBack: limb(-34, -20) },
  ),
  'vesper.lunging-claw': strike(
    { lean: deg(6), armFront: limb(-30, 130), armBack: limb(46, 80), legFront: limb(26, -66), legBack: limb(-8, -56) },
    { lean: deg(-36), armFront: limb(96, 2), armBack: limb(-46, 40), legFront: limb(66, -56), legBack: limb(-40, -10) },
  ),
  'vesper.night-dive': strike(
    { lean: deg(0), armFront: limb(160, 30), armBack: limb(130, 40), legFront: limb(56, -96), legBack: limb(18, -86) },
    { lean: deg(-44), armFront: limb(46, 4), armBack: limb(34, 56), legFront: limb(52, -76) },
  ),
  'vesper.fang-rend': strike(
    {
      lean: deg(-30),
      armFront: limb(-44, 110),
      armBack: limb(22, 64),
      legFront: limb(54, -90),
      legBack: limb(-18, -76),
    },
    {
      lean: deg(-12),
      armFront: limb(112, 16),
      armBack: limb(-34, 52),
      legFront: limb(38, -46),
      legBack: limb(-38, -18),
    },
  ),

  // ---- Rawa's own (02/12/2026): Silat. Low, wide, balanced stances; circular, flowing curved-blade cuts with the lead hand, the rear hand guarding; weight shifts
  // from leg to leg with each strike.
  'rawa.sabit-slash': strike(
    {
      lean: deg(-10),
      armFront: limb(-20, 100),
      armBack: limb(50, 90),
      legFront: limb(28, -60),
      legBack: limb(-22, -50),
    },
    {
      lean: deg(-26),
      armFront: limb(104, 12),
      armBack: limb(20, 80),
      legFront: limb(42, -52),
      legBack: limb(-30, -40),
    },
  ),
  'rawa.cross-sabit': strike(
    {
      lean: deg(-16),
      armFront: limb(120, 90),
      armBack: limb(40, 90),
      legFront: limb(34, -66),
      legBack: limb(-18, -56),
    },
    { lean: deg(-20), armFront: limb(10, 16), armBack: limb(60, 70), legFront: limb(30, -46), legBack: limb(-40, -34) },
  ),
  'rawa.rising-sabit': strike(
    {
      lean: deg(-30),
      armFront: limb(-40, 80),
      armBack: limb(36, 90),
      legFront: limb(40, -80),
      legBack: limb(-16, -70),
    },
    {
      lean: deg(-4),
      armFront: limb(150, 14),
      armBack: limb(-20, 70),
      legFront: limb(46, -44),
      legBack: limb(-36, -30),
    },
  ),
  'rawa.low-sweep': strike(
    {
      lean: deg(-44),
      armFront: limb(30, 100),
      armBack: limb(60, 80),
      legFront: limb(56, -110),
      legBack: limb(-30, -90),
    },
    { lean: deg(-34), armFront: limb(80, 8), armBack: limb(30, 60), legFront: limb(60, -96), legBack: limb(-50, -50) },
  ),
  'rawa.lunging-hook': strike(
    {
      lean: deg(-6),
      armFront: limb(-30, 120),
      armBack: limb(50, 90),
      legFront: limb(30, -76),
      legBack: limb(-12, -64),
    },
    {
      lean: deg(-38),
      armFront: limb(100, 4),
      armBack: limb(-30, 50),
      legFront: limb(68, -62),
      legBack: limb(-42, -14),
    },
  ),
  'rawa.downward-slash': strike(
    { lean: deg(0), armFront: limb(170, 40), armBack: limb(100, 60), legFront: limb(58, -100), legBack: limb(22, -88) },
    { lean: deg(-42), armFront: limb(30, 6), armBack: limb(40, 60), legFront: limb(50, -80), legBack: limb(-20, -60) },
  ),
  'rawa.root-rend': strike(
    {
      lean: deg(-36),
      armFront: limb(-50, 100),
      armBack: limb(30, 70),
      legFront: limb(58, -100),
      legBack: limb(-20, -84),
    },
    {
      lean: deg(-14),
      armFront: limb(110, 14),
      armBack: limb(-28, 56),
      legFront: limb(40, -50),
      legBack: limb(-40, -22),
    },
  ),

  // ---- Necro's own (owner, 12/11/2026): a staff fighter. Both hands on the staff, the lead hand
  // leading the swing; magic in the thrust, the whole body behind the finishing slam.
  // The staff is in his rear (left) hand (owner, 12/11/2026): that arm swings it.
  'necro.staff-sweep': strike(
    { lean: deg(8), head: deg(2), armBack: limb(-20, 90), armFront: limb(20, 60) },
    { lean: deg(-14), head: deg(10), armBack: limb(100, 20), armFront: limb(40, 50) },
  ),
  'necro.soul-thrust': strike(
    { lean: deg(10), head: deg(-4), armBack: limb(30, 130), armFront: limb(60, 40), legFront: limb(28, -26) },
    { lean: deg(-20), head: deg(14), armBack: limb(92, 4), armFront: limb(100, 10), legBack: limb(-28, -10) },
  ),
  'necro.grave-slam': strike(
    { lean: deg(12), head: deg(-12), armBack: limb(172, 20), armFront: limb(150, 30), legFront: limb(26, -30) },
    {
      lean: deg(-36),
      head: deg(28),
      armBack: limb(60, 10),
      armFront: limb(40, 30),
      legFront: limb(48, -80),
      legBack: limb(-25, -50),
    },
  ),
  'necro.staff-plunge': strike(
    {
      lean: deg(-8),
      armBack: limb(160, 30),
      armFront: limb(140, 40),
      legFront: limb(60, -100),
      legBack: limb(20, -90),
    },
    { lean: deg(-30), head: deg(22), armBack: limb(50, 10), armFront: limb(40, 30), legFront: limb(40, -70) },
  ),

  // ---- Rampage's own (a heavyweight brawler: big wind-ups, his whole mass behind every blow).
  'rampage.hammer-jab': strike(
    { lean: deg(8), head: deg(4), armFront: limb(60, 120), armBack: limb(45, 125) },
    { lean: deg(-18), head: deg(14), armFront: limb(92, 12), armBack: limb(40, 120) },
  ),
  'rampage.haymaker': strike(
    { lean: deg(16), head: deg(-4), armBack: limb(-40, 100), armFront: limb(60, 120) },
    { lean: deg(-26), head: deg(18), armBack: limb(100, 25), armFront: limb(30, 110) },
  ),
  'rampage.double-hammer': strike(
    { lean: deg(20), head: deg(-16), armFront: limb(175, 40), armBack: limb(170, 45), legFront: limb(30, -40) },
    {
      lean: deg(-48),
      head: deg(36),
      armFront: limb(70, 20),
      armBack: limb(64, 26),
      legFront: limb(55, -95),
      legBack: limb(-25, -70),
    },
  ),
  'rampage.body-slam': strike(
    {
      lean: deg(-10),
      armFront: limb(150, 50),
      armBack: limb(140, 60),
      legFront: limb(70, -110),
      legBack: limb(30, -100),
    },
    {
      lean: deg(-38),
      head: deg(28),
      armFront: limb(60, 20),
      armBack: limb(50, 30),
      legFront: limb(40, -80),
      legBack: limb(-10, -70),
    },
  ),

  // ---- Goliath's own (a counter-puncher: planted feet, short heavy punches thrown from the hip, a haymaker and a two-fist hammer).
  'goliath.jab': strike(
    { lean: deg(4), head: deg(2), armFront: limb(50, 125), armBack: limb(40, 130), legFront: limb(24, -26) },
    { lean: deg(-22), head: deg(12), armFront: limb(94, 8), armBack: limb(36, 125), legFront: limb(30, -34) },
  ),
  'goliath.hook': strike(
    { lean: deg(10), head: deg(-4), armBack: limb(-70, 70), armFront: limb(48, 125), legBack: limb(-30, -30) },
    { lean: deg(-30), head: deg(16), armBack: limb(108, 22), armFront: limb(26, 118), legBack: limb(-14, -40) },
  ),
  'goliath.scrap-hammer': strike(
    { lean: deg(16), head: deg(-18), armFront: limb(168, 44), armBack: limb(160, 50), legFront: limb(34, -44) },
    {
      lean: deg(-54),
      head: deg(34),
      armFront: limb(64, 16),
      armBack: limb(58, 22),
      legFront: limb(58, -100),
      legBack: limb(-26, -74),
    },
  ),
  'goliath.iron-maul': strike(
    { lean: deg(22), head: deg(-12), armBack: limb(-100, 55), armFront: limb(40, 120), legBack: limb(-40, -50) },
    {
      lean: deg(-44),
      head: deg(24),
      armBack: limb(118, 10),
      armFront: limb(20, 105),
      legFront: limb(50, -84),
      legBack: limb(-30, -64),
    },
  ),
  'goliath.dead-weight': strike(
    {
      lean: deg(-6),
      armFront: limb(158, 46),
      armBack: limb(148, 52),
      legFront: limb(66, -108),
      legBack: limb(26, -98),
    },
    {
      lean: deg(-44),
      head: deg(30),
      armFront: limb(56, 14),
      armBack: limb(46, 24),
      legFront: limb(38, -78),
      legBack: limb(-8, -66),
    },
  ),

  // ---- Gutrot's own (a rotting giant: slow, heavy, swinging the whole body: a backhand swat, a belly bump-and-slam, a two-fist overhead and a falling stomp).
  'gutrot.swat': strike(
    { lean: deg(14), head: deg(-8), armBack: limb(-100, 60), armFront: limb(30, 110), legBack: limb(-26, -40) },
    { lean: deg(-26), head: deg(18), armBack: limb(112, 14), armFront: limb(16, 100), legFront: limb(30, -44) },
  ),
  'gutrot.backhand': strike(
    { lean: deg(8), head: deg(-4), armFront: limb(-96, 50), armBack: limb(30, 120), legFront: limb(14, -30) },
    { lean: deg(-34), head: deg(20), armFront: limb(120, 8), armBack: limb(24, 110), legBack: limb(-18, -46) },
  ),
  'gutrot.slam': strike(
    { lean: deg(20), head: deg(-24), armFront: limb(172, 40), armBack: limb(166, 46), legFront: limb(30, -46) },
    {
      lean: deg(-60),
      head: deg(40),
      armFront: limb(60, 14),
      armBack: limb(54, 20),
      legFront: limb(50, -96),
      legBack: limb(-24, -70),
    },
  ),
  'gutrot.maul': strike(
    { lean: deg(26), head: deg(-16), armBack: limb(-120, 50), armFront: limb(150, 60), legBack: limb(-44, -56) },
    {
      lean: deg(-48),
      head: deg(28),
      armBack: limb(122, 8),
      armFront: limb(40, 80),
      legFront: limb(46, -90),
      legBack: limb(-30, -66),
    },
  ),
  'gutrot.stomp': strike(
    {
      lean: deg(-4),
      armFront: limb(120, 60),
      armBack: limb(110, 66),
      legFront: limb(70, -110),
      legBack: limb(20, -96),
    },
    {
      lean: deg(-40),
      head: deg(26),
      armFront: limb(50, 18),
      armBack: limb(40, 28),
      legFront: limb(30, -64),
      legBack: limb(-6, -58),
    },
  ),

  // ---- Brock's own (owner, 12/12/2026: kung fu): open-palm thrusts, a tiger-claw sweep, a two-palm drive from a deep bow stance, a spinning elbow and a flying kick; the arms stay slightly bent and the rear hand guards.
  'quarrion.jab': strike(
    { lean: deg(-4), head: deg(0), armFront: limb(40, 118), armBack: limb(36, 106), legFront: limb(22, -40) },
    {
      lean: deg(-16),
      head: deg(6),
      armFront: limb(86, 10),
      armBack: limb(34, 108),
      legFront: limb(32, -50),
      legBack: limb(-14, -42),
    },
  ),
  'quarrion.cross': strike(
    { lean: deg(8), head: deg(-4), armBack: limb(-34, 112), armFront: limb(60, 70), legBack: limb(-28, -48) },
    {
      lean: deg(-26),
      head: deg(10),
      armBack: limb(90, 8),
      armFront: limb(52, 96),
      legFront: limb(30, -56),
      legBack: limb(-24, -44),
    },
  ),
  'quarrion.hook': strike(
    { lean: deg(8), head: deg(-4), armFront: limb(-56, 66), armBack: limb(36, 108), legFront: limb(20, -38) },
    {
      lean: deg(-28),
      head: deg(12),
      armFront: limb(118, 18),
      armBack: limb(38, 106),
      legBack: limb(-20, -46),
      legFront: limb(30, -50),
    },
  ),
  // The last tap blow: a kung fu backfist to the face. He coils his body away with the lead hand folded at the ear, then whips it out and across at head height on a turning hip.
  'quarrion.backfist': strike(
    {
      lean: deg(14),
      head: deg(-12),
      armFront: limb(-58, 132),
      armBack: limb(30, 112),
      legFront: limb(18, -34),
      legBack: limb(-34, -58),
    },
    {
      lean: deg(-34),
      head: deg(20),
      armFront: limb(112, 4),
      armBack: limb(-48, 74),
      legFront: limb(42, -66),
      legBack: limb(-28, -50),
    },
  ),
  'quarrion.maul': strike(
    { lean: deg(14), head: deg(-10), armBack: limb(-96, 52), armFront: limb(120, 62), legBack: limb(-34, -52) },
    {
      lean: deg(-36),
      head: deg(18),
      armBack: limb(110, 14),
      armFront: limb(40, 96),
      legFront: limb(38, -78),
      legBack: limb(-26, -58),
    },
  ),
  'quarrion.stomp': strike(
    { lean: deg(0), armFront: limb(70, 80), armBack: limb(60, 86), legFront: limb(76, -116), legBack: limb(16, -92) },
    {
      lean: deg(-30),
      head: deg(18),
      armFront: limb(56, 40),
      armBack: limb(34, 70),
      legFront: limb(30, -22),
      legBack: limb(-4, -60),
    },
  ),

  // ---- Dr. Puncture's own (owner, 21/12/2026: an acupuncturist): every blow is a short, precise stab of the two held-out fingers from the crouched poke stance.
  // The near arm is the needle (a quick straight jab), the far arm chambers by the ribs and darts out as a second probe, a hooked prick comes round from the
  // side, the heavy blow is a deep lunging thrust with the whole body behind two fingers, and the kick is a low pinpoint heel jab.
  // The Sorcerer's hands are no weapons: an open-palm touch, a sleeve swept across, a two-handed push of light, and a stiff heel from the air.
  // Mimic's stick: a quick rap from the wrist, and a great two-count chop from over his head.
  'mimic.cane-tap': strike(
    {
      lean: deg(-4),
      head: deg(4),
      armFront: limb(70, 70),
      armBack: limb(-20, 30),
      legFront: limb(18, -28),
      legBack: limb(-12, -30),
    },
    {
      lean: deg(-12),
      head: deg(6),
      armFront: limb(74, 4),
      armBack: limb(-30, 30),
      legFront: limb(22, -26),
      legBack: limb(-14, -34),
    },
  ),
  'mimic.cane-chop': strike(
    {
      lean: deg(14),
      head: deg(-6),
      armFront: limb(168, 14),
      armBack: limb(30, 50),
      legFront: limb(16, -24),
      legBack: limb(-14, -30),
    },
    {
      lean: deg(-22),
      head: deg(12),
      armFront: limb(52, -4),
      armBack: limb(-36, 40),
      legFront: limb(30, -40),
      legBack: limb(-18, -36),
    },
  ),
  'mimic.heel': strike(
    {
      lean: deg(-8),
      head: deg(8),
      armFront: limb(120, 40),
      armBack: limb(-60, 40),
      legFront: limb(84, -70),
      legBack: limb(-24, -74),
    },
    {
      lean: deg(-18),
      head: deg(12),
      armFront: limb(46, 30),
      armBack: limb(-80, 20),
      legFront: limb(20, -6),
      legBack: limb(-36, -90),
    },
  ),
  'sorcerer.palm': strike(
    {
      lean: deg(-4),
      head: deg(4),
      armFront: limb(40, 100),
      armBack: limb(0, 30),
      legFront: limb(16, -24),
      legBack: limb(-12, -30),
    },
    {
      lean: deg(-12),
      head: deg(6),
      armFront: limb(82, 18),
      armBack: limb(-6, 24),
      legFront: limb(20, -22),
      legBack: limb(-14, -36),
    },
  ),
  'sorcerer.sweep': strike(
    {
      lean: deg(4),
      head: deg(2),
      armFront: limb(-20, 70),
      armBack: limb(10, 40),
      legFront: limb(14, -22),
      legBack: limb(-12, -28),
    },
    {
      lean: deg(-10),
      head: deg(8),
      armFront: limb(104, 24),
      armBack: limb(-20, 30),
      legFront: limb(22, -24),
      legBack: limb(-16, -40),
    },
  ),
  'sorcerer.impulse': strike(
    {
      lean: deg(10),
      head: deg(0),
      armFront: limb(30, 130),
      armBack: limb(20, 140),
      legFront: limb(12, -30),
      legBack: limb(-20, -44),
    },
    {
      lean: deg(-22),
      head: deg(10),
      armFront: limb(94, 6),
      armBack: limb(86, 14),
      legFront: limb(32, -30),
      legBack: limb(-24, -44),
    },
  ),
  'sorcerer.heel': strike(
    {
      lean: deg(14),
      head: deg(-4),
      armFront: limb(60, 60),
      armBack: limb(-20, 40),
      legFront: limb(70, -90),
      legBack: limb(-20, -60),
    },
    {
      lean: deg(22),
      head: deg(-6),
      armFront: limb(40, 50),
      armBack: limb(-40, 30),
      legFront: limb(40, -6),
      legBack: limb(-26, -70),
    },
  ),
  'puncture.jab': strike(
    {
      lean: deg(-14),
      head: deg(5),
      armFront: limb(70, 60),
      armBack: limb(28, 104),
      legFront: limb(26, -40),
      legBack: limb(-12, -64),
    },
    {
      lean: deg(-24),
      head: deg(8),
      armFront: limb(86, 3),
      armBack: limb(28, 104),
      legFront: limb(30, -34),
      legBack: limb(-14, -70),
    },
  ),
  'puncture.cross': strike(
    {
      lean: deg(-10),
      head: deg(4),
      armFront: limb(70, 40),
      armBack: limb(20, 120),
      legFront: limb(24, -44),
      legBack: limb(-16, -70),
    },
    {
      lean: deg(-26),
      head: deg(8),
      armFront: limb(60, 70),
      armBack: limb(90, 4),
      legFront: limb(32, -36),
      legBack: limb(-18, -76),
    },
  ),
  'puncture.hook': strike(
    {
      lean: deg(-6),
      head: deg(4),
      armFront: limb(-10, 90),
      armBack: limb(28, 104),
      legFront: limb(26, -42),
      legBack: limb(-12, -66),
    },
    {
      lean: deg(-22),
      head: deg(10),
      armFront: limb(100, 30),
      armBack: limb(28, 104),
      legFront: limb(30, -38),
      legBack: limb(-16, -72),
    },
  ),
  'puncture.thrust': strike(
    {
      lean: deg(-4),
      head: deg(2),
      armFront: limb(40, 110),
      armBack: limb(24, 120),
      legFront: limb(18, -52),
      legBack: limb(-26, -84),
    },
    {
      lean: deg(-34),
      head: deg(12),
      armFront: limb(88, 2),
      armBack: limb(-30, 70),
      legFront: limb(38, -30),
      legBack: limb(-24, -62),
    },
  ),
  // The kick inside his tap chain (owner, 24/12/2026): a quick side-on heel, the body bent away from the leg that reaches out.
  'puncture.snap': strike(
    {
      lean: deg(4),
      head: deg(-2),
      armFront: limb(60, 90),
      armBack: limb(24, 112),
      legFront: limb(56, -108),
      legBack: limb(-8, -44),
    },
    {
      lean: deg(24),
      head: deg(-12),
      armFront: limb(40, 80),
      armBack: limb(-24, 60),
      legFront: limb(86, -4),
      legBack: limb(-14, -30),
    },
  ),
  'puncture.kick': strike(
    {
      lean: deg(-12),
      head: deg(4),
      armFront: limb(80, 30),
      armBack: limb(28, 104),
      legFront: limb(14, -60),
      legBack: limb(-14, -66),
    },
    {
      lean: deg(-6),
      head: deg(6),
      armFront: limb(80, 30),
      armBack: limb(28, 104),
      legFront: limb(62, -6),
      legBack: limb(-14, -66),
    },
  ),

  // ---- Kahrok's own (owner, 21/12/2026): his natural tribal warrior style, bare-handed and low to the ground like a hunter closing on prey: a driving palm strike
  // with the hips turned into it, a looping back-fist, a shoulder-led elbow drive, a two-fisted hammer for the heavy and a knee drop for the aerial. His club is a
  // separate ability he draws only when he casts it.
  // Kahrok's tomahawk (owner, 21/12/2026: a tribal fighter's swings): a sidestep into an overhead chop from behind the head, a backhand rip that sweeps out
  // wide as the back foot steps through, a rising hack from low at the hip up past the chin, and the heavy war-cry cleave: crouched, both hands on the haft high
  // over the head, then driven down with the whole body into a deep lunge.
  'kahrok.swing': strike(
    {
      lean: deg(18),
      head: deg(-8),
      armFront: limb(168, 96),
      armBack: limb(80, 30),
      legFront: limb(20, -44),
      legBack: limb(-30, -56),
    },
    {
      lean: deg(-36),
      head: deg(12),
      armFront: limb(64, 6),
      armBack: limb(-30, 60),
      legFront: limb(50, -44),
      legBack: limb(-34, -50),
    },
    { lean: deg(4), armFront: limb(120, 90), legFront: limb(30, -60), legBack: limb(-20, -66) },
  ),
  'kahrok.backswing': strike(
    {
      lean: deg(-4),
      head: deg(-10),
      armFront: limb(30, 150),
      armBack: limb(-20, 70),
      legFront: limb(26, -46),
      legBack: limb(-22, -54),
    },
    {
      lean: deg(-18),
      head: deg(14),
      armFront: limb(128, 4),
      armBack: limb(-60, 40),
      legFront: limb(18, -30),
      legBack: limb(-46, -40),
    },
  ),
  'kahrok.crush': strike(
    {
      lean: deg(-30),
      head: deg(-4),
      armFront: limb(-46, 30),
      armBack: limb(50, 100),
      legFront: limb(44, -96),
      legBack: limb(-26, -92),
    },
    {
      lean: deg(-6),
      head: deg(-14),
      armFront: limb(152, 12),
      armBack: limb(-40, 50),
      legFront: limb(30, -20),
      legBack: limb(-40, -16),
    },
  ),
  'kahrok.smash': strike(
    {
      lean: deg(20),
      head: deg(-14),
      armFront: limb(176, 40),
      armBack: limb(172, 46),
      legFront: limb(30, -80),
      legBack: limb(-26, -84),
    },
    {
      lean: deg(-56),
      head: deg(26),
      armFront: limb(56, 6),
      armBack: limb(50, 12),
      legFront: limb(60, -70),
      legBack: limb(-36, -60),
    },
    {
      lean: deg(-10),
      armFront: limb(60, 120),
      armBack: limb(50, 120),
      legFront: limb(40, -100),
      legBack: limb(-30, -100),
    },
  ),
  'kahrok.drop': strike(
    {
      lean: deg(6),
      head: deg(-4),
      armFront: limb(90, 60),
      armBack: limb(-20, 60),
      legFront: limb(40, -110),
      legBack: limb(-10, -70),
    },
    {
      lean: deg(-22),
      head: deg(12),
      armFront: limb(70, 40),
      armBack: limb(-30, 50),
      legFront: limb(30, -20),
      legBack: limb(-20, -80),
    },
  ),

  // ---- Crazella's own (owner, 11/12/2026: a cheerleader): pompom jabs from a bouncy stance, a spinning back-fist, a high-leg hook, a two-pompom overhead smash, a heel drop and a high kick.
  'crazella.jab': strike(
    { lean: deg(0), armFront: limb(120, 40), armBack: limb(140, 36), legFront: limb(14, -36) },
    {
      lean: deg(-12),
      head: deg(4),
      armFront: limb(88, 8),
      armBack: limb(150, 40),
      legFront: limb(24, -44),
      legBack: limb(-10, -40),
    },
  ),
  'crazella.cross': strike(
    { lean: deg(10), armBack: limb(-40, 100), armFront: limb(140, 40), legBack: limb(-24, -46) },
    {
      lean: deg(-22),
      head: deg(8),
      armBack: limb(92, 6),
      armFront: limb(150, 36),
      legFront: limb(28, -52),
      legBack: limb(-20, -42),
    },
  ),
  'crazella.hook': strike(
    { lean: deg(6), armFront: limb(-70, 60), armBack: limb(150, 40), legFront: limb(16, -34) },
    {
      lean: deg(-24),
      head: deg(10),
      armFront: limb(120, 14),
      armBack: limb(150, 40),
      legBack: limb(-18, -44),
      legFront: limb(28, -48),
    },
  ),
  'crazella.slam': strike(
    {
      lean: deg(10),
      head: deg(-10),
      armFront: limb(170, 30),
      armBack: limb(170, 30),
      legFront: limb(20, -44),
      legBack: limb(-20, -50),
    },
    {
      lean: deg(-38),
      head: deg(20),
      armFront: limb(80, 8),
      armBack: limb(76, 12),
      legFront: limb(40, -76),
      legBack: limb(-24, -56),
    },
  ),
  'crazella.kick': strike(
    { lean: deg(16), head: deg(-8), armBack: limb(-60, 70), armFront: limb(150, 40), legBack: limb(-30, -60) },
    {
      lean: deg(-30),
      head: deg(16),
      armBack: limb(120, 20),
      armFront: limb(60, 60),
      legFront: limb(100, -10),
      legBack: limb(-20, -50),
    },
  ),
  'crazella.heel': strike(
    { lean: deg(0), armFront: limb(140, 50), armBack: limb(130, 50), legFront: limb(80, -120), legBack: limb(14, -90) },
    {
      lean: deg(-26),
      head: deg(14),
      armFront: limb(100, 30),
      armBack: limb(90, 40),
      legFront: limb(30, -20),
      legBack: limb(-4, -58),
    },
  ),

  // ---- Aquaris's own (owner, 16/12/2026: tai chi water martial arts): every tap move is slow-rooted and circular, hands open and rounded, knees bent in a bow stance.
  // Ward-off palm (the lead palm rolls out from the chest), cloud hands (the rear hand sweeps across in an arc while the lead hand sinks), a rolling elbow, the tide push
  // (both palms gather to the belly and push out in a deep step) and the torrent palm (a step in with both hands behind a high-to-low two-handed strike).
  'aquaris.push-palm': strike(
    { lean: deg(4), armFront: limb(50, 100), armBack: limb(40, 90), legFront: limb(20, -44), legBack: limb(-22, -52) },
    {
      lean: deg(-12),
      head: deg(4),
      armFront: limb(92, 10),
      armBack: limb(62, 70),
      legFront: limb(34, -52),
      legBack: limb(-18, -40),
    },
  ),
  'aquaris.cloud-hands': strike(
    {
      lean: deg(8),
      head: deg(-4),
      armBack: limb(150, 64),
      armFront: limb(24, 74),
      legFront: limb(14, -46),
      legBack: limb(-26, -54),
    },
    {
      lean: deg(-16),
      head: deg(6),
      armBack: limb(94, 12),
      armFront: limb(8, 64),
      legFront: limb(30, -50),
      legBack: limb(-20, -42),
    },
  ),
  'aquaris.rolling-elbow': strike(
    {
      lean: deg(10),
      armFront: limb(116, 150),
      armBack: limb(60, 96),
      legFront: limb(12, -48),
      legBack: limb(-26, -52),
    },
    {
      lean: deg(-18),
      head: deg(8),
      armFront: limb(92, 152),
      armBack: limb(40, 80),
      legFront: limb(30, -50),
      legBack: limb(-22, -44),
    },
  ),
  'aquaris.tide-push': strike(
    {
      lean: deg(10),
      head: deg(-6),
      armFront: limb(40, 110),
      armBack: limb(36, 110),
      legFront: limb(18, -42),
      legBack: limb(-22, -52),
    },
    {
      lean: deg(-26),
      head: deg(12),
      armFront: limb(88, 6),
      armBack: limb(84, 10),
      legFront: limb(40, -54),
      legBack: limb(-24, -40),
    },
    { lean: deg(-2), armFront: limb(60, 100), armBack: limb(56, 100), legFront: limb(14, -38) },
  ),
  'aquaris.torrent-palm': strike(
    {
      lean: deg(14),
      head: deg(-10),
      armFront: limb(150, 60),
      armBack: limb(160, 60),
      legFront: limb(22, -44),
      legBack: limb(-26, -52),
    },
    {
      lean: deg(-38),
      head: deg(18),
      armFront: limb(84, 6),
      armBack: limb(80, 10),
      legFront: limb(44, -58),
      legBack: limb(-26, -44),
    },
  ),

  'aquaris.tide-stomp': strike(
    { lean: deg(0), armFront: limb(100, 70), armBack: limb(90, 70), legFront: limb(78, -118), legBack: limb(16, -90) },
    {
      lean: deg(-28),
      head: deg(16),
      armFront: limb(80, 40),
      armBack: limb(60, 50),
      legFront: limb(30, -20),
      legBack: limb(-4, -58),
    },
  ),

  // ---- Riftwalker (TD-383): precise, turning martial arts; every blow has its own gathering, strike and recovery shape.
  // Light: straight from the guard with almost no wind-up, the rear hand staying home.
  'riftwalker.door-jab': strike(
    { lean: deg(-6), armFront: limb(52, 112), armBack: limb(30, 126) },
    { lean: deg(-13), head: deg(6), armFront: limb(96, 2), armBack: limb(24, 132) },
  ),
  // Backhand: the lead arm folds across the chest, then whips out flat with the body opening.
  'riftwalker.backhand': strike(
    { lean: deg(-16), head: deg(12), armFront: limb(34, 148), armBack: limb(-40, 52), legFront: limb(30, -48) },
    { lean: deg(10), head: deg(-6), armFront: limb(112, -4), armBack: limb(-78, 18), legFront: limb(40, -34) },
  ),
  // Heavy cross: the shoulders wind right back, then drive through the rear hand with the rear leg straightening.
  'riftwalker.threshold-cross': strike(
    { lean: deg(12), head: deg(-6), armBack: limb(-52, 128), armFront: limb(88, 34), legBack: limb(-20, -52) },
    { lean: deg(-30), head: deg(16), armBack: limb(97, 0), armFront: limb(-46, 96), legBack: limb(-46, -4) },
    { lean: deg(2), armBack: limb(4, 118), armFront: limb(76, 60) },
  ),
  // Forward thrust kick: the knee comes up to the chest, then the heel drives straight ahead.
  'riftwalker.thrust-kick': strike(
    { lean: deg(8), armFront: limb(58, 92), armBack: limb(-34, 66), legFront: limb(118, -136) },
    { lean: deg(24), head: deg(-12), armFront: limb(30, 70), armBack: limb(-72, 24), legFront: limb(98, -2) },
  ),
  // Rising uppercut: down over bent knees, then up through the whole body with the fist leading.
  'riftwalker.rising-uppercut': strike(
    {
      lean: deg(-28),
      head: deg(18),
      armBack: limb(-30, 92),
      armFront: limb(66, 96),
      legFront: limb(64, -106),
      legBack: limb(-18, -86),
    },
    {
      lean: deg(10),
      head: deg(-16),
      armBack: limb(152, 34),
      armFront: limb(8, 112),
      legFront: limb(20, -12),
      legBack: limb(-30, -18),
    },
  ),
  // Spinning side kick (the figure turns through the wind-up): knee tucked behind, then the leg locks out sideways with the body laid back.
  'riftwalker.gate-kick': strike(
    { lean: deg(-4), armFront: limb(84, 96), armBack: limb(60, 104), legBack: limb(62, -138) },
    { lean: deg(46), head: deg(-26), armFront: limb(-36, 46), armBack: limb(-92, 16), legBack: limb(112, -2) },
    { lean: deg(-18), armFront: limb(-50, 70), armBack: limb(96, 60), legBack: limb(-30, -60) },
  ),
  // The punch through his own small door: the rear hand is loaded at the hip and sent into the portal in front of him.
  'riftwalker.portal-punch': strike(
    { lean: deg(9), head: deg(-4), armBack: limb(-46, 112), armFront: limb(86, 8) },
    { lean: deg(-20), head: deg(10), armBack: limb(91, 0), armFront: limb(20, 118), legBack: limb(-40, -10) },
    { lean: deg(0), armFront: limb(92, 26), armBack: limb(-10, 100) },
  ),
  // Jumping downward kick: both knees up, then one heel stabbing straight down.
  'riftwalker.trapdoor': strike(
    {
      lean: deg(-6),
      armFront: limb(96, 54),
      armBack: limb(-108, -30),
      legFront: limb(100, -130),
      legBack: limb(40, -122),
    },
    {
      lean: deg(14),
      head: deg(24),
      armFront: limb(150, 20),
      armBack: limb(-118, -20),
      legFront: limb(30, -2),
      legBack: limb(70, -130),
    },
  ),

  // ---- Safe fallback: a plain push of the lead hand (used only when nothing else resolves).
  'safe.strike': strike({ armFront: limb(70, 100) }, { lean: deg(-12), armFront: limb(88, 20) }),
} as const satisfies Record<string, StrikeClip>;

export type StrikeClipId = keyof typeof STRIKES;

/** A straight blow lands level with the shoulder: leaning in must not point the fist at the floor. Bent arms and real downward smashes keep their line. */
const LEVEL = 1.5;
const SMASH = 0.93;
function levelled(strike: Partial<Pose>, blow: Blow): Partial<Pose> {
  const arm = blow === 'both' ? strike.armFront : strike[blow];
  if (!arm || Math.abs(arm.bend) > 0.45) return strike;
  const points = (strike.lean ?? 0) + arm.root + arm.bend / 2;
  if (points <= SMASH || points >= LEVEL) return strike;
  const raise = (l: Limb): Limb => ({ ...l, root: l.root + (LEVEL - points) * 0.8 });
  if (blow !== 'both') return { ...strike, [blow]: raise(arm) };
  return { ...strike, armFront: raise(arm), ...(strike.armBack ? { armBack: raise(strike.armBack) } : {}) };
}

/** A clip with its fist aimed and its feet on the floor. Kicks stand on one leg as they were drawn. */
function finished(id: string, drawn: StrikeClip): StrikeClip {
  const blow = blowOf(drawn.chamber, drawn.strike);
  const hands = strikeHands(id, blow, drawn.strike);
  const clip: StrikeClip = {
    ...drawn,
    chamber: { ...hands, ...drawn.chamber },
    strike: { ...hands, ...drawn.strike },
  };
  if (blow === 'legFront' || blow === 'legBack') return clip;
  return { ...clip, chamber: planted(clip.chamber), strike: planted(levelled(clip.strike, blow)) };
}

/** Every clip by id. */
export const CLIPS: Readonly<Record<string, Clip>> = {
  ...Object.fromEntries(Object.entries<StrikeClip>(STRIKES).map(([id, clip]) => [id, finished(id, clip)])),
  ...Object.fromEntries(PROCEDURAL_CLIPS.map((id) => [id, { kind: 'procedural', id } as ProceduralClip])),
};

export function isClip(id: string): boolean {
  return id in CLIPS;
}

const blows = new WeakMap<StrikeClip, Blow>();
/** The limb a clip strikes with. */
function blowIn(clip: StrikeClip): Blow {
  const known = blows.get(clip);
  if (known) return known;
  const blow = blowOf(clip.chamber, clip.strike);
  blows.set(clip, blow);
  return blow;
}

/** How far round its turn a turning blow is (0..1) at this progress: it starts late in the wind-up and is done as the blow has landed. */
export function turnAt(
  progress: number,
  timing: { readonly windupS: number; readonly activeS: number; readonly recoveryS: number },
): number {
  const t = progress * (timing.windupS + timing.activeS + timing.recoveryS);
  const k = (t - timing.windupS * 0.6) / (timing.activeS + timing.windupS * 0.4);
  return k > 0 && k < 1 ? k : 0;
}

/** A wind-up this long is a tap; this much longer again has the whole body behind it. */
const TAP_S = 0.09;
const HEAVY_S = 0.3;
/** Share of the wind-up after which the blow is on its way, and of the active time by which it is fully out. */
const LAUNCH = 0.7;
const LANDED = 0.22;

/**
 * Pose for a strike clip at progress 0..1 of a move with these phase lengths, layered on the pose the body would otherwise have (`base`): cocked, held
 * with the weight sinking into it, let go from the floor up so that it lands as the move becomes active, carried on through, and folded home.
 * The move's own timing is only read here, never changed.
 */
export function strikePose(
  base: Pose,
  clip: StrikeClip,
  progress: number,
  timing: { readonly windupS: number; readonly activeS: number; readonly recoveryS: number },
): Pose {
  const total = timing.windupS + timing.activeS + timing.recoveryS;
  const t = progress * total;
  const weight = Math.min(1, Math.max(0, (timing.windupS - TAP_S) / HEAVY_S));
  const blow = blowIn(clip);
  const [back, out] = bodyTurn(blow, weight);
  const chamber: Pose = { ...base, ...back, ...clip.chamber };
  const hit: Pose = { ...base, ...out, ...clip.strike };
  const launch = timing.windupS * LAUNCH;
  const landed = timing.windupS + timing.activeS * LANDED;
  const held = timing.windupS + timing.activeS + timing.recoveryS * 0.08;
  const cocked = carryOn(base, chamber, 0.08 * weight);
  if (t < launch) {
    if (clip.prelude) {
      const reach = { ...base, ...clip.prelude };
      const split = launch * 0.45;
      return t < split
        ? blendPose(base, reach, ease(t / split))
        : blendPose(reach, chamber, ease((t - split) / (launch - split)));
    }
    const set = launch * 0.72;
    return t < set
      ? blendPose(base, chamber, ease(t / set))
      : blendPose(chamber, cocked, ease((t - set) / (launch - set)));
  }
  if (t < landed) return deliver(clip.prelude ? chamber : cocked, hit, (t - launch) / (landed - launch), blow);
  const through = carryOn(chamber, hit, 0.05 + 0.08 * weight);
  if (t < held) return blendPose(hit, through, ease((t - landed) / (held - landed)));
  return recover(through, base, (t - held) / (total - held), blow);
}
