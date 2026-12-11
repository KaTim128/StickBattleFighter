import type { AbilityDef, AbilityKit, MagicLook } from '../../abilities/ability-def';
import { chargeFor } from '../../abilities/ultimate-charge';

/**
 * Crazella's kit (owner, 11/12/2026): a medium-weight cheerleader whose sweetness is the weapon. Heartbreaker is one huge bat swing (the bat
 * exists only for that swing); Sweet Kiss sends a heart that clings and bursts exactly on time; Jealous Rage makes her faster and stronger; Lights
 * Out is a cloth that knocks a target out and makes her next blow on it undodgeable; Flying Handbag is thrown and leaves a bleeding cut; the ultimate,
 * Ex Boyfriend, calls one random fighter from the roster to fight for her. Everything is data (the admin panel edits any number and the descriptions
 * follow). Each attack is aimed and can be dodged except where it says otherwise. All numbers PROVISIONAL (OQ-05).
 */
const CHEER = { deep: 0x5a0f2e, hot: 0xff3d8b, bright: 0xff9ec7, core: 0xfff0f6 } as const;

const CHEER_LOOK: MagicLook = {
  palette: CHEER,
  impact: { flashM: 0.6, sparks: 10, motes: 18, ringM: 1.6, smoke: 4, groundFire: false, smokeColour: 0x8a3a5a },
  hitFlash: 0xffb4d6,
};

const heartbreaker: AbilityDef = {
  id: 'heartbreaker',
  name: 'Heartbreaker',
  label: 'BAT',
  description:
    'Pulls a bat from nowhere and swings it once with everything she has, hitting everything within {delivery.reachM|metres} in front of her for {payload.damage} damage and hurling it back. The bat is gone the moment the swing ends.',
  icon: 'heartbreaker',
  slot: 'a1',
  staminaCost: 30,
  cooldownS: 12,
  castS: 0.55,
  recoveryS: 0.5,
  aimRangeM: 2.4,
  moveFactor: 0.15,
  interruptible: true,
  payload: { damage: 105, knockbackMps: 14, heavy: true, strength: 1500, impact: 'knuckle-heavy' },
  castItem: 'bat',
  delivery: { type: 'strike', reachM: 1.7, radiusM: 0.95 },
  vfx: 'heartbreaker',
  sfx: { cast: 'bat-draw', release: 'bat-swing', impact: 'bat-crack' },
  look: CHEER_LOOK,
};

const sweetKiss: AbilityDef = {
  id: 'sweetKiss',
  name: 'Sweet Kiss',
  label: 'KISS',
  description:
    'Blows a pink heart that flies up to {delivery.maxRangeM|metres} and can be dodged. A heart that lands turns red and grows horns, clings to its victim and, exactly {delivery.heart.fuseS|secs} later, bursts for {delivery.heart.blast.damage} damage whatever the victim does meanwhile. The burst cannot be dodged and hurts enemies close to it too.',
  icon: 'sweet-kiss',
  slot: 'a2',
  staminaCost: 30,
  cooldownS: 14,
  castS: 0.4,
  recoveryS: 0.35,
  aimRangeM: 12,
  moveFactor: 0.4,
  interruptible: true,
  payload: { damage: 10, knockbackMps: 1, heavy: false, strength: 200, noFlinch: true, impact: 'fire' },
  delivery: {
    type: 'projectile',
    speedMps: 12,
    radiusM: 0.45,
    maxRangeM: 12,
    heart: {
      fuseS: 2,
      radiusM: 2.2,
      blast: { damage: 70, knockbackMps: 6, heavy: true, strength: 900, impact: 'fire-heavy' },
    },
  },
  vfx: 'sweet-kiss',
  sfx: { cast: 'kiss-blow', release: 'heart-fly', impact: 'heart-latch' },
  look: CHEER_LOOK,
};

const jealousRage: AbilityDef = {
  id: 'jealousRage',
  name: 'Jealous Rage',
  label: 'RAGE',
  description:
    'Flies into a jealous fury for {delivery.durationS|secs}: she moves {delivery.speedFactor|up}% faster and everything she deals hurts {delivery.outgoingDamageFactor|up}% more. Using it again while it lasts only starts the time over.',
  icon: 'jealous-rage',
  slot: 'a3',
  staminaCost: 25,
  cooldownS: 22,
  castS: 0.45,
  recoveryS: 0.3,
  aimRangeM: 0,
  moveFactor: 0,
  interruptible: true,
  payload: { damage: 0, knockbackMps: 0, heavy: false, strength: 0 },
  delivery: { type: 'buff', durationS: 8, speedFactor: 1.25, damageTakenFactor: 1, outgoingDamageFactor: 1.3 },
  vfx: 'jealous-rage',
  sfx: { cast: 'rage-shriek', release: 'rage-flare', impact: 'rage-flare' },
  look: CHEER_LOOK,
};

