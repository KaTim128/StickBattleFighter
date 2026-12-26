import type { WardReinforcement } from '../combat/ward';
import type { ImpactId } from '../data/combat/impacts';
import type { BeastTrait } from './beast-traits';
import type { BerserkTier } from './berserk';

/**
 * Ability data (REQ-ABL-1..6, TD-032). Every fighter's three abilities and
 * ultimate are plain data run by one shared framework: the caster (stamina,
 * cooldown, ultimate meter, cast phases, interruption) and the delivery world
 * (projectiles, dashes, telegraphed areas, leaps). Delivery types follow the
 * Creature Clash *categories* as a design reference only (REQ-ABL-5); the
 * abilities themselves are original.
 */

/** Four abilities and the ultimate (owner, 12/11/2026: a fourth ability on R for every fighter). */
export type AbilitySlot = 'a1' | 'a2' | 'a3' | 'a4' | 'ult';
export const ABILITY_SLOTS: readonly AbilitySlot[] = ['a1', 'a2', 'a3', 'a4', 'ult'];
/** The places of a kit no button reaches: the abilities waiting on the bench. */
export type SpareSlot = 'a5' | 'a6' | 'a7' | 'a8';
export const SPARE_SLOTS: readonly SpareSlot[] = ['a5', 'a6', 'a7', 'a8'];
/** Every place of a kit, in the order it is listed: the buttons, the bench, the ultimate. */
export type KitSlot = AbilitySlot | SpareSlot;
export const KIT_SLOTS: readonly KitSlot[] = ['a1', 'a2', 'a3', 'a4', ...SPARE_SLOTS, 'ult'];
export const kitAbilities = (kit: AbilityKit): AbilityDef[] => KIT_SLOTS.flatMap((s) => kit[s] ?? []);

/** Damage-over-time on fighters (and burning on flammable props). */
export interface Burn {
  readonly dps: number;
  readonly durationS: number;
}

/** What an ability does to whatever it hits. */
export interface AbilityPayload {
  readonly damage: number;
  readonly knockbackMps: number;
  /** Knocks down (like the combo finisher) instead of a flinch. */
  readonly heavy: boolean;
  /** Impact strength for furniture and doors (same scale as melee `strength`). */
  readonly strength: number;
  readonly burn?: Burn;
  /** Sets flammable props alight (Inferno, spec §8.3). */
  readonly ignites?: boolean;
  /** How a hit feels (flash, sparks, hit-stop); defaults to 'fire', or 'fire-heavy' when heavy. */
  readonly impact?: ImpactId;
  /** Closer hits deal more (owner, 11/11/2026): see `falloffFactor`. Absent = the same at any range. */
  readonly falloff?: DamageFalloff;
  /** Stuns the target this long after it lands (Crushing Strike). */
  readonly stunS?: number;
  /** After this stun lands, the target cannot be stunned by any ability for this many seconds more (no endless stun loop); the damage still lands. */
  readonly stunImmuneS?: number;
  /**
   * The hit deals its damage (and push) without the usual flinch or fall: Shroud's stabs never stun
   * or knock down, so repeated stabbing cannot lock a target (master plan B6).
   */
  readonly noFlinch?: boolean;
  /** Electrical damage (Voltar's lightning): qualifying hits build his stun-chance stage (spec 5.6). Physical blows never do. */
  readonly electric?: boolean;
  /**
   * An ability designed to stop other abilities (a counter): its hit breaks a `momentum` ability that ordinary blows cannot stop. Lightning (`electric`)
   * and a hit that stuns (`stunS`) count the same way (owner, 15/12/2026).
   */
  readonly interrupts?: boolean;
  /** A sword ability (Kenshiro): eligible for Sword Mastery's enhancement. */
  readonly sword?: boolean;
  /** A psychic ability (Psion): eligible for Mental Focus's enhancement. */
  readonly psi?: boolean;
  /** A gadget (Geargrind): eligible for Mechanical Efficiency's enhancement. */
  readonly gadget?: boolean;
  /** A sonic ability (Reson): eligible for Resonance's enhancement. */
  readonly sonic?: boolean;
  /** Mutes the target for `durationS`: it cannot use abilities (blows, blocking and dodging still work). */
  readonly mute?: { readonly durationS: number };
  /** Shatters the target's defence: its defence is multiplied by `defenceFactor` for `durationS` (Resonance Break). */
  readonly shatter?: { readonly durationS: number; readonly defenceFactor: number };
  /**
   * Knockback scales with the target's weight (Vibration Punch): `knockbackMps` is for a body of `refKg`; a lighter one
   * flies further, a heavier one less, never below `minK` or above `maxK` of the base.
   */
  readonly knockbackByWeight?: { readonly refKg: number; readonly minK: number; readonly maxK: number };
  /** A precise needle ability (Dr. Puncture): eligible for Anatomical Precision's enhancement. */
  readonly precise?: boolean;
  /** A temporal ability (Chronos): eligible for Temporal Momentum's enhancement. */
  readonly temporal?: boolean;
  /**
   * Feedback Pulse (Reson): the target's movement direction wobbles for `durationS` seconds and its facing drifts. It
   * never stuns and never cancels an attack.
   */
  readonly disrupt?: { readonly durationS: number };
  /** Needle paralysis: each hit adds this much to the time the target is paralysed. */
  readonly paralyseS?: number;
  /** Nerve Lock: every regular ability of the target is locked for this long (never the ultimate). A hit while it runs does not restart it. */
  readonly lockAll?: { readonly durationS: number; readonly ultimate?: boolean };
  /** Dead Arm: the target's new ability cooldowns are this many times longer for the rest of the match. It does not stack. */
  readonly cooldownTax?: { readonly factor: number };
  /** Slows the target's movement by `speedFactor` and its ability use (wind-ups and cooldowns) for `durationS` (Chronos's Afterimage). */
  readonly slow?: { readonly durationS: number; readonly speedFactor: number; readonly delayS?: number };
  /**
   * Wither Spores (Rawa, owner spec 6.2): for `durationS` the target's ability cooldowns recover at `factor` of their normal rate (0.5 = half as fast).
   * Abilities already off cooldown stay usable; it refreshes, never stacks.
   */
  readonly witherCooldown?: { readonly durationS: number; readonly factor: number };
  /** Aging (Chronos's Age Acceleration): damage over time and a defence cut for `durationS`. */
  readonly aging?: { readonly durationS: number; readonly dps: number; readonly defenceFactor: number };
  /**
   * Finishing bonus: against a target at or below `belowHp` of its health (0..1) the blow
   * deals `bonus` more damage (0.6 = 60% more).
   */
  readonly finisher?: { readonly belowHp: number; readonly bonus: number };
  /**
   * Smashes through obstacles (Rampage Charge): breakable wall sections take this much damage, and
   * furniture and doors in the way are hit with the payload's full strength. Solid walls still stop it.
   */
  readonly wallDamage?: number;
  /** Restores this fraction of the damage to the caster when it lands (Soul Drain, owner 12/11/2026). */
  readonly lifesteal?: number;
  /**
   * Soul Drain (owner, 08/12/2026): no healing. Every `perHp` hit points of damage the bolt really removes raise one minion at a random
   * valid spot in the arena (the spec's own cap, tagged so it never takes the ultimate's places).
   */
  readonly soulSkeletons?: { readonly perHp: number; readonly summon: SummonSpec };
  /**
   * Blinds the target this long when it lands (Soul Drain, owner 12/11/2026): it cannot lock on
   * to anyone; a computer-controlled fighter cannot find its target; a player's view goes dark.
   */
  readonly blindS?: number;
  /** Chance (0..1) that a landed blow applies `blindS` (default: always). Ink Slash blinds only some of the time. */
  readonly blindChance?: number;
  /** The blindness comes from a flash of light (Blinding Light): the target's view whites out instead of darkening. */
  readonly blindLight?: boolean;
  /**
   * Blinding Light (Aerion): for `durationS` the target can use no ability or ultimate, and its ability cooldowns and ultimate
   * meter are frozen where they stand (no recovery, no charge from time or from damage). Blows, blocks and dodges are unaffected.
   */
  readonly lockout?: { readonly durationS: number };
  /** Wand of Misfortune (Magix): on a hit, one random ability of the target is locked for `durationS` (never two at once). */
  readonly lockAbility?: { readonly durationS: number };
  /** Ink splashed over the middle of the target's screen for this long (Ink Dragon). */
  readonly inkSplatS?: number;
  /**
   * Curse of Decay (owner, 12/11/2026): for `durationS` the target deals `attackFactor` of its
   * damage and its defence is multiplied by `defenceFactor`. Refreshes, never stacks.
   */
  readonly decay?: { readonly durationS: number; readonly attackFactor: number; readonly defenceFactor: number };
  /**
   * Cannot be dodged (Crazella, owner 11/12/2026): the blow lands even on a target in a dodge's invulnerable moment. A guard or a barrier still
   * works as usual; only the dodge is ignored.
   */
  readonly sure?: boolean;
  /** A knockdown this blow causes ends face down, the head to the floor (Showstopper's finisher); left out, the fall follows the direction of the blow. */
  readonly fallsFaceDown?: boolean;
  /** Deep cuts: the target bleeds (takes 10% more damage for 6 s, `BLEED`; Shroud's knife). */
  readonly bleed?: boolean;
  /** The bleeding also costs this much health per second while it lasts (Kamaw); it refreshes, never stacks. */
  readonly bleedDps?: number;
  /** How long the bleeding lasts, seconds (default: the shared 6 s). A shorter wound (Magix's Fatal Stitch: 3 s) refreshes the same way. */
  readonly bleedS?: number;
  /**
   * Infection (owner, 11/12/2026): each landing adds a stack that lasts `durationS`; every stack makes the target deal `attackFactor` of its damage
   * (to six stacks). No damage of its own, no slow: see `INFECTION_MAX_STACKS`.
   */
  readonly infection?: { readonly durationS: number; readonly attackFactor: number; readonly defenceFactor?: number };
  /** Toxicity stacks the target gets when it lands (Vexoris, TD-115). One application per target per hit event. */
  readonly poison?: number;
  /**
   * Drags the target toward the caster when it lands (Grave Chains, owner 12/11/2026), at
   * `speedMps`, stopping `stopM` in front of the caster or at anything solid in the way.
   */
  /**
   * Belati Rantai (Rawa): when this blow lands, the caster uses the chain to leap onto the target and lands on it with `landing` (a finishing
   * slash). Never fires when the blow misses (the weapon is simply retrieved).
   */
  readonly hookLeap?: {
    readonly airS: number;
    readonly peakM: number;
    readonly radiusM: number;
    readonly landing: AbilityPayload;
  };
  readonly pull?: {
    readonly speedMps: number;
    readonly stopM: number;
    /** Heavier targets are dragged slower: speed x clamp(refKg / mass, 0.5, 1) (Bohemeth's Chain Grab). */
    readonly refKg?: number;
    /** What the caster does the moment the target arrives: a punch with this payload (Chain Grab's finishing blow). */
    readonly followUp?: AbilityPayload;
    /** Seconds the caster holds the arrived target while the blow is drawn (Jerat Rawa's knee comes up first), then the follow-up lands. 0/absent: at once. */
    readonly followWindupS?: number;
  };
}

/**
 * Distance-based damage (owner, 11/11/2026, Fire Beam and Eruption): full damage within
 * `fullWithinM` of the source, easing down linearly to `minFactor` of it at the ability's reach.
 * Knockback eases the same way (but never below half). Bounded both ways, so point-blank hits
 * are never more than the listed damage and edge hits never less than `minFactor` of it.
 */
export interface DamageFalloff {
  readonly fullWithinM: number;
  readonly minFactor: number;
}

/** 0..1 damage factor at `distanceM` from the source, for an ability reaching `reachM`. */
export function falloffFactor(distanceM: number, falloff: DamageFalloff | undefined, reachM: number): number {
  if (!falloff) return 1;
  const span = Math.max(1e-6, reachM - falloff.fullWithinM);
  const t = Math.min(1, Math.max(0, (distanceM - falloff.fullWithinM) / span));
  return 1 - (1 - falloff.minFactor) * t;
}

/** The payload as it lands at this distance (damage and knockback scaled by its falloff). */
export function payloadAt(payload: AbilityPayload, distanceM: number, reachM: number): AbilityPayload {
  if (!payload.falloff) return payload;
  const k = falloffFactor(distanceM, payload.falloff, reachM);
  return {
    ...payload,
    damage: Math.round(payload.damage * k),
    knockbackMps: payload.knockbackMps * (0.5 + 0.5 * k),
    ...(payload.stunS ? { stunS: payload.stunS * (0.5 + 0.5 * k) } : {}),
  };
}

/** The damage factor of a payload's finishing bonus against a target with `hpFraction` (0..1) of its health left (1 = none). */
export function finisherFactor(payload: AbilityPayload, hpFraction: number): number {
  const f = payload.finisher;
  return f && hpFraction <= f.belowHp ? 1 + f.bonus : 1;
}

/**
 * A lingering cloud (Vexoris, TD-115): the ability's payload lands on each fighter inside it ONCE per cloud (a fighter
 * who stays, or leaves and returns, is not hit again), so a cloud can never apply poison every frame.
 */
export interface CloudSpec {
  readonly radiusM: number;
  readonly lifeS: number;
  /** Seconds before it starts to take effect (a trap arming); it is drawn from the start. */
  readonly armS?: number;
  /**
   * A landmine (Chemical Trap): the cloud lies dormant, drawn as a mine on the floor, until an enemy steps within
   * `triggerRadiusM` of it (after `armS`); then it bursts and the cloud begins. It is removed after `waitS` unused.
   */
  readonly mine?: {
    readonly triggerRadiusM: number;
    readonly waitS: number;
    readonly maxPerCaster: number;
    /**
     * A magnetic mine (Geargrind): while it lies armed it tugs loose metal props within `radiusM` toward itself, and
     * when it goes off every enemy it catches is dragged in and held `holdS` seconds before the burst lands.
     */
    readonly magnet?: { readonly radiusM: number; readonly pullStrength: number; readonly holdS: number };
  };
  /**
   * A choking fog (Plague Bloom): every enemy inside sees only `sightM`, is slowed to `speedFactor`, takes `chipDps`
   * damage per second and, after `stackAfterS` seconds inside, one stack of poison. The caster is immune and sees clearly.
   */
  readonly fog?: {
    readonly sightM: number;
    readonly speedFactor: number;
    readonly chipDps: number;
    readonly stackAfterS: number;
    /** Chip damage ramps with continuous exposure: x(1 + perS per second inside), up to `maxFactor`; leaving for `resetS` resets it. */
    readonly ramp?: { readonly perS: number; readonly maxFactor: number; readonly resetS: number };
    /**
     * A time snare (Chronos, owner 13/12/2026): instead of a fixed `speedFactor` the slow deepens the longer an enemy stays inside, from
     * normal to `minSpeedFactor` over `rampS`; at the end of the ramp it is frozen for `freezeS`, once per field. Leaving early lets it go.
     */
    readonly snare?: { readonly rampS: number; readonly minSpeedFactor: number; readonly freezeS: number };
  };
}

/** A cloud or hazard placed where the caster aims (within range, short of walls): Chemical Trap. */
export interface CloudDelivery extends CloudSpec {
  readonly type: 'cloud';
}

