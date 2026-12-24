import type { AbilityDef, AbilityKit, BeastKind, MagicLook, ShiftDelivery } from '../../abilities/ability-def';
import { chargeFor } from '../../abilities/ultimate-charge';

/**
 * Mimic (owner brief 24/12/2026): a frail, bent old stickman who becomes an animal. Each button reshapes him and makes that animal's signature attack at
 * once; he keeps the form (and the player steers it) for the rest of its time, then reshapes back. One health pool throughout.
 */
const palette = (deep: number, hot: number, bright: number, core: number) => ({ deep, hot, bright, core });

const look = (colours: ReturnType<typeof palette>, ringM: number, shake: number): MagicLook => ({
  palette: colours,
  impact: {
    flashM: ringM * 0.4,
    ringM,
    motes: Math.round(ringM * 10),
    sparks: Math.round(ringM * 8),
    smoke: 2,
    groundFire: false,
    smokeColour: colours.deep,
    shake,
  },
  hitFlash: colours.bright,
});

/** How long every animal form lasts, seconds, and how long the reshaping takes each way. */
const FORM_S = 6;
const MORPH_S = 0.35;

const shift = (
  beast: BeastKind,
  d: Omit<ShiftDelivery, 'type' | 'beast' | 'durationS' | 'morphS' | 'revertS'>,
): ShiftDelivery => ({ type: 'shift', beast, durationS: FORM_S, morphS: MORPH_S, revertS: MORPH_S, ...d });

/** What the five forms share as abilities: pressing the button reshapes him straight away. */
const form = {
  staminaCost: 30,
  castS: 0.05,
  recoveryS: 0,
  moveFactor: 0,
  interruptible: true,
} as const;

const gorilla: AbilityDef = {
  ...form,
  id: 'primalLeap',
  name: 'Primal Leap',
  label: 'APE',
  description:
    'Becomes a gorilla for {delivery.durationS|secs}, leaps at his foe and smashes the ground {delivery.smashes.count} times, {payload.damage} damage a smash and the last the heaviest, throwing back whoever is caught. Then he fights on as the gorilla.',
  icon: 'primal-leap',
  slot: 'a1',
  cooldownS: 17,
  aimRangeM: 7,
  payload: { damage: 40, knockbackMps: 3, heavy: false, strength: 600, impact: 'knuckle-heavy' },
  delivery: shift('gorilla', {
    speedFactor: 0.95,
    tapDamage: 44,
    heavyDamage: 85,
    dodgeFactor: 0.9,
    windupS: 0.25,
    rangeM: 7,
    speedMps: 11,
    peakM: 2.2,
    radiusM: 1.6,
    smashes: { count: 3, everyS: 0.34, finalFactor: 1.6, finalRadiusM: 2.3, finalKnockbackMps: 12 },
    liftMaxKg: 0,
    recoverS: 0.3,
  }),
  vfx: 'primal-leap',
  sfx: { cast: 'mimic-shift-ape', release: 'mimic-ape-roar', impact: 'mimic-ape-slam' },
  look: look(palette(0x3a0c0c, 0xd13a2e, 0xff8a70, 0xffe8e0), 2, 0.45),
};

const panther: AbilityDef = {
  ...form,
  id: 'predatorPounce',
  name: 'Predator Pounce',
  label: 'CAT',
  description:
    'Becomes a black panther for {delivery.durationS|secs}: crouches and pounces. If he connects he pins and bites for {delivery.grip.holdS|secs}, {payload.damage} damage and then more with each tear, and leaves a wound that bleeds, before springing back. A dodge gets clear.',
  icon: 'predator-pounce',
  slot: 'a2',
  cooldownS: 15,
  aimRangeM: 7,
  payload: {
    damage: 36,
    knockbackMps: 2,
    heavy: true,
    strength: 500,
    impact: 'kick',
    bleed: true,
    bleedDps: 7,
    bleedS: 4,
  },
  delivery: shift('panther', {
    speedFactor: 1.45,
    tapDamage: 34,
    heavyDamage: 62,
    dodgeFactor: 1.25,
    windupS: 0.35,
    rangeM: 7,
    speedMps: 15,
    peakM: 0.8,
    radiusM: 0.8,
    grip: { holdS: 1.5, tickS: 0.25, tickDamage: 11 },
    liftMaxKg: 0,
    recoverS: 0.35,
  }),
  vfx: 'predator-pounce',
  sfx: { cast: 'mimic-shift-cat', release: 'mimic-cat-pounce', impact: 'mimic-cat-bite' },
  look: look(palette(0x1a0b33, 0x7b3fd1, 0xc79bff, 0xf4ecff), 1, 0.25),
};

