import { blowOf, bodyTurn, carryOn, deliver, planted, recover } from './body-mechanics';
import { castHands } from './hands';
import { MONK_CASTS } from './monk-poses';
import { isRiftCast, riftCastPose } from './rift-poses';
import { blendPose, type Limb, type Pose } from './skeleton';
import { isSpellCast, spellCastPose } from './spell-poses';

/**
 * Inferno's ability animations (REQ-ANI-3/4) on the jointed skeleton. Each
 * cast has an anticipation pose during the wind-up (`windup`, progress 0..1),
 * then a release pose that is held while the ability plays out and eased back
 * to the stance at the end of `recovery`. Facing right: armFront = lead hand.
 */
const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const deg = (d: number): number => (d * Math.PI) / 180;
const limb = (root: number, bend: number): Limb => ({ root: deg(root), bend: deg(bend) });
const ease = (x: number): number => {
  const c = Math.min(1, Math.max(0, x));
  return c * c * (3 - 2 * c);
};

export interface CastShape {
  /** A first pose held before the wind-up proper (the spear throw's aim). */
  aim?: Partial<Pose>;
  windup: Partial<Pose>;
  release: Partial<Pose>;
  /**
   * An overhead smash: after the arm is raised, the last part of the wind-up swings it over the top to this pose, where the weapon leaves the hand;
   * the release is then the downward follow-through.
   */
  smash?: Partial<Pose>;
  /** Fraction of the recovery spent easing back to the stance (at the end). */
  settle: number;
  /** Held while a leap carries the fighter through the air (then the release is the landing slam). */
  air?: Partial<Pose>;
  /**
   * Upper body held while a charge drives the fighter: the legs keep the gait's running cycle,
   * so it runs on two legs. Once the drive ends, `after` replaces the release (the collision).
   */
  run?: Partial<Pose>;
  after?: Partial<Pose>;
  /** The wind-up trembles with building power: lean wobble amplitude (radians), growing with progress. */
  tremble?: number;
  /**
   * A grab (owner, 13/11/2026: hit and miss animate differently): `slam` drives the held target
   * into the floor once it lands; `miss` replaces the release when the hands close on air.
   */
  slam?: Partial<Pose>;
  miss?: Partial<Pose>;
  /**
   * A second blow `followAtS` seconds after the slam (Uppercut Combo: the other hand punches the rising target back down). It must match
   * the delivery's `followUp.atS`.
   */
  followUp?: Partial<Pose>;
  followAtS?: number;
  /** Down on one knee: the back shin lies along the floor. */
  kneels?: boolean;
}

/** How a grab cast is going (see AbilityWorld.grabOutcome). */
export type GrabPhase =
  | { readonly state: 'miss' }
  | { readonly state: 'hold' }
  | { readonly state: 'slam'; readonly sinceS: number };

/** The slam snaps down this fast (seconds), is held, and the last part of the recovery eases out. */
const SLAM_DROP_S = 0.09;
/** A smash shape raises the weapon for this much of the wind-up, then swings it over the top. */
const SMASH_FROM = 0.6;
/** The share of a cast that ends the aim, for a shape that has one. */
const AIM_UNTIL = 0.3;
/** The share of a wind-up by which the body has reached its cast pose, and of a release by which the power has left it. */
const GATHERED = 0.62;
const RELEASED = 0.12;
/** How much holding any power back shakes the body, radians. */
const STRAIN = 0.012;
/** A follow-up punch snaps in over this long, ending at its own time. */
const FOLLOW_SNAP_S = 0.08;

const CROUCH: Partial<Pose> = { legFront: limb(50, -95), legBack: limb(-20, -70) };

/** Poses an admin drew for a custom ability (Ability Studio): added next to the built-in shapes, never replacing one. */
export function registerCustomShapes(
  list: readonly { id: string; windup: Partial<Pose>; release: Partial<Pose> }[],
): void {
  for (const k of Object.keys(SHAPES)) if (k.startsWith('cab-')) delete SHAPES[k];
  for (const s of list) SHAPES[s.id] = { windup: s.windup, release: s.release, settle: 0.5 };
}

