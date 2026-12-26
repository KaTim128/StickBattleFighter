import type { AbilityDef, AbilityKit, MagicLook } from '../../abilities/ability-def';
import { chargeFor } from '../../abilities/ultimate-charge';

/**
 * Brock's kit (owner, 11/12/2026): a medium earthbender who fights with raised stone. Ground Wall stamps a stone wall up in front of him that he can
 * punch forward; Ground Cannons hang four boulders round him and fire them one by one; Ground Step walks a line of slabs at an enemy while he stands still;
 * Seismic Spikes shoots three tall rocks up round a marked spot; Boulder Snare closes two stone hands round a marked spot; the ultimate, Tectonic Cataclysm, splits
 * the floor and raises pillars across a wide circle. Everything is data (the admin panel edits any number and the descriptions follow). Every attack
 * is aimed and shows a warning, so each can be dodged, and the wall and the snare can be broken. All numbers PROVISIONAL (OQ-05).
 */
const STONE = { deep: 0x2c2822, hot: 0x8a7f70, bright: 0xd9b36a, core: 0xfff0c8, matter: 'stone' } as const;

const STONE_LOOK: MagicLook = {
  palette: STONE,
  impact: { flashM: 0.6, sparks: 12, motes: 18, ringM: 1.6, smoke: 8, groundFire: false, smokeColour: 0x6a6054 },
  hitFlash: 0xe2c887,
};

const groundWall: AbilityDef = {
  id: 'groundWall',
  name: 'Ground Wall',
  label: 'WALL',
  description:
    'Stamps the floor and raises a stone wall {delivery.distM|metres} in front of him. The wall has {delivery.hp} health, stands for {delivery.lifeS|secs} and can be broken by enemies, who wear it down with blows and shots. His own melee blow launches it straight ahead at speed for up to {delivery.pushM|metres}. It breaks apart on the first enemy or object it hits, dealing {payload.damage} damage, and is gone.',
  icon: 'ground-wall',
  slot: 'a1',
  staminaCost: 25,
  cooldownS: 11,
  castS: 0.45,
  recoveryS: 0.4,
  aimRangeM: 0,
  moveFactor: 0.2,
  interruptible: true,
  payload: { damage: 60, knockbackMps: 6, heavy: true, strength: 1200, impact: 'knuckle-heavy' },
  delivery: {
    type: 'groundWall',
    distM: 2.2,
    widthM: 5.2,
    thicknessM: 0.7,
    hp: 260,
    lifeS: 12,
    riseS: 0.35,
    pushSpeedMps: 28,
    pushM: 12,
  },
  vfx: 'stone-wall',
  sfx: { cast: 'stone-stomp', release: 'stone-wall-rise', impact: 'stone-wall-hit' },
  look: STONE_LOOK,
};

const groundCannons: AbilityDef = {
  id: 'groundCannons',
  name: 'Ground Cannons',
  label: 'CANNON',
  description:
    'Tears {delivery.count} cannon-sized rocks out of the floor to hang round him. After {delivery.holdS|secs} they fire one after another at the nearest enemy, each flying up to {delivery.rangeM|metres} and bursting on the first body or wall it meets for {payload.damage} damage. Enemy walls are worn down by them, and a rock caught by a wall or a body is spent. If he is hit before they have all fired, the rocks still waiting sink back into the ground.',
  icon: 'ground-cannons',
  slot: 'a2',
  staminaCost: 30,
  cooldownS: 11,
  castS: 0.7,
  recoveryS: 0.7,
  aimRangeM: 14,
  moveFactor: 0.3,
  interruptible: true,
  payload: { damage: 60, knockbackMps: 5, heavy: true, strength: 1000, impact: 'knuckle-heavy' },
  delivery: {
    type: 'rockCannons',
    count: 4,
    ringM: 1.5,
    riseS: 0.5,
    holdS: 0.6,
    gapS: 0.35,
    speedMps: 15,
    radiusM: 0.5,
    rangeM: 14,
  },
  vfx: 'stone-cannons',
  sfx: { cast: 'stone-rumble', release: 'stone-cannon-fire', impact: 'stone-cannon-hit' },
  look: STONE_LOOK,
};

const groundStep: AbilityDef = {
  id: 'groundStep',
  name: 'Ground Step',
  label: 'STEP',
  description:
    'Stands his ground and stamps {delivery.steps} times, {delivery.stepS|secs} apart, heaving up one unbroken mountain ridge toward the enemy: each peak overlaps the last and is bigger than it, leaning at them, with the last one towering. Nobody can walk through the ridge. Whoever is standing where it rises takes {payload.damage} damage once, is thrown {delivery.liftM|metres} into the air and carried away from him, and takes {delivery.fallDamage} more damage when they land. Furniture there is knocked aside or broken. The ridge sinks after {delivery.lingerS|secs}.',
  icon: 'ground-step',
  slot: 'a3',
  staminaCost: 25,
  cooldownS: 11,
  castS: 0.5,
  recoveryS: 1.8,
  aimRangeM: 10,
  moveFactor: 0,
  interruptible: true,
  payload: { damage: 34, knockbackMps: 5, heavy: true, strength: 800, impact: 'knuckle-heavy' },
  delivery: {
    type: 'groundStep',
    steps: 4,
    stepS: 0.16,
    segM: 1.7,
    wallM: 2.8,
    startM: 2.4,
    widthM: 3.0,
    lingerS: 1.8,
    peakScales: [0.55, 0.8, 1.15, 1.6],
    tiltDeg: 40,
    liftS: 0.5,
    liftM: 2.2,
    fallDamage: 20, // the landing hurts once more, the same as Seismic Spikes' (owner, 17/12/2026)
    shoveMps: 9,
  },
  vfx: 'stone-step',
  sfx: { cast: 'stone-stomp', release: 'stone-step-thud', impact: 'stone-step-hit' },
  look: STONE_LOOK,
};

