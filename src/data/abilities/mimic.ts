import type {
  AbilityDef,
  AbilityKit,
  AbilityPayload,
  BeastKind,
  BeastMove,
  BeastMoveDelivery,
  FormKit,
  MagicLook,
  ShiftDelivery,
} from '../../abilities/ability-def';
import { chargeFor } from '../../abilities/ultimate-charge';

/**
 * Mimic (owner brief 25/12/2026): a frail old man on a stick, slow and weak, who becomes an animal. Each of his buttons reshapes him; as the animal he has
 * that animal's own health, body and three abilities, and one button to change back. His own cooldowns and the animals' are two
 * separate sets: each transformation has its own, from the moment it is used, and the five animals share theirs slot by slot.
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

/** Each animal's colours, for its blows and its change. */
const HUE: Readonly<Record<BeastKind, ReturnType<typeof palette>>> = {
  gorilla: palette(0x3a0c0c, 0xd13a2e, 0xff8a70, 0xffe8e0),
  panther: palette(0x1a0b33, 0x7b3fd1, 0xc79bff, 0xf4ecff),
  crocodile: palette(0x0c2a16, 0x2f9e57, 0x9ae6a8, 0xeefff0),
  eagle: palette(0x3a2805, 0xd99a1e, 0xffd75a, 0xfff8e0),
  bear: palette(0x2e1606, 0xb8651f, 0xffb066, 0xfff0e0),
};

/** How long every form lasts, how long the change takes each way, and the cooldown of a change that was broken off. */
const COMMON = { durationS: 15, morphS: 0.6, revertS: 0.45, beatenS: 1, brokenS: 5 } as const;

const form = (
  beast: BeastKind,
  id: string,
  name: string,
  label: string,
  icon: string,
  slot: AbilityDef['slot'],
  manner: string,
  cry: string,
  d: Omit<ShiftDelivery, 'type' | 'beast' | keyof typeof COMMON>,
): AbilityDef => ({
  id,
  name,
  label,
  description: `${manner} It has {delivery.hp} health of its own and three attacks of its own, and lasts {delivery.durationS|secs} or until it is beaten; his own health is not touched meanwhile. A blow that floors him breaks the change.`,
  icon,
  slot,
  staminaCost: 20,
  cooldownS: 30,
  castS: 0.05,
  recoveryS: 0.05,
  aimRangeM: 12,
  moveFactor: 0,
  interruptible: true,
  payload: { damage: 0, knockbackMps: 0, heavy: false, strength: 0 },
  delivery: { type: 'shift', beast, ...COMMON, ...d },
  vfx: icon,
  sfx: { cast: cry, release: cry, impact: cry },
  look: look(HUE[beast], 1.4, 0.2),
});

const gorilla = form(
  'gorilla',
  'gorillaForm',
  'Gorilla Form',
  'APE',
  'primal-leap',
  'a1',
  'Becomes a gorilla: huge, strong and slow. Cornered Fury: under {delivery.trait.rage.belowShare|pct}% of its health its blows are {delivery.trait.rage.factor|up}% harder. Wide Open: hit while attacking, it takes {delivery.trait.attackingTaken|up}% more.',
  'mimic-shift-ape',
  {
    hp: 350,
    speedFactor: 1.5,
    tapDamage: 36,
    heavyDamage: 74,
    tapName: 'Ape punch',
    heavyName: 'Two-arm smash',
    hands: true,
    holdM: 2.4,
    liftKg: 90,
    reachFactor: 1.35,
    knockbackFactor: 1.3,
    attackSpeedFactor: 0.85,
    dodgeFactor: 0.8,
    massKg: 180,
    knockbackTaken: 0.55,
    trait: {
      strength: 'Cornered Fury',
      weakness: 'Wide Open',
      rage: { belowShare: 0.4, factor: 1.3 },
      attackingTaken: 1.2,
    },
  },
);

