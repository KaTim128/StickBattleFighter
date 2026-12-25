import type { AbilityDef, AbilityKit, MagicLook } from '../../abilities/ability-def';
import { chargeFor } from '../../abilities/ultimate-charge';

/**
 * The Sorcerer (owner, 24/12/2026): a cloaked ranged spellcaster. His hands are deliberately weak; his spells carry the damage, each with a wind-up that
 * can be read, a cooldown, and a way to dodge or interrupt it. Every spell has its own colours so they cannot be mistaken for one another.
 */
const AZURE = { deep: 0x0c1f5c, hot: 0x2f6bff, bright: 0x8cc8ff, core: 0xf0f8ff } as const;
const VIOLET = { deep: 0x2a0f52, hot: 0x8a46e8, bright: 0xd3a8ff, core: 0xfbf2ff } as const;
const ROSE = { deep: 0x521030, hot: 0xe04a8c, bright: 0xffa8d0, core: 0xfff0f7 } as const;
const GOLD = { deep: 0x5a3a05, hot: 0xe8a524, bright: 0xffdc7a, core: 0xfffbe8 } as const;
const TEAL = { deep: 0x04403f, hot: 0x14b8a6, bright: 0x7ff5e4, core: 0xeffffc } as const;

const impactLook = (
  flashM: number,
  ringM: number,
  motes: number,
  shake: number,
  smokeColour: number,
): NonNullable<MagicLook['impact']> => ({
  flashM,
  ringM,
  motes,
  sparks: Math.round(motes * 0.6),
  smoke: 3,
  groundFire: false,
  smokeColour,
  shake,
});

const arcaneBolt: AbilityDef = {
  id: 'arcaneBolt',
  name: 'Arcane Bolt',
  label: 'BOLT',
  description:
    'Throws a fast, tight ball of energy from his hand, up to {delivery.maxRangeM|metres}: {payload.damage} damage with a small burst where it lands. It can be sidestepped or dodged.',
  icon: 'arcane-bolt',
  slot: 'a1',
  staminaCost: 18,
  cooldownS: 4.5,
  castS: 0.35,
  recoveryS: 0.3,
  aimRangeM: 12,
  moveFactor: 0.35,
  interruptible: true,
  payload: { damage: 80, knockbackMps: 4, heavy: false, strength: 250, impact: 'knuckle-heavy' },
  delivery: {
    type: 'projectile',
    speedMps: 22,
    radiusM: 0.3,
    maxRangeM: 12,
    explode: { radiusM: 0.9, damageFactor: 1, knockbackMps: 4 },
  },
  vfx: 'arcane-bolt',
  sfx: { cast: 'sorc-gather', release: 'sorc-bolt', impact: 'sorc-bolt-hit' },
  look: {
    spell: 'bolt',
    palette: AZURE,
    charge: { gatherRadiusM: 0.7, motesPerS: 16, coreMaxM: 0.16 },
    flight: { trailPerS: 14, sparksPerS: 12, shimmer: true },
    impact: impactLook(0.9, 1, 20, 0.25, 0x1d3a7a),
    hitFlash: 0x8cc8ff,
  },
};

const tripleOrb: AbilityDef = {
  id: 'tripleOrb',
  name: 'Triple Orb',
  label: 'ORBS',
  description:
    'Raises both hands and sends {delivery.burst.count} orbs one after another, each aimed as it leaves and each {payload.damage} damage. There is room to dodge between them.',
  icon: 'triple-orb',
  slot: 'a2',
  staminaCost: 26,
  cooldownS: 8,
  castS: 0.45,
  recoveryS: 0.7,
  aimRangeM: 11,
  moveFactor: 0.2,
  interruptible: true,
  payload: { damage: 48, knockbackMps: 2.5, heavy: false, strength: 200, impact: 'knuckle-light' },
  delivery: { type: 'projectile', speedMps: 14, radiusM: 0.32, maxRangeM: 11, burst: { count: 3, gapS: 0.3 } },
  vfx: 'triple-orb',
  sfx: { cast: 'sorc-gather', release: 'sorc-orb', impact: 'sorc-orb-hit' },
  look: {
    spell: 'triad',
    palette: VIOLET,
    charge: { gatherRadiusM: 0.9, motesPerS: 14, coreMaxM: 0.2 },
    flight: { trailPerS: 10, sparksPerS: 4, shimmer: true },
    impact: impactLook(0.6, 0.8, 16, 0.18, 0x3a1a6a),
    hitFlash: 0xd3a8ff,
  },
};

const cataclysm: AbilityDef = {
  id: 'chargedCataclysm',
  name: 'Charged Cataclysm',
  label: 'CHARGE',
  description:
    'Gathers a great sphere between his hands, standing still. Press again to let it go early, or it leaves by itself after {castS|secs}: up to {payload.damage} damage, a wide blast and a hard knockback. The longer the charge, the stronger. A hit breaks it.',
  icon: 'charged-cataclysm',
  slot: 'a3',
  staminaCost: 35,
  cooldownS: 14,
  castS: 1.8,
  recoveryS: 0.45,
  aimRangeM: 11,
  moveFactor: 0,
  interruptible: true,
  payload: { damage: 200, knockbackMps: 12, heavy: true, strength: 900, impact: 'knuckle-heavy' },
  delivery: {
    type: 'projectile',
    speedMps: 12,
    radiusM: 0.6,
    maxRangeM: 11,
    holdCharge: { minS: 0.5, minFactor: 0.4, aiReleaseWithinM: 3.5 },
    explode: { radiusM: 2, damageFactor: 1, knockbackMps: 12 },
  },
  vfx: 'charged-cataclysm',
  sfx: { cast: 'sorc-gather', release: 'sorc-cata', impact: 'sorc-cata-hit' },
  look: {
    spell: 'cataclysm',
    palette: ROSE,
    charge: { gatherRadiusM: 1.6, motesPerS: 24, coreMaxM: 0.55 },
    flight: { trailPerS: 36, sparksPerS: 22, shimmer: true },
    impact: impactLook(2, 2.4, 50, 0.6, 0x5a1a44),
    hitFlash: 0xffa8d0,
  },
};

