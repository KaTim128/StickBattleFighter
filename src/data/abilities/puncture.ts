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
    'Flicks a long needle up to {delivery.maxRangeM|metres}: {payload.damage} damage, whatever the target was doing is interrupted, and it moves and uses abilities {payload.slow.speedFactor|down}% slower for {payload.slow.durationS|secs}. It can be dodged or sidestepped.',
  // Texts saved for the darting strike it used to be: ignored, so the screen says what the needle does.
  retiredDescriptions: [
    'Darts forward up to {delivery.distanceM|metres} and strikes a nerve: {payload.damage} damage, whatever the target was doing is interrupted, and it moves and uses abilities {payload.slow.speedFactor|down}% slower for {payload.slow.durationS|secs}. It can be dodged.',
  ],
  icon: 'nerve-pin',
  slot: 'a1',
  staminaCost: 18,
  cooldownS: 5.5,
  castS: 0.18,
  recoveryS: 0.18,
  aimRangeM: 10,
  moveFactor: 0.8,
  interruptible: true,
  payload: {
    damage: 30,
    knockbackMps: 1,
    heavy: false,
    strength: 100,
    impact: 'knuckle-light',
    precise: true,
    interrupts: true,
    slow: { durationS: 1.5, speedFactor: 0.45 },
  },
  delivery: { type: 'projectile', speedMps: 28, radiusM: 0.24, maxRangeM: 10 },
  vfx: 'nerve-pin',
  sfx: { cast: 'needle-draw', release: 'needle-fly', impact: 'needle-pin' },
  look: { ...CLINIC_LOOK, flight: { trailPerS: 0, sparksPerS: 0, shimmer: false, needle: 0.34 } },
};

const deadArm: AbilityDef = {
  id: 'deadArm',
  name: 'Dead Arm',
  label: 'ARM',
  description:
    'Slips in on a curve up to {delivery.distanceM|metres} and jabs a syringe into the nerve above the elbow: {payload.damage} damage, and the target’s ability cooldowns are {payload.cooldownTax.factor|up}% longer for the rest of the match. It does not stack, and it can be dodged.',
  retiredDescriptions: [
    'Draws a syringe of nerve paralytic and drives the needle into the nerve above the elbow. Hits for 60 damage within 1.7 metres and numbs the arm: for 6 seconds the target deals 45% less damage.',
  ],
  icon: 'dead-arm',
  slot: 'a2',
  staminaCost: 25,
  cooldownS: 9,
  castS: 0.14,
  recoveryS: 0.18,
  aimRangeM: 3,
  moveFactor: 1,
  interruptible: true,
  payload: {
    damage: 45,
    knockbackMps: 2,
    heavy: false,
    strength: 200,
    impact: 'knuckle-light',
    precise: true,
    cooldownTax: { factor: 1.4 },
  },
  delivery: {
    type: 'dash',
    distanceM: 2.4,
    speedMps: 16,
    hitRadiusM: 0,
    arcRad: 0.6,
    finishSlash: { reachM: 0.85, radiusM: 0.35 },
  },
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
    'Sets himself, then dashes up to {delivery.distanceM|metres} into a neurological strike: {payload.damage} damage, and every regular ability of the target is locked for {payload.lockAll.durationS|secs} (its ultimate is not). Another hit does not restart the time. It can be dodged, and a miss leaves him open for {delivery.whiffS|secs}.',
  icon: 'forced-reflex',
  retiredFields: ['payload.disrupt'],
  slot: 'a3',
  staminaCost: 35,
  cooldownS: 16,
  castS: 0.32,
  recoveryS: 0.22,
  aimRangeM: 3.8,
  moveFactor: 0.4,
  interruptible: true,
  payload: {
    damage: 75,
    knockbackMps: 4,
    heavy: false,
    strength: 400,
    impact: 'knuckle-heavy',
    precise: true,
    lockAll: { durationS: 10 },
  },
  delivery: {
    type: 'dash',
    distanceM: 3.6,
    speedMps: 20,
    hitRadiusM: 0,
    arcRad: 0.35,
    whiffS: 0.6,
    finishSlash: { reachM: 0.9, radiusM: 0.4 },
  },
  vfx: 'forced-reflex',
  sfx: { cast: 'needle-draw', release: 'reflex-snap', impact: 'reflex-hit' },
  look: {
    ...CLINIC_LOOK,
    impact: {
      flashM: 0.7,
      sparks: 12,
      motes: 10,
      ringM: 1.3,
      smoke: 0,
      groundFire: false,
      smokeColour: 0x3a6a62,
      shake: 0.25,
    },
  },
};

