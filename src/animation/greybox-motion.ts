import { armIk, type BoneLengths, blendPose, legIk, type Pose } from './skeleton';

/**
 * GREYBOX idle, walk and airborne motion for the Phase 2 test stickman.
 * Procedural, eased cycles so motion is smooth (REQ-ANI-6). Each roster
 * fighter replaces these with its OWN stance, gait and attacks (REQ-ANI-7).
 */
const deg = (d: number): number => (d * Math.PI) / 180;
const TAU = Math.PI * 2;

// Sign guide (see skeleton.ts): positive root = towards the facing side; elbows bend
// positive (forearm forward), knees bend negative (shin backward), like real joints.

/**
 * FIGHTING STANCE at all times (owner, 11/11/2026): a wide, low, staggered
 * base with both feet planted (leg IK), knees bent over the toes, torso leaning
 * in, chin tucked, guard up (lead fist forward at chin height, rear fist by
 * the jaw). Idle bounces lightly on the balls of the feet; it never relaxes.
 */
interface StanceShape {
  /** Pelvis height above the floor (lower = deeper crouch). */
  pelvisM: number;
  /** Foot positions relative to the pelvis (+x towards facing). */
  leadFootX: number;
  rearFootX: number;
  leadLiftM?: number;
  rearLiftM?: number;
  lean: number;
  head: number;
  /** 0..1 small guard bob. */
  guard: number;
  /** Guard height: 0 = the boxer's high guard, 1 = a lower, looser kicking guard. */
  guardLow?: number;
}

/**
 * UNARMED DEFAULT: BOXER STANCE (owner, 11/11/2026: "a slightly bent,
 * boxer-like fighting stance if the stickman has no weapon"). Knees only
 * slightly bent, a shoulder-width-plus stagger (~0.62 m), chin tucked behind
 * a high guard, a light lean in. Armed fighters will get their own stances
 * (see `stanceFor`), chosen by the fighter's `weapon` field.
 */
export const BOXER_STANCE = {
  leadFootX: 0.26,
  rearFootX: -0.36,
  /** Hip height: 0.67 m on 0.8 m legs, so knees are slightly bent, not crouched. */
  pelvisM: 0.67,
  lean: -11,
  head: 15,
} as const;

export type StanceStyle = typeof BOXER_STANCE;
export type Weapon = null | 'sword' | 'claws' | 'staff';

/** Stance used for a fighter's weapon. Unarmed (null) = boxer; armed stances arrive with their fighters. */
export function stanceFor(weapon: Weapon): StanceStyle {
  switch (weapon) {
    case null:
      return BOXER_STANCE;
    default:
      return BOXER_STANCE; // placeholder until weapon stances are designed (Phase 8–9)
  }
}

const LEAD_FOOT_X = BOXER_STANCE.leadFootX;
const REAR_FOOT_X = BOXER_STANCE.rearFootX;
const CROUCH_M = BOXER_STANCE.pelvisM;

function fightingStance(s: StanceShape, bones: BoneLengths): Pose {
  return {
    lean: deg(s.lean),
    head: deg(s.head),
    armFront: {
      root: deg(88 - s.guard * 4 - (s.guardLow ?? 0) * 18),
      bend: deg(90 + s.guard * 6 - (s.guardLow ?? 0) * 10),
    },
    armBack: { root: deg(42 + s.guard * 3 - (s.guardLow ?? 0) * 8), bend: deg(138 - (s.guardLow ?? 0) * 18) },
    legFront: legIk(s.leadFootX, s.pelvisM - (s.leadLiftM ?? 0), bones.thigh, bones.shin),
    legBack: legIk(s.rearFootX, s.pelvisM - (s.rearLiftM ?? 0), bones.thigh, bones.shin),
  };
}

/**
 * TAEKWONDO STANCE (style profile `proc.idle.taekwondo`, TD-039): taller and
 * lighter, more side-on with a longer stagger, hands a little lower and looser
 * (the legs do the work), bouncing quicker on the balls of the feet.
 */
export const TAEKWONDO_STANCE = {
  leadFootX: 0.3,
  rearFootX: -0.42,
  pelvisM: 0.7,
  lean: -6,
  head: 10,
  bounceHz: 2.4,
  bounceM: 0.035,
  guardLow: 1,
} as const;

/**
 * HEAVYWEIGHT STANCE (style `proc.idle.heavyweight`, owner 12/11/2026: Braxon, "a heavy,
 * muscular fighting stance with a slightly forward leaning upper body"): a wide, planted base,
 * the chest leaning in over it, fists clenched in a lower, wider guard, and no bounce, only a slow
 * heavy breath that lifts the shoulders.
 */
export const HEAVYWEIGHT_STANCE = {
  leadFootX: 0.3,
  rearFootX: -0.4,
  pelvisM: 0.725,
  lean: -14,
  // Owner, 12/11/2026: "looking upwards constantly": the head now only partly offsets the lean, so
  // it sits on the spine's line and faces forward, never thrown back.
  head: 9,
  breathHz: 0.55,
  breathM: 0.012,
  guardLow: 0.45,
} as const;

/** Movement style: the stance, walk and run a fighter's Animation Profile picks (via its Idle clip). */
export type IdleStyle =
  | 'boxer'
  | 'taekwondo'
  | 'heavyweight'
  | 'mage'
  | 'stalker'
  | 'samurai'
  | 'karate'
  | 'aerial'
  | 'pyro'
  | 'psychic'
  | 'sorcerer'
  | 'elder'
  | 'mechanic'
  | 'sonic'
  | 'temporal'
  | 'crystal'
  | 'calligrapher'
  | 'fourarm'
  | 'magician'
  | 'storm'
  | 'vampire'
  | 'silat'
  | 'gunslinger'
  | 'crawler'
  | 'bruiser'
  | 'rotting'
  | 'kungfu'
  | 'cheer'
  | 'tide'
  | 'prowl'
  | 'looming'
  | 'reacher'
  | 'acupuncture'
  | 'hunter'
  | 'rift';

/** The movement style for an Idle clip id (`proc.idle.<style>`); anything else is the boxer default. */
export function idleStyleFor(clipId: string | undefined): IdleStyle {
  if (clipId === 'proc.idle.taekwondo') return 'taekwondo';
  if (clipId === 'proc.idle.heavyweight') return 'heavyweight';
  if (clipId === 'proc.idle.mage') return 'mage';
  if (clipId === 'proc.idle.stalker') return 'stalker';
  if (clipId === 'proc.idle.samurai') return 'samurai';
  if (clipId === 'proc.idle.karate') return 'karate';
  if (clipId === 'proc.idle.aerial') return 'aerial';
  if (clipId === 'proc.idle.pyro') return 'pyro';
  if (clipId === 'proc.idle.psychic') return 'psychic';
  if (clipId === 'proc.idle.sorcerer') return 'sorcerer';
  if (clipId === 'proc.idle.elder') return 'elder';
  if (clipId === 'proc.idle.mechanic') return 'mechanic';
  if (clipId === 'proc.idle.sonic') return 'sonic';
  if (clipId === 'proc.idle.temporal') return 'temporal';
  if (clipId === 'proc.idle.crystal') return 'crystal';
  if (clipId === 'proc.idle.calligrapher') return 'calligrapher';
  if (clipId === 'proc.idle.magician') return 'magician';
  if (clipId === 'proc.idle.fourarm') return 'fourarm';
  if (clipId === 'proc.idle.storm') return 'storm';
  if (clipId === 'proc.idle.vampire') return 'vampire';
  if (clipId === 'proc.idle.silat') return 'silat';
  if (clipId === 'proc.idle.gunslinger') return 'gunslinger';
  if (clipId === 'proc.idle.crawler') return 'crawler';
  if (clipId === 'proc.idle.bruiser') return 'bruiser';
  if (clipId === 'proc.idle.rotting') return 'rotting';
  if (clipId === 'proc.idle.kungfu') return 'kungfu';
  if (clipId === 'proc.idle.cheer') return 'cheer';
  if (clipId === 'proc.idle.tide') return 'tide';
  if (clipId === 'proc.idle.prowl') return 'prowl';
  if (clipId === 'proc.idle.looming') return 'looming';
  if (clipId === 'proc.idle.reacher') return 'reacher';
  if (clipId === 'proc.idle.acupuncture') return 'acupuncture';
  if (clipId === 'proc.idle.hunter') return 'hunter';
  if (clipId === 'proc.idle.rift') return 'rift';
  return 'boxer';
}

/** Idle: planted wide stance with a light bounce on the balls of the feet (1.8 bounces per second). */
/**
 * STALKER (owner, 12/11/2026, Shroud: "a naturally hunched posture, with rounded shoulders, a
 * forward leaning upper body, slightly bent knees and a menacing head position ... avoid making him
 * stand upright"): bent well over the hips, shoulders rolled forward, knees soft, the knife hand low
 * and ready, the free arm hanging loose; he sways slowly side to side and the knife hand twitches.
 */
export const STALKER_STANCE = { lean: -28, pelvisM: 0.7, leadFootX: 0.2, rearFootX: -0.26 } as const;

function stalkerIdle(timeS: number, bones: BoneLengths): Pose {
  const sway = Math.sin(timeS * TAU * 0.4);
  const twitch = Math.max(0, Math.sin(timeS * TAU * 0.23)) ** 12; // now and then the knife hand flicks
  const s = STALKER_STANCE;
  return {
    lean: deg(s.lean + sway * 2),
    head: deg(0),
    armFront: { root: deg(42 + twitch * 22), bend: deg(70 - twitch * 30) },
    armBack: { root: deg(12 + sway * 3), bend: deg(26) },
    legFront: legIk(s.leadFootX, s.pelvisM - 0.01 * sway, bones.thigh, bones.shin),
    legBack: legIk(s.rearFootX, s.pelvisM + 0.01 * sway, bones.thigh, bones.shin),
  };
}

/**
 * SAMURAI (Kenshiro, owner 21/11/2026: a proper samurai stance, the single katana held in both hands with the blade
 * pointing forward): chudan-no-kamae. Upright and calm, the hands together at the belly on the hilt, the blade levelled at
 * the opponent's throat, the front foot ahead and the weight settled between the feet. Nothing bounces; only a slow
 * breath and the blade tip's tiny float. `lowered` (0..1) drops the blade toward the floor: the relaxed gedan carry.
 */
export const SAMURAI_STANCE = { leadFootX: 0.36, rearFootX: -0.4, pelvisM: 0.64, lean: -3, head: 2 } as const;

function samuraiIdle(timeS: number, bones: BoneLengths, lowered = 0): Pose {
  const s = SAMURAI_STANCE;
  const breath = 0.5 + 0.5 * Math.sin(timeS * TAU * 0.3);
  const float = Math.sin(timeS * TAU * 0.5) * 0.008;
  return {
    lean: deg(s.lean + breath * 0.8),
    head: deg(s.head),
    // The lead hand at the belly, in front of the body; the rear hand is placed on the hilt by the view.
    armFront: armIk(0.7 - lowered * 0.2, 0.14 + lowered * 0.5 + float, bones.upperArm, bones.foreArm),
    armBack: armIk(0.5, 0.22, bones.upperArm, bones.foreArm),
    legFront: legIk(s.leadFootX, s.pelvisM - breath * 0.006, bones.thigh, bones.shin),
    legBack: legIk(s.rearFootX, s.pelvisM - breath * 0.006, bones.thigh, bones.shin),
  };
}

/**
 * KARATE (Vexoris, a disciplined hard style): a deep, grounded front stance, the lead hand low and forward by the belt, the rear
 * hand raised beside the head with the face clear, hips low and square, no bounce: a slow, controlled breath
 * and a small rock forward and back.
 */
function karateIdle(timeS: number, bones: BoneLengths): Pose {
  const breath = 0.5 + 0.5 * Math.sin(timeS * TAU * 0.4);
  const rock = Math.sin(timeS * TAU * 0.25) * 0.012;
  return {
    lean: deg(-5 + breath * 1),
    head: deg(5),
    // The front hand low and forward by the belt, the back hand raised beside the temple: the face stays clear (owner, 21/11/2026).
    armFront: { root: deg(44 + breath * 1.5), bend: deg(26) },
    armBack: { root: deg(104 + breath * 2), bend: deg(70) },
    legFront: legIk(0.42 + rock, 0.6 - breath * 0.008, bones.thigh, bones.shin),
    legBack: legIk(-0.36 + rock, 0.6 - breath * 0.008, bones.thigh, bones.shin),
  };
}

