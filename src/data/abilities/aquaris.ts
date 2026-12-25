import type { AbilityDef, AbilityKit, MagicLook } from '../../abilities/ability-def';
import { chargeFor } from '../../abilities/ultimate-charge';

/**
 * Aquaris's kit (owner, 16/12/2026): a water-martial-arts fighter with a normal body and water about his hands, feet and attacks. Surf rides a stream
 * round the foe and a second press dashes through; Water Cannon is a sustained stream that slows only while it lands; Water Vortex is a ring of
 * water that stops shots (never blows) for four seconds; Water Orb bursts in a splash that blinds, slows and knocks down; Rising Currents erupts
 * three pillars round the foe that throw them up; Ocean's Wrath is a wave that carries and finally knocks down. All numbers PROVISIONAL (OQ-05)
 * and editable in the admin panel.
 */
const WATER = { deep: 0x0b3a78, hot: 0x1f7fe0, bright: 0x5fd0ff, core: 0xe6fbff, matter: 'water' } as const;

const WATER_LOOK: MagicLook = {
  palette: WATER,
  charge: { gatherRadiusM: 1.1, motesPerS: 90, coreMaxM: 0.24 },
  flight: { trailPerS: 100, sparksPerS: 30, shimmer: true },
  impact: { flashM: 0.7, sparks: 26, motes: 30, ringM: 1.5, smoke: 0, groundFire: false },
  hitFlash: 0xbdf0ff,
};

const surf: AbilityDef = {
  id: 'surf',
  name: 'Surf',
  label: 'SURF',
  description:
    'Rides a stream of water in a D-shaped curve: half a circle round the opponent at {delivery.orbitM|metres} from them, with the movement keys choosing the side, and as soon as the half circle is done a straight dash at the opponent, knocking down the opponent it touches on the spot, without pushing them away, and hurting them for {payload.damage} damage. The tide runs on a little way past them before it settles. If the half circle is not finished within {delivery.durationS|secs} the ride simply ends.',
  icon: 'surf',
  slot: 'a1',
  staminaCost: 25,
  cooldownS: 11,
  castS: 0.3,
  recoveryS: 0.25,
  aimRangeM: 0,
  moveFactor: 0,
  interruptible: true,
  breaksOnHit: true, // a blow on him ends it (owner, 17/12/2026)
  payload: { damage: 80, knockbackMps: 0, heavy: true, strength: 0, impact: 'knuckle-heavy' },
  delivery: {
    type: 'surf',
    durationS: 2,
    orbitM: 3.4,
    speedMps: 10.5,
    accelMps2: 24,
    dash: { speedMps: 19, hitRadiusM: 1.25 },
  },
  vfx: 'surf',
  sfx: { cast: 'surf-start', release: 'surf-dash', impact: 'surf-crash' },
  look: WATER_LOOK,
};

const waterCannon: AbilityDef = {
  id: 'waterCannon',
  name: 'Water Cannon',
  label: 'CANNON',
  description:
    'Gathers water between both hands for {castS|secs}, then pours a steady stream out for {delivery.durationS|secs}. It hits again and again for {payload.damage} damage a tick and pushes, and anyone in the stream is slowed until they get out of it. He stands still while it pours and turns it slowly. The floor it soaks stays wet for {delivery.wetFloor.durationS|secs}, and anyone running across it has a {delivery.wetFloor.slipChance|pct} percent chance of slipping and falling, rolled every {delivery.wetFloor.rollEveryS|secs} they keep running there.',
  icon: 'water-cannon',
  slot: 'a2',
  staminaCost: 30,
  cooldownS: 9,
  castS: 0.7,
  recoveryS: 0.5,
  aimRangeM: 8,
  moveFactor: 0,
  interruptible: true,
  breaksOnHit: true,
  payload: {
    damage: 12,
    knockbackMps: 2.2,
    heavy: false,
    strength: 260,
    slow: { durationS: 0.5, speedFactor: 0.45 },
  },
  delivery: {
    type: 'beam',
    rangeM: 7.5,
    widthM: 0.7,
    durationS: 2.4,
    tickS: 0.2,
    turnRadPerS: 1.8,
    scream: true,
    wetFloor: { durationS: 6, radiusM: 0.9, slipChance: 0.1, rollEveryS: 1, runMps: 3.5 },
  },
  vfx: 'water-cannon',
  sfx: { cast: 'cannon-gather', release: 'cannon-stream', impact: 'cannon-splash' },
  look: WATER_LOOK,
};