const lightsOut: AbilityDef = {
  id: 'lightsOut',
  name: 'Lights Out',
  label: 'LIGHTS',
  description:
    'Throws a cloth that flies up to {delivery.maxRangeM|metres} and can be dodged. Whoever it lands on faints for {payload.faint.durationS|secs}, and for {payload.faint.followUpS|secs} after that her next blow on them cannot be dodged. That one blow uses it up.',
  icon: 'lights-out',
  slot: 'a4',
  staminaCost: 35,
  cooldownS: 18,
  castS: 0.4,
  recoveryS: 0.4,
  aimRangeM: 6,
  moveFactor: 0.3,
  interruptible: true,
  payload: {
    damage: 8,
    knockbackMps: 0,
    heavy: false,
    strength: 300,
    noFlinch: true,
    impact: 'fire',
    faint: { durationS: 2.2, followUpS: 1.5 },
  },
  delivery: { type: 'projectile', speedMps: 13, radiusM: 0.5, maxRangeM: 6 },
  vfx: 'lights-out',
  sfx: { cast: 'cloth-whip', release: 'cloth-fly', impact: 'cloth-slump' },
  look: CHEER_LOOK,
};

/** The fifth normal ability: sits on the bench by default and takes the place of the one in its `slot`. */
const flyingHandbag: AbilityDef = {
  id: 'flyingHandbag',
  name: 'Flying Handbag',
  label: 'BAG',
  description:
    'Hurls a handbag full of sharp things up to {delivery.maxRangeM|metres}. It hits for {payload.damage} damage and the cut keeps bleeding, costing {payload.bleedDps} health a second for {payload.bleedS|secs}.',
  icon: 'flying-handbag',
  slot: 'a4',
  staminaCost: 25,
  cooldownS: 10,
  castS: 0.4,
  recoveryS: 0.35,
  aimRangeM: 12,
  moveFactor: 0.4,
  interruptible: true,
  payload: {
    damage: 34,
    knockbackMps: 3,
    heavy: false,
    strength: 500,
    impact: 'knuckle-light',
    bleed: true,
    bleedDps: 12,
    bleedS: 5,
  },
  delivery: { type: 'projectile', speedMps: 15, radiusM: 0.45, maxRangeM: 12 },
  vfx: 'flying-handbag',
  sfx: { cast: 'bag-swing', release: 'bag-fly', impact: 'bag-stab' },
  look: CHEER_LOOK,
};

const exBoyfriend: AbilityDef = {
  id: 'exBoyfriend',
  name: 'Ex Boyfriend',
  label: 'EX',
  description:
    'Snaps her fingers and a random fighter from the roster steps out of nowhere to fight for her for {delivery.lifeS|secs}, with their own body, moves and abilities. It is never another Stacey the Ex. When the time is up they fade away; if they are knocked out first they fall like anyone else.',
  icon: 'ex-boyfriend',
  slot: 'ult',
  staminaCost: 0,
  cooldownS: 1,
  castS: 1.1,
  recoveryS: 0.6,
  aimRangeM: 0,
  moveFactor: 0,
  interruptible: false,
  payload: { damage: 0, knockbackMps: 0, heavy: false, strength: 0 },
  delivery: {
    type: 'summon',
    character: 'training-dummy',
    fromRoster: true,
    count: 1,
    lifeS: 8,
    maxAlive: 1,
    tag: 'exBoyfriend',
    near: 'caster',
  },
  vfx: 'ex-boyfriend',
  sfx: { cast: 'ex-call', release: 'ex-arrive', impact: 'ex-poof' },
  look: {
    palette: CHEER,
    impact: { flashM: 0.9, sparks: 14, motes: 26, ringM: 2.2, smoke: 6, groundFire: false, smokeColour: 0x8a3a5a },
    hitFlash: 0xffb4d6,
  },
};

export const CRAZELLA_KIT: AbilityKit = {
  comboIcon: 'crazella-pompoms',
  heavyIcon: 'crazella-kick',
  a1: heartbreaker,
  a2: sweetKiss,
  a3: jealousRage,
  a4: lightsOut,
  a5: flyingHandbag,
  ult: exBoyfriend,
  charge: chargeFor('exBoyfriend'),
};
