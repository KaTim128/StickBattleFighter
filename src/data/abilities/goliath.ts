import type { AbilityDef, AbilityKit } from '../../abilities/ability-def';
import { chargeFor } from '../../abilities/ultimate-charge';

/**
 * Goliath's kit (owner, 03/12/2026): Training Dummy's older brother, a battered bronze heavyweight who lets the enemy swing first. Five normal
 * abilities (the four equipped slots plus the alternate fifth, B14) and an ultimate, each with its own mechanic:
 * a1 catches a punch, a2 soaks damage and returns it, a3 refuses to fall, a4 sweeps the floor, a5 (alternate) is the haymaker, ult a revenge assault that chases an enemy down and ends in a grab and a slam.
 * Bronze, rust and sparks of struck metal, never fire. All numbers PROVISIONAL (OQ-05).
 */
const BRONZE = { deep: 0x2f1d0e, hot: 0x8a5a2b, bright: 0xc89a5c, core: 0xf4e2bd } as const;
const RUST = { deep: 0x3a1c0c, hot: 0x8b3f1c, bright: 0xc2703a, core: 0xf2c79a } as const;

/** His walking speed (m/s): the revenge assault chases at 1.25 times this, and tests compare it with Titan's 3.9 and the roster's average. */
export const GOLIATH_WALK_MPS = 4.3;

/** The ultimate lasts at most this long, seconds (chase and grab sequence together). */
export const REVENGE_MAX_S = 7;

const humiliatingReversal: AbilityDef = {
  id: 'humiliatingReversal',
  name: 'Unbreakable Instinct',
  label: 'INSTINCT',
  description:
    'Sets his guard for 0.9 seconds. The first punch that lands in that time is caught by the arm and held, its force twisted back on the puncher with three quick strikes and then a heavy throw worth 2.4 times the caught punch in all. Nothing happens if nobody punches. Kicks, projectiles and abilities are not caught.',
  icon: 'humiliating-reversal',
  slot: 'a1',
  staminaCost: 25,
  cooldownS: 13,
  castS: 0.2,
  recoveryS: 1.25,
  aimRangeM: 0,
  moveFactor: 0,
  interruptible: true,
  payload: { damage: 0, knockbackMps: 0, heavy: false, strength: 0 },
  delivery: {
    type: 'parry',
    windowS: 0.9,
    stunS: 0.6,
    catch: { holdS: 0.45, counterFactor: 2.4, counterKnockbackMps: 17, strikes: 3, strikeGapS: 0.17, strikeShare: 0.4 },
  },
  vfx: 'humiliating-reversal',
  sfx: { cast: 'rampage-grunt', release: 'goliath-catch-clap', impact: 'goliath-catch-crush' },
  look: {
    palette: BRONZE,
    impact: {
      flashM: 1,
      sparks: 36,
      motes: 18,
      ringM: 1.2,
      scorchM: 0,
      smoke: 8,
      groundFire: false,
      smokeColour: 0x6b5a48,
    },
    hitFlash: 0xffe2b8,
  },
};

const hitMeIfYouDare: AbilityDef = {
  id: 'hitMeIfYouDare',
  name: 'Hit Me If You Dare',
  label: 'DARE',
  description:
    'Stands straight and still for 3 seconds, taking only 5% of every hit. Then for 6 seconds he moves 20% faster and each blow he lands deals twice the damage he took, and never less than his usual punch.',
  icon: 'hit-me-if-you-dare',
  slot: 'a2',
  staminaCost: 20,
  cooldownS: 16,
  castS: 0.25,
  recoveryS: 3,
  aimRangeM: 0,
  moveFactor: 0,
  interruptible: true,
  payload: { damage: 0, knockbackMps: 0, heavy: false, strength: 0 },
  delivery: {
    type: 'buff',
    durationS: 3,
    speedFactor: 1,
    damageTakenFactor: 0.05, // he blocks 95% of everything for the three seconds (owner 03/12/2026)
    retaliation: { paybackFactor: 2, paybackS: 6, paybackSpeedFactor: 1.2 },
  },
  vfx: 'hit-me-if-you-dare',
  sfx: { cast: 'rampage-grunt', release: 'goliath-dare-stand', impact: 'goliath-dare-return' },
  look: {
    palette: RUST,
    charge: { gatherRadiusM: 1.2, motesPerS: 50, coreMaxM: 0 },
    impact: {
      flashM: 1.4,
      sparks: 48,
      motes: 40,
      ringM: 2.2,
      scorchM: 0,
      smoke: 14,
      groundFire: false,
      smokeColour: 0x6b5a48,
      shake: 0.6,
    },
    hitFlash: 0xffd2a0,
  },
};

