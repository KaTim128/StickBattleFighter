import type { FlurryHit, GrabDelivery } from './ability-def';
import {
  type AbilityDef,
  type AbilityPayload,
  type AssaultDelivery,
  type BuffEffect,
  type Burn,
  beamRampFactor,
  type CloudSpec,
  type GloomSpec,
  leapForm,
  type MagicLook,
  payloadAt,
  type SpinDelivery,
  type StrikeDelivery,
  type SummonSpec,
  type TeleportDelivery,
  type TossDelivery,
  type VeilSpec,
} from './ability-def';
import type { FloorShape } from './beast-arrival';
import { BeastWorld } from './beast-world';
import { CrystalWallWorld } from './crystal-wall-world';
import {
  type DecoyWorld,
  findReal,
  ILLUSION_POP_S,
  type Illusion,
  imageId,
  newDecoy,
  parseImageId,
  popImage,
  spreadSpot,
  stepDecoy,
  stepFigures,
  swapChoice,
  type Threat,
} from './illusion';
import { InkWorld } from './ink-world';
import { MagixWorld } from './magix-world';
import { PylonWorld } from './pylon-world';
import { RiftWorld } from './rift-world';
import { parseShadeId, type ShadeView, ShadeWorld } from './shade-world';
import { SoulSealWorld } from './soul-seal-world';
import { SoundWorld } from './sound-world';
import { StoneWorld } from './stone-world';
import { WARD_RADIUS_M, WaterWorld } from './water-world';
import { WitchWorld } from './witch-world';
/**
 * Ability deliveries in the arena (REQ-ABL-1): projectiles, dashes with fire
 * trails, telegraphed rings and leaps. The world owns their motion and timing;
 * everything it touches goes through the `AbilityHost` (the scene), so hits use
 * the same combat rules as melee (INV-5) and the world stays testable.
 * Presentation is driven by `AbilityFx` events (VFX and sound hooks) plus the
 * live lists below, which the VFX layer reads every frame.
 */
export interface Vec2 {
  readonly x: number;
  readonly y: number;
}

export interface AbilityTarget {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly radiusM: number;
  /** Can be hit (not KO). */
  readonly hittable: boolean;
  /** Side it fights for: abilities never hit the caster's own team (summons, owner 12/11/2026). */
  readonly team?: string;
  /** Body weight, kilograms (weight-scaled launches and pulls). */
  readonly massKg?: number;
  /** Health now, and whether it can act (not stunned, knocked down or KO): Vigorous Infection breaks when its biter is hurt enough or put out. */
  readonly hp?: number;
  /** Full health (an execution's threshold is a share of it). */
  readonly maxHp?: number;
  readonly canAct?: boolean;
  /** The way it faces (unit vector): what a guard or a screen held out in front of it needs. */
  readonly facing?: Vec2;
  /** In the middle of a dodge: a wave rolling over it slips past (Ocean's Wrath). */
  readonly dodging?: boolean;
  /** How high its feet are off the floor, metres (a jump clears a charging beast's horns). */
  readonly feetM?: number;
  /** Half the length of its body, head to foot, metres. */
  readonly bodyHalfM?: number;
  /** The middle of its body while it lies on the floor: its position is where its feet are. Absent while it is up. */
  readonly lyingAt?: Vec2;
}

export type FxKind = 'cast' | 'release' | 'impact' | 'telegraph' | 'fizzle' | 'drain';

/** A presentation hook: VFX profile and sound id at a place (REQ-ABL-1, REQ-ANI-4). */
export interface AbilityFx {
  readonly kind: FxKind;
  readonly ability: string;
  readonly vfx: string;
  readonly sfx: string | null;
  readonly x: number;
  readonly y: number;
  readonly radiusM?: number;
  /** The ability's look (Magic Attack VFX Standard), so effects match the element. */
  readonly look?: MagicLook;
  /** Which stab of a knife assault this is (1, 2, 3), for its own blood spray and sound. */
  readonly stab?: number;
  /** The direction of the blow (blood sprays along it). */
  readonly dirX?: number;
  readonly dirY?: number;
  /** Height the effect happens at (a muzzle flash); the default when absent. */
  readonly z?: number;
}

export interface AbilityHost {
  fighters(): readonly AbilityTarget[];
  /**
   * Can the caster see this fighter (not blinded, inside its sight in the dark)? Abilities that
   * pick their own target (Behind You, Bloodfade, a retreat) only pick one it can see.
   */
  sees?(casterId: string, targetId: string): boolean;
  /**
   * Apply an ability hit to a fighter. Returns true if it connected (not dodged or ignored).
   * `hitFlash` = the colour the target's body flashes (the ability's look; default the caster's).
   */
  hitFighter(casterId: string, targetId: string, payload: AbilityPayload, dir: Vec2, hitFlash?: number): boolean;
  /**
   * Hit furniture and doors touching a circle. `continuous` = a body brushing
   * past (one blow per prop per moment), otherwise a single impact.
   */
  hitEnvironment(
    casterId: string,
    at: Vec2,
    radiusM: number,
    payload: AbilityPayload,
    dir: Vec2,
    continuous: boolean,
  ): void;
  /**
   * Brock's Ground Wall: keep (or move, or with null remove) the solid slab that stands for wall `id` in the physics world, turned by `angleRad`,
   * `halfD` deep and `halfW` wide (half extents, metres). Optional.
   */
  solid?(id: string, box: { x: number; y: number; halfD: number; halfW: number; angleRad: number } | null): void;
  /** Fraction 0..1 along the segment where a wall, door or furniture blocks it, or null. `furniture` false: only walls and doors count. `shot`: a projectile in flight, which passes over furniture lying flat. */
  blocked(from: Vec2, to: Vec2, furniture?: boolean, shot?: boolean): number | null;
  /** As `blocked` for a charging beast, which goes through anything fragile. */
  blockedCharging?(from: Vec2, to: Vec2): number | null;
  /** Break every fragile object a charging beast touches. */
  smashFragile?(at: Vec2, radiusM: number, dir: Vec2, casterId: string): void;
  /**
   * Brock's Ground Wall meets furniture: every prop inside the oriented box (`x`,`y` centre, `halfD` along `angleRad`, `halfW` across) is shoved
   * along `dir`. Light ones are carried along at `speedMps`; the ones too heavy to carry (or fixed) stay and come back as centre and radius, so the
   * wall can break that section away. Optional.
   */
  shove?(
    box: { x: number; y: number; halfD: number; halfW: number; angleRad: number },
    dir: Vec2,
    speedMps: number,
  ): { x: number; y: number; r: number }[];
  /** Heavy stone lands on furniture inside the oriented box: every light, loose prop touching it breaks; heavy or fixed ones stand. Optional. */
  crushFurniture?(
    box: { x: number; y: number; halfD: number; halfW: number; angleRad: number },
    casterId: string,
  ): void;
  /** Where a caster stands now. */
  position(casterId: string): Vec2;
  /** Drive a caster's body this step (dash or leap), or release it (null). Height lifts it off the floor. */
  drive(casterId: string, velocity: Vec2 | null, heightM: number): void;
  /** Set fighters standing in a fire trail alight. */
  burnFighter(targetId: string, burn: Burn): void;
  /** A fire (a trail or a pool of flame) burns here: anything that burns by itself and stands in it (a car) catches. Optional. */
  igniteEnvironment?(casterId: string, at: Vec2, radiusM: number): void;
  /**
   * Where a caster is steering its beam: a world direction, or null to hold it. `fresh` = the
   * beam has just started (the host can ignore a stale mouse position). Optional.
   */
  steer?(casterId: string, fresh: boolean): Vec2 | null;
  /**
   * Where a caster wants to move right now (the player's movement keys or stick; a computer-controlled fighter heads for its enemy): a vector of
   * length 0..1, or null. Steers a flurry or a spin that runs across the floor (Kamaw). Optional.
   */
  moveInput?(casterId: string): Vec2 | null;
  /** Turn a caster to face a direction (it follows its steered beam). Optional. */
  face?(casterId: string, dir: Vec2): void;
  /** Start (or end, null) a timed self-buff on a caster. */
  buff(casterId: string, buff: BuffEffect | null, abilityId?: string): void;
  /** Raise minions for the caster (summons, owner 12/11/2026). Optional (hosts without summons ignore it). */
  summon?(casterId: string, spec: SummonSpec): void;
  /** Give everything the caster has summoned that still stands this buff (Spirit Command). */
  command?(casterId: string, buff: BuffEffect, abilityId: string): void;
  /**
   * Move the caster to `to` (Teleport): the host picks the nearest spot a body can stand on and
   * returns it, or null if there is none (the cast fizzles). Optional.
   */
  teleport?(casterId: string, to: Vec2): Vec2 | null;
  /** Take a fighter out of the world for a moment (inside a portal: unseen and untouchable), or bring it back. Optional. */
  veil?(targetId: string, on: boolean): void;
  /** Rift Emergence: out of the fight entirely (unseen, untouchable by anything, no body to walk into, no damage over time). */
  shelter?(casterId: string, on: boolean): void;
  /** What furniture stands at this spot: none, only pieces weak enough to punch through, or something heavy or unbreakable. */
  furnitureAt?(at: Vec2): 'none' | 'fragile' | 'solid';
  /** An over-reached finishing cut: leave the caster open for this long. Optional. */
  whiffed?(casterId: string, seconds: number): void;
  /** A blow from underneath into the weak furniture at this spot. */
  punchFurniture?(at: Vec2, dir: Vec2, casterId: string, damage: number): void;
  /** An enemy struck a false image: stun it. Optional. */
  punishGuess?(targetId: string, damage: number, stunS: number): void;
  /** May an illusion's image be here: clear floor, or furniture low enough to jump? Optional; without it anywhere will do. */
  imageSpot?(at: Vec2): boolean;
  /** How fast a fighter walks and runs, for its images to keep the same pace. Optional. */
  pace?(id: string): { walkMps: number; runMps: number };
  /** The arena's size, for spreading images about it. Optional. */
  arenaSize?(): { w: number; h: number };
  /** A grab ended without its blow (let go, broken or escaped): the held fighter gets their own control back. Optional. */
  unhold?(targetId: string): void;
  /** Stolen Persona: reshape the caster into a copy of its opponent. Optional. */
  persona?(casterId: string, def: AbilityDef): void;
  /** Mimic's animals: put on a body with health of its own (null: take it off), how much of it is left (null: none), and an ability ready again after so long. Optional. */
  wearBody?(casterId: string, hp: number | null, max?: number): void;
  bodyHealth?(casterId: string): number | null;
  readyAfter?(casterId: string, id: string, seconds: number): void;
  /** Stop a fighter's own cast at once (their grab was broken out of). Optional. */
  abortCast?(casterId: string): void;
  /** Keep a fighter helpless for this long (seized by a grab). Optional. */
  hold?(targetId: string, seconds: number): void;
  /** Put a telekinetic barrier round a caster: it absorbs `hp` damage over at most `durationS` seconds. Optional. */
  barrier?(casterId: string, hp: number, durationS: number, reflect?: number): void;
  /** Hold a target in a scream: for `seconds` it cannot walk toward the caster (`awayX/awayY` is the direction from the caster). Optional. */
  pin?(targetId: string, away: Vec2, seconds: number): void;
  /** Crystal Arsenal: the caster's fists turn to crystal for `durationS` seconds (replacing its unarmed moves). Optional. */
  arm?(
    casterId: string,
    durationS: number,
    weapon?: 'blades' | 'spear' | 'longsword' | 'reapers',
    swapsTo?: 'longsword',
  ): void;
  /** Hold a fighter's legs in crystal for `seconds` (0 frees them): no walking, jumping, dodging or flying, and a flier is dragged down. Optional. */
  trap?(targetId: string, seconds: number, netted?: boolean): void;
  /** A gentle current: add this velocity to a fighter's own movement for this step only (Ink Cyclone; they can still walk or dodge out). Optional. */
  nudge?(targetId: string, velocity: Vec2): void;
  /** What Crystal Prison needs to know about a fighter: its height off the floor, whether it flies, and how long its legs are still held. Optional. */
  /** Ink Serpent: bind the target (no abilities, attacks, jumps or dodges; walking stays free) for `seconds`; 0 frees it. */
  bind?(targetId: string, seconds: number): void;
  /** Health this fighter has lost so far, not counting what was reflected onto it (so two links can never feed each other). Optional. */
  damageTaken?(id: string): number;
  /** Take reflected damage straight from a fighter's health, unless nothing can hurt it right now. Optional. */
  reflectDamage?(targetId: string, amount: number): void;
  /** Is the target's guard up and turned toward the caster? A thrown chain is turned aside by it. Optional. */
  guarding?(casterId: string, targetId: string): boolean;
  /** Water Vortex: is this fighter ringed by a vortex that turns shots and beams aside? Optional. */
  shotWarded?(targetId: string): boolean;
  legTrapState?(targetId: string): { heightM: number; trappedS: number };
  /** Telekinetic Toss: raise the nearest prop within reach where it stands and throw it at the opponent; false if there is none. */
  telekineticToss?(casterId: string, spec: TossDelivery): boolean;
  /** Can a body stand here (inside the arena, clear of walls and furniture)? Optional (everywhere counts when absent). */
  standable?(at: Vec2, furniture?: boolean): boolean;
  /** The size of the arena floor, metres (a flying creature stays inside it). Optional (unbounded when absent). */
  bounds?(): FloorShape;
  /** Like `blocked`, for something leaping: small furniture does not count. */
  blockedLeaping?(from: Vec2, to: Vec2): number | null;
  /** Is a circle here clear of everything a charging beast cannot run through (walls, doors, furniture that does not break)? Optional. */
  beastFits?(at: Vec2, radiusM: number): boolean;
  /** The next waypoint of something leaping round walls and large obstacles, or null to head straight there. */
  route?(from: Vec2, to: Vec2): Vec2 | null;
  /** Is the caster holding an object, fully lifted? (Spin Cycle's object form.) Optional. */
  carryingObject?(casterId: string): boolean;
  /** Swing the caster's held object to this spot and height; `null` ends the swing (the object goes back to its usual hold point). Optional. */
  swingHeld?(casterId: string, at: Vec2 | null, heightM: number): void;
  /** Throw the held object level and fast along `dir`, not overhead. Optional. */
  throwHeldFlat?(casterId: string, dir: Vec2, spec: { speedMps: number; powerFactor: number; heightM: number }): void;
  /** How many extra Flashstep dashes the caster's buff allows (Voltar's Overdrive); 0 when none. Optional. */
  flashChain?(casterId: string): number;
  /** Does the caster's buff empower its leaps right now (Bohemeth's ultimate)? Optional. */
  empowersLeap?(casterId: string): boolean;
  /** Heal a fighter by `amount` (never above its maximum); returns false if it is down and nothing was done. Optional. */
  heal?(targetId: string, amount: number): boolean;
  /** Time Stop begins (`true`) or ends (`false`): the host freezes or releases everything but the caster. Optional. */
  timeStop?(casterId: string, on: boolean): void;
  /** Tug loose metal props within `radiusM` of `at` toward it (a magnetic mine, one step's worth). Optional. */
  attract?(at: Vec2, radiusM: number, strength: number): void;
  /** How much longer this caster's parry stance lasts right now (Focus Stance: 1.5); 1 when nothing changes it. */
  parryWindowFactor?(casterId: string): number;
  /**
   * Choke a fighter standing in a fog this step (Plague Bloom): short sight, slowed, chip damage, and `stack` = true
   * the one time it earns a stack of poison. Optional.
   */
  fogFighter?(targetId: string, fog: { sightM: number; speedFactor: number; chipDps: number; stack: boolean }): void;
  /** Zanei's darkness: sight taken in stages, and the gloom he stands an enemy in. Optional. */
  shroud?(targetId: string, veil: VeilSpec): void;
  gloom?(targetId: string, gloom: GloomSpec): void;
  emit(fx: AbilityFx): void;
}

export interface Projectile {
  /** Whose shot it is: a Dimensional Reflect hands it to whoever caught it. */
  casterId: string;
  readonly def: AbilityDef;
  x: number;
  y: number;
  dir: Vec2;
  travelledM: number;
  /** Ricochet bounces still to come, and a damage multiplier for a final shot (Gunsmith). */
  bouncesLeft?: number;
  /** A curved throw: how far the direction turns per metre travelled (radians). */
  arcPerM?: number;
  /** Flies this many times the delivery's speed (a quicker second throw). */
  speedFactor?: number;
  damageFactor?: number;
  /** On its way back to the caster (a returning axe). */
  back?: boolean;
  /** Sent on by a Dimensional Reflect: it never comes back to, or carries off, someone who did not throw it. */
  ported?: boolean;
  /** Knocks down whatever it hits (the last shot of a Repulsion Blaster). */
  heavy?: boolean;
  /** Recent positions for the trail (newest last). */
  readonly trail: Vec2[];
  /** Height the shot is drawn at (a gun's muzzle); the default bolt height when absent. */
  z?: number;
  /**
   * A circle the shot never leaves (Mindstorm, Addendum 6): it is destroyed when it crosses the edge, measured from the centre,
   * and it can only hurt a fighter whose centre is inside.
   */
  clip?: { readonly x: number; readonly y: number; readonly radiusM: number };
}

/** A continuous beam pouring from a caster (Fire Beam). Origin and end are refreshed every step. */
export interface Beam {
  readonly casterId: string;
  readonly def: AbilityDef;
  /** Where it points (turns while steered). */
  dir: Vec2;
  ageS: number;
  /** Time since the last damage tick. */
  sinceTickS: number;
  /** Where it starts (in front of the caster's hands) and where it ends (its reach, or a wall). */
  from: Vec2;
  to: Vec2;
  /** It ends inside a Dimensional Reflect this step. */
  swallowed?: boolean;
  /** Fighters it touched on the last tick (presentation: burning contact points). */
  touching: string[];
  /** It has hit someone already (the first contact plays the impact sound). */
  landed: boolean;
  /** Seconds of unbroken contact per fighter (the damage build-up); dropped when contact breaks. */
  contact: Map<string, number>;
}

export interface FireZone {
  readonly casterId: string;
  readonly x: number;
  readonly y: number;
  readonly radiusM: number;
  readonly lifeS: number;
  ageS: number;
  readonly burn: Burn;
}

/** A lingering gas cloud: each target is hit once while it is armed (see `CloudSpec`). */
export interface Cloud {
  readonly casterId: string;
  readonly def: AbilityDef;
  readonly x: number;
  readonly y: number;
  readonly radiusM: number;
  readonly lifeS: number;
  armS: number;
  ageS: number;
  /** Fighters already hit by this cloud. */
  readonly hit: Set<string>;
  /** A landmine that has not gone off yet (Chemical Trap): drawn as a mine, no gas, no effect. */
  mine?: NonNullable<CloudSpec['mine']> & { dormantS: number };
  /** The burst of a magnetic mine drags its victims in instead of pushing them out. */
  pullIn?: boolean;
  /** A fog (Plague Bloom): its per-fighter seconds spent inside, and its rules. */
  fog?: NonNullable<CloudSpec['fog']>;
  readonly dwellS: Map<string, number>;
  /** Seconds each target has spent outside a fog since leaving it (its damage ramp resets after the fog's `ramp.resetS`). */
  readonly outS: Map<string, number>;
}

/** A lobbed grenade in flight, lying where it landed, or stuck to an enemy (see `GrenadeDelivery`). */
export interface Grenade {
  readonly casterId: string;
  readonly def: AbilityDef;
  readonly from: Vec2;
  readonly to: Vec2;
  x: number;
  y: number;
  /** Height above the floor, metres. */
  z: number;
  /** 0..1 along its arc while flying. */
  k: number;
  state: 'flying' | 'landed' | 'stuck';
  /** Seconds until it goes off (counting only once landed or stuck). */
  fuseLeftS: number;
  /** The fighter it is stuck to. */
  stuckTo?: string;
  ageS: number;
}

/** A target swept up by a tornado (see `ProjectileDelivery.lift`): rising, then falling to take the fall damage. */
interface LiftAction {
  readonly kind: 'lift';
  readonly casterId: string;
  readonly targetId: string;
  readonly def: AbilityDef;
  readonly dir: Vec2;
  ageS: number;
  /** Where the target is, for the funnel. */
  x: number;
  y: number;
  readonly spec: {
    readonly liftS: number;
    readonly liftM: number;
    readonly fallDamage: number;
    readonly immuneS: number;
    /** Uppercut Combo: the other hand's punch while the target is still rising, which sends it straight back down. */
    readonly followUp?: { readonly atS: number; readonly payload: AbilityPayload };
  };
  /** Set once the follow-up has landed: when, and how high the target was. */
  punched?: { readonly atS: number; readonly fromM: number };
}

/** A rocket fist flying out and back (see `FistDelivery`). */
/** How long a rocket fist stays at full reach, seconds. */
const FIST_HOLD_S = 0.12;

interface FistAction {
  readonly kind: 'fist';
  readonly casterId: string;
  readonly def: AbilityDef;
  readonly dir: Vec2;
  ageS: number;
  /** How far out the fist is now, metres. */
  extentM: number;
  readonly hit: Set<string>;
}

/** A combat drone hovering by its owner (see `DroneDelivery`). */
/** A harmless afterimage left behind (see `DashDelivery.decoy`). */
export interface Decoy {
  readonly casterId: string;
  readonly def: AbilityDef;
  readonly x: number;
  readonly y: number;
  readonly dir: Vec2;
  ageS: number;
  readonly lifeS: number;
}

/** Auto Repair's engine box and wire (see `RepairDelivery`). */
export interface Repair {
  readonly casterId: string;
  readonly def: AbilityDef;
  readonly x: number;
  readonly y: number;
  hp: number;
  ageS: number;
  wireCut: boolean;
}

/** Mechanical Upgrade's shoulder launchers: each one's remaining hit points (0 = destroyed) and when it fires next. */
export interface LauncherSet {
  readonly casterId: string;
  readonly def: AbilityDef;
  ageS: number;
  readonly hp: number[];
  readonly fireInS: number[];
  /** Foes a rocket was just sent at, and the set age until which none is aimed at them again. */
  readonly spared: Map<string, number>;
}

export interface Drone {
  readonly casterId: string;
  readonly def: AbilityDef;
  x: number;
  y: number;
  hp: number;
  ageS: number;
  fireInS: number;
  /** Where it last aimed, for the view. */
  aimX: number;
  aimY: number;
}

/** A spin in progress (see `WhirlDelivery`). */
interface WhirlAction {
  readonly kind: 'whirl';
  readonly casterId: string;
  readonly def: AbilityDef;
  ageS: number;
  sinceTickS: number;
  /** A steered spin: where it is moving now, and the time left in its winding down once ended (null while it spins). */
  vel: Vec2;
  endLeftS: number | null;
}

/** A timed run of blows (see `FlurryDelivery`). */
interface FlurryAction {
  readonly kind: 'flurry';
  readonly casterId: string;
  readonly def: AbilityDef;
  ageS: number;
  /** Where he is steered (the way he walks). */
  dir: Vec2;
  /** Where he faces: `dir`, or towards the enemy a tracking flurry has found. */
  face: Vec2;
  /** Index of the next blow to land, and the leap in progress (metres left). */
  next: number;
  leapLeftM: number;
  /** The blow that just landed and how long ago, for the caster's animation. */
  lastHit: number;
  sinceHitS: number;
  /** The blow that just landed was an uppercut (an enemy was close, see `FlurryHit.uppercut`). */
  lastUpper: boolean;
  /** How many blows so far hit someone (a `FlurryHit.finisher` grows with them). */
  landed: number;
  /** Time the blows' clock has run: it stops while no enemy is in reach of an `engageM` flurry (otherwise equal to `ageS`). */
  blowS: number;
  /** For the animation: an enemy is in reach, and he is walking. */
  engaged: boolean;
  moving: boolean;
}

/** A parry stance up (see `ParryDelivery`): the next attack from the front is deflected and answered. */
export interface Parry {
  readonly casterId: string;
  readonly def: AbilityDef;
  leftS: number;
  readonly totalS: number;
}

interface JudgementAction {
  readonly kind: 'judgement';
  readonly casterId: string;
  readonly def: AbilityDef;
  readonly origin: Vec2;
  /** The enemy being rushed now; with `multi`, `targetIds` is everyone in range in the order he runs through them. */
  targetId: string | null;
  readonly targetIds: string[];
  /** Which of `targetIds` he is rushing. */
  leg: number;
  /** 'rush' to the target, 'cut' the strikes, 'wait' for the blow to land after returning. */
  phase: 'rush' | 'cut' | 'wait';
  t: number;
  cuts: number;
}

/** Shadow Step in progress: the dash at the enemy, then the cut from behind. */
interface ShadowStepAction {
  readonly kind: 'shadowStep';
  readonly casterId: string;
  readonly def: AbilityDef;
  readonly targetId: string | null;
  readonly dir: Vec2;
  t: number;
}

/** A Death Mark in progress (see `MarkDelivery`). */
export interface DeathMark {
  readonly casterId: string;
  readonly targetId: string;
  readonly def: AbilityDef;
  /** Stalking (the charge) or ready (the next landed attack is multiplied). */
  phase: 'stalk' | 'ready';
  leftS: number;
  ageS: number;
}

/** How far the roots of a Raja Paya ring have spread from its centre (metres): zero when cast, the full radius when the warning ends. */
export function rootFront(t: Pick<Telegraph, 'radiusM' | 'ageS' | 'durationS'>): number {
  return t.radiusM * Math.min(1, Math.max(0, t.ageS / t.durationS));
}

export interface Telegraph {
  readonly casterId: string;
  readonly def: AbilityDef;
  x: number;
  y: number;
  readonly radiusM: number;
  readonly durationS: number;
  ageS: number;
  /** Follows the caster (a ring around it) instead of staying put. */
  readonly onCaster: boolean;
  /** A ring placed at a spot (aimed nova): it erupts there when its warning ends. */
  readonly erupts?: boolean;
  /** Shots already loosed while this ring built (Mindstorm). */
  volleysFired?: number;
  /** Fighters the growing roots (Raja Paya) have reached so far: only they are hit when the blast lands. */
  gripped?: Set<string>;
}

/** Crystal Prison in progress (see `LegTrapDelivery`): the crystals forming, then the legs held until the host says they are free. */
export interface PrisonTrack {
  readonly casterId: string;
  readonly targetId: string;
  readonly def: AbilityDef;
  phase: 'form' | 'held';
  ageS: number;
  /** A grounded target left the floor while the crystals formed (it escapes). */
  jumped: boolean;
}

/** A patch of glowing crystal laid under a Crystal Slide. */
export interface SlideMark {
  readonly casterId: string;
  readonly x: number;
  readonly y: number;
  ageS: number;
  readonly lifeS: number;
}

/** Rewind Time in progress (see `RewindTimeDelivery`): where he started, the damage he has really received since, and the path walked. */
export interface RewindTrack {
  readonly casterId: string;
  readonly def: AbilityDef;
  readonly origin: Vec2;
  ageS: number;
  received: number;
  readonly path: Vec2[];
  sinceSampleS: number;
  /** After the rewind: the path replays backwards over this long, for the effect and the cooldown. */
  replayLeftS: number;
  replayTotalS: number;
}

/** Age Acceleration running on a target (for the effect, and so the ability's cooldown waits for it). */
export interface AgeTrack {
  readonly casterId: string;
  readonly targetId: string;
  readonly def: AbilityDef;
  ageS: number;
  readonly durationS: number;
}

/** Time Stop running (see `TimeStopDelivery`). */
export interface TimeStopState {
  readonly casterId: string;
  readonly def: AbilityDef;
  leftS: number;
  readonly totalS: number;
}

interface DashAction {
  readonly kind: 'dash';
  readonly casterId: string;
  readonly def: AbilityDef;
  readonly dir: Vec2;
  /** An arcing dash's turn off its line at the start, radians (signed). */
  bend?: number;
  remainingS: number;
  /** Time since the dash started. */
  ageS: number;
  readonly hit: Set<string>;
  sinceTrailM: number;
  /** Metres since the last afterimage was left (Chronos's Afterimage). */
  sinceImageM: number;
  lastX: number;
  lastY: number;
  /** How long the charge has been held up by something it is smashing (it stops if it never gives). */
  stuckS: number;
}

/** A charge held up this long by something that will not give stops against it. */
const CHARGE_STUCK_S = 0.12;
/** A thrown hook bites into the floor this far short of whatever stops it, and needs at least this much line to pull on (metres). */
const HOOK_CLEAR_M = 0.2;
const HOOK_MIN_M = 0.6;

interface LeapAction {
  readonly kind: 'leap';
  readonly casterId: string;
  readonly def: AbilityDef;
  readonly from: Vec2;
  readonly to: Vec2;
  t: number;
  readonly telegraph: Telegraph;
  /** Volleys (or Hailing Light bolts) already loosed. */
  volleysFired: number;
  /** The shots a volley carries: the ability with a projectile delivery and the volley's payload. */
  readonly volleyDef?: AbilityDef;
  /** Gravehook Launch: seconds the sickle takes to embed before the pull begins, and where it is anchored. */
  delayS: number;
  readonly anchor?: Vec2;
  /** Cast while the caster's buff empowers leaps (Bohemeth's ultimate): flies further, lands harder and looks different. */
  readonly empowered: boolean;
  /** The range, air time and peak this leap really has. */
  readonly form: { readonly maxRangeM: number; readonly airS: number; readonly peakM: number };
  /** The direction the first volley points (towards where the leap was aimed). */
  readonly baseDir: Vec2;
}

/** One bolt of Hailing Light on its way down: where it strikes, how long it has fallen, and the big circle it must also be inside. */
export interface HailBolt {
  readonly casterId: string;
  readonly def: AbilityDef;
  readonly x: number;
  readonly y: number;
  ageS: number;
  readonly fallS: number;
  readonly impactRadiusM: number;
  readonly centre: Vec2;
  readonly areaRadiusM: number;
}

/** A target being dragged to its caster (Grave Chains). */
interface PullAction {
  readonly kind: 'pull';
  readonly casterId: string;
  readonly targetId: string;
  /** The ability that set this pull going (its cooldown waits for the pull to finish). */
  readonly abilityId?: string;
  readonly speedMps: number;
  readonly stopM: number;
  /** What the caster does when the target arrives (Chain Grab's punch), and from which ability. */
  readonly followUp?: AbilityPayload;
  /** Seconds the arrived target is held while the blow is drawn (see `pull.followWindupS`). */
  readonly followWindupS?: number;
  /** How long the blow has been drawing (null until the target arrives). */
  windupAgeS: number | null;
  /** The caster has sprung off the floor for the knee (Jerat Rawa) and is still to come down; `landS` counts the descent once the knee has landed. */
  jumped?: boolean;
  landS?: number;
  readonly followFx?: { readonly def: AbilityDef };
  /** Drag the target to this spot instead of to the caster (Temporal Echo). */
  readonly toPoint?: Vec2;
  ageS: number;
}

/** A seized target hoisted overhead, then slammed down (Grapple Slam). */
interface GrabAction {
  readonly kind: 'grab';
  readonly casterId: string;
  readonly targetId: string;
  readonly def: AbilityDef;
  readonly dir: Vec2;
  ageS: number;
  /** Vampiric Devour: the bite has landed. */
  bitten?: boolean;
  /** Vampiric Devour: the age of the last drain effect. */
  drainedAtS?: number;
  /** Vigorous Infection: the biter's health when it seized, the acid chip damage per second now, and the age of the next bite. */
  casterHp0?: number;
  chipDps?: number;
  biteAtS?: number;
}

/** Spin Cycle under way (see `SpinDelivery`): the clap, the leg grab and the swing, or the swing of a held object. */
interface SpinAction {
  readonly kind: 'spin';
  readonly casterId: string;
  readonly def: AbilityDef;
  readonly dir: Vec2;
  readonly variant: 'object' | 'opponent';
  readonly targetId: string | null;
  phase: 'clap' | 'grab' | 'spin';
  /** Seconds in the current phase, and since the ability's delivery began. */
  t: number;
  elapsedS: number;
  readonly turns: number;
  /** Seconds the swing lasts. */
  readonly spinS: number;
  /** The angle the target (or object) starts at, round the caster. */
  readonly angle0: number;
  clapped: boolean;
  /** Fighters already struck by the swinging object. */
  readonly struck: Set<string>;
  /** Where the caster began, and the last place the swung body was commanded to: the swing lets go if either goes wrong (a wall in the way, a shove). */
  readonly startX: number;
  readonly startY: number;
  lastSpot: Vec2 | null;
  /** Seconds the swung body has been well away from where it was put. */
  offS: number;
}

/** Quake Barrage under way (see `BarrageDelivery`). */
interface BarrageAction {
  readonly kind: 'barrage';
  readonly casterId: string;
  readonly def: AbilityDef;
  /** Seconds since it began, since the last punch, and how long no enemy has been in reach. */
  ageS: number;
  sinceS: number;
  lostS: number;
  /** Punches thrown so far (landed or not), landed ones, and the finisher's wind-up (null until it starts). */
  thrown: number;
  landed: number;
  finisherS: number | null;
}

/** A swung fighter flying off along the aim after the release (Spin Cycle), until it travels its distance or hits something. */
interface FlingAction {
  readonly kind: 'fling';
  readonly casterId: string;
  readonly targetId: string;
  readonly def: AbilityDef;
  readonly dir: Vec2;
  ageS: number;
  travelledM: number;
  lastX: number;
  lastY: number;
  blocked: boolean;
}

/** A knife assault under way: rushing in, stabbing, springing back (Shroud). */
interface AssaultAction {
  readonly kind: 'assault';
  readonly casterId: string;
  readonly def: AbilityDef;
  /** Who it rushes at first, then whoever the chain (Voltage Rush) has moved on to. */
  targetId: string | null;
  dir: Vec2;
  phase: 'approach' | 'stab' | 'retreat';
  /** Seconds in the current phase. */
  t: number;
  /** Stabs made so far. */
  stabs: number;
  /** Blows landed on each enemy so far (the chain spreads them out). */
  readonly struck: Map<string, number>;
}

type Action =
  | DashAction
  | LeapAction
  | PullAction
  | GrabAction
  | AssaultAction
  | SpinAction
  | BarrageAction
  | FlingAction
  | JudgementAction
  | ShadowStepAction
  | LiftAction
  | FistAction
  | WhirlAction
  | FlurryAction;

/** How a grab turned out, for the caster's animation. */
export type GrabOutcome =
  | { readonly state: 'miss' }
  | { readonly state: 'hold' }
  | { readonly state: 'slam'; sinceS: number };