const seismicSpikes: AbilityDef = {
  id: 'seismicSpikes',
  name: 'Seismic Spikes',
  label: 'SPIKES',
  description:
    'Slams both palms down and cracks the ground around a spot up to {delivery.rangeM|metres} away. After {delivery.warnS|secs} {delivery.count} tall rocks shoot up there one after another, each at its own place. An enemy caught by one takes {payload.damage} damage and is thrown {delivery.liftM|metres} into the air, then takes {delivery.fallDamage} more on landing. Each enemy is hit only once.',
  icon: 'seismic-spikes',
  slot: 'a4',
  staminaCost: 35,
  cooldownS: 10,
  castS: 0.6,
  recoveryS: 0.5,
  aimRangeM: 9,
  moveFactor: 0.2,
  interruptible: true,
  payload: { damage: 105, knockbackMps: 0, heavy: true, strength: 1800, impact: 'knuckle-heavy' },
  delivery: {
    type: 'stoneSpikes',
    rangeM: 9,
    warnS: 0.9,
    count: 3,
    gapS: 0.09,
    // Together they cover the same ground as the single blow they came from.
    spreadM: 0.9,
    radiusM: 0.75,
    liftS: 0.8,
    liftM: 3,
    fallDamage: 20,
  },
  vfx: 'stone-spikes',
  sfx: { cast: 'stone-palms', release: 'stone-spikes-erupt', impact: 'stone-spikes-hit' },
  look: STONE_LOOK,
};

/** The fifth normal ability: sits on the bench by default and takes the place of the one in its `slot`. */
const boulderSnare: AbilityDef = {
  id: 'boulderSnare',
  name: 'Boulder Snare',
  label: 'SNARE',
  description:
    'Raises two enormous boulders on opposite sides of the spot where the nearest enemy stands, up to {delivery.rangeM|metres} away. After {delivery.warnS|secs} they close in on each other. An enemy still inside the circle is caught, drawn to the middle and trapped between them, unable to move for {delivery.holdS|secs} and taking {payload.damage} damage every {delivery.tickS|secs}, then the boulders break apart. An enemy who has left the circle is missed, since the boulders never follow.',
  icon: 'boulder-snare',
  slot: 'a4',
  staminaCost: 30,
  cooldownS: 14,
  castS: 0.6,
  recoveryS: 0.5,
  aimRangeM: 8,
  moveFactor: 0.2,
  interruptible: true,
  payload: { damage: 9, knockbackMps: 0, heavy: false, strength: 300, noFlinch: true, impact: 'knuckle-heavy' },
  delivery: { type: 'stoneHands', rangeM: 8, warnS: 0.8, closeS: 0.3, radiusM: 1.8, holdS: 2.4, tickS: 0.4 },
  vfx: 'stone-hands',
  sfx: { cast: 'stone-rumble', release: 'stone-hands-close', impact: 'stone-hands-crush' },
  look: STONE_LOOK,
};

const tectonicCataclysm: AbilityDef = {
  id: 'tectonicCataclysm',
  name: 'Tectonic Cataclysm',
  label: 'QUAKE',
  description:
    'Slams both fists into the ground. The floor shakes across a circle {delivery.radiusM|metres} wide at the spot he aimed at, and after {delivery.crackS|secs} {delivery.pillars} stone pillars erupt one after another in rings that leave no part of it untouched, each marked first by a warning ring. Each pillar hits any one enemy once, for {payload.damage} damage, and throws its victims {delivery.liftM|metres} up, and they take {delivery.fallDamage} more when they land. The last, enormous pillar rises in the middle and hits for much more. Every pillar is solid rock while it stands: nobody can walk or be carried through it. Anyone who leaves the circle in time is safe.',
  icon: 'tectonic-cataclysm',
  slot: 'ult',
  staminaCost: 0,
  cooldownS: 1,
  castS: 1.2,
  recoveryS: 1.2,
  aimRangeM: 8,
  moveFactor: 0,
  interruptible: false,
  payload: { damage: 85, knockbackMps: 0, heavy: true, strength: 1800, impact: 'knuckle-heavy' },
  delivery: {
    type: 'cataclysm',
    rangeM: 8,
    radiusM: 5.5,
    crackS: 1.6,
    pillars: 19,
    gapS: 0.1,
    warnS: 0.8,
    pillarRadiusM: 1.5,
    finalS: 1.0,
    finalRadiusM: 2.4,
    finalDamageFactor: 1.6,
    liftS: 0.7,
    liftM: 2.2,
    fallDamage: 35,
  },
  vfx: 'stone-cataclysm',
  sfx: { cast: 'stone-quake-charge', release: 'stone-quake-slam', impact: 'stone-quake-hit' },
  look: {
    palette: STONE,
    impact: { flashM: 1.0, sparks: 18, motes: 30, ringM: 2.6, smoke: 12, groundFire: false, smokeColour: 0x6a6054 },
    hitFlash: 0xf0d89a,
  },
};

export const QUARRION_KIT: AbilityKit = {
  comboIcon: 'quarrion-fists',
  heavyIcon: 'quarrion-maul',
  a1: groundWall,
  a2: groundCannons,
  a3: groundStep,
  a4: seismicSpikes,
  a5: boulderSnare,
  ult: tectonicCataclysm,
  charge: chargeFor('tectonicCataclysm'),
};