const SHAPES: Record<string, CastShape> = {
  ...MONK_CASTS,
  // ---- Aquaris: every cast is one circling, tai chi motion, the water going where the hands send it.
  // Surf: sinks and scoops both hands back past the hip, then steps up onto the stream with one arm leading.
  surf: {
    windup: { lean: deg(-10), head: deg(6), armFront: limb(-20, 60), armBack: limb(-44, 40), ...CROUCH },
    release: { lean: deg(-18), head: deg(10), armFront: limb(80, 14), armBack: limb(-40, 24), ...CROUCH },
    settle: 0.4,
  },
  // Water Cannon: the palms turn round the gathering ball at the rear hip, then press it out together and stay braced against the stream.
  waterCannon: {
    windup: {
      lean: deg(10),
      head: deg(-2),
      armFront: limb(24, 84),
      armBack: limb(-22, 96),
      legFront: limb(30, -34),
      legBack: limb(-12, -46),
    },
    release: {
      lean: deg(-16),
      head: deg(12),
      armFront: limb(100, 12),
      armBack: limb(92, 24),
      legFront: limb(44, -56),
      legBack: limb(-34, -14),
    },
    settle: 0.2,
  },
  // Water Vortex: arms crossed in front as he sinks, then swept open round him, one high and one low, turning the water with them.
  waterVortex: {
    windup: { lean: deg(-12), head: deg(10), armFront: limb(36, 74), armBack: limb(62, 84), ...CROUCH },
    release: {
      lean: deg(4),
      head: deg(-4),
      armFront: limb(138, 18),
      armBack: limb(-64, 22),
      legFront: limb(24, -24),
      legBack: limb(-22, -20),
    },
    settle: 0.55,
  },
  // Water Orb: the rear hand winds the ball up behind the shoulder over an open lead palm, then casts it overarm.
  waterOrb: {
    windup: {
      lean: deg(14),
      head: deg(-6),
      armFront: limb(82, 24),
      armBack: limb(-118, -44),
      legFront: limb(30, -20),
      legBack: limb(-14, -40),
    },
    release: {
      lean: deg(-24),
      head: deg(16),
      armFront: limb(-24, 46),
      armBack: limb(100, 12),
      legFront: limb(42, -50),
      legBack: limb(-36, -16),
    },
    settle: 0.6,
  },
  // Rising Currents: stoops to press both palms at the floor, then draws the water up out of it with rising hands.
  risingCurrents: {
    windup: { lean: deg(-34), head: deg(24), armFront: limb(52, 16), armBack: limb(36, 22), ...CROUCH },
    release: {
      lean: deg(10),
      head: deg(-14),
      armFront: limb(136, 30),
      armBack: limb(122, 42),
      legFront: limb(18, -14),
      legBack: limb(-20, -12),
    },
    settle: 0.5,
  },
  // Ocean's Wrath: rises tall with both arms lifting the whole sea behind him, then throws it down and out over the arena.
  oceansWrath: {
    windup: {
      lean: deg(16),
      head: deg(-18),
      armFront: limb(176, 20),
      armBack: limb(-168, 26),
      legFront: limb(20, -10),
      legBack: limb(-16, -14),
    },
    release: {
      lean: deg(-30),
      head: deg(20),
      armFront: limb(104, 8),
      armBack: limb(94, 18),
      legFront: limb(54, -70),
      legBack: limb(-40, -14),
    },
    settle: 0.45,
    tremble: 0.03,
  },
  // ---- Gutrot: a swollen, dragging weight that throws itself into everything it does.
  // Ripper Pouncer: hunches and claws at the floor, then hauls the creature up out of it and flings a hand at the prey.
  ripperPouncer: {
    windup: { lean: deg(-40), head: deg(26), armFront: limb(48, 14), armBack: limb(30, 20), ...CROUCH },
    release: {
      lean: deg(-8),
      head: deg(6),
      armFront: limb(98, 12),
      armBack: limb(-40, 60),
      legFront: limb(32, -40),
      legBack: limb(-28, -16),
    },
    settle: 0.5,
  },
  // Vomit Spill: doubles up over a heaving gut, then rears back with the belly thrust out and the arms hanging wide.
  vomitSpill: {
    windup: { lean: deg(-38), head: deg(30), armFront: limb(48, 92), armBack: limb(40, 98), ...CROUCH },
    release: {
      lean: deg(16),
      head: deg(-20),
      armFront: limb(44, 30),
      armBack: limb(-46, 34),
      legFront: limb(28, -26),
      legBack: limb(-24, -20),
    },
    settle: 0.5,
    tremble: 0.05,
  },
  // Flesh Explosion: clutches himself in as the body swells, then is thrown open by the blast.
  fleshExplosion: {
    windup: { lean: deg(-30), head: deg(26), armFront: limb(56, 108), armBack: limb(48, 112), ...CROUCH },
    release: {
      lean: deg(14),
      head: deg(-18),
      armFront: limb(120, 20),
      armBack: limb(-104, 22),
      legFront: limb(36, -30),
      legBack: limb(-32, -24),
    },
    settle: 0.45,
    tremble: 0.07,
  },
  // Vigorous Infection: both arms swung back wide, then a lurch forward to seize with both hands and bite.
  vigorousInfection: {
    windup: {
      lean: deg(8),
      head: deg(-6),
      armFront: limb(-46, 46),
      armBack: limb(-66, 40),
      legFront: limb(26, -26),
      legBack: limb(-14, -44),
    },
    release: {
      lean: deg(-34),
      head: deg(22),
      armFront: limb(106, 18),
      armBack: limb(98, 28),
      legFront: limb(48, -60),
      legBack: limb(-38, -12),
    },
    settle: 0.4,
  },
  // Zombie Swarm: fists clenched low as the breath goes in, then the head thrown back in a screech with both arms dragging the dead up.
  zombieSwarm: {
    windup: { lean: deg(-34), head: deg(28), armFront: limb(34, 60), armBack: limb(20, 66), ...CROUCH },
    release: {
      lean: deg(18),
      head: deg(-26),
      armFront: limb(140, 34),
      armBack: limb(-128, -30),
      legFront: limb(30, -26),
      legBack: limb(-28, -20),
    },
    settle: 0.45,
    tremble: 0.05,
  },
  // Half Dead: hefts the torso up behind the shoulder with both hands, then hurls it with the whole back.
  halfDead: {
    windup: {
      lean: deg(18),
      head: deg(-12),
      armFront: limb(176, 60),
      armBack: limb(188, 56),
      legFront: limb(26, -20),
      legBack: limb(-14, -44),
    },
    release: {
      lean: deg(-36),
      head: deg(24),
      armFront: limb(96, 10),
      armBack: limb(86, 16),
      legFront: limb(50, -62),
      legBack: limb(-38, -14),
    },
    settle: 0.5,
  },
  // ---- Voltar.
  // Overdrive: curls in round the charge building in his chest, then snaps upright with both fists wrenched down and out.
  voltOverdrive: {
    windup: { lean: deg(-26), head: deg(24), armFront: limb(58, 112), armBack: limb(48, 118), ...CROUCH },
    release: {
      lean: deg(10),
      head: deg(-20),
      armFront: limb(48, 44),
      armBack: limb(-50, 40),
      legFront: limb(30, -26),
      legBack: limb(-28, -18),
    },
    settle: 0.5,
    tremble: 0.08,
  },
  // Lightning Execution: the rear hand raised to call the bolt down, the other marking the target; then the whole body drops with it.
  lightningExecution: {
    windup: {
      lean: deg(12),
      head: deg(-16),
      armFront: limb(84, 10),
      armBack: limb(178, 8),
      legFront: limb(26, -20),
      legBack: limb(-18, -28),
    },
    release: {
      lean: deg(-34),
      head: deg(22),
      armFront: limb(-30, 40),
      armBack: limb(72, 10),
      legFront: limb(54, -76),
      legBack: limb(-38, -22),
    },
    settle: 0.45,
    tremble: 0.05,
  },
  // ---- Magix.
  // A Rabbit: the wand circled up over the hat and tapped down towards the floor with a small bow, the free hand presenting.
  aRabbit: {
    windup: {
      lean: deg(8),
      head: deg(-6),
      armFront: limb(158, 48),
      armBack: limb(46, 88),
      legFront: limb(14, -12),
      legBack: limb(-14, -14),
    },
    release: {
      lean: deg(-22),
      head: deg(16),
      armFront: limb(66, 12),
      armBack: limb(-58, 26),
      legFront: limb(32, -36),
      legBack: limb(-28, -12),
    },
    settle: 0.55,
  },
  // Grand Illusion: arms gathered across the chest as the lights drop, then thrown wide to the audience, wand high.
  grandIllusion: {
    windup: { lean: deg(-18), head: deg(16), armFront: limb(54, 104), armBack: limb(64, 100), ...CROUCH },
    release: {
      lean: deg(10),
      head: deg(-14),
      armFront: limb(142, 12),
      armBack: limb(-118, 16),
      legFront: limb(22, -14),
      legBack: limb(-22, -12),
    },
    settle: 0.5,
  },
  // ---- Kurojin's creatures of ink.
  // Ink Arrow: the bow arm held out straight, the string hand drawn back to the jaw and let go.
  inkArrow: {
    windup: {
      lean: deg(4),
      armFront: limb(88, 4),
      armBack: limb(-62, -112),
      legFront: limb(26, -16),
      legBack: limb(-22, -10),
    },
    release: {
      lean: deg(0),
      armFront: limb(92, 4),
      armBack: limb(-84, -34),
      legFront: limb(26, -16),
      legBack: limb(-22, -10),
    },
    settle: 0.6,
  },
  // Fireball: the lead palm opens out to the side, drawing fire in from the air while the rear fist
  // pulls back to the hip; then the palm thrusts forward and the ball is hurled.
  fireball: {
    windup: { lean: deg(8), head: deg(6), armFront: limb(70, 35), armBack: limb(10, 130), legFront: limb(26, -20) },
    release: { lean: deg(-20), head: deg(16), armFront: limb(92, 8), armBack: limb(84, 18) },
    settle: 0.6,
  },
  // Coil low, then rush forward fist-first with the rear arm trailing.
  flameDash: {
    windup: { lean: deg(-24), head: deg(20), armFront: limb(60, 120), armBack: limb(30, 130), ...CROUCH },
    release: { lean: deg(-40), head: deg(30), armFront: limb(96, 8), armBack: limb(-35, 40) },
    settle: 0.35,
  },
  // Fire Beam (owner, 11/11/2026): planted wide and low, both palms drawn back to the hip as flames
  // gather around the body; then both palms thrust forward together, held while the beam pours out.
  fireBeam: {
    windup: { lean: deg(10), head: deg(4), armFront: limb(20, 120), armBack: limb(12, 128), ...CROUCH },
    release: { lean: deg(-12), head: deg(10), armFront: limb(86, 10), armBack: limb(80, 22), ...CROUCH },
    settle: 0.2,
  },
  // ---- Brock (11/12/2026): his own casts, all from a wide, rooted base.
  // Ground Wall: one foot lifted and stamped down, both fists driven low in front as the wall climbs.
  groundWall: {
    windup: {
      lean: deg(8),
      head: deg(-4),
      armFront: limb(40, 100),
      armBack: limb(36, 104),
      legFront: limb(70, -110),
      legBack: limb(-14, -60),
    },
    release: {
      lean: deg(-22),
      head: deg(18),
      armFront: limb(70, 10),
      armBack: limb(66, 14),
      legFront: limb(30, -62),
      legBack: limb(-24, -66),
    },
    settle: 0.5,
  },
  // Ground Cannons: both arms flung up and apart, calling the rocks out of the floor; then a hurled shove forward on release.
  groundCannons: {
    windup: {
      lean: deg(12),
      head: deg(-12),
      armFront: limb(150, 30),
      armBack: limb(-150, 30),
      legFront: limb(34, -50),
      legBack: limb(-30, -56),
    },
    release: {
      lean: deg(-26),
      head: deg(16),
      armFront: limb(94, 6),
      armBack: limb(88, 12),
      legFront: limb(36, -58),
      legBack: limb(-26, -60),
    },
    settle: 0.5,
  },
  // Ground Step: a heavy knee-high stamp, held low and square as the slabs march out.
  groundStep: {
    windup: {
      lean: deg(4),
      head: deg(-4),
      armFront: limb(50, 110),
      armBack: limb(44, 114),
      legFront: limb(84, -118),
      legBack: limb(-10, -56),
    },
    release: {
      lean: deg(-10),
      head: deg(8),
      armFront: limb(56, 80),
      armBack: limb(50, 84),
      legFront: limb(34, -66),
      legBack: limb(-28, -62),
    },
    settle: 0.2,
  },
  // Seismic Spikes: both open hands raised in front of him, then slammed flat to the floor from a deep crouch.
  seismicSpikes: {
    windup: {
      lean: deg(12),
      head: deg(-14),
      armFront: limb(142, 42),
      armBack: limb(128, 50),
      legFront: limb(48, -92),
      legBack: limb(-14, -40),
    },
    release: {
      lean: deg(-50),
      head: deg(34),
      armFront: limb(52, 4),
      armBack: limb(24, 10),
      legFront: limb(70, -122),
      legBack: limb(-34, -84),
    },
    settle: 0.5,
  },
  // Heartbreaker (Crazella): the bat cocked high behind the shoulder on a deep back-lean, then swung down and through in a full-body turn.
  heartbreaker: {
    windup: {
      lean: deg(20),
      head: deg(-12),
      armFront: limb(160, 80),
      armBack: limb(150, 90),
      legFront: limb(30, -56),
      legBack: limb(-30, -60),
    },
    release: {
      lean: deg(-38),
      head: deg(26),
      armFront: limb(86, 6),
      armBack: limb(80, 14),
      legFront: limb(46, -84),
      legBack: limb(-28, -62),
    },
    settle: 0.4,
  },
  // Kahrok (owner, 21/12/2026): a heavy hunter. Sharp Boomerang: a flat side-arm whip across the body; Hunter's Net: a whirl of the rope arm out to the side then a
  // wide fling; Spear Throw: the arm drawn far back, then a long forward throw; Heavy Club: the club raised high over the head and brought down with the whole
  // body; Tribal Spear Warriors: the tomahawk struck into the ground; Call of the Ancients: the club held high to the sky.
  sharpBoomerang: {
    windup: {
      lean: deg(10),
      head: deg(-2),
      armFront: limb(138, 128),
      armBack: limb(60, 40),
      legFront: limb(30, -36),
      legBack: limb(-34, -50),
    },
    release: {
      lean: deg(-14),
      head: deg(4),
      armFront: limb(78, -18),
      armBack: limb(130, 40),
      legFront: limb(46, -28),
      legBack: limb(-30, -40),
    },
    settle: 0.35,
  },
  huntersNet: {
    windup: {
      lean: deg(20),
      head: deg(0),
      armFront: limb(40, 80),
      armBack: limb(160, 60),
      legFront: limb(26, -50),
      legBack: limb(-30, -58),
    },
    release: {
      lean: deg(-30),
      head: deg(4),
      armFront: limb(96, 4),
      armBack: limb(70, 20),
      legFront: limb(52, -32),
      legBack: limb(-36, -50),
    },
    settle: 0.4,
  },
  // Spear Throw, after the owner's four-pose reference (22/12/2026): AIM with the spear held level beside the head and the free hand pointing at the
  // target in a wide stance; WIND-UP with the hand drawn further back and the chest open; RELEASE with the arm whipped over the top to straight out in
  // front; FOLLOW-THROUGH hunched over, the throwing arm hanging and the rear foot stepping through.
  spearThrow: {
    aim: {
      lean: deg(4),
      head: deg(0),
      armFront: limb(260, -100),
      armBack: limb(95, 0),
      legFront: limb(34, -24),
      legBack: limb(-34, -14),
    },
    windup: {
      lean: deg(14),
      head: deg(-4),
      armFront: limb(278, -90),
      armBack: limb(104, 8),
      legFront: limb(38, -30),
      legBack: limb(-36, -22),
    },
    smash: {
      lean: deg(-14),
      head: deg(0),
      armFront: limb(98, 6),
      armBack: limb(-20, 55),
      legFront: limb(40, -30),
      legBack: limb(-44, -30),
    },
    release: {
      lean: deg(-26),
      head: deg(6),
      armFront: limb(32, 14),
      armBack: limb(-48, 30),
      legFront: limb(-16, -22),
      legBack: limb(34, -72),
    },
    settle: 0.45,
  },
  heavyClub: {
    windup: {
      lean: deg(12),
      head: deg(-4),
      armFront: limb(175, 40),
      armBack: limb(165, 50),
      legFront: limb(18, -34),
      legBack: limb(-16, -44),
    },
    release: {
      lean: deg(-28),
      head: deg(10),
      armFront: limb(50, 20),
      armBack: limb(60, 30),
      legFront: limb(34, -30),
      legBack: limb(-26, -40),
    },
    settle: 0.5,
  },
  // Tribal Spear Warriors (Kahrok): the tomahawk raised high, then driven down into the ground on one knee.
  tribalSpearWarriors: {
    windup: {
      lean: deg(12),
      head: deg(-8),
      armFront: limb(172, 34),
      armBack: limb(30, 60),
      legFront: limb(28, -30),
      legBack: limb(-26, -22),
    },
    release: {
      lean: deg(-44),
      head: deg(18),
      armFront: limb(52, 6),
      armBack: limb(-34, 40),
      legFront: limb(72, -104),
      legBack: limb(-22, -84),
    },
    settle: 0.4,
  },

  // Call of the Ancients (owner, 22/12/2026): the horn is brought up, set to the lips and blown with the head thrown back and the chest full.
  callOfTheAncients: {
    aim: {
      lean: deg(2),
      head: deg(2),
      armFront: limb(48, 108),
      armBack: limb(14, 40),
      legFront: limb(18, -22),
      legBack: limb(-20, -28),
    },
    windup: {
      lean: deg(12),
      head: deg(-12),
      armFront: limb(58, 118),
      armBack: limb(-28, 36),
      legFront: limb(24, -26),
      legBack: limb(-26, -34),
    },
    release: {
      lean: deg(-4),
      head: deg(-2),
      armFront: limb(36, 76),
      armBack: limb(-10, 30),
      legFront: limb(22, -26),
      legBack: limb(-22, -34),
    },
    settle: 0.5,
  },
  // Dr. Puncture (owner, 21/12/2026): needle work. Nerve Pin: the poking hand drawn back to the ear, then flicked out; Dead Arm: the far hand cocked, the near
  // fingers driven to the elbow height; Forced Reflex: a low tap, the body dropping over the front foot; Critical Point: a long still chamber with the fingers
  // level at the eye, then one exact thrust; Needle Fan: both hands sweep out wide; the poke stance's low legs and forward lean hold throughout.
  nervePin: {
    windup: {
      lean: deg(-10),
      head: deg(4),
      armFront: limb(120, 120),
      armBack: limb(28, 104),
      legFront: limb(26, -40),
      legBack: limb(-14, -70),
    },
    release: {
      lean: deg(-26),
      head: deg(8),
      armFront: limb(86, 2),
      armBack: limb(28, 104),
      legFront: limb(32, -34),
      legBack: limb(-16, -74),
    },
    settle: 0.3,
  },
  deadArm: {
    windup: {
      lean: deg(-8),
      head: deg(4),
      armFront: limb(50, 100),
      armBack: limb(20, 126),
      legFront: limb(34, -62),
      legBack: limb(-30, -84),
    },
    release: {
      lean: deg(-38),
      head: deg(10),
      armFront: limb(70, 4),
      armBack: limb(-20, 80),
      legFront: limb(56, -30),
      legBack: limb(-34, -66),
    },
    settle: 0.35,
  },
  nerveLock: {
    windup: {
      lean: deg(-4),
      head: deg(2),
      armFront: limb(20, 90),
      armBack: limb(28, 110),
      legFront: limb(20, -52),
      legBack: limb(-18, -80),
    },
    release: {
      lean: deg(-36),
      head: deg(12),
      armFront: limb(44, 6),
      armBack: limb(28, 110),
      legFront: limb(58, -40),
      legBack: limb(-36, -78),
    },
    settle: 0.35,
  },
  puncturePoint: {
    // A focused stance: upright and still, the syringe drawn back beside his head and the free hand held out to mark the point, then a long lunge with the
    // needle arm straight out at the height of the opponent's chest.
    windup: {
      lean: deg(2),
      head: deg(10),
      armFront: limb(150, 120),
      armBack: limb(84, 12),
      legFront: limb(24, -30),
      legBack: limb(-22, -40),
    },
    release: {
      lean: deg(-30),
      head: deg(14),
      armFront: limb(120, 2),
      armBack: limb(-42, 40),
      legFront: limb(62, -52),
      legBack: limb(-44, -20),
    },
    settle: 0.5,
  },
  needleFan: {
    windup: {
      lean: deg(-4),
      head: deg(2),
      armFront: limb(-10, 90),
      armBack: limb(20, 100),
      legFront: limb(24, -44),
      legBack: limb(-14, -70),
    },
    release: {
      lean: deg(-18),
      head: deg(8),
      armFront: limb(100, 6),
      armBack: limb(80, 14),
      legFront: limb(30, -38),
      legBack: limb(-16, -72),
    },
    settle: 0.3,
  },
  adrenalinePoint: {
    windup: {
      lean: deg(-12),
      head: deg(6),
      armFront: limb(100, 80),
      armBack: limb(36, 120),
      legFront: limb(20, -52),
      legBack: limb(-22, -84),
    },
    release: {
      lean: deg(-22),
      head: deg(8),
      armFront: limb(86, 4),
      armBack: limb(30, 110),
      legFront: limb(30, -40),
      legBack: limb(-18, -78),
    },
    settle: 0.5,
  },
  // Sweet Kiss: a hand raised to the lips with the other flung out behind, then the kiss blown forward with the whole arm.
  sweetKiss: {
    windup: { lean: deg(6), head: deg(-6), armFront: limb(140, 130), armBack: limb(-40, 60), legFront: limb(20, -40) },
    release: {
      lean: deg(-10),
      head: deg(8),
      armFront: limb(92, 20),
      armBack: limb(-60, 50),
      legFront: limb(28, -44),
      legBack: limb(-20, -40),
    },
    settle: 0.4,
  },
  // Jealous Rage: fists clenched at the sides and shoulders hunched, then both arms flung down and back as she shrieks.
  jealousRage: {
    windup: { lean: deg(14), head: deg(-12), armFront: limb(30, 130), armBack: limb(24, 130), legFront: limb(30, -60) },
    release: {
      lean: deg(-18),
      head: deg(20),
      armFront: limb(-40, 20),
      armBack: limb(-50, 24),
      legFront: limb(24, -40),
      legBack: limb(-22, -40),
    },
    settle: 0.5,
  },
  // Lights Out: the cloth held wide in both hands like a matador's cape, then whipped forward.
  lightsOut: {
    windup: { lean: deg(8), head: deg(-4), armFront: limb(100, 20), armBack: limb(-10, 24), legFront: limb(26, -46) },
    release: {
      lean: deg(-18),
      head: deg(10),
      armFront: limb(92, 6),
      armBack: limb(88, 10),
      legFront: limb(34, -52),
      legBack: limb(-22, -42),
    },
    settle: 0.4,
  },
  // Flying Handbag: the bag swung back low by its strap, then hurled overarm.
  flyingHandbag: {
    windup: { lean: deg(16), head: deg(-8), armFront: limb(-70, 30), armBack: limb(30, 100), legBack: limb(-28, -50) },
    release: {
      lean: deg(-26),
      head: deg(14),
      armFront: limb(100, 6),
      armBack: limb(40, 90),
      legFront: limb(34, -56),
      legBack: limb(-22, -44),
    },
    settle: 0.4,
  },
  // Ex Boyfriend: one arm flung high with a snap of the fingers, the other hand on her hip, then the arm swept down to point.
  exBoyfriend: {
    windup: { lean: deg(-6), head: deg(6), armFront: limb(170, 30), armBack: limb(40, 120), legFront: limb(22, -40) },
    release: {
      lean: deg(-10),
      head: deg(10),
      armFront: limb(70, 8),
      armBack: limb(40, 120),
      legFront: limb(26, -44),
      legBack: limb(-20, -40),
    },
    settle: 0.5,
  },
  // Boulder Snare: both palms held out and low, then drawn together in a closing clasp.
  boulderSnare: {
    windup: {
      lean: deg(6),
      head: deg(-2),
      armFront: limb(40, 40),
      armBack: limb(-30, 40),
      legFront: limb(30, -54),
      legBack: limb(-30, -56),
    },
    release: {
      lean: deg(-14),
      head: deg(10),
      armFront: limb(78, 36),
      armBack: limb(76, 40),
      legFront: limb(34, -60),
      legBack: limb(-28, -62),
    },
    settle: 0.5,
  },
  // Tectonic Cataclysm: both arms swung high overhead, then both slammed into the ground together.
  tectonicCataclysm: {
    windup: {
      lean: deg(22),
      head: deg(-22),
      armFront: limb(176, 20),
      armBack: limb(172, 24),
      legFront: limb(30, -50),
      legBack: limb(-34, -58),
    },
    release: {
      lean: deg(-64),
      head: deg(40),
      armFront: limb(40, 8),
      armBack: limb(34, 12),
      legFront: limb(50, -100),
      legBack: limb(-26, -76),
    },
    settle: 0.7,
    tremble: 0.05,
  },
  // ---- Goliath (owner, 03/12/2026): his own casts.
  // Unbreakable Instinct: feet planted, the lead hand open and reaching forward to take the punch, the other fist cocked at the hip.
  humiliatingReversal: {
    windup: {
      lean: deg(-4),
      head: deg(6),
      armFront: limb(80, 34),
      armBack: limb(24, 118),
      legFront: limb(34, -34),
      legBack: limb(-24, -30),
    },
    release: {
      lean: deg(-8),
      head: deg(8),
      armFront: limb(86, 14),
      armBack: limb(20, 120),
      legFront: limb(36, -36),
      legBack: limb(-26, -32),
    },
    settle: 0.25,
  },
  // Hit Me If You Dare: standing straight and completely still, arms down, feet together.
  hitMeIfYouDare: {
    windup: {
      lean: 0,
      head: 0,
      armFront: limb(-4, 8),
      armBack: limb(-12, 8),
      legFront: limb(6, -2),
      legBack: limb(-6, -2),
    },
    release: {
      lean: 0,
      head: 0,
      armFront: limb(-4, 8),
      armBack: limb(-12, 8),
      legFront: limb(6, -2),
      legBack: limb(-6, -2),
    },
    settle: 0.05,
  },
  // Unshakable Stance: a deep plant with both fists clenched at the hips, then he rises with both arms flexed out and the chest high.
  unshakableStance: {
    windup: { lean: deg(-14), head: deg(14), armFront: limb(16, 112), armBack: limb(8, 116), ...CROUCH },
    release: {
      lean: deg(4),
      head: deg(10),
      armFront: limb(104, 118),
      armBack: limb(-104, 118),
      legFront: limb(36, -40),
      legBack: limb(-34, -38),
    },
    settle: 0.3,
  },
  // Overhand Smash (Goliath, a boxer's overhand right): the weight loads onto the back leg, the punching arm swung back and up behind the head with the
  // elbow high, the shoulders coiled away from the target and the guard hand forward; the release is the step and the shoulders opening, the fist
  // coming over the top (see the flurry pose for the landed blow).
  colossalSweep: {
    windup: {
      lean: deg(16),
      head: deg(-6),
      armFront: limb(-150, 96),
      armBack: limb(70, 96),
      legFront: limb(14, -26),
      legBack: limb(-20, -32),
    },
    tremble: deg(2),
    release: {
      lean: deg(-18),
      head: deg(8),
      armFront: limb(150, 70),
      armBack: limb(40, 128),
      legFront: limb(40, -50),
      legBack: limb(-20, -30),
    },
    settle: 0.4,
  },
  // Voltar's and Magix's own cast poses (owner, 03/12/2026: the full ability animation audit found these seven standing in the base pose while they cast).
  // Flashstep: Wing Chun's coiled, knees-in crouch with the fists tucked, then standing tall behind the enemy, one fist low and the other guarding.
  flashstep: {
    windup: {
      lean: deg(-16),
      head: deg(12),
      armFront: limb(58, 112),
      armBack: limb(28, 118),
      legFront: limb(30, -70),
      legBack: limb(-18, -62),
    },
    release: {
      lean: deg(6),
      head: deg(-4),
      armFront: limb(44, 96),
      armBack: limb(18, 104),
      legFront: limb(16, -16),
      legBack: limb(-30, -24),
    },
    settle: 0.4,
  },
  // Arc Lash: the lashing arm whipped far back and up, then snapped forward and across the body, the bolt cracking off the fingertips.
  arcLash: {
    windup: {
      lean: deg(10),
      head: deg(-6),
      armFront: limb(-64, 36),
      armBack: limb(60, 100),
      legFront: limb(20, -28),
      legBack: limb(-32, -40),
    },
    release: {
      lean: deg(-24),
      head: deg(14),
      armFront: limb(104, 4),
      armBack: limb(-34, 90),
      legFront: limb(44, -56),
      legBack: limb(-30, -36),
    },
    settle: 0.5,
  },
  // Voltage Rush: both fists thrust ahead like a ram while the legs run; the finish is the last short chain-punch at the end of the run.
  voltageRush: {
    windup: {
      lean: deg(-20),
      head: deg(14),
      armFront: limb(50, 116),
      armBack: limb(36, 120),
      legFront: limb(40, -74),
      legBack: limb(-22, -66),
    },
    run: { lean: deg(-38), head: deg(22), armFront: limb(100, 8), armBack: limb(84, 14) },
    release: { lean: deg(-20), head: deg(10), armFront: limb(96, 6), armBack: limb(38, 122) },
    after: { lean: deg(-22), head: deg(10), armFront: limb(98, 4), armBack: limb(40, 124), legFront: limb(46, -50) },
    settle: 0.4,
  },
  // Static Break: a low crossed guard waiting for the strike, then a sharp lean away as both arms flare open and the body slips off the line.
  staticBreak: {
    windup: {
      lean: deg(4),
      head: deg(-2),
      armFront: limb(66, 112),
      armBack: limb(46, 122),
      legFront: limb(14, -22),
      legBack: limb(-20, -30),
    },
    release: {
      lean: deg(18),
      head: deg(-10),
      armFront: limb(118, 30),
      armBack: limb(-76, 36),
      legFront: limb(-10, -30),
      legBack: limb(-46, -48),
    },
    settle: 0.45,
  },
  // Disappearing Act: both arms crossed over the chest under the cloak, then thrown wide as the showman vanishes with a bow of the head.
  disappearingAct: {
    windup: { lean: deg(8), head: deg(8), armFront: limb(58, 132), armBack: limb(52, 136), legFront: limb(16, -24) },
    release: {
      lean: deg(-6),
      head: deg(-12),
      armFront: limb(124, 18),
      armBack: limb(-118, 18),
      legFront: limb(20, -20),
      legBack: limb(-24, -20),
    },
    settle: 0.4,
  },
  // Card Barrage: the card hand fanned up by the shoulder while the other arm winds back, then sweeping both arms across to scatter the deck.
  cardBarrage: {
    windup: {
      lean: deg(6),
      head: deg(4),
      armFront: limb(-34, 108),
      armBack: limb(120, 70),
      legFront: limb(22, -24),
      legBack: limb(-28, -30),
    },
    release: { lean: deg(-16), head: deg(10), armFront: limb(98, 12), armBack: limb(64, 48), legFront: limb(36, -40) },
    settle: 0.5,
  },
  // Lucky Hat: one hand lifts the hat high off the head with a flourish, then sweeps it down in a theatrical bow.
  luckyHat: {
    windup: { lean: deg(2), head: deg(-4), armFront: limb(168, 96), armBack: limb(20, 110), legFront: limb(12, -14) },
    release: {
      lean: deg(-22),
      head: deg(20),
      armFront: limb(120, 20),
      armBack: limb(-30, 90),
      legFront: limb(30, -26),
      legBack: limb(-30, -30),
    },
    settle: 0.5,
  },
  // Wrecking Fist (owner, 03/12/2026: it must charge like a professional heavy boxer, not punch the ground): the weight sinks onto the back leg, the
  // punching fist cocked tight beside the chin with the elbow back, the other hand up as a guard and the shoulders coiled; then the hips and the whole
  // body drive forward behind a straight arm at chest height, the rear fist pulled to the chin.
  wreckingFist: {
    windup: {
      lean: deg(8),
      head: deg(-2),
      armFront: limb(-28, 138),
      armBack: limb(62, 104),
      legFront: limb(16, -26),
      legBack: limb(-18, -34),
    },
    tremble: deg(2),
    release: {
      lean: deg(-34),
      head: deg(14),
      armFront: limb(92, 2),
      armBack: limb(38, 128),
      legFront: limb(44, -62),
      legBack: limb(-22, -36),
    },
    settle: 0.4,
  },
  // Relentless Barrage's start: a roaring double flex, then the punches (and, close in, uppercuts) take over (see the flurry poses).
  relentlessBarrage: {
    windup: {
      lean: deg(10),
      head: deg(16),
      armFront: limb(126, 124),
      armBack: limb(-126, 124),
      legFront: limb(36, -40),
      legBack: limb(-34, -38),
    },
    tremble: deg(3),
    release: {
      lean: deg(-18),
      head: deg(10),
      armFront: limb(60, 116),
      armBack: limb(40, 122),
      legFront: limb(30, -34),
      legBack: limb(-26, -30),
    },
    settle: 0.3,
  },
  // Ground Smash (Rampage): both fists raised high over the horn, then hammered into the floor in a deep squat.
  groundSmash: {
    windup: { lean: deg(14), head: deg(-12), armFront: limb(172, 40), armBack: limb(165, 48), legFront: limb(30, -40) },
    release: {
      lean: deg(-58),
      head: deg(40),
      armFront: limb(40, 8),
      armBack: limb(32, 14),
      legFront: limb(70, -120),
      legBack: limb(-20, -95),
    },
    settle: 0.35,
  },
  // Rampage Charge (owner, 12/11/2026: powerful, heavy, aggressive, always on two legs). WINDUP:
  // a sprinter's set, standing: the upper body leans hard in, shoulders dropped, both arms pulled
  // back, the rear leg braced far behind, trembling as the momentum builds. RUN (held while the
  // charge drives him): the legs keep their sprint cycle, the body stays bent forward behind a
  // lowered lead shoulder, the lead forearm up as a battering ram and the rear arm pumping back.
  // AFTER (the charge stops, in a target or a wall): the shoulder driven through, the body
  // compressed by the collision, then he straightens up.
  rampageCharge: {
    windup: {
      lean: deg(-40),
      head: deg(34),
      armFront: limb(-38, 70),
      armBack: limb(-58, 55),
      legFront: limb(48, -78),
      legBack: limb(-38, -22),
    },
    tremble: deg(3),
    run: { lean: deg(-44), head: deg(36), armFront: limb(72, 112), armBack: limb(-48, 72) },
    release: { lean: deg(-44), head: deg(36), armFront: limb(72, 112), armBack: limb(-48, 72) },
    after: {
      lean: deg(-52),
      head: deg(42),
      armFront: limb(96, 70),
      armBack: limb(-30, 90),
      legFront: limb(62, -96),
      legBack: limb(-34, -20),
    },
    settle: 0.3,
  },
  // Crushing Strike (Rampage): the rear fist cocked high behind the head, then brought straight down.
  crushingStrike: {
    windup: { lean: deg(18), head: deg(-10), armBack: limb(178, 70), armFront: limb(60, 110), legFront: limb(35, -50) },
    release: {
      lean: deg(-40),
      head: deg(30),
      armBack: limb(78, 10),
      armFront: limb(20, 100),
      legFront: limb(55, -90),
      legBack: limb(-20, -60),
    },
    settle: 0.4,
  },
  // Rampage Mode (Rampage): hunched and coiled, then rearing up with fists flexed out and roaring.
  rampageMode: {
    windup: { lean: deg(-30), head: deg(30), armFront: limb(40, 130), armBack: limb(30, 130), legFront: limb(55, -90) },
    release: {
      lean: deg(16),
      head: deg(-28),
      armFront: limb(120, 95),
      armBack: limb(110, 100),
      legFront: limb(30, -30),
    },
    settle: 0.5,
  },
  // Blue Inferno (Inferno): crouched with fists drawn in, then flung wide open as the blue fire surges.
  blueFire: {
    windup: { lean: deg(-22), head: deg(22), armFront: limb(30, 135), armBack: limb(25, 135), legFront: limb(50, -85) },
    release: {
      lean: deg(14),
      head: deg(-24),
      armFront: limb(115, 90),
      armBack: limb(105, 95),
      legFront: limb(28, -28),
    },
    settle: 0.45,
  },
  // Necro (owner, 12/11/2026). The staff is in his rear (left) hand; the lead hand is free for
  // spellwork. Soul Drain: the free hand draws souls in as the staff tilts back, then both point.
  soulDrain: {
    windup: { lean: deg(4), head: deg(2), armFront: limb(60, 40), armBack: limb(20, 60) },
    release: { lean: deg(-8), head: deg(6), armFront: limb(95, 6), armBack: limb(70, 30) },
    settle: 0.5,
  },
  // Curse of Decay (owner, 12/11/2026): the free hand clawed and pulled back to the shoulder as
  // the rot gathers, a hunch over it; then the hand flung open toward the target, leaning in.
  curseOfDecay: {
    windup: { lean: deg(10), head: deg(-4), armFront: limb(140, 120), armBack: limb(30, 50) },
    release: { lean: deg(-12), head: deg(8), armFront: limb(88, 2), armBack: limb(60, 30) },
    settle: 0.5,
  },
  // Death Eruption: the staff lifted, then driven down; the ground answers where he points.
  deathEruption: {
    windup: { lean: deg(4), head: deg(-6), armBack: limb(150, 20), armFront: limb(90, 10) },
    release: { lean: deg(-14), head: deg(14), armBack: limb(50, 20), armFront: limb(100, 10) },
    settle: 0.4,
  },
  // Undead Army (owner, 12/11/2026: "raise his free arm upward while levitating slightly off the
  // ground"): upright and still, the free arm rising overhead, the staff held out at his side, and
  // he lifts off the floor, toes hanging, as the dead claw up. Controlled, never flailing.
  undeadArmy: {
    windup: {
      lean: deg(2),
      head: deg(-6),
      armFront: limb(120, 20),
      armBack: limb(35, 40),
      legFront: limb(6, -12),
      legBack: limb(-4, -16),
      liftM: 0.12,
    },
    release: {
      lean: deg(4),
      head: deg(-14),
      armFront: limb(172, 6),
      armBack: limb(40, 30),
      legFront: limb(6, -14),
      legBack: limb(-4, -18),
      liftM: 0.26,
    },
    settle: 0.35,
  },
  // Shroud (owner, 12/11/2026): every cast stays hunched. Bloodfade (13/11/2026): coiled low with the
  // knife drawn back, then the stab and the spring away (assaultPose drives the stab and retreat).
  bloodfade: {
    windup: { lean: deg(-46), head: deg(-6), armFront: limb(-40, 120), armBack: limb(-20, 50), ...CROUCH },
    // Landed from the spring: low, wary, knife still pointed at the enemy.
    release: { lean: deg(-38), head: deg(-4), armFront: limb(64, 34), armBack: limb(-60, 50), ...CROUCH },
    run: { lean: deg(-54), armFront: limb(40, 80), armBack: limb(-50, 30) },
    settle: 0.35,
  },
  // Stalker Lunge: coiled low like a spring, knife back; then flat out at his prey, knife arm
  // cocked to strike (the three stabs themselves come from assaultPose).
  stalkerLunge: {
    windup: { lean: deg(-40), armFront: limb(-30, 110), armBack: limb(-20, 40), ...CROUCH },
    release: {
      lean: deg(-52),
      armFront: limb(94, 4),
      armBack: limb(-60, 20),
      legFront: limb(60, -40),
      legBack: limb(-50, -10),
    },
    run: { lean: deg(-52), armFront: limb(30, 100), armBack: limb(-60, 20) },
    settle: 0.35,
  },
  // Behind You: he folds in on himself as the shadow takes him, then rises behind his prey,
  // knife already raised.
  behindYou: {
    windup: { lean: deg(-46), armFront: limb(20, 140), armBack: limb(10, 140), ...CROUCH },
    release: { lean: deg(-24), armFront: limb(150, 60), armBack: limb(20, 40), legFront: limb(30, -40) },
    settle: 0.5,
  },
  // Rending Flurry: knife hand cocked across the chest, then a wild sweep out (the flurry's last cut).
  rendingFlurry: {
    windup: { lean: deg(-26), armFront: limb(60, 150), armBack: limb(30, 80), legFront: limb(40, -60) },
    release: {
      lean: deg(-36),
      armFront: limb(115, 10),
      armBack: limb(-30, 50),
      legFront: limb(56, -70),
      legBack: limb(-30, -20),
    },
    tremble: deg(4),
    settle: 0.4,
  },
  // Hunting Frenzy: he hunches lower and shakes, knife hand twitching; then snaps up, arms flung
  // back, head thrown forward.
  huntingFrenzy: {
    windup: { lean: deg(-50), armFront: limb(30, 120), armBack: limb(20, 120), ...CROUCH },
    tremble: deg(5),
    release: { lean: deg(-18), armFront: limb(-40, 40), armBack: limb(-50, 40), legFront: limb(30, -40) },
    settle: 0.5,
  },
  // Bastion Anchor (Titan, B13): feet planted wide and low, fists drawn in, then both arms thrust down and
  // out as he braces.
  bastionAnchor: {
    windup: { lean: deg(-8), armFront: limb(40, 120), armBack: limb(35, 120), ...CROUCH },
    release: { lean: deg(8), armFront: limb(-15, 30), armBack: limb(-25, 30), legFront: limb(40, -50) },
    settle: 0.5,
  },
  // ---- Hexon: every cast is something a brawler does with his whole body, never a gesture at a distance.
  // Hexbreaker: the brand is a hand snapped shut on the enemy; the rush and the three blows are `HEX_BLOWS`.
  hexbreaker: {
    windup: { lean: deg(4), head: deg(2), armFront: limb(88, 30), armBack: limb(-40, 96), legBack: limb(-24, -40) },
    release: {
      lean: deg(-34),
      head: deg(16),
      armFront: limb(26, 116),
      armBack: limb(-48, 86),
      legFront: limb(58, -70),
      legBack: limb(-46, -10),
    },
    settle: 0.4,
  },
  // Soul Snatcher: the chain whirled up behind the shoulder and flung sidearm.
  soulSnatcher: {
    windup: {
      lean: deg(16),
      head: deg(-6),
      armFront: limb(-96, -32),
      armBack: limb(64, 70),
      legFront: limb(26, -18),
      legBack: limb(-20, -52),
    },
    release: {
      lean: deg(-28),
      head: deg(12),
      armFront: limb(98, 4),
      armBack: limb(-46, 60),
      legFront: limb(56, -58),
      legBack: limb(-44, -8),
    },
    settle: 0.4,
  },
  // Gravebound Chains: a fist driven into the floor and left there while the chains run.
  graveboundChains: {
    windup: { lean: deg(18), head: deg(-10), armFront: limb(152, 40), armBack: limb(20, 100), legFront: limb(44, -40) },
    release: {
      lean: deg(-58),
      head: deg(34),
      armFront: limb(30, 4),
      armBack: limb(-60, 60),
      legFront: limb(84, -116),
      legBack: limb(-22, -72),
    },
    settle: 0.35,
  },
  // Twin Chain Reapers: forearms crossed, then torn apart as the chains spill out of them.
  twinChainReapers: {
    windup: { lean: deg(-14), head: deg(14), armFront: limb(62, 112), armBack: limb(74, 104), ...CROUCH },
    release: {
      lean: deg(10),
      head: deg(-8),
      armFront: limb(74, 10),
      armBack: limb(-70, 8),
      legFront: limb(34, -30),
      legBack: limb(-34, -20),
    },
    settle: 0.5,
  },
  // Hexbound Pursuit: two fingers' worth of hex punched out from the hip.
  hexboundPursuit: {
    windup: {
      lean: deg(-6),
      head: deg(4),
      armFront: limb(-34, 112),
      armBack: limb(72, 40),
      legFront: limb(40, -46),
      legBack: limb(-28, -36),
    },
    release: {
      lean: deg(-24),
      head: deg(10),
      armFront: limb(94, 2),
      armBack: limb(-52, 88),
      legFront: limb(54, -56),
      legBack: limb(-46, -6),
    },
    settle: 0.35,
  },
  // Eclipse of the Damned: sunk on his heels with his fists together, then the arms thrown wide as the seal opens (then `witchCasterPose`).
  eclipseOfTheDamned: {
    windup: { lean: deg(-20), head: deg(18), armFront: limb(44, 104), armBack: limb(52, 100), ...CROUCH },
    tremble: deg(3),
    release: {
      lean: deg(6),
      head: deg(-6),
      armFront: limb(96, 34),
      armBack: limb(-84, -30),
      legFront: limb(24, -20),
      legBack: limb(-26, -16),
    },
    settle: 0.4,
  },
  // Soul Tether (Necro, B13): the free hand raised high, then driven down to open the symbol in the floor, the staff held low.
  soulTether: {
    windup: { lean: deg(8), head: deg(-6), armBack: limb(160, 30), armFront: limb(40, 80) },
    release: { lean: deg(-24), head: deg(10), armBack: limb(50, 10), armFront: limb(-10, 40), legFront: limb(36, -44) },
    settle: 0.4,
  },
  // ---- Vexoris (TD-114): a soldier's drills, not a mage's gestures.
  // Venom Spray: the rear hand steadies the tank hose at the hip, the lead hand brings the nozzle up, then both arms
  // sweep out in one long spray.
  venomSpray: {
    windup: { lean: deg(-8), head: deg(4), armFront: limb(40, 80), armBack: limb(20, 90), legFront: limb(30, -30) },
    release: { lean: deg(-16), head: deg(6), armFront: limb(92, 6), armBack: limb(84, 14), legFront: limb(36, -26) },
    settle: 0.5,
  },
  // Toxic Jar: the jar hand wound back and high behind the head, then thrown overhead.
  toxicJar: {
    windup: { lean: deg(10), head: deg(-4), armBack: limb(168, 70), armFront: limb(40, 40), legFront: limb(20, -20) },
    release: {
      lean: deg(-24),
      head: deg(10),
      armBack: limb(100, 10),
      armFront: limb(-20, 40),
      legFront: limb(42, -32),
    },
    settle: 0.5,
  },
  // Chemical Trap: a low crouch, the canister placed ahead with a flat hand.
  chemicalTrap: {
    windup: { lean: deg(-30), armFront: limb(30, 90), armBack: limb(10, 80), ...CROUCH },
    release: { lean: deg(-38), armFront: limb(60, 8), armBack: limb(-30, 50), ...CROUCH },
    settle: 0.4,
  },
  // Vapour Step: the body dissolves backwards: he leans away with the arms thrown forward and the heels pushing off.
  vaporStep: {
    windup: { lean: deg(-6), armFront: limb(40, 90), armBack: limb(40, 90), legFront: limb(20, -20) },
    release: {
      lean: deg(22),
      head: deg(-8),
      armFront: limb(90, 20),
      armBack: limb(80, 20),
      legFront: limb(-30, -50),
      legBack: limb(30, -20),
    },
    run: { lean: deg(22), armFront: limb(70, 30), armBack: limb(60, 30) },
    settle: 0.3,
  },
  // Grenade: the free hand pulls the pin as the rear arm holds the grenade by the shoulder, then an underhand-to-overhand
  // lob: the throwing arm swings forward and up, the body turning with it.
  grenade: {
    windup: { lean: deg(8), head: deg(-4), armBack: limb(150, 90), armFront: limb(40, 100), legFront: limb(22, -22) },
    release: { lean: deg(-20), head: deg(8), armBack: limb(104, 6), armFront: limb(-30, 60), legFront: limb(40, -30) },
    settle: 0.45,
  },
  // Plague Bloom: arms drawn up and in over the chest as the poison gathers, then flung wide to vent it all.
  plagueBloom: {
    windup: { lean: deg(8), head: deg(-6), armFront: limb(120, 100), armBack: limb(120, 100), ...CROUCH },
    tremble: deg(3),
    release: { lean: deg(-6), head: deg(8), armFront: limb(80, 6), armBack: limb(-80, 6), legFront: limb(30, -30) },
    settle: 0.6,
  },
  // Death Mark (Shroud, 20/11/2026): sinking low, the free hand sweeping out to paint the symbol on his prey, then
  // settling into the stalking crouch (`stalkPose` holds it for the five seconds).
  deathMark: {
    windup: { lean: deg(-44), armFront: limb(30, 100), armBack: limb(20, 110), ...CROUCH },
    release: { lean: deg(-50), head: deg(-6), armFront: limb(52, 60), armBack: limb(100, 20), ...CROUCH },
    settle: 0.3,
  },
  // ---- Aerion (master plan section 4): elegant, open-armed, always a little off the ground.
  // Sky Dive: a crouch and spring, then folded in the air head-first for the dive (AIR), the landing is the release.
  skyDive: {
    windup: { lean: deg(-12), head: deg(10), armFront: limb(40, 100), armBack: limb(-20, 100), ...CROUCH },
    release: { lean: deg(-48), head: deg(30), armFront: limb(60, 8), armBack: limb(50, 12), ...CROUCH },
    settle: 0.3,
    air: {
      lean: deg(-60),
      head: deg(24),
      armFront: limb(120, 10),
      armBack: limb(110, 10),
      legFront: limb(20, -14),
      legBack: limb(10, -10),
    },
  },
  // Wind Blade: the wings thrown wide and the arms with them, held out level while he turns on the spot (the spin itself
  // is the view's turn and the wing blades the effects draw).
  windBlade: {
    windup: { lean: deg(6), head: deg(-4), armFront: limb(70, 60), armBack: limb(70, 60), legFront: limb(24, -26) },
    release: {
      lean: deg(-4),
      head: deg(0),
      armFront: limb(90, 6),
      armBack: limb(-90, 6),
      legFront: limb(26, -24),
      legBack: limb(-18, -18),
    },
    settle: 0.25,
  },
  // Tornado Surge: both hands drawn back to the hip, a whirl gathering between them, then thrown forward together.
  tornadoSurge: {
    windup: {
      lean: deg(10),
      head: deg(-4),
      armFront: limb(-20, 100),
      armBack: limb(-30, 100),
      legFront: limb(26, -26),
    },
    release: { lean: deg(-18), head: deg(6), armFront: limb(96, 6), armBack: limb(92, 10), legFront: limb(38, -30) },
    settle: 0.45,
  },
  // Gust Impact: the front hand cupped at the hip drawing the air in, the back arm braced; then it snaps straight out at the target.
  gustImpact: {
    windup: { lean: deg(8), head: deg(-4), armFront: limb(10, 112), armBack: limb(-34, 40), legFront: limb(28, -28) },
    release: { lean: deg(-12), head: deg(4), armFront: limb(88, 4), armBack: limb(-56, 26), legFront: limb(38, -30) },
    settle: 0.4,
  },
  // Blinding Light: the back arm shields his own eyes while the front hand snaps out flat, palm to the foe, and the flash leaves it.
  blindingLight: {
    windup: { lean: deg(6), head: deg(-6), armFront: limb(40, 120), armBack: limb(100, 130), legFront: limb(24, -24) },
    release: { lean: deg(-8), head: deg(6), armFront: limb(-6, 6), armBack: limb(108, 136), legFront: limb(34, -32) },
    settle: 0.35,
  },
  // Hailing Light: a deep crouch gathering the light, then flung up with arms wide (AIR) and hanging there while the bolts fall.
  hailingLight: {
    windup: { lean: deg(-14), head: deg(12), armFront: limb(30, 110), armBack: limb(-20, 110), ...CROUCH },
    tremble: deg(2),
    release: { lean: deg(-50), head: deg(32), armFront: limb(58, 8), armBack: limb(46, 12), ...CROUCH },
    settle: 0.3,
    air: {
      lean: deg(8),
      head: deg(-18),
      armFront: limb(130, 10),
      armBack: limb(-130, 10),
      legFront: limb(14, -14),
      legBack: limb(-8, -10),
    },
  },

  // ---- Kenshiro (spec section 4): upright, still, economical. The blade is the whole animation.
  // Shadow Step: weight dropped onto the lead foot, the blade held low and back; then the body streaks forward through a flat horizontal cut.
  shadowStep: {
    windup: { lean: deg(-16), head: deg(8), armFront: limb(30, 70), armBack: limb(-20, 80), ...CROUCH },
    release: {
      lean: deg(30),
      head: deg(-8),
      armFront: limb(100, 4),
      armBack: limb(-40, 30),
      legFront: limb(70, -20),
      legBack: limb(-50, -60),
    },
    run: {
      lean: deg(34),
      head: deg(-10),
      armFront: limb(98, 4),
      armBack: limb(-40, 30),
      legFront: limb(70, -20),
      legBack: limb(-50, -60),
    },
    settle: 0.4,
  },
  // Blade Tempest: the cast pose is a hand on the hilt; the cuts themselves are `swordCut`.
  bladeTempest: {
    windup: { lean: deg(-12), head: deg(6), armFront: limb(40, 70), armBack: limb(30, 80), ...CROUCH },
    release: { lean: deg(-30), head: deg(8), armFront: limb(100, 6), armBack: limb(30, 100), legFront: limb(50, -40) },
    settle: 0.4,
  },
  // Perfect Parry: the blade drawn across the body, the weight settled onto the back foot: still, ready.
  perfectParry: {
    windup: { lean: deg(4), head: deg(-2), armFront: limb(70, 100), armBack: limb(50, 110), legFront: limb(24, -30) },
    release: {
      lean: deg(8),
      head: deg(-4),
      armFront: limb(86, 90),
      armBack: limb(60, 100),
      legFront: limb(20, -34),
      legBack: limb(-24, -30),
    },
    settle: 0.5,
  },
  // Focus Stance: both blades lowered, the breath drawn in: a calm, wide, balanced stance.
  focusStance: {
    windup: { lean: deg(2), head: deg(0), armFront: limb(40, 60), armBack: limb(30, 60), legFront: limb(30, -28) },
    release: {
      lean: deg(-4),
      head: deg(2),
      armFront: limb(50, 30),
      armBack: limb(40, 36),
      legFront: limb(36, -34),
      legBack: limb(-34, -26),
    },
    settle: 0.4,
  },
  // One Cut: weight low over the hip for the charge; then the whole body flows forward through the cut.
  oneCut: {
    windup: { lean: deg(-18), head: deg(8), armFront: limb(10, 70), armBack: limb(-20, 90), ...CROUCH },
    release: {
      lean: deg(-40),
      head: deg(14),
      armFront: limb(102, 2),
      armBack: limb(-30, 60),
      legFront: limb(54, -50),
      legBack: limb(-44, -18),
    },
    run: { lean: deg(-40), head: deg(14), armFront: limb(102, 2), armBack: limb(-30, 60) },
    settle: 0.4,
  },
  // Final Judgement: a bow, a hand on the hilt; the rush and the cuts are `judgementPose`.
  finalJudgement: {
    windup: { lean: deg(-14), head: deg(10), armFront: limb(10, 70), armBack: limb(-10, 90), ...CROUCH },
    tremble: deg(1.5),
    release: { lean: deg(4), head: deg(0), armFront: limb(14, 70), armBack: limb(8, 80), legFront: limb(24, -26) },
    settle: 0.5,
  },

  // ---- Psion (master plan section 4): gestures, not blows. The hands do the work and the body hardly moves.
  // Gravity Vortex: both hands out, fingers spread, then swept in a slow circle as the well opens.
  gravityVortex: {
    windup: { lean: deg(0), head: deg(4), armFront: limb(96, 10), armBack: limb(86, 14), legFront: limb(14, -22) },
    release: { lean: deg(-6), head: deg(6), armFront: limb(92, 100), armBack: limb(84, 104), legFront: limb(16, -24) },
    settle: 0.4,
  },
  // Telekinetic Toss: one hand reaching out, palm up, then drawn up as if lifting.
  telekineticToss: {
    windup: { lean: deg(2), head: deg(2), armFront: limb(70, 20), armBack: limb(30, 80), legFront: limb(14, -22) },
    release: { lean: deg(-4), head: deg(6), armFront: limb(130, 30), armBack: limb(30, 80), legFront: limb(16, -24) },
    settle: 0.3,
  },
  // Psychic Rupture: both hands drawn to the temples in concentration, then thrust out flat toward the target.
  psychicRupture: {
    windup: { lean: deg(-4), head: deg(6), armFront: limb(150, 120), armBack: limb(140, 120), legFront: limb(14, -22) },
    release: { lean: deg(-14), head: deg(8), armFront: limb(96, 4), armBack: limb(90, 8), legFront: limb(24, -26) },
    settle: 0.4,
  },
  // Floating Prison: one hand lifted with the fingers curled, the other drawing a circle in the air.
  floatingPrison: {
    windup: { lean: deg(-2), head: deg(4), armFront: limb(130, 40), armBack: limb(40, 70), legFront: limb(14, -22) },
    release: { lean: deg(-8), head: deg(6), armFront: limb(150, 90), armBack: limb(60, 60), legFront: limb(16, -24) },
    settle: 0.4,
  },
  // Gravity Well: both arms flung wide, then drawn in hard to the chest.
  gravityWell: {
    windup: { lean: deg(8), head: deg(-2), armFront: limb(60, 130), armBack: limb(70, 130), legFront: limb(14, -22) },
    release: { lean: deg(-8), head: deg(6), armFront: limb(96, 6), armBack: limb(-96, 6), legFront: limb(20, -24) },
    settle: 0.3,
  },
  // Mindstorm: both arms raised overhead, fingers spread, held there trembling as the room lifts.
  mindstorm: {
    windup: { lean: deg(6), head: deg(-10), armFront: limb(120, 40), armBack: limb(110, 44), legFront: limb(14, -22) },
    tremble: deg(2),
    release: { lean: deg(4), head: deg(-14), armFront: limb(168, 12), armBack: limb(160, 14), legFront: limb(14, -22) },
    settle: 0.5,
  },

  // ---- Geargrind (master plan section 4): machine movements. The arm cranks back to spool, then punches; the gadgets are set
  // down with a crouch; plates lock with the arms pulled in and out.
  // Rocket Fist: the machine arm drawn back and cocked at the hip, then thrust dead straight.
  rocketFist: {
    windup: {
      lean: deg(10),
      head: deg(2),
      armFront: limb(-30, 120),
      armBack: limb(40, 100),
      legFront: limb(26, -40),
      legBack: limb(-30, -36),
    },
    release: {
      lean: deg(-18),
      head: deg(-4),
      armFront: limb(92, 0),
      armBack: limb(10, 96),
      legFront: limb(34, -34),
      legBack: limb(-30, -20),
    },
    settle: 0.4,
  },
  // Siege Protocol: down on one knee, the laser weapon unfolding on the front arm; the discharge rocks him back, the knee still planted.
  siegeProtocol: {
    windup: {
      lean: deg(18),
      head: deg(6),
      armFront: limb(86, 8),
      armBack: limb(80, 14),
      legFront: limb(86, -92),
      legBack: limb(-8, -88),
    },
    release: {
      lean: deg(8),
      head: deg(-2),
      armFront: limb(90, 4),
      armBack: limb(86, 6),
      legFront: limb(86, -92),
      legBack: limb(-8, -88),
    },
    settle: 0.5,
    kneels: true,
  },
  // Repulsion Blaster: both palms chambered at the hips; each blast throws one palm forward (see `repulsePose`).
  repulseBlaster: {
    windup: {
      lean: deg(6),
      head: deg(2),
      armFront: limb(24, 112),
      armBack: limb(16, 112),
      legFront: limb(30, -40),
      legBack: limb(-32, -36),
    },
    release: {
      lean: deg(-6),
      head: deg(-2),
      armFront: limb(88, 4),
      armBack: limb(24, 110),
      legFront: limb(30, -40),
      legBack: limb(-32, -36),
    },
    settle: 0.4,
  },
  // Attack Drone: one hand reaches back to the backpack, then throws the drone up and away.
  attackDrone: {
    windup: { lean: deg(-4), head: deg(8), armFront: limb(40, 100), armBack: limb(-60, 130), legFront: limb(20, -30) },
    release: {
      lean: deg(-2),
      head: deg(-10),
      armFront: limb(140, 40),
      armBack: limb(-30, 90),
      legFront: limb(20, -28),
    },
    settle: 0.35,
  },
  // Laser Pylons: both arms thrown up to call the pylons down, then thrown wide as they land.
  laserPylons: {
    windup: {
      lean: deg(-4),
      head: deg(-10),
      armFront: limb(150, 20),
      armBack: limb(-150, 20),
      legFront: limb(24, -30),
      legBack: limb(-28, -26),
    },
    release: {
      lean: deg(-8),
      head: deg(-14),
      armFront: limb(120, 8),
      armBack: limb(-120, 8),
      legFront: limb(28, -30),
      legBack: limb(-32, -24),
    },
    settle: 0.5,
  },
  // Overdrive Protocol: both arms thrown overhead as the machinery unfolds, shuddering, then slammed down.
  overdrive: {
    windup: {
      lean: deg(4),
      head: deg(-8),
      armFront: limb(150, 40),
      armBack: limb(140, 44),
      legFront: limb(24, -34),
      legBack: limb(-30, -30),
    },
    tremble: deg(2.4),
    release: {
      lean: deg(-22),
      head: deg(-4),
      armFront: limb(60, 4),
      armBack: limb(40, 6),
      legFront: limb(34, -34),
      legBack: limb(-30, -20),
    },
    settle: 0.5,
  },

  // ---- Reson (master plan section 4): the gauntlets do the work, tuned up and released.
  sonicBoom: {
    windup: {
      lean: deg(-10),
      head: deg(-24),
      armFront: limb(40, 20),
      armBack: limb(24, 24),
      legFront: limb(18, -30),
      legBack: limb(-22, -28),
    },
    tremble: deg(1.4),
    release: {
      lean: deg(14),
      head: deg(12),
      armFront: limb(18, 70),
      armBack: limb(-14, 80),
      legFront: limb(26, -34),
      legBack: limb(-30, -30),
    },
    settle: 0.2,
  },
  // Resonance Break: both hands cupped to the sides of the mouth, the head thrust forward and up for a thin, piercing screech.
  resonanceBreak: {
    windup: {
      lean: deg(-6),
      head: deg(-14),
      armFront: limb(120, 150),
      armBack: limb(110, 150),
      legFront: limb(16, -26),
      legBack: limb(-20, -24),
    },
    release: {
      lean: deg(8),
      head: deg(-4),
      armFront: limb(130, 140),
      armBack: limb(116, 142),
      legFront: limb(22, -28),
      legBack: limb(-24, -24),
    },
    settle: 0.35,
  },
  // Vibration Punch: the whole arm shuddering back, then one fist driven straight in.
  vibrationPunch: {
    windup: {
      lean: deg(10),
      head: deg(2),
      armFront: limb(-20, 124),
      armBack: limb(50, 110),
      legFront: limb(24, -36),
      legBack: limb(-30, -32),
    },
    tremble: deg(2.6),
    release: {
      lean: deg(-28),
      head: deg(-6),
      armFront: limb(92, 2),
      armBack: limb(40, 112),
      legFront: limb(36, -34),
      legBack: limb(-30, -20),
    },
    settle: 0.45,
  },
  // Resonance Barrier: both gauntlets crossed at the chest, then swept wide in a circle.
  harmonicShield: {
    windup: {
      lean: deg(4),
      head: deg(0),
      armFront: limb(60, 140),
      armBack: limb(54, 140),
      legFront: limb(22, -30),
      legBack: limb(-26, -28),
    },
    release: {
      lean: deg(0),
      head: deg(-2),
      armFront: limb(86, 24),
      armBack: limb(-70, 26),
      legFront: limb(24, -30),
      legBack: limb(-28, -26),
    },
    settle: 0.35,
  },
  // Feedback Pulse: both fists clenched in against the chest, then both hands thrown open and the body rocked back.
  dissonance: {
    windup: {
      lean: deg(10),
      head: deg(2),
      armFront: limb(50, 140),
      armBack: limb(46, 140),
      legFront: limb(22, -34),
      legBack: limb(-26, -30),
    },
    release: {
      lean: deg(-10),
      head: deg(-4),
      armFront: limb(84, 18),
      armBack: limb(-84, 18),
      legFront: limb(26, -32),
      legBack: limb(-30, -24),
    },
    settle: 0.35,
  },
  // Shatterwave: both gauntlets raised overhead and brought together, shuddering, then slammed apart and down.
  shatterwave: {
    windup: {
      lean: deg(2),
      head: deg(-8),
      armFront: limb(158, 50),
      armBack: limb(152, 54),
      legFront: limb(24, -36),
      legBack: limb(-30, -32),
    },
    tremble: deg(3),
    release: {
      lean: deg(-24),
      head: deg(-2),
      armFront: limb(40, 4),
      armBack: limb(-30, 6),
      legFront: limb(36, -36),
      legBack: limb(-32, -20),
    },
    settle: 0.55,
  },

  // ---- Chronos (master plan section 4): precise, with the dial arm doing the work.
  // Rewind Time: a palm strike, then the dial arm swept back in a slow circle as if winding the hands of a clock backwards.
  rewindTime: {
    windup: {
      lean: deg(8),
      head: deg(0),
      armFront: limb(-20, 120),
      armBack: limb(-10, 112),
      legFront: limb(22, -30),
      legBack: limb(-24, -28),
    },
    release: {
      lean: deg(-22),
      head: deg(-2),
      armFront: limb(90, 2),
      armBack: limb(-20, 100),
      legFront: limb(34, -32),
      legBack: limb(-28, -22),
    },
    settle: 0.4,
  },
  // Time Snare: the dial arm held out flat with the palm down, then sweeping the field open to the floor.
  timeSnare: {
    windup: {
      lean: deg(2),
      head: deg(0),
      armFront: limb(90, 30),
      armBack: limb(-14, 112),
      legFront: limb(20, -30),
      legBack: limb(-24, -28),
    },
    release: {
      lean: deg(10),
      head: deg(6),
      armFront: limb(70, 6),
      armBack: limb(-14, 112),
      legFront: limb(24, -40),
      legBack: limb(-26, -34),
    },
    settle: 0.35,
  },
  // Chrono Slash: the arm drawn far back across the body, then swung out flat and wide in one sweeping cut, the body turning with it.
  chronoSlash: {
    windup: {
      lean: deg(14),
      head: deg(-4),
      armFront: limb(-80, 20),
      armBack: limb(30, 100),
      legFront: limb(24, -34),
      legBack: limb(-30, -30),
    },
    release: {
      lean: deg(-26),
      head: deg(8),
      armFront: limb(104, 2),
      armBack: limb(-30, 90),
      legFront: limb(38, -36),
      legBack: limb(-34, -20),
    },
    settle: 0.4,
  },
  // Afterimage: a low sprinter's crouch, then a lunge forward with both arms trailing.
  afterimage: {
    windup: {
      lean: deg(20),
      head: deg(6),
      armFront: limb(30, 120),
      armBack: limb(20, 120),
      legFront: limb(36, -64),
      legBack: limb(-30, -56),
    },
    release: {
      lean: deg(-28),
      head: deg(-4),
      armFront: limb(-50, 40),
      armBack: limb(-60, 40),
      legFront: limb(40, -50),
      legBack: limb(-44, -34),
    },
    settle: 0.25,
  },
  // Age Acceleration: the dial arm thrust at the target, the other hand turning a crank in the air.
  ageAcceleration: {
    windup: {
      lean: deg(4),
      head: deg(2),
      armFront: limb(96, 40),
      armBack: limb(60, 120),
      legFront: limb(22, -30),
      legBack: limb(-24, -28),
    },
    tremble: deg(1.2),
    release: {
      lean: deg(-10),
      head: deg(-2),
      armFront: limb(94, 6),
      armBack: limb(40, 80),
      legFront: limb(28, -32),
      legBack: limb(-28, -24),
    },
    settle: 0.4,
  },
  // Time Stop: the dial arm raised high, the hand turned as if pulling a lever, held still, then both arms thrown down and out.
  timeStop: {
    windup: {
      lean: deg(0),
      head: deg(-6),
      armFront: limb(168, 30),
      armBack: limb(150, 40),
      legFront: limb(22, -32),
      legBack: limb(-26, -30),
    },
    tremble: deg(1.6),
    release: {
      lean: deg(-6),
      head: deg(0),
      armFront: limb(60, 8),
      armBack: limb(-60, 8),
      legFront: limb(28, -34),
      legBack: limb(-32, -26),
    },
    settle: 0.45,
  },

  // ---- Prismor (all crystal): hands gather crystal, a low slide, a fan of shards, legs pinned, a palm on the floor.
  // Crystal Arsenal: both hands cupped low at the chest as crystal gathers, then opened forward as the weapon grows.
  shardBlade: {
    windup: {
      lean: deg(4),
      head: deg(-4),
      armFront: limb(46, 104),
      armBack: limb(40, 108),
      legFront: limb(24, -34),
      legBack: limb(-28, -30),
    },
    tremble: deg(1.4),
    release: {
      lean: deg(-6),
      head: deg(-2),
      armFront: limb(96, 40),
      armBack: limb(88, 46),
      legFront: limb(30, -36),
      legBack: limb(-34, -30),
    },
    settle: 0.1,
  },
  // Crystal Slide: crouched and coiled, then flat out on one leg with the other folded under, arms thrown back.
  crystalSlide: {
    windup: {
      lean: deg(14),
      head: deg(-6),
      armFront: limb(-30, 40),
      armBack: limb(-56, 36),
      legFront: limb(40, -70),
      legBack: limb(-44, -64),
    },
    release: {
      lean: deg(-48),
      head: deg(14),
      armFront: limb(-54, 20),
      armBack: limb(-70, 16),
      legFront: limb(76, -4),
      legBack: limb(-18, -110),
    },
    settle: 0.2,
  },
  // Shard Volley: both hands drawn in to the chest, then thrown wide open towards the foe.
  shardVolley: {
    windup: {
      lean: deg(6),
      head: deg(0),
      armFront: limb(34, 112),
      armBack: limb(28, 116),
      legFront: limb(26, -34),
      legBack: limb(-30, -30),
    },
    tremble: deg(1),
    release: {
      lean: deg(-10),
      head: deg(-2),
      armFront: limb(98, 8),
      armBack: limb(76, 14),
      legFront: limb(32, -38),
      legBack: limb(-34, -30),
    },
    settle: 0.15,
  },
  // Crystal Wall: both fists drawn back to the hips and the knees bent, then both palms driven down and out as the crystal heaves up in an arc.
  crystalWall: {
    windup: {
      lean: deg(8),
      head: deg(-4),
      armFront: limb(-20, 80),
      armBack: limb(-26, 84),
      legFront: limb(22, -46),
      legBack: limb(-30, -44),
    },
    tremble: deg(1.2),
    release: {
      lean: deg(-18),
      head: deg(8),
      armFront: limb(52, 10),
      armBack: limb(40, 14),
      legFront: limb(42, -58),
      legBack: limb(-38, -30),
    },
    settle: 0.3,
  },
  // Crystal Groundstrike: a hand raised, then a deep lunge with the palm planted flat on the floor.
  crystalGroundstrike: {
    windup: {
      lean: deg(10),
      head: deg(-8),
      armFront: limb(158, 34),
      armBack: limb(-30, 50),
      legFront: limb(30, -44),
      legBack: limb(-36, -40),
    },
    tremble: deg(1.6),
    release: {
      lean: deg(-58),
      head: deg(14),
      armFront: limb(18, 0),
      armBack: limb(-60, 30),
      legFront: limb(58, -78),
      legBack: limb(-46, -46),
    },
    settle: 0.3,
  },
  // Crystal Sovereign: both arms flung out and up as armour grows over the whole body, then a firm plant.
  crystalSovereign: {
    windup: {
      lean: deg(0),
      head: deg(-8),
      armFront: limb(130, 20),
      armBack: limb(-120, 20),
      legFront: limb(22, -34),
      legBack: limb(-26, -30),
    },
    tremble: deg(2),
    release: {
      lean: deg(-4),
      head: deg(0),
      armFront: limb(70, 60),
      armBack: limb(30, 80),
      legFront: limb(28, -36),
      legBack: limb(-30, -30),
    },
    settle: 0.25,
  },

  // Skeletal Brute (owner, 26/11/2026): the staff raised over his head in both hands, then slammed down into the ground to split it open.
  skeletalBrute: {
    windup: { lean: deg(6), head: deg(-2), armBack: limb(130, 40), armFront: limb(40, 90) },
    release: { lean: deg(-14), head: deg(10), armBack: limb(92, 6), armFront: limb(-20, 100), legFront: limb(30, -30) },
    settle: 0.45,
  },
  // Flame Detonation (Inferno, owner 12/11/2026): both palms cupped together before his chest as
  // the fire swells between them, a slight crouch; then both arms flung wide and out as it bursts.
  flameDetonation: {
    windup: { lean: deg(10), head: deg(8), armFront: limb(70, 95), armBack: limb(64, 100), ...CROUCH },
    release: { lean: deg(-10), head: deg(6), armFront: limb(130, 8), armBack: limb(40, 10), legFront: limb(34, -40) },
    tremble: deg(2),
    settle: 0.45,
  },
  // ---- Bohemeth. Each ability poses all four arms, so every one reads differently.
  // Spin Cycle: the upper hands reach out wide to seize (the windup); the release is the level follow-through after the throw or the let-go,
  // all four arms flung forward; the miss closes all four hands on air. The swing itself is `spinPose`.
  spinCycle: {
    windup: {
      lean: deg(-18),
      head: deg(10),
      armFront: limb(104, 22),
      armBack: limb(96, 26),
      armFront2: limb(34, 44),
      armBack2: limb(22, 50),
      legFront: limb(36, -56),
      legBack: limb(-26, -40),
    },
    tremble: deg(1.5),
    release: {
      lean: deg(-26),
      head: deg(14),
      armFront: limb(98, 6),
      armBack: limb(94, 8),
      armFront2: limb(88, 8),
      armBack2: limb(84, 10),
      legFront: limb(44, -50),
      legBack: limb(-32, -34),
    },
    miss: {
      lean: deg(-34),
      head: deg(26),
      armFront: limb(86, 70),
      armBack: limb(80, 80),
      armFront2: limb(56, 88),
      armBack2: limb(48, 92),
    },
    settle: 0.4,
  },
  // Uppercut Combo: both upper hands reach out wide and low to seize; held up at the chest while both lower hands are drawn right back
  // (the release = the hold); then ONE lower hand (the front one) swings up from below the knee to high over the head (the slam = the
  // uppercut) while the upper hands let go and the other lower fist stays cocked; then that other fist drives forward and down (the
  // follow-up), the body turning into it.
  uppercutCombo: {
    windup: {
      lean: deg(-22),
      head: deg(14),
      armFront: limb(96, 26),
      armBack: limb(88, 34),
      armFront2: limb(10, 110),
      armBack2: limb(0, 114),
      legFront: limb(40, -56),
    },
    release: {
      lean: deg(-12),
      head: deg(8),
      armFront: limb(82, 52),
      armBack: limb(74, 58),
      armFront2: limb(-24, 108),
      armBack2: limb(-34, 112),
      legFront: limb(36, -64),
      legBack: limb(-28, -50),
    },
    slam: {
      lean: deg(10),
      head: deg(-20),
      armFront: limb(120, 40),
      armBack: limb(70, 70),
      armFront2: limb(170, 18),
      armBack2: limb(-44, 112),
      legFront: limb(20, -20),
      legBack: limb(-16, -12),
    },
    followUp: {
      lean: deg(-30),
      head: deg(18),
      armFront: limb(150, 50),
      armBack: limb(96, 60),
      armFront2: limb(66, 70),
      armBack2: limb(122, 6),
      legFront: limb(48, -60),
      legBack: limb(-34, -30),
    },
    followAtS: 0.3,
    miss: {
      lean: deg(-34),
      head: deg(26),
      armFront: limb(86, 70),
      armBack: limb(80, 80),
      armFront2: limb(56, 88),
      armBack2: limb(48, 92),
    },
    settle: 0.4,
  },
  // Thunder Clap: all four arms flung wide and up, the chest opened; then all four hands brought crashing together in front of him.
  thunderClap: {
    windup: {
      lean: deg(10),
      head: deg(-14),
      armFront: limb(150, 20),
      armBack: limb(-150, 24),
      armFront2: limb(112, 14),
      armBack2: limb(-110, 18),
      legFront: limb(30, -34),
      legBack: limb(-28, -28),
    },
    release: {
      lean: deg(-24),
      head: deg(14),
      armFront: limb(88, 8),
      armBack: limb(92, 10),
      armFront2: limb(78, 10),
      armBack2: limb(82, 12),
      legFront: limb(44, -48),
      legBack: limb(-30, -34),
    },
    settle: 0.5,
  },
  // Ground Smash: crouch and spring with all four arms thrown high; down, all four fists driven into the floor in a deep squat,
  // and held there crouched with the hands on the ground (the long settle).
  bohemethGroundSmash: {
    windup: {
      lean: deg(10),
      head: deg(-10),
      armFront: limb(-30, 70),
      armBack: limb(-40, 70),
      armFront2: limb(-50, 60),
      armBack2: limb(-56, 56),
      ...CROUCH,
    },
    air: {
      lean: deg(8),
      head: deg(-16),
      armFront: limb(172, 36),
      armBack: limb(166, 42),
      armFront2: limb(150, 40),
      armBack2: limb(142, 46),
      legFront: limb(30, -50),
      legBack: limb(-20, -44),
    },
    release: {
      lean: deg(-62),
      head: deg(40),
      armFront: limb(40, 8),
      armBack: limb(30, 14),
      armFront2: limb(34, 12),
      armBack2: limb(24, 18),
      legFront: limb(72, -122),
      legBack: limb(-22, -98),
    },
    settle: 0.5,
  },
  // Ground Smash in the ultimate: a deeper, more violent crouch with the fists already glowing, a higher and longer flight with the
  // arms thrown fully back, and a landing so heavy he drives his fists into the floor on his knees.
  bohemethGroundSmashEmpowered: {
    windup: {
      lean: deg(18),
      head: deg(-14),
      armFront: limb(-44, 70),
      armBack: limb(-54, 70),
      armFront2: limb(-64, 60),
      armBack2: limb(-70, 56),
      legFront: limb(58, -110),
      legBack: limb(-26, -84),
    },
    tremble: deg(4),
    air: {
      lean: deg(-6),
      head: deg(-22),
      armFront: limb(178, 20),
      armBack: limb(172, 24),
      armFront2: limb(162, 28),
      armBack2: limb(154, 30),
      legFront: limb(36, -64),
      legBack: limb(-24, -54),
    },
    release: {
      lean: deg(-74),
      head: deg(48),
      armFront: limb(34, 4),
      armBack: limb(24, 8),
      armFront2: limb(28, 6),
      armBack2: limb(18, 12),
      legFront: limb(84, -134),
      legBack: limb(-28, -112),
    },
    settle: 0.55,
  },
  // Quake Barrage: braced low and forward with all four fists up (the windup and the release), the punches themselves are `barragePose`.
  quakeBarrage: {
    windup: {
      lean: deg(-12),
      head: deg(6),
      armFront: limb(60, 120),
      armBack: limb(40, 122),
      armFront2: limb(36, 110),
      armBack2: limb(18, 112),
      legFront: limb(36, -50),
      legBack: limb(-30, -36),
    },
    release: {
      lean: deg(-16),
      head: deg(8),
      armFront: limb(70, 116),
      armBack: limb(48, 118),
      armFront2: limb(44, 104),
      armBack2: limb(24, 108),
      legFront: limb(40, -54),
      legBack: limb(-32, -38),
    },
    settle: 0.4,
  },
  // Thunder Circuit (owner, 26/11/2026): both hands slowly rise above his head with the elbows slightly bent, drawing the lightning down from
  // the sky, a faint tremble building; the release brings both arms forward and level, aimed at the target.
  thunderCircuit: {
    windup: {
      lean: deg(-4),
      head: deg(-14),
      armFront: limb(158, 28),
      armBack: limb(-150, 30),
      legFront: limb(22, -24),
      legBack: limb(-22, -22),
    },
    tremble: deg(0.9),
    release: {
      lean: deg(-12),
      head: deg(2),
      armFront: limb(96, 10),
      armBack: limb(86, 14),
      legFront: limb(30, -30),
      legBack: limb(-26, -26),
    },
    settle: 0.4,
  },
  // ---- Gunsmith: two pistols. Windups bring the guns up; releases hold them level and recoiling.
  dualBarrage: {
    windup: {
      lean: deg(-4),
      head: deg(0),
      armFront: limb(50, 70),
      armBack: limb(46, 74),
      legFront: limb(30, -34),
      legBack: limb(-28, -30),
    },
    release: {
      lean: deg(-8),
      head: deg(-2),
      armFront: limb(98, 4),
      armBack: limb(94, 8),
      legFront: limb(34, -34),
      legBack: limb(-30, -30),
    },
    settle: 0.4,
  },
  // Shotgun Blast: the pistols drop, the shotgun comes out into the front hand; the other arm hangs at his side, a braced stance for the kick.
  explosiveRounds: {
    windup: {
      lean: deg(6),
      head: deg(0),
      armFront: limb(60, 40),
      armBack: limb(4, 6),
      legFront: limb(36, -42),
      legBack: limb(-36, -38),
    },
    release: {
      lean: deg(-12),
      head: deg(-4),
      armFront: limb(100, 4),
      armBack: limb(4, 6),
      legFront: limb(44, -44),
      legBack: limb(-40, -40),
    },
    settle: 0.5,
  },
  // Ricochet Shot: side-on, the shooting arm straight out along the gun and the other arm hanging straight down at his side, hand by the thigh.
  ricochetShot: {
    windup: {
      lean: deg(6),
      head: deg(-4),
      armFront: limb(60, 30),
      armBack: limb(4, 6),
      legFront: limb(20, -22),
      legBack: limb(-18, -18),
    },
    release: {
      lean: deg(-4),
      head: deg(0),
      armFront: limb(98, 4),
      armBack: limb(4, 6),
      legFront: limb(22, -24),
      legBack: limb(-20, -20),
    },
    settle: 0.4,
  },
  // Tactical Counter: side-on to the opponent in a wide, planted stance, one pistol arm out front and the other tucked, ready to answer.
  tacticalRoll: {
    windup: {
      lean: deg(6),
      head: deg(-4),
      armFront: limb(70, 40),
      armBack: limb(10, 70),
      legFront: limb(42, -44),
      legBack: limb(-42, -40),
    },
    release: {
      lean: deg(-6),
      head: deg(0),
      armFront: limb(98, 6),
      armBack: limb(94, 8),
      legFront: limb(46, -46),
      legBack: limb(-44, -42),
    },
    settle: 0.6,
  },
  // Quick Draw: side-on to the target, the back arm hanging empty straight down at his side, one arm straight out with the pistol.
  quickdrawExecution: {
    windup: {
      lean: deg(10),
      head: deg(-4),
      armFront: limb(-24, 60),
      armBack: limb(6, 8),
      legFront: limb(20, -22),
      legBack: limb(-18, -18),
    },
    tremble: deg(1.2),
    release: {
      lean: deg(-8),
      head: deg(0),
      armFront: limb(100, 2),
      armBack: limb(4, 6),
      legFront: limb(22, -24),
      legBack: limb(-20, -20),
    },
    settle: 0.5,
  },
  machineGunRampage: {
    // Shouldered two-handed: the rear hand at the pistol grip by the chest, the front hand reaching out to the foregrip.
    windup: {
      lean: deg(6),
      head: deg(-4),
      armFront: limb(78, 20),
      armBack: limb(52, 92),
      legFront: limb(34, -40),
      legBack: limb(-32, -36),
    },
    release: {
      lean: deg(6),
      head: deg(-4),
      armFront: limb(86, 16),
      armBack: limb(54, 90),
      legFront: limb(36, -44),
      legBack: limb(-34, -38),
    },
    tremble: deg(1.2),
    settle: 0.5,
  },
  // ---- Magix's Reaper Hook (owner, 26/11/2026): the sleeve arm lifts a little and whips out sideways to throw the line; hauled in by the line, he is laid back
  // with the front leg driven at the opponent's chest; he lands in an upright flourish. The rest of him keeps the magician's poise.
  magixReaperHook: {
    windup: {
      lean: deg(-2),
      head: deg(2),
      armFront: limb(118, 50),
      armBack: limb(22, 80),
      legFront: limb(26, -30),
      legBack: limb(-24, -26),
    },
    release: {
      lean: deg(-14),
      head: deg(0),
      armFront: limb(104, 6),
      armBack: limb(-30, 70),
      legFront: limb(34, -34),
      legBack: limb(-28, -30),
    },
    // Hauled through the air by the line in his leading hand, laid back from it with the front heel driven out ahead.
    air: {
      lean: deg(24),
      head: deg(-16),
      armFront: limb(92, 8),
      armBack: limb(-52, 30),
      legFront: limb(96, -4),
      legBack: limb(38, -96),
    },
    settle: 0.5,
  },
  // ---- Kamaw (owner, 26/11/2026): everything starts and ends low, from his wide predator crouch.
  reaperHook: {
    windup: {
      lean: deg(-30),
      head: deg(0),
      armFront: limb(-64, 50),
      armBack: limb(32, 50),
      legFront: limb(40, -84),
      legBack: limb(-34, -80),
    },
    release: {
      lean: deg(-48),
      head: deg(0),
      armFront: limb(112, 10),
      armBack: limb(-10, 70),
      legFront: limb(46, -78),
      legBack: limb(-34, -84),
    },
    // The slingshot: stretched out flat behind the kick, arms trailing, the front leg driven straight out at the enemy's chest.
    air: {
      lean: deg(16),
      head: deg(-4),
      armFront: limb(-70, 30),
      armBack: limb(-46, 40),
      legFront: limb(100, -4),
      legBack: limb(26, -92),
    },
    settle: 0.5,
  },
  doublePounce: {
    windup: {
      lean: deg(-52),
      head: deg(0),
      armFront: limb(-50, 60),
      armBack: limb(40, 50),
      legFront: limb(50, -110),
      legBack: limb(-26, -100),
    },
    release: {
      lean: deg(-58),
      head: deg(0),
      armFront: limb(96, 8),
      armBack: limb(20, 70),
      legFront: limb(54, -104),
      legBack: limb(-30, -96),
    },
    settle: 0.5,
  },
  predatorRush: {
    windup: {
      lean: deg(-48),
      head: deg(0),
      armFront: limb(24, 80),
      armBack: limb(30, 60),
      legFront: limb(46, -90),
      legBack: limb(-34, -86),
    },
    release: {
      lean: deg(-50),
      head: deg(0),
      armFront: limb(60, 8),
      armBack: limb(10, 60),
      legFront: limb(50, -84),
      legBack: limb(-36, -86),
    },
    settle: 0.45,
  },
  groundSnare: {
    windup: {
      lean: deg(-54),
      head: deg(0),
      armFront: limb(24, 70),
      armBack: limb(40, 50),
      legFront: limb(52, -108),
      legBack: limb(-28, -100),
    },
    release: {
      lean: deg(-62),
      head: deg(0),
      armFront: limb(84, 8),
      armBack: limb(10, 60),
      legFront: limb(58, -104),
      legBack: limb(-30, -98),
    },
    settle: 0.5,
  },
  crescentExecution: {
    windup: {
      lean: deg(-38),
      head: deg(0),
      armFront: limb(-86, 40),
      armBack: limb(-62, 40),
      legFront: limb(42, -90),
      legBack: limb(-34, -84),
    },
    release: {
      lean: deg(-60),
      head: deg(0),
      armFront: limb(60, 6),
      armBack: limb(40, 40),
      legFront: limb(62, -52),
      legBack: limb(-44, -62),
    },
    settle: 0.5,
  },
  // Human Sickle Beyblade: the sickle swung up and round, the body folding into a tight crouch as the chain wraps it.
  humanSickleBeyblade: {
    windup: {
      lean: deg(-46),
      head: deg(0),
      armFront: limb(120, 60),
      armBack: limb(36, 100),
      legFront: limb(48, -116),
      legBack: limb(-30, -110),
    },
    release: {
      lean: deg(-30),
      head: deg(0),
      armFront: limb(98, 4),
      armBack: limb(24, 118),
      legFront: limb(46, -116),
      legBack: limb(-30, -112),
    },
    settle: 0.5,
  },
  // Berserker Awakening: all four arms raised and the fists clenched, trembling, then driven down and out in a roar as the flames take.
  berserkerAwakening: {
    windup: {
      lean: deg(10),
      head: deg(-16),
      armFront: limb(165, 70),
      armBack: limb(-160, 70),
      armFront2: limb(120, 80),
      armBack2: limb(-120, 80),
      legFront: limb(28, -34),
      legBack: limb(-28, -30),
    },
    tremble: deg(2),
    release: {
      lean: deg(-6),
      head: deg(-6),
      armFront: limb(120, 90),
      armBack: limb(-110, 90),
      armFront2: limb(70, 100),
      armBack2: limb(-70, 100),
      legFront: limb(36, -42),
      legBack: limb(-34, -38),
    },
    settle: 0.4,
  },
  // Grapple Slam (Braxon, owner 12/11/2026): a lunging grab with the lead hand, then both arms
  // high overhead hoisting the enemy; the settle brings them crashing down for the slam.
  grappleSlam: {
    windup: { lean: deg(-26), head: deg(20), armFront: limb(96, 20), armBack: limb(70, 40), legFront: limb(46, -60) },
    release: {
      lean: deg(12),
      head: deg(-20),
      armFront: limb(170, 30),
      armBack: limb(162, 36),
      legFront: limb(26, -34),
      legBack: limb(-16, -20),
    },
    // The hit: whole body driven down and forward, both fists following the body into the floor.
    slam: {
      lean: deg(-52),
      head: deg(34),
      armFront: limb(58, 12),
      armBack: limb(48, 18),
      legFront: limb(62, -105),
      legBack: limb(-28, -80),
    },
    // The miss: hands clap shut on empty air at full stretch, the weight tips forward over the lead
    // foot and he catches himself with a stumbling step before squaring up again.
    miss: {
      lean: deg(-40),
      head: deg(28),
      armFront: limb(84, 72),
      armBack: limb(62, 96),
      legFront: limb(58, -46),
      legBack: limb(-34, -12),
    },
    settle: 0.4,
  },

  // Eruption (owner, 11/11/2026): squat deep and gather fire, spring up wrapped in flame (AIR),
  // then crash down fist-first into the floor (the release is the landing slam, held briefly).
  eruption: {
    windup: {
      lean: deg(-22),
      head: deg(18),
      armFront: limb(30, 120),
      armBack: limb(-30, 110),
      legFront: limb(70, -130),
      legBack: limb(-10, -120),
    },
    release: { lean: deg(-46), head: deg(34), armBack: limb(30, 6), armFront: limb(60, 110), ...CROUCH },
    settle: 0.2, // most of the recovery is the leap; the landing slam is held briefly at the end
    // In the air: rear fist cocked overhead, lead arm reaching, knees tucked.
    air: {
      lean: deg(-10),
      head: deg(14),
      armBack: limb(178, 55),
      armFront: limb(105, 20),
      legFront: limb(70, -120),
      legBack: limb(30, -110),
    },
  },
  // ---- Vesper (02/12/2026): upright and elegant; every cast is a graceful, theatrical gesture, never a crouch.
  // Nightwing Volley: the lead arm sweeps back and up as if drawing a cloak aside, then flings forward with the fingers spread; the cape hand trails.
  nightwingVolley: {
    windup: { lean: deg(6), head: deg(8), armFront: limb(150, 50), armBack: limb(20, 40), legFront: limb(20, -20) },
    release: { lean: deg(-18), head: deg(10), armFront: limb(96, 4), armBack: limb(-30, 30), legFront: limb(34, -30) },
    settle: 0.5,
  },
  // Vampiric Devour: both arms drawn back like a cloak opening, then thrown out to seize; devourPose takes over for the pull and the bite.
  vampiricDevour: {
    windup: { lean: deg(6), head: deg(6), armFront: limb(120, 40), armBack: limb(110, 50), legFront: limb(24, -30) },
    release: { lean: deg(-22), head: deg(-12), armFront: limb(100, 6), armBack: limb(94, 10), legFront: limb(44, -46) },
    settle: 0.2,
  },
  // Umbral Flight: arms thrown wide like wings, then drawn in and crossed over the chest as he turns into a bat.
  umbralFlight: {
    windup: { lean: deg(2), head: deg(12), armFront: limb(130, 10), armBack: limb(-120, 10), legFront: limb(14, -10) },
    release: { lean: deg(-6), head: deg(2), armFront: limb(20, 150), armBack: limb(30, 150) },
    settle: 0.3,
  },
  // Nocturne Cage: one hand lifted high, the other low; he turns his wrists in a slow circle as the vortex gathers, then brings both palms down.
  nocturneCage: {
    windup: {
      lean: deg(8),
      head: deg(10),
      armFront: limb(170, 30),
      armBack: limb(-30, 90),
      legFront: limb(18, -30),
      legBack: limb(-12, -30),
    },
    release: { lean: deg(-22), head: deg(-4), armFront: limb(70, 10), armBack: limb(64, 14), legFront: limb(30, -50) },
    settle: 0.5,
  },
  // Bloodfang Rend: a coil like a striking bat: lean back with both claws raised, then a flat lunge with the claws raking forward (assaultPose drives the strikes).
  bloodfangRend: {
    windup: {
      lean: deg(10),
      head: deg(8),
      armFront: limb(140, 80),
      armBack: limb(130, 90),
      legFront: limb(30, -40),
      legBack: limb(-14, -40),
    },
    release: {
      lean: deg(-38),
      head: deg(-6),
      armFront: limb(100, 6),
      armBack: limb(84, 14),
      legFront: limb(60, -50),
      legBack: limb(-40, -14),
    },
    run: { lean: deg(-44), armFront: limb(60, 70), armBack: limb(40, 80) },
    settle: 0.4,
  },
  // Blood Moon Requiem: arms lifted slowly to the sky, the head tipped back to the moon, trembling as the swarm gathers; then both arms sweep down and out.
  batTempest: {
    windup: {
      lean: deg(14),
      head: deg(24),
      armFront: limb(176, 8),
      armBack: limb(170, 10),
      legFront: limb(14, -10),
      legBack: limb(-14, -10),
    },
    release: { lean: deg(-24), head: deg(-10), armFront: limb(60, 8), armBack: limb(-60, 10), legFront: limb(32, -40) },
    tremble: 0.05,
    settle: 0.5,
  },
  // ---- Rawa (02/12/2026 redesign): Silat. Low, wide, balanced stances with flowing circular arm movements; the sabit hand leads, the rear hand guards.
  // Belati Rantai: the sabit arm drawn far back and over the head to wind the chain, flung out in a wide circle; the body then flies stretched out
  // behind the blade (air) and lands in a heavy low finishing cut (settle).
  belatiRantai: {
    // The swing is the arm's work, not the body's (owner, 02/12/2026): the feet stay planted and the torso barely moves; the sabit hand lifts overhead and whips round.
    windup: { lean: deg(-4), head: deg(0), armFront: limb(-165, 30), armBack: limb(20, 70) },
    release: { lean: deg(-8), head: deg(2), armFront: limb(112, 4), armBack: limb(10, 60) },
    air: {
      lean: deg(-52),
      head: deg(-4),
      armFront: limb(150, 12),
      armBack: limb(-50, 40),
      legFront: limb(70, -30),
      legBack: limb(-36, -76),
    },
    settle: 0.7,
  },
  // Jerat Rawa: sunk very low, the sabit hand whips the chain flat along the floor; the haul brings the rear hand to the hip; the knee strike is the settle.
  jeratRawa: {
    windup: {
      lean: deg(-38),
      head: deg(2),
      armFront: limb(20, 80),
      armBack: limb(40, 60),
      legFront: limb(54, -104),
      legBack: limb(-30, -96),
    },
    release: {
      lean: deg(-52),
      head: deg(4),
      armFront: limb(86, 6),
      armBack: limb(10, 130),
      legFront: limb(60, -100),
      legBack: limb(-30, -90),
    },
    settle: 0.5,
  },
  // Belit Akar: sunk low with both palms pressed to the ground, then the hands sweep up and out as the vines are called from the earth.
  belitAkar: {
    windup: {
      lean: deg(-34),
      head: deg(8),
      armFront: limb(70, 20),
      armBack: limb(64, 24),
      legFront: limb(52, -96),
      legBack: limb(-28, -86),
    },
    release: {
      lean: deg(-50),
      head: deg(12),
      armFront: limb(92, 4),
      armBack: limb(84, 6),
      legFront: limb(58, -104),
      legBack: limb(-30, -92),
    },
    tremble: 0.03,
    settle: 0.45,
  },
  // Raja Paya: the sabit raised straight overhead in both hands and driven point-first into the ground (release); he holds the plant while the roots spread
  // (a held crouch with a tremble), then the chain is hauled and the sweep is the settle.
  rajaPaya: {
    windup: {
      lean: deg(6),
      head: deg(-8),
      armFront: limb(176, 20),
      armBack: limb(170, 24),
      legFront: limb(30, -50),
      legBack: limb(-22, -44),
    },
    release: {
      lean: deg(-46),
      head: deg(10),
      armFront: limb(40, 10),
      armBack: limb(30, 14),
      legFront: limb(60, -112),
      legBack: limb(-30, -96),
    },
    tremble: 0.04,
    settle: 0.6,
  },
  // Pusaran Sabit and Empat Tetak are flurries: their poses follow each blow (see `kamawFlurryPose`); these are their wind-ups and releases.
  pusaranSabit: {
    windup: {
      lean: deg(-30),
      head: deg(0),
      armFront: limb(-70, 60),
      armBack: limb(-50, 50),
      legFront: limb(40, -90),
      legBack: limb(-30, -84),
    },
    release: {
      lean: deg(-40),
      head: deg(0),
      armFront: limb(96, 6),
      armBack: limb(-80, 10),
      legFront: limb(44, -88),
      legBack: limb(-34, -80),
    },
    settle: 0.5,
  },
  empatTetak: {
    windup: {
      lean: deg(-30),
      head: deg(-4),
      armFront: limb(150, 40),
      armBack: limb(20, 90),
      legFront: limb(34, -44),
      legBack: limb(-30, -40),
    },
    release: {
      lean: deg(-42),
      head: deg(0),
      armFront: limb(40, 8),
      armBack: limb(20, 80),
      legFront: limb(46, -52),
      legBack: limb(-36, -44),
    },
    settle: 0.35,
  },
};
// A cast drives off the floor like a blow does: no foot is left hanging unless the leg is what strikes.
for (const [id, shape] of Object.entries(SHAPES)) {
  const blow = blowOf(shape.windup, shape.release);
  const [gather, letGo] = [castHands(id, 'windup'), castHands(id, 'recovery')];
  const own: CastShape = {
    ...shape,
    windup: { ...gather, ...shape.windup },
    release: { ...letGo, ...shape.release },
    ...(shape.after && { after: { ...letGo, ...shape.after } }),
    ...(shape.run && { run: { ...gather, ...shape.run } }),
  };
  const stands = shape.kneels || blow === 'legFront' || blow === 'legBack';
  SHAPES[id] = stands ? own : { ...own, windup: planted(own.windup, 1), release: planted(own.release, 1) };
}