const unshakableStance: AbilityDef = {
  id: 'unshakableStance',
  name: 'Unshakable Stance',
  label: 'STAND',
  description:
    'For 7 seconds he cannot be knocked down: a slam or launch only makes him shrug and stand straight again. He takes 80% less knockback, can still move, attack and use abilities, and can still be hurt.',
  icon: 'unshakable-stance',
  slot: 'a3',
  staminaCost: 30,
  cooldownS: 20,
  castS: 0.4,
  recoveryS: 0.35,
  aimRangeM: 0,
  moveFactor: 0,
  interruptible: true,
  payload: { damage: 0, knockbackMps: 0, heavy: false, strength: 0 },
  delivery: {
    type: 'buff',
    durationS: 7,
    speedFactor: 1,
    damageTakenFactor: 1,
    unshakable: { knockbackResist: 0.8 },
  },
  vfx: 'unshakable-stance',
  sfx: { cast: 'rampage-grunt', release: 'goliath-plant', impact: 'goliath-shrug' },
  look: {
    palette: BRONZE,
    impact: { flashM: 1.1, sparks: 24, motes: 30, ringM: 2, smoke: 10, groundFire: false, smokeColour: 0x6b5a48 },
    hitFlash: 0xffe2b8,
  },
};

const colossalSweep: AbilityDef = {
  id: 'colossalSweep',
  name: 'Colossal Sweep',
  label: 'SWEEP',
  description:
    'Drops low and spins his whole body in a wide, long-legged kick around him. Everyone inside the sweep, even one charging at him, is knocked off their feet and hurt for medium damage.',
  icon: 'colossal-sweep',
  slot: 'a4',
  staminaCost: 30,
  cooldownS: 10,
  castS: 0.5,
  recoveryS: 0.9,
  aimRangeM: 3,
  moveFactor: 0,
  interruptible: true,
  payload: { damage: 70, knockbackMps: 6, heavy: true, strength: 1000, impact: 'knuckle-heavy' },
  delivery: {
    type: 'flurry',
    durationS: 0.6,
    moveSpeedMps: 0,
    // One blow at the middle of the turn, on everything inside the circle round his legs (2.5 m); a fighter outside it is untouched.
    hits: [{ atS: 0.15, shape: 'circle', reachM: 3.1, damageFactor: 1, knockbackFactor: 1, heavy: true }],
  },
  vfx: 'colossal-sweep',
  sfx: { cast: 'charge-stomp', release: 'goliath-sweep-whirl', impact: 'goliath-sweep-crash' },
  look: {
    palette: RUST,
    impact: {
      flashM: 1.2,
      sparks: 40,
      motes: 50,
      ringM: 2.5,
      scorchM: 0,
      smoke: 18,
      groundFire: false,
      smokeColour: 0x8a7a66,
      shake: 0.5,
    },
    hitFlash: 0xffffff,
  },
};

