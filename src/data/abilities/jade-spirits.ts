import type { AbilityDef, AbilityKit, MagicLook } from '../../abilities/ability-def';
import { chargeFor } from '../../abilities/ultimate-charge';
import { dormant } from './ink-summons';

/**
 * The blows the Spiritual Monk's spirits strike as abilities (their ordinary moves are not here): the Monkey King's four with his staff, the guardian's shield
 * bash, and the celestial's four. Each has its own wind-up, so all of them can be seen coming. Values are PROVISIONAL (OQ-05).
 */
const JADE = { deep: 0x04352a, hot: 0x18a86c, bright: 0x5ff0b0, core: 0xe2fff0, matter: 'energy' } as const;
const look = (ringM: number, shake = 0): MagicLook => ({
  palette: JADE,
  impact: { flashM: ringM * 0.5, sparks: 14, motes: 12, ringM, groundFire: false, ...(shake ? { shake } : {}) },
  hitFlash: 0xb8ffdc,
  telegraph: 'jade',
  directed: true,
});
const common = { staminaCost: 0, moveFactor: 0, interruptible: false } as const;

/** The Monkey King's staff obeys him: it reaches, carries him over, sweeps a ring round him and falls like a pillar. */
export const JADE_MONKEY_KIT: AbilityKit = {
  a1: {
    ...common,
    id: 'reachingStaff',
    name: 'Reaching Staff',
    label: 'REACH',
    description:
      'Points his staff and it shoots out {delivery.reachM|metres} in a straight line, striking everyone along it, then snaps back to its own length.',
    slot: 'a1',
    cooldownS: 6,
    castS: 0.42,
    recoveryS: 0.6,
    aimRangeM: 5.6,
    payload: { damage: 48, knockbackMps: 8, heavy: false, strength: 900, impact: 'knuckle-heavy' },
    delivery: { type: 'strike', reachM: 5.6, radiusM: 0.5 },
    vfx: 'reaching-staff',
    sfx: { cast: 'staff-ready', release: 'reaching-staff', impact: 'reaching-staff-hit' },
    look: look(1.4, 0.2),
  },
  a2: {
    ...common,
    id: 'cloudSomersault',
    name: 'Cloud Somersault',
    label: 'SOMERSAULT',
    description:
      'Leaps onto a wisp of cloud and turns head over heels through his enemies, his staff striking everyone he passes.',
    slot: 'a2',
    cooldownS: 6,
    castS: 0.26,
    recoveryS: 0.36,
    aimRangeM: 6,
    payload: { damage: 42, knockbackMps: 3, heavy: false, strength: 700, impact: 'knuckle-heavy' },
    delivery: { type: 'dash', distanceM: 6, speedMps: 13, hitRadiusM: 0.85 },
    vfx: 'cloud-somersault',
    sfx: { cast: 'cloud-step', release: 'cloud-somersault', impact: 'cloud-somersault-hit' },
    look: look(1.3, 0.2),
  },
  a3: {
    ...common,
    id: 'staffCyclone',
    name: 'Staff Cyclone',
    label: 'CYCLONE',
    description:
      'Lets his staff out to its full sweep and whirls right round with it, knocking back everyone within {delivery.radiusM|metres}.',
    slot: 'a3',
    cooldownS: 8,
    castS: 0.32,
    recoveryS: 0.55,
    aimRangeM: 2.2,
    payload: { damage: 46, knockbackMps: 7, heavy: false, strength: 1000, impact: 'knuckle-heavy' },
    delivery: { type: 'nova', radiusM: 2.3, telegraphS: 0.12 },
    vfx: 'staff-cyclone',
    sfx: { cast: 'staff-ready', release: 'staff-cyclone', impact: 'staff-cyclone-hit' },
    look: look(2.3, 0.3),
  },
  a4: {
    ...common,
    id: 'pillarSlam',
    name: 'Pillar Slam',
    label: 'PILLAR',
    description:
      'Vaults high over the ground on his staff and brings it down as thick as a pillar where he lands. Whoever is under it is knocked down.',
    slot: 'a4',
    cooldownS: 11,
    castS: 0.32,
    recoveryS: 0.65,
    aimRangeM: 7.5,
    payload: { damage: 60, knockbackMps: 6, heavy: true, strength: 1500, impact: 'knuckle-heavy' },
    delivery: { type: 'leap', maxRangeM: 7.5, airS: 0.62, peakM: 2.4, radiusM: 1.9 },
    vfx: 'pillar-slam',
    sfx: { cast: 'staff-ready', release: 'pillar-vault', impact: 'pillar-slam' },
    look: { ...look(1.9, 0.55), airBody: 'none' },
  },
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
    sfx: { cast: 'celestial-draw', release: 'celestial-sweep', impact: 'celestial-sweep-hit' },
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
    sfx: { cast: 'celestial-draw', release: 'celestial-cleave', impact: 'celestial-cleave-hit' },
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
    sfx: { cast: 'celestial-draw', release: 'celestial-thrust', impact: 'celestial-thrust-hit' },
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
    sfx: { cast: 'celestial-roar', release: 'celestial-slam', impact: 'celestial-slam-hit' },
    look: look(4.6, 0.9),
  }),
  ult: dormant('ult'),
  charge: chargeFor('celestialGuardian'),
};
