import type { AbilityCaster, AbilityHudState, AbilitySlotState, CastBlock } from '../../abilities/ability-caster';
import {
  ABILITY_SLOTS,
  type AbilityDef,
  type AbilityPayload,
  type AbilitySlot,
  type BuffEffect,
  type Burn,
  type Delivery,
  finisherFactor,
  type GloomSpec,
  leapForm,
  type SubstitutionDelivery,
  type SummonSpec,
  type TossDelivery,
  type VeilSpec,
} from '../../abilities/ability-def';
import {
  type AbilityFx,
  type AbilityHost,
  type AbilityTarget,
  AbilityWorld,
  type Vec2,
} from '../../abilities/ability-world';
import type { FloorShape } from '../../abilities/beast-arrival';
import { berserkOf } from '../../abilities/berserk';
import { parseImageId } from '../../abilities/illusion';
import { parseShadeId } from '../../abilities/shade-world';
import { widened } from '../../abilities/widened';
import { finalMaxSpeedMps } from '../../characters/final-stats';
import type { FallFacing } from '../../combat/combatant';
import { CRYSTAL_LONGSWORD_MOVESET } from '../../data/abilities/crystal-longsword';
import { INK_SPEAR_MOVESET } from '../../data/abilities/ink-spear';
import { SHARD_BLADE_MOVESET } from '../../data/abilities/shard-blade';
import { TWIN_REAPER_MOVESET } from '../../data/abilities/twin-reapers';
import type { ImpactId } from '../../data/combat/impacts';
import { isFragile } from '../../data/objects/props';
import type { ArenaProps } from '../../environment/arena-props';
import { type BreakableDoor, circleTouchesRect } from '../../environment/breakable-door';
import type { BreakableWalls } from '../../environment/breakable-wall';
import type { PhysicsWorld } from '../../physics/physics-world';
import { ISO_C } from '../../rendering/projection';
import type { FighterEntity } from './fighter-entity';
import { INVISIBLE_TELL_M } from './invisible';

/** The scene's shared hit path (melee and abilities use the same rules, INV-5). */
export type StrikeFn = (
  attacker: FighterEntity,
  target: FighterEntity,
  strike: {
    damage: number;
    heavy: boolean;
    knockbackMps: number;
    dir: Vec2;
    melee: boolean;
    burn?: Burn;
    impact: ImpactId;
    /** The target's body flashes this colour (magic attacks: white), instead of the attacker's. */
    flashColour?: number;
    /** Stun the target this long if the blow lands unguarded. */
    stunS?: number;
    /** No flinch or knockdown from this blow (Shroud's stabs). */
    noFlinch?: boolean;
    /** A knockdown it causes ends face down. */
    fallFacing?: FallFacing;
    /** Electrical damage: builds the attacker's electric stun stage (spec 5.6). */
    electric?: boolean;
    /** A counter ability: breaks a `momentum` ability. */
    interrupts?: boolean;
  },
) => boolean;

const MAX_FX_LOG = 60;
/** Presentation: how long a caught boomerang shows in the hand before it is put away. */
const CATCH_SHOW_S = 0.35;

/**
 * Connects the shared ability framework to a fight scene: casting from player
 * input, soft-lock aiming (CONTROL_SCHEME §2), the AbilityHost (hits through the
 * scene's strike path, furniture, doors, walls) and the FX event queue for VFX
 * and sound hooks.
 */
/** Deliveries that move the caster's own body: refused while his legs are held (Crystal Prison). */
const MOVEMENT_DELIVERIES: ReadonlySet<string> = new Set([
  'dash',
  'surf',
  'flurry',
  'leap',
  'teleport',
  'rewindTime',
  'assault',
  'judgement',
  'shadowStep',
  'shadowRush',
  'substitution',
]);

/** Anatomical Precision's edge: how much more `attacker` does to a `target` whose abilities are locked or slowed to recover, or who is slowed. */
export function exploitFactor(attacker: FighterEntity, target: FighterEntity): number {
  const bonus = attacker.caster?.kit.passive?.exploit;
  if (!bonus) return 1;
  const caster = target.caster;
  const weakened = target.combatant.slowed || (caster !== null && (caster.sealedLeftS > 0 || caster.cooldownTax > 1));
  return weakened ? bonus : 1;
}

/** What a fighter weighs now: an animal's body has its own weight. */
export function massOf(f: FighterEntity): number {
  return f.buff?.massKg ?? f.def.body.massKg;
}

/** How much room the body coming out of Rift Emergence's exit takes among the furniture, metres. */
const EXIT_CLEAR_M = 0.5;
/** The longest a portal ever keeps a fighter out of sight, seconds (the veil is lifted by the portal itself). */
const VEIL_MAX_S = 2;

/** The moves each summoned weapon lends its holder. */
const WEAPON_MOVESETS = {
  blades: SHARD_BLADE_MOVESET,
  spear: INK_SPEAR_MOVESET,
  longsword: CRYSTAL_LONGSWORD_MOVESET,
  reapers: TWIN_REAPER_MOVESET,
} as const;

/**
 * How long a fighter's body is, and where its middle lies while it is down: it is drawn turned about the feet, a quarter turn across the screen,
 * away from the way it faces when on its back and toward it on its face. An animal falls its own way.
 */
function bodyOnFloor(f: FighterEntity): { bodyHalfM: number; lyingAt?: Vec2 } {
  const b = f.def.bones;
  const bodyHalfM = ((b.thigh + b.shin + b.spine + b.neck + 2 * b.headRadius) * (f.def.sizeScale ?? 1) * f.growth) / 2;
  const c = f.combatant;
  const lying = c.state === 'knockdown' || (c.state === 'gettingUp' && c.getUpProgress < 0.45);
  if (!lying || f.view?.animal) return { bodyHalfM };
  // Across the screen is along (1, -1) on the floor.
  const along = -f.facing * (c.downFacing === 'down' ? -1 : 1) * bodyHalfM * ISO_C;
  return { bodyHalfM, lyingAt: { x: f.x + along, y: f.y - along } };
}

export class SceneAbilities implements AbilityHost {
  readonly world = new AbilityWorld();
  /** Spots chosen by aiming (the ultimate), used at release instead of the soft lock. */
  private readonly aimOverrides = new Map<string, Vec2>();
  /** FX events not yet consumed by the VFX layer. */
  private readonly pending: AbilityFx[] = [];
  /** Recent sound-hook ids, newest last (tests and the debug hook; audio arrives with OQ-17). */
  readonly sfxLog: string[] = [];
  /** Recent FX events, newest last (tests and the debug hook; the VFX layer drains `pending`). */
  readonly recentFx: AbilityFx[] = [];
  /** Moves a caster to the nearest free spot (set by the scene, which owns the physics). */
  teleportSource: (f: FighterEntity, to: Vec2) => Vec2 | null = () => null;
  /** Can a body stand at this spot (inside the arena, clear of walls and furniture)? Set by the scene, which owns the physics. */
  standableSource: (at: Vec2, furniture?: boolean) => boolean = () => true;
  /** May an illusion's image be here (TD-380)? Set by the scene, which knows the floor and the furniture. */
  imageSpotSource: (at: Vec2) => boolean = () => true;
  /** The arena's size, for spreading an illusion's images about it (set by the scene). */
  arenaSizeSource: () => { w: number; h: number } = () => ({ w: 20, h: 20 });
  /** Raises a caster's minions (set by the scene, which owns the fighters). */
  summonSource: (f: FighterEntity, spec: SummonSpec) => void = () => {};
  /** What this fighter has summoned that still stands. */
  standingSource: (f: FighterEntity) => readonly FighterEntity[] = () => [];
  /** Gives the player's controls to the Monkey King he has standing, or back to the monk; false when there is no king or no person at the controls. */
  handSource: (f: FighterEntity, steered: boolean) => boolean = () => false;
  /** Stolen Persona: the scene copies the opponent (it owns the bodies and drawings). */
  personaSource: (f: FighterEntity, def: AbilityDef) => void = () => {};
  dropSource: (f: FighterEntity) => void = () => {};
  /** How many more minions this fighter may raise right now (the scene counts the living ones). */
  summonRoom: (f: FighterEntity, spec: SummonSpec) => number = () => Number.POSITIVE_INFINITY;
  /** Where a fighter is steering its beam (set by the scene: player input or the AI's target). */
  steerSource: (f: FighterEntity, fresh: boolean) => Vec2 | null = () => null;
  /** Where a fighter wants to move (the player's keys or stick; the AI heads for its enemy). */
  moveSource: (f: FighterEntity) => Vec2 | null = () => null;
  /**
   * Where an AI aims an ability at its release, when it aims imperfectly (the scene's beam tracker,
   * master plan B4); null means the usual aim at the nearest enemy.
   */
  releaseAimSource: (f: FighterEntity, def: AbilityDef) => Vec2 | null = () => null;
  /** The fight's dice (set by the scene so seeded fights stay repeatable). */
  random: () => number = Math.random;
  /** Sound ids not yet played (the sound board drains them every frame). */
  private readonly sounds: string[] = [];