/**
 * AERIAL (Aerion): weightless and tall, almost on his toes, the legs long and close, the rear foot trailing, the arms
 * held a little out from the body like wings settling, the head high; he drifts gently up and down and side to side.
 */
function aerialIdle(timeS: number, bones: BoneLengths): Pose {
  const drift = Math.sin(timeS * TAU * 0.55);
  const sway = Math.sin(timeS * TAU * 0.27);
  const legs = bones.thigh + bones.shin;
  return {
    lean: deg(-2 + sway * 1.5),
    head: deg(-3),
    armFront: { root: deg(58 + drift * 3), bend: deg(14) },
    armBack: { root: deg(-54 - drift * 3), bend: deg(12) },
    legFront: legIk(0.12 + sway * 0.015, legs * 0.97 + drift * 0.01, bones.thigh, bones.shin),
    legBack: legIk(-0.22, legs * 0.97 + drift * 0.01 - 0.07, bones.thigh, bones.shin),
  };
}

/**
 * PYRO (Inferno): a restless, bouncy stance, quicker than any other: the weight flicking from foot to foot, both hands
 * low and open at the sides like they are holding heat, palms forward, the chin up and the shoulders rolling.
 */
function pyroIdle(timeS: number, bones: BoneLengths): Pose {
  const hop = 0.5 + 0.5 * Math.sin(timeS * TAU * 3);
  const shift = Math.sin(timeS * TAU * 1.5);
  return {
    lean: deg(-6 + shift * 2),
    head: deg(12),
    armFront: { root: deg(62 + hop * 6), bend: deg(54) },
    armBack: { root: deg(30 - hop * 4), bend: deg(64) },
    legFront: legIk(0.24 + shift * 0.03, 0.69 - hop * 0.045, bones.thigh, bones.shin),
    legBack: legIk(-0.32 - shift * 0.03, 0.69 - hop * 0.045, bones.thigh, bones.shin),
  };
}

/**
 * PSYCHIC (Psion): levitating calm. The legs hang loose and slightly crossed under him (the skin lifts him off the floor),
 * the arms rest a little out from the body with the palms turned forward and open, the head tilted down as if listening.
 * He drifts on a slow breath and sways side to side.
 */
function psychicIdle(timeS: number, bones: BoneLengths): Pose {
  const drift = Math.sin(timeS * TAU * 0.4);
  const sway = Math.sin(timeS * TAU * 0.22);
  const legs = bones.thigh + bones.shin;
  return {
    lean: deg(-1 + sway * 1.5),
    head: deg(8),
    // Floating: the legs hang loose and a little bent under him, well short of the floor (the render lift adds the gap), the
    // hands raised and open in front as if holding something up.
    armFront: { root: deg(74 + drift * 4), bend: deg(30) },
    armBack: { root: deg(52 - drift * 4), bend: deg(38) },
    legFront: legIk(0.05 + sway * 0.02, legs * 0.8 + drift * 0.012, bones.thigh, bones.shin),
    legBack: legIk(-0.1 - sway * 0.02, legs * 0.74 + drift * 0.012, bones.thigh, bones.shin),
  };
}

/**
 * MECHANIC (Geargrind): a braced, workmanlike stance, the feet planted wide, the weight low, the machine arm held up and
 * forward ready to fire and the human hand tucked back; the shoulders tick with a slow hydraulic pulse.
 */
function mechanicIdle(timeS: number, bones: BoneLengths): Pose {
  const pulse = 0.5 + 0.5 * Math.sin(timeS * TAU * 0.7);
  const tick = Math.sin(timeS * TAU * 2.2) * 0.4;
  const legs = bones.thigh + bones.shin;
  return {
    lean: deg(-2 + pulse * 1.0),
    head: deg(0),
    // The machine arm out straight in front like a gun barrel, the other hand on his hip, the feet planted wide and straight.
    armFront: { root: deg(88 + pulse * 2 + tick), bend: deg(14) },
    armBack: { root: deg(-26 - pulse * 2), bend: deg(112) },
    legFront: legIk(0.24, legs * 0.97 - pulse * 0.01, bones.thigh, bones.shin),
    legBack: legIk(-0.3, legs * 0.97 - pulse * 0.01, bones.thigh, bones.shin),
  };
}

/**
 * SONIC (Reson): he stands on the beat. The weight rocks from foot to foot twice a second, the shoulders and chest pulse with
 * it, and both gauntlets are held up in front of the chest, forearms vertical, the rings facing the opponent.
 */
function sonicIdle(timeS: number, bones: BoneLengths): Pose {
  const beat = Math.sin(timeS * TAU * 1.0);
  const pulse = 0.5 + 0.5 * Math.sin(timeS * TAU * 2.0);
  const legs = bones.thigh + bones.shin;
  return {
    // Leaning back on the rear leg like a DJ, the front foot out and tapping, one gauntlet thrust out toward the opponent, the
    // other hand up at the ear.
    lean: deg(4 + beat * 1.2),
    head: deg(-4 + beat * 1.0),
    armFront: { root: deg(84 + pulse * 4), bend: deg(12) },
    armBack: { root: deg(140 - pulse * 3), bend: deg(122) },
    legFront: legIk(0.36 + beat * 0.02, legs * 0.97 - pulse * 0.02, bones.thigh, bones.shin),
    legBack: legIk(-0.1 + beat * 0.02, legs * 0.88 - (1 - pulse) * 0.014, bones.thigh, bones.shin),
  };
}

/**
 * GUNSLINGER (Gunsmith): a loose, confident duellist's stance. Weight on the back foot, the chest turned a little, both pistols aimed at the opponent: one arm
 * out straight, the other bent close to the waist, barrels forward, and a lazy sway as if listening for the other man's hand to move.
 */
function gunslingerIdle(timeS: number, bones: BoneLengths): Pose {
  const sway = Math.sin(timeS * TAU * 0.3);
  const breath = 0.5 + 0.5 * Math.sin(timeS * TAU * 0.5);
  const legs = bones.thigh + bones.shin;
  return {
    lean: deg(-3 + sway * 1.2),
    head: deg(2),
    // Both pistols aimed at the opponent (owner, 26/11/2026): one arm out straight at shoulder height, the other bent with the elbow in and
    // the hand close to the waist, its gun pointing forward.
    armFront: { root: deg(96 + breath * 2), bend: deg(4) },
    armBack: { root: deg(16 - breath * 2), bend: deg(94) },
    legFront: legIk(0.32 + sway * 0.015, legs * 0.93, bones.thigh, bones.shin),
    legBack: legIk(-0.28 - sway * 0.015, legs * 0.94 - breath * 0.006, bones.thigh, bones.shin),
  };
}

/**
 * CRAWLER (Kamaw, owner 26/11/2026; a silat fighter, so this is his low, wide kuda-kuda): Shroud's hunched predator posture, but lower and wider. The knees are deeply bent with the feet planted
 * far apart, the chest leans forward over them, the sickle hand held ready at the waist and the free hand hanging forward for balance.
 * (The select-screen pose is its own stance and is not affected.) He breathes slowly, shifts his weight and now and then flicks the sickle.
 */
export const CRAWLER_STANCE = { lean: -36, pelvisM: 0.5, leadFootX: 0.3, rearFootX: -0.36 } as const;

function crawlerIdle(timeS: number, bones: BoneLengths): Pose {
  const sway = Math.sin(timeS * TAU * 0.4);
  const breath = 0.5 + 0.5 * Math.sin(timeS * TAU * 0.35);
  const twitch = Math.max(0, Math.sin(timeS * TAU * 0.27)) ** 12;
  const s = CRAWLER_STANCE;
  return {
    lean: deg(s.lean + sway * 2 - breath * 1.2),
    head: deg(0),
    armFront: armIk(0.36 + twitch * 0.06, 0.5 - twitch * 0.1, bones.upperArm, bones.foreArm),
    armBack: armIk(0.12 + sway * 0.03, 0.54, bones.upperArm, bones.foreArm),
    legFront: legIk(s.leadFootX + sway * 0.015, s.pelvisM - 0.01 * breath, bones.thigh, bones.shin),
    legBack: legIk(s.rearFootX - sway * 0.015, s.pelvisM + 0.01 * breath, bones.thigh, bones.shin),
  };
}

/** The predator's gait: wide, quick steps low to the ground, the body leaning further forward as he speeds up, the sickle hand held ready. */
function crawlerGait(phase: number, bones: BoneLengths, k: number, run: boolean): Pose {
  return gaitPose(phase, bones, {
    pelvisM: run ? 0.52 : 0.5,
    bob: run ? 0.035 : 0.015,
    leadX: run ? 0.34 : 0.28,
    rearX: run ? -0.38 : -0.32,
    reach: (run ? 0.42 : 0.26) * k,
    lift: run ? 0.2 : 0.09,
    lean: run ? -46 : -36,
    sway: run ? 3 : 2,
    head: 0,
    arms: run
      ? { lead: { x: 0.3, y: 0.5 }, rear: { x: 0.08, y: 0.56 }, swingX: 0.2, swingY: 0.08 }
      : { lead: { x: 0.36, y: 0.5 }, rear: { x: 0.1, y: 0.54 }, swingX: 0.1, swingY: 0.04 },
  });
}

/**
 * STORM (Voltar): a living lightning bolt at rest. Weight on the balls of the feet, leaning into the fight, both hands loose and ready at
 * chest height, and a fine, fast tremor through the body as if the next flash were already building.
 */
function stormIdle(timeS: number, bones: BoneLengths): Pose {
  const buzz = Math.sin(timeS * TAU * 9);
  const bounce = Math.sin(timeS * TAU * 1.6);
  const legs = bones.thigh + bones.shin;
  // Wing Chun (owner, 26/11/2026): a narrow, knees-in stance with the weight centred, the lead hand up on the centreline (a bong sao guard),
  // the rear hand tucked behind it (wu sao), elbows low and in, and the fine tremor of stored lightning running through it all.
  return {
    lean: deg(-6 + bounce * 0.6 + buzz * 0.35),
    head: deg(3 + buzz * 0.3),
    armFront: { root: deg(74 + bounce * 2 + buzz * 1.2), bend: deg(78) },
    armBack: { root: deg(52 - bounce * 2 - buzz * 1.2), bend: deg(108) },
    legFront: legIk(0.2 + bounce * 0.012, legs * 0.88 - Math.abs(bounce) * 0.012, bones.thigh, bones.shin),
    legBack: legIk(-0.14 - bounce * 0.012, legs * 0.88, bones.thigh, bones.shin),
  };
}

/**
 * VAMPIRE (Vesper): upright, elegant and unhurried. The weight rests back on the rear leg, the chest lifted and the head level and slightly raised, the lead hand
 * held up at the shoulder with the claws open, the cape hand low and trailing; he sways slowly like a man at ease.
 */
function vampireIdle(timeS: number, bones: BoneLengths): Pose {
  const sway = Math.sin(timeS * TAU * 0.35);
  const breath = Math.sin(timeS * TAU * 0.9);
  const legs = bones.thigh + bones.shin;
  return {
    lean: deg(-3 + sway * 1.4 + breath * 0.5),
    head: deg(5 + sway * 1.2),
    armFront: { root: deg(78 + breath * 2), bend: deg(70) },
    armBack: { root: deg(14 - sway * 3), bend: deg(30) },
    legFront: legIk(0.18 + sway * 0.02, legs * 0.95, bones.thigh, bones.shin),
    legBack: legIk(-0.16 - sway * 0.02, legs * 0.97, bones.thigh, bones.shin),
  };
}

/**
 * SILAT (Rawa): a low, wide, balanced Silat stance. The knees are deeply bent and the weight sunk, rocking slowly from leg to leg; the sabit hand held low and forward,
 * the rear hand open at the chest as a guard; the head level and watchful.
 */
function silatIdle(timeS: number, bones: BoneLengths): Pose {
  const rock = Math.sin(timeS * TAU * 0.55);
  const breath = Math.sin(timeS * TAU * 1.1);
  const legs = bones.thigh + bones.shin;
  return {
    lean: deg(-9 + rock * 1.5 + breath * 0.6),
    head: deg(4 + rock * 1.0),
    armFront: { root: deg(54 + breath * 2), bend: deg(96) },
    armBack: { root: deg(60 - rock * 4), bend: deg(120) },
    legFront: legIk(0.3 + rock * 0.03, legs * 0.8 - Math.abs(rock) * 0.012, bones.thigh, bones.shin),
    legBack: legIk(-0.26 + rock * 0.03, legs * 0.82, bones.thigh, bones.shin),
  };
}