/** A pull never lasts longer than this (it gives up if something holds the target back). */
const PULL_MAX_S = 1.2;
/** Jerat Rawa's knee (owner, 16/12/2026): he springs this high so the knee meets the held head, then comes back down over `KNEE_LAND_S`. */
export const KNEE_JUMP_M = 0.62;
const KNEE_LAND_S = 0.2;
/** How far the knee's owner stays from the head's edge at contact, and the top speed of his leap in (m, m/s). */
const KNEE_CONTACT_M = 0.35;
const KNEE_LUNGE_MPS = 7;

const TRAIL_SPACING_M = 0.45;
/** How much further than its outward range a returning weapon may fly on its way home before it gives up. */
const RETURN_RANGE_FACTOR = 3;
const TRAIL_POINTS = 8;
/**
 * Where a gun's muzzle is in the world: out along the aim by its on-screen reach (the isometric view shortens a world metre by `shown`), at
 * the gun's height. The reach is capped so a shot never starts beyond a target standing close.
 */
function muzzleSpot(
  at: Vec2,
  dir: Vec2,
  mz: { heightM: number; reachM: number } | undefined,
  fallbackM: number,
): Vec2 & { z?: number } {
  if (!mz) return { x: at.x + dir.x * fallbackM, y: at.y + dir.y * fallbackM };
  const shown = Math.hypot((dir.x - dir.y) * Math.SQRT1_2, (dir.x + dir.y) * Math.SQRT1_2 * 0.5) || 1;
  const out = Math.min(1.4, mz.reachM / shown);
  return { x: at.x + dir.x * out, y: at.y + dir.y * out, z: mz.heightM };
}

/** A projectile flies at chest height: it starts this far in front of the caster. */
const MUZZLE_M = 0.5;
/** A beam pours from just in front of the caster's hands. */
const BEAM_MUZZLE_M = 0.45;

/** Turns tried, in order, when a retreating blink meets a wall (straight away first). */
const RETREAT_TURNS_DEG = [0, 30, -30, 60, -60, 90, -90, 120, -120] as const;
/** How far short of a wall a blink stops, metres. */
const WALL_CLEARANCE_M = 0.5;
/** A lobbed grenade leaves the hand this high, and only sticks to a body below this height, metres. */
const GRENADE_RELEASE_HEIGHT_M = 1.3;
/** A lifted target falls for this long, seconds. */
const LIFT_FALL_S = 0.4;
const GRENADE_STICK_MAX_Z_M = 1.9;
/** Out of the hand, a grenade ignores bodies for this long a flight (it cannot stick to its own thrower's side). */
const GRENADE_ARM_K = 0.12;

/** A heavy flurry's step into a blow starts this long before it lands, and only while there is this much room in front of the target. */
/** How long before a flurry ends its finisher lands, seconds. */
const FLURRY_FINISHER_LEAD_S = 0.05;
const FLURRY_STEP_BEFORE_S = 0.2;
const FLURRY_STEP_CLEAR_M = 0.5;
/** How fast a steered flurry can turn to follow its caster's steering, radians per second. */
/** How far a tracking flurry looks for an enemy to face, metres from his feet. */
const FLURRY_TRACK_M = 6;
const FLURRY_TURN_RAD_PER_S = 7;
/** How fast a tracking flurry turns to keep facing its enemy, radians per second (about a half turn in a quarter second). */
const FLURRY_TRACK_TURN_RAD_PER_S = 12;

const rotate = (v: Vec2, rad: number): Vec2 => ({
  x: v.x * Math.cos(rad) - v.y * Math.sin(rad),
  y: v.x * Math.sin(rad) + v.y * Math.cos(rad),
});

/**
 * Sky Dive's flight (owner, 26/12/2026: "more diagonal and then diving down straight to the opponent like the eagle"): a long diagonal climb that covers most
 * of the ground, a moment at the top all but over the spot, then a stoop that gathers speed all the way down.
 */
const SWOOP_TOP = 0.46;
const SWOOP_STOOP = 0.56;
const swoopHeight = (u: number, peakM: number): number => {
  if (u < SWOOP_TOP) return peakM * Math.sin((Math.PI / 2) * (u / SWOOP_TOP));
  if (u < SWOOP_STOOP) return peakM;
  return peakM * (1 - ((u - SWOOP_STOOP) / (1 - SWOOP_STOOP)) ** 1.9);
};
/** Hailing Light's flight: a smooth climb in the first fifth, hanging at the top while the bolts fall, then a soft drop to the ground at the very end. */
const hailHeight = (u: number, peakM: number): number => {
  const ease = (x: number): number => x * x * (3 - 2 * x);
  if (u < 0.2) return peakM * ease(u / 0.2);
  if (u > 0.92) return peakM * ease((1 - u) / 0.08);
  return peakM;
};
/** Its travel along the floor: full pace through the climb, a third of it in the stoop. The factor makes the whole flight cover the whole way. */
const swoopSpeedFactor = (u: number): number => {
  const k = Math.min(1, Math.max(0, (u - SWOOP_TOP) / (SWOOP_STOOP - SWOOP_TOP)));
  return 1.6103 * Math.min(1, u / 0.1) * (1 - 0.72 * k * k * (3 - 2 * k));
};

const norm = (v: Vec2): Vec2 => {
  const l = Math.hypot(v.x, v.y);
  return l > 1e-6 ? { x: v.x / l, y: v.y / l } : { x: 1, y: 0 };
};

/** Gap kept between a grabber and the target it holds, metres (they must not touch). */
const GRAB_HOLD_GAP_M = 0.12;
/** Spin Cycle: the swing takes this much longer than its full-speed turns, as it builds up speed. */
const SPIN_RAMP = 1.3;
/** Seconds between a Flashstep and the extra one an Overdrive allows. */
const FLASH_CHAIN_GAP_S = 0.25;
/** How the swing's angle builds with its progress (slow to start, fastest at the release). */
const SPIN_EASE = 1.6;
/** Fastest a swung body is driven to keep its place in the circle, m/s. */
const SPIN_MAX_DRIVE_MPS = 32;
/** The swung body lets go if it stays further than this from where it was put for this long, or the swinger is pushed this far from where he began (a wall, a shove, a stray impulse): never a runaway. */
const SPIN_BREAK_OFF_M = 1.4;
const SPIN_BREAK_OFF_S = 0.3;
const SPIN_BREAK_SWINGER_M = 2.5;

/** Which arm throws punch number `n` of a Quake Barrage: the four in turn, with an occasional double on one pair so it never reads as a fixed count. */
export function barrageArm(n: number): 0 | 1 | 2 | 3 {
  const order = [0, 1, 2, 3, 0, 3, 2, 1, 0, 2, 1, 3] as const;
  return order[n % order.length]!;
}

/** How many times Spin Cycle swings a body of this weight (lighter: more; heavier: fewer). */
export function spinTurns(d: SpinDelivery, massKg: number): number {
  return Math.max(d.turns.min, Math.min(d.turns.max, Math.round((d.turns.base * d.turns.refKg) / Math.max(1, massKg))));
}
/** Within this of the hold point the held target is simply left still, metres. */
const GRAB_SETTLE_M = 0.02;
/** The fastest a held target is carried to its hold point, and how hard it is pulled in per second of distance. */
const GRAB_MAX_SPEED_MPS = 14;
const GRAB_GAIN_PER_S = 16;

export class AbilityWorld {
  readonly projectiles: Projectile[] = [];
  /** Temporal Echo marks waiting to snap their target back (Chronos). */
  readonly drones: Drone[] = [];
  readonly repairs: Repair[] = [];
  readonly launchers: LauncherSet[] = [];
  readonly decoys: Decoy[] = [];
  readonly rewinds: RewindTrack[] = [];
  readonly ages: AgeTrack[] = [];
  stop: TimeStopState | null = null;
  /** Where each fighter stood over the last few seconds (for Rewind Step), newest last. */
  private readonly history = new Map<string, { t: number; x: number; y: number }[]>();
  private historyDueS = 0;
  readonly beams: Beam[] = [];
  readonly zones: FireZone[] = [];
  readonly clouds: Cloud[] = [];
  readonly grenades: Grenade[] = [];
  readonly parries: Parry[] = [];
  /** Boomerangs caught by their thrower this step, waiting for the scene to shorten the cooldown (`takeCatches`). */
  private readonly catches: { casterId: string; abilityId: string; cooldownS: number; item: AbilityDef['castItem'] }[] =
    [];
  private readonly caught: { abilityId: string; cooldownS: number; item: AbilityDef['castItem'] }[] = [];
  readonly prisons: PrisonTrack[] = [];
  readonly slideTrail: SlideMark[] = [];
  /** Inkmaster's living ink: serpent, dragon, cyclone and the Masterpiece ritual. */
  readonly ink = new InkWorld(
    (c, at, r, h) => this.nearestEnemy(c, at, r, h),
    (f, c, h) => this.friendly(f, c, h),
  );
  /** Magix's props: the 52 cards, the hat's sword and bomb. */
  readonly magix = new MagixWorld(
    (c, at, r, h) => this.nearestEnemy(c, at, r, h),
    (f, c, h) => this.friendly(f, c, h),
    () => this.rng(),
  );
  /** Geargrind's Laser Pylons: attack pillars that fall from the sky and fire lasers across the arena. */
  readonly pylons = new PylonWorld(
    (c, at, r, h) => this.nearestEnemy(c, at, r, h),
    (f, c, h) => this.friendly(f, c, h),
    (h, c, t, pl, dir, flash, id, def) => this.hit(h, c, t, pl, dir, flash, id, def),
    () => this.projectiles,
  );
  /** Brock's stone: the wall, the cannon rocks, the step line, the fist, the hands and the cataclysm. */
  readonly stone = new StoneWorld(
    (c, at, r, h) => this.nearestEnemy(c, at, r, h),
    (f, c, h) => this.friendly(f, c, h),
    () => this.rng(),
    (c, def, dir, f, spec, h) => this.beginLift(c, def, dir, f, { ...spec, immuneS: 0 }, h),
  );
  /** Necro's Soul Tether symbols. */
  readonly seals = new SoulSealWorld((f, casterId, host) => this.friendly(f, casterId, host));
  /** Hexon's chains. */
  readonly witch = new WitchWorld(
    (f, casterId, host) => this.friendly(f, casterId, host),
    (h, c, t, pl, dir, flash, id, def) => this.hit(h, c, t, pl, dir, flash, id, def),
  );
  /** Zanei's statue, feint, clones, tornadoes, zone, spikes and rush. */
  readonly shades = new ShadeWorld(
    (c, at, r, h) => this.nearestEnemy(c, at, r, h),
    (f, casterId, host) => this.friendly(f, casterId, host),
    (h, c, t, pl, dir, flash, id, def) => this.hit(h, c, t, pl, dir, flash, id, def),
    () => this.rng(),
  );
  /** Riftwalker's portals. */
  /** Mimic's animal forms. */
  readonly beast = new BeastWorld(
    (casterId, at, rangeM, host) => this.nearestEnemy(casterId, at, rangeM, host),
    (f, casterId, host) => this.friendly(f, casterId, host),
  );

  readonly rift = new RiftWorld(
    (c, at, r, h) => this.nearestEnemy(c, at, r, h),
    (f, c, h) => this.friendly(f, c, h),
    (h, c, t, pl, dir, flash, id, def) => this.hit(h, c, t, pl, dir, flash, id, def),
    {
      shot: (p) => this.projectiles.push(p),
      beam: (b) => this.pours.push(b),
      pouring: (c) => this.pours.some((b) => b.casterId === c),
    },
  );
  /** Beams coming out of a Dimensional Reflect's second portal: nobody holds them, so they pour from where they start whatever their owner does. */
  readonly pours: Beam[] = [];
  /** Prismor's Crystal Wall: a curved wall of solid crystal that nothing can hurt or move. */
  readonly crystalWalls = new CrystalWallWorld();
  /** Aquaris's water: Surf, Rising Currents and Ocean's Wrath. */
  readonly water = new WaterWorld(
    (c, at, r, h) => this.nearestEnemy(c, at, r, h),
    (f, c, h) => this.friendly(f, c, h),
    (h, c, t, pl, dir, flash, id, def) => this.hit(h, c, t, pl, dir, flash, id, def),
    (c, def, dir, f, spec, h) => this.beginLift(c, def, dir, f, { ...spec, immuneS: 0 }, h),
    () => this.rng(),
  );
  /** Reson's Shatterwave: the great fronts of sound. */
  readonly sound = new SoundWorld(
    (f, c, h) => this.friendly(f, c, h),
    (h, c, t, pl, dir, flash, id, def) => this.hit(h, c, t, pl, dir, flash, id, def),
  );
  /** The dice of Crystal Arsenal and the scatter of Shard Volley and Crystal Groundstrike (seedable for tests). */
  constructor(private readonly rng: () => number = Math.random) {}

  /** Illusion Surgery, where it is up (TD-381). */
  readonly illusions: Illusion[] = [];
  /** An online screen: the server says where the illusions are, so none is made or changed here. */
  illusionsRemote = false;

  illusionOf(casterId: string): Illusion | null {
    return this.illusions.find((i) => i.casterId === casterId) ?? null;
  }

  /** The false images as targets: `friendly` hides them from the caster's own side. */
  imageTargets(real: readonly AbilityTarget[]): AbilityTarget[] {
    const out: AbilityTarget[] = [];
    for (const ill of this.illusions) {
      const caster = real.find((f) => f.id === ill.casterId);
      if (!caster) continue;
      for (const d of ill.figures)
        if (d.goneS === null)
          out.push({ ...caster, id: imageId(ill.casterId, d.id), x: d.x, y: d.y, facing: { x: d.dx, y: d.dy } });
    }
    return out;
  }

  /** `attackerId`'s attack reached false image `k`: it vanishes, and the striker is stunned at the next update. */
  strikeImage(ill: Illusion, k: number, attackerId: string): void {
    if (!this.illusionsRemote && popImage(ill, k)) ill.wrong.push(attackerId);
  }

  /** A blow of `attackerId`'s landed on `targetId`: if that is a caster hiding among his images, he has been found. */
  identify(attackerId: string, targetId: string): void {
    const ill = this.illusionOf(targetId);
    if (ill && !this.illusionsRemote) findReal(ill, attackerId);
  }

  /** A found caster has faded from whoever found him: neither can touch the other until the illusion ends. */
  veiled(a: string, b: string): boolean {
    for (const i of this.illusions)
      if ((i.casterId === a && i.found.includes(b)) || (i.casterId === b && i.found.includes(a))) return true;
    return false;
  }

  /**
   * The caster swaps places with a false image (the one toward `want`, else any). False when there is no illusion or no image left, so the button is
   * then just a button on cooldown.
   */
  swapIllusion(casterId: string, want: Vec2 | null, host: AbilityHost): boolean {
    const ill = this.illusionOf(casterId);
    if (!ill || !ill.figures.some((d) => d.goneS === null)) return false;
    if (this.illusionsRemote || ill.swapCdS > 0) return true;
    const caster = host.fighters().find((f) => f.id === casterId);
    if (!caster) return false;
    const d = swapChoice(ill, caster, want, this.rng);
    if (!d) return true;
    const from = { x: caster.x, y: caster.y };
    if (!host.teleport?.(casterId, d)) return true;
    host.face?.(casterId, { x: d.dx, y: d.dy });
    // The place he left is taken by the image, so no figure on screen moves.
    d.x = from.x;
    d.y = from.y;
    ill.swaps++;
    ill.swapCdS = this.illusionSwapS.get(casterId) ?? 0;
    return true;
  }

  private readonly illusionSwapS = new Map<string, number>();
  private readonly illusionStunS = new Map<string, number>();

  /** What the images of `casterId` move among: the floor, its enemies, and whatever of theirs is flying. */
  private decoyWorld(casterId: string, team: Illusion['team'], host: AbilityHost): DecoyWorld {
    const all = host.fighters().filter((f) => !parseImageId(f.id));
    const enemy = (id: string) => {
      if (id === casterId) return false;
      const t = all.find((f) => f.id === id)?.team;
      return team === undefined || t !== team;
    };
    const threats: Threat[] = [];
    for (const b of this.beams) {
      if (!enemy(b.casterId)) continue;
      const d = b.def.delivery;
      const halfM = d.type === 'beam' ? d.widthM / 2 : 0.3;
      threats.push({ x0: b.from.x, y0: b.from.y, x1: b.to.x, y1: b.to.y, halfM });
    }
    for (const p of this.projectiles)
      if (enemy(p.casterId))
        threats.push({ x0: p.x, y0: p.y, x1: p.x + p.dir.x * 4, y1: p.y + p.dir.y * 4, halfM: 0.2 });
    const caster = all.find((f) => f.id === casterId);
    const size = host.arenaSize?.() ?? { w: (caster?.x ?? 0) + 12, h: (caster?.y ?? 0) + 12 };
    const pace = host.pace?.(casterId) ?? { walkMps: 3, runMps: 5 };
    return {
      ...pace,
      free: (p) => host.imageSpot?.(p) !== false,
      anywhere: (rng) => ({ x: rng() * size.w, y: rng() * size.h }),
      enemies: all.filter((f) => f.hittable && enemy(f.id)),
      threats,
      rng: this.rng,
    };
  }

  /** The images burst out: two split from the caster himself, the rest all over the arena. */
  private startIllusion(
    casterId: string,
    spec: Extract<AbilityDef['delivery'], { type: 'illusion' }>,
    host: AbilityHost,
  ): void {
    const caster = host.fighters().find((f) => f.id === casterId);
    if (this.illusionsRemote || !caster) return;
    const old = this.illusions.findIndex((i) => i.casterId === casterId);
    if (old >= 0) this.illusions.splice(old, 1);
    const world = this.decoyWorld(casterId, caster.team, host);
    const figures: Illusion['figures'] = [];
    const count = Math.round(spec.count);
    for (let id = 0; id < count; id++) {
      const at = id < 2 ? caster : spreadSpot(world, [caster, ...figures], 2.5);
      if (at) figures.push(newDecoy(id, at, world));
    }
    // The two beside him peel away to either side.
    const turn = this.rng() * Math.PI * 2;
    for (const d of figures.slice(0, 2)) {
      const a = turn + d.id * Math.PI;
      d.mode = 'run';
      d.modeS = 0.9;
      d.tx = d.x + Math.cos(a) * 4;
      d.ty = d.y + Math.sin(a) * 4;
    }
    this.illusionSwapS.set(casterId, spec.swapCdS);
    this.illusionStunS.set(casterId, spec.stunS);
    this.illusions.push({
      casterId,
      team: caster.team,
      leftS: spec.durationS,
      durationS: spec.durationS,
      swapCdS: spec.swapCdS,
      swaps: 0,
      figures,
      nextId: count,
      pending: [],
      found: [],
      foundNow: [],
      wrong: [],
      penaltyS: new Map(),
      believed: new Map(),
      pops: [],
    });
  }

  private updateIllusions(dtS: number, host: AbilityHost): void {
    if (this.illusions.length === 0) return;
    for (let i = this.illusions.length - 1; i >= 0; i--) {
      const ill = this.illusions[i]!;
      ill.leftS -= dtS;
      ill.swapCdS = Math.max(0, ill.swapCdS - dtS);
      for (let p = ill.pops.length - 1; p >= 0; p--) {
        const pop = ill.pops[p]!;
        pop.ageS += dtS;
        if (pop.ageS >= ILLUSION_POP_S) ill.pops.splice(p, 1);
      }
      if (this.illusionsRemote) {
        // Between the server's words the figures carry on as they were going.
        for (const d of ill.figures) {
          d.x += d.vx * dtS;
          d.y += d.vy * dtS;
          d.ageS += dtS;
          if (d.goneS !== null) d.goneS += dtS;
        }
        continue;
      }
      stepFigures(ill, this.decoyWorld(ill.casterId, ill.team, host), dtS);
      for (const [who, s] of ill.penaltyS) ill.penaltyS.set(who, s - dtS);
      const stunS = this.illusionStunS.get(ill.casterId) ?? 0;
      for (const who of ill.wrong) {
        // A sweep that reached the real one as well was a right guess, so it costs nothing.
        if (ill.foundNow.includes(who) || (ill.penaltyS.get(who) ?? 0) > 0) continue;
        host.punishGuess?.(who, 0, stunS);
        ill.penaltyS.set(who, stunS);
      }
      ill.wrong.length = 0;
      ill.foundNow.length = 0;
      const up = host.fighters().some((f) => f.id === ill.casterId && f.hittable);
      if (ill.leftS <= 0 || !up) this.illusions.splice(i, 1);
    }
  }

  /** A lifted target cannot be lifted again until this time (Floating Prison's anti-lock rule), world seconds. */
  private readonly liftImmuneUntilS = new Map<string, number>();
  /** Targets that were just stunned by an ability with `stunImmuneS`: no ability can stun them again until this time (simulation seconds). */
  private readonly stunImmuneUntilS = new Map<string, number>();
  private nowS = 0;

  /** World seconds so far. */
  get timeS(): number {
    return this.nowS;
  }

  /** Repeating strikes still to swing (Ink Slash's 2nd and 3rd slash). */
  readonly strikes: {
    casterId: string;
    def: AbilityDef;
    d: StrikeDelivery;
    nextS: number;
    done: number;
    total: number;
    dir: Vec2;
  }[] = [];
  /** Extra Flashsteps still to come while an Overdrive lasts. */
  readonly flashChains: { casterId: string; def: AbilityDef; left: number; nextS: number }[] = [];
  /** Gunsmith's volleys still being fired. */
  /** Chrono Slash's delayed copies still to come (see `ProjectileDelivery.delayed`): where the first left from, and which way it flew. */
  readonly slashCopies: { casterId: string; def: AbilityDef; origin: Vec2; dir: Vec2; fired: number; nextS: number }[] =
    [];
  readonly bursts: { casterId: string; def: AbilityDef; dir: Vec2; fired: number; nextS: number }[] = [];
  /** Sweet Kiss's horned hearts clinging to their targets, each bursting exactly `fuseS` after it attached (see `ProjectileDelivery.heart`). */
  readonly hearts: { casterId: string; targetId: string; def: AbilityDef; ageS: number; x: number; y: number }[] = [];
  readonly marks: DeathMark[] = [];
  readonly telegraphs: Telegraph[] = [];
  /** Hailing Light bolts still falling (the renderer draws exactly these; the damage is resolved from the same list). */
  readonly hails: HailBolt[] = [];
  private readonly actions: Action[] = [];
  /** Grab outcomes by caster, kept until its next release (see grabOutcome). */
  private readonly grabOutcomes = new Map<string, GrabOutcome>();

  /** Leap height of a caster this step (render lift), or 0. */
  liftOf(casterId: string): number {
    const a = this.actions.find((x) => x.kind === 'leap' && x.casterId === casterId) as LeapAction | undefined;
    if (!a) return 0;
    const d = a.def.delivery;
    if (d.type !== 'leap') return 0;
    const u = Math.min(1, a.t / a.form.airS);
    if (d.hail) return hailHeight(u, a.form.peakM);
    return d.swoop ? swoopHeight(u, a.form.peakM) : 4 * a.form.peakM * u * (1 - u);
  }

  /**
   * The abilities of `casterId` that are still being executed past their cast: dashes, leaps, assaults, grabs, pulls,
   * beams, rings still warming up, and a Death Mark being stalked or waiting to be spent. Their cooldowns and
   * (for an ultimate) the meter's recharge must not start yet (owner, 20/11/2026).
   */
  /** Damage a fighter really received from an enemy (hit points actually removed); Rewind Time adds it up while it is running. */
  recordReceived(targetId: string, amount: number): void {
    if (amount <= 0) return;
    for (const r of this.rewinds) if (r.casterId === targetId && r.replayLeftS <= 0) r.received += amount;
  }

  /** Whose Time Stop is running, if any. */
  stopOf(): TimeStopState | null {
    return this.stop;
  }

  executingIds(casterId: string): Set<string> {
    const ids = new Set<string>();
    if (this.stop?.casterId === casterId) ids.add(this.stop.def.id);
    for (const r of this.rewinds) if (r.casterId === casterId) ids.add(r.def.id);
    for (const a of this.ages) if (a.casterId === casterId) ids.add(a.def.id);
    // Abilities that hold their cooldown until what they left behind is gone: shots in flight, fields, afterimages.
    for (const p of this.projectiles)
      if (p.casterId === casterId && p.def.holdsCooldown) ids.add(p.def.id.replace(/-shot$/, ''));
    for (const c of this.clouds) if (c.casterId === casterId && c.def.holdsCooldown && !c.mine) ids.add(c.def.id);
    for (const dc of this.decoys) if (dc.casterId === casterId && dc.def.holdsCooldown) ids.add(dc.def.id);
    for (const s of this.slashCopies) if (s.casterId === casterId) ids.add(s.def.id);
    for (const b of this.beams) if (b.casterId === casterId) ids.add(b.def.id);
    for (const b of this.bursts) if (b.casterId === casterId) ids.add(b.def.id);
    for (const a of this.actions) {
      if (a.casterId !== casterId) continue;
      if (a.kind === 'pull') {
        if (a.abilityId) ids.add(a.abilityId);
      } else ids.add(a.def.id);
    }
    for (const id of this.ink.runningIds(casterId)) ids.add(id);
    for (const id of this.magix.runningIds(casterId)) ids.add(id);
    for (const id of this.stone.runningIds(casterId)) ids.add(id);
    for (const id of this.crystalWalls.runningIds(casterId)) ids.add(id);
    for (const id of this.water.runningIds(casterId)) ids.add(id);
    for (const id of this.witch.runningIds(casterId)) ids.add(id);
    for (const id of this.shades.runningIds(casterId)) ids.add(id);
    const sounding = this.sound.runningId(casterId);
    if (sounding) ids.add(sounding);
    for (const id of this.rift.runningIds(casterId)) ids.add(id);
    for (const id of this.pylons.runningIds(casterId)) ids.add(id);
    // A form holds its own cooldown for as long as it lasts, and each animal ability while it is made.
    const form = this.beast.of(casterId);
    if (form && form.phase !== 'revert') ids.add(form.def.id);
    if (form?.move) ids.add(form.move.id);
    for (const t of this.telegraphs) if (t.casterId === casterId) ids.add(t.def.id);
    for (const m of this.marks) if (m.casterId === casterId) ids.add(m.def.id);
    for (const p of this.parries) if (p.casterId === casterId) ids.add(p.def.id);
    return ids;
  }

  /**
   * How much a caster's body has swollen right now (1 = normal): a ring with a `swell` grows the body toward that multiple as its warning builds
   * (Gutrot's Flesh Explosion). Presentation only.
   */
  swellOf(casterId: string): number {
    for (const t of this.telegraphs) {
      const d = t.def.delivery;
      if (t.casterId !== casterId || d.type !== 'nova' || d.swell === undefined) continue;
      return 1 + (d.swell - 1) * Math.min(1, t.ageS / Math.max(0.01, t.durationS));
    }
    return 1;
  }

  /** The caster's Death Mark, if it has one. */
  markOf(casterId: string): DeathMark | null {
    return this.marks.find((m) => m.casterId === casterId) ?? null;
  }

  /** The damage factor the caster's next landed attack gets (1 unless a Death Mark is ready). */
  markFactor(casterId: string): number {
    const m = this.markOf(casterId);
    const d = m?.def.delivery;
    return m?.phase === 'ready' && d?.type === 'mark' ? d.damageFactor : 1;
  }

  /** A hit on the caster, or an attack of its own, breaks a stalk in progress (not a ready mark). */
  cancelStalk(casterId: string, host: AbilityHost): boolean {
    const i = this.marks.findIndex((m) => m.casterId === casterId && m.phase === 'stalk');
    if (i < 0) return false;
    const m = this.marks[i]!;
    this.marks.splice(i, 1);
    const at = host.position(casterId);
    host.emit({
      kind: 'fizzle',
      ability: m.def.id,
      look: m.def.look,
      vfx: 'death-mark-broken',
      sfx: 'mark-break',
      x: at.x,
      y: at.y,
    });
    return true;
  }

  /** The ready mark is spent by a landed attack: the glow goes and the ability is finished. */
  consumeMark(casterId: string, host: AbilityHost): void {
    const i = this.marks.findIndex((m) => m.casterId === casterId && m.phase === 'ready');
    if (i < 0) return;
    const m = this.marks[i]!;
    this.marks.splice(i, 1);
    const at = host.position(casterId);
    host.emit({
      kind: 'impact',
      ability: m.def.id,
      look: m.def.look,
      vfx: 'death-mark-spent',
      sfx: 'mark-spent',
      x: at.x,
      y: at.y,
      radiusM: 0.8,
    });
  }

  /** The ability whose driven sequence (beam, burst, dash, leap, spin...) this caster is running, or null. */
  drivingDef(casterId: string): AbilityDef | null {
    const rift = this.rift.driving(casterId);
    if (rift) return rift;
    const beast = this.beast.driving(casterId);
    if (beast) return beast;
    const rush = this.shades.rushing(casterId);
    if (rush) return (rush as ShadeView & { readonly def?: AbilityDef }).def ?? null;
    // A beam holds its caster's cast open while it pours, so a hit can still end it (B4).
    const beam = this.beams.find((b) => b.casterId === casterId);
    if (beam) return beam.def;
    const burst = this.bursts.find((b) => b.casterId === casterId);
    if (burst) return burst.def;
    const act = this.actions.find(
      (a) =>
        (a.kind === 'dash' ||
          a.kind === 'leap' ||
          a.kind === 'assault' ||
          a.kind === 'spin' ||
          a.kind === 'barrage' ||
          a.kind === 'flurry' ||
          (a.kind === 'whirl' && a.def.delivery.type === 'whirl' && a.def.delivery.steered !== undefined)) &&
        a.casterId === casterId,
    );
    return act ? (act as { def: AbilityDef }).def : null;
  }

  /** Is this caster mid-dash or mid-leap (its body is driven by the world)? */
  driving(casterId: string): boolean {
    return this.drivingDef(casterId) !== null;
  }

  /**
   * A knife assault's state for the caster's animation: which stab (0, 1, 2) and how far through
   * it (0..1), or the retreat; null when none is under way.
   */
  assaultOf(casterId: string): {
    phase: 'approach' | 'stab' | 'retreat';
    stab: number;
    t: number;
    readonly dir: Vec2;
    readonly targetId: string | null;
  } | null {
    const a = this.actions.find((x) => x.kind === 'assault' && x.casterId === casterId) as AssaultAction | undefined;
    const d = a?.def.delivery;
    if (!a || d?.type !== 'assault') return null;
    if (a.phase === 'stab')
      return {
        phase: 'stab',
        stab: Math.max(0, a.stabs - 1),
        t: Math.min(1, a.t / d.stabIntervalS),
        dir: a.dir,
        targetId: a.targetId,
      };
    return { phase: a.phase, stab: 0, t: a.t, dir: a.dir, targetId: a.targetId };
  }

  /** Who is dragging whom right now (Grave Chains), for the chain drawn between them. */
  forEachPull(visit: (casterId: string, targetId: string) => void): void {
    for (const a of this.actions) if (a.kind === 'pull') visit(a.casterId, a.targetId);
  }

  /**
   * How a caster's grab is going, for its animation (owner, 13/11/2026: hit and miss look
   * different): 'miss' (nobody was in reach), 'hold' (hoisting), or 'slam' with the seconds since
   * the target hit the floor. Undefined when the caster has no grab under way.
   */
  grabOutcome(casterId: string): GrabOutcome | undefined {
    return this.grabOutcomes.get(casterId);
  }

  /** The parry stance this caster has up, if any. */
  parryOf(casterId: string): Parry | undefined {
    return this.parries.find((p) => p.casterId === casterId);
  }

  /** A counter answers a blow (Tactical Counter): `answer.shots` rounds at the nearest enemy from this caster, starting now. */
  startAnswer(casterId: string, def: AbilityDef, dir: Vec2): void {
    const d = def.delivery;
    if (d.type !== 'parry' || !d.answer) return;
    const a = d.answer;
    const shotDef: AbilityDef = {
      ...def,
      delivery: {
        type: 'projectile',
        speedMps: a.speedMps,
        radiusM: a.radiusM,
        maxRangeM: a.maxRangeM,
        burst: { count: a.shots, gapS: a.gapS, jitterRad: 0.02 },
        ...(a.muzzle ? { muzzle: a.muzzle } : {}),
      },
    };
    this.bursts.push({ casterId, def: shotDef, dir, fired: 0, nextS: this.nowS });
  }

  /** The stance is spent (it deflected something). */
  consumeParry(casterId: string): void {
    const i = this.parries.findIndex((p) => p.casterId === casterId);
    if (i >= 0) this.parries.splice(i, 1);
  }

  /** A caster's Final Judgement, for its animation: which phase, how many cuts so far, and the time into the phase. */
  judgementOf(casterId: string): { phase: 'rush' | 'cut' | 'wait'; cuts: number; t: number } | null {
    const a = this.actions.find((x) => x.kind === 'judgement' && x.casterId === casterId) as
      | JudgementAction
      | undefined;
    return a ? { phase: a.phase, cuts: a.cuts, t: a.t } : null;
  }

  /**
   * Tornado funnels to draw (Tornado Surge): the one flying from his hands (small) and the one lifting a target (full
   * size, only while it rises: it disappears as the target starts to fall).
   */
  get funnels(): { x: number; y: number; ageS: number; size: number; palette: MagicLook['palette'] | null }[] {
    const out: { x: number; y: number; ageS: number; size: number; palette: MagicLook['palette'] | null }[] = [];
    for (const p of this.projectiles) {
      const d = p.def.delivery;
      if (d.type === 'projectile' && p.def.look?.flight?.tornado)
        out.push({ x: p.x, y: p.y, ageS: p.travelledM / d.speedMps, size: 0.6, palette: p.def.look.palette });
    }
    for (const a of this.actions) {
      if (a.kind === 'lift' && a.def.look?.flight?.tornado && a.ageS < a.spec.liftS)
        out.push({ x: a.x, y: a.y, ageS: a.ageS + 0.3, size: 1, palette: a.def.look?.palette ?? null });
    }
    return out;
  }

