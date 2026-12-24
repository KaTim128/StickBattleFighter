import type { AbilityDef } from '../abilities/ability-def';

/**
 * The settings of one ability beyond the shared ones (cost, cooldown, wind-up, damage...), found in the ability itself: every number and
 * on/off switch of its delivery (how it works: radius, duration, speed, counts, buffs, summons, rockets...) and of its payload extras (what it
 * leaves on a target: skeletons raised per HP drained, a tether's time, decay, slows, pulls...). The labels and limits come from three layers,
 * most specific first (owner, 09/12/2026: "each ability must have settings appropriate to its own mechanics"):
 *   1. `ABILITY_SPECIFIC`: this ability's own wording for its own mechanics;
 *   2. `MECHANIC_SPECIFIC`: what a field means for that kind of delivery (a nova's radius is not a beam's width);
 *   3. the unit in the field name (`...S` seconds, `...M` metres, `...Mps` metres a second, `...Factor` a multiplier).
 * The fields are read from the live ability, so a new mechanic shows up without a table edit, and a saved value is applied by path to that
 * ability only (`kitWithOverrides`), so behaviour, descriptions and the AI that reads the ability all follow at once.
 */
export interface SettingSpec {
  readonly label: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
}

export interface AbilitySetting {
  readonly path: string;
  readonly value: number | boolean;
  readonly spec: SettingSpec;
  /** True when this ability (or its kind of delivery) names the setting itself rather than the unit rule guessing it. */
  readonly named: boolean;
}

const s = (label: string, min: number, max: number, step: number): SettingSpec => ({ label, min, max, step });

/** Settings the shared table already shows for every ability. */
const SHARED = new Set([
  'payload.damage',
  'payload.knockbackMps',
  'payload.stunS',
  'payload.blindS',
  'payload.burn.dps',
  'payload.burn.durationS',
  'payload.lifesteal',
  'payload.heavy',
]);

/** Settings that are looks or wiring, not mechanics an admin would tune. */
const HIDDEN = /(^|\.)(look|palette|smokeColour|hitFlash)(\.|$)/;