/**
 * TEMPORAL (Chronos): measured and exact, like a pendulum. The weight swings slowly from one foot to the other and back
 * (one beat every 2 s), the temporal device arm held up and out in front, the other arm folded behind, the head level
 * and still.
 */
function temporalIdle(timeS: number, bones: BoneLengths): Pose {
  const swing = Math.sin(timeS * TAU * 0.5);
  const tick = Math.round(timeS * 4) % 2 === 0 ? 1 : 0; // the small, exact flick of a ticking dial
  const legs = bones.thigh + bones.shin;
  return {
    // Standing tall with the feet together, the dial arm held across the chest as if reading a watch, the other hand clasped
    // behind the back, the head bowed to the dial; he sways like a pendulum.
    lean: deg(swing * 1.2),
    head: deg(1),
    armFront: { root: deg(28 + tick * 1.5), bend: deg(112) },
    armBack: { root: deg(-36), bend: deg(18) },
    legFront: legIk(0.07 + swing * 0.03, legs * 0.99, bones.thigh, bones.shin),
    legBack: legIk(-0.08 + swing * 0.03, legs * 0.99, bones.thigh, bones.shin),
  };
}

/**
 * CRYSTAL (Prismor): broad and immovable like a monument. The feet wide and planted, the chest out, the head high under the
 * crown; the oversized crystal arm hangs heavy and a little forward, the other hand loosely open, flexing now and then as if
 * a blade were about to grow out of it. He barely moves; the weight shifts slowly from one foot to the other.
 */
function crystalIdle(timeS: number, bones: BoneLengths): Pose {
  const breath = 0.5 + 0.5 * Math.sin(timeS * TAU * 0.3);
  const shift = Math.sin(timeS * TAU * 0.12);
  const flex = Math.max(0, Math.sin(timeS * TAU * 0.35)) ** 3;
  const legs = bones.thigh + bones.shin;
  return {
    lean: deg(-1 + shift * 1.2),
    head: deg(-3),
    armFront: { root: deg(38 + breath * 2), bend: deg(18) },
    armBack: { root: deg(-14 + flex * 14), bend: deg(36 + flex * 22) },
    legFront: legIk(0.26 + shift * 0.02, legs * 0.96 - breath * 0.008, bones.thigh, bones.shin),
    legBack: legIk(-0.3 - shift * 0.02, legs * 0.96 - breath * 0.008, bones.thigh, bones.shin),
  };
}

/**
 * CALLIGRAPHER (Inkmaster): upright and composed, like a painter before a fresh page. The brush hand hangs low and a little forward with
 * the bristles tilted up, and now and then it writes a small, slow stroke in the air; the other hand rests near the waist. A slow
 * sway, as if breathing with the brush.
 */
function calligrapherIdle(timeS: number, bones: BoneLengths): Pose {
  const breath = 0.5 + 0.5 * Math.sin(timeS * TAU * 0.28);
  const sway = Math.sin(timeS * TAU * 0.14);
  const stroke = Math.max(0, Math.sin(timeS * TAU * 0.2)) ** 2;
  const legs = bones.thigh + bones.shin;
  // Kung fu (owner, 26/11/2026): a low bow stance with the weight settling over the front leg, the brush hand extended low like a guard, the
  // free hand held up in an open palm near the chin, shifting a little as if flowing between forms.
  return {
    lean: deg(-7 + sway * 1.5),
    head: deg(4 + stroke * 3),
    armFront: { root: deg(52 + stroke * 14 + breath * 2), bend: deg(34 - stroke * 10) },
    armBack: { root: deg(82 + sway * 4), bend: deg(104 + breath * 3) },
    legFront: legIk(0.42 + sway * 0.02, legs * 0.76 - breath * 0.01, bones.thigh, bones.shin),
    legBack: legIk(-0.46 - sway * 0.02, legs * 0.78 - breath * 0.01, bones.thigh, bones.shin),
  };
}

/**
 * MAGICIAN (Magix): the showman's stance. Weight on the back foot with the front toe tapping, the wand arm raised and flicking small
 * circles in the air as if about to conjure, the other hand tucked behind the back, the head tilted with a knowing air.
 */
function magicianIdle(timeS: number, bones: BoneLengths): Pose {
  const flick = Math.sin(timeS * TAU * 0.9);
  const sway = Math.sin(timeS * TAU * 0.25);
  const tap = Math.max(0, Math.sin(timeS * TAU * 1.5));
  const legs = bones.thigh + bones.shin;
  return {
    lean: deg(-3 + sway * 1.5),
    head: deg(5 + sway * 2),
    armFront: { root: deg(78 + flick * 6), bend: deg(58 + flick * 10) },
    armBack: { root: deg(-26 + sway * 3), bend: deg(104) },
    legFront: legIk(0.3 + tap * 0.04, legs * 0.93 - tap * 0.012, bones.thigh, bones.shin),
    legBack: legIk(-0.24 - sway * 0.01, legs * 0.88, bones.thigh, bones.shin),
  };
}

/**
 * FOUR ARM GAIT (Bohemeth): the base walk or run with the four arms coordinated. Upper and lower arms on the same side swing in
 * opposite directions (the near upper arm with the far lower arm), so the four read as two crossing pairs and never overlap; the
 * torso rolls and bobs against the steps with a lean that grows with effort (`effort` 0 = a walk, 1 = a full sprint), and the
 * shoulders drive forward on each footfall.
 */
function fourArmGait(base: Pose, phase: number, effort: number): Pose {
  const s = Math.sin(phase * TAU);
  const c = Math.cos(phase * TAU);
  const wide = 1 + effort * 0.6;
  return {
    ...base,
    lean: base.lean - deg(3 + effort * 7) + deg(s * (1.4 + effort * 1.8)),
    head: base.head + deg(-s * 1.5),
    armFront: {
      root: base.armFront.root + deg(s * 8 * wide) + deg(effort * 10),
      bend: base.armFront.bend - deg(effort * 12),
    },
    armBack: { root: base.armBack.root - deg(s * 8 * wide), bend: base.armBack.bend },
    armFront2: { root: deg(36 - s * 34 * wide - effort * 6), bend: deg(56 + effort * 22 - Math.abs(c) * 10) },
    armBack2: { root: deg(8 + s * 34 * wide), bend: deg(44 + effort * 20 + Math.abs(c) * 8) },
  };
}

/**
 * FOUR ARM (Bohemeth): a wide, planted brawler's stance with a slow, heavy breath. The upper fists are held up in front of the face,
 * the lower pair hangs low and forward at the hips, and the weight rocks gently from foot to foot; the lower hands flex in turn.
 */
function fourArmIdle(timeS: number, bones: BoneLengths): Pose {
  const breath = 0.5 + 0.5 * Math.sin(timeS * TAU * 0.45);
  const shift = Math.sin(timeS * TAU * 0.2);
  const roll = Math.sin(timeS * TAU * 0.3 + 1);
  const flex = Math.max(0, Math.sin(timeS * TAU * 0.35)) ** 2;
  const legs = bones.thigh + bones.shin;
  return {
    // Low and forward like a bull about to move: the shoulders rolling slowly, the head down and level, the weight shifting.
    lean: deg(-9 + breath * 1.4 + shift * 1.4),
    head: deg(5 + roll * 1.5),
    // The upper pair held up and a little back, the lower pair low and a little forward, flexing in turn so the four arms never overlap.
    armFront: { root: deg(76 + breath * 4 + roll * 3), bend: deg(82 - flex * 6) },
    armBack: { root: deg(-68 + breath * 3 - roll * 3), bend: deg(92) },
    armFront2: { root: deg(52 + flex * 10 + roll * 2), bend: deg(58 + flex * 14) },
    armBack2: { root: deg(-14 - flex * 6 - roll * 2), bend: deg(50 + flex * 6) },
    legFront: legIk(0.4 + shift * 0.03, legs * 0.9 - breath * 0.014, bones.thigh, bones.shin),
    legBack: legIk(-0.38 - shift * 0.03, legs * 0.9 - (1 - breath) * 0.014, bones.thigh, bones.shin),
  };
}

/**
 * PROWL (Gutrot's Ripper, owner 10/12/2026: "on fours like an animal"): the body nearly level, both hands planted on the ground ahead of it and the
 * knees bent under the hips, like a beast ready to spring. The head is held up to look at its prey.
 */
export const PROWL_STANCE = { lean: -76, pelvisM: 0.46, leadFootX: 0.08, rearFootX: -0.1, headDeg: 58 } as const;

function prowlIdle(timeS: number, bones: BoneLengths): Pose {
  const sway = Math.sin(timeS * TAU * 0.45);
  const breath = 0.5 + 0.5 * Math.sin(timeS * TAU * 0.6);
  const s = PROWL_STANCE;
  return {
    lean: deg(s.lean + sway * 1.5 - breath * 1.5),
    head: deg(s.headDeg + sway * 3),
    armFront: armIk(0.5 + sway * 0.02, 0.12, bones.upperArm, bones.foreArm),
    armBack: armIk(0.4 - sway * 0.02, 0.1, bones.upperArm, bones.foreArm),
    legFront: legIk(s.leadFootX, s.pelvisM - 0.01 * breath, bones.thigh, bones.shin),
    legBack: legIk(s.rearFootX, s.pelvisM + 0.01 * breath, bones.thigh, bones.shin),
  };
}

/** The four-legged lope: hands and feet reaching out and pulling in turn, the back rising and falling with each bound. */
function prowlGait(phase: number, bones: BoneLengths, k: number, run: boolean): Pose {
  return gaitPose(phase, bones, {
    pelvisM: run ? 0.42 : 0.44,
    bob: run ? 0.04 : 0.02,
    leadX: run ? 0.3 : 0.14,
    rearX: run ? -0.3 : -0.24,
    reach: (run ? 0.4 : 0.22) * k,
    lift: run ? 0.16 : 0.07,
    lean: run ? -80 : -76,
    sway: 2,
    head: PROWL_STANCE.headDeg,
    arms: {
      lead: { x: 0.52, y: 0.12 },
      rear: { x: 0.36, y: 0.1 },
      swingX: run ? 0.16 : 0.1,
      swingY: run ? 0.08 : 0.05,
    },
  });
}

/**
 * LOOMING (Ink Monster, owner 25/12/2026: "make its stance look intimidating and not blocking"): a wide, low stance bearing down on its prey, one claw raised to
 * strike and the other hanging open and ready. Neither arm guards the face.
 */
export const LOOMING_STANCE = { lean: -20, pelvisM: 0.7, leadFootX: 0.32, rearFootX: -0.3 } as const;

function loomingIdle(timeS: number, bones: BoneLengths): Pose {
  const sway = Math.sin(timeS * TAU * 0.3);
  const breath = 0.5 + 0.5 * Math.sin(timeS * TAU * 0.4);
  const s = LOOMING_STANCE;
  return {
    lean: deg(s.lean + sway * 2 + breath * 3),
    head: deg(6 + sway * 3),
    armFront: armIk(0.12 + sway * 0.03, 0.46 - breath * 0.02, bones.upperArm, bones.foreArm),
    armBack: armIk(0.4 + sway * 0.03, -0.24 - breath * 0.03, bones.upperArm, bones.foreArm),
    legFront: legIk(s.leadFootX, s.pelvisM - 0.012 * breath, bones.thigh, bones.shin),
    legBack: legIk(s.rearFootX, s.pelvisM + 0.012 * breath, bones.thigh, bones.shin),
  };
}

/** Its stalk and its charge: heavy steps, the claws still out as it comes. */
function loomingGait(phase: number, bones: BoneLengths, k: number, run: boolean): Pose {
  return gaitPose(phase, bones, {
    pelvisM: run ? 0.68 : 0.72,
    bob: run ? 0.04 : 0.02,
    leadX: 0.08,
    rearX: -0.08,
    reach: (run ? 0.42 : 0.28) * k,
    lift: run ? 0.18 : 0.09,
    lean: run ? -34 : -22,
    sway: 4,
    head: run ? 14 : 6,
    arms: { lead: { x: 0.14, y: 0.42 }, rear: { x: 0.38, y: -0.14 }, swingX: run ? 0.16 : 0.1, swingY: 0.06 },
    plant: 0.03,
  });
}

/**
 * ROTTING (Gutrot, owner 10/12/2026): a huge dead weight. Hunched far forward over a heavy belly, the arms hanging almost to the knees, the feet wide and
 * planted; nothing bounces. A slow, wet breath lifts the shoulders and the head lolls.
 */