/** The alternate fifth ability (B14): sits in the Colossal Sweep slot when equipped. Its description never mentions that (owner, 21/11/2026). */
const wreckingFist: AbilityDef = {
  id: 'wreckingFist',
  name: 'Wrecking Fist',
  label: 'WRECK',
  description:
    'Hauls his fist far back, a long windup that can be dodged, then drives an enormous punch forward for his heaviest single blow and a huge knockback. A miss leaves him open.',
  icon: 'wrecking-fist',
  slot: 'a4',
  staminaCost: 40,
  cooldownS: 14,
  castS: 0.95,
  recoveryS: 1.1,
  aimRangeM: 2.2,
  moveFactor: 0.1,
  interruptible: true,
  payload: { damage: 130, knockbackMps: 13, heavy: true, strength: 1800, impact: 'knuckle-heavy' },
  delivery: { type: 'strike', reachM: 1.4, radiusM: 0.62 },
  vfx: 'wrecking-fist',
  sfx: { cast: 'rampage-grunt', release: 'goliath-haymaker-whoosh', impact: 'goliath-haymaker-wreck' },
  look: {
    palette: BRONZE,
    impact: {
      flashM: 1.5,
      sparks: 56,
      motes: 40,
      ringM: 1.8,
      scorchM: 0,
      smoke: 14,
      groundFire: false,
      smokeColour: 0x6b5a48,
      shake: 0.8,
    },
    hitFlash: 0xffffff,
  },
};

const relentlessBarrage: AbilityDef = {
  id: 'relentlessBarrage',
  name: "Who's the Dummy Now?",
  label: 'REVENGE',
  description:
    'A revenge-fuelled assault: he chases the nearest enemy down for up to 7 seconds in all. Once he has one in reach with nothing in the way he seizes it, headbutts it, lands three heavy punches, throws it to the ground, lifts it overhead and slams it down. If he never catches anyone, or he is hit, pushed or struck by a thrown object, it ends on the spot.',
  icon: 'relentless-barrage',
  slot: 'ult',
  staminaCost: 0,
  cooldownS: 1,
  castS: 0.8,
  recoveryS: 0.4,
  aimRangeM: 0,
  moveFactor: 0,
  interruptible: false,
  payload: { damage: 14, knockbackMps: 6, heavy: false, strength: 500, impact: 'knuckle-heavy' },
  delivery: {
    type: 'revenge',
    maxS: REVENGE_MAX_S,
    chaseSpeedMps: GOLIATH_WALK_MPS * 1.25,
    turnRadPerS: 5,
    grabReachM: 1.5,
    seizeS: 0.2,
    headbutt: { damageFactor: 1, knockbackFactor: 0.3 },
    punches: { count: 3, gapS: 0.25, damageFactor: 1.2 },
    throw: { damageFactor: 1.5, speedMps: 12, skidS: 0.25 },
    pickup: { walkMps: 6, liftS: 0.4, liftM: 1.9, holdS: 0.4 },
    slam: { damageFactor: 3, radiusM: 2.6, knockbackFactor: 1 },
  },
  vfx: 'relentless-barrage',
  sfx: { cast: 'rampage-roar', release: 'goliath-barrage-start', impact: 'goliath-barrage-blow' },
  look: {
    palette: BRONZE,
    charge: { gatherRadiusM: 1.4, motesPerS: 100, coreMaxM: 0 },
    flight: { trailPerS: 120, sparksPerS: 40, shimmer: false },
    impact: {
      flashM: 0.8,
      sparks: 22,
      motes: 16,
      ringM: 0.9,
      scorchM: 0,
      smoke: 6,
      groundFire: false,
      smokeColour: 0x6b5a48,
    },
    hitFlash: 0xffe2b8,
  },
};

export const GOLIATH_KIT: AbilityKit = {
  comboIcon: 'heavy-fist',
  heavyIcon: 'sledgehammer',
  a1: humiliatingReversal,
  a2: hitMeIfYouDare,
  a3: unshakableStance,
  a4: colossalSweep,
  a5: wreckingFist,
  ult: relentlessBarrage,
  charge: chargeFor('relentlessBarrage'),
};
