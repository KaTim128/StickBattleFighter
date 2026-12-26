import type { RigidBody } from '@dimforge/rapier2d';
import type { Container, Graphics } from 'pixi.js';
import { AbilityCaster } from '../../abilities/ability-caster';
import type { AbilityDef } from '../../abilities/ability-def';
import { BeamTracker } from '../../ai/beam-tracker';
import { StickmanAnimator } from '../../animation/animator';
import { PoseHandover } from '../../animation/body-mechanics';
import type { Clip, StrikeClip } from '../../animation/clips';
import { CLIPS } from '../../animation/clips';
import { idleStyleFor } from '../../animation/greybox-motion';
import type { AnimationState } from '../../characters/schema';
import { Combatant, seededRandom } from '../../combat/combatant';
import { MoveController } from '../../combat/moves';
import type { FighterDef } from '../../data/fighters/fighter-def';
import type { ArenaProp } from '../../environment/arena-props';
import { type HopState, isAirborne } from '../../physics/movement';
import type { PhysicsWorld } from '../../physics/physics-world';
import { FighterBars } from '../../rendering/fighter-bars';
import { calledModels } from '../../rendering/figure3d/cast-models';
import { figureModel } from '../../rendering/figure3d/figure-model';
import { StickmanView } from '../../rendering/stickman-view';
import type { YSortLayer } from '../../rendering/y-sort-layer';

/**
 * One fighter in a scene (the shared character controller, TD-039): the
 * shared combat engine (Combatant, MoveController) configured from its
 * resolved Character Definition,
 * its physics body, animation and views. The player and the dummy are both
 * FighterEntities, so every fighter plays by exactly the same rules (INV-5).
 */
const SAFE_STRIKE = CLIPS['safe.strike'] as StrikeClip;

