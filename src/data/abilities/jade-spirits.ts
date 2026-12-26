import type { AbilityDef, AbilityKit, MagicLook } from '../../abilities/ability-def';
import { chargeFor } from '../../abilities/ultimate-charge';
import { dormant } from './ink-summons';

/**
 * The blows the Spiritual Monk's spirits strike as abilities (their cuts and thrusts are ordinary moves): the knight's charge, the guardian's shield bash, and the
 * celestial's four. Each has its own wind-up, so all of them can be seen coming. Values are PROVISIONAL (OQ-05).
 */
const JADE = { deep: 0x04352a, hot: 0x18a86c, bright: 0x5ff0b0, core: 0xe2fff0, matter: 'energy' } as const;
const look = (ringM: number, shake = 0): MagicLook => ({
  palette: JADE,
  impact: { flashM: ringM * 0.5, sparks: 14, motes: 12, ringM, groundFire: false, ...(shake ? { shake } : {}) },
  hitFlash: 0xb8ffdc,
  telegraph: 'jade',
});
const common = { staminaCost: 0, moveFactor: 0, interruptible: false } as const;

/** The knight lowers his blade and runs his mark down. */
export const JADE_KNIGHT_KIT: AbilityKit = {
  a1: {
    ...common,
    id: 'knightCharge',
    name: 'Knight’s Charge',
    label: 'CHARGE',
    description: 'Levels his greatsword and charges in a straight line, hitting the first enemy he reaches.',
    slot: 'a1',
    cooldownS: 7,
    castS: 0.45,
    recoveryS: 0.55,
    aimRangeM: 8.5,
    payload: { damage: 48, knockbackMps: 7, heavy: false, strength: 900, impact: 'knuckle-heavy' },
    delivery: { type: 'dash', distanceM: 6.5, speedMps: 12, hitRadiusM: 0.75, collision: { radiusM: 1.2 } },
    vfx: 'knight-charge',
    sfx: { cast: 'knight-brace', release: 'knight-charge', impact: 'jade-cleave' },
    look: look(1.4, 0.2),
  },
  a2: dormant('a2'),
  a3: dormant('a3'),
  a4: dormant('a4'),
  ult: dormant('ult'),
  charge: chargeFor('celestialGuardian'),
};

/** The guardian throws both shields forward. */
export const JADE_GUARDIAN_KIT: AbilityKit = {
  a1: {
    ...common,
    id: 'shieldBash',
    name: 'Shield Bash',
    label: 'BASH',
    description: 'Drives both tower shields forward and shoves away whoever stands before them.',
    slot: 'a1',
    cooldownS: 1.6,
    castS: 0.24,
    recoveryS: 0.35,
    aimRangeM: 2.4,
    payload: { damage: 16, knockbackMps: 9, heavy: false, strength: 500, impact: 'knuckle-heavy' },
    delivery: { type: 'strike', reachM: 1.35, radiusM: 0.85 },
    vfx: 'shield-bash',
    sfx: { cast: 'shield-heave', release: 'shield-bash', impact: 'shield-bash-hit' },
    look: look(1.2),
  },
  a2: dormant('a2'),
  a3: dormant('a3'),
  a4: dormant('a4'),
  ult: dormant('ult'),
  charge: chargeFor('celestialGuardian'),
};

const celestial = (def: Omit<AbilityDef, keyof typeof common | 'cooldownS'>): AbilityDef => ({
  ...common,
  cooldownS: 0.5,
  ...def,
});

export const JADE_CELESTIAL_KIT: AbilityKit = {
  a1: celestial({
    id: 'celestialSweep',
    name: 'Horizon Sweep',
    label: 'SWEEP',
    description: 'One level sweep of the burning greatsword, all the way round.',
    slot: 'a1',
    castS: 0.5,
    recoveryS: 0.4,
    aimRangeM: 6,
    payload: { damage: 55, knockbackMps: 3, heavy: false, strength: 1200, impact: 'knuckle-heavy' },
    delivery: { type: 'nova', radiusM: 3, telegraphS: 0.3 },
    vfx: 'celestial-sweep',
    sfx: { cast: 'celestial-draw', release: 'celestial-sweep', impact: 'jade-cleave' },
    look: look(3, 0.4),
  }),
  a2: celestial({
    id: 'celestialCleave',
    name: 'Crownfall',
    label: 'CLEAVE',
    description: 'Brings the greatsword down over its head onto one spot.',
    slot: 'a2',
    castS: 0.55,
    recoveryS: 0.4,
    aimRangeM: 6,
    payload: { damage: 70, knockbackMps: 3, heavy: false, strength: 1500, impact: 'knuckle-heavy' },
    delivery: { type: 'nova', radiusM: 1.9, telegraphS: 0.35, atTarget: true },
    vfx: 'celestial-cleave',
    sfx: { cast: 'celestial-draw', release: 'celestial-cleave', impact: 'jade-cleave' },
    look: look(2, 0.5),
  }),
  a3: celestial({
    id: 'celestialThrust',
    name: 'Dawn Thrust',
    label: 'THRUST',
    description: 'A long thrust straight ahead.',
    slot: 'a3',
    castS: 0.55,
    recoveryS: 0.45,
    aimRangeM: 6,
    payload: { damage: 60, knockbackMps: 4, heavy: false, strength: 1300, impact: 'knuckle-heavy' },
    delivery: { type: 'strike', reachM: 4, radiusM: 0.9 },
    vfx: 'celestial-thrust',
    sfx: { cast: 'celestial-draw', release: 'celestial-thrust', impact: 'jade-thrust' },
    look: look(1.8, 0.4),
  }),
  a4: celestial({
    id: 'celestialJudgement',
    name: 'Worldbreaker',
    label: 'SLAM',
    description: 'Drives the greatsword into the ground; the shockwave throws everyone near off their feet.',
    slot: 'a4',
    castS: 0.7,
    recoveryS: 1,
    aimRangeM: 6,
    payload: {
      damage: 130,
      knockbackMps: 12,
      heavy: true,
      strength: 2200,
      impact: 'knuckle-heavy',
      falloff: { fullWithinM: 2, minFactor: 0.6 },
    },
    delivery: { type: 'nova', radiusM: 4.6, telegraphS: 0.55 },
    vfx: 'celestial-judgement',
    sfx: { cast: 'celestial-roar', release: 'celestial-slam', impact: 'jade-cleave' },
    look: look(4.6, 0.9),
  }),
  ult: dormant('ult'),
  charge: chargeFor('celestialGuardian'),
};
