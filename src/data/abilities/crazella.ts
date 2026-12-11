import type { AbilityDef, AbilityKit, MagicLook } from '../../abilities/ability-def';
import { chargeFor } from '../../abilities/ultimate-charge';

/**
 * Crazella's kit (owner, 11/12/2026): a medium-weight cheerleader whose sweetness is the weapon. Heartbreaker is one huge bat swing (the bat
 * exists only for that swing); Sweet Kiss sends a heart that stuns its victim for two seconds and then bursts; Jealous Rage makes her faster and stronger (and flushes her
 * red); Showstopper is a cartwheel on sharp heels that turns into a helicopter kick and a launching finisher when it connects; Flying Handbag is thrown and leaves a bleeding cut; the ultimate,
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
    'Blows a pink heart that flies up to {delivery.maxRangeM|metres} and can be dodged. A heart that lands turns red and grows horns and clings to its victim, who is stunned for {payload.stunS|secs}. When the stun ends the heart bursts for {delivery.heart.blast.damage} damage and hurls them back. The burst cannot be dodged and hurts enemies close to it too.',
  icon: 'sweet-kiss',
  slot: 'a2',
  staminaCost: 30,
  cooldownS: 14,
  castS: 0.4,
  recoveryS: 0.35,
  aimRangeM: 12,
  moveFactor: 0.4,
  interruptible: true,
  payload: { damage: 10, knockbackMps: 1, heavy: false, strength: 200, stunS: 2, impact: 'fire' },
  delivery: {
    type: 'projectile',
    speedMps: 12,
    radiusM: 0.45,
    maxRangeM: 12,
    heart: {
      fuseS: 2,
      radiusM: 2.2,
      blast: { damage: 70, knockbackMps: 11, heavy: true, strength: 900, impact: 'fire-heavy' },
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

const showstopper: AbilityDef = {
  id: 'showstopper',
  name: 'Showstopper',
  label: 'SHOW',
  description:
    'Throws herself into a cartwheel towards the opponent, her stiletto heels cutting for {payload.damage} damage a turn as she rolls. If it connects she drops straight into a helicopter kick of rapid blows, and finishes with one powerful kick that launches them backwards. A cartwheel that finds nobody just ends, and she recovers.',
  icon: 'showstopper',
  slot: 'a4',
  staminaCost: 35,
  cooldownS: 16,
  castS: 0.3,
  recoveryS: 0.4,
  aimRangeM: 6,
  moveFactor: 0,
  interruptible: true,
  payload: { damage: 26, knockbackMps: 14, heavy: false, strength: 700, impact: 'kick' },
  delivery: {
    type: 'flurry',
    durationS: 2.1,
    moveSpeedMps: 7,
    steered: true,
    tracks: { trackM: 9 },
    cartwheel: { travelS: 0.55, missEndS: 0.7 },
    hits: [
      // The cartwheel: three turns of the heels over the head, each a real hit that holds the target in front of her.
      { atS: 0.18, shape: 'circle', reachM: 1.5, damageFactor: 0.45, knockbackFactor: 0.05, sfx: 'heel-crack' },
      { atS: 0.36, shape: 'circle', reachM: 1.5, damageFactor: 0.45, knockbackFactor: 0.05, sfx: 'heel-crack' },
      { atS: 0.54, shape: 'circle', reachM: 1.5, damageFactor: 0.45, knockbackFactor: 0.05, sfx: 'heel-crack' },
      // The helicopter kick: only when the cartwheel connected; four quick turns of the leg round her.
      {
        atS: 0.85,
        needsHit: true,
        shape: 'circle',
        reachM: 1.7,
        damageFactor: 0.55,
        knockbackFactor: 0.05,
        sfx: 'heel-crack',
      },
      {
        atS: 1.0,
        needsHit: true,
        shape: 'circle',
        reachM: 1.7,
        damageFactor: 0.55,
        knockbackFactor: 0.05,
        sfx: 'heel-crack',
      },
      {
        atS: 1.15,
        needsHit: true,
        shape: 'circle',
        reachM: 1.7,
        damageFactor: 0.55,
        knockbackFactor: 0.05,
        sfx: 'heel-crack',
      },
      {
        atS: 1.3,
        needsHit: true,
        shape: 'circle',
        reachM: 1.7,
        damageFactor: 0.55,
        knockbackFactor: 0.05,
        sfx: 'heel-crack',
      },
      // The finishing kick: heavy, launches the target away along her aim.
      {
        atS: 1.65,
        needsHit: true,
        shape: 'cone',
        halfArcRad: 1.0,
        reachM: 2.0,
        damageFactor: 2,
        knockbackFactor: 1,
        heavy: true,
        sfx: 'heel-smash',
      },
    ],
  },
  vfx: 'showstopper',
  sfx: { cast: 'heel-click', release: 'heel-whirl', impact: 'heel-crack' },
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
  a4: showstopper,
  a5: flyingHandbag,
  ult: exBoyfriend,
  charge: chargeFor('exBoyfriend'),
};
