import type { AbilityDef, AbilityKit, MagicLook } from '../../abilities/ability-def';
import { chargeFor } from '../../abilities/ultimate-charge';

/**
 * Kahrok's kit (owner, 21/12/2026): a heavy hunter who fights with the tools of the hunt. A sharp boomerang that only comes back from a clean throw, a rope net that
 * holds a target's legs, a thrown spear that pierces from far away and a club that ends fights; Tribal Spear Warriors sits on the bench as the
 * fifth ability. His tap combo is a tomahawk that bleeds what it cuts. His
 * ultimate, Call of the Ancients, blows a horn that calls a great bison in into the arena to trample whoever he is hunting. The passive, Hunter's Patience, rewards landing
 * his marked throws and blows: four of them make the next one hit harder. Everything is data (the admin panel edits any number and the descriptions
 * follow). All numbers PROVISIONAL (OQ-05).
 */
const PLAINS = { deep: 0x3a2412, hot: 0xb9824a, bright: 0xe8c48a, core: 0xfff4de, matter: 'stone' } as const;

const PLAINS_LOOK: MagicLook = {
  palette: PLAINS,
  impact: { flashM: 0.4, sparks: 5, motes: 6, ringM: 1, smoke: 0.3, groundFire: false, smokeColour: 0x8a6a48 },
  hitFlash: 0xf3d9a8,
};

const BOOMERANG_LOOK: MagicLook = {
  ...PLAINS_LOOK,
  flight: { trailPerS: 0, sparksPerS: 0, shimmer: false, thrown: 'boomerang' },
};
const SPEAR_LOOK: MagicLook = {
  ...PLAINS_LOOK,
  flight: { trailPerS: 0, sparksPerS: 0, shimmer: false, thrown: 'spear' },
};

const sharpBoomerang: AbilityDef = {
  id: 'sharpBoomerang',
  name: 'Sharp Boomerang',
  label: 'RANG',
  description:
    'Whips a hooked, bone-edged boomerang out to {delivery.maxRangeM|metres}. It slices for {payload.damage} damage and drops where it hits. Blocked or struck out of the air, it is lost too. If it meets nothing it curves back and he catches it, ready to throw again after {delivery.returning.cleanOnly.catchCooldownS|secs}; a lost boomerang waits the full cooldown. It can be dodged.',
  icon: 'sharp-boomerang',
  slot: 'a1',
  staminaCost: 20,
  cooldownS: 8,
  castS: 0.3,
  recoveryS: 0.3,
  aimRangeM: 8,
  moveFactor: 0.4,
  interruptible: true,
  holdsCooldown: true,
  payload: { damage: 36, knockbackMps: 3, heavy: false, strength: 160, impact: 'knuckle-light', precise: true },
  delivery: {
    type: 'projectile',
    speedMps: 18,
    radiusM: 0.34,
    maxRangeM: 8,
    returning: { returnFactor: 0.7, cleanOnly: { catchCooldownS: 1 } },
  },
  vfx: 'sharp-boomerang',
  sfx: { cast: 'boomerang-draw', release: 'boomerang-whirr', impact: 'boomerang-slice' },
  look: BOOMERANG_LOOK,
  castItem: 'boomerang',
};

const huntersNet: AbilityDef = {
  id: 'huntersNet',
  name: "Hunter's Net",
  label: 'NET',
  description:
    'Hurls a weighted rope net at the nearest opponent within {delivery.rangeM|metres}. For a moment it only opens: an opponent that jumps, leaps or is launched in that moment is missed. One that stays on the ground is caught, and the net holds it for {delivery.holdS|secs}: no walking, running, jumping, dodging, guarding or normal attacks. Abilities and the ultimate still work, though the net keeps the opponent where it is.',
  icon: 'hunters-net',
  slot: 'a2',
  staminaCost: 28,
  cooldownS: 15,
  castS: 0.45,
  recoveryS: 0.35,
  aimRangeM: 7,
  moveFactor: 0.3,
  interruptible: true,
  payload: { damage: 0, knockbackMps: 0, heavy: false, strength: 0 },
  delivery: { type: 'legTrap', rangeM: 7, reactS: 0.45, holdS: 2.6, style: 'net' },
  castItem: 'net',
  vfx: 'hunters-net',
  sfx: { cast: 'rope-whirl', release: 'net-snare', impact: 'net-tangle' },
  look: PLAINS_LOOK,
};

