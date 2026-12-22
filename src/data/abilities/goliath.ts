import type { AbilityDef, AbilityKit, FlurryHit } from '../../abilities/ability-def';
import { chargeFor } from '../../abilities/ultimate-charge';

/**
 * Goliath's kit (owner, 03/12/2026): Training Dummy's older brother, a battered bronze heavyweight who lets the enemy swing first. Five normal
 * abilities (the four equipped slots plus the alternate fifth, B14) and an ultimate, each with its own mechanic:
 * a1 catches a punch, a2 soaks damage and returns it, a3 refuses to fall, a4 is the overhand smash, a5 (alternate) is the haymaker, ult an eight-second barrage of punches and uppercuts.
 * Bronze, rust and sparks of struck metal, never fire. All numbers PROVISIONAL (OQ-05).
 */
const BRONZE = { deep: 0x2f1d0e, hot: 0x8a5a2b, bright: 0xc89a5c, core: 0xf4e2bd } as const;
const RUST = { deep: 0x3a1c0c, hot: 0x8b3f1c, bright: 0xc2703a, core: 0xf2c79a } as const;

/** His walking speed (m/s): the Barrage moves him 40% faster than this, and tests compare it with Titan's 3.9 and the roster's average. */
export const GOLIATH_WALK_MPS = 4.6;

/**
 * The ultimate: a blow every 0.25 s for exactly 8 s, alternating fists. Each punch is a medium blow; with an enemy within 1.4 m a blow becomes an
 * uppercut, a medium-high one that throws the enemy up. The last blow is the heavy finisher.
 */
const BARRAGE_BLOWS = 32;
const BARRAGE_GAP_S = 0.25;
export const BARRAGE_DURATION_S = 8;
/**
 * The finishing uppercut grows with every earlier punch of the barrage that landed (owner, 22/12/2026); a punch that misses adds nothing. Each one adds
 * this share of its own damage, shove and height.
 */
const BARRAGE_FINISHER = {
  damagePerLanded: 0.15,
  knockbackPerLanded: 0.08,
  liftPerLanded: 0.03,
  radiusPerLandedM: 0.07,
} as const;

/**
 * Every sixth blow (and the last) is the one that can become an uppercut and stagger; the punches between only hurt, so the victim is never locked down for
 * the whole barrage and can dodge, block or walk away between the heavier blows (ability audit, 03/12/2026).
 */
const barrageHits: FlurryHit[] = Array.from({ length: BARRAGE_BLOWS }, (_, i) => {
  const last = i === BARRAGE_BLOWS - 1;
  const heavier = last || i % 6 === 5;
  return {
    atS: BARRAGE_GAP_S * (i + 1) - 0.05,
    ...(last ? { finisher: BARRAGE_FINISHER } : {}),
    // All round him: whoever is inside his reach is hit, in front, to a side or behind (owner, 04/12/2026).
    shape: 'circle' as const,
    reachM: 1.6,
    damageFactor: last ? 2 : 1,
    knockbackFactor: last ? 4 : 0.35,
    ...(last ? { heavy: true } : {}),
    ...(heavier ? {} : { noFlinch: true }),
    ...(heavier
      ? {
          uppercut: {
            // The finishing blow is an uppercut on anyone it can reach.
            closeM: last ? 1.6 : 1.4,
            damageFactor: last ? 2 : 1.8,
            knockbackFactor: 0.5,
            lift: { liftS: 0.45, liftM: 0.9, fallDamage: 0 },
          },
        }
      : {}),
  };
});

