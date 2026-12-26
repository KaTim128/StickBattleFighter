import type { AbilityDef, AbilityKit, MagicLook } from '../../abilities/ability-def';
import { chargeFor } from '../../abilities/ultimate-charge';

/**
 * Zanei's kit (owner brief 23/12/2026, `docs/references/zanei/brief.md`): a ninja made half of shadow who wins by taking sight away, by not being where he
 * seems to be, and by the few hard blows he lands while the enemy is lost. Half of his abilities do no damage at all. He knows eight and carries four.
 * All numbers PROVISIONAL (OQ-05).
 */
const SHADE = { deep: 0x0b0912, hot: 0x3a2a5c, bright: 0x8f74c8, core: 0xd9ccf2 } as const;

const SHADE_LOOK: MagicLook = {
  palette: SHADE,
  impact: { flashM: 0.4, sparks: 3, motes: 12, ringM: 0.9, smoke: 6, groundFire: false, smokeColour: 0x17121f },
  hitFlash: 0xb9a4e6,
};

const HARMLESS = { damage: 0, knockbackMps: 0, heavy: false, strength: 0 } as const;

const shadowVeil: AbilityDef = {
  id: 'shadowVeil',
  name: 'Shadow Veil',
  label: 'VEIL',
  description:
    'Turns into a stream of darkness, runs straight through whoever is in the way and takes shape again behind them, ready to strike at once. Everyone he passes through sees nearly nothing for {delivery.veil.blackS|secs}, then a blur that clears over {delivery.veil.durationS|secs}. Does no damage.',
  icon: 'shadow-veil',
  slot: 'a1',
  staminaCost: 24,
  cooldownS: 11,
  castS: 0.16,
  recoveryS: 0.04,
  aimRangeM: 8,
  moveFactor: 0,
  interruptible: true,
  payload: HARMLESS,
  delivery: {
    type: 'shadowRush',
    distanceM: 6.5,
    speedMps: 21,
    passRadiusM: 0.75,
    pastM: 0.9,
    veil: { blackS: 0.7, durationS: 3 },
  },
  vfx: 'shadow-veil',
  sfx: { cast: 'shade-indraw', release: 'shade-stream', impact: 'shade-swallow' },
  look: SHADE_LOOK,
};

const shadowJutsu: AbilityDef = {
  id: 'shadowJutsu',
  name: 'Shadow Jutsu',
  label: 'JUTSU',
  description:
    'Seals his hands and calls two shadow clones that run at the opponent from different sides. Each fights in its own way with fists, elbows and spinning kicks for {payload.damage} damage a blow, and ends on a finishing blow for {delivery.finish.damage} that knocks down. The clones can be outrun, dodged, or cut down with a single blow.',
  icon: 'shadow-jutsu',
  slot: 'a2',
  staminaCost: 36,
  cooldownS: 17,
  castS: 0.45,
  recoveryS: 0.2,
  aimRangeM: 9,
  moveFactor: 0.2,
  interruptible: true,
  payload: { damage: 21, knockbackMps: 0.6, heavy: false, strength: 190, impact: 'knuckle-light' },
  delivery: {
    type: 'shadowDuet',
    besideM: 1.1,
    runMps: 7.6,
    maxRunS: 2.6,
    reachM: 1.35,
    gapS: 0.13,
    scripts: [
      ['straight', 'elbow', 'spinKick', 'roundhouse'],
      ['hook', 'spinKick', 'straight', 'dive'],
    ],
    finish: { damage: 50, knockbackMps: 5, heavy: true, strength: 520, impact: 'knuckle-heavy' },
  },
  vfx: 'shadow-jutsu',
  sfx: { cast: 'shade-seals', release: 'shade-split', impact: 'shade-clone-blow' },
  look: SHADE_LOOK,
};

const shadowSubstitution: AbilityDef = {
  id: 'shadowSubstitution',
  name: 'Shadow Substitution',
  label: 'SWAP',
  description:
    'Dodges into nothing and leaves a lifeless sculpture of himself standing where he was, while he appears {delivery.stepM|metres} away, free to attack. An opponent who strikes the sculpture sets off a burst of darkness that blurs the sight of everyone close and makes their feet stray for {delivery.shaken.disruptS|secs}. Left alone, it crumbles after {delivery.standS|secs}.',
  icon: 'shadow-substitution',
  slot: 'a3',
  staminaCost: 26,
  cooldownS: 13,
  castS: 0.04,
  recoveryS: 0.05,
  aimRangeM: 10,
  moveFactor: 0.5,
  interruptible: false,
  payload: HARMLESS,
  delivery: {
    type: 'substitution',
    stepM: 3,
    evadeS: 0.35,
    standS: 5,
    burstRadiusM: 2,
    veil: { blackS: 0.25, durationS: 2.6 },
    shaken: { slowS: 1.8, speedFactor: 0.6, disruptS: 1.6 },
  },
  vfx: 'shadow-substitution',
  sfx: { cast: 'shade-slip', release: 'shade-husk', impact: 'shade-husk-burst' },
  look: SHADE_LOOK,
};