/**
 * Pose for an ability cast. `airborne` is true while a leap carries the fighter
 * (a leap shows its air pose, then the landing slam).
 */
/**
 * Inkmaster's drawing motions: the brush is raised, then it traces what he is drawing in the air, the arm sweeping through the strokes
 * while the body leans into them, before easing back to the stance. `cycles` is how many strokes the recovery holds.
 */
const INK_DRAWING: Readonly<Record<string, { cycles: number; amp: number; lean: number }>> = {
  inkSerpent: { cycles: 2, amp: 38, lean: 6 }, // an S: two waves
  inkBull: { cycles: 1.5, amp: 60, lean: 10 }, // one great sweep out and back
  inkClone: { cycles: 4, amp: 26, lean: 4 }, // quick short strokes: head, body, arms, legs
  inkSpear: { cycles: 2, amp: 40, lean: 6 }, // the brush twirled, lengthening
  masterpiece: { cycles: 8, amp: 52, lean: 12 }, // a long, sweeping drawing
};

/**
 * Ink Slash: the brush is drawn back, then cuts three times (left to right, back again, then a wide finishing cut). The strikes
 * land at the start of recovery and 0.22 s and 0.44 s later (progress 0, 0.29, 0.59 of its 0.75 s), so the arm and the body
 * turn to each one in step with its streak of ink.
 */
