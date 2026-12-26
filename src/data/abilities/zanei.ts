import type { AbilityDef, AbilityKit, MagicLook } from '../../abilities/ability-def';
import { chargeFor } from '../../abilities/ultimate-charge';

/**
 * Zanei's kit (owner briefs 23/12/2026 and 26/12/2026, `docs/references/zanei/brief.md`, `docs/references/shadow-execution/brief.md`): a ninja made half of
 * shadow who wears an opponent down in small cuts while they cannot see, or cannot tell which of him is real. All numbers PROVISIONAL (OQ-05).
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
    'Turns into a stream of darkness, runs straight through whoever is in the way and takes shape again behind them, ready to strike at once. The moment he does, every opponent sees nothing at all for {delivery.veil.blackS|secs}. Does no damage.',
  icon: 'shadow-veil',
  slot: 'a1',
  staminaCost: 24,
  cooldownS: 13,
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
    veil: { blackS: 1, durationS: 1.7 },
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

const shadowShuriken: AbilityDef = {
  id: 'shadowShuriken',
  name: 'Shadow Shuriken',
  label: 'SHURIKEN',
  description:
    'Draws a great four-pointed star of shadow into his hand and throws it with his whole body behind it, then another, {delivery.burst.count} in all. Each flies fast and straight at the opponent, does {payload.damage} damage, checks them for a moment and bursts into dark smoke. They can be dodged, blocked or jumped over.',
  icon: 'shadow-shuriken',
  slot: 'a3',
  staminaCost: 28,
  cooldownS: 11,
  castS: 0.42,
  recoveryS: 0.95,
  aimRangeM: 11,
  moveFactor: 0.25,
  interruptible: true,
  payload: { damage: 22, knockbackMps: 1.4, heavy: false, strength: 260, stunS: 0.22, impact: 'knuckle-light' },
  delivery: {
    type: 'projectile',
    speedMps: 17,
    radiusM: 0.24,
    maxRangeM: 12,
    muzzle: { heightM: 1, reachM: 0.5 }, // all from the one throwing hand
    clearedM: 0.45,
    guardImpact: { vfx: 'shade-star-guard', sfx: 'shade-star-guard' },
    burst: { count: 3, gapS: 0.36, shotSfx: ['shade-star-first', 'shade-star-second', 'shade-star-third'] },
  },
  vfx: 'shadow-shuriken',
  sfx: { cast: 'shade-star-draw', release: 'shade-star-first', impact: 'shade-star-burst' },
  look: {
    ...SHADE_LOOK,
    star: true,
    charge: { gatherRadiusM: 0.9, motesPerS: 0, coreMaxM: 0.3 },
    flight: { trailPerS: 0, sparksPerS: 0, shimmer: false },
  },
};

const shadowStepFeint: AbilityDef = {
  id: 'shadowStepFeint',
  name: 'Shadow Step Feint',
  label: 'FEINT',
  description:
    'Slips out from under a blow and is {delivery.stepM|metres} away at once, leaving a copy of himself that closes in with its fist drawn back. An opponent who strikes the copy sets it off: it bursts into dark smoke and thorns of shadow for {payload.damage} damage to them and to every opponent within {delivery.burstRadiusM|metres}, and staggers them for {payload.stunS|secs}. It never goes off by itself: if nobody strikes it, it fades after {delivery.standS|secs}.',
  icon: 'shadow-step-feint',
  slot: 'a4',
  staminaCost: 26,
  cooldownS: 13,
  castS: 0.04,
  recoveryS: 0.05,
  aimRangeM: 10,
  moveFactor: 0.6,
  interruptible: false,
  payload: { damage: 48, knockbackMps: 2.5, heavy: false, strength: 420, stunS: 0.5, sure: true },
  delivery: {
    type: 'shadowFeint',
    stepM: 3.2,
    evadeS: 0.35,
    standS: 4.5,
    walkMps: 2.4,
    burstRadiusM: 2.2,
  },
  vfx: 'shadow-feint',
  sfx: { cast: 'shade-flicker', release: 'shade-double', impact: 'shade-thorn-burst' },
  look: SHADE_LOOK,
};

const shadowStorm: AbilityDef = {
  id: 'shadowStorm',
  name: 'Shadow Storm',
  label: 'STORM',
  description:
    'Every opponent sees nothing at all for {delivery.dark.blackS|secs}, and as the dark thins the world comes back blurred. Two huge tornadoes of shadow have risen meanwhile; for {delivery.durationS|secs} each wanders its own way and follows nobody, and an opponent caught in one is left with blurred sight for {delivery.veil.durationS|secs} more. He walks through both unharmed. Does no damage.',
  icon: 'shadow-storm',
  slot: 'a1',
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
    dark: { blackS: 1, durationS: 4.5 },
    veil: { blackS: 0, durationS: 3 },
  },
  vfx: 'shadow-storm',
  sfx: { cast: 'shade-winds', release: 'shade-twisters', impact: 'shade-caught' },
  look: SHADE_LOOK,
};

const shadowExecution: AbilityDef = {
  id: 'shadowExecution',
  name: 'Shadow Execution',
  label: 'EXECUTION',
  description:
    'Puts a hand to the ground and fills {delivery.radiusM|metres} around him with smoke for {delivery.durationS|secs}. Opponents see the whole arena grey and blurred; he sees clearly, with every opponent and clone marked for him. Shadow clones rise round any opponent inside the smoke and come in one or two at a time with fists and kicks for {payload.damage} damage a blow and blades of shadow for {delivery.blade.damage}. A single blow is enough for any clone, none can leave the smoke, and it all clears when the time is up.',
  icon: 'shadow-execution',
  slot: 'ult',
  staminaCost: 0,
  cooldownS: 0,
  castS: 0.9,
  recoveryS: 0.25,
  aimRangeM: 0,
  moveFactor: 0,
  interruptible: false,
  payload: { damage: 9, knockbackMps: 0.4, heavy: false, strength: 160, impact: 'knuckle-light', noFlinch: true },
  delivery: {
    type: 'shadowExecution',
    durationS: 12,
    radiusM: 7,
    gloom: { sightM: 5, speedFactor: 1, paceFactor: 1 },
    clones: 4,
    atOnce: 2,
    everyS: 0.55,
    turnS: 0.7,
    ringM: 2.3,
    runMps: 6.4,
    reachM: 1.35,
    gapS: 0.12,
    scripts: [
      ['straight', 'hook'],
      ['slash', 'crossCut'],
      ['roundhouse', 'spinKick'],
      ['elbow', 'thrust'],
      ['dive'],
      ['hook', 'slash'],
    ],
    blade: { damage: 14, knockbackMps: 1, heavy: false, strength: 220, impact: 'knuckle-light' },
  },
  vfx: 'shadow-execution',
  sfx: { cast: 'shade-field-call', release: 'shade-wraith-rise', impact: 'shade-field-open' },
  look: { ...SHADE_LOOK, aura: 'quiet' },
};

export const ZANEI_KIT: AbilityKit = {
  comboIcon: 'zanei-combo',
  heavyIcon: 'zanei-heavy',
  a1: shadowVeil,
  a2: shadowJutsu,
  a3: shadowShuriken,
  a4: shadowStepFeint,
  a5: shadowStorm,
  ult: shadowExecution,
  charge: chargeFor('shadowExecution'),
};