/** A shot that flies until it hits a fighter, a wall or solid furniture, or runs out of range. */
export interface ProjectileDelivery {
  readonly type: 'projectile';
  /**
   * Siege Protocol (Geargrind, owner 14/12/2026): the aim stays free while the ability charges. It turns toward where the player points (the stick, a
   * swipe, the cursor, or the AI's target) at up to `turnRadPerS`, a trajectory line shows where the single shot will go, and the shot leaves along that line
   * when the charge ends. Once it is released the aim can no longer change.
   */
  readonly chargeAim?: { readonly turnRadPerS: number };
  /** Shatters into a cloud where it lands (Toxic Jar). */
  readonly cloud?: CloudSpec;
  readonly speedMps: number;
  readonly radiusM: number;
  readonly maxRangeM: number;
  /**
   * A thrown axe that comes back (Kahrok's Returning Tomahawk): when it hits something, or reaches the end of its range, it turns and flies back to the
   * caster, and a fighter it meets on the way back is hit again for `returnFactor` of the damage. It ends on a second hit, or when it reaches the caster.
   */
  readonly returning?: {
    readonly returnFactor: number;
    /**
     * A boomerang (Kahrok's Sharp Boomerang, owner 21/12/2026): it comes back only from a clean flight. If it hits a fighter (blocked or not) or an enemy's
     * blow knocks it out of the air, it is gone and the ability's full cooldown runs; if it reaches the end of its range untouched it flies back, and once
     * caught the ability is ready again after `catchCooldownS`.
     */
    readonly cleanOnly?: { readonly catchCooldownS: number };
  };
  /**
   * Sweet Kiss (Crazella): a shot that finds its target turns into a horned heart that clings to it, and exactly `fuseS` seconds later it bursts,
   * whatever the target does meanwhile (it cannot be shaken off, and the burst cannot be dodged). It hurts the clinging target with `blast` and every
   * other enemy within `radiusM` of it for `blast.damage` as well.
   */
  readonly heart?: { readonly fuseS: number; readonly radiusM: number; readonly blast: AbilityPayload };
  /**
   * A tornado (Aerion's Tornado Surge): on contact the target takes the payload's contact hit, is swept up `liftM` over
   * `liftS` seconds, and the tornado disappears; the target then falls and takes `fallDamage`.
   */
  readonly lift?: { readonly liftS: number; readonly liftM: number; readonly fallDamage: number };
  /** Shard Volley: `count` shots leave at once, spread evenly across `spreadRad` radians round the aim. */
  readonly fan?: { readonly count: number; readonly spreadRad: number };
  /**
   * Arc Lash (Voltar): on contact the caster turns to lightning and streaks straight through the target, emerging `exitM` behind it
   * (never through a wall: the nearest free spot is used).
   */
  readonly passThrough?: { readonly exitM: number };
  /**
   * Gunsmith: instead of one shot, `count` shots, one every `gapS` seconds, each re-aimed at the nearest enemy (or, with `aimable`, along the
   * aim the player steers while it lasts), alternating between the two hands. The last is `finalFactor` times stronger. `jitterRad` is the
   * random scatter of each shot.
   */
  /**
   * Where the gun's muzzle really is (owner, 26/11/2026): every shot (and its flash) starts `heightM` above the floor and `reachM` out along the
   * aim on screen, so bullets leave the barrel instead of an empty point in front of the body.
   */
  readonly muzzle?: { readonly heightM: number; readonly reachM: number };
  /** Gust Impact (Aerion): the impact event carries the direction the shot was travelling, so the effect can stretch along it. */
  readonly impactDir?: boolean;
  /**
   * Chrono Slash (owner, 13/12/2026): after the first slash, `count` delayed copies follow, one every `gapS` seconds. Each leaves the caster's
   * starting spot shifted `offsetM` to alternating sides and flies at the aim turned `angleRad` back across it, so the copies strike from different
   * angles. Every copy is its own shot with its own hit, at `damageFactor` of the payload.
   */
  readonly delayed?: {
    readonly count: number;
    readonly gapS: number;
    readonly offsetM: number;
    readonly angleRad: number;
    readonly damageFactor: number;
  };
  readonly burst?: {
    readonly count: number;
    readonly gapS: number;
    readonly jitterRad?: number;
    readonly finalFactor?: number;
    readonly aimable?: boolean;
    /** Every shot after the first flies this many times faster (Kamaw's Double Pounce: the second throw is the quicker). */
    readonly laterSpeedFactor?: number;
    /** Repulsion Blaster (Geargrind): the last shot knocks the target down instead of a flinch. */
    readonly finalHeavy?: boolean;
    /** Repulsion Blaster: every shot throws the caster back this fast (m/s) against the aim, so the blasts visibly kick. */
    readonly recoilMps?: number;
    /** Repulsion Blaster: each shot leaves from its own palm, this far to the side of the aim (alternating), metres. */
    readonly palmSpreadM?: number;
    /** Each shot's own release sound (Repulsion Blaster: three distinct blasts); the ability's release sound when absent. */
    readonly shotSfx?: readonly string[];
  };
  /**
   * Thrown on a curve (Kamaw's chained sickle, owner 26/11/2026): the flight bends sideways through this many radians in total, so it swings
   * round in a horizontal arc and still arrives at the enemy it was thrown at (or the end of its range).
   */
  readonly arcRad?: number;
  /** Ricochet Shot: the bullet bounces off walls and furniture this many times before it ends. */
  readonly bounces?: number;
  /**
   * A charged shot (Charged Cataclysm): `castS` is the full charge. Pressing the button again after `minS` lets it go early; its damage, size and blast then
   * run from `minFactor` of full up to full with the time charged.
   */
  readonly holdCharge?: {
    readonly minS: number;
    readonly minFactor: number;
    /** An AI caster lets it go early once its foe is this close (metres). */
    readonly aiReleaseWithinM: number;
  };
  /** Explosive Rounds: on impact (a fighter or a wall) it bursts for `damageFactor` of its damage on everyone within `radiusM`. */
  readonly explode?: { readonly radiusM: number; readonly damageFactor: number; readonly knockbackMps: number };
  /** Tactical Roll: the caster also rolls `distanceM` at `speedMps` along his movement direction, untouchable for `invulnerableS`, firing as he goes. */
  readonly roll?: { readonly distanceM: number; readonly speedMps: number; readonly invulnerableS: number };
}

/** The caster rushes forward, hitting fighters in the way, optionally leaving a burning trail. */
export interface DashDelivery {
  readonly type: 'dash';
  readonly distanceM: number;
  readonly speedMps: number;
  readonly hitRadiusM: number;
  readonly trail?: { readonly lifeS: number; readonly radiusM: number; readonly burn: Burn };
  /**
   * A body charge (Rampage Charge, owner 12/11/2026): it stops dead on the first fighter it hits
   * or when it slams into something that does not give (a wall), with a collision burst of this
   * radius (2 m or more also shakes the screen). Absent = the dash passes through.
   */
  readonly collision?: { readonly radiusM: number };
  /**
   * Keeps charging in a straight line until something stops it (owner, 12/11/2026: "continue
   * travelling in a straight line until he hits a wall"): `distanceM` is then only a safety
   * limit. Furniture and breakable wall sections in the way are smashed and the charge runs on;
   * a solid wall (or the first enemy, with `collision`) stops it.
   */
  readonly untilBlocked?: boolean;
  /** One Cut: the dash itself hits nothing; on reaching an enemy (or its end) one horizontal cut lands over this reach and width. */
  readonly finishSlash?: { readonly reachM: number; readonly radiusM: number };
  /** The path bows to one side: it sets off this far off its line (radians) and bends back by as much, so it still arrives where it was aimed. */
  readonly arcRad?: number;
  /** A finishing cut that meets nobody leaves the caster over-reached and open for this long, seconds. */
  readonly whiffS?: number;
  /** Dashes directly away from where the caster aims (Vapour Step). */
  readonly backwards?: boolean;
  /** Leaves this cloud at the starting position (Vapour Step's mist); a dash with no hit radius hits nobody on the way. */
  readonly leavesCloud?: CloudSpec;
  /**
   * Leaves harmless afterimages along the path (Chronos's Afterimage): one every `spacingM` metres travelled, each lasting
   * `lifeS`. They deal no damage, cannot be hurt, and enemy shots that reach one are spent on it.
   */
  readonly afterimages?: { readonly spacingM: number; readonly lifeS: number };
  /**
   * A stationary temporal clone (Chronos's Afterimage, owner 13/12/2026): a harmless decoy stays where the dash began for `lifeS` seconds, repeating
   * his last blow as a pale arc. It cannot be hurt, deals no damage, and is gone when its time is up.
   */
  readonly clone?: { readonly lifeS: number };
  /**
   * Crystal Slide (Prismor): a glowing crystal trail lies under the path for `trailLifeS`, and where the slide stops crystal
   * thorns erupt after a short `warnS` warning: a blast of `radiusM` that deals `payload`.
   */
  readonly slide?: {
    readonly trailLifeS: number;
    readonly thorns: { readonly radiusM: number; readonly warnS: number; readonly payload: AbilityPayload };
  };
}

/**
 * A lobbed grenade (Vexoris): it flies in a curved arc to where the caster aims (short of walls). Passing through an
 * enemy it sticks to them and goes off `stickFuseS` later; otherwise it lands and goes off `fuseS` after landing. The
 * blast hits every enemy within `blastRadiusM` once with the payload (distance falloff applies) and never the caster.
 */
export interface GrenadeDelivery {
  readonly type: 'grenade';
  readonly speedMps: number;
  /** Peak height of the arc above the straight line, metres. */
  readonly arcHeightM: number;
  /** How close to an enemy's body it must pass in flight to stick to them. */
  readonly stickRadiusM: number;
  readonly stickFuseS: number;
  readonly fuseS: number;
  readonly blastRadiusM: number;
}

/** A ring around the caster: telegraphed on the floor first (REQ-ABL-6), then it erupts. */
export interface NovaDelivery {
  readonly type: 'nova';
  readonly radiusM: number;
  readonly telegraphS: number;
  /**
   * Roots (Rawa's Raja Paya, Addendum 5): the ring is planted where it was cast and the root front spreads from its centre, r(t) = radius x age / warning.
   * An enemy the front reaches is gripped: it moves at only `speedFactor` of its speed (and takes `chipDps` damage per second) until the blast lands,
   * and only gripped enemies are hit by that blast.
   */
  readonly roots?: { readonly speedFactor: number; readonly chipDps: number };
  /**
   * The caster's body swells over the warning to this multiple of its size (Gutrot's Flesh Explosion) and drops back when the blast lands. Presentation only:
   * the hit body never changes.
   */
  readonly swell?: number;
  /**
   * Erupts where the caster aims (the soft-locked target, within `aimRangeM`, short of walls)
   * instead of around the caster (Death Eruption, owner 12/11/2026).
   */
  readonly atTarget?: boolean;
  /**
   * Thunder Clap (Bohemeth): every enemy within `rangeM` that is in the middle of a charge (a dash) is stopped dead and staggered for
   * `staggerS`, even from beyond the ring's own radius. Only charges are stopped; nothing else is cancelled.
   */
  readonly interruptsCharges?: { readonly rangeM: number; readonly staggerS: number };
  /**
   * Shots loosed while the warning builds (Psion's Mindstorm: objects float up, then fly at his enemies): `count`
   * shots between half a second in and the end, each at an enemy inside the ring (or outward if none), carrying
   * `payload`. The ring's own blast at the end is the ability's payload.
   */
  readonly volley?: {
    readonly count: number;
    readonly payload: AbilityPayload;
    readonly speedMps: number;
    readonly radiusM: number;
    readonly maxRangeM: number;
    readonly muzzle?: { readonly heightM: number; readonly reachM: number };
  };
}

/**
 * Raise summoned minions (Undead Army, owner 12/11/2026): `count` of the character `character`
 * appear around the caster, fight for its side under their own AI for `lifeS`, then crumble.
 * Never more than `maxAlive` of the caster's summons at once (the oldest crumble first); they
 * never appear inside walls or furniture.
 */
/** How one of the Spiritual Monk's jade spirits fights (`spirit-minds.ts`). */
export type SpiritSpec =
  | {
      /** The Jade Monkey King: goes after the nearest enemy, whirls his staff to turn some blows, vaults in from `vaultFromM` away and strikes from up to `reachToM`. */
      readonly kind: 'king';
      readonly sightM: number;
      readonly vaultFromM: number;
      readonly reachToM: number;
      readonly heavyShare: number;
      readonly guardChance: number;
      readonly guardS: number;
      readonly guardEveryS: number;
      /** At least this long between two of his own abilities. */
      readonly techniqueRestS: number;
      /**
       * The button again while he stands sends him the way the monk faces: at the enemy within `rangeM` nearest that line and inside `coneRad` of it, or to
       * the floor `aheadM` out. He keeps to it for `holdS`; it can be given again after `everyS`.
       */
      readonly order: {
        readonly rangeM: number;
        readonly coneRad: number;
        readonly aheadM: number;
        readonly holdS: number;
        readonly everyS: number;
      };
    }
  | {
      /** The Guardian: stands `standM` from the monk toward the nearest threat, shields up, and shoves away whoever comes within `bashM`. */
      readonly kind: 'bodyguard';
      readonly watchM: number;
      readonly standM: number;
      readonly bashM: number;
      readonly bashRestS: number;
      /** A close blow at the monk from its side lands on its shields instead when it is within this of him, at most once every `coverRestS`. */
      readonly coverM: number;
      readonly coverRestS: number;
    }
  | {
      /** The Celestial Guardian: untouchable; drifts to the nearest enemy and strikes these blows of its own kit in turn, then leaves. */
      readonly kind: 'avatar';
      readonly riseS: number;
      readonly driftMps: number;
      readonly leaveS: number;
      readonly blows: readonly { readonly slot: AbilitySlot; readonly fromM: number }[];
    };

export interface SummonSpec {
  readonly spirit?: SpiritSpec;
  /** The caster's own barrier is reinforced as it is called (`Ward.reinforce`). */
  readonly ward?: WardReinforcement;
  readonly character: string;
  /**
   * Instead of `character`, one of these is picked at random each cast and stays fixed for that summon (Inkmaster's
   * Ink Clone: a sword clone or a bow clone).
   */
  readonly variants?: readonly string[];
  /**
   * Instead of a fixed list, one playable fighter drawn at random from the whole roster each cast (Crazella's Ex Boyfriend, owner 11/12/2026): any fighter
   * but the summoner's own, with its real model, moves and abilities. A fighter added to the roster later is drawn automatically.
   */
  readonly fromRoster?: boolean;
  readonly count: number;
  /** Seconds before they crumble; null = they stay until killed (owner, 12/11/2026). */
  readonly lifeS: number | null;
  readonly maxAlive: number;
  /** Where they rise: around the caster (default), one each side of it, or in a fan in front of the nearest enemy, 2.6–3.6 m off. */
  readonly near?: 'caster' | 'sides' | 'enemy' | 'random';
  /** With `near: 'enemy'`: they rise at least this far from one another, in a wider fan, and keep off each other's heels as they fight (Undead Army). */
  readonly apartM?: number;
  /** Who each one is, in turn (two warriors that do not look alike); absent, they are all `character`. */
  readonly squad?: readonly string[];
  /**
   * Kahrok's Tribal Spear Warriors (TD-392): they fade in, hold their spear's length from their mark, come at it from different sides and rest between
   * pokes. Now and then a poke that lands shoves the target a little, without a flinch. They go the moment their summoner falls or the fight ends.
   */
  readonly spear?: {
    readonly restS: number;
    readonly shoveChance: number;
    readonly shoveMps: number;
    readonly shoveS: number;
  };
  /** Counts against its own cap, apart from other minions of the same fighter (Soul Drain's skeletons). */
  readonly tag?: string;
  /** They stay even if the summoner falls. */
  readonly persistent?: boolean;
  /**
   * Magix's rabbit: it hops at the nearest enemy and, within `armRangeM` of it, a fuse of `fuseS` begins; at the end (or the moment anything
   *    * hits it) it bursts in confetti, hurting and pushing everyone within `radiusM`; a hit that knocks it out first defuses it (a harmless pop).
   */
  readonly rabbit?: {
    readonly fuseS: number;
    readonly armRangeM: number;
    readonly radiusM: number;
    readonly damage: number;
    readonly knockbackMps: number;
    readonly hopSpeedMps: number;
  };
  /** Seconds the summoner spends drawing them before they appear (Ink Clone: a stick figure is brushed on the floor, then it rises). */
  readonly drawS?: number;
  /**
   * Gutrot's Ripper Pouncer (owner, 10/12/2026): the minion crouches for `crouchS`, then pounces at its target (it covers `leapRangeM` over `leapS`) and
   * tackles it (`tackle`), then bites for `bite` while it clings on for `biteS`, rests for `restS` and goes again, up to `maxPounces` times before it
   * simply fights on. Its time (`lifeS`) is its own and never reset by any of this.
   */
  /**
   * Gutrot's Half Dead (owner, 11/12/2026): the minion is a zombie's upper body, thrown at the nearest enemy (it covers `flightRangeM` over `flightS`; touching
   * an enemy on the way lands `hit` and clings on at once). One that lands without touching anyone crawls at the nearest enemy for `crawlS`, and clings on
   * if it gets within `reachM`; if it never does, it dies and fades. Clinging lasts `attachS`: the victim cannot walk, jump or dodge, and the zombie bites it
   * for `bite` every `biteEveryS`.
   */
  readonly crawl?: {
    readonly flightRangeM: number;
    readonly flightS: number;
    readonly crawlS: number;
    readonly attachS: number;
    readonly biteEveryS: number;
    readonly reachM: number;
    readonly hit: AbilityPayload;
    readonly bite: AbilityPayload;
  };
  readonly pounce?: {
    readonly crouchS: number;
    readonly leapRangeM: number;
    readonly leapS: number;
    readonly biteS: number;
    readonly restS: number;
    readonly maxPounces: number;
    readonly tackle: AbilityPayload;
    readonly bite: AbilityPayload;
  };
}

