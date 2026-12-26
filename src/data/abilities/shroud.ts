import type { AbilityKit } from '../../abilities/ability-def';
import { chargeFor } from '../../abilities/ultimate-charge';

/**
 * Shroud's kit (owner, 12/11/2026; Bloodfade and the three-stab Stalker Lunge 13/11/2026): an
 * original hooded slasher who hunts with a knife. Cuts bleed; he stabs and springs away, lunges in
 * with three quick stabs, appears behind them and, in his ultimate,
 * Hunting Frenzy, puts the lights out on them and cuts faster and bloodier. Values are PROVISIONAL (OQ-05) and balanced by the
 * fighter ratings test (REQ-ABL-16).
 */
/** Health a second every open cut costs while it bleeds (owner, 26/12/2026: "more like a bleeding attacking killer"). A new cut starts the time again and never stacks. */
const CUT_DPS = 5;
/** Blood red (his cuts and frenzy) and shadow (his escapes). */
const BLOOD = { deep: 0x4a0408, hot: 0xa30d16, bright: 0xe5242e, core: 0xff9a9a, matter: 'steel' } as const;
const SHADE = { deep: 0x07070a, hot: 0x1c1c25, bright: 0x3b3b4a, core: 0x9a9aae, matter: 'gas' } as const;

export const SHROUD_KIT: AbilityKit = {
  comboIcon: 'knife-slash',
  heavyIcon: 'gutting-stab',
  // A1 (Q): Bloodfade (owner, 13/11/2026, replacing Shadow Escape): a hit and run. He darts at
  // the opponent, drives the knife in once (direct damage, then bleeding, and a clear flinch) and
  // springs straight back out of reach.
  a1: {
    id: 'bloodfade',
    name: 'Bloodfade',
    label: 'BLOODFADE',
    description:
      'Darts in, drives the knife deep for a bloody stab that costs {payload.bleedDps} health a second while it bleeds, then springs straight back out of reach.',
    icon: 'bloodfade',
    slot: 'a1',
    staminaCost: 28,
    cooldownS: 9,
    castS: 0.1,
    recoveryS: 0.8,
    aimRangeM: 5.5,
    moveFactor: 0,
    interruptible: true,
    payload: {
      damage: 70,
      knockbackMps: 2.5,
      heavy: false,
      strength: 500,
      impact: 'knuckle-heavy',
      noFlinch: true,
      bleed: true,
      bleedDps: CUT_DPS,
    },
    delivery: {
      type: 'assault',
      approachSpeedMps: 16,
      maxApproachS: 0.36,
      reachM: 1.1,
      radiusM: 0.6,
      stabs: 1,
      stabIntervalS: 0.16,
      retreat: { distanceM: 5, speedMps: 16 },
      stabSfx: ['blade-pierce'],
    },
    vfx: 'bloodfade',
    sfx: { cast: 'knife-draw', release: 'shade-rush', impact: 'knife-stab' },
    look: {
      palette: BLOOD,
      flight: { trailPerS: 120, sparksPerS: 0, shimmer: false },
      impact: { flashM: 0.6, sparks: 18, motes: 14, ringM: 0.6, groundFire: false, smokeColour: 0x5a0408 },
      hitFlash: 0xff5a5a,
    },
  },
  // A2 (E): Stalker Lunge (owner, 13/11/2026: a rapid three-stab combo). He lunges at his prey and
  // stabs three times in quick succession: each stab a real hit with its own knife motion, blood and
  // flinch; each keeps the bleeding going (it is refreshed, never stacked).
  a2: {
    id: 'stalkerLunge',
    name: 'Stalker Lunge',
    label: 'LUNGE',
    description:
      'Lunges at the opponent and stabs three times in quick succession; every stab draws blood, and the wound costs {payload.bleedDps} health a second.',
    icon: 'stalker-lunge',
    slot: 'a2',
    staminaCost: 30,
    cooldownS: 6,
    castS: 0.16,
    recoveryS: 0.45,
    aimRangeM: 6.5,
    moveFactor: 0,
    interruptible: true,
    payload: {
      damage: 23,
      knockbackMps: 0.8,
      heavy: false,
      strength: 300,
      impact: 'knuckle-light',
      noFlinch: true,
      bleed: true,
      bleedDps: CUT_DPS,
    },
    delivery: {
      type: 'assault',
      approachSpeedMps: 17,
      maxApproachS: 0.42,
      reachM: 1.1,
      radiusM: 0.6,
      stabs: 3,
      stabIntervalS: 0.14,
      stabSfx: ['blade-stab-1', 'blade-stab-2', 'blade-stab-3'],
    },
    vfx: 'stalker-lunge',
    sfx: { cast: 'knife-draw', release: 'lunge-rush', impact: 'lunge-stab' },
    look: {
      palette: BLOOD,
      flight: { trailPerS: 140, sparksPerS: 0, shimmer: false },
      impact: { flashM: 0.45, sparks: 12, motes: 10, ringM: 0.5, groundFire: false, smokeColour: 0x7a0a10 },
      hitFlash: 0xff5a5a,
    },
  },
  // A3 (F): Behind You. He melts into shadow and steps out right behind the nearest enemy within
  // 7 m, already facing their back.
  a3: {
    id: 'behindYou',
    name: 'Behind You',
    label: 'BEHIND',
    description:
      'Melts into shadow and appears right behind the nearest enemy within {delivery.maxRangeM|metres}, facing their back.',
    icon: 'behind-you',
    slot: 'a3',
    staminaCost: 30,
    cooldownS: 8,
    castS: 0.25,
    recoveryS: 0.15,
    aimRangeM: 7,
    moveFactor: 0,
    interruptible: true,
    payload: { damage: 0, knockbackMps: 0, heavy: false, strength: 0 },
    delivery: { type: 'teleport', maxRangeM: 7, behindTargetM: 0.75 },
    vfx: 'teleport',
    sfx: { cast: 'shade-gather', release: 'teleport-out', impact: 'teleport-in' },
    look: {
      palette: SHADE,
      impact: { flashM: 0.6, sparks: 0, motes: 26, ringM: 0.9, groundFire: false, smokeColour: 0x0b0b10 },
    },
  },
  // A4 (R): Rending Flurry (owner, 20/11/2026): three fast, aggressive slashes in a row. Two quick strikes across
  // him, then a final, harder upward slash from low to high. Each is a real hit with its own sound and a red
  // ribbon that follows the knife; the last is bigger. About 104 damage in all (30 + 30 + 44): a little under the old single 118 blow, because three separate hits land more reliably.
  a4: {
    id: 'rendingFlurry',
    name: 'Rending Flurry',
    label: 'FLURRY',
    description:
      'A frenzied burst of slashes at close range: heavy damage, a short stagger, and cuts that bleed for {payload.bleedDps} health a second.',
    icon: 'rending-flurry',
    slot: 'a4',
    staminaCost: 32,
    cooldownS: 7,
    castS: 0.16,
    recoveryS: 0.5,
    aimRangeM: 2.2,
    moveFactor: 0.3,
    interruptible: true,
    payload: {
      damage: 30,
      knockbackMps: 1.2,
      heavy: false,
      strength: 600,
      impact: 'knuckle-heavy',
      noFlinch: true,
      bleed: true,
      bleedDps: CUT_DPS,
    },
    delivery: {
      type: 'assault',
      approachSpeedMps: 7,
      maxApproachS: 0.12,
      reachM: 1.3,
      radiusM: 0.65,
      stabs: 3,
      stabIntervalS: 0.15,
      finalFactor: 1.47,
      stabSfx: ['flurry-slash-1', 'flurry-slash-2', 'flurry-slash-3'],
    },
    vfx: 'rending-flurry',
    sfx: { cast: 'knife-draw', release: 'flurry-draw', impact: 'knife-slash-hit' },
    look: {
      palette: BLOOD,
      impact: { flashM: 0.8, sparks: 26, motes: 26, ringM: 1, groundFire: false, smokeColour: 0x5a0408 },
      hitFlash: 0xff5a5a,
      slash: { colour: 0xe5242e, edge: 0xff9a9a },
    },
  },
  // A5 (master plan B13; replaced 20/11/2026): Death Mark. He marks the nearest enemy with a red symbol and
  // crouches to stalk it for 5 s. A hit on him, or any attack of his own, breaks the stalk. If it holds, his eyes
  // glow red and his next landed attack deals triple damage; the glow goes and the ability is over (its cooldown
  // starts only then). The alternative to Stalker Lunge (it takes the a2 slot when equipped).
  a5: {
    id: 'deathMark',
    name: 'Death Mark',
    label: 'MARK',
    description:
      'Marks the nearest enemy with a red symbol and crouches to stalk it for {delivery.stalkS|secs}. If he is hit, or attacks, the stalk breaks. Otherwise his eyes glow red and his next successful attack deals {delivery.damageFactor} times the damage.',
    icon: 'death-mark',
    slot: 'a2',
    staminaCost: 20,
    cooldownS: 14,
    castS: 0.3,
    recoveryS: 0.15,
    aimRangeM: 14,
    moveFactor: 0.4,
    interruptible: true,
    payload: { damage: 0, knockbackMps: 0, heavy: false, strength: 0 },
    delivery: { type: 'mark', stalkS: 5, damageFactor: 3, moveFactor: 0.6 },
    vfx: 'death-mark',
    sfx: { cast: 'mark-chant', release: 'mark-place', impact: 'mark-spent' },
    look: {
      palette: BLOOD,
      impact: { flashM: 0.7, sparks: 10, motes: 24, ringM: 1.2, smoke: 6, groundFire: false, smokeColour: 0x3a0306 },
      aura: 'quiet',
    },
  },
  // ULT (I): Hunting Frenzy. He hunches lower, shaking, then snaps into a frenzy for 8 s: 25% faster,
  // knife strikes 40% quicker and 10% deadlier, every cut bleeding, wrapped in a red aura. As it
  // snaps a light bulb bursts and the lights go out on the opponent: for those 8 s it sees only a
  // small circle (1.6 m) round itself, everything else almost black.
  ult: {
    id: 'huntingFrenzy',
    name: 'Hunting Frenzy',
    label: 'ULT',
    description:
      'A light bulb bursts and the whole arena goes dark for the opponent, who can see only the space right around itself. For {delivery.durationS|secs} he is {delivery.speedFactor|up}% faster, quicker with the knife, and every cut bleeds for {delivery.meleeBleedDps} health a second.',
    icon: 'hunting-frenzy',
    slot: 'ult',
    staminaCost: 0,
    cooldownS: 1,
    castS: 0.6,
    recoveryS: 0.25,
    aimRangeM: 0,
    moveFactor: 0,
    interruptible: false,
    payload: { damage: 0, knockbackMps: 0, heavy: false, strength: 0 },
    delivery: {
      type: 'buff',
      // Owner 09/12/2026: a 6 s ultimate (was 4 s), +17% speed, the whole arena dark for the opponent.
      durationS: 6,
      speedFactor: 1.17,
      damageTakenFactor: 1,
      attackSpeedFactor: 1.1,
      // Owner, 12/11/2026: the knife buff is 10% (was 35%); the lights go out on the opponent.
      meleeDamageFactor: 1,
      meleeBleed: true,
      meleeBleedDps: CUT_DPS,
      darkensFoes: { visibleM: 1 },
    },
    vfx: 'hunting-frenzy',
    // The snap now comes with a light bulb bursting overhead (owner, 12/11/2026).
    sfx: { cast: 'frenzy-build', release: 'bulb-burst', impact: 'frenzy-snap' },
    look: {
      palette: BLOOD,
      charge: { gatherRadiusM: 1.3, motesPerS: 110, coreMaxM: 0 },
      impact: { flashM: 1.4, sparks: 30, motes: 50, ringM: 2.2, smoke: 10, groundFire: false, smokeColour: 0x3a0306 },
    },
  },
  // B10: a stronger ultimate charges slower (src/abilities/ultimate-charge.ts).
  charge: chargeFor('huntingFrenzy'),
};