  /** Cages of turning rings round targets lifted by Floating Prison: where, how far into the lift, and the palette. */
  get cages(): { x: number; y: number; ageS: number; heightM: number; palette: MagicLook['palette'] | null }[] {
    const out: { x: number; y: number; ageS: number; heightM: number; palette: MagicLook['palette'] | null }[] = [];
    for (const a of this.actions) {
      if (a.kind !== 'lift' || !a.def.look?.cage) continue;
      const rise = Math.min(1, a.ageS / a.spec.liftS);
      out.push({
        x: a.x,
        y: a.y,
        ageS: a.ageS,
        heightM: a.spec.liftM * rise * (2 - rise),
        palette: a.def.look.palette,
      });
    }
    return out;
  }

  /** A spin under way (Wind Blade), for the wing blades and the turning body. */
  whirlOf(
    casterId: string,
  ): { ageS: number; durationS: number; radiusM: number; speedMps: number; ending: number | null } | null {
    const a = this.actions.find((x) => x.kind === 'whirl' && x.casterId === casterId) as WhirlAction | undefined;
    const d = a?.def.delivery;
    return a && d?.type === 'whirl'
      ? {
          ageS: a.ageS,
          durationS: d.durationS,
          radiusM: d.radiusM,
          speedMps: Math.hypot(a.vel.x, a.vel.y),
          ending: a.endLeftS === null || !d.steered ? null : 1 - a.endLeftS / d.steered.endS,
        }
      : null;
  }

  /** An extended rocket fist (Geargrind): its direction, how far out it is and how far through it all `k`, or null when none is out. */
  fistOf(casterId: string): { ability: string; dirX: number; dirY: number; extentM: number; k: number } | null {
    const a = this.actions.find((x) => x.kind === 'fist' && x.casterId === casterId) as FistAction | undefined;
    if (a?.def.delivery.type !== 'fist') return null;
    const k = Math.min(1, a.ageS / (a.def.delivery.outS + FIST_HOLD_S + a.def.delivery.backS));
    return { ability: a.def.id, dirX: a.dir.x, dirY: a.dir.y, extentM: a.extentM, k };
  }

  /** How far through a Sky Dive's flight (0..1) the caster is, or null when not diving that way. */
  swoopOf(casterId: string): number | null {
    const a = this.actions.find((x) => x.kind === 'leap' && x.casterId === casterId) as LeapAction | undefined;
    const d = a?.def.delivery;
    return a && d?.type === 'leap' && d.swoop ? Math.min(1, a.t / d.airS) : null;
  }

  /** How high a grabbed fighter is hoisted this step (render lift), or 0. */
  heldLiftOf(targetId: string): number {
    const a = this.actions.find((x) => x.kind === 'grab' && x.targetId === targetId) as GrabAction | undefined;
    const d = a?.def.delivery;
    if (!a || d?.type !== 'grab') return 0;
    if (d.uppercut) return 0.15 * Math.min(1, a.ageS / 0.25);
    if (d.devour) return d.liftM * Math.min(1, a.ageS / d.devour.pullS);
    return d.liftM * Math.min(1, a.ageS / d.liftS);
  }

  /**
   * Vampiric Devour as it looks right now, for the drawing of both fighters: whether this fighter is the biter or the one bitten, which phase (the pull-in
   * or the drain after the bite), how far into that phase (0 to 1), and the direction from the biter to the victim. Null when no devour involves it.
   */
  devourOf(
    id: string,
    host: AbilityHost,
  ): { role: 'biter' | 'victim'; phase: 'pull' | 'drain'; k: number; outX: number; outY: number } | null {
    const a = this.actions.find(
      (x) =>
        x.kind === 'grab' &&
        (x.casterId === id || x.targetId === id) &&
        x.def.delivery.type === 'grab' &&
        x.def.delivery.devour,
    ) as GrabAction | undefined;
    const d = a?.def.delivery;
    if (!a || d?.type !== 'grab' || !d.devour) return null;
    const caster = host.fighters().find((f) => f.id === a.casterId);
    const target = host.fighters().find((f) => f.id === a.targetId);
    if (!caster || !target) return null;
    const dx = target.x - caster.x;
    const dy = target.y - caster.y;
    const len = Math.hypot(dx, dy) || 1;
    const pull = a.ageS < d.devour.pullS;
    return {
      role: a.casterId === id ? 'biter' : 'victim',
      phase: pull ? 'pull' : 'drain',
      k: pull ? a.ageS / d.devour.pullS : Math.min(1, (a.ageS - d.devour.pullS) / d.devour.drainS),
      outX: dx / len,
      outY: dy / len,
    };
  }

  /**
   * Vigorous Infection as it looks right now, for the drawing of both fighters: whether this one is the biter or the bitten, how far through the gap between
   * two bites it is (0 just after a bite landed, 1 as the next lands) and the direction from the biter to the victim. Null when no infection grip involves it.
   */
  infectionOf(
    id: string,
    host: AbilityHost,
  ): { role: 'biter' | 'victim'; k: number; sinceS: number; outX: number; outY: number } | null {
    const a = this.actions.find(
      (x) =>
        x.kind === 'grab' &&
        (x.casterId === id || x.targetId === id) &&
        x.def.delivery.type === 'grab' &&
        x.def.delivery.infection,
    ) as GrabAction | undefined;
    const d = a?.def.delivery;
    if (!a || d?.type !== 'grab' || !d.infection || a.biteAtS === undefined) return null;
    const caster = host.fighters().find((f) => f.id === a.casterId);
    const target = host.fighters().find((f) => f.id === a.targetId);
    if (!caster || !target) return null;
    const dx = target.x - caster.x;
    const dy = target.y - caster.y;
    const len = Math.hypot(dx, dy) || 1;
    const sinceS = Math.max(0, a.ageS - (a.biteAtS - d.infection.biteEveryS));
    return {
      role: a.casterId === id ? 'biter' : 'victim',
      k: Math.min(1, sinceS / d.infection.biteEveryS),
      sinceS,
      outX: dx / len,
      outY: dy / len,
    };
  }

  /**
   * The cast's wind-up ended: start the delivery. `aim` is the soft-locked
   * target point (or a point straight ahead when nothing is in range).
   */
  release(casterId: string, def: AbilityDef, aim: Vec2, host: AbilityHost): void {
    this.grabOutcomes.delete(casterId);
    const at = host.position(casterId);
    const dir = norm({ x: aim.x - at.x, y: aim.y - at.y });
    const d = def.delivery;
    host.emit({
      kind: 'release',
      ability: def.id,
      look: def.look,
      vfx: def.vfx,
      sfx: def.sfx.release,
      x: at.x,
      y: at.y,
      ...(def.look?.directed
        ? { dirX: dir.x, dirY: dir.y, radiusM: 'reachM' in d ? d.reachM : 'distanceM' in d ? d.distanceM : undefined }
        : {}),
    });
    switch (d.type) {
      case 'projectile': {
        if (d.muzzle) {
          // The puff of the shot leaves the barrel, not the body.
          const m = muzzleSpot(at, dir, d.muzzle, MUZZLE_M);
          host.emit({
            kind: 'release',
            ability: def.id,
            look: def.look,
            vfx: def.vfx,
            sfx: null,
            x: m.x,
            y: m.y,
            dirX: dir.x,
            dirY: dir.y,
            z: d.muzzle.heightM,
          });
        }
        if (d.roll) {
          // Tactical Roll: a quick roll along the aim, no hit of its own, while the volley below is fired.
          this.actions.push({
            kind: 'dash',
            casterId,
            def: {
              ...def,
              delivery: {
                type: 'dash',
                distanceM: d.roll.distanceM,
                speedMps: d.roll.speedMps,
                hitRadiusM: 0,
                afterimages: { spacingM: 0.8, lifeS: 0.25 },
              },
            },
            dir,
            remainingS: d.roll.distanceM / d.roll.speedMps,
            ageS: 0,
            hit: new Set(),
            sinceTrailM: TRAIL_SPACING_M,
            sinceImageM: 0,
            lastX: at.x,
            lastY: at.y,
            stuckS: 0,
          });
        }
        if (d.burst) {
          this.bursts.push({ casterId, def, dir, fired: 0, nextS: this.nowS });
          break;
        }
        // A fan (Shard Volley): `count` shots spread evenly across the arc, each with a hair of its own angle.
        const shots = d.fan?.count ?? 1;
        for (let k = 0; k < shots; k++) {
          const spread = d.fan ? (k / Math.max(1, shots - 1) - 0.5) * d.fan.spreadRad + (this.rng() - 0.5) * 0.05 : 0;
          const shotDir =
            spread === 0
              ? dir
              : {
                  x: dir.x * Math.cos(spread) - dir.y * Math.sin(spread),
                  y: dir.x * Math.sin(spread) + dir.y * Math.cos(spread),
                };
          const m = muzzleSpot(at, shotDir, d.muzzle, MUZZLE_M);
          this.projectiles.push({
            casterId,
            def,
            x: m.x,
            y: m.y,
            dir: shotDir,
            travelledM: 0,
            trail: [],
            ...(d.muzzle ? { z: d.muzzle.heightM } : {}),
            ...(d.bounces ? { bouncesLeft: d.bounces } : {}),
          });
        }
        if (d.delayed)
          this.slashCopies.push({
            casterId,
            def,
            origin: { x: at.x, y: at.y },
            dir,
            fired: 0,
            nextS: this.nowS + d.delayed.gapS,
          });
        break;
      }
      case 'cloud': {
        // Where it aims, within range and short of any wall in the way.
        const want = Math.min(def.aimRangeM, Math.hypot(aim.x - at.x, aim.y - at.y));
        const end = { x: at.x + dir.x * want, y: at.y + dir.y * want };
        const block = host.blocked(at, end, true, true);
        const reach = block === null ? want : Math.max(0, want * block - 0.3);
        this.spawnCloud(casterId, def, { x: at.x + dir.x * reach, y: at.y + dir.y * reach }, d, host);
        break;
      }
      case 'mark': {
        // Mark the nearest enemy in range; nobody there: it fizzles and the cooldown begins.
        const foe = this.nearestEnemy(casterId, at, Math.max(def.aimRangeM, 1), host);
        this.marks.splice(0, this.marks.length, ...this.marks.filter((m) => m.casterId !== casterId));
        if (!foe) {
          host.emit({ kind: 'fizzle', ability: def.id, look: def.look, vfx: def.vfx, sfx: null, x: at.x, y: at.y });
          break;
        }
        this.marks.push({ casterId, targetId: foe.id, def, phase: 'stalk', leftS: d.stalkS, ageS: 0 });
        host.emit({
          kind: 'release',
          ability: def.id,
          look: def.look,
          vfx: def.vfx,
          sfx: def.sfx.release,
          x: foe.x,
          y: foe.y,
        });
        break;
      }
      case 'lift': {
        // The nearest enemy in reach; a target lifted a moment ago cannot be lifted again yet.
        const foe = this.nearestEnemy(casterId, at, d.reachM, host);
        if (!foe || (this.liftImmuneUntilS.get(foe.id) ?? 0) > this.nowS) {
          host.emit({ kind: 'fizzle', ability: def.id, look: def.look, vfx: def.vfx, sfx: null, x: at.x, y: at.y });
          break;
        }
        this.beginLift(
          casterId,
          def,
          dir,
          foe,
          { liftS: d.liftS, liftM: d.liftM, fallDamage: d.fallDamage, immuneS: d.immuneS },
          host,
        );
        break;
      }
      case 'rewindTime': {
        // A blow straight ahead first; then he remembers where he started and counts what he really takes.
        const reach = { x: at.x + dir.x * d.reachM, y: at.y + dir.y * d.reachM };
        for (const f of host.fighters()) {
          if (this.friendly(f, casterId, host) || !f.hittable) continue;
          if (segmentDistance(at, reach, f) > d.radiusM + f.radiusM) continue;
          if (this.hit(host, casterId, f.id, def.payload, dir, def.look?.hitFlash))
            host.emit({
              kind: 'impact',
              ability: def.id,
              look: def.look,
              vfx: def.vfx,
              sfx: def.sfx.impact,
              x: f.x,
              y: f.y,
              radiusM: 0.8,
            });
        }
        host.hitEnvironment(casterId, reach, d.radiusM, def.payload, dir, false);
        this.rewinds.splice(0, this.rewinds.length, ...this.rewinds.filter((r) => r.casterId !== casterId));
        this.rewinds.push({
          casterId,
          def,
          origin: { x: at.x, y: at.y },
          ageS: 0,
          received: 0,
          path: [{ x: at.x, y: at.y }],
          sinceSampleS: 0,
          replayLeftS: 0,
          replayTotalS: 0,
        });
        break;
      }
      case 'age': {
        const foe = this.nearestEnemy(casterId, at, d.rangeM, host);
        if (!foe) {
          host.emit({ kind: 'fizzle', ability: def.id, look: def.look, vfx: def.vfx, sfx: null, x: at.x, y: at.y });
          break;
        }
        const toward = norm({ x: foe.x - at.x, y: foe.y - at.y });
        if (!this.hit(host, casterId, foe.id, def.payload, toward, def.look?.hitFlash)) break;
        const aging = def.payload.aging;
        if (aging) this.ages.push({ casterId, targetId: foe.id, def, ageS: 0, durationS: aging.durationS });
        host.emit({
          kind: 'impact',
          ability: def.id,
          look: def.look,
          vfx: def.vfx,
          sfx: def.sfx.impact,
          x: foe.x,
          y: foe.y,
          radiusM: 1.0,
        });
        break;
      }
      case 'timeStop':
        this.stop = { casterId, def, leftS: d.durationS, totalS: d.durationS };
        host.timeStop?.(casterId, true);
        break;
      case 'fist':
        this.actions.push({ kind: 'fist', casterId, def, dir, ageS: 0, extentM: 0, hit: new Set() });
        break;
      case 'repair': {
        // One engine each: a new one replaces the old.
        for (let i = this.repairs.length - 1; i >= 0; i--)
          if (this.repairs[i]!.casterId === casterId) this.repairs.splice(i, 1);
        this.repairs.push({
          casterId,
          def,
          x: at.x - dir.x * 1.3,
          y: at.y - dir.y * 1.3,
          hp: d.engineHp,
          ageS: 0,
          wireCut: false,
        });
        host.emit({
          kind: 'release',
          ability: def.id,
          look: def.look,
          vfx: def.vfx,
          sfx: def.sfx.release,
          x: at.x - dir.x * 1.3,
          y: at.y - dir.y * 1.3,
        });
        break;
      }
      case 'pylons':
        this.pylons.deploy(casterId, def, d, at, dir, host);
        break;
      case 'drone': {
        // Only so many at once: the oldest is recalled.
        const own = this.drones.filter((x) => x.casterId === casterId);
        for (const old of own.slice(0, Math.max(0, own.length - d.maxAlive + 1)))
          this.drones.splice(this.drones.indexOf(old), 1);
        this.drones.push({
          casterId,
          def,
          x: at.x - dir.x * 0.4,
          y: at.y - dir.y * 0.4,
          hp: d.hp,
          ageS: 0,
          fireInS: 0.5,
          aimX: dir.x,
          aimY: dir.y,
        });
        break;
      }
      case 'toss': {
        const ok = host.telekineticToss?.(casterId, d) ?? false;
        host.emit({
          kind: ok ? 'release' : 'fizzle',
          ability: def.id,
          look: def.look,
          vfx: def.vfx,
          sfx: ok ? def.sfx.release : null,
          x: at.x,
          y: at.y,
        });
        break;
      }
      case 'barrier':
        host.barrier?.(casterId, d.hp, d.durationS, d.reflect);
        host.emit({
          kind: 'release',
          ability: def.id,
          look: def.look,
          vfx: def.vfx,
          sfx: def.sfx.release,
          x: at.x,
          y: at.y,
        });
        break;
      case 'arsenal':
        host.arm?.(casterId, d.durationS, d.weapon ?? 'blades', d.swapsTo);
        host.emit({
          kind: 'impact',
          ability: def.id,
          look: def.look,
          vfx: def.vfx,
          sfx: def.sfx.impact,
          x: at.x,
          y: at.y,
          radiusM: 1.2,
        });
        break;
      case 'legTrap': {
        const foe = this.nearestEnemy(casterId, at, d.rangeM, host);
        if (!foe) {
          host.emit({ kind: 'fizzle', ability: def.id, look: def.look, vfx: def.vfx, sfx: null, x: at.x, y: at.y });
          break;
        }
        this.prisons.push({ casterId, targetId: foe.id, def, phase: 'form', ageS: 0, jumped: false });
        host.emit({
          kind: 'telegraph',
          ability: def.id,
          look: def.look,
          vfx: def.vfx,
          sfx: def.sfx.release,
          x: foe.x,
          y: foe.y,
          radiusM: 1,
        });
        break;
      }
      case 'eruptions':
        this.spawnEruptions(casterId, def, d, host);
        break;
      case 'whirl':
        this.actions.push({
          kind: 'whirl',
          casterId,
          def,
          ageS: 0,
          sinceTickS: d.tickS,
          vel: { x: 0, y: 0 },
          endLeftS: null,
        });
        break;
      case 'flurry':
        this.actions.push({
          kind: 'flurry',
          casterId,
          def,
          ageS: 0,
          dir,
          face: dir,
          landed: 0,
          next: 0,
          leapLeftM: 0,
          lastHit: -1,
          sinceHitS: 99,
          lastUpper: false,
          blowS: 0,
          engaged: true,
          moving: false,
        });
        break;
      case 'parry': {
        // One stance per caster; its window is longer under Focus Stance.
        for (let i = this.parries.length - 1; i >= 0; i--)
          if (this.parries[i]!.casterId === casterId) this.parries.splice(i, 1);
        const total = d.windowS * (host.parryWindowFactor?.(casterId) ?? 1);
        this.parries.push({ casterId, def, leftS: total, totalS: total });
        if (d.evade) {
          // Static Break: a burst of lightning along the movement direction, afterimages in its wake.
          this.actions.push({
            kind: 'dash',
            casterId,
            def: {
              ...def,
              delivery: {
                type: 'dash',
                distanceM: d.evade.distanceM,
                speedMps: d.evade.speedMps,
                hitRadiusM: 0,
                afterimages: { spacingM: 0.55, lifeS: 0.3 },
              },
            },
            dir,
            remainingS: d.evade.distanceM / d.evade.speedMps,
            ageS: 0,
            hit: new Set(),
            sinceTrailM: TRAIL_SPACING_M,
            sinceImageM: 0,
            lastX: at.x,
            lastY: at.y,
            stuckS: 0,
          });
        }
        break;
      }
      case 'judgement': {
        const foe = this.nearestEnemy(casterId, at, d.rangeM, host);
        // Everyone in range, nearest first, so the rush runs through them one after another (the nearest alone when `multi` is off).
        const all = d.multi
          ? host
              .fighters()
              .filter(
                (f) =>
                  !this.friendly(f, casterId, host) &&
                  f.hittable &&
                  Math.hypot(f.x - at.x, f.y - at.y) <= d.rangeM &&
                  (host.sees?.(casterId, f.id) ?? true),
              )
              .sort((a, b) => Math.hypot(a.x - at.x, a.y - at.y) - Math.hypot(b.x - at.x, b.y - at.y))
              .map((f) => f.id)
          : foe
            ? [foe.id]
            : [];
        this.actions.push({
          kind: 'judgement',
          casterId,
          def,
          origin: { x: at.x, y: at.y },
          targetId: all[0] ?? null,
          targetIds: all,
          leg: 0,
          phase: all.length > 0 ? 'rush' : 'cut',
          t: 0,
          cuts: 0,
        });
        break;
      }
      case 'shadowStep': {
        const foe = this.nearestEnemy(casterId, at, d.rangeM, host);
        this.actions.push({ kind: 'shadowStep', casterId, def, targetId: foe?.id ?? null, dir, t: 0 });
        break;
      }
      case 'grenade': {
        // Lobbed to where it aims, within range and short of any wall in the way.
        const want = Math.min(def.aimRangeM, Math.hypot(aim.x - at.x, aim.y - at.y));
        const end = { x: at.x + dir.x * want, y: at.y + dir.y * want };
        const block = host.blocked(at, end, true, true);
        const reach = block === null ? want : Math.max(0.4, want * block - 0.3);
        const to = { x: at.x + dir.x * reach, y: at.y + dir.y * reach };
        this.grenades.push({
          casterId,
          def,
          from: { x: at.x, y: at.y },
          to,
          x: at.x,
          y: at.y,
          z: GRENADE_RELEASE_HEIGHT_M,
          k: 0,
          state: 'flying',
          fuseLeftS: 0,
          ageS: 0,
        });
        break;
      }
      case 'dash': {
        if (d.leavesCloud) this.spawnCloud(casterId, def, { x: at.x, y: at.y }, d.leavesCloud, host);
        // The temporal clone stays where he was, harmless, until its time runs out.
        if (d.clone) this.decoys.push({ casterId, def, x: at.x, y: at.y, dir, ageS: 0, lifeS: d.clone.lifeS });
        const dashDir = d.backwards ? { x: -dir.x, y: -dir.y } : dir;
        this.actions.push({
          kind: 'dash',
          casterId,
          def,
          dir: dashDir,
          // An arcing dash bows toward the side its caster is steering, else either side.
          ...(d.arcRad ? { bend: d.arcRad * this.bowSide(casterId, dashDir, host) } : {}),
          remainingS: d.distanceM / d.speedMps,
          ageS: 0,
          hit: new Set(),
          sinceTrailM: TRAIL_SPACING_M,
          sinceImageM: d.afterimages?.spacingM ?? 0,
          lastX: at.x,
          lastY: at.y,
          stuckS: 0,
        });
        break;
      }
      case 'nova': {
        // Around the caster, or where it aims (within range, short of any wall in the way).
        let spot = at;
        if (d.atTarget) {
          const want = Math.min(def.aimRangeM, Math.hypot(aim.x - at.x, aim.y - at.y));
          const end = { x: at.x + dir.x * want, y: at.y + dir.y * want };
          const block = host.blocked(at, end, true, true);
          const reach = block === null ? want : Math.max(0, want * block - 0.3);
          spot = { x: at.x + dir.x * reach, y: at.y + dir.y * reach };
        }
        const t: Telegraph = {
          casterId,
          def,
          x: spot.x,
          y: spot.y,
          radiusM: d.radiusM,
          durationS: d.telegraphS,
          ageS: 0,
          // Raja Paya is planted where it was cast: the centre never follows him (Addendum 5).
          onCaster: !d.atTarget && !d.roots,
          erupts: d.atTarget === true || d.roots !== undefined,
          ...(d.roots ? { gripped: new Set<string>() } : {}),
        };
        this.telegraphs.push(t);
        host.emit({
          kind: 'telegraph',
          ability: def.id,
          look: def.look,
          vfx: def.vfx,
          sfx: null,
          x: spot.x,
          y: spot.y,
          radiusM: d.radiusM,
        });
        // Thunder Clap stops any charge under way within its reach, wherever the charger is on the way in.
        if (d.interruptsCharges) {
          const { rangeM, staggerS } = d.interruptsCharges;
          for (const a of [...this.actions]) {
            if (a.kind !== 'dash') continue;
            const charger = host.fighters().find((f) => f.id === a.casterId);
            if (!charger || this.friendly(charger, casterId, host)) continue;
            if (Math.hypot(charger.x - at.x, charger.y - at.y) > rangeM + charger.radiusM) continue;
            this.cancel(a.casterId, host);
            host.hold?.(a.casterId, staggerS);
            host.emit({
              kind: 'impact',
              ability: def.id,
              look: def.look,
              vfx: def.vfx,
              sfx: null,
              x: charger.x,
              y: charger.y,
              radiusM: 1.2,
            });
          }
        }
        break;
      }
      case 'teleport': {
        // Vanish here, reappear there (within range); the host finds a free spot to stand on.
        let to: Vec2;
        let face: Vec2 | null = null;
        if (d.retreatM !== undefined) {
          // Away from the nearest enemy (a retreating blink): straight away if the way is clear,
          // otherwise turned aside from the wall, whichever spot ends furthest from the enemy.
          const foe = this.nearestEnemy(casterId, at, Number.POSITIVE_INFINITY, host);
          const away = foe ? norm({ x: at.x - foe.x, y: at.y - foe.y }) : { x: -dir.x, y: -dir.y };
          to = this.retreatSpot(at, away, d.retreatM, foe, host);
          if (foe) face = norm({ x: foe.x - to.x, y: foe.y - to.y });
        } else if (d.behindTargetM !== undefined && d.flash) {
          // Flashstep (Voltar): streak through the nearest enemy, an afterimage left behind, and punch from behind.
          if (!this.flashStep(casterId, def, d, host)) {
            host.emit({ kind: 'fizzle', ability: def.id, look: def.look, vfx: def.vfx, sfx: null, x: at.x, y: at.y });
            break;
          }
          const extra = Math.min(d.flash.chainMax, host.flashChain?.(casterId) ?? 0);
          if (extra > 0) this.flashChains.push({ casterId, def, left: extra, nextS: this.nowS + FLASH_CHAIN_GAP_S });
          break;
        } else if (d.behindTargetM !== undefined) {
          // Behind the nearest enemy in range, on its far side (Shroud's "Behind You").
          const best = this.nearestEnemy(casterId, at, d.maxRangeM, host);
          if (!best) {
            host.emit({ kind: 'fizzle', ability: def.id, look: def.look, vfx: def.vfx, sfx: null, x: at.x, y: at.y });
            break;
          }
          const away = norm({ x: best.x - at.x, y: best.y - at.y });
          const gap = best.radiusM + d.behindTargetM;
          to = { x: best.x + away.x * gap, y: best.y + away.y * gap };
          face = { x: -away.x, y: -away.y };
        } else {
          const want = Math.min(d.maxRangeM, Math.hypot(aim.x - at.x, aim.y - at.y));
          to = { x: at.x + dir.x * want, y: at.y + dir.y * want };
        }
        const landed = host.teleport?.(casterId, to) ?? null;
        if (landed && face) host.face?.(casterId, face);
        if (!landed)
          host.emit({ kind: 'fizzle', ability: def.id, look: def.look, vfx: def.vfx, sfx: null, x: at.x, y: at.y });
        if (landed)
          host.emit({
            kind: 'impact',
            ability: def.id,
            look: def.look,
            vfx: def.vfx,
            sfx: def.sfx.impact,
            x: landed.x,
            y: landed.y,
            radiusM: 0.9,
          });
        break;
      }
      case 'riftDrop':
      case 'riftHome':
      case 'riftReverse':
      case 'riftKick':
      case 'riftMirror':
      case 'riftEmerge':
        this.rift.release(casterId, def, aim, host);
        break;
      case 'shift':
        this.beast.start(casterId, def, dir, host);
        break;
      case 'beastMove':
        this.beast.act(casterId, def, dir, host);
        break;
      case 'unshift':
        this.beast.leave(casterId, host);
        break;
      case 'persona':
        host.persona?.(casterId, def);
        break;
      case 'serpent':
      case 'bull':
      case 'vortex':
      case 'masterpiece':
        this.ink.release(casterId, def, aim, host);
        break;
      case 'surf':
      case 'pillars':
      case 'tide':
        this.water.release(casterId, def, aim, host);
        break;
      case 'chainHook':
        this.witch.throwHook(casterId, def, dir, host);
        break;
      case 'graveChains': {
        const foe = this.nearestEnemy(casterId, at, d.rangeM, host);
        const reach = { x: at.x + dir.x * d.rangeM * 0.6, y: at.y + dir.y * d.rangeM * 0.6 };
        this.witch.burrow(casterId, def, d, foe ? { x: foe.x, y: foe.y } : reach, foe?.id ?? null, host);
        break;
      }
      case 'soulSeal': {
        const foe = this.nearestEnemy(casterId, at, d.rangeM, host);
        const ahead = { x: at.x + dir.x * d.rangeM * 0.5, y: at.y + dir.y * d.rangeM * 0.5 };
        this.seals.open(casterId, def, d, foe ? { x: foe.x, y: foe.y } : ahead, foe?.id ?? null, host);
        break;
      }
      case 'shadowRush':
      case 'shadowStorm':
      case 'shadowDuet':
      case 'shadowFeint':
      case 'shadowExecution':
        this.shades.release(casterId, def, aim, host);
        break;
      case 'eclipse':
        this.witch.eclipse(casterId, def, d, host);
        break;
      case 'soundWaves':
        this.sound.release(casterId, def, d, dir, host);
        break;
      case 'crystalWall':
        this.crystalWalls.release(casterId, def, aim, host);
        break;
      case 'groundWall':
      case 'rockCannons':
      case 'groundStep':
      case 'stoneSpikes':
      case 'stoneHands':
      case 'cataclysm':
        this.stone.release(casterId, def, aim, host);
        break;
      case 'cards':
      case 'luckyHat': {
        const before = this.magix.luckyCount;
        this.magix.release(casterId, def, aim, host);
        // The former Wand of Misfortune, as one of the hat's outcomes: a glittering bolt that seals one random ability of what it hits.
        if (d.type === 'luckyHat' && this.magix.luckyCount !== before && this.magix.lastLucky === 'misfortune') {
          const m = d.misfortune;
          const bolt: AbilityDef = {
            ...def,
            payload: {
              damage: m.damage,
              knockbackMps: 2,
              heavy: false,
              strength: 120,
              impact: 'knuckle-light',
              lockAbility: { durationS: m.lockS },
            },
            delivery: { type: 'projectile', speedMps: m.speedMps, radiusM: 0.35, maxRangeM: m.rangeM },
            sfx: { cast: 'wand-flick', release: 'wand-bolt', impact: 'wand-curse' },
            look: {
              ...(def.look ?? { palette: { deep: 0x1a0f2e, hot: 0x6a2fb0, bright: 0xd9a6ff, core: 0xfff4c2 } }),
              flight: { trailPerS: 60, sparksPerS: 40, shimmer: true, wand: true },
            },
          };
          this.projectiles.push({
            casterId,
            def: bolt,
            x: at.x + dir.x * 0.6,
            y: at.y + dir.y * 0.6,
            dir,
            travelledM: 0,
            trail: [],
          });
          host.emit({
            kind: 'release',
            ability: def.id,
            look: bolt.look,
            vfx: 'magix-wand',
            sfx: 'wand-bolt',
            x: at.x,
            y: at.y,
            dirX: dir.x,
            dirY: dir.y,
          });
        }
        break;
      }
      case 'command': {
        const { summon: _summon, shockwave: _shockwave, launchers: _launchers, ...effect } = d.buff;
        host.command?.(casterId, effect, def.id);
        host.emit({
          kind: 'impact',
          ability: def.id,
          look: def.look,
          vfx: def.vfx,
          sfx: def.sfx.impact,
          x: at.x,
          y: at.y,
          radiusM: 1.6,
        });
        break;
      }
      case 'summon':
        // A summon that is drawn first (Ink Clone) rises once its figure is finished; others rise at once.
        if (d.drawS && this.ink.release(casterId, def, aim, host)) break;
        host.summon?.(casterId, d);
        host.emit({
          kind: 'impact',
          ability: def.id,
          look: def.look,
          vfx: def.vfx,
          sfx: def.sfx.impact,
          x: at.x,
          y: at.y,
          radiusM: 1.4,
        });
        break;
      case 'beam': {
        const beam: Beam = {
          casterId,
          def,
          dir,
          ageS: 0,
          sinceTickS: d.tickS, // the first tick lands at once
          from: at,
          to: at,
          touching: [],
          landed: false,
          contact: new Map(),
        };
        this.aimBeam(beam, host);
        this.beams.push(beam);
        break;
      }
      case 'illusion':
        this.startIllusion(casterId, d, host);
        break;
      case 'assault': {
        // Rush at the nearest enemy in range (or straight ahead), then stab, then maybe spring back.
        const foe = this.nearestEnemy(casterId, at, Math.max(def.aimRangeM, d.reachM), host);
        this.actions.push({
          kind: 'assault',
          casterId,
          def,
          targetId: foe?.id ?? null,
          dir: foe ? norm({ x: foe.x - at.x, y: foe.y - at.y }) : dir,
          phase: 'approach',
          t: 0,
          stabs: 0,
          struck: new Map<string, number>(),
        });
        break;
      }
      case 'strike': {
        if (d.extend) {
          const stop = host.blocked(at, { x: at.x + dir.x * d.reachM, y: at.y + dir.y * d.reachM }, false);
          this.poles.push({
            casterId,
            def,
            d,
            dir,
            lengthM: 0,
            fullM: d.reachM * (stop ?? 1),
            ageS: 0,
            struck: new Set(),
            arrived: false,
          });
          break;
        }
        this.strikeBlow(casterId, def, d, dir, host, 0);
        if (d.repeat)
          this.strikes.push({
            casterId,
            def,
            d,
            nextS: this.nowS + d.repeat.gapS,
            done: 1,
            total: 1 + d.repeat.extra,
            dir,
          });
        break;
      }
      case 'grab': {
        // Seize the nearest enemy within reach in front; nobody there: a heavy grasp at the air.
        const reach = { x: at.x + dir.x * d.reachM, y: at.y + dir.y * d.reachM };
        let best: AbilityTarget | null = null;
        let bestD = Number.POSITIVE_INFINITY;
        for (const f of host.fighters()) {
          if (this.friendly(f, casterId, host) || !f.hittable || this.isHeld(f.id)) continue;
          if (segmentDistance(at, reach, f) > d.radiusM + f.radiusM) continue;
          const dd = Math.hypot(f.x - at.x, f.y - at.y);
          if (dd < bestD) {
            best = f;
            bestD = dd;
          }
        }
        if (!best) {
          this.grabOutcomes.set(casterId, { state: 'miss' });
          host.emit({
            kind: 'fizzle',
            ability: def.id,
            look: def.look,
            vfx: def.vfx,
            sfx: null,
            x: reach.x,
            y: reach.y,
          });
          break;
        }
        this.grabOutcomes.set(casterId, { state: 'hold' });
        this.markSeized(best);
        // Every grab holds its victim helpless until it ends (owner, 23/12/2026); Vigorous Infection included.
        host.hold?.(
          best.id,
          d.infection ? d.infection.durationS + 0.2 : d.devour ? d.devour.pullS + d.devour.drainS + 0.3 : d.liftS + 0.5,
        );
        this.actions.push({ kind: 'grab', casterId, targetId: best.id, def, dir, ageS: 0 });
        break;
      }
      case 'barrage':
        this.actions.push({
          kind: 'barrage',
          casterId,
          def,
          ageS: 0,
          sinceS: d.hitIntervalS,
          lostS: 0,
          thrown: 0,
          landed: 0,
          finisherS: null,
        });
        break;
      case 'spin': {
        const angle0 = Math.atan2(dir.y, dir.x);
        if (host.carryingObject?.(casterId)) {
          // Holding something: swing it round and hurl it level.
          const turns = d.object.turns;
          this.actions.push({
            kind: 'spin',
            casterId,
            def,
            dir,
            variant: 'object',
            targetId: null,
            phase: 'spin',
            t: 0,
            elapsedS: 0,
            turns,
            spinS: turns * d.turnS * SPIN_RAMP,
            angle0,
            clapped: true,
            struck: new Set(),
            startX: at.x,
            startY: at.y,
            lastSpot: null,
            offS: 0,
          });
          break;
        }
        // Otherwise seize the nearest enemy in reach in front; nobody there: a grab at the air.
        const reach = { x: at.x + dir.x * d.reachM, y: at.y + dir.y * d.reachM };
        let best: AbilityTarget | null = null;
        let bestD = Number.POSITIVE_INFINITY;
        for (const f of host.fighters()) {
          if (this.friendly(f, casterId, host) || !f.hittable) continue;
          if (segmentDistance(at, reach, f) > d.radiusM + f.radiusM) continue;
          const dd = Math.hypot(f.x - at.x, f.y - at.y);
          if (dd < bestD) {
            best = f;
            bestD = dd;
          }
        }
        if (!best) {
          this.grabOutcomes.set(casterId, { state: 'miss' });
          host.emit({
            kind: 'fizzle',
            ability: def.id,
            look: def.look,
            vfx: def.vfx,
            sfx: null,
            x: reach.x,
            y: reach.y,
          });
          break;
        }
        // Lighter fighters are swung more times, heavier ones fewer.
        const turns = spinTurns(d, best.massKg ?? 70);
        const spinS = turns * d.turnS * SPIN_RAMP;
        host.hold?.(best.id, d.clap.dazeS + d.grabS + spinS + 0.4);
        if (best) this.markSeized(best);
        this.actions.push({
          kind: 'spin',
          casterId,
          def,
          dir,
          variant: 'opponent',
          targetId: best.id,
          phase: 'clap',
          t: 0,
          elapsedS: 0,
          turns,
          spinS,
          angle0,
          clapped: false,
          struck: new Set(),
          startX: at.x,
          startY: at.y,
          lastSpot: null,
          offS: 0,
        });
        break;
      }
      case 'buff':
        {
          const { type: _type, summon: _summon, shockwave: _shockwave, launchers: _launchers, ...effect } = d;
          host.buff(casterId, effect, def.id);
        }
        if (d.launchers) {
          for (let i = this.launchers.length - 1; i >= 0; i--)
            if (this.launchers[i]!.casterId === casterId) this.launchers.splice(i, 1);
          const n = d.launchers.count;
          this.launchers.push({
            casterId,
            def,
            ageS: 0,
            hp: Array.from({ length: n }, () => d.launchers!.hp),
            // The launchers fire in turn, spread across the interval.
            fireInS: Array.from({ length: n }, (_, k) => d.launchers!.intervalS * (0.5 + k / n)),
            spared: new Map(),
          });
        }
        if (d.summon) host.summon?.(casterId, d.summon);
        if (d.shockwave) {
          // Once, as it begins: everyone close is hit and pushed straight away from the caster.
          for (const f of host.fighters()) {
            if (this.friendly(f, casterId, host) || !f.hittable) continue;
            const gap = Math.hypot(f.x - at.x, f.y - at.y);
            if (gap > d.shockwave.radiusM + f.radiusM) continue;
            const away = gap > 1e-6 ? { x: (f.x - at.x) / gap, y: (f.y - at.y) / gap } : dir;
            this.hit(host, casterId, f.id, d.shockwave.payload, away, def.look?.hitFlash);
          }
        }
        host.emit({
          kind: 'impact',
          ability: def.id,
          look: def.look,
          vfx: def.vfx,
          sfx: def.sfx.impact,
          x: at.x,
          y: at.y,
          radiusM: 2.2,
        });
        break;
      case 'leap': {
        // Land on the target (within range), short of any wall or furniture in the way.
        let anchorAt: Vec2 | undefined;
        if (d.anchor) {
          // The hook goes into the ground ahead, past the aimed spot when there is room. A wall or furniture in the way (often right behind the
          // enemy) only shortens the throw: it bites into the last clear floor before it. With no clear floor at all it fails and nothing moves.
          const wantA = Math.min(d.anchor.throwRangeM, Math.hypot(aim.x - at.x, aim.y - at.y) + (d.anchor.pastM ?? 0));
          const hit = host.blocked(at, { x: at.x + dir.x * wantA, y: at.y + dir.y * wantA });
          let lengthM = hit === null ? wantA : wantA * hit - HOOK_CLEAR_M;
          const spot = (): Vec2 => ({ x: at.x + dir.x * lengthM, y: at.y + dir.y * lengthM });
          while (lengthM >= HOOK_MIN_M && host.standable && !host.standable(spot())) lengthM -= HOOK_CLEAR_M;
          const A = spot();
          if (lengthM < HOOK_MIN_M) {
            host.emit({ kind: 'fizzle', ability: def.id, look: def.look, vfx: def.vfx, sfx: null, x: A.x, y: A.y });
            break;
          }
          anchorAt = A;
          host.emit({
            kind: 'impact',
            ability: def.id,
            look: def.look,
            vfx: `${def.vfx}-embed`,
            sfx: def.sfx.release,
            x: A.x,
            y: A.y,
            radiusM: 0.5,
          });
        }
        const empowered = d.empowered !== undefined && host.empowersLeap?.(casterId) === true;
        const form = leapForm(d, empowered);
        const want = Math.min(form.maxRangeM, Math.hypot(aim.x - at.x, aim.y - at.y));
        const end = { x: at.x + dir.x * want, y: at.y + dir.y * want };
        const block = d.hail ? null : host.blocked(at, end, true, true); // the storm falls where it was aimed, whatever stands between
        const reach = block === null ? want : Math.max(0, want * block - 0.5);
        const to = { x: at.x + dir.x * reach, y: at.y + dir.y * reach };
        const telegraph: Telegraph = {
          casterId,
          def,
          x: to.x,
          y: to.y,
          radiusM: d.radiusM,
          durationS: form.airS,
          ageS: 0,
          onCaster: false,
        };
        this.telegraphs.push(telegraph);
        host.emit({
          kind: 'telegraph',
          ability: def.id,
          look: def.look,
          vfx: def.vfx,
          sfx: null,
          x: to.x,
          y: to.y,
          radiusM: d.radiusM,
        });
        const v = d.volley;
        const volleyDef: AbilityDef | undefined = v
          ? {
              ...def,
              payload: v.payload,
              delivery: { type: 'projectile', speedMps: v.speedMps, radiusM: v.radiusM, maxRangeM: v.maxRangeM },
            }
          : undefined;
        this.actions.push({
          kind: 'leap',
          casterId,
          def,
          from: at,
          to,
          t: 0,
          telegraph,
          volleysFired: 0,
          empowered,
          form,
          delayS: d.anchor?.embedS ?? 0,
          ...(anchorAt ? { anchor: anchorAt } : {}),
          ...(volleyDef ? { volleyDef } : {}),
          baseDir: dir,
        });
        break;
      }
    }
  }