/**
 * Teleport (Necro, owner 12/11/2026): the caster vanishes and reappears at the chosen spot, within
 * `maxRangeM`, anywhere on the map that a body can stand (never inside walls or furniture). The
 * spot is picked by the player: on desktop press the ability, then left click the destination; on
 * touch tap the ability button, then tap the destination.
 */
export interface TeleportDelivery {
  readonly type: 'teleport';
  readonly maxRangeM: number;
  /** How fast WASD or the joystick moves the destination while aiming (owner, 12/11/2026). */
  readonly aimSpeedMps?: number;
  /**
   * Not aimed: the caster reappears this far beyond the nearest enemy within range, on its far
   * side, facing it (Shroud's "Behind You"). Nobody in range: it fizzles.
   */
  readonly behindTargetM?: number;
  /**
   * Not aimed: the caster blinks this far away from the nearest enemy to make distance, turning
   * aside from walls in the way (first used by Shroud's former Shadow Escape, 12/11/2026).
   */
  readonly retreatM?: number;
  /**
   * Flashstep (Voltar), with `behindTargetM`: the caster streaks THROUGH the nearest enemy (never through a wall or furniture: it stops
   * short of one and the punch is lost), leaves an afterimage at the start for `lifeS`, reappears behind them and punches with the payload.
   * While the caster's buff has `flashChain`, up to `chainMax` more flashes follow, 0.25 s apart.
   */
  readonly flash?: { readonly lifeS: number; readonly chainMax: number };
}

/**
 * Rewind Time (Chronos): a blow straight ahead, and from then on the caster's start position is remembered and every
 * point of damage he really receives from an enemy (hit points actually removed, never attempted damage) is added up for
 * `durationS` seconds. Then time runs back: he returns to where he started and recovers `healFactor` of that total.
 */
export interface RewindTimeDelivery {
  readonly type: 'rewindTime';
  readonly durationS: number;
  readonly healFactor: number;
  readonly reachM: number;
  readonly radiusM: number;
}

/**
 * Age Acceleration (Chronos): the nearest enemy within `rangeM` is aged: for the payload's `aging` duration it takes
 * damage over time and has its defence cut. The ability is the spell itself; the payload's own damage is the first blow.
 */
export interface AgeDelivery {
  readonly type: 'age';
  readonly rangeM: number;
}

/**
 * Time Stop (Chronos's ultimate): the whole arena stops for `durationS` seconds except the caster. Everything else is held:
 * fighters, their cooldown and ultimate timers, projectiles, furniture, doors, walls and physics. Blows struck meanwhile
 * are not applied but recorded, and when time resumes they all take effect at once.
 */
export interface TimeStopDelivery {
  readonly type: 'timeStop';
  readonly durationS: number;
}

export interface SummonDelivery extends SummonSpec {
  readonly type: 'summon';
}

/** The caster leaps to the target spot (telegraphed while airborne) and slams down in an area. */
/** The range, air time and height a leap really has: its empowered form while the caster's buff allows it. */
export function leapForm(d: LeapDelivery, empowered: boolean): { maxRangeM: number; airS: number; peakM: number } {
  const e = empowered ? d.empowered : undefined;
  return { maxRangeM: e?.maxRangeM ?? d.maxRangeM, airS: e?.airS ?? d.airS, peakM: e?.peakM ?? d.peakM };
}

export interface LeapDelivery {
  readonly type: 'leap';
  readonly maxRangeM: number;
  readonly airS: number;
  readonly peakM: number;
  readonly radiusM: number;
  /** How fast WASD or the joystick moves the landing spot while aiming (owner, 12/11/2026). */
  readonly aimSpeedMps?: number;
  /**
   * Gravehook Launch (Sickle Wielder): a sickle is first thrown at the ground up to `throwRangeM` ahead and must embed (a wall or furniture in the way
   * shortens the throw to the last clear floor before it: no teleport); `embedS` later a tether pulls him up and across in the leap, to land with the slice.
   */
  readonly anchor?: {
    readonly throwRangeM: number;
    readonly embedS: number;
    /** The hook is thrown this far past the aimed spot, so it bites into the ground beyond the enemy (Kamaw's Reaper Hook). */
    readonly pastM?: number;
  };
  /**
   * The form it takes while the caster's buff `empowersLeap` (Bohemeth's ultimate): it carries him further, hits harder
   * (`damageFactor`) and lands with its own, hotter look, but keeps the same landing radius.
   */
  readonly empowered?: {
    readonly maxRangeM: number;
    readonly airS: number;
    readonly peakM: number;
    readonly damageFactor: number;
    readonly vfx: string;
    readonly look: MagicLook;
  };
  /**
   * Fly and dive instead of jump and slam (Aerion's Sky Dive): a long diagonal climb toward the spot, then a stoop
   * almost straight down onto it.
   */
  readonly swoop?: boolean;
  /**
   * Hailing Light (Aerion's ultimate, Addendum 4): he rises where he stands (no travel, no landing blast, nothing he can steer) while `count` bolts of light fall,
   * one after another between `fromS` and `untilS` into the leap, each at a random spot inside the circle of `radiusM` round the aimed point. A bolt takes `fallS`
   * to arrive and then strikes a circle of `impactRadiusM`; it hurts only fighters inside that circle AND inside the big circle at that moment, so a fighter who
   * walked out in time, or was never inside, is never hurt. Each bolt carries `payload`.
   */
  readonly hail?: {
    readonly count: number;
    readonly fromS: number;
    readonly untilS: number;
    readonly fallS: number;
    readonly impactRadiusM: number;
    /** The share (0 to 1) of bolts called down on where an enemy inside the circle stands when the bolt appears, round by round; the rest fall at random. Each is still shown first and can be walked out of. */
    readonly seekShare?: number;
    readonly payload: AbilityPayload;
  };
  /**
   * Shots loosed while the caster hangs in the air (Celestial Tempest, the earlier Aerion ultimate): `count` volleys between `fromS` and
   * `untilS` into the leap, each of `blades` shots fanned round the caster, sweeping round by `sweepRad` over the
   * whole volley so the storm crosses the battlefield. Each shot carries `payload`.
   */
  readonly volley?: {
    readonly count: number;
    readonly fromS: number;
    readonly untilS: number;
    readonly blades: number;
    readonly sweepRad: number;
    readonly payload: AbilityPayload;
    readonly speedMps: number;
    readonly radiusM: number;
    readonly maxRangeM: number;
  };
}

/**
 * A continuous beam from the caster's hands (Fire Beam, owner 11/11/2026): it fires straight
 * ahead for `durationS` (the caster is rooted), stopped short by walls, doors and furniture,
 * and every `tickS` hits each fighter within `widthM / 2` of it with the payload (scaled by
 * distance if the payload has a falloff).
 */
export interface BeamDelivery {
  readonly type: 'beam';
  /**
   * A scream (Reson's Sonic Boom, Inferno's Fire Beam): no tick stuns or interrupts the target (owner,
   * 25/11/2026), so it can keep walking; the beam only hurts, and pushes where its knockback says so.
   */
  readonly scream?: boolean;
  readonly rangeM: number;
  readonly widthM: number;
  readonly durationS: number;
  readonly tickS: number;
  /**
   * Steering (owner, 12/11/2026): while the beam pours, it turns toward where the caster
   * steers it (the mouse on desktop, a swipe on touch) at up to this rate, radians per second.
   * Absent or 0 = it fires straight ahead.
   */
  readonly turnRadPerS?: number;
  /**
   * Damage build-up (owner, 12/11/2026): after `afterS` of unbroken contact with a fighter, each
   * tick on them is multiplied by `startFactor`, growing by `perS` each further second up to
   * `maxFactor`. Losing contact for a single tick resets it.
   */
  readonly ramp?: {
    readonly afterS: number;
    readonly startFactor: number;
    readonly perS: number;
    readonly maxFactor: number;
  };
  /**
   * Wet floor (Aquaris's Water Cannon, owner 16/12/2026): the floor along the stream stays wet for `durationS` after the last tick that soaked it. A
   * fighter running over it (faster than `runMps`) has a `slipChance` of falling, rolled once every `rollEveryS` of running on wet floor (and at the first
   * step onto it). The fall is a plain knockdown: no damage, no push, and a guard cannot stop it.
   */
  readonly wetFloor?: {
    readonly durationS: number;
    readonly radiusM: number;
    readonly slipChance: number;
    readonly rollEveryS: number;
    readonly runMps: number;
  };
}

/** The damage factor a beam's build-up gives after `contactS` of unbroken contact. */
export function beamRampFactor(ramp: BeamDelivery['ramp'], contactS: number): number {
  if (!ramp || contactS < ramp.afterS) return 1;
  return Math.min(ramp.maxFactor, ramp.startFactor + (contactS - ramp.afterS) * ramp.perS);
}

/**
 * A knife assault (Shroud, owner 13/11/2026): he rushes at the nearest enemy within the ability's
 * range, stopping at knife's reach, then stabs `stabs` times, `stabIntervalS` apart: each stab is
 * a real hit with the payload (direct damage, bleeding, a flinch), with its own knife motion and
 * blood. With `retreat`, he then springs straight back, away from the enemy (Bloodfade).
 */
/**
 * Illusion Surgery (TD-381): `count` false images of the caster loose in the arena for `durationS`. They never hurt anyone; an enemy's blow that reaches
 * one stuns the striker for `stunS`. The ability's button then trades the caster's place with one of them, at most once every `swapCdS`.
 */
export interface IllusionDelivery {
  readonly type: 'illusion';
  readonly count: number;
  readonly durationS: number;
  readonly stunS: number;
  readonly swapCdS: number;
}

/**
 * Infinite Drop (TD-390): a portal under the opponent and one above; every enemy still on the floor portal after `openS`, or who steps in while it runs, sinks into it and falls out of
 * the upper one `loops` times, ever faster, then the floor portal shuts and they hit the ground.
 */
export interface RiftDropDelivery {
  readonly type: 'riftDrop';
  readonly rangeM: number;
  readonly openS: number;
  readonly radiusM: number;
  readonly loops: number;
  /** How fast the first and the last fall go, in loops a second; the speed rises evenly in between. */
  readonly firstLoopsPerS: number;
  readonly lastLoopsPerS: number;
  readonly heightM: number;
  readonly landing: AbilityPayload;
}

/**
 * Rift Emergence (TD-390): he drops into a portal at his feet, out of the fight and untouchable for `durationS` while the player moves the exit, then
 * comes out of it with an uppercut (the ability's payload), or a punch in the back when the exit is behind the opponent.
 */
export interface RiftEmergeDelivery {
  readonly type: 'riftEmerge';
  readonly enterS: number;
  readonly durationS: number;
  /** How fast the exit portal is steered, metres a second. */
  readonly portalMps: number;
  /** How far round the exit portal the attack reaches. */
  readonly reachM: number;
  /** The uppercut throws them this high over this long. */
  readonly liftM: number;
  readonly liftS: number;
  readonly punch: AbilityPayload;
}

/** Dimensional Return (TD-383): a portal left where he stands, to step back to within `durationS`. */
export interface RiftHomeDelivery {
  readonly type: 'riftHome';
  readonly durationS: number;
}

/** Reverse Dimension (TD-383): he backs into a portal and comes out behind the opponent with a punch. */
export interface RiftReverseDelivery {
  readonly type: 'riftReverse';
  readonly rangeM: number;
  readonly backM: number;
  readonly walkS: number;
  readonly hiddenS: number;
  readonly behindM: number;
  readonly windupS: number;
  readonly reachM: number;
}

/** Dimensional Kick (TD-383): a kick that sends whoever it meets through a portal and out of another at speed. */
export interface RiftKickDelivery {
  readonly type: 'riftKick';
  readonly reachM: number;
  readonly throughS: number;
  readonly exitM: number;
  readonly launch: AbilityPayload;
}

/**
 * Dimensional Reflect (TD-383, reworked TD-459): a portal held open in front of him swallows enemy shots and beams and keeps them; after `holdS` a second
 * portal opens beside it and pours them out at the nearby enemies, each as it went in.
 */
export interface RiftMirrorDelivery {
  readonly type: 'riftMirror';
  /** How long the first portal gathers before the second may open. */
  readonly holdS: number;
  /** The second portal opens by now even if more keeps coming; with nothing caught, the first one shuts. */
  readonly durationS: number;
  readonly widthM: number;
  readonly aheadM: number;
  /** How far aside it hangs when he faces the viewer straight on, so that it does not hide him. */
  readonly clearM: number;
  /** Shots this close to the mouth are drawn in toward its middle. */
  readonly pullM: number;
  /** Between one shot out and the next (sooner when there are many). */
  readonly gapS: number;
  /** The enemies the second portal aims at stand within this of it. */
  readonly seekM: number;
}

export interface AssaultDelivery {
  readonly type: 'assault';
  readonly approachSpeedMps: number;
  /** The rush gives up after this long (nobody reached): the stabs still come, at the air. */
  readonly maxApproachS: number;
  readonly reachM: number;
  readonly radiusM: number;
  readonly stabs: number;
  readonly stabIntervalS: number;
  readonly retreat?: { readonly distanceM: number; readonly speedMps: number };
  /** A sound per stab (cycled), so each reads as its own blow; defaults to the impact sound. */
  readonly stabSfx?: readonly string[];
  /** The last stab's damage and knockback are this many times the others' (a finishing slash). Default 1. */
  readonly finalFactor?: number;
  /** The last stab lands with a look of its own (Overdrive Protocol's explosion). */
  readonly finalLook?: MagicLook;
  /** The last stab also stuns for this long (Critical Point). */
  readonly finalStunS?: number;
  /**
   * Voltage Rush (Voltar): before every blow he streaks to a different spot `radiusM` round the target (leaving an afterimage that lasts
   * `lifeS`), so the blows come from different directions.
   */
  readonly zigzag?: {
    readonly radiusM: number;
    readonly lifeS: number;
    /**
     * With more than one enemy about, the next blow goes to another enemy within this distance of the one just struck (the one struck fewest times first,
     * then the nearest); with none to chain to he keeps zigzagging round the same enemy.
     */
    readonly chainRadiusM?: number;
  };
}

/**
 * Death Mark (Shroud, owner 20/11/2026): the caster marks the nearest enemy and stalks it for `stalkS` seconds,
 * crouched and slowed to `moveFactor`. A hit on the caster, or an attack of its own, breaks the stalk. If it
 * holds, the caster's next landed attack deals `damageFactor` times its damage, then the mark is spent.
 */
export interface MarkDelivery {
  readonly type: 'mark';
  readonly stalkS: number;
  readonly damageFactor: number;
  /** Walking speed while stalking, as a fraction of normal. */
  readonly moveFactor: number;
}

/**
 * Lifts the nearest enemy in reach into the air without touching them (Psion's Floating Prison): they rise `liftM` over
 * `liftS`, hang helpless, then drift down over a short fall and take `fallDamage`. The same enemy cannot be lifted
 * again for `immuneS` after landing, so it can never be chained into a lock.
 */