/** 1. An ability's own mechanics, by ability id then full path. */
export const ABILITY_SPECIFIC: Readonly<Record<string, Readonly<Record<string, SettingSpec>>>> = {
  tribalSpearWarriors: {
    'delivery.spear.shoveChance': s('Chance a warrior’s poke knocks the opponent back (0 = never)', 0, 1, 0.05),
    'delivery.spear.shoveMps': s('Knockback from a warrior’s poke (m/s, 0 = none)', 0, 20, 0.1),
    'delivery.spear.shoveS': s('How long that knockback pushes (s)', 0, 1, 0.01),
    'delivery.spear.restS': s('Warrior’s pause between pokes (s)', 0.2, 10, 0.1),
  },
  surf: {
    'delivery.durationS': s('Surf lasts at most (s)', 0.5, 8, 0.1),
    'delivery.orbitM': s('Distance kept from the opponent (m)', 1, 10, 0.1),
    'delivery.speedMps': s('Riding speed (m/s)', 1, 20, 0.5),
    'delivery.dash.speedMps': s('Dash speed (m/s)', 5, 40, 0.5),
    'delivery.dash.hitRadiusM': s('Dash contact radius (m)', 0.3, 4, 0.05),
    'payload.damage': s('Dash damage', 0, 400, 1),
  },
  risingCurrents: {
    'delivery.count': s('Pillars', 1, 8, 1),
    'delivery.staggerS': s('Gap between eruptions (s)', 0.1, 2, 0.05),
    'delivery.warnS': s('Ripple before an eruption (s)', 0.2, 2, 0.05),
    'delivery.lifeS': s('Pillars stand for (s)', 1, 10, 0.1),
    'delivery.lift.fallDamage': s('Fall damage', 0, 300, 1),
    'payload.damage': s('Damage of each pillar', 0, 300, 1),
  },
  oceansWrath: {
    'delivery.tickS': s('Time between hits (s)', 0.1, 1.5, 0.05),
    'delivery.carryMps': s('Carry speed (m/s)', 0, 15, 0.5),
    'delivery.finish.damage': s('Final blow damage', 0, 400, 1),
    'payload.damage': s('Damage of each hit', 0, 200, 1),
  },
  sweetKiss: {
    'delivery.heart.fuseS': s('Heart explodes after (s)', 0.5, 10, 0.1),
    'delivery.heart.radiusM': s('Heart blast radius (m)', 0.5, 8, 0.1),
    'delivery.heart.blast.damage': s('Heart blast damage', 0, 1000, 5),
  },
  showstopper: {
    'delivery.cartwheel.travelS': s('Cartwheel travels for (s)', 0.1, 3, 0.05),
    'delivery.moveSpeedMps': s('Cartwheel speed (m/s)', 1, 20, 0.5),
    'payload.damage': s('Base damage of each blow', 0, 300, 1),
    'payload.knockbackMps': s('Launch speed of the last kick (m/s)', 0, 40, 0.5),
  },
  soulDrain: {
    'payload.soulSkeletons.perHp': s('Skeleton raised per HP drained (HP)', 1, 1000, 1),
    'payload.soulSkeletons.summon.count': s('Skeletons raised each time', 1, 10, 1),
    'payload.soulSkeletons.summon.lifeS': s('Raised skeleton lifetime (s)', 1, 120, 0.5),
    'payload.soulSkeletons.summon.maxAlive': s('Most Soul Drain skeletons alive at once', 1, 30, 1),
    'payload.strength': s('Impact strength', 0, 5000, 10),
  },
  soulTether: {
    'payload.tether.durationS': s('Chain lasts (s)', 0.5, 60, 0.5),
    'payload.pull.speedMps': s('Pull speed (m/s)', 1, 100, 1),
    'payload.pull.stopM': s('Pulled to within (m)', 0.2, 10, 0.1),
  },
  timeSnare: {
    'delivery.armS': s('Field shows before it bites (s)', 0, 5, 0.1),
    'delivery.radiusM': s('Field radius (m)', 0.5, 10, 0.1),
    'delivery.lifeS': s('Field lasts (s)', 1, 30, 0.5),
    'delivery.fog.snare.rampS': s('Slowing builds for (s)', 0.2, 10, 0.1),
    'delivery.fog.snare.minSpeedFactor': s('Slowest speed before the freeze (multiplier)', 0.05, 1, 0.05),
    'delivery.fog.snare.freezeS': s('Frozen for (s)', 0, 5, 0.1),
  },
  chronoSlash: {
    'delivery.delayed.count': s('Delayed copies', 0, 8, 1),
    'delivery.delayed.gapS': s('Gap between copies (s)', 0.1, 3, 0.05),
    'delivery.delayed.offsetM': s('Copy starts to the side by (m)', 0, 4, 0.1),
    'delivery.delayed.angleRad': s('Copy cuts back across by (radians)', 0, 1.2, 0.02),
    'delivery.delayed.damageFactor': s('Copy damage (share of the first)', 0.1, 1, 0.05),
  },
  curseOfDecay: {
    'payload.decay.durationS': s('Rot lasts (s)', 1, 60, 0.5),
    'payload.decay.attackFactor': s('Target damage left while rotting (multiplier)', 0.05, 1, 0.05),
    'payload.decay.defenceFactor': s('Target defence left while rotting (multiplier)', 0.05, 1, 0.05),
  },
  skeletalBrute: {
    'delivery.count': s('Brutes raised', 1, 10, 1),
    'delivery.lifeS': s('Brute lifetime (s)', 1, 120, 0.5),
    'delivery.maxAlive': s('Most brutes alive at once', 1, 20, 1),
  },
  undeadArmy: {
    'delivery.count': s('Skeleton warriors raised', 1, 20, 1),
    'delivery.lifeS': s('Army lifetime (s)', 1, 120, 0.5),
    'delivery.maxAlive': s('Most warriors alive at once', 1, 40, 1),
  },
  ripperPouncer: {
    'delivery.count': s('Ripper Pouncers raised each time', 1, 10, 1),
    'delivery.lifeS': s('Ripper lifetime (s)', 1, 120, 0.5),
    'delivery.maxAlive': s('Most Rippers alive at once', 1, 20, 1),
    'delivery.pounce.crouchS': s('Crouch before each pounce (s)', 0.1, 3, 0.05),
    'delivery.pounce.leapRangeM': s('Pounce range (m)', 1, 20, 0.5),
    'delivery.pounce.leapS': s('Pounce flight time (s)', 0.1, 2, 0.05),
    'delivery.pounce.biteS': s('Bite lasts (s)', 0.1, 5, 0.1),
    'delivery.pounce.restS': s('Rest between pounces (s)', 0, 5, 0.1),
    'delivery.pounce.maxPounces': s('Pounces before it fights on foot', 1, 10, 1),
    'delivery.pounce.tackle.damage': s('Tackle damage', 0, 500, 1),
    'delivery.pounce.bite.damage': s('Bite damage', 0, 500, 1),
    'delivery.pounce.bite.bleedDps': s('Bite chip damage (per second)', 0, 100, 0.5),
    'delivery.pounce.bite.bleedS': s('Bite chip damage lasts (s)', 0, 30, 0.5),
    'delivery.pounce.bite.infection.durationS': s('Bite infection lasts (s)', 0.5, 60, 0.5),
    'delivery.pounce.bite.infection.attackFactor': s('Damage left per bite infection stack (multiplier)', 0.3, 1, 0.01),
    'delivery.pounce.bite.infection.defenceFactor': s(
      'Defence left per bite infection stack (multiplier)',
      0.3,
      1,
      0.01,
    ),
    'delivery.pounce.tackle.infection.durationS': s('Tackle infection lasts (s)', 0.5, 60, 0.5),
    'delivery.pounce.tackle.infection.attackFactor': s(
      'Damage left per tackle infection stack (multiplier)',
      0.3,
      1,
      0.01,
    ),
  },
  vomitSpill: {
    'delivery.durationS': s('Acid stance lasts (s)', 1, 60, 0.5),
    'delivery.spitBack.gapS': s('Shortest time between spits (s)', 0.1, 10, 0.1),
    'delivery.spitBack.rangeM': s('Spit reach (m)', 0.5, 15, 0.1),
    'delivery.spitBack.coneRad': s('Spit spread (radians)', 0.1, 6.3, 0.05),
    'delivery.spitBack.payload.damage': s('Acid damage', 0, 500, 1),
    'delivery.spitBack.payload.decay.durationS': s('Weakness lasts (s)', 0, 60, 0.5),
    'delivery.spitBack.payload.decay.attackFactor': s('Target damage left while weak (multiplier)', 0.05, 1, 0.05),
    'delivery.spitBack.payload.decay.defenceFactor': s('Target defence left while weak (multiplier)', 0.05, 1, 0.05),
    'delivery.spitBack.payload.bleedDps': s('Acid chip damage (per second)', 0, 100, 0.5),
    'delivery.spitBack.payload.bleedS': s('Acid chip damage lasts (s)', 0, 30, 0.5),
  },
  halfDead: {
    'delivery.crawl.flightRangeM': s('Throw range (m)', 1, 20, 0.5),
    'delivery.crawl.crawlS': s('Crawls for (s)', 0.5, 20, 0.5),
    'delivery.crawl.attachS': s('Clings on for (s)', 0.5, 30, 0.5),
    'delivery.crawl.biteEveryS': s('Seconds between bites', 0.1, 5, 0.05),
    'delivery.crawl.hit.damage': s('Throw impact damage', 0, 500, 1),
    'delivery.crawl.bite.damage': s('Bite damage', 0, 500, 1),
    'delivery.crawl.bite.infection.durationS': s('Bite infection lasts (s)', 0.5, 60, 0.5),
    'delivery.crawl.bite.infection.attackFactor': s('Damage left per bite infection stack (multiplier)', 0.3, 1, 0.01),
    'delivery.crawl.bite.infection.defenceFactor': s(
      'Defence left per bite infection stack (multiplier)',
      0.3,
      1,
      0.01,
    ),
  },
  fleshExplosion: {
    'payload.damage': s('Blast damage', 0, 500, 1),
    'payload.knockbackMps': s('Knockback speed (m/s)', 0, 40, 0.5),
    'delivery.radiusM': s('Blast radius (m)', 1, 12, 0.1),
    'delivery.telegraphS': s('Swelling time (s)', 0.2, 4, 0.05),
    'delivery.swell': s('Body size at the end of the swell (multiplier)', 1, 1.6, 0.01),
  },
  vigorousInfection: {
    'delivery.reachM': s('Grab reach (m)', 0.5, 10, 0.1),
    'delivery.infection.durationS': s('Infection lasts at most (s)', 0.5, 30, 0.5),
    'delivery.infection.biteEveryS': s('Seconds between bites', 0.1, 5, 0.05),
    'payload.infection.durationS': s('Infection from each bite lasts (s)', 0.5, 60, 0.5),
    'payload.infection.attackFactor': s('Damage left per infection stack (multiplier)', 0.3, 1, 0.01),
    'payload.infection.defenceFactor': s('Defence left per infection stack (multiplier)', 0.3, 1, 0.01),
    'delivery.infection.chipDps': s('Starting chip damage (per second)', 0, 100, 0.5),
    'delivery.infection.chipStepDps': s('Chip damage added per bite (per second)', 0, 50, 0.5),
    'delivery.infection.chipMaxDps': s('Most chip damage (per second)', 0, 200, 0.5),
    'delivery.infection.breakDamage': s('Damage to Gutrot that breaks the grab', 1, 2000, 5),
  },
  groundWall: {
    'delivery.distM': s('Wall appears this far ahead (m)', 0.5, 8, 0.1),
    'delivery.widthM': s('Wall width (m)', 1, 10, 0.1),
    'delivery.thicknessM': s('Wall thickness (m)', 0.2, 3, 0.1),
    'delivery.hp': s('Wall health', 10, 3000, 10),
    'delivery.lifeS': s('Wall stands for (s)', 1, 60, 0.5),
    'delivery.pushSpeedMps': s('Launched wall speed (m/s)', 1, 60, 0.5),
    'delivery.pushM': s('Launched wall travels up to (m)', 1, 30, 0.5),
  },
  groundCannons: {
    'delivery.count': s('Rocks raised', 1, 12, 1),
    'delivery.ringM': s('Rocks hang this far from him (m)', 0.5, 5, 0.1),
    'delivery.holdS': s('Seconds before the first fires', 0, 5, 0.05),
    'delivery.gapS': s('Seconds between rocks', 0.05, 3, 0.05),
    'delivery.speedMps': s('Rock speed (m/s)', 2, 60, 0.5),
    'delivery.radiusM': s('Rock hit radius (m)', 0.1, 2, 0.05),
    'delivery.rangeM': s('Rock range (m)', 2, 40, 0.5),
  },
  groundStep: {
    'delivery.steps': s('Number of peaks', 1, 20, 1),
    'delivery.stepS': s('Seconds between peaks', 0.05, 2, 0.01),
    'delivery.segM': s('Peak spacing, centre to centre (m)', 0.8, 5, 0.1),
    'delivery.wallM': s('Peak base length, longer than the spacing so peaks overlap (m)', 0.4, 5, 0.1),
    'delivery.startM': s('First peak this far from him (m)', 0.5, 6, 0.1),
    'delivery.widthM': s('Ridge width (m)', 0.5, 6, 0.1),
    'delivery.lingerS': s('Ridge stands for (s)', 0.1, 10, 0.1),
    'delivery.tiltDeg': s('Forward lean of the peaks (degrees)', 0, 60, 1),
    'delivery.liftS': s('Throw: seconds to rise', 0.1, 2, 0.05),
    'delivery.liftM': s('Throw height (m)', 0.2, 6, 0.1),
    'delivery.fallDamage': s('Damage on landing', 0, 300, 1),
    'delivery.shoveMps': s('Shove along the ridge (m/s)', 0, 25, 0.5),
  },
  seismicFist: {
    'delivery.rangeM': s('Aim range (m)', 2, 30, 0.5),
    'delivery.warnS': s('Warning before it erupts (s)', 0.2, 5, 0.05),
    'delivery.radiusM': s('Fist radius (m)', 0.3, 6, 0.1),
    'delivery.liftS': s('Time in the air (s)', 0.2, 3, 0.05),
    'delivery.liftM': s('Launch height (m)', 0.5, 10, 0.1),
    'delivery.fallDamage': s('Damage on landing', 0, 300, 1),
  },
  boulderSnare: {
    'delivery.rangeM': s('Aim range (m)', 2, 30, 0.5),
    'delivery.warnS': s('Warning before the hands close (s)', 0.2, 5, 0.05),
    'delivery.closeS': s('Time the hands take to close (s)', 0.1, 2, 0.05),
    'delivery.radiusM': s('Grab radius (m)', 0.5, 6, 0.1),
    'delivery.holdS': s('Held for (s)', 0.2, 10, 0.1),
    'delivery.tickS': s('Seconds between damage ticks', 0.1, 2, 0.05),
  },
  tectonicCataclysm: {
    'delivery.rangeM': s('Aim range (m)', 2, 30, 0.5),
    'delivery.radiusM': s('Quake radius (m)', 2, 14, 0.1),
    'delivery.crackS': s('Cracking before the first pillar (s)', 0.2, 6, 0.1),
    'delivery.pillars': s('Pillars raised (inner ring takes two fifths)', 1, 30, 1),
    'delivery.gapS': s('Seconds between pillars', 0.05, 2, 0.01),
    'delivery.warnS': s('Warning before each pillar (s)', 0.2, 3, 0.05),
    'delivery.pillarRadiusM': s('Pillar radius (m)', 0.3, 4, 0.1),
    'delivery.finalS': s('Seconds before the final pillar', 0.1, 4, 0.1),
    'delivery.finalRadiusM': s('Final pillar radius (m)', 0.5, 8, 0.1),
    'delivery.finalDamageFactor': s('Final pillar damage (multiplier)', 0.5, 5, 0.1),
    'delivery.liftS': s('Time in the air (s)', 0.2, 3, 0.05),
    'delivery.liftM': s('Launch height (m)', 0.5, 10, 0.1),
    'delivery.fallDamage': s('Damage on landing', 0, 300, 1),
  },
  zombieSwarm: {
    'delivery.count': s('Zombies raised each time', 1, 20, 1),
    'delivery.lifeS': s('Zombie lifetime (s)', 1, 120, 0.5),
    'delivery.maxAlive': s('Most swarm zombies alive at once', 1, 40, 1),
  },
  deathEruption: {
    'delivery.radiusM': s('Eruption radius (m)', 0.5, 20, 0.1),
    'delivery.telegraphS': s('Warning before it bursts (s)', 0.1, 5, 0.05),
  },
  rocketFist: {
    'delivery.reachM': s('Fist reach (m)', 1, 30, 0.5),
    'delivery.outS': s('Time to reach out (s)', 0.05, 3, 0.05),
    'delivery.backS': s('Time to pull back (s)', 0.05, 3, 0.05),
    'delivery.radiusM': s('Fist hit radius (m)', 0.1, 3, 0.05),
  },
  siegeProtocol: {
    'delivery.rangeM': s('Laser reach (m)', 5, 80, 1),
    'delivery.widthM': s('Laser width (m)', 0.2, 4, 0.1),
    'delivery.durationS': s('Discharge lasts (s)', 0.1, 3, 0.05),
  },
  overdrive: {
    'delivery.stabs': s('Number of strikes', 1, 30, 1),
    'delivery.stabIntervalS': s('Seconds between strikes', 0.02, 2, 0.02),
    'delivery.finalFactor': s('Last strike damage (multiplier)', 0.5, 10, 0.1),
    'delivery.finalStunS': s('Stun from the last strike (s)', 0, 5, 0.1),
    'delivery.approachSpeedMps': s('Rush speed (m/s)', 1, 100, 1),
  },
  primalLeap: {
    'delivery.durationS': s('Time in the form (s)', 1, 30, 0.5),
    'delivery.windupS': s('Warning before the attack (s)', 0, 2, 0.05),
    'delivery.rangeM': s('Attack range (m)', 1, 20, 0.5),
    'delivery.speedMps': s('Attack speed (m/s)', 1, 40, 1),
    'delivery.radiusM': s('Attack reach (m)', 0.2, 6, 0.1),
    'delivery.speedFactor': s('Movement speed in the form (multiplier)', 0.3, 3, 0.05),
    'delivery.tapDamage': s('Tap attack damage in the form', 0, 200, 1),
    'delivery.heavyDamage': s('Heavy attack damage in the form', 0, 300, 1),
    'delivery.dodgeFactor': s('Dodge strength in the form (multiplier)', 0.3, 3, 0.05),
    'delivery.smashes.count': s('Ground smashes', 1, 8, 1),
    'delivery.smashes.everyS': s('Time between smashes (s)', 0.1, 1, 0.02),
    'delivery.smashes.finalFactor': s('Last smash damage (multiplier)', 1, 4, 0.1),
    'delivery.smashes.finalKnockbackMps': s('Last smash knockback (m/s)', 0, 30, 1),
  },
  predatorPounce: {
    'delivery.durationS': s('Time in the form (s)', 1, 30, 0.5),
    'delivery.windupS': s('Warning before the attack (s)', 0, 2, 0.05),
    'delivery.rangeM': s('Attack range (m)', 1, 20, 0.5),
    'delivery.speedMps': s('Attack speed (m/s)', 1, 40, 1),
    'delivery.radiusM': s('Attack reach (m)', 0.2, 6, 0.1),
    'delivery.speedFactor': s('Movement speed in the form (multiplier)', 0.3, 3, 0.05),
    'delivery.tapDamage': s('Tap attack damage in the form', 0, 200, 1),
    'delivery.heavyDamage': s('Heavy attack damage in the form', 0, 300, 1),
    'delivery.dodgeFactor': s('Dodge strength in the form (multiplier)', 0.3, 3, 0.05),
    'delivery.grip.holdS': s('Time held (s)', 0.3, 5, 0.1),
    'delivery.grip.tickS': s('Time between tears (s)', 0.1, 1, 0.05),
    'delivery.grip.tickDamage': s('Damage per tear', 0, 100, 1),
    'payload.bleedDps': s('Bleed damage per second', 0, 50, 1),
  },
  chopAndRoll: {
    'delivery.durationS': s('Time in the form (s)', 1, 30, 0.5),
    'delivery.windupS': s('Warning before the attack (s)', 0, 2, 0.05),
    'delivery.rangeM': s('Attack range (m)', 1, 20, 0.5),
    'delivery.speedMps': s('Attack speed (m/s)', 1, 40, 1),
    'delivery.radiusM': s('Attack reach (m)', 0.2, 6, 0.1),
    'delivery.speedFactor': s('Movement speed in the form (multiplier)', 0.3, 3, 0.05),
    'delivery.tapDamage': s('Tap attack damage in the form', 0, 200, 1),
    'delivery.heavyDamage': s('Heavy attack damage in the form', 0, 300, 1),
    'delivery.dodgeFactor': s('Dodge strength in the form (multiplier)', 0.3, 3, 0.05),
    'delivery.grip.holdS': s('Time held (s)', 0.3, 5, 0.1),
    'delivery.grip.tickS': s('Time between tears (s)', 0.1, 1, 0.05),
    'delivery.grip.tickDamage': s('Damage per tear', 0, 100, 1),
    'delivery.liftMaxKg': s('Heaviest fighter it lifts (kg)', 0, 200, 5),
  },
  falconDive: {
    'delivery.durationS': s('Time in the form (s)', 1, 30, 0.5),
    'delivery.windupS': s('Warning before the attack (s)', 0, 2, 0.05),
    'delivery.rangeM': s('Attack range (m)', 1, 20, 0.5),
    'delivery.speedMps': s('Attack speed (m/s)', 1, 40, 1),
    'delivery.radiusM': s('Attack reach (m)', 0.2, 6, 0.1),
    'delivery.speedFactor': s('Movement speed in the form (multiplier)', 0.3, 3, 0.05),
    'delivery.tapDamage': s('Tap attack damage in the form', 0, 200, 1),
    'delivery.heavyDamage': s('Heavy attack damage in the form', 0, 300, 1),
    'delivery.dodgeFactor': s('Dodge strength in the form (multiplier)', 0.3, 3, 0.05),
    'delivery.liftMaxKg': s('Heaviest fighter it lifts (kg)', 0, 200, 5),
  },
  bearMaul: {
    'delivery.durationS': s('Time in the form (s)', 1, 30, 0.5),
    'delivery.windupS': s('Warning before the attack (s)', 0, 2, 0.05),
    'delivery.rangeM': s('Attack range (m)', 1, 20, 0.5),
    'delivery.speedMps': s('Attack speed (m/s)', 1, 40, 1),
    'delivery.radiusM': s('Attack reach (m)', 0.2, 6, 0.1),
    'delivery.speedFactor': s('Movement speed in the form (multiplier)', 0.3, 3, 0.05),
    'delivery.tapDamage': s('Tap attack damage in the form', 0, 200, 1),
    'delivery.heavyDamage': s('Heavy attack damage in the form', 0, 300, 1),
    'delivery.dodgeFactor': s('Dodge strength in the form (multiplier)', 0.3, 3, 0.05),
  },
  stolenPersona: {
    'delivery.durationS': s('Copy lasts (s)', 1, 60, 1),
    'delivery.damageFactor': s('Damage of the copy (multiplier)', 0.1, 2, 0.05),
    'delivery.shieldFraction': s('Shield, as a share of his health', 0, 1, 0.05),
  },
  chargedCataclysm: {
    'delivery.holdCharge.minS': s('Shortest charge before it can be let go (s)', 0.1, 5, 0.1),
    'delivery.holdCharge.minFactor': s('Strength of an early release (multiplier)', 0.1, 1, 0.05),
    'delivery.holdCharge.aiReleaseWithinM': s('Computer lets go when the foe is within (m)', 0, 12, 0.5),
  },
  attackDrone: {
    'delivery.durationS': s('Drone stays out (s)', 1, 60, 0.5),
    'delivery.hp': s('Drone durability (damage that destroys it)', 1, 500, 1),
    'delivery.intervalS': s('Seconds between shots', 0.1, 10, 0.1),
    'delivery.shot.payload.damage': s('Shot damage', 0, 100, 1),
  },
  repulseBlaster: {
    'delivery.burst.count': s('Blasts fired', 1, 8, 1),
    'delivery.burst.gapS': s('Seconds between blasts', 0.05, 2, 0.05),
    'delivery.burst.finalFactor': s('Last blast strength (multiplier)', 0.5, 6, 0.1),
    'delivery.burst.recoilMps': s('Recoil kick (m/s)', 0, 10, 0.1),
    'delivery.speedMps': s('Blast speed (m/s)', 1, 100, 1),
    'delivery.radiusM': s('Blast radius (m)', 0.1, 3, 0.05),
  },
  laserPylons: {
    'delivery.durationS': s('Pylons stay out (s)', 2, 120, 1),
    'delivery.count': s('Number of pylons', 1, 4, 1),
    'delivery.hp': s('Pylon durability (damage that destroys it)', 1, 1000, 5),
    'delivery.intervalS': s('Seconds between lasers', 0.2, 20, 0.1),
    'delivery.telegraphS': s('Charge time (s)', 0.5, 10, 0.1),
    'delivery.lockS': s('Line shown for the last (s)', 0.1, 3, 0.05),
    'delivery.spreadM': s('Gap between pylons (m)', 2, 14, 0.5),
    'delivery.widthM': s('Laser width (m)', 0.2, 4, 0.1),
    'payload.damage': s('Laser damage', 0, 500, 1),
  },
  umbralFlight: {
    'delivery.durationS': s('Flight lasts (s)', 1, 60, 0.5),
    'delivery.batForm.sizeFactor': s('Bat size (multiplier)', 0.2, 2, 0.05),
  },
  batTempest: {
    'delivery.burst.count': s('Swarm waves', 1, 12, 1),
    'delivery.burst.gapS': s('Seconds between waves', 0.05, 3, 0.05),
    'delivery.radiusM': s('Swarm radius (m)', 0.2, 8, 0.1),
  },
  voltageRush: {
    'delivery.stabs': s('Number of stabs', 1, 30, 1),
    'delivery.zigzag.chainRadiusM': s('Chain to another enemy within (m)', 0.5, 20, 0.5),
  },
};