  /**
   * A knockdown cuts off a fighter's `endsOnKnockdown` attacks, however far along (owner, 24/12/2026: Rawa): the weapon still in the air on its chain,
   * the leap after it, the haul and the knee, a ring still warming up and vines still forming. What has already landed stays.
   */
  cutShort(casterId: string, ids: ReadonlySet<string>, host: AbilityHost): void {
    const cut = (def: AbilityDef) => ids.has(def.id);
    for (let i = this.projectiles.length - 1; i >= 0; i--)
      if (this.projectiles[i]!.casterId === casterId && cut(this.projectiles[i]!.def)) this.projectiles.splice(i, 1);
    for (let i = this.prisons.length - 1; i >= 0; i--) {
      const p = this.prisons[i]!;
      if (p.casterId === casterId && p.phase === 'form' && cut(p.def)) this.prisons.splice(i, 1);
    }
    for (let i = this.actions.length - 1; i >= 0; i--) {
      const a = this.actions[i]!;
      if (a.kind !== 'pull' || a.casterId !== casterId || !a.abilityId || !ids.has(a.abilityId)) continue;
      this.actions.splice(i, 1);
      host.drive(a.targetId, null, 0); // let go: the chain goes slack
      host.drive(casterId, null, 0);
    }
    this.cancel(casterId, host, (def) => !cut(def));
  }

  /** The caster was interrupted or KO'd: stop its dash, leap or beam and any ring still warming up. */
  cancel(casterId: string, host: AbilityHost, spare?: (def: AbilityDef) => boolean): void {
    // Being hit or knocked out breaks a stalk (a mark already charged survives a flinch).
    this.cancelStalk(casterId, host);
    this.magix.cancel(casterId);
    this.rift.cancel(casterId);
    this.sound.clearOf(casterId, false);
    this.witch.clearOf(casterId, host);
    this.shades.cancel(casterId, host);
    this.beast.abort(casterId, host);
    for (let i = this.strikes.length - 1; i >= 0; i--)
      if (this.strikes[i]!.casterId === casterId) this.strikes.splice(i, 1);
    for (let i = this.poles.length - 1; i >= 0; i--) if (this.poles[i]!.casterId === casterId) this.poles.splice(i, 1);
    for (let i = this.flashChains.length - 1; i >= 0; i--)
      if (this.flashChains[i]!.casterId === casterId) this.flashChains.splice(i, 1);
    for (let i = this.bursts.length - 1; i >= 0; i--)
      if (this.bursts[i]!.casterId === casterId) this.bursts.splice(i, 1);
    for (let i = this.slashCopies.length - 1; i >= 0; i--)
      if (this.slashCopies[i]!.casterId === casterId) this.slashCopies.splice(i, 1);
    // A heart already on its target is not undone by the caster being hit: it still goes off on time.
    for (let i = this.hails.length - 1; i >= 0; i--) if (this.hails[i]!.casterId === casterId) this.hails.splice(i, 1);
    for (let i = this.beams.length - 1; i >= 0; i--) if (this.beams[i]!.casterId === casterId) this.beams.splice(i, 1);
    for (let i = this.actions.length - 1; i >= 0; i--) {
      if (this.actions[i]!.casterId !== casterId) continue;
      const own = this.actions[i]!;
      if ('def' in own && spare?.(own.def)) continue;
      if (this.actions[i]!.kind === 'lift' || this.actions[i]!.kind === 'fling') continue; // a tornado, or a body already in flight, carries on without him
      const gone = this.actions[i]!;
      if (gone.kind === 'spin' && gone.targetId) this.letGo(gone.targetId, host); // the swung fighter is dropped
      if (gone.kind === 'grab') this.letGo(gone.targetId, host); // the seized fighter is let go where it stands
      if (gone.kind === 'spin' && gone.variant === 'object') host.swingHeld?.(casterId, null, 0);
      this.actions.splice(i, 1);
      host.drive(casterId, null, 0);
    }
    for (let i = this.telegraphs.length - 1; i >= 0; i--) {
      const t = this.telegraphs[i]!;
      if (t.casterId !== casterId || spare?.(t.def)) continue;
      this.telegraphs.splice(i, 1);
      host.emit({ kind: 'fizzle', ability: t.def.id, look: t.def.look, vfx: t.def.vfx, sfx: null, x: t.x, y: t.y });
    }
  }

  /** One blow of a strike ability: everyone in reach in front, then the furniture or door it meets. `index` varies the ink slash's look. */
  private strikeBlow(
    casterId: string,
    def: AbilityDef,
    d: StrikeDelivery,
    dir: Vec2,
    host: AbilityHost,
    index: number,
  ): boolean {
    const at = host.position(casterId);
    if (def.vfx === 'ink-slash') this.ink.slash(at, dir, d.reachM, index);
    const reach = { x: at.x + dir.x * d.reachM, y: at.y + dir.y * d.reachM };
    let landed = false;
    for (const f of host.fighters()) {
      if (this.friendly(f, casterId, host) || !f.hittable) continue;
      if (segmentDistance(at, reach, f) > d.radiusM + f.radiusM) continue;
      if (this.hit(host, casterId, f.id, def.payload, dir, def.look?.hitFlash)) {
        landed = true;
        host.emit({
          kind: 'impact',
          ability: def.id,
          look: def.look,
          vfx: def.vfx,
          sfx: def.sfx.impact,
          x: f.x,
          y: f.y,
          radiusM: 0.8,
        });
      }
    }
    host.hitEnvironment(casterId, reach, d.radiusM, def.payload, dir, false);
    if (!landed) {
      host.emit({
        kind: 'impact',
        ability: def.id,
        look: def.look,
        vfx: def.vfx,
        sfx: def.sfx.impact,
        x: reach.x,
        y: reach.y,
        radiusM: 0.8,
      });
    }
    return landed;
  }

  /** Weapons that have grown out (Reaching Staff), and how far each stands out right now. The drawing reads the same length, so what is seen is what hits. */
  readonly poles: {
    readonly casterId: string;
    readonly def: AbilityDef;
    readonly d: StrikeDelivery;
    readonly dir: Vec2;
    lengthM: number;
    readonly fullM: number;
    ageS: number;
    readonly struck: Set<string>;
    arrived: boolean;
  }[] = [];

  private updatePoles(dtS: number, host: AbilityHost): void {
    for (let i = this.poles.length - 1; i >= 0; i--) {
      const p = this.poles[i]!;
      const { outS, holdS } = p.d.extend!;
      p.ageS += dtS;
      const u = Math.min(1, p.ageS / outS);
      p.lengthM = p.fullM * (1 - (1 - u) ** 2);
      const at = host.position(p.casterId);
      const tip = { x: at.x + p.dir.x * p.lengthM, y: at.y + p.dir.y * p.lengthM };
      const mark = (x: number, y: number): void =>
        host.emit({
          kind: 'impact',
          ability: p.def.id,
          look: p.def.look,
          vfx: p.def.vfx,
          sfx: p.def.sfx.impact,
          x,
          y,
          radiusM: 0.8,
        });
      for (const f of host.fighters()) {
        if (p.struck.has(f.id) || !f.hittable || this.friendly(f, p.casterId, host)) continue;
        if (segmentDistance(at, tip, f) > p.d.radiusM + f.radiusM) continue;
        p.struck.add(f.id);
        if (this.hit(host, p.casterId, f.id, p.def.payload, p.dir, p.def.look?.hitFlash)) mark(f.x, f.y);
      }
      if (u >= 1 && !p.arrived) {
        p.arrived = true;
        host.hitEnvironment(p.casterId, tip, p.d.radiusM, p.def.payload, p.dir, false);
        if (p.struck.size === 0) mark(tip.x, tip.y);
      }
      if (p.ageS >= outS + holdS) this.poles.splice(i, 1);
    }
  }

  /** The follow-up blows of repeating strikes (Ink Slash): each turns to the nearest enemy in reach and swings again. */
  private updateStrikes(host: AbilityHost): void {
    for (let i = this.strikes.length - 1; i >= 0; i--) {
      const q = this.strikes[i]!;
      if (this.nowS < q.nextS) continue;
      const at = host.position(q.casterId);
      const foe = this.nearestEnemy(q.casterId, at, q.d.reachM + 1.5, host);
      const dir = foe ? norm({ x: foe.x - at.x, y: foe.y - at.y }) : q.dir;
      host.face?.(q.casterId, dir);
      this.strikeBlow(q.casterId, q.def, q.d, dir, host, q.done);
      host.emit({
        kind: 'release',
        ability: q.def.id,
        look: q.def.look,
        vfx: q.def.vfx,
        sfx: q.def.sfx.release,
        x: at.x,
        y: at.y,
      });
      q.done++;
      q.dir = dir;
      if (q.done >= q.total) this.strikes.splice(i, 1);
      else q.nextS = this.nowS + (q.d.repeat?.gapS ?? 0.3);
    }
  }

  /** Everything this caster has set going (shots, clouds, mines, beams, marks, the ink it drew...) ends now. */
  clearOf(casterId: string, host?: AbilityHost): void {
    // Whoever this caster holds is let go first, or they would be driven on with nothing left to stop it.
    if (host)
      for (const a of this.actions)
        if (a.casterId === casterId && (a.kind === 'grab' || a.kind === 'spin') && a.targetId)
          this.letGo(a.targetId, host);
    for (const value of Object.values(this)) {
      if (!Array.isArray(value)) continue;
      for (let i = value.length - 1; i >= 0; i--) {
        const item: unknown = value[i];
        if (typeof item === 'object' && item !== null && (item as { casterId?: unknown }).casterId === casterId)
          value.splice(i, 1);
      }
    }
    this.ink.clearOf(casterId);
    this.magix.clearOf(casterId);
    this.stone.clearOf(casterId);
    this.crystalWalls.clearOf(casterId);
    this.water.clearOf(casterId);
    this.sound.clearOf(casterId, true);
    this.witch.clearOf(casterId, host);
    this.shades.clearOf(casterId);
    this.seals.clearOf(casterId);
    this.rift.clearOf(casterId);
    if (host) this.beast.end(casterId, host);
    else this.beast.list = this.beast.list.filter((b) => b.casterId !== casterId);
  }

  update(dtS: number, host: AbilityHost): void {
    this.nowS += dtS;
    // Time Stop: only its own clock runs. Everything else in the ability world waits where it is.
    if (this.stop) {
      this.stop.leftS -= dtS;
      if (this.stop.leftS <= 0) {
        const st = this.stop;
        this.stop = null;
        host.timeStop?.(st.casterId, false);
        host.emit({
          kind: 'impact',
          ability: st.def.id,
          look: st.def.look,
          vfx: 'time-resume',
          sfx: 'time-resume',
          x: host.position(st.casterId).x,
          y: host.position(st.casterId).y,
          radiusM: 6,
        });
      }
      return;
    }
    for (const g of this.grabOutcomes.values()) if (g.state === 'slam') g.sinceS += dtS;
    this.updateIllusions(dtS, host);
    this.updateProjectiles(dtS, host);
    this.updateHails(dtS, host);
    this.updateBeams(this.beams, dtS, host);
    this.updateBeams(this.pours, dtS, host);
    this.updateActions(dtS, host);
    this.updateTelegraphs(dtS, host);
    this.updateZones(dtS, host);
    this.updateClouds(dtS, host);
    this.updateDrones(dtS, host);
    this.pylons.update(dtS, host);
    this.updateRepairs(dtS, host);
    this.updateLaunchers(dtS, host);
    this.updateTime(dtS, host);
    this.updateGrenades(dtS, host);
    this.updatePrisons(dtS, host);
    this.ink.update(dtS, host);
    this.updateStrikes(host);
    this.updatePoles(dtS, host);
    this.updateFlashChains(host);
    this.updateBursts(host);
    this.updateSlashCopies(host);
    this.updateHearts(dtS, host);
    this.magix.update(dtS, host);
    this.stone.update(dtS, host);
    this.crystalWalls.update(dtS, host);
    this.water.update(dtS, host);
    this.sound.update(dtS, host);
    this.witch.update(dtS, host);
    this.shades.update(dtS, host);
    this.seals.update(dtS, host);
    this.rift.update(dtS, host);
    this.beast.update(dtS, host);
    for (let i = this.slideTrail.length - 1; i >= 0; i--) {
      const m = this.slideTrail[i]!;
      m.ageS += dtS;
      if (m.ageS >= m.lifeS) this.slideTrail.splice(i, 1);
    }
    for (let i = this.parries.length - 1; i >= 0; i--) {
      const p = this.parries[i]!;
      p.leftS -= dtS;
      if (p.leftS <= 0) this.parries.splice(i, 1);
    }
    this.updateMarks(dtS, host);
  }

  /**
   * The boomerangs this caster caught since the last call (each is reported once). The returned list is reused by the next call, so read it straight
   * away.
   */
  takeCatches(casterId: string): readonly { abilityId: string; cooldownS: number; item: AbilityDef['castItem'] }[] {
    const out = this.caught;
    out.length = 0;
    for (let i = this.catches.length - 1; i >= 0; i--) {
      const c = this.catches[i]!;
      if (c.casterId !== casterId) continue;
      out.push(c);
      this.catches.splice(i, 1);
    }
    return out;
  }