export interface LiftDelivery {
  readonly type: 'lift';
  readonly reachM: number;
  readonly liftS: number;
  readonly liftM: number;
  readonly fallDamage: number;
  readonly immuneS: number;
}

/**
 * An extending rocket fist (Geargrind's Rocket Fist): the fist flies out along the aim over `outS`, hitting each enemy
 * it passes once, holds a moment at full reach, then retracts over `backS`. The caster stays where he stands.
 */
export interface FistDelivery {
  readonly type: 'fist';
  readonly reachM: number;
  readonly outS: number;
  readonly backS: number;
  readonly radiusM: number;
}

/**
 * A combat drone (Geargrind): it hovers beside the caster for `durationS` and fires `shot` at the nearest enemy within
 * `rangeM` every `intervalS`. It has `hp` of durability: enemy projectiles that hit it wear it down; at zero it falls.
 * Only `maxAlive` of the caster's drones exist at once (the oldest is recalled).
 */
export interface DroneDelivery {
  readonly type: 'drone';
  readonly durationS: number;
  readonly hp: number;
  readonly rangeM: number;
  readonly intervalS: number;
  readonly maxAlive: number;
  readonly shot: {
    readonly payload: AbilityPayload;
    readonly speedMps: number;
    readonly radiusM: number;
  };
}

/**
 * Laser Pylons (Geargrind's ultimate, owner 13/12/2026, reworked 14/12/2026): `count` attack pylons fall from the sky and stand near the middle of the arena
 * (never inside a wall or a piece of furniture, `spreadM` apart) for `durationS`. Each one charges for exactly `telegraphS` seconds, turning toward the nearest
 * opponent and glowing brighter, locks its line for the last `lockS` seconds (the only warning, a split second), then fires one very powerful laser along it.
 * The laser is stopped by nothing: it passes through walls, furniture and everyone on its line, hurting every opponent it crosses with the payload.
 * A pylon has `hp` durability: enemy shots and blows wear it down, and a destroyed pylon stops firing. A recast replaces the set; they fold away when the
 * time is up and vanish at once if the caster falls.
 */
export interface PylonsDelivery {
  readonly type: 'pylons';
  readonly durationS: number;
  readonly count: number;
  readonly hp: number;
  /** How long a pylon takes to fall from the sky, seconds. */
  readonly dropS: number;
  /** How far apart the pylons stand (a decent gap, not far), metres. */
  readonly spreadM: number;
  /** The free room a pylon needs round its foot, metres. */
  readonly clearM: number;
  /** How far a pylon looks for an opponent, metres. */
  readonly rangeM: number;
  /** The rest after a laser before the pylon starts charging again, and the delay before the second pylon's first charge, seconds. */
  readonly intervalS: number;
  readonly staggerS: number;
  /** How long one charge takes (exactly this, then it fires), and how much of its end the line is locked and shown for (the dodge window), seconds. */
  readonly telegraphS: number;
  readonly lockS: number;
  /** How long the laser itself stays lit, seconds. */
  readonly beamS: number;
  readonly widthM: number;
  /** How far the line runs, metres: the whole arena. */
  readonly lineM: number;
}

/**
 * A telekinetic shield round the caster (Psion's Psychic Barrier): it absorbs up to `hp` damage and lasts `durationS`.
 * When it is spent or runs out it breaks into floating fragments.
 */
export interface BarrierDelivery {
  readonly type: 'barrier';
  readonly hp: number;
  readonly durationS: number;
  /** Share of the damage it absorbs that is thrown back at the attacker (Reson's Harmonic Shield). */
  readonly reflect?: number;
}

/**
 * Crystal Arsenal (Prismor): his fists turn to crystal for `durationS` seconds, every punch heavy (src/data/abilities/crystal-arsenal.ts).
 * A hit does not end it; the time running out, a KO or another ability does.
 */
export interface ArsenalDelivery {
  readonly type: 'arsenal';
  readonly durationS: number;
  /** Which weapon grows and whose moveset takes over: Prismor's crystal swords (default) or Inkmaster's ink spear. */
  readonly weapon?: 'blades' | 'spear' | 'longsword' | 'reapers';
  /**
   * While Crystal Sovereign's armour is up, using this ability changes the weapon in his hands (dual swords <-> the two-handed longsword)
   * for the rest of the armour's time instead of growing a fresh pair (owner, 16/12/2026). The armour is never touched by the swap.
   */
  readonly swapsTo?: 'longsword';
}

/**
 * Crystal Wall (Prismor, owner 16/12/2026): a curved wall of crystal rises round the caster's front, `radiusM` out from a centre `behindM` behind
 * him and `spanRad` wide (an arc, not a straight slab), built of `segments` solid blocks `thicknessM` thick. It cannot be hurt, kicked, pushed or
 * broken, blocks every body, shot and ability that needs a clear line, and sinks away exactly `lifeS` seconds after it rose (it takes `riseS` to
 * come up fully).
 */
export interface CrystalWallDelivery {
  readonly type: 'crystalWall';
  readonly radiusM: number;
  readonly behindM: number;
  readonly spanRad: number;
  readonly segments: number;
  readonly thicknessM: number;
  readonly lifeS: number;
  readonly riseS: number;
}

/**
 * Leg trap (Crystal Prison v2, owner 21/11/2026; Prismor's Crystal Prison is gone (16/12/2026) and Rawa's Belit Akar now uses it, with vines): two crystal formations rise round both of the nearest enemy's legs, each with a
 * hole the leg passes through. For `reactS` seconds they only form; a target that is really off the floor (a jump, leap or
 * launch) in that window, or when they lock, is missed. Cosmetic hover counts as grounded. Once locked the legs are held for exactly
 * `holdS` seconds and nothing breaks them: no walking, jumping, dodging or movement abilities; other abilities and damage still work.
 */
export interface LegTrapDelivery {
  readonly type: 'legTrap';
  readonly rangeM: number;
  readonly reactS: number;
  readonly holdS: number;
  /** What closes round the legs: crystal formations (Prismor's, the default) or swamp vines (Rawa's Belit Akar). Presentation only. */
  readonly style?: 'crystal' | 'vines' | 'net';
}

/**
 * Telekinetic Toss (Psion): the nearest real prop within `rangeM` (any mass the props system carries) stays exactly where it is
 * until he takes hold of it. Then it rises straight up from its own spot to `heightM`, taking longer the heavier it is
 * (`riseS + riseSqrtS * sqrt(massKg)`, never more than `riseMaxS`; owner 25/11/2026) with a purple psychic glow beneath
 * it, and is thrown at his opponent as a real thrown body, `speedFactor` times a normal throw's speed and `powerFactor` times its
 * power. Damage and knockback come from its mass and speed through the throwing rules and land only on a real collision. Nothing in
 * reach: the cast is refused before stamina or cooldown is spent ('noObject').
 */
export interface TossDelivery {
  readonly type: 'toss';
  readonly rangeM: number;
  /** The quickest it ever rises (a weightless thing), seconds. */
  readonly riseS: number;
  /** Extra seconds per square root of the object's mass, kg. */
  readonly riseSqrtS: number;
  /** The longest any object takes to rise, seconds. */
  readonly riseMaxS: number;
  readonly heightM: number;
  readonly speedFactor: number;
  readonly powerFactor: number;
}

/**
 * Crystal Groundstrike (Prismor): he plants a hand and `count` separate eruption zones appear, each at its own random spot
 * within `spreadM` of the nearest enemy (or of him), kept inside the arena and apart from each other. Each shows a warning
 * for `warnS`, then erupts as its own blast with the ability's payload. `staggerS` delays each zone after the last.
 */
export interface EruptionsDelivery {
  readonly type: 'eruptions';
  readonly count: number;
  readonly radiusM: number;
  readonly warnS: number;
  readonly staggerS: number;
  readonly spreadM: number;
}

/**
 * A spinning attack on the spot (Aerion's Wind Blade): for `durationS`, every `tickS` seconds, each enemy within `radiusM`
 * takes the payload, pushed away from the caster. The caster's wings are the blades: the view spreads them and turns him.
 */
export interface WhirlDelivery {
  readonly type: 'whirl';
  readonly radiusM: number;
  readonly durationS: number;
  readonly tickS: number;
  /**
   * The caster spins across the floor under the player's own steering (Kamaw's Human Sickle Beyblade): he moves at this speed in whatever
   * direction the movement keys or stick hold (never locked on to anyone), eases to a stop when nothing is held, and cannot pass walls. The
   * ultimate button again ends it early.
   */
  readonly steered?: {
    readonly speedMps: number;
    readonly accelMps2: number;
    readonly spinTurnsPerS: number;
    readonly endS: number;
  };
}

/**
 * A timed run of blows, optionally while moving (Kamaw's Predator Rush and Crescent Execution). The caster drives along his steering (the player's
 * movement input, or the enemy for the AI) at `moveSpeedMps`, so a quarry that doubles back is still followed; each `hits` entry lands at its own
 * time, as a real hit on everything inside its shape (a cone in front, or a full circle round him), with the payload scaled by its factors.
 */
export interface FlurryHit {
  readonly atS: number;
  readonly shape: 'cone' | 'circle';
  readonly reachM: number;
  /** Half-angle of a cone, radians. */
  readonly halfArcRad?: number;
  readonly damageFactor: number;
  readonly knockbackFactor: number;
  /** Knocks down instead of a flinch. */
  readonly heavy?: boolean;
  /** The knockdown it causes ends face down. */
  readonly faceDown?: boolean;
  /** Throws the target into the air a little (a rising hook). */
  readonly lift?: { readonly liftS: number; readonly liftM: number; readonly fallDamage: number };
  /** A short forward leap with this blow, metres, at `moveSpeedMps` of the flurry's `leapSpeedMps`. */
  readonly leapM?: number;
  /**
   * Goliath's barrage: when an enemy is within `closeM` of the caster as this blow lands it is an uppercut instead (the payload scaled by its own factors,
   * the target thrown up with `lift`); with nobody that close it stays the plain punch.
   */
  readonly uppercut?: {
    readonly closeM: number;
    readonly damageFactor: number;
    readonly knockbackFactor: number;
    readonly lift: { readonly liftS: number; readonly liftM: number; readonly fallDamage: number };
  };
  /** The blow grows with every earlier blow of this flurry that landed: each adds these shares of its damage, shove and lift, and metres to its burst. */
  readonly finisher?: {
    readonly damagePerLanded: number;
    readonly knockbackPerLanded: number;
    readonly liftPerLanded: number;
    readonly radiusPerLandedM: number;
  };
  /**
   * Hurts but does not stagger or push (the blow's payload `noFlinch`): a long barrage of light blows must not stunlock its victim, who can still act between
   * them (the audit's Goliath v Goliath run held a fighter stunned for the whole eight seconds).
   */
  readonly noFlinch?: boolean;
  /** A harder impact for this blow than the ability's own (Pusaran Sabit's finishing slash). */
  readonly impact?: AbilityPayload['impact'];
  readonly sfx?: string;
}
export interface FlurryDelivery {
  readonly type: 'flurry';
  readonly durationS: number;
  /** 0 = in place. */
  readonly moveSpeedMps: number;
  /** Follows the movement input while it runs. */
  readonly steered?: boolean;
  /**
   * Turns to face the nearest enemy he can see (within `trackM`, default 6 m) while it runs, wherever that enemy stands, so the blows are thrown at it
   * and never at a stale direction (Goliath's ultimate, owner 04/12/2026). A blinded or darkened caster cannot find one and keeps the way he is steered.
   */
  readonly tracks?: { readonly trackM?: number };
  /**
   * With `tracks`: instead of travelling along the steering he runs straight at the enemy he is facing and stops once he is within this many metres of it (the
   * caster's and the enemy's radii aside), so the blows land on a moving opponent and he never runs past it (Rawa's Empat Tetak, owner 16/12/2026).
   */
  readonly closeInM?: number;
  /** Small footwork while it swings: the speed he shifts with the stick, or steps into a blow, once he is not running in. */
  readonly stepMps?: number;
  /**
   * Nothing the enemy does staggers, flinches, pushes or floors the caster while it runs (Goliath's ultimate): he still takes every point of
   * damage, so it is not invulnerability.
   */
  readonly unstoppable?: boolean;
  /**
   * Fights only when an enemy is this close (Goliath's ultimate, owner 03/12/2026): the blows wait (and the clock for them stops) while nobody is in
   * reach, and he walks only while the movement input is held, otherwise he stands in a boxer's guard instead of swinging at the air.
   */
  readonly engageM?: number;
  readonly leapSpeedMps?: number;
  /**
   * A travelling cartwheel (Stacey's Showstopper, owner 13/12/2026): she rolls along the way she faces (towards the enemy) at `moveSpeedMps` until `travelS`,
   * hit or miss, and recovers as from any ability when the flurry's `durationS` ends.
   */
  readonly cartwheel?: { readonly travelS: number };
  readonly hits: readonly FlurryHit[];
}

/**
 * Perfect Parry (Kenshiro): a defensive stance for `windowS` seconds. The first attack from the front that connects in
 * that window is deflected (no damage, the attacker is stunned) and the caster at once strikes back with the
 * ability's payload. The window is short and ends when it is spent; nothing parried can be spammed because the
 * stance only lasts as long as the window and the ability then cools down.
 */
export interface ParryDelivery {
  readonly type: 'parry';
  readonly windowS: number;
  /**
   * Perfect Parry (Kenshiro, owner 17/12/2026): only a physical blow (a melee strike that really connects) is deflected, never a shot, beam or
   * other ability fire, and the counter deals `counterFactor` times the damage of the blow that was deflected instead of a fixed amount.
   */
  readonly physicalOnly?: boolean;
  readonly counterFactor?: number;
  /** How long the attacker is stunned after the deflect. */
  readonly stunS: number;
  /**
   * Unbreakable Instinct (Goliath): the stance catches a physical melee punch from the front (never a kick, projectile or ability). The puncher's fist is
   * stopped and held for `holdS` without taking damage, then the caster answers with a counter punch worth `counterFactor` times the caught punch's
   * force, throwing the puncher back `counterKnockbackMps`. Anything else that connects in the window is taken as normal.
   */
  readonly catch?: {
    readonly holdS: number;
    readonly counterFactor: number;
    readonly counterKnockbackMps: number;
    /**
     * Unbreakable Instinct: after the hold, `strikes` quick punches (`strikeGapS` apart, sharing `strikeShare` of the counter's damage, each a small
     * knock) and then the throw (the rest of the damage with the full knockback). Absent: one counter punch.
     */
    readonly strikes?: number;
    readonly strikeGapS?: number;
    readonly strikeShare?: number;
  };
  /**
   * Static Break (Voltar): a reactive dodge. On cast he bursts `distanceM` along his movement direction at `speedMps`; a blow that
   * connects during the window (from any side) is avoided and he reappears behind the attacker for the counter.
   */
  readonly evade?: { readonly distanceM: number; readonly speedMps: number };
  /**
   * Tactical Counter (DX07): a counter aura. The first blow that connects from any side in the window is dodged automatically (no damage, no
   * stun on the attacker) and the caster answers with `shots` pistol rounds at the nearest enemy, `gapS` apart.
   */
  readonly answer?: {
    readonly shots: number;
    readonly gapS: number;
    readonly speedMps: number;
    readonly radiusM: number;
    readonly maxRangeM: number;
    readonly muzzle?: { readonly heightM: number; readonly reachM: number };
  };
}

/**
 * Final Judgement (Kenshiro's ultimate): he rushes the nearest enemy within `rangeM` and cuts `strikes` times, `strikeIntervalS`
 * apart, faster than the eye follows, none of which does anything yet. He then returns to where he began; after
 * `resolveDelayS` all the cuts land together as one blow (`payload.damage` per cut) through a finishing flash. He cannot
 * be hit from the rush until the blow lands.
 */