/** 2. What a field means for one kind of delivery, by delivery type then path inside the delivery. */
export const MECHANIC_SPECIFIC: Readonly<Record<string, Readonly<Record<string, SettingSpec>>>> = {
  projectile: {
    speedMps: s('Projectile speed (m/s)', 1, 150, 1),
    radiusM: s('Projectile hit radius (m)', 0.05, 6, 0.05),
    maxRangeM: s('Travels up to (m)', 1, 80, 1),
    bounces: s('Ricochets', 0, 10, 1),
    'fan.count': s('Projectiles in the fan', 1, 20, 1),
    'fan.spreadRad': s('Fan spread (radians)', 0, 3.1, 0.05),
    'burst.count': s('Shots in the burst', 1, 40, 1),
    'burst.gapS': s('Seconds between burst shots', 0.02, 2, 0.02),
  },
  nova: {
    radiusM: s('Blast radius (m)', 0.5, 25, 0.1),
    telegraphS: s('Warning before it bursts (s)', 0, 5, 0.05),
  },
  buff: {
    durationS: s('Lasts (s)', 0.5, 120, 0.5),
    speedFactor: s('Speed while it lasts (multiplier)', 0.1, 3, 0.05),
    damageTakenFactor: s('Damage taken while it lasts (multiplier)', 0.05, 3, 0.05),
    outgoingDamageFactor: s('Damage dealt while it lasts (multiplier)', 0.1, 5, 0.05),
    abilityRadiusFactor: s('Ability area while it lasts (multiplier)', 0.5, 3, 0.05),
    'retaliation.bonusPerHit': s('Extra damage for each hit taken', 0, 100, 1),
    dodgeFactor: s('Dodge speed and recharge (multiplier)', 0.5, 3, 0.05),
    heavyDamage: s('Damage of each heavy attack', 1, 500, 1),
    tapDamage: s('Damage of each tap attack', 1, 500, 1),
  },
  summon: {
    count: s('Summoned each time', 1, 20, 1),
    lifeS: s('Summon lifetime (s)', 1, 120, 0.5),
    maxAlive: s('Most alive at once', 1, 40, 1),
  },
  vortex: {
    radiusM: s('Pull radius (m)', 0.5, 20, 0.1),
    durationS: s('Lasts (s)', 0.5, 60, 0.5),
    pullMps: s('Pull strength (m/s)', 0, 60, 0.5),
    tickS: s('Seconds between damage ticks', 0.05, 5, 0.05),
  },
  beam: {
    durationS: s('Beam lasts (s)', 0.2, 30, 0.1),
    rangeM: s('Beam length (m)', 1, 60, 0.5),
    widthM: s('Beam width (m)', 0.05, 6, 0.05),
    tickS: s('Seconds between damage ticks', 0.02, 2, 0.02),
  },
  illusion: {
    count: s('False images', 1, 16, 1),
    durationS: s('Illusion lasts (s)', 1, 30, 0.5),
    stunS: s('Stun for striking a fake (s)', 0, 5, 0.1),
    swapCdS: s('Wait between swaps (s)', 0.1, 5, 0.1),
  },
  assault: {
    stabs: s('Number of strikes', 1, 30, 1),
    stabIntervalS: s('Seconds between strikes', 0.02, 2, 0.02),
    reachM: s('Strike reach (m)', 0.3, 10, 0.1),
  },
  drone: { durationS: s('Lasts (s)', 1, 120, 1), hp: s('Drone health', 1, 2000, 5) },
  cloud: { lifeS: s('Cloud lasts (s)', 1, 120, 1), radiusM: s('Cloud radius (m)', 0.3, 15, 0.1) },
  dash: { distanceM: s('Dash distance (m)', 0.5, 40, 0.5), speedMps: s('Dash speed (m/s)', 1, 100, 1) },
  leap: { maxRangeM: s('Leaps up to (m)', 1, 40, 0.5), peakM: s('Leap height (m)', 0.2, 12, 0.1) },
  timeStop: { durationS: s('Time stopped for (s)', 0.5, 30, 0.5) },
  barrier: { durationS: s('Barrier lasts (s)', 0.5, 60, 0.5), hp: s('Barrier health', 1, 5000, 5) },
};