  /**
   * A melee blow from `attackerId` swept the circle at `at`: an enemy boomerang in flight inside it is knocked out of the air (it does not return, and its
   * thrower's full cooldown runs). Returns how many were stopped.
   */
  interceptShots(attackerId: string, at: Vec2, radiusM: number, host: AbilityHost): number {
    let n = 0;
    const attacker = host.fighters().find((f) => f.id === attackerId);
    if (!attacker) return 0;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i]!;
      const d = p.def.delivery;
      if (d.type !== 'projectile' || !d.returning?.cleanOnly) continue;
      if (this.friendly(attacker, p.casterId, host)) continue;
      if (Math.hypot(p.x - at.x, p.y - at.y) > radiusM + d.radiusM) continue;
      this.projectiles.splice(i, 1);
      host.emit({
        kind: 'impact',
        ability: p.def.id,
        look: p.def.look,
        vfx: p.def.vfx,
        sfx: p.def.sfx.impact,
        x: p.x,
        y: p.y,
        radiusM: 0.4,
      });
      n++;
    }
    return n;
  }

  private updateProjectiles(dtS: number, host: AbilityHost): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i]!;
      const d = p.def.delivery;
      if (d.type !== 'projectile') continue;
      const step = d.speedMps * (p.speedFactor ?? 1) * dtS;
      if (p.back) {
        // A returning axe homes on whoever threw it; it is gone if they are, or once it is back in their hands.
        const owner = host.fighters().find((o) => o.id === p.casterId);
        if (!owner || Math.hypot(owner.x - p.x, owner.y - p.y) < 0.6) {
          this.projectiles.splice(i, 1);
          // A boomerang caught after a clean flight is ready again almost at once.
          if (owner && d.returning?.cleanOnly) {
            this.catches.push({
              casterId: p.casterId,
              abilityId: p.def.id,
              cooldownS: d.returning.cleanOnly.catchCooldownS,
              item: p.def.castItem,
            });
            host.emit({
              kind: 'impact',
              ability: p.def.id,
              look: p.def.look,
              vfx: 'boomerang-catch',
              sfx: null,
              x: owner.x,
              y: owner.y,
              radiusM: 0.3,
            });
          }
          continue;
        }
        const ox = owner.x - p.x;
        const oy = owner.y - p.y;
        const ol = Math.hypot(ox, oy) || 1;
        p.dir = { x: ox / ol, y: oy / ol };
      }
      if (d.arcRad && p.arcPerM === undefined) {
        // A curved throw: start turned out to one side by half the arc, then bend back round onto the target (or the end of the range).
        let dist = d.maxRangeM;
        for (const f of host.fighters()) {
          if (this.friendly(f, p.casterId, host) || !f.hittable) continue;
          const dx = f.x - p.x;
          const dy = f.y - p.y;
          const along = dx * p.dir.x + dy * p.dir.y;
          if (along > 0.3 && along < dist && Math.abs(dx * p.dir.y - dy * p.dir.x) < 1.5) dist = Math.hypot(dx, dy);
        }
        p.dir = rotate(p.dir, -d.arcRad / 2);
        // A wide arc's path is longer than the straight distance to the target (the chord of a long arc is shorter than the arc), so a big swing still arrives.
        const half = d.arcRad / 2;
        const pathM = half > 0.01 && half < Math.PI / 2 ? (dist * half) / Math.sin(half) : dist;
        p.arcPerM = d.arcRad / Math.max(1, pathM);
      }
      const from = { x: p.x, y: p.y };
      const to = { x: p.x + p.dir.x * step, y: p.y + p.dir.y * step };
      if (p.arcPerM) p.dir = rotate(p.dir, p.arcPerM * step);
      if (this.rift.swallowShot(p, from, to, host)) {
        this.projectiles.splice(i, 1);
        continue;
      }

      // An afterimage spends an enemy shot that reaches it (it is only an image: nothing passes through to hurt anyone).
      const image = this.decoys.find(
        (dc) =>
          !this.friendly({ id: p.casterId, x: 0, y: 0, radiusM: 0, hittable: true }, dc.casterId, host) &&
          Math.hypot(p.x - dc.x, p.y - dc.y) < 0.5,
      );
      if (image) {
        this.projectiles.splice(i, 1);
        host.emit({
          kind: 'impact',
          ability: image.def.id,
          look: image.def.look,
          vfx: 'afterimage-pop',
          sfx: image.def.sfx.impact,
          x: image.x,
          y: image.y,
          radiusM: 0.6,
        });
        image.ageS = image.lifeS; // the image is gone
        continue;
      }
      // Fighters first: anyone (except the caster) the shot passes through this step.
      let done = false;
      for (const f of host.fighters()) {
        if (this.friendly(f, p.casterId, host) || !f.hittable) continue;
        if (d.clearedM !== undefined && (f.feetM ?? 0) >= d.clearedM) continue;
        if (p.clip && Math.hypot(f.x - p.clip.x, f.y - p.clip.y) > p.clip.radiusM) continue;
        const warded = host.shotWarded?.(f.id) === true;
        if (
          segmentDistance(from, to, f) >
          (warded ? Math.max(d.radiusM + f.radiusM, WARD_RADIUS_M) : d.radiusM + f.radiusM)
        )
          continue;
        if (warded) {
          this.wardSplash(p.def, f, from, host);
          done = true;
          break;
        }
        const scaled = p.damageFactor
          ? {
              ...p.def.payload,
              damage: p.def.payload.damage * p.damageFactor,
              knockbackMps: p.def.payload.knockbackMps * p.damageFactor,
            }
          : p.def.payload;
        const payload = p.heavy ? { ...scaled, heavy: true } : scaled;
        // A shotgun pellet loses its punch with the distance it has flown (damage falloff over the shot's range).
        const landed = payload.falloff ? payloadAt(payload, p.travelledM, d.maxRangeM) : payload;
        if (!this.hit(host, p.casterId, f.id, landed, p.dir, p.def.look?.hitFlash, p.def.id, p.def)) continue; // dodged: flies on
        this.impact(p, f, host, f.id);
        if (d.heart) this.hearts.push({ casterId: p.casterId, targetId: f.id, def: p.def, ageS: 0, x: f.x, y: f.y });
        if (d.passThrough && !p.ported) this.streakThrough(p.casterId, p.def, f, p.dir, d.passThrough.exitM, host);
        if (d.lift) this.startLift(p, f, host);
        if (d.returning && !p.back && !p.ported && !d.returning.cleanOnly) {
          // The axe turns for home instead of ending, and bites again on the way (a boomerang that hits someone is spent).
          p.back = true;
          p.damageFactor = d.returning.returnFactor;
          p.travelledM = 0;
        } else done = true;
        break;
      }
      // A standing stone wall (Brock's) takes the shot and wears down.
      if (
        !done &&
        d.type === 'projectile' &&
        this.stone.shotAt(p.casterId, from, to, d.radiusM, p.def.payload.damage * (p.damageFactor ?? 1), host)
      ) {
        this.impact(p, to, host);
        done = true;
      }
      // Kurojin's serpent and bull can be shot down too (spec 5.5).
      if (!done) {
        for (const cr of this.ink.creatures()) {
          const owner = host.fighters().find((o) => o.id === cr.casterId);
          if (!owner || this.friendly(owner, p.casterId, host)) continue;
          if (segmentDistance(from, to, cr) > d.radiusM + cr.radiusM) continue;
          this.ink.hurtCreature(cr.id, p.def.payload.damage * (p.damageFactor ?? 1), host);
          this.impact(p, cr, host);
          done = true;
          break;
        }
      }
      if (!done) {
        const block = host.blocked(from, to, true, true);
        if (block !== null) {
          const at = { x: from.x + (to.x - from.x) * block, y: from.y + (to.y - from.y) * block };
          if (p.bouncesLeft && p.bouncesLeft > 0) {
            // Ricochet: bounce off whichever face it hit (the one it cannot move through), keep going from the contact point.
            const xBlocked = host.blocked(from, { x: to.x, y: from.y }, true, true) !== null;
            const yBlocked = host.blocked(from, { x: from.x, y: to.y }, true, true) !== null;
            const flipX = xBlocked || !yBlocked;
            const flipY = yBlocked || !xBlocked;
            p.dir = { x: flipX ? -p.dir.x : p.dir.x, y: flipY ? -p.dir.y : p.dir.y };
            p.bouncesLeft--;
            p.x = at.x + p.dir.x * 0.3; // out of the wall, heading away from it
            p.y = at.y + p.dir.y * 0.3;
            host.emit({
              kind: 'impact',
              ability: p.def.id,
              look: p.def.look,
              vfx: p.def.vfx,
              sfx: p.def.sfx.impact,
              x: at.x,
              y: at.y,
              radiusM: 0.3,
            });
            continue;
          }
          host.hitEnvironment(p.casterId, at, d.radiusM + 0.15, p.def.payload, p.dir, false);
          this.impact(p, at, host);
          done = true;
        }
      }
      if (done) {
        this.projectiles.splice(i, 1);
        continue;
      }
      p.trail.push(from);
      if (p.trail.length > TRAIL_POINTS) p.trail.shift();
      p.x = to.x;
      p.y = to.y;
      p.travelledM += step;
      if (p.clip && Math.hypot(p.x - p.clip.x, p.y - p.clip.y) > p.clip.radiusM) {
        // Past the edge of the field: the object breaks apart there, never beyond.
        this.projectiles.splice(i, 1);
        host.emit({ kind: 'fizzle', ability: p.def.id, look: p.def.look, vfx: p.def.vfx, sfx: null, x: p.x, y: p.y });
        continue;
      }
      if (p.travelledM >= d.maxRangeM && d.returning && !p.back && !p.ported) {
        p.back = true;
        p.damageFactor = d.returning.returnFactor;
        p.travelledM = 0;
        continue;
      }
      // On its way home a returning weapon flies until it reaches the hand (it homes on him), with a generous limit so it can never circle forever.
      if (p.travelledM >= (p.back ? d.maxRangeM * RETURN_RANGE_FACTOR : d.maxRangeM)) {
        this.projectiles.splice(i, 1);
        // A jar that lands on the floor still shatters and splashes (VX1); anything else just fades out.
        if (d.cloud) this.impact(p, { x: p.x, y: p.y }, host);
        else
          host.emit({ kind: 'fizzle', ability: p.def.id, look: p.def.look, vfx: p.def.vfx, sfx: null, x: p.x, y: p.y });
      }
    }
  }

  private impact(p: Projectile, at: Vec2, host: AbilityHost, hitId?: string): void {
    const d = p.def.delivery;
    if (d.type === 'projectile' && d.cloud) this.spawnCloud(p.casterId, p.def, at, d.cloud, host, hitId);
    if (d.type === 'projectile' && d.explode) {
      const e = d.explode;
      const def = {
        ...p.def,
        payload: {
          ...p.def.payload,
          damage: p.def.payload.damage * e.damageFactor,
          knockbackMps: e.knockbackMps,
        },
      };
      this.blast(p.casterId, def, at, e.radiusM, host);
      return;
    }
    const guard =
      d.type === 'projectile' && d.guardImpact && hitId && host.guarding?.(p.casterId, hitId)
        ? d.guardImpact
        : undefined;
    host.emit({
      kind: 'impact',
      ability: p.def.id,
      look: p.def.look,
      vfx: guard?.vfx ?? p.def.vfx,
      sfx: guard?.sfx ?? p.def.sfx.impact,
      x: at.x,
      y: at.y,
      radiusM: 0.6,
      ...(d.type === 'projectile' && d.impactDir ? { dirX: p.dir.x, dirY: p.dir.y } : {}),
    });
  }

  /** The beam starts at the caster's hands and runs to its reach, or to the first wall, door or furniture. */
  private aimBeam(b: Beam, host: AbilityHost, start?: Vec2): void {
    const d = b.def.delivery;
    if (d.type !== 'beam') return;
    const at = host.position(b.casterId);
    const from = start ?? { x: at.x + b.dir.x * BEAM_MUZZLE_M, y: at.y + b.dir.y * BEAM_MUZZLE_M };
    const far = { x: from.x + b.dir.x * d.rangeM, y: from.y + b.dir.y * d.rangeM };
    const block = host.blocked(from, far, true, true);
    const reach = d.rangeM * (block ?? 1);
    b.from = from;
    b.to = { x: from.x + b.dir.x * reach, y: from.y + b.dir.y * reach };
    b.swallowed = false;
  }

  /** Turn a beam toward where its caster steers it, no faster than its turn rate; the caster turns with it. */
  private steerBeam(b: Beam, turnRadPerS: number, dtS: number, host: AbilityHost): void {
    const want = host.steer?.(b.casterId, b.ageS <= dtS);
    if (want && Math.hypot(want.x, want.y) > 1e-6) {
      const now = Math.atan2(b.dir.y, b.dir.x);
      let delta = Math.atan2(want.y, want.x) - now;
      delta = Math.atan2(Math.sin(delta), Math.cos(delta)); // shortest way round
      const step = Math.max(-turnRadPerS * dtS, Math.min(turnRadPerS * dtS, delta));
      b.dir = { x: Math.cos(now + step), y: Math.sin(now + step) };
    }
    host.face?.(b.casterId, b.dir);
  }

  /** A shot or beam meets a Water Vortex: it bursts into a splash on the ring's edge, on the side it came from. */
  private wardSplash(def: AbilityDef, f: AbilityTarget, from: Vec2, host: AbilityHost): void {
    const dx = from.x - f.x;
    const dy = from.y - f.y;
    const l = Math.hypot(dx, dy) || 1;
    host.emit({
      kind: 'impact',
      ability: def.id,
      look: def.look,
      vfx: 'vortex-splash',
      sfx: 'vortex-splash',
      x: f.x + (dx / l) * WARD_RADIUS_M,
      y: f.y + (dy / l) * WARD_RADIUS_M,
      radiusM: 1,
      dirX: dx / l,
      dirY: dy / l,
    });
  }

  private updateBeams(list: Beam[], dtS: number, host: AbilityHost): void {
    // One out of a portal starts where the portal is, not at its owner's hands.
    const poured = list === this.pours;
    for (let i = list.length - 1; i >= 0; i--) {
      const b = list[i];
      if (!b) continue; // a tick can cancel other beams
      const d = b.def.delivery;
      if (d.type !== 'beam') continue;
      b.ageS += dtS;
      // A beam never outlives the one pouring it: a caster no longer in the fight (a minion that crumbled or was removed) ends it.
      const gone = !host.fighters().some((f) => f.id === b.casterId);
      if (gone || b.ageS >= d.durationS) {
        list.splice(i, 1);
        host.emit({
          kind: 'fizzle',
          ability: b.def.id,
          look: b.def.look,
          vfx: b.def.vfx,
          sfx: null,
          x: b.to.x,
          y: b.to.y,
        });
        continue;
      }
      if (d.turnRadPerS && !poured) this.steerBeam(b, d.turnRadPerS, dtS, host);
      this.aimBeam(b, host, poured ? b.from : undefined);
      this.rift.swallowBeam(b, dtS, host);
      b.sinceTickS += dtS;
      if (b.sinceTickS < d.tickS) continue;
      b.sinceTickS -= d.tickS;
      if (d.wetFloor) this.water.soak(b.casterId, b.def, b.from, b.to, d.wetFloor);
      // A tick: everyone in the beam is hit, harder the closer they stand (distance falloff), and
      // harder the longer the beam has held them (the build-up, reset the moment contact breaks).
      const caster = poured ? b.from : host.position(b.casterId);
      const was = b.touching;
      b.touching = [];
      for (const f of host.fighters()) {
        if (this.friendly(f, b.casterId, host) || !f.hittable) continue;
        const warded = host.shotWarded?.(f.id) === true;
        if (
          segmentDistance(b.from, b.to, f) >
          (warded ? Math.max(d.widthM / 2 + f.radiusM, WARD_RADIUS_M) : d.widthM / 2 + f.radiusM)
        )
          continue;
        if (warded) {
          this.wardSplash(b.def, f, caster, host);
          continue;
        }
        const dist = Math.hypot(f.x - caster.x, f.y - caster.y);
        const contactS = was.includes(f.id) ? (b.contact.get(f.id) ?? 0) + d.tickS : 0;
        const at = payloadAt(b.def.payload, dist, d.rangeM + BEAM_MUZZLE_M);
        const k = beamRampFactor(d.ramp, contactS);
        const scaled = k === 1 ? at : { ...at, damage: Math.round(at.damage * k) };
        // A scream never stuns or interrupts anyone (owner, 25/11/2026): Fire Beam and Sonic Boom only hurt (and Sonic Boom pushes).
        const payload = d.scream ? { ...scaled, noFlinch: true } : scaled;
        if (!this.hit(host, b.casterId, f.id, payload, b.dir, b.def.look?.hitFlash)) {
          b.contact.delete(f.id);
          continue;
        }
        b.contact.set(f.id, contactS);
        b.touching.push(f.id);
        host.emit({
          kind: 'impact',
          ability: b.def.id,
          look: b.def.look,
          vfx: b.def.vfx,
          sfx: b.landed ? null : b.def.sfx.impact,
          x: f.x,
          y: f.y,
          radiusM: 0.35,
        });
        b.landed = true;
      }
      for (const id of [...b.contact.keys()]) if (!b.touching.includes(id)) b.contact.delete(id);
      // The end of the beam scorches whatever stopped it (sets furniture alight, chips doors and walls).
      host.hitEnvironment(b.casterId, b.to, 0.3, b.def.payload, b.dir, true);
    }
  }

  /** The nearest hittable enemy of the caster within `rangeM` of `at`, or null. */
  private nearestEnemy(
    casterId: string,
    at: Vec2,
    rangeM: number,
    host: AbilityHost,
    allow?: (t: AbilityTarget) => boolean,
  ): AbilityTarget | null {
    let best: AbilityTarget | null = null;
    let bestD = rangeM;
    for (const f of host.fighters()) {
      if (this.friendly(f, casterId, host) || !f.hittable) continue;
      if (allow && !allow(f)) continue;
      if (host.sees && !host.sees(casterId, f.id)) continue; // blinded or in the dark: no target found
      const dd = Math.hypot(f.x - at.x, f.y - at.y);
      if (dd <= bestD) {
        best = f;
        bestD = dd;
      }
    }
    return best;
  }

  /**
   * Where a retreating blink lands: up to `distM` along `away`, or turned up to 120° aside when a
   * wall is in the way (short of the wall, never through it), keeping the spot that ends furthest
   * from the enemy. Straight away wins ties, so open floor always gives the plain retreat.
   */
  private retreatSpot(at: Vec2, away: Vec2, distM: number, foe: AbilityTarget | null, host: AbilityHost): Vec2 {
    let best = at;
    let bestScore = Number.NEGATIVE_INFINITY;
    for (const deg of RETREAT_TURNS_DEG) {
      const a = (deg * Math.PI) / 180;
      const u = {
        x: away.x * Math.cos(a) - away.y * Math.sin(a),
        y: away.x * Math.sin(a) + away.y * Math.cos(a),
      };
      const block = host.blocked(at, { x: at.x + u.x * distM, y: at.y + u.y * distM });
      const reach = block === null ? distM : Math.max(0, distM * block - WALL_CLEARANCE_M);
      const p = { x: at.x + u.x * reach, y: at.y + u.y * reach };
      // Without an enemy, simply the longest clear blink.
      const score = foe ? Math.hypot(p.x - foe.x, p.y - foe.y) : reach;
      if (score > bestScore + 0.3) {
        best = p;
        bestScore = score;
      }
    }
    return best;
  }

  /** The caster itself, or a fighter on its team (its summons, its summoner): never hit. */
  private friendly(f: AbilityTarget, casterId: string, host: AbilityHost): boolean {
    // Nor anyone on the far side of a crystal wall: nothing of the caster's reaches through it (owner, 26/12/2026).
    if (f.radiusM > 0 && this.crystalWalls.walls.length > 0 && this.crystalWalls.parts(host.position(casterId), f))
      return true;
    if (f.id === casterId) return true;
    // A false image is there only for the caster's enemies.
    const shade = parseShadeId(f.id);
    if (shade) {
      if (shade.casterId === casterId) return true;
      const all = host.fighters();
      const team = all.find((o) => o.id === shade.casterId)?.team;
      return team !== undefined && all.find((o) => o.id === casterId)?.team === team;
    }
    const image = parseImageId(f.id);
    if (image) {
      const ill = this.illusionOf(image.casterId);
      if (!ill || image.casterId === casterId) return true;
      return ill.team !== undefined && host.fighters().find((o) => o.id === casterId)?.team === ill.team;
    }
    if (f.team === undefined) return false;
    return host.fighters().find((o) => o.id === casterId)?.team === f.team;
  }

  /** Hit a fighter; a pulling payload then drags it to the caster (Grave Chains). */
  private hit(
    host: AbilityHost,
    casterId: string,
    targetId: string,
    payload: AbilityPayload,
    dir: Vec2,
    hitFlash?: number,
    abilityId?: string,
    def?: AbilityDef,
  ): boolean {
    const shade = parseShadeId(targetId);
    if (shade) {
      this.shades.strike(shade.k, casterId, host);
      return false;
    }
    // A blow on a false image only dispels it: nothing is hurt, and nothing that follows a landed hit happens.
    const image = parseImageId(targetId);
    if (image) {
      const ill = this.illusionOf(image.casterId);
      if (ill) this.strikeImage(ill, image.k, casterId);
      return false;
    }
    // Stun immunity: a stunned target gets a breather. The blow still hurts, but cannot stun until the immunity runs out.
    const stunImmune = (this.stunImmuneUntilS.get(targetId) ?? 0) > this.nowS;
    if (payload.stunImmuneS && payload.stunS && stunImmune) payload = { ...payload, stunS: 0 };
    const landed = host.hitFighter(casterId, targetId, payload, dir, hitFlash);
    if (landed && payload.stunImmuneS && payload.stunS && !stunImmune)
      this.stunImmuneUntilS.set(targetId, this.nowS + payload.stunS + payload.stunImmuneS);
    if (landed && payload.hookLeap && def) this.startHookLeap(host, casterId, targetId, def, payload.hookLeap);
    if (landed && payload.pull) {
      for (let i = this.actions.length - 1; i >= 0; i--) {
        const a = this.actions[i]!;
        if ((a.kind === 'pull' || a.kind === 'grab' || a.kind === 'lift') && a.targetId === targetId) {
          if (a.kind === 'grab') this.letGo(targetId, host);
          this.actions.splice(i, 1);
        }
      }
      this.actions.push({
        kind: 'pull',
        casterId,
        targetId,
        ...(abilityId ? { abilityId } : {}),
        speedMps:
          payload.pull.speedMps *
          (payload.pull.refKg
            ? Math.max(
                0.5,
                Math.min(
                  1,
                  payload.pull.refKg / Math.max(1, host.fighters().find((f) => f.id === targetId)?.massKg ?? 70),
                ),
              )
            : 1),
        stopM: payload.pull.stopM,
        ...(payload.pull.followUp ? { followUp: payload.pull.followUp } : {}),
        ...(payload.pull.followWindupS ? { followWindupS: payload.pull.followWindupS } : {}),
        windupAgeS: null,
        ageS: 0,
      });
    }
    return landed;
  }

  /** Belati Rantai: the sabit is in the target; the chain hauls the caster over in a leap that lands on it (never through a wall, never from nothing). */
  private startHookLeap(
    host: AbilityHost,
    casterId: string,
    targetId: string,
    def: AbilityDef,
    h: NonNullable<AbilityPayload['hookLeap']>,
  ): void {
    const target = host.fighters().find((f) => f.id === targetId);
    if (!target) return;
    const from = host.position(casterId);
    const gap = Math.hypot(target.x - from.x, target.y - from.y);
    const back = norm({ x: from.x - target.x, y: from.y - target.y });
    const to = gap > 0.8 ? { x: target.x + back.x * 0.45, y: target.y + back.y * 0.45 } : { x: from.x, y: from.y };
    if (host.blocked(from, to) !== null) return;
    const airS = Math.min(0.6, Math.max(0.3, gap / 16));
    const dir = norm({ x: target.x - from.x, y: target.y - from.y });
    const leapDef: AbilityDef = {
      ...def,
      payload: h.landing,
      delivery: { type: 'leap', maxRangeM: gap + 1, airS, peakM: h.peakM, radiusM: h.radiusM },
    };
    const telegraph: Telegraph = {
      casterId,
      def: leapDef,
      x: to.x,
      y: to.y,
      radiusM: h.radiusM,
      durationS: airS,
      ageS: 0,
      onCaster: false,
    };
    this.actions.push({
      kind: 'leap',
      casterId,
      def: leapDef,
      from,
      to,
      t: 0,
      telegraph,
      volleysFired: 0,
      empowered: false,
      form: { maxRangeM: gap + 1, airS, peakM: h.peakM },
      delayS: 0,
      baseDir: dir,
    });
  }

  private updateActions(dtS: number, host: AbilityHost): void {
    for (let i = this.actions.length - 1; i >= 0; i--) {
      // A step can cancel other actions (an interrupted caster loses all of its own, a new pull
      // replaces older ones), so the list can shrink by more than the one entry this loop expects.
      const a = this.actions[i];
      if (!a) continue;
      const finished =
        a.kind === 'dash'
          ? this.stepDash(a, dtS, host)
          : a.kind === 'leap'
            ? this.stepLeap(a, dtS, host)
            : a.kind === 'pull'
              ? this.stepPull(a, dtS, host)
              : a.kind === 'assault'
                ? this.stepAssault(a, dtS, host)
                : a.kind === 'judgement'
                  ? this.stepJudgement(a, dtS, host)
                  : a.kind === 'shadowStep'
                    ? this.stepShadowStep(a, dtS, host)
                    : a.kind === 'barrage'
                      ? this.stepBarrage(a, dtS, host)
                      : a.kind === 'spin'
                        ? this.stepSpin(a, dtS, host)
                        : a.kind === 'fling'
                          ? this.stepFling(a, dtS, host)
                          : a.kind === 'lift'
                            ? this.stepLift(a, dtS, host)
                            : a.kind === 'fist'
                              ? this.stepFist(a, dtS, host)
                              : a.kind === 'flurry'
                                ? this.stepFlurry(a, dtS, host)
                                : a.kind === 'whirl'
                                  ? this.stepWhirl(a, dtS, host)
                                  : this.stepGrab(a, dtS, host);
      if (finished) {
        // The action may have been removed meanwhile (a new pull on the same target).
        const at = this.actions.indexOf(a);
        if (at >= 0) this.actions.splice(at, 1);
        if (a.kind === 'dash') this.slideThorns(a, host);
        // A swing that ended without throwing anyone leaves its victim free (a throw takes over from here).
        if (
          a.kind === 'spin' &&
          a.targetId &&
          !this.actions.some((x) => x.kind === 'fling' && x.targetId === a.targetId)
        )
          host.drive(a.targetId, null, 0);
        host.drive(
          a.kind === 'pull' || a.kind === 'grab' || a.kind === 'lift' || a.kind === 'fling' ? a.targetId : a.casterId,
          null,
          0,
        );
      }
    }
  }

  /** A pull the caster is running, for its pose: hauling the target in, or (once it has arrived) drawing the blow, `sinceS` into the `windupS` it takes. */
  pullOf(casterId: string): { phase: 'haul' | 'strike'; sinceS: number; windupS: number } | null {
    const a = this.actions.find((x) => x.kind === 'pull' && x.casterId === casterId) as PullAction | undefined;
    if (!a) return null;
    return a.windupAgeS === null
      ? { phase: 'haul', sinceS: a.ageS, windupS: a.followWindupS ?? 0 }
      : { phase: 'strike', sinceS: a.windupAgeS, windupS: a.followWindupS ?? 0 };
  }

  /** Drag the target toward the caster until it is `stopM` away, stuck, or out of time. */
  private stepPull(a: PullAction, dtS: number, host: AbilityHost): boolean {
    a.ageS += dtS;
    const target = host.fighters().find((f) => f.id === a.targetId);
    if (a.landS !== undefined) {
      // The knee has landed: he comes back down to the floor.
      a.landS -= dtS;
      host.drive(a.casterId, null, a.landS > 0 ? KNEE_JUMP_M * (a.landS / KNEE_LAND_S) : 0);
      return a.landS <= 0;
    }
    if (!target?.hittable || a.ageS > PULL_MAX_S) {
      if (a.jumped) host.drive(a.casterId, null, 0);
      return true;
    }
    const c = a.toPoint ?? host.position(a.casterId);
    const dx = c.x - target.x;
    const dy = c.y - target.y;
    const d = Math.hypot(dx, dy);
    const gap = d - a.stopM - target.radiusM;
    if (gap <= 0.05) {
      // Arrived: the caster's finishing blow (Chain Grab), with its own impact. A drawn blow (Jerat Rawa's knee) holds the target still while it comes up.
      if (a.followUp) {
        if (a.followWindupS) {
          a.windupAgeS = (a.windupAgeS ?? 0) + dtS;
          // He springs up as the head is hauled down, so the knee is at the head when it lands.
          const k = Math.min(1, a.windupAgeS / a.followWindupS);
          a.jumped = true;
          // He also leaps in at the held head and stays right against it, so the knee lands on it instead of the jump looking like a slide.
          const reachM = d - target.radiusM - KNEE_CONTACT_M;
          const lunge =
            reachM > 0.02
              ? {
                  x: (-dx / d) * Math.min(KNEE_LUNGE_MPS, reachM / dtS),
                  y: (-dy / d) * Math.min(KNEE_LUNGE_MPS, reachM / dtS),
                }
              : null;
          host.drive(a.casterId, lunge, KNEE_JUMP_M * k * k * (3 - 2 * k));
          if (a.windupAgeS < a.followWindupS) {
            host.drive(a.targetId, { x: 0, y: 0 }, 0);
            return false;
          }
        }
        const dir = d > 1e-6 ? { x: -dx / d, y: -dy / d } : { x: 1, y: 0 };
        host.hitFighter(a.casterId, a.targetId, a.followUp, dir);
        host.emit({
          kind: 'impact',
          ability: a.abilityId ?? 'chainGrab',
          vfx: 'chain-punch',
          sfx: 'chain-punch',
          x: target.x,
          y: target.y,
          radiusM: 1.2,
        });
        if (a.jumped) {
          a.landS = KNEE_LAND_S;
          return false;
        }
      }
      return true;
    }
    const speed = Math.min(a.speedMps, gap / dtS);
    host.drive(a.targetId, { x: (dx / d) * speed, y: (dy / d) * speed }, 0);
    return false;
  }

  /** A tornado shot has caught someone: it carries them up (they cannot act), then lets them fall. */
  private startLift(p: Projectile, f: AbilityTarget, host: AbilityHost): void {
    const d = p.def.delivery;
    if (d.type !== 'projectile' || !d.lift) return;
    this.beginLift(p.casterId, p.def, p.dir, f, { ...d.lift, immuneS: 0 }, host);
  }

  /** Carry a target up and, after the rise, let it fall (the shared lift behind Tornado Surge and Floating Prison). */
  private beginLift(
    casterId: string,
    def: AbilityDef,
    dir: Vec2,
    f: AbilityTarget,
    spec: LiftAction['spec'],
    host: AbilityHost,
  ): void {
    for (let i = this.actions.length - 1; i >= 0; i--) {
      const a = this.actions[i]!;
      if (a.kind === 'lift' && a.targetId === f.id) this.actions.splice(i, 1);
    }
    host.hold?.(f.id, spec.liftS + LIFT_FALL_S + 0.2);
    this.actions.push({ kind: 'lift', casterId, targetId: f.id, def, dir, ageS: 0, x: f.x, y: f.y, spec });
  }

  /** Rise for `liftS`, then (the funnel gone) fall over `LIFT_FALL_S`; the fall hurts. */
  private stepLift(a: LiftAction, dtS: number, host: AbilityHost): boolean {
    a.ageS += dtS;
    const target = host.fighters().find((f) => f.id === a.targetId);
    if (!target?.hittable) return true;
    a.x = target.x;
    a.y = target.y;
    const { liftS, liftM, fallDamage, immuneS } = a.spec;
    const rise = Math.min(1, a.ageS / liftS);
    let fall = Math.max(0, (a.ageS - liftS) / LIFT_FALL_S);
    let height = fall > 0 ? liftM * (1 - fall * fall) : liftM * rise * (2 - rise);
    const fu = a.spec.followUp;
    if (fu && !a.punched && a.ageS >= fu.atS && fall === 0) {
      // The second hand punches the rising target back down: a heavy blow, then a fast fall from where it was hit.
      a.punched = { atS: a.ageS, fromM: height };
      this.hit(host, a.casterId, a.targetId, fu.payload, a.dir, a.def.look?.hitFlash);
      host.emit({
        kind: 'impact',
        ability: a.def.id,
        look: a.def.look,
        vfx: a.def.vfx,
        sfx: a.def.sfx.impact,
        x: target.x,
        y: target.y,
        radiusM: 1.4,
      });
    }
    if (a.punched) {
      fall = (a.ageS - a.punched.atS) / (LIFT_FALL_S * 0.55);
      height = a.punched.fromM * (1 - Math.min(1, fall) ** 2);
    }
    host.drive(a.targetId, { x: 0, y: 0 }, Math.max(0, height));
    if (fall < 1) return false;
    host.drive(a.targetId, null, 0);
    if (immuneS > 0) this.liftImmuneUntilS.set(a.targetId, this.nowS + immuneS);
    // The landing: the fall's damage (if any), a knockdown, and a puff where they land.
    if (fallDamage > 0)
      this.hit(
        host,
        a.casterId,
        a.targetId,
        { ...a.def.payload, damage: fallDamage, heavy: true, knockbackMps: 2, noFlinch: false, sure: true },
        a.dir,
        a.def.look?.hitFlash,
      );
    host.emit({
      kind: 'impact',
      ability: a.def.id,
      look: a.def.look,
      vfx: a.def.vfx,
      sfx: a.def.sfx.impact,
      x: target.x,
      y: target.y,
      radiusM: 1.6,
    });
    return true;
  }

  /** A spin: every tick, each enemy in reach is cut by the wings and pushed away. A steered spin also carries its caster across the floor. */
  private stepWhirl(a: WhirlAction, dtS: number, host: AbilityHost): boolean {
    const d = a.def.delivery;
    if (d.type !== 'whirl') return true;
    a.ageS += dtS;
    a.sinceTickS += dtS;
    const st = d.steered;
    if (st) {
      if (a.endLeftS === null && a.ageS >= d.durationS) a.endLeftS = st.endS;
      // The player's own steering, never a lock-on: nothing held means he coasts to a stop.
      const m = a.endLeftS === null ? host.moveInput?.(a.casterId) : null;
      const len = m ? Math.hypot(m.x, m.y) : 0;
      const want =
        m && len > 0.15
          ? { x: (m.x / Math.max(1, len)) * st.speedMps, y: (m.y / Math.max(1, len)) * st.speedMps }
          : { x: 0, y: 0 };
      const dx = want.x - a.vel.x;
      const dy = want.y - a.vel.y;
      const dl = Math.hypot(dx, dy);
      const maxDv = st.accelMps2 * dtS;
      if (dl <= maxDv || dl < 1e-6) a.vel = want;
      else a.vel = { x: a.vel.x + (dx / dl) * maxDv, y: a.vel.y + (dy / dl) * maxDv };
      host.drive(a.casterId, a.vel, 0);
      if (Math.hypot(a.vel.x, a.vel.y) > 0.5) host.face?.(a.casterId, a.vel);
      // The whirr of the spin, every little while it runs.
      if (a.endLeftS === null && Math.floor((a.ageS + dtS) / 0.45) > Math.floor(a.ageS / 0.45))
        host.emit({
          kind: 'release',
          ability: a.def.id,
          look: a.def.look,
          vfx: a.def.vfx,
          sfx: a.def.sfx.release,
          x: host.position(a.casterId).x,
          y: host.position(a.casterId).y,
          dirX: 1,
          dirY: 0,
        });
    }
    const me = host.position(a.casterId);
    const cutting = !st || a.endLeftS === null || a.endLeftS > st.endS * 0.4;
    while (a.sinceTickS >= d.tickS) {
      a.sinceTickS -= d.tickS;
      if (!cutting) continue;
      for (const f of host.fighters()) {
        if (this.friendly(f, a.casterId, host) || !f.hittable) continue;
        const gap = Math.hypot(f.x - me.x, f.y - me.y);
        if (gap > d.radiusM + f.radiusM) continue;
        const away = gap > 1e-6 ? { x: (f.x - me.x) / gap, y: (f.y - me.y) / gap } : { x: 1, y: 0 };
        if (this.hit(host, a.casterId, f.id, a.def.payload, away, a.def.look?.hitFlash))
          host.emit({
            kind: 'impact',
            ability: a.def.id,
            look: a.def.look,
            vfx: st ? a.def.vfx : 'wing-slash',
            sfx: a.def.sfx.impact,
            x: f.x,
            y: f.y,
            radiusM: 0.5,
          });
      }
      host.hitEnvironment(a.casterId, me, d.radiusM, a.def.payload, { x: 0, y: 0 }, false);
    }
    if (st && a.endLeftS !== null) {
      a.endLeftS -= dtS;
      return a.endLeftS <= 0;
    }
    return !st && a.ageS >= d.durationS;
  }

  /** Ends a steered spin early (the ultimate button pressed again): it winds down and stops. True if there was one to end. */
  endWhirl(casterId: string): boolean {
    const a = this.actions.find((x) => x.kind === 'whirl' && x.casterId === casterId) as WhirlAction | undefined;
    const d = a?.def.delivery;
    if (!a || d?.type !== 'whirl' || !d.steered || a.endLeftS !== null) return false;
    a.endLeftS = d.steered.endS;
    return true;
  }

  /**
   * A flurry: the caster follows the steering, lands each blow at its time on everything inside its shape, throws the leap that comes before
   * a blow, and is carried by `drive` (so walls and furniture stop him).
   */
  private stepFlurry(a: FlurryAction, dtS: number, host: AbilityHost): boolean {
    const d = a.def.delivery;
    if (d.type !== 'flurry') return true;
    a.ageS += dtS;
    a.sinceHitS += dtS;
    const meNow = host.position(a.casterId);
    a.engaged =
      d.engageM === undefined ||
      host
        .fighters()
        .some(
          (f) =>
            !this.friendly(f, a.casterId, host) &&
            f.hittable &&
            Math.hypot(f.x - meNow.x, f.y - meNow.y) <= d.engageM! + f.radiusM,
        );
    if (a.engaged) a.blowS += dtS;
    a.moving = false;
    if (d.steered) {
      const m = host.moveInput?.(a.casterId);
      const len = m ? Math.hypot(m.x, m.y) : 0;
      a.moving = len > 0.2;
      if (m && len > 0.2) {
        // Turn towards the steering at a limited rate: he can double back after a runner, but never snaps round.
        const want = Math.atan2(m.y, m.x);
        const cur = Math.atan2(a.dir.y, a.dir.x);
        let diff = want - cur;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const turn =
          Math.max(-1, Math.min(1, diff / Math.max(1e-6, FLURRY_TURN_RAD_PER_S * dtS))) * FLURRY_TURN_RAD_PER_S * dtS;
        const ang = Math.abs(diff) < Math.abs(turn) ? want : cur + turn;
        a.dir = { x: Math.cos(ang), y: Math.sin(ang) };
      }
    }
    // Facing: towards the nearest enemy he can see (wherever it stands, even behind him), else the way he is steered.
    let foe: { x: number; y: number; radiusM: number } | null = null;
    if (d.steered || d.tracks) {
      let want = a.dir;
      if (d.tracks) {
        const reach = d.tracks.trackM ?? FLURRY_TRACK_M;
        let best: { x: number; y: number; radiusM: number } | null = null;
        let bestGap = Number.POSITIVE_INFINITY;
        for (const f of host.fighters()) {
          if (this.friendly(f, a.casterId, host) || !f.hittable) continue;
          if (host.sees && !host.sees(a.casterId, f.id)) continue; // blinded or in the dark: no target found
          const gap = Math.hypot(f.x - meNow.x, f.y - meNow.y);
          if (gap <= reach + f.radiusM && gap < bestGap) {
            best = f;
            bestGap = gap;
          }
        }
        if (best && bestGap > 1e-3) want = { x: (best.x - meNow.x) / bestGap, y: (best.y - meNow.y) / bestGap };
        foe = best;
      }
      const cur = Math.atan2(a.face.y, a.face.x);
      let diff = Math.atan2(want.y, want.x) - cur;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (d.tracks) {
        const step = FLURRY_TRACK_TURN_RAD_PER_S * dtS;
        const ang = Math.abs(diff) <= step ? cur + diff : cur + Math.sign(diff) * step;
        a.face = { x: Math.cos(ang), y: Math.sin(ang) };
      } else a.face = a.dir; // steering already turns at its own limited rate
      host.face?.(a.casterId, a.face);
    }
    // A finisher is not on the blows' clock: it ends the flurry however long it has been set to last, even after time spent chasing.
    const last = d.hits.length - 1;
    const finisher = d.hits[last]?.finisher ? d.hits[last] : undefined;
    const endsAtS = d.durationS - FLURRY_FINISHER_LEAD_S;
    while (
      a.next < (finisher ? last : d.hits.length) &&
      a.blowS >= d.hits[a.next]!.atS &&
      (!finisher || a.ageS < endsAtS)
    )
      this.landFlurryBlow(a, a.next, host);
    if (finisher && a.next <= last && a.ageS >= endsAtS) {
      if (a.engaged) this.landFlurryBlow(a, last, host);
      a.next = d.hits.length;
    }
    // The leap that leads into a blow: faster for the time it needs to cover its distance.
    let speed = d.moveSpeedMps;
    const leapSpeed = d.leapSpeedMps ?? speed;
    for (const h of d.hits) {
      if (h.leapM && a.blowS < h.atS && a.blowS >= h.atS - h.leapM / leapSpeed) speed = leapSpeed;
    }
    // A guarding flurry only walks while he is steered; without input he holds his ground.
    if (d.engageM !== undefined && !a.moving) speed = 0;
    // A cartwheel rolls along the way she faces (towards the enemy) for its travel time, hit or miss, then stays where it ends.
    let way = a.dir;
    if (d.cartwheel) {
      way = a.face;
      speed = a.blowS < d.cartwheel.travelS ? d.moveSpeedMps : 0;
    }
    // A closing flurry runs at the enemy it is facing and stops once within its reach, so it neither overshoots nor chases a stale direction.
    if (d.closeInM !== undefined) {
      if (foe) {
        const gap = Math.hypot(foe.x - meNow.x, foe.y - meNow.y);
        way = gap > 1e-3 ? { x: (foe.x - meNow.x) / gap, y: (foe.y - meNow.y) / gap } : a.face;
        if (gap <= d.closeInM + foe.radiusM) speed = 0;
      } else speed = 0;
    }
    // A heavy swing never plants him: with nothing left to close on he shifts with the stick, or takes a short step into the next blow.
    if (d.stepMps !== undefined && speed === 0) {
      const m = host.moveInput?.(a.casterId);
      const len = m ? Math.hypot(m.x, m.y) : 0;
      const next = d.hits[a.next];
      const clear = !foe || Math.hypot(foe.x - meNow.x, foe.y - meNow.y) > foe.radiusM + FLURRY_STEP_CLEAR_M;
      if (m && len > 0.2) {
        way = { x: m.x / len, y: m.y / len };
        speed = d.stepMps;
      } else if (clear && next && next.atS - a.blowS < FLURRY_STEP_BEFORE_S) {
        way = a.face;
        speed = d.stepMps;
      }
    }
    host.drive(a.casterId, speed > 0 ? { x: way.x * speed, y: way.y * speed } : { x: 0, y: 0 }, 0);
    return a.ageS >= d.durationS;
  }

  private landFlurryBlow(a: FlurryAction, index: number, host: AbilityHost): void {
    const d = a.def.delivery;
    if (d.type !== 'flurry') return;
    this.flurryBlow(a, d.hits[index]!, host);
    a.lastHit = index;
    a.sinceHitS = 0;
    a.next = index + 1;
  }

  private flurryBlow(a: FlurryAction, h: FlurryHit, host: AbilityHost): void {
    const me = host.position(a.casterId);
    // A tracking flurry throws every blow the way he faces now (towards the enemy), not the way he was last steered.
    const aim = a.def.delivery.type === 'flurry' && a.def.delivery.tracks ? a.face : a.dir;
    // Goliath's barrage: with an enemy close enough, this blow is an uppercut that throws it up.
    const up = h.uppercut;
    const upper =
      up !== undefined &&
      host
        .fighters()
        .some(
          (f) =>
            !this.friendly(f, a.casterId, host) &&
            f.hittable &&
            Math.hypot(f.x - me.x, f.y - me.y) <= up.closeM + f.radiusM,
        );
    a.lastUpper = upper;
    const grown = h.finisher;
    const grow = (perLanded: number | undefined) => 1 + (perLanded ?? 0) * a.landed;
    const damageFactor = (upper && up ? up.damageFactor : h.damageFactor) * grow(grown?.damagePerLanded);
    const knockbackFactor = (upper && up ? up.knockbackFactor : h.knockbackFactor) * grow(grown?.knockbackPerLanded);
    const baseLift = upper && up ? up.lift : h.lift;
    const lift = baseLift && grown ? { ...baseLift, liftM: baseLift.liftM * grow(grown.liftPerLanded) } : baseLift;
    const payload = {
      ...a.def.payload,
      damage: a.def.payload.damage * damageFactor,
      knockbackMps: a.def.payload.knockbackMps * knockbackFactor,
      heavy: h.heavy ?? a.def.payload.heavy,
      ...(h.faceDown ? { fallsFaceDown: true } : {}),
      ...(h.impact ? { impact: h.impact } : {}),
      // A blow can force a flinch back on (`noFlinch: false`: Pusaran Sabit's finishing slash) or off, over its ability's payload.
      ...(h.noFlinch !== undefined && !upper ? { noFlinch: h.noFlinch } : {}),
    };
    let any = false;
    for (const f of host.fighters()) {
      if (this.friendly(f, a.casterId, host) || !f.hittable) continue;
      const vx = f.x - me.x;
      const vy = f.y - me.y;
      const gap = Math.hypot(vx, vy);
      if (gap > h.reachM + f.radiusM) continue;
      if (h.shape === 'cone' && gap > 0.5) {
        const cos = (vx * aim.x + vy * aim.y) / gap;
        if (Math.acos(Math.max(-1, Math.min(1, cos))) > (h.halfArcRad ?? 0.9)) continue;
      }
      const away = h.shape === 'cone' || gap < 1e-6 ? aim : { x: vx / gap, y: vy / gap };
      if (!this.hit(host, a.casterId, f.id, payload, away, a.def.look?.hitFlash)) continue;
      any = true;
      if (lift) this.beginLift(a.casterId, a.def, away, f, { ...lift, immuneS: 0 }, host);
      host.emit({
        kind: 'impact',
        ability: a.def.id,
        look: a.def.look,
        vfx: a.def.vfx,
        sfx: h.sfx ?? a.def.sfx.impact,
        x: f.x,
        y: f.y,
        radiusM: (upper ? 0.95 : 0.7) + (grown?.radiusPerLandedM ?? 0) * a.landed,
      });
    }
    if (any) a.landed++;
    // Furniture and doors in the way take the blow too; a miss still swishes.
    host.hitEnvironment(
      a.casterId,
      { x: me.x + aim.x * h.reachM * 0.6, y: me.y + aim.y * h.reachM * 0.6 },
      Math.max(0.6, h.reachM * 0.5),
      payload,
      aim,
      false,
    );
    if (!any)
      host.emit({
        kind: 'release',
        ability: a.def.id,
        look: a.def.look,
        vfx: a.def.vfx,
        sfx: h.sfx ?? a.def.sfx.release,
        x: me.x,
        y: me.y,
        dirX: aim.x,
        dirY: aim.y,
      });
  }

  /** Is this caster inside a flurry that cannot be staggered (Goliath's ultimate)? */
  isUnstoppable(casterId: string): boolean {
    const a = this.actions.find((x) => x.kind === 'flurry' && x.casterId === casterId) as FlurryAction | undefined;
    return a?.def.delivery.type === 'flurry' && a.def.delivery.unstoppable === true;
  }

  /** A flurry's state for the caster's animation: which blow came last, how long ago, and whether it is running. */
  flurryOf(casterId: string): {
    blow: number;
    sinceS: number;
    ageS: number;
    shape: 'cone' | 'circle' | null;
    upper: boolean;
    guard: boolean;
    moving: boolean;
  } | null {
    const a = this.actions.find((x) => x.kind === 'flurry' && x.casterId === casterId) as FlurryAction | undefined;
    const d = a?.def.delivery;
    if (!a || d?.type !== 'flurry') return null;
    return {
      blow: a.lastHit,
      sinceS: a.sinceHitS,
      ageS: a.ageS,
      shape: a.lastHit >= 0 ? d.hits[a.lastHit]!.shape : null,
      upper: a.lastUpper,
      guard: d.engageM !== undefined,
      moving: a.moving,
    };
  }

  /**
   * Vigorous Infection: the target is kept in front of the biter, which bites every `biteEveryS`; each bite lands its payload at once and raises the acid chip damage
   * (a wound that costs health every second and is refreshed by the next bite). The grab ends on time, when the target falls, when the biter has taken
   * `breakDamage`, or when the biter is stunned or knocked down; the chip then runs out within a moment.
   */
  private stepInfection(
    a: GrabAction,
    inf: NonNullable<GrabDelivery['infection']>,
    target: AbilityTarget,
    caster: AbilityTarget,
    hold: Vec2,
    dtS: number,
    host: AbilityHost,
  ): boolean {
    if (a.casterHp0 === undefined) {
      a.casterHp0 = caster.hp ?? 0;
      a.biteAtS = 0;
    }
    const broken = (caster.hp !== undefined && caster.hp <= a.casterHp0 - inf.breakDamage) || caster.canAct === false;
    if (a.ageS >= inf.durationS || !target.hittable || broken) {
      this.letGo(a.targetId, host);
      this.grabOutcomes.set(a.casterId, { state: 'slam', sinceS: 0 });
      return true;
    }
    const fixX = hold.x - target.x;
    const fixY = hold.y - target.y;
    const dist = Math.hypot(fixX, fixY);
    const speed =
      dist < GRAB_SETTLE_M ? 0 : Math.min(GRAB_MAX_SPEED_MPS, dist / Math.max(dtS, 1e-3), dist * GRAB_GAIN_PER_S);
    host.drive(a.targetId, dist > 1e-6 ? { x: (fixX / dist) * speed, y: (fixY / dist) * speed } : { x: 0, y: 0 }, 0);
    if (a.ageS < (a.biteAtS ?? 0)) return false;
    a.biteAtS = (a.biteAtS ?? 0) + inf.biteEveryS;
    a.chipDps = a.chipDps === undefined ? inf.chipDps : Math.min(inf.chipMaxDps, a.chipDps + inf.chipStepDps);
    host.hitFighter(
      a.casterId,
      a.targetId,
      { ...a.def.payload, bleed: true, bleedDps: a.chipDps, bleedS: inf.biteEveryS + 0.4, noFlinch: true },
      a.dir,
      a.def.look?.hitFlash,
    );
    host.emit({
      kind: 'impact',
      ability: a.def.id,
      look: a.def.look,
      vfx: a.def.vfx,
      sfx: a.def.sfx.impact,
      x: target.x,
      y: target.y,
      dirX: -a.dir.x,
      dirY: -a.dir.y,
      z: 1.2,
    });
    return false;
  }

  /** Hoist the seized target overhead in front of the caster, then slam it down. */
  private stepGrab(a: GrabAction, dtS: number, host: AbilityHost): boolean {
    const d = a.def.delivery;
    if (d.type !== 'grab') return true;
    a.ageS += dtS;
    const target = host.fighters().find((f) => f.id === a.targetId);
    const caster = host.fighters().find((f) => f.id === a.casterId);
    if (!target || !caster?.hittable) {
      this.letGo(a.targetId, host); // the grabber fell: the target drops
      return true;
    }
    // Keep the target held just in front of the caster, rising overhead.
    // A small gap off the grabber's body, so the two circles never touch: held exactly at the sum of
    // the radii they pushed each other apart every step and the target jittered (master plan B9).
    const gapM = caster.radiusM + target.radiusM + GRAB_HOLD_GAP_M;
    const hold = { x: caster.x + a.dir.x * gapM, y: caster.y + a.dir.y * gapM };
    const lift = d.liftM * Math.min(1, a.ageS / d.liftS);
    if (d.infection) return this.stepInfection(a, d.infection, target, caster, hold, dtS, host);
    if (d.telekinetic) {
      // Raised where it stands, then hurled along the aim: nothing is slammed, nothing is pulled in.
      host.drive(a.targetId, { x: 0, y: 0 }, lift);
      if (a.ageS < d.liftS) return false;
      this.grabOutcomes.set(a.casterId, { state: 'slam', sinceS: 0 });
      host.drive(a.targetId, null, 0);
      host.hitFighter(a.casterId, a.targetId, a.def.payload, a.dir, a.def.look?.hitFlash);
      host.emit({
        kind: 'impact',
        ability: a.def.id,
        look: a.def.look,
        vfx: a.def.vfx,
        sfx: a.def.sfx.impact,
        x: target.x,
        y: target.y,
        radiusM: d.slamRadiusM,
      });
      return true;
    }
    if (d.devour) {
      // Vampiric Devour: dragged in close, held at the biter's chest with the head tipped back, bitten once, then drained for a moment.
      const lift = d.liftM * Math.min(1, a.ageS / d.devour.pullS);
      const fixX = hold.x - target.x;
      const fixY = hold.y - target.y;
      const dist = Math.hypot(fixX, fixY);
      const speed =
        dist < GRAB_SETTLE_M ? 0 : Math.min(GRAB_MAX_SPEED_MPS, dist / Math.max(dtS, 1e-3), dist * GRAB_GAIN_PER_S);
      host.drive(
        a.targetId,
        dist > 1e-6 ? { x: (fixX / dist) * speed, y: (fixY / dist) * speed } : { x: 0, y: 0 },
        lift,
      );
      if (!a.bitten) {
        if (a.ageS < d.devour.pullS) return false;
        a.bitten = true;
        a.drainedAtS = a.ageS;
        this.grabOutcomes.set(a.casterId, { state: 'slam', sinceS: 0 });
        // The bite: the payload carries `lifesteal`, so the caster takes back the health this blow really removes, and none if it removes none.
        host.hitFighter(a.casterId, a.targetId, a.def.payload, a.dir, a.def.look?.hitFlash);
        host.emit({
          kind: 'impact',
          ability: a.def.id,
          look: a.def.look,
          vfx: a.def.vfx,
          sfx: a.def.sfx.impact,
          x: target.x,
          y: target.y,
          dirX: -a.dir.x,
          dirY: -a.dir.y,
          z: 1.35,
        });
        return false;
      }
      if ((a.drainedAtS ?? 0) + d.devour.drainEveryS <= a.ageS) {
        a.drainedAtS = a.ageS;
        host.emit({
          kind: 'drain',
          ability: a.def.id,
          look: a.def.look,
          vfx: a.def.vfx,
          sfx: null,
          x: target.x,
          y: target.y,
          dirX: -a.dir.x,
          dirY: -a.dir.y,
          z: 1.35,
        });
      }
      if (a.ageS < d.devour.pullS + d.devour.drainS) return false;
      host.drive(a.targetId, null, 0);
      return true;
    }
    if (d.uppercut) {
      // Held at the upper hands, then thrown up by the lower pair: the launch depends on the target's weight.
      host.drive(a.targetId, { x: 0, y: 0 }, 0.15 * Math.min(1, a.ageS / 0.25));
      const fixX = hold.x - target.x;
      const fixY = hold.y - target.y;
      if (Math.hypot(fixX, fixY) > 0.02)
        host.drive(a.targetId, { x: fixX * 8, y: fixY * 8 }, 0.15 * Math.min(1, a.ageS / 0.25));
      if (a.ageS < d.uppercut.holdS) return false;
      const k = Math.max(
        d.uppercut.minK,
        Math.min(d.uppercut.maxK, d.uppercut.refKg / Math.max(1, target.massKg ?? 70)),
      );
      this.grabOutcomes.set(a.casterId, { state: 'slam', sinceS: 0 });
      host.drive(a.targetId, null, 0);
      host.hitFighter(a.casterId, a.targetId, a.def.payload, a.dir, a.def.look?.hitFlash);
      this.beginLift(
        a.casterId,
        a.def,
        a.dir,
        target,
        {
          liftS: d.uppercut.liftS,
          liftM: d.uppercut.liftM * k,
          fallDamage: d.uppercut.fallDamage * k,
          immuneS: 0,
          ...(d.uppercut.followUp ? { followUp: d.uppercut.followUp } : {}),
        },
        host,
      );
      host.emit({
        kind: 'impact',
        ability: a.def.id,
        look: a.def.look,
        vfx: a.def.vfx,
        sfx: a.def.sfx.impact,
        x: target.x,
        y: target.y,
        radiusM: d.slamRadiusM,
      });
      return true;
    }
    // Close the distance smoothly: a speed that eases off near the hold point and never exceeds the cap.
    const dx = hold.x - target.x;
    const dy = hold.y - target.y;
    const dist = Math.hypot(dx, dy);
    const speed =
      dist < GRAB_SETTLE_M ? 0 : Math.min(GRAB_MAX_SPEED_MPS, dist / Math.max(dtS, 1e-3), dist * GRAB_GAIN_PER_S);
    host.drive(a.targetId, dist > 1e-6 ? { x: (dx / dist) * speed, y: (dy / dist) * speed } : { x: 0, y: 0 }, lift);
    if (a.ageS < d.liftS) return false;
    // The slam: down in front, with the full payload and a dust blast.
    this.grabOutcomes.set(a.casterId, { state: 'slam', sinceS: 0 });
    host.drive(a.targetId, null, 0);
    const land = {
      x: caster.x + a.dir.x * (caster.radiusM + target.radiusM + 0.2),
      y: caster.y + a.dir.y * (caster.radiusM + target.radiusM + 0.2),
    };
    host.hitFighter(a.casterId, a.targetId, a.def.payload, a.dir, a.def.look?.hitFlash);
    host.hitEnvironment(a.casterId, land, d.slamRadiusM, a.def.payload, { x: 0, y: 0 }, false);
    host.emit({
      kind: 'impact',
      ability: a.def.id,
      look: a.def.look,
      vfx: a.def.vfx,
      sfx: a.def.sfx.impact,
      x: land.x,
      y: land.y,
      radiusM: d.slamRadiusM,
    });
    return true;
  }

  /** Where a caster's burst is aimed (its last shot), if one is under way. */
  burstAim(casterId: string): Vec2 | null {
    return this.bursts.find((b) => b.casterId === casterId)?.dir ?? null;
  }

  /** Where a caster's burst stands: which one, how many shots have left, how long since the last and the gap between shots (poses). */
  burstState(casterId: string): { id: string; fired: number; sinceS: number; gapS: number } | null {
    const b = this.bursts.find((x) => x.casterId === casterId);
    const d = b?.def.delivery;
    if (!b || d?.type !== 'projectile' || !d.burst) return null;
    return {
      id: b.def.id,
      fired: b.fired,
      sinceS: b.fired > 0 ? this.nowS - (b.nextS - d.burst.gapS) : 0,
      gapS: d.burst.gapS,
    };
  }

  /** The id of the burst a caster is firing, if any (Gunsmith's machine gun shows its weapon while it lasts). */
  /** Whether this caster is firing a long volley (a machine gun), so targets know to keep moving. */
  streamFiring(casterId: string): boolean {
    return this.bursts.some(
      (b) =>
        b.casterId === casterId && b.def.delivery.type === 'projectile' && (b.def.delivery.burst?.count ?? 0) >= 20,
    );
  }

  burstOf(casterId: string): string | null {
    return this.bursts.find((b) => b.casterId === casterId)?.def.id ?? null;
  }

  /** Chrono Slash: each delayed copy leaves from the first slash's starting spot, shifted to a side, and cuts back across its line. */
  /**
   * Sweet Kiss: each heart rides on its target and goes off exactly `fuseS` after it attached. It never waits on what the target does (a dodge, a
   * guard, a cast, a knockdown): the burst is `sure`. A target that has been knocked out takes the heart with it, and it fizzles.
   */
  private updateHearts(dtS: number, host: AbilityHost): void {
    for (let i = this.hearts.length - 1; i >= 0; i--) {
      const h = this.hearts[i]!;
      const d = h.def.delivery;
      if (d.type !== 'projectile' || !d.heart) {
        this.hearts.splice(i, 1);
        continue;
      }
      const target = host.fighters().find((f) => f.id === h.targetId);
      if (!target || !target.hittable) {
        this.hearts.splice(i, 1);
        host.emit({
          kind: 'fizzle',
          ability: h.def.id,
          look: h.def.look,
          vfx: 'heart-burst',
          sfx: null,
          x: h.x,
          y: h.y,
        });
        continue;
      }
      h.x = target.x;
      h.y = target.y;
      h.ageS += dtS;
      if (h.ageS < d.heart.fuseS) continue;
      this.hearts.splice(i, 1);
      const burst: AbilityDef = {
        ...h.def,
        vfx: 'heart-burst',
        payload: { ...d.heart.blast, sure: true },
      };
      // The clinging target sits at the centre, so its push comes from the one who blew the kiss.
      const from = host.position(h.casterId);
      const outward = norm({ x: target.x - from.x, y: target.y - from.y });
      this.blast(h.casterId, burst, { x: target.x, y: target.y }, d.heart.radiusM, host, undefined, outward);
    }
  }

  private updateSlashCopies(host: AbilityHost): void {
    for (let i = this.slashCopies.length - 1; i >= 0; i--) {
      const s = this.slashCopies[i]!;
      const d = s.def.delivery;
      const owner = host.fighters().find((f) => f.id === s.casterId);
      if (d.type !== 'projectile' || !d.delayed || !owner?.hittable) {
        this.slashCopies.splice(i, 1);
        continue;
      }
      while (this.nowS >= s.nextS && s.fired < d.delayed.count) {
        const side = s.fired % 2 === 0 ? 1 : -1;
        const turn = -side * d.delayed.angleRad;
        const dir = {
          x: s.dir.x * Math.cos(turn) - s.dir.y * Math.sin(turn),
          y: s.dir.x * Math.sin(turn) + s.dir.y * Math.cos(turn),
        };
        const reach = d.delayed.offsetM * (1 + Math.floor(s.fired / 2) * 0.5);
        const shifted = { x: s.origin.x - s.dir.y * side * reach, y: s.origin.y + s.dir.x * side * reach };
        const from = host.blocked(s.origin, shifted) === null ? shifted : s.origin;
        this.projectiles.push({
          casterId: s.casterId,
          def: s.def,
          x: from.x,
          y: from.y,
          dir,
          travelledM: 0,
          trail: [],
          damageFactor: d.delayed.damageFactor,
        });
        host.emit({
          kind: 'release',
          ability: s.def.id,
          look: s.def.look,
          vfx: s.def.vfx,
          sfx: s.def.sfx.release,
          x: from.x,
          y: from.y,
          dirX: dir.x,
          dirY: dir.y,
        });
        s.fired++;
        s.nextS += d.delayed.gapS;
      }
      if (this.slashCopies[i] === s && s.fired >= d.delayed.count) this.slashCopies.splice(i, 1);
    }
  }

  /** Gunsmith's volleys: one shot every `gapS`, from alternating hands, each at the nearest enemy (or along the steered aim). */
  private updateBursts(host: AbilityHost): void {
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i]!;
      const d = b.def.delivery;
      if (d.type !== 'projectile' || !d.burst) {
        this.bursts.splice(i, 1);
        continue;
      }
      while (this.bursts[i] === b && this.nowS >= b.nextS && b.fired < d.burst.count) {
        const at = host.position(b.casterId);
        const foe = this.nearestEnemy(b.casterId, at, Math.max(b.def.aimRangeM, d.maxRangeM), host);
        let dir = b.dir;
        if (d.burst.aimable) dir = host.steer?.(b.casterId, b.fired === 0) ?? dir;
        else if (foe) dir = norm({ x: foe.x - at.x, y: foe.y - at.y });
        const jit = (this.rng() - 0.5) * (d.burst.jitterRad ?? 0);
        const shot = {
          x: dir.x * Math.cos(jit) - dir.y * Math.sin(jit),
          y: dir.x * Math.sin(jit) + dir.y * Math.cos(jit),
        };
        const side = d.burst.aimable ? 0 : b.fired % 2 === 0 ? 1 : -1; // left hand, right hand (a machine gun has one muzzle)
        const last = b.fired === d.burst.count - 1 && d.burst.finalFactor !== undefined;
        // The barrel's tip: out along the aim by the muzzle's on-screen reach (the isometric view shortens a world metre by `shown`), at gun height.
        const mz = d.muzzle;
        const spot = muzzleSpot(at, shot, mz, MUZZLE_M);
        const palm = d.burst.palmSpreadM ? (b.fired % 2 === 0 ? 1 : -1) * d.burst.palmSpreadM : 0;
        const mx = spot.x - (mz ? 0 : shot.y * 0.18 * side) - shot.y * palm;
        const my = spot.y + (mz ? 0 : shot.x * 0.18 * side) + shot.x * palm;
        host.face?.(b.casterId, shot);
        b.dir = dir; // where the guns point now (the view aims along it); the aim without the shot's own jitter, so the spread never drifts
        this.projectiles.push({
          casterId: b.casterId,
          def: b.def,
          x: mx,
          y: my,
          dir: shot,
          travelledM: 0,
          trail: [],
          ...(mz ? { z: mz.heightM } : {}),
          ...(d.bounces ? { bouncesLeft: d.bounces } : {}),
          ...(last ? { damageFactor: d.burst.finalFactor } : {}),
          ...(b.fired === d.burst.count - 1 && d.burst.finalHeavy ? { heavy: true } : {}),
          ...(b.fired > 0 && d.burst.laterSpeedFactor ? { speedFactor: d.burst.laterSpeedFactor } : {}),
        });
        // The flash at the muzzle, where the bullet leaves, not at the chest.
        host.emit({
          kind: 'release',
          ability: b.def.id,
          look: b.def.look,
          vfx: b.def.vfx,
          sfx: d.burst.shotSfx?.[b.fired] ?? b.def.sfx.release,
          x: mx,
          y: my,
          dirX: shot.x,
          dirY: shot.y,
          ...(d.burst.finalHeavy ? { stab: b.fired + 1 } : {}), // which blast of a Repulsion Blaster, for its own flash
          ...(mz ? { z: mz.heightM } : {}),
        });
        if (d.burst.recoilMps)
          host.nudge?.(b.casterId, { x: -shot.x * d.burst.recoilMps, y: -shot.y * d.burst.recoilMps });
        b.fired++;
        b.nextS += d.burst.gapS;
      }
      if (this.bursts[i] === b && b.fired >= d.burst.count) this.bursts.splice(i, 1);
    }
  }

  /** Flashstep: through the nearest enemy (never through a wall), an afterimage at the start, a punch from behind. False if nobody is in range. */
  private flashStep(casterId: string, def: AbilityDef, d: TeleportDelivery, host: AbilityHost): boolean {
    const at = host.position(casterId);
    const foe = this.nearestEnemy(casterId, at, d.maxRangeM, host);
    if (!foe) return false;
    const along = norm({ x: foe.x - at.x, y: foe.y - at.y });
    const gap = foe.radiusM + (d.behindTargetM ?? 0.75);
    let to = { x: foe.x + along.x * gap, y: foe.y + along.y * gap };
    let lost = false;
    const wall = host.blocked(at, to);
    if (wall !== null) {
      const reach = Math.max(0, Math.hypot(to.x - at.x, to.y - at.y) * wall - 0.3);
      to = { x: at.x + along.x * reach, y: at.y + along.y * reach };
      lost = true; // stopped short of the wall: no punch
    }
    if (d.flash) this.decoys.push({ casterId, def, x: at.x, y: at.y, dir: along, ageS: 0, lifeS: d.flash.lifeS });
    host.emit({
      kind: 'release',
      ability: def.id,
      look: def.look,
      vfx: def.vfx,
      sfx: def.sfx.release,
      x: at.x,
      y: at.y,
      dirX: along.x,
      dirY: along.y,
    });
    const landed = host.teleport?.(casterId, to) ?? null;
    if (!landed) return false;
    host.face?.(casterId, along);
    host.emit({
      kind: 'impact',
      ability: def.id,
      look: def.look,
      vfx: def.vfx,
      sfx: def.sfx.impact,
      x: landed.x,
      y: landed.y,
      radiusM: 0.9,
    });
    if (lost || !foe.hittable) return true;
    if (this.hit(host, casterId, foe.id, def.payload, along, def.look?.hitFlash))
      host.emit({
        kind: 'impact',
        ability: def.id,
        look: def.look,
        vfx: def.vfx,
        sfx: def.sfx.impact,
        x: foe.x,
        y: foe.y,
        radiusM: 1,
      });
    return true;
  }

  /** The extra Flashsteps an Overdrive allows, each at the nearest enemy, 0.25 s apart. */
  private updateFlashChains(host: AbilityHost): void {
    for (let i = this.flashChains.length - 1; i >= 0; i--) {
      const c = this.flashChains[i]!;
      if (this.nowS < c.nextS) continue;
      const d = c.def.delivery;
      if (d.type !== 'teleport' || !this.flashStep(c.casterId, c.def, d, host) || --c.left <= 0)
        this.flashChains.splice(i, 1);
      else c.nextS = this.nowS + FLASH_CHAIN_GAP_S;
    }
  }

  /** Arc Lash: the caster turns to lightning and streaks through the struck fighter, leaving an afterimage where he began. */
  private streakThrough(
    casterId: string,
    def: AbilityDef,
    foe: AbilityTarget,
    dir: Vec2,
    exitM: number,
    host: AbilityHost,
  ): void {
    const at = host.position(casterId);
    let to = { x: foe.x + dir.x * (foe.radiusM + exitM), y: foe.y + dir.y * (foe.radiusM + exitM) };
    const wall = host.blocked(at, to);
    if (wall !== null) {
      const reach = Math.max(0, Math.hypot(to.x - at.x, to.y - at.y) * wall - 0.3);
      to = { x: at.x + dir.x * reach, y: at.y + dir.y * reach };
    }
    this.decoys.push({ casterId, def, x: at.x, y: at.y, dir, ageS: 0, lifeS: 0.4 });
    const landed = host.teleport?.(casterId, to) ?? null;
    if (!landed) return;
    host.face?.(casterId, dir);
    host.emit({
      kind: 'release',
      ability: def.id,
      look: def.look,
      vfx: `${def.vfx}-streak`,
      sfx: def.sfx.release,
      x: at.x,
      y: at.y,
      dirX: dir.x,
      dirY: dir.y,
    });
  }

  /** Quake Barrage's state for the caster's animation: which arm pair and punch is out, and whether the four-fist finisher is winding up. */
  barrageOf(casterId: string): {
    /** 0..1 through the current punch. */
    k: number;
    /** Which arm throws it: 0 near upper hook, 1 far lower straight, 2 far upper hook, 3 near lower straight, then varied. */
    arm: 0 | 1 | 2 | 3;
    thrown: number;
    /** 0..1 through the finisher's wind-up, 1 while the four fists land, or null when it is not under way. */
    finisher: number | null;
  } | null {
    const a = this.actions.find((x) => x.kind === 'barrage' && x.casterId === casterId) as BarrageAction | undefined;
    const d = a?.def.delivery;
    if (!a || d?.type !== 'barrage') return null;
    if (a.finisherS !== null)
      return { k: 0, arm: 0, thrown: a.thrown, finisher: Math.min(1, a.finisherS / d.finisher.windupS) };
    return { k: Math.min(1, a.sinceS / d.hitIntervalS), arm: barrageArm(a.thrown), thrown: a.thrown, finisher: null };
  }

  /** Quake Barrage: punch after punch at the nearest enemy in reach, then, if it is never escaped or broken, the four-fist finisher. */
  private stepBarrage(a: BarrageAction, dtS: number, host: AbilityHost): boolean {
    const d = a.def.delivery;
    if (d.type !== 'barrage') return true;
    const caster = host.fighters().find((f) => f.id === a.casterId);
    if (!caster?.hittable) return true;
    a.ageS += dtS;
    const at = { x: caster.x, y: caster.y };
    const foe = this.nearestEnemy(a.casterId, at, d.reachM + 1.2, host);
    const inReach = foe && Math.hypot(foe.x - at.x, foe.y - at.y) <= d.reachM + foe.radiusM + d.radiusM;
    if (foe) host.face?.(a.casterId, norm({ x: foe.x - at.x, y: foe.y - at.y }));
    // Out of reach for a moment: the barrage stops naturally, nobody is held in it.
    a.lostS = inReach ? 0 : a.lostS + dtS;
    if (a.lostS >= d.loseContactS || a.thrown >= d.maxHits) return true;
    if (a.finisherS !== null) {
      a.finisherS += dtS;
      if (a.finisherS < d.finisher.windupS) return false;
      if (foe?.hittable && inReach) {
        const dir = norm({ x: foe.x - at.x, y: foe.y - at.y });
        if (
          this.hit(
            host,
            a.casterId,
            foe.id,
            {
              ...a.def.payload,
              damage: d.finisher.damage,
              knockbackMps: d.finisher.knockbackMps,
              heavy: true,
              noFlinch: false,
            },
            dir,
            a.def.look?.hitFlash,
          )
        )
          host.emit({
            kind: 'impact',
            ability: a.def.id,
            look: a.def.look,
            vfx: a.def.vfx,
            sfx: a.def.sfx.impact,
            x: foe.x,
            y: foe.y,
            radiusM: 1.8,
          });
      }
      return true;
    }
    a.sinceS += dtS;
    if (a.sinceS < d.hitIntervalS) return false;
    a.sinceS = 0;
    if (!foe?.hittable || !inReach) return false;
    if (a.landed >= d.finisherAfterHits) {
      a.finisherS = 0;
      return false;
    }
    const arm = barrageArm(a.thrown);
    const punch = arm === 0 || arm === 2 ? d.hook : d.straight;
    a.thrown++;
    const dir = norm({ x: foe.x - at.x, y: foe.y - at.y });
    if (
      this.hit(
        host,
        a.casterId,
        foe.id,
        { ...a.def.payload, damage: punch.damage, knockbackMps: punch.knockbackMps, noFlinch: true },
        dir,
        a.def.look?.hitFlash,
      )
    ) {
      a.landed++;
      host.emit({
        kind: 'impact',
        ability: a.def.id,
        look: a.def.look,
        vfx: a.def.vfx,
        sfx: a.def.sfx.release,
        x: foe.x,
        y: foe.y,
        radiusM: 0.55,
      });
    }
    return false;
  }

  /** Gravehook Launch tethers in flight: who, where the sickle is anchored, and whether the pull has begun. */
  tethers(): { casterId: string; x: number; y: number; pulling: boolean }[] {
    return this.actions.flatMap((a) =>
      a.kind === 'leap' && a.anchor
        ? [{ casterId: a.casterId, x: a.anchor.x, y: a.anchor.y, pulling: a.delayS <= 0 }]
        : [],
    );
  }

  /** Spin Cycle's state for the caster's animation, or null when none is under way. */
  spinOf(casterId: string): {
    variant: 'object' | 'opponent';
    phase: 'clap' | 'grab' | 'spin';
    /** Seconds since the delivery began, and the lengths of the clap and the leg grab (for keyed animation). */
    elapsedS: number;
    clapS: number;
    grabS: number;
    /** 0..1 through the swing, and how many turns it makes. */
    progress: number;
    turns: number;
  } | null {
    const a = this.actions.find((x) => x.kind === 'spin' && x.casterId === casterId) as SpinAction | undefined;
    const d = a?.def.delivery;
    if (!a || d?.type !== 'spin') return null;
    return {
      variant: a.variant,
      phase: a.phase,
      elapsedS: a.elapsedS,
      clapS: d.clap.dazeS,
      grabS: d.grabS,
      progress: a.phase === 'spin' ? Math.min(1, a.t / a.spinS) : 0,
      turns: a.turns,
    };
  }

  /**
   * The fighter being swung by someone's Spin Cycle (held by the leg), for its own drawing: who holds it, how far into the grab it is (0..1, 1 once
   * spinning) and the direction from the swinger out to it. Null when nobody is swinging it.
   */
  spunBy(targetId: string, host: AbilityHost): { casterId: string; hold: number; outX: number; outY: number } | null {
    const a = this.actions.find(
      (x) => x.kind === 'spin' && x.variant === 'opponent' && x.targetId === targetId && x.phase !== 'clap',
    ) as SpinAction | undefined;
    const d = a?.def.delivery;
    if (!a || d?.type !== 'spin') return null;
    const caster = host.fighters().find((f) => f.id === a.casterId);
    const target = host.fighters().find((f) => f.id === targetId);
    if (!caster || !target) return null;
    const dx = target.x - caster.x;
    const dy = target.y - caster.y;
    const len = Math.hypot(dx, dy) || 1;
    return {
      casterId: a.casterId,
      hold: a.phase === 'grab' ? Math.min(1, a.t / d.grabS) : 1,
      outX: dx / len,
      outY: dy / len,
    };
  }

  /** A swung body's height this step (render lift) while Spin Cycle flings it, or 0. */
  private flingHeightM(d: SpinDelivery, travelledM: number): number {
    return Math.max(0, d.liftM * 0.6 * (1 - travelledM / d.launch.maxDistM));
  }

  /** Spin Cycle: clap the head, take a leg, swing round, let go (or, holding an object, swing it and hurl it level). */
  private stepSpin(a: SpinAction, dtS: number, host: AbilityHost): boolean {
    const d = a.def.delivery;
    if (d.type !== 'spin') return true;
    const caster = host.fighters().find((f) => f.id === a.casterId);
    if (!caster?.hittable) {
      if (a.targetId) this.letGo(a.targetId, host); // the swinger fell: the swung one drops
      return true;
    }
    a.t += dtS;
    a.elapsedS += dtS;
    const me = { x: caster.x, y: caster.y };
    const around = (angle: number, r: number): Vec2 => ({
      x: me.x + Math.cos(angle) * r,
      y: me.y + Math.sin(angle) * r,
    });
    const swingAngle = (): number => {
      const u = Math.min(1, a.t / a.spinS);
      return a.angle0 + Math.PI * 2 * a.turns * u ** SPIN_EASE;
    };
    if (a.variant === 'object') {
      const ang = swingAngle();
      const spot = around(ang, d.orbitM * 0.85);
      host.swingHeld?.(a.casterId, spot, d.object.heightM);
      host.face?.(a.casterId, { x: Math.cos(ang), y: Math.sin(ang) });
      // The swinging object catches anyone it passes (once each).
      for (const f of host.fighters()) {
        if (this.friendly(f, a.casterId, host) || !f.hittable || a.struck.has(f.id)) continue;
        if (Math.hypot(f.x - spot.x, f.y - spot.y) > 0.75 + f.radiusM) continue;
        a.struck.add(f.id);
        const away = norm({ x: f.x - me.x, y: f.y - me.y });
        if (this.hit(host, a.casterId, f.id, a.def.payload, away, a.def.look?.hitFlash))
          host.emit({
            kind: 'impact',
            ability: a.def.id,
            look: a.def.look,
            vfx: a.def.vfx,
            sfx: a.def.sfx.impact,
            x: f.x,
            y: f.y,
            radiusM: 1,
          });
      }
      if (a.t < a.spinS) return false;
      host.face?.(a.casterId, a.dir);
      host.throwHeldFlat?.(a.casterId, a.dir, {
        speedMps: d.object.speedMps,
        powerFactor: d.object.powerFactor,
        heightM: d.object.heightM,
      });
      host.emit({
        kind: 'release',
        ability: a.def.id,
        look: a.def.look,
        vfx: a.def.vfx,
        sfx: a.def.sfx.release,
        x: me.x,
        y: me.y,
      });
      return true;
    }
    const target = host.fighters().find((f) => f.id === a.targetId);
    if (!target?.hittable || !a.targetId) {
      if (a.targetId) this.letGo(a.targetId, host); // gone: nothing left to swing
      return true;
    }
    // The swing holds together or lets go: if the swung body is not where it was put (blocked by a wall or something solid) or the swinger himself has been
    // carried off, nothing keeps driving them round the map.
    if (a.lastSpot) {
      const off = Math.hypot(target.x - a.lastSpot.x, target.y - a.lastSpot.y);
      a.offS = off > SPIN_BREAK_OFF_M ? a.offS + dtS : 0;
    }
    if (a.offS > SPIN_BREAK_OFF_S || Math.hypot(caster.x - a.startX, caster.y - a.startY) > SPIN_BREAK_SWINGER_M) {
      this.letGo(a.targetId, host);
      return true;
    }
    const front = caster.radiusM + target.radiusM + GRAB_HOLD_GAP_M;
    // Move the swung body to a spot this step (a position, not a push, so it keeps pace however fast the swing).
    const placeAt = (spot: Vec2, liftM: number): void => {
      a.lastSpot = spot;
      const v = { x: (spot.x - target.x) / Math.max(dtS, 1e-3), y: (spot.y - target.y) / Math.max(dtS, 1e-3) };
      const sp = Math.hypot(v.x, v.y);
      const k = sp > SPIN_MAX_DRIVE_MPS ? SPIN_MAX_DRIVE_MPS / sp : 1;
      host.drive(a.targetId!, { x: v.x * k, y: v.y * k }, liftM);
    };
    if (a.phase === 'clap') {
      // Held at the front, their head caught between the upper hands.
      placeAt(around(a.angle0, front), 0.15);
      if (!a.clapped && a.t >= d.clap.dazeS * 0.5) {
        a.clapped = true;
        const flash = a.def.look?.hitFlash;
        if (
          this.hit(
            host,
            a.casterId,
            a.targetId,
            { ...a.def.payload, damage: d.clap.damage, heavy: false, knockbackMps: 0, stunS: d.clap.dazeS },
            a.dir,
            flash,
          )
        )
          host.emit({
            kind: 'impact',
            ability: a.def.id,
            look: a.def.look,
            vfx: a.def.vfx,
            sfx: a.def.sfx.impact,
            x: target.x,
            y: target.y,
            radiusM: 0.9,
          });
      }
      if (a.t >= d.clap.dazeS) {
        a.phase = 'grab';
        a.t = 0;
      }
      return false;
    }
    if (a.phase === 'grab') {
      // The lower hands take a leg: the body is drawn out to arm's length and lifted off the floor.
      const k = Math.min(1, a.t / d.grabS);
      placeAt(around(a.angle0, front + (d.orbitM - front) * k), 0.15 + (d.liftM * 0.5 - 0.15) * k);
      if (a.t >= d.grabS) {
        a.phase = 'spin';
        a.t = 0;
      }
      return false;
    }
    const ang = swingAngle();
    const u = Math.min(1, a.t / a.spinS);
    placeAt(around(ang, d.orbitM), d.liftM * (0.5 + 0.5 * Math.min(1, u * 3)));
    host.face?.(a.casterId, { x: Math.cos(ang), y: Math.sin(ang) });
    if (u < 1) return false;
    // Let go: the body flies off along the aim.
    host.face?.(a.casterId, a.dir);
    host.hold?.(a.targetId, d.launch.maxDistM / d.launch.speedMps + 0.5);
    host.emit({
      kind: 'release',
      ability: a.def.id,
      look: a.def.look,
      vfx: a.def.vfx,
      sfx: a.def.sfx.release,
      x: target.x,
      y: target.y,
    });
    this.actions.push({
      kind: 'fling',
      casterId: a.casterId,
      targetId: a.targetId,
      def: a.def,
      dir: a.dir,
      ageS: 0,
      travelledM: 0,
      lastX: target.x,
      lastY: target.y,
      blocked: false,
    });
    return true;
  }

  /** Where (and how healthy) each seized fighter was when it was taken hold of: what a Rewind out of the grab goes back to. */
  private readonly seizedAt = new Map<string, { x: number; y: number; hp: number }>();

  private markSeized(victim: AbilityTarget): void {
    this.seizedAt.set(victim.id, { x: victim.x, y: victim.y, hp: victim.hp ?? 0 });
  }

  /** Stop forcing a held fighter's movement and give them their control back. */
  private letGo(targetId: string, host: AbilityHost): void {
    host.drive(targetId, null, 0);
    host.unhold?.(targetId);
  }

  /** Is this fighter in someone's grip right now (seized or being swung; a body already thrown is not)? */
  seizedBy(targetId: string): string | null {
    const a = this.actions.find(
      (x) => (x.kind === 'grab' || (x.kind === 'spin' && x.variant === 'opponent')) && x.targetId === targetId,
    );
    return a?.casterId ?? null;
  }

  /** Break the grip on this fighter: the grabber's sequence ends where it is and both move freely again. */
  private breakGrab(targetId: string, host: AbilityHost): void {
    for (let i = this.actions.length - 1; i >= 0; i--) {
      const a = this.actions[i]!;
      if (!((a.kind === 'grab' || a.kind === 'spin') && a.targetId === targetId)) continue;
      this.actions.splice(i, 1);
      this.grabOutcomes.delete(a.casterId);
      host.abortCast?.(a.casterId);
      host.drive(a.casterId, null, 0);
      this.letGo(targetId, host);
    }
  }

  /**
   * Rewind Time used while grabbed (Chronos, the only way out of a grip): the grab breaks and time runs back to the moment he was taken hold of,
   * restoring the usual share of what the grip cost him.
   */
  rewindOutOfGrab(casterId: string, def: AbilityDef, host: AbilityHost): boolean {
    const d = def.delivery;
    const from = this.seizedAt.get(casterId);
    if (d.type !== 'rewindTime' || !from || !this.seizedBy(casterId)) return false;
    this.breakGrab(casterId, host);
    const here = host.position(casterId);
    const hp = host.fighters().find((f) => f.id === casterId)?.hp ?? from.hp;
    host.heal?.(casterId, Math.round(Math.max(0, from.hp - hp) * d.healFactor));
    host.teleport?.(casterId, from);
    host.emit({
      kind: 'impact',
      ability: def.id,
      look: def.look,
      vfx: 'rewind-from',
      sfx: def.sfx.impact,
      x: here.x,
      y: here.y,
      radiusM: 1,
    });
    host.emit({
      kind: 'impact',
      ability: def.id,
      look: def.look,
      vfx: 'rewind-to',
      sfx: null,
      x: from.x,
      y: from.y,
      radiusM: 1,
    });
    this.rewinds.splice(0, this.rewinds.length, ...this.rewinds.filter((r) => r.casterId !== casterId));
    this.rewinds.push({
      casterId,
      def,
      origin: { x: from.x, y: from.y },
      ageS: d.durationS,
      received: 0,
      path: [{ x: from.x, y: from.y }, here],
      sinceSampleS: 0,
      replayLeftS: 0.7,
      replayTotalS: 0.7,
    });
    return true;
  }

  /** Is this fighter already in someone's hands, in a lift or in a throw (so no second grab may take it: two holds on one body drive it two ways at once)? */
  private isHeld(id: string): boolean {
    return this.actions.some(
      (x) =>
        (x.kind === 'spin' && x.variant === 'opponent' && x.targetId === id) ||
        (x.kind === 'fling' && x.targetId === id) ||
        (x.kind === 'grab' && x.targetId === id) ||
        (x.kind === 'lift' && x.targetId === id),
    );
  }

  /** The flung body: it flies its distance (or until it hits something), then lands hard for more damage the further it flew. */
  private stepFling(a: FlingAction, dtS: number, host: AbilityHost): boolean {
    const d = a.def.delivery;
    if (d.type !== 'spin') return true;
    const target = host.fighters().find((f) => f.id === a.targetId);
    if (!target?.hittable) return true;
    a.ageS += dtS;
    const moved = Math.hypot(target.x - a.lastX, target.y - a.lastY);
    a.lastX = target.x;
    a.lastY = target.y;
    a.travelledM += moved;
    // It meets a wall or something heavy when it covers well under what it should this step.
    if (a.ageS > 0.1 && moved < d.launch.speedMps * dtS * 0.3) a.blocked = true;
    // Furniture in its way is shoved and broken as it ploughs through.
    host.hitEnvironment(a.casterId, { x: target.x, y: target.y }, 0.8, { ...a.def.payload, heavy: true }, a.dir, true);
    if (!a.blocked && a.travelledM < d.launch.maxDistM && a.ageS < 3) {
      host.drive(
        a.targetId,
        { x: a.dir.x * d.launch.speedMps, y: a.dir.y * d.launch.speedMps },
        this.flingHeightM(d, a.travelledM),
      );
      return false;
    }
    host.drive(a.targetId, null, 0);
    const damage =
      d.launch.baseDamage + d.launch.damagePerM * a.travelledM + (a.blocked ? d.launch.collisionDamage : 0);
    this.hit(
      host,
      a.casterId,
      a.targetId,
      { ...a.def.payload, damage, heavy: true, knockbackMps: a.blocked ? 1 : 2.5 },
      a.dir,
      a.def.look?.hitFlash,
    );
    if (a.blocked)
      host.hitEnvironment(
        a.casterId,
        { x: target.x, y: target.y },
        1.3,
        { ...a.def.payload, damage: d.launch.collisionDamage },
        { x: 0, y: 0 },
        false,
      );
    host.emit({
      kind: 'impact',
      ability: a.def.id,
      look: a.def.look,
      vfx: a.def.vfx,
      sfx: a.def.sfx.impact,
      x: target.x,
      y: target.y,
      radiusM: a.blocked ? 2 : 1.4,
    });
    return true;
  }

  private bowSide(casterId: string, dir: Vec2, host: AbilityHost): 1 | -1 {
    const steer = host.moveInput?.(casterId);
    const across = steer ? dir.x * steer.y - dir.y * steer.x : 0;
    if (Math.abs(across) > 0.3) return across > 0 ? 1 : -1;
    return this.rng() < 0.5 ? 1 : -1;
  }

  private stepDash(a: DashAction, dtS: number, host: AbilityHost): boolean {
    const d = a.def.delivery;
    if (d.type !== 'dash') return true;
    const at = host.position(a.casterId);
    const movedM = Math.hypot(at.x - a.lastX, at.y - a.lastY);
    a.ageS += dtS;
    // Fire trail behind, laid by distance actually travelled (a wall stops the dash; the trail stops too).
    a.sinceTrailM += movedM;
    a.lastX = at.x;
    a.lastY = at.y;
    if (d.trail && a.sinceTrailM >= TRAIL_SPACING_M) {
      a.sinceTrailM = 0;
      this.zones.push({
        casterId: a.casterId,
        x: at.x,
        y: at.y,
        radiusM: d.trail.radiusM,
        lifeS: d.trail.lifeS,
        ageS: 0,
        burn: d.trail.burn,
      });
    }
    if (d.slide && a.sinceTrailM >= TRAIL_SPACING_M * 0.5) {
      a.sinceTrailM = 0;
      this.slideTrail.push({ casterId: a.casterId, x: at.x, y: at.y, ageS: 0, lifeS: d.slide.trailLifeS });
    }
    if (d.afterimages) {
      // Afterimages left exactly along the path he really travels, one every spacingM metres.
      a.sinceImageM += movedM;
      if (a.sinceImageM >= d.afterimages.spacingM) {
        a.sinceImageM = 0;
        this.decoys.push({
          casterId: a.casterId,
          def: a.def,
          x: at.x,
          y: at.y,
          dir: a.dir,
          ageS: 0,
          lifeS: d.afterimages.lifeS,
        });
      }
    }
    // A dash with no hit radius (Vapour Step) is a reposition: it hits nobody and nothing on the way.
    if (d.hitRadiusM <= 0) {
      a.remainingS -= dtS;
      const cut = d.finishSlash;
      // An arcing dash heads off to one side and bends back by as much, ending on its line.
      let heading = a.dir;
      if (a.bend) {
        const total = d.distanceM / d.speedMps;
        const turn = a.bend * (2 * Math.min(1, Math.max(0, a.remainingS / total)) - 1);
        heading = {
          x: a.dir.x * Math.cos(turn) - a.dir.y * Math.sin(turn),
          y: a.dir.x * Math.sin(turn) + a.dir.y * Math.cos(turn),
        };
      }
      // One Cut: it stops short of the first enemy in its line, never passing through, and cuts once. Coming in on a curve, anyone near enough counts.
      let met: AbilityTarget | undefined;
      if (cut)
        met = host.fighters().find((f) => {
          if (this.friendly(f, a.casterId, host) || !f.hittable) return false;
          if (a.bend) return Math.hypot(f.x - at.x, f.y - at.y) <= cut.reachM * 0.75 + f.radiusM;
          const ahead = (f.x - at.x) * a.dir.x + (f.y - at.y) * a.dir.y;
          const aside = Math.abs((f.x - at.x) * a.dir.y - (f.y - at.y) * a.dir.x);
          return ahead >= 0 && ahead <= cut.reachM * 0.6 && aside <= cut.radiusM + f.radiusM;
        });
      if (met || a.remainingS <= 0) {
        if (cut) {
          const toward = met && a.bend ? norm({ x: met.x - at.x, y: met.y - at.y }) : heading;
          host.face?.(a.casterId, toward);
          const landed = this.strikeBlow(a.casterId, a.def, { type: 'strike', ...cut }, toward, host, 0);
          if (!landed && d.whiffS) host.whiffed?.(a.casterId, d.whiffS);
        }
        return true;
      }
      host.drive(a.casterId, { x: heading.x * d.speedMps, y: heading.y * d.speedMps }, 0);
      return false;
    }
    for (const f of host.fighters()) {
      if (this.friendly(f, a.casterId, host) || !f.hittable || a.hit.has(f.id)) continue;
      if (Math.hypot(f.x - at.x, f.y - at.y) > d.hitRadiusM + f.radiusM) continue;
      a.hit.add(f.id);
      if (this.hit(host, a.casterId, f.id, a.def.payload, a.dir, a.def.look?.hitFlash)) {
        host.emit({
          kind: 'impact',
          ability: a.def.id,
          look: a.def.look,
          vfx: a.def.vfx,
          sfx: a.def.sfx.impact,
          x: f.x,
          y: f.y,
          radiusM: d.collision?.radiusM ?? 0.7,
        });
        if (d.collision) return true; // a body charge stops dead in the target
      }
    }
    // Held up (barely moved last step although driven at full speed): smash what is in front. A
    // charge that runs until blocked keeps going if it gives (furniture, a breakable section); it
    // stops once something has held it for a moment (a solid wall).
    const held = d.collision && a.ageS > 0.1 && movedM < d.speedMps * dtS * 0.3;
    a.stuckS = held ? a.stuckS + dtS : 0;
    if (held && d.untilBlocked && a.stuckS < CHARGE_STUCK_S) {
      const front = { x: at.x + a.dir.x * 0.6, y: at.y + a.dir.y * 0.6 };
      host.hitEnvironment(a.casterId, front, d.hitRadiusM, a.def.payload, a.dir, false);
      host.drive(a.casterId, { x: a.dir.x * d.speedMps, y: a.dir.y * d.speedMps }, 0);
      return false;
    }
    if (held && d.collision) {
      const front = { x: at.x + a.dir.x * 0.6, y: at.y + a.dir.y * 0.6 };
      if (!d.untilBlocked) host.hitEnvironment(a.casterId, front, d.hitRadiusM, a.def.payload, a.dir, false);
      host.emit({
        kind: 'impact',
        ability: a.def.id,
        look: a.def.look,
        vfx: a.def.vfx,
        sfx: a.def.sfx.impact,
        x: front.x,
        y: front.y,
        radiusM: d.collision.radiusM,
      });
      return true;
    }
    host.hitEnvironment(
      a.casterId,
      { x: at.x + a.dir.x * 0.4, y: at.y + a.dir.y * 0.4 },
      d.hitRadiusM,
      a.def.payload,
      a.dir,
      true,
    );
    a.remainingS -= dtS;
    if (a.remainingS <= 0) return true;
    host.drive(a.casterId, { x: a.dir.x * d.speedMps, y: a.dir.y * d.speedMps }, 0);
    return false;
  }

  /**
   * Final Judgement: rush in, cut `strikes` times with nothing landing, return to the start, then after a beat every cut
   * lands at once as one blow with a finishing flash.
   */
  private stepJudgement(a: JudgementAction, dtS: number, host: AbilityHost): boolean {
    const d = a.def.delivery;
    if (d.type !== 'judgement') return true;
    a.t += dtS;
    const me = host.position(a.casterId);
    const find = (id: string | null) => (id ? host.fighters().find((f) => f.id === id) : undefined);
    const foe = find(a.targetId);
    if (a.phase === 'rush') {
      if (!foe?.hittable) {
        // This one fell meanwhile: on to the next in line, or to the cuts when none is left.
        if (!this.nextJudgementLeg(a, host)) a.phase = 'cut';
        a.t = 0;
        return false;
      }
      const gap = Math.hypot(foe.x - me.x, foe.y - me.y) - foe.radiusM;
      if (gap <= 1.0 || a.t > 0.45) {
        a.t = 0;
        if (!this.nextJudgementLeg(a, host)) {
          host.drive(a.casterId, null, 0);
          a.phase = 'cut';
        }
        return false;
      }
      const dir = norm({ x: foe.x - me.x, y: foe.y - me.y });
      host.drive(a.casterId, { x: dir.x * 28, y: dir.y * 28 }, 0);
      return false;
    }
    if (a.phase === 'cut') {
      while (a.cuts < d.strikes && a.t >= a.cuts * d.strikeIntervalS) {
        // Each cut falls on the next enemy in turn (all of them, one after another, when he is cutting through several).
        const victim = find(a.targetIds.length > 0 ? a.targetIds[a.cuts % a.targetIds.length]! : null);
        const aimed = victim ?? foe;
        host.face?.(a.casterId, aimed ? norm({ x: aimed.x - me.x, y: aimed.y - me.y }) : { x: 1, y: 0 });
        a.cuts++;
        const at = aimed ?? me;
        host.emit({
          kind: 'release',
          ability: a.def.id,
          look: a.def.look,
          vfx: 'judgement-cut',
          sfx: a.def.sfx.release,
          x: at.x,
          y: at.y,
        });
      }
      if (a.cuts < d.strikes || a.t < d.strikes * d.strikeIntervalS) return false;
      // Back to where he began, unseen: the cuts are done and nothing has landed yet (Lightning Execution: he strikes from above next).
      host.teleport?.(a.casterId, a.origin);
      host.drive(a.casterId, null, 0);
      a.phase = 'wait';
      a.t = 0;
      return false;
    }
    if (a.t < d.resolveDelayS) return false;
    if (d.dive && foe?.hittable) {
      // Lightning Execution: he reappears above the target, dives, and the floor blast throws everyone near it away.
      const spot = host.teleport?.(a.casterId, { x: foe.x - 0.9, y: foe.y }) ?? { x: foe.x, y: foe.y };
      host.face?.(a.casterId, norm({ x: foe.x - spot.x, y: foe.y - spot.y }));
      const def = {
        ...a.def,
        payload: {
          ...a.def.payload,
          damage: a.def.payload.damage * d.strikes,
          knockbackMps: d.dive.knockbackMps,
          heavy: true,
        },
      };
      this.blast(a.casterId, def, { x: foe.x, y: foe.y }, d.dive.radiusM, host);
      return true;
    }
    // All the cuts land together, on everyone who was cut (the finishing slash: massive damage and a knockdown).
    const payload = { ...a.def.payload, damage: a.def.payload.damage * d.strikes };
    for (const id of a.targetIds) {
      const victim = find(id);
      if (!victim?.hittable) continue;
      this.hit(
        host,
        a.casterId,
        victim.id,
        payload,
        norm({ x: victim.x - a.origin.x, y: victim.y - a.origin.y }),
        a.def.look?.hitFlash,
      );
      host.emit({
        kind: 'impact',
        ability: a.def.id,
        look: a.def.look,
        vfx: a.def.vfx,
        sfx: a.def.sfx.impact,
        x: victim.x,
        y: victim.y,
        radiusM: 2.2,
      });
    }
    return true;
  }

  /** The rush moves on to the next enemy in line (Final Judgement); false when it was the last. */
  private nextJudgementLeg(a: JudgementAction, host: AbilityHost): boolean {
    for (let i = a.leg + 1; i < a.targetIds.length; i++) {
      const next = host.fighters().find((f) => f.id === a.targetIds[i]);
      if (!next?.hittable) continue;
      a.leg = i;
      a.targetId = next.id;
      return true;
    }
    return false;
  }

  /**
   * Shadow Step: a fast dash at the enemy, then out the far side of them in one step and the cut across their back, facing them again. The enemy is
   * followed as it moves, so the cut cannot miss for want of a position or a facing. Below `executeBelowHp` of their health it kills outright.
   */
  private stepShadowStep(a: ShadowStepAction, dtS: number, host: AbilityHost): boolean {
    const d = a.def.delivery;
    if (d.type !== 'shadowStep') return true;
    a.t += dtS;
    const me = host.position(a.casterId);
    const foe = a.targetId ? host.fighters().find((f) => f.id === a.targetId) : undefined;
    if (!foe?.hittable) {
      // Nobody to pass: a plain dash along where he was aiming, then done.
      if (a.t >= d.dashS) {
        host.drive(a.casterId, null, 0);
        return true;
      }
      host.drive(a.casterId, { x: a.dir.x * d.speedMps, y: a.dir.y * d.speedMps }, 0);
      return false;
    }
    const gap = Math.hypot(foe.x - me.x, foe.y - me.y) - foe.radiusM;
    if (gap > 0.7 && a.t < d.dashS) {
      const dir = norm({ x: foe.x - me.x, y: foe.y - me.y });
      host.drive(a.casterId, { x: dir.x * d.speedMps, y: dir.y * d.speedMps }, 0);
      host.emit({ kind: 'release', ability: a.def.id, look: a.def.look, vfx: a.def.vfx, sfx: null, x: me.x, y: me.y });
      return false;
    }
    // Through to the far side: straight on along the way he was running, as far behind as the enemy's body and `behindM`.
    const through = norm({ x: foe.x - me.x, y: foe.y - me.y });
    const want = { x: foe.x + through.x * (foe.radiusM + d.behindM), y: foe.y + through.y * (foe.radiusM + d.behindM) };
    const wall = host.blocked({ x: foe.x, y: foe.y }, want);
    const spot =
      wall === null ? want : { x: foe.x + (want.x - foe.x) * wall * 0.8, y: foe.y + (want.y - foe.y) * wall * 0.8 };
    host.drive(a.casterId, null, 0);
    const landed = host.teleport?.(a.casterId, spot) ?? spot;
    const back = norm({ x: foe.x - landed.x, y: foe.y - landed.y });
    host.face?.(a.casterId, back);
    const kill = foe.hp !== undefined && foe.maxHp !== undefined && foe.hp / Math.max(1, foe.maxHp) < d.executeBelowHp;
    // An execution cannot be dodged away and cannot fall short: it removes all the health the target has left.
    const payload = kill
      ? { ...a.def.payload, damage: Math.max(1, foe.hp!) * 10, heavy: true, sure: true, knockbackMps: 0 }
      : a.def.payload;
    this.hit(host, a.casterId, foe.id, payload, { x: -back.x, y: -back.y }, a.def.look?.hitFlash);
    host.emit({
      kind: 'impact',
      ability: a.def.id,
      look: a.def.look,
      vfx: kill ? 'shadow-step-execute' : a.def.vfx,
      sfx: kill ? 'judgement-land' : a.def.sfx.impact,
      x: foe.x,
      y: foe.y,
      radiusM: kill ? 2 : 0.9,
    });
    return true;
  }

  private stepAssault(a: AssaultAction, dtS: number, host: AbilityHost): boolean {
    const d = a.def.delivery;
    if (d.type !== 'assault') return true;
    a.t += dtS;
    const at = host.position(a.casterId);
    let foe = a.targetId ? host.fighters().find((f) => f.id === a.targetId) : undefined;
    if (foe && a.phase !== 'retreat') a.dir = norm({ x: foe.x - at.x, y: foe.y - at.y });
    if (a.phase === 'approach') {
      const gap = foe ? Math.hypot(foe.x - at.x, foe.y - at.y) - foe.radiusM : 0;
      if ((foe && gap <= d.reachM * 0.8) || a.t >= d.maxApproachS || !foe?.hittable) {
        a.phase = 'stab';
        a.t = d.stabIntervalS; // the first stab lands at once
      } else {
        host.drive(a.casterId, { x: a.dir.x * d.approachSpeedMps, y: a.dir.y * d.approachSpeedMps }, 0);
        return false;
      }
    }
    if (a.phase === 'stab') {
      host.drive(a.casterId, { x: 0, y: 0 }, 0); // planted while he stabs
      if (a.t >= d.stabIntervalS && a.stabs < d.stabs) {
        a.t = 0;
        a.stabs++;
        let from = at;
        if (d.zigzag?.chainRadiusM !== undefined && a.stabs > 1 && foe) {
          // Voltage Rush chain: after a blow he streaks on to another enemy close to the one he just struck, if there is one.
          const next = this.chainTarget(a, foe, d.zigzag.chainRadiusM, host);
          if (next) {
            a.targetId = next.id;
            foe = next;
          }
        }
        if (d.zigzag && foe?.hittable) {
          // Voltage Rush: a different side of the target for every blow, an afterimage where he was.
          const ang = a.stabs * 2.4 + 0.6;
          const r = d.zigzag.radiusM + foe.radiusM;
          let spot = { x: foe.x + Math.cos(ang) * r, y: foe.y + Math.sin(ang) * r };
          const wall = host.blocked({ x: foe.x, y: foe.y }, spot);
          if (wall !== null)
            spot = { x: foe.x + (spot.x - foe.x) * wall * 0.8, y: foe.y + (spot.y - foe.y) * wall * 0.8 };
          this.decoys.push({
            casterId: a.casterId,
            def: a.def,
            x: at.x,
            y: at.y,
            dir: a.dir,
            ageS: 0,
            lifeS: d.zigzag.lifeS,
          });
          const landed = host.teleport?.(a.casterId, spot) ?? null;
          if (landed) {
            from = landed;
            a.dir = norm({ x: foe.x - landed.x, y: foe.y - landed.y });
            host.face?.(a.casterId, a.dir);
          }
        }
        this.stab(a, from, host);
      } else if (a.stabs >= d.stabs && a.t >= d.stabIntervalS * 0.6) {
        if (!d.retreat) return true;
        a.phase = 'retreat';
        a.t = 0;
        a.dir = { x: -a.dir.x, y: -a.dir.y };
      }
      return false;
    }
    // Retreat: straight back, away from the enemy.
    const r = d.retreat!;
    if (a.t >= r.distanceM / r.speedMps) return true;
    host.drive(a.casterId, { x: a.dir.x * r.speedMps, y: a.dir.y * r.speedMps }, 0);
    return false;
  }

  /** The enemy a Voltage Rush chains to from `from`: within `radiusM` of it, struck fewest times so far, then the nearest; null if there is none. */
  private chainTarget(
    a: AssaultAction,
    from: { id: string; x: number; y: number },
    radiusM: number,
    host: AbilityHost,
  ): { id: string; x: number; y: number; radiusM: number; hittable: boolean } | null {
    let best: { id: string; x: number; y: number; radiusM: number; hittable: boolean } | null = null;
    let bestN = Number.POSITIVE_INFINITY;
    let bestD = Number.POSITIVE_INFINITY;
    for (const f of host.fighters()) {
      if (f.id === from.id || this.friendly(f, a.casterId, host) || !f.hittable) continue;
      const dist = Math.hypot(f.x - from.x, f.y - from.y);
      if (dist > radiusM) continue;
      const n = a.struck.get(f.id) ?? 0;
      if (n < bestN || (n === bestN && dist < bestD)) {
        best = f;
        bestN = n;
        bestD = dist;
      }
    }
    return best;
  }

  /** One stab of a knife assault: everyone in reach straight ahead is hit (once per stab). */
  private stab(a: AssaultAction, at: Vec2, host: AbilityHost): void {
    const d = a.def.delivery;
    if (d.type !== 'assault') return;
    const reach = { x: at.x + a.dir.x * d.reachM, y: at.y + a.dir.y * d.reachM };
    let landed = false;
    for (const f of host.fighters()) {
      if (this.friendly(f, a.casterId, host) || !f.hittable) continue;
      if (segmentDistance(at, reach, f) > d.radiusM + f.radiusM) continue;
      const last = a.stabs >= d.stabs && d.finalFactor !== undefined;
      const payload = last
        ? {
            ...a.def.payload,
            ...(d.finalStunS ? { paralyseS: d.finalStunS } : {}),
            damage: Math.round(a.def.payload.damage * d.finalFactor!),
            knockbackMps: a.def.payload.knockbackMps * d.finalFactor!,
          }
        : a.def.payload;
      if (this.hit(host, a.casterId, f.id, payload, a.dir, a.def.look?.hitFlash)) {
        landed = true;
        a.struck.set(f.id, (a.struck.get(f.id) ?? 0) + 1);
        host.emit({
          kind: 'impact',
          ability: a.def.id,
          look: last && d.finalLook ? d.finalLook : a.def.look,
          vfx: a.def.vfx,
          sfx: d.stabSfx?.[(a.stabs - 1) % d.stabSfx.length] ?? a.def.sfx.impact,
          x: f.x,
          y: f.y,
          radiusM: 0.6,
          stab: a.stabs,
          dirX: a.dir.x,
          dirY: a.dir.y,
        });
      }
    }
    if (!landed)
      host.emit({
        kind: 'release',
        ability: a.def.id,
        look: a.def.look,
        vfx: `${a.def.vfx}-whiff`,
        sfx: d.stabSfx?.[(a.stabs - 1) % d.stabSfx.length] ?? a.def.sfx.release,
        x: reach.x,
        y: reach.y,
      });
  }

  private stepLeap(a: LeapAction, dtS: number, host: AbilityHost): boolean {
    const d = a.def.delivery;
    if (d.type !== 'leap') return true;
    if (a.delayS > 0) {
      a.delayS -= dtS; // the sickle is biting into the ground: nothing moves yet
      return false;
    }
    a.t += dtS;
    if (d.hail) {
      const hail = d.hail;
      const due = (i: number) => hail.fromS + ((hail.untilS - hail.fromS) * i) / Math.max(1, hail.count - 1);
      while (a.volleysFired < hail.count && a.t >= due(a.volleysFired)) {
        // A random spot inside the big circle (uniform over its area), shown on the floor from the moment the bolt appears.
        const ang = this.rng() * Math.PI * 2;
        const r = d.radiusM * Math.sqrt(this.rng());
        let bx = a.to.x + Math.cos(ang) * r;
        let by = a.to.y + Math.sin(ang) * r;
        // Some bolts are called down on an enemy inside the circle (each in turn), a little off-centre so a bolt still has to be dodged, not just stood in.
        const share = hail.seekShare ?? 0;
        const i = a.volleysFired;
        if (Math.floor((i + 1) * share) > Math.floor(i * share)) {
          const foes = host
            .fighters()
            .filter(
              (f) =>
                !this.friendly(f, a.casterId, host) &&
                f.hittable &&
                Math.hypot(f.x - a.to.x, f.y - a.to.y) <= d.radiusM,
            );
          const foe = foes.length > 0 ? foes[Math.floor(i * share) % foes.length]! : undefined;
          if (foe) {
            const off = this.rng() * Math.PI * 2;
            const jitter = hail.impactRadiusM * 0.3 * this.rng();
            bx = foe.x + Math.cos(off) * jitter;
            by = foe.y + Math.sin(off) * jitter;
          }
        }
        this.hails.push({
          casterId: a.casterId,
          def: { ...a.def, payload: hail.payload },
          x: bx,
          y: by,
          ageS: 0,
          fallS: hail.fallS,
          impactRadiusM: hail.impactRadiusM,
          centre: a.to,
          areaRadiusM: d.radiusM,
        });
        a.volleysFired++;
      }
      if (a.t >= a.form.airS) {
        const ti = this.telegraphs.indexOf(a.telegraph);
        if (ti >= 0) this.telegraphs.splice(ti, 1);
        return true; // no landing blast: he comes back down where he rose
      }
      host.drive(a.casterId, { x: 0, y: 0 }, this.liftOf(a.casterId)); // scripted rise in place: nothing steers him
      return false;
    }
    const vol = d.volley;
    if (vol && a.volleyDef) {
      // The storm: volleys at even times while he hangs in the air, each fan sweeping a little further round.
      const due = (i: number) => vol.fromS + ((vol.untilS - vol.fromS) * i) / Math.max(1, vol.count - 1);
      while (a.volleysFired < vol.count && a.t >= due(a.volleysFired)) {
        const at = host.position(a.casterId);
        const sweep = vol.count > 1 ? (a.volleysFired / (vol.count - 1)) * vol.sweepRad : 0;
        for (let b = 0; b < vol.blades; b++) {
          const dir = rotate(a.baseDir, sweep + (b / vol.blades) * Math.PI * 2);
          this.projectiles.push({
            casterId: a.casterId,
            def: a.volleyDef,
            x: at.x + dir.x * MUZZLE_M,
            y: at.y + dir.y * MUZZLE_M,
            dir,
            travelledM: 0,
            trail: [],
          });
        }
        host.emit({
          kind: 'release',
          ability: a.def.id,
          look: a.def.look,
          vfx: 'tempest-volley',
          sfx: a.def.sfx.release,
          x: at.x,
          y: at.y,
        });
        a.volleysFired++;
      }
    }
    if (a.t >= a.form.airS) {
      // Slam down where the caster actually is (the telegraph showed the planned spot).
      const at = host.position(a.casterId);
      const e = a.empowered ? d.empowered : undefined;
      // The empowered smash hits harder and lands with its own look, on the same small radius.
      const def = e
        ? {
            ...a.def,
            vfx: e.vfx,
            look: e.look,
            payload: { ...a.def.payload, damage: a.def.payload.damage * e.damageFactor },
          }
        : a.def;
      this.blast(a.casterId, def, at, d.radiusM, host);
      const ti = this.telegraphs.indexOf(a.telegraph);
      if (ti >= 0) this.telegraphs.splice(ti, 1);
      return true;
    }
    const k = d.swoop ? swoopSpeedFactor(Math.min(1, a.t / a.form.airS)) : 1;
    const v = { x: ((a.to.x - a.from.x) / a.form.airS) * k, y: ((a.to.y - a.from.y) / a.form.airS) * k };
    host.drive(a.casterId, v, this.liftOf(a.casterId));
    return false;
  }

  /**
   * Hailing Light: each bolt falls for its `fallS`, then strikes. Damage needs BOTH the small impact circle and the big circle, judged on where the fighter
   * is at that moment, so a moving fighter is hurt only if it really is inside the area when a bolt lands (Addendum 4.2.3, 4.3.3).
   */
  private updateHails(dtS: number, host: AbilityHost): void {
    for (let i = this.hails.length - 1; i >= 0; i--) {
      const b = this.hails[i]!;
      b.ageS += dtS;
      if (b.ageS < b.fallS) continue;
      this.hails.splice(i, 1);
      for (const f of host.fighters()) {
        if (this.friendly(f, b.casterId, host) || !f.hittable) continue;
        if (Math.hypot(f.x - b.x, f.y - b.y) > b.impactRadiusM + f.radiusM) continue;
        if (Math.hypot(f.x - b.centre.x, f.y - b.centre.y) > b.areaRadiusM) continue;
        this.hit(host, b.casterId, f.id, b.def.payload, norm({ x: f.x - b.x, y: f.y - b.y }), b.def.look?.hitFlash);
      }
      host.emit({
        kind: 'impact',
        ability: b.def.id,
        look: b.def.look,
        vfx: b.def.vfx,
        sfx: b.def.sfx.impact,
        x: b.x,
        y: b.y,
        radiusM: b.impactRadiusM,
      });
    }
  }

  /**
   * Mindstorm: while the ring builds, objects hurled from the field fly at enemies inside it, evenly from half a second in
   * to a fifth of a second before the end (each aimed at an enemy in the ring, round by round, or outward if there is none).
   */
  private stepVolley(t: Telegraph, host: AbilityHost): void {
    const d = t.def.delivery;
    if (d.type !== 'nova' || !d.volley) return;
    const v = d.volley;
    const from = 0.5;
    const until = Math.max(from, t.durationS - 0.2);
    while ((t.volleysFired ?? 0) < v.count) {
      const k = t.volleysFired ?? 0;
      if (t.ageS < from + ((until - from) * k) / Math.max(1, v.count - 1)) return;
      t.volleysFired = k + 1;
      const foes = host
        .fighters()
        .filter(
          (f) => !this.friendly(f, t.casterId, host) && f.hittable && Math.hypot(f.x - t.x, f.y - t.y) <= t.radiusM,
        );
      const ang = (k * 2.399) % (Math.PI * 2); // spread the launch points round the ring
      const origin = { x: t.x + Math.cos(ang) * t.radiusM * 0.6, y: t.y + Math.sin(ang) * t.radiusM * 0.6 };
      const target = foes.length > 0 ? foes[k % foes.length]! : undefined;
      const dir = target
        ? norm({ x: target.x - origin.x, y: target.y - origin.y })
        : { x: Math.cos(ang), y: Math.sin(ang) };
      this.projectiles.push({
        casterId: t.casterId,
        def: {
          ...t.def,
          payload: v.payload,
          delivery: { type: 'projectile', speedMps: v.speedMps, radiusM: v.radiusM, maxRangeM: v.maxRangeM },
        },
        x: origin.x,
        y: origin.y,
        dir,
        travelledM: 0,
        trail: [],
        clip: { x: t.x, y: t.y, radiusM: t.radiusM },
      });
      host.emit({
        kind: 'release',
        ability: t.def.id,
        look: t.def.look,
        vfx: 'mindstorm-launch',
        sfx: t.def.sfx.release,
        x: origin.x,
        y: origin.y,
      });
    }
  }

  private updateTelegraphs(dtS: number, host: AbilityHost): void {
    for (let i = this.telegraphs.length - 1; i >= 0; i--) {
      // A blast can cancel other casters' telegraphs, so the list may shrink by more than one entry.
      const t = this.telegraphs[i];
      if (!t) continue;
      t.ageS += dtS;
      if (t.onCaster) {
        const at = host.position(t.casterId);
        t.x = at.x;
        t.y = at.y;
      }
      this.stepVolley(t, host);
      const nd = t.def.delivery;
      if (nd.type === 'nova' && nd.roots) {
        // Raja Paya: the root front spreads from the centre as r(t) = R * age / warning. A fighter is gripped (and only then) when the front reaches
        // the spot he stands on, measured from the centre, so nobody outside R is ever held or hurt (Addendum 5).
        const front = rootFront(t);
        for (const f of host.fighters()) {
          if (this.friendly(f, t.casterId, host) || !f.hittable) continue;
          if (Math.hypot(f.x - t.x, f.y - t.y) > front) continue;
          t.gripped?.add(f.id);
          host.fogFighter?.(f.id, {
            sightM: 99,
            speedFactor: nd.roots.speedFactor,
            chipDps: nd.roots.chipDps,
            stack: false,
          });
        }
      }
      // Leap telegraphs are resolved by the leap itself; rings erupt when their warning ends.
      if ((!t.onCaster && !t.erupts) || t.ageS < t.durationS) continue;
      this.telegraphs.splice(i, 1);
      this.blast(t.casterId, t.def, t, t.radiusM, host, t.gripped);
    }
  }

  /** An area impact: every fighter inside (except the caster) and every prop and door touching it. */
  private blast(
    casterId: string,
    def: AbilityDef,
    at: Vec2,
    radiusM: number,
    host: AbilityHost,
    only?: ReadonlySet<string>,
    /** A fighter standing exactly at the centre is pushed this way (Sweet Kiss's clinging heart: away from whoever blew it). */
    centreDir?: Vec2,
  ): void {
    for (const f of host.fighters()) {
      if (this.friendly(f, casterId, host) || !f.hittable) continue;
      if (only && !only.has(f.id)) continue;
      const dist = Math.hypot(f.x - at.x, f.y - at.y);
      if (dist > radiusM + f.radiusM) continue;
      // Closer to the centre of the blast hits harder (distance falloff, owner 11/11/2026).
      const payload = payloadAt(def.payload, dist, radiusM + f.radiusM);
      const away = centreDir && dist < 0.05 ? centreDir : norm({ x: f.x - at.x, y: f.y - at.y });
      this.hit(host, casterId, f.id, payload, away, def.look?.hitFlash);
    }
    host.hitEnvironment(casterId, at, radiusM, def.payload, { x: 0, y: 0 }, false);
    host.emit({
      kind: 'impact',
      ability: def.id,
      look: def.look,
      vfx: def.vfx,
      sfx: def.sfx.impact,
      x: at.x,
      y: at.y,
      radiusM,
    });
  }

  /** Puts a cloud down. A fighter the shot already struck counts as hit by it (one application per target). */
  private spawnCloud(
    casterId: string,
    def: AbilityDef,
    at: Vec2,
    spec: CloudSpec,
    host: AbilityHost,
    alreadyHitId?: string,
  ): void {
    this.clouds.push({
      casterId,
      def,
      x: at.x,
      y: at.y,
      radiusM: spec.radiusM,
      lifeS: spec.lifeS,
      armS: spec.armS ?? 0,
      ageS: 0,
      hit: new Set(alreadyHitId ? [alreadyHitId] : []),
      dwellS: new Map(),
      outS: new Map(),
      ...(spec.fog ? { fog: spec.fog } : {}),
      ...(spec.mine ? { mine: { ...spec.mine, dormantS: 0 } } : {}),
    });
    if (spec.mine) {
      // A caster keeps only so many mines out: the oldest is taken up.
      const own = this.clouds.filter((c) => c.casterId === casterId && c.mine);
      for (const old of own.slice(0, Math.max(0, own.length - spec.mine.maxPerCaster)))
        this.clouds.splice(this.clouds.indexOf(old), 1);
      host.emit({
        kind: 'release',
        ability: def.id,
        look: def.look,
        vfx: 'mine-set',
        sfx: def.sfx.release,
        x: at.x,
        y: at.y,
      });
      return;
    }
    host.emit({
      kind: 'impact',
      ability: def.id,
      look: def.look,
      vfx: def.vfx,
      sfx: def.sfx.impact,
      x: at.x,
      y: at.y,
      radiusM: spec.radiusM * 0.5,
    });
  }

  private updateMarks(dtS: number, host: AbilityHost): void {
    for (let i = this.marks.length - 1; i >= 0; i--) {
      const m = this.marks[i]!;
      const foe = host.fighters().find((f) => f.id === m.targetId);
      const me = host.fighters().find((f) => f.id === m.casterId);
      // The mark ends with either fighter down or gone.
      if (!foe?.hittable || !me?.hittable) {
        this.marks.splice(i, 1);
        continue;
      }
      m.ageS += dtS;
      if (m.phase !== 'stalk') continue;
      m.leftS -= dtS;
      if (m.leftS <= 0) {
        m.phase = 'ready';
        host.emit({
          kind: 'impact',
          ability: m.def.id,
          look: m.def.look,
          vfx: 'death-mark-ready',
          sfx: 'mark-ready',
          x: me.x,
          y: me.y,
          radiusM: 1,
        });
      }
    }
  }

  /** Where a Crystal Slide stopped, crystal thorns warn and then erupt: a blast with their own payload. */
  private slideThorns(a: Extract<Action, { kind: 'dash' }>, host: AbilityHost): void {
    const d = a.def.delivery;
    if (d.type !== 'dash' || !d.slide) return;
    const at = host.position(a.casterId);
    const thorns = d.slide.thorns;
    const def: AbilityDef = {
      ...a.def,
      payload: thorns.payload,
      vfx: 'crystal-thorns',
      sfx: { ...a.def.sfx, impact: 'thorns-burst' },
    };
    this.telegraphs.push({
      casterId: a.casterId,
      def,
      x: at.x,
      y: at.y,
      radiusM: thorns.radiusM,
      durationS: thorns.warnS,
      ageS: 0,
      onCaster: false,
      erupts: true,
    });
    host.emit({
      kind: 'telegraph',
      ability: def.id,
      look: def.look,
      vfx: def.vfx,
      sfx: null,
      x: at.x,
      y: at.y,
      radiusM: thorns.radiusM,
    });
  }

  /**
   * Crystal Groundstrike: `count` separate zones, each at its own random spot round the nearest enemy (or the caster), inside the
   * arena and apart from each other, each its own telegraph that erupts as its own blast.
   */
  private spawnEruptions(
    casterId: string,
    def: AbilityDef,
    d: Extract<AbilityDef['delivery'], { type: 'eruptions' }>,
    host: AbilityHost,
  ): void {
    const at = host.position(casterId);
    const foe = this.nearestEnemy(casterId, at, Math.max(def.aimRangeM, d.spreadM), host);
    const centre = foe ? { x: foe.x, y: foe.y } : at;
    const spots: Vec2[] = [];
    const apart = d.radiusM * 1.6;
    for (let k = 0; k < d.count; k++) {
      let spot: Vec2 | null = null;
      for (let tries = 0; tries < 64 && !spot; tries++) {
        // The first tries stay near the enemy; later ones widen, so four zones always fit.
        const reach = d.spreadM * (0.35 + 0.65 * Math.min(1, tries / 24));
        const ang = this.rng() * Math.PI * 2;
        const r = reach * (0.3 + 0.7 * this.rng());
        const p = { x: centre.x + Math.cos(ang) * r, y: centre.y + Math.sin(ang) * r };
        const fromMe = Math.hypot(p.x - at.x, p.y - at.y);
        if (fromMe < 1.2 || (tries < 56 && fromMe > def.aimRangeM + 1.5)) continue; // within his attack range, never right on top of him
        if (host.standable && !host.standable(p)) continue;
        if (tries < 56 && spots.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < apart)) continue;
        spot = p;
      }
      spots.push(spot ?? { x: centre.x + (k % 2 === 0 ? 1 : -1) * apart, y: centre.y + (k < 2 ? 1 : -1) * apart });
    }
    spots.forEach((p, k) => {
      const delay = k * d.staggerS;
      this.telegraphs.push({
        casterId,
        def,
        x: p.x,
        y: p.y,
        radiusM: d.radiusM,
        durationS: d.warnS + delay,
        ageS: 0,
        onCaster: false,
        erupts: true,
      });
      host.emit({
        kind: 'telegraph',
        ability: def.id,
        look: def.look,
        vfx: def.vfx,
        sfx: null,
        x: p.x,
        y: p.y,
        radiusM: d.radiusM,
      });
    });
  }

  /** Crystal Prison: forming, then locked on (or escaped), then released when the host says the legs are free. */
  private updatePrisons(dtS: number, host: AbilityHost): void {
    for (let i = this.prisons.length - 1; i >= 0; i--) {
      const pr = this.prisons[i]!;
      const d = pr.def.delivery;
      const target = host.fighters().find((f) => f.id === pr.targetId);
      const state = host.legTrapState?.(pr.targetId);
      if (d.type !== 'legTrap' || !target || !target.hittable || !state) {
        host.trap?.(pr.targetId, 0);
        this.prisons.splice(i, 1);
        continue;
      }
      pr.ageS += dtS;
      if (pr.phase === 'form') {
        // PR5 (owner 21/11/2026): grounded targets only. A real jump, leap or launch off the floor during the short
        // activation window (or at the moment the crystals lock) misses; cosmetic hover is not height (D3).
        if (state.heightM > 0.25) pr.jumped = true;
        if (pr.ageS < d.reactS) continue;
        if (pr.jumped) {
          host.emit({
            kind: 'fizzle',
            ability: pr.def.id,
            look: pr.def.look,
            vfx: 'prison-miss',
            sfx: null,
            x: target.x,
            y: target.y,
          });
          this.prisons.splice(i, 1);
          continue;
        }
        pr.phase = 'held';
        host.trap?.(pr.targetId, d.holdS, d.style === 'net');
        host.emit({
          kind: 'impact',
          ability: pr.def.id,
          look: pr.def.look,
          vfx: d.style === 'vines' ? 'vine-lock' : d.style === 'net' ? 'net-lock' : 'prison-lock',
          sfx: pr.def.sfx.impact,
          x: target.x,
          y: target.y,
          radiusM: 1.1,
        });
      } else if (state.trappedS <= 0) {
        host.emit({
          kind: 'impact',
          ability: pr.def.id,
          look: pr.def.look,
          vfx: d.style === 'vines' ? 'vine-release' : d.style === 'net' ? 'net-release' : 'prison-shatter',
          sfx: d.style === 'vines' ? 'vine-grow' : d.style === 'net' ? 'net-snare' : 'prison-shatter',
          x: target.x,
          y: target.y,
          radiusM: 1.3,
        });
        this.prisons.splice(i, 1);
      }
    }
  }

  /** The fist: out along the aim, one blow to each enemy it passes, a beat at full reach, then back. */
  private stepFist(a: FistAction, dtS: number, host: AbilityHost): boolean {
    const d = a.def.delivery;
    if (d.type !== 'fist') return true;
    a.ageS += dtS;
    const hold = FIST_HOLD_S;
    const total = d.outS + hold + d.backS;
    const out = Math.min(1, a.ageS / d.outS);
    const back = a.ageS <= d.outS + hold ? 0 : Math.min(1, (a.ageS - d.outS - hold) / d.backS);
    const prev = a.extentM;
    a.extentM = d.reachM * (out * (1 - back));
    const at = host.position(a.casterId);
    host.drive(a.casterId, { x: 0, y: 0 }, 0); // planted while the fist is out
    if (a.ageS <= d.outS + hold) {
      const from = { x: at.x + a.dir.x * prev, y: at.y + a.dir.y * prev };
      const to = { x: at.x + a.dir.x * a.extentM, y: at.y + a.dir.y * a.extentM };
      for (const f of host.fighters()) {
        if (a.hit.has(f.id) || this.friendly(f, a.casterId, host) || !f.hittable) continue;
        if (segmentDistance(from, to, f) > d.radiusM + f.radiusM) continue;
        if (!this.hit(host, a.casterId, f.id, a.def.payload, a.dir, a.def.look?.hitFlash)) continue;
        a.hit.add(f.id);
        host.emit({
          kind: 'impact',
          ability: a.def.id,
          look: a.def.look,
          vfx: a.def.vfx,
          sfx: a.def.sfx.impact,
          x: f.x,
          y: f.y,
          radiusM: 0.8,
          dirX: a.dir.x,
          dirY: a.dir.y,
        });
      }
      const wall = host.blocked(from, to);
      if (wall !== null) {
        const hitAt = { x: from.x + (to.x - from.x) * wall, y: from.y + (to.y - from.y) * wall };
        host.hitEnvironment(a.casterId, hitAt, d.radiusM, a.def.payload, a.dir, false);
        a.extentM = Math.max(0, prev); // stops against the obstacle and comes back
        a.ageS = Math.max(a.ageS, d.outS + hold);
      }
    }
    return a.ageS >= total;
  }

  /** Time: record where everyone stands, let afterimages fade, and run the Rewind Time and Age Acceleration timers. */
  private updateTime(dtS: number, host: AbilityHost): void {
    this.historyDueS -= dtS;
    if (this.historyDueS <= 0) {
      this.historyDueS = 0.1;
      for (const f of host.fighters()) {
        const trail = this.history.get(f.id) ?? [];
        trail.push({ t: this.nowS, x: f.x, y: f.y });
        while (trail.length > 0 && trail[0]!.t < this.nowS - 6) trail.shift();
        this.history.set(f.id, trail);
      }
    }
    for (let i = this.decoys.length - 1; i >= 0; i--) {
      const dc = this.decoys[i]!;
      dc.ageS += dtS;
      if (dc.ageS >= dc.lifeS) this.decoys.splice(i, 1);
    }
    for (let i = this.ages.length - 1; i >= 0; i--) {
      const ag = this.ages[i]!;
      ag.ageS += dtS;
      const target = host.fighters().find((f) => f.id === ag.targetId);
      if (ag.ageS >= ag.durationS || !target) this.ages.splice(i, 1);
    }
    for (let i = this.rewinds.length - 1; i >= 0; i--) {
      const r = this.rewinds[i]!;
      const d = r.def.delivery;
      if (d.type !== 'rewindTime') continue;
      if (r.replayLeftS > 0) {
        r.replayLeftS -= dtS;
        if (r.replayLeftS <= 0) this.rewinds.splice(i, 1);
        continue;
      }
      r.ageS += dtS;
      r.sinceSampleS += dtS;
      if (r.sinceSampleS >= 0.1) {
        r.sinceSampleS = 0;
        const p = host.position(r.casterId);
        r.path.push({ x: p.x, y: p.y });
      }
      if (r.ageS < d.durationS) continue;
      // Time runs back: if he is still standing he returns to where he started and recovers part of the damage he really received.
      const here = host.position(r.casterId);
      const alive = host.heal?.(r.casterId, Math.round(r.received * d.healFactor)) ?? false;
      if (!alive) {
        this.rewinds.splice(i, 1);
        continue;
      }
      r.path.push({ x: here.x, y: here.y });
      this.breakGrab(r.casterId, host); // time runs back even out of a grip taken since the cast
      host.teleport?.(r.casterId, r.origin);
      host.emit({
        kind: 'impact',
        ability: r.def.id,
        look: r.def.look,
        vfx: 'rewind-from',
        sfx: r.def.sfx.impact,
        x: here.x,
        y: here.y,
        radiusM: 1,
      });
      host.emit({
        kind: 'impact',
        ability: r.def.id,
        look: r.def.look,
        vfx: 'rewind-to',
        sfx: null,
        x: r.origin.x,
        y: r.origin.y,
        radiusM: 1,
      });
      r.replayTotalS = 0.7;
      r.replayLeftS = 0.7;
    }
  }

  /**
   * Auto Repair: heals while the engine stands and the wire holds. Enemy shots wear the engine down; a shot passing through the wire, or the
   * caster pulling more than `wireMaxM` away, cuts it.
   */
  private updateRepairs(dtS: number, host: AbilityHost): void {
    for (let i = this.repairs.length - 1; i >= 0; i--) {
      const r = this.repairs[i]!;
      const d = r.def.delivery;
      if (d.type !== 'repair') continue;
      r.ageS += dtS;
      const owner = host.fighters().find((f) => f.id === r.casterId);
      const over = r.ageS >= d.durationS || r.hp <= 0 || r.wireCut || !owner || !owner.hittable;
      if (over) {
        this.repairs.splice(i, 1);
        host.emit({
          kind: 'impact',
          ability: r.def.id,
          look: r.def.look,
          vfx: r.hp <= 0 ? 'engine-down' : 'engine-off',
          sfx: r.def.sfx.impact,
          x: r.x,
          y: r.y,
          radiusM: 0.6,
        });
        continue;
      }
      const neck = { x: owner.x, y: owner.y };
      if (Math.hypot(r.x - neck.x, r.y - neck.y) > d.wireMaxM) {
        r.wireCut = true;
        continue;
      }
      for (let j = this.projectiles.length - 1; j >= 0; j--) {
        const p = this.projectiles[j]!;
        if (this.friendly({ id: p.casterId, x: 0, y: 0, radiusM: 0, hittable: true }, r.casterId, host)) continue;
        if (Math.hypot(p.x - r.x, p.y - r.y) <= 0.6) {
          r.hp -= p.def.payload.damage;
          this.projectiles.splice(j, 1);
          host.emit({
            kind: 'impact',
            ability: r.def.id,
            look: r.def.look,
            vfx: 'drone-hit',
            sfx: r.def.sfx.impact,
            x: r.x,
            y: r.y,
            radiusM: 0.4,
          });
        } else if (segmentDistance(neck, r, p) <= 0.2) r.wireCut = true;
      }
      if (!r.wireCut && r.hp > 0) host.heal?.(r.casterId, d.hpPerS * dtS);
    }
  }

  /** A blow or burst reaches a caster's Auto Repair engine: it loses `damage` durability (it goes down at 0 on the next update). */
  hurtEngine(casterId: string, damage: number, host: AbilityHost): void {
    const r = this.repairs.find((x) => x.casterId === casterId);
    if (!r || r.hp <= 0) return;
    r.hp -= damage;
    host.emit({
      kind: 'impact',
      ability: r.def.id,
      look: r.def.look,
      vfx: 'drone-hit',
      sfx: r.def.sfx.impact,
      x: r.x,
      y: r.y,
      radiusM: 0.4,
    });
  }

  /** A blow or burst reaches one of a caster's combat drones: it loses `damage` durability (it falls at 0 on the next update). */
  hurtDrone(dr: Drone, damage: number, host: AbilityHost): void {
    if (dr.hp <= 0) return;
    dr.hp -= damage;
    host.emit({
      kind: 'impact',
      ability: dr.def.id,
      look: dr.def.look,
      vfx: 'drone-hit',
      sfx: dr.def.sfx.impact,
      x: dr.x,
      y: dr.y,
      radiusM: 0.3,
    });
  }

  /** Mechanical Upgrade: each living launcher fires a rocket at the nearest enemy every interval, marked on the ground first. */
  private updateLaunchers(dtS: number, host: AbilityHost): void {
    for (let i = this.launchers.length - 1; i >= 0; i--) {
      const set = this.launchers[i]!;
      const d = set.def.delivery;
      if (d.type !== 'buff' || !d.launchers) continue;
      set.ageS += dtS;
      const owner = host.fighters().find((f) => f.id === set.casterId);
      if (set.ageS >= d.durationS || !owner || !owner.hittable) {
        this.launchers.splice(i, 1);
        continue;
      }
      const l = d.launchers;
      for (let k = 0; k < set.hp.length; k++) {
        if ((set.hp[k] ?? 0) <= 0) continue;
        set.fireInS[k] = (set.fireInS[k] ?? 0) - dtS;
        if ((set.fireInS[k] ?? 0) > 0) continue;
        const foe = this.nearestEnemy(
          set.casterId,
          owner,
          l.rangeM,
          host,
          (t) => (set.spared.get(t.id) ?? 0) <= set.ageS,
        );
        if (!foe) {
          set.fireInS[k] = 0.3; // nobody in range: try again soon
          continue;
        }
        set.fireInS[k] = l.intervalS;
        set.spared.set(foe.id, set.ageS + l.rocket.telegraphS + l.foeRecoveryS);
        const def: AbilityDef = {
          ...set.def,
          id: `${set.def.id}-rocket`,
          payload: l.rocket.payload,
          vfx: 'launcher-rocket',
          sfx: { ...set.def.sfx, impact: 'rocket-blast' },
        };
        this.telegraphs.push({
          casterId: set.casterId,
          def,
          x: foe.x,
          y: foe.y,
          radiusM: l.rocket.radiusM,
          durationS: l.rocket.telegraphS,
          ageS: 0,
          onCaster: false,
          erupts: true,
        });
        host.emit({
          kind: 'telegraph',
          ability: def.id,
          look: def.look,
          vfx: def.vfx,
          sfx: 'rocket-launch',
          x: foe.x,
          y: foe.y,
          radiusM: l.rocket.radiusM,
        });
      }
    }
  }

  /**
   * Mechanical Upgrade: a share of the health he just lost was taken by the launchers instead; they wear down in turn. Returns the amount to
   * give back to him (0 when he has none, or when they are already gone).
   */
  launcherShare(casterId: string, lost: number): number {
    const set = this.launchers.find((x) => x.casterId === casterId);
    const d = set?.def.delivery;
    if (!set || d?.type !== 'buff' || !d.launchers || lost <= 0) return 0;
    let owed = lost * d.launchers.share;
    let taken = 0;
    for (let k = 0; k < set.hp.length && owed > 0; k++) {
      const hp = set.hp[k] ?? 0;
      if (hp <= 0) continue;
      const part = Math.min(hp, owed);
      set.hp[k] = hp - part;
      owed -= part;
      taken += part;
    }
    return taken;
  }

  /** Drones: follow their owner, loose shots at the nearest enemy in range, wear down under enemy fire, expire. */
  private updateDrones(dtS: number, host: AbilityHost): void {
    for (let i = this.drones.length - 1; i >= 0; i--) {
      const dr = this.drones[i]!;
      const d = dr.def.delivery;
      if (d.type !== 'drone') continue;
      dr.ageS += dtS;
      const owner = host.fighters().find((f) => f.id === dr.casterId);
      if (dr.ageS >= d.durationS || dr.hp <= 0 || !owner || !owner.hittable) {
        const fell = dr.hp <= 0;
        this.drones.splice(i, 1);
        host.emit({
          kind: 'impact',
          ability: dr.def.id,
          look: dr.def.look,
          vfx: fell ? 'drone-down' : 'drone-recall',
          sfx: dr.def.sfx.impact,
          x: dr.x,
          y: dr.y,
          radiusM: 0.5,
        });
        continue;
      }
      // Hover to the owner's shoulder, trailing a little.
      const bob = Math.sin(dr.ageS * 3) * 0.08;
      const want = { x: owner.x - 0.5, y: owner.y - 0.9 + bob };
      const k = Math.min(1, dtS * 5);
      dr.x += (want.x - dr.x) * k;
      dr.y += (want.y - dr.y) * k;
      // Enemy shots that reach it wear it down.
      for (let j = this.projectiles.length - 1; j >= 0; j--) {
        const p = this.projectiles[j]!;
        if (this.friendly({ id: p.casterId, x: 0, y: 0, radiusM: 0, hittable: true }, dr.casterId, host)) continue;
        if (Math.hypot(p.x - dr.x, p.y - dr.y) > 0.45) continue;
        dr.hp -= p.def.payload.damage;
        this.projectiles.splice(j, 1);
        host.emit({
          kind: 'impact',
          ability: dr.def.id,
          look: dr.def.look,
          vfx: 'drone-hit',
          sfx: dr.def.sfx.impact,
          x: dr.x,
          y: dr.y,
          radiusM: 0.3,
        });
      }
      dr.fireInS -= dtS;
      if (dr.fireInS > 0) continue;
      const foe = this.nearestEnemy(dr.casterId, dr, d.rangeM, host);
      if (!foe || host.blocked({ x: dr.x, y: dr.y }, foe, true, true) !== null) continue;
      dr.fireInS = d.intervalS;
      const dir = norm({ x: foe.x - dr.x, y: foe.y - dr.y });
      dr.aimX = dir.x;
      dr.aimY = dir.y;
      this.projectiles.push({
        casterId: dr.casterId,
        def: {
          ...dr.def,
          id: `${dr.def.id}-shot`,
          payload: d.shot.payload,
          delivery: { type: 'projectile', speedMps: d.shot.speedMps, radiusM: d.shot.radiusM, maxRangeM: d.rangeM + 2 },
        },
        x: dr.x + dir.x * 0.3,
        y: dr.y + dir.y * 0.3,
        dir,
        travelledM: 0,
        trail: [],
      });
      host.emit({
        kind: 'release',
        ability: dr.def.id,
        look: dr.def.look,
        vfx: 'drone-shot',
        sfx: 'drone-fire',
        x: dr.x,
        y: dr.y,
      });
    }
  }

  private updateClouds(dtS: number, host: AbilityHost): void {
    for (let i = this.clouds.length - 1; i >= 0; i--) {
      const c = this.clouds[i]!;
      if (c.mine) {
        // Dormant: nobody has stepped on it yet. It waits, arms, then goes off under the first enemy to come close.
        c.mine.dormantS += dtS;
        if (c.mine.dormantS >= c.mine.waitS) {
          this.clouds.splice(i, 1);
          continue;
        }
        if (c.mine.dormantS < c.armS) continue;
        if (c.mine.magnet) host.attract?.({ x: c.x, y: c.y }, c.mine.magnet.radiusM, c.mine.magnet.pullStrength * dtS);
        const foot = host
          .fighters()
          .find(
            (f) =>
              f.hittable &&
              !this.friendly(f, c.casterId, host) &&
              Math.hypot(f.x - c.x, f.y - c.y) <= c.mine!.triggerRadiusM + f.radiusM,
          );
        if (!foot) continue;
        const magnet = c.mine.magnet;
        c.pullIn = magnet !== undefined;
        c.mine = undefined;
        c.armS = 0;
        c.ageS = 0;
        if (magnet) {
          // Everything the mine catches is dragged in and held a moment before the burst.
          for (const f of host.fighters()) {
            if (this.friendly(f, c.casterId, host) || !f.hittable) continue;
            if (Math.hypot(f.x - c.x, f.y - c.y) > magnet.radiusM) continue;
            host.hold?.(f.id, magnet.holdS);
          }
        }
        host.emit({
          kind: 'impact',
          ability: c.def.id,
          look: c.def.look,
          vfx: c.def.vfx,
          sfx: c.def.sfx.impact,
          x: c.x,
          y: c.y,
          radiusM: c.radiusM * 0.6,
        });
        continue;
      }
      c.ageS += dtS;
      if (c.ageS >= c.lifeS) {
        this.clouds.splice(i, 1);
        continue;
      }
      if (c.ageS < c.armS) continue;
      if (c.fog) this.updateFog(c, c.fog, dtS, host);
      for (const f of host.fighters()) {
        if (c.fog) break; // a fog never bursts on anyone; it chokes (see `updateFog`)
        if (c.hit.has(f.id) || this.friendly(f, c.casterId, host) || !f.hittable) continue;
        if (Math.hypot(f.x - c.x, f.y - c.y) > c.radiusM + f.radiusM) continue;
        // Dodged (not landed): it can still catch them once the dodge ends, while they stand in it.
        if (
          this.hit(
            host,
            c.casterId,
            f.id,
            c.def.payload,
            norm(c.pullIn ? { x: c.x - f.x, y: c.y - f.y } : { x: f.x - c.x, y: f.y - c.y }),
            c.def.look?.hitFlash,
          )
        )
          c.hit.add(f.id);
      }
    }
  }

  /** Choking fog: while inside, an enemy sees little, moves slowly and takes chip damage; three seconds in, one stack. */
  private updateFog(c: Cloud, fog: NonNullable<Cloud['fog']>, dtS: number, host: AbilityHost): void {
    for (const f of host.fighters()) {
      if (this.friendly(f, c.casterId, host) || !f.hittable) continue;
      if (Math.hypot(f.x - c.x, f.y - c.y) > c.radiusM + f.radiusM * 0.5) {
        // Out of the fog: the exposure (and its damage ramp) is forgotten only after `resetS` outside (VX3).
        const out = (c.outS.get(f.id) ?? 0) + dtS;
        c.outS.set(f.id, out);
        if (out >= (fog.ramp?.resetS ?? 0)) c.dwellS.delete(f.id);
        continue;
      }
      c.outS.delete(f.id);
      const inside = (c.dwellS.get(f.id) ?? 0) + dtS;
      c.dwellS.set(f.id, inside);
      const stack = inside >= fog.stackAfterS && !c.hit.has(f.id);
      if (stack) c.hit.add(f.id);
      const k = fog.ramp ? Math.min(fog.ramp.maxFactor, 1 + fog.ramp.perS * inside) : 1;
      const snare = fog.snare;
      const speedFactor = snare ? 1 + (snare.minSpeedFactor - 1) * Math.min(1, inside / snare.rampS) : fog.speedFactor;
      host.fogFighter?.(f.id, { sightM: fog.sightM, speedFactor, chipDps: fog.chipDps * k, stack });
      // The snare's last moment: time stops for it, once, briefly.
      if (snare && inside >= snare.rampS && !c.hit.has(`freeze:${f.id}`)) {
        c.hit.add(`freeze:${f.id}`);
        host.hold?.(f.id, snare.freezeS);
        host.emit({
          kind: 'impact',
          ability: c.def.id,
          look: c.def.look,
          vfx: c.def.vfx,
          sfx: c.def.sfx.impact,
          x: f.x,
          y: f.y,
          radiusM: 0.9,
        });
      }
    }
  }

  /** Grenades: fly the arc, stick to the first enemy passed through, count the fuse, then blast. */
  private updateGrenades(dtS: number, host: AbilityHost): void {
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i]!;
      const d = g.def.delivery;
      if (d.type !== 'grenade') continue;
      g.ageS += dtS;
      if (g.state === 'flying') {
        const total = Math.max(0.01, Math.hypot(g.to.x - g.from.x, g.to.y - g.from.y));
        g.k = Math.min(1, g.k + (d.speedMps * dtS) / total);
        g.x = g.from.x + (g.to.x - g.from.x) * g.k;
        g.y = g.from.y + (g.to.y - g.from.y) * g.k;
        g.z = GRENADE_RELEASE_HEIGHT_M * (1 - g.k) + 4 * d.arcHeightM * g.k * (1 - g.k);
        if (g.k > GRENADE_ARM_K && g.z < GRENADE_STICK_MAX_Z_M) {
          const foe = host
            .fighters()
            .find(
              (f) =>
                f.hittable &&
                !this.friendly(f, g.casterId, host) &&
                Math.hypot(f.x - g.x, f.y - g.y) <= d.stickRadiusM + f.radiusM,
            );
          if (foe) {
            g.state = 'stuck';
            g.stuckTo = foe.id;
            g.fuseLeftS = d.stickFuseS;
            host.emit({
              kind: 'release',
              ability: g.def.id,
              look: g.def.look,
              vfx: 'grenade-stick',
              sfx: g.def.sfx.cast,
              x: foe.x,
              y: foe.y,
            });
          }
        }
        if (g.state === 'flying' && g.k >= 1) {
          g.state = 'landed';
          g.z = 0;
          g.fuseLeftS = d.fuseS;
        }
        continue;
      }
      if (g.state === 'stuck') {
        const foe = host.fighters().find((f) => f.id === g.stuckTo);
        if (foe) {
          g.x = foe.x;
          g.y = foe.y;
          g.z = 0.95;
        }
      }
      g.fuseLeftS -= dtS;
      if (g.fuseLeftS > 0) continue;
      this.grenades.splice(i, 1);
      this.explode(g, d, host);
    }
  }

  /** The blast: every enemy within the radius is hit once with the payload (falling off with distance); props too. */
  private explode(g: Grenade, d: Extract<AbilityDef['delivery'], { type: 'grenade' }>, host: AbilityHost): void {
    const at = { x: g.x, y: g.y };
    for (const f of host.fighters()) {
      if (this.friendly(f, g.casterId, host) || !f.hittable) continue;
      const dist = Math.hypot(f.x - at.x, f.y - at.y);
      if (dist > d.blastRadiusM + f.radiusM) continue;
      this.hit(
        host,
        g.casterId,
        f.id,
        payloadAt(g.def.payload, dist, d.blastRadiusM),
        norm({ x: f.x - at.x, y: f.y - at.y }),
        g.def.look?.hitFlash,
      );
    }
    host.hitEnvironment(g.casterId, at, d.blastRadiusM, g.def.payload, { x: 1, y: 0 }, false);
    host.emit({
      kind: 'impact',
      ability: g.def.id,
      look: g.def.look,
      vfx: g.def.vfx,
      sfx: g.def.sfx.impact,
      x: at.x,
      y: at.y,
      radiusM: d.blastRadiusM,
    });
  }

  private updateZones(dtS: number, host: AbilityHost): void {
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i]!;
      z.ageS += dtS;
      if (z.ageS >= z.lifeS) {
        this.zones.splice(i, 1);
        continue;
      }
      for (const f of host.fighters()) {
        if (this.friendly(f, z.casterId, host) || !f.hittable) continue;
        if (Math.hypot(f.x - z.x, f.y - z.y) <= z.radiusM + f.radiusM) host.burnFighter(f.id, z.burn);
      }
      host.igniteEnvironment?.(z.casterId, z, z.radiusM);
    }
  }
}

/** Distance from a point to a segment. */
function segmentDistance(a: Vec2, b: Vec2, p: Vec2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
}