export interface JudgementDelivery {
  readonly type: 'judgement';
  readonly rangeM: number;
  readonly strikes: number;
  readonly strikeIntervalS: number;
  readonly resolveDelayS: number;
  /** Final Judgement (owner, 17/12/2026): every enemy within `rangeM` is rushed through, cut and finished, not only the nearest. */
  readonly multi?: boolean;
  /**
   * Lightning Execution (Voltar): instead of returning unseen, he reappears above the target as the strikes land and dives: a blast of
   * `radiusM` on the floor throws everyone in it `knockbackMps` away.
   */
  readonly dive?: { readonly radiusM: number; readonly knockbackMps: number };
}

/**
 * Shadow Step (Kenshiro, owner 17/12/2026): he dashes at the nearest enemy within `rangeM`, passes through to the far side and cuts across their back.
 * The dash slips under blows for `evadeS` only. If the enemy is below `executeBelowHp` of their maximum health when the cut connects it kills
 * outright; at or above it the cut is the ordinary payload.
 */
export interface ShadowStepDelivery {
  readonly type: 'shadowStep';
  readonly rangeM: number;
  readonly dashS: number;
  readonly speedMps: number;
  /** How far behind the enemy he comes out, metres, beyond its body. */
  readonly behindM: number;
  readonly evadeS: number;
  readonly executeBelowHp: number;
}

/** A close, heavy blow straight ahead at release (Crushing Strike): hits fighters, furniture and doors in reach. */
export interface StrikeDelivery {
  readonly type: 'strike';
  readonly reachM: number;
  readonly radiusM: number;
  /** Ink Slash: `extra` more blows follow the first, one every `gapS` seconds, each re-aimed at the nearest enemy; an interruption stops them. */
  readonly repeat?: { readonly extra: number; readonly gapS: number };
}

/**
 * A timed self-buff (Rampage Mode): faster movement and less damage taken for `durationS`. No
 * hit; the release is the activation (roar, shockwave look) and the aura lasts while it runs.
 */
/** Spirit Command: everything the caster has summoned that is still standing gets this buff. Refused while nothing is. */
export interface CommandDelivery {
  readonly type: 'command';
  readonly buff: Omit<BuffDelivery, 'type'>;
}

export interface BuffDelivery {
  readonly type: 'buff';
  /** Reinforces the caster's own barrier for as long as the buff lasts (Spiritual Sanctuary). */
  readonly ward?: { readonly layers: number; readonly regrowS: number };
  /** Water Vortex (Aquaris): shots, bolts and beams of ability fire cannot hurt him while it lasts (blows and bodies still can). */
  readonly shotWard?: boolean;
  readonly durationS: number;
  /** Multiplies movement speed (1.15 = 15% faster). */
  readonly speedFactor: number;
  /** Multiplies damage taken (0.85 = 15% more durable). */
  readonly damageTakenFactor: number;
  /**
   * Multiplies ALL outgoing damage (melee, heavy, abilities) while the buff is active, applied once per hit in `applyStrike` (Titan's Rampage Mode
   * +10 %, owner spec 5.5). It ends with the buff and never changes its timer.
   */
  readonly outgoingDamageFactor?: number;
  /** Flat damage added to every blow that does damage while it lasts, after the factors above. */
  readonly outgoingDamageBonus?: number;
  /** Dodges cover ground and come back this many times faster while it lasts (1.3 = 30% faster). */
  readonly dodgeFactor?: number;
  /** While it lasts every heavy attack that lands does this damage, in place of the move's own. */
  readonly heavyDamage?: number;
  /** The same for every tap attack. */
  readonly tapDamage?: number;
  /** Multiplies the damage of the caster's abilities while it lasts (Death's Dominion). */
  readonly abilityDamageFactor?: number;
  /** Multiplies how wide the caster's abilities reach (blast, beam, trail and hit radii) while it lasts (Blue Inferno: 1.1). */
  readonly abilityRadiusFactor?: number;
  /**
   * Mechanical Upgrade (Geargrind): shoulder launchers that last as long as the buff. Each has `hp` and takes `share` of the damage he takes
   * (the rest is his); every `intervalS` each living launcher fires a rocket at the nearest enemy within `rangeM`, marked on the ground for
   * `telegraphS` before it lands for the rocket's payload in `radiusM`.
   */
  readonly launchers?: {
    readonly count: number;
    readonly hp: number;
    readonly share: number;
    readonly intervalS: number;
    readonly rangeM: number;
    /** After a rocket is sent at someone, no further rocket is aimed at them for this long (so they can stand up and get away). */
    readonly foeRecoveryS: number;
    readonly rocket: { readonly payload: AbilityPayload; readonly radiusM: number; readonly telegraphS: number };
  };
  /** Raises minions as it begins (Death's Dominion's extra undead). */
  readonly summon?: SummonSpec;
  /** Berserker Awakening (Bohemeth): damage and attack speed bonuses by remaining health while it lasts, capped at +30% each (`berserk.ts`). */
  readonly hpScaling?: readonly BerserkTier[];
  /** Melee strikes play this much faster while it lasts (Hunting Frenzy: 1.4 = 40% faster). */
  readonly attackSpeedFactor?: number;
  /** Multiplies melee (knife) damage while it lasts. */
  readonly meleeDamageFactor?: number;
  /** Melee hits make the target bleed while it lasts. */
  readonly meleeBleed?: boolean;
  /** That wound also costs health: this much a second, for this long. */
  readonly meleeBleedDps?: number;
  readonly meleeBleedS?: number;
  /**
   * Shorter cooldowns for the caster's other abilities (Rampage Mode, owner 13/11/2026: 0.75 =
   * 25% shorter): cooldowns already running are cut at once, and new ones start shorter while it lasts.
   */
  readonly cooldownFactor?: number;
  /** Perfect Parry stances cast while this lasts are this much longer (Kenshiro's Focus Stance: 1.5). */
  readonly parryWindowFactor?: number;
  /**
   * Lights out (Hunting Frenzy, owner 12/11/2026): as it begins, every enemy's sight shrinks to
   * `visibleM` round itself for the buff's whole duration (everything further is almost black).
   */
  readonly darkensFoes?: { readonly visibleM: number };
  /** Shadow Realm (Zanei): every enemy in the arena is in this gloom for as long as the buff lasts. */
  readonly gloomsFoes?: GloomSpec;
  /**
   * Bat form (Vesper's Umbral Flight, owner 02/12/2026, TD-184; reworked 09/12/2026, Addendum 3.2 to 3.4): he is drawn `sizeFactor` times his normal
   * size, his normal abilities and blows are unavailable and the kit's `batKit` (Echolocation, Blood Sucker) takes over slots a1 and a2. One blow
   * that gets through ends it; otherwise it lasts exactly the buff's `durationS` (nothing refreshes or extends it).
   */
  readonly batForm?: { readonly sizeFactor: number };
  /** One of Mimic's animal forms: the kit's `forms` take over the ability buttons while it lasts, and no furniture is handled. */
  readonly beast?: BeastKind;
  /** The caster's body weight while it lasts, kg, and the share of a blow's push it takes (Mimic's animals). */
  readonly massKg?: number;
  readonly knockbackTaken?: number;
  readonly trait?: BeastTrait;
  /**
   * Vomit Spill (Gutrot, owner 10/12/2026): while the buff lasts, every blow an enemy lands on the caster makes him spit acid back at that enemy, in a
   * cone `rangeM` long and `coneRad` wide (the `payload`: direct damage, weakness, acid chip damage). The spit shows for `spitS`, and he spits no more
   * often than every `gapS`. No minion is raised.
   */
  readonly spitBack?: {
    readonly rangeM: number;
    readonly coneRad: number;
    readonly spitS: number;
    readonly gapS: number;
    readonly payload: AbilityPayload;
    /** How the acid looks where it lands (colours and splash). */
    readonly look?: MagicLook;
  };
  /** The caster is drawn with dark skin and blue flames while it lasts (Inferno's Blue Inferno). */
  readonly blueFlames?: boolean;
  /**
   * Crystal Sovereign (Prismor): a suit of crystal armour with its own pool of `armourHp` that takes the damage in place of his health,
   * for at most `armourS` seconds; it shatters only when the pool is empty or the time is up (the buff, the weapons and the armour run on their
   * own clocks). A two-handed crystal longsword is in his hands meanwhile (`meleeDamageFactor` is its edge).
   */
  readonly sovereign?: { readonly armourHp: number; readonly armourS: number };
  /**
   * Disappearing Act (Magix): the caster cannot be seen (the opponent loses track of him unless he is right on top of them; he sees
   * himself faintly). It ends, with the rest of the buff, the moment he lands any attack on an opponent (`endsOnHit`).
   */
  readonly invisible?: boolean;
  /** Multiplies the knockback of everything the caster hits while it lasts (Bohemeth's ultimate: heavier blows). */
  readonly knockbackFactor?: number;
  /** Object handling while it lasts: a heavier lift limit, a quicker heave, an easier carry and a harder throw (Bohemeth's ultimate). */
  readonly objects?: {
    readonly maxLiftKg?: number;
    readonly liftTimeFactor?: number;
    /** Added to the carrying speed factor (0..1), so heavy things slow him less. */
    readonly carrySpeedBonus?: number;
    readonly throwPowerFactor?: number;
  };
  /** The caster's leaps use their `empowered` form while it lasts (Bohemeth's Ground Smash). */
  readonly empowersLeap?: boolean;
  /** Flashstep may chain this many extra flashes while it lasts (Voltar's Overdrive). */
  readonly flashChain?: number;
  /** The caster crackles with lightning while it lasts (Voltar's Overdrive): electrified hands and feet. */
  readonly electrified?: boolean;
  /** All four fists burn (Bohemeth's Berserker Awakening): flames round the hands, fire trails on punches and hotter impacts. */
  readonly fireFists?: boolean;
  readonly endsOnHit?: boolean;
  /** Heals the caster this much health per second while it lasts (Ability Studio, owner 10/12/2026). Never revives a KO. */
  readonly healPerS?: number;
  /** Every spirit the caster has standing recovers this share of its full health over the buff (Spiritual Sanctuary). */
  readonly mendSpirits?: number;
  /** The caster cannot be hurt for the buff's whole duration (Ability Studio, owner 10/12/2026). */
  readonly invulnerable?: boolean;
  /** Multiplies the reach of the caster's melee blows (Lucky Hat's range stat). */
  readonly rangeFactor?: number;
  /** A temporary shield worth this share of the caster's maximum HP, gone when the buff ends (Lucky Hat's HP stat). */
  readonly shieldFraction?: number;
  /** Shown to the player: which stat Lucky Hat raised, as a short label ("SPEED +25%"). */
  readonly label?: string;
  /** Armour plates extend over the caster while it lasts (Geargrind's Overdrive). */
  readonly plating?: boolean;
  /** The caster is drawn this much bigger while it lasts (Rampage Mode, owner 13/11/2026: 1.1). */
  readonly sizeFactor?: number;
  /**
   * Hit Me If You Dare (Goliath, owner 24/12/2026): every blow that really hurts the caster while it lasts is counted. When it ends he gets
   * `paybackS` seconds in which every blow he lands does `bonusPerHit` extra damage for each one counted.
   */
  readonly retaliation?: {
    readonly bonusPerHit: number;
    readonly paybackS: number;
    readonly paybackSpeedFactor?: number;
  };
  /**
   * Unshakable Stance (Goliath): he cannot be knocked down while it lasts (a floored blow becomes a stagger he shrugs off at once and he stands
   * back up if already down), and `knockbackResist` of every push is absorbed. He can still be hurt.
   */
  readonly unshakable?: { readonly knockbackResist: number };
  /** Blows still hurt but never stagger, stun or knock him down while it lasts (Hit Me If You Dare). */
  readonly unflinching?: boolean;
  /**
   * A shockwave as it begins (Rampage Mode, owner 13/11/2026): every enemy within `radiusM` of the
   * caster takes the payload once, pushed straight away from him.
   */
  readonly shockwave?: { readonly radiusM: number; readonly payload: AbilityPayload };
}

/**
 * A grab and slam (Braxon's Grapple Slam, owner 12/11/2026): at release the nearest enemy within
 * `reachM` (and `radiusM` either side) is seized, hoisted overhead over `liftS` to `liftM`, held,
 * then slammed into the floor in front of the caster with the payload, a dust blast of `slamRadiusM`
 * hitting furniture around it. Nobody in reach: a heavy grasp at the air.
 */
export interface GrabDelivery {
  readonly type: 'grab';
  readonly reachM: number;
  readonly radiusM: number;
  readonly liftS: number;
  readonly liftM: number;
  readonly slamRadiusM: number;
  /**
   * Telekinetic (Psion's Telekinetic Throw): the target is raised where it stands (it is not pulled in), held a
   * moment, then hurled along the caster's aim with the payload instead of slammed down.
   */
  readonly telekinetic?: boolean;
  /**
   * Vampiric Devour (Vesper): the target is dragged in close over `pullS` (its feet barely off the ground, held at the caster's chest), then bitten
   * at the neck: the payload lands once, at the end of the pull, and every `drainEveryS` of the `drainS` that follows the blood drains toward the
   * caster (presentation only; the healing is the payload's `lifesteal`, a share of the health the bite really removed). Nothing is slammed. If the
   * caster is interrupted before the bite, nothing lands and nothing heals.
   */
  readonly devour?: { readonly pullS: number; readonly drainS: number; readonly drainEveryS: number };
  /**
   * Vigorous Infection (Gutrot, owner 10/12/2026): the target is seized and held in front of the caster for up to `durationS`. The caster bites every
   * `biteEveryS`: each bite deals the payload at once and raises the acid chip damage by `chipStepDps` (up to `chipMaxDps`), which ticks every second until the
   * grab ends. The target is held helpless; the grab breaks when the caster takes `breakDamage`, or is stunned or knocked down.
   */
  readonly infection?: {
    readonly durationS: number;
    readonly biteEveryS: number;
    readonly chipDps: number;
    readonly chipStepDps: number;
    readonly chipMaxDps: number;
    readonly breakDamage: number;
  };
  /**
   * Four Arm Uppercut (Bohemeth): the target is held at the upper hands for `holdS`, then the lower hands uppercut it: the payload hits
   * (its `knockbackByWeight` scales the push) and the target is launched up `liftM` metres over `liftS`, scaled by its weight
   * (`refKg / mass`, kept between `minK` and `maxK`), and falls for `fallDamage`.
   */
  readonly uppercut?: {
    readonly holdS: number;
    readonly liftS: number;
    readonly liftM: number;
    readonly refKg: number;
    readonly minK: number;
    readonly maxK: number;
    readonly fallDamage: number;
    /**
     * Uppercut Combo: while the target is still rising, the other hand punches it back down `atS` seconds after the launch;
     * the payload lands (a heavy blow) and the fall is cut short.
     */
    readonly followUp?: { readonly atS: number; readonly payload: AbilityPayload };
  };
}

/**
 * Quake Barrage (Bohemeth): a continuous run of rapid punches from all four arms at the nearest enemy in reach, one every `hitIntervalS`,
 * the upper arms alternating heavy hooks (`hook`) and the lower arms powerful straights (`straight`), in a varied order. He can walk
 * while it lasts (the ability's `moveFactor`). It is never a lock: it stops if no enemy has been within `reachM` for `loseContactS`, if
 * he is hit (`breaksOnHit`), or after `maxHits`. After `finisherAfterHits` landed blows he pulls all four arms back for `windupS` and
 * drives all four fists into the chest at once (the payload multiplied by `finisher.damageFactor`, with its knockback).
 */
export interface BarrageDelivery {
  readonly type: 'barrage';
  readonly reachM: number;
  readonly radiusM: number;
  readonly hitIntervalS: number;
  readonly hook: { readonly damage: number; readonly knockbackMps: number };
  readonly straight: { readonly damage: number; readonly knockbackMps: number };
  readonly loseContactS: number;
  readonly maxHits: number;
  readonly finisherAfterHits: number;
  readonly finisher: { readonly windupS: number; readonly damage: number; readonly knockbackMps: number };
}

