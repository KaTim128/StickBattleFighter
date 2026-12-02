import type { AbilityKit } from '../../abilities/ability-def';
import { chargeFor } from '../../abilities/ultimate-charge';

/**
 * Rawa's kit (owner spec 6.2, 02/12/2026): a swamp Silat fighter with a curved sabit knife. Kelp Snare roots a target and slows it; Bog Mist is a patch of
 * swamp mist that slows whoever stays in it; Wither Spores slow how fast the target's ability cooldowns recover (abilities already ready stay usable);
 * Sabit Flow is a five-strike Silat combination with a rising finisher; Belit Akar (the fifth ability) hooks the target on a root and pulls it in for a short
 * strike; the ultimate, Akar Bisa, is a poisonous root the player steers across the arena: it poisons and weakens whoever it catches. Every status refreshes and
 * never stacks without a cap, and nothing covers the arena: the roots and the mist can be dodged, outrun or walked out of. Values are PROVISIONAL (OQ-05).
 */
const SWAMP = { deep: 0x1c241a, hot: 0x56684a, bright: 0x93a584, core: 0xdde4c8 } as const;
const puff = (ringM: number, shake: number) => ({
  flashM: ringM * 0.5,
  sparks: 8,
  motes: 26,
  ringM,
  smoke: 3,
  groundFire: false,
  smokeColour: 0x4a5444,
  shake,
});