const shadowOrb: AbilityDef = {
  id: 'shadowOrb',
  name: 'Shadow Orb',
  label: 'ORB',
  description:
    'Presses darkness between his palms into a dense orb and thrusts it forward. It flies fast in a straight line up to {delivery.maxRangeM|metres} and goes off for {payload.damage} damage, throwing back everyone within {delivery.explode.radiusM|metres} of the burst.',
  icon: 'shadow-orb',
  slot: 'a4',
  staminaCost: 32,
  cooldownS: 13,
  castS: 0.55,
  recoveryS: 0.3,
  aimRangeM: 10,
  moveFactor: 0.25,
  interruptible: true,
  payload: { damage: 90, knockbackMps: 7.5, heavy: true, strength: 520, stunS: 0.3 },
  delivery: {
    type: 'projectile',
    speedMps: 17,
    radiusM: 0.34,
    maxRangeM: 11,
    explode: { radiusM: 1.9, damageFactor: 0.75, knockbackMps: 6.5 },
  },
  vfx: 'shadow-orb',
  sfx: { cast: 'shade-compress', release: 'shade-orb-thrust', impact: 'shade-orb-burst' },
  look: {
    ...SHADE_LOOK,
    spell: 'umbra',
    charge: { gatherRadiusM: 1.4, motesPerS: 0, coreMaxM: 0.3 },
    flight: { trailPerS: 0, sparksPerS: 0, shimmer: false },
    impact: { flashM: 0.9, sparks: 6, motes: 26, ringM: 1.9, smoke: 12, groundFire: false, smokeColour: 0x17121f },
  },
};

const shadowZone: AbilityDef = {
  id: 'shadowZone',
  name: 'Shadow Zone',
  label: 'ZONE',
  description:
    'Spreads a circle of dense darkness {delivery.radiusM|metres} wide in every direction for {delivery.durationS|secs}. He sees through it and moves {delivery.ownSpeedFactor|up}% faster inside. Opponents inside see only what is right beside them, walk {delivery.gloom.speedFactor|down}% slower and attack {delivery.gloom.paceFactor|down}% slower. Does no damage.',
  icon: 'shadow-zone',
  slot: 'a1',
  staminaCost: 34,
  cooldownS: 20,
  castS: 0.4,
  recoveryS: 0.2,
  aimRangeM: 8,
  moveFactor: 0.2,
  interruptible: true,
  holdsCooldown: true,
  payload: HARMLESS,
  delivery: {
    type: 'shadowZone',
    rangeM: 6,
    radiusM: 3.6,
    durationS: 6,
    openS: 0.35,
    gloom: { sightM: 1.7, speedFactor: 0.72, paceFactor: 0.78 },
    ownSpeedFactor: 1.25,
  },
  vfx: 'shadow-zone',
  sfx: { cast: 'shade-well', release: 'shade-spill', impact: 'shade-dome' },
  look: SHADE_LOOK,
};

const shadowStorm: AbilityDef = {
  id: 'shadowStorm',
  name: 'Shadow Storm',
  label: 'STORM',
  description:
    'Raises two huge tornadoes of shadow in different places. For {delivery.durationS|secs} each wanders its own way and follows nobody. An opponent caught in one sees only a heavy blur for {delivery.veil.durationS|secs}; he walks through both unharmed. Does no damage.',
  icon: 'shadow-storm',
  slot: 'a2',
  staminaCost: 34,
  cooldownS: 21,
  castS: 0.55,
  recoveryS: 0.25,
  aimRangeM: 9,
  moveFactor: 0,
  interruptible: true,
  holdsCooldown: true,
  payload: HARMLESS,
  delivery: {
    type: 'shadowStorm',
    count: 2,
    radiusM: 1.35,
    durationS: 7,
    speedMps: 2.6,
    aheadM: 3.4,
    spreadM: 2.8,
    veil: { blackS: 0, durationS: 6 },
  },
  vfx: 'shadow-storm',
  sfx: { cast: 'shade-winds', release: 'shade-twisters', impact: 'shade-caught' },
  look: SHADE_LOOK,
};