/**
 * Spin Cycle (Bohemeth), one ability with two forms. Holding an object: he spins `object.turns` times with it at arm's length
 * and hurls it level (flat, fast, not overhead). Otherwise: he seizes the nearest enemy within `reachM`, claps their head between
 * the upper hands (`clap`: slight damage and a daze), takes a leg in the lower hands and swings them round `turns` times (lighter
 * bodies more times, heavier fewer), then lets go: they fly along his aim up to `launch.maxDistM`, hurt more the further they
 * go (`damagePerM`), and extra if they hit furniture or a wall (`collisionDamage`). Nobody in reach and nothing held: a grab at air.
 */
export interface SpinDelivery {
  readonly type: 'spin';
  readonly reachM: number;
  readonly radiusM: number;
  readonly clap: { readonly damage: number; readonly dazeS: number };
  /** Seconds to drop to the leg after the clap. */
  readonly grabS: number;
  /** Seconds per full turn at speed. */
  readonly turnS: number;
  /** Turns by weight: `base * refKg / mass`, rounded and kept between `min` and `max`. */
  readonly turns: { readonly refKg: number; readonly base: number; readonly min: number; readonly max: number };
  /** How far from him the swung fighter circles, and how high they are swung. */
  readonly orbitM: number;
  readonly liftM: number;
  readonly launch: {
    readonly speedMps: number;
    readonly maxDistM: number;
    readonly baseDamage: number;
    readonly damagePerM: number;
    readonly collisionDamage: number;
  };
  readonly object: {
    readonly turns: number;
    readonly speedMps: number;
    readonly powerFactor: number;
    readonly heightM: number;
  };
}

/**
 * Ink Serpent (Inkmaster): a serpent drawn in the air in `formS` seconds (it does nothing while forming), which then
 * hunts the nearest enemy, turning at up to `turnRadPerS` (so it can be dodged or outrun), and on contact bites with the
 * payload and wraps the target's body for exactly `restrainS` (a `bind`: no abilities, attacks, jumps or dodges; walking and guarding stay
 * free). The same target cannot be wrapped again until `immuneS` after the binding ends, so it can never be chained into a lock.
 */
export interface SerpentDelivery {
  readonly type: 'serpent';
  readonly formS: number;
  readonly speedMps: number;
  readonly turnRadPerS: number;
  /** It dissolves after this long without a target caught. */
  readonly lifeS: number;
  readonly radiusM: number;
  readonly restrainS: number;
  readonly immuneS: number;
  /** It has finite health: opponents can strike it down before it bites (spec 5.5). */
  readonly hp: number;
}

/**
 * The Ancient Bison's charge (owner, 23/12/2026: a beast, not a homing missile). It picks one wide arc through where its opponent stands, shows
 * it while its head is down, and runs it; it may correct only a little, and after the mark it holds the arc, slows, walks round and lines up again.
 */
export interface CurvedCharge {
  /** How far off the straight line it sets out, radians; it swings back through the mark. */
  readonly bendRad: number;
  /** The tightest the arc may be. */
  readonly minRadiusM: number;
  /** The last part of the wind-up: the path is fixed and drawn on the floor. */
  readonly lockS: number;
  /** For this long after setting off it corrects nothing. */
  readonly commitS: number;
  readonly correctRadPerS: number;
  /** The most it may correct in one charge, radians. */
  readonly correctRad: number;
  /** Past the mark it holds the arc this long before slowing. */
  readonly followS: number;
  /** Its walk while turning round. */
  readonly walkMps: number;
  /** Feet this high clear its horns. */
  readonly jumpOverM: number;
}

/**
 * Ink Bull (Inkmaster): a bull of black brush-painted ink bursts up out of the ground `spawnM` in front of the caster (`formS`), lowers
 * its head, paws the ground and snorts (`pawS`), then charges the nearest opponent: it builds to `speedMps` at `accelMps2`, and curves
 * toward them no faster than `turnRadPerS` (less at full speed, and not at all inside `commitM`), so it can be sidestepped or dodged.
 * The first opponent it reaches takes the payload (a heavy ram with strong knockback) and it bursts into ink; a miss runs on for up to
 * `chargeS`, slows over `slowS` and scatters. It charges once and is gone after `durationS` at the latest.
 */
export interface BullDelivery {
  readonly type: 'bull';
  /** Drawn as black ink (the default, Kurojin) or as a shaggy brown bison (Kahrok's Call of the Ancients). */
  readonly style?: 'ink' | 'bison';
  /** It leaps small furniture in its way: the ground it covers in one leap and how high it goes (metres). */
  readonly leap?: { readonly lengthM: number; readonly heightM: number };
  /** How much bigger than the Ink Bull it is drawn (the Ancient Bison is 3). Absent means 1. */
  readonly scale?: number;
  /**
   * A bull that never stops at its first hit (the Ancient Bison): it keeps charging through every opponent, each one hit again no sooner than
   * `rehitS`, slows a beat after each blow (`recoverFactor` of its speed), turns off walls and furniture instead of bursting against them, and
   * only goes after `durationS` of charging (counted from the start of the charge, not the rise).
   */
  readonly rampage?: { readonly rehitS: number; readonly recoverFactor: number };
  /** A predictable curved charge (the Ancient Bison). Without it a bull steers after its opponent. */
  readonly curve?: CurvedCharge;
  readonly formS: number;
  readonly pawS: number;
  readonly speedMps: number;
  readonly accelMps2: number;
  readonly turnRadPerS: number;
  readonly commitM: number;
  readonly chargeS: number;
  readonly slowS: number;
  readonly durationS: number;
  /** How far in front of the caster it rises, metres. */
  readonly spawnM: number;
  /**
   * It comes onto the floor at its edge (never through a wall or up out of the ground): it appears `edgeM` inside the boundary, runs `runM` in, and
   * never goes nearer the boundary than `edgeM` while it charges.
   */
  readonly arrive?: { readonly edgeM: number; readonly runM: number };
  /** How wide the horns' ram is (the body's reach), metres. */
  readonly radiusM: number;
  /** It has finite health: opponents can strike it down before its horns land (spec 5.5). */
  readonly hp: number;
}

/**
 * Ink Cyclone (Inkmaster): a swirling vortex at the aimed spot, `radiusM` wide, for `durationS`. Every `tickS` it damages
 * everyone in it with the payload, and a gentle current (`pullMps`, weaker than walking) draws them toward the centre; dodging
 * or walking out frees them. It ends in a collapse: `collapseDamage` to everyone inside `collapseRadiusM`, with a push.
 */
export interface VortexDelivery {
  readonly type: 'vortex';
  readonly radiusM: number;
  readonly durationS: number;
  readonly tickS: number;
  readonly pullMps: number;
  readonly collapseDamage: number;
  readonly collapseRadiusM: number;
  readonly collapseKnockbackMps: number;
  /** How far ahead of the caster it forms at most (metres). */
  readonly placeM: number;
}

/**
 * The Masterpiece (Inkmaster's ultimate): a ritual of `drawS` seconds in which a scroll appears and the monster is drawn
 * stroke by stroke (the caster is held at his drawing), then the monster tears out of the scroll as a summon. If the caster
 * falls first, the drawing ruins.
 */
export interface MasterpieceDelivery {
  readonly type: 'masterpiece';
  readonly drawS: number;
  readonly summon: SummonSpec;
}

/**
 * Card Barrage (Magix): exactly `count` playing cards, one after another over `durationS`, fan out toward the opponent (each with its own
 * small angle off the aim, speed and spin). Each deals the payload (light) and `knockbackChance` of them push for `knockbackMps`. The
 * barrage stops if the caster is interrupted; cards already thrown keep flying. They are simulated and drawn as one batch.
 */
export interface CardsDelivery {
  readonly type: 'cards';
  readonly count: number;
  readonly durationS: number;
  readonly speedMps: number;
  /** Half-angle of the fan, radians. */
  readonly spreadRad: number;
  readonly radiusM: number;
  readonly rangeM: number;
  readonly knockbackChance: number;
  readonly knockbackMps: number;
}

/**
 * Lucky Hat (Magix): a hand into the hat, and one of eight things comes out at random: +`bonus` to one of five stats for `durationS`
 * (speed, damage, defence, attack range, maximum HP), a thrown sword, a thrown bomb, or a bolt of misfortune.
 */
export interface LuckyHatDelivery {
  readonly type: 'luckyHat';
  readonly durationS: number;
  readonly bonus: number;
  readonly sword: { readonly damage: number; readonly knockbackMps: number; readonly speedMps: number };
  /** The former Wand of Misfortune (owner, 26/11/2026), now one of the hat's outcomes: a glittering bolt that seals one random ability of whatever it hits. */
  readonly misfortune: {
    readonly damage: number;
    readonly lockS: number;
    readonly speedMps: number;
    readonly rangeM: number;
  };
  readonly bomb: {
    readonly damage: number;
    readonly knockbackMps: number;
    readonly radiusM: number;
    readonly fuseS: number;
  };
}

/** What a running buff does (the buff delivery without its summons). */
export type BuffEffect = Omit<BuffDelivery, 'type' | 'summon' | 'shockwave' | 'launchers'>;

/**
 * Auto Repair (Geargrind, owner 08/12/2026): an engine box stands behind him and a wire runs from his neck to it. While both hold he heals
 * `hpPerS` for up to `durationS`. The engine has `engineHp` and wears down under enemy shots; a shot crossing the wire, or his walking more than
 * `wireMaxM` from the engine, cuts it. Destroying either ends the healing.
 */
export interface RepairDelivery {
  readonly type: 'repair';
  readonly durationS: number;
  readonly hpPerS: number;
  readonly engineHp: number;
  readonly wireMaxM: number;
}

/**
 * Ground Wall (Brock): a stomp raises a slab of stone `distM` ahead of him, `widthM` wide across his aim. It has its own `hp`, blocks every body but his,
 * stands for `lifeS` and is worn down by anything that hits it. A blow of his own that reaches it shoves it forward at `pushSpeedMps` for up to `pushM`: whoever
 * the front face runs into takes the ability's payload once per push. It crumbles when its hp or its time runs out, or when it meets a wall.
 */
export interface GroundWallDelivery {
  readonly type: 'groundWall';
  readonly distM: number;
  readonly widthM: number;
  readonly thicknessM: number;
  readonly hp: number;
  readonly lifeS: number;
  readonly riseS: number;
  readonly pushSpeedMps: number;
  readonly pushM: number;
}

/**
 * Ground Cannons (Brock): `count` boulders are torn from the floor and hang round him on a ring of `ringM`, rising over `riseS`. After `holdS` they are
 * launched one after another, `gapS` apart, each at where the nearest enemy stands at that moment, flying `speedMps` for up to `rangeM`. Each is its own
 * projectile of `radiusM` that bursts on the first body or wall it meets, hitting for the ability's payload.
 */
export interface RockCannonsDelivery {
  readonly type: 'rockCannons';
  readonly count: number;
  readonly ringM: number;
  readonly riseS: number;
  readonly holdS: number;
  readonly gapS: number;
  readonly speedMps: number;
  readonly radiusM: number;
  readonly rangeM: number;
}

/**
 * Ground Step (Brock): he stays where he is and stamps `steps` times, `stepS` apart. Each stamp heaves up one more peak of a single mountain ridge, `segM`
 * further along the straight line toward where he aimed (the first `startM` from him). Every peak's base is `wallM` long (longer than `segM`, so neighbours
 * overlap and the ridge has no gap) and `widthM` across, and each is bigger than the last (`peakScales`). They lean `tiltDeg` toward the enemy. The ridge
 * is one sweeping hit: whoever stands where it rises takes the payload once, is thrown `liftM` up over `liftS` and shoved along the line away from him
 * (owner, 14/12/2026). The ridge stands for `lingerS` and then sinks.
 */
export interface GroundStepDelivery {
  readonly type: 'groundStep';
  readonly steps: number;
  readonly stepS: number;
  readonly segM: number;
  /** How long each peak's base is along the line; bigger than `segM`, so neighbours overlap. */
  readonly wallM: number;
  readonly startM: number;
  readonly widthM: number;
  readonly lingerS: number;
  /** Each peak's size against the first one's base, smallest to the towering last one; one entry per step. */
  readonly peakScales: readonly number[];
  /** How far every peak leans toward the enemy, in degrees. */
  readonly tiltDeg: number;
  /** The throw: up over `liftS` seconds to `liftM` metres; the body takes `fallDamage` once when it lands (owner, 17/12/2026). */
  readonly liftS: number;
  readonly liftM: number;
  readonly fallDamage: number;
  /** How fast the ridge shoves the struck body along the line, metres per second. */
  readonly shoveMps: number;
}

/**
 * Seismic Spikes (Brock): the ground cracks for `warnS` round the spot he aimed at (at most `rangeM` away); then `count` tall rocks shoot up one after
 * another, `gapS` apart, each `spreadM` from the middle. Anyone within `radiusM` of one takes the payload (once for the whole cast), is thrown `liftM` up over
 * `liftS`, and falls for `fallDamage`.
 */
export interface StoneSpikesDelivery {
  readonly type: 'stoneSpikes';
  readonly rangeM: number;
  readonly warnS: number;
  readonly count: number;
  readonly gapS: number;
  readonly spreadM: number;
  readonly radiusM: number;
  readonly liftS: number;
  readonly liftM: number;
  readonly fallDamage: number;
}

/**
 * Boulder Snare (Brock): two stone hands are raised from the floor at the spot he aimed at (within `rangeM`), around where the nearest enemy stood; they
 * show a warning for `warnS`, then close on `radiusM`. A body inside when they close is held helpless for `holdS`, taking the payload every `tickS`; the
 * hands then break apart. They never follow: anyone outside the circle when they close is missed.
 */
export interface StoneHandsDelivery {
  readonly type: 'stoneHands';
  readonly rangeM: number;
  readonly warnS: number;
  readonly closeS: number;
  readonly radiusM: number;
  readonly holdS: number;
  readonly tickS: number;
}

/**
 * Tectonic Cataclysm (Brock's ultimate): both fists slam the ground and the floor cracks outward across a circle of `radiusM` at the spot he aimed at
 * (within `rangeM`). After `crackS` the first of `pillars` stone pillars erupts, one every `gapS`, in rings spaced so that no spot in the circle lies outside every pillar's reach, in a random order (a
 * warning ring `warnS` before each); the last, central pillar is a huge one of `finalRadiusM` that follows `finalS` after the rest. Each pillar hits for the
 * ability's payload and throws what it catches up `liftM` over `liftS` (falling for `fallDamage`); the final one hits for `finalDamageFactor` times as much.
 */
export interface CataclysmDelivery {
  readonly type: 'cataclysm';
  readonly rangeM: number;
  readonly radiusM: number;
  readonly crackS: number;
  readonly pillars: number;
  readonly gapS: number;
  readonly warnS: number;
  readonly pillarRadiusM: number;
  readonly finalS: number;
  readonly finalRadiusM: number;
  readonly finalDamageFactor: number;
  readonly liftS: number;
  readonly liftM: number;
  readonly fallDamage: number;
}

/**
 * Surf (Aquaris, owner 16/12/2026): a stream of water rises under his feet and carries him in a D-shaped path round the nearest enemy: a half circle at about
 * `orbitM` (steered by the movement keys, which pick the side), then, as soon as the half circle is done, a straight dash at `dash.speedMps` at the enemy,
 * hurting whoever he touches (`payload`). `durationS` caps the half circle if he is held up.
 */
export interface SurfDelivery {
  readonly type: 'surf';
  readonly durationS: number;
  readonly orbitM: number;
  /** Riding speed along the circle, metres per second, and how quickly it follows the steering. */
  readonly speedMps: number;
  readonly accelMps2: number;
  readonly dash: { readonly speedMps: number; readonly hitRadiusM: number };
}

/**
 * Rising Currents (Aquaris, owner 16/12/2026): `count` water pillars, one after another every `staggerS`, at spots spread round the nearest enemy (within
 * `spreadM`, apart from each other). The floor ripples for `warnS`, then the pillar erupts and stands for `lifeS`. Anyone it touches (while it erupts, or
 * walks or is thrown into it later) takes the payload and is thrown up (`lift`), once per pillar per opponent; the fall hurts.
 */