function inkSlashPose(base: Pose, phase: 'windup' | 'recovery', progress: number): Pose {
  const cocked: Pose = { ...base, lean: deg(-6), head: deg(-4), armFront: limb(150, 30), armBack: limb(60, 70) };
  if (phase === 'windup') return blendPose(base, cocked, ease(Math.min(1, progress * 1.4)));
  const sweep = Math.cos((progress / 0.293) * Math.PI);
  const finale = progress > 0.45 ? 1.25 : 1;
  const cut: Pose = {
    ...cocked,
    lean: deg(-4 + 10 * sweep),
    head: deg(-2 * sweep),
    armFront: limb(95 + 55 * sweep * finale, 18 + 14 * (1 - Math.abs(sweep))),
    armBack: limb(55 - 20 * sweep, 66),
  };
  if (progress < 0.85) return cut;
  return blendPose(cut, base, ease((progress - 0.85) / 0.15));
}

function inkDrawingPose(base: Pose, id: string, phase: 'windup' | 'recovery', progress: number): Pose | null {
  if (id === 'inkSlash') return inkSlashPose(base, phase, progress);
  const d = INK_DRAWING[id];
  if (!d) return null;
  const raised: Pose = { ...base, lean: deg(-4), head: deg(-4), armFront: limb(112, 44), armBack: limb(60, 70) };
  if (phase === 'windup') return blendPose(base, raised, ease(Math.min(1, progress * 1.4)));
  // Drawing: the arm swings through its strokes (a sine for the sweep, a cosine for the elbow), the body leans with it.
  const t = Math.min(1, progress / 0.88);
  const w = Math.sin(t * Math.PI * 2 * d.cycles);
  const c = Math.cos(t * Math.PI * 2 * d.cycles);
  const drawing: Pose = {
    ...raised,
    lean: deg(-4 - d.lean * 0.5 + d.lean * 0.5 * w),
    head: deg(-2 + 4 * c),
    armFront: limb(100 + d.amp * w * 0.6, 40 + 22 * c),
    armBack: limb(54 + d.amp * 0.5 * c * 0.6, 66 - 14 * w),
  };
  if (progress < 0.88) return drawing;
  return blendPose(drawing, base, ease((progress - 0.88) / 0.12));
}