const crocodile: AbilityDef = {
  ...form,
  id: 'chopAndRoll',
  name: 'Chop and Roll',
  label: 'CROC',
  description:
    'Becomes a crocodile for {delivery.durationS|secs} and lunges, jaws wide, for {payload.damage} damage. Whoever he catches is death-rolled for {delivery.grip.holdS|secs} and thrown clear; the heaviest fighters stay on the floor but take every bit of it. Slow to close, so the first bite can be dodged.',
  icon: 'chop-and-roll',
  slot: 'a3',
  cooldownS: 16,
  aimRangeM: 4.5,
  payload: { damage: 45, knockbackMps: 3, heavy: true, strength: 700, impact: 'kick' },
  delivery: shift('crocodile', {
    speedFactor: 0.82,
    tapDamage: 40,
    heavyDamage: 76,
    dodgeFactor: 0.85,
    windupS: 0.4,
    rangeM: 4.5,
    speedMps: 10,
    peakM: 0.15,
    radiusM: 0.95,
    grip: { holdS: 1.5, tickS: 0.3, tickDamage: 17 },
    liftMaxKg: 90,
    recoverS: 0.4,
  }),
  vfx: 'chop-and-roll',
  sfx: { cast: 'mimic-shift-croc', release: 'mimic-croc-lunge', impact: 'mimic-croc-clamp' },
  look: look(palette(0x0c2a16, 0x2f9e57, 0x9ae6a8, 0xeefff0), 1.1, 0.3),
};

const eagle: AbilityDef = {
  ...form,
  id: 'falconDive',
  name: 'Falcon Dive',
  label: 'WING',
  description:
    'Becomes a great eagle for {delivery.durationS|secs}, climbs and dives on his foe: {payload.damage} damage and a knockdown. A light fighter is snatched up in the talons first. Then he fights on with talons and wings.',
  icon: 'falcon-dive',
  slot: 'a4',
  cooldownS: 14,
  aimRangeM: 8,
  payload: { damage: 92, knockbackMps: 6, heavy: true, strength: 800, impact: 'kick' },
  delivery: shift('eagle', {
    speedFactor: 1.35,
    tapDamage: 32,
    heavyDamage: 58,
    dodgeFactor: 1.35,
    windupS: 0.25,
    rangeM: 8,
    speedMps: 13,
    peakM: 3,
    radiusM: 1.1,
    carryS: 0.55,
    liftMaxKg: 70,
    recoverS: 0.3,
  }),
  vfx: 'falcon-dive',
  sfx: { cast: 'mimic-shift-eagle', release: 'mimic-eagle-cry', impact: 'mimic-eagle-strike' },
  look: look(palette(0x3a2805, 0xd99a1e, 0xffd75a, 0xfff8e0), 1.3, 0.35),
};

const bear: AbilityDef = {
  ...form,
  id: 'bearMaul',
  name: 'Bear Maul',
  label: 'BEAR',
  description:
    'Becomes a huge bear for {delivery.durationS|secs}, rears up and brings both paws down: {payload.damage} damage and a heavy knockback to all in front. Slower than his other forms, and very hard hitting.',
  icon: 'bear-maul',
  slot: 'a4',
  cooldownS: 16,
  aimRangeM: 3,
  payload: { damage: 140, knockbackMps: 12, heavy: true, strength: 900, impact: 'knuckle-heavy' },
  delivery: shift('bear', {
    speedFactor: 0.85,
    tapDamage: 46,
    heavyDamage: 92,
    dodgeFactor: 0.8,
    windupS: 0.55,
    rangeM: 3,
    speedMps: 1,
    peakM: 0,
    radiusM: 1.8,
    liftMaxKg: 0,
    recoverS: 0.45,
  }),
  vfx: 'bear-maul',
  sfx: { cast: 'mimic-shift-bear', release: 'mimic-bear-roar', impact: 'mimic-bear-maul' },
  look: look(palette(0x2e1606, 0xb8651f, 0xffb066, 0xfff0e0), 1.8, 0.5),
};

const stolenPersona: AbilityDef = {
  id: 'stolenPersona',
  name: 'Stolen Persona',
  label: 'ULT',
  description:
    'Reshapes into an exact copy of his opponent for {delivery.durationS|secs}, with their weapons, moves and abilities (not their ultimate), dealing {delivery.damageFactor|pct}% of their damage. He gains a shield of {delivery.shieldFraction|pct}% of his health. It ends early if he is knocked down.',
  icon: 'stolen-persona',
  slot: 'ult',
  staminaCost: 0,
  cooldownS: 1,
  castS: 0.1,
  recoveryS: 0.1,
  aimRangeM: 30,
  moveFactor: 0,
  interruptible: true,
  payload: { damage: 0, knockbackMps: 0, heavy: false, strength: 0 },
  delivery: { type: 'persona', durationS: 12, morphS: 0.45, damageFactor: 0.9, shieldFraction: 0.2 },
  vfx: 'stolen-persona',
  sfx: { cast: 'mimic-persona', release: 'mimic-persona-take', impact: 'mimic-persona' },
  look: { palette: palette(0x1c1a18, 0x6f675c, 0xd8d0c0, 0xffffff) },
};

export const MIMIC_KIT: AbilityKit = {
  comboIcon: 'cane-tap',
  heavyIcon: 'cane-chop',
  a1: gorilla,
  a2: panther,
  a3: crocodile,
  a4: eagle,
  a5: bear,
  ult: stolenPersona,
  charge: chargeFor('stolenPersona'),
};
