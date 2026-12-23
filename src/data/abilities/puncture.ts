import type { AbilityDef, AbilityKit, MagicLook } from '../../abilities/ability-def';
import { chargeFor } from '../../abilities/ultimate-charge';

/**
 * Dr. Puncture's kit (owner, 21/12/2026): a fast, fragile precision fighter. Every ability is a tiny, exact attack on a pressure point that takes something
 * away (movement, an arm, control), and none of them roots him: he darts, flickers round and keeps moving (owner, 22/12/2026). The passive, Anatomical Precision, rewards landing them: every hit builds a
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
    'Darts forward up to {delivery.distanceM|metres} and strikes a nerve: {payload.damage} damage, whatever the target was doing is interrupted, and it moves and uses abilities {payload.slow.speedFactor|down}% slower for {payload.slow.durationS|secs}. It can be dodged.',
  retiredDescriptions: [
    'Flicks a hair-thin needle up to 10 metres. It hits for 34 damage and pins a nerve in the leg: the target moves 55% slower, and is slower to use abilities, for 10 seconds. It can be dodged.',
  ],
  icon: 'nerve-pin',
  slot: 'a1',
  staminaCost: 20,
  cooldownS: 7,
  castS: 0.1,
  recoveryS: 0.12,
  aimRangeM: 3.5,
  moveFactor: 1,
  interruptible: true,
  payload: {
    damage: 34,
    knockbackMps: 1,
    heavy: false,
    strength: 100,
    impact: 'knuckle-light',
    precise: true,
    interrupts: true,
    slow: { durationS: 1.5, speedFactor: 0.45 },
  },
  delivery: { type: 'dash', distanceM: 3, speedMps: 17, hitRadiusM: 0, finishSlash: { reachM: 0.9, radiusM: 0.35 } },
  vfx: 'nerve-pin',
  sfx: { cast: 'needle-draw', release: 'needle-fly', impact: 'needle-pin' },
  look: CLINIC_LOOK,
};

const deadArm: AbilityDef = {
  id: 'deadArm',
  name: 'Dead Arm',
  label: 'ARM',
  description:
    'Slips in up to {delivery.distanceM|metres} and jabs a syringe into the nerve above the elbow. Hits for {payload.damage} damage and numbs the arm: for {payload.decay.durationS|secs} the target deals {payload.decay.attackFactor|down}% less damage. Each dose also slows its movement a little more for the rest of the match, and after {payload.deadens.afterHits} hits one of its abilities (never the ultimate) is lost for the match.',
  retiredDescriptions: [
    'Draws a syringe of nerve paralytic and drives the needle into the nerve above the elbow. Hits for 60 damage within 1.7 metres and numbs the arm: for 6 seconds the target deals 45% less damage.',
  ],
  icon: 'dead-arm',
  slot: 'a2',
  staminaCost: 25,
  cooldownS: 11,
  castS: 0.12,
  recoveryS: 0.15,
  aimRangeM: 2.6,
  moveFactor: 1,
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
  delivery: { type: 'dash', distanceM: 2, speedMps: 16, hitRadiusM: 0, finishSlash: { reachM: 0.85, radiusM: 0.35 } },
  castItem: 'syringe',
  vfx: 'dead-arm',
  sfx: { cast: 'needle-draw', release: 'dead-arm-jab', impact: 'dead-arm-hit' },
  look: CLINIC_LOOK,
};

/** The fifth normal ability: sits on the bench by default and takes the place of the one in its `slot`. */
const nerveLock: AbilityDef = {
  id: 'nerveLock',
  name: 'Nerve Lock',
  label: 'LOCK',
  description:
    'Darts in up to {delivery.distanceM|metres} with a precise needle into the nervous system: {payload.damage} damage, and for {payload.sealStrikesS|secs} the target cannot make tap or heavy attacks. It can still move, jump, guard and use abilities. Another hit does not restart the time.',
  icon: 'forced-reflex',
  retiredFields: ['payload.disrupt'],
  slot: 'a3',
  staminaCost: 25,
  cooldownS: 16,
  castS: 0.12,
  recoveryS: 0.15,
  aimRangeM: 2.5,
  moveFactor: 1,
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
  delivery: { type: 'dash', distanceM: 2, speedMps: 16, hitRadiusM: 0, finishSlash: { reachM: 0.85, radiusM: 0.35 } },
  vfx: 'forced-reflex',
  sfx: { cast: 'needle-draw', release: 'reflex-snap', impact: 'reflex-hit' },
  look: CLINIC_LOOK,
};