  /** The next waypoint of a leaping beast round what it cannot clear. */
  routeSource?: (from: Vec2, to: Vec2) => Vec2 | null;

  route(from: Vec2, to: Vec2): Vec2 | null {
    return this.routeSource?.(from, to) ?? null;
  }

  /** The fighter whose abilities never wait ("No cooldowns"), or null. */
  freeFighter: string | null = null;

  constructor(
    private readonly fightersOf: () => readonly FighterEntity[],
    private readonly strike: StrikeFn,
    private readonly physics: PhysicsWorld,
    private readonly props: ArenaProps | null,
    private readonly doors: readonly BreakableDoor[],
    private readonly onEnvironmentBreak: () => void,
    private readonly walls: BreakableWalls | null = null,
  ) {}

  /**
   * "Allow Ability Activation While Knocked Down" (owner, 13/12/2026, made to work 15/12/2026): an ability flagged `survivesKnockdown` can be started while its user
   * lies knocked down or is getting up (never when stunned or KO), like Rawa's Raja Paya. Every other ability still needs a free fighter.
   */
  startableWhileDown(f: FighterEntity, slot: AbilitySlot): boolean {
    const state = f.combatant.state;
    return (state === 'knockdown' || state === 'gettingUp') && f.caster?.def(slot).survivesKnockdown === true;
  }

  /** Try to cast from a fighter; returns why it could not, or null when the cast started. */
  tryCast(f: FighterEntity, slot: AbilitySlot, aimAt?: Vec2): CastBlock | null {
    const caster = f.caster;
    if (!caster) return 'unavailable';
    const c = f.combatant;
    // Time Stop: nobody casts while the world is stopped.
    if (this.world.stopOf()) return 'busy';
    // Resonance Break: a muted fighter cannot use abilities (blows, blocks and dodges are unaffected).
    if (c.muted || c.lockedOut) return 'muted';
    if (caster.sealedAll) return 'locked';
    // Ink Serpent: wrapped, so no abilities at all (walking is still free).
    if (c.bound) return 'bound';
    // Crystal Prison: legs held in crystal, so no ability that moves the body.
    if (c.trapped && !c.netted && MOVEMENT_DELIVERIES.has(caster.def(slot).delivery.type)) return 'trapped';
    // Human Sickle Beyblade: the ultimate button again while it spins winds it down (it is the designated ending action).
    if (slot === 'ult' && this.world.endWhirl(f.name)) return null;
    // The finisher (Voltar's Lightning Execution): the ultimate button again while Overdrive still runs. It ends Overdrive and costs nothing.
    const finisher = caster.kit.finisher;
    if (slot === 'ult' && finisher && f.buff?.electrified && f.buffSourceId === caster.kit.ult.id) {
      if (!c.canAct || f.combo.attack || f.airborne || !caster.startExtra(finisher)) return 'busy';
      c.setGuard(false);
      this.buff(f.name, null);
      if (aimAt) this.aimOverrides.set(f.name, aimAt);
      const at = aimAt ?? this.aimFor(f, finisher);
      if (Math.hypot(at.x - f.x, at.y - f.y) > 0.05) f.faceToward(at.x - f.x, at.y - f.y);
      this.emit({ kind: 'cast', ability: finisher.id, vfx: finisher.vfx, sfx: finisher.sfx.cast, x: f.x, y: f.y });
      return null;
    }
    const held = caster.def(slot).delivery;
    // A charged shot's button again: let it go with what it has gathered (no new cost).
    if (held.type === 'projectile' && held.holdCharge && caster.cast?.def.slot === slot)
      return caster.releaseCharge(slot) ? null : 'busy';
    // Illusion Surgery's button again while it is up: swap places with one of the false images (TD-374).
    if (held.type === 'illusion' && this.world.illusionOf(f.name)) {
      if (!c.canAct || f.combo.attack) return 'busy';
      const v = f.body?.linvel();
      if (this.world.swapIllusion(f.name, v && Math.hypot(v.x, v.y) > 0.5 ? v : null, this)) return null;
    }
    // Dimensional Return's button again while the portal stands: step back to it (no cost).
    if (held.type === 'riftHome' && this.world.rift.homeOf(f.name)) {
      if (!c.canAct || f.combo.attack || f.airborne) return 'busy';
      this.world.rift.useHome(f.name, this);
      return null;
    }
    // Rewind Time is the one ability that works from inside a grip: it is how Chronos gets out.
    const escaping = caster.def(slot).delivery.type === 'rewindTime' && this.world.seizedBy(f.name) !== null;
    const block = caster.check(slot, {
      canAct: escaping || ((c.canAct || this.startableWhileDown(f, slot)) && !f.combo.attack),
      stamina: c.stamina,
      airborne: f.airborne,
    });
    if (block) return block;
    const def = caster.def(slot);
    // Psion's Toss is refused with a message before anything is spent when there is nothing to take hold of (PS1).
    if (def.delivery.type === 'toss' && (f.carrying || !this.tossTarget?.(f, def.delivery.rangeM))) {
      this.onBlocked?.(f, 'noObject');
      return 'noObject';
    }
    // A start condition (Ability Studio): nearby enemy, own or enemy health. Refused before anything is spent.
    if (def.condition && !this.conditionHolds(f, def.condition)) {
      this.onBlocked?.(f, 'condition');
      return 'condition';
    }
    // Infinite Drop needs someone to open its portals under: refused, meter kept, when nobody is near enough.
    if (this.world.rift.dropRefused(f.name, def, this)) {
      this.onBlocked?.(f, 'condition');
      return 'condition';
    }
    // A fifth skeleton is refused before anything is spent (master plan B5).
    if (def.delivery.type === 'summon' && this.summonRoom(f, def.delivery) <= 0) return 'limit';
    // Spirit Command with nobody to command is refused, stamina kept.
    if (def.delivery.type === 'command' && this.standingSource(f).length === 0) {
      this.onBlocked?.(f, 'condition');
      return 'condition';
    }
    if (slot !== 'ult' && !c.spendStamina(def.staminaCost)) return 'stamina';
    c.setGuard(false);
    caster.start(slot);
    if (escaping) {
      caster.interrupt(true); // no wind-up and no strike: the rewind itself is the escape
      this.world.rewindOutOfGrab(f.name, def, this);
      return null;
    }
    if (aimAt) this.aimOverrides.set(f.name, aimAt);
    // Face the aimed spot (or the soft-locked target) as the wind-up begins.
    const aim = aimAt ?? this.aimFor(f, def);
    if (Math.hypot(aim.x - f.x, aim.y - f.y) > 0.05) f.faceToward(aim.x - f.x, aim.y - f.y);
    // Siege Protocol: the aim starts where the charge began and then follows the player's input (`steerCharge`) until the shot leaves.
    if (def.delivery.type === 'projectile' && def.delivery.chargeAim) this.aimOverrides.set(f.name, aim);
    this.emit({ kind: 'cast', ability: def.id, vfx: def.vfx, sfx: def.sfx.cast, x: f.x, y: f.y });
    return null;
  }

  /** Whether an ability's start condition holds for this caster right now (every set field must). */
  private conditionHolds(f: FighterEntity, cond: NonNullable<AbilityDef['condition']>): boolean {
    const foes = this.fightersOf().filter((o) => o.team !== f.team && !o.combatant.isKo);
    if (cond.ownHpBelow !== undefined && f.combatant.health / f.combatant.healthMax > cond.ownHpBelow) return false;
    if (cond.enemyWithinM !== undefined && !foes.some((o) => Math.hypot(o.x - f.x, o.y - f.y) <= cond.enemyWithinM!))
      return false;
    if (
      cond.enemyHpBelow !== undefined &&
      !foes.some((o) => o.combatant.health / o.combatant.healthMax <= cond.enemyHpBelow!)
    )
      return false;
    return true;
  }

