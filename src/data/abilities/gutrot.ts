import type { AbilityDef, AbilityKit, MagicLook } from '../../abilities/ability-def';
import { chargeFor } from '../../abilities/ultimate-charge';

/**
 * Gutrot's kit (owner, 10/12/2026): a bloated, rotting giant, the slowest fighter in the roster, who lets the dead do his fighting. Ripper Pouncer
 * sends a fast zombie that runs on all fours and pounces again and again; Vomit Spill makes him spit acid back at whoever hits him for a few seconds; Zombie Maul
 * mauls anyone lying on the floor; Vigorous Infection grabs and bites; the ultimate, Zombie Swarm, screams four zombies out of the ground at separate spots. Every number
 * is data (the admin panel edits any of them and the descriptions follow). Minions live their own 20 s from the moment they rise (nothing resets it). All
 * numbers PROVISIONAL (OQ-05).
 */
/** The rot green of acid and the grey-green of dead skin, all in one family (never Rawa's swamp). */
const ROT = { deep: 0x1a2113, hot: 0x5f7a2c, bright: 0xa9cf4a, core: 0xeeffb0 } as const;
const GREY_GREEN = { deep: 0x161a14, hot: 0x59634f, bright: 0x9eab92, core: 0xe2eadb } as const;

/** What Vomit Spill's acid and the pounce's bites look like when they land. */
export const ACID_LOOK: MagicLook = {
  palette: ROT,
  impact: { flashM: 0.7, sparks: 14, motes: 22, ringM: 1.4, smoke: 6, groundFire: false, smokeColour: 0x4d5f22 },
  hitFlash: 0xb9d86a,
};

/** The minions' time: each lives its own 20 s from the moment it rises, never reset or extended (owner, 10/12/2026). */
export const MINION_LIFE_S = 20;

/** Infection from Gutrot's own bites (owner, 11/12/2026): each bite adds a stack lasting this long, each stack leaving the victim this share of its damage. */
const BITE_INFECTION = { durationS: 8, attackFactor: 0.9, defenceFactor: 0.96 } as const;
/** Infection from the pouncer's tackle: a little weaker per stack and shorter than Gutrot's own. */
const MINION_INFECTION = { durationS: 6, attackFactor: 0.94 } as const;
/** The pouncer's bites also wear the victim's defence down, more gently than Gutrot's. */
const MINION_BITE_INFECTION = { durationS: 6, attackFactor: 0.94, defenceFactor: 0.97 } as const;

const ripperPouncer: AbilityDef = {
  id: 'ripperPouncer',
  name: 'Ripper Pouncer',
  label: 'RIPPER',
  description:
    'Summons a fast zombie with low health that runs on all fours, crouches, pounces on the enemy and tackles it, then bites, up to {delivery.pounce.maxPounces} times, and fights on after. It lasts {delivery.lifeS|secs} however it is hit or moved, and no more than {delivery.maxAlive} stand at once.',
  icon: 'ripper-pouncer',
  slot: 'a1',
  staminaCost: 20,
  cooldownS: 14,
  castS: 0.6,
  recoveryS: 0.5,
  aimRangeM: 0,
  moveFactor: 0.2,
  interruptible: true,
  payload: { damage: 0, knockbackMps: 0, heavy: false, strength: 0 },
  delivery: {
    type: 'summon',
    character: 'gutrot-pouncer',
    count: 1,
    lifeS: MINION_LIFE_S,
    maxAlive: 2,
    near: 'caster',
    tag: 'ripper',
    pounce: {
      crouchS: 0.45,
      leapRangeM: 5.5,
      leapS: 0.4,
      biteS: 0.9,
      restS: 0.9,
      maxPounces: 3,
      tackle: {
        damage: 26,
        knockbackMps: 3,
        heavy: false,
        strength: 300,
        stunS: 0.35,
        impact: 'knuckle-heavy',
        infection: MINION_INFECTION,
      },
      bite: {
        damage: 20,
        knockbackMps: 0,
        heavy: false,
        strength: 100,
        noFlinch: true,
        bleed: true,
        bleedDps: 3,
        bleedS: 3,
        infection: MINION_BITE_INFECTION,
      },
    },
  },
  vfx: 'gutrot-summon',
  sfx: { cast: 'gutrot-groan', release: 'gutrot-pounce', impact: 'gutrot-bite' },
  look: ACID_LOOK,
};

