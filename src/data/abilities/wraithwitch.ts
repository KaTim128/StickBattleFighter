import type { AbilityDef, AbilityKit } from '../../abilities/ability-def';
import { chargeFor } from '../../abilities/ultimate-charge';

/**
 * Hexon's kit (owner, 26/12/2026): a hooded brute witch who fights with fists, boots, golden spectral chains and hex magic. He marks and
 * rushes, hooks enemies in (or himself to them), binds them from under the floor, and in his ultimate hangs everyone caught in his seal and slams
 * them down together. Values are PROVISIONAL (OQ-05).
 */
const GOLD = { deep: 0x3a2206, hot: 0xb06f10, bright: 0xf2b63c, core: 0xfff1c4, matter: 'steel' } as const;

const chainLook = {
  palette: GOLD,
  impact: {
    flashM: 0.8,
    sparks: 18,
    motes: 16,
    ringM: 1,
    groundFire: false,
    smokeColour: 0x2a1c08,
  },
  hitFlash: 0xffd36a,
} as const;

const hexbreaker: AbilityDef = {
  id: 'hexbreaker',
  name: 'Hexbreaker',
  label: 'HEX',
  description:
    'Brands the nearest enemy with a golden hex, storms in with a punch combination and finishes with a heavy downward blow that sets the hex off.',
  icon: 'hexbreaker',
  slot: 'a1',
  staminaCost: 30,
  cooldownS: 9,
  castS: 0.22,
  recoveryS: 0.45,
  aimRangeM: 6,
  moveFactor: 0,
  interruptible: true,
  payload: { damage: 26, knockbackMps: 0.8, heavy: false, strength: 400, impact: 'knuckle-heavy', noFlinch: true },
  delivery: {
    type: 'assault',
    approachSpeedMps: 15,
    maxApproachS: 0.44,
    reachM: 1.15,
    radiusM: 0.65,
    stabs: 3,
    stabIntervalS: 0.19,
    finalFactor: 2.3,
    finalStunS: 0.5,
    finalLook: {
      palette: GOLD,
      impact: { flashM: 1.4, sparks: 34, motes: 30, ringM: 1.8, groundFire: false, smokeColour: 0x3a2a0a },
      hitFlash: 0xfff1c4,
    },
    stabSfx: ['hex-punch-1', 'hex-punch-2', 'hex-detonate'],
  },
  vfx: 'hexbreaker',
  sfx: { cast: 'hex-brand', release: 'witch-rush', impact: 'hex-punch-1' },
  look: chainLook,
};

const soulSnatcher: AbilityDef = {
  id: 'soulSnatcher',
  name: 'Soul Snatcher',
  label: 'SNATCH',
  description:
    'Flings a thick golden chain up to {delivery.maxRangeM|metres}. The chain pulls whoever is lighter: a lighter enemy is hauled in to him, a heavier one is held while he hauls himself to it. Either way it ends with his spinning kick. A dodge slips it and a guard turns it aside.',
  icon: 'soul-snatcher',
  slot: 'a2',
  staminaCost: 30,
  cooldownS: 10,
  castS: 0.28,
  recoveryS: 0.4,
  aimRangeM: 9,
  moveFactor: 0,
  interruptible: true,
  payload: { damage: 22, knockbackMps: 0, heavy: false, strength: 200, noFlinch: true, impact: 'knuckle-light' },
  delivery: {
    type: 'chainHook',
    pulls: 'lighter',
    speedMps: 22,
    radiusM: 0.4,
    maxRangeM: 9,
    reelMps: 15,
    meetM: 0.75,
    windS: 0.22,
    finish: { damage: 82, knockbackMps: 11, heavy: true, strength: 800, impact: 'knuckle-heavy' },
  },
  vfx: 'soul-snatcher',
  sfx: { cast: 'chain-coil', release: 'chain-fling', impact: 'chain-hook' },
  look: chainLook,
};

const graveboundChains: AbilityDef = {
  id: 'graveboundChains',
  name: 'Gravebound Chains',
  label: 'BIND',
  description:
    'Sends chains under the floor after the nearest enemy. They burst up after a short moment: an enemy still standing there is wrapped, dragged down and held helpless for {delivery.holdS|secs}. Move, dodge or jump clear.',
  icon: 'gravebound-chains',
  slot: 'a3',
  staminaCost: 36,
  cooldownS: 22,
  castS: 0.35,
  recoveryS: 0.4,
  aimRangeM: 8,
  moveFactor: 0,
  interruptible: true,
  payload: { damage: 45, knockbackMps: 0, heavy: false, strength: 300, noFlinch: true },
  delivery: {
    type: 'graveChains',
    rangeM: 9,
    trackS: 0.35,
    warnS: 0.8,
    radiusM: 1.1,
    jumpOverM: 0.7,
    chains: 6,
    holdS: 4,
  },
  vfx: 'gravebound-chains',
  sfx: { cast: 'witch-burrow', release: 'grave-erupt', impact: 'grave-bind' },
  look: chainLook,
};