  /**
   * An AI re-reads its foe while a wind-up runs (owner, 15/12/2026): a cast aimed at where the foe stood a moment ago would leave the
   * other way once the foe has moved round. Only a cast still winding up and already holding an aim is turned; the fighter turns with it.
   * Charged shots and beams steer themselves (`steerCharge`, the beam tracker).
   */
  reaim(f: FighterEntity, at: Vec2): void {
    const cast = f.caster?.cast;
    if (!cast || cast.phase !== 'windup' || !this.aimOverrides.has(f.name)) return;
    const d = cast.def.delivery;
    if (d.type === 'beam' || (d.type === 'projectile' && d.chargeAim)) return;
    if (Math.hypot(at.x - f.x, at.y - f.y) < 0.05) return;
    this.aimOverrides.set(f.name, at);
    f.faceToward(at.x - f.x, at.y - f.y);
  }

  /** Where a charging aimable cast (Siege Protocol) is aimed right now; null when nothing is charging. */
  lockedAimOf(name: string): Vec2 | null {
    return this.aimOverrides.get(name) ?? null;
  }

  /**
   * Siege Protocol (owner, 14/12/2026): while the charge runs, the aim turns toward where the caster steers it (the player's stick, swipe or cursor; the AI's
   * target; an online player's own screen) at the ability's own turn rate, and the caster turns with it. Nothing steers once the shot has left.
   */
  private steerCharge(f: FighterEntity, stepS: number): void {
    const cast = f.caster?.cast;
    const d = cast?.def.delivery;
    if (!cast || d?.type !== 'projectile' || !d.chargeAim || cast.phase !== 'windup') return;
    const at = this.aimOverrides.get(f.name);
    if (!at) return;
    const now = Math.atan2(at.y - f.y, at.x - f.x);
    // Nobody steering: it follows the nearest opponent he can see.
    const foe = this.aimFor(f, cast.def);
    const want = this.steerSource(f, cast.t <= stepS) ?? { x: foe.x - f.x, y: foe.y - f.y };
    let angle = now;
    if (Math.hypot(want.x, want.y) > 1e-6) {
      let delta = Math.atan2(want.y, want.x) - now;
      delta = Math.atan2(Math.sin(delta), Math.cos(delta));
      const turn = d.chargeAim.turnRadPerS * stepS;
      angle = now + Math.max(-turn, Math.min(turn, delta));
    }
    const reach = Math.max(1, cast.def.aimRangeM);
    this.aimOverrides.set(f.name, { x: f.x + Math.cos(angle) * reach, y: f.y + Math.sin(angle) * reach });
    f.faceToward(Math.cos(angle), Math.sin(angle));
  }

  /** The direction (radians) a charging aimable cast points, for sending to the server; null when none is charging. */
  chargeAngleOf(f: FighterEntity): number | null {
    const at = this.aimOverrides.get(f.name);
    const d = f.caster?.cast?.def.delivery;
    if (!at || d?.type !== 'projectile' || !d.chargeAim) return null;
    return Math.atan2(at.y - f.y, at.x - f.x);
  }

  /** Advance a fighter's cast; start the delivery at the release event. */
  stepCaster(f: FighterEntity, stepS: number): void {
    const caster = f.caster;
    if (!caster) return;
    // A channelled ability (Fire Beam) also ends when its caster is stunned, knocked down or grabbed by anything, not only by a blow: it never pours through a
    // hit reaction (master plan B4). That is the ability's own rule (`breaksOnHit`); nothing else stops an ability that has begun (owner, 15/12/2026), and one
    // that is allowed while knocked down (`survivesKnockdown`) is not stopped by this either.
    if (caster.cast?.def.breaksOnHit && !caster.cast.def.survivesKnockdown && !f.combatant.canAct)
      this.interrupt(f, true);
    // `endsOnKnockdown` (Aerion's Wind Blade): the fall ends the whole ability, the spin, its cuts and its wings, not only a wind-up.
    if (f.combatant.state === 'knockdown' && !f.combatant.isKo) {
      const active = this.world.drivingDef(f.name) ?? caster.cast?.def ?? null;
      if (active?.endsOnKnockdown && !active.survivesKnockdown) {
        caster.interrupt(true);
        this.aimOverrides.delete(f.name);
        this.world.cancel(f.name, this);
      }
    }
    // What such an ability has already let go of (a sabit still in the air, the haul after it) is cut off too, for as long as they are down.
    if (f.combatant.state === 'knockdown' && !f.combatant.isKo) {
      const cut = ABILITY_SLOTS.map((slot) => caster.def(slot)).filter(
        (def) => def.endsOnKnockdown && !def.survivesKnockdown,
      );
      if (cut.length > 0) this.world.cutShort(f.name, new Set(cut.map((def) => def.id)), this);
    }
    // A stalk (Death Mark) breaks when its caster attacks: a melee blow, or any ability but the mark itself.
    const stalking = this.world.markOf(f.name)?.phase === 'stalk';
    if (stalking && (f.combo.attack !== null || (caster.cast && caster.cast.def.delivery.type !== 'mark')))
      this.world.cancelStalk(f.name, this);
    // Hit Me If You Dare: the wind-up is already unflinching (activation and stand, plan B5.6), not only the stand itself.
    const castD = caster.cast?.def.delivery;
    f.combatant.unflinching = f.buff?.unflinching === true || (castD?.type === 'buff' && castD.unflinching === true);
    // Cooldowns, and the ultimate's recharge, wait for everything an ability set going to finish (owner, 20/11/2026).
    const ongoing = this.world.executingIds(f.name);
    f.ultAttackS = isUltAttack(caster, ongoing) ? f.ultAttackS + stepS : 0;
    if (f.buff && f.buffSourceId) ongoing.add(f.buffSourceId);
    // The Monkey King's ultimate lasts for as long as he stands.
    if (this.kingOf(f)) ongoing.add(caster.kit.ult.id);
    // Chronos's Afterimage slows a target's ability use: its wind-ups and its cooldowns run slower for a moment.
    this.steerCharge(f, stepS);
    for (const c of this.world.takeCatches(f.name)) {
      caster.readyAfter(c.abilityId, c.cooldownS);
      f.caughtItem = c.item ?? null;
      f.thrownCatchS = CATCH_SHOW_S;
    }
    caster.setFree(f.name === this.freeFighter);
    const ev = caster.update(stepS * f.combatant.pace, this.world.driving(f.name), ongoing);
    if (ev.released) {
      const def = ev.released;
      if (def.delivery.type === 'projectile' && def.delivery.roll)
        f.combatant.grantInvulnerability(def.delivery.roll.invulnerableS); // Tactical Roll
      if (def.delivery.type === 'leap')
        f.combatant.grantInvulnerability(leapForm(def.delivery, f.buff?.empowersLeap === true).airS + 0.1); // airborne: untouchable
      // Sky Reposition: out of reach while it springs away, and no longer.
      if (def.delivery.type === 'beastMove' && def.delivery.hop)
        f.combatant.grantInvulnerability(def.delivery.windupS + def.delivery.hop.safeS);
      if (def.delivery.type === 'shadowRush')
        f.combatant.grantInvulnerability((def.delivery.distanceM + def.delivery.pastM) / def.delivery.speedMps); // no body to strike while he is a stream of darkness
      if (def.delivery.type === 'substitution') f.combatant.grantInvulnerability(def.delivery.evadeS);
      if (def.delivery.type === 'shadowStep') f.combatant.grantInvulnerability(def.delivery.evadeS); // slips under blows for the dash only
      if (def.delivery.type === 'judgement')
        f.combatant.grantInvulnerability(
          def.delivery.strikes * def.delivery.strikeIntervalS + def.delivery.resolveDelayS + 0.6,
        ); // unseen until the blow lands
      const aim = this.aimOverrides.get(f.name) ?? this.releaseAimSource(f, def) ?? this.aimFor(f, def);
      this.aimOverrides.delete(f.name);
      this.world.release(f.name, widened(def, f.buff?.abilityRadiusFactor ?? 1), aim, this);
    }
  }

