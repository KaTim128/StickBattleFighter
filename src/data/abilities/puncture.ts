import type { AbilityDef, AbilityKit, MagicLook } from '../../abilities/ability-def';
import { chargeFor } from '../../abilities/ultimate-charge';

/**
 * Dr. Puncture's kit (owner, 21/12/2026): a fast, fragile precision fighter. Every ability is a tiny, exact attack on a pressure point that takes something
 * away (movement, an arm, control) before the one point that ends the fight. The passive, Anatomical Precision, rewards landing them: every hit builds a
 * pressure point, and four of them make his next needle ability stronger. Everything is data (the admin panel edits any number and the descriptions follow).
 * All numbers PROVISIONAL (OQ-05).
 */
const CLINIC = { deep: 0x0f3d3a, hot: 0x2fbfa5, bright: 0x8ff0d8, core: 0xf2fffb } as const;

const CLINIC_LOOK: MagicLook = {
  palette: CLINIC,
  impact: { flashM: 0.35, sparks: 6, motes: 8, ringM: 0.9, smoke: 0, groundFire: false, smokeColour: 0x3a6a62 },
  hitFlash: 0xbff7ea,
};

const nervePin: AbilityDef = {
  id: 'nervePin',
  name: 'Nerve Pin',
  label: 'PIN',
  description:
    'Flicks a hair-thin needle up to {delivery.maxRangeM|metres}. It hits for {payload.damage} damage and pins a nerve in the leg: the target moves {payload.slow.speedFactor|down}% slower, and is slower to use abilities, for {payload.slow.durationS|secs}. It can be dodged.',
  icon: 'nerve-pin',
  slot: 'a1',
  staminaCost: 20,
  cooldownS: 7,
  castS: 0.22,
  recoveryS: 0.25,
  aimRangeM: 10,
  moveFactor: 0.5,
  interruptible: true,
  payload: {
    damage: 34,
    knockbackMps: 1,
    heavy: false,
    strength: 100,
    impact: 'knuckle-light',
    noFlinch: true,
    precise: true,
    slow: { durationS: 3, speedFactor: 0.45 },
  },
  delivery: { type: 'projectile', speedMps: 30, radiusM: 0.22, maxRangeM: 10 },
  vfx: 'nerve-pin',
  sfx: { cast: 'needle-draw', release: 'needle-fly', impact: 'needle-pin' },
  look: CLINIC_LOOK,
};

const deadArm: AbilityDef = {
  id: 'deadArm',
  name: 'Dead Arm',
  label: 'ARM',
  description:
    'Draws a syringe of nerve paralytic and drives the needle into the nerve above the elbow. Hits for {payload.damage} damage within {delivery.reachM|metres} and numbs the arm: for {payload.decay.durationS|secs} the target deals {payload.decay.attackFactor|down}% less damage. Each dose also slows its movement and attacks a little for the rest of the match, and after {payload.deadens.afterHits} hits one of its abilities (never the ultimate) is lost for the match.',
  icon: 'dead-arm',
  slot: 'a2',
  staminaCost: 25,
  cooldownS: 11,
  castS: 0.25,
  recoveryS: 0.3,
  aimRangeM: 1.1,
  moveFactor: 0.35,
  interruptible: true,
  payload: {
    damage: 40,
    knockbackMps: 2,
    heavy: false,
    strength: 200,
    impact: 'knuckle-light',
    precise: true,
    decay: { durationS: 6, attackFactor: 0.55, defenceFactor: 1 },
    numbs: true,
    deadens: { afterHits: 3 },
  },
  delivery: { type: 'strike', reachM: 0.75, radiusM: 0.3 },
  castItem: 'syringe',
  vfx: 'dead-arm',
  sfx: { cast: 'needle-draw', release: 'dead-arm-jab', impact: 'dead-arm-hit' },
  look: CLINIC_LOOK,
};

const nerveLock: AbilityDef = {
  id: 'nerveLock',
  name: 'Nerve Lock',
  label: 'LOCK',
  description:
    'A precise needle into the nervous system: hits for {payload.damage} damage within {delivery.reachM|metres}, and for {payload.sealStrikesS|secs} the target cannot make tap or heavy attacks. It can still move, jump, guard and use abilities. Another hit does not restart the time.',
  icon: 'forced-reflex',
  retiredFields: ['payload.disrupt'],
  slot: 'a3',
  staminaCost: 25,
  cooldownS: 16,
  castS: 0.28,
  recoveryS: 0.3,
  aimRangeM: 1.0,
  moveFactor: 0.3,
  interruptible: true,
  payload: {
    damage: 30,
    knockbackMps: 1.5,
    heavy: false,
    strength: 150,
    impact: 'knuckle-light',
    precise: true,
    sealStrikesS: 8,
  },
  delivery: { type: 'strike', reachM: 0.7, radiusM: 0.3 },
  vfx: 'forced-reflex',
  sfx: { cast: 'needle-draw', release: 'reflex-snap', impact: 'reflex-hit' },
  look: CLINIC_LOOK,
};