export const RAWA_KIT: AbilityKit = {
  comboIcon: 'sabit-slash',
  heavyIcon: 'root-rend',
  // A1 (Q): Kelp Snare. A root lashes out along the ground and snares the first fighter it meets.
  a1: {
    id: 'kelpSnare',
    name: 'Kelp Snare',
    label: 'SNARE',
    description:
      'Lashes a rooted tendril along the ground. The first opponent it reaches is caught and slowed to about half speed for 2.5 seconds. Sidestep it and it finds nothing.',
    icon: 'kelp-snare',
    slot: 'a1',
    staminaCost: 22,
    cooldownS: 8,
    castS: 0.28,
    recoveryS: 0.35,
    aimRangeM: 8,
    moveFactor: 0.3,
    interruptible: true,
    payload: { damage: 22, knockbackMps: 0.8, heavy: false, strength: 240, impact: 'knuckle-light', noFlinch: true, slow: { durationS: 2.5, speedFactor: 0.55 } },
    delivery: { type: 'projectile', speedMps: 13, radiusM: 0.4, maxRangeM: 8 },
    vfx: 'kelp-snare',
    sfx: { cast: 'kelp-rustle', release: 'kelp-lash', impact: 'kelp-snare' },
    look: { palette: SWAMP, flight: { trailPerS: 80, sparksPerS: 0, shimmer: false, vine: 'kelp' }, impact: puff(1.0, 0.15), hitFlash: 0xa9b898 },
  },
  // A2 (E): Bog Mist. A patch of swamp mist that slows everyone who stays in it.
  a2: {
    id: 'bogMist',
    name: 'Bog Mist',
    label: 'MIST',
    description:
      'Calls a patch of swamp mist 2.6 metres wide where he aims. For 5 seconds anyone standing in it moves at about 60 per cent speed and sees a little less; leaving the mist frees them at once. He is not slowed by it.',
    icon: 'bog-mist',
    slot: 'a2',
    staminaCost: 28,
    cooldownS: 14,
    castS: 0.4,
    recoveryS: 0.4,
    aimRangeM: 6,
    moveFactor: 0.3,
    interruptible: true,
    payload: { damage: 8, knockbackMps: 0, heavy: false, strength: 100, impact: 'knuckle-light', noFlinch: true },
    delivery: { type: 'cloud', radiusM: 2.6, lifeS: 5, armS: 0.4, fog: { sightM: 8, speedFactor: 0.6, chipDps: 0, stackAfterS: 999 } },
    vfx: 'bog-mist',
    sfx: { cast: 'bog-gurgle', release: 'bog-hiss', impact: 'bog-seep' },
    look: { palette: SWAMP, impact: puff(2.6, 0.1), hitFlash: 0xa9b898 },
  },
  // A3 (F): Wither Spores. A puff of spores that slows the target's cooldown recovery.
  a3: {
    id: 'witherSpores',
    name: 'Wither Spores',
    label: 'SPORES',
    description:
      'Blows a cloud of spores at the opponent. If it reaches them, for 6 seconds their abilities take twice as long to come off cooldown. Anything already ready stays usable, and a second dose only refreshes the time.',
    icon: 'wither-spores',
    slot: 'a3',
    staminaCost: 26,
    cooldownS: 13,
    castS: 0.3,
    recoveryS: 0.35,
    aimRangeM: 7,
    moveFactor: 0.3,
    interruptible: true,
    payload: { damage: 12, knockbackMps: 0.5, heavy: false, strength: 160, impact: 'knuckle-light', noFlinch: true, witherCooldown: { durationS: 6, factor: 0.5 } },
    delivery: { type: 'projectile', speedMps: 10, radiusM: 0.5, maxRangeM: 7 },
    vfx: 'wither-spores',
    sfx: { cast: 'spore-puff', release: 'spore-drift', impact: 'spore-burst' },
    look: { palette: SWAMP, flight: { trailPerS: 60, sparksPerS: 0, shimmer: true, spore: true }, impact: puff(1.4, 0.1), hitFlash: 0xc4cdb0 },
  },
  // A4 (R): Sabit Flow. A five-strike Silat combination.
  a4: {
    id: 'sabitFlow',
    name: 'Sabit Flow',
    label: 'FLOW',
    description:
      'Flows in on the nearest opponent within 5 metres with a Silat combination: two diagonal cuts, a sweeping cut, a low rotation, then a rising finisher that hits harder. Every strike has to connect: if no one is reached the blade only cuts the air.',
    icon: 'sabit-flow',
    slot: 'a4',
    staminaCost: 32,
    cooldownS: 11,
    castS: 0.18,
    recoveryS: 0.55,
    aimRangeM: 5,
    moveFactor: 0,
    interruptible: true,
    payload: { damage: 13, knockbackMps: 1.2, heavy: false, strength: 380, impact: 'knuckle-light', noFlinch: false },
    delivery: { type: 'assault', approachSpeedMps: 12, maxApproachS: 0.42, reachM: 1.2, radiusM: 0.65, stabs: 5, stabIntervalS: 0.14, finalFactor: 1.9 },
    vfx: 'sabit-flow',
    sfx: { cast: 'sabit-draw', release: 'sabit-rush', impact: 'sabit-cut' },
    look: { palette: SWAMP, flight: { trailPerS: 90, sparksPerS: 0, shimmer: false }, impact: puff(0.7, 0.2), hitFlash: 0xa9b898 },
  },
  // A5 (alternate): Belit Akar. A sabit hook and root pull.
  a5: {
    id: 'belitAkar',
    name: 'Belit Akar',
    label: 'BELIT',
    description:
      'Hooks the opponent with the sabit and a root and drags them in toward him, heavier fighters more slowly, then finishes with a short Silat strike. A wall or a piece of furniture in the way stops the pull.',
    icon: 'belit-akar',
    slot: 'a4',
    staminaCost: 30,
    cooldownS: 12,
    castS: 0.3,
    recoveryS: 0.45,
    aimRangeM: 6,
    moveFactor: 0.2,
    interruptible: true,
    payload: {
      damage: 14,
      knockbackMps: 0.5,
      heavy: false,
      strength: 300,
      impact: 'knuckle-light',
      noFlinch: true,
      pull: { speedMps: 9, stopM: 1.1, refKg: 80, followUp: { damage: 30, knockbackMps: 3, heavy: true, strength: 500, impact: 'knuckle-heavy' } },
    },
    delivery: { type: 'projectile', speedMps: 16, radiusM: 0.35, maxRangeM: 6 },
    vfx: 'belit-akar',
    sfx: { cast: 'root-creak', release: 'root-hook', impact: 'root-yank' },
    look: { palette: SWAMP, flight: { trailPerS: 100, sparksPerS: 0, shimmer: false, vine: 'root' }, impact: puff(0.9, 0.2), hitFlash: 0xa9b898 },
  },
  // Ultimate: Akar Bisa. A poisonous root the player steers.
  ult: {
    id: 'akarBisa',
    name: 'Akar Bisa',
    label: 'AKAR BISA',
    description:
      'Sends a poisonous root crawling from his hands for 3.2 seconds. You steer it (mouse or swipe) while he stands almost still. Whoever it touches is poisoned and weakened: for 6 seconds they deal 20 per cent less damage. The root is narrow and slow to turn, so it can be dodged or walked out of.',
    icon: 'akar-bisa',
    slot: 'ult',
    staminaCost: 0,
    cooldownS: 0,
    castS: 0.6,
    recoveryS: 0.5,
    aimRangeM: 7,
    moveFactor: 0.2,
    interruptible: true,
    breaksOnHit: true,
    payload: { damage: 10, knockbackMps: 0, heavy: false, strength: 120, impact: 'knuckle-light', noFlinch: true, poison: 1, decay: { durationS: 6, attackFactor: 0.8, defenceFactor: 1 } },
    delivery: { type: 'beam', scream: true, rangeM: 7, widthM: 0.7, durationS: 3.2, tickS: 0.4, turnRadPerS: 1.6 },
    vfx: 'akar-bisa',
    sfx: { cast: 'akar-rise', release: 'akar-roar', impact: 'akar-sting' },
    look: { palette: SWAMP, beamStyle: 'vine', impact: puff(1.2, 0.2), hitFlash: 0xa9b898 },
  },
  charge: chargeFor('akarBisa'),
};