/** The wound a panther's claws and teeth leave: it bleeds this much a second, for this long; another cut starts it again. */
const PANTHER_BLEED = { dps: 6, durationS: 4 } as const;
const CUT = { bleed: true, bleedDps: PANTHER_BLEED.dps, bleedS: PANTHER_BLEED.durationS } as const;

const panther = form(
  'panther',
  'pantherForm',
  'Panther Form',
  'CAT',
  'predator-pounce',
  'a2',
  'Becomes a black panther: the fastest of them, low and hard to pin down. Its claws and teeth open wounds that bleed. Ambush: on a turned back, or a foe stunned or down, its blows are {delivery.trait.ambush|up}% harder. Light Frame: heavy blows hurt it {delivery.trait.heavyTaken|up}% more.',
  'mimic-shift-cat',
  {
    hp: 200,
    speedFactor: 3.1,
    tapDamage: 26,
    heavyDamage: 52,
    tapName: 'Claw swipe',
    heavyName: 'Fang bite',
    bleed: PANTHER_BLEED,
    reachFactor: 1.15,
    knockbackFactor: 0.8,
    attackSpeedFactor: 1.35,
    dodgeFactor: 1.35,
    massKg: 60,
    knockbackTaken: 1,
    trait: { strength: 'Ambush', weakness: 'Light Frame', ambush: 1.4, heavyTaken: 1.25 },
  },
);

const crocodile = form(
  'crocodile',
  'crocodileForm',
  'Crocodile Form',
  'CROC',
  'chop-and-roll',
  'a3',
  'Becomes a crocodile: slow and heavy, and the hardest biter of them all. Armoured Hide: from the front it takes {delivery.trait.frontTaken|down}% less. Soft Flanks: from behind it takes {delivery.trait.backTaken|up}% more.',
  'mimic-shift-croc',
  {
    hp: 250,
    speedFactor: 1.6,
    tapDamage: 46,
    heavyDamage: 94,
    tapName: 'Snap',
    heavyName: 'Crushing bite',
    reachFactor: 1.3,
    knockbackFactor: 1.1,
    attackSpeedFactor: 0.85,
    dodgeFactor: 0.85,
    massKg: 150,
    knockbackTaken: 0.6,
    trait: { strength: 'Armoured Hide', weakness: 'Soft Flanks', frontTaken: 0.65, backTaken: 1.3 },
  },
);

const eagle = form(
  'eagle',
  'eagleForm',
  'Eagle Form',
  'WING',
  'falcon-dive',
  'a4',
  'Becomes a great eagle: it darts in, strikes fast and is gone again, with the least health. On the Wing: while moving it takes {delivery.trait.movingTaken|down}% less. Grounded: caught standing or attacking, it takes {delivery.trait.stillTaken|up}% more.',
  'mimic-shift-eagle',
  {
    hp: 150,
    speedFactor: 2.9,
    tapDamage: 30,
    heavyDamage: 58,
    tapName: 'Talon rake',
    heavyName: 'Talon strike',
    reachFactor: 1.15,
    knockbackFactor: 0.8,
    attackSpeedFactor: 1.4,
    dodgeFactor: 1.6,
    massKg: 35,
    knockbackTaken: 1.15,
    trait: { strength: 'On the Wing', weakness: 'Grounded', movingTaken: 0.55, stillTaken: 1.25 },
  },
);

const bear = form(
  'bear',
  'bearForm',
  'Bear Form',
  'BEAR',
  'bear-maul',
  'a4',
  'Becomes a huge bear: a charging brute that is very hard to stop. Thick Hide: heavy blows do {delivery.trait.heavyTaken|down}% less. Slow to Turn: from behind it takes {delivery.trait.backTaken|up}% more.',
  'mimic-shift-bear',
  {
    hp: 300,
    speedFactor: 1.8,
    tapDamage: 42,
    heavyDamage: 86,
    tapName: 'Paw swipe',
    heavyName: 'Double maul',
    reachFactor: 1.4,
    knockbackFactor: 1.35,
    attackSpeedFactor: 0.8,
    dodgeFactor: 0.8,
    massKg: 260,
    knockbackTaken: 0.4,
    trait: { strength: 'Thick Hide', weakness: 'Slow to Turn', heavyTaken: 0.7, backTaken: 1.25 },
  },
);