const criticalPoint: AbilityDef = {
  id: 'criticalPoint',
  name: 'Critical Point',
  label: 'POINT',
  description:
    'He sinks low under the guard, then rises into one slow, exact upward thrust at the one point that matters. Cannot be dodged. Hits within {delivery.reachM|metres} for {payload.damage} damage and knocks the target down, and a target below half health takes {payload.finisher.bonus|pct}% more.',
  icon: 'critical-point',
  slot: 'a4',
  staminaCost: 35,
  cooldownS: 17,
  castS: 0.65,
  recoveryS: 0.5,
  aimRangeM: 1.05,
  moveFactor: 0.1,
  interruptible: true,
  payload: {
    damage: 85,
    knockbackMps: 4,
    heavy: true,
    strength: 700,
    impact: 'knuckle-heavy',
    precise: true,
    sure: true,
    interrupts: true,
    finisher: { belowHp: 0.5, bonus: 0.6 },
  },
  delivery: { type: 'strike', reachM: 0.75, radiusM: 0.3 },
  vfx: 'critical-point',
  sfx: { cast: 'point-charge', release: 'critical-thrust', impact: 'critical-hit' },
  look: {
    ...CLINIC_LOOK,
    impact: { flashM: 0.7, sparks: 12, motes: 8, ringM: 1.4, smoke: 0, groundFire: false, smokeColour: 0x3a6a62 },
  },
};

/** The fifth normal ability: sits on the bench by default and takes the place of the one in its `slot`. */
const needleFan: AbilityDef = {
  id: 'needleFan',
  name: 'Needle Fan',
  label: 'FAN',
  description:
    'Throws a fan of {delivery.fan.count} fine needles at once up to {delivery.maxRangeM|metres}, each for {payload.damage} damage. Every needle that lands paralyses the target for {payload.paralyseS|secs}, and the times add up.',
  icon: 'needle-fan',
  slot: 'a2',
  staminaCost: 30,
  cooldownS: 10,
  castS: 0.3,
  recoveryS: 0.3,
  aimRangeM: 9,
  moveFactor: 0.4,
  interruptible: true,
  payload: {
    damage: 16,
    knockbackMps: 1,
    heavy: false,
    strength: 100,
    impact: 'knuckle-light',
    noFlinch: true,
    precise: true,
    paralyseS: 1.5,
  },
  delivery: { type: 'projectile', speedMps: 26, radiusM: 0.22, maxRangeM: 9, fan: { count: 5, spreadRad: 0.5 } },
  vfx: 'needle-fan',
  sfx: { cast: 'needle-draw', release: 'fan-fly', impact: 'fan-pin' },
  look: CLINIC_LOOK,
};

const xrayPrecision: AbilityDef = {
  id: 'xrayPrecision',
  name: 'X-Ray Precision',
  label: 'X-RAY',
  description:
    'For {delivery.durationS|secs} Dr. Puncture sees through the opponent: its skeleton shows and one weak point glows on a side of its body, moving every {delivery.xray.shiftS|secs}. A tap attack that strikes from that side does {delivery.xray.bonus|pct}% more damage. Other hits are unchanged.',
  icon: 'critical-intervention',
  slot: 'ult',
  staminaCost: 0,
  cooldownS: 1,
  castS: 0.6,
  recoveryS: 0.3,
  aimRangeM: 8,
  moveFactor: 0,
  interruptible: true,
  payload: { damage: 0, knockbackMps: 0, heavy: false, strength: 0, impact: 'knuckle-light' },
  delivery: {
    type: 'buff',
    label: 'X-RAY',
    durationS: 10,
    speedFactor: 1.1,
    damageTakenFactor: 1,
    xray: { bonus: 1, arcRad: 0.95, shiftS: 1.6 },
  },
  vfx: 'critical-intervention',
  sfx: { cast: 'needle-draw', release: 'needle-rush', impact: 'intervention-hit' },
  look: CLINIC_LOOK,
};

export const PUNCTURE_KIT: AbilityKit = {
  comboIcon: 'puncture-poke',
  heavyIcon: 'puncture-thrust',
  passive: {
    id: 'precision',
    name: 'Anatomical Precision',
    description:
      'Every blow and ability that lands finds a pressure point. At 4 pressure points his next needle ability is 35% stronger, and they are spent.',
    maxStacks: 4,
    durationS: 0,
    speedPerStack: 0,
    mastery: { threshold: 4, damageFactor: 1.35, windowS: 5 },
  },
  a1: nervePin,
  a2: deadArm,
  a3: nerveLock,
  a4: criticalPoint,
  a5: needleFan,
  ult: xrayPrecision,
  charge: chargeFor('xrayPrecision'),
};