export const ROTTING_STANCE = { lean: -7, pelvisM: 0.76, leadFootX: 0.24, rearFootX: -0.26 } as const;

function rottingIdle(timeS: number, bones: BoneLengths): Pose {
  const sway = Math.sin(timeS * TAU * 0.25);
  const breath = 0.5 + 0.5 * Math.sin(timeS * TAU * 0.3);
  const s = ROTTING_STANCE;
  return {
    lean: deg(s.lean + sway * 1.5 - breath * 1.5),
    head: deg(3 + sway * 3),
    armFront: armIk(0.3 + sway * 0.02, 0.62 - breath * 0.012, bones.upperArm, bones.foreArm),
    armBack: armIk(0.04 - sway * 0.02, 0.64 - breath * 0.01, bones.upperArm, bones.foreArm),
    legFront: legIk(s.leadFootX, s.pelvisM - 0.008 * breath, bones.thigh, bones.shin),
    legBack: legIk(s.rearFootX, s.pelvisM + 0.008 * breath, bones.thigh, bones.shin),
  };
}

/**
 * KUNG FU (Brock, owner 12/12/2026: a kung-fu fighting stance, natural combat movement, arms slightly bent, knees bent only in the stance): a low, balanced bow
 * stance with the lead foot well forward and the rear foot braced behind it, the lead hand an open palm held out at chest height, the rear hand drawn guard-close
 * at the ribs, the chest turned a little to the foe. He breathes, rocks his weight between the feet and lets the lead palm drift like a man reading his opponent.
 */
export const KUNGFU_STANCE = { lean: -7, pelvisM: 0.7, leadFootX: 0.34, rearFootX: -0.3 } as const;

function kungfuIdle(timeS: number, bones: BoneLengths): Pose {
  const rock = Math.sin(timeS * TAU * 0.33); // the weight rocking from the rear foot to the lead
  const breath = 0.5 + 0.5 * Math.sin(timeS * TAU * 0.42);
  const drift = Math.sin(timeS * TAU * 0.55 + 0.8); // the open palm's slow wave
  const s = KUNGFU_STANCE;
  return {
    lean: deg(s.lean + rock * 1.6),
    head: deg(3 - rock * 1.5),
    // The lead arm reaches out, elbow soft; the rear hand sits guard-close at the chest, forearm up, never over the face.
    armFront: { root: deg(62 + drift * 4 + breath * 1.5), bend: deg(34 + drift * 5) },
    armBack: { root: deg(34 + breath * 2), bend: deg(106 - drift * 3) },
    legFront: legIk(
      s.leadFootX + rock * 0.02,
      s.pelvisM - 0.012 * Math.max(0, rock) - 0.004 * breath,
      bones.thigh,
      bones.shin,
    ),
    legBack: legIk(
      s.rearFootX + rock * 0.02,
      s.pelvisM - 0.012 * Math.max(0, -rock) - 0.004 * breath,
      bones.thigh,
      bones.shin,
    ),
  };
}

/**
 * CHEER (Crazella, owner 11/12/2026): a cheerleader's ready stance. Up on the balls of the feet, feet apart, a pompom held high in each hand in a bright V, the chest
 * lifted; she bounces on the spot to a beat and the pompoms shake. Nothing like a fighter's guard: it reads as pep first and danger second.
 */
export const CHEER_STANCE = { lean: -2, pelvisM: 0.8, leadFootX: 0.26, rearFootX: -0.2 } as const;

function cheerIdle(timeS: number, bones: BoneLengths): Pose {
  const beat = Math.sin(timeS * TAU * 1.4); // the bounce
  const shake = Math.sin(timeS * TAU * 3.1 + 0.6); // the pompoms trembling
  const s = CHEER_STANCE;
  const down = 0.016 * (0.5 - 0.5 * beat);
  return {
    lean: deg(s.lean + beat * 0.8),
    head: deg(2 + Math.sin(timeS * TAU * 0.7) * 3),
    armFront: { root: deg(150 + shake * 5), bend: deg(30 + shake * 6) },
    armBack: { root: deg(140 - shake * 5), bend: deg(36 - shake * 6) },
    legFront: legIk(s.leadFootX, s.pelvisM - down, bones.thigh, bones.shin),
    legBack: legIk(s.rearFootX, s.pelvisM - down - 0.006, bones.thigh, bones.shin),
  };
}

/** Cheer walk: a perky bounce on every step, the arms pumping high with the pompoms. */
function cheerWalkPose(phase: number, bones: BoneLengths, k = 1): Pose {
  return gaitPose(phase, bones, {
    pelvisM: 0.8,
    bob: 0.03,
    leadX: 0.17,
    rearX: -0.19,
    reach: 0.2 * k,
    lift: 0.07,
    lean: -3,
    sway: 4,
    head: 2,
    arms: { lead: { x: 0.2, y: 0.9 }, rear: { x: 0.04, y: 0.86 }, swingX: 0.1, swingY: 0.1 },
  });
}

/** Cheer run: a bouncy sprint, the knees lifting high and the pompoms pumping overhead. */
const CHEER_RUN: RunStyle = {
  pelvisM: 0.74,
  bob: 0.05,
  reachM: 0.34,
  pushM: 0.34,
  stance: 0.4,
  swingLiftM: 0.46,
  lean: -8,
  drive: 3,
  head: 3,
  pumpFront: { shoulder: 120, elbow: 70 },
  pumpBack: { shoulder: 70, elbow: 80 },
};

/**
 * ACUPUNCTURE (Dr. Puncture, owner 21/12/2026): a crouched, agile poke stance. The front leg is long and set well forward, ready to lunge; the back leg is bent
 * low under the hips; the body leans forward over the front foot. The near arm reaches toward the opponent with the first two fingers together (drawn by the
 * `needle-fingers` held item) aimed at the chest, the far hand is drawn back by the ribs, ready. Nothing bounces: a slow breath and a tiny searching drift of the
 * fingertips, as if looking for a pressure point.
 */
export const ACUPUNCTURE_STANCE = { lean: -13, pelvisM: 0.61, leadFootX: 0.47, rearFootX: -0.2, head: 5 } as const;

/**
 * SORCERER (owner, 24/12/2026): upright and still under the cloak, feet close, the near hand held out palm-up at chest height as if carrying a light, the
 * far arm hanging. Only a slow breath moves him, and the held hand lifts and settles.
 */
function sorcererIdle(timeS: number, bones: BoneLengths): Pose {
  const breath = Math.sin(timeS * TAU * 0.24);
  const lift = Math.sin(timeS * TAU * 0.4 + 0.7);
  return {
    lean: deg(-2 + breath * 0.8),
    head: deg(5 + breath),
    armFront: { root: deg(46 + lift * 4), bend: deg(70 - lift * 5) },
    armBack: { root: deg(-8 + breath * 2), bend: deg(14) },
    legFront: legIk(0.15, 0.84 - breath * 0.005, bones.thigh, bones.shin),
    legBack: legIk(-0.13, 0.84 - breath * 0.005, bones.thigh, bones.shin),
  };
}

/** MIMIC as himself (owner brief 24/12/2026): weight on bent knees, the near hand out on his stick, a slow, slightly unsteady breath. */
function elderIdle(timeS: number, bones: BoneLengths): Pose {
  const breath = Math.sin(timeS * TAU * 0.22);
  const tremble = Math.sin(timeS * TAU * 1.7) * Math.sin(timeS * TAU * 0.13);
  return {
    lean: deg(-11 + breath * 1.2),
    head: deg(11 + breath),
    // Both hands, one over the other, on the head of the staff planted before him.
    armFront: armIk(0.33 + tremble * 0.004, 0.4 + breath * 0.006, bones.upperArm, bones.foreArm),
    armBack: armIk(0.36 + tremble * 0.004, 0.37 + breath * 0.006, bones.upperArm, bones.foreArm),
    legFront: legIk(0.2, 0.78 - breath * 0.006, bones.thigh, bones.shin),
    legBack: legIk(-0.17, 0.78 - breath * 0.006, bones.thigh, bones.shin),
  };
}

function acupunctureIdle(timeS: number, bones: BoneLengths): Pose {
  const s = ACUPUNCTURE_STANCE;
  const breath = Math.sin(timeS * TAU * 0.35);
  const probe = Math.sin(timeS * TAU * 0.9);
  const seek = Math.sin(timeS * TAU * 0.27 + 0.8);
  return {
    lean: deg(s.lean + breath * 0.8),
    head: deg(s.head + seek * 1.5),
    // Near arm reaching out and a little up at the chest, nearly straight; the far hand cocked back by the ribs.
    armFront: { root: deg(84 + probe * 1.6 + seek * 2), bend: deg(10 + probe * 1.2) },
    armBack: { root: deg(28 + breath * 2), bend: deg(104) },
    legFront: legIk(s.leadFootX + seek * 0.006, s.pelvisM - breath * 0.004, bones.thigh, bones.shin),
    legBack: legIk(s.rearFootX - seek * 0.006, s.pelvisM - breath * 0.004 - 0.004, bones.thigh, bones.shin),
  };
}

/**
 * HUNTER (Kahrok, owner 21/12/2026): a wide, low, weighted stance: knees bent and apart, the body leaning a little forward over the front foot, the club
 * held across the body in the near hand, the far hand open and low for balance. A slow heavy breath and a patient sway: a hunter who can wait all day.
 */
export const HUNTER_STANCE = { lean: -6, pelvisM: 0.66, leadFootX: 0.46, rearFootX: -0.3, head: 3 } as const;

function hunterIdle(timeS: number, bones: BoneLengths): Pose {
  const s = HUNTER_STANCE;
  const breath = Math.sin(timeS * TAU * 0.3);
  const sway = Math.sin(timeS * TAU * 0.17 + 0.6);
  return {
    lean: deg(s.lean + breath * 1.1),
    head: deg(s.head + sway * 1.5),
    armFront: { root: deg(38 + breath * 2), bend: deg(84 + sway * 3) },
    // Low and a little forward, elbow soft: a folded arm in front of the chest reads end-on from above as a stack of rings (owner, 21/12/2026).
    armBack: { root: deg(22 + breath * 2.5), bend: deg(28 + sway * 2) },
    legFront: legIk(s.leadFootX + sway * 0.008, s.pelvisM - breath * 0.006, bones.thigh, bones.shin),
    legBack: legIk(s.rearFootX - sway * 0.008, s.pelvisM - breath * 0.006 - 0.004, bones.thigh, bones.shin),
  };
}

/** Hunter walk: low, planted and heavy, the club held ready across the body. */
function hunterWalkPose(phase: number, bones: BoneLengths, k = 1): Pose {
  return gaitPose(phase, bones, {
    pelvisM: 0.68,
    bob: 0.024,
    leadX: 0.24,
    rearX: -0.24,
    reach: 0.2 * k,
    lift: 0.05,
    lean: -7,
    sway: 2,
    head: 3,
    arms: { lead: { x: 0.45, y: 0.1 }, rear: { x: 0.2, y: 0.2 }, swingX: 0.05, swingY: 0.04 },
  });
}

/** HUNTER RUN: a heavy loping charge, the club carried forward. */
const HUNTER_RUN: RunStyle = {
  pelvisM: 0.66,
  bob: 0.034,
  reachM: 0.36,
  pushM: 0.36,
  stance: 0.38,
  swingLiftM: 0.34,
  lean: -14,
  drive: 3,
  head: 3,
  pumpFront: { shoulder: 70, elbow: 70 },
  pumpBack: { shoulder: -25, elbow: 80 },
};

/** Acupuncture walk: low, quick and quiet, the body kept leaning over the front foot and the poking hand held out all the way. */
function acupunctureWalkPose(phase: number, bones: BoneLengths, k = 1): Pose {
  return gaitPose(phase, bones, {
    pelvisM: 0.64,
    bob: 0.018,
    leadX: 0.22,
    rearX: -0.22,
    reach: 0.2 * k,
    lift: 0.05,
    lean: -12,
    sway: 1.5,
    head: 4,
    arms: { lead: { x: 0.72, y: 0.2 }, rear: { x: 0.2, y: 0.45 }, swingX: 0.04, swingY: 0.03 },
  });
}