/** The cooldown of each animal ability slot. All five animals share these, so they are the same whichever ability is on the button. */
const SLOT_COOLDOWN_S = { a1: 5, a2: 7, a3: 9 } as const;

interface MoveSpec {
  readonly name: string;
  readonly label: string;
  readonly description: string;
  readonly aimRangeM: number;
  readonly payload: AbilityPayload;
  readonly sfx: readonly [release: string, impact: string];
  readonly ringM?: number;
  readonly shake?: number;
  /** Ordinary blows do not stop it once begun. */
  readonly momentum?: true;
  readonly d: Omit<BeastMoveDelivery, 'type' | 'beast' | 'move'>;
}

const move = (beast: BeastKind, slot: keyof typeof SLOT_COOLDOWN_S, id: BeastMove, m: MoveSpec): AbilityDef => ({
  id,
  name: m.name,
  label: m.label,
  description: m.description,
  icon: id,
  slot,
  staminaCost: 15,
  cooldownS: SLOT_COOLDOWN_S[slot],
  castS: 0.02,
  recoveryS: 0.05,
  aimRangeM: m.aimRangeM,
  moveFactor: 0,
  interruptible: true,
  ...(m.momentum ? { momentum: true } : {}),
  payload: m.payload,
  delivery: { type: 'beastMove', beast, move: id, ...m.d },
  vfx: id,
  sfx: { cast: m.sfx[0], release: m.sfx[0], impact: m.sfx[1] },
  look: look(HUE[beast], m.ringM ?? 1, m.shake ?? 0.25),
});

const GORILLA: FormKit = {
  a1: move('gorilla', 'a1', 'fistCrush', {
    name: 'Double Fist Crush',
    label: 'CRUSH',
    description:
      'Raises both arms and smashes the fists down for {payload.damage} damage. A short shockwave runs out from them and staggers everyone near.',
    aimRangeM: 2.8,
    payload: { damage: 78, knockbackMps: 5, heavy: true, strength: 800, impact: 'knuckle-heavy' },
    sfx: ['mimic-ape-roar', 'mimic-ape-slam'],
    ringM: 2,
    shake: 0.45,
    momentum: true,
    d: {
      windupS: 0.5,
      blows: [
        { atS: 0.06, reachM: 1.3, offsetM: 1 },
        { atS: 0.16, reachM: 2.7, offsetM: 0.6, factor: 0.4, knockbackMps: 4, heavy: false, stunS: 0.5 },
      ],
      strikeS: 0.3,
      recoverS: 0.4,
    },
  }),
  a2: move('gorilla', 'a2', 'primalCrash', {
    name: 'Primal Crash',
    label: 'CRASH',
    description:
      'Crouches low, then heaves himself into a slow, high leap at his foe. Landing on them, he heaves them up and smashes them into the ground, {payload.damage} damage and {delivery.grip.end.damage} more; anyone too heavy to lift is thrown back by the landing instead. The leap goes where he was looking, so it can be dodged.',
    aimRangeM: 6.5,
    payload: { damage: 45, knockbackMps: 2, heavy: false, strength: 800, impact: 'knuckle-heavy' },
    sfx: ['mimic-ape-roar', 'mimic-ape-slam'],
    ringM: 2,
    shake: 0.5,
    d: {
      windupS: 0.6,
      travel: { rangeM: 6.5, speedMps: 6.5, peakM: 2.2, minS: 0.85, how: 'land', touchM: 1.2, pastM: 0 },
      grip: { holdS: 0.75, tickS: 1, tickDamage: 0, liftM: 1.5, maxKg: 95, end: { damage: 70, knockbackMps: 4 } },
      blows: [{ atS: 0.04, reachM: 2.3, factor: 1.7, knockbackMps: 11, heavy: true }],
      strikeS: 0.3,
      recoverS: 0.45,
    },
  }),
  a3: move('gorilla', 'a3', 'haymaker', {
    name: 'Wild Haymaker',
    label: 'SWING',
    description:
      'Plants his feet and swings one huge arm right across in front of him: {payload.damage} damage, and whoever it meets is launched backward.',
    aimRangeM: 3,
    payload: { damage: 112, knockbackMps: 14, heavy: true, strength: 900, impact: 'knuckle-heavy' },
    sfx: ['mimic-ape-roar', 'mimic-ape-slam'],
    shake: 0.4,
    momentum: true,
    d: {
      windupS: 0.5,
      blows: [{ atS: 0.12, reachM: 2.4, halfRad: 1.3 }],
      strikeS: 0.32,
      recoverS: 0.5,
    },
  }),
};