export function abilityPose(
  base: Pose,
  abilityId: string,
  phase: 'windup' | 'recovery',
  progress: number,
  airborne: boolean,
  driving = false,
  grab?: GrabPhase,
): Pose {
  const rift = riftCastPose(base, abilityId, phase, progress);
  if (rift) return { ...rift, ...castHands(abilityId, phase) };
  const spell = spellCastPose(base, abilityId, phase, progress);
  if (spell) return { ...spell, ...castHands(abilityId, phase) };
  const ink = inkDrawingPose(base, abilityId, phase, progress);
  if (ink) return ink;
  const shape = SHAPES[abilityId];
  if (!shape) return base;
  const blow = blowOf(shape.windup, shape.release);
  const [back, out] = bodyTurn(blow, 0.6);
  const windup: Pose = { ...base, ...back, ...shape.windup };
  const smash = shape.smash ? { ...base, ...shape.smash } : null;
  if (phase === 'windup') {
    if (smash && progress > SMASH_FROM)
      return blendPose(windup, smash, ((progress - SMASH_FROM) / (1 - SMASH_FROM)) ** 2);
    if (shape.aim) {
      const aim = { ...base, ...shape.aim };
      return progress < AIM_UNTIL
        ? blendPose(base, aim, ease(progress / (AIM_UNTIL * 0.7)))
        : blendPose(aim, windup, ease((progress - AIM_UNTIL) / (SMASH_FROM - AIM_UNTIL)));
    }
    // Into the pose, then deeper into it for as long as the power gathers: it is never just held.
    const pose =
      progress < GATHERED
        ? blendPose(base, windup, ease(progress / GATHERED))
        : carryOn(base, windup, 0.12 * ease((progress - GATHERED) / (1 - GATHERED)));
    // Building power: a fast, growing shudder through the body and the arms.
    const strain = (shape.tremble ?? STRAIN) * progress * progress;
    const shake = Math.sin(progress * 70) * strain;
    const arm = Math.sin(progress * 83) * strain * 0.8;
    return {
      ...pose,
      lean: pose.lean + shake,
      armFront: { ...pose.armFront, root: pose.armFront.root + arm },
      armBack: { ...pose.armBack, root: pose.armBack.root - arm },
    };
  }
  if (shape.air && airborne) return { ...base, ...shape.air };
  if (grab && (shape.slam || shape.miss)) return grabPose(base, shape, windup, progress, grab);
  if (shape.run && driving) return { ...base, ...shape.run };
  const release: Pose = { ...base, ...out, ...(shape.run && shape.after ? shape.after : shape.release) };
  // Let go from the floor up, carried a little too far and drawn back into the held release, then folded home.
  const settleFrom = Math.max(RELEASED, 1 - shape.settle);
  const cocked = smash ?? windup;
  if (progress < RELEASED) return deliver(cocked, release, progress / RELEASED, blow);
  if (progress < settleFrom) {
    const u = (progress - RELEASED) / Math.max(1e-6, settleFrom - RELEASED);
    return carryOn(cocked, release, 0.09 * Math.sin(Math.PI * Math.min(1, u * 1.25)) ** 2);
  }
  return recover(release, base, (progress - settleFrom) / (1 - settleFrom), blow);
}