const vomitSpill: AbilityDef = {
  id: 'vomitSpill',
  name: 'Vomit Spill',
  label: 'VOMIT',
  description:
    'Gutrot swells with acid for {delivery.durationS|secs}. Every time an enemy hits him, he spits green acid back at it {delivery.spitBack.rangeM|metres} ahead: {delivery.spitBack.payload.damage} damage, weakness for {delivery.spitBack.payload.decay.durationS|secs} and acid that eats {delivery.spitBack.payload.bleedDps} health a second for {delivery.spitBack.payload.bleedS|secs}. He spits at most once every {delivery.spitBack.gapS|secs}.',
  icon: 'vomit-spill',
  slot: 'a2',
  staminaCost: 24,
  cooldownS: 16,
  castS: 0.6,
  recoveryS: 0.5,
  aimRangeM: 0,
  moveFactor: 0.2,
  interruptible: true,
  payload: { damage: 0, knockbackMps: 0, heavy: false, strength: 0 },
  delivery: {
    type: 'buff',
    durationS: 8,
    speedFactor: 1,
    damageTakenFactor: 1,
    spitBack: {
      rangeM: 4.2,
      coneRad: 1.05,
      spitS: 0.7,
      gapS: 1,
      look: ACID_LOOK,
      payload: {
        damage: 45,
        knockbackMps: 2,
        heavy: false,
        strength: 200,
        noFlinch: true,
        decay: { durationS: 6, attackFactor: 0.75, defenceFactor: 0.8 },
        bleed: true,
        bleedDps: 6,
        bleedS: 5,
      },
    },
  },
  vfx: 'gutrot-summon',
  sfx: { cast: 'gutrot-gurgle', release: 'gutrot-vomit-start', impact: 'gutrot-vomit' },
  look: ACID_LOOK,
};

const zombieMaul: AbilityDef = {
  id: 'zombieMaul',
  name: 'Zombie Maul',
  label: 'MAUL',
  description:
    'Only when an enemy within {condition.enemyDownedWithinM|metres} is lying knocked down. He charges and tackles it ({payload.damage} damage), pins it to the floor, then punches and bites it {delivery.maul.hits} times, {delivery.maul.punch.damage} damage a punch and {delivery.maul.bite.damage} a bite, and finally heaves it aside for {delivery.maul.throw.damage} damage. Every bite infects the victim and wears its defence down.',
  icon: 'zombie-maul',
  slot: 'a3',
  staminaCost: 34,
  cooldownS: 22,
  castS: 0.3,
  recoveryS: 0.5,
  aimRangeM: 0,
  moveFactor: 0,
  interruptible: true,
  condition: { enemyDownedWithinM: 6 },
  payload: { damage: 30, knockbackMps: 0, heavy: true, strength: 400, impact: 'knuckle-heavy' },
  delivery: {
    type: 'grab',
    reachM: 0,
    radiusM: 0,
    liftS: 0.01,
    liftM: 0,
    slamRadiusM: 0,
    maul: {
      rangeM: 6,
      rushMps: 14,
      rushMaxS: 0.8,
      hits: 6,
      hitEveryS: 0.4,
      throwS: 0.5,
      punch: { damage: 24, knockbackMps: 0, heavy: false, strength: 200, noFlinch: true, impact: 'knuckle-heavy' },
      bite: {
        damage: 28,
        knockbackMps: 0,
        heavy: false,
        strength: 100,
        noFlinch: true,
        impact: 'knuckle-heavy',
        infection: BITE_INFECTION,
      },
      throw: { damage: 40, knockbackMps: 11, heavy: true, strength: 500, impact: 'knuckle-heavy' },
    },
  },
  vfx: 'gutrot-maul',
  sfx: { cast: 'gutrot-groan', release: 'gutrot-maul-tackle', impact: 'gutrot-maul-pound' },
  look: {
    palette: GREY_GREEN,
    impact: { flashM: 1, sparks: 8, motes: 14, ringM: 1.8, smoke: 5, groundFire: false, smokeColour: 0x3f4838 },
    hitFlash: 0xd8e4cc,
  },
};

const vigorousInfection: AbilityDef = {
  id: 'vigorousInfection',
  name: 'Vigorous Infection',
  label: 'INFECT',
  description:
    'Grabs an enemy within {delivery.reachM|metres} and bites it every {delivery.infection.biteEveryS|secs} for up to {delivery.infection.durationS|secs}. Each bite deals {payload.damage} damage at once, infects the victim (every infection stack for {payload.infection.durationS|secs} leaves them {payload.infection.attackFactor|down}% less damage and {payload.infection.defenceFactor|down}% less defence, up to six stacks) wears its defence down and makes the acid chip damage worse, starting at {delivery.infection.chipDps} health a second and growing by {delivery.infection.chipStepDps} per bite up to {delivery.infection.chipMaxDps}. The grip breaks if the victim deals {delivery.infection.breakDamage} damage to him, and the enemy can fight back while held.',
  icon: 'vigorous-infection',
  slot: 'a4',
  staminaCost: 32,
  cooldownS: 20,
  castS: 0.5,
  recoveryS: 0.6,
  aimRangeM: 2,
  moveFactor: 0,
  interruptible: true,
  payload: {
    damage: 14,
    knockbackMps: 0,
    heavy: false,
    strength: 100,
    noFlinch: true,
    impact: 'knuckle-heavy',
    infection: BITE_INFECTION,
  },
  delivery: {
    type: 'grab',
    reachM: 2,
    radiusM: 0.9,
    liftS: 0.01,
    liftM: 0,
    slamRadiusM: 0,
    infection: { durationS: 6, biteEveryS: 0.8, chipDps: 4, chipStepDps: 3, chipMaxDps: 16, breakDamage: 150 },
  },
  vfx: 'gutrot-bite',
  sfx: { cast: 'gutrot-grab', release: 'gutrot-chomp', impact: 'gutrot-chew' },
  look: ACID_LOOK,
};