const spearThrow: AbilityDef = {
  id: 'spearThrow',
  name: 'Spear Throw',
  label: 'SPEAR',
  description:
    'Hurls a long hunting spear up to {delivery.maxRangeM|metres}, fast and flat. It hits for {payload.damage} damage and knocks the target back hard. It can be dodged.',
  icon: 'spear-throw',
  slot: 'a3',
  staminaCost: 30,
  cooldownS: 12,
  castS: 0.4,
  recoveryS: 0.4,
  aimRangeM: 14,
  moveFactor: 0.3,
  interruptible: true,
  payload: { damage: 64, knockbackMps: 7, heavy: true, strength: 300, impact: 'knuckle-heavy', precise: true },
  delivery: { type: 'projectile', speedMps: 34, radiusM: 0.2, maxRangeM: 14 },
  vfx: 'spear-throw',
  sfx: { cast: 'spear-draw', release: 'spear-fly', impact: 'spear-pierce' },
  look: SPEAR_LOOK,
  castItem: 'spear',
};

const heavyClub: AbilityDef = {
  id: 'heavyClub',
  name: 'Whirling Club',
  label: 'CLUB',
  description:
    'Grips the great club in both hands and spins, swinging it three times in a row, each swing harder than the last. The swings start at {payload.damage} damage and the third knocks the target down. If the third swing has hit nobody, nothing else happens.',
  icon: 'heavy-club',
  slot: 'a4',
  staminaCost: 35,
  cooldownS: 17,
  castS: 0.35,
  recoveryS: 0.5,
  aimRangeM: 1.4,
  moveFactor: 0.15,
  interruptible: true,
  payload: {
    damage: 36,
    knockbackMps: 6,
    heavy: false,
    strength: 500,
    impact: 'knuckle-heavy',
    precise: true,
  },
  delivery: {
    type: 'flurry',
    durationS: 1.9,
    moveSpeedMps: 4,
    steered: false,
    tracks: { trackM: 6 },
    closeInM: 1.0,
    stepMps: 1.6,
    hits: [
      {
        atS: 0.4,
        shape: 'circle',
        reachM: 1.4,
        damageFactor: 0.55,
        knockbackFactor: 0.5,
        noFlinch: true,
        sfx: 'club-whoosh',
      },
      {
        atS: 0.95,
        shape: 'circle',
        reachM: 1.4,
        damageFactor: 1,
        knockbackFactor: 1,
        noFlinch: true,
        sfx: 'club-whoosh',
      },
      {
        atS: 1.5,
        shape: 'circle',
        reachM: 1.4,
        damageFactor: 1.8,
        knockbackFactor: 1.8,
        heavy: true,
        impact: 'knuckle-heavy',
        sfx: 'club-crush',
      },
    ],
  },
  castItem: 'club',
  vfx: 'heavy-club',
  sfx: { cast: 'club-raise', release: 'club-whoosh', impact: 'club-crush' },
  look: {
    ...PLAINS_LOOK,
    impact: { flashM: 0.8, sparks: 8, motes: 10, ringM: 1.6, smoke: 0.7, groundFire: false, smokeColour: 0x8a6a48 },
  },
};