/**
 * A grab's recovery: on a miss the miss pose (snapped in, held, eased out); while hoisting the
 * release (arms overhead); once the target lands, a fast drop into the slam pose, held, then eased
 * back to the stance over the shape's settle.
 */
function grabPose(base: Pose, shape: CastShape, windup: Pose, progress: number, grab: GrabPhase): Pose {
  const settleFrom = 1 - shape.settle;
  const out = (pose: Pose): Pose =>
    progress < settleFrom ? pose : blendPose(pose, base, ease((progress - settleFrom) / shape.settle));
  if (grab.state === 'miss' && shape.miss) {
    const miss = { ...base, ...shape.miss };
    if (progress < 0.15) return blendPose(windup, miss, ease(progress / 0.15));
    return out(miss);
  }
  const hoist = { ...base, ...shape.release };
  if (grab.state === 'slam' && shape.slam) {
    const slam = { ...base, ...shape.slam };
    const first = blendPose(hoist, slam, ease(grab.sinceS / SLAM_DROP_S));
    if (shape.followUp && shape.followAtS !== undefined && grab.sinceS >= shape.followAtS - FOLLOW_SNAP_S) {
      // The other hand's punch follows straight on from the uppercut.
      const follow = { ...base, ...shape.followUp };
      return out(blendPose(slam, follow, ease((grab.sinceS - (shape.followAtS - FOLLOW_SNAP_S)) / FOLLOW_SNAP_S)));
    }
    return out(first);
  }
  return progress < 0.12 ? blendPose(windup, hoist, ease(progress / 0.12)) : hoist;
}

/** Spin Cycle's state for its animation (AbilityWorld.spinOf). */
export interface SpinPoseState {
  readonly variant: 'object' | 'opponent';
  readonly phase: 'clap' | 'grab' | 'spin';
  readonly elapsedS: number;
  readonly clapS: number;
  readonly grabS: number;
  readonly progress: number;
  readonly turns: number;
}

const SPIN_OPEN: Partial<Pose> = {
  lean: deg(8),
  head: deg(-8),
  armFront: limb(140, 14),
  armBack: limb(-130, 16),
  armFront2: limb(30, 40),
  armBack2: limb(20, 44),
  legFront: limb(34, -50),
  legBack: limb(-28, -40),
};
const SPIN_CLAP: Partial<Pose> = {
  lean: deg(-22),
  head: deg(12),
  armFront: limb(100, 70),
  armBack: limb(96, 74),
  armFront2: limb(34, 44),
  armBack2: limb(22, 50),
  legFront: limb(40, -56),
  legBack: limb(-28, -42),
};
/** The lower hands take hold of a leg: bent low over the body. */
const SPIN_LEG: Partial<Pose> = {
  lean: deg(-30),
  head: deg(16),
  armFront: limb(70, 90),
  armBack: limb(64, 96),
  armFront2: limb(54, 8),
  armBack2: limb(44, 12),
  legFront: limb(46, -80),
  legBack: limb(-28, -60),
};
/** Mid-swing: all four arms out level at arm's length, the body leaning back against the weight. */
const SPIN_SWING: Partial<Pose> = {
  lean: deg(14),
  head: deg(-8),
  armFront: limb(98, 8),
  armBack: limb(94, 10),
  armFront2: limb(90, 6),
  armBack2: limb(86, 8),
  legFront: limb(36, -48),
  legBack: limb(-34, -42),
};

/**
 * Spin Cycle's keyed animation (owner, 26/11/2026). Opponent form: the upper arms open wide and clap shut on the head, the lower arms
 * drop to a leg, then all four arms go out level and the body leans back as he turns, the lean pulsing with each turn. Object form:
 * straight from the carry into the swing. Each step blends from the one before, so nothing snaps.
 */
export function spinPose(base: Pose, st: SpinPoseState): Pose {
  const at = (p: Partial<Pose>): Pose => ({ ...base, ...p });
  const swing = (): Pose => {
    const w = Math.sin(st.progress * st.turns * Math.PI * 2 * 2);
    const s = at(SPIN_SWING);
    return { ...s, lean: s.lean + deg(4) * w, head: s.head - deg(3) * w };
  };
  if (st.variant === 'object') return blendPose(base, swing(), ease(Math.min(1, st.elapsedS / 0.2)));
  const e = st.elapsedS;
  const c = st.clapS;
  if (st.phase === 'clap') {
    if (e < 0.2 * c) return blendPose(at(SPIN_CLAP), at(SPIN_OPEN), ease(e / (0.2 * c)));
    if (e < 0.5 * c) return blendPose(at(SPIN_OPEN), at(SPIN_CLAP), ease((e - 0.2 * c) / (0.3 * c)));
    return at(SPIN_CLAP);
  }
  if (st.phase === 'grab') return blendPose(at(SPIN_CLAP), at(SPIN_LEG), ease((e - c) / st.grabS));
  const into = Math.min(1, (e - c - st.grabS) / 0.15);
  return blendPose(at(SPIN_LEG), swing(), ease(into));
}

/** Quake Barrage's state for its animation (AbilityWorld.barrageOf). */
export interface BarragePoseState {
  readonly k: number;
  readonly arm: 0 | 1 | 2 | 3;
  readonly thrown: number;
  readonly finisher: number | null;
}

/**
 * Quake Barrage (owner, 26/11/2026): each punch drives one arm out while the others stay up and ready, the body turning into it and the weight
 * rocking forward as he advances. Upper arms (0 near, 2 far) swing heavy hooks across the body, lower arms (1 far, 3 near) drive straight out; each
 * punch eases out and back so the next flows from it, and a little variety in reach keeps it from repeating exactly. The finisher pulls all four
 * arms back, then drives all four forward together.
 */
/** Vigorous Infection as drawn for one of its two fighters (see `AbilityWorld.infectionOf`). */
export interface InfectionPoseState {
  readonly role: 'biter' | 'victim';
  /** 0 just after a bite landed, 1 as the next one lands. */
  readonly k: number;
  /** Seconds since the last bite landed. */
  readonly sinceS: number;
}

/**
 * Vigorous Infection (owner, 11/12/2026: "there should be animations of biting"). The biter clamps both hands on the victim and bites over and over: the
 * head rears back and up between bites, then snaps forward and down so the jaws close exactly as the bite lands (k wraps to 0), a hard shudder of the
 * shoulders on each. The victim is held at arm's length, jolted back by each bite and struggling in between.
 */
export function infectionPose(base: Pose, st: InfectionPoseState): Pose {
  if (st.role === 'biter') {
    // Rear back slowly (k 0.15 to 0.8), then snap forward so the jaws close as k reaches 1.
    const rear = ease(Math.min(1, Math.max(0, (st.k - 0.12) / 0.68)));
    const snap = ease(Math.min(1, Math.max(0, (st.k - 0.84) / 0.16)));
    const open = rear * (1 - snap);
    const shudder = Math.exp(-st.sinceS * 14) * Math.sin(st.sinceS * 70);
    return {
      ...base,
      lean: deg(-24 + 28 * open + 3 * shudder),
      head: deg(-44 + 84 * open),
      armFront: limb(92 + 4 * shudder, 34),
      armBack: limb(84 - 4 * shudder, 40),
      legFront: limb(38, -48),
      legBack: limb(-26, -36),
    };
  }
  const jolt = Math.exp(-st.sinceS * 9);
  const struggle = Math.sin(st.sinceS * 16);
  return {
    ...base,
    lean: base.lean + deg(10 * jolt),
    head: base.head + deg(22 * jolt),
    armFront: limb(-10 + 24 * struggle, 40 + 18 * jolt),
    armBack: limb(-30 - 24 * struggle, 50),
    legFront: limb(-12, -10),
    legBack: limb(-20, -8),
  };
}

/** Vampiric Devour as drawn for one of its two fighters (see `AbilityWorld.devourOf`). */
export interface DevourPoseState {
  readonly role: 'biter' | 'victim';
  readonly phase: 'pull' | 'drain';
  /** 0 to 1 through the phase. */
  readonly k: number;
}

/**
 * Vampiric Devour. The biter reaches out with both hands and hauls the prey in, then folds over the neck: head dipped deep, arms clamped round the
 * shoulders, a slow gulp as the blood is drawn. The one bitten is dragged on stiff legs, flails at first, then goes slack: head thrown back to bare
 * the neck, body bowed away, arms hanging and swaying.
 */
export function devourPose(base: Pose, st: DevourPoseState): Pose {
  if (st.role === 'biter') {
    if (st.phase === 'pull') {
      const k = ease(st.k);
      // Both hands reach out, then hook and drag toward the chest as the prey arrives.
      return {
        ...base,
        lean: deg(-6 - 18 * k),
        head: deg(-4 - 6 * k),
        armFront: limb(102 - 22 * k, 6 + 70 * k),
        armBack: limb(92 - 30 * k, 12 + 78 * k),
        legFront: limb(38, -40),
        legBack: limb(-26, -30),
      };
    }
    const gulp = Math.sin(st.k * Math.PI * 6) * 0.5 + 0.5;
    return {
      ...base,
      lean: deg(-30 - 2 * gulp),
      head: deg(-48 - 5 * gulp),
      armFront: limb(70, 100),
      armBack: limb(58, 104),
      legFront: limb(40, -48),
      legBack: limb(-28, -34),
    };
  }
  if (st.phase === 'pull') {
    const k = ease(st.k);
    // Dragged in: legs stiff and trailing, arms thrashing against the grip.
    const thrash = Math.sin(st.k * Math.PI * 9);
    return {
      ...base,
      lean: deg(14 + 10 * k),
      head: deg(24 + 14 * k),
      armFront: limb(-20 + 30 * thrash, 50),
      armBack: limb(-40 - 30 * thrash, 60),
      legFront: limb(-14, -8),
      legBack: limb(-22, -6),
    };
  }
  const sway = Math.sin(st.k * Math.PI * 3) * 8;
  const slack = ease(Math.min(1, st.k * 2));
  return {
    ...base,
    lean: deg(26 + 4 * slack),
    head: deg(46 + 6 * slack),
    armFront: limb(-10 - 30 * slack + sway, 30 - 20 * slack),
    armBack: limb(-20 - 24 * slack - sway, 40 - 24 * slack),
    legFront: limb(-8, -4),
    legBack: limb(-16, -4),
  };
}