/** ACUPUNCTURE RUN: a low, leaning dash, the poking arm stretched forward like a lance. */
const ACUPUNCTURE_RUN: RunStyle = {
  pelvisM: 0.62,
  bob: 0.03,
  reachM: 0.36,
  pushM: 0.38,
  stance: 0.36,
  swingLiftM: 0.36,
  lean: -22,
  drive: 4,
  head: 4,
  pumpFront: { shoulder: 82, elbow: 14 },
  pumpBack: { shoulder: -30, elbow: 70 },
};

/** Kung-fu walk: upright and light, a flowing step with the knees only softly bent, the lead palm kept out and the rear hand at the guard, the arms bent and quiet. */
function kungfuWalkPose(phase: number, bones: BoneLengths, k = 1): Pose {
  return gaitPose(phase, bones, {
    pelvisM: 0.77,
    bob: 0.02,
    leadX: 0.16,
    rearX: -0.2,
    reach: 0.2 * k,
    lift: 0.06,
    lean: -6,
    sway: 2,
    head: 2,
    arms: { lead: { x: 0.28, y: 0.32 }, rear: { x: 0.14, y: 0.34 }, swingX: 0.05, swingY: 0.03 },
  });
}

/**
 * Riftwalker's walk: he stays in his guard and glides, hips level. Going back he sits onto the rear leg with the lead palm held further out, the steps
 * shorter.
 */
function riftWalkPose(phase: number, bones: BoneLengths, k: number, backwards: boolean): Pose {
  return gaitPose(phase, bones, {
    pelvisM: backwards ? 0.71 : 0.73,
    bob: 0.01,
    leadX: backwards ? 0.24 : 0.2,
    rearX: backwards ? -0.2 : -0.24,
    reach: (backwards ? 0.15 : 0.21) * k,
    lift: backwards ? 0.04 : 0.065,
    lean: backwards ? 4 : -9,
    sway: 1.5,
    head: backwards ? -2 : 5,
    arms: backwards
      ? { lead: { x: 0.7, y: 0.0 }, rear: { x: 0.24, y: 0.14 }, swingX: 0.02, swingY: 0.02 }
      : { lead: { x: 0.56, y: 0.14 }, rear: { x: 0.14, y: 0.32 }, swingX: 0.04, swingY: 0.02 },
  });
}

/** Riftwalker's run: a long, level stride, leant well forward with both arms swept back behind him; sprinting, further still. */
function riftRunPose(phase: number, bones: BoneLengths, sprint: boolean): Pose {
  const p = runningPose(phase, bones, {
    pelvisM: 0.69,
    bob: 0.022,
    reachM: sprint ? 0.46 : 0.4,
    pushM: sprint ? 0.46 : 0.4,
    stance: 0.34,
    swingLiftM: 0.42,
    lean: sprint ? -34 : -24,
    drive: 2,
    head: sprint ? 22 : 16,
    pumpFront: { shoulder: 20, elbow: 30 },
    pumpBack: { shoulder: -20, elbow: 30 },
  });
  const sway = Math.sin(phase * TAU);
  return {
    ...p,
    armFront: { root: deg((sprint ? -64 : -38) + sway * 9), bend: deg(24) },
    armBack: { root: deg((sprint ? -92 : -68) - sway * 9), bend: deg(14) },
  };
}

/** Kung-fu run: a tall, springy stride (knees not deeply bent), the arms pumping short and bent with the palms loosely open. */
const KUNGFU_RUN: RunStyle = {
  pelvisM: 0.7,
  bob: 0.035,
  reachM: 0.32,
  pushM: 0.34,
  stance: 0.38,
  swingLiftM: 0.38,
  lean: -12,
  drive: 4,
  head: 3,
  pumpFront: { shoulder: 48, elbow: 100 },
  pumpBack: { shoulder: -28, elbow: 85 },
};

/** Gutrot's shamble: each heavy foot dragged forward and dropped, the whole body sinking into it and rolling to the side, the arms swinging loose. */
function rottingWalkPose(phase: number, bones: BoneLengths, k = 1): Pose {
  return gaitPose(phase, bones, {
    pelvisM: 0.68,
    bob: 0.012,
    plant: 0.05,
    leadX: 0.08,
    rearX: -0.1,
    reach: 0.13 * k,
    lift: 0.025,
    lean: -10,
    sway: 7,
    head: 3,
    arms: { lead: { x: 0.46, y: 0.47 }, rear: { x: 0.22, y: 0.48 }, swingX: 0.14, swingY: 0.05 },
  });
}

/**
 * TIDE (Aquaris, owner 16/12/2026: tai chi water martial arts): a low, wide bow stance with the knees bent. The weight rolls slowly from foot to foot like a
 * swell and both arms are rounded in front of the chest as if holding a ball of water, the hands turning in slow circles.
 */
/**
 * Riftwalker's ready stance (owner, 23/12/2026): low and athletic, feet staggered, knees bent, side on to the opponent, the lead hand out ahead reading
 * the distance and the other held close to the body. A slow breath, and the lead hand turns a small circle now and then.
 */
function riftIdle(timeS: number, bones: BoneLengths): Pose {
  const breath = Math.sin(timeS * TAU * 0.42);
  const feel = Math.max(0, Math.sin(timeS * TAU * 0.19)) ** 6;
  const circle = timeS * TAU * 1.1;
  return {
    lean: deg(-9 + breath * 0.8),
    head: deg(5),
    armFront: armIk(
      0.68 + feel * Math.cos(circle) * 0.05,
      0.08 - breath * 0.01 + feel * Math.sin(circle) * 0.05,
      bones.upperArm,
      bones.foreArm,
    ),
    armBack: armIk(0.14, 0.34 - breath * 0.008, bones.upperArm, bones.foreArm),
    legFront: legIk(0.36, 0.66 - breath * 0.007, bones.thigh, bones.shin),
    legBack: legIk(-0.38, 0.66 - breath * 0.007, bones.thigh, bones.shin),
  };
}

/**
 * Out of the fight: upright and sure of himself, shoulders loose, body a little turned. Every few seconds he does one small thing in turn: looks over
 * his shoulder at a door behind him, or raises a hand and turns it as if testing where the next one could open.
 */
function riftRelaxed(timeS: number, bones: BoneLengths): Pose {
  const breath = Math.sin(timeS * TAU * 0.26);
  const cycle = 4.6;
  const at = timeS % cycle;
  const act = at > 3 ? Math.sin(((at - 3) / (cycle - 3)) * Math.PI) ** 2 : 0;
  const hand = Math.floor(timeS / cycle) % 2 === 0;
  const circle = timeS * TAU * 1.4;
  const base: Pose = {
    lean: deg(1.5 + breath * 0.6),
    head: deg(-3),
    armFront: { root: deg(12 + breath * 1.5), bend: deg(20) },
    armBack: { root: deg(-16 - breath * 1.5), bend: deg(16) },
    legFront: legIk(0.14, 0.8 - breath * 0.004, bones.thigh, bones.shin),
    legBack: legIk(-0.18, 0.795 - breath * 0.004, bones.thigh, bones.shin),
  };
  const gesture: Pose = hand
    ? {
        ...base,
        armFront: armIk(0.46 + Math.cos(circle) * 0.06, 0.1 + Math.sin(circle) * 0.06, bones.upperArm, bones.foreArm),
      }
    : { ...base, lean: deg(9), head: deg(-16), armBack: { root: deg(-48), bend: deg(30) } };
  return blendPose(base, gesture, act);
}

function tideIdle(timeS: number, bones: BoneLengths): Pose {
  const swell = Math.sin(timeS * TAU * 0.3);
  const circle = Math.cos(timeS * TAU * 0.3);
  return {
    lean: deg(-4 + swell * 2),
    head: deg(2),
    armFront: { root: deg(64 + swell * 6), bend: deg(62 + circle * 6) },
    armBack: { root: deg(48 - swell * 6), bend: deg(76 - circle * 6) },
    legFront: legIk(0.46 + swell * 0.025, 0.57 - Math.abs(swell) * 0.015, bones.thigh, bones.shin),
    legBack: legIk(-0.4 + swell * 0.025, 0.57 - Math.abs(swell) * 0.015, bones.thigh, bones.shin),
  };
}

export function idlePose(timeS: number, bones: BoneLengths, style: IdleStyle = 'boxer'): Pose {
  // The reacher stands and walks exactly like the stalker; only its run differs (both arms stretched forward).
  if (style === 'reacher') return idlePose(timeS, bones, 'stalker');
  if (style === 'rotting') return rottingIdle(timeS, bones);
  if (style === 'kungfu') return kungfuIdle(timeS, bones);
  if (style === 'cheer') return cheerIdle(timeS, bones);
  if (style === 'acupuncture') return acupunctureIdle(timeS, bones);
  if (style === 'sorcerer') return sorcererIdle(timeS, bones);
  if (style === 'elder') return elderIdle(timeS, bones);
  if (style === 'hunter') return hunterIdle(timeS, bones);
  if (style === 'tide') return tideIdle(timeS, bones);
  if (style === 'rift') return riftIdle(timeS, bones);
  if (style === 'prowl') return prowlIdle(timeS, bones);
  if (style === 'looming') return loomingIdle(timeS, bones);
  // Goliath stands and fights exactly like the Training Dummy (owner, 03/12/2026): the boxer guard, and the boxer relaxed stand in `relaxedPose`.
  if (style === 'bruiser') return idlePose(timeS, bones, 'boxer');
  if (style === 'fourarm') return fourArmIdle(timeS, bones);
  if (style === 'magician') return magicianIdle(timeS, bones);
  if (style === 'calligrapher') return calligrapherIdle(timeS, bones);
  if (style === 'crystal') return crystalIdle(timeS, bones);
  if (style === 'temporal') return temporalIdle(timeS, bones);
  if (style === 'sonic') return sonicIdle(timeS, bones);
  if (style === 'storm') return stormIdle(timeS, bones);
  if (style === 'vampire') return vampireIdle(timeS, bones);
  if (style === 'silat') return silatIdle(timeS, bones);
  if (style === 'gunslinger') return gunslingerIdle(timeS, bones);
  if (style === 'crawler') return crawlerIdle(timeS, bones);
  if (style === 'mechanic') return mechanicIdle(timeS, bones);
  if (style === 'psychic') return psychicIdle(timeS, bones);
  if (style === 'samurai') return samuraiIdle(timeS, bones);
  if (style === 'karate') return karateIdle(timeS, bones);
  if (style === 'aerial') return aerialIdle(timeS, bones);
  if (style === 'pyro') return pyroIdle(timeS, bones);
  if (style === 'stalker') return stalkerIdle(timeS, bones);
  if (style === 'mage') {
    // MAGE STANCE (owner, 12/11/2026, Necro: "a straight, confident idle stance, using the staff as
    // a support"): standing tall on nearly straight legs, chin level, the staff hand (rear, his left)
    // gripping the planted staff at chest height, the free hand loose at his side. Only a slow,
    // calm breath moves him.
    const breath = 0.5 + 0.5 * Math.sin(timeS * TAU * 0.35);
    return {
      lean: deg(1 + breath * 1.2),
      head: deg(-2),
      armBack: armIk(0.2, 0.32 - breath * 0.01, bones.upperArm, bones.foreArm),
      armFront: { root: deg(8), bend: deg(18 + breath * 4) },
      legFront: legIk(0.13, 0.775, bones.thigh, bones.shin),
      legBack: legIk(-0.15, 0.775, bones.thigh, bones.shin),
    };
  }
  if (style === 'heavyweight') {
    const t = HEAVYWEIGHT_STANCE;
    const breath = 0.5 + 0.5 * Math.sin(timeS * TAU * t.breathHz);
    return fightingStance(
      {
        pelvisM: t.pelvisM - breath * t.breathM,
        leadFootX: t.leadFootX,
        rearFootX: t.rearFootX,
        lean: t.lean + breath * 1.5, // the chest rises a little with each breath
        head: t.head,
        guard: breath * 0.5,
        guardLow: t.guardLow,
      },
      bones,
    );
  }
  if (style === 'taekwondo') {
    const t = TAEKWONDO_STANCE;
    const b = 0.5 + 0.5 * Math.sin(timeS * TAU * t.bounceHz);
    return fightingStance(
      {
        pelvisM: t.pelvisM - b * t.bounceM,
        leadFootX: t.leadFootX,
        rearFootX: t.rearFootX,
        lean: t.lean,
        head: t.head,
        guard: b,
        guardLow: t.guardLow,
      },
      bones,
    );
  }
  const bounce = 0.5 + 0.5 * Math.sin(timeS * TAU * 1.8);
  return fightingStance(
    {
      pelvisM: CROUCH_M - bounce * 0.025,
      leadFootX: LEAD_FOOT_X,
      rearFootX: REAR_FOOT_X,
      lean: BOXER_STANCE.lean,
      head: BOXER_STANCE.head,
      guard: bounce,
    },
    bones,
  );
}