const waterVortex: AbilityDef = {
  id: 'waterVortex',
  name: 'Water Vortex',
  label: 'VORTEX',
  description:
    'Wraps himself in a wide, spinning wall of water for {delivery.durationS|secs}, standing well clear of him. Shots, bolts and beams break against it in a splash and do no damage; blows from a hand, foot or body still land.',
  icon: 'water-vortex',
  slot: 'a3',
  staminaCost: 25,
  cooldownS: 16,
  castS: 0.35,
  recoveryS: 0.25,
  aimRangeM: 0,
  moveFactor: 0,
  interruptible: true,
  breaksOnHit: true, // a blow on him ends it (owner, 17/12/2026)
  payload: { damage: 0, knockbackMps: 0, heavy: false, strength: 0 },
  delivery: { type: 'buff', shotWard: true, durationS: 4, speedFactor: 1, damageTakenFactor: 1 },
  vfx: 'water-vortex',
  sfx: { cast: 'vortex-cast', release: 'vortex-spin', impact: 'vortex-splash' },
  look: WATER_LOOK,
};

const waterOrb: AbilityDef = {
  id: 'waterOrb',
  name: 'Water Orb',
  label: 'ORB',
  description:
    'Spins a swirling sphere of water and hurls it. It flies up to {delivery.maxRangeM|metres} and can be dodged. On a hit it bursts into a big splash for {payload.damage} damage that knocks them down, blinds them for {payload.blindS|secs} and slows them for {payload.slow.durationS|secs}.',
  icon: 'water-orb',
  slot: 'a4',
  staminaCost: 30,
  cooldownS: 13,
  castS: 0.45,
  recoveryS: 0.3,
  aimRangeM: 10,
  moveFactor: 0.3,
  interruptible: true,
  payload: {
    damage: 76,
    knockbackMps: 7,
    heavy: true,
    strength: 380,
    blindS: 3,
    inkSplatS: 3,
    slow: { durationS: 3, speedFactor: 0.6 },
  },
  delivery: { type: 'projectile', speedMps: 14, radiusM: 0.4, maxRangeM: 10 },
  vfx: 'water-orb',
  sfx: { cast: 'orb-charge', release: 'orb-throw', impact: 'orb-burst' },
  look: { ...WATER_LOOK, impact: { flashM: 1.1, sparks: 40, motes: 48, ringM: 2.1, smoke: 0, groundFire: false } },
};

const risingCurrents: AbilityDef = {
  id: 'risingCurrents',
  name: 'Rising Currents',
  label: 'RISE',
  description:
    'Calls the water up: the ground ripples round the opponent and {delivery.count} pillars erupt one after another. Each hurts for {payload.damage} damage and throws the opponent into the air once, and the fall hurts again. The pillars stand for {delivery.lifeS|secs}.',
  icon: 'rising-currents',
  slot: 'a4',
  staminaCost: 35,
  cooldownS: 17,
  castS: 0.7,
  recoveryS: 0.4,
  aimRangeM: 10,
  moveFactor: 0,
  interruptible: true,
  payload: { damage: 52, knockbackMps: 1, heavy: false, strength: 300 },
  delivery: {
    type: 'pillars',
    count: 3,
    radiusM: 0.75,
    warnS: 0.6,
    staggerS: 0.5,
    spreadM: 3.6, // the others stand well clear of him (owner, 18/12/2026)
    lifeS: 4,
    lift: { liftS: 0.5, liftM: 1.8, fallDamage: 40 },
  },
  vfx: 'rising-currents',
  sfx: { cast: 'currents-call', release: 'currents-erupt', impact: 'pillar-burst' },
  look: WATER_LOOK,
};

const oceansWrath: AbilityDef = {
  id: 'oceansWrath',
  name: "Ocean's Wrath",
  label: 'WAVE',
  description:
    'Raises both arms and calls a great wave that rolls out across the arena for {delivery.rangeM|metres}. Everyone in it is hit for {payload.damage} damage again and again and carried along with it, and when it crashes the last blow knocks them down. Step out of its path, dodge it, or hide behind a pillar or any tall object and it misses.',
  icon: 'oceans-wrath',
  slot: 'ult',
  staminaCost: 0,
  cooldownS: 1,
  castS: 1.1,
  recoveryS: 0.6,
  aimRangeM: 18,
  moveFactor: 0,
  interruptible: false,
  payload: { damage: 36, knockbackMps: 0, heavy: false, strength: 200, noFlinch: true },
  delivery: {
    type: 'tide',
    speedMps: 10,
    rangeM: 18,
    widthM: 8.5,
    depthM: 4.5,
    tickS: 0.35,
    carryMps: 7.5,
    finish: { damage: 150, knockbackMps: 9, heavy: true, strength: 700, impact: 'knuckle-heavy' },
  },
  vfx: 'oceans-wrath',
  sfx: { cast: 'wave-summon', release: 'wave-roll', impact: 'wave-crash' },
  look: { ...WATER_LOOK, impact: { flashM: 1.4, sparks: 50, motes: 60, ringM: 3, smoke: 0, groundFire: false } },
};

export const AQUARIS_KIT: AbilityKit = {
  comboIcon: 'aquaris-palm',
  heavyIcon: 'aquaris-torrent',
  a1: surf,
  a2: waterCannon,
  a3: waterVortex,
  a4: waterOrb,
  a5: risingCurrents,
  ult: oceansWrath,
  charge: chargeFor('oceansWrath'),
};