const twinChainReapers: AbilityDef = {
  id: 'twinChainReapers',
  name: 'Twin Chain Reapers',
  label: 'REAPERS',
  description:
    'Summons two hooked chain blades for {delivery.durationS|secs}. Taps cycle through a sweeping whiplash, a crushing overhead, a crossing strike and a spinning assault all round him.',
  icon: 'twin-chain-reapers',
  slot: 'a4',
  staminaCost: 35,
  cooldownS: 22,
  castS: 0.4,
  recoveryS: 0.25,
  aimRangeM: 3,
  moveFactor: 0.3,
  interruptible: true,
  payload: { damage: 0, knockbackMps: 0, heavy: false, strength: 0 },
  delivery: { type: 'arsenal', weapon: 'reapers', durationS: 8 },
  vfx: 'twin-chain-reapers',
  sfx: { cast: 'chain-coil', release: 'reaper-summon', impact: 'reaper-bite' },
  look: chainLook,
};

const hexboundPursuit: AbilityDef = {
  id: 'hexboundPursuit',
  name: 'Hexbound Pursuit',
  label: 'PURSUE',
  description:
    'Fires a golden hex up to {delivery.maxRangeM|metres}. If it marks an enemy, he drags himself along a chain to it and lands a flying knee. A miss leaves him where he stands.',
  icon: 'hexbound-pursuit',
  slot: 'a2',
  staminaCost: 28,
  cooldownS: 9,
  castS: 0.2,
  recoveryS: 0.4,
  aimRangeM: 10,
  moveFactor: 0,
  interruptible: true,
  payload: { damage: 18, knockbackMps: 0, heavy: false, strength: 200, noFlinch: true },
  delivery: {
    type: 'chainHook',
    pulls: 'self',
    speedMps: 19,
    radiusM: 0.4,
    maxRangeM: 10,
    reelMps: 17,
    meetM: 0.7,
    windS: 0.08,
    finish: { damage: 84, knockbackMps: 8, heavy: true, strength: 800, impact: 'knuckle-heavy' },
  },
  vfx: 'hexbound-pursuit',
  sfx: { cast: 'hex-brand', release: 'hex-bolt', impact: 'chain-snare' },
  look: chainLook,
};

const eclipseOfTheDamned: AbilityDef = {
  id: 'eclipseOfTheDamned',
  name: 'Eclipse of the Damned',
  label: 'ULT',
  description:
    'Unfolds a giant golden seal under his feet. Enemies inside are marked and have {delivery.warnS|secs} to get out. Whoever stays is chained, hauled together into the air and slammed down in one golden blast.',
  icon: 'eclipse-of-the-damned',
  slot: 'ult',
  staminaCost: 0,
  cooldownS: 1,
  castS: 0.9,
  recoveryS: 0.3,
  aimRangeM: 5,
  moveFactor: 0,
  interruptible: false,
  payload: { damage: 260, knockbackMps: 5, heavy: true, strength: 900, impact: 'knuckle-heavy', sure: true },
  delivery: {
    type: 'eclipse',
    radiusM: 6,
    growS: 0.7,
    warnS: 3.5,
    gatherS: 0.8,
    hangS: 0.7,
    slamS: 0.22,
    liftM: 2.1,
    clusterM: 1,
  },
  vfx: 'eclipse-of-the-damned',
  sfx: { cast: 'eclipse-chant', release: 'eclipse-open', impact: 'eclipse-crash' },
  look: {
    ...chainLook,
    charge: { gatherRadiusM: 1.4, motesPerS: 90, coreMaxM: 0 },
  },
};

export const WRAITHWITCH_KIT: AbilityKit = {
  comboIcon: 'witch-fist',
  heavyIcon: 'witch-hammer',
  a1: hexbreaker,
  a2: soulSnatcher,
  a3: graveboundChains,
  a4: twinChainReapers,
  a5: hexboundPursuit,
  ult: eclipseOfTheDamned,
  charge: chargeFor('eclipseOfTheDamned'),
};