export function barragePose(base: Pose, st: BarragePoseState): Pose {
  const ready: Pose = {
    ...base,
    lean: deg(-14),
    head: deg(6),
    armFront: limb(64, 118),
    armBack: limb(44, 120),
    armFront2: limb(40, 108),
    armBack2: limb(20, 110),
    legFront: limb(38, -52),
    legBack: limb(-30, -36),
  };
  if (st.finisher !== null) {
    const pulled: Pose = {
      ...ready,
      lean: deg(10),
      head: deg(-8),
      armFront: limb(-30, 90),
      armBack: limb(-40, 92),
      armFront2: limb(-24, 80),
      armBack2: limb(-34, 84),
    };
    const driven: Pose = {
      ...ready,
      lean: deg(-34),
      head: deg(14),
      armFront: limb(96, 6),
      armBack: limb(92, 8),
      armFront2: limb(88, 6),
      armBack2: limb(84, 8),
      legFront: limb(50, -50),
    };
    return st.finisher < 1 ? blendPose(ready, pulled, ease(st.finisher)) : driven;
  }
  // 0 at the start of the punch, 1 at full extension at about a third of the way, back to 0 at the end.
  const out = st.k < 0.33 ? ease(st.k / 0.33) : ease(1 - (st.k - 0.33) / 0.67);
  const vary = 1 + 0.12 * Math.sin(st.thrown * 2.3);
  const turn = st.arm === 0 || st.arm === 3 ? -1 : 1;
  const pose: Pose = { ...ready, lean: ready.lean + deg(turn * 5 * out) };
  const swing = (rest: Limb, hit: Limb): Limb => ({
    root: rest.root + (hit.root - rest.root) * out * vary,
    bend: rest.bend + (hit.bend - rest.bend) * out,
  });
  if (st.arm === 0)
    pose.armFront = swing(ready.armFront, limb(120, 70)); // a heavy hook across, elbow high
  else if (st.arm === 2) pose.armBack = swing(ready.armBack, limb(110, 60));
  else if (st.arm === 3 && ready.armFront2)
    pose.armFront2 = swing(ready.armFront2, limb(94, 4)); // a straight
  else if (ready.armBack2) pose.armBack2 = swing(ready.armBack2, limb(90, 4));
  return pose;
}

/** A knife assault under way (AbilityWorld.assaultOf). */
export interface AssaultState {
  readonly phase: 'approach' | 'stab' | 'retreat';
  readonly stab: number;
  readonly t: number;
}

/**
 * Three distinct stabs (owner, 13/11/2026), cycled by stab index: a straight thrust from the hip,
 * a rising gut stab under the guard, and an overhand downward plunge. Each pulls back (cock),
 * drives in (strike) and holds a beat.
 */
const STABS: readonly { cock: Partial<Pose>; strike: Partial<Pose> }[] = [
  {
    cock: { lean: deg(-40), armFront: limb(-20, 120), armBack: limb(30, 60) },
    strike: { lean: deg(-56), armFront: limb(92, 4), armBack: limb(-50, 30), legFront: limb(55, -40) },
  },
  {
    cock: { lean: deg(-48), armFront: limb(-50, 70), armBack: limb(-30, 40) },
    strike: { lean: deg(-42), head: deg(6), armFront: limb(118, -20), armBack: limb(-70, 20), legBack: limb(-50, -10) },
  },
  {
    cock: { lean: deg(-30), head: deg(-8), armFront: limb(160, 40), armBack: limb(20, 40) },
    strike: { lean: deg(-62), armFront: limb(62, 10), armBack: limb(-40, 60), ...CROUCH },
  },
];

/**
 * Rending Flurry (owner, 20/11/2026): three slashes that flow into one another. Two quick cuts across him (the first
 * a flat sweep from behind, the second a diagonal chop back), then a harder upward slash that starts low by the hip
 * and ends high above the shoulder. Arm angles are degrees from hanging straight down, forward is positive.
 * `chain`: each slash starts where the last one ended, not back at its own wind-up, so the three read as one motion.
 */
const FLURRY: readonly { cock: Partial<Pose>; strike: Partial<Pose> }[] = [
  {
    cock: { lean: deg(-34), armFront: limb(-35, 70), armBack: limb(40, 60), legFront: limb(30, -40) },
    strike: { lean: deg(-48), head: deg(-4), armFront: limb(98, 6), armBack: limb(-45, 40), legFront: limb(50, -50) },
  },
  {
    cock: { lean: deg(-44), armFront: limb(125, 40), armBack: limb(-40, 50) },
    strike: { lean: deg(-30), head: deg(4), armFront: limb(48, 8), armBack: limb(60, 30), legBack: limb(-40, -20) },
  },
  {
    cock: { lean: deg(-52), head: deg(-6), armFront: limb(8, 25), armBack: limb(30, 50), ...CROUCH },
    strike: { lean: deg(-18), head: deg(8), armFront: limb(172, 6), armBack: limb(-50, 40), legFront: limb(34, -30) },
  },
];

/** The springing retreat: low and wary, knife held out toward the enemy he is leaving. */
const RETREAT: Partial<Pose> = {
  lean: deg(-34),
  head: deg(-4),
  armFront: limb(70, 30),
  armBack: limb(-60, 50),
  legFront: limb(30, -60),
  legBack: limb(-40, -50),
};

/** Vesper's Bloodfang Rend: four rapid claw rakes, left and right, high and low, the last a downward double rake. */
const CLAW_RAKES: readonly { cock: Partial<Pose>; strike: Partial<Pose> }[] = [
  {
    cock: { lean: deg(-6), armFront: limb(-40, 60), armBack: limb(30, 80) },
    strike: { lean: deg(-26), head: deg(-6), armFront: limb(102, 6), armBack: limb(-20, 70), legFront: limb(44, -40) },
  },
  {
    cock: { lean: deg(-10), armFront: limb(120, 40), armBack: limb(40, 80) },
    strike: { lean: deg(-22), head: deg(0), armFront: limb(10, 8), armBack: limb(70, 50), legBack: limb(-34, -20) },
  },
  {
    cock: { lean: deg(-24), armFront: limb(-20, 80), armBack: limb(-10, 80) },
    strike: { lean: deg(-12), head: deg(8), armFront: limb(140, 8), armBack: limb(120, 12), legFront: limb(38, -36) },
  },
  {
    cock: { lean: deg(4), armFront: limb(170, 30), armBack: limb(160, 36) },
    strike: { lean: deg(-44), head: deg(-12), armFront: limb(50, 4), armBack: limb(44, 6), legFront: limb(60, -50) },
  },
];

/** Hexbreaker: a straight, a hook with the whole back in it, then both fists down on the hex. */
const HEX_BLOWS: readonly { cock: Partial<Pose>; strike: Partial<Pose> }[] = [
  {
    cock: { lean: deg(-8), armFront: limb(-10, 128), armBack: limb(40, 112), legFront: limb(34, -36) },
    strike: { lean: deg(-26), head: deg(8), armFront: limb(94, 4), armBack: limb(-10, 120), legFront: limb(48, -44) },
  },
  {
    cock: { lean: deg(-4), armFront: limb(50, 116), armBack: limb(-58, 90) },
    strike: { lean: deg(-32), head: deg(10), armFront: limb(-6, 112), armBack: limb(106, 40), legBack: limb(-40, -8) },
  },
  {
    cock: { lean: deg(20), head: deg(-12), armFront: limb(156, 44), armBack: limb(148, 56), legFront: limb(26, -20) },
    strike: {
      lean: deg(-50),
      head: deg(20),
      armFront: limb(46, 8),
      armBack: limb(34, 18),
      legFront: limb(66, -88),
      legBack: limb(-34, -40),
    },
  },
];

/** One cut of a fighter's own sequence: snap in, hold, ease to the next cock. */
function sequenceCut(
  base: Pose,
  a: AssaultState,
  seq: readonly { cock: Partial<Pose>; strike: Partial<Pose> }[],
): Pose {
  const c = seq[a.stab % seq.length]!;
  const cock = { ...base, ...c.cock };
  const strike = { ...base, ...c.strike };
  if (a.t < 0.4) return blendPose(cock, strike, ease(a.t / 0.4));
  return strike;
}

/** Overdrive Protocol: the hammer arms on his back do the hitting. He braces under them, fists clenched, and his whole body goes with each blow. */
const BRACED: Partial<Pose> = {
  lean: deg(-6),
  head: deg(-4),
  armFront: limb(24, 96),
  armBack: limb(6, 104),
  legFront: limb(34, -40),
  legBack: limb(-34, -26),
};
const HAMMER_BLOWS: readonly { cock: Partial<Pose>; strike: Partial<Pose> }[] = [
  { cock: BRACED, strike: { ...BRACED, lean: deg(-24), armFront: limb(-16, 84), legFront: limb(46, -46) } },
  {
    cock: { ...BRACED, lean: deg(4) },
    strike: { ...BRACED, lean: deg(-18), armBack: limb(44, 90), armFront: limb(10, 110) },
  },
  { cock: BRACED, strike: { ...BRACED, lean: deg(-26), armFront: limb(-20, 80), legFront: limb(48, -48) } },
  {
    cock: { ...BRACED, lean: deg(10), head: deg(8), armFront: limb(60, 110), armBack: limb(50, 110) },
    strike: {
      lean: deg(-38),
      head: deg(-10),
      armFront: limb(-36, 40),
      armBack: limb(-50, 40),
      legFront: limb(58, -62),
      legBack: limb(-40, -20),
    },
  },
];
function hammerBlow(base: Pose, a: AssaultState): Pose {
  const n = a.stab % HAMMER_BLOWS.length;
  const { cock, strike } = HAMMER_BLOWS[n]!;
  const next = HAMMER_BLOWS[Math.min(n + 1, HAMMER_BLOWS.length - 1)]!;
  const struck = { ...base, ...strike };
  // The blow has landed as its time begins; the rest of it goes into the wind-up for the next one.
  if (a.t < 0.42) return blendPose({ ...base, ...cock }, struck, ease(Math.min(1, 0.75 + a.t / 0.2)));
  return n === HAMMER_BLOWS.length - 1
    ? struck
    : blendPose(struck, { ...base, ...next.cock }, ease((a.t - 0.42) / 0.58));
}

/** Overlays a knife assault on the cast pose: each stab its own motion, then the backward spring. */
export function assaultPose(base: Pose, a: AssaultState, abilityId?: string): Pose {
  if (a.phase === 'retreat') return blendPose(base, { ...base, ...RETREAT }, ease(a.t / 0.08));
  if (a.phase !== 'stab') return base;
  if (abilityId === 'rendingFlurry') return flurryPose(base, a);
  if (abilityId === 'bladeTempest') return swordCut(base, a, 0);
  if (abilityId === 'bloodfangRend') return sequenceCut(base, a, CLAW_RAKES);
  if (abilityId === 'hexbreaker') return sequenceCut(base, a, HEX_BLOWS);
  if (abilityId === 'overdrive') return hammerBlow(base, a);
  const s = STABS[a.stab % STABS.length]!;
  const cock = { ...base, ...s.cock };
  const strike = { ...base, ...s.strike };
  // Snap in within the first 35% of the interval, hold the strike, then pull back toward the next cock.
  if (a.t < 0.35) return blendPose(cock, strike, ease(a.t / 0.35));
  if (a.t < 0.75) return strike;
  return blendPose(strike, cock, ease((a.t - 0.75) / 0.25) * 0.6);
}

/**
 * Kenshiro's cuts: horizontal, reverse diagonal, a low rising cut, an overhead cut, a spinning cut and a downward diagonal cut:
 * all slices, never a poke. Blade Tempest runs through all six, so no two cuts in a row look alike.
 */
const SWORD_CUTS: readonly { cock: Partial<Pose>; strike: Partial<Pose> }[] = [
  {
    cock: { lean: deg(-18), armFront: limb(-30, 70), armBack: limb(40, 100), legFront: limb(30, -34) },
    strike: { lean: deg(-34), head: deg(8), armFront: limb(98, 4), armBack: limb(20, 120), legFront: limb(48, -40) },
  },
  {
    cock: { lean: deg(-24), armFront: limb(135, 40), armBack: limb(30, 110) },
    strike: { lean: deg(-12), head: deg(2), armFront: limb(30, 6), armBack: limb(60, 100), legBack: limb(-38, -16) },
  },
  {
    cock: { lean: deg(-30), armFront: limb(0, 40), armBack: limb(30, 90), ...CROUCH },
    strike: { lean: deg(-16), head: deg(8), armFront: limb(150, 6), armBack: limb(-30, 60), legFront: limb(34, -30) },
  },
  {
    cock: { lean: deg(8), armFront: limb(176, 14), armBack: limb(170, 18) },
    strike: { lean: deg(-44), head: deg(20), armFront: limb(64, 4), armBack: limb(54, 8), legFront: limb(58, -52) },
  },
  {
    cock: { lean: deg(-36), head: deg(26), armFront: limb(-60, 50), armBack: limb(60, 90) },
    strike: { lean: deg(20), head: deg(-14), armFront: limb(110, 6), armBack: limb(-40, 40), legBack: limb(40, -20) },
  },
  {
    cock: { lean: deg(10), armFront: limb(150, 60) },
    strike: { lean: deg(-46), head: deg(18), armFront: limb(60, 4), legFront: limb(62, -46), legBack: limb(-46, -12) },
  },
];

/** One sword cut: snap in during the first part of the interval, hold, ease toward the next cock. */
function swordCut(base: Pose, a: AssaultState, offset: number): Pose {
  const c = SWORD_CUTS[(a.stab + offset) % SWORD_CUTS.length]!;
  const cock = { ...base, ...c.cock };
  const strike = { ...base, ...c.strike };
  if (a.t < 0.45) return blendPose(cock, strike, ease(a.t / 0.45));
  return strike;
}

/**
 * Final Judgement's body: the rush (flat out, blade forward), the cuts (each a different line, too fast to follow),
 * then the calm of the return: both hands back on the hilt as if nothing had happened, the blow still to land.
 */
export function judgementPose(
  base: Pose,
  j: { readonly phase: 'rush' | 'cut' | 'wait'; readonly cuts: number; readonly t: number },
): Pose {
  if (j.phase === 'rush')
    return {
      ...base,
      lean: deg(-58),
      head: deg(16),
      armFront: limb(96, 2),
      armBack: limb(-30, 50),
      legFront: limb(60, -40),
      legBack: limb(-50, -14),
    };
  if (j.phase === 'cut') {
    const c = SWORD_CUTS[j.cuts % SWORD_CUTS.length]!;
    return { ...base, ...c.strike };
  }
  return { ...base, lean: deg(2), head: deg(2), armFront: limb(14, 70), armBack: limb(8, 80), legFront: limb(24, -26) };
}

/**
 * Sky Dive's flight, `u` 0..1: the diagonal climb (one arm reaching for the sky, legs streaming behind), the turn at the top (drawn up tight, fist cocked),
 * and the stoop (head first, that fist leading, the other arm and the legs straight behind it).
 */
export function swoopPose(base: Pose, u: number): Pose {
  const climb: Pose = {
    ...base,
    lean: deg(-34),
    head: deg(-14),
    armFront: limb(158, 6),
    armBack: limb(-34, 14),
    legFront: limb(-26, -14),
    legBack: limb(-44, -8),
  };
  const top: Pose = {
    ...base,
    lean: deg(-26),
    head: deg(24),
    armFront: limb(-46, 104),
    armBack: limb(96, 40),
    legFront: limb(84, -100),
    legBack: limb(30, -96),
  };
  const dive: Pose = {
    ...base,
    lean: deg(-142),
    head: deg(-10),
    armFront: limb(172, 4),
    armBack: limb(-22, 10),
    legFront: limb(-8, -10),
    legBack: limb(-18, -26),
  };
  if (u < 0.34) return blendPose(base, climb, ease(Math.min(1, u / 0.12)));
  if (u < 0.5) return blendPose(climb, top, ease((u - 0.34) / 0.16));
  if (u < 0.62) return blendPose(top, dive, ease((u - 0.5) / 0.12));
  return dive;
}

/** The wind off that flight: which way he goes on the drawing (y down) and how hard it tears at him, 0..1. */
export function swoopWind(u: number): { x: number; y: number; k: number } {
  const down = ease(Math.min(1, Math.max(0, (u - 0.46) / 0.12)));
  const a = deg(-48) + deg(126) * down;
  return { x: Math.cos(a), y: Math.sin(a), k: 0.4 * Math.min(1, u / 0.08) + 0.6 * down };
}

/** One slash of the Flurry: snap through in the first 55% of its time, follow through, and flow into the next. */
function flurryPose(base: Pose, a: AssaultState): Pose {
  const i = Math.min(a.stab, FLURRY.length - 1);
  const s = FLURRY[i]!;
  const strike = { ...base, ...s.strike };
  // Slashes after the first begin where the one before ended, bent half-way to their own wind-up.
  const prev = i > 0 ? { ...base, ...FLURRY[i - 1]!.strike } : null;
  const cock = { ...base, ...s.cock };
  const start = prev ? blendPose(prev, cock, 0.6) : cock;
  if (a.t < 0.55) return blendPose(start, strike, ease(a.t / 0.55));
  return strike;
}

/**
 * The stalking crouch (Death Mark): low and forward, knife held low and ready, eyes on the prey. Blended in over the
 * walk or idle, so he can creep but never stand tall.
 */
export function stalkPose(base: Pose, amount: number): Pose {
  const crouch: Pose = {
    ...base,
    lean: deg(-52),
    head: deg(-6),
    armFront: limb(48, 60),
    armBack: limb(-30, 55),
    ...CROUCH,
  };
  return blendPose(base, crouch, Math.min(1, Math.max(0, amount)));
}

/**
 * Aquaris on the surf (owner, 16/12/2026): a low, wide surfing stance held for the whole ride, knees bent, leaning into the way he is going, the lead
 * arm out ahead and the rear arm thrown back for balance. During the dash he crouches lower and leans further forward.
 */
export function surfPose(base: Pose, dashing: boolean): Pose {
  return {
    ...base,
    lean: deg(dashing ? -26 : -14),
    head: deg(dashing ? 14 : 6),
    armFront: limb(dashing ? 88 : 62, dashing ? 14 : 24),
    armBack: limb(dashing ? -52 : -34, 20),
    legFront: limb(dashing ? 52 : 40, -92),
    legBack: limb(dashing ? -26 : -18, -78),
  };
}

/** Abilities with an animation (tests check every kit ability has one). */
export function hasAbilityPose(abilityId: string): boolean {
  if (INK_DRAWING[abilityId] || abilityId === 'inkSlash') return true;
  return abilityId in SHAPES || isRiftCast(abilityId) || isSpellCast(abilityId);
}

/** 0 to 1 and back to 0 over [a, b]. */
const bump = (t: number, a: number, b: number): number =>
  t <= a || t >= b ? 0 : Math.sin(((t - a) / (b - a)) * Math.PI) ** 1.2;

/**
 * Gunsmith swapping weapons (owner, 26/11/2026). `t` 0..1 is how far the machine gun is out and `dir` 1 while drawing it, -1 while putting it
 * away. Drawing: the pistols drop, both hands reach behind the back for the machine gun, then bring it round. Putting it away: it goes back over
 * the shoulder, then both hands drop to the holsters and come up with the pistols.
 */
export function gunSwapPose(base: Pose, t: number, dir: 1 | -1): Pose {
  if (t <= 0 || t >= 1) return base;
  const back = dir > 0 ? bump(t, 0.12, 0.62) : bump(t, 0.32, 0.8);
  const hips = dir > 0 ? 0 : bump(t, 0, 0.36);
  let p = base;
  if (back > 0) {
    p = blendPose(p, { ...p, lean: p.lean - deg(6), armFront: limb(-42, 40), armBack: limb(-58, 52) }, back);
  }
  if (hips > 0) p = blendPose(p, { ...p, armFront: limb(18, 30), armBack: limb(10, 34) }, hips);
  return p;
}

/**
 * Vesper's Bat Tempest (Addendum 3.1): both arms are held high over the head; the swing of the swarm just released brings one arm sweeping down and
 * forward (left, right, left, right) while the other stays raised, then it goes back up ready for its next. `fired` is how many swarms have left
 * and `sinceS` how long ago the last one did; `gapS` is the time between swings.
 */
export function batTempestPose(base: Pose, fired: number, sinceS: number, gapS: number): Pose {
  const raised = { ...base, lean: base.lean + deg(4), armFront: limb(165, 14), armBack: limb(160, 16) };
  if (fired <= 0) return raised;
  const swing = clamp01(sinceS / (gapS * 0.8));
  const down = Math.sin(swing * Math.PI); // 0 raised .. 1 fully through .. back up
  const swung = fired % 2 === 1 ? 'armFront' : 'armBack';
  return {
    ...raised,
    lean: raised.lean - deg(22) * down,
    [swung]: limb(165 - 150 * down, 14 + 10 * down),
  };
}

/**
 * Kamaw's flurries (Predator Rush and Crescent Execution): the pose follows the blow that has just landed, easing back to the base (his run, or
 * his crouch) as it fades, with the wind-up before the first one. `fl` comes from the world: which blow came last (-1 = none yet), how long ago, and
 * how long the flurry has run.
 */