const PANTHER: FormKit = {
  a1: move('panther', 'a1', 'predatorRush', {
    name: 'Predator Rush',
    label: 'RUSH',
    description:
      'Dashes low at his foe, slashes with one claw and then the other for {payload.damage} damage each, and slides past them.',
    aimRangeM: 7,
    payload: { damage: 40, knockbackMps: 3, heavy: false, strength: 400, impact: 'kick', ...CUT },
    sfx: ['mimic-cat-pounce', 'mimic-cat-claw'],
    d: {
      windupS: 0.25,
      travel: { rangeM: 7, speedMps: 16, peakM: 0, how: 'through', touchM: 0.8, pastM: 1.7, againS: 0.08 },
      strikeS: 0,
      recoverS: 0.3,
    },
  }),
  a2: move('panther', 'a2', 'rendingClaws', {
    name: 'Rending Claws',
    label: 'REND',
    description:
      'Circles a step, then tears with alternate claws, {payload.damage} damage a swipe, and ends with a hard backhand that throws his foe away.',
    aimRangeM: 2.4,
    payload: { damage: 15, knockbackMps: 0.6, heavy: false, strength: 300, impact: 'kick', ...CUT },
    sfx: ['mimic-cat-pounce', 'mimic-cat-claw'],
    d: {
      windupS: 0.3,
      flankMps: 3,
      blows: [
        { atS: 0.05, reachM: 1.8, halfRad: 0.9 },
        { atS: 0.19, reachM: 1.8, halfRad: 0.9 },
        { atS: 0.33, reachM: 1.8, halfRad: 0.9 },
        { atS: 0.47, reachM: 1.8, halfRad: 0.9 },
        { atS: 0.61, reachM: 1.8, halfRad: 0.9 },
        { atS: 0.92, reachM: 2, halfRad: 1.1, factor: 3, heavy: true, knockbackMps: 9 },
      ],
      strikeS: 1.05,
      advanceMps: 1.8,
      recoverS: 0.3,
    },
  }),
  a3: move('panther', 'a3', 'huntersLeap', {
    name: "Hunter's Leap",
    label: 'LEAP',
    description:
      'Leaps right over his foe, twists in the air and rakes them with the hind claws on the way down: {payload.damage} damage and they lose their footing.',
    aimRangeM: 5.5,
    payload: { damage: 82, knockbackMps: 5, heavy: true, strength: 500, impact: 'kick', ...CUT },
    sfx: ['mimic-cat-pounce', 'mimic-cat-claw'],
    d: {
      windupS: 0.3,
      travel: { rangeM: 6.5, speedMps: 9.5, peakM: 2, how: 'over', touchM: 1.1, pastM: 1.1 },
      strikeS: 0,
      recoverS: 0.3,
    },
  }),
};

