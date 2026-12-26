import type { AbilityDef, AbilityKit, MagicLook } from '../../abilities/ability-def';
import { chargeFor } from '../../abilities/ultimate-charge';

/**
 * The Spiritual Monk's kit (owner, 26/12/2026): on his own feet he fights with jade force and calls a guardian with two tower shields to keep others off him.
 * In his ultimate he sits in a jade bubble and the player fights as the Monkey King, going back to the monk and out again as he likes. Values are PROVISIONAL
 * (OQ-05).
 */
const JADE = { deep: 0x04352a, hot: 0x18a86c, bright: 0x5ff0b0, core: 0xe2fff0, matter: 'energy' } as const;

const jade = (ringM: number, shake = 0): MagicLook => ({
  palette: JADE,
  impact: {
    flashM: ringM * 0.55,
    sparks: 16,
    motes: 14,
    ringM,
    groundFire: false,
    ...(shake ? { shake } : {}),
  },
  hitFlash: 0xb8ffdc,
  telegraph: 'jade',
});

const jadeRepulsion: AbilityDef = {
  id: 'jadeRepulsion',
  name: 'Jade Repulsion',
  label: 'REPULSE',
  description:
    'Opens his hands and drives a ring of jade force out {delivery.radiusM|metres} on every side. Everyone inside is hurt and thrown back; heavy, sturdy enemies are moved less.',
  icon: 'jade-repulsion',
  slot: 'a1',
  staminaCost: 28,
  cooldownS: 10,
  castS: 0.24,
  recoveryS: 0.35,
  aimRangeM: 3,
  moveFactor: 0.2,
  interruptible: true,
  payload: { damage: 46, knockbackMps: 13, heavy: false, strength: 700, impact: 'knuckle-heavy' },
  delivery: { type: 'nova', radiusM: 3.4, telegraphS: 0.18 },
  vfx: 'jade-repulsion',
  sfx: { cast: 'jade-inhale', release: 'jade-pulse', impact: 'jade-pulse-hit' },
  look: jade(3.4, 0.35),
};

const jadePalm: AbilityDef = {
  id: 'jadePalm',
  name: 'Jade Palm',
  label: 'PALM',
  description:
    'A giant open hand of jade light flies {delivery.maxRangeM|metres} from his palm. The first enemy it meets is lightly hurt and driven far back; heavy, sturdy enemies are moved less. When it lands, every spirit he has standing gets back {payload.mendSpirits|pct}% of its health.',
  icon: 'jade-palm',
  slot: 'a2',
  staminaCost: 24,
  cooldownS: 7,
  castS: 0.28,
  recoveryS: 0.35,
  aimRangeM: 7.5,
  moveFactor: 0.2,
  interruptible: true,
  payload: { damage: 20, knockbackMps: 17, heavy: false, strength: 800, impact: 'knuckle-heavy', mendSpirits: 0.06 },
  delivery: { type: 'projectile', speedMps: 13, radiusM: 0.75, maxRangeM: 7.5, impactDir: true },
  vfx: 'jade-palm',
  sfx: { cast: 'jade-gather', release: 'great-palm', impact: 'great-palm-hit' },
  look: jade(1.6, 0.35),
};

const guardianIntercept: AbilityDef = {
  id: 'guardianIntercept',
  name: 'Guardian Intercept',
  label: 'GUARD',
  description:
    'Calls a guardian with two tower shields for {delivery.lifeS|secs}. It never leaves his side: it plants itself between him and the nearest threat, stops shots on its shields, now and then steps into a close blow meant for him, and shoves away anyone who gets near. Heavy pressure breaks its guard.',
  icon: 'guardian-intercept',
  slot: 'a3',
  staminaCost: 34,
  cooldownS: 24,
  castS: 0.45,
  recoveryS: 0.3,
  aimRangeM: 4,
  moveFactor: 0,
  interruptible: true,
  payload: { damage: 0, knockbackMps: 0, heavy: false, strength: 0 },
  delivery: {
    type: 'summon',
    character: 'jade-guardian',
    count: 1,
    lifeS: 16,
    maxAlive: 1,
    spirit: { kind: 'bodyguard', watchM: 9, standM: 1.25, bashM: 1.5, bashRestS: 2.2, coverM: 1.9, coverRestS: 1.8 },
  },
  vfx: 'guardian-intercept',
  sfx: { cast: 'jade-ward-call', release: 'guardian-rise', impact: 'guardian-land' },
  look: jade(1.4),
};