export interface PillarsDelivery {
  readonly type: 'pillars';
  readonly count: number;
  readonly radiusM: number;
  readonly warnS: number;
  readonly staggerS: number;
  readonly spreadM: number;
  readonly lifeS: number;
  readonly lift: { readonly liftS: number; readonly liftM: number; readonly fallDamage: number };
}

/**
 * Ocean's Wrath (Aquaris, owner 16/12/2026): a wave `widthM` wide and `depthM` deep rolls out along the aim at `speedMps` for `rangeM`. Every `tickS` each
 * enemy inside it takes the payload (a moderate hit that does not stun) and is carried along with the current at `carryMps`; the last metre of its run
 * lands `finish`, which knocks down. Anyone who dodges, steps out of its path or stands behind a pillar, tall object or other furniture is missed.
 */
export interface TideDelivery {
  readonly type: 'tide';
  readonly speedMps: number;
  readonly rangeM: number;
  readonly widthM: number;
  readonly depthM: number;
  readonly tickS: number;
  readonly carryMps: number;
  readonly finish: AbilityPayload;
}

/**
 * Shatterwave (Reson, owner 25/12/2026): `count` great fronts of sound, one every `gapS`, roll out along the aim at `speedMps` for `rangeM`, spreading
 * `halfRad` to each side. Each hits an opponent once with the payload; the last one lands `finish` instead. Walls stop a front, furniture shelters.
 */
export interface SoundWavesDelivery {
  readonly type: 'soundWaves';
  readonly count: number;
  readonly gapS: number;
  readonly speedMps: number;
  readonly rangeM: number;
  readonly halfRad: number;
  /** How deep the front is, metres. */
  readonly thickM: number;
  readonly finish: AbilityPayload;
}

/** The five animals Mimic turns into (owner brief 24/12/2026). */
export type BeastKind = 'gorilla' | 'panther' | 'crocodile' | 'eagle' | 'bear';

/**
 * Mimic's animal transformations (owner brief 25/12/2026): the button only reshapes him. As the animal he has that animal's own health, pace, weight, blows and
 * three abilities for `durationS`, or until the animal is beaten; then he is the old man again, with the health he had. While he is still reshaping he is the
 * old man in every way: a blow hurts him, and one that staggers him breaks the change.
 */
export interface ShiftDelivery {
  readonly type: 'shift';
  readonly beast: BeastKind;
  /** Counted from the moment he is the animal until he starts to change back. */
  readonly durationS: number;
  /** The animal's own health, apart from his. */
  readonly hp: number;
  /** Reshaping in, and back out. */
  readonly morphS: number;
  readonly revertS: number;
  /** The same when the animal has been beaten: it passes out first, and he is there again as it fades. */
  readonly beatenS: number;
  /** A change broken off before it was complete is ready again after this long, instead of its full cooldown. */
  readonly brokenS: number;
  /** Pace beside the old man's. */
  readonly speedFactor: number;
  /** The basic attacks: what they do, how far they reach, how hard they push and how fast they come beside the old man's. */
  readonly tapDamage: number;
  readonly heavyDamage: number;
  readonly tapName: string;
  readonly heavyName: string;
  /** It has hands: it can lift, carry and throw things. */
  readonly hands?: boolean;
  /** How high its hands hold a thing over its head, metres. */
  readonly holdM?: number;
  /** The heaviest thing it can lift, kg (the old man's own limit does not apply to it). */
  readonly liftKg?: number;
  readonly reachFactor: number;
  readonly knockbackFactor: number;
  readonly attackSpeedFactor: number;
  readonly dodgeFactor: number;
  /** Its body: weight (who can lift or throw it), and the share of a blow's push it takes. */
  readonly massKg: number;
  readonly knockbackTaken: number;
  /** Its own strength and weakness. */
  readonly trait: BeastTrait;
  /** Its ordinary blows open a wound that bleeds this much a second, for this long (the panther). */
  readonly bleed?: { readonly dps: number; readonly durationS: number };
}

/** What each of Mimic's animal abilities looks like (`beast-moves.ts` poses them), one per ability. */
export type BeastMove =
  | 'fistCrush'
  | 'primalCrash'
  | 'haymaker'
  | 'predatorRush'
  | 'rendingClaws'
  | 'huntersLeap'
  | 'deathRoll'
  | 'tailSweep'
  | 'predatorLunge'
  | 'wingBlast'
  | 'aerialRake'
  | 'skyReposition'
  | 'crushingBite'
  | 'rampage'
  | 'groundPound';

/** One blow of an animal's strike: when it lands, the ground it covers and how it differs from the ability's payload. */
export interface BeastBlow {
  readonly atS: number;
  /** Reach from `offsetM` ahead of the animal; `halfRad` limits it to a wedge that wide each side of the way it faces (absent: all round). */
  readonly reachM: number;
  readonly offsetM?: number;
  readonly halfRad?: number;
  readonly factor?: number;
  readonly knockbackMps?: number;
  readonly heavy?: boolean;
  readonly stunS?: number;
}

/**
 * An ability of one of Mimic's animals: a warning (`windupS`), perhaps a rush or leap (`travel`), a strike of one or more blows, perhaps a grip on whoever was
 * caught, then a recovery. The way and length of a rush are fixed as it starts, so it can be dodged.
 */
export interface BeastMoveDelivery {
  readonly type: 'beastMove';
  readonly beast: BeastKind;
  readonly move: BeastMove;
  readonly windupS: number;
  /** Circling the foe during the warning, m/s. */
  readonly flankMps?: number;
  /** An evasive spring away before the rush: untouchable for `safeS` of it. */
  readonly hop?: { readonly s: number; readonly speedMps: number; readonly peakM: number; readonly safeS: number };
  readonly travel?: {
    readonly rangeM: number;
    readonly speedMps: number;
    readonly peakM: number;
    /** The least time in the air: a short leap is still a slow, heavy one. */
    readonly minS?: number;
    /**
     * `catch`: stops on the first foe it touches; `through`: strikes and carries on past; `over`: a leap over the foe that strikes on the way down; `land`: a
     * leap that strikes where it lands.
     */
    readonly how: 'catch' | 'through' | 'over' | 'land';
    /** How near a foe must be to be touched, and how far past it the rush carries. */
    readonly touchM: number;
    readonly pastM: number;
    /** The second claw or talon, this long after the first touch. */
    readonly againS?: number;
  };
  readonly blows?: readonly BeastBlow[];
  /** How long the strike lasts, and how fast it presses forward meanwhile. */
  readonly strikeS: number;
  readonly advanceMps?: number;
  /** Whoever was caught is held, hurt every `tickS`, then thrown down; anyone over `maxKg` cannot be lifted and takes `heavier` at once instead. */
  readonly grip?: {
    readonly holdS: number;
    readonly tickS: number;
    readonly tickDamage: number;
    readonly liftM: number;
    readonly maxKg: number;
    readonly end: { readonly damage: number; readonly knockbackMps: number };
    /** The blow a fighter too heavy to lift takes instead (absent: the strike's own blows); `aside` throws it to one side. */
    readonly heavier?: { readonly damage: number; readonly knockbackMps: number; readonly aside?: boolean };
  };
  readonly recoverS: number;
}

/**
 * A thrown spectral chain (Hexon). It flies out, catches the first enemy it meets (a dodge slips it, a guard toward the caster turns it aside) and
 * then moves a body along itself: `drag` hauls the target to the caster, `zip` hauls the caster to the target. When they meet the `finish` blow lands.
 */
export interface ChainHookDelivery {
  readonly type: 'chainHook';
  /** Who travels along the chain: the lighter of the two (level weights: the one hooked), or always him. */
  readonly pulls: 'lighter' | 'self';
  readonly speedMps: number;
  readonly radiusM: number;
  readonly maxRangeM: number;
  readonly reelMps: number;
  /** The gap at which the two bodies meet and the finishing blow lands, metres. */
  readonly meetM: number;
  /** A beat between meeting and the blow (the wind-up of the kick or knee), seconds. */
  readonly windS: number;
  readonly finish: AbilityPayload;
}

/**
 * Chains from under the floor (Hexon): they run underground to the nearest enemy, following it only for `trackS`, and burst up after `warnS`.
 * Whoever is then within `radiusM` and neither dodging nor above `jumpOverM` is wrapped and held helpless for `holdS`.
 */
export interface GraveChainsDelivery {
  readonly type: 'graveChains';
  readonly rangeM: number;
  readonly trackS: number;
  readonly warnS: number;
  readonly radiusM: number;
  readonly jumpOverM: number;
  readonly chains: number;
  readonly holdS: number;
}

/**
 * Eclipse of the Damned (Hexon's ultimate): a seal grows under him for `growS`, then counts down `warnS`. Every enemy still inside `radiusM` is
 * chained at once, hauled to the middle over `gatherS`, hung `liftM` up for `hangS` and slammed down together over `slamS`; the payload lands once each.
 */
export interface EclipseDelivery {
  readonly type: 'eclipse';
  readonly radiusM: number;
  readonly growS: number;
  readonly warnS: number;
  readonly gatherS: number;
  readonly hangS: number;
  readonly slamS: number;
  readonly liftM: number;
  /** How far from the middle the captives are gathered, metres. */
  readonly clusterM: number;
}

/**
 * Soul Tether (Necro): a symbol under the nearest enemy within `rangeM`. Staying inside `radiusM` for `chargeS` without leaving links that enemy for
 * `linkS`, during which `reflect` (0..1) of all the health the caster loses is taken from the enemy too.
 */
export interface SoulSealDelivery {
  readonly type: 'soulSeal';
  readonly rangeM: number;
  readonly radiusM: number;
  readonly chargeS: number;
  readonly linkS: number;
  readonly reflect: number;
}

/** Back to the old man before the form's time is up. */
export interface UnshiftDelivery {
  readonly type: 'unshift';
}

/**
 * Stolen Persona (Mimic's ultimate): he reshapes into a copy of his opponent, with its look, moves and regular abilities (never its ultimate, health, cooldowns or
 * status), deals `damageFactor` of the copied damage and wears a shield worth `shieldFraction` of his own maximum health. Ends after `durationS` or when he is
 * knocked down. The opponent is untouched.
 */
export interface PersonaDelivery {
  readonly type: 'persona';
  readonly durationS: number;
  readonly morphS: number;
  readonly damageFactor: number;
  readonly shieldFraction: number;
}

/** Sight taken away in stages (Zanei): nearly black for `blackS`, then blurred, clearing little by little until `durationS` is up. */
export interface VeilSpec {
  readonly blackS: number;
  readonly durationS: number;
}

/** Thick darkness round a fighter (Zanei): it sees only `sightM` clearly, walks at `speedFactor`, and its attacks and casts run at `paceFactor`. */
export interface GloomSpec {
  readonly sightM: number;
  readonly speedFactor: number;
  readonly paceFactor: number;
}

/** Shadow Veil: he becomes a stream of darkness, goes through whoever is in the way and takes shape again `pastM` behind the one he aimed at. No damage. */
export interface ShadowRushDelivery {
  readonly type: 'shadowRush';
  readonly distanceM: number;
  readonly speedMps: number;
  readonly passRadiusM: number;
  readonly pastM: number;
  readonly veil: VeilSpec;
}

/** Shadow Zone: a circle of dense darkness. Enemies inside are in `gloom`; he moves `ownSpeedFactor` times as fast in it. No damage. */
export interface ShadowZoneDelivery {
  readonly type: 'shadowZone';
  readonly rangeM: number;
  readonly radiusM: number;
  readonly durationS: number;
  readonly openS: number;
  readonly gloom: GloomSpec;
  readonly ownSpeedFactor: number;
}

/** Shadow Storm: tornadoes that rise `aheadM` in front of him, `spreadM` to either side, and wander off each on its own. No damage. */
export interface ShadowStormDelivery {
  readonly type: 'shadowStorm';
  readonly count: number;
  readonly radiusM: number;
  readonly durationS: number;
  readonly speedMps: number;
  readonly aheadM: number;
  readonly spreadM: number;
  readonly veil: VeilSpec;
}

/** Shadow Substitution: a lifeless statue of him stays for `standS` while he reappears `stepM` away. Struck, it bursts over `burstRadiusM`. No damage. */
export interface SubstitutionDelivery {
  readonly type: 'substitution';
  readonly stepM: number;
  readonly evadeS: number;
  readonly standS: number;
  readonly burstRadiusM: number;
  readonly veil: VeilSpec;
  readonly shaken: { readonly slowS: number; readonly speedFactor: number; readonly disruptS: number };
}

/** A blow a shadow clone knows. */
export type ShadeBlow = 'straight' | 'elbow' | 'spinKick' | 'hook' | 'roundhouse' | 'dive';

/** Shadow Jutsu: one clone for each script, each running to its own side of the target and throwing its own blows there; the last of each is `finish`. */
export interface ShadowDuetDelivery {
  readonly type: 'shadowDuet';
  readonly besideM: number;
  readonly runMps: number;
  readonly maxRunS: number;
  readonly reachM: number;
  readonly gapS: number;
  readonly scripts: readonly (readonly ShadeBlow[])[];
  readonly finish: AbilityPayload;
}

/** Shadow Step Feint: a moving copy rushes the nearest enemy and never lands a blow. Attacked, it goes off as a smoke bomb. */
export interface ShadowFeintDelivery {
  readonly type: 'shadowFeint';
  readonly runMps: number;
  readonly maxRunS: number;
  readonly smokeRadiusM: number;
  readonly veil: VeilSpec;
  readonly stunS: number;
}

/** Shadow Impale: `warnS` after the ground under the enemy is marked, `count` spikes break out of it one after another; the last is the ability's payload. */
export interface ImpaleDelivery {
  readonly type: 'impale';
  readonly warnS: number;
  readonly count: number;
  readonly gapS: number;
  readonly radiusM: number;
  readonly spikeRadiusM: number;
  readonly settleS: number;
  readonly small: AbilityPayload;
}

export type Delivery =
  | ShadowRushDelivery
  | ShadowZoneDelivery
  | ShadowStormDelivery
  | SubstitutionDelivery
  | ShadowDuetDelivery
  | ShadowFeintDelivery
  | ImpaleDelivery
  | SoulSealDelivery
  | ChainHookDelivery
  | GraveChainsDelivery
  | EclipseDelivery
  | ShiftDelivery
  | BeastMoveDelivery
  | UnshiftDelivery
  | PersonaDelivery
  | ShadowStepDelivery
  | SurfDelivery
  | PillarsDelivery
  | TideDelivery
  | SoundWavesDelivery
  | GroundWallDelivery
  | RockCannonsDelivery
  | GroundStepDelivery
  | StoneSpikesDelivery
  | StoneHandsDelivery
  | CataclysmDelivery
  | CardsDelivery
  | LuckyHatDelivery
  | SerpentDelivery
  | BullDelivery
  | VortexDelivery
  | MasterpieceDelivery
  | ProjectileDelivery
  | CloudDelivery
  | MarkDelivery
  | DashDelivery
  | NovaDelivery
  | ParryDelivery
  | WhirlDelivery
  | ArsenalDelivery
  | CrystalWallDelivery
  | LegTrapDelivery
  | EruptionsDelivery
  | LiftDelivery
  | BarrierDelivery
  | FistDelivery
  | RewindTimeDelivery
  | AgeDelivery
  | TimeStopDelivery
  | DroneDelivery
  | PylonsDelivery
  | RepairDelivery
  | JudgementDelivery
  | GrenadeDelivery
  | LeapDelivery
  | BeamDelivery
  | StrikeDelivery
  | BuffDelivery
  | CommandDelivery
  | SummonDelivery
  | TeleportDelivery
  | GrabDelivery
  | TossDelivery
  | AssaultDelivery
  | IllusionDelivery
  | RiftDropDelivery
  | RiftHomeDelivery
  | RiftReverseDelivery
  | RiftKickDelivery
  | RiftMirrorDelivery
  | RiftEmergeDelivery
  | SpinDelivery
  | FlurryDelivery
  | BarrageDelivery;

/** The Sorcerer's six ways of drawing a spell (`src/vfx/spell-vfx.ts`). */
export type SpellStyle = 'bolt' | 'triad' | 'cataclysm' | 'barrage' | 'rift' | 'celestial' | 'umbra';