const CROCODILE: FormKit = {
  a1: move('crocodile', 'a1', 'deathRoll', {
    name: 'Death Roll',
    label: 'ROLL',
    description:
      'Clamps his jaws on his foe for {payload.damage} damage, rolls with them, {delivery.grip.tickDamage} damage a turn, and slams them down. A fighter too heavy to roll is bitten harder and flung aside instead.',
    aimRangeM: 3.2,
    payload: { damage: 34, knockbackMps: 2, heavy: false, strength: 700, impact: 'kick' },
    sfx: ['mimic-croc-lunge', 'mimic-croc-clamp'],
    d: {
      windupS: 0.42,
      travel: { rangeM: 3.2, speedMps: 10, peakM: 0.1, how: 'catch', touchM: 0.9, pastM: 0.6 },
      strikeS: 0,
      grip: {
        holdS: 1.6,
        tickS: 0.36,
        tickDamage: 11,
        liftM: 0.45,
        maxKg: 90,
        end: { damage: 31, knockbackMps: 5 },
        heavier: { damage: 62, knockbackMps: 9, aside: true },
      },
      recoverS: 0.45,
    },
  }),
  a2: move('crocodile', 'a2', 'tailSweep', {
    name: 'Tail Sweep',
    label: 'TAIL',
    description:
      'Whips his whole body round and sweeps his tail through a wide arc: {payload.damage} damage, and everyone it catches is knocked away.',
    aimRangeM: 2.8,
    payload: { damage: 96, knockbackMps: 12, heavy: true, strength: 700, impact: 'kick' },
    sfx: ['mimic-croc-tail', 'mimic-croc-clamp'],
    momentum: true,
    d: { windupS: 0.42, blows: [{ atS: 0.14, reachM: 2.6, halfRad: 2.5 }], strikeS: 0.4, recoverS: 0.4 },
  }),
  a3: move('crocodile', 'a3', 'predatorLunge', {
    name: 'Predator Lunge',
    label: 'LUNGE',
    description:
      'Drops flat, then surges forward with his whole weight and strikes with the jaws: {payload.damage} damage, and his foe is knocked back.',
    aimRangeM: 6,
    payload: { damage: 128, knockbackMps: 13, heavy: true, strength: 800, impact: 'kick' },
    sfx: ['mimic-croc-lunge', 'mimic-croc-clamp'],
    shake: 0.35,
    momentum: true,
    d: {
      windupS: 0.55,
      travel: { rangeM: 6, speedMps: 13, peakM: 0.12, how: 'catch', touchM: 1, pastM: 0.8 },
      strikeS: 0,
      recoverS: 0.55,
    },
  }),
};

const EAGLE: FormKit = {
  a1: move('eagle', 'a1', 'wingBlast', {
    name: 'Wing Blast',
    label: 'GUST',
    description:
      'Beats both wings forward: a short gust that does {payload.damage} damage, pushes everyone in front away and breaks off whatever they were doing.',
    aimRangeM: 3.8,
    payload: { damage: 30, knockbackMps: 12, heavy: false, strength: 300, impact: 'kick', interrupts: true },
    sfx: ['mimic-eagle-gust', 'mimic-eagle-gust'],
    d: { windupS: 0.28, blows: [{ atS: 0.08, reachM: 4, halfRad: 0.75 }], strikeS: 0.25, recoverS: 0.25 },
  }),
  a2: move('eagle', 'a2', 'aerialRake', {
    name: 'Aerial Rake',
    label: 'RAKE',
    description:
      'Swoops across his foe and rakes with one foot and then the other, {payload.damage} damage each, then brakes and wheels round to face them.',
    aimRangeM: 8,
    payload: { damage: 46, knockbackMps: 3, heavy: false, strength: 400, impact: 'kick' },
    sfx: ['mimic-eagle-cry', 'mimic-eagle-strike'],
    d: {
      windupS: 0.28,
      travel: { rangeM: 8, speedMps: 14, peakM: 0.9, how: 'through', touchM: 0.9, pastM: 1.9, againS: 0.1 },
      strikeS: 0,
      recoverS: 0.32,
    },
  }),
  a3: move('eagle', 'a3', 'skyReposition', {
    name: 'Sky Reposition',
    label: 'SOAR',
    description:
      'Springs up and away, out of reach for {delivery.hop.safeS|secs}, then swoops in with one sharp strike of the talons for {payload.damage} damage.',
    aimRangeM: 7,
    payload: { damage: 80, knockbackMps: 6, heavy: true, strength: 500, impact: 'kick' },
    sfx: ['mimic-eagle-cry', 'mimic-eagle-strike'],
    d: {
      windupS: 0.08,
      hop: { s: 0.42, speedMps: 7, peakM: 1.8, safeS: 0.4 },
      travel: { rangeM: 8, speedMps: 14, peakM: 0, how: 'through', touchM: 0.9, pastM: 0.8 },
      strikeS: 0,
      recoverS: 0.4,
    },
  }),
};

