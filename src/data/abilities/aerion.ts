import type { AbilityKit } from '../../abilities/ability-def';
import { chargeFor } from '../../abilities/ultimate-charge';

/**
 * Aerion's kit (master plan section 4, fighter 1): an elegant winged wind warrior. Where Vexoris wears an enemy down,
 * Aerion lives in the air: he dives, cuts with wind, hoists enemies off their feet and outruns everything. His strength
 * is mobility and pressure from range, his weakness is a thin frame. Values are PROVISIONAL (OQ-05).
 */
/** Pale gold light: Blinding Light and Hailing Light. */
const LIGHT = { deep: 0xfff3b0, hot: 0xffe680, bright: 0xffffff, core: 0xffffff } as const;
const WIND = { deep: 0x4a6f9a, hot: 0x8fc4f4, bright: 0xd4eeff, core: 0xffffff, matter: 'wind' } as const;

export const AERION_KIT: AbilityKit = {
  comboIcon: 'wing-combo',
  heavyIcon: 'wing-smash',
  passive: {
    id: 'momentum',
    name: 'Aerial Momentum',
    description:
      'Every melee blow that lands adds a stack of momentum (up to 5, each 4% faster, 4 seconds, renewed by every blow). His wings flare faster as it builds.',
    maxStacks: 5,
    durationS: 4,
    speedPerStack: 0.04,
  },
  // A1 (Q): Sky Dive. He takes flight: a diagonal climb that carries him nearly over the aimed spot, then a stoop almost
  // straight down onto it, one fist leading. The landing is a wind burst that damages and pushes away everyone near. Untouchable in the air.
  a1: {
    id: 'skyDive',
    name: 'Sky Dive',
    label: 'DIVE',
    description:
      'Soars up diagonally toward the aimed spot, then folds his wings and drops straight down onto it. The landing releases a wind burst that damages and pushes away nearby opponents. Cannot be hit in the air.',
    icon: 'sky-dive',
    slot: 'a1',
    staminaCost: 28,
    cooldownS: 8,
    castS: 0.2,
    recoveryS: 0.4,
    aimRangeM: 7,
    moveFactor: 0,
    interruptible: false,
    payload: {
      damage: 120,
      knockbackMps: 10.5,
      heavy: true,
      strength: 560,
      impact: 'knuckle-heavy',
      falloff: { fullWithinM: 0.9, minFactor: 0.55 },
    },
    delivery: { type: 'leap', maxRangeM: 7, airS: 1, peakM: 3.6, radiusM: 2.4, aimSpeedMps: 7, swoop: true },
    vfx: 'sky-dive',
    sfx: { cast: 'wing-flap', release: 'sky-launch', impact: 'wind-burst' },
    look: {
      palette: WIND,
      impact: {
        flashM: 1.8,
        sparks: 30,
        motes: 60,
        ringM: 3,
        smoke: 14,
        groundFire: false,
        smokeColour: 0xbcd6ea,
        shake: 0.6,
      },
      hitFlash: 0xd4eeff,
      airBody: 'wind',
    },
  },
  // A2 (E): Wind Blade. He spins on the spot with his wings spread wide: the wings are the blades, slashing everyone
  // close four times as he turns, each cut pushing them away.
  a2: {
    id: 'windBlade',
    name: 'Wind Blade',
    label: 'BLADE',
    description:
      'Spins on the spot with his wings spread, using them as blades to slash every opponent close to him four times, pushing them away.',
    icon: 'wind-blade',
    slot: 'a2',
    staminaCost: 24,
    cooldownS: 8,
    castS: 0.18,
    recoveryS: 0.9,
    aimRangeM: 0,
    moveFactor: 0.4,
    interruptible: true,
    endsOnKnockdown: true, // a fall stops the spin and its wings at once (owner, 17/12/2026)
    payload: { damage: 32, knockbackMps: 2.6, heavy: false, strength: 220, noFlinch: true, impact: 'knuckle-light' },
    delivery: { type: 'whirl', radiusM: 2.3, durationS: 0.8, tickS: 0.2 },
    vfx: 'wind-blade',
    sfx: { cast: 'wing-flap', release: 'blade-whoosh', impact: 'blade-cut' },
    look: {
      palette: WIND,
      impact: { flashM: 0.5, sparks: 8, motes: 14, ringM: 0.8, smoke: 2, groundFire: false, smokeColour: 0xbcd6ea },
      hitFlash: 0xd4eeff,
    },
  },
  // A3 (F): Tornado Surge. He makes a tornado in his hands and launches it at the enemy. On contact it carries them up,
  // then disappears and they fall, taking damage on landing. A narrow, slow-ish shot is the counterplay.
  a3: {
    id: 'tornadoSurge',
    name: 'Tornado Surge',
    label: 'TORNADO',
    description:
      'Launches a tornado from his hands at the opponent. On contact it lifts them into the air, then disappears, and they fall and take damage.',
    icon: 'tornado-surge',
    slot: 'a3',
    staminaCost: 30,
    cooldownS: 14,
    castS: 0.35,
    recoveryS: 0.4,
    aimRangeM: 9,
    moveFactor: 0.1,
    interruptible: true,
    payload: { damage: 31, knockbackMps: 0.4, heavy: false, strength: 300, noFlinch: true, impact: 'knuckle-light' },
    delivery: {
      type: 'projectile',
      speedMps: 11,
      radiusM: 0.5,
      maxRangeM: 9,
      lift: { liftS: 0.7, liftM: 2.1, fallDamage: 38 },
    },
    vfx: 'tornado-surge',
    sfx: { cast: 'wind-gather', release: 'cyclone-spin', impact: 'cyclone-fling' },
    look: {
      palette: WIND,
      flight: { trailPerS: 30, sparksPerS: 4, shimmer: true, tornado: true },
      impact: { flashM: 0.9, sparks: 12, motes: 30, ringM: 1.8, smoke: 6, groundFire: false, smokeColour: 0xbcd6ea },
      hitFlash: 0xd4eeff,
    },
  },
  // A4 (R): Gust Impact. He gathers compressed air in his hand, then fires a fast, concentrated gust at the opponent. On impact it
  // deals moderate damage and launches them backwards; a sharp, horizontally stretched wind cocoon wraps around them.
  a4: {
    id: 'gustImpact',
    name: 'Gust Impact',
    label: 'GUST',
    description:
      'Gathers compressed air in his hand, then fires a fast, concentrated gust at the opponent. It hits for {payload.damage} damage and launches them backwards with powerful knockback, wrapped in a stretched cocoon of whirling wind. Can be dodged.',
    icon: 'gust-impact',
    slot: 'a4',
    staminaCost: 24,
    cooldownS: 11,
    castS: 0.4,
    recoveryS: 0.35,
    aimRangeM: 11,
    moveFactor: 0.1,
    interruptible: true,
    payload: { damage: 48, knockbackMps: 17, heavy: true, strength: 520, impact: 'knuckle-heavy' },
    delivery: {
      type: 'projectile',
      speedMps: 34,
      radiusM: 0.45,
      maxRangeM: 12,
      muzzle: { heightM: 1.05, reachM: 0.8 },
      impactDir: true,
    },
    vfx: 'gust-impact',
    sfx: { cast: 'gust-gather', release: 'gust-fire', impact: 'gust-hit' },
    look: {
      palette: WIND,
      charge: { gatherRadiusM: 1.1, motesPerS: 55, coreMaxM: 0.3 },
      flight: { trailPerS: 60, sparksPerS: 6, shimmer: true },
      hitFlash: 0xd4eeff,
    },
  },
  // A5 (fifth, B13): Blinding Light. He throws up a hand and a sudden, intense flash streaks at the opponent: blinded 2.5 s,
  // then slowed 1.5 s, and for 3 s no abilities or ultimate and every cooldown and the ultimate meter frozen. It takes the R slot
  // when equipped. No damage: it never stops them walking, blocking or dodging.
  a5: {
    id: 'blindingLight',
    name: 'Blinding Light',
    label: 'FLASH',
    description:
      'Throws a sudden, intense flash of light at the opponent. It blinds them for {payload.blindS|secs} (they cannot see or lock on to him, and their view whites out), then slows them for {payload.slow.durationS|secs}. For {payload.lockout.durationS|secs} they cannot use abilities or their ultimate, and their cooldowns and ultimate charge are frozen. They can still move, block and dodge.',
    icon: 'blinding-light',
    slot: 'a4',
    staminaCost: 24,
    cooldownS: 15,
    castS: 0.25,
    recoveryS: 0.3,
    aimRangeM: 9,
    moveFactor: 0.2,
    interruptible: true,
    payload: {
      damage: 0,
      knockbackMps: 0,
      heavy: false,
      strength: 0,
      noFlinch: true,
      impact: 'knuckle-light',
      blindS: 2.5,
      blindLight: true,
      slow: { durationS: 1.5, speedFactor: 0.6, delayS: 2.5 },
      lockout: { durationS: 3 },
    },
    delivery: { type: 'projectile', speedMps: 28, radiusM: 0.8, maxRangeM: 9 },
    vfx: 'blinding-light',
    sfx: { cast: 'wind-gather', release: 'flash-burst', impact: 'flash-burst' },
    look: {
      palette: LIGHT,
      flight: { trailPerS: 60, sparksPerS: 20, shimmer: true },
      impact: { flashM: 3.2, sparks: 30, motes: 40, ringM: 3, smoke: 0, groundFire: false, rings: 3 },
      hitFlash: 0xffffff,
    },
  },
  // ULT (I): Hailing Light (Addendum 4). He rises where he stands and calls bolts of light down on a wide circle drawn round the aimed spot; a bolt
  // hurts only what stands inside its own small impact circle and inside the big circle when it lands.
  ult: {
    id: 'hailingLight',
    name: 'Hailing Light',
    label: 'HAIL',
    description:
      'Rises into the air where he stands, unable to move, and calls down {delivery.hail.count} bolts of light inside a circle of {delivery.radiusM|metres} radius drawn round the spot he aims at, some at random spots and some on the opponent where they stand. Each bolt takes {delivery.hail.fallS|secs} to fall and hurts only what is inside its own circle and inside the big circle when it lands for {delivery.hail.payload.damage} damage, so walking out of the circle in time avoids it.',
    icon: 'hailing-light',
    slot: 'ult',
    staminaCost: 0,
    cooldownS: 1,
    castS: 0.5,
    recoveryS: 0.7,
    aimRangeM: 8,
    moveFactor: 0,
    interruptible: false,
    payload: { damage: 0, knockbackMps: 0, heavy: false, strength: 0 },
    delivery: {
      type: 'leap',
      maxRangeM: 8,
      airS: 3.2,
      peakM: 4.6,
      radiusM: 6,
      aimSpeedMps: 7,
      hail: {
        count: 30,
        seekShare: 0.3,
        fromS: 0.6,
        untilS: 2.4,
        fallS: 0.6,
        impactRadiusM: 1.6,
        payload: {
          damage: 40,
          knockbackMps: 2,
          heavy: false,
          strength: 300,
          impact: 'knuckle-light',
          noFlinch: true,
        },
      },
    },
    vfx: 'hailing-light',
    sfx: { cast: 'wind-gather', release: 'light-hail', impact: 'light-strike' },
    look: {
      palette: LIGHT,
      impact: { flashM: 1.8, sparks: 18, motes: 24, ringM: 1.4, smoke: 0, groundFire: false, shake: 0.15 },
      hitFlash: 0xffffff,
      airBody: 'wind',
    },
  },
  charge: chargeFor('hailingLight'),
};