const spiritualSanctuary: AbilityDef = {
  id: 'spiritualSanctuary',
  name: 'Spiritual Sanctuary',
  label: 'SANCTUARY',
  description:
    'Sinks into meditation for {delivery.durationS|secs}. Blows do {delivery.damageTakenFactor|down}% less to him, and to the bubble if he sits in one, nothing makes him flinch and pushes hardly move him. Its light mends every spirit he has standing by {delivery.mendSpirits|pct}% of its health.',
  icon: 'spiritual-sanctuary',
  slot: 'a4',
  staminaCost: 36,
  cooldownS: 26,
  castS: 0.35,
  recoveryS: 0.25,
  aimRangeM: 3,
  moveFactor: 0.3,
  interruptible: true,
  payload: { damage: 0, knockbackMps: 0, heavy: false, strength: 0 },
  delivery: {
    type: 'buff',
    durationS: 8,
    speedFactor: 0.9,
    damageTakenFactor: 0.6,
    unflinching: true,
    knockbackTaken: 0.35,
    mendSpirits: 0.15,
  },
  vfx: 'spiritual-sanctuary',
  sfx: { cast: 'jade-breath', release: 'sanctuary-bell', impact: 'sanctuary-mend' },
  look: jade(1.8),
};

const spiritCommand: AbilityDef = {
  id: 'spiritCommand',
  name: 'Spirit Command',
  label: 'COMMAND',
  description:
    'Gives every spirit he has standing an order it cannot refuse: for {delivery.buff.durationS|secs} they move and strike faster and hit harder. The guardian keeps to its post and only shoves the harder. Does nothing with no spirit standing.',
  icon: 'spirit-command',
  slot: 'a1',
  staminaCost: 26,
  cooldownS: 16,
  castS: 0.3,
  recoveryS: 0.25,
  aimRangeM: 12,
  moveFactor: 0.4,
  interruptible: true,
  payload: { damage: 0, knockbackMps: 0, heavy: false, strength: 0 },
  delivery: {
    type: 'command',
    buff: {
      durationS: 8,
      speedFactor: 1.35,
      attackSpeedFactor: 1.35,
      damageTakenFactor: 1,
      outgoingDamageFactor: 1.35,
      cooldownFactor: 0.65,
    },
  },
  vfx: 'spirit-command',
  sfx: { cast: 'command-word', release: 'command-surge', impact: 'command-mark' },
  look: jade(1.6),
};

const jadeMonkeyKing: AbilityDef = {
  id: 'jadeMonkeyKing',
  name: 'Jade Monkey King',
  label: 'KING',
  description:
    'Folds his legs, lifts off the floor inside a bubble of jade and calls up the Monkey King, who answers to your hand: you move him and fight with his staff and his own abilities. One of his buttons takes you back to the monk, who cannot leave the spot but can use everything he knows to help; this button hands you the Monkey King again, and he fights on by himself meanwhile. It lasts until enemies break the bubble or bring the Monkey King down.',
  icon: 'jade-monkey-king',
  slot: 'ult',
  staminaCost: 0,
  cooldownS: 0,
  castS: 0.9,
  recoveryS: 0.35,
  aimRangeM: 9,
  moveFactor: 0,
  interruptible: false,
  payload: { damage: 0, knockbackMps: 0, heavy: false, strength: 0 },
  delivery: {
    type: 'summon',
    character: 'jade-monkey',
    count: 1,
    lifeS: null,
    maxAlive: 1,
    spirit: {
      kind: 'king',
      sightM: 16,
      vaultFromM: 4.6,
      reachToM: 5.6,
      heavyShare: 0.3,
      guardChance: 0.45,
      guardS: 0.8,
      guardEveryS: 2.6,
      techniqueRestS: 1.5,
    },
  },
  vfx: 'jade-monkey-king',
  sfx: { cast: 'jade-chant', release: 'king-rise', impact: 'king-order' },
  look: jade(1.8),
};

export const SPIRITUALMONK_KIT: AbilityKit = {
  comboIcon: 'tiger-claw',
  heavyIcon: 'tiger-descends',
  a1: jadeRepulsion,
  a2: jadePalm,
  a3: guardianIntercept,
  a4: spiritualSanctuary,
  a5: spiritCommand,
  ult: jadeMonkeyKing,
  charge: chargeFor('jadeMonkeyKing'),
};