const BEAR: FormKit = {
  a1: move('bear', 'a1', 'crushingBite', {
    name: 'Crushing Bite',
    label: 'BITE',
    description:
      'Lunges and closes his jaws on the upper body: {payload.damage} damage, and his foe is left reeling for {payload.stunS|secs}.',
    aimRangeM: 2.8,
    payload: { damage: 98, knockbackMps: 1.5, heavy: false, strength: 800, impact: 'kick', stunS: 0.6 },
    sfx: ['mimic-bear-roar', 'mimic-croc-clamp'],
    d: {
      windupS: 0.42,
      travel: { rangeM: 2.8, speedMps: 9, peakM: 0.1, how: 'catch', touchM: 1, pastM: 0.6 },
      strikeS: 0,
      recoverS: 0.5,
    },
  }),
  a2: move('bear', 'a2', 'rampage', {
    name: 'Rampaging Rush',
    label: 'RAGE',
    description:
      'Drops to all fours and charges a long way with his head down, bulldozing everyone in the way for {payload.damage} damage, and ends with a rising blow of the paw.',
    aimRangeM: 8.5,
    payload: { damage: 60, knockbackMps: 9, heavy: false, strength: 800, impact: 'knuckle-heavy' },
    sfx: ['mimic-bear-roar', 'mimic-bear-maul'],
    shake: 0.4,
    momentum: true,
    d: {
      windupS: 0.48,
      travel: { rangeM: 8.5, speedMps: 11, peakM: 0, how: 'through', touchM: 1.3, pastM: 1.2 },
      blows: [{ atS: 0.14, reachM: 2.1, halfRad: 1.1, factor: 1.5, heavy: true, knockbackMps: 11 }],
      strikeS: 0.32,
      recoverS: 0.5,
    },
  }),
  a3: move('bear', 'a3', 'groundPound', {
    name: 'Ground Pound',
    label: 'POUND',
    description:
      'Rises to his full height and drives both front paws into the ground: {payload.damage} damage all round him, and everyone it reaches is staggered.',
    aimRangeM: 3.2,
    payload: { damage: 108, knockbackMps: 6, heavy: false, strength: 900, impact: 'knuckle-heavy', stunS: 0.7 },
    sfx: ['mimic-bear-roar', 'mimic-bear-maul'],
    ringM: 2.4,
    shake: 0.55,
    momentum: true,
    d: { windupS: 0.65, blows: [{ atS: 0.1, reachM: 3.1, offsetM: 0.4 }], strikeS: 0.32, recoverS: 0.55 },
  }),
};

/** The button that ends a form before its time. */
const oldMan: AbilityDef = {
  id: 'formEnd',
  name: 'Change Back',
  label: 'BACK',
  description: 'Lets the animal go and becomes the old man again, with the health he had.',
  icon: 'form-end',
  slot: 'a4',
  staminaCost: 0,
  cooldownS: 1.5,
  castS: 0,
  recoveryS: 0,
  aimRangeM: 1,
  moveFactor: 0,
  interruptible: true,
  payload: { damage: 0, knockbackMps: 0, heavy: false, strength: 0 },
  delivery: { type: 'unshift' },
  vfx: 'form-end',
  sfx: { cast: 'mimic-persona-take', release: 'mimic-persona-take', impact: 'mimic-persona-take' },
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
  forms: { gorilla: GORILLA, panther: PANTHER, crocodile: CROCODILE, eagle: EAGLE, bear: BEAR },
  formEnd: oldMan,
  charge: chargeFor('stolenPersona'),
};