/** The fifth normal ability: sits on the bench by default and takes the place of the one in its `slot`. */
const tribalSpearWarriors: AbilityDef = {
  id: 'tribalSpearWarriors',
  name: 'Tribal Spear Warriors',
  label: 'TRIBE',
  description:
    'Strikes the ground with his tomahawk and calls two young spear warriors of his people to his sides for {delivery.lifeS|secs}. They close on opponents from different sides, poke with long stone-tipped spears and draw back before the next thrust. A poke is light, never knocks anyone down or staggers them, and now and then nudges them back. The warriors can be knocked out, and they leave at once if he falls.',
  icon: 'tribal-spear-warriors',
  slot: 'a2',
  staminaCost: 35,
  cooldownS: 22,
  castS: 0.6,
  recoveryS: 0.35,
  aimRangeM: 10,
  moveFactor: 0,
  interruptible: true,
  payload: { damage: 0, knockbackMps: 0, heavy: false, strength: 0 },
  delivery: {
    type: 'summon',
    character: 'tribal-warrior',
    squad: ['tribal-warrior', 'tribal-warrior-ochre'],
    count: 2,
    lifeS: 12,
    maxAlive: 2,
    near: 'sides',
    spear: { restS: 1.5, shoveChance: 0.25, shoveMps: 2.6, shoveS: 0.14 },
  },
  castItem: 'tomahawk',
  vfx: 'tribal-spear-warriors',
  sfx: { cast: 'tribe-raise', release: 'tribe-strike', impact: 'tribe-rise' },
  look: PLAINS_LOOK,
};

const callOfTheAncients: AbilityDef = {
  id: 'callOfTheAncients',
  name: 'Call of the Ancients',
  label: 'ULT',
  description:
    'Raises his tribal horn and blows the call of the Ancients. A colossal bison gallops onto the arena floor from its edge, lowers its head and paws the ground while its path shows on the floor, then charges along that wide curve. It barely corrects, so step off the line, jump or dodge it; after a miss it runs on, slows, comes about and lines up again. Every opponent its horns land on takes {payload.damage} damage and is hurled away, and it does not stop: it shoulders through the next one and charges on for {delivery.durationS|secs}. It has {delivery.hp} health and can be struck down.',
  icon: 'call-of-the-ancients',
  slot: 'ult',
  staminaCost: 0,
  cooldownS: 1,
  castS: 1.1,
  recoveryS: 0.5,
  aimRangeM: 12,
  moveFactor: 0.1,
  interruptible: true,
  payload: { damage: 95, knockbackMps: 13, heavy: true, strength: 500, impact: 'knuckle-heavy' },
  delivery: {
    type: 'bull',
    style: 'bison',
    leap: { lengthM: 4.2, heightM: 1.9 },
    formS: 1.1,
    pawS: 0.9,
    speedMps: 14,
    accelMps2: 22,
    turnRadPerS: 2.8,
    commitM: 2.4,
    chargeS: 2.8,
    slowS: 0.9,
    durationS: 12,
    scale: 1,
    rampage: { rehitS: 1.1, recoverFactor: 0.6 },
    curve: {
      bendRad: 0.55,
      minRadiusM: 5,
      lockS: 0.45,
      commitS: 0.35,
      correctRadPerS: 0.45,
      correctRad: 0.18,
      followS: 0.45,
      walkMps: 4.5,
      jumpOverM: 0.7,
    },
    spawnM: 4,
    arrive: { edgeM: 2.4, runM: 2.6 },
    radiusM: 1.4,
    hp: 400,
  },
  castItem: 'horn',
  vfx: 'call-of-the-ancients',
  sfx: { cast: 'ancients-horn', release: 'bison-stampede', impact: 'bison-ram' },
  look: {
    palette: PLAINS,
    impact: { flashM: 1, sparks: 12, motes: 14, ringM: 2.2, smoke: 1.2, groundFire: false, smokeColour: 0x8a6a48 },
    hitFlash: 0xf3d9a8,
  },
};

export const KAHROK_KIT: AbilityKit = {
  comboIcon: 'kahrok-club',
  heavyIcon: 'kahrok-smash',
  passive: {
    id: 'precision',
    name: "Hunter's Patience",
    description:
      'Every blow and marked throw that lands steadies his aim. At 4 marks his next tomahawk, spear or club blow is 35% stronger, and they are spent.',
    maxStacks: 4,
    durationS: 0,
    speedPerStack: 0,
    mastery: { threshold: 4, damageFactor: 1.35, windowS: 6 },
  },
  a1: sharpBoomerang,
  a2: huntersNet,
  a3: spearThrow,
  a4: heavyClub,
  a5: tribalSpearWarriors,
  ult: callOfTheAncients,
  charge: chargeFor('callOfTheAncients'),
};
