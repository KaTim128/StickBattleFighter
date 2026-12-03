import type { AbilityDef, AbilityKit, FlurryHit } from '../../abilities/ability-def';
import { chargeFor } from '../../abilities/ultimate-charge';

/**
 * Goliath's kit (owner, 03/12/2026): Training Dummy's older brother, a battered bronze heavyweight who lets the enemy swing first. Five normal
 * abilities (the four equipped slots plus the alternate fifth, B14) and an ultimate, each with its own mechanic:
 * a1 catches a punch, a2 soaks damage and returns it, a3 refuses to fall, a4 sweeps the floor, a5 (alternate) is the haymaker, ult a six-second barrage.
 * Bronze, rust and sparks of struck metal, never fire. All numbers PROVISIONAL (OQ-05).
 */
const BRONZE = { deep: 0x2f1d0e, hot: 0x8a5a2b, bright: 0xc89a5c, core: 0xf4e2bd } as const;
const RUST = { deep: 0x3a1c0c, hot: 0x8b3f1c, bright: 0xc2703a, core: 0xf2c79a } as const;

/** His walking speed (m/s): the Barrage moves him 30% faster than this, and tests compare it with Titan's 3.9 and the roster's average. */
export const GOLIATH_WALK_MPS = 4.3;

/** The Barrage: a blow every 0.25 s for exactly 6 s, alternating arms (left, right...), each aimed a little wider than a normal punch. */
const BARRAGE_BLOWS = 24;
const BARRAGE_GAP_S = 0.25;
export const BARRAGE_DURATION_S = 6;
const barrageHits: FlurryHit[] = Array.from({ length: BARRAGE_BLOWS }, (_, i) => ({
  atS: BARRAGE_GAP_S * (i + 1) - 0.05,
  shape: 'cone' as const,
  reachM: 1.6,
  halfArcRad: 0.7,
  damageFactor: i === BARRAGE_BLOWS - 1 ? 2 : 1, // the last blow is the heavy finisher
  knockbackFactor: i === BARRAGE_BLOWS - 1 ? 4 : 0.35,
  ...(i === BARRAGE_BLOWS - 1 ? { heavy: true } : {}),
}));

const humiliatingReversal: AbilityDef = {
  id: 'humiliatingReversal',
  name: 'Humiliating Reversal',
  label: 'CATCH',
  description:
    'Sets his guard for 0.9 seconds. A punch that lands in that time is caught in one hand and held, then answered with a counter punch worth 1.2 times the caught punch, knocking the puncher back. Kicks, projectiles and abilities are not caught.',
  icon: 'humiliating-reversal',
  slot: 'a1',
  staminaCost: 25,
  cooldownS: 9,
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
    catch: { holdS: 0.5, counterFactor: 1.2, counterKnockbackMps: 12 },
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
    'Stands completely still for 3 seconds with his hands behind his back, taking 90% more defence. When the 3 seconds end, every attacker takes 1.5 times the damage they really dealt to him. If nobody attacks, nothing is returned.',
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
    damageTakenFactor: 1 / 1.9, // defence +90%, the way Rampage Mode's +25% defence is written (owner 18/11/2026)
    retaliation: { returnFactor: 1.5 },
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
  name: 'Relentless Barrage',
  label: 'ULT',
  description:
    'Throws alternating punches without pause for 6 seconds while moving after his enemies 30% faster than he normally walks. Nothing can interrupt or stagger him, but he can still be hurt. The last blow is a heavy finisher.',
  icon: 'relentless-barrage',
  slot: 'ult',
  staminaCost: 0,
  cooldownS: 1,
  castS: 0.8,
  recoveryS: 0.4,
  aimRangeM: 0,
  moveFactor: 0,
  interruptible: false,
  payload: { damage: 11, knockbackMps: 3, heavy: false, strength: 400, impact: 'knuckle-heavy' },
  delivery: {
    type: 'flurry',
    durationS: BARRAGE_DURATION_S,
    moveSpeedMps: GOLIATH_WALK_MPS * 1.3,
    steered: true,
    unstoppable: true,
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
  a4: colossalSweep,
  a5: wreckingFist,
  ult: relentlessBarrage,
  charge: chargeFor('relentlessBarrage'),
};
