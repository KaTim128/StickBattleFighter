import type { AbilityDef, AbilityKit } from '../../abilities/ability-def';
import { chargeFor } from '../../abilities/ultimate-charge';

/**
 * Vesper's kit (owner plan 02/12/2026; ability names from the earlier draft, mechanics from the later one; Umbral Flight rules in TD-184): a
 * vampire stickman of bats and speed. Nightwing Volley sends a fan of bats along the aim; Vampiric Devour seizes the prey, drags it in and bites the neck, healing him for all
 * of the damage actually dealt; Umbral Flight turns him into a very fast bat for for exactly 6 seconds, drawn much smaller, in which only Echolocation and Blood Sucker work (the bat kit, Addendum 3.3) and one blow
 * that gets through ends it; Nocturne Cage is a bat tornado that
 * hurts anyone who stays in it and never moves them; Bloodfang Rend is a dash into rapid claws (the fifth ability); the ultimate, Bat
 * Tempest, is four swarms thrown from a fixed spot. Values are PROVISIONAL (OQ-05): they must pass
 * the full-roster balance matrix (spec 5.2).
 */
const BAT = { deep: 0x1a0610, hot: 0x8a1426, bright: 0xd1263a, core: 0xffa9b2 } as const;
const bite = (ringM: number, shake: number) => ({
  flashM: ringM * 0.5,
  sparks: 16,
  motes: 20,
  ringM,
  smoke: 0,
  groundFire: false,
  smokeColour: 0x2a0a14,
  shake,
});

/** Echolocation (bat form, a1): a 360 degree ultrasonic pulse (Addendum 3.3.1). Only opponents inside the ring are touched. */
const ECHOLOCATION: AbilityDef = {
  id: 'echolocation',
  name: 'Echolocation',
  label: 'ECHO',
  description:
    'Sends out a ring of ultrasound {delivery.radiusM|metres} around the bat. Every opponent inside it takes {payload.damage} damage and is disoriented for {payload.disrupt.durationS|secs}: their movement and aim wobble, but they are never stunned.',
  icon: 'echolocation',
  slot: 'a1',
  staminaCost: 16,
  cooldownS: 6,
  castS: 0.18,
  recoveryS: 0.25,
  aimRangeM: 0,
  moveFactor: 1,
  interruptible: false,
  payload: {
    damage: 9,
    knockbackMps: 0,
    heavy: false,
    strength: 120,
    impact: 'knuckle-light',
    noFlinch: true,
    disrupt: { durationS: 1.5 },
  },
  delivery: { type: 'nova', radiusM: 4.2, telegraphS: 0.12 },
  vfx: 'echolocation',
  sfx: { cast: 'bat-flutter', release: 'bat-swarm', impact: 'bat-hit' },
  look: { palette: BAT, impact: { ...bite(4.2, 0.12), smoke: 0 }, hitFlash: 0xff8a9a },
};

/** Blood Sucker (bat form, a2): a real bite that heals half of what it removes (Addendum 3.3.2). A miss does nothing. */
const BLOOD_SUCKER: AbilityDef = {
  id: 'bloodSucker',
  name: 'Blood Sucker',
  label: 'SUCK',
  description:
    'A fast bite on whoever is right in front of the bat for {payload.damage} damage. He recovers {payload.lifesteal|pct}% of the damage the bite actually does, never above his maximum health. A bite that misses, is dodged or is blocked away heals nothing.',
  icon: 'blood-sucker',
  slot: 'a2',
  staminaCost: 12,
  cooldownS: 2.4,
  castS: 0.1,
  recoveryS: 0.3,
  aimRangeM: 2.2,
  moveFactor: 1,
  interruptible: false,
  payload: {
    damage: 22,
    knockbackMps: 0,
    heavy: false,
    strength: 260,
    impact: 'knuckle-light',
    noFlinch: true,
    lifesteal: 0.5,
  },
  delivery: { type: 'strike', reachM: 1.2, radiusM: 0.7 },
  vfx: 'bloodfang-rend',
  sfx: { cast: 'fang-draw', release: 'fang-bite', impact: 'fang-sip' },
  look: { palette: BAT, impact: bite(0.8, 0.15), hitFlash: 0xff6a7a },
};