  /**
   * The fighter was hit: cancel its wind-up (interruptible abilities only), or everything when KO. Once an ability has been released its sequence
   * completes whatever happens to its user afterwards (a knockdown, a stun, a further blow: owner, 15/12/2026), unless the ability itself says otherwise
   * (`breaksOnHit`, handled in `stepCaster`); only a KO ends it. Shots, fields, buffs and summons never depended on the caster in the first place.
   */
  interrupt(f: FighterEntity, ko: boolean): void {
    // A knocked-down fighter's ability that is allowed to continue (the admin's per-ability setting) is not stopped by the blow that felled him.
    if (!ko && f.combatant.state === 'knockdown' && this.continuesWhileDown(f)) return;
    if (f.caster?.interrupt(ko)) {
      this.aimOverrides.delete(f.name);
      this.world.cancel(f.name, this);
    } else if (ko) {
      this.aimOverrides.delete(f.name);
      this.world.cancel(f.name, this);
    } else if (this.staggerBreaksDash(f)) {
      f.caster?.interrupt(true);
      this.world.cancel(f.name, this);
    } else this.breakOngoing(f);
  }

  /**
   * A staggering blow ends what a `breaksOnHit` ability is still doing after its cast: Aquaris's surf ride and Water Vortex, and Magix's deck of cards
   * (owner, 17/12/2026). Everything already thrown stays in flight; only what still depends on the caster stops.
   */
  private breakOngoing(f: FighterEntity): void {
    if (this.world.water.rideOf(f.name)?.def.breaksOnHit) this.world.water.cancelRide(f.name, this);
    if (this.world.magix.volleyDef(f.name)?.breaksOnHit) this.world.magix.cancel(f.name);
    const caster = f.caster;
    if (f.buff?.shotWard && caster && f.buffSourceId) {
      const def = ABILITY_SLOTS.map((slot) => caster.def(slot)).find((d) => d.id === f.buffSourceId);
      if (def?.breaksOnHit) this.buff(f.name, null);
    }
  }

  /**
   * Spec 5.4's one surviving rule: a plain offensive ability that is a straight dash or assault (Flame Dash, Stalker Lunge, Rhino Charge) is stopped by a
   * staggering hit. That is those abilities' own design (a charge you can stop), recorded in TD-283; every other released sequence completes.
   */
  private staggerBreaksDash(f: FighterEntity): boolean {
    const def = this.world.drivingDef(f.name);
    if (def === null || def.slot === 'ult' || def.armouredActive || def.survivesKnockdown) return false;
    return def.delivery.type === 'dash' || def.delivery.type === 'assault';
  }

  /** Is this fighter inside a `momentum` ability (wind-up or active sequence), so that an ordinary blow cannot stagger it? */
  resistsOrdinaryBlows(f: FighterEntity): boolean {
    return f.caster?.cast?.def.momentum === true || this.world.drivingDef(f.name)?.momentum === true;
  }

  private continuesWhileDown(f: FighterEntity): boolean {
    return f.caster?.cast?.def.survivesKnockdown === true || this.world.drivingDef(f.name)?.survivesKnockdown === true;
  }

  /** FX events since the last call (VFX layer). */
  drainFx(): AbilityFx[] {
    return this.pending.splice(0, this.pending.length);
  }

  drainSounds(): string[] {
    return this.sounds.splice(0, this.sounds.length);
  }

  /** The Monkey King `f` has standing. */
  private kingOf(f: FighterEntity): FighterEntity | null {
    return this.standingSource(f).find((s) => s.summon?.spirit?.kind === 'king') ?? null;
  }

  /**
   * The buttons that pass the controls between the monk and his Monkey King (owner, 26/12/2026): the king's fourth goes back to the monk, and the monk's
   * ultimate goes out to the king again. Whatever either is doing carries on. False when this press is not one of them.
   */
  handOver(f: FighterEntity, slot: AbilitySlot): boolean {
    const owner = f.summon?.spirit?.kind === 'king' ? f.summon.owner : null;
    if (owner) return slot === 'a4' && this.handSource(owner, false);
    return slot === 'ult' && this.kingOf(f) !== null && this.handSource(f, true);
  }

  /** The buttons while the player fights as the king: his own abilities, his last on the ultimate's button, and the way back to the monk. */
  private kingHud(king: FighterEntity, caster: AbilityCaster): AbilityHudState {
    const own = this.fighterHud(king, caster);
    const [a1, a2, a3, last] = own.slots as [AbilitySlotState, AbilitySlotState, AbilitySlotState, AbilitySlotState];
    const back: AbilitySlotState = {
      ...last,
      id: 'backToMonk',
      name: 'Back to Monk',
      label: 'MONK',
      icon: 'back-to-monk',
      description: 'You move the monk again: he cannot leave his bubble, and the Monkey King fights on by himself.',
      cooldownS: 0,
      staminaCost: 0,
      block: null,
      swap: true,
    };
    return { ...own, slots: [a1, a2, a3, back, { ...last, slot: 'ult', swap: true }] };
  }

  /** Gives every spirit `f` has standing back this share of its full health. */
  mend(f: FighterEntity, share: number): readonly FighterEntity[] {
    const spirits = this.standingSource(f);
    for (const s of spirits) s.combatant.heal(s.combatant.stats.maxHp * share);
    return spirits;
  }

  hud(f: FighterEntity): AbilityHudState | null {
    if (!f.caster) return null;
    return f.summon?.spirit?.kind === 'king' ? this.kingHud(f, f.caster) : this.fighterHud(f, f.caster);
  }

  private fighterHud(f: FighterEntity, caster: AbilityCaster): AbilityHudState {
    const ctx = { canAct: f.combatant.canAct && !f.combo.attack, stamina: f.combatant.stamina, airborne: f.airborne };
    const slots = (['a1', 'a2', 'a3', 'a4', 'ult'] as const).map((slot) => {
      const def = caster.def(slot);
      const d = def.delivery;
      const ill = d.type === 'illusion' ? this.world.illusionOf(f.name) : null;
      // While there is a fake to swap with, the button is SWAP, with the short wait between swaps as its countdown.
      const swap = d.type === 'illusion' && ill && ill.figures.length > 0 ? { ill, everyS: d.swapCdS } : null;
      // While his personal portal stands, the button uses it, with the time it has left as its countdown.
      const home = d.type === 'riftHome' ? this.world.rift.homeOf(f.name) : null;
      // While his Monkey King stands, the button hands him to the player again.
      const king = d.type === 'summon' && d.spirit?.kind === 'king' && this.kingOf(f) !== null;
      const again = swap || home || king;
      return {
        slot,
        id: def.id,
        description: king
          ? 'You move the Monkey King again; the monk sits still in his bubble meanwhile.'
          : home
            ? 'Use Portal: steps back to the portal he left behind.'
            : (def.description ?? ''),
        label: swap ? 'SWAP' : home ? 'USE' : king ? 'KING' : def.label,
        icon: def.icon,
        buttonScale: def.buttonScale ?? 1,
        name: d.type === 'riftHome' ? (home ? 'Use Portal' : 'Place Portal') : king ? 'Take the King' : def.name,
        cooldownS: swap ? swap.ill.swapCdS : home || king ? 0 : caster.cooldown(slot),
        cooldownMaxS: swap ? swap.everyS : def.cooldownS,
        staminaCost: slot === 'ult' ? 0 : def.staminaCost,
        block: again ? null : caster.check(slot, ctx),
        ...(again ? { swap: true } : {}),
        disabled: caster.disabled(slot),
        lockedS: Math.max(
          caster.locked?.slot === slot ? caster.locked.leftS : 0,
          slot === 'ult' && !caster.sealedAll ? 0 : caster.sealedLeftS,
        ),
      };
    });
    return {
      slots,
      meter: caster.meter,
      meterMax: caster.kit.charge.max,
      casting: caster.cast?.def.id ?? null,
      meleeDisabled: caster.batForm,
    };
  }

  /** Soft lock (CONTROL_SCHEME §2): the nearest opponent within the ability's range, else straight ahead. */
  aimFor(f: FighterEntity, def: AbilityDef): Vec2 {
    let best: { x: number; y: number } | null = null;
    // Blinded: no aim help at all; in the dark, only someone inside its circle of sight (owner, 13/11/2026).
    let bestD = f.combatant.blinded ? -1 : Math.min(def.aimRangeM, f.combatant.sightM);
    for (const o of this.fightersOf()) {
      if (o === f || o.combatant.isKo || o.team === f.team) continue;
      for (const at of this.seenAt(f, o)) {
        const d = Math.hypot(at.x - f.x, at.y - f.y);
        if (d <= bestD) {
          best = at;
          bestD = d;
        }
      }
    }
    if (best) return { x: best.x, y: best.y };
    const ahead =
      def.delivery.type === 'leap' ? leapForm(def.delivery, f.buff?.empowersLeap === true).maxRangeM * 0.6 : 5;
    return { x: f.x + f.aim.x * ahead, y: f.y + f.aim.y * ahead };
  }