/**
 * Arms for walking and running (owner, 11/11/2026): where each FIST sits, relative to the
 * shoulder in the torso's frame (+x forward, +y down), at the middle of its swing, and how far
 * it swings forward and back (and up and down). Arm IK turns these into joint angles.
 */
interface ArmSwing {
  lead: { x: number; y: number };
  rear: { x: number; y: number };
  swingX: number;
  swingY: number;
}

/**
 * A real stride, sampled by phase (0..1 per cycle = two steps). The caller
 * advances the phase by distance travelled / stride, so feet keep pace with
 * the ground. Legs move in opposition (one plants while the other swings
 * through with its foot lifted), and each arm swings opposite its leg.
 * `sway` rocks the chest a few degrees with each step: the swagger that
 * makes the gait read as confident rather than stiff (owner, 11/11/2026).
 */
function gaitPose(
  phase: number,
  bones: BoneLengths,
  g: {
    pelvisM: number;
    bob: number;
    leadX: number;
    rearX: number;
    reach: number;
    lift: number;
    lean: number;
    sway: number;
    head: number;
    arms: ArmSwing;
    /** Heavy foot planting: the hips sink sharply at each heel strike, metres (0 = none). */
    plant?: number;
  },
): Pose {
  const a = phase * TAU;
  const s = Math.sin(a);
  const c = Math.cos(a);
  // Lead leg forward when s > 0 and swinging (lifted) while it moves forward (c > 0); the rear leg is opposite.
  const leadFootX = g.leadX + g.reach * s;
  const rearFootX = g.rearX - g.reach * s;
  const leadLift = g.lift * Math.max(0, c);
  const rearLift = g.lift * Math.max(0, -c);
  // Up as the feet pass under the body, down at heel strike: a springy, proud bounce.
  const pelvisM = g.pelvisM + g.bob * Math.cos(2 * a) - (g.plant ?? 0) * Math.abs(s) ** 4;
  const arms = g.arms;
  return {
    // The chest drives forward a touch at each heel strike, then rises again.
    lean: deg(g.lean - g.sway * Math.abs(s)),
    head: deg(g.head),
    // Each fist swings opposite its leg, rising as it comes forward.
    armFront: armIk(arms.lead.x - arms.swingX * s, arms.lead.y + arms.swingY * s, bones.upperArm, bones.foreArm),
    armBack: armIk(arms.rear.x + arms.swingX * s, arms.rear.y - arms.swingY * s, bones.upperArm, bones.foreArm),
    legFront: legIk(leadFootX, pelvisM - leadLift, bones.thigh, bones.shin),
    legBack: legIk(rearFootX, pelvisM - rearLift, bones.thigh, bones.shin),
  };
}

/**
 * HOVER (Psion, Aerion; owner 21/11/2026): they never walk. The legs hang loose and trail a little behind the body, swaying
 * slowly instead of stepping, the body leaning gently into the way it floats, the arms resting open. `phase` only drives
 * the slow sway (it advances with distance, so the motion follows how fast they float); `speed` 0..1 leans them further
 * into a fast glide. The vertical bobbing itself is the render lift (`hoverLift`), the same in every direction.
 */
function hoverGait(phase: number, bones: BoneLengths, style: IdleStyle, speed: number): Pose {
  const sway = Math.sin(phase * TAU);
  const sway2 = Math.sin(phase * TAU + 1.3);
  const legs = bones.thigh + bones.shin;
  const wingy = style === 'aerial';
  return {
    lean: deg(-4 - speed * 9 + sway * 1.2),
    head: deg(wingy ? -3 : 6),
    armFront: { root: deg((wingy ? 30 : 30) + sway * 5), bend: deg((wingy ? 34 : 40) + sway2 * 6) },
    armBack: { root: deg((wingy ? -34 : -14) - sway * 5 - speed * 12), bend: deg((wingy ? 32 : 46) - sway2 * 6) },
    legFront: legIk(
      0.04 - speed * 0.1 + sway * 0.05,
      legs * (0.9 - speed * 0.03) + sway2 * 0.012,
      bones.thigh,
      bones.shin,
    ),
    legBack: legIk(
      -0.12 - speed * 0.16 - sway * 0.05,
      legs * (0.86 - speed * 0.04) - sway2 * 0.012,
      bones.thigh,
      bones.shin,
    ),
  };
}

/** Share of each step cycle a foot is on the floor while the samurai walks. */
const SAMURAI_STANCE_SHARE = 0.56;

/**
 * THE SAMURAI'S WALK (owner, 23/12/2026: "a composed, experienced samurai rather than a generic stickman ... avoid stiff legs, sliding
 * feet, exaggerated bouncing"). A planted foot goes back under the hips at one steady speed, exactly the speed the ground passes, so it does
 * not slide; the free foot passes low and sets down softly ahead. The hips stay level, the back upright and the arms still.
 * Phase 0.25 = the lead foot setting down, as in the other walks.
 */
function samuraiWalkPose(phase: number, bones: BoneLengths, k: number): Pose {
  const q = (((phase - 0.25) % 1) + 1) % 1;
  // Half the ground covered while one foot is down.
  const half = (WALK_STRIDE_M * k * SAMURAI_STANCE_SHARE) / 2;
  const foot = (at: number): { x: number; lift: number } => {
    if (at < SAMURAI_STANCE_SHARE) return { x: half - 2 * half * (at / SAMURAI_STANCE_SHARE), lift: 0 };
    const u = (at - SAMURAI_STANCE_SHARE) / (1 - SAMURAI_STANCE_SHARE);
    return { x: -half + 2 * half * smooth(u), lift: 0.055 * Math.sin(Math.PI * u) };
  };
  const lead = foot(q);
  const rear = foot((q + 0.5) % 1);
  // Level hips: only the smallest rise as one leg passes the other.
  // A longer step sinks the hips a little, so the legs still reach.
  const pelvisM = 0.75 - 0.11 * (k - 1) + 0.012 * Math.cos(2 * TAU * (q - SAMURAI_STANCE_SHARE / 2));
  return {
    lean: deg(-3),
    head: deg(2),
    armFront: armIk(0.3, 0.4, bones.upperArm, bones.foreArm),
    armBack: armIk(0.22, 0.44, bones.upperArm, bones.foreArm),
    legFront: legIk(lead.x + 0.02, pelvisM - lead.lift, bones.thigh, bones.shin),
    legBack: legIk(rear.x - 0.02, pelvisM - rear.lift, bones.thigh, bones.shin),
  };
}

/**
 * CONFIDENT WALK (owner, 11/11/2026: "strong and confident", replacing the
 * crouched guard-up shuffle, SUP-06): tall hips, chest up and nearly upright,
 * head level, long steps, and loose fists swinging freely opposite the legs
 * with a little chest roll on each step. The guard comes back up the moment
 * the fighter stops (idle stance) or attacks.
 */
export function walkPose(
  phase: number,
  bones: BoneLengths,
  style: IdleStyle = 'boxer',
  strideM = WALK_STRIDE_M,
  backwards = false,
): Pose {
  if (style === 'reacher') return walkPose(phase, bones, 'stalker', strideM);
  // A longer stride (a brisk walk) reaches further with each step, within what a walk can do.
  const k = Math.min(1.45, Math.max(1, strideM / WALK_STRIDE_M));
  if (style === 'psychic' || style === 'aerial') return hoverGait(phase, bones, style, 0);
  if (style === 'fourarm') return fourArmGait(heavyWalkPose(phase, bones, k), phase, 0);
  if (style === 'heavyweight') return heavyWalkPose(phase, bones, k);
  if (style === 'bruiser') return bruiserWalkPose(phase, bones, k);
  if (style === 'rotting') return rottingWalkPose(phase, bones, k);
  if (style === 'kungfu') return kungfuWalkPose(phase, bones, k);
  if (style === 'rift') return riftWalkPose(phase, bones, k, backwards);
  if (style === 'cheer') return cheerWalkPose(phase, bones, k);
  if (style === 'acupuncture') return acupunctureWalkPose(phase, bones, k);
  if (style === 'hunter') return hunterWalkPose(phase, bones, k);
  if (style === 'prowl') return prowlGait(phase, bones, k, false);
  if (style === 'looming') return loomingGait(phase, bones, k, false);
  if (style === 'magician') {
    // A strut with a flourish: high light steps, chest out, the wand arm sweeping up and out with each stride.
    return gaitPose(phase, bones, {
      pelvisM: 0.7,
      bob: 0.028,
      leadX: 0.24,
      rearX: -0.26,
      reach: 0.18 * k,
      lift: 0.09,
      lean: -3,
      sway: 1.5,
      head: 3,
      arms: { lead: { x: 0.3, y: 0.62 }, rear: { x: -0.18, y: 0.4 }, swingX: 0.14, swingY: 0.07 },
    });
  }
  if (style === 'calligrapher') {
    // Light, even steps like a dancer's, the brush arm trailing loosely, the other hand near the waist.
    return gaitPose(phase, bones, {
      pelvisM: 0.68,
      bob: 0.02,
      leadX: 0.22,
      rearX: -0.28,
      reach: 0.17 * k,
      lift: 0.06,
      lean: -8,
      sway: 1,
      head: -2,
      arms: { lead: { x: 0.22, y: 0.5 }, rear: { x: -0.04, y: 0.46 }, swingX: 0.12, swingY: 0.03 },
    });
  }
  if (style === 'crystal') {
    // A heavy, unhurried tread: long planted steps, the chest out, the big arm swinging low and slow.
    return gaitPose(phase, bones, {
      pelvisM: 0.8,
      bob: 0.03,
      leadX: 0.12,
      rearX: -0.16,
      reach: 0.14 * k,
      lift: 0.07,
      lean: -2,
      sway: 0.8,
      head: -2,
      arms: { lead: { x: 0.26, y: 0.44 }, rear: { x: -0.1, y: 0.48 }, swingX: 0.1, swingY: 0.03 },
    });
  }
  if (style === 'temporal') {
    // Even, exact steps like a metronome: upright, the feet set down neatly, the device arm held out, the other folded.
    return gaitPose(phase, bones, {
      pelvisM: 0.82,
      bob: 0.015,
      leadX: 0.12,
      rearX: -0.16,
      reach: 0.14 * k,
      lift: 0.06,
      lean: -3,
      sway: 0.5,
      head: 0,
      arms: { lead: { x: 0.3, y: 0.4 }, rear: { x: -0.04, y: 0.44 }, swingX: 0.07, swingY: 0.02 },
    });
  }
  if (style === 'crawler') return crawlerGait(phase, bones, k, false);
  if (style === 'storm') {
    // Quick, light steps leaning forward, the hands held ready: he never plods.
    return gaitPose(phase, bones, {
      pelvisM: 0.8,
      bob: 0.03,
      leadX: 0.16,
      rearX: -0.2,
      reach: 0.2 * k,
      lift: 0.12,
      lean: -9,
      sway: 1.6,
      head: 2,
      arms: { lead: { x: 0.28, y: 0.4 }, rear: { x: 0.08, y: 0.44 }, swingX: 0.1, swingY: 0.05 },
    });
  }
  if (style === 'sonic') {
    // A rhythmic stride on the beat: springy steps, the chest bobbing, both gauntlets held up in front.
    return gaitPose(phase, bones, {
      pelvisM: 0.84,
      bob: 0.04,
      leadX: 0.14,
      rearX: -0.18,
      reach: 0.15 * k,
      lift: 0.1,
      lean: -2,
      sway: 1.4,
      head: 0,
      arms: { lead: { x: 0.3, y: 0.44 }, rear: { x: 0.12, y: 0.46 }, swingX: 0.07, swingY: 0.04 },
    });
  }
  if (style === 'mechanic') {
    // An upright industrial march (owner, 21/11/2026: not crouched): the legs nearly straight, lifted like pistons and set down
    // square, the torso held tall and still, the machine arm raised ready, the other swinging a little.
    return gaitPose(phase, bones, {
      pelvisM: 0.84,
      bob: 0.018,
      leadX: 0.1,
      rearX: -0.14,
      reach: 0.14 * k,
      lift: 0.09,
      lean: -1,
      sway: 0.4,
      head: 0,
      arms: { lead: { x: 0.28, y: 0.44 }, rear: { x: -0.04, y: 0.46 }, swingX: 0.08, swingY: 0.02 },
    });
  }
  if (style === 'samurai') return samuraiWalkPose(phase, bones, k);
  if (style === 'stalker') {
    // A creeping prowl: bent over, knees soft, feet kept low, the knife hand low in front barely
    // moving while the free arm swings loose and limp.
    return gaitPose(phase, bones, {
      pelvisM: 0.69,
      bob: 0.01,
      leadX: 0.02,
      rearX: -0.04,
      reach: 0.24 * k,
      lift: 0.06,
      lean: -27,
      sway: 3,
      head: 0,
      arms: { lead: { x: 0.24, y: 0.36 }, rear: { x: 0.0, y: 0.48 }, swingX: 0.08, swingY: 0.03 },
    });
  }
  // A PROPER WALK (owner, 12/11/2026: "a proper walking animation rather than a slowed down
  // running animation ... natural alternating arm and leg movement, with straighter knees and a
  // more upright posture"): hips high over nearly straight legs, the chest upright, the head level,
  // one foot always on the floor (low lift, no flight), and loose, nearly straight arms swinging
  // from the shoulders opposite the legs.
  const legs = bones.thigh + bones.shin;
  const arm = bones.upperArm + bones.foreArm;
  return gaitPose(phase, bones, {
    pelvisM: legs * 0.94,
    bob: 0.015,
    leadX: 0.02,
    rearX: -0.02,
    reach: 0.25 * k,
    lift: 0.07,
    lean: -1,
    sway: 1.5,
    head: 0,
    arms: {
      lead: { x: 0.05, y: arm * 0.86 },
      rear: { x: 0.03, y: arm * 0.86 },
      swingX: 0.17 * k,
      swingY: 0.03,
    },
  });
}