export const VESPER_KIT: AbilityKit = {
  comboIcon: 'claw-swipe',
  heavyIcon: 'fang-rend',
  // A1 (Q): Nightwing Volley. A fan of bats flies out along the aim.
  a1: {
    id: 'nightwingVolley',
    name: 'Nightwing Volley',
    label: 'VOLLEY',
    description:
      'Sends a swarm of five bats fanning out along the line he aims. Each bat that reaches an opponent hits for a small amount, so a close volley hurts more than a distant one, and a sidestep can avoid most of it.',
    icon: 'nightwing-volley',
    slot: 'a1',
    staminaCost: 26,
    cooldownS: 7,
    castS: 0.3,
    recoveryS: 0.35,
    aimRangeM: 11,
    moveFactor: 0.25,
    interruptible: true,
    payload: { damage: 22, knockbackMps: 1.2, heavy: false, strength: 220, impact: 'knuckle-light', noFlinch: true },
    delivery: { type: 'projectile', speedMps: 15, radiusM: 0.3, maxRangeM: 11, fan: { count: 5, spreadRad: 0.34 } },
    vfx: 'nightwing-volley',
    sfx: { cast: 'bat-flutter', release: 'bat-swarm', impact: 'bat-hit' },
    look: {
      palette: BAT,
      flight: { trailPerS: 90, sparksPerS: 0, shimmer: false, bat: true },
      impact: bite(0.8, 0.15),
      hitFlash: 0xff8a9a,
    },
  },
  // A2 (E): Vampiric Devour. He seizes the opponent, hauls them in and bites the neck, taking back everything the bite really removes.
  a2: {
    id: 'vampiricDevour',
    name: 'Vampiric Devour',
    label: 'DEVOUR',
    description:
      'Seizes the opponent in front of him, drags them in close and sinks his fangs into their neck for {payload.damage} damage, draining their blood. He recovers {payload.lifesteal|pct}% of the damage the bite actually does (never above his maximum health). A bite that misses, is dodged or is interrupted heals nothing.',
    icon: 'vampiric-devour',
    slot: 'a2',
    staminaCost: 30,
    cooldownS: 9,
    castS: 0.28,
    recoveryS: 1.15,
    aimRangeM: 2.2,
    moveFactor: 0,
    interruptible: true,
    breaksOnHit: true, // a staggering hit before the bite ends it: nothing lands, nothing heals
    payload: { damage: 72, knockbackMps: 0, heavy: false, strength: 420, impact: 'knuckle-heavy', lifesteal: 1 },
    delivery: {
      type: 'grab',
      reachM: 1.7,
      radiusM: 0.6,
      liftS: 0.4,
      liftM: 0.3,
      slamRadiusM: 0,
      devour: { pullS: 0.4, drainS: 0.75, drainEveryS: 0.15 },
    },
    vfx: 'vampiric-devour',
    sfx: { cast: 'fang-draw', release: 'fang-bite', impact: 'fang-sip' },
    look: { palette: BAT, impact: bite(1.0, 0.25), hitFlash: 0xff6a7a },
  },
  // A3 (R): Umbral Flight. A very fast, small bat for exactly 6 s (TD-184, Addendum 3.2).
  a3: {
    id: 'umbralFlight',
    name: 'Umbral Flight',
    label: 'FLIGHT',
    description:
      'Turns into a small, fast bat for exactly {delivery.durationS|secs}, flying much faster than he can run. In bat form only Echolocation and Blood Sucker can be used (the other buttons stay empty and switched off), and he cannot lift or throw. One blow that gets through turns him back at once; nothing extends the flight.',
    icon: 'umbral-flight',
    slot: 'a3',
    staminaCost: 20,
    cooldownS: 10,
    castS: 0.2,
    recoveryS: 0.2,
    aimRangeM: 0,
    moveFactor: 0,
    interruptible: false,
    payload: { damage: 0, knockbackMps: 0, heavy: false, strength: 0, impact: 'knuckle-light', noFlinch: true },
    delivery: {
      type: 'buff',
      durationS: 6,
      speedFactor: 1.9,
      damageTakenFactor: 1,
      batForm: { sizeFactor: 0.6 },
    },
    vfx: 'umbral-flight',
    sfx: { cast: 'wing-beat', release: 'wing-glide', impact: 'flight-bite' },
    look: { palette: BAT, impact: bite(1.6, 0.1), hitFlash: 0xff8a9a },
  },
  // A4 (F): Nocturne Cage. A tornado of bats that hurts whoever stays inside, then collapses; it never moves anyone.
  a4: {
    id: 'nocturneCage',
    name: 'Nocturne Cage',
    label: 'CAGE',
    description:
      'Calls a tornado of bats a few metres ahead. For {delivery.durationS|secs} it hurts everyone inside, then collapses in a last burst on whoever is still there. It never moves them: walking or dodging out frees them for {delivery.cage.escapeDamage} parting damage, and that cage cannot touch them again.',
    icon: 'nocturne-cage',
    slot: 'a4',
    staminaCost: 34,
    cooldownS: 13,
    castS: 0.45,
    recoveryS: 0.45,
    aimRangeM: 6,
    moveFactor: 0.2,
    interruptible: true,
    payload: { damage: 14, knockbackMps: 0, heavy: false, strength: 150, impact: 'knuckle-light', noFlinch: true },
    delivery: {
      type: 'vortex',
      radiusM: 2.3,
      durationS: 3.2,
      tickS: 0.5,
      pullMps: 0,
      collapseDamage: 75,
      collapseRadiusM: 2.3,
      collapseKnockbackMps: 0,
      placeM: 5,
      cage: { escapeDamage: 35 },
    },
    vfx: 'nocturne-cage',
    sfx: { cast: 'cage-gather', release: 'cage-swarm', impact: 'cage-collapse' },
    look: { palette: BAT, impact: bite(2.9, 0.35), hitFlash: 0xff8a9a },
  },
  // A5 (alternate): Bloodfang Rend. A short dash and rapid claws.
  a5: {
    id: 'bloodfangRend',
    name: 'Bloodfang Rend',
    label: 'REND',
    description:
      'Dashes at the nearest opponent within {aimRangeM|metres} and rakes them with {delivery.stabs} rapid claw strikes, the last one stronger. Every strike has to connect: if no one is reached the claws only cut the air.',
    icon: 'bloodfang-rend',
    slot: 'a4',
    staminaCost: 32,
    cooldownS: 12,
    castS: 0.15,
    recoveryS: 0.55,
    aimRangeM: 5,
    moveFactor: 0,
    interruptible: true,
    payload: { damage: 23, knockbackMps: 1.2, heavy: false, strength: 380, impact: 'knuckle-light', noFlinch: false },
    delivery: {
      type: 'assault',
      approachSpeedMps: 14,
      maxApproachS: 0.4,
      reachM: 1.1,
      radiusM: 0.6,
      stabs: 4,
      stabIntervalS: 0.12,
      finalFactor: 1.8,
    },
    vfx: 'bloodfang-rend',
    sfx: { cast: 'fang-draw', release: 'claw-rush', impact: 'claw-rake' },
    look: {
      palette: BAT,
      flight: { trailPerS: 100, sparksPerS: 0, shimmer: false },
      impact: bite(0.7, 0.2),
      hitFlash: 0xff6a7a,
    },
  },
  // Ultimate: Bat Tempest (Addendum 3.1). He plants his feet and throws four wide swarms, left arm, right arm, left, right, 0.3 s apart. Every swarm
  // is its own projectile with its own collision and damage; the drawn swarm is exactly the hit circle.
  ult: {
    id: 'batTempest',
    name: 'Bat Tempest',
    label: 'TEMPEST',
    description:
      'Plants his feet and cannot move while he flings four huge swarms of bats, left arm, right arm, left, right, one every {delivery.burst.gapS|secs}. Each swarm flies at the nearest opponent, {delivery.radiusM|metres} wide, and hurts only what it really touches for {payload.damage} damage. Sidestepping or dodging a swarm avoids it.',
    icon: 'bat-tempest',
    slot: 'ult',
    staminaCost: 0,
    cooldownS: 0,
    castS: 0.5,
    recoveryS: 0.6,
    aimRangeM: 12,
    moveFactor: 0,
    interruptible: false,
    payload: { damage: 40, knockbackMps: 3, heavy: true, strength: 600, impact: 'knuckle-heavy', noFlinch: false },
    delivery: {
      type: 'projectile',
      speedMps: 11,
      radiusM: 1.5,
      maxRangeM: 12,
      burst: { count: 4, gapS: 0.3 },
    },
    vfx: 'bat-tempest',
    sfx: { cast: 'requiem-rise', release: 'requiem-burst', impact: 'requiem-hit' },
    look: {
      palette: BAT,
      flight: { trailPerS: 140, sparksPerS: 0, shimmer: false, bat: true },
      impact: { ...bite(1.8, 0.4), smoke: 3 },
      hitFlash: 0xffffff,
    },
  },
  batKit: { a1: ECHOLOCATION, a2: BLOOD_SUCKER },
  charge: chargeFor('batTempest'),
};