  // ---- AbilityHost

  /** What one fighter takes another to be standing: the one spot, or the images of an illusion (TD-374). Set by the scene. */
  seenAt: (viewer: FighterEntity, target: FighterEntity) => readonly { x: number; y: number }[] = (_, t) => [t];

  fighters(): readonly AbilityTarget[] {
    const real = this.fightersOf().map((f) => ({
      id: f.name,
      x: f.x,
      y: f.y,
      radiusM: f.def.body.footRadiusM,
      hittable: !f.combatant.isKo && f.body !== null && !f.riftVeiled,
      team: f.team,
      massKg: massOf(f),
      hp: f.combatant.health,
      maxHp: f.combatant.healthMax,
      canAct: f.combatant.canAct,
      facing: { x: f.aim.x, y: f.aim.y },
      dodging: f.combatant.state === 'dodging',
      feetM: f.hop.heightM,
      ...bodyOnFloor(f),
    }));
    const { illusions, shades } = this.world;
    if (illusions.length === 0 && shades.list.length === 0) return real;
    return [...real, ...this.world.imageTargets(real), ...shades.targets(real)];
  }

  sees(casterId: string, targetId: string): boolean {
    const f = this.byName(casterId);
    const shade = parseShadeId(targetId);
    const o = this.byName((parseImageId(targetId) ?? shade)?.casterId ?? targetId);
    if (!f || !o) return false;
    const at = this.world.shades.list.find((s) => s.id === shade?.k) ?? o;
    const gap = Math.hypot(at.x - f.x, at.y - f.y);
    // Disappearing Act: someone who has vanished is only found from very close.
    if (o.buff?.invisible && gap > INVISIBLE_TELL_M) return false;
    return !f.combatant.blinded && gap <= f.combatant.sightM;
  }

  /** A fooled fighter struck a false image (TD-378). Its own attack is cut short, as by any stun. */
  pace(id: string): { walkMps: number; runMps: number } {
    const f = this.byName(id);
    if (!f) return { walkMps: 3, runMps: 5 };
    const { status } = f.combatant;
    return {
      walkMps: finalMaxSpeedMps(f.def, false, f.buff, status),
      runMps: finalMaxSpeedMps(f.def, true, f.buff, status),
    };
  }

  imageSpot(at: Vec2): boolean {
    return this.imageSpotSource(at);
  }

  arenaSize(): { w: number; h: number } {
    return this.arenaSizeSource();
  }

  veil(targetId: string, on: boolean): void {
    const f = this.byName(targetId);
    if (!f || f.riftVeiled === on) return;
    f.riftVeiled = on;
    // Inside a portal nothing reaches him: a swing already on its way passes through.
    if (on) f.combatant.grantInvulnerability(VEIL_MAX_S);
    else f.combatant.clearInvulnerability();
  }

  shelter(casterId: string, on: boolean): void {
    const f = this.byName(casterId);
    if (!f) return;
    f.riftVeiled = on;
    f.combatant.sheltered = on;
    if (f.body) this.physics.setIntangible(f.body, on);
  }

  whiffed(casterId: string, seconds: number): void {
    const f = this.byName(casterId);
    if (!f) return;
    f.combatant.whiffed(seconds);
  }

  furnitureAt(at: Vec2): 'none' | 'fragile' | 'solid' {
    let found: 'none' | 'fragile' = 'none';
    for (const p of this.props?.props ?? []) {
      if (p.broken || !p.kind.solid || !circleTouchesRect(at, EXIT_CLEAR_M, p.rect)) continue;
      if (!isFragile(p.placement.kind)) return 'solid';
      found = 'fragile';
    }
    return found;
  }

  punchFurniture(at: Vec2, dir: Vec2, casterId: string, damage: number): void {
    this.props?.hitWhere(
      (r) => circleTouchesRect(at, EXIT_CLEAR_M, r),
      { blow: 'strike', damage, strength: 340, direction: dir, by: casterId },
      (p) => isFragile(p.placement.kind),
    );
  }

  punishGuess(targetId: string, damage: number, stunS: number): void {
    const t = this.byName(targetId);
    if (!t) return;
    t.combo.interrupt();
    t.scriptedAttack = null;
    t.combatant.punish(damage, stunS);
  }

  hitFighter(casterId: string, targetId: string, payload: AbilityPayload, dir: Vec2, hitFlash?: number): boolean {
    const attacker = this.byName(casterId);
    const target = this.byName(targetId);
    if (!attacker || !target) return false;
    // A power buff (Death's Dominion) strengthens the caster's abilities while it lasts.
    let damage = payload.damage * (attacker.buff?.abilityDamageFactor ?? 1) * (berserkOf(attacker)?.damage ?? 1);
    // Sword Mastery (Kenshiro): enough stacks make the next sword ability stronger, every hit of it.
    const mastery = attacker.caster?.kit.passive?.mastery;
    // Finishing bonus: a target already nearly beaten takes more.
    damage *= finisherFactor(payload, target.combatant.health / Math.max(1, target.combatant.healthMax));
    if (
      (payload.sword || payload.psi || payload.gadget || payload.sonic || payload.temporal || payload.precise) &&
      mastery
    )
      damage *= attacker.combatant.swordFactor(mastery.threshold, mastery.damageFactor, mastery.windowS);
    damage *= exploitFactor(attacker, target);
    // Vibration Punch: lighter bodies fly further than heavier ones.
    const byWeight = payload.knockbackByWeight;
    const knockback = byWeight
      ? payload.knockbackMps *
        Math.min(byWeight.maxK, Math.max(byWeight.minK, byWeight.refKg / Math.max(1, massOf(target))))
      : payload.knockbackMps;
    const lostBefore = target.combatant.healthLost;
    const landed = this.strike(attacker, target, {
      damage,
      heavy: payload.heavy,
      knockbackMps: knockback,
      dir,
      melee: false,
      burn: payload.burn,
      impact: payload.impact ?? (payload.heavy ? 'fire-heavy' : 'fire'),
      flashColour: hitFlash,
      stunS: payload.stunS,
      noFlinch: payload.noFlinch,
      ...(payload.electric ? { electric: true } : {}),
      ...(payload.interrupts ? { interrupts: true } : {}),
      ...(payload.sure ? { sure: true } : {}),
      ...(payload.fallsFaceDown ? { fallFacing: 'down' as const } : {}),
    });
    // Shroud's knife: deep cuts bleed.
    if (landed && payload.bleed) target.combatant.bleed(payload.bleedDps ?? 0, payload.bleedS);
    // Vexoris's poison: toxicity stacks.
    if (landed && payload.poison) target.combatant.poison(payload.poison);
    // Gutrot's infection: a stack of weakened power.
    if (landed && payload.infection)
      target.combatant.infect(
        payload.infection.durationS,
        payload.infection.attackFactor,
        payload.infection.defenceFactor,
      );
    // Mental Focus (Psion): every ability that lands builds focus.
    if (
      landed &&
      (attacker.caster?.kit.passive?.id === 'focus' ||
        attacker.caster?.kit.passive?.id === 'efficiency' ||
        attacker.caster?.kit.passive?.id === 'resonance' ||
        attacker.caster?.kit.passive?.id === 'temporal' ||
        attacker.caster?.kit.passive?.id === 'precision')
    )
      attacker.combatant.gainMastery(1, attacker.caster.kit.passive.maxStacks);
    // Soul Drain: the target is blinded for a while.
    // Only a chance roll uses the dice, so abilities without one keep every seeded fight exactly as it was.
    if (landed && payload.blindS && (payload.blindChance === undefined || this.random() < payload.blindChance))
      target.combatant.blind(payload.blindS, payload.blindLight === true, attacker.def.id);
    if (landed && payload.lockout) target.combatant.lockout(payload.lockout.durationS);
    if (landed && payload.inkSplatS) target.combatant.inkSplat(payload.inkSplatS);
    // Wand of Misfortune: one random ability (the ultimate included) is sealed for exactly the stated time; never two at once.
    if (landed && payload.lockAbility && target.caster) {
      const slots = ['a1', 'a2', 'a3', 'a4', 'ult'] as const;
      target.caster.lock(slots[Math.floor(this.random() * slots.length)] ?? 'a1', payload.lockAbility.durationS);
    }
    if (landed && payload.slow)
      target.combatant.slowAfter(payload.slow.delayS ?? 0, payload.slow.durationS, payload.slow.speedFactor);
    // Wither Spores: it refreshes to the longer time and the stronger (lower) rate, never stacking.
    if (landed && payload.witherCooldown) {
      target.witherS = Math.max(target.witherS, payload.witherCooldown.durationS);
      target.witherFactor =
        target.witherS > 0
          ? Math.min(target.witherFactor, payload.witherCooldown.factor)
          : payload.witherCooldown.factor;
    }
    if (landed && payload.aging)
      target.combatant.age(payload.aging.durationS, payload.aging.dps, payload.aging.defenceFactor);
    if (landed && payload.mute) target.combatant.mute(payload.mute.durationS);
    if (landed && payload.shatter) target.combatant.shatter(payload.shatter.durationS, payload.shatter.defenceFactor);
    if (landed && payload.disrupt) target.combatant.disrupt(payload.disrupt.durationS);
    if (landed && payload.paralyseS) target.combatant.paralyse(payload.paralyseS);
    if (landed && payload.lockAll && target.caster?.sealAbilities(payload.lockAll.durationS, payload.lockAll.ultimate))
      target.notice = {
        text: payload.lockAll.ultimate ? 'PUNCTURED' : 'ABILITIES LOCKED',
        leftS: payload.lockAll.ultimate ? 1.2 : 2,
      };
    if (landed && payload.cooldownTax && target.caster?.taxCooldowns(payload.cooldownTax.factor))
      target.notice = { text: `DEAD ARM: COOLDOWNS +${Math.round((payload.cooldownTax.factor - 1) * 100)}%`, leftS: 3 };
    // Curse of Decay: weaker blows and weaker defence for a while.
    if (landed && payload.decay) {
      const d = payload.decay;
      target.combatant.decay(d.durationS, d.attackFactor, d.defenceFactor);
    }
    // Soul Drain (owner, 08/12/2026): every perHp of health the bolt really removes raises one skeleton at a random spot.
    if (landed && payload.soulSkeletons && !attacker.combatant.isKo) {
      const sk = payload.soulSkeletons;
      attacker.soulHp += target.combatant.healthLost - lostBefore;
      while (attacker.soulHp >= sk.perHp) {
        attacker.soulHp -= sk.perHp;
        if (this.summonRoom(attacker, sk.summon) > 0) this.summonSource(attacker, sk.summon);
      }
    }
    // Soul Tether: a purple chain binds the target; what it does to the caster comes back to it.
    // Soul Drain (HL, N2): the caster takes back a share of the HP the blow actually removed; a blocked,
    // absorbed or missed blow removes none, so it heals none.
    if (landed && payload.lifesteal && !attacker.combatant.isKo) {
      const healed = (target.combatant.healthLost - lostBefore) * payload.lifesteal;
      attacker.combatant.heal(healed);
      if (healed > 0) this.onDrain?.(attacker, target, healed);
    }
    // Jade Palm: what it does to an enemy gives his spirits some of their health back.
    if (landed && payload.mendSpirits)
      for (const spirit of this.mend(attacker, payload.mendSpirits))
        this.emit({
          ...{ kind: 'impact', ability: 'jadePalm', vfx: 'spirit-command-mark', sfx: 'sanctuary-mend' },
          ...{ x: spirit.x, y: spirit.y, radiusM: 1.1 },
        });
    return landed;
  }