const adrenalinePoint: AbilityDef = {
  id: 'adrenalinePoint',
  name: 'Adrenaline Point',
  label: 'RUSH',
  description:
    'A needle into his own pressure point, without stopping: for {delivery.durationS|secs} his dodges are {delivery.dodgeFactor|up}% faster and come back that much sooner, each tap attack that lands does {delivery.tapDamage} damage and each heavy attack {delivery.heavyDamage}.',
  icon: 'critical-intervention',
  slot: 'a4',
  staminaCost: 30,
  cooldownS: 18,
  castS: 0.15,
  recoveryS: 0.1,
  aimRangeM: 8,
  moveFactor: 1,
  interruptible: true,
  payload: { damage: 0, knockbackMps: 0, heavy: false, strength: 0, impact: 'knuckle-light' },
  delivery: {
    type: 'buff',
    label: 'ADRENALINE',
    durationS: 6,
    speedFactor: 1,
    damageTakenFactor: 1,
    dodgeFactor: 1.2,
    tapDamage: 24,
    heavyDamage: 80,
  },
  vfx: 'critical-intervention',
  sfx: { cast: 'needle-draw', release: 'needle-rush', impact: 'intervention-hit' },
  look: CLINIC_LOOK,
};

/** His ultimate (owner, 23/12/2026). The id is the one it had as Critical Point, so its poses, sounds and effects stay with it. */
const illusionSurgery: AbilityDef = {
  id: 'criticalPoint',
  name: 'Illusion Surgery',
  label: 'ILLUSION',
  description:
    'Flickers round the target striking {delivery.stabs} pressure points, {payload.damage} damage each; the last is {delivery.finalFactor} times as hard and stuns for {delivery.finalStunS|secs}. Then for {delivery.illusion.durationS|secs} the one injected sees three of him, closing in from both sides for {delivery.illusion.dashes} jabs of {delivery.illusion.jabDamage}. Striking a fake costs {delivery.illusion.wrongDamage} health and a stun of {delivery.illusion.wrongStunS|secs}. Strike the real one and he fades from sight, out of reach, while the rest fight on. Press again to trade places with a fake.',
  icon: 'critical-point',
  slot: 'ult',
  staminaCost: 0,
  cooldownS: 1,
  castS: 0.1,
  recoveryS: 0.15,
  aimRangeM: 3.5,
  moveFactor: 1,
  interruptible: true,
  payload: {
    damage: 22,
    knockbackMps: 0.5,
    heavy: false,
    strength: 300,
    impact: 'knuckle-light',
    precise: true,
    interrupts: true,
    finisher: { belowHp: 0.5, bonus: 0.4 },
  },
  delivery: {
    type: 'assault',
    approachSpeedMps: 15,
    maxApproachS: 0.3,
    reachM: 0.9,
    radiusM: 0.4,
    stabs: 4,
    stabIntervalS: 0.12,
    finalFactor: 2,
    finalStunS: 0.6,
    retreat: { distanceM: 1.2, speedMps: 11 },
    illusion: {
      durationS: 5,
      radiusM: 2.6,
      swapCdS: 0.6,
      dashes: 2,
      dashS: 0.5,
      sweepRad: 0.5,
      closeM: 1.35,
      jabDamage: 20,
      wrongDamage: 20,
      wrongStunS: 1,
    },
    zigzag: { radiusM: 0.55, lifeS: 0.2 },
  },
  vfx: 'critical-point',
  sfx: { cast: 'point-charge', release: 'critical-thrust', impact: 'critical-hit' },
  look: {
    ...CLINIC_LOOK,
    impact: { flashM: 0.7, sparks: 12, motes: 8, ringM: 1.4, smoke: 0, groundFire: false, smokeColour: 0x3a6a62 },
  },
};

/** A needle is about as long as his hand, metres. */
const NEEDLE_M = 0.2;

const needleFan: AbilityDef = {
  id: 'needleFan',
  name: 'Needle Fan',
  label: 'FAN',
  description:
    'Without breaking stride, throws a fan of {delivery.fan.count} fine needles at once up to {delivery.maxRangeM|metres}, each for {payload.damage} damage. Every needle that lands paralyses the target for {payload.paralyseS|secs}, and the times add up.',
  // Text the owner's admin saved before the needles paralysed: ignored, so the screen says what the ability does now.
  retiredDescriptions: ['Throws a fan of 5 needles at once up to 9 metres, each for 25 damage.'],
  icon: 'needle-fan',
  // Needle Fan holds the slot Nerve Lock had: a value saved for the old steering scramble there must not give it one.
  retiredFields: ['payload.disrupt'],
  slot: 'a3',
  staminaCost: 30,
  cooldownS: 10,
  castS: 0.12,
  recoveryS: 0.12,
  aimRangeM: 9,
  moveFactor: 0.9,
  interruptible: true,
  payload: {
    damage: 16,
    knockbackMps: 1,
    heavy: false,
    strength: 100,
    impact: 'knuckle-light',
    noFlinch: true,
    precise: true,
    paralyseS: 0.3,
  },
  delivery: { type: 'projectile', speedMps: 26, radiusM: 0.22, maxRangeM: 9, fan: { count: 5, spreadRad: 0.5 } },
  vfx: 'needle-fan',
  sfx: { cast: 'needle-draw', release: 'fan-fly', impact: 'fan-pin' },
  look: { ...CLINIC_LOOK, flight: { trailPerS: 0, sparksPerS: 0, shimmer: false, needle: NEEDLE_M } },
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
  a3: needleFan,
  a4: adrenalinePoint,
  a5: nerveLock,
  ult: illusionSurgery,
  charge: chargeFor('criticalPoint'),
};