/**
 * RELAXED STANDING IDLE (owner, 12/11/2026: "The fighting stance must not be the default idle
 * animation ... After 3 seconds without fighting, automatically transition into the relaxed idle
 * state"): standing tall on straight legs, feet about hip width, shoulders down, arms hanging
 * loosely at the sides with a slight bend, and a slow breath with a gentle weight shift. The mage
 * keeps his staff stance (already a calm standing pose). The heavyweight stands wide with heavy
 * arms hanging a little out from his body.
 */
export function relaxedPose(timeS: number, bones: BoneLengths, style: IdleStyle = 'boxer'): Pose {
  if (style === 'reacher') return relaxedPose(timeS, bones, 'stalker');
  // The mage keeps his staff stance; the stalker never stands up straight.
  if (
    style === 'mage' ||
    style === 'stalker' ||
    style === 'karate' ||
    style === 'aerial' ||
    style === 'pyro' ||
    style === 'psychic' ||
    style === 'mechanic' ||
    style === 'sonic' ||
    style === 'storm' ||
    style === 'gunslinger' ||
    style === 'crawler' ||
    style === 'prowl' ||
    style === 'looming' ||
    style === 'temporal' ||
    style === 'calligrapher' ||
    style === 'magician' ||
    style === 'crystal'
  )
    return idlePose(timeS, bones, style);
  if (style === 'samurai') return samuraiIdle(timeS, bones, 1);
  if (style === 'rift') return riftRelaxed(timeS, bones);
  const breath = 0.5 + 0.5 * Math.sin(timeS * TAU * 0.3);
  const shift = Math.sin(timeS * TAU * 0.11);
  const legs = bones.thigh + bones.shin;
  const arm = bones.upperArm + bones.foreArm;
  const heavy = style === 'heavyweight';
  return {
    lean: deg((heavy ? -3 : 0) + breath * 1.2),
    head: deg(heavy ? 4 : 1),
    armFront: armIk(heavy ? 0.1 : 0.05, arm * (heavy ? 0.88 : 0.93) - breath * 0.01, bones.upperArm, bones.foreArm),
    armBack: armIk(heavy ? 0.04 : 0.0, arm * (heavy ? 0.88 : 0.93) - breath * 0.01, bones.upperArm, bones.foreArm),
    legFront: legIk((heavy ? 0.15 : 0.1) + shift * 0.01, legs * 0.975, bones.thigh, bones.shin),
    legBack: legIk((heavy ? -0.16 : -0.11) + shift * 0.01, legs * 0.975, bones.thigh, bones.shin),
  };
}

/**
 * HEAVYWEIGHT WALK (owner, 12/11/2026: Braxon "should walk like a massive heavyweight
 * fighter", "powerful, aggressive and intimidating rather than exaggerated or overly bouncy"):
 * hips high and steady (legs nearly straight) with almost no bounce, the chest leaning forward over the stride, shorter,
 * deliberate steps with the feet kept low and planted hard (the hips sink at each heel strike),
 * the weight rolling side to side with each step, and clenched fists swinging firmly and
 * compactly opposite the legs, carried high and wide like a guard that never fully drops.
 */
function heavyWalkPose(phase: number, bones: BoneLengths, k = 1): Pose {
  // Owner, 12/11/2026: "reducing the excessive knee bending ... straighter legs"; then 26/11/2026: "a subtle knee bend while walking and
  // running" for Titan and Bohemeth. So the hips ride a little below full leg length (0.79 m for Rampage): the planted leg keeps a slight bend.
  return gaitPose(phase, bones, {
    pelvisM: 0.771,
    bob: 0.004,
    plant: 0.012,
    leadX: 0.04,
    rearX: -0.05,
    reach: 0.2 * k,
    lift: 0.04,
    lean: -10,
    sway: 3.5,
    head: 6,
    arms: { lead: { x: 0.2, y: 0.36 }, rear: { x: 0.1, y: 0.38 }, swingX: 0.13, swingY: 0.05 },
  });
}

/**
 * BRUISER WALK (Goliath): heavier and wider than the heavyweight's: a slow, swaggering roll, each foot planted with a visible sink of the hips,
 * the chest out and the head level, big loose fists swinging wide.
 */
function bruiserWalkPose(phase: number, bones: BoneLengths, k = 1): Pose {
  return gaitPose(phase, bones, {
    pelvisM: 0.76,
    bob: 0.003,
    plant: 0.022,
    leadX: 0.05,
    rearX: -0.06,
    reach: 0.17 * k,
    lift: 0.035,
    lean: -3,
    sway: 4,
    head: 2,
    // Owner, 03/12/2026: elbows slightly bent and hanging naturally down, not raised into a fighting pose.
    arms: { lead: { x: 0.1, y: 0.49 }, rear: { x: 0.02, y: 0.5 }, swingX: 0.13, swingY: 0.03 },
  });
}

/** A running stride's shape (run and sprint share the cycle, with different strength). */
interface RunStyle {
  /** Hip height at mid-stance and how far it rises into the flight, metres. */
  pelvisM: number;
  bob: number;
  /** Where the foot lands ahead of the hips and where it pushes off behind, metres. */
  reachM: number;
  pushM: number;
  /** Fraction of each leg's cycle spent on the ground (under 0.5 leaves a flight phase). */
  stance: number;
  /** How high the swinging foot rises: heel kicked up behind, then the knee driven through. */
  swingLiftM: number;
  lean: number;
  /** Extra forward lean at push-off, degrees. */
  drive: number;
  head: number;
  /**
   * The arm pump as joint angles, degrees (shoulder from straight down, + forward; elbow bend):
   * in front the fist drives up towards the chin, behind the elbow drives back past the hip.
   */
  pumpFront: { shoulder: number; elbow: number };
  pumpBack: { shoulder: number; elbow: number };
}

const smooth = (u: number): number => {
  const c = Math.min(1, Math.max(0, u));
  return c * c * (3 - 2 * c);
};

/**
 * One leg through a running cycle, `q` 0..1 from foot strike: on the ground the foot sweeps
 * back under the hips to push off behind; in the air the heel kicks up towards the seat, the
 * knee drives forward high, and the foot reaches out ahead to land. Returns the foot's
 * position ahead of the hips and its height off the ground.
 */
const RUN_SWING_FACTOR = 0.72;
const RUN_HIP_LIFT_M = 0.008;

function runFoot(q: number, r: RunStyle): { x: number; lift: number } {
  if (q < r.stance) {
    const u = q / r.stance;
    return { x: r.reachM - (r.reachM + r.pushM) * u, lift: 0 };
  }
  const u = (q - r.stance) / (1 - r.stance);
  // The foot lingers behind as the heel folds up, then whips through and forward.
  const x = -r.pushM + (r.reachM + r.pushM) * smooth((u - 0.12) / 0.78);
  // Lifts straight off the ground after toe-off (heel kicked up behind), then drops to land.
  // Owner, 02/12/2026: runs were overly bent at the knee. The swinging heel rises less (a natural stride, not a high kick) and the hips ride higher (see RUN_HIP_LIFT_M), so the planted knee stays only slightly bent.
  const lift = r.swingLiftM * RUN_SWING_FACTOR * Math.sin(Math.PI * u ** 0.7);
  return { x, lift };
}

/**
 * RUNNING CYCLE (owner, 11/11/2026: "it should have a better running movement", not a sped-up
 * walk): foot strike ahead, push-off behind, a flight phase with both feet off the ground, the
 * heel kicked up behind and the knee driven high, the chest leaning into it with an extra push
 * at each drive, and a strong elbows-bent arm pump (fists to the chin in front, past the hip
 * behind), each arm opposite its leg. Phase 0.25 = lead foot striking (matches the walk).
 */
function runningPose(phase: number, bones: BoneLengths, r: RunStyle): Pose {
  const q = (((phase - 0.25) % 1) + 1) % 1; // lead leg: 0 at its foot strike
  const lead = runFoot(q, r);
  const rear = runFoot((q + 0.5) % 1, r);
  // Hips lowest mid-stance, highest mid-flight (twice per cycle).
  const pelvisM = r.pelvisM + RUN_HIP_LIFT_M + r.bob * (1 - Math.cos(TAU * 2 * (q - r.stance / 2))) * 0.5;
  // Push-off (late stance) leans the chest into the stride.
  const pushing = (k: number) => (k < r.stance ? smooth(k / r.stance) * (1 - smooth((k - r.stance * 0.85) / 0.1)) : 0);
  const drive = Math.max(pushing(q), pushing((q + 0.5) % 1));
  // Arm pump: the lead fist is back when the lead foot strikes, forward when the rear foot does.
  const pump = (k: number) => smooth(0.5 - 0.5 * Math.cos(TAU * k));
  const arm = (k: number) => {
    const t = pump(k);
    return {
      root: deg(r.pumpBack.shoulder + (r.pumpFront.shoulder - r.pumpBack.shoulder) * t),
      bend: deg(r.pumpBack.elbow + (r.pumpFront.elbow - r.pumpBack.elbow) * t),
    };
  };
  return {
    lean: deg(r.lean - r.drive * drive),
    head: deg(r.head),
    armFront: arm(q),
    armBack: arm((q + 0.5) % 1),
    legFront: legIk(lead.x, pelvisM - lead.lift, bones.thigh, bones.shin),
    legBack: legIk(rear.x, pelvisM - rear.lift, bones.thigh, bones.shin),
    // The solver grounds the lowest foot; give back its real height so the flight shows.
    liftM: Math.min(lead.lift, rear.lift),
  };
}

const RUN: RunStyle = {
  pelvisM: 0.665,
  bob: 0.035,
  reachM: 0.34,
  pushM: 0.36,
  stance: 0.38,
  swingLiftM: 0.42,
  lean: -11,
  drive: 4,
  head: 5,
  pumpFront: { shoulder: 62, elbow: 105 },
  pumpBack: { shoulder: -38, elbow: 80 },
};

/** Sprinting (hold Shift): lower and leaning harder, longer bounding strides, heels kicked high, a bigger pump. */
const SPRINT_STYLE: RunStyle = {
  pelvisM: 0.65,
  bob: 0.045,
  reachM: 0.34,
  pushM: 0.38,
  stance: 0.32,
  swingLiftM: 0.5,
  lean: -15,
  drive: 5,
  head: 7,
  pumpFront: { shoulder: 75, elbow: 100 },
  pumpBack: { shoulder: -50, elbow: 85 },
};

/**
 * HEAVYWEIGHT RUN (owner, 12/11/2026): a driving, ground-bound run rather than a bounding one:
 * longer foot contact and little flight, knees kept lower, hips steady, the chest leaning hard
 * into it, and a short, firm pump of clenched fists close to the body.
 */
