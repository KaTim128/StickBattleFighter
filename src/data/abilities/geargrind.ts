import type { AbilityKit } from '../../abilities/ability-def';
import { chargeFor } from '../../abilities/ultimate-charge';

/**
 * Geargrind's kit (master plan section 4, fighter 5): a combat engineer who fights with gadgets from a backpack. Every
 * ability is a `gadget`, so Mechanical Efficiency can sharpen the next one. Values are PROVISIONAL (OQ-05).
 */
const GEAR = { deep: 0x3a3f48, hot: 0xff7a1a, bright: 0xffb455, core: 0xfff1d6, matter: 'steel' } as const;

/** Burning fuel: Overdrive Protocol's last blow. */
const FUEL = { deep: 0xb8300a, hot: 0xff7a1a, bright: 0xffb455, core: 0xfff1d6, matter: 'fire' } as const;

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
  // A2 (E): Siege Protocol (owner, 13/12/2026, replacing Combat Drone; reworked 14/12/2026). He drops to one knee, unfolds the laser weapon and aims it
  // freely while it charges, with a trajectory line showing the way; then he fires one single, very fast shot across the arena. No aiming after it leaves.
  a2: {
    id: 'siegeProtocol',
    name: 'Siege Protocol',
    label: 'SIEGE',
    description:
      'Drops onto one knee and turns both forearms into a laser cannon, charging for {castS|secs}. While it charges the cannon follows the nearest opponent, he can swing his aim himself, and a line shows where the shot will go. Then he fires one single shot that flies {delivery.maxRangeM|metres} across the arena, hurting the first opponent it meets for {payload.damage} and throwing them down hard. There is no second shot, he cannot aim once it has left, and a blow that lands during the charge breaks it.',
    icon: 'siege-protocol',
    slot: 'a2',
    staminaCost: 34,
    cooldownS: 26,
    castS: 2.4,
    recoveryS: 0.9,
    aimRangeM: 90,
    moveFactor: 0,
    interruptible: true,
    castItem: 'siegeCannon',
    castItemStays: true,
    payload: { damage: 130, knockbackMps: 16, heavy: true, strength: 900, impact: 'knuckle-heavy', gadget: true },
    delivery: {
      type: 'projectile',
      speedMps: 90,
      radiusM: 0.55,
      maxRangeM: 90,
      chargeAim: { turnRadPerS: 2.2 },
    },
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
      finalLook: {
        palette: FUEL,
        impact: {
          flashM: 1.7,
          sparks: 34,
          motes: 12,
          ringM: 2.6,
          smoke: 10,
          smokeColour: 0x55555c,
          scorchM: 1.3,
          shake: 0.55,
        },
        hitFlash: 0xfff1d6,
      },
    },
    castItem: 'hydraulics',
    castItemStays: true,
    vfx: 'overdrive',
    sfx: { cast: 'overdrive-start', release: 'overdrive-rush', impact: 'overdrive-hit-1' },
    look: {
      palette: GEAR,
      impact: {
        flashM: 0.95,
        sparks: 20,
        motes: 6,
        ringM: 0.95,
        smoke: 3,
        groundFire: false,
        smokeColour: 0x55555c,
        shake: 0.3,
      },
      hitFlash: 0xfff1d6,
    },
  },
  // A4 (R): Attack Drone (owner, 13/12/2026, replacing Reinforced Plating). One small drone off his backpack pecks the nearest opponent with light chip
  // shots for 10 seconds, until it runs out of time or an opponent shoots it down.
  a4: {
    id: 'attackDrone',
    name: 'Attack Drone',
    label: 'DRONE',
    description:
      'Launches a small attack drone from his backpack. It hovers by his shoulder for {delivery.durationS|secs} and fires a light shot at the nearest opponent every {delivery.intervalS|secs}, only chipping away for {delivery.shot.payload.damage} each. It can be shot down: {delivery.hp} damage destroys it.',
    icon: 'attack-drone',
    slot: 'a4',
    staminaCost: 18,
    cooldownS: 16,
    castS: 0.5,
    recoveryS: 0.3,
    aimRangeM: 0,
    moveFactor: 0.3,
    interruptible: true,
    payload: { damage: 0, knockbackMps: 0, heavy: false, strength: 0 },
    delivery: {
      type: 'drone',
      durationS: 10,
      hp: 60,
      rangeM: 11,
      intervalS: 1,
      maxAlive: 1,
      shot: {
        payload: { damage: 7, knockbackMps: 0, heavy: false, strength: 0, noFlinch: true, gadget: true },
        speedMps: 20,
        radiusM: 0.16,
      },
    },
    vfx: 'combat-drone',
    sfx: { cast: 'gear-spool', release: 'drone-deploy', impact: 'drone-hit' },
    look: {
      palette: GEAR,
      aura: 'quiet',
      impact: { flashM: 0.5, sparks: 10, motes: 2, ringM: 0.8, smoke: 2, groundFire: false, smokeColour: 0x55555c },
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
    castItemStays: true,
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
  // Ultimate: Laser Pylons (owner, 13/12/2026, replacing Drone Squadron; reworked 14/12/2026). Two attack pylons fall from the sky near the middle of the
  // arena, a decent gap apart. Each charges for exactly 4 seconds, then fires one very powerful laser that nothing blocks. 80 durability each.
  ult: {
    id: 'laserPylons',
    name: 'Laser Pylons',
    label: 'PYLONS',
    description:
      'Calls down {delivery.count} attack pylons near the middle of the arena, a few metres apart, that stand for {delivery.durationS|secs}. Each one charges for {delivery.telegraphS|secs}, turning toward the nearest opponent, then fires one huge laser along that line with only a split second of warning. It passes through walls and furniture and hurts everyone it crosses for {payload.damage}. A pylon has {delivery.hp} durability: shots and blows destroy it, and it stops firing.',
    icon: 'laser-pylons',
    slot: 'ult',
    staminaCost: 0,
    cooldownS: 0,
    castS: 1.0,
    recoveryS: 0.5,
    aimRangeM: 0,
    moveFactor: 0,
    interruptible: false,
    payload: { damage: 110, knockbackMps: 9, heavy: true, strength: 700, impact: 'knuckle-heavy', gadget: true },
    delivery: {
      type: 'pylons',
      durationS: 16,
      count: 2,
      hp: 80,
      dropS: 0.7,
      spreadM: 6,
      clearM: 1.1,
      rangeM: 60,
      intervalS: 1.2,
      staggerS: 2,
      telegraphS: 4,
      lockS: 0.4,
      beamS: 0.22,
      widthM: 1.1,
      lineM: 80,
    },
    vfx: 'laser-pylons',
    sfx: { cast: 'pylon-laser', release: 'pylon-call', impact: 'pylon-laser-hit' },
    look: {
      palette: GEAR,
      impact: {
        flashM: 0.9,
        sparks: 18,
        motes: 4,
        ringM: 1.4,
        smoke: 4,
        groundFire: false,
        smokeColour: 0x55555c,
        shake: 0.2,
      },
      hitFlash: 0xfff1d6,
    },
  },
  // B10: a stronger ultimate charges slower (src/abilities/ultimate-charge.ts).
  charge: chargeFor('laserPylons'),
};