  heal(targetId: string, amount: number): boolean {
    const f = this.byName(targetId);
    if (!f || f.combatant.isKo) return false;
    f.combatant.heal(amount);
    return true;
  }

  /** Set by the scene: is there a prop within reach for Telekinetic Toss? */
  tossTarget: ((f: FighterEntity, rangeM: number) => boolean) | null = null;
  /** Set by the scene: raise the nearest prop where it stands and throw it (Toss). */
  tossSource: ((f: FighterEntity, spec: TossDelivery) => boolean) | null = null;
  /** Set by the scene: a Toss was refused (shows a message). */
  onBlocked: ((f: FighterEntity, block: CastBlock) => void) | null = null;
  /** Set by the scene: Soul Drain took life from `target` and gave `healed` of it to `by` (the returning particles). */
  onDrain: ((by: FighterEntity, target: FighterEntity, healed: number) => void) | null = null;

  telekineticToss(casterId: string, spec: TossDelivery): boolean {
    const f = this.byName(casterId);
    return f ? (this.tossSource?.(f, spec) ?? false) : false;
  }

  /** Set by the scene: Time Stop begins or ends. */
  onTimeStop: ((casterId: string, on: boolean) => void) | null = null;

  timeStop(casterId: string, on: boolean): void {
    this.onTimeStop?.(casterId, on);
  }

  pin(targetId: string, away: Vec2, seconds: number): void {
    const t = this.byName(targetId);
    if (t) t.pinned = { awayX: away.x, awayY: away.y, leftS: seconds };
  }

  barrier(casterId: string, hp: number, durationS: number, reflect = 0): void {
    this.byName(casterId)?.combatant.raiseBarrier(hp, durationS, reflect);
  }

  parryWindowFactor(casterId: string): number {
    return this.byName(casterId)?.buff?.parryWindowFactor ?? 1;
  }

  fogFighter(targetId: string, fog: { sightM: number; speedFactor: number; chipDps: number; stack: boolean }): void {
    const t = this.byName(targetId);
    if (!t || t.combatant.isKo) return;
    t.combatant.fog(fog.chipDps, fog.speedFactor, fog.sightM);
    if (fog.stack) t.combatant.poison(1);
  }

  shroud(targetId: string, veil: VeilSpec): void {
    this.byName(targetId)?.combatant.shroud(veil);
  }

  gloom(targetId: string, gloom: GloomSpec): void {
    this.byName(targetId)?.combatant.gloom(gloom);
  }

  quicken(casterId: string, speedFactor: number): void {
    this.byName(casterId)?.combatant.quicken(speedFactor);
  }

  shaken(targetId: string, how: SubstitutionDelivery['shaken']): void {
    const c = this.byName(targetId)?.combatant;
    c?.slow(how.slowS, how.speedFactor);
    c?.disrupt(how.disruptS);
  }

  teleport(casterId: string, to: Vec2): Vec2 | null {
    const f = this.byName(casterId);
    return f ? this.teleportSource(f, to) : null;
  }

  carryingObject(casterId: string): boolean {
    const f = this.byName(casterId);
    return !!f?.carrying && f.liftS <= 0 && !f.carrying.broken;
  }

  swingHeld(casterId: string, at: Vec2 | null, heightM: number): void {
    const f = this.byName(casterId);
    if (!f) return;
    f.spinHold = at !== null && f.carrying !== null;
    if (at && f.carrying) this.props?.carry(f.carrying, { x: at.x, y: at.y, heightM: heightM + f.hop.heightM });
  }

  throwHeldFlat(casterId: string, dir: Vec2, spec: { speedMps: number; powerFactor: number; heightM: number }): void {
    const f = this.byName(casterId);
    const prop = f?.carrying;
    if (!f || !prop || !this.props) return;
    // Heavier things leave the hands slower, though still far faster than an overhead throw.
    const speed = spec.speedMps * (1 - Math.min(0.4, prop.kind.massKg / 200));
    const power = f.def.objects.throwPower * (f.buff?.objects?.throwPowerFactor ?? 1) * spec.powerFactor;
    f.faceToward(dir.x, dir.y);
    this.props.release(prop, { x: dir.x * speed, y: dir.y * speed }, spec.heightM, 0, true, {
      power,
      fire: false,
      flat: true,
    });
    f.carrying = null;
    f.liftS = 0;
    f.spinHold = false;
    f.interactTracking = false;
    f.throwFollowS = 0.28;
  }

  flashChain(casterId: string): number {
    return this.byName(casterId)?.buff?.flashChain ?? 0;
  }

  empowersLeap(casterId: string): boolean {
    return this.byName(casterId)?.buff?.empowersLeap === true;
  }

  damageTaken(id: string): number {
    return this.byName(id)?.combatant.linkableLoss ?? 0;
  }