export function kamawFlurryPose(
  base: Pose,
  fl: { blow: number; sinceS: number; ageS: number; upper?: boolean; guard?: boolean; moving?: boolean },
  abilityId: string,
  /** The pose before the cast pose was laid over it: its legs are the run cycle, which a guarding flurry keeps while he walks. */
  locomotion?: Pose,
): Pose {
  // Each flurry: the pose of each blow as it lands, the wind-up before the first, and how long a blow's pose holds.
  const SETS: Record<
    string,
    { blows: Partial<Pose>[]; wind: Partial<Pose>; windS: number; hold: (blow: number) => number }
  > = {
    predatorRush: {
      blows: [
        { lean: deg(-52), armFront: limb(62, 6), armBack: limb(10, 60) }, // a low diagonal slash
        { lean: deg(-30), armFront: limb(122, 6), armBack: limb(84, 30) }, // a reverse horizontal slash
        { lean: deg(-18), armFront: limb(152, 10), armBack: limb(40, 70), legFront: limb(44, -60) }, // the rising hook
      ],
      wind: { lean: deg(-50), armFront: limb(20, 80) },
      windS: 0.42,
      hold: () => 0.3,
    },
    // Whirling Club (Kahrok): both hands on the haft, the club swung round in a flat circle, each turn wider and harder, the last a full-weight smash.
    heavyClub: {
      blows: [
        {
          lean: deg(-24),
          armFront: limb(96, 10),
          armBack: limb(88, 16),
          legFront: limb(30, -30),
          legBack: limb(-24, -40),
        },
        {
          lean: deg(-34),
          armFront: limb(104, 8),
          armBack: limb(96, 12),
          legFront: limb(36, -30),
          legBack: limb(-30, -42),
        },
        {
          lean: deg(-52),
          armFront: limb(62, 10),
          armBack: limb(54, 20),
          legFront: limb(48, -44),
          legBack: limb(-38, -52),
        },
      ],
      wind: { lean: deg(-12), armFront: limb(170, 40), armBack: limb(160, 50) },
      windS: 0.3,
      hold: (b) => (b === 2 ? 0.45 : 0.4),
    },
    crescentExecution: {
      blows: [
        { lean: deg(-34), armFront: limb(96, 4), armBack: limb(-84, 10) }, // a flat spinning slash, arms out
        { lean: deg(-30), armFront: limb(100, 2), armBack: limb(-104, 6) }, // reversed and wider
        {
          lean: deg(-66),
          armFront: limb(56, 6),
          armBack: limb(46, 30),
          legFront: limb(64, -48),
          legBack: limb(-46, -60),
        }, // the leaping diagonal cut
      ],
      wind: { lean: deg(-40), armFront: limb(-86, 40), armBack: limb(-62, 40) },
      windS: 0.36,
      hold: (b) => (b === 2 ? 0.45 : 0.4),
    },
    // Overhand Smash (Goliath): the fist already over the top as the step lands, driving down and forward past the chin with the whole upper body
    // folded onto it and the rear fist pulled to the face; the wind is the arm still cocked high behind the head.
    colossalSweep: {
      blows: [
        {
          lean: deg(-50),
          head: deg(18),
          armFront: limb(66, 4),
          armBack: limb(36, 132),
          legFront: limb(50, -44),
          legBack: limb(-22, -26),
        },
      ],
      wind: { lean: deg(-6), armFront: limb(150, 70), armBack: limb(40, 128), legFront: limb(36, -40) },
      windS: 0.1,
      hold: () => 0.5,
    },
    // Relentless Barrage (Goliath): left and right fists alternate (the blow index picks the arm), the body turning into each one.
    relentlessBarrage: {
      blows: [
        {
          lean: deg(-24),
          head: deg(12),
          armFront: limb(94, 8),
          armBack: limb(40, 126),
          legFront: limb(32, -38),
          legBack: limb(-28, -34),
        },
        {
          lean: deg(-20),
          head: deg(12),
          armBack: limb(94, 8),
          armFront: limb(40, 126),
          legFront: limb(30, -34),
          legBack: limb(-30, -38),
        },
      ],
      wind: { lean: deg(-16), armFront: limb(56, 118), armBack: limb(44, 124) },
      windS: 0.1,
      hold: () => 0.3,
    },
    // Pusaran Sabit: three turns with the sabit swung wide on its chain (arms out, body folded), then a hard horizontal slash planted wide.
    pusaranSabit: {
      blows: [
        { lean: deg(-32), armFront: limb(98, 4), armBack: limb(-70, 10) },
        { lean: deg(-32), armFront: limb(98, 4), armBack: limb(-70, 10) },
        { lean: deg(-30), armFront: limb(102, 2), armBack: limb(-92, 6) },
        {
          lean: deg(-52),
          head: deg(4),
          armFront: limb(96, 2),
          armBack: limb(-120, 4),
          legFront: limb(74, -52),
          legBack: limb(-58, -64),
        },
      ],
      wind: { lean: deg(-34), armFront: limb(-70, 60), armBack: limb(-50, 50) },
      windS: 0.3,
      hold: (b) => (b === 3 ? 0.6 : 0.18),
    },
    // Empat Tetak (Rawa, owner 16/12/2026): four different cuts, each with its own body line. 1: a downward diagonal slash from over the shoulder, the weight
    // dropping onto the front leg. 2: a backhand across the body, the sabit hand swung out wide and the back leg stepping through, the torso turned.
    // 3: a rising cut from low on the hip up past the chin, rising onto the front toe. 4: a wide two-armed sweep, the whole body thrown into a deep lunge.
    empatTetak: {
      blows: [
        {
          lean: deg(-48),
          head: deg(-6),
          armFront: limb(52, 6),
          armBack: limb(-30, 84),
          legFront: limb(62, -58),
          legBack: limb(-30, -40),
        },
        {
          lean: deg(-26),
          head: deg(10),
          armFront: limb(-8, 14),
          armBack: limb(70, 70),
          legFront: limb(18, -34),
          legBack: limb(-66, -70),
        },
        {
          lean: deg(-14),
          head: deg(-12),
          armFront: limb(158, 8),
          armBack: limb(-18, 96),
          legFront: limb(40, -26),
          legBack: limb(-44, -14),
        },
        {
          lean: deg(-72),
          head: deg(4),
          armFront: limb(98, 2),
          armBack: limb(-96, 6),
          legFront: limb(84, -62),
          legBack: limb(-56, -74),
        },
      ],
      wind: { lean: deg(-30), armFront: limb(150, 40), armBack: limb(20, 90) },
      windS: 0.12,
      hold: (b) => (b === 3 ? 0.4 : 0.22),
    },
    // Showstopper (Stacey): the whole attack is a cartwheel: arms up and legs split, the heels sweeping over (the body itself turns, see the scene's roll).
    showstopper: {
      blows: Array.from({ length: 3 }, () => ({
        lean: deg(-8),
        armFront: limb(172, 4),
        armBack: limb(168, 4),
        legFront: limb(72, -4),
        legBack: limb(-74, -4),
      })),
      wind: {
        lean: deg(-14),
        armFront: limb(150, 20),
        armBack: limb(150, 20),
        legFront: limb(50, -20),
        legBack: limb(-50, -20),
      },
      windS: 0.18,
      hold: () => 0.2,
    },
  };
  const set = SETS[abilityId] ?? SETS.predatorRush!;
  // A guarding flurry (Goliath's ultimate) rests in a boxer's guard, fists at the chin and the weight forward; while he walks the legs keep the run cycle
  // (a blow's own leg pose would freeze them), and standing still he is planted with one foot back.
  if (fl.guard) {
    const guard: Pose = {
      ...base,
      lean: deg(-12),
      head: deg(8),
      armFront: limb(58, 120),
      armBack: limb(44, 126),
      ...(fl.moving
        ? { legFront: (locomotion ?? base).legFront, legBack: (locomotion ?? base).legBack }
        : { legFront: limb(26, -30), legBack: limb(-22, -28) }),
    };
    const stripLegs = (t: Pose): Pose => (fl.moving ? { ...t, legFront: guard.legFront, legBack: guard.legBack } : t);
    if (fl.blow < 0) return guard;
    const k = 1 - Math.min(1, Math.max(0, fl.sinceS / set.hold(fl.blow)));
    const target = fl.upper
      ? {
          ...guard,
          lean: deg(-6 + (fl.blow % 2) * 2),
          head: deg(-6),
          armFront: fl.blow % 2 === 0 ? limb(152, 30) : limb(34, 112),
          armBack: fl.blow % 2 === 0 ? limb(30, 114) : limb(152, 30),
          legFront: limb(30, -66),
          legBack: limb(-30, -62),
        }
      : { ...guard, ...set.blows[fl.blow % set.blows.length]! };
    return blendPose(guard, stripLegs(target), ease(k));
  }
  if (fl.blow < 0) return blendPose(base, { ...base, ...set.wind }, ease(Math.min(1, fl.ageS / set.windS) * 0.9));
  // Whirling Club: the body is turning the whole time (the scene spins it), so the club-out pose is held between the blows, and after the third he staggers
  // out of the spin: knees buckled, weight swaying front to back, the club dragging low, before he finds his balance.
  if (abilityId === 'heavyClub') {
    const spinning = { ...base, ...set.blows[Math.min(fl.blow, 1)]! };
    if (fl.blow < 2) return spinning;
    const final = { ...base, ...set.blows[2]! };
    const r = Math.min(1, fl.sinceS / 0.5);
    const sway = Math.sin(fl.sinceS * 13) * (1 - r) * deg(10);
    const stagger: Pose = {
      ...base,
      lean: deg(10) + sway,
      head: deg(-6),
      armFront: limb(40, 40),
      armBack: limb(30, 44),
      legFront: limb(30, -70),
      legBack: limb(-36, -76),
    };
    if (fl.sinceS < 0.12) return blendPose(final, stagger, ease(fl.sinceS / 0.12));
    return stagger;
  }
  const k = 1 - Math.min(1, Math.max(0, fl.sinceS / set.hold(fl.blow)));
  // The barrage cycles its two arms for as long as it runs; every other flurry has one entry per blow.
  const at = abilityId === 'relentlessBarrage' ? fl.blow % set.blows.length : Math.min(fl.blow, set.blows.length - 1);
  // Relentless Barrage: with an enemy close, the blow is an uppercut: the knees drive, the weight rises and the fist comes up from below the chin.
  const target =
    abilityId === 'relentlessBarrage' && fl.upper
      ? {
          ...base,
          lean: deg(-6 + (fl.blow % 2) * 2),
          head: deg(-6),
          armFront: fl.blow % 2 === 0 ? limb(152, 30) : limb(34, 112),
          armBack: fl.blow % 2 === 0 ? limb(30, 114) : limb(152, 30),
          legFront: limb(30, -66),
          legBack: limb(-30, -62),
        }
      : { ...base, ...set.blows[at]! };
  // Between the spins of Crescent Execution he coils for the next: the sickle drawn back and the knees bent for the leap.
  if (abilityId === 'crescentExecution' && fl.blow === 1 && fl.sinceS > 0.2)
    return blendPose(
      target,
      {
        ...base,
        lean: deg(-46),
        armFront: limb(-30, 70),
        armBack: limb(30, 60),
        legFront: limb(34, -96),
        legBack: limb(-26, -92),
      },
      Math.min(1, (fl.sinceS - 0.2) / 0.3),
    );
  return blendPose(base, target, ease(k));
}

/** Kamaw spinning as the Human Sickle Beyblade: a tight crouch, the sickle arm straight out as the cutting edge, the other arm tucked in. */
export function beybladePose(base: Pose): Pose {
  return {
    ...base,
    lean: deg(-30),
    head: deg(0),
    armFront: limb(98, 4),
    armBack: limb(24, 118),
    legFront: limb(46, -116),
    legBack: limb(-30, -112),
  };
}

/** Unbreakable Instinct, the catcher: planted, one hand closed round the caught fist, the other cocked for the counter. */
export function catchPose(base: Pose): Pose {
  return {
    ...base,
    lean: deg(-8),
    head: deg(8),
    armFront: limb(86, 12),
    armBack: limb(22, 124),
    legFront: limb(36, -36),
    legBack: limb(-26, -32),
  };
}

/** Unbreakable Instinct, the one whose punch was caught: the fist frozen at full reach, the body hanging off it, the other arm flailing. */
export function caughtPose(base: Pose): Pose {
  return {
    ...base,
    lean: deg(-28),
    head: deg(20),
    armFront: limb(92, 4),
    armBack: limb(-48, 74),
    legFront: limb(42, -54),
    legBack: limb(-34, -30),
  };
}

/** The shove that ends Unbreakable Instinct: both arms drive straight out and the whole body leans into it. `remaining` runs 1 to 0. */
export function pushPose(base: Pose, remaining: number): Pose {
  const p = 1 - Math.min(1, Math.max(0, remaining));
  const set = {
    ...base,
    lean: deg(8),
    head: deg(-4),
    armFront: limb(70, 40),
    armBack: limb(60, 44),
    legFront: limb(30, -40),
    legBack: limb(-34, -50),
  };
  const drive = {
    ...base,
    lean: deg(-38),
    head: deg(14),
    armFront: limb(96, 2),
    armBack: limb(90, 4),
    legFront: limb(54, -96),
    legBack: limb(-32, -70),
  };
  return p < 0.3 ? blendPose(base, set, ease(p / 0.3)) : blendPose(set, drive, ease((p - 0.3) / 0.2));
}

/** The counter punch: the arm cocked far back and then snapped through. `remaining` runs 1 to 0 over the swing. */
export function counterPose(base: Pose, remaining: number): Pose {
  const p = 1 - Math.min(1, Math.max(0, remaining));
  const wind = {
    ...base,
    lean: deg(20),
    head: deg(-8),
    armFront: limb(-120, 50),
    armBack: limb(70, 112),
    legFront: limb(36, -50),
    legBack: limb(-38, -54),
  };
  const hit = {
    ...base,
    lean: deg(-50),
    head: deg(26),
    armFront: limb(98, 3),
    armBack: limb(-30, 90),
    legFront: limb(58, -100),
    legBack: limb(-34, -76),
  };
  return p < 0.3 ? blendPose(base, wind, ease(p / 0.3)) : blendPose(wind, hit, ease((p - 0.3) / 0.2));
}

/** Unshakable Stance: a blow that should floor him only rocks him; he plants and stands straight at once. `k` runs 1 to 0 as he recovers. */
export function shrugPose(base: Pose, k: number): Pose {
  const set = {
    ...base,
    lean: deg(-16),
    head: deg(10),
    armFront: limb(76, 118),
    armBack: limb(-76, 118),
    legFront: limb(40, -46),
    legBack: limb(-36, -44),
  };
  return blendPose(base, set, ease(Math.min(1, Math.max(0, k))));
}

/** What a Gutrot minion is doing (the pouncer's crouch, leap and bite), or Gutrot himself spitting acid (Vomit Spill). */
export type MinionPoseKind = 'crouch' | 'leap' | 'bite' | 'vomit' | 'fling' | 'crawl' | 'gnaw';

/** A spear held ready in both hands: the back hand by the hip, the front hand out, the point a little up. */
export function spearGuardPose(base: Pose): Pose {
  return { ...base, armFront: limb(45, 55), armBack: limb(-30, 120) };
}

/**
 * Gutrot's minions' poses (owner, 10/12/2026). Crouch: coiled low over bent legs, both hands on the floor ahead. Leap: stretched out flat in the air, arms
 * reaching, legs trailing. Bite: clinging on, head driving in and out. Vomit: doubled over,
 * the head down and forward, shuddering with each heave.
 */
export function minionPose(base: Pose, kind: MinionPoseKind, timeS: number): Pose {
  if (kind === 'crouch') {
    const shiver = Math.sin(timeS * 38) * 1.5;
    return {
      ...base,
      lean: deg(-38 + shiver),
      head: deg(14),
      armFront: limb(130, 20),
      armBack: limb(120, 28),
      legFront: limb(54, -118),
      legBack: limb(-14, -104),
    };
  }
  if (kind === 'leap')
    return {
      ...base,
      lean: deg(-58),
      head: deg(30),
      armFront: limb(162, 8),
      armBack: limb(154, 14),
      legFront: limb(-34, -36),
      legBack: limb(-52, -28),
    };
  if (kind === 'bite') {
    const snap = Math.sin(timeS * 22) * 0.5 + 0.5;
    return {
      ...base,
      lean: deg(-30 - 8 * snap),
      head: deg(34 + 18 * snap),
      armFront: limb(140, 40),
      armBack: limb(132, 48),
      legFront: limb(44, -70),
      legBack: limb(-20, -62),
    };
  }
  // Half Dead (the zombie's upper body, no legs): thrown tumbling, dragging itself along on its arms, or clinging to a victim and gnawing.
  if (kind === 'fling')
    return {
      ...base,
      lean: deg(-64 + Math.sin(timeS * 18) * 12),
      head: deg(26),
      armFront: limb(170, 8),
      armBack: limb(160, 12),
      legFront: limb(54, -118),
      legBack: limb(-14, -104),
    };
  if (kind === 'crawl') {
    const drag = Math.sin(timeS * 5);
    return {
      ...base,
      lean: deg(-76),
      head: deg(44 + 4 * drag),
      armFront: limb(150 + 26 * drag, 18),
      armBack: limb(150 - 26 * drag, 18),
      legFront: limb(54, -118),
      legBack: limb(-14, -104),
    };
  }
  if (kind === 'gnaw') {
    const snap = Math.sin(timeS * 16) * 0.5 + 0.5;
    return {
      ...base,
      lean: deg(-40 - 6 * snap),
      head: deg(30 + 26 * snap),
      armFront: limb(124, 30),
      armBack: limb(116, 36),
      legFront: limb(54, -118),
      legBack: limb(-14, -104),
    };
  }
  const heave = Math.sin(timeS * 14) * 0.5 + 0.5;
  return {
    ...base,
    lean: deg(-44 - 6 * heave),
    head: deg(44 + 10 * heave),
    armFront: limb(18, 14),
    armBack: limb(10, 18),
    legFront: limb(30, -40),
    legBack: limb(-18, -36),
  };
}

/**
 * Geargrind's Repulsion Blaster: both palms start chambered; each blast throws one palm out (front, back, front) while the body kicks back, then the
 * palm returns. `fired` blasts have left, the last one `sinceS` ago, `gapS` apart.
 */
export function repulsePose(base: Pose, fired: number, sinceS: number, gapS: number): Pose {
  const chambered = { ...base, lean: base.lean + deg(4), armFront: limb(24, 112), armBack: limb(16, 112) };
  if (fired <= 0) return chambered;
  const k = clamp01(sinceS / (gapS * 0.9));
  const thrust = Math.sin(k * Math.PI); // 0 chambered .. 1 fully out .. back
  const thrown = fired % 2 === 1 ? 'armFront' : 'armBack';
  return {
    ...chambered,
    lean: chambered.lean - deg(16) * thrust,
    head: chambered.head - deg(6) * thrust,
    [thrown]: limb(24 + 64 * thrust, 112 - 106 * thrust),
  };
}

/**
 * Jerat Rawa (owner, 15/12/2026): the chain is hauled in hand over hand with the weight sat back, then, with the target held, both hands take hold of the
 * head and pull it down onto a knee as he springs off the floor: the thigh rises past level, the shin hangs, the other leg reaches forward with a slight bend, and the knee is at the head when it lands (owner, 16/12/2026).
 */
export function jeratKneePose(base: Pose, pull: { phase: 'haul' | 'strike'; sinceS: number; windupS: number }): Pose {
  if (pull.phase === 'haul') {
    const hand = Math.sin(pull.sinceS * 16);
    return {
      ...base,
      lean: deg(10),
      head: deg(4),
      armFront: limb(70 + 22 * hand, 60 - 14 * hand),
      armBack: limb(48 - 22 * hand, 74 + 14 * hand),
      legFront: limb(30, -34),
      legBack: limb(-34, -46),
    };
  }
  const k = ease(pull.windupS > 0 ? pull.sinceS / pull.windupS : 1);
  const knee: Pose = {
    ...base,
    lean: deg(-12),
    head: deg(12),
    armFront: limb(104, 24),
    armBack: limb(98, 30),
    legFront: limb(112, -64), // the striking knee drives straight up at the head
    legBack: limb(44, -14), // the other leg reaches forward with a slightly bent knee as he leaps in
  };
  return blendPose(jeratKneePose(base, { ...pull, phase: 'haul', sinceS: 0 }), knee, k);
}