const shadowStepFeint: AbilityDef = {
  id: 'shadowStepFeint',
  name: 'Shadow Step Feint',
  label: 'FEINT',
  description:
    'Sends a copy of himself rushing at the opponent with a blow drawn back that never falls. An opponent who strikes it sets off a smoke bomb: everyone close is blinded, and the one who struck is stunned for {delivery.stunS|secs}. Left alone, it is gone in a moment. He himself stays free throughout.',
  icon: 'shadow-step-feint',
  slot: 'a3',
  staminaCost: 22,
  cooldownS: 12,
  castS: 0.12,
  recoveryS: 0.05,
  aimRangeM: 10,
  moveFactor: 0.7,
  interruptible: true,
  payload: HARMLESS,
  delivery: {
    type: 'shadowFeint',
    runMps: 7.2,
    maxRunS: 2,
    smokeRadiusM: 1.9,
    veil: { blackS: 0.55, durationS: 1.8 },
    stunS: 1.1,
  },
  vfx: 'shadow-feint',
  sfx: { cast: 'shade-flicker', release: 'shade-double', impact: 'shade-smoke-bomb' },
  look: SHADE_LOOK,
};

const shadowImpale: AbilityDef = {
  id: 'shadowImpale',
  name: 'Shadow Impale',
  label: 'IMPALE',
  description:
    'Lifts one hand and marks the ground under the opponent. The floor sinks and ripples for {delivery.warnS|secs}, then {delivery.count} spikes of shadow break out of it one after another. The small ones do {delivery.small.damage} damage each; the last and largest does {payload.damage} and throws everyone on the mark back.',
  icon: 'shadow-impale',
  slot: 'a4',
  staminaCost: 34,
  cooldownS: 15,
  castS: 0.35,
  recoveryS: 0.35,
  aimRangeM: 9,
  moveFactor: 0,
  interruptible: true,
  payload: { damage: 74, knockbackMps: 8.5, heavy: true, strength: 620 },
  delivery: {
    type: 'impale',
    warnS: 0.75,
    count: 5,
    gapS: 0.12,
    radiusM: 1.35,
    spikeRadiusM: 0.6,
    settleS: 0.6,
    small: { damage: 12, knockbackMps: 0, heavy: false, strength: 200 },
  },
  vfx: 'shadow-impale',
  sfx: { cast: 'shade-mark', release: 'shade-sink', impact: 'shade-spire' },
  look: SHADE_LOOK,
};

const shadowRealm: AbilityDef = {
  id: 'shadowRealm',
  name: 'Shadow Realm',
  label: 'REALM',
  description:
    'Puts a hand to the ground and lets a wave of darkness out over the whole arena for {delivery.durationS|secs}. He sees through it and moves {delivery.speedFactor|up}% faster. Opponents see clearly only close by, walk {delivery.gloomsFoes.speedFactor|down}% slower and attack {delivery.gloomsFoes.paceFactor|down}% slower. The darkness itself does no damage.',
  icon: 'shadow-realm',
  slot: 'ult',
  staminaCost: 0,
  cooldownS: 0,
  castS: 0.9,
  recoveryS: 0.25,
  aimRangeM: 0,
  moveFactor: 0,
  interruptible: false,
  payload: HARMLESS,
  delivery: {
    type: 'buff',
    durationS: 10,
    speedFactor: 1.35,
    damageTakenFactor: 1,
    gloomsFoes: { sightM: 2.2, speedFactor: 0.75, paceFactor: 0.75 },
  },
  vfx: 'shadow-realm',
  sfx: { cast: 'shade-realm-call', release: 'shade-realm-open', impact: 'shade-realm-hush' },
  look: { ...SHADE_LOOK, aura: 'quiet' },
};

export const ZANEI_KIT: AbilityKit = {
  comboIcon: 'zanei-combo',
  heavyIcon: 'zanei-heavy',
  a1: shadowVeil,
  a2: shadowJutsu,
  a3: shadowSubstitution,
  a4: shadowOrb,
  a5: shadowZone,
  a6: shadowStorm,
  a7: shadowStepFeint,
  a8: shadowImpale,
  ult: shadowRealm,
  charge: chargeFor('shadowRealm'),
};