  reflectDamage(targetId: string, amount: number): void {
    this.byName(targetId)?.combatant.takeReflectedDamage(amount);
  }

  guarding(casterId: string, targetId: string): boolean {
    const f = this.byName(casterId);
    const t = this.byName(targetId);
    if (!f || !t || !t.combatant.guarding) return false;
    return (f.x - t.x) * t.aim.x + (f.y - t.y) * t.aim.y > 0;
  }

  hold(targetId: string, seconds: number): void {
    const f = this.byName(targetId);
    if (!f) return;
    // Seized (owner, 13/11/2026): whatever it was doing stops at once, a charge or a dash included,
    // or its own drive and the grab's would fight and fling both round the arena. The stun keeps it
    // from starting anything new until it is slammed down.
    f.caster?.interrupt(true);
    this.world.cancel(f.name, this);
    f.scriptedAttack = null;
    f.combo.interrupt();
    f.combatant.setGuard(false);
    f.combatant.stun(seconds);
  }

  persona(casterId: string, def: AbilityDef): void {
    const f = this.byName(casterId);
    if (f) this.personaSource(f, def);
  }

  wearBody(casterId: string, hp: number | null, max?: number): void {
    const c = this.byName(casterId)?.combatant;
    if (hp === null) c?.shedBody();
    else c?.wearBody(hp, max);
  }

  bodyHealth(casterId: string): number | null {
    const c = this.byName(casterId)?.combatant;
    return c?.inBody ? c.health : null;
  }

  readyAfter(casterId: string, id: string, seconds: number): void {
    this.byName(casterId)?.caster?.readyAfter(id, seconds);
  }

  unhold(targetId: string): void {
    this.byName(targetId)?.combatant.endHold();
  }

  abortCast(casterId: string): void {
    const f = this.byName(casterId);
    if (!f?.caster?.interrupt(true)) return;
    this.aimOverrides.delete(casterId);
  }

  summon(casterId: string, spec: SummonSpec): void {
    const f = this.byName(casterId);
    if (f) this.summonSource(f, spec);
  }

  command(casterId: string, buff: BuffEffect, abilityId: string): void {
    const f = this.byName(casterId);
    if (!f) return;
    for (const spirit of this.standingSource(f)) {
      this.buff(spirit.name, buff, abilityId);
      this.emit({
        kind: 'impact',
        ability: abilityId,
        look: f.caster?.kit.a5?.look,
        vfx: 'spirit-command-mark',
        sfx: 'none',
        x: spirit.x,
        y: spirit.y,
        radiusM: 1.1,
      });
    }
  }

  igniteEnvironment(casterId: string, at: Vec2, radiusM: number): void {
    this.props?.igniteWhere((r) => circleTouchesRect(at, radiusM, r), casterId);
  }

  hitEnvironment(
    casterId: string,
    at: Vec2,
    radiusM: number,
    payload: AbilityPayload,
    dir: Vec2,
    continuous: boolean,
  ): void {
    const radial = dir.x === 0 && dir.y === 0;
    const result = this.props?.hitWhere((r) => circleTouchesRect(at, radiusM, r), {
      blow: continuous ? 'knockback' : 'strike',
      damage: payload.damage,
      strength: payload.strength,
      direction: dir,
      origin: radial ? at : undefined,
      ignites: payload.ignites,
      by: casterId,
    });
    let broke = (result?.broke ?? 0) > 0;
    for (const door of this.doors) {
      if (door.broken || !circleTouchesRect(at, radiusM, door.spec)) continue;
      const cx = (door.spec.x0 + door.spec.x1) / 2;
      const away = radial ? { x: Math.sign(cx - at.x) || 1, y: 0 } : dir;
      if (door.applyImpact({ kind: 'strike', strength: payload.strength, direction: away })) broke = true;
    }
    // Breakable wall sections: blasts chip them harder than fists, but only the sections in reach.
    const power = this.byName(casterId)?.def.objects.wallBreakPower ?? 1;
    const w = this.walls?.hitWhere((r) => circleTouchesRect(at, radiusM, r), {
      damage: (payload.wallDamage ?? payload.damage) * power,
      fire: payload.burn !== undefined || payload.ignites === true,
      blast: !continuous && payload.wallDamage === undefined,
      direction: radial ? { x: 0, y: 1 } : dir,
      at, // the blast cracks the section nearest its centre, never the whole wall
    });
    if (w && w.broke > 0) broke = true;
    if (broke) this.onEnvironmentBreak();
  }

  attract(at: Vec2, radiusM: number, strength: number): void {
    this.props?.attract(at, radiusM, strength);
  }

  /** Brock's stone walls: the real solid each one is in the physics world (bodies and shots stop against it), moved with it and removed when it falls. */
  private readonly solids = new Map<string, ReturnType<PhysicsWorld['addStaticBox']>>();

  /** Is this physics body one of an ability's own stone slabs? They are not the arena's walls, so they never count as a wall between two fighters. */
  isAbilitySolid(body: unknown): boolean {
    for (const s of this.solids.values()) if (s.parent() === body) return true;
    return false;
  }

  solid(id: string, box: { x: number; y: number; halfD: number; halfW: number; angleRad: number } | null): void {
    const old = this.solids.get(id);
    if (old) {
      this.physics.removeStatic(old);
      this.solids.delete(id);
    }
    if (!box) return;
    this.solids.set(
      id,
      this.physics.addStaticBox({
        position: { x: box.x, y: box.y },
        halfExtents: { x: box.halfD, y: box.halfW },
        angleRad: box.angleRad,
      }),
    );
  }

  blocked(from: Vec2, to: Vec2, furniture = true, shot = false): number | null {
    return this.physics.castWorldRay(from, to, furniture, shot)?.fraction ?? null;
  }

  blockedLeaping(from: Vec2, to: Vec2): number | null {
    return this.physics.castWorldRay(from, to, true, false, 'leap')?.fraction ?? null;
  }

  beastFits(at: Vec2, radiusM: number): boolean {
    return this.physics.isFree(at, radiusM, true, 'charge');
  }

  blockedCharging(from: Vec2, to: Vec2): number | null {
    return this.physics.castWorldRay(from, to, true, false, 'charge')?.fraction ?? null;
  }

  smashFragile(at: Vec2, radiusM: number, dir: Vec2, casterId: string): void {
    this.props?.smash((r) => circleTouchesRect(at, radiusM, r), dir, casterId);
  }

  shove(
    box: { x: number; y: number; halfD: number; halfW: number; angleRad: number },
    dir: Vec2,
    speedMps: number,
  ): { x: number; y: number; r: number }[] {
    const c = Math.cos(box.angleRad);
    const s = Math.sin(box.angleRad);
    return (
      this.props?.shove(
        (r) => {
          const px = (r.x0 + r.x1) / 2 - box.x;
          const py = (r.y0 + r.y1) / 2 - box.y;
          const reach = Math.max(r.x1 - r.x0, r.y1 - r.y0) / 2;
          return Math.abs(px * c + py * s) <= box.halfD + reach && Math.abs(-px * s + py * c) <= box.halfW + reach;
        },
        dir,
        speedMps,
      ) ?? []
    );
  }

  crushFurniture(
    box: { x: number; y: number; halfD: number; halfW: number; angleRad: number },
    casterId: string,
  ): void {
    const c = Math.cos(box.angleRad);
    const s = Math.sin(box.angleRad);
    this.props?.crush((r) => {
      const px = (r.x0 + r.x1) / 2 - box.x;
      const py = (r.y0 + r.y1) / 2 - box.y;
      const reach = Math.max(r.x1 - r.x0, r.y1 - r.y0) / 2;
      return Math.abs(px * c + py * s) <= box.halfD + reach && Math.abs(-px * s + py * c) <= box.halfW + reach;
    }, casterId);
  }

  steer(casterId: string, fresh: boolean): Vec2 | null {
    const f = this.byName(casterId);
    return f ? this.steerSource(f, fresh) : null;
  }

  /** Water Vortex: shots and beams cannot hurt a fighter standing in it (melee still can). */
  shotWarded(targetId: string): boolean {
    return this.byName(targetId)?.buff?.shotWard === true;
  }

  moveInput(casterId: string): Vec2 | null {
    const f = this.byName(casterId);
    return f ? this.moveSource(f) : null;
  }

