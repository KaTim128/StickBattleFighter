import type { AbilityKit } from '../../abilities/ability-def';
import { chargeFor } from '../../abilities/ultimate-charge';

/**
 * Vesper's kit (owner plan 02/12/2026; ability names from the earlier draft, mechanics from the later one; Umbral Flight rules in TD-184): a
 * vampire stickman of bats and speed. Nightwing Volley sends a fan of bats along the aim; Sanguine Grasp is a close bite that heals him for part
 * of the damage actually dealt; Umbral Flight turns him into a very fast bat for up to 5 seconds in which he can only bite, every point he really
 * deals comes back to him (capped at 20 % of his health per flight) and one blow that gets through ends it; Nocturne Cage is a bat vortex that
 * drags and hurts anyone in it and collapses in a burst; Bloodfang Rend is a dash into rapid claws (the fifth ability); the ultimate, Blood
 * Moon Requiem, is a wide, telegraphed swarm over a large area that converges on everyone in range. Values are PROVISIONAL (OQ-05): they must pass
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
    cooldownS: 9,
    castS: 0.3,
    recoveryS: 0.35,
    aimRangeM: 11,
    moveFactor: 0.25,
    interruptible: true,
    payload: { damage: 13, knockbackMps: 1.2, heavy: false, strength: 220, impact: 'knuckle-light', noFlinch: true },
    delivery: { type: 'projectile', speedMps: 15, radiusM: 0.3, maxRangeM: 11, fan: { count: 5, spreadRad: 0.34 } },
    vfx: 'nightwing-volley',
    sfx: { cast: 'bat-flutter', release: 'bat-swarm', impact: 'bat-hit' },
    look: { palette: BAT, flight: { trailPerS: 90, sparksPerS: 0, shimmer: false, bat: true }, impact: bite(0.8, 0.15), hitFlash: 0xff8a9a },
  },
  // A2 (E): Sanguine Grasp. A close bite that heals him for part of what it really takes.
  a2: {
    id: 'sanguineGrasp',
    name: 'Sanguine Grasp',
    label: 'GRASP',
    description:
      'Seizes the opponent in front of him and bites. It deals 48 damage, and he recovers a third of the damage it actually does (never above his maximum health). A blocked or dodged bite heals nothing.',
    icon: 'sanguine-grasp',
    slot: 'a2',
    staminaCost: 30,
    cooldownS: 11,
    castS: 0.22,
    recoveryS: 0.5,
    aimRangeM: 1.6,
    moveFactor: 0.15,
    interruptible: true,
    payload: { damage: 48, knockbackMps: 1.5, heavy: false, strength: 420, impact: 'knuckle-heavy', lifesteal: 0.33 },
    delivery: { type: 'strike', reachM: 1.2, radiusM: 0.6 },
    vfx: 'sanguine-grasp',
    sfx: { cast: 'fang-draw', release: 'fang-bite', impact: 'fang-sip' },
    look: { palette: BAT, impact: bite(1.0, 0.25), hitFlash: 0xff6a7a },
  },
  // A3 (R): Umbral Flight. A very fast bat for up to 5 s (TD-184).
  a3: {
    id: 'umbralFlight',
    name: 'Umbral Flight',
    label: 'FLIGHT',
    description:
      'Turns into a bat for up to 5 seconds and flies at about 1.6 times his sprint speed (around 13 metres per second). In bat form he can only bite (light blows) and cannot use abilities; every point of damage he really deals is absorbed as healing, up to a fifth of his health per flight. One blow that gets through turns him back at once, and pressing it again lands him early.',
    icon: 'umbral-flight',
    slot: 'a3',
    staminaCost: 20,
    cooldownS: 14,
    castS: 0.2,
    recoveryS: 0.2,
    aimRangeM: 0,
    moveFactor: 0,
    interruptible: false,
    payload: { damage: 0, knockbackMps: 0, heavy: false, strength: 0, impact: 'knuckle-light', noFlinch: true },
    delivery: {
      type: 'buff',
      durationS: 5,
      speedFactor: 1.6,
      damageTakenFactor: 1,
      meleeDamageFactor: 0.55,
      attackSpeedFactor: 1.2,
      batForm: { absorbCapFrac: 0.2 },
    },
    vfx: 'umbral-flight',
    sfx: { cast: 'wing-beat', release: 'wing-glide', impact: 'flight-bite' },
    look: { palette: BAT, impact: bite(1.6, 0.1), hitFlash: 0xff8a9a },
  },
  // A4 (F): Nocturne Cage. A vortex of bats that drags and hurts, then collapses.
  a4: {
    id: 'nocturneCage',
    name: 'Nocturne Cage',
    label: 'CAGE',
    description:
      'Calls a vortex of bats a few metres ahead. For 3.2 seconds it hurts everyone inside and pulls them gently toward its centre, then it collapses in a burst that throws them back. Walking or dodging out frees them, and it can only hold one opponent for a single cast.',
    icon: 'nocturne-cage',
    slot: 'a4',
    staminaCost: 34,
    cooldownS: 15,
    castS: 0.45,
    recoveryS: 0.45,
    aimRangeM: 6,
    moveFactor: 0.2,
    interruptible: true,
    payload: { damage: 9, knockbackMps: 0, heavy: false, strength: 150, impact: 'knuckle-light', noFlinch: true },
    delivery: {
      type: 'vortex',
      radiusM: 2.3,
      durationS: 3.2,
      tickS: 0.5,
      pullMps: 2.6,
      collapseDamage: 48,
      collapseRadiusM: 2.9,
      collapseKnockbackMps: 9,
      placeM: 5,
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
      'Dashes at the nearest opponent within 5 metres and rakes them with four rapid claw strikes, the last one stronger. Every strike has to connect: if no one is reached the claws only cut the air.',
    icon: 'bloodfang-rend',
    slot: 'a4',
    staminaCost: 32,
    cooldownS: 12,
    castS: 0.15,
    recoveryS: 0.55,
    aimRangeM: 5,
    moveFactor: 0,
    interruptible: true,
    payload: { damage: 14, knockbackMps: 1.2, heavy: false, strength: 380, impact: 'knuckle-light', noFlinch: false },
    delivery: { type: 'assault', approachSpeedMps: 14, maxApproachS: 0.4, reachM: 1.1, radiusM: 0.6, stabs: 4, stabIntervalS: 0.12, finalFactor: 1.8 },
    vfx: 'bloodfang-rend',
    sfx: { cast: 'fang-draw', release: 'claw-rush', impact: 'claw-rake' },
    look: { palette: BAT, flight: { trailPerS: 100, sparksPerS: 0, shimmer: false }, impact: bite(0.7, 0.2), hitFlash: 0xff6a7a },
  },
  // Ultimate: Blood Moon Requiem. A wide telegraphed swarm that converges on everyone in range.
  ult: {
    id: 'bloodMoonRequiem',
    name: 'Blood Moon Requiem',
    label: 'REQUIEM',
    description:
      'A red moon rises and a huge swarm gathers over a wide area round him, shown as a ring on the ground for a second. Then it closes in on everyone inside the ring for 64 damage. Stepping out of the ring in time, or dodging as it converges, avoids it.',
    icon: 'blood-moon-requiem',
    slot: 'ult',
    staminaCost: 0,
    cooldownS: 0,
    castS: 0.7,
    recoveryS: 0.6,
    aimRangeM: 0,
    moveFactor: 0,
    interruptible: false,
    payload: { damage: 64, knockbackMps: 7, heavy: true, strength: 800, impact: 'knuckle-heavy', noFlinch: false },
    delivery: { type: 'nova', radiusM: 6.5, telegraphS: 1.0 },
    vfx: 'blood-moon-requiem',
    sfx: { cast: 'requiem-rise', release: 'requiem-burst', impact: 'requiem-hit' },
    look: { palette: BAT, impact: { ...bite(6.5, 0.7), smoke: 6 }, hitFlash: 0xffffff },
  },
  charge: chargeFor('bloodMoonRequiem'),
};