/**
 * How a magic attack looks and feels, stage by stage (the Magic Attack VFX Standard,
 * `docs/design/MAGIC_VFX_STANDARD.md`; benchmark: Inferno's Fireball, owner 11/11/2026).
 * Every stage is optional: an ability uses the stages that fit its delivery, in its own
 * element's colours. Purely presentation: none of it changes damage or timing.
 */
/** What an ability's effects are made of. */
export type Matter =
  | 'fire'
  | 'stone'
  | 'water'
  | 'crystal'
  | 'gas'
  | 'lightning'
  | 'wind'
  | 'steel'
  | 'spirit'
  | 'ink'
  | 'energy';

export interface MagicLook {
  /** One of the Sorcerer's spells, drawn whole (gathering, flight, trail, burst) by `spell-vfx.ts` instead of the shared bolt. Presentation only. */
  readonly spell?: SpellStyle;
  /** A real steel chain with a sickle blade on its far end (Kamaw), instead of a glowing spectral chain. */
  readonly steelChain?: boolean;
  /** A line of tied scarves from the sleeve with a knife on its far end (Magix's Reaper Hook): fabric sections with knots, not a metal chain. */
  readonly scarfChain?: boolean;
  /** The element's colours, darkest to hottest (fire: red, orange, amber, white-yellow). */
  readonly palette: {
    readonly deep: number;
    readonly hot: number;
    readonly bright: number;
    readonly core: number;
    /** What the element is made of: how its core, trail, sparks and impact are shaped (default: pure energy). */
    readonly matter?: Matter;
  };
  /** A circle of light held open in front of the caster through the wind-up and the beam (Arcane Rift). */
  readonly portal?: { readonly radiusM: number };
  /** A sphere that grows above the caster and is drawn down into his hands while he floats (Celestial Annihilation). Presentation only. */
  readonly skyOrb?: { readonly radiusM: number; readonly heightM: number; readonly floatM: number };
  /** Wind-up: motes drawn in from the air to the casting hand while a core swells in the palm. */
  readonly charge?: {
    /** How far out the motes start, metres. */
    readonly gatherRadiusM: number;
    readonly motesPerS: number;
    /** Core radius in the palm at release, metres. */
    readonly coreMaxM: number;
    /** Short jagged arcs of electricity crackle round the hands and are drawn down from the sky to them (Voltar's Thunder Circuit). */
    readonly crackle?: boolean;
  };
  /** In flight: a streaming trail of element particles and sparks; heat shimmer around the core. */
  readonly flight?: {
    readonly trailPerS: number;
    readonly sparksPerS: number;
    readonly shimmer: boolean;
    /** Drawn as a tumbling glass jar of glowing liquid instead of a streaming bolt (Vexoris's Toxic Jar). */
    readonly jar?: boolean;
    /** Drawn as the spinning chained sickle blade itself (Kamaw's Hook and Drag): the chain is drawn back to his hand. */
    readonly sickle?: boolean;
    /** Drawn as the thrown weapon itself, tumbling or pointing the way it flies (Kahrok's tomahawk and spear). */
    readonly thrown?: 'tomahawk' | 'spear' | 'boomerang';
    /** Drawn as a small bullet with a short tracer streak, this long in metres (Gunsmith's guns). */
    readonly bullet?: number;
    /** Drawn as a fine steel needle this long in metres, about a hand's length (Dr. Puncture's Needle Fan). */
    readonly needle?: number;
    /** Drawn as a spinning tornado funnel instead of a streaming bolt (Aerion's Tornado Surge). */
    readonly tornado?: boolean;
    /** Drawn as a spinning chunk of debris (Psion's Mindstorm). */
    readonly debris?: boolean;
    /** Drawn as a widening crescent of sound waves (Reson's Sonic Boom). */
    readonly wave?: boolean;
    /** The wave drawn as tight, thin, fast rings (Reson's Resonance Break). */
    readonly screech?: boolean;
    /** Drawn as a glittering magic trail from a wand (Magix's Wand of Misfortune). */
    readonly wand?: boolean;
    /** Drawn as a wide horizontal crescent of light cutting across the way it travels (Chronos's Chrono Slash). */
    readonly crescent?: boolean;
    /** Drawn as a small spinning crystal shard with a glinting trail (Prismor's Shard Volley). */
    readonly shard?: boolean;
    /** Drawn as a flapping bat weaving along the real flight line (Vesper's Nightwing Volley). */
    readonly bat?: boolean;
    /** Drawn as a drifting cluster of glowing spores (a poison glob). */
    readonly spore?: boolean;
  };
  /** On contact: a bright flash, then a burst of sparks and element particles, a ring, a scorch, smoke. */
  readonly impact?: {
    readonly flashM: number;
    readonly sparks: number;
    readonly motes: number;
    readonly ringM: number;
    readonly scorchM?: number;
    readonly smoke?: number;
    /** Big blasts spread fire across the floor; false for non-fire impacts (dust, debris). Default true. */
    readonly groundFire?: boolean;
    /** Smoke or dust colour (default dark smoke). */
    readonly smokeColour?: number;
    /** Camera shake (trauma 0..1) on contact; default: only wide blasts (radius 2 m or more) shake. */
    readonly shake?: number;
    /** A smashed jar: pale glass shards thrown all round, green liquid droplets, a floor stain, a lingering mist. */
    readonly shards?: number;
    readonly splash?: { readonly count: number; readonly colour: number };
    readonly mist?: number;
    /** Extra expanding rings after the first, each a little behind the last (Reson's Shatterwave). */
    readonly rings?: number;
  };
  /** The target's body flashes this colour on contact (white for the Fireball). */
  readonly hitFlash?: number;
  /** A cage of turning geometric rings round a lifted target (Psion's Floating Prison). */
  readonly cage?: boolean;
  /** The warning ring closes in instead of filling (Psion's Mind Crush), and floating debris rises in a field (Mindstorm). */
  /** The release effect is told which way it points and how far it reaches. */
  readonly directed?: boolean;
  readonly telegraph?: 'compress' | 'debris' | 'rings' | 'crystal' | 'ink' | 'jade';
  /** A barrier drawn as rippling sound-wave rings instead of hexagonal facets (Reson's Resonance Barrier). */
  readonly barrierStyle?: 'sonic';
  /**
   * A slow field drawn as a turning clock face (Chronos's Temporal Collapse), or a field of rippling air held at the punching fist and
   * reaching out to the blow's full reach as it lands (Reson's Vibration Punch; drawn from the fist, never a separate object).
   */
  readonly field?: 'clock' | 'vibration';
  /** A beam drawn as expanding rings of sound from the caster's mouth (Reson's Sonic Boom). */
  readonly beamStyle?: 'scream' | 'lightning' | 'ink';
  /** The caster's mouth opens while the ability runs: a wide roar or a thin high screech (Reson). */
  readonly shout?: 'scream' | 'screech';
  /** Afterimages trail the caster while this ability runs (Chronos). */
  readonly afterimages?: boolean;
  /** What wraps the caster while a leap carries it: flames when left out, streaming wind (Aerion's dives) or nothing (Kamaw's leap on his chain). */
  readonly airBody?: 'wind' | 'none';
  /**
   * A buff's aura while it lasts: 'full' (default) has rising embers and steam (a fury); 'quiet'
   * keeps only the soft ring on the floor, for casters whose own body glow shows the power
   * (Necro's Death's Dominion, CHARACTER_STYLE_QA S7).
   */
  readonly aura?: 'full' | 'quiet';
  /**
   * A ribbon that follows a knife hand through each slash of an assault (Rending Flurry, owner 20/11/2026): the
   * colours of its body and its hot edge. The last slash draws it wider and longer.
   */
  readonly slash?: { readonly colour: number; readonly edge: number };
}

export interface AbilityDef {
  /**
   * Its cooldown waits for everything it left behind to end (a field, a shot in flight, afterimages, a running effect on a
   * target), not only the cast itself. Off by default so older abilities keep their timing.
   */
  readonly holdsCooldown?: boolean;
  readonly id: string;
  readonly name: string;
  /** Short label for buttons and the ability bar. */
  readonly label: string;
  /** What it does, in a sentence or two (the fighter details screen, owner 12/11/2026). */
  readonly description?: string;
  /** Picture shown on the ability bar and touch buttons (src/interface/ability-icons.ts); falls back to the label. */
  readonly icon?: string;
  /** Size of its touch button as a multiple of the usual size (admin, 13/12/2026); absent = 1. */
  readonly buttonScale?: number;
  /** Saved description texts written for how this ability used to work: they are ignored, so the built-in text shows. */
  readonly retiredDescriptions?: readonly string[];
  /** Saved admin values under these paths belonged to the ability this one replaced, and are ignored. */
  readonly retiredFields?: readonly string[];
  readonly slot: AbilitySlot;
  /**
   * Where this ability sits in its kit when it is moved to another button by the loadout (B14); the AI
   * uses it to know how the ability is used. Absent on an ability on its own slot.
   */
  readonly homeSlot?: AbilitySlot;
  /** Stamina spent on cast (the ultimate uses its meter instead). */
  readonly staminaCost: number;
  readonly cooldownS: number;
  /** Wind-up before the ability is released (anticipation, interruptible). */
  readonly castS: number;
  /** Time after release before the fighter can act again (covers telegraphs, dashes and leaps). */
  readonly recoveryS: number;
  /** How far the soft lock reaches when aiming at the target (CONTROL_SCHEME §2). */
  readonly aimRangeM: number;
  /** Movement allowed while casting (0 = rooted, 1 = full speed). */
  readonly moveFactor: number;
  /**
   * Spec 5.4 (owner 30/11/2026): a staggering hit cancels a normal offensive ability through its driven active sequence (a dash, leap, spin,
   * flurry, burst...) as well as its wind-up. This opts one ability out: its active sequence runs on through hits (Magix's kit is locked as it was).
   */
  readonly armouredActive?: boolean;
  /**
   * Ability resistance (owner, 15/12/2026): from the start of the wind-up to the end of the active sequence ordinary blows do not stagger, stun, floor or
   * cancel the caster (the damage still lands). Only a breaker does: lightning, a stunning hit, or a payload marked `interrupts`. Titan's Charge; every
   * other dash keeps the stagger rule.
   */
  readonly momentum?: boolean;
  /** A hit during the wind-up cancels it (true for normal abilities; the ultimate is uninterruptible). */
  readonly interruptible: boolean;
  /**
   * The ability can only be started when this holds (Ability Studio, owner 10/12/2026); otherwise it is refused before stamina or cooldown is spent.
   * Every field that is set must hold: an enemy within `enemyWithinM`, the caster at or below `ownHpBelow` of its health (0..1), an enemy at or
   * below `enemyHpBelow` of its health.
   */
  readonly condition?: {
    readonly enemyWithinM?: number;
    readonly ownHpBelow?: number;
    readonly enemyHpBelow?: number;
  };
  /**
   * A hit on the caster ends the ability at any moment, not only during the wind-up (Fire Beam,
   * master plan B4: a beam stops the instant Inferno is hit, taking its hitbox, damage ticks and
   * effects with it).
   */
  readonly breaksOnHit?: boolean;
  /**
   * "Allow Ability Activation While Knocked Down" (owner, 13/12/2026). On: the ability can be started while its user is
   * knocked down or getting up, and a `breaksOnHit` channel is not stopped by a knockdown. Off (the default): it cannot be started from the floor.
   * Either way, once an ability has been released its sequence completes through a knockdown, stun or hit (15/12/2026); only a KO, a
   * `breaksOnHit` channel or an interruptible wind-up stops it. Editable per ability in the admin.
   */
  readonly survivesKnockdown?: boolean;
  /**
   * The ability ends the moment its user is knocked down (owner, 17/12/2026): its spin, strikes and effects stop at once instead of playing out over a body lying
   * on the floor (Aerion's Wind Blade). Ignored when `survivesKnockdown` is on.
   */
  readonly endsOnKnockdown?: boolean;
  readonly payload: AbilityPayload;
  readonly delivery: Delivery;
  /** An item drawn in her front hand only while this ability is cast, in place of what she normally holds (Crazella's bat in Heartbreaker). */
  readonly castItem?:
    | 'horn'
    | 'boomerang'
    | 'bat'
    | 'siegeCannon'
    | 'repulsors'
    | 'hydraulics'
    | 'tomahawk'
    | 'net'
    | 'spear'
    | 'club'
    | 'syringe'
    | 'fingers';
  /** The item is part of his arms, not thrown: it stays out through the recovery and folds away at the end of it. */
  readonly castItemStays?: boolean;
  /** Presentation hooks (REQ-ABL-1): VFX profile and sound-effect ids fired on cast events. */
  readonly vfx: string;
  readonly sfx: { readonly cast: string; readonly release: string; readonly impact: string };
  /** The ability's look under the Magic Attack VFX Standard (optional: older looks fall back to defaults). */
  readonly look?: MagicLook;
}

/** How the ultimate meter fills (OQ-04 answered by the owner 11/11/2026: a charge meter). */
export interface UltimateCharge {
  readonly max: number;
  readonly perDamageDealt: number;
  readonly perDamageTaken: number;
  readonly perSecond: number;
}

/** The abilities of one animal form. */
export interface FormKit {
  readonly a1: AbilityDef;
  readonly a2: AbilityDef;
  readonly a3: AbilityDef;
}

export interface AbilityKit {
  readonly a1: AbilityDef;
  readonly a2: AbilityDef;
  readonly a3: AbilityDef;
  readonly a4: AbilityDef;
  /**
   * The fifth normal ability (master plan B13: five abilities, four equipped). In the kit as written it
   * is the unequipped alternative; the loadout (`loadout.ts`) puts any of the five on the bench.
   * A fighter may know up to eight (Zanei, owner 23/12/2026): a6 to a8 are further ones on the bench.
   */
  readonly a5?: AbilityDef;
  readonly a6?: AbilityDef;
  readonly a7?: AbilityDef;
  readonly a8?: AbilityDef;
  readonly ult: AbilityDef;
  /**
   * A finisher pressed on the ultimate button while the ultimate's buff is still running (Voltar: Lightning Execution). It ends the buff,
   * costs no meter and has no cooldown of its own.
   */
  readonly finisher?: AbilityDef;
  /**
   * The two abilities that replace slots a1 and a2 while the fighter is in bat form (Vesper, Addendum 3.3); every other slot is disabled then.
   */
  readonly batKit?: { readonly a1: AbilityDef; readonly a2: AbilityDef };
  /**
   * Mimic's animals: the three abilities each has on slots a1 to a3, on cooldowns every animal shares slot by slot, and the button that ends a form early (a4).
   */
  readonly forms?: Readonly<Record<BeastKind, FormKit>>;
  readonly formEnd?: AbilityDef;
  readonly charge: UltimateCharge;
  /** The basic combo's picture on the fighter details screen (owner, 12/11/2026: unique per fighter). */
  readonly comboIcon?: string;
  /** The Heavy Attack's picture on the fighter details screen. */
  readonly heavyIcon?: string;
  /**
   * A passive (master plan: each fighter has one). Momentum (Aerion's Aerial Momentum): every melee blow that lands
   * adds a stack for `durationS` (each stack refreshes it) up to `maxStacks`; each stack makes him `speedPerStack`
   * faster. All stacks lapse together when the time runs out.
   */
  readonly passive?: {
    readonly id: 'momentum' | 'mastery' | 'focus' | 'efficiency' | 'resonance' | 'temporal' | 'berserk' | 'precision';
    readonly name: string;
    readonly description: string;
    readonly maxStacks: number;
    readonly durationS: number;
    readonly speedPerStack: number;
    /** Sword Mastery: stacks that make the next sword ability stronger, by what factor, for how long. */
    /** Berserker Rage (Bohemeth): bonus damage and attack speed by remaining health, always on (`berserk.ts`). */
    readonly berserk?: readonly BerserkTier[];
    readonly mastery?: { readonly threshold: number; readonly damageFactor: number; readonly windowS: number };
    /** Exploit: everything he lands on a weakened target (abilities locked or slowed to recover, or moving slowed) does this many times the damage. */
    readonly exploit?: number;
  };
}