export class FighterEntity {
  readonly combatant: Combatant;
  combo!: MoveController;
  /** Runs each action's animation into the next one's. */
  readonly handover = new PoseHandover();
  animator!: StickmanAnimator;
  idleStyle!: ReturnType<typeof idleStyleFor>;
  /** The Spiritual Monk: how far he is folded into his seat in the air (0..1); a spirit: seconds since it was first drawn. */
  seat = 0;
  spiritAgeS = 0;
  /** Abilities and the ultimate meter (null for fighters without a kit, e.g. the training dummy). */
  caster: AbilityCaster | null = null;
  /** Who it is now: itself, or whoever Stolen Persona has copied. */
  def: FighterDef;
  /**
   * Stolen Persona under way: itself put by (its caster keeps its meter and cooldowns), how long is left, and how much damage the copy deals. `morphS` is how far
   * the reshaping has run (drawn); once `leftS` is gone it reshapes back over `morphS` again.
   */
  persona: {
    readonly own: FighterDef;
    readonly ownCaster: AbilityCaster | null;
    readonly durationS: number;
    readonly morphS: number;
    readonly damageFactor: number;
    leftS: number;
    ageS: number;
  } | null = null;
  /** Reshaping back to itself after Stolen Persona: the copy it is leaving and how long that has run. */
  unmorph: { readonly from: FighterDef; readonly morphS: number; ageS: number } | null = null;
  /** The world its body is in, while attached. */
  private physics: PhysicsWorld | null = null;
  /** Velocity forced by a dash or leap this step, or null. */
  driveVelocity: { x: number; y: number } | null = null;
  /** A gentle current added to this step's movement (Ink Cyclone), cleared once applied. */
  current: { x: number; y: number } | null = null;
  /** Height off the floor during a leap, metres. */
  abilityLift = 0;
  /** Inside a portal (Riftwalker): unseen and untouchable until he is out. */
  riftVeiled = false;
  /** Highest point of the current fall (for fall damage on landing). */
  fallPeakM = 0;
  /** The height the current jump took off from (a ledge grab needs a real jump above it). */
  takeoffM = 0;
  /**
   * Landing reactions (owner, 13/11/2026). `landDip`: a knee bend or squat after a landing, its depth
   * (0..1) and seconds since touchdown (presentation). `landHoldS`: a firm squat blocks new attacks and abilities this long (never walking or jumping) (an attack already under way plays out). A landing never hurts and never
   * knocks anyone flat (owner, 20/11/2026): it is only these reactions.
   */
  landDip: { depth: number; ageS: number } | null = null;
  landHoldS = 0;
  /** How far the falling pose is blended in (presentation, eased). */
  fallWeight = 0;
  /** Its body currently passes over furniture (in the air or standing on top of a piece). */
  overFurniture = false;
  /** This body goes straight through other fighters just now, as it was last told to the physics. */
  throughFighters = false;
  /** Where Crystal Prison locked this fighter; it is held exactly here (no push, pull, launch or knock moves it) until the prison ends. */
  trapAnchor: { x: number; y: number } | null = null;
  /** Seconds since this fighter last fought (attacked, cast, blocked, dodged or was hit): presentation only. */
  calmS = 0;
  /** Soul Drain (Necro): damage dealt since the last skeleton was raised (every `perHp` raises one). */
  soulHp = 0;
  /** Wither Spores: seconds left and the cooldown recovery rate while it lasts (owner spec 6.2). */
  witherS = 0;
  witherFactor = 1;
  /** Health last frame, to notice being hit. */
  calmHp = Number.NaN;
  /** Burn damage not yet shown as a floating number. */
  burnShown = 0;
  /** An attack animation played outside the combo (the Punch Clash finisher). */
  scriptedAttack: {
    clip: StrikeClip;
    timing: { windupS: number; activeS: number; recoveryS: number };
    t: number;
  } | null = null;
  /** A second jump is still available (capability canDoubleJump). */
  airJumpReady = false;
  /** Parkour jump buffer: seconds left of a jump press made just before landing (see `stepJumpBuffer`). */
  jumpBufferS = 0;
  /** The jump began at a sprint, so the sprint speed carries through the air (B11). */
  airSprint = false;
  /** Hit flash time left, seconds, and the colour it flashes (the striker's Effects Profile). */
  flashS = 0;
  flashColour = 0xffffff;
  /** Seconds since the last hit flash, and how strong this one is: under a steady beam the body only pulses, so it is never lost in white. */
  sinceFlashS = 9;
  flashPeak = 1;
  /** Recoil bounce time left after landing a blow, seconds. */
  recoilS = 0;
  /** Who the swing now in progress has already struck (a sweeping blow hits each target once). */
  readonly sweepHit = new Set<string>();
  /** KO presentation: the boom and the dusting sound play once per KO. */
  koSounded = false;
  dustSounded = false;
  /** A timed self-buff (Rampage Mode): speed and durability, with seconds left. */
  buff: (import('../../abilities/ability-def').BuffEffect & { leftS: number }) | null = null;
  /** Disappearing Act: how visible he is drawn (1 = fully, eased). */
  vanishAlpha = 1;
  /** A spectator's floor ring for a vanished fighter (drawn by the scene; null until first needed). */
  vanishRing: Graphics | null = null;
  /** A drawn sword stays out this long after its last use before it goes back in its sheath. */
  drawnS = 0;
  /** The ability that started the buff: its cooldown (or the ultimate's recharge) waits until the buff ends. */
  buffSourceId: string | null = null;
  /** Consecutive landed hits (PRS-4 combo counter) and when the last one landed (sim seconds). */
  comboCount = 0;
  lastLandS = -99;
  /** Seconds left of the shield flare after a block (PRS-5). */
  shieldS = 0;
  /** A short message over the health bar (Dead Arm's count and the ability it took). */
  notice: { text: string; leftS: number } | null = null;
  /** Hit Me If You Dare: how many blows really hurt this fighter while the stance is up. */
  retaliationHits = 0;
  /** Seconds this fighter's ultimate attack has been under way (0 = none): enemies who are down stay down for it. */
  ultAttackS = 0;
  /** Unbreakable Instinct: seconds left holding a caught fist (the catcher), or held by one (the puncher), and who is on the other end. */
  catchS = 0;
  caughtS = 0;
  /** The catcher's counter punch (Unbreakable Instinct): seconds of the swing left, for his pose. */
  counterS = 0;
  /** The counter's last blow is a two-handed shove rather than a punch (Unbreakable Instinct). */
  counterPush = false;
  catchPartner: string | null = null;
  /** KO'd by fire (a fire hit or the burn): the body burns away to ash instead of dust. */
  koByFire = false;
  /** The fighter whose blow last took health from this one (a minion's blow counts for the fighter who raised it): who gets the credit for a knock-out. */
  lastDamager: FighterEntity | null = null;
  /**
   * The finisher this fighter's knock-out gets (owner, 10/12/2026): the id of the winning character, whose finisher plays; null = the usual fade (no real
   * fighter finished it, or it is switched off); undefined = not decided yet (decided once, on the step the fighter falls).
   */
  finisher: string | null | undefined = undefined;
  /** Seconds the finisher has been running, whether its sound has played, and the body colour wash it asks for this frame. */
  finisherTimeS = 0;
  finisherSounded = false;
  finisherTint: { readonly colour: number; readonly amount: number } | null = null;
  /** Seconds of smoke still rising after a burn went out. */
  smokeS = 0;
  /** The burn's starting length, so the flames can shrink as it runs out. */
  burnTotalS = 0;
  burnTextS = 0;
  /**
   * Which side it fights for. Blows, throws and abilities never hit a fighter on their own team
   * (the player's summons, owner 12/11/2026).
   */
  team: 'player' | 'opponent' = 'player';
  /** A summoned minion: who raised it and how long it has left (null for real fighters). */
  summon: {
    readonly owner: FighterEntity;
    leftS: number | null;
    readonly persistent: boolean;
    /** Its own cap group (Soul Drain's skeletons); null counts with others of its fighter. */
    readonly tag?: string;
    /** How much room it gives the others raised with it while it closes in, metres. */
    readonly apartM?: number;
    /** A zombie of Zombie Survival: it hunts the nearest enemy from anywhere on the map, round walls, and never goes back to its summoner. */
    readonly hunt?: boolean;
    /** Magix's rabbit: its burst settings, the fuse once it has reached its target (null before), and whether it has gone off. */
    readonly rabbit?: import('../../abilities/ability-def').SummonSpec['rabbit'];
    fuseS: number | null;
    burst: boolean;
    /** Gutrot's Ripper Pouncer minion: its settings, and where it is in its own routine (phase, seconds left in it, pounces made, health at the start of the step). */
    readonly pounce?: import('../../abilities/ability-def').SummonSpec['pounce'];
    /** A tribal spear warrior: its settings, and seconds since it rose (it fades in over the first of them). */
    readonly spear?: import('../../abilities/ability-def').SummonSpec['spear'];
    /** One of the Spiritual Monk's jade spirits: how it fights. */
    readonly spirit?: import('../../abilities/ability-def').SummonSpec['spirit'];
    /** The Monkey King: the person playing the monk moves him (otherwise he fights by himself). */
    steered?: boolean;
    ageS?: number;
    /** The shove its last poke is still giving (who, which way, seconds left). */
    push?: { targetId: string; x: number; y: number; leftS: number };
    /** Who it is after. */
    markId?: string;
    /** Gutrot's Half Dead minion: its settings. Its routine state lives in `ai` (`targetId` and the offset from it while it clings on, `bite` seconds to its next bite). */
    readonly crawl?: import('../../abilities/ability-def').SummonSpec['crawl'];
    ai?: {
      phase: string;
      t: number;
      n: number;
      hp: number;
      targetId?: string;
      offX?: number;
      offY?: number;
      bite?: number;
    };
    /** Where the Jade Monkey King was sent, whom he is to fight there, and seconds he still keeps to it (`everyS`: until he can be told again). */
  } | null = null;
  /** What a Gutrot minion (or Gutrot spitting acid) is doing, for its drawn pose: crouching to pounce, in the air, biting, or vomiting. */
  /** A pouncer's warning lane while it crouches: where the leap will end, and how far the crouch has run (0..1). Drawn only. */
  pounceLane: { toX: number; toY: number; k: number } | null = null;
  /** The direction a pouncing minion is flying in. */
  leapDir: { x: number; y: number } | null = null;
  minionPose: 'crouch' | 'leap' | 'bite' | 'vomit' | 'fling' | 'crawl' | 'gnaw' | null = null;
  /** Vomit Spill: seconds until he can spit again, and how long the spit pose still shows. */
  spitGapS = 0;
  spitPoseS = 0;
  /** Seconds left of reappearing after a teleport (the body fades back in). */
  appearS = 0;
  /** The whole length of the current reappearance (a teleport 0.3 s; a longer entrance). */
  appearTotalS = 0.3;
  /** Ink creatures: seconds since it rose from its pool, and its health last frame (to splash ink when it is hurt). */
  inkAgeS = 0;
  /** How far through its blow an ink beast was last frame (its strokes are drawn as the blow goes through). */
  inkBlowK = 1;
  inkHp: number | null = null;
  body: RigidBody | null = null;
  view: StickmanView | null = null;
  bars: FighterBars | null = null;
  /**
   * Where the fighter faces: a world unit vector, any direction (TD-045: in the 2.5D view fighters
   * turn freely; attacks, lunges, knockback, blocks and throws all go this way).
   */
  readonly aim = { x: 1, y: 0 };
  /** Which way the drawn figure looks on screen: +1 right, −1 left (follows `aim`). */
  facing: 1 | -1 = 1;