/** 3. The unit in the field name: a label made from the last words and a sensible limit. */
const UNIT_RULES: readonly [RegExp, string, number, number, number][] = [
  [/Mps2$/, ' (m/s²)', 0, 500, 1],
  [/Mps$/, ' (m/s)', 0, 150, 0.5],
  [/Rad$/, ' (radians)', 0, 6.3, 0.05],
  [/RadPerS$/, ' (radians a second)', 0, 60, 0.1],
  [/PerS$/, ' (per second)', 0, 1000, 1],
  [/(M)$/, ' (m)', 0, 100, 0.1],
  [/(S)$/, ' (s)', 0, 120, 0.1],
  [/Factor$/, ' (multiplier)', 0, 10, 0.05],
  [/(Hp|hp)$/, '', 0, 10000, 5],
  [/Kg$/, ' (kg)', 0, 1000, 1],
];

const words = (x: string): string =>
  x
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/^./, (c) => c.toUpperCase())
    .replace(/\bHp\b/, 'Health');

function unitSpec(path: string, value: number): SettingSpec {
  const parts = path.replace(/^(delivery|payload)\./, '').split('.');
  const last = parts[parts.length - 1]!;
  const base = words(last.replace(/(Mps2|Mps|RadPerS|PerS|Rad|Factor|Kg|M|S)$/, '') || last);
  const where = parts.length > 1 ? `${words(parts[parts.length - 2]!)}: ` : '';
  for (const [re, unit, lo, hi, step] of UNIT_RULES)
    if (re.test(last)) return s(`${where}${base}${unit}`, lo, hi, step);
  if (/^(count|stabs|turns|strikes|bounces|shots)$/.test(last)) return s(`${where}${words(last)}`, 0, 100, 1);
  return s(`${where}${words(last)}`, 0, Math.max(100, value * 10), value <= 1 ? 0.05 : 1);
}