/** Its id stays `adrenalinePoint` (its name until 26/12/2026), so saved settings and equipped loadouts keep working. */
const ironPulse: AbilityDef = {
  id: 'adrenalinePoint',
  name: 'Iron Pulse',
  label: 'PULSE',
  description:
    'A needle into his own pressure point, without stopping: whatever ails him is gone at once, and for {delivery.durationS|secs} no stun, slow, poison, wound, blindness, bond or ability lock can touch him. He runs {delivery.speedFactor|up}% faster, his dodges are {delivery.dodgeFactor|up}% faster and come back that much sooner, each tap attack that lands does {delivery.tapDamage} damage and each heavy attack {delivery.heavyDamage}.',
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
    label: 'IRON PULSE',
    durationS: 6,
    speedFactor: 1.15,
    damageTakenFactor: 1,
    immune: true,
    dodgeFactor: 1.2,
    tapDamage: 24,
    heavyDamage: 80,
  },
  vfx: 'critical-intervention',
  sfx: { cast: 'needle-draw', release: 'needle-rush', impact: 'intervention-hit' },
  look: CLINIC_LOOK,
};

/** His ultimate (owner, 24/12/2026): one precise injection that shuts the target's abilities and ultimate off for a while. */
const puncturePoint: AbilityDef = {
  id: 'puncturePoint',
  name: 'Puncture Point',
  label: 'POINT',
  description:
    'Takes aim with a specialised syringe, then lunges up to {delivery.distanceM|metres} and injects a pressure point in the upper body: {payload.damage} damage, and for {payload.lockAll.durationS|secs} the target cannot use any ability or their ultimate. Tap attacks, heavy attacks and movement still work. It can be dodged, and a miss does nothing and leaves him open for {delivery.whiffS|secs}.',
  icon: 'critical-point',
  slot: 'ult',
  staminaCost: 0,
  cooldownS: 16,
  castS: 0.5,
  recoveryS: 0.35,
  aimRangeM: 5,
  moveFactor: 0.2,
  interruptible: true,
  payload: {
    damage: 150,
    knockbackMps: 3,
    heavy: false,
    strength: 400,
    impact: 'knuckle-heavy',
    precise: true,
    lockAll: { durationS: 12, ultimate: true },
  },
  delivery: {
    type: 'dash',
    distanceM: 4.8,
    speedMps: 19,
    hitRadiusM: 0,
    arcRad: 0.35,
    whiffS: 1,
    finishSlash: { reachM: 0.95, radiusM: 0.4 },
  },
  castItem: 'syringe',
  vfx: 'critical-point',
  sfx: { cast: 'point-charge', release: 'critical-thrust', impact: 'critical-hit' },
  look: {
    ...CLINIC_LOOK,
    impact: {
      flashM: 0.6,
      sparks: 10,
      motes: 8,
      ringM: 1.1,
      smoke: 0,
      groundFire: false,
      smokeColour: 0x3a6a62,
      shake: 0.2,
    },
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
  cooldownS: 8,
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
    paralyseS: 0.2,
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
      'Every blow and ability that lands finds a pressure point. At 4 pressure points his next needle ability is 35% stronger, and they are spent. Everything he lands on a weakened opponent (abilities locked or slowed to recover, or moving slowed) does 12% more.',
    maxStacks: 4,
    durationS: 0,
    speedPerStack: 0,
    mastery: { threshold: 4, damageFactor: 1.35, windowS: 5 },
    exploit: 1.12,
  },
  a1: nervePin,
  a2: deadArm,
  a3: nerveLock,
  a4: ironPulse,
  a5: needleFan,
  ult: puncturePoint,
  charge: chargeFor('puncturePoint'),
};