  face(casterId: string, dir: Vec2): void {
    this.byName(casterId)?.faceToward(dir.x, dir.y);
  }

  position(casterId: string): Vec2 {
    const f = this.byName(casterId);
    return f ? { x: f.x, y: f.y } : { x: 0, y: 0 };
  }

  drive(casterId: string, velocity: Vec2 | null, heightM: number): void {
    const f = this.byName(casterId);
    if (!f) return;
    // Released (a dash or leap ended): stop on the spot instead of sliding on, so the leap lands where it was aimed.
    if (!velocity && f.driveVelocity) f.body?.setLinvel({ x: 0, y: 0 }, true);
    f.driveVelocity = velocity ? { x: velocity.x, y: velocity.y } : null;
    f.abilityLift = heightM;
  }

  /**
   * An attack of `attacker` landed on someone. Disappearing Act ends with it: the invisibility and the speed go together and he reappears
   * in a puff of smoke.
   */
  noteLanded(attacker: FighterEntity): void {
    if (!attacker.buff?.endsOnHit) return;
    this.buff(attacker.name, null);
    this.emit({
      kind: 'impact',
      ability: 'disappearingAct',
      vfx: 'magix-vanish',
      sfx: 'magic-poof',
      x: attacker.x,
      y: attacker.y,
      radiusM: 1.8,
    });
  }

  buff(casterId: string, buff: BuffEffect | null, abilityId?: string): void {
    const f = this.byName(casterId);
    if (!f) return;
    // An animal turning back lets go of what it held.
    if (f.buff?.beast && !buff?.beast) this.dropSource(f);
    f.buff = buff ? { ...buff, leftS: buff.durationS } : null;
    f.buffSourceId = buff ? (abilityId ?? null) : null;
    f.caster?.setForm(buff?.beast ?? null);
    f.caster?.setBat(!!buff?.batForm); // Vesper's bat form swaps a1/a2 for the bat kit and switches the other buttons off
    f.combatant.damageTakenScale = buff ? buff.damageTakenFactor : 1;
    // Hit Me If You Dare starts a fresh tally; Unshakable Stance: no knockdown, and up at once if he is already down.
    f.retaliationHits = 0;
    f.combatant.knockdownImmune = !!buff?.unshakable;
    f.combatant.unflinching = !!buff?.unflinching;
    if (buff?.unshakable) f.combatant.standUp();
    // Rampage Mode: the other abilities come back 25% sooner while it lasts.
    if (f.caster) {
      f.caster.cooldownScale = buff?.cooldownFactor ?? 1;
      if (buff?.cooldownFactor) f.caster.scaleCooldowns(buff.cooldownFactor);
    }
    // Ability Studio: cannot be hurt for the buff's whole duration.
    if (buff?.invulnerable) f.combatant.grantInvulnerability(buff.durationS);
    // Lucky Hat's maximum-health boost: a shield worth that share of his maximum health for as long as the buff lasts, then gone.
    if (buff?.shieldFraction) f.combatant.raiseBarrier(buff.shieldFraction * f.combatant.stats.maxHp, buff.durationS);
    // Crystal Sovereign: armour with its own health and time (neither is touched by anything else), and the two-handed longsword in his hands.
    if (buff?.sovereign) {
      f.combatant.raiseCrystalArmour(buff.sovereign.armourHp, buff.sovereign.armourS);
      this.arm(casterId, buff.durationS, 'longsword');
    }
    // Hunting Frenzy puts the lights out on every enemy for as long as it lasts.
    if (buff?.darkensFoes)
      for (const o of this.fightersOf())
        if (o.team !== f.team && !o.combatant.isKo) o.combatant.darken(buff.durationS, buff.darkensFoes.visibleM);
  }

  /**
   * Shard Blade: the dual swords grow for `durationS` and their moveset takes over his taps and heavy. Crystal Sovereign's longsword is the other
   * weapon. While the Sovereign buff runs, a weapon ability with `swapsTo` swaps between the two for the rest of the buff instead of growing a
   * fresh pair; the armour is a separate thing and is never touched here.
   */
  arm(
    casterId: string,
    durationS: number,
    weapon: 'blades' | 'spear' | 'longsword' | 'reapers' = 'blades',
    swapsTo?: 'longsword',
  ): void {
    const f = this.byName(casterId);
    if (!f) return;
    let held = weapon;
    let left = durationS;
    if (swapsTo && f.buff?.sovereign) {
      held = f.heldWeapon === swapsTo ? 'blades' : swapsTo;
      left = f.buff.leftS;
    }
    f.heldWeapon = held;
    f.weaponLeftS = left;
    const set = WEAPON_MOVESETS[held];
    f.combo.useMoveset(set.moves, set.starters);
  }

  /** The weapon ends (time out, a KO, or another ability): his own punches come back at once. */
  disarm(f: FighterEntity): void {
    if (!f.heldWeapon) return;
    f.heldWeapon = null;
    f.weaponLeftS = 0;
    f.combo.resetMoveset();
  }

  trap(targetId: string, seconds: number, netted = false): void {
    const f = this.byName(targetId);
    if (!f) return;
    f.combatant.trapLegs(seconds, netted);
    if (seconds > 0) {
      // Held where it stands: whatever it was doing with its legs stops (a charge, a dash, a leap).
      // The net only holds: an ability being used goes on, unless it is one that travels.
      const cast = f.caster?.cast;
      if (!netted || (cast && MOVEMENT_DELIVERIES.has(cast.def.delivery.type))) this.world.cancel(f.name, this);
      f.combo.interrupt();
    }
  }

  /** Ink Serpent: wrap the target for exactly `seconds`. What it was doing with its body or hands stops, then only walking is left. */
  bind(targetId: string, seconds: number): void {
    const f = this.byName(targetId);
    if (!f) return;
    f.combatant.bind(seconds);
    if (seconds > 0) {
      f.caster?.interrupt(true);
      this.world.cancel(f.name, this);
      f.combo.interrupt();
    }
  }

  nudge(targetId: string, velocity: Vec2): void {
    const f = this.byName(targetId);
    if (!f || f.combatant.isKo) return;
    f.current = { x: (f.current?.x ?? 0) + velocity.x, y: (f.current?.y ?? 0) + velocity.y };
  }

  legTrapState(targetId: string): { heightM: number; trappedS: number } {
    const f = this.byName(targetId);
    if (!f) return { heightM: 0, trappedS: 0 };
    return {
      heightM: f.hop.heightM + f.abilityLift,
      trappedS: f.combatant.trapLeftS,
    };
  }

  /** The arena floor's size (set by the scene). */
  boundsSource: () => FloorShape = () => ({ w: Number.POSITIVE_INFINITY, h: Number.POSITIVE_INFINITY });

  bounds(): FloorShape {
    return this.boundsSource();
  }

  standable(at: Vec2, furniture = true): boolean {
    return this.standableSource(at, furniture);
  }

  burnFighter(targetId: string, burn: Burn): void {
    this.byName(targetId)?.combatant.ignite(burn.dps, burn.durationS);
  }

  emit(fx: AbilityFx): void {
    this.pending.push(fx);
    this.recentFx.push(fx);
    if (this.recentFx.length > MAX_FX_LOG) this.recentFx.shift();
    if (this.pending.length > 200) this.pending.shift(); // nobody draining (headless): keep it bounded
    if (fx.sfx) {
      this.sounds.push(fx.sfx);
      if (this.sounds.length > 32) this.sounds.shift();
      this.sfxLog.push(fx.sfx);
      if (this.sfxLog.length > MAX_FX_LOG) this.sfxLog.shift();
    }
  }

  private byName(name: string): FighterEntity | undefined {
    return this.fightersOf().find((f) => f.name === name);
  }
}

/** Ultimates that only strengthen, raise helpers or leave something standing for a long while: nothing to be pinned under. */
const NOT_AN_ATTACK: ReadonlySet<Delivery['type']> = new Set([
  'buff',
  'command',
  'summon',
  'pylons',
  'masterpiece',
  'cloud',
  'illusion',
  'shadowZone',
  'shadowStorm',
]);

/** Is this caster's ultimate being performed or still striking? */
function isUltAttack(caster: AbilityCaster, ongoing: ReadonlySet<string>): boolean {
  const def = caster.def('ult');
  if (NOT_AN_ATTACK.has(def.delivery.type)) return false;
  return caster.cast?.def.id === def.id || ongoing.has(def.id);
}
