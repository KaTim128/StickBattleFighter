import type { AbilityKit, MagicLook } from '../../abilities/ability-def';
import { chargeFor } from '../../abilities/ultimate-charge';
import { dormant } from './ink-summons';

/**
 * The blows the Spiritual Monk's spirits strike as abilities (their ordinary moves are not here): the Monkey King's four with his staff and the guardian's
 * shield bash. Each has its own wind-up, so all of them can be seen coming. Values are PROVISIONAL (OQ-05).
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
      'Points his staff and it shoots out {delivery.reachM|metres} in a straight line, striking everyone it touches and throwing them back, then snaps back to its own length.',
    slot: 'a1',
    cooldownS: 6,
    castS: 0.42,
    recoveryS: 0.6,
    aimRangeM: 5.6,
    payload: { damage: 48, knockbackMps: 11, heavy: false, strength: 900, impact: 'knuckle-heavy' },
    delivery: { type: 'strike', reachM: 5.6, radiusM: 0.35, extend: { outS: 0.1, holdS: 0.16 } },
    vfx: 'reaching-staff',
    icon: 'reaching-staff',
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
    icon: 'cloud-somersault',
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
    icon: 'staff-cyclone',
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
    icon: 'pillar-slam',
    sfx: { cast: 'staff-ready', release: 'pillar-vault', impact: 'pillar-slam' },
    look: { ...look(1.9, 0.55), airBody: 'none' },
  },
  ult: dormant('ult'),
  charge: chargeFor('jadeMonkeyKing'),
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
  charge: chargeFor('jadeMonkeyKing'),
};