const barrage: AbilityDef = {
  id: 'mysticBarrage',
  name: 'Mystic Barrage',
  label: 'BARRAGE',
  description:
    'Raises one hand and looses {delivery.burst.count} small bolts in quick succession, each {payload.damage} damage. Moving across the line escapes much of it.',
  icon: 'mystic-barrage',
  slot: 'a4',
  staminaCost: 30,
  cooldownS: 12,
  castS: 0.4,
  recoveryS: 1,
  aimRangeM: 10,
  moveFactor: 0.15,
  interruptible: true,
  payload: { damage: 22, knockbackMps: 0.8, heavy: false, strength: 120, impact: 'knuckle-light', noFlinch: true },
  delivery: {
    type: 'projectile',
    speedMps: 19,
    radiusM: 0.2,
    maxRangeM: 10,
    burst: { count: 8, gapS: 0.12, jitterRad: 0.12 },
  },
  vfx: 'mystic-barrage',
  sfx: { cast: 'sorc-gather', release: 'sorc-volley', impact: 'sorc-volley-hit' },
  look: {
    spell: 'barrage',
    palette: GOLD,
    charge: { gatherRadiusM: 0.6, motesPerS: 10, coreMaxM: 0.1 },
    flight: { trailPerS: 5, sparksPerS: 6, shimmer: false },
    impact: impactLook(0.35, 0.45, 8, 0.08, 0x6a4a12),
    hitFlash: 0xffdc7a,
  },
};

const arcaneRift: AbilityDef = {
  id: 'arcaneRift',
  name: 'Arcane Rift',
  label: 'RIFT',
  description:
    'Opens a circle of light in front of him and drives a beam through it for {delivery.durationS|secs}: {payload.damage} damage each pulse, up to {delivery.rangeM|metres}. He stands still, the beam turns only slowly, and a hit ends it.',
  icon: 'arcane-rift',
  slot: 'a4',
  staminaCost: 35,
  cooldownS: 16,
  castS: 0.9,
  recoveryS: 0.4,
  aimRangeM: 10,
  moveFactor: 0,
  interruptible: true,
  breaksOnHit: true,
  payload: { damage: 30, knockbackMps: 1, heavy: false, strength: 100, impact: 'knuckle-light', noFlinch: true },
  delivery: { type: 'beam', rangeM: 10, widthM: 0.9, durationS: 1.5, tickS: 0.25, turnRadPerS: 0.6 },
  vfx: 'arcane-rift',
  sfx: { cast: 'sorc-gather', release: 'sorc-rift', impact: 'sorc-rift-hit' },
  look: {
    spell: 'rift',
    palette: TEAL,
    charge: { gatherRadiusM: 1.1, motesPerS: 14, coreMaxM: 0.2 },
    portal: { radiusM: 0.75 },
    hitFlash: 0x7ff5e4,
  },
};

const celestialAnnihilation: AbilityDef = {
  id: 'celestialAnnihilation',
  name: 'Celestial Annihilation',
  label: 'ANNIHILATE',
  description:
    'Floats up and raises both hands: a vast sphere forms above him among turning symbols, is drawn down and crushed small between his hands, and is thrown. Up to {payload.damage} damage, a great blast and a huge knockback. The wind-up takes {castS|secs}, and a hit breaks it.',
  icon: 'celestial-annihilation',
  slot: 'ult',
  staminaCost: 0,
  cooldownS: 0,
  castS: 2.2,
  recoveryS: 0.6,
  aimRangeM: 14,
  moveFactor: 0,
  interruptible: true,
  payload: { damage: 340, knockbackMps: 16, heavy: true, strength: 1000, impact: 'knuckle-heavy' },
  delivery: {
    type: 'projectile',
    speedMps: 11,
    radiusM: 0.7,
    maxRangeM: 14,
    explode: { radiusM: 3.2, damageFactor: 1, knockbackMps: 16 },
  },
  vfx: 'celestial-annihilation',
  sfx: { cast: 'sorc-gather', release: 'sorc-star', impact: 'sorc-star-hit' },
  look: {
    spell: 'celestial',
    palette: GOLD,
    skyOrb: { radiusM: 1.1, heightM: 3.1, floatM: 0.45 },
    flight: { trailPerS: 50, sparksPerS: 34, shimmer: true },
    impact: impactLook(3.6, 3.6, 90, 0.95, 0x6a5418),
    hitFlash: 0xfffbe8,
  },
};

export const SORCERER_KIT: AbilityKit = {
  comboIcon: 'sorcerer-palm',
  heavyIcon: 'sorcerer-impulse',
  a1: arcaneBolt,
  a2: tripleOrb,
  a3: cataclysm,
  a4: barrage,
  a5: arcaneRift,
  ult: celestialAnnihilation,
  charge: chargeFor('celestialAnnihilation'),
};