const HEAVY_RUN: RunStyle = {
  pelvisM: 0.652,
  bob: 0.015,
  reachM: 0.3,
  pushM: 0.32,
  stance: 0.46,
  swingLiftM: 0.26,
  lean: -16,
  drive: 3,
  head: 9,
  pumpFront: { shoulder: 52, elbow: 112 },
  pumpBack: { shoulder: -30, elbow: 96 },
};

/**
 * BRUISER RUN (Goliath): weight and momentum without sluggishness: a planted, driving stride with the chest only slightly forward and big
 * fists pumping wide and low.
 */
const BRUISER_RUN: RunStyle = {
  pelvisM: 0.668,
  bob: 0.017,
  reachM: 0.29,
  pushM: 0.3,
  stance: 0.44,
  swingLiftM: 0.24,
  lean: -5, // owner, 03/12/2026: the upper body is not bent far forward
  drive: 2,
  head: 3,
  pumpFront: { shoulder: 44, elbow: 96 },
  pumpBack: { shoulder: -34, elbow: 84 },
};

/** Heavyweight sprint (and his charge): lower and leaning further, stronger drive, still grounded. */
const HEAVY_SPRINT: RunStyle = {
  pelvisM: 0.638,
  bob: 0.02,
  reachM: 0.32,
  pushM: 0.36,
  stance: 0.4,
  swingLiftM: 0.32,
  lean: -21,
  drive: 4,
  head: 13,
  pumpFront: { shoulder: 62, elbow: 108 },
  pumpBack: { shoulder: -42, elbow: 92 },
};

/**
 * STALKER RUN (Shroud): a low, predatory lope, bent nearly double, long quick strides, the knife
 * arm held low and back, the free arm hanging and swinging.
 */
const STALKER_RUN: RunStyle = {
  pelvisM: 0.62,
  bob: 0.03,
  reachM: 0.36,
  pushM: 0.38,
  stance: 0.36,
  swingLiftM: 0.4,
  lean: -34,
  drive: 4,
  head: 0,
  pumpFront: { shoulder: 30, elbow: 70 },
  pumpBack: { shoulder: -40, elbow: 40 },
};

/** REACHER RUN (Runner zombie): the stalker's low, leaning sprint, but both arms stretched straight out in front, reaching for the victim. */
const REACHER_RUN: RunStyle = {
  ...STALKER_RUN,
  pumpFront: { shoulder: 94, elbow: 4 },
  pumpBack: { shoulder: 88, elbow: 6 },
};

/** SAMURAI RUN: upright and level, a long low stride, the sword carried steady in both hands in front of the body. */
const SAMURAI_RUN: RunStyle = {
  pelvisM: 0.66,
  bob: 0.02,
  reachM: 0.34,
  pushM: 0.36,
  stance: 0.42,
  swingLiftM: 0.3,
  lean: -9,
  drive: 3,
  head: 3,
  pumpFront: { shoulder: 66, elbow: 92 },
  pumpBack: { shoulder: 62, elbow: 96 },
};

/** PSYCHIC RUN: a low, fast glide, leaning into it with the legs trailing and the hands thrown back. */
const PSYCHIC_RUN: RunStyle = {
  pelvisM: 0.7,
  bob: 0.02,
  reachM: 0.16,
  pushM: 0.3,
  stance: 0.3,
  swingLiftM: 0.2,
  lean: -16,
  drive: 2,
  head: 8,
  pumpFront: { shoulder: -20, elbow: 40 },
  pumpBack: { shoulder: -50, elbow: 40 },
};

/** MECHANIC RUN: a heavy, driving charge, shoulders forward, the machine arm held out in front like a ram. */
const MECHANIC_RUN: RunStyle = {
  pelvisM: 0.8,
  bob: 0.03,
  reachM: 0.28,
  pushM: 0.3,
  stance: 0.36,
  swingLiftM: 0.28,
  lean: -6,
  drive: 3,
  head: -1,
  pumpFront: { shoulder: 70, elbow: 70 },
  pumpBack: { shoulder: -40, elbow: 90 },
};

/**
 * STORM RUN (Voltar): a bolt along the ground. Leaning hard into the run, long reaching strides with a real flight phase, the arms
 * pumped low and tight. The sprint leans further and drives harder.
 */
const STORM_RUN: RunStyle = {
  pelvisM: 0.72,
  bob: 0.045,
  reachM: 0.4,
  pushM: 0.46,
  stance: 0.3,
  swingLiftM: 0.36,
  lean: -22,
  drive: 6,
  head: 8,
  pumpFront: { shoulder: 70, elbow: 108 },
  pumpBack: { shoulder: -50, elbow: 100 },
};
const STORM_SPRINT: RunStyle = {
  ...STORM_RUN,
  pelvisM: 0.69,
  reachM: 0.46,
  pushM: 0.52,
  lean: -29,
  drive: 8,
  head: 11,
  pumpFront: { shoulder: 78, elbow: 104 },
  pumpBack: { shoulder: -58, elbow: 96 },
};

/** SONIC RUN: light and bouncing on the beat, the gauntlets pumping in front of the chest. */
const SONIC_RUN: RunStyle = {
  pelvisM: 0.78,
  bob: 0.05,
  reachM: 0.3,
  pushM: 0.34,
  stance: 0.34,
  swingLiftM: 0.3,
  lean: -7,
  drive: 3,
  head: 0,
  pumpFront: { shoulder: 80, elbow: 100 },
  pumpBack: { shoulder: 60, elbow: 104 },
};

/** TEMPORAL RUN: smooth and precise, a long even stride with the device arm held out in front. */
const TEMPORAL_RUN: RunStyle = {
  pelvisM: 0.76,
  bob: 0.02,
  reachM: 0.36,
  pushM: 0.38,
  stance: 0.36,
  swingLiftM: 0.3,
  lean: -9,
  drive: 3,
  head: 0,
  pumpFront: { shoulder: 70, elbow: 60 },
  pumpBack: { shoulder: -30, elbow: 100 },
};

/** CRYSTAL RUN: a heavy shouldered charge, the big arm held low and forward. */
const CRYSTAL_RUN: RunStyle = {
  pelvisM: 0.76,
  bob: 0.035,
  reachM: 0.3,
  pushM: 0.32,
  stance: 0.38,
  swingLiftM: 0.26,
  lean: -9,
  drive: 4,
  head: -2,
  pumpFront: { shoulder: 50, elbow: 40 },
  pumpBack: { shoulder: -30, elbow: 80 },
};

const runStyleFor = (style: IdleStyle, sprint: boolean): RunStyle =>
  style === 'storm'
    ? sprint
      ? STORM_SPRINT
      : STORM_RUN
    : style === 'crystal'
      ? CRYSTAL_RUN
      : style === 'temporal'
        ? TEMPORAL_RUN
        : style === 'sonic'
          ? SONIC_RUN
          : style === 'mechanic'
            ? MECHANIC_RUN
            : style === 'psychic'
              ? PSYCHIC_RUN
              : style === 'samurai'
                ? SAMURAI_RUN
                : style === 'bruiser' || style === 'rotting'
                  ? BRUISER_RUN
                  : style === 'heavyweight'
                    ? sprint
                      ? HEAVY_SPRINT
                      : HEAVY_RUN
                    : style === 'hunter'
                      ? HUNTER_RUN
                      : style === 'acupuncture'
                        ? ACUPUNCTURE_RUN
                        : style === 'cheer'
                          ? CHEER_RUN
                          : style === 'kungfu'
                            ? KUNGFU_RUN
                            : style === 'stalker'
                              ? STALKER_RUN
                              : style === 'reacher'
                                ? REACHER_RUN
                                : sprint
                                  ? SPRINT_STYLE
                                  : RUN;

/** POWER RUN: the running cycle at a run. */
export function runPose(phase: number, bones: BoneLengths, style: IdleStyle = 'boxer'): Pose {
  if (style === 'psychic' || style === 'aerial') return hoverGait(phase, bones, style, 0.7);
  if (style === 'fourarm') return fourArmGait(runningPose(phase, bones, runStyleFor(style, false)), phase, 0.7);
  if (style === 'crawler') return crawlerGait(phase, bones, 1, true);
  if (style === 'rift') return riftRunPose(phase, bones, false);
  if (style === 'prowl') return prowlGait(phase, bones, 1, true);
  if (style === 'looming') return loomingGait(phase, bones, 1, true);
  return runningPose(phase, bones, runStyleFor(style, false));
}

/** SPRINT: the running cycle at full effort. */
export function sprintPose(phase: number, bones: BoneLengths, style: IdleStyle = 'boxer'): Pose {
  if (style === 'psychic' || style === 'aerial') return hoverGait(phase, bones, style, 1);
  if (style === 'fourarm') return fourArmGait(runningPose(phase, bones, runStyleFor(style, true)), phase, 1);
  if (style === 'crawler') return crawlerGait(phase, bones, 1.2, true);
  if (style === 'rift') return riftRunPose(phase, bones, true);
  if (style === 'prowl') return prowlGait(phase, bones, 1.2, true);
  if (style === 'looming') return loomingGait(phase, bones, 1.2, true);
  return runningPose(phase, bones, runStyleFor(style, true));
}

/** Distance (m) covered by one walk cycle (two steps) and one run cycle. */
export const WALK_STRIDE_M = 1.1;
export const RUN_STRIDE_M = 2.2;
export const SPRINT_STRIDE_M = 3.0;
/** Walking blends into running between these speeds, m/s. */
export const RUN_FROM_MPS = 2.6;
export const RUN_FULL_MPS = 4.2;

/** 0 = walking, 1 = running, by ground speed. */
export function runAmount(speedMps: number): number {
  return Math.min(1, Math.max(0, (speedMps - RUN_FROM_MPS) / (RUN_FULL_MPS - RUN_FROM_MPS)));
}

/** Running blends into sprinting between these speeds, m/s (sprint tops out near 7.3 m/s). */
export const SPRINT_FROM_MPS = 5.3;
export const SPRINT_FULL_MPS = 6.8;

/** 0 = running, 1 = sprinting, by ground speed. */
export function sprintAmount(speedMps: number): number {
  return Math.min(1, Math.max(0, (speedMps - SPRINT_FROM_MPS) / (SPRINT_FULL_MPS - SPRINT_FROM_MPS)));
}

/** Distance per gait cycle at this speed (walk stride into run stride into sprint stride). */
export function strideAt(speedMps: number): number {
  const run = WALK_STRIDE_M + (RUN_STRIDE_M - WALK_STRIDE_M) * runAmount(speedMps);
  return run + (SPRINT_STRIDE_M - RUN_STRIDE_M) * sprintAmount(speedMps);
}

/** A walk never steps faster than this many cycles a second (two steps each): a brisk pace. */
export const WALK_MAX_CADENCE_HZ = 2.1;

/** A walking stride at this speed: longer at a brisk pace, so the feet keep up without scurrying. */
export function walkStrideAt(speedMps: number): number {
  return Math.max(WALK_STRIDE_M, speedMps / WALK_MAX_CADENCE_HZ);
}

/**
 * JUMP STANCE (owner request, 11/11/2026), its own look rather than a squashed
 * stand. Rising: lead knee driven up, rear leg trailing, arms lifting with the
 * guard. Falling: both knees tucked, arms opening for balance, ready to land.
 * The animator blends between them by vertical speed.
 */
export const AIR_RISE_POSE: Pose = {
  lean: deg(-10),
  head: deg(8),
  armFront: { root: deg(120), bend: deg(70) },
  armBack: { root: deg(70), bend: deg(115) },
  legFront: { root: deg(70), bend: deg(-105) },
  legBack: { root: deg(-25), bend: deg(-35) },
};

export const AIR_FALL_POSE: Pose = {
  lean: deg(-4),
  head: deg(4),
  armFront: { root: deg(75), bend: deg(55) },
  armBack: { root: deg(-35), bend: deg(60) },
  legFront: { root: deg(45), bend: deg(-80) },
  legBack: { root: deg(10), bend: deg(-85) },
};

/** Kept for blending code that wants a single air pose. */
export const AIR_POSE: Pose = AIR_FALL_POSE;

/** Landing: a quick deeper crouch that absorbs the drop, then springs back to stance. */
export function landingPose(bones: BoneLengths): Pose {
  return fightingStance(
    {
      pelvisM: CROUCH_M - 0.14,
      leadFootX: LEAD_FOOT_X + 0.04,
      rearFootX: REAR_FOOT_X - 0.04,
      lean: -22,
      head: 20,
      guard: 1,
    },
    bones,
  );
}
