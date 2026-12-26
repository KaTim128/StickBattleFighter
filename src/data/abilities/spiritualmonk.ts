import type { AbilityDef, AbilityKit, MagicLook } from '../../abilities/ability-def';
import { chargeFor } from '../../abilities/ultimate-charge';

/**
 * The Spiritual Monk's kit (owner, 26/12/2026): he fights from the middle of a meditation and lets jade spirits do the work. A knight with a greatsword hunts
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

const spectralKnight: AbilityDef = {
  id: 'spectralKnight',
  name: 'Spectral Knight',
  label: 'KNIGHT',
  description:
    'Calls up a towering knight of jade light with a two-handed greatsword. It hunts his enemies for {delivery.lifeS|secs} with its own cuts, thrusts and cleaves, meets some blows with its blade and charges across open ground. It has health of its own. One blow that reaches the monk sends it away.',
  icon: 'spectral-knight',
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
    character: 'jade-knight',
    count: 1,
    lifeS: 20,
    maxAlive: 1,
    spirit: {
      kind: 'knight',
      sightM: 16,
      chargeFromM: 4.2,
      heavyShare: 0.3,
      guardChance: 0.45,
      guardS: 0.8,
      guardEveryS: 2.6,
    },
  },
  vfx: 'spectral-knight',
  sfx: { cast: 'jade-chant', release: 'knight-rise', impact: 'none' },
  look: jade(1.8),
};

const jadeRepulsion: AbilityDef = {
  id: 'jadeRepulsion',
  name: 'Jade Repulsion',
  label: 'REPULSE',
  description:
    'Opens his palms and drives a ring of jade force out {delivery.radiusM|metres} on every side. Everyone inside is hurt and thrown back; heavy, sturdy enemies are moved less.',
  icon: 'jade-repulsion',
  slot: 'a2',
  staminaCost: 28,
  cooldownS: 11,
  castS: 0.24,
  recoveryS: 0.35,
  aimRangeM: 3,
  moveFactor: 0.2,
  interruptible: true,
  payload: { damage: 46, knockbackMps: 13, heavy: false, strength: 700, impact: 'knuckle-heavy' },
  delivery: { type: 'nova', radiusM: 3.4, telegraphS: 0.18 },
  vfx: 'jade-repulsion',
  sfx: { cast: 'jade-gather', release: 'jade-pulse', impact: 'jade-pulse-hit' },
  look: jade(3.4, 0.35),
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
  sfx: { cast: 'jade-ward-call', release: 'guardian-rise', impact: 'none' },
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
  sfx: { cast: 'jade-breath', release: 'sanctuary-bell', impact: 'none' },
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
  sfx: { cast: 'command-word', release: 'command-surge', impact: 'none' },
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
  sfx: { cast: 'celestial-chant', release: 'celestial-rise', impact: 'none' },
  look: jade(3, 0.5),
};

export const SPIRITUALMONK_KIT: AbilityKit = {
  a1: spectralKnight,
  a2: jadeRepulsion,
  a3: guardianIntercept,
  a4: spiritualSanctuary,
  a5: spiritCommand,
  ult: celestialGuardian,
  charge: chargeFor('celestialGuardian'),
};
