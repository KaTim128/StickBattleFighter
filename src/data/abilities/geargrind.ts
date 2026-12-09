import type { AbilityKit } from '../../abilities/ability-def';
import { chargeFor } from '../../abilities/ultimate-charge';

/**
 * Geargrind's kit (master plan section 4, fighter 5): a combat engineer who fights with gadgets from a backpack. Every
 * ability is a `gadget`, so Mechanical Efficiency can sharpen the next one. Values are PROVISIONAL (OQ-05).
 */
const GEAR = { deep: 0x3a3f48, hot: 0xff7a1a, bright: 0xffb455, core: 0xfff1d6 } as const;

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
  // A2 (E): Combat Drone. A small drone hovers by his shoulder for 10 seconds and shoots the nearest enemy; enemy shots can down it.
  a2: {
    id: 'combatDrone',
    name: 'Combat Drone',
    label: 'DRONE',
    description:
      'Deploys a small drone that hovers beside him for {delivery.durationS|secs} and fires at the nearest opponent in range. It has limited durability: enemy shots that hit it wear it down. Up to two drones at once, so a second cast adds another gun.',
    icon: 'combat-drone',
    slot: 'a2',
    staminaCost: 26,
    cooldownS: 14,
    castS: 0.5,
    recoveryS: 0.3,
    aimRangeM: 0,
    moveFactor: 0.4,
    interruptible: true,
    payload: { damage: 0, knockbackMps: 0, heavy: false, strength: 0, gadget: true },
    delivery: {
      type: 'drone',
      durationS: 10,
      hp: 60,
      rangeM: 7,
      intervalS: 0.9,
      maxAlive: 2,
      shot: {
        payload: {
          damage: 11,
          knockbackMps: 1.5,
          heavy: false,
          strength: 120,
          noFlinch: true,
          impact: 'knuckle-light',
          gadget: true,
        },
        speedMps: 15,
        radiusM: 0.18,
      },
    },
    vfx: 'combat-drone',
    sfx: { cast: 'gear-spool', release: 'drone-deploy', impact: 'drone-hit' },
    look: {
      palette: GEAR,
      flight: { trailPerS: 10, sparksPerS: 3, shimmer: false },
      impact: { flashM: 0.4, sparks: 8, motes: 2, ringM: 0.6, smoke: 2, groundFire: false, smokeColour: 0x55555c },
      hitFlash: 0xffd9a0,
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
  // A5 (slot F): Auto Repair (owner, 08/12/2026, replacing Arc Coil). An engine box thumps down behind him and a wire runs from his neck to it:
  // while both stand it mends him. Shoot the engine or cut the wire and the repair stops.
  a5: {
    id: 'autoRepair',
    name: 'Auto Repair',
    label: 'REPAIR',
    description:
      'Sets an engine box down behind him and runs a wire from his neck to it. It repairs {delivery.hpPerS} health every second for up to {delivery.durationS|secs}. The engine has {delivery.engineHp} health, and the wire snaps if it is shot or if he strays more than {delivery.wireMaxM|metres} from the engine; either ends the repair.',
    icon: 'auto-repair',
    slot: 'a3',
    staminaCost: 26,
    cooldownS: 30,
    castS: 0.5,
    recoveryS: 0.35,
    aimRangeM: 0,
    moveFactor: 0.4,
    interruptible: true,
    payload: { damage: 0, knockbackMps: 0, heavy: false, strength: 0 },
    delivery: { type: 'repair', durationS: 20, hpPerS: 15, engineHp: 120, wireMaxM: 7 },
    vfx: 'auto-repair',
    sfx: { cast: 'gear-spool', release: 'engine-start', impact: 'engine-off' },
    look: {
      palette: GEAR,
      impact: { flashM: 0.6, sparks: 10, motes: 4, ringM: 1.2, smoke: 6, groundFire: false, smokeColour: 0x55555c },
    },
  },
  // Ultimate: Mechanical Upgrade (owner, 08/12/2026, replacing Overdrive Protocol as the ultimate). His armour is upgraded for 12 s and two rocket
  // launcher is bolted to his back. It takes part of every blow he suffers and fires a rocket at the nearest enemy every 4 s.
  ult: {
    id: 'mechanicalUpgrade',
    name: 'Mechanical Upgrade',
    label: 'UPGRADE',
    description:
      'Upgrades his armour for {delivery.durationS|secs}: he takes {delivery.damageTakenFactor|down}% less damage. A rocket launcher rises on his back with {delivery.launchers.hp} health; it soaks {delivery.launchers.share|pct}% of what he suffers and fires a rocket at the nearest opponent every {delivery.launchers.intervalS|secs}, marked on the ground first. An opponent a rocket has just hit is spared for {delivery.launchers.foeRecoveryS|secs} so they can stand and escape. He can still use his other abilities.',
    icon: 'mechanical-upgrade',
    slot: 'ult',
    staminaCost: 0,
    cooldownS: 0,
    castS: 0.8,
    recoveryS: 0.5,
    aimRangeM: 0,
    moveFactor: 0,
    interruptible: false,
    payload: { damage: 0, knockbackMps: 0, heavy: false, strength: 0 },
    delivery: {
      type: 'buff',
      durationS: 12,
      speedFactor: 0.95,
      damageTakenFactor: 0.85,
      plating: true,
      launchers: {
        count: 1,
        foeRecoveryS: 3,
        hp: 80,
        share: 0.2,
        intervalS: 4,
        rangeM: 12,
        rocket: {
          payload: { damage: 30, knockbackMps: 5, heavy: true, strength: 500, impact: 'knuckle-heavy', gadget: true },
          radiusM: 1.8,
          telegraphS: 0.9,
        },
      },
    },
    vfx: 'mechanical-upgrade',
    sfx: { cast: 'upgrade-unfold', release: 'upgrade-lock', impact: 'rocket-blast' },
    look: {
      palette: GEAR,
      aura: 'quiet',
      impact: {
        flashM: 1.4,
        sparks: 30,
        motes: 6,
        ringM: 2.6,
        smoke: 8,
        groundFire: false,
        smokeColour: 0x55555c,
        shake: 0.3,
      },
      hitFlash: 0xfff1d6,
    },
  },
  // B10: a stronger ultimate charges slower (src/abilities/ultimate-charge.ts).
  charge: chargeFor('mechanicalUpgrade'),
};