const zombieSwarm: AbilityDef = {
  id: 'zombieSwarm',
  name: 'Zombie Swarm',
  label: 'SWARM',
  description:
    'A loud screech that tears {delivery.count} zombies out of the ground at separate spots round the arena. They shamble at the enemy from different directions, each attacking on its own, and each crumbles {delivery.lifeS|secs} after it rises.',
  icon: 'zombie-swarm',
  slot: 'ult',
  staminaCost: 0,
  cooldownS: 1,
  castS: 0.9,
  recoveryS: 0.5,
  aimRangeM: 0,
  moveFactor: 0,
  interruptible: false,
  payload: { damage: 0, knockbackMps: 0, heavy: false, strength: 0 },
  delivery: {
    type: 'summon',
    character: 'gutrot-swarmer',
    count: 4,
    lifeS: MINION_LIFE_S,
    maxAlive: 8,
    near: 'random',
    tag: 'swarm',
  },
  vfx: 'gutrot-summon',
  sfx: { cast: 'gutrot-swarm-call', release: 'gutrot-rise', impact: 'gutrot-swarm-hit' },
  look: {
    palette: GREY_GREEN,
    impact: { flashM: 0.5, sparks: 6, motes: 18, ringM: 2.4, smoke: 6, groundFire: false, smokeColour: 0x3f4838 },
  },
};

/**
 * The fifth normal ability every fighter carries (the roster's balance framework counts five; it sits on the bench by default). Owner 11/12/2026: Half Dead
 * (Corpse Head) replaces Putrid Hide. He throws a zombie's upper body; one that misses crawls after the nearest enemy for a few seconds and dies if it never
 * catches anyone; one that catches clings on, roots its victim and bites.
 */
const halfDead: AbilityDef = {
  id: 'halfDead',
  name: 'Half Dead',
  label: 'HALF',
  description:
    'Throws the upper half of a zombie up to {delivery.crawl.flightRangeM|metres}. If it touches an enemy it clings on at once. If it misses, it crawls after the nearest enemy for {delivery.crawl.crawlS|secs} and dies and fades if it never catches one. Once on an enemy it stays for {delivery.crawl.attachS|secs}: the enemy cannot walk, jump or dodge, and the zombie bites every {delivery.crawl.biteEveryS|secs} for {delivery.crawl.bite.damage} damage, which infects it and wears its defence down.',
  icon: 'half-dead',
  slot: 'a4',
  staminaCost: 30,
  cooldownS: 20,
  castS: 0.45,
  recoveryS: 0.4,
  aimRangeM: 7,
  moveFactor: 0.3,
  interruptible: true,
  payload: { damage: 0, knockbackMps: 0, heavy: false, strength: 0 },
  delivery: {
    type: 'summon',
    character: 'half-dead-zombie',
    count: 1,
    lifeS: 14,
    maxAlive: 2,
    near: 'caster',
    tag: 'half-dead',
    crawl: {
      flightRangeM: 7,
      flightS: 0.55,
      crawlS: 3,
      attachS: 5,
      biteEveryS: 0.5,
      reachM: 0.3,
      hit: { damage: 14, knockbackMps: 0, heavy: false, strength: 100, noFlinch: true, impact: 'knuckle-heavy' },
      bite: {
        damage: 7,
        knockbackMps: 0,
        heavy: false,
        strength: 100,
        noFlinch: true,
        impact: 'knuckle-light',
        infection: MINION_BITE_INFECTION,
      },
    },
  },
  vfx: 'gutrot-bite',
  sfx: { cast: 'gutrot-groan', release: 'gutrot-corpse-throw', impact: 'gutrot-corpse-gnaw' },
  look: {
    palette: GREY_GREEN,
    impact: { flashM: 0.7, sparks: 5, motes: 12, ringM: 1.2, smoke: 5, groundFire: false, smokeColour: 0x3f4838 },
  },
};

export const GUTROT_KIT: AbilityKit = {
  comboIcon: 'gutrot-fists',
  heavyIcon: 'gutrot-maul',
  a1: ripperPouncer,
  a2: vomitSpill,
  a3: zombieMaul,
  a4: vigorousInfection,
  a5: halfDead,
  ult: zombieSwarm,
  charge: chargeFor('zombieSwarm'),
};
