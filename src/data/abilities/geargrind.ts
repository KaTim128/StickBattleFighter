import type { AbilityKit } from '../../abilities/ability-def';
import { chargeFor } from '../../abilities/ultimate-charge';

/**
 * Geargrind's kit (master plan section 4, fighter 5): a combat engineer who fights with gadgets from a backpack. Every
 * ability is a `gadget`, so Mechanical Efficiency can sharpen the next one. Values are PROVISIONAL (OQ-05).
 */
const GEAR = { deep: 0x3a3f48, hot: 0xff7a1a, bright: 0xffb455, core: 0xfff1d6 } as const;

/** The Repulsion Blaster's cooler, blue-white energy. */
const REPULSE = { deep: 0x143a5c, hot: 0x3aa0ff, bright: 0x9fd8ff, core: 0xeaf8ff } as const;

export const GEARGRIND_KIT: AbilityKit = {
  comboIcon: 'mech-combo',
  heavyIcon: 'hydraulic-smash',
  passive: {
    id: 'efficiency',
    name: 'Mechanical Efficiency',
    description:
      'Every attack and gadget that lands builds mechanical charge. At 4, his next gadget is 40% stronger, and the charge is spent.',
    maxStacks: 4,
    durationS: 0,
    speedPerStack: 0,
    mastery: { threshold: 4, damageFactor: 1.4, windowS: 3 },
  },
  // A1 (Q): Rocket Fist. The mechanical fist fires out on its arm, hits what it meets, hangs a beat, and winds back.
  a1: {
    id: 'rocketFist',
    name: 'Rocket Fist',
    label: 'FIST',
    description:
      'Fires his mechanical fist straight ahead on an extending arm. It hits the first opponents in its path, pauses at full reach, then retracts.',
    icon: 'rocket-fist',
    slot: 'a1',
    staminaCost: 24,
    cooldownS: 7,
    castS: 0.3,
    recoveryS: 0.35,
    aimRangeM: 5,
    moveFactor: 0.2,
    interruptible: true,
    payload: { damage: 60, knockbackMps: 9, heavy: true, strength: 560, impact: 'knuckle-heavy', gadget: true },
    delivery: { type: 'fist', reachM: 4.6, outS: 0.22, backS: 0.45, radiusM: 0.45 },
    vfx: 'rocket-fist',
    sfx: { cast: 'gear-spool', release: 'fist-launch', impact: 'fist-slam' },
    look: {
      palette: GEAR,
      impact: { flashM: 0.9, sparks: 20, motes: 8, ringM: 1.4, smoke: 4, groundFire: false, smokeColour: 0x55555c },
      hitFlash: 0xffd9a0,
    },
  },
  // A2 (E): Siege Protocol (owner, 13/12/2026, replacing Combat Drone). He drops to one knee, unfolds the laser weapon and charges for a long time with
  // his line already fixed; then one concentrated beam pours across the arena through everything on it. Nothing can be steered once it fires.
  a2: {
    id: 'siegeProtocol',
    name: 'Siege Protocol',
    label: 'SIEGE',
    description:
      'Drops onto one knee and turns both forearms into laser cannons, charging for {castS|secs} with his line fixed from the first moment. Then one concentrated beam pours {delivery.rangeM|metres} across the arena through everything on its line, hurting for {payload.damage} and throwing opponents down hard. He cannot move, turn or redirect it, and a blow that lands during the charge breaks it.',
    icon: 'siege-protocol',
    slot: 'a2',
    staminaCost: 34,
    cooldownS: 26,
    castS: 2.4,
    recoveryS: 0.9,
    aimRangeM: 40,
    moveFactor: 0,
    interruptible: true,
    castItem: 'siegeCannon',
    payload: { damage: 130, knockbackMps: 16, heavy: true, strength: 900, impact: 'knuckle-heavy', gadget: true },
    delivery: { type: 'beam', rangeM: 40, widthM: 1.0, durationS: 0.55, tickS: 0.55, locked: true },
    vfx: 'siege-protocol',
    sfx: { cast: 'siege-charge', release: 'siege-fire', impact: 'siege-hit' },
    look: {
      palette: GEAR,
      impact: {
        flashM: 1.6,
        sparks: 34,
        motes: 8,
        ringM: 2.4,
        smoke: 6,
        groundFire: false,
        smokeColour: 0x55555c,
        shake: 0.5,
      },
      hitFlash: 0xfff1d6,
    },
  },
  // A3 (F): Overdrive Protocol (owner, 08/12/2026: it left the ultimate slot and became an ordinary ability at about 80% of its old power).
  // He rushes the nearest enemy, hammers four times with the reinforced arm, and finishes with a hydraulic blast that hurls them.
  a3: {
    id: 'overdrive',
    name: 'Overdrive Protocol',
    label: 'OVERDRIVE',
    description:
      'Runs every system at once. Extra machinery unfolds from his body, and he rushes the nearest opponent and hits them with {delivery.stabs} powerful mechanical blows, ending in a hydraulic explosion {delivery.finalFactor}× as strong.',
    icon: 'overdrive',
    slot: 'a3',
    staminaCost: 34,
    cooldownS: 32,
    castS: 0.7,
    recoveryS: 0.9,
    aimRangeM: 7,
    moveFactor: 0,
    breaksOnHit: true, // a staggering hit stops it (spec 5.4)
    interruptible: false,
    // 80% of the ultimate it was (24 damage, 4 blows, 3× finale).
    payload: { damage: 19, knockbackMps: 2.5, heavy: true, strength: 600, impact: 'knuckle-heavy', gadget: true },
    delivery: {
      type: 'assault',
      approachSpeedMps: 9,
      maxApproachS: 1.1,
      reachM: 1.7,
      radiusM: 0.8,
      stabs: 4,
      stabIntervalS: 0.38,
      finalFactor: 3,
      stabSfx: ['overdrive-hit-1', 'overdrive-hit-2', 'overdrive-hit-3', 'overdrive-blast'],
    },
    vfx: 'overdrive',
    sfx: { cast: 'overdrive-start', release: 'overdrive-rush', impact: 'overdrive-hit-1' },
    look: {
      palette: GEAR,
      impact: {
        flashM: 2.0,
        sparks: 40,
        motes: 10,
        ringM: 3.6,
        smoke: 14,
        groundFire: false,
        smokeColour: 0x55555c,
        shake: 0.55,
      },
      hitFlash: 0xfff1d6,
    },
  },
  // A4 (R): Reinforced Plating. The backpack unfolds armour across shoulders, chest and arms for 7 seconds.
  a4: {
    id: 'reinforcedPlating',
    name: 'Reinforced Plating',
    label: 'PLATING',
    description:
      'Opens his backpack and locks armour plates across his shoulders, chest and arms. For {delivery.durationS|secs} he takes {delivery.damageTakenFactor|down}% less damage but moves a little slower.',
    icon: 'reinforced-plating',
    slot: 'a4',
    staminaCost: 22,
    cooldownS: 20,
    castS: 0.6,
    recoveryS: 0.3,
    aimRangeM: 0,
    moveFactor: 0.3,
    interruptible: true,
    payload: { damage: 0, knockbackMps: 0, heavy: false, strength: 0 },
    delivery: { type: 'buff', durationS: 7, speedFactor: 0.92, damageTakenFactor: 0.6, plating: true },
    vfx: 'reinforced-plating',
    sfx: { cast: 'gear-spool', release: 'plating-lock', impact: 'plating-lock' },
    look: {
      palette: GEAR,
      aura: 'quiet',
      impact: { flashM: 0.8, sparks: 22, motes: 4, ringM: 1.6, smoke: 3, groundFire: false, smokeColour: 0x55555c },
    },
  },
  // A5 (slot F): Repulsion Blaster (owner, 13/12/2026, replacing Auto Repair). Three blasts straight out of his palms, left, right, left: the first two hurt and
  // shove, the third hits much harder and knocks the target down. Every blast kicks him back a little.
  a5: {
    id: 'repulseBlaster',
    name: 'Repulsion Blaster',
    label: 'BLASTER',
    description:
      'Turns his forearms into repulsor cannons and fires {delivery.burst.count} energy blasts through his palms, one every {delivery.burst.gapS|secs}, and each kicks him back. The first two hurt for {payload.damage} and push the opponent away; the third hits {delivery.burst.finalFactor}× as hard and knocks them down. Each blast can be dodged.',
    icon: 'repulse-blaster',
    slot: 'a3',
    staminaCost: 26,
    cooldownS: 16,
    castS: 0.15,
    recoveryS: 0.9,
    aimRangeM: 10,
    moveFactor: 0,
    interruptible: true,
    castItem: 'repulsors',
    payload: { damage: 22, knockbackMps: 6, heavy: false, strength: 300, impact: 'knuckle-heavy', gadget: true },
    delivery: {
      type: 'projectile',
      speedMps: 22,
      radiusM: 0.45,
      maxRangeM: 10,
      muzzle: { heightM: 1.05, reachM: 0.7 },
      burst: {
        count: 3,
        gapS: 0.3,
        palmSpreadM: 0.28,
        finalFactor: 1.8,
        finalHeavy: true,
        recoilMps: 1.8,
        shotSfx: ['blaster-1', 'blaster-2', 'blaster-3'],
      },
    },
    vfx: 'repulse-blaster',
    sfx: { cast: 'blaster-charge', release: 'blaster-1', impact: 'blaster-hit' },
    look: {
      palette: REPULSE,
      impact: {
        flashM: 1.0,
        sparks: 16,
        motes: 6,
        ringM: 1.8,
        smoke: 3,
        groundFire: false,
        smokeColour: 0x55555c,
        shake: 0.25,
      },
      hitFlash: 0xdff4ff,
    },
  },
  // Ultimate: Drone Squadron (owner, 13/12/2026, replacing Mechanical Upgrade). Four different drones drop in and fly on their own for 16 s: Voltwing stuns
  // with electric bolts, Strikewing keeps firing, Razorwing hunts in close, Aegiswing screens him from shots with a shield that can be broken.
  ult: {
    id: 'droneSquadron',
    name: 'Drone Squadron',
    label: 'SQUADRON',
    description:
      'Calls down four combat drones that fly on their own for {delivery.durationS|secs}. Voltwing circles close to the opponent firing electric bolts that stun for {delivery.voltwing.payload.stunS|secs}; whoever it stuns cannot be stunned again for {delivery.voltwing.payload.stunImmuneS|secs} after. Strikewing circles at a distance with steady fire. Razorwing circles in close and slashes. Aegiswing stays directly in front of him, turning as he turns, and shields him from up to {delivery.aegiswing.shieldHp} damage before the shield breaks. Enemy shots can bring a drone down, and they all leave when he falls.',
    icon: 'drone-squadron',
    slot: 'ult',
    staminaCost: 0,
    cooldownS: 0,
    castS: 1.2,
    recoveryS: 0.6,
    aimRangeM: 0,
    moveFactor: 0,
    interruptible: false,
    payload: { damage: 0, knockbackMps: 0, heavy: false, strength: 0 },
    delivery: {
      type: 'squadron',
      durationS: 12,
      descendS: 1,
      leaveS: 1,
      spacingM: 2,
      voltwing: {
        hp: 30,
        rangeM: 11,
        intervalS: 2.6,
        speedMps: 15,
        radiusM: 0.3,
        flyMps: 6,
        orbitM: 3.6,
        payload: { damage: 14, knockbackMps: 1, heavy: false, strength: 100, stunS: 0.9, stunImmuneS: 3, gadget: true },
      },
      strikewing: {
        hp: 45,
        rangeM: 12,
        intervalS: 0.45,
        speedMps: 18,
        radiusM: 0.18,
        flyMps: 7,
        orbitM: 8.5,
        payload: { damage: 8, knockbackMps: 1, heavy: false, strength: 100, noFlinch: true, gadget: true },
      },
      razorwing: {
        hp: 60,
        speedMps: 9.5,
        reachM: 1.4,
        intervalS: 0.9,
        backoffS: 0.45,
        payload: { damage: 18, knockbackMps: 3, heavy: false, strength: 200, impact: 'knuckle-light', gadget: true },
      },
      aegiswing: {
        hp: 120,
        speedMps: 12,
        guardM: 1.6,
        shieldHp: 90,
        shieldHalfM: 1.3,
        brokenS: 6,
        restoreShare: 0.5,
      },
    },
    vfx: 'drone-squadron',
    sfx: { cast: 'squad-call', release: 'squad-deploy', impact: 'drone-hit' },
    look: {
      palette: GEAR,
      impact: { flashM: 0.6, sparks: 12, motes: 3, ringM: 1.0, smoke: 3, groundFire: false, smokeColour: 0x55555c },
      hitFlash: 0xffd9a0,
    },
  },
  // B10: a stronger ultimate charges slower (src/abilities/ultimate-charge.ts).
  charge: chargeFor('droneSquadron'),
};