  /** Turn to face a world direction (ignored if it is zero). */
  faceToward(dx: number, dy: number): void {
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) return;
    this.aim.x = dx / len;
    this.aim.y = dy / len;
    // On screen, x grows with (x − y) in the 2.5D view.
    const sx = this.aim.x - this.aim.y;
    if (Math.abs(sx) > 1e-3) this.facing = sx > 0 ? 1 : -1;
  }
  hop: HopState = { heightM: 0, verticalSpeedMps: 0 };
  prevHop = 0;
  readonly prev = { x: 0, y: 0 };
  readonly curr = { x: 0, y: 0 };
  /** The move this step asked for (doors swing open for a firm push, REQ-ENV-13). */
  readonly moveIntent = { x: 0, y: 0 };
  /** Already slammed into a breakable wall during this knockback flight (one chip per flight). */
  wallSlammed = false;
  /** The object carried overhead (Phase 7), and how long the interact button has been held. */
  carrying: ArenaProp | null = null;
  /** Lifting what it just grabbed (owner, 12/11/2026): time left, and the whole lift's length. */
  liftS = 0;
  liftTotalS = 0;
  /** The carried object is being swung round by an ability (Spin Cycle): the usual hold point must not move it. */
  spinHold = false;
  /** Presentation: how far into the arms-up carry pose (0..1), and time left in a throw follow-through. */
  carryWeight = 0;
  /** 0..1 how far into the stalking crouch (Death Mark), and how brightly the eyes glow once it is charged. */
  stalkAmount = 0;
  /** Presentation (winged fighters): how far the hover has lifted it, and the wings' spread and beat. */
  hoverNow = 0;
  /** Shard Blade: his crystal swords last while `weaponLeftS` runs; their moveset has taken over his unarmed taps. */
  heldWeapon: 'blades' | 'spear' | 'longsword' | 'reapers' | null = null;
  /** Twin Chain Reapers: how far the chains have grown out of his gauntlets, 0..1 (drawing only). */
  reaperForm = 0;
  /** Presentation: a thrown weapon just caught on its way back (Sharp Boomerang) shows in the hand for `thrownCatchS` more seconds. */
  caughtItem: NonNullable<AbilityDef['castItem']> | null = null;
  thrownCatchS = 0;
  /** Presentation: how fully the Ink Spear has grown from the brush (0..1). */
  spearForm = 0;
  weaponLeftS = 0;
  /** Presentation: how fully grown his crystal weapon is (0..1), and which one. */
  weaponForm = 0;
  weaponKind: string | null = null;
  /** Presentation: the most seconds of Age Acceleration seen on it this time (to time the aging and the recovery). */
  agePeakS = 0;
  /** Held in a scream: it cannot walk toward the caster (the direction away from him is awayX/awayY) for leftS more seconds. */
  pinned: { awayX: number; awayY: number; leftS: number } | null = null;
  /** Presentation: seconds until the next temporal afterimage is left behind. */
  ghostS = 0;
  /** Presentation: the crimson glow along Kenshiro's blades (0..1). */
  focusNow = 0;
  wingSpreadNow = 0.3;
  wingFlapNow = 0;
  eyeGlowAmount = 0;
  /** Presentation: how much bigger it is drawn right now (eases to a buff's sizeFactor and back). */
  growth = 1;
  /** Presentation: how strongly magic glows on it (0..1), and how far a held staff follows a swing. */
  magicGlow = 0;
  staffSwing = 0;
  throwFollowS = 0;
  interactHoldS = 0;
  interactTracking = false;
  /** Time left flying from a heavy knockback (can smash doors). */
  knockFlightS = 0;
  readonly dodgeDir = { x: 0, y: 0 };
  /** Holding sprint (player only): runs faster while moving freely. */
  sprinting = false;
  /** Button 1 tap/hold tracking (player only). */
  meleeHoldS = 0;
  meleeTracking = false;
  /** AI attack timer (dummy only). */
  attackCooldownS = 0;
  /** The fighter AI driving this fighter when it is an AI opponent (created on first use). */
  brain: import('../../ai/fighter-brain').AiController | null = null;
  /** The AI's next waypoint round obstacles (null: the way is clear), and when it last planned. */
  aiRoute: { x: number; y: number } | null = null;
  aiRouteAgeS = Number.POSITIVE_INFINITY;
  /** AI: how long it has pushed against something without moving, and the sidestep that frees it. */
  aiStuckS = 0;
  /** When this AI fighter last hopped over furniture in its way (a hop is rationed: no random jumping at obstacles). */
  aiHurdleAtS = -99;
  /** How an AI aims its Fire Beam: delayed and slew-limited (B4). */
  readonly aiBeam = new BeamTracker();
  /** AI furniture throwing (B9): cooldown before another object, time spent heading for one, time held one. */
  aiPropCooldownS = 0;
  aiPropApproachS = 0;
  aiHeldS = 0;
  /** Who this AI is going for now (a fighter or one of the enemy's minions, B10) and for how long. */
  aiTargetId: string | null = null;
  aiTargetS = 0;
  aiLastPos: { x: number; y: number } | null = null;
  /** When the last unstick slide began (game seconds): a second one soon after means it is boxed in, so it heads for the target. */
  aiLastUnstickS = -10;
  /** Slides in a row that got nowhere: three in quick succession mean it is walled into a pocket (see `controlAi`). */
  aiBoxedCount = 0;
  aiUnstick: { x: number; y: number; leftS: number } | null = null;
  /** Smoothed presentation values. */
  tilt = 0;
  reactWeight = 0;
  /** Blows that dazed or felled this fighter, seconds since the last one, and the daze still to run when last drawn. */
  blows = 0;
  hurtAgeS = 0;
  hurtLeftS = 0;
  lastReaction: 'block' | 'flinch' | 'dash' | null = null;
  /** The Doorway strike under way: where its fist will come out (null once it has landed or with none running). */
  portalSpot: { x: number; y: number } | null = null;
  /** Seconds since this fighter's side won (the victory pose). */
  wonS = 0;
  jumps = 0;
  hits = 0;

  constructor(
    readonly name: string,
    def: FighterDef,
    readonly spawn: { readonly x: number; readonly y: number },
    readonly showStamina: boolean,
  ) {
    this.def = def;
    this.combatant = new Combatant(def.stats);
    this.wear(def);
  }

  /** Take on a fighter's moves, stance and abilities (its own at the start; a copy under Stolen Persona). Health and body stay its own. */
  wear(def: FighterDef): void {
    this.def = def;
    this.combo = new MoveController(def.moves, def.starters, seededRandom(this.name.length * 7919 + 17));
    const idle = def.animation.clips.Idle[0];
    this.idleStyle = idleStyleFor(idle?.kind === 'procedural' ? idle.id : undefined);
    this.animator = new StickmanAnimator(def.bones, this.idleStyle);
    this.caster = def.abilities ? new AbilityCaster(def.abilities) : null;
  }

  /** Draw it afresh after `wear` (the old drawing is removed). */
  redraw(actors: YSortLayer): void {
    if (this.view) {
      actors.remove(this.view.root);
      this.view.root.destroy({ children: true });
    }
    this.view = this.createView();
    this.view.setGrowth(this.growth);
    actors.add(this.view.root, 0);
  }

  /** The clip the Animation Profile assigns to a state (varied looks pick by `variant`). */
  clip(state: AnimationState, variant = 0): Clip {
    const list = this.def.animation.clips[state];
    return list[((variant % list.length) + list.length) % list.length]!;
  }

  /** A strike clip for a state (falls back to the safe strike if a profile mapped something else). */
  strikeClip(state: AnimationState, variant = 0): StrikeClip {
    const c = this.clip(state, variant);
    return c.kind === 'strike' ? c : SAFE_STRIKE;
  }

  get airborne(): boolean {
    return isAirborne(this.hop);
  }

  get x(): number {
    return this.curr.x;
  }

  get y(): number {
    return this.curr.y;
  }

  /** A fresh animation of this fighter's own stance and gait (the false images of an illusion). */
  createAnimator(): StickmanAnimator {
    return new StickmanAnimator(this.def.bones, this.idleStyle);
  }

  /** A new drawing of this fighter: its own, and the false images of an illusion. */
  createView(): StickmanView {
    return new StickmanView(
      this.def.bones,
      this.def.look,
      // Flame styles need the fire-effects capability; other styles (a brute's head, muscle) always show.
      this.def.effects.head === 'flame' && !this.def.capabilities.usesFireEffects
        ? 'round'
        : (this.def.effects.head ?? 'round'),
      (this.def.effects.body === 'flame' || this.def.effects.body === 'magma') && !this.def.capabilities.usesFireEffects
        ? 'solid'
        : (this.def.effects.body ?? 'solid'),
      this.def.sizeScale ?? 1,
      this.def.effects.held ?? null,
    );
  }

  attach(physics: PhysicsWorld, actors: YSortLayer, overlay: Container): void {
    this.physics = physics;
    this.body = physics.addCharacterBody({
      position: this.spawn,
      radiusM: this.def.body.footRadiusM,
      massKg: this.def.body.massKg,
    });
    this.view = this.createView();
    // Its animals and spirits are sent for now, so the first time it changes shape or calls one up the body is already here.
    for (const m of calledModels(this.def.abilities)) figureModel(m);
    actors.add(this.view.root, 0);
    this.bars = new FighterBars(this.showStamina);
    overlay.addChild(this.bars.node);
    this.placeAt(this.spawn);
  }

  /** Teleport to a spot at rest (spawn, respawn, Practice Zone). */
  placeAt(at: { x: number; y: number }): void {
    this.body?.setTranslation(at, true);
    this.body?.setLinvel({ x: 0, y: 0 }, true);
    Object.assign(this.prev, at);
    Object.assign(this.curr, at);
    this.knockFlightS = 0;
    this.driveVelocity = null;
    this.abilityLift = 0;
    this.riftVeiled = false;
    this.combatant.sheltered = false;
    if (this.body) this.physics?.setIntangible(this.body, false);
    this.hop = { heightM: 0, verticalSpeedMps: 0 };
    this.prevHop = 0;
    this.fallPeakM = 0;
    this.takeoffM = 0;
    this.landDip = null;
    this.landHoldS = 0;
    this.fallWeight = 0;
  }

  /** Back on its feet at full health where it started (KO respawn). */
  respawn(): void {
    this.combatant.reset();
    this.combo.interrupt();
    this.caster?.reset();
    this.koSounded = false;
    this.dustSounded = false;
    this.koByFire = false;
    this.lastDamager = null;
    this.finisher = undefined;
    this.finisherTimeS = 0;
    this.finisherSounded = false;
    this.finisherTint = null;
    // A finisher can shrink the body to a speck (Necro's void, Geargrind's overload); the size sync only runs when the
    // wanted size changes, so without this the respawned fighter stayed invisible.
    this.growth = 1;
    this.view?.setGrowth(1);
    this.view?.setStretch(1, 1);
    this.smokeS = 0;
    this.buff = null;
    this.combatant.damageTakenScale = 1;
    this.retaliationHits = 0;
    this.ultAttackS = 0;
    this.spitGapS = 0;
    this.spitPoseS = 0;
    if (!this.summon) this.minionPose = null;
    this.catchS = 0;
    this.caughtS = 0;
    this.counterPush = false;
    this.counterS = 0;
    this.catchPartner = null;
    if (this.view) {
      this.view.root.alpha = 1;
      this.view.burnAway = 0;
    }
    this.placeAt(this.spawn);
  }

  detach(): void {
    this.vanishRing?.destroy();
    this.vanishRing = null;
    this.view?.destroy();
    this.bars?.destroy();
    this.view = null;
    this.bars = null;
    this.body = null;
  }
}