/** The label and limits of one setting of one ability. */
export function settingSpec(
  abilityId: string,
  deliveryType: string,
  path: string,
  value: number,
): { spec: SettingSpec; named: boolean } {
  const own = ABILITY_SPECIFIC[abilityId]?.[path];
  if (own) return { spec: own, named: true };
  const inner = path.replace(/^delivery\./, '');
  const mech = path.startsWith('delivery.') ? MECHANIC_SPECIFIC[deliveryType]?.[inner] : undefined;
  if (mech) return { spec: mech, named: true };
  return { spec: unitSpec(path, value), named: false };
}

/** Every mechanic setting of an ability, in the order they sit in its data. */
export function abilitySettings(def: AbilityDef): AbilitySetting[] {
  const out: AbilitySetting[] = [];
  const walk = (o: unknown, path: string): void => {
    if (o === null || typeof o !== 'object') return;
    for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
      if (k === 'type' || k === 'character') continue;
      const p = `${path}.${k}`;
      if (SHARED.has(p) || HIDDEN.test(p)) continue;
      if (typeof v === 'number' || typeof v === 'boolean') {
        const { spec, named } = settingSpec(def.id, def.delivery.type, p, typeof v === 'number' ? v : 0);
        // The limits always leave room around the built-in value (a field never opens on a value outside its own range).
        const fitted =
          typeof v === 'number' ? { ...spec, min: Math.min(spec.min, v), max: Math.max(spec.max, v * 2) } : spec;
        out.push({ path: p, value: v, spec: fitted, named });
      } else if (v && typeof v === 'object' && !Array.isArray(v)) walk(v, p);
    }
  };
  walk(def.delivery, 'delivery');
  walk(def.payload, 'payload');
  return out;
}

/** The label a review row shows for a changed ability setting. */
export function settingLabel(def: AbilityDef | undefined, path: string): string {
  if (!def) return `Mechanics: ${words(path.replace(/^(delivery|payload)\./, '').replace(/\./g, ' '))}`;
  const v = path
    .split('.')
    .reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), def);
  return settingSpec(def.id, def.delivery.type, path, typeof v === 'number' ? v : 0).spec.label;
}