const humiliatingReversal: AbilityDef = {
  id: 'humiliatingReversal',
  name: 'Unbreakable Instinct',
  label: 'INSTINCT',
  description:
    'Sets his guard for {delivery.windowS|secs}. The first punch that lands in that time is caught by the arm and held, its force twisted back on the puncher with three quick strikes and then a heavy throw worth {delivery.catch.counterFactor} times the caught punch in all. Nothing happens if nobody punches. Kicks, projectiles and abilities are not caught.',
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
    'Stands straight and still for {delivery.durationS|secs}, taking only {delivery.damageTakenFactor|pct}% of every hit and never staggered, knocked down or interrupted. Then for {delivery.retaliation.paybackS|secs} he moves {delivery.retaliation.paybackSpeedFactor|up}% faster and all the damage he took is added to his punch: an ordinary punch deals its own damage plus the whole of it, lighter and heavier blows in proportion.',
  icon: 'hit-me-if-you-dare',
  slot: 'a2',
  staminaCost: 20,
  cooldownS: 16,
  castS: 0.25,
  recoveryS: 3,
  aimRangeM: 0,
  moveFactor: 0,
  interruptible: false, // nothing breaks the stand, from the first frame
  payload: { damage: 0, knockbackMps: 0, heavy: false, strength: 0 },
  delivery: {
    type: 'buff',
    durationS: 3,
    unflinching: true,
    speedFactor: 1,
    damageTakenFactor: 0.05, // he blocks 95% of everything for the three seconds (owner 03/12/2026)
    retaliation: { paybackFactor: 1, paybackS: 8, paybackSpeedFactor: 1.2 },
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
    'For {delivery.durationS|secs} he cannot be knocked down: a slam or launch only makes him shrug and stand straight again. He takes {delivery.unshakable.knockbackResist|pct}% less knockback, can still move, attack and use abilities, and can still be hurt.',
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

/**
 * Overhand Smash (owner, 03/12/2026, replaces Colossal Sweep; the internal id stays `colossalSweep`): a boxer's overhand right. The arm is pulled back and
 * the shoulders coiled (the cast), then he steps in and the fist comes over the top and down onto whatever is in front of him. One blow on a narrow cone, so
 * it only lands on a body within reach, and a heavy one, so it floors a charging or casting enemy and breaks the cast.
 */
const overhandSmash: AbilityDef = {
  id: 'colossalSweep',
  name: 'Overhand Smash',
  label: 'SMASH',
  description:
    'Pulls his punching arm back, turns his shoulders and steps in with his full weight, swinging a huge overhand down onto the enemy in front of him for heavy damage and a strong knockback. It knocks the enemy down, leaves them stunned for {payload.stunS|secs} and breaks any ability or attack they are charging. It only hits an enemy within reach.',
  icon: 'colossal-sweep',
  slot: 'a4',
  staminaCost: 30,
  cooldownS: 10,
  castS: 0.45,
  recoveryS: 0.8,
  aimRangeM: 2.6,
  moveFactor: 0.15,
  interruptible: true,
  payload: { damage: 110, knockbackMps: 11, heavy: true, strength: 1300, impact: 'knuckle-heavy', stunS: 1 },
  delivery: {
    type: 'flurry',
    durationS: 0.55,
    moveSpeedMps: 4,
    leapSpeedMps: 6,
    // One blow, as the step lands: a narrow cone in front of him (reach counted from where he stands after the step), nothing to his sides or behind.
    hits: [
      {
        atS: 0.12,
        shape: 'cone',
        reachM: 1.9,
        halfArcRad: 0.5,
        damageFactor: 1,
        knockbackFactor: 1,
        heavy: true,
        leapM: 0.9,
      },
    ],
  },
  vfx: 'overhand-smash',
  sfx: { cast: 'rampage-grunt', release: 'goliath-overhand-whoosh', impact: 'goliath-overhand-crack' },
  look: {
    palette: BRONZE,
    impact: {
      flashM: 1.3,
      sparks: 44,
      motes: 24,
      ringM: 1.6,
      scorchM: 0,
      smoke: 10,
      groundFire: false,
      smokeColour: 0x6b5a48,
      shake: 0.6,
    },
    hitFlash: 0xffffff,
  },
};

/** The alternate fifth ability (B14): sits in the Overhand Smash slot when equipped. Its description never mentions that (owner, 21/11/2026). */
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
  label: 'BARRAGE',
  description:
    "For {delivery.durationS|secs}, walks at {delivery.moveSpeedMps} metres per second wherever he is steered, standing in a boxer's guard when not moving. Whenever an enemy is within reach, in front of him, to a side or behind, he turns to face them and throws alternating punches without pause (nothing is thrown at empty air). With an enemy close, an uppercut joins every sixth punch, hitting harder and throwing the enemy up; the punches between hurt without staggering. Nothing can interrupt or stagger him, but he can still be hurt. The last blow is a finishing uppercut that hits harder, throws higher and farther for every earlier punch that landed; misses add nothing.",
  icon: 'relentless-barrage',
  slot: 'ult',
  staminaCost: 0,
  cooldownS: 1,
  castS: 0.8,
  recoveryS: 0.4,
  aimRangeM: 0,
  moveFactor: 0,
  interruptible: false,
  payload: { damage: 9, knockbackMps: 3, heavy: false, strength: 400, impact: 'knuckle-heavy' },
  delivery: {
    type: 'flurry',
    durationS: BARRAGE_DURATION_S,
    moveSpeedMps: GOLIATH_WALK_MPS * 1.4,
    steered: true,
    unstoppable: true,
    engageM: 2,
    tracks: {},
    hits: barrageHits,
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
  a4: overhandSmash,
  a5: wreckingFist,
  ult: relentlessBarrage,
  charge: chargeFor('relentlessBarrage'),
};
