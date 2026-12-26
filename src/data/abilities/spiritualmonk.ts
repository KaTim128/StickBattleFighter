import type { AbilityDef, AbilityKit, MagicLook } from '../../abilities/ability-def';
import { chargeFor } from '../../abilities/ultimate-charge';

/**
 * The Spiritual Monk's kit (owner, 26/12/2026): he fights from the middle of a meditation and lets jade spirits do the work. A Monkey King with a staff hunts
 * for him, a guardian with two tower shields keeps others off him, and in his ultimate a crowned giant walks the arena. One blow that reaches him breaks his
 * barrier and sends every spirit away. Values are PROVISIONAL (OQ-05).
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

const jadeMonkeyKing: AbilityDef = {
  id: 'jadeMonkeyKing',
  name: 'Jade Monkey King',
  label: 'KING',
  description:
    'Calls up a Monkey King of jade light with a staff that grows at his word. He is quick and nimble and fights for {delivery.lifeS|secs}: chained staff blows, a reaching thrust, a somersault through his enemy, a whirling sweep and a vaulting slam, and he whirls the staff to turn some blows aside. Press again to send him the way the monk faces, at no cost. He has health of his own. One blow that breaks the barrier sends him away.',
  icon: 'jade-monkey-king',
  slot: 'a1',
  staminaCost: 40,
  cooldownS: 26,
  castS: 0.8,
  recoveryS: 0.35,
  aimRangeM: 9,
  moveFactor: 0,
  interruptible: true,
  payload: { damage: 0, knockbackMps: 0, heavy: false, strength: 0 },
  delivery: {
    type: 'summon',
    character: 'jade-monkey',
    count: 1,
    lifeS: 20,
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
      order: { rangeM: 12, coneRad: 0.9, aheadM: 7, holdS: 5, everyS: 0.6 },
    },
  },
  vfx: 'jade-monkey-king',
  sfx: { cast: 'jade-chant', release: 'king-rise', impact: 'king-order' },
  look: jade(1.8),
};

const jadePalm: AbilityDef = {
  id: 'jadePalm',
  name: 'Jade Palm',
  label: 'PALM',
  description:
    'A giant open hand of jade light bursts out of his barrier and flies {delivery.maxRangeM|metres}. The first enemy it meets is lightly hurt and driven far back; heavy, sturdy enemies are moved less.',
  icon: 'jade-palm',
  slot: 'a2',
  staminaCost: 24,
  cooldownS: 7,
  castS: 0.28,
  recoveryS: 0.35,
  aimRangeM: 7.5,
  moveFactor: 0.2,
  interruptible: true,
  payload: { damage: 20, knockbackMps: 17, heavy: false, strength: 800, impact: 'knuckle-heavy' },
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
    'Sinks deeper into meditation for {delivery.durationS|secs}. {delivery.ward.layers} more layers form over his barrier, each stopping one blow, and a lost one grows back every {delivery.ward.regrowS|secs}. Its light mends every spirit he has standing by {delivery.mendSpirits|pct}% of its health. Until it ends nothing makes him flinch and pushes hardly move him.',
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
    damageTakenFactor: 1,
    unflinching: true,
    knockbackTaken: 0.35,
    ward: { layers: 3, regrowS: 3 },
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

const celestialGuardian: AbilityDef = {
  id: 'celestialGuardian',
  name: 'Celestial Guardian',
  label: 'CELESTIAL',
  description:
    'Lifts both hands and his barrier opens into a great formation, {delivery.ward.layers} layers thicker. Out of it climbs a crowned giant of jade fire that nothing can touch. It drifts to the nearest enemy, sweeps, cleaves and thrusts with a burning greatsword, then drives it into the ground and the shockwave throws everyone near off their feet.',
  icon: 'celestial-guardian',
  slot: 'ult',
  staminaCost: 0,
  cooldownS: 0,
  castS: 1.5,
  recoveryS: 0.6,
  aimRangeM: 14,
  moveFactor: 0,
  interruptible: false,
  payload: { damage: 0, knockbackMps: 0, heavy: false, strength: 0 },
  delivery: {
    type: 'summon',
    character: 'jade-celestial',
    count: 1,
    lifeS: 16,
    maxAlive: 1,
    ward: { layers: 3, durationS: 11, regrowS: 4 },
    spirit: {
      kind: 'avatar',
      riseS: 1.1,
      driftMps: 7,
      leaveS: 0.8,
      blows: [
        { slot: 'a1', fromM: 2.1 },
        { slot: 'a2', fromM: 2.4 },
        { slot: 'a3', fromM: 2.8 },
        { slot: 'a4', fromM: 1.8 },
      ],
    },
  },
  vfx: 'celestial-guardian',
  sfx: { cast: 'celestial-chant', release: 'celestial-rise', impact: 'celestial-land' },
  look: jade(3, 0.5),
};

export const SPIRITUALMONK_KIT: AbilityKit = {
  comboIcon: 'tiger-claw',
  heavyIcon: 'tiger-descends',
  a1: jadeMonkeyKing,
  a2: jadePalm,
  a3: guardianIntercept,
  a4: spiritualSanctuary,
  a5: spiritCommand,
  ult: celestialGuardian,
  charge: chargeFor('celestialGuardian'),
};
