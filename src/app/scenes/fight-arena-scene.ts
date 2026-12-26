import { Container, Graphics, Rectangle, type Renderer } from 'pixi.js';
import type { AbilityHudState, CastBlock } from '../../abilities/ability-caster';
import type { AbilityPayload, BuffEffect, SummonSpec } from '../../abilities/ability-def';
import {
  ABILITY_SLOTS,
  type AbilityDef,
  type AbilitySlot,
  type Burn,
  leapForm,
  type MagicLook,
  type TossDelivery,
} from '../../abilities/ability-def';
import type { Parry, PrisonTrack } from '../../abilities/ability-world';
import { beastDeals, beastTakes } from '../../abilities/beast-traits';
import type { Beast } from '../../abilities/beast-world';
import { berserkOf } from '../../abilities/berserk';
import { believe, figureOf, type Illusion, type IllusionSnap } from '../../abilities/illusion';
import { applyLoadout, equippedIds, type Loadout, randomLoadout } from '../../abilities/loadout';
import { PYLON_LEAVE_S, type Pylon } from '../../abilities/pylon-world';
import { renameRifts } from '../../abilities/rift-world';
import { fieldLevel, isBody, isLure, parseShadeId, renameShades, type ShadeView } from '../../abilities/shade-world';
import { renameSeals } from '../../abilities/soul-seal-world';
import { renameWitch } from '../../abilities/witch-world';
import { AI_LEAD_S, aimPoint, type BrainView, FighterBrain, type Hazard } from '../../ai/fighter-brain';
import { shouldTargetGenerator, shouldTargetPylon } from '../../ai/generator-target';
import { timingOf } from '../../ai/move-timing';
import { NavGrid } from '../../ai/nav-grid';
import { PortalBrain } from '../../ai/portal-brain';
import { decideProp, PROP_SEEK_M } from '../../ai/prop-plan';
import { showmanship } from '../../ai/showmanship';
import { chooseTarget } from '../../ai/target-choice';
import {
  abilityPose,
  assaultPose,
  barragePose,
  batTempestPose,
  beybladePose,
  catchPose,
  caughtPose,
  counterPose,
  devourPose,
  gunSwapPose,
  infectionPose,
  jeratKneePose,
  judgementPose,
  kamawFlurryPose,
  minionPose,
  pushPose,
  repulsePose,
  shrugPose,
  spearGuardPose,
  spinPose,
  stalkPose,
  surfPose,
  swoopPose,
  swoopWind,
} from '../../animation/ability-poses';
import { smoothing } from '../../animation/animator';
import { bowDrawAt } from '../../animation/archer-poses';
import { type ArmName, armTo, shoulderOf } from '../../animation/arm-aim';
import { CARTWHEEL_TURN_S, CARTWHEEL_TURNS, cartwheelRoll } from '../../animation/cartwheel';
import { strikePose, turnAt } from '../../animation/clips';
import { LOOSE } from '../../animation/hands';
import { starThrowPose } from '../../animation/ninja-poses';
import { paintingPose } from '../../animation/painting-pose';
import {
  blockPose,
  carryPose,
  fallPose,
  jumpStretchPose,
  knockdownFrame,
  landingReachPose,
  landSquatPose,
  quickDodgePose,
  shadeDodgePose,
  slipDodgePose,
  throwPose,
  tuckPose,
} from '../../animation/reaction-poses';
import { dodgeManner, guardPose, hurtPose, riseFrame } from '../../animation/reaction-styles';
import {
  RIFT_KNEEL_S,
  riftBlockPose,
  riftDefeatPose,
  riftDodgePose,
  riftDownPose,
  riftFallPose,
  riftFlinchPose,
  riftLandPose,
  riftRisePose,
  riftVictoryPose,
} from '../../animation/rift-motion';
import { isRiftCast } from '../../animation/rift-poses';
import { blendPose, type Pose } from '../../animation/skeleton';
import { soundCasterPose } from '../../animation/sound-poses';
import { isWielded, wieldPose } from '../../animation/wield';
import { witchCasterPose } from '../../animation/witch-poses';
import { addArenaColliders } from '../../arenas/arena-colliders';
import { CameraShake } from '../../camera/camera-shake';
import { fitRectToView } from '../../camera/fit-view';
import { type CameraView, cameraScale, FollowCamera } from '../../camera/follow-camera';
import { DEFAULT_FRAMING, TOUCH_FRAMING } from '../../camera/framing';
import { ParkourCamera } from '../../camera/parkour-camera';
import { finalAttackSpeed, finalMaxSpeedMps, finalMeleeDamageFactor, finalPower } from '../../characters/final-stats';
import { BUILT_IN_LIBRARY, DEFAULT_CAST } from '../../characters/library';
import { type LoadedCharacter, loadCharacter } from '../../characters/load';
import { playableFighters } from '../../characters/roster';
import type { AudioProfile, CharacterLibrary } from '../../characters/schema';
import {
  type AttackDef,
  attackDuration,
  blowBox,
  blowTouches,
  capsuleTouchesRect,
  hitCapsule,
  touchReachM,
} from '../../combat/attacks';
import { clashFactor } from '../../combat/clash-model';
import {
  type Combatant,
  type CombatState,
  DEFENCE,
  type FallFacing,
  type HitOutcome,
  SHRUG_S,
  seededRandom,
} from '../../combat/combatant';
import { dodgeDirection, type IncomingShot } from '../../combat/dodge-direction';
import type { CombatEvent } from '../../combat/events';
import { toBoxFrame } from '../../core/oriented-rect';
import { CRYSTAL_LONGSWORD_MOVESET } from '../../data/abilities/crystal-longsword';
import { SHARD_BLADE_MOVESET } from '../../data/abilities/shard-blade';
import { asForm, brainDesignFor } from '../../data/ai/brains';
import { type Difficulty, difficultyFor } from '../../data/ai/difficulty';
import { type ArenaLayout, SQUAD_SPREAD_M } from '../../data/arenas/arena-layout';
import { formationStarts } from '../../data/arenas/formation';
import { ELECTRIC_STUN, electricStage } from '../../data/combat/electric-stun';
import { IMPACTS, type ImpactId, type ImpactProfile } from '../../data/combat/impacts';
import { capKnockVelocity, KNOCKBACK } from '../../data/combat/knockback';
import { THROWING } from '../../data/combat/throwing';
import {
  FINISHER_DELAY_S,
  FINISHER_MAX_S,
  FINISHER_MIN_S,
  finisherFor,
  soundOf,
  styleOf,
} from '../../data/finishers/finishers';
import { BOSS_AURA_COLOUR, BOSS_TRAITS, bossTraitsFor } from '../../data/modes/boss-rules';
import { TOURNAMENT_RULES } from '../../data/modes/tournament-rules';
import { CAR_EXPLOSION, footprint, type Material, PROP_KINDS } from '../../data/objects/props';
import { throwDamage, throwKnocksDown } from '../../data/objects/throw-damage';
import { CULL_MARGIN_PX } from '../../data/presentation/performance';
import type { ArenaProp, PropBlast, PropSnap } from '../../environment/arena-props';
import { ArenaProps, type PropState } from '../../environment/arena-props';
import { BreakableDoor, circleTouchesRect } from '../../environment/breakable-door';
import { BreakableWalls } from '../../environment/breakable-wall';
import { finisherFrame } from '../../finishers/finisher-fx';
import type { PlayerIntents } from '../../input/intents';
import type { HudFighter, HudMove, TopHudState } from '../../interface/top-hud';
import { weakestTwo } from '../../interface/weakest-two';
import { bossDef } from '../../modes/boss/boss';
import type { Rect } from '../../modes/hide-seek/house-types';
import type { CourseDef } from '../../modes/parkour/course';
import { type ParkourEvent, ParkourRun } from '../../modes/parkour/run';
import { DEFAULT_HORDE_TUNING, type HordeTuning } from '../../modes/survival/waves';
import { decideByScore, type SideRecord } from '../../modes/tournament/match-score';
import type { OnlineView } from '../../online/online-session';
import { easeToward, type FighterSnap, type FightSnapshot, roundSnap, SNAP_DISTANCE_M } from '../../online/snapshot';
import { firmHoldS, landingDip } from '../../physics/climbing';
import { canStartJump, SPRINT, stepHop, stepVelocity } from '../../physics/movement';
import { PARKOUR_MOVEMENT, stepJumpBuffer } from '../../physics/parkour-movement';
import { PhysicsWorld } from '../../physics/physics-world';
import { type AfterImage, AfterImages } from '../../rendering/after-images';
import { type ArenaView, buildArenaView } from '../../rendering/arena-view';
import { ROLL_ENDS_AT } from '../../rendering/beast-moves';
import { heldInJaws } from '../../rendering/beast-view';
import { tiltedPoint } from '../../rendering/body-anchor';
import { CAGE_MARGIN_M, CAGE_WALL_M } from '../../rendering/cage-view';
import { DebrisView } from '../../rendering/debris-view';
import { longPieceKey } from '../../rendering/depth-sort';
import type { WildAct } from '../../rendering/figure3d/wild-parts';
import { graphicsDetail } from '../../rendering/graphics-quality';
import { wipe } from '../../rendering/graphics-wipe';
import type { HammerState } from '../../rendering/hydraulic-arms';
import { BULKY_ALPHA, BULKY_SPAN_M, OcclusionFader } from '../../rendering/occlusion-fader';
import { PaintedScenery } from '../../rendering/painted-scenery';
import { ISO_C, ISO_T, iso, isoBounds, isoToWorld, screenSideToWorld } from '../../rendering/projection';
import { carAnimator, tallestPropM } from '../../rendering/prop-view';
import { AirBendFilter, SceneLight } from '../../rendering/scene-light';
import type { DodgeLook, StickmanView } from '../../rendering/stickman-view';
import { ViewCuller, type ViewRect } from '../../rendering/view-culler';
import { drawWallDamage } from '../../rendering/wall-damage';
import { BackWallDepth, type PropPiece, type WallRect } from '../../rendering/wall-occlusion';
import {
  AbilityVfx,
  type AbilityVfxInput,
  type AuraFx,
  type BurningThing,
  type ChargeFx,
  type DashTrailFx,
  type DustSource,
  type ImpactBurst,
  type LimbFlames,
} from '../../vfx/ability-vfx';
import { EFFECTS, type EffectDef } from '../../vfx/effects-library';
import { brushOnPage } from '../../vfx/ink-vfx';
import type { WardView } from '../../vfx/jade-vfx';
import type { ShadeScene } from '../../vfx/shade-vfx';
import type { RiftCircle, SkyOrb } from '../../vfx/sorcerer-vfx';
import type { ReaperView, WitchBody, WitchScene } from '../../vfx/witch-vfx';
import type { ArenaScene, Viewport } from './arena-scene';
import { BeastFrames } from './beast-frame';
import { fighterEffects } from './fighter-effects';
import { FighterEntity } from './fighter-entity';
import { IllusionImages } from './illusion-images';
import { INVISIBLE_TELL_M } from './invisible';
import { monkStance, seated, spiritLight } from './monk-frame';
import { riftBody, riftCasterPose } from './rift-view';
import { exploitFactor, massOf, SceneAbilities } from './scene-abilities';
import { type ClashBanner, type ClashHudState, SceneClash } from './scene-clash';
import { SceneClimbing } from './scene-climbing';
import { type HordeHudState, SceneHorde, SECOND_WIND, tuneZombie, ZOMBIE_CHARACTER } from './scene-horde';
import { shedPersona, stepPersona, wearPersona } from './scene-persona';
import { SceneSummons, SPIRIT_IN_S } from './scene-summons';
import { SceneTeams, type TeamHudState } from './scene-teams';
import { CLONE_SHADE, ShadeImages } from './shade-images';

/** Live player state for the debug overlay and browser tests. */
export interface PlayerState {
  x: number;
  y: number;
  speed: number;
  heightM: number;
  airborne: boolean;
  facing: 1 | -1;
  jumps: number;
  /** Current attack id, or null. */
  attack: string | null;
  /** 1–3 during the ground combo, 0 otherwise. */
  comboStep: number;
  /** Attacks that connected with something. */
  hits: number;
  hp: number;
  stamina: number;
  state: CombatState;
  /** Ability being cast (id), or null. */
  ability: string | null;
  /** Ultimate meter, 0..100. */
  meter: number;
  burning: boolean;
  /** Kind of object carried overhead (Phase 7), or null. */
  carrying: string | null;
  /** Still heaving the carried object up (heavier takes longer). */
  lifting: boolean;
  /** Seconds of blindness left (Soul Drain): the player's view darkens. */
  blindS: number;
  /** Seconds of that blindness that are a flash of light (Blinding Light): the view whites out. */
  glareS: number;
  /** Fighter id whose blind this is (the veil wears that fighter's colours), or null. */
  blindFrom: string | null;
  /** Seconds of ink left over the middle of the view (Ink Dragon). */
  splatS: number;
  /** Seconds of darkness left (an enemy's Hunting Frenzy): only a small circle round them shows. */
  darkS: number;
  /** How far the player can see in that darkness, metres (Infinity when not in the dark). */
  sightM: number;
  /** Zanei's veil over the eyes (seconds left, and how it was cast) and the gloom of his zone or realm (seconds left). */
  veilS: number;
  veil: { readonly blackS: number; readonly durationS: number };
  gloomK: number;
  /** 0 to 1: how far the arena has sunk for his own side during the second of darkness. */
  duskK: number;
  /** Seconds of the player's own Hunting Frenzy left, or while they stand in their own poison fog: night vision. */
  nightVisionS: number;
  /** Poison fog on the player (an enemy's Plague Bloom): above 0 while they stand in it. */
  fogS: number;
  /** Seconds of Curse of Decay left on the player. */
  decayS: number;
  /** The player's beam is pouring: the touch joystick aims it instead of moving. */
  beamAiming: boolean;
  /** What the contextual utility button does now: jump, pick up or throw. */
  utility: 'jump' | 'pickup' | 'throw';
  /** 1 = a dodge is ready, falling to 0 just after one (weight-based cooldown). */
  dodgeReady: number;
}

export interface DummyState {
  x: number;
  y: number;
  speed: number;
  knockedBack: boolean;
  hp: number;
  state: CombatState;
  attack: string | null;
  burning: boolean;
  /** Seconds on the floor (fall animation); 0 when standing. */
  downTimeS: number;
  /** 0..1 through getting up. */
  getUpProgress: number;
}

/** Live camera state for the debug overlay and browser tests. */
export interface CameraState extends CameraView {
  trauma: number;
  shakeOffset: number;
  zoom: number;
}

export interface DoorState {
  id: string;
  broken: boolean;
  brokenBy: string | null;
  /** Swung open by someone walking through (REQ-ENV-13). */
  open: boolean;
}

/** Parkour wall kick: how near a wall's side the feet must be, and how far below its top the body can be, metres. */
/** The longest one ultimate keeps a fallen enemy down, seconds. */
/** Pieces further than this from a figure's feet cannot overlap it badly, so they never move its depth, metres. */
const DEPTH_NEAR_M = 3;
/** Half the width of a figure measured along x − y, which is what runs left to right on screen, metres. */
const FIGURE_HALF_ACROSS_M = 0.6;
export const ULT_HOLD_MAX_S = 8;

const WALL_KICK_REACH_M = 0.4;
const WALL_KICK_BAND_M = 0.6;
/** Online: how fast the opponent works off a gap to the server's copy (per second; about half of it goes in 50 ms, one server tick). */
/** How long a shape taken on from this screen's own presses is trusted against a snapshot that does not have it yet, seconds. */
const FORM_TRUST_S = 0.5;
/** Whoever a crocodile holds is no further from it than this, metres. */
const HELD_WITHIN_M = 2.6;
const OPPONENT_CORRECT_RATE = 14;
/** Starting an attack turns toward an opponent within this distance (soft lock, TD-016). */
const SOFT_LOCK_M = 2.8;
/** A stick or key push past this steers the dodge; anything smaller is no direction at all. */
const DODGE_STEER_MIN = 0.2;
/** A fighter knocked into a breakable wall chips it by this much per unit of slam (mass × speed). */
const WALL_SLAM_PER_STRENGTH = 0.1;
/** The monk's spirits by the number the snapshot gives them, and how much of a gap to the server's copy one snapshot closes. */
const SPIRITS = ['jade-monkey', 'jade-guardian'];
const SPIRIT_EASE = 0.3;

/** What a snapshot says of the jade bubble: its health, or nothing while there is none. */
function wardSnap(f: FighterEntity): Partial<Pick<FighterSnap, 'wd'>> {
  const w = f.combatant.ward;
  return w?.up ? { wd: Math.ceil(w.hp) } : {};
}

/** The king has four abilities of his own and one button of his takes the player back to the monk, so his last is on the ultimate's button. */
const kingSlot = (slot: AbilitySlot): AbilitySlot => (slot === 'ult' ? 'a4' : slot);

/** Hits closer together than this are one steady stream (a beam's ticks). */
const STEADY_FLASH_S = 0.25;
/** A burning object thrown by a fire fighter sets whoever it hits alight (TD-047). */
const THROWN_FIRE_BURN = { dps: 12, durationS: 2 } as const;
const KNOCK_FLIGHT_S = KNOCKBACK.flightS;
const KNOCK_FLIGHT_DECEL = KNOCKBACK.flightDecelMps2;
const HEAVY_KNOCKBACK_MPS = KNOCKBACK.heavyMps;
const SETTLE_DECEL = KNOCKBACK.settleDecelMps2;
/** Durability a knocked-back body takes off a prop it crashes into, per unit of mass × speed. */
/**
 * Melee against furniture and walls (owner, 13/11/2026 damage balance): fighter damage from taps and
 * heavies was cut to roughly 0.6x so fights last longer, but objects keep their old feel (a jab
 * shoves a chair, jab then hook breaks it, a table takes two combos), so melee hits objects this
 * much harder than its fighter damage.
 */
export const MELEE_OBJECT_DAMAGE_SCALE = 1.7;
const KNOCK_PROP_DAMAGE = 0.1;
const HITSTOP_HEAVY_S = 0.09;
/** The final blow freezes longer: a cinematic beat before the faint. */
const HITSTOP_KO_S = 0.18;
/** A striker's little bounce back off a landed blow, seconds. */
const RECOIL_BOUNCE_S = 0.14;
/** KO: lie still, then dissolve into dust over this window (seconds after the KO), then respawn. */
const KO_DISSOLVE_FROM_S = 1.0;
/** A minion whose time ran out fades away over this long. */
const MINION_FADE_S = 0.8;
/** Landed hits this close together (seconds) count as one combo (PRS-4). */
const COMBO_WINDOW_S = 1.0;
/** Only wind-ups at least this long (seconds) play the charge-up sound; quick casts would just buzz. */
const CHARGE_SOUND_MIN_S = 0.3;

/** A whiff calls out MISS only if an opponent stood this close (metres). */
const MISS_CALLOUT_RANGE_M = 2.4;
/** The guard's shield flares this long after it takes a blow (PRS-5). */
const SHIELD_FLARE_S = 0.35;
/** How long the catcher's counter swing shows (Unbreakable Instinct), seconds. */
const COUNTER_SWING_S = 0.4;
/** Unbreakable Instinct: how fast the caught fighter is pulled onto the catcher's hand, and how much of the catcher's arm reach the counter punches stand at. */
const CATCH_DRAW_MPS = 9;
const CATCH_STRIKE_REACH = 0.9;
/** A body burned by fire chars to this before it crumbles to ash. */
const CHARCOAL = 0x2a1c14;
/** Every fighter killed by fire crumbles into embers and ash (Effects library id). */
const FIRE_DEATH_EFFECT = 'ember-ash';
/** Smoke keeps rising this long after a burn goes out. */
const BURN_SMOKE_S = 1.2;
const KO_DISSOLVE_S = 1.6;
type AudioKey = Exclude<keyof AudioProfile, 'id' | 'voice'>;

const colourOf = (hex: string): number => Number.parseInt(hex.replace('#', ''), 16);

/** The non-elemental version of an effect (no embers or scorch) for fighters without elemental effects. */
function withoutElements(e: EffectDef): EffectDef {
  return { sparks: e.sparks, ring: e.ring, shards: e.shards, splash: e.splash, mist: e.mist };
}

/** Crack lines drawn over a weakened wall block (deterministic per section, deeper at level 2). */
/** A world point that sits `side` metres beside (x, y) on screen, `z` up: effects on a billboarded fighter. */
function besideOnScreen(x: number, y: number, side: number, z: number): { x: number; y: number; z: number } {
  const o = screenSideToWorld(side);
  return { x: x + o.x, y: y + o.y, z };
}

/** An impact profile's sparks and ring as a VFX burst. */
function burstFromProfile(x: number, y: number, dir: { x: number; y: number }, p: ImpactProfile): ImpactBurst {
  return { x, y, dir, sparks: p.sparks, speedMps: p.sparkSpeedMps, colour: p.sparkColour, burstM: p.burstM };
}

/** Phase shape for a Punch Clash exchange beat (the clip is scaled to fit the beat). */
/** The AI's walking map: cell size, clearance round walls and furniture, refresh period (REQ-AI-5). */
const NAV_CELL_M = 0.5;
const NAV_CLEARANCE_M = 0.3;
const LEAP_CLEARANCE_M = 0.55;
/**
 * Hits are refused when a wall stands between the two fighters within this distance, metres (owner, 17/12/2026: it was 4.5 m, so a wide ability such as a
 * smash ring, a whirl or a falling-light circle still reached a fighter on the far side of a wall; it now covers the widest area ability, 7.5 m, with margin).
 * Beyond it only shots count, and the walls stop those as they fly.
 */
const WALL_BLOCKS_HITS_WITHIN_M = 9;
const NAV_REFRESH_S = 2;
/** How often an AI re-plans its route to the target. */
const AI_ROUTE_EVERY_S = 0.4;
/** How far apart the fighters stand, facing each other, when READY... FIGHT! begins (metres). */
const FIGHT_START_GAP_M = 7.5;
/** Seconds between the deciding KO and the result (the fall and dust play out). */
const MATCH_END_PAUSE_S = 2.5;

/** What the fallback score needs from one side of a match (T1). */
function newTally(): { damage: number; hits: number; knockdowns: number; firstHitS: number | null } {
  return { damage: 0, hits: 0, knockdowns: 0, firstHitS: null };
}
/** A 3 vs 3 fight has three fighters a side: a longer clock. */
const TEAM_TIME_LIMIT_S = 300;
/** 2 vs 2: the floor ring colours that tell the sides apart. */
const TEAM_RING_BLUE = 0x3b82f6;
const TEAM_RING_RED = 0xef4444;
/** Your own fighter in a team fight: gold, so it is never mistaken for an ally (blue) or a foe (red). */
const TEAM_OWN_GOLD = 0xffd23f;
/** 2 vs 2: how far each side's second fighter starts from the first (m). */
/** Ability slots the fighter AI may use, in order. */
const AI_SLOTS = ['a1', 'a2', 'a3', 'a4', 'ult'] as const;
/** A computer-controlled caster swaps places within its illusion about this often a second (TD-374). */
const AI_SWAP_PER_S = 0.35;

/** The illusions for the online snapshot, naming fighters by fight seat. */
function illusionSnaps(illusions: readonly Illusion[], seats: readonly FighterEntity[]): IllusionSnap[] {
  const seat = (name: string) => seats.findIndex((f) => f.name === name);
  const cm = (v: number) => Math.round(v * 100) / 100;
  return illusions.map((i) => ({
    c: seat(i.casterId),
    left: cm(i.leftS),
    dur: i.durationS,
    n: i.swaps,
    found: i.found.map(seat),
    d: i.figures.map((d) => [d.id, d.x, d.y, d.vx, d.vy, d.dx, d.dy, d.goneS ?? -1].map(cm)),
  }));
}
const NO_FIGURES: readonly never[] = [];
/** An illusion's image: its footprint, and the tallest furniture it jumps rather than goes round, metres. */
const IMAGE_RADIUS_M = 0.3;
const IMAGE_JUMP_M = 1.2;
/** How strongly a figure is drawn for the caster's own side, who are meant to tell it from him; and a caster found out, to those who did not find him. */
const OWN_IMAGE_ALPHA = 0.55;
const FOUND_ALPHA = 0.45;
const GROUND = { airborne: false, falling: false, forward: false } as const;
const CLASH_BEAT_TIMING = { windupS: 0.06, activeS: 0.07, recoveryS: 0.17 } as const;
/** Sound for a prop being hit or breaking, by material (src/audio recipes). */
const PROP_SOUNDS: Partial<Record<Material, { hit: string; break: string }>> = {
  wood: { hit: 'hit-wood', break: 'break-wood' },
  metal: { hit: 'hit-metal', break: 'break-metal' },
  glass: { hit: 'hit-plastic', break: 'break-glass' },
  plastic: { hit: 'hit-plastic', break: 'break-plastic' },
  ceramic: { hit: 'hit-plastic', break: 'break-glass' },
  fabric: { hit: 'hit-soft', break: 'break-soft' },
  plant: { hit: 'hit-soft', break: 'break-soft' },
};
/** How fast WASD slides the ultimate's landing spot while aiming, m/s. */
/** How long after its last strike a sword stays drawn. */
const SHEATH_AFTER_S = 0.9;
/** Target speed under WASD or the joystick when an ability's data sets none (Inferno's leap, owner 11/11/2026). */
const DEFAULT_AIM_SPEED_MPS = 7;
/** Going faster than this, a fighter counts as on the move (the eagle's wing). */
const BEAST_MOVING_MPS = 1;
/** An AI pushing without moving this long (s) is stuck; it then slides aside for AI_UNSTICK_S. */
const AI_STUCK_S = 0.35;
/** An AI fighter hops furniture only when it is really held up by it for this long, and at most this often (owner, 13/12/2026: no random jumping at obstacles). */
const AI_HURDLE_BLOCKED_S = 0.15;
const AI_HURDLE_GAP_S = 1.5;
const AI_UNSTICK_S = 0.7;
/** The player locks on to an opponent in sight within this range (owner, 12/11/2026). */
const TARGET_LOCK_SIGHT_M = 14;
/**
 * The fight countdown's timeline (owner, 13/11/2026: "3, 2, 1, FIGHT", no READY; 13/12/2026: equal one-second steps and a half-second hold), in seconds
 * of game time. It is the only clock: the words on screen and the voice are both started from its phases, online it is the server's clock, and combat
 * unlocks `COUNTDOWN_HOLD_S` after FIGHT appears.
 */
const COUNTDOWN_LEAD_S = 0.3;
export const COUNTDOWN_STEP_S = 1;
export const COUNTDOWN_HOLD_S = 0.5;
/** During the countdown a human fighter may warm up, walking only, within this radius (metres) of where the countdown found them (owner, 17/12/2026). */
export const WARMUP_RADIUS_M = 2.2;
/** The least clear floor between two warm-up circles, metres (owner, 17/12/2026: the circles keep their distance). */
export const WARMUP_GAP_M = 0.5;
/** How long the circles take to dissolve once combat is on, seconds. */
export const WARMUP_FADE_S = 0.45;
/** The circles' slow pulse while the count runs. */
const warmupGlow = (t: number): number => 0.55 + 0.25 * Math.sin(t * 5);
export const FIGHT_INTRO = {
  threeAtS: COUNTDOWN_LEAD_S,
  twoAtS: COUNTDOWN_LEAD_S + COUNTDOWN_STEP_S,
  oneAtS: COUNTDOWN_LEAD_S + 2 * COUNTDOWN_STEP_S,
  fightAtS: COUNTDOWN_LEAD_S + 3 * COUNTDOWN_STEP_S,
  combatAtS: COUNTDOWN_LEAD_S + 3 * COUNTDOWN_STEP_S + COUNTDOWN_HOLD_S,
} as const;
/** A phase of the fight countdown, for the presentation. */
export type IntroPhase = 'lead-in' | 'three' | 'two' | 'one' | 'fight';
/** Standing relaxed after this long without fighting (owner, 12/11/2026). */
const RELAX_AFTER_S = 3;
/** Approximate height of a fighter's head top above its feet (for bars and callouts). */
const HEAD_TOP_M = 1.75;
/** Props that are walls in all but name: the shared wall-occlusion rules apply to them. */
const WALL_LIKE_PROPS: ReadonlySet<string> = new Set(['cubicle-panel', 'glass-partition']);

/** After a teleport the body fades back in over this long, seconds. */
/** Ink creatures: the particle colours of their ink, and how long they take to rise out of the floor. */
const INK_SPLASH = [0x050505, 0x0c0c0c, 0x181817];
const INK_RISE_S = 0.6;
const DRAIN_FALLBACK = { deep: 0x1e1e23, hot: 0x6f6f78, bright: 0xc4c4cc, core: 0xff6a58 };
const isInkCreature = (f: FighterEntity): boolean =>
  f.summon !== null && (f.def.effects.body === 'inkbeast' || f.def.effects.body === 'inkclone');
const TELEPORT_APPEAR_S = 0.3;
/** The top of a fighter's head over its feet (big fighters are drawn bigger: rig.scale). */
const headTop = (f: FighterEntity): number => HEAD_TOP_M * (f.def.sizeScale ?? 1);

/** A loaded character with its ability loadout applied (the equipped four of the five). */
function withLoadout(c: LoadedCharacter, loadout: Loadout | undefined): LoadedCharacter {
  if (!loadout || !c.def.abilities) return c;
  return { ...c, def: { ...c.def, abilities: applyLoadout(c.def.abilities, loadout) } };
}

/** Which ability is on which button. */
const kitIds = (def: LoadedCharacter['def']): string => (def.abilities ? equippedIds(def.abilities).join() : '');

/** How a moment left behind by Chronos's time is coloured: his blue in the shadows, his gold in the light. */
const TIME_IMAGE = { style: 'time', dark: 0x0b2a5a, light: 0xffd36a } as const;

/**
 * Plays any arena layout (training yard, office, ...): the player and the
 * training dummy (two FighterEntities on one combat engine), props,
 * breakable doors and the framing camera. Owns and frees its physics world
 * and display objects.
 */
export class FightArenaScene implements ArenaScene {
  readonly name: string;
  physics: PhysicsWorld | null = null;
  camera: FollowCamera | null = null;
  cameraState: CameraState | null = null;
  doors: BreakableDoor[] = [];
  /** Furniture that moves or breaks when hit (owner, 11/11/2026). */
  props: ArenaProps | null = null;
  /** Standing on furniture, ledge grabs and fall damage (owner, 12/11/2026). */
  private climbing: SceneClimbing | null = null;
  private readonly parkourCamera = new ParkourCamera();
  private debrisView: DebrisView | null = null;
  /** Breakable interior wall sections (owner, 11/11/2026). */
  walls: BreakableWalls | null = null;
  /** Cracks already drawn per wall section (0, 1 or 2 levels). */
  /** Visible damage per breakable wall section (index): how worn and how scorched, and its overlays. */
  private readonly wallDamage = new Map<number, { damage: number; scorch: number; overlays: Graphics[] }>();
  /** The shared ability framework in this arena (Phase 6). */
  abilities: SceneAbilities | null = null;
  private vfx: AbilityVfx | null = null;
  /** Fades walls and tall props that stand in front of a fighter (owner, 11/11/2026). */
  occlusion: OcclusionFader | null = null;
  private readonly backWalls = new BackWallDepth();
  private wallPieces: { node: Container; rect: WallRect }[] = [];
  /** Zombie Survival's wave runner, or null in every other mode. */
  readonly horde: SceneHorde | null = null;
  /** Share of maximum health the player gets back between zombie waves (Difficulty). */
  private hordeWind = SECOND_WIND;
  /** Parkour's run (clock, checkpoints, falls), or null in every other mode. */
  readonly course: ParkourRun | null = null;
  /** Parkour events (checkpoint, fall, finish) waiting for the HUD and sounds. */
  private readonly courseEvents: ParkourEvent[] = [];
  /** A solo mode (Zombie Survival, Parkour): the opponent slot is parked and the player is alone with the mode's own enemies. */
  private get solo(): boolean {
    return this.horde !== null || this.course !== null;
  }
  /** A match that ends (Tournament mode), or null for open practice. */
  readonly match: { readonly spectate: boolean } | null;
  /** The match's result once decided: who won and when (simulation time). */
  matchResult: { winner: 'player' | 'opponent'; atS: number; by: 'ko' | 'time' } | null = null;
  /** Called once, a moment after the match is decided (so the KO plays out). */
  onMatchEnd: ((winner: 'player' | 'opponent') => void) | null = null;
  private matchEndSent = false;
  /** Seconds of combat so far: the match clock, which starts when the intro ends (T1). */
  private combatS = 0;
  /** Overtime has begun (T1): damage ramps up, the AI engages and nothing heals. */
  private overtimeOn = false;
  /** Called once when overtime starts, for the banner. */
  onOvertime: (() => void) | null = null;
  /** Per-side numbers for the deterministic fallback score (T1). */
  private readonly tally = { player: newTally(), opponent: newTally() };
  /** How the AI opponents play (owner, 13/11/2026; REQ-AI-4). */
  readonly difficulty: Difficulty;
  private nav: NavGrid | null = null;
  /** The walking map of something that leaps small furniture and has a broad body (the Ancient Bison); built when first asked for. */
  private leapNav: NavGrid | null = null;
  private leapNavBuiltAtS = 0;
  /** Fight time when the walking map was last rebuilt. */
  private navBuiltAtS = 0;
  /** Desk items that fell to the floor and now depth-sort as floor objects. */
  private readonly grounded = new Set<number>();
  /** Practice option: the dummy jabs back when you are close (REQ-MOD-5). */
  dummyAttacks = false;
  /** Open Zone moving dummy (owner, 02/12/2026): the training dummy walks around the arena and fights back like a sparring partner. */
  dummyActive = false;
  /** The moving dummy's wander: where it drifts and for how long. */
  private dummyWander = {
    leftS: 0,
    x: 0,
    y: 0,
    strafe: 1,
    /** Where its last hop began, and until when it goes round things instead of over them. */
    hopFrom: null as { x: number; y: number } | null,
    walkUntilS: 0,
  };
  /** Open Zone Fight Back: when false an AI fighter never starts an attack on the player (spec 7.6). */
  fightBack = true;
  /** The second human of an online fight (TD-188), or null. */
  private readonly humanOpponent: PlayerIntents | null;
  /** Online 2 vs 2: the other humans standing as the squad's partner and second foe (the AI plays them otherwise). */
  private readonly humanSquad: { ally?: PlayerIntents; foe?: PlayerIntents } | null;
  private readonly humanCrowd: readonly (PlayerIntents | undefined)[] | null;
  /** The fighter each side has in the arena (in 3 vs 3 it changes with every tag). */
  playerFighter: FighterEntity;
  dummyFighter: FighterEntity;
  /** 3 vs 3: both teams, their benches and tags (null in a one-on-one fight). */
  readonly teams: SceneTeams | null = null;
  /**
   * 2 vs 2 (owner, 30/11/2026): all four fighters in the arena at once. The player and `dummyFighter` are the first of each side; the partner
   * and the second foe are AI fighters on the same engine. Empty in every other fight (Tag Team 3v3 is a separate mode).
   */
  readonly squad: FighterEntity[] = [];
  private readonly events: CombatEvent[] = [];
  /** Kamaw's chained sickle: where its blade is while it is out (thrown, embedded or hooked), and blades being reeled back in. */
  private sickleOut = new Map<string, { x: number; y: number }>();
  /** How long each tether was when it began (the scarves shorten as he is slung along it). */
  private readonly tetherStart = new Map<string, number>();
  private readonly sickleReturn = new Map<
    string,
    { x: number; y: number; t: number; palette: MagicLook['palette']; scarf: boolean }
  >();
  /** Contacts this frame, for sparks and bursts (presentation). */
  private readonly impacts: ImpactBurst[] = [];
  /** Limb flames and aura embers this frame (filled while drawing fighters). */
  private readonly frameFlames: LimbFlames[] = [];
  /** KO dust to release this frame (filled while drawing fighters, used by the VFX). */
  private readonly frameDust: DustSource[] = [];
  /** Flames burning on bodies this frame (a fighter burning away to ash). */
  private readonly frameBurning: BurningThing[] = [];
  private readonly frameSmoke: { x: number; y: number; z: number; count: number }[] = [];
  /** Strongest limb flame drawn last frame (0 = none): Effects Profile trails (tests, debug hook). */
  limbFlameStrength = 0;
  /** Knocked-back fighters that hit a wall (tests and the debug hook). */
  wallHits = 0;
  /** Sounds waiting to be played by the sound board (with loudness). */
  private readonly sounds: { id: string; gain: number }[] = [];
  /** Simulation time (hit-stop excluded), seconds. */
  private simTimeS = 0;
  /** The name of the player's last attack or ability (top HUD). */
  private lastActionName: string | null = null;
  private lastActionKey: string | null = null;
  private showcases = 0;
  /** The Punch Clash (owner, 11/11/2026). */
  readonly clashes: SceneClash;
  private readonly shake = new CameraShake();
  private readonly rng = seededRandom(1234);
  private randomAiLoadouts = false;

  /** The four abilities a computer fighter brings (owner, 18/12/2026): drawn at random from its five when the fight asks for it, else the standard four. */
  private aiLoadout(id: string): Loadout | undefined {
    const kit = this.randomAiLoadouts ? loadCharacter(id, this.library).def.abilities : undefined;
    return kit ? randomLoadout(kit, this.rng) : undefined;
  }
  private hitstopS = 0;
  /** Where the player is aiming the leaping ultimate, while aiming (else null). */
  private ultAimPoint: { x: number; y: number } | null = null;
  /** The slot whose leap is being aimed (the ultimate, or a normal ability such as Eruption, B13). */
  private leapSlot: AbilitySlot = 'ult';
  /** The pointer's move count when the aim last followed it (a hover only steers when it moves). */
  private aimPrepT = 0;
  /** Why the player's last ability press did not cast (HUD feedback), or null. */
  lastAbilityBlock: CastBlock | null = null;
  private view: ArenaView | null = null;
  /** Skips drawing arena objects that are off screen (TD-370). */
  private culler: ViewCuller | null = null;
  private scenery: PaintedScenery | null = null;
  /** The light over the whole view (TD-416). */
  private sceneLight: SceneLight | null = null;
  private airBend: AirBendFilter | null = null;
  private readonly cullRect: ViewRect = { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  private overlay: Container | null = null;
  private warmupRing: Graphics | null = null;
  /** The circles dissolving from the FIGHT call on (null until then; kept, spent, until the next countdown). */
  private warmupFade: { leftS: number; rings: { a: { x: number; y: number }; r: number }[] } | null = null;
  /** Validation reports for the fighters in this scene (shown when a character fell back). */
  readonly characters: { readonly player: LoadedCharacter; readonly opponent: LoadedCharacter };
  /** Where this fight's characters come from (summons load from it too). */
  private readonly library: CharacterLibrary | undefined;
  /** Presentation-only randomness (sound and effect variations), separate from combat rolls. */
  private readonly fxRng = seededRandom(98765);

  constructor(
    readonly arena: ArenaLayout,
    private readonly parent: Container,
    private intents: PlayerIntents,
    private readonly viewport: Viewport,
    /** Show the whole arena at once (layout review, `?overview`), instead of the follow camera. */
    private readonly overview = false,
    /** Which characters fight (Character Definition ids, TD-039) and where their data comes from. */
    cast: {
      player?: string;
      opponent?: string;
      library?: CharacterLibrary;
      difficulty?: string;
      /** Open Zone: false = AI fighters never start an attack on the player (they still move). Default true. */
      fightBack?: boolean;
      dummyActive?: boolean;
      /** Computer fighters draw their own four of the five abilities at random (owner, 18/12/2026) instead of the standard four. Off for the tutorial and online fights. */
      randomAiLoadouts?: boolean;
      /** Which four of the five abilities each side equips (master plan B13); absent = the standard four. */
      loadouts?: {
        player?: Loadout;
        opponent?: Loadout;
        ally?: Loadout;
        foe?: Loadout;
        /** 3 vs 3: the player's own team in `teams.player` order (the first is `player`), each with the loadout they equipped. */
        team?: readonly (Loadout | undefined)[];
      };
      /** A match that ends (Tournament): no respawns, a time limit; `spectate` has the AI play both sides. */
      match?: { spectate: boolean };
      /**
       * Zombie Survival (owner, 09/12/2026): waves of zombies hunt the player in this arena. The opponent slot is parked (nobody to fight but the horde), nobody gets back up,
       * and `scale` (from the difficulty) sets how many zombies come.
       */
      horde?: {
        scale: number /** Waves to clear, or null for Endless (default 10). */;
        finalWave?: number | null;
        /** Difficulty tuning of the zombies and the breather between waves (defaults to Normal). */
        tuning?: HordeTuning;
      };
      /** Parkour (owner, 09/12/2026): a course of platforms over a pit; the same parking, no respawns, and a falling player goes back to the last checkpoint. */
      course?: CourseDef;
      /**
       * 3 vs 3, tag team (owner, 13/11/2026): each side's three fighters, the first starting. Needs
       * `match` (the fight ends when one team is down).
       */
      teams?: { player: readonly string[]; opponent: readonly string[] };
      /**
       * Boss Battle (owner, 17/12/2026): the opponent fights as a boss (larger, red aura, slower, tougher, longer cooldowns); its own definition is untouched.
       * Owner, 18/12/2026: `'player'` makes the player the boss (against one or two heroes), `'both'` is a boss against a boss; `true` is the opponent.
       */
      boss?: boolean | 'player' | 'both';
      /** 2 vs 2: the player's AI partner and the opponents' second fighter (needs `match`). */
      squad?: {
        /** Absent when the player is a boss facing two heroes alone. */
        ally?: string;
        /** The opponents' second fighter; absent in a 2 vs 1 Boss Battle (the player and an AI ally against the boss alone). */
        foe?: string;
        /**
         * 4 vs 4 (owner, 17/12/2026): more fighters for each side beyond the pair (two more allies and two more foes make four a side). They are AI
         * fighters like the pair, in the same `squad` list after them, set down in a line across each side's start.
         */
        more?: { allies: readonly string[]; foes: readonly string[] };
      };
      /**
       * Online (TD-188): a second human plays the opponent, through the same player controls on these intents (the server feeds them from the
       * network). Without it the opponent is the AI or the training dummy, as before.
       */
      humanOpponent?: PlayerIntents;
      /** Online 2 vs 2 (needs `squad` and `match`): humans play the partner and the second foe through these intents too. */
      humanSquad?: { ally?: PlayerIntents; foe?: PlayerIntents };
      /** Online 4 vs 4: the other seven players' controls in `remoteSeats` order (your three teammates, then the four foes); an entry is absent for a seat the AI plays. */
      humanCrowd?: readonly (PlayerIntents | undefined)[];
    } = {},
  ) {
    this.name = arena.id;
    this.humanOpponent = cast.humanOpponent ?? null;
    this.humanSquad = cast.squad && cast.match ? (cast.humanSquad ?? null) : null;
    this.humanCrowd = cast.squad?.more && cast.match ? (cast.humanCrowd ?? null) : null;
    this.match = cast.match ?? null;
    this.shake.calm = cast.squad !== undefined && this.match !== null;
    this.bossSides = {
      player: cast.boss === 'player' || cast.boss === 'both',
      opponent: cast.boss === true || cast.boss === 'both',
    };
    if (cast.course) this.course = new ParkourRun(cast.course);
    this.difficulty = difficultyFor(cast.difficulty);
    this.fightBack = cast.fightBack !== false;
    this.dummyActive = cast.dummyActive === true;
    this.library = cast.library;
    this.randomAiLoadouts = cast.randomAiLoadouts === true;
    const plainPlayer = withLoadout(
      loadCharacter(cast.player ?? DEFAULT_CAST.player, cast.library),
      cast.loadouts?.player,
    );
    // A boss's health grows with the number of fighters it faces (BossTraits.extraFoeHealth).
    const foesOfPlayer = 1 + (cast.squad?.foe ? 1 : 0);
    const foesOfOpponent = 1 + (cast.squad?.ally ? 1 : 0);
    const player = this.bossSides.player
      ? { ...plainPlayer, def: bossDef(plainPlayer.def, undefined, foesOfPlayer) }
      : plainPlayer;
    const plainOpponent = withLoadout(
      loadCharacter(cast.opponent ?? DEFAULT_CAST.opponent, cast.library),
      cast.loadouts?.opponent ?? this.aiLoadout(cast.opponent ?? DEFAULT_CAST.opponent),
    );
    const opponent = this.bossSides.opponent
      ? { ...plainOpponent, def: bossDef(plainOpponent.def, undefined, foesOfOpponent) }
      : plainOpponent;
    this.characters = { player, opponent };
    // 2 vs 2 shows health only (no stamina strip over the player's head, none in the top HUD).
    // An arena may give four fixed starts for 2 vs 2 (the expanded Office); otherwise the pair stand beside the usual two.
    const crowd = cast.squad?.more && this.match ? cast.squad.more : null;
    const crowdStarts = crowd
      ? (arena.crowdStarts ?? formationStarts(arena, 1 + 1 + crowd.allies.length, 1 + 1 + crowd.foes.length))
      : null;
    const squadStarts =
      cast.squad && this.match
        ? crowdStarts
          ? {
              player: crowdStarts.left[0]!,
              ally: crowdStarts.left[1]!,
              foe: crowdStarts.right[0]!,
              foe2: crowdStarts.right[1]!,
            }
          : arena.squadStarts
        : undefined;
    this.squadStarts = squadStarts !== undefined;
    this.playerFighter = new FighterEntity(
      'player',
      player.def,
      squadStarts?.player ?? arena.playerStart,
      !(cast.squad && this.match),
    );
    this.dummyFighter = new FighterEntity('dummy', opponent.def, squadStarts?.foe ?? arena.dummyStart, false);
    this.dummyFighter.team = 'opponent';
    const hordeTuning = cast.horde?.tuning ?? DEFAULT_HORDE_TUNING;
    this.hordeWind = hordeTuning.secondWind;
    this.horde = cast.horde
      ? new SceneHorde(
          {
            player: this.playerFighter,
            spawn: (kind, at) =>
              this.summons.spawnHunter(this.dummyFighter, ZOMBIE_CHARACTER[kind], at, (def) =>
                tuneZombie(def, hordeTuning),
              ),
            isFree: (at, r) => (this.physics?.isFree(at, r) ?? false) && this.onFloor(at, r),
            arenaSize: () => ({ w: this.arena.widthM, h: this.arena.heightM }),
            random: () => this.rng(),
            onScreen: (at) => this.onScreen(at),
            secondWind: () => this.secondWind(),
          },
          cast.horde.scale,
          cast.horde.finalWave,
        )
      : null;
    if (cast.teams && this.match) {
      // The rest of each team waits on the bench (out of the arena) until tagged in.
      const bench = (ids: readonly string[], name: string, start: { x: number; y: number }, isPlayer: boolean) =>
        ids.slice(1).map((id, i) => {
          // The player's own bench keeps the abilities he equipped; the other side (picked by the computer) draws its own four.
          const loadout = isPlayer ? cast.loadouts?.team?.[i + 1] : this.aiLoadout(id);
          const e = new FighterEntity(name, withLoadout(loadCharacter(id, cast.library), loadout).def, start, isPlayer);
          if (!isPlayer) e.team = 'opponent';
          return e;
        });
      this.teams = new SceneTeams(
        [this.playerFighter, ...bench(cast.teams.player, 'player', arena.playerStart, true)],
        [this.dummyFighter, ...bench(cast.teams.opponent, 'dummy', arena.dummyStart, false)],
        (side, incoming) => this.swapIn(side, incoming),
      );
    }
    if (cast.squad && this.match) {
      const mk = (
        id: string,
        name: string,
        start: { x: number; y: number },
        team: 'player' | 'opponent',
        loadout: Loadout | undefined,
      ) => {
        const e = new FighterEntity(name, withLoadout(loadCharacter(id, cast.library), loadout).def, start, false);
        e.team = team;
        return e;
      };
      if (cast.squad.ally)
        this.squad.push(
          mk(
            cast.squad.ally,
            'ally',
            squadStarts?.ally ?? { x: arena.playerStart.x, y: arena.playerStart.y + SQUAD_SPREAD_M },
            'player',
            cast.loadouts?.ally ?? this.aiLoadout(cast.squad.ally),
          ),
        );
      if (cast.squad.foe)
        this.squad.push(
          mk(
            cast.squad.foe,
            'foe2',
            squadStarts?.foe2 ?? { x: arena.dummyStart.x, y: arena.dummyStart.y - SQUAD_SPREAD_M },
            'opponent',
            cast.loadouts?.foe ?? this.aiLoadout(cast.squad.foe),
          ),
        );
      if (crowd && crowdStarts) {
        for (const [i, id] of crowd.allies.entries())
          this.squad.push(mk(id, `ally${i + 2}`, crowdStarts.left[i + 2]!, 'player', this.aiLoadout(id)));
        for (const [i, id] of crowd.foes.entries())
          this.squad.push(mk(id, `foe${i + 3}`, crowdStarts.right[i + 2]!, 'opponent', this.aiLoadout(id)));
      }
    }
    const scene = this;
    this.clashes = new SceneClash({
      // Live: in 3 vs 3 the fighters in the arena change with each tag.
      get player() {
        return scene.playerFighter;
      },
      get opponent() {
        return scene.dummyFighter;
      },
      mashRateOf: (f) => {
        const d = f.def;
        // The difficulty only ever strengthens the foes of the player's side.
        return (
          d.ai.clashMashRate * clashFactor(d) * (f.team === this.playerFighter.team ? 1 : this.difficulty.clashMash)
        );
      },
      clashFactorOf: (f) => clashFactor(f.def),
      isMashedByPlayer: (f) => f === this.playerFighter && !this.match?.spectate,
      canClash: (f) => !f.summon && !f.combatant.seated && !this.horde && !f.buff?.beast,
      random: () => this.rng(),
      takeMashPresses: () => {
        // During a clash Button 1 is the mash button; other buttons do nothing.
        const { pressed } = this.intents.consumeMeleeEdges();
        while (this.intents.consumeAbility()) {
          /* ignored during a clash */
        }
        this.intents.consumeDodge();
        this.intents.consumeJump();
        this.intents.consumeAimCancel();
        this.intents.consumeTag();
        return pressed ? 1 : 0;
      },
      finisher: (winner, loser, f) =>
        this.applyStrike(winner, loser, {
          damage: f.damage,
          heavy: true,
          knockbackMps: f.knockbackMps,
          dir: { x: winner.aim.x, y: winner.aim.y },
          melee: true,
          impact: 'knuckle-heavy',
          unblockable: true,
          profile: f.profile,
        }),
      sound: (id, gain) => this.queueSound(id, gain),
      impact: (x, y, dir, profile) => this.impacts.push(burstFromProfile(x, y, dir, profile)),
      effect: (f, key, x, y, dir, scale) => this.pushEffect(x, y, dir, f.def.effects[key], scale),
      characterSound: (f, key, gain) => this.characterSound(f, key, gain),
      shake: (trauma, punch) => {
        this.shake.addTrauma(trauma);
        if (punch > 0) this.shake.punch(punch);
      },
      hitstop: (seconds) => {
        this.hitstopS = Math.max(this.hitstopS, seconds);
      },
      spotFree: (at, r) => this.physics?.isFree(at, r) ?? true,
      lockUp: (f) => {
        f.combo.interrupt();
        this.abilities?.interrupt(f, true);
        f.combatant.setGuard(false);
        f.driveVelocity = null;
        f.knockFlightS = 0;
      },
    });
  }

  /** 2 vs 2 on an arena with its own four starts: the fighters are already where they should be. */
  private readonly squadStarts: boolean;
  /** Boss Battle: which sides fight as a boss. */
  private readonly bossSides: { readonly player: boolean; readonly opponent: boolean };

  /** The fight intro running (seconds since it began), or null once combat is on. */
  private intro: { t: number; serverClock: boolean; held?: boolean } | null = null;
  /** The player's abilities and ultimate never wait (an administrator's testing switch; offline only). */
  noCooldowns = false;

  /**
   * Start the 3, 2, 1, FIGHT countdown: combat is locked until FIGHT (every fight but the tutorial).
   * Online (owner, 03/12/2026: both players are frozen until the countdown ends): `fixedStarts` leaves every fighter on the start the server put it on (a
   * local re-spacing would put this copy of the fight somewhere the server's is not), and `serverClock` makes the countdown follow the server's clock (a
   * phone's own timer starts when its page loads, the server's when the last player arrives).
   */
  startIntro(opts: { fixedStarts?: boolean; serverClock?: boolean } = {}): void {
    this.intro = { t: 0, serverClock: opts.serverClock === true };
    if (!this.squadStarts && !opts.fixedStarts) this.squareUp();
  }

  /**
   * Hold the countdown before its first number, fighters locked, while the voice and the fight's pictures are still loading (owner, 23/12/2026:
   * the 3 was silent when the count began before the clip had arrived). Online the server holds the clock, so this does nothing there.
   */
  holdIntro(): void {
    if (this.intro && !this.intro.serverClock) this.intro.held = true;
  }

  releaseIntro(): void {
    if (this.intro) this.intro.held = false;
  }

  /**
   * Before the fight (owner, 13/11/2026): the two fighters stand a short distance apart, facing
   * each other. The opponent is set down `FIGHT_START_GAP_M` from the player, toward where it
   * started, turning aside to the nearest clear floor if furniture or a wall is there.
   */
  private squareUp(): void {
    const p = this.playerFighter;
    const o = this.dummyFighter;
    const physics = this.physics;
    let dx = o.x - p.x;
    let dy = o.y - p.y;
    const len = Math.hypot(dx, dy);
    if (len < 1e-3) {
      dx = 1;
      dy = 0;
    } else {
      dx /= len;
      dy /= len;
    }
    if (physics) {
      const r = o.def.body.footRadiusM + 0.1;
      const inside = (q: { x: number; y: number }) => this.onFloor(q, r);
      // Straight ahead first, then turning further and further aside.
      for (let i = 0; i < 24; i++) {
        const turn = ((i + 1) >> 1) * (Math.PI / 12) * (i % 2 ? 1 : -1);
        const c = Math.cos(turn);
        const sn = Math.sin(turn);
        const ux = dx * c - dy * sn;
        const uy = dx * sn + dy * c;
        const gap = this.arena.fightStartGapM ?? FIGHT_START_GAP_M;
        const at = { x: p.x + ux * gap, y: p.y + uy * gap };
        if (!inside(at) || !physics.isFree(at, r)) continue;
        o.placeAt(at);
        break;
      }
    }
    p.faceToward(o.x - p.x, o.y - p.y);
    o.faceToward(p.x - o.x, p.y - o.y);
  }

  /**
   * The countdown keeps to the clock when frames are slow (TD-373): time the simulation had to drop is added to it, but never past the next word, so
   * no number is skipped. Online the server's clock runs it.
   */
  catchUpCountdown(lostS: number): void {
    const i = this.intro;
    if (!i || i.serverClock || i.held) return;
    const F = FIGHT_INTRO;
    const next = [F.threeAtS, F.twoAtS, F.oneAtS, F.fightAtS, F.combatAtS].find((at) => at > i.t);
    if (next !== undefined) i.t = Math.min(i.t + lostS, next);
  }

  /** Where the intro is, for the presentation (null once the fight is on). */
  get introState(): { t: number; phase: IntroPhase } | null {
    const i = this.intro;
    if (!i) return null;
    const F = FIGHT_INTRO;
    const phase: IntroPhase =
      i.t < F.threeAtS
        ? 'lead-in'
        : i.t < F.twoAtS
          ? 'three'
          : i.t < F.oneAtS
            ? 'two'
            : i.t < F.fightAtS
              ? 'one'
              : 'fight';
    return { t: i.t, phase };
  }

  /** Where each human fighter stood when the countdown began (the centre of their warm-up radius). */
  private readonly warmupAnchor = new Map<FighterEntity, { x: number; y: number }>();

  /**
   * Walking during the countdown (owner, 17/12/2026): the humans may move around to get ready, but not run, jump, attack or cast (those inputs are
   * dropped above). Everyone else, and every spectated fighter, stands still.
   */
  private warmupMove(f: FighterEntity): { x: number; y: number } {
    if (this.match?.spectate) return { x: 0, y: 0 };
    f.sprinting = false;
    const hand = f === this.playerFighter ? this.intents : this.humanOf(f);
    if (!hand) return { x: 0, y: 0 };
    const m = hand.move;
    const len = Math.hypot(m.x, m.y);
    return len > 1 ? { x: m.x / len, y: m.y / len } : { x: m.x, y: m.y };
  }

  /** The fighters that get a warm-up circle: the player and the opponent, and any other human. */
  private warmupFighters(): FighterEntity[] {
    return this.fighters.filter((f) => f === this.playerFighter || f === this.dummyFighter || this.humanOf(f));
  }

  /** A fighter's circle: the standard radius, shrunk where needed so it never comes within WARMUP_GAP_M of another's. */
  private warmupRadiusOf(f: FighterEntity): number {
    const a = this.warmupAnchor.get(f);
    if (!a) return WARMUP_RADIUS_M;
    let r = WARMUP_RADIUS_M;
    for (const o of this.warmupAnchor.keys()) {
      const b = this.warmupAnchor.get(o);
      if (o === f || !b) continue;
      r = Math.min(r, (Math.hypot(a.x - b.x, a.y - b.y) - WARMUP_GAP_M) / 2);
    }
    return Math.max(0.3, r);
  }

  /** Keep every warming-up human inside their circle: whatever pushes them out is pulled back to the edge. */
  private holdWarmupRadius(): void {
    if (this.match?.spectate) return;
    for (const f of this.warmupFighters()) {
      const p = f.body?.translation();
      if (!p) continue;
      const a = this.warmupAnchor.get(f) ?? { x: p.x, y: p.y };
      this.warmupAnchor.set(f, a);
    }
    for (const f of this.warmupFighters()) {
      const p = f.body?.translation();
      const a = this.warmupAnchor.get(f);
      if (!p || !a) continue;
      const radius = this.warmupRadiusOf(f);
      const d = Math.hypot(p.x - a.x, p.y - a.y);
      if (d > radius) {
        const k = radius / d;
        f.body?.setTranslation({ x: a.x + (p.x - a.x) * k, y: a.y + (p.y - a.y) * k }, true);
      }
    }
  }

  /** Start the circles dissolving, once; they stay gone until the next countdown. */
  private releaseWarmupRings(): void {
    if (this.warmupFade || this.match?.spectate) return;
    this.warmupFade = {
      leftS: WARMUP_FADE_S,
      rings: [...this.warmupAnchor].map(([f, a]) => ({ a, r: this.warmupRadiusOf(f) })),
    };
  }

  /** The glowing outline of each human's warm-up radius, drawn on the floor while the countdown runs. */
  private drawWarmupRings(frameDtS: number): void {
    if (!this.view) return;
    if (!this.warmupRing) {
      // On the floor layer, beneath every fighter and prop (owner, 17/12/2026: the outline sits behind the stickmen).
      this.warmupRing = new Graphics();
      this.warmupRing.blendMode = 'add';
      this.view.floor.addChild(this.warmupRing);
    }
    const g = wipe(this.warmupRing);
    // Each circle: [centre, radius, brightness, pulse].
    const rings: { a: { x: number; y: number }; r: number; k: number }[] = [];
    let glow = 1;
    const fade = this.warmupFade;
    if (fade) {
      // Dissolving: from the brightness it had, the light drops away at once and each circle swells a little as it lets go.
      fade.leftS = Math.max(0, fade.leftS - frameDtS);
      const t = 1 - fade.leftS / WARMUP_FADE_S;
      glow = warmupGlow(FIGHT_INTRO.fightAtS);
      if (t < 1) for (const q of fade.rings) rings.push({ a: q.a, r: q.r * (1 + 0.25 * t), k: (1 - t) * (1 - t) });
    } else if (this.intro && !this.match?.spectate) {
      glow = warmupGlow(this.intro.t);
      for (const [f, a] of this.warmupAnchor) rings.push({ a, r: this.warmupRadiusOf(f), k: 1 });
    }
    for (const { a, r, k } of rings) {
      const ring = () => {
        for (let i = 0; i <= 48; i++) {
          const t = (i / 48) * Math.PI * 2;
          const qx = a.x + Math.cos(t) * r;
          const qy = a.y + Math.sin(t) * r;
          if (i === 0) g.moveTo(qx, qy);
          else g.lineTo(qx, qy);
        }
      };
      // A gold glow: a wide soft halo, a gold band and a bright pale-gold core line.
      ring();
      g.stroke({ width: 0.24, color: 0xb8780a, alpha: 0.2 * glow * k });
      ring();
      g.stroke({ width: 0.12, color: 0xffc83d, alpha: 0.45 * glow * k });
      ring();
      g.stroke({ width: 0.04, color: 0xfff0b0, alpha: 0.9 * glow * k });
    }
  }

  /** Throw away anything the player pressed (the intro locks the controls). */
  private dropPlayerInputs(who: FighterEntity = this.playerFighter): void {
    const i = this.intents;
    i.consumeMeleeEdges();
    while (i.consumeAbility()) {
      /* dropped */
    }
    while (i.consumeInteract()) {
      /* dropped */
    }
    i.consumeDodge();
    i.consumeJump();
    i.consumeAimCancel();
    i.consumeHeavy();
    i.consumeTag();
    who.meleeTracking = false;
    who.sprinting = false;
    // The second human's presses are thrown away with the first's (only the first call recurses).
    if (who === this.playerFighter)
      for (const o of [this.dummyFighter, ...this.squad]) {
        const them = this.humanOf(o);
        if (them) this.asHuman(them, () => this.dropPlayerInputs(o));
      }
  }

  /** Online server: the player in fight seat `seat` left for good, so their fighter is out (a 2 vs 2 goes on with the rest). */
  eliminateSeat(seat: number): void {
    this.seatFighters()[seat]?.combatant.eliminate();
  }

  /** The remote human who plays `f` through the player controls (online), or null for the local player and for the AI. */
  private humanOf(f: FighterEntity): PlayerIntents | null {
    if (this.humanCrowd) return this.humanCrowd[this.remoteFighters().indexOf(f)] ?? null;
    if (f === this.dummyFighter) return this.humanOpponent;
    if (!this.humanSquad) return null;
    return (f.name === 'ally' ? this.humanSquad.ally : f.name === 'foe2' ? this.humanSquad.foe : null) ?? null;
  }

  /** Every member of both Tag Team teams (the ones on the bench too). */
  private teamMembers(): FighterEntity[] {
    return this.teams ? [...this.teams.membersOf('player'), ...this.teams.membersOf('opponent')] : [];
  }

  /** One snapshot of every fighter for the online server to send (TD-188); read only, never changes the fight. */
  onlineSnapshot(tick: number, acked: readonly number[]): FightSnapshot {
    const of = (f: FighterEntity) =>
      roundSnap({
        x: f.x,
        y: f.y,
        h: f.hop.heightM,
        facing: f.facing,
        hp: f.combatant.hp,
        stamina: f.combatant.stamina,
        meter: f.caster?.meter ?? 0,
        ...(f.caster && f.caster.sealedLeftS > 0 ? { nl: Math.round(f.caster.sealedLeftS * 100) / 100 } : {}),
        ...(f.caster?.sealedAll ? { nu: 1 as const } : {}),
        ...(f.caster && f.caster.cooldownTax > 1 ? { da: f.caster.cooldownTax } : {}),
        cs: f.combatant.timers,
        ...(f.combatant.downFacing === 'down' ? { fd: 1 as const } : {}),
        ...(f.combatant.veilLeftS > 0
          ? {
              vl: [
                Math.round(f.combatant.veilLeftS * 100) / 100,
                f.combatant.veilOf.blackS,
                f.combatant.veilOf.durationS,
              ] as const,
            }
          : {}),
        ...wardSnap(f),
        ...this.spiritSnap(f),
        ...this.formSnap(f),
        ...(f.finisher === undefined ? {} : { fin: f.finisher ?? '' }),
        state: f.combatant.state,
      });
    // Seat order on the server: you, your partner, then the foes (a 1 vs 1 has just you and the opponent).
    const all = this.seatFighters();
    const t = this.teams;
    return {
      tick,
      timeS: this.simTimeS,
      fighters: all.map(of),
      acked,
      ...(this.abilities && this.abilities.world.illusions.length > 0
        ? { ill: illusionSnaps(this.abilities.world.illusions, all) }
        : {}),
      ...(this.abilities && this.abilities.world.rift.list.length > 0
        ? { rift: renameRifts(this.abilities.world.rift.list, (id) => String(all.findIndex((f) => f.name === id))) }
        : {}),
      ...(this.abilities && this.abilities.world.seals.list.length > 0
        ? {
            seals: renameSeals(this.abilities.world.seals.view(), (id) => String(all.findIndex((f) => f.name === id))),
          }
        : {}),
      ...(this.abilities && this.abilities.world.witch.list.length > 0
        ? {
            witch: renameWitch(this.abilities.world.witch.view(), (id) => String(all.findIndex((f) => f.name === id))),
          }
        : {}),
      ...(this.abilities && this.abilities.world.shades.list.length > 0
        ? {
            shades: renameShades(this.abilities.world.shades.view(), (id) =>
              String(all.findIndex((f) => f.name === id)),
            ),
          }
        : {}),
      ...(t
        ? {
            team: {
              active: [t.activeIndex('player'), t.activeIndex('opponent')],
              hp: [t.healthFractions('player'), t.healthFractions('opponent')].map((a) =>
                a.map((v) => Math.round(v * 1000) / 1000),
              ),
            },
          }
        : {}),
    };
  }

  /** The health left to each spirit `f` has standing, as a share of its whole. */
  private spiritShares(f: FighterEntity): number[] {
    return this.summons.standing(f).map((s) => s.combatant.health / s.combatant.healthMax);
  }

  /** The worst hurt of them (undefined: none stands). */
  private worstSpirit(f: FighterEntity): number | undefined {
    const shares = this.spiritShares(f);
    return shares.length > 0 ? Math.min(...shares) : undefined;
  }

  /** The jade spirits a fighter has standing, for the server to send. */
  private spiritSnap(f: FighterEntity): Partial<Pick<FighterSnap, 'sp' | 'kh'>> {
    if (!f.combatant.ward) return {};
    const two = (v: number): number => Math.round(v * 100) / 100;
    const sp = this.summons
      .standing(f)
      .map(
        (s) =>
          [
            SPIRITS.indexOf(s.def.id),
            two(s.x),
            two(s.y),
            Math.round(s.combatant.hp),
            two(s.summon?.leftS ?? 0),
          ] as const,
      );
    if (sp.length === 0) return {};
    const king = this.handOf(f);
    return king === f ? { sp } : { sp, kh: [Math.round(king.combatant.stamina), ...king.combatant.timers] };
  }

  /**
   * Online client: his spirits fight here on the same rules as on the server, and are drawn back to where, and to the health, the server has them. One the
   * server no longer has goes; one it has and this screen missed is called.
   */
  private adoptSpirits(f: FighterEntity, sp: NonNullable<FighterSnap['sp']>): void {
    if (!f.combatant.ward) return;
    const here = this.summons.standing(f);
    // The one this screen's player is fighting as keeps his predicted place (`applyOnlineState` eases him like any own fighter).
    const own = f === this.playerFighter ? this.handOf(f) : null;
    for (const s of here) {
      s.combatant.serverHealth = true;
      const there = sp.find((o) => SPIRITS[o[0]] === s.def.id);
      if (!there) {
        // Called here a moment before the server heard of it: give it that long.
        if (s.summon && (s.summon.ageS ?? 0) > 0.8) s.summon.leftS = 0;
        continue;
      }
      const [, x, y, hp, leftS] = there;
      s.combatant.syncFromServer(hp, null);
      if (s.summon && s.summon.leftS !== null) s.summon.leftS = leftS;
      if (s === own) continue;
      const gap = Math.hypot(x - s.x, y - s.y);
      if (gap > SNAP_DISTANCE_M) s.placeAt({ x, y });
      else if (gap > 0.25) {
        const at = { x: s.x + (x - s.x) * SPIRIT_EASE, y: s.y + (y - s.y) * SPIRIT_EASE };
        s.body?.setTranslation(at, true);
        Object.assign(s.curr, at);
      }
    }
    for (const [kind, x, y, hp, leftS] of sp) {
      if (here.some((s) => s.def.id === SPIRITS[kind])) continue;
      const call = Object.values(f.caster?.kit ?? {}).find(
        (d): d is AbilityDef =>
          typeof d === 'object' &&
          'delivery' in d &&
          d.delivery.type === 'summon' &&
          d.delivery.character === SPIRITS[kind],
      );
      if (call?.delivery.type !== 'summon' || f.caster?.cast?.def.id === call.id) continue; // its own cast is still on the way
      if (call.delivery.lifeS !== null && leftS > call.delivery.lifeS - 0.8) continue;
      this.summons.spawn(f, call.delivery);
      const raised = this.summons.standing(f).find((s) => s.def.id === SPIRITS[kind]);
      raised?.placeAt({ x, y });
      raised?.combatant.syncFromServer(hp, null);
      if (raised?.summon && raised.summon.leftS !== null) raised.summon.leftS = leftS;
    }
  }

  /** The Monkey King `f` has standing, if any. */
  private kingOf(f: FighterEntity): FighterEntity | null {
    return this.summons.standing(f).find((s) => s.summon?.spirit?.kind === 'king') ?? null;
  }

  /** The body the person playing `f` moves now: his own, or (Jade Monkey King) the king he has called while he sits in his bubble. */
  private handOf(f: FighterEntity): FighterEntity {
    if (!f.combatant.seated || !this.humanControlled(f)) return f;
    const king = this.kingOf(f);
    return king?.summon?.steered ? king : f;
  }

  /** Hands the controls over between the monk and his king: whatever the one they leave was holding (a guard, a sprint) is let go. */
  private takeInHand(f: FighterEntity, steered: boolean): boolean {
    const king = this.kingOf(f);
    if (!king?.summon || !this.humanControlled(f)) return false;
    if ((king.summon.steered ?? false) === steered) return true;
    const left = steered ? f : king;
    left.combatant.setGuard(false);
    left.meleeTracking = false;
    left.sprinting = false;
    king.summon.steered = steered;
    return true;
  }

  /** The player's controls for one step: on his fighter, or on the king while the monk sits still in his bubble. */
  private controlHuman(f: FighterEntity, stepS: number): void {
    const hand = this.handOf(f);
    if (hand !== f) this.stepFighter(f, stepS, { x: 0, y: 0 }, false);
    this.controlPlayer(hand, stepS);
  }

  /** Raises what a caster calls. With the Monkey King comes the bubble, and he is the player's to move at once. */
  private callMinions(f: FighterEntity, spec: SummonSpec): void {
    if (this.summons.spawn(f, spec) === 0 || spec.spirit?.kind !== 'king') return;
    f.combatant.ward?.raise();
    this.takeInHand(f, true);
  }

  /** The bubble and the king stand and fall together (owner, 26/12/2026): it breaks and he goes, he falls and it bursts, and the monk is on his feet again. */
  private stepWards(): void {
    for (const f of this.fighters) {
      const { ward } = f.combatant;
      if (!ward) continue;
      if (ward.up && (f.combatant.isKo || !this.kingOf(f))) ward.shatter();
      if (!ward.takeBreak()) continue;
      const king = this.kingOf(f);
      if (king?.summon) king.summon.leftS = 0;
      if (!f.combatant.isKo) f.combatant.stun(ward.spec.breakStunS);
      this.abilities?.emit({
        kind: 'impact',
        ability: 'jadeMonkeyKing',
        look: f.caster?.def('ult').look,
        vfx: 'jade-shatter',
        sfx: 'jade-shatter',
        x: f.x,
        y: f.y,
        radiusM: 1.5,
      });
    }
  }

  /** What a snapshot says of Mimic's shape: the animal he is, or how much of a stolen persona is left. */
  private formSnap(f: FighterEntity): Partial<Pick<FighterSnap, 'bs' | 'pe' | 'fc'>> {
    const bs = this.abilities?.world.beast.snap(f.name, this.abilities);
    const fc = f.caster?.formCooldowns;
    return {
      ...(bs ? { bs } : {}),
      ...(fc?.some((s) => s > 0) ? { fc } : {}),
      ...(f.persona
        ? { pe: [Math.round(f.persona.leftS * 100) / 100, Math.round(f.combatant.barrierHp)] as const }
        : {}),
    };
  }

  /** Where to draw a fighter held in a crocodile's rolling jaws (presentation only): just behind its head, so the jaws close over them, and turning with it. */
  private biteOn(
    f: FighterEntity,
  ): { x: number; y: number; k: number; liftM: number; angle: number; length: number } | null {
    const world = this.abilities?.world.beast;
    if (!world) return null;
    for (const o of this.fighters) {
      const b = world.of(o.name);
      const m = b?.move?.delivery;
      const croc = o.view?.beast?.animal;
      if (!croc || !b || b.phase !== 'grip' || m?.type !== 'beastMove' || m.move !== 'deathRoll') continue;
      // An online screen is told of the grip, not of who is in it: it is whoever is held right in front of the jaws.
      const near = f !== o && f.combatant.state === 'stunned' && Math.hypot(f.x - o.x, f.y - o.y) < HELD_WITHIN_M;
      if (b.heldId ? b.heldId !== f.name : !near) continue;
      const k = b.phaseS / (m.grip?.holdS ?? 1);
      const held = Math.min(1, k / 0.07) * Math.min(1, Math.max(0, (1 - k) / (1 - ROLL_ENDS_AT)));
      const jaws = heldInJaws(croc);
      const from = iso(o.x, o.y);
      return {
        x: from.x + jaws.x,
        y: from.y - 0.02,
        k: held,
        liftM: -jaws.y,
        angle: jaws.angle,
        length: jaws.length,
      };
    }
    return null;
  }

  /**
   * Online client: the server decides who is in which shape. A shape this screen has just taken on from its own presses is left alone for a moment, as the
   * snapshot may be from before the server saw them.
   */
  private adoptForms(f: FighterEntity, snap: FighterSnap): void {
    const abilities = this.abilities;
    if (!abilities) return;
    if (snap.pe) {
      const ult = f.caster?.kit.ult;
      if (!f.persona && ult) this.takePersona(f, ult);
      if (f.persona) {
        f.persona.leftS = snap.pe[0];
        f.combatant.barrierHp = Math.min(snap.pe[1], f.combatant.barrierMaxHp);
      }
    } else if (f.persona && f.persona.ageS > FORM_TRUST_S) this.endPersona(f);
    const beast = abilities.world.beast;
    const mine = beast.of(f.name);
    if (snap.bs) {
      const id = snap.bs[0];
      const kit = f.caster?.kit;
      const def = Object.values(kit ?? {}).find((d): d is AbilityDef => (d as AbilityDef)?.id === id);
      const moves = def?.delivery.type === 'shift' ? kit?.forms?.[def.delivery.beast] : undefined;
      if (def && moves) beast.adopt(f.name, def, [moves.a1, moves.a2, moves.a3], snap.bs, abilities);
    } else if (mine && mine.sinceS > FORM_TRUST_S) beast.end(f.name, abilities);
    // No form cooldowns sent means none is running there.
    if (f.caster?.kit.forms && (!mine || mine.sinceS > FORM_TRUST_S)) f.caster.syncFormCooldowns(snap.fc ?? []);
  }

  /** Online server: the furniture as last sent, by index, and as it started (the arena is identical on every phone, so only changes are sent). */
  private propKnown = new Map<number, string>();
  private propBase: Map<number, string> | null = null;

  /**
   * Online server: the furniture that changed since the last call (a `keyframe` lists every piece that is not as it started, for a phone that joined
   * late or missed a message). The first call only notes how everything started.
   */
  onlineProps(keyframe: boolean): PropSnap[] {
    const props = this.props;
    if (!props) return [];
    if (!this.propBase) {
      this.propBase = new Map();
      props.syncSnaps(this.propBase);
      this.propKnown = new Map(this.propBase);
      return [];
    }
    if (!keyframe) return props.syncSnaps(this.propKnown);
    const all = props.syncSnaps(new Map());
    for (const snap of all) this.propKnown.set(snap[0], snap.slice(1).join(','));
    return all.filter((snap) => this.propBase!.get(snap[0]) !== snap.slice(1).join(','));
  }

  private brokenSent = '';

  /** Online server: the doors and wall sections that are down, when that list changed since it was last sent (or `keyframe`). */
  onlineBroken(keyframe: boolean): { doors: string[]; walls: number[] } | null {
    const doors = this.doors.filter((d) => d.broken).map((d) => d.spec.id);
    const walls = this.walls?.brokenIndexes ?? [];
    const key = `${doors.join(',')}|${walls.join(',')}`;
    if (doors.length === 0 && walls.length === 0) return null;
    if (key === this.brokenSent && !keyframe) return null;
    this.brokenSent = key;
    return { doors, walls };
  }

  /** Online client: whatever the server says is down comes down here too. */
  applyBroken(b: { readonly doors: readonly string[]; readonly walls: readonly number[] }): void {
    for (const d of this.doors)
      if (!d.broken && b.doors.includes(d.spec.id))
        d.applyImpact({ kind: 'strike', strength: Number.MAX_SAFE_INTEGER, direction: { x: 0, y: 1 } });
    for (const i of b.walls) this.walls?.breakSection(i, { x: 0, y: 1 });
  }

  /** Online client: the direction your fighter's beam points while it pours (radians), sent to the server so everyone sees it steer alike. */
  ownBeamAngle(): number | null {
    const beam = this.abilities?.world.beams.find((b) => b.casterId === this.playerFighter.name);
    if (beam) return Math.atan2(beam.dir.y, beam.dir.x);
    return this.abilities?.chargeAngleOf(this.playerFighter) ?? null;
  }

  /** Online client: what is left of each other fighter's last correction toward the server (metres), worked off over the next steps. */
  private readonly onlineCorrection: { x: number; y: number }[] = [];

  /** The other fighters in the order the server lists them for this seat: the opponent; or, in 2 vs 2, your partner then the two foes. */
  private remoteFighters(): FighterEntity[] {
    const q = this.squad;
    // 4 vs 4: your three teammates (the ally, then the two more), then the four foes (the first, the second, then the two more).
    if (q.length === 6) return [q[0]!, q[2]!, q[3]!, this.dummyFighter, q[1]!, q[4]!, q[5]!];
    // A Boss Battle has no second foe: your partner, then the boss.
    return q.length > 1
      ? [q[0]!, this.dummyFighter, q[1]!]
      : q.length > 0
        ? [q[0]!, this.dummyFighter]
        : [this.dummyFighter];
  }

  /** Every fighter of the fight by fight seat on the server (you first, then `remoteFighters` order). */
  private seatFighters(): FighterEntity[] {
    return [this.playerFighter, ...this.remoteFighters()];
  }

  /**
   * Online client (TD-188, TD-190): after each local step, keep every fighter agreeing with the server.
   *  - The others play their relayed controls through the shared engine (every walk, attack, dodge, jump and ability animates as on the server). When a
   *    snapshot arrives, the gap to the server's copy is noted and worked off smoothly over the next steps (never a teleport, unless knockback or a long
   *    stall left it far away).
   *  - Your fighter keeps its locally predicted position and is eased toward the server's only beyond the lag dead zone.
   *  - Health is the server's alone (`serverHealth`): local hits flinch at once but the bars and KOs follow the server, so both screens agree.
   */
  /** The server clock of the snapshot before the newest one (online): the gap between two is how long a client-only state has gone unconfirmed. */
  private lastSnapTimeS = 0;

  /** True once this scene has been driven by the server (an online client): every screen then shows a vanished fighter by who is looking. */
  private onlineClient = false;

  applyOnlineState(view: OnlineView, stepS: number): void {
    this.onlineClient = true;
    if (this.abilities) {
      this.abilities.world.illusionsRemote = true;
      this.abilities.world.rift.remote = true;
      this.abilities.world.seals.remote = true;
      this.abilities.world.witch.remote = true;
      this.abilities.world.shades.remote = true;
    }
    if (this.props) this.props.replica = true; // the server decides wrecks and explosions; this phone draws them when told
    // The countdown runs on the server's clock: combat unlocks here when it does there.
    if (this.intro?.serverClock) this.intro.t = view.timeS;
    // Tag Team: bring in the teammates the server has in the arena and take every member's health before anything else (a tag changes who "mine" is).
    if (this.teams) {
      this.teams.serverDriven = true;
      for (const m of this.teamMembers()) m.combatant.serverHealth = true;
      if (view.team) {
        this.teams.setActive('player', view.team.me.active);
        this.teams.setActive('opponent', view.team.foe.active);
        this.teams.syncHealth('player', view.team.me.hp);
        this.teams.syncHealth('opponent', view.team.foe.hp);
      }
    }
    // The furniture follows the server: a piece it broke breaks, a piece it moved is put where it has it.
    for (const p of view.props) this.props?.applySync(p);
    if (view.broken) this.applyBroken(view.broken);
    const mine = this.playerFighter;
    const remotes = this.remoteFighters();
    mine.combatant.serverHealth = true;
    for (const r of remotes) r.combatant.serverHealth = true;
    // While your newest inputs are still on their way the server's copy trails you, so a small gap is left alone; once it has them, none is.
    const eased = easeToward({ x: mine.x, y: mine.y }, view.me, stepS, view.caughtUp ? 0 : view.deadzoneM);
    if (eased.x !== mine.x || eased.y !== mine.y) {
      mine.body?.setTranslation(eased, true);
      Object.assign(mine.curr, eased);
    }
    mine.combatant.syncFromServer(view.me.hp, view.meStamina);
    this.adoptFinisher(mine, view.me.fin);
    if (view.fresh) mine.caster?.syncWeakness(view.me.nl ?? 0, view.me.da ?? 1, view.me.nu === 1);
    // Like stamina, his own shape is only taken once the server has his inputs.
    if (view.fresh && view.meStamina !== null) this.adoptForms(mine, view.me);
    if (view.fresh) this.adoptIllusions(view);
    if (view.fresh && this.abilities) {
      const seats = this.seatFighters();
      this.abilities.world.rift.list = renameRifts(view.rifts, (n) => seats[Number(n)]?.name ?? '');
      this.abilities.world.seals.list = renameSeals(view.seals, (n) => seats[Number(n)]?.name ?? '');
      this.abilities.world.witch.list = renameWitch(view.witch, (n) => seats[Number(n)]?.name ?? '');
      this.abilities.world.shades.adopt(renameShades(view.shades, (n) => seats[Number(n)]?.name ?? ''));
    }
    const sinceSnapS = Math.max(0, view.timeS - this.lastSnapTimeS);
    if (view.fresh) this.lastSnapTimeS = view.timeS;
    if (view.fresh) mine.combatant.adoptVeil(view.me.vl ?? null);
    if (view.fresh) mine.combatant.downFacing = view.me.fd ? 'down' : 'up';
    if (view.fresh) this.adoptSpirits(mine, view.me.sp ?? []);
    if (view.fresh && view.meStamina !== null) this.adoptHand(mine, view.me, view.latencyS, sinceSnapS);
    const king = this.handOf(mine);
    const there = view.me.sp?.find((o) => SPIRITS[o[0]] === king.def.id);
    if (king !== mine && there) {
      const at = easeToward(king, { x: there[1], y: there[2] }, stepS, view.caughtUp ? 0 : view.deadzoneM);
      if (at.x !== king.x || at.y !== king.y) {
        king.body?.setTranslation(at, true);
        Object.assign(king.curr, at);
      }
    }
    if (view.fresh && view.me.cs) mine.combatant.syncTimers(...view.me.cs, view.latencyS, sinceSnapS);
    // The ultimate meter, like stamina, is taken only once the server has your inputs (else an ultimate you just cast would refill from a stale copy).
    if (view.meStamina !== null && view.me.meter !== undefined) mine.caster?.syncMeter(view.me.meter);
    remotes.forEach((foe, i) => {
      const snap = view.others[i];
      if (!snap) return;
      let c = this.onlineCorrection[i];
      if (!c) {
        c = { x: 0, y: 0 };
        this.onlineCorrection[i] = c;
      }
      if (view.fresh) {
        const dx = snap.x - foe.x;
        const dy = snap.y - foe.y;
        if (Math.hypot(dx, dy) > SNAP_DISTANCE_M) {
          foe.placeAt(snap);
          c.x = 0;
          c.y = 0;
        } else {
          c.x = dx;
          c.y = dy;
        }
        foe.combatant.syncFromServer(snap.hp, snap.stamina);
        this.adoptForms(foe, snap);
        this.adoptFinisher(foe, snap.fin);
        foe.caster?.syncWeakness(snap.nl ?? 0, snap.da ?? 1, snap.nu === 1);
        foe.combatant.downFacing = snap.fd ? 'down' : 'up';
        this.adoptSpirits(foe, snap.sp ?? []);
        this.adoptHand(foe, snap, view.latencyS, sinceSnapS);
        if (snap.cs) foe.combatant.syncTimers(...snap.cs, view.latencyS, sinceSnapS);
        if (snap.meter !== undefined) foe.caster?.syncMeter(snap.meter);
      }
      if (c.x !== 0 || c.y !== 0) {
        const k = 1 - Math.exp(-OPPONENT_CORRECT_RATE * stepS);
        const at = { x: foe.x + c.x * k, y: foe.y + c.y * k };
        foe.body?.setTranslation(at, true);
        Object.assign(foe.curr, at);
        c.x -= c.x * k;
        c.y -= c.y * k;
        if (Math.hypot(c.x, c.y) < 1e-3) {
          c.x = 0;
          c.y = 0;
        }
      }
    });
  }

  /** Online: the bubble's health, which of the two he is moving, and how the king he moves is holding up, as the server has them. */
  private adoptHand(f: FighterEntity, snap: FighterSnap, latencyS: number, sinceSnapS: number): void {
    f.combatant.ward?.adopt(snap.wd ?? 0);
    const king = this.kingOf(f);
    if (!king) return;
    this.takeInHand(f, snap.kh !== undefined);
    if (!snap.kh) return;
    const [stamina, ...timers] = snap.kh;
    king.combatant.syncFromServer(king.combatant.hp, stamina);
    king.combatant.syncTimers(...timers, latencyS, sinceSnapS);
  }

  /** Online: take the server's illusions as they are, and move a caster who has swapped straight to where he went (easing him would give him away). */
  private adoptIllusions(view: OnlineView): void {
    const world = this.abilities?.world;
    if (!world || (world.illusions.length === 0 && view.illusions.length === 0)) return;
    const seats = this.seatFighters();
    const spots = [view.me, ...view.others];
    const next: Illusion[] = [];
    for (const s of view.illusions) {
      const caster = seats[s.c];
      if (!caster) continue;
      const had = world.illusionOf(caster.name);
      const spot = spots[s.c];
      if (had && had.swaps !== s.n && spot) caster.placeAt(spot);
      const figures: Illusion['figures'] = s.d.map((d) => {
        const [id = 0, x = 0, y = 0, vx = 0, vy = 0, dx = 1, dy = 0, gone = -1] = d;
        const before = had?.figures.find((o) => o.id === id);
        return {
          ...{ id, x, y, vx, vy, dx, dy },
          goneS: gone < 0 ? null : gone,
          ageS: before?.ageS ?? 0,
          // Only the server moves them: nothing below is read on this screen.
          ...{ mode: 'stand', modeS: 0, tx: x, ty: y, stuckS: 0, side: 1 },
        };
      });
      const pops = had?.pops ?? [];
      // A standing figure gone without fading was struck (a swap moves one, it never removes it).
      for (const d of had?.figures ?? [])
        if (d.goneS === null && !figures.some((o) => o.id === d.id)) pops.push({ x: d.x, y: d.y, ageS: 0 });
      next.push({
        casterId: caster.name,
        team: caster.team,
        leftS: s.left,
        durationS: s.dur,
        swapCdS: 0,
        swaps: s.n,
        figures,
        nextId: 0,
        pending: [],
        found: s.found.flatMap((n) => seats[n]?.name ?? []),
        foundNow: [],
        wrong: [],
        penaltyS: new Map(),
        believed: new Map(),
        pops,
      });
    }
    world.illusions.length = 0;
    world.illusions.push(...next);
  }

  /** Run `fn` with the player controls reading another human's intents (the controls are written for one `this.intents`). */
  private asHuman<T>(intents: PlayerIntents, fn: () => T): T {
    const mine = this.intents;
    this.intents = intents;
    try {
      return fn();
    } finally {
      this.intents = mine;
    }
  }

  /** The nearest standing fighter on the other side (the pair's other member in a one-on-one: just the single opponent). */
  private nearestFoe(f: FighterEntity): FighterEntity {
    const fallback = f.team === this.playerFighter.team ? this.dummyFighter : this.playerFighter;
    if (this.squad.length === 0) return fallback;
    let best = fallback;
    let bestD = fallback.combatant.isKo ? Number.POSITIVE_INFINITY : Math.hypot(fallback.x - f.x, fallback.y - f.y);
    for (const o of this.squad) {
      if (o.team === f.team || o.combatant.isKo) continue;
      const d = Math.hypot(o.x - f.x, o.y - f.y);
      if (d < bestD) {
        best = o;
        bestD = d;
      }
    }
    return best;
  }

  /** 2 vs 2: a side's members (the first fighter and the partner). */
  private squadSide(side: 'player' | 'opponent'): FighterEntity[] {
    return [side === 'player' ? this.playerFighter : this.dummyFighter, ...this.squad.filter((m) => m.team === side)];
  }

  private fighterByName(name: string): FighterEntity | undefined {
    return this.fighters.find((f) => f.name === name);
  }

  private get fighters(): FighterEntity[] {
    // Zombie Survival: the parked opponent slot is not in the fight, only the player and the horde.
    if (this.solo) return [this.playerFighter, ...this.summons.list];
    return this.summons.list.length > 0 || this.squad.length > 0
      ? [this.playerFighter, this.dummyFighter, ...this.squad, ...this.summons.list]
      : [this.playerFighter, this.dummyFighter];
  }

  /** Summoned minions now in the fight (tests and the debug hook). */
  get summonStates(): {
    name: string;
    character: string;
    team: string;
    x: number;
    y: number;
    hp: number;
    ko: boolean;
    leftS: number;
  }[] {
    return this.summons.list.map((f) => ({
      name: f.name,
      character: f.def.id,
      team: f.team,
      x: f.x,
      y: f.y,
      hp: f.combatant.hp,
      ko: f.combatant.isKo,
      leftS: f.summon?.leftS ?? Number.POSITIVE_INFINITY,
    }));
  }

  /** Summoned minions (Undead Army, owner 12/11/2026): fighters on their summoner's team with their own AI. */
  private readonly summons = new SceneSummons({
    loadDef: (id) => loadCharacter(id, this.library).def,
    rosterIds: () => playableFighters(this.library ?? BUILT_IN_LIBRARY).map((c) => c.id),
    attach: (f) => {
      if (this.physics && this.view && this.overlay) f.attach(this.physics, this.view.actors, this.overlay);
    },
    detach: (f) => {
      // Out of the depth sort first (it keeps a reference), then the body, view and bars go.
      if (f.view) this.view?.actors.remove(f.view.root);
      f.detach();
    },
    blocked: (from, to) => this.physics?.castWorldRay(from, to)?.fraction ?? null,
    isFree: (at, r) => (this.physics?.isFree(at, r) ?? false) && this.onFloor(at, r),
    stopAbilities: (f) => this.abilities?.interrupt(f, true),
    fighters: () => this.fighters,
    arenaSize: () => ({ w: this.arena.widthM, h: this.arena.heightM }),
    step: (f, stepS, move) =>
      this.stepFighter(f, stepS, move, this.canHurdle(f) && !!this.climbing?.hurdleAhead(f, move)),
    attack: (f, heavy) => {
      if (f.landHoldS !== 0) return;
      if (heavy) f.combo.pressHeavy(GROUND);
      else f.combo.press(GROUND);
    },
    cast: (f, slot, at) => this.abilities?.tryCast(f, slot, at) === null,
    risen: (f) => {
      this.frameDust.push({
        points: [0, 1, 2].map((k) => ({ x: f.x + (k - 1) * 0.15, y: f.y, z: 0.1 + k * 0.2 })),
        colour: 0x6b5b7a,
        colours: [0x4a3d58, 0x8a7a9c, 0x2a2230],
        count: 12, // a light puff of grave dirt: the summoner stays in view
      });
      this.queueSound('summon-rise', 0.7);
    },
    burst: (f, spec) => this.rabbitBurst(f, spec),
    defuse: (f, spec) =>
      this.abilities?.emit({
        kind: 'impact',
        ability: 'aRabbit',
        vfx: 'magix-rabbit',
        sfx: 'confetti-pop',
        x: f.x,
        y: f.y,
        radiusM: spec.radiusM * 0.4,
      }),
    strike: (f, target, payload, dir) => this.minionStrike(f, target, payload, dir),
    random: () => this.rng(),
    route: (f, to, stepS) => this.routeStep(f, to, stepS),
    steered: (f) => f.summon !== null && this.handOf(f.summon.owner) === f,
    fightOver: () => this.matchResult !== null,
    nudge: (f, velocity) => {
      // Top the body up to the push speed along its direction, never past it: adding the whole speed every step compounded into a launch.
      const speed = Math.hypot(velocity.x, velocity.y);
      const v = f.body?.linvel();
      if (!v || speed === 0) return;
      const ux = velocity.x / speed;
      const uy = velocity.y / speed;
      const add = Math.max(0, speed - Math.max(0, v.x * ux + v.y * uy));
      f.current = { x: (f.current?.x ?? 0) + ux * add, y: (f.current?.y ?? 0) + uy * add };
    },
    spirit: (f, leaving) => {
      if (f.summon?.spirit) {
        this.frameDust.push({
          points: [0, 1, 2, 3, 4].map((k) => ({ x: f.x + (k % 2 ? 0.28 : -0.28), y: f.y, z: 0.1 + k * 0.38 })),
          colour: 0x5ff0b0,
          colours: leaving ? [0x18a86c, 0x5ff0b0, 0xe2fff0] : [0xe2fff0, 0x5ff0b0],
          onlyColours: true,
          count: leaving ? 22 : 12,
        });
        return;
      }
      this.frameDust.push({
        points: [0, 1, 2, 3].map((k) => ({ x: f.x + (k % 2 ? 0.2 : -0.2), y: f.y, z: 0.1 + k * 0.32 })),
        colour: 0xe8c48a,
        colours: leaving ? [0xe8c48a, 0xb9824a, 0xfff4de] : [0xfff4de, 0xffd27a, 0xc4281f],
        onlyColours: true,
        count: 14,
      });
    },
  });

  /** Parkour: where the camera should look beyond the player: the pad two steps further along the route, so the next jumps are always in view. */
  private courseLookahead(): { x: number; y: number }[] {
    const run = this.course;
    if (!run) return [];
    const pads = run.course.pads;
    const ahead = pads[Math.min(pads.length - 1, run.progress + 2)];
    return ahead ? [{ x: ahead.x, y: ahead.y }] : [];
  }

  /** Parkour: judge the player's footing; a fall (or a shortcut) puts them back on a pad; ferries and blinking pads move; a wall gives a kick. */
  private stepCourse(stepS: number): void {
    const run = this.course;
    if (!run || this.stopOwner) return;
    const f = this.playerFighter;
    // The player starts on top of the start pad (a fighter is placed at floor height, which is inside the pad).
    if (!this.coursePlaced) {
      this.coursePlaced = true;
      this.respawnOnPad(0, false);
    }
    const move = f.moveIntent;
    const spot = {
      x: f.x,
      y: f.y,
      heightM: f.hop.heightM,
      airborne: f.airborne,
      acting: Math.hypot(move.x, move.y) > 0.1 || f.combo.attack !== null,
    };
    const riding = run.padAt(spot);
    let moved = false;
    for (const ev of run.step(stepS, spot)) {
      this.courseEvents.push(ev);
      if (ev.kind === 'fall' || ev.kind === 'skip') {
        this.respawnOnPad(ev.respawnPad);
        moved = true;
      } else if (ev.kind === 'checkpoint') this.queueSound('ult-ready', 0.5);
      else if (ev.kind === 'finish') this.queueSound('victory', 0.7);
    }
    this.movePads(run);
    if (!moved && riding >= 0 && run.course.pads[riding]!.slide) this.carry(run, riding);
    this.wallKick(run);
  }

  /** The prop of each pad (pad i is placement i), found once. */
  private coursePlaced = false;
  private padPropCache: (ArenaProp | undefined)[] | null = null;

  /** Ferries glide and blinking pads switch on and off, by the course clock. */
  private movePads(run: ParkourRun): void {
    const props = this.props;
    if (!props) return;
    if (!this.padPropCache) this.padPropCache = run.course.pads.map((_, i) => props.props.find((q) => q.index === i));
    run.course.pads.forEach((pad, i) => {
      if (!pad.slide && !pad.vanish) return;
      const prop = this.padPropCache![i];
      const pose = run.poses[i]!;
      if (!prop?.body) return;
      if (pad.slide) prop.body.setTranslation({ x: pose.x, y: pose.y }, true);
      if (pad.vanish) {
        if (prop.phased === pose.solid) {
          prop.phased = !pose.solid;
          prop.body.setEnabled(pose.solid);
        }
        prop.blink = pose.warn;
      }
    });
  }

  /** A fighter standing on a ferry rides it. */
  private carry(run: ParkourRun, pad: number): void {
    const f = this.playerFighter;
    const a = run.prevPoses[pad]!;
    const b = run.poses[pad]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    if (!f.body) return;
    const at = f.body.translation();
    f.body.setTranslation({ x: at.x + dx, y: at.y + dy }, true);
    f.prev.x += dx;
    f.prev.y += dy;
    f.curr.x += dx;
    f.curr.y += dy;
  }

  /** Whether the player has used their wall kick in this stretch of air. */
  private wallKickSpent = false;

  /** Touching the side of a wall pad in the air gives one extra jump until the next landing (the shared air jump, not a second movement system). */
  private wallKick(run: ParkourRun): void {
    const f = this.playerFighter;
    if (!f.airborne) {
      this.wallKickSpent = false;
      return;
    }
    if (this.wallKickSpent || f.airJumpReady) return;
    const reach = f.def.body.footRadiusM + WALL_KICK_REACH_M;
    run.course.pads.forEach((pad, i) => {
      if (!pad.wall || this.wallKickSpent || f.hop.heightM >= pad.h - 0.05 || f.hop.heightM < pad.h - WALL_KICK_BAND_M)
        return;
      const at = run.poses[i]!;
      const dx = Math.max(at.x - pad.w / 2 - f.x, 0, f.x - (at.x + pad.w / 2));
      const dy = Math.max(at.y - pad.d / 2 - f.y, 0, f.y - (at.y + pad.d / 2));
      if (Math.hypot(dx, dy) > reach) return;
      f.airJumpReady = true;
      this.wallKickSpent = true;
      this.queueSound('land', 0.4);
    });
  }

  /** Set the player down just above a pad's top, at rest, so they land on it (the engine's own landing). */
  private respawnOnPad(index: number, fx = true): void {
    const run = this.course;
    const pad = run?.course.pads[index];
    if (!pad) return;
    const f = this.playerFighter;
    f.combo.interrupt();
    this.abilities?.interrupt(f, true);
    f.placeAt({ x: pad.x, y: pad.y });
    f.hop = { heightM: pad.h + 0.35, verticalSpeedMps: 0 };
    f.prevHop = f.hop.heightM;
    if (!fx) return;
    f.appearS = 0.4;
    f.appearTotalS = 0.4;
    this.shake.addTrauma(0.3);
  }

  /** Parkour events since the last call (the HUD's toasts). */
  drainCourseEvents(): ParkourEvent[] {
    return this.courseEvents.splice(0);
  }

  /** Zombie Survival: what the HUD shows (null in every other mode). */
  get hordeHud(): HordeHudState | null {
    return this.horde?.hud ?? null;
  }

  /** Between waves the player catches their breath: some health and all stamina come back. */
  private secondWind(): void {
    const c = this.playerFighter.combatant;
    if (c.isKo) return;
    c.heal(c.stats.maxHp * this.hordeWind);
    c.refillStamina();
  }

  /** The arena's display objects (tests and tools inspect props and wall sections). */
  get arenaView(): ArenaView | null {
    return this.view;
  }

  get world(): Container | null {
    return this.view?.world ?? null;
  }

  /** The floor layer (world metres through the floor projection): debug collider outlines go here. */
  get floorLayer(): Container | null {
    return this.view?.floor ?? null;
  }

  /** 4 vs 4: every fighter's team and health for the roster strip (null in every other fight). */
  get teamRoster():
    | { id: string; team: 'player' | 'opponent'; hp: number; hpLeft: number; ko: boolean; own: boolean }[]
    | null {
    if (this.squad.length <= 2) return null;
    return [this.playerFighter, this.dummyFighter, ...this.squad].map((f) => ({
      id: f.def.id,
      team: f.team,
      hp: f.combatant.health / Math.max(1, f.combatant.healthMax),
      hpLeft: Math.ceil(Math.max(0, f.combatant.health)),
      ko: f.combatant.isKo,
      own: f === this.playerFighter && !this.match?.spectate,
    }));
  }

  /** The fighters whose bars a spectator of a 4 vs 4 sees at the top, by team. */
  private readonly watched: Record<'player' | 'opponent', FighterEntity[]> = { player: [], opponent: [] };

  /** Top HUD (PRS-10): both fighters, the match clock and the player's last action. */
  get topHud(): TopHudState {
    const side = (f: FighterEntity): HudFighter => {
      const c = f.combatant;
      const status: string[] = [];
      if (c.isKo) status.push('ko');
      else {
        if (c.state === 'knockdown' || c.state === 'gettingUp') status.push('down');
        if (c.state === 'guarding') status.push('guarding');
      }
      return {
        id: f.def.id,
        name: f.def.displayName,
        hp: c.health,
        maxHp: c.healthMax,
        stamina: c.stamina,
        maxStamina: c.stats.maxStamina,
        status,
        effects: fighterEffects(f, this.abilities?.world ?? null),
        portrait:
          f.def.effects.head === 'brute'
            ? 'brute'
            : f.def.capabilities.usesFireEffects && f.def.effects.head === 'flame'
              ? 'flame'
              : 'round',
        colour: `#${f.def.look.limb.toString(16).padStart(6, '0')}`,
        armour: c.crystalArmourHp > 0 ? { hp: c.crystalArmourHp, max: c.crystalArmourMaxHp } : null,
        ...(c.ward && { spirits: this.spiritShares(f), bubble: c.ward.wholeness }),
        electric: f.caster?.kit.ult.id === 'voltOverdrive' ? electricStage(c.electricDamage) : null,
        move: (() => {
          const mc = this.moveCalls.get(f);
          return mc && mc.untilS > this.simTimeS && mc.move.name ? mc.move : null;
        })(),
      };
    };
    // 2 vs 2: each side's second fighter, shown like the first.
    const mate = (team: 'player' | 'opponent') => {
      const m = this.squad.find((o) => o.team === team);
      return m ? side(m) : null;
    };
    if (this.squad.length === 6 && this.match?.spectate) {
      const bars = (team: 'player' | 'opponent') => {
        const all = [this.playerFighter, this.dummyFighter, ...this.squad].filter((f) => f.team === team);
        this.watched[team] = weakestTwo(all, this.watched[team], (f) => (f.combatant.isKo ? 0 : f.combatant.health));
        const [first, second] = this.watched[team];
        return [side(first ?? all[0]!), second ? side(second) : null] as const;
      };
      const [left, leftMate] = bars('player');
      const [right, rightMate] = bars('opponent');
      return {
        left,
        right,
        leftMate,
        rightMate,
        timerS: this.simTimeS,
        lastAction: this.lastActionName,
        crowd: 'weakest',
      };
    }
    return {
      left: side(this.playerFighter),
      right: side(this.dummyFighter),
      timerS: this.simTimeS,
      lastAction: this.lastActionName,
      leftMate: mate('player'),
      rightMate: mate('opponent'),
      // 4 vs 4: your own bar while you play; the strips at the sides show all eight.
      ...(this.squad.length === 6 ? { crowd: 'own' as const } : {}),
    };
  }

  /** Are this fighter's effects listed at the edge of the screen? In a 4 vs 4 only your own are, and none for a spectator. */
  private listsEffectsOf(f: FighterEntity): boolean {
    if (f === this.playerFighter) return this.squad.length !== 6 || !this.match?.spectate;
    return this.squad.length !== 6 && (f === this.dummyFighter || this.squad.includes(f));
  }

  /** Ultimates that landed since the last call (the HUD plays the showcase, PRS-8). */
  drainShowcases(): number {
    const n = this.showcases;
    this.showcases = 0;
    return n;
  }

  get player(): PlayerState {
    const f = this.playerFighter;
    const hand = this.handOf(f);
    const v = f.body?.linvel() ?? { x: 0, y: 0 };
    return {
      x: f.x,
      y: f.y,
      speed: Math.hypot(v.x, v.y),
      heightM: f.hop.heightM,
      airborne: f.airborne,
      facing: f.facing,
      jumps: f.jumps,
      attack: f.combo.attack?.id ?? null,
      comboStep: f.combo.step,
      hits: f.hits,
      hp: f.combatant.hp,
      stamina: hand.combatant.stamina,
      state: f.combatant.state,
      ability: f.caster?.cast?.def.id ?? null,
      meter: f.caster?.meter ?? 0,
      burning: f.combatant.burning,
      carrying: f.carrying?.placement.kind ?? null,
      lifting: f.liftS > 0,
      blindS: f.combatant.blindLeftS,
      glareS: f.combatant.glareLeftS,
      blindFrom: f.combatant.blindSource,
      splatS: f.combatant.inkSplatLeftS,
      darkS: f.combatant.darkLeftS,
      sightM: f.combatant.sightM,
      veilS: f.combatant.veilLeftS,
      veil: f.combatant.veilOf,
      ...this.shadeSight(f),
      nightVisionS: f.buff?.darkensFoes
        ? f.buff.leftS
        : // Vexoris is immune to his own fog and sees clearly through it, tinted green.
          (this.abilities?.world.clouds.some(
              (c) =>
                c.fog &&
                Number.isFinite(c.fog.sightM) && // a slow field (Chronos) does not tint his own view green
                c.casterId === f.name &&
                c.ageS >= c.armS &&
                Math.hypot(f.x - c.x, f.y - c.y) <= c.radiusM,
            ) ?? false)
          ? 1
          : 0,
      fogS: f.combatant.fogLeftS,
      decayS: f.combatant.decayLeftS,
      beamAiming: this.abilities?.world.beams.some((b) => b.casterId === f.name) ?? false,
      utility: hand.carrying ? 'throw' : this.pickupFor(hand) ? 'pickup' : 'jump',
      dodgeReady: hand.combatant.dodgeReadiness,
    };
  }

  /** The player's ability buttons for the HUD (cooldowns, costs, meter). */
  get abilityHud(): AbilityHudState | null {
    return this.abilities?.hud(this.handOf(this.playerFighter)) ?? null;
  }

  get dummy(): DummyState {
    const f = this.dummyFighter;
    const v = f.body?.linvel() ?? { x: 0, y: 0 };
    return {
      x: f.x,
      y: f.y,
      speed: Math.hypot(v.x, v.y),
      knockedBack: f.knockFlightS > 0,
      burning: f.combatant.burning,
      hp: f.combatant.hp,
      downTimeS: f.combatant.downTimeS,
      getUpProgress: f.combatant.getUpProgress,
      state: f.combatant.state,
      attack: f.combo.attack?.id ?? null,
    };
  }

  get doorStates(): DoorState[] {
    return this.doors.map((d) => ({ id: d.spec.id, broken: d.broken, brokenBy: d.brokenBy, open: d.open }));
  }

  /** Combat events since the last call (for floating numbers and callouts). */
  drainEvents(): CombatEvent[] {
    return this.events.splice(0, this.events.length);
  }

  /** Screen position (CSS px) of a world point (z metres up) under the current camera. */
  worldToScreen(x: number, y: number, z = 0): { x: number; y: number } | null {
    const w = this.view?.world;
    if (!w) return null;
    const p = iso(x, y, z);
    return { x: w.position.x + p.x * w.scale.x, y: w.position.y + p.y * w.scale.y };
  }

  /** Whether a floor spot is inside the camera's view (with a metre to spare, so nothing appears half on the edge). */
  private onScreen(at: { x: number; y: number }): boolean {
    const camera = this.camera;
    if (!camera) return false;
    const { width, height } = this.viewport();
    const scale = cameraScale(width, height, camera.shortSideM);
    const p = iso(at.x, at.y, 0.8);
    return Math.abs(p.x - camera.x) < width / scale / 2 + 1 && Math.abs(p.y - camera.y) < height / scale / 2 + 1;
  }

  /** The whole arena (walls and the tallest props included) in view units: camera limits and overview. */
  private viewBounds(): { minX: number; minY: number; maxX: number; maxY: number } {
    const t = this.arena.wallThicknessM;
    const tall = this.arena.look.cage ? CAGE_WALL_M : Math.max(2.4, tallestPropM(this.arena.props));
    // A cage arena shows its hall and spectators too.
    const margin = this.arena.look.cage ? CAGE_MARGIN_M : t;
    return isoBounds(-margin, -margin, this.arena.widthM + margin, this.arena.heightM + margin, 0, tall);
  }

  async load(): Promise<void> {
    const arena = this.arena;
    const physics = new PhysicsWorld();
    this.physics = physics;
    addArenaColliders(physics, arena, false); // props get their own bodies: they move and break
    this.props = new ArenaProps(arena, physics);
    // The AI's walking map round walls and furniture (REQ-AI-5), refreshed as furniture moves.
    this.nav = new NavGrid(arena.widthM, arena.heightM, NAV_CELL_M);
    this.nav.rebuild((at) => this.navBlocked(at));
    this.climbing = new SceneClimbing(this.props, physics, {
      onLand: (f, { dropM, kind }) => {
        // Landing reactions by the real drop (owner, 13/11/2026; no damage and no knock-down since 20/11/2026): a knee
        // bend, or a firm squat that holds briefly. Falling never hurts and never leaves anyone flat.
        // A low or short hop touches down with no squat, and moving forward carries a soft landing through (owner, 10/12/2026).
        const v = f.body?.linvel() ?? { x: 0, y: 0 };
        const dip = landingDip(dropM, Math.hypot(v.x, v.y));
        f.landDip = dip > 0 ? { depth: dip, ageS: 0 } : null;
        if (kind === 'firm') f.landHoldS = Math.max(f.landHoldS, firmHoldS(dropM));
        if (kind !== 'soft') {
          this.characterSound(f, 'land', 1);
          this.queueSound('wall-thud', Math.min(1.3, 0.4 + dropM * 0.25));
          this.shake.addTrauma(Math.min(0.5, (dropM - 1) * 0.15));
        }
      },
    });
    this.doors = (arena.doors ?? []).map((spec) => new BreakableDoor(spec, physics));
    this.walls = new BreakableWalls(arena.interiorWalls ?? [], physics);
    this.abilities = new SceneAbilities(
      () => this.fighters,
      (attacker, target, strike) => this.applyStrike(attacker, target, strike),
      physics,
      this.props,
      this.doors,
      () => this.shake.addTrauma(0.35),
      this.walls,
    );
    this.abilities.seenAt = (viewer, target) => this.seenAt(viewer, target);
    this.abilities.random = () => this.rng();
    this.abilities.routeSource = (from, to) => this.leapRoute(from, to);
    this.abilities.boundsSource = () => ({ w: this.arena.widthM, h: this.arena.heightM, round: this.arena.round });
    this.abilities.steerSource = (f, fresh) => this.beamSteer(f, fresh);
    this.abilities.moveSource = (f) => this.steeringOf(f);
    this.abilities.releaseAimSource = (f, def) => this.aiBeamAim(f, def);
    this.abilities.summonSource = (f, spec) => this.callMinions(f, spec);
    this.abilities.standingSource = (f) => this.summons.standing(f);
    this.abilities.handSource = (f, steered) => {
      const to = steered ? this.kingOf(f) : f;
      if (!to || !this.takeInHand(f, steered)) return false;
      this.abilities?.emit({
        ...{ kind: 'impact', ability: 'jadeMonkeyKing', vfx: 'king-order', sfx: 'king-order' },
        ...{ x: to.x, y: to.y },
      });
      return true;
    };
    this.abilities.personaSource = (f, def) => this.takePersona(f, def);
    this.abilities.dropSource = (f) => this.dropCarried(f, 0);
    this.abilities.summonRoom = (f, spec) => this.summons.room(f, spec);
    this.abilities.teleportSource = (f, to) => this.teleportTo(f, to);
    this.abilities.imageSpotSource = (at) => this.imageSpot(at);
    this.abilities.arenaSizeSource = () => ({ w: this.arena.widthM, h: this.arena.heightM });
    this.abilities.tossTarget = (f, rangeM) => this.tossCandidate(f, rangeM) !== null;
    this.abilities.tossSource = (f, spec) => this.telekineticToss(f, spec);
    this.abilities.onDrain = (by, target, healed) => {
      this.drainFx.push({ by, target, ageS: 0, count: Math.min(16, 5 + Math.round(healed / 2)) });
    };
    // Only the fighter the player steers gets the "no object in reach" notice; a computer fighter's refused cast stays silent.
    this.abilities.onBlocked = (f, block) => {
      if (f !== this.playerFighter || this.match?.spectate) return;
      this.events.push({
        kind: block === 'condition' ? 'condition' : 'noObject',
        target: f.name,
        x: f.x,
        y: f.y - headTop(f),
        amount: 0,
      });
    };
    this.abilities.standableSource = (p, furniture) => this.standableAt(p, furniture);
    this.abilities.onTimeStop = (casterId, on) => (on ? this.beginTimeStop(casterId) : this.endTimeStop());
    this.view = buildArenaView(arena);
    this.debrisView = new DebrisView(this.view.actors);
    this.occlusion = new OcclusionFader();
    this.view.occluders.forEach((node, i) => {
      this.occlusion?.add(
        node,
        undefined,
        this.view?.occluderRects[i] ?? undefined,
        undefined,
        this.view?.occluderHeights[i],
      );
    });
    this.wallPieces = this.view.occluders.flatMap((node, i) => {
      const rect = this.view?.occluderRects[i];
      return rect ? [{ node, rect }] : [];
    });
    for (const [i, node] of this.view.props) {
      const p = arena.props[i];
      // Wall-like props (cubicle and glass partitions) follow the same shared rules as the walls: behind a fighter
      // they stay solid and behind him; in front of him they may fade.
      if (p && WALL_LIKE_PROPS.has(p.kind)) {
        const { w, d } = footprint(p);
        const rect = { x0: p.x - w / 2, y0: p.y - d / 2, x1: p.x + w / 2, y1: p.y + d / 2 };
        this.occlusion.add(node, undefined, rect);
        this.wallPieces.push({ node, rect });
      } else if (p) {
        const { w, d, h } = footprint(p);
        // Furniture fades only when it really stands in front of a fighter along the camera's line, never when a fighter is on or beside it.
        this.occlusion.add(node, Math.max(w, d) >= BULKY_SPAN_M ? BULKY_ALPHA : undefined, undefined, {
          rect: { x0: p.x - w / 2, y0: p.y - d / 2, x1: p.x + w / 2, y1: p.y + d / 2 },
          topM: h,
        });
      } else this.occlusion.add(node);
    }
    this.vfx = new AbilityVfx();
    this.vfx.attach(this.view.floor, this.view.world, this.view.actors.container);
    this.overlay = new Container();
    this.overlay.label = 'fighter-overlay';
    for (const f of this.fighters) f.attach(physics, this.view.actors, this.overlay);
    // 2 vs 2: stand each partner on free ground beside the first fighter of their side.
    for (const m of this.squad) {
      const base = m.team === 'player' ? arena.playerStart : arena.dummyStart;
      if (this.squadStarts && physics.isFree({ x: m.x, y: m.y }, m.def.body.footRadiusM)) {
        m.faceToward(m.team === 'player' ? 1 : -1, 0);
        continue;
      }
      const spots = [-1, 1].flatMap((sg) =>
        [SQUAD_SPREAD_M, SQUAD_SPREAD_M * 0.6, SQUAD_SPREAD_M * 1.5].map((d) => ({ x: base.x, y: base.y + sg * d })),
      );
      const free = spots.find(
        (at) =>
          physics.isFree(at, m.def.body.footRadiusM) &&
          Math.hypot(at.x - this.playerFighter.x, at.y - this.playerFighter.y) > 1,
      );
      if (free) m.placeAt(free);
      m.faceToward(m.team === 'player' ? 1 : -1, 0);
    }
    if (this.squadStarts) {
      this.playerFighter.faceToward(1, 0);
      this.dummyFighter.faceToward(-1, 0);
    }
    // 2 vs 2 (owner, 30/11/2026): blue rings under your side (yours a little stronger), red under the opponents.
    // 4 vs 4 (owner, 17/12/2026): and a soft team-coloured glow round each body, so eight fighters read at a glance.
    if (this.squad.length > 0)
      for (const f of this.fighters) {
        if (!f.view) continue;
        const mine = f.team === this.playerFighter.team;
        const own = f === this.playerFighter;
        const colour = own ? TEAM_OWN_GOLD : mine ? TEAM_RING_BLUE : TEAM_RING_RED;
        f.view.teamRing = { colour, strong: own };
        f.view.teamMarker = { colour, own };
        if (this.squad.length > 2) f.view.aura = { colour, strength: own ? 0.9 : 0.6 };
      }
    for (const f of [
      ...(this.bossSides.player ? [this.playerFighter] : []),
      ...(this.bossSides.opponent ? [this.dummyFighter] : []),
    ]) {
      // Each boss its own figures (owner, 18/12/2026: every boss unique; `BOSS_PROFILES`).
      const t = bossTraitsFor(f.def.id);
      f.combatant.bossGuard = {
        knockbackTaken: t.knockbackTaken,
        stunTaken: t.stunTaken,
        knockbackDealt: t.knockbackDealt,
        whiffRecoveryS: t.whiffRecoveryS,
      };
      f.combatant.abilityPace = t.pace;
      if (f.view) f.view.aura = { colour: BOSS_AURA_COLOUR, strength: 1, outline: true };
    }
    this.view.world.addChild(this.overlay);
    this.parent.addChild(this.view.world);

    this.camera = new FollowCamera(iso(this.playerFighter.x, this.playerFighter.y), this.viewBounds());
  }

  private standingPropCache: PropPiece[] | null = null;

  /** Fixed furniture and its footprint, for the rule that keeps it behind the walls that hide it (cut-away arenas only: no other arena has walls tall enough to matter). */
  private standingProps(): readonly PropPiece[] {
    const view = this.view;
    if (!view || this.arena.look.cutawayM === undefined) return [];
    if (!this.standingPropCache) {
      this.standingPropCache = [];
      this.arena.props.forEach((p, i) => {
        const k = PROP_KINDS[p.kind];
        const node = view.props.get(i);
        if (!node || (k as { decal?: boolean }).decal || k.movable || (p.elevationM ?? 0) > 0) return;
        const f = footprint(p);
        this.standingPropCache!.push({
          node,
          rect: { x0: p.x - f.w / 2, y0: p.y - f.d / 2, x1: p.x + f.w / 2, y1: p.y + f.d / 2 },
        });
      });
    }
    return this.standingPropCache.filter((q) => !q.node.destroyed && q.node.visible);
  }

  /**
   * Depth against furniture and every other standing object (owner, 02/12/2026 and 24/12/2026). A piece has one depth key, taken from its nearest
   * corner, so someone standing just in front of the west end of a block (or any piece, thrown and landed ones too) sorted behind it, and the other way
   * about. Each frame every figure is compared with the footprint of each piece near it, where that piece is now: south or east of it is in front,
   * north or west is behind, and standing on it is over it.
   */
  private depthAgainstProps(): void {
    const view = this.view;
    if (!view) return;
    const pieces: (Rect & { key: number })[] = [];
    for (const prop of this.props?.props ?? []) {
      const node = view.props.get(prop.index);
      if (!node || node.destroyed || !node.visible || prop.broken || prop.held || prop.flight) continue;
      if (!prop.kind.solid || prop.placement.kind === 'platform') continue;
      if ((prop.placement.elevationM ?? 0) > 0 && !this.grounded.has(prop.index)) continue; // on a desk: it sorts with its desk
      const { x, y } = prop.pose;
      const { w, d } = prop.size;
      pieces.push({ x0: x - w / 2, y0: y - d / 2, x1: x + w / 2, y1: y + d / 2, key: view.actors.keyOf(node) });
    }
    const near = 0.35;
    const images = this.imageFigures();
    const figures = [
      ...this.fighters.flatMap((f) => (f.view ? [{ view: f.view, x: f.x, y: f.y, floorM: f.hop.floorM ?? 0 }] : [])),
      ...images.map((i) => ({ ...i, floorM: 0 })),
    ];
    for (const f of figures) {
      const node = f.view.root;
      const key = view.actors.keyOf(node);
      /** The lowest piece it must be drawn under, and the highest it must be drawn over. */
      let under = Number.POSITIVE_INFINITY;
      let over = Number.NEGATIVE_INFINITY;
      for (const w of pieces) {
        const gap = Math.hypot(Math.max(w.x0 - f.x, 0, f.x - w.x1), Math.max(w.y0 - f.y, 0, f.y - w.y1));
        // Only pieces in the same upright strip of the screen (the camera's diagonal) can cover the figure or be covered by it.
        const across = f.x - f.y;
        if (
          gap > DEPTH_NEAR_M ||
          across < w.x0 - w.y1 - FIGURE_HALF_ACROSS_M ||
          across > w.x1 - w.y0 + FIGURE_HALF_ACROSS_M
        )
          continue;
        const inFront = (f.y >= w.y1 && f.x > w.x0 - near) || (f.x >= w.x1 && f.y > w.y0 - near);
        const behind = (f.y <= w.y0 && f.x < w.x1 + near) || (f.x <= w.x0 && f.y < w.y1 + near);
        if (inFront || (gap === 0 && f.floorM > 0)) over = Math.max(over, w.key);
        else if (behind) under = Math.min(under, w.key);
      }
      // A figure of an illusion passing over furniture is drawn over it, not behind it.
      if (this.illusionFigure(f.view))
        for (const w of pieces)
          if (f.x >= w.x0 && f.x <= w.x1 && f.y >= w.y0 && f.y <= w.y1) over = Math.max(over, w.key);
      view.actors.setBias(node, longPieceKey(key, under, over) - key);
    }
  }

  /** Every illusion image drawn this frame. */
  private imageFigures(): readonly { view: StickmanView; x: number; y: number }[] {
    if (this.illusionImages.size === 0 && this.shadeImages.size === 0) return NO_FIGURES;
    return [...this.illusionImages.values(), ...this.shadeImages.values()].flatMap((i) => i.standing);
  }

  /** Is this view one of an illusion's images? */
  private illusionFigure(view: StickmanView): boolean {
    return this.imageFigures().some((i) => i.view === view);
  }

  /** Put the dummy back on its feet at a spot, at rest and healthy (Practice Zone respawn, REQ-MOD-5; tests). */
  respawnDummy(at: { x: number; y: number }): void {
    this.dummyFighter.combatant.reset();
    this.dummyFighter.combo.interrupt();
    this.dummyFighter.placeAt(at);
  }

  /** Test impact (debug key P while the overlay is on): shake plus zoom punch. */
  debugImpact(strength = 0.6): void {
    this.shake.addTrauma(strength);
    this.shake.punch(strength * 0.08);
  }

  update(realStepS: number): void {
    if (!this.physics) return;
    this.applyRefits();
    // Hit-stop: the whole fight freezes for a few frames on impact (PRS-3).
    if (this.hitstopS > 0) {
      this.hitstopS = Math.max(0, this.hitstopS - realStepS);
      // A clash's own clock never stops for an impact frame: its mash window is the same length however many beats freeze the picture.
      if (this.clashes.active) this.clashes.step(realStepS, this.simTimeS);
      return;
    }
    // Clash slow motion (owner, 20/12/2026): everything in the scene (fighters, minions, abilities, physics) advances by the scaled step, so cooldowns, stuns
    // and statuses slow together and stay in step with each other. The clash itself and its mash window run on the real step.
    const stepS = realStepS * this.clashes.timeScale;

    this.simTimeS += stepS;
    if (!this.intro && !this.matchResult) this.combatS += stepS;
    this.stepCounters(stepS);
    for (const f of this.fighters) {
      if (this.isFrozen(f)) continue; // Time Stop: its timers, statuses, cooldowns and meters wait where they are
      if (f.scriptedAttack) {
        f.scriptedAttack.t += stepS;
        if (f.scriptedAttack.t >= attackDuration(f.scriptedAttack.timing)) f.scriptedAttack = null;
      }
      if ((f.persona || f.unmorph) && stepPersona(f, stepS)) this.endPersona(f);
      const wasKo = f.combatant.isKo;
      const burned = f.combatant.update(stepS);
      // Curse of Decay ran out: the rot flakes away from the body with a dry crumble.
      if (f.combatant.decayEnded)
        this.abilities?.emit({
          kind: 'release',
          ability: 'decay-end',
          vfx: 'decay-fade',
          sfx: 'decay-fade',
          x: f.x,
          y: f.y,
        });
      if (burned > 0) this.showBurn(f, burned);
      if (!wasKo && f.combatant.isKo) this.abilities?.interrupt(f, true); // burned out
      f.burnTextS = Math.max(0, f.burnTextS - stepS);
      f.flashS = Math.max(0, f.flashS - stepS);
      f.sinceFlashS += stepS;
      f.shieldS = Math.max(0, f.shieldS - stepS);
      const immune = f.buff?.immune === true && !f.combatant.isKo;
      f.combatant.immune = immune;
      if (f.caster) f.caster.immune = immune;
      // Wither Spores: cooldowns recover slowly while it lasts.
      f.witherS = f.combatant.isKo || immune ? 0 : Math.max(0, f.witherS - stepS);
      if (f.witherS <= 0) f.witherFactor = 1;
      if (f.caster) f.caster.recoveryScale = f.witherS > 0 ? f.witherFactor : 1;
      f.combatant.dodgeRate = f.buff?.dodgeFactor ?? 1;
      if (f.caster) f.caster.frozen = f.combatant.lockedOut; // Blinding Light: cooldowns and the ultimate meter stand still
      // Vesper's bat kit follows the buff, however it ends (time, a blow, a KO).
      f.caster?.setBat(!!f.buff?.batForm && !f.combatant.isKo);
      if (f.spitGapS > 0) f.spitGapS -= stepS;
      if (f.spitPoseS > 0) {
        f.spitPoseS -= stepS;
        if (f.spitPoseS <= 0 && !f.summon) f.minionPose = null;
      }
      // An enemy's ultimate keeps whoever is down on the floor, so it cannot be dodged (capped, in case one never reports its end).
      if (f.ultAttackS > 0 && f.ultAttackS <= ULT_HOLD_MAX_S && !f.combatant.isKo)
        for (const o of this.fighters) if (o.team !== f.team) o.combatant.holdDown();
      // A timed self-buff runs out (or ends at a KO).
      if (f.buff) {
        f.buff.leftS -= stepS;
        if (f.buff.healPerS && !f.combatant.isKo) f.combatant.heal(f.buff.healPerS * stepS); // Ability Studio: heal over time
        if (f.buff.mendSpirits) this.abilities?.mend(f, (f.buff.mendSpirits * stepS) / f.buff.durationS);
        if (f.buff.leftS <= 0 || f.combatant.isKo) {
          // Hit Me If You Dare ends: the still seconds turn into the payback (extra damage for every hit he took).
          const payback = f.buff.retaliation && !f.combatant.isKo ? this.startPayback(f) : null;
          if (payback)
            f.buff = payback; // the ability's cooldown still waits (`buffSourceId` stays) until the payback is over
          else {
            f.buff = null;
            f.buffSourceId = null;
            if (f.caster) f.caster.cooldownScale = 1;
          }
          f.combatant.damageTakenScale = 1;
          f.combatant.knockdownImmune = false;
          f.retaliationHits = 0;
        }
      }
      // Crystal Fists last a few seconds; a KO or another ability ends them early. A hit does not.
      if (f.heldWeapon) {
        f.weaponLeftS -= stepS;
        const castingOther =
          f.caster?.cast != null &&
          f.caster.cast.def.delivery.type !== 'arsenal' &&
          !f.buff?.sovereign && // the Sovereign keeps his weapon through other casts
          f.heldWeapon !== 'reapers'; // the reaper chains stay wrapped on for their whole time
        if (f.weaponLeftS <= 0 || f.combatant.isKo || castingOther) this.abilities?.disarm(f);
      }
      f.recoilS = Math.max(0, f.recoilS - stepS);
      f.appearS = Math.max(0, f.appearS - stepS);
      f.knockFlightS = Math.max(0, f.knockFlightS - stepS);
      f.attackCooldownS = Math.max(0, f.attackCooldownS - stepS);
      // A minion or zombie put down by a fighter gets that fighter's finisher too (owner, 18/12/2026); one that only ran out its time just fades.
      if (f.finisher === undefined && f.combatant.isKo && !f.combatant.expired && !f.combatant.serverHealth)
        f.finisher = this.finisherWinner(f);
      // Fighters get back up; summoned minions crumble away instead (SceneSummons).
      // (In a tournament match nobody gets back up: a KO ends the match.)
      if (f.combatant.isKo && f.combatant.koAge >= DEFENCE.koRespawnS && !f.summon && !this.match && !this.solo)
        f.respawn();
    }

    if (this.teams && !this.intro && !this.matchResult && !this.stopOwner) this.teams.step(stepS);
    if (this.match) this.decideMatch();
    this.climbing?.refresh();
    if (this.intro) {
      // The countdown (owner, 13/11/2026): both fighters stand still and nothing can be done until
      // the voice says FIGHT. Inputs pressed meanwhile are dropped, not queued.
      if (!this.intro.serverClock && !this.intro.held) this.intro.t += stepS;
      this.dropPlayerInputs();
      for (const f of this.fighters) this.stepFighter(f, stepS, this.warmupMove(f), false);
      this.holdWarmupRadius();
      // The circles start to go the moment the count is over, on the FIGHT call (owner, 23/12/2026), not after the hold that follows it.
      if (this.intro.t >= FIGHT_INTRO.fightAtS) this.releaseWarmupRings();
      else this.warmupFade = null;
      if (this.intro.t >= FIGHT_INTRO.combatAtS) {
        this.intro = null;
        this.warmupAnchor.clear();
        // Nothing pressed during the hold is saved up for the first frame of the fight.
        this.dropPlayerInputs();
      }
    } else {
      // Time Stop: only the one who stopped time acts; everyone else is held (their inputs and AI do not run).
      const stopped = this.stopOwner !== null;
      if (!stopped) this.clashes.step(realStepS, this.simTimeS);
      // Watching an AI battle (Tournament spectator mode): the AI plays both sides.
      if (this.match?.spectate) {
        this.dropPlayerInputs(); // a spectator controls neither fighter
        if (!this.isFrozen(this.playerFighter) && !this.clashes.holds(this.playerFighter))
          this.controlAi(this.playerFighter, stepS, this.nearestFoe(this.playerFighter));
      } else if (!this.isFrozen(this.playerFighter) && !this.clashes.holds(this.playerFighter))
        this.controlHuman(this.playerFighter, stepS);
      else if (!this.clashes.holds(this.playerFighter)) this.dropPlayerInputs();
      this.trackLastAction();
      // A fighter opponent (one with an ability kit) is played by the fighter AI; the training
      // dummy keeps its own behaviour (owner, 13/11/2026).
      if (this.humanOpponent) {
        const them = this.humanOpponent;
        if (this.clashes.holds(this.dummyFighter)) {
          /* locked in the clash: the clash itself moves it */
        } else if (!this.isFrozen(this.dummyFighter))
          this.asHuman(them, () => this.controlHuman(this.dummyFighter, stepS));
        else this.asHuman(them, () => this.dropPlayerInputs(this.dummyFighter));
      } else if (!this.solo && !this.isFrozen(this.dummyFighter) && !this.clashes.holds(this.dummyFighter)) {
        if (this.dummyFighter.caster) this.controlAi(this.dummyFighter, stepS, this.nearestFoe(this.dummyFighter));
        else this.controlDummy(this.dummyFighter, stepS);
      }
      for (const m of this.squad) {
        if (this.clashes.holds(m)) continue; // locked in the clash
        const human = this.humanOf(m);
        if (!human) {
          if (!this.isFrozen(m)) this.controlAi(m, stepS, this.nearestFoe(m));
        } else if (!this.isFrozen(m)) this.asHuman(human, () => this.controlHuman(m, stepS));
        else this.asHuman(human, () => this.dropPlayerInputs(m));
      }
      if (!stopped) {
        this.summons.update(stepS);
        this.stepWards();
        this.horde?.step(stepS);
        if (!this.solo) this.clashes.maybeStart(this.simTimeS);
        this.stepCourse(stepS);
      }
    }
    if (this.abilities) this.abilities.world.update(stepS, this.abilities);
    if (!this.stopOwner) for (const f of this.fighters) this.checkDoorImpact(f, stepS);
    if (this.doors.length > 0 && !this.stopOwner) {
      const traffic = this.fighters.map((f) => ({
        x: f.x,
        y: f.y,
        radiusM: f.def.body.footRadiusM,
        // Only a fighter on their feet pushes a door open (a flying kick still smashes it).
        moveX: f.airborne ? 0 : f.moveIntent.x,
        moveY: f.airborne ? 0 : f.moveIntent.y,
      }));
      for (const door of this.doors) door.updateTraffic(traffic, stepS);
    }
    if (!this.stopOwner) {
      for (const door of this.doors) door.update(stepS);
      this.stepLevitations(stepS);
      this.checkThrownHits();
      this.props?.update(stepS);
      for (const blast of this.props?.drainBlasts() ?? []) this.carBlast(blast);
    }
    this.propFeedback();

    for (const f of this.fighters) {
      Object.assign(f.prev, f.curr);
      f.prevHop = f.hop.heightM;
    }
    const flying = this.fighters.map((f) => (f.knockFlightS > 0 && f.body ? { f, v: f.body.linvel() } : null));
    for (const f of this.fighters) this.climbing?.beforePhysics(f, !!this.abilities?.world.shades.rushing(f.name));
    this.physics.step(stepS);
    for (const f of this.fighters) {
      // Never stand inside a wall or planted furniture (B3); climbing fighters are placed on purpose.
      if (this.isFrozen(f)) continue;
      if (f.body) this.physics.depenetrate(f.body, f.def.body.footRadiusM, f.overFurniture);
      const p = f.body?.translation();
      if (p) Object.assign(f.curr, { x: p.x, y: p.y });
      this.keepInsideMap(f);
      this.climbing?.afterPhysics(f);
      this.pinTrapped(f);
    }
    for (const fl of flying) if (fl) this.wallImpact(fl.f, fl.v);
  }

  /**
   * Crystal Prison (owner, 26/11/2026): a fighter locked in the crystals stays in its exact position, whatever hits, pulls, pushes, launches
   * or teleports it, until the prison ends; so does the monk in his bubble. The spot is taken when the lock begins and re-imposed after every physics step.
   */
  private pinTrapped(f: FighterEntity): void {
    if (!f.body || f.combatant.isKo || !(f.combatant.trapped || f.combatant.seated)) {
      f.trapAnchor = null;
      return;
    }
    const p = f.body.translation();
    f.trapAnchor ??= { x: p.x, y: p.y };
    if (Math.hypot(p.x - f.trapAnchor.x, p.y - f.trapAnchor.y) > 1e-6) f.body.setTranslation(f.trapAnchor, true);
    f.body.setLinvel({ x: 0, y: 0 }, true);
    f.knockFlightS = 0;
    Object.assign(f.curr, f.trapAnchor);
  }

  /** Movement, jump, Button 1 (tap = attack, hold = block) and dodge for the player. */
  private controlPlayer(f: FighterEntity, stepS: number): void {
    // 3 vs 3: Tag swaps in the next teammate (the incoming fighter takes over from here).
    if (this.intents.consumeTag()) {
      // Online the server decides every tag (a press is only sent to it); a client waits for the snapshot that brings the teammate in.
      if (this.teams && !this.teams.serverDriven && this.teams.tryTag(f.team, this.canTag(f))) return;
    }
    const c = f.combatant;
    // Inside Rift Emergence's portal there is nothing to do but steer the exit (the ability reads the movement input itself).
    if (this.insidePortal(f)) {
      this.intents.consumeMeleeEdges();
      while (this.intents.consumeAbility()) {
        /* dropped */
      }
      while (this.intents.consumeInteract()) {
        /* dropped */
      }
      this.intents.consumeDodge();
      this.intents.consumeJump();
      this.intents.consumeHeavy();
      this.intents.consumeAimCancel();
      if (c.state === 'guarding') c.setGuard(false);
      f.meleeTracking = false;
      f.sprinting = false;
      this.stepFighter(f, stepS, { x: 0, y: 0 }, false);
      return;
    }
    const air = f.airborne;
    const jumpFromUtility = this.stepInteract(f, stepS);
    if (f.carrying) {
      // Hands full: the combat buttons do nothing until it is thrown or put down (CONTROL_SCHEME §2).
      this.intents.consumeMeleeEdges();
      // Hands full, except for an ability made for it (Bohemeth's Spin Cycle swings what he holds).
      const held = this.intents.consumeAbility();
      if (held && f.liftS <= 0 && f.caster?.def(held).delivery.type === 'spin' && this.abilities && !f.caster.cast)
        this.lastAbilityBlock = this.abilities.tryCast(f, held);
      this.intents.consumeAimCancel();
      this.intents.consumeHeavy();
      if (c.state === 'guarding') c.setGuard(false);
      f.meleeTracking = false;
      if (this.intents.consumeDodge() && f.liftS <= 0 && !air && c.tryDodge()) this.startDodge(f, this.intents.move);
      if (f.liftS > 0) {
        // Still heaving it up: rooted, no jump or dodge until it is overhead.
        f.liftS = Math.max(0, f.liftS - stepS);
        this.intents.consumeJump();
        f.sprinting = false;
        this.stepFighter(f, stepS, { x: 0, y: 0 }, false);
        return;
      }
      const slow = Math.min(
        1,
        THROWING.carrySpeedFactor(f.carrying.kind.massKg) + (f.buff?.objects?.carrySpeedBonus ?? 0),
      );
      const m = this.intents.move;
      const jump = (this.intents.consumeJump() || jumpFromUtility) && f.def.capabilities.canJump && c.canAct;
      f.sprinting = false; // no sprinting with your hands full
      this.stepFighter(f, stepS, { x: m.x * slow, y: m.y * slow }, jump);
      return;
    }

    if (this.pointAim || this.ultAimPoint) {
      // Targeting (owner, 12/11/2026): the fighter stands still while WASD (or the joystick on touch)
      // moves the target; the ability's own key confirms, Escape (or the touch ✕) cancels. Attacks,
      // jumps and dodges pressed meanwhile are dropped so nothing fires by accident.
      this.intents.consumeMeleeEdges();
      this.intents.consumeJump();
      this.intents.consumeDodge();
      this.intents.consumeHeavy();
      f.meleeTracking = false;
      if (c.state === 'guarding') c.setGuard(false);
      this.stepTargeting(f, stepS);
      f.sprinting = false;
      this.stepFighter(f, stepS, { x: 0, y: 0 }, false);
      return;
    }
    this.intents.consumeAimCancel(); // nothing being aimed: Escape just opens the settings

    // Button 1: decide tap vs hold on the fixed step.
    const { pressed, released } = this.intents.consumeMeleeEdges();
    if (pressed) {
      f.meleeTracking = true;
      f.meleeHoldS = 0;
    }
    if (f.meleeTracking && this.intents.meleeHeld && !released) {
      f.meleeHoldS += stepS;
      const canGuard = f.def.capabilities.canBlock && !air && !f.combo.attack && !f.caster?.cast;
      if (f.meleeHoldS >= DEFENCE.blockHoldS && canGuard) c.setGuard(true);
    }
    if (released && f.meleeTracking) {
      const wasGuarding = c.state === 'guarding' || f.meleeHoldS >= DEFENCE.blockHoldS;
      if (!wasGuarding && c.canAct && !f.caster?.cast && f.landHoldS === 0 && !f.buff?.batForm) {
        // Which input: a firm push towards where you face is "forward" (kick strings on some movesets).
        const m = this.intents.move;
        this.softLock(f);
        f.combo.press({
          airborne: air,
          falling: air && f.hop.verticalSpeedMps < 0,
          forward: m.x * f.aim.x + m.y * f.aim.y > 0.7,
        });
      }
      f.meleeTracking = false;
    }
    if (!this.intents.meleeHeld && c.state === 'guarding') c.setGuard(false);

    // Heavy Attack (owner, 12/11/2026): the fighter's own heavy blow, from the ground.
    if (
      this.intents.consumeHeavy() &&
      c.canAct &&
      !f.caster?.cast &&
      c.state !== 'guarding' &&
      !air &&
      f.landHoldS === 0 &&
      !f.buff?.batForm // the bat's only attacks are its two abilities (Addendum 3.3)
    ) {
      this.softLock(f);
      f.combo.pressHeavy({ airborne: false, falling: false, forward: false });
    }

    // Buttons 2–5: abilities and the ultimate (a leaping ultimate is aimed first).
    // Pressed while still getting up: it waits a moment, unless it is one that works from the floor.
    const waiting = this.intents.nextAbility;
    const rising = c.state === 'gettingUp' && !(waiting && this.abilities?.startableWhileDown(f, waiting));
    const pressedSlot = this.intents.bufferedAbility(stepS, rising);
    // A firm landing squat finishes first; a switched-off button (Vesper's bat form) is dropped before anything, aiming included, can start.
    const handing = pressedSlot !== null && this.abilities?.handOver(f, pressedSlot) === true;
    const slot = handing || f.landHoldS > 0 || (pressedSlot && f.caster?.disabled(pressedSlot)) ? null : pressedSlot;
    if (slot && f.summon) this.lastAbilityBlock = this.abilities?.tryCast(f, kingSlot(slot)) ?? null;
    else if (slot && f.caster?.def(slot).delivery.type === 'leap') this.ultimatePress(f, slot);
    else if (slot && this.needsPointAim(f, slot)) this.beginPointAim(f, slot);
    else if (slot && this.abilities) {
      // Static Break bursts along the way he is moving (or straight back when he stands still).
      const d = f.caster?.def(slot).delivery;
      const m = this.intents.move;
      const evadeAim =
        (d?.type === 'parry' && d.evade) || (d?.type === 'projectile' && d.roll)
          ? Math.hypot(m.x, m.y) > 0.2
            ? { x: f.x + m.x, y: f.y + m.y }
            : { x: f.x - f.aim.x, y: f.y - f.aim.y }
          : undefined;
      this.lastAbilityBlock = this.abilities.tryCast(f, slot, evadeAim);
    }
    if (this.pointAim || this.ultAimPoint) {
      // Targeting starts: Inferno crouches to spring, Necro gathers his smoke.
      f.sprinting = false;
      this.stepFighter(f, stepS, { x: 0, y: 0 }, false);
      return;
    }

    // Dodge (the dodge key, right click or the DODGE button, never the stick alone): a quick invulnerable step the way the stick or keys point,
    // cancelling an attack (not an ability already cast).
    // A press that comes a touch early is buffered and fires the moment it can (B16).
    if (this.intents.bufferedDodge(stepS) && !air && !f.caster?.cast && f.landHoldS === 0 && c.tryDodge()) {
      this.intents.clearDodgeBuffer();
      f.combo.interrupt();
      this.startDodge(f, this.intents.move);
    }

    const jump =
      (this.intents.consumeJump() || jumpFromUtility) &&
      f.def.capabilities.canJump &&
      c.canAct &&
      c.state !== 'guarding' &&
      !(f.combo.attack && !air) &&
      !f.caster?.cast;
    // Bat form (TD-184) is always at full speed: no Shift needed.
    f.sprinting = this.intents.sprint || !!f.buff?.batForm;
    // While the player's Fire Beam pours, the touch stick aims it; keys and other devices still walk him.
    const beaming = this.abilities?.world.beams.some((b) => b.casterId === f.name) ?? false;
    this.stepFighter(f, stepS, beaming ? this.intents.moveExcluding('touch') : this.intents.move, jump);
  }

  /**
   * A player's dodge goes the way the stick or movement keys point (owner, 22/12/2026, REQ-CTL-20). With nothing held, and for the computer, it is the
   * back-step from the facing; or, with a projectile or thrown object flying at the fighter, a sidestep out of its path to the nearer side (owner,
   * 13/11/2026; `dodgeDirection`). The facing does not change during a dodge.
   */
  private startDodge(f: FighterEntity, held?: { x: number; y: number }): void {
    const push = held ? Math.hypot(held.x, held.y) : 0;
    if (held && push > DODGE_STEER_MIN) {
      Object.assign(f.dodgeDir, { x: held.x / push, y: held.y / push });
      return;
    }
    const shots: IncomingShot[] = [];
    for (const p of this.abilities?.world.projectiles ?? []) {
      const d = p.def.delivery;
      if (p.casterId === f.name || d.type !== 'projectile') continue;
      shots.push({ x: p.x, y: p.y, dirX: p.dir.x, dirY: p.dir.y, radiusM: d.radiusM });
    }
    const me = this.fighters.indexOf(f);
    for (const prop of this.props?.flying ?? []) {
      const v = prop.body?.linvel();
      if (!v || !prop.flight || prop.flight.by === me) continue;
      const speed = Math.hypot(v.x, v.y);
      if (speed < THROWING.hitMinSpeedMps) continue;
      const at = prop.body!.translation();
      shots.push({ x: at.x, y: at.y, dirX: v.x / speed, dirY: v.y / speed, radiusM: 0.5 });
    }
    const dir = dodgeDirection({ x: f.x, y: f.y, radiusM: f.def.body.footRadiusM + 0.2 }, f.aim, shots);
    Object.assign(f.dodgeDir, { x: dir.x, y: dir.y });
  }

  /** An AI's dodge that would end in a wall or a desk is turned to the nearest open side. */
  private steerDodgeClear(f: FighterEntity): void {
    const physics = this.physics;
    if (!physics) return;
    const open = (d: { x: number; y: number }) =>
      physics.isFree({ x: f.x + d.x * 1.2, y: f.y + d.y * 1.2 }, f.def.body.footRadiusM);
    const { x, y } = f.dodgeDir;
    if (open({ x, y })) return;
    const to = [
      { x: -y, y: x },
      { x: y, y: -x },
      { x: -x, y: -y },
    ].find(open);
    if (to) Object.assign(f.dodgeDir, to);
  }

  /** Notice when the player starts a new attack or ability, for the top HUD's action name. */
  private trackLastAction(): void {
    const f = this.handOf(this.playerFighter);
    const cast = f.caster?.cast;
    const attack = f.combo.attack;
    const key = cast ? `a:${cast.def.id}` : attack ? `m:${attack.id}:${f.combo.step}` : null;
    if (key && key !== this.lastActionKey) this.lastActionName = cast ? cast.def.name : this.blowName(f);
    this.lastActionKey = key;
    for (const who of [this.playerFighter, this.dummyFighter]) this.trackMove(who);
  }

  /** What the blow a fighter is throwing is called: an animal's own while he wears its shape, not the stick rap he would do himself. */
  private blowName(f: FighterEntity): string | null {
    const attack = f.combo.attack;
    const shape = this.abilities?.world.beast.of(f.name)?.d;
    return attack && shape ? (attack.heavy ? shape.heavyName : shape.tapName) : (attack?.label ?? null);
  }

  /** The move shown beside a fighter's portrait: what it is casting or swinging, kept up a moment after it ends so it can be read. */
  private trackMove(f: FighterEntity): void {
    const cast = f.caster?.cast;
    const attack = f.combo.attack;
    const key = cast ? `a:${cast.def.id}` : attack ? `m:${attack.id}:${f.combo.step}` : null;
    const prev = this.moveCalls.get(f);
    if (key && (!prev || prev.key !== key)) {
      const ultimate = cast?.def.slot === 'ult';
      const hex = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;
      const pal = cast?.def.look?.palette;
      const base = f.def.look.limb;
      this.moveCalls.set(f, {
        key,
        untilS: this.simTimeS + (ultimate ? 2.8 : 1.3),
        move: {
          name: cast ? cast.def.name : (this.blowName(f) ?? ''),
          ultimate,
          colour: hex(pal ? pal.hot : base),
          bright: hex(pal ? pal.core : 0xffffff),
        },
      });
    } else if (key && prev) prev.untilS = Math.max(prev.untilS, this.simTimeS + (prev.move.ultimate ? 1.4 : 0.5));
  }

  private readonly moveCalls = new Map<FighterEntity, { key: string; untilS: number; move: HudMove }>();

  /**
   * Wearing a shape without hands: a bat (owner, 08/12/2026) or any animal but the gorilla (owner, 25/12/2026). It drops what it held and can neither lift nor
   * throw. Nor can the Monkey King (both hands are on his staff) or the monk inside his bubble.
   */
  private handless(f: FighterEntity): boolean {
    if (f.summon || f.combatant.seated) return true;
    return !!f.buff?.batForm || (!!f.buff?.beast && !this.abilities?.world.beast.of(f.name)?.d.hands);
  }

  /**
   * Pick up / throw / put down (Phase 7, REQ-PHY-8, TD-016). Press near an object to lift it;
   * while carrying, a short press throws it at the locked target and holding puts it down.
   * The touch utility button jumps when there is nothing to grab or carry: returns true then.
   */
  private stepInteract(f: FighterEntity, stepS: number): boolean {
    let jump = false;
    const edge = this.intents.consumeInteract();
    const props = this.props;
    if (f.spinHold && !this.abilities?.world.spinOf(f.name)) f.spinHold = false; // the swing ended without a throw (interrupted)
    if (f.spinHold) return false; // swinging it: no throwing or putting down till the swing is done
    // Kurojin's Serpent (spec 5.5, owner D7): the wrapped fighter cannot pick up or throw (nor queue a throw) until the wrap ends or breaks.
    if (f.combatant.bound || this.handless(f)) {
      if (f.carrying) this.dropCarried(f, 0);
      f.interactTracking = false;
      f.interactHoldS = 0;
      // With nothing it could pick up, the touch button still makes an animal jump.
      return !!(f.buff?.beast || f.summon) && !f.combatant.bound && !!edge?.down && !!edge.orJump;
    }
    if (f.carrying && (f.carrying.broken || !f.combatant.canAct)) this.dropCarried(f, 0); // hit while carrying: it falls
    if (edge?.down) {
      if (f.carrying) {
        // A press while still lifting does nothing (it cannot be thrown before it is up).
        f.interactTracking = f.liftS <= 0;
        f.interactHoldS = 0;
      } else {
        const grab = this.pickupFor(f);
        if (grab && props && !f.airborne && !f.combo.attack && !f.caster?.cast) {
          this.liftProp(f, grab);
          f.interactTracking = false; // this press was the pickup, not a throw
        } else if (edge.orJump) {
          jump = true;
        }
      }
    }
    if (f.carrying && f.interactTracking) {
      if (this.intents.interactHeld) {
        f.interactHoldS += stepS;
        if (f.interactHoldS >= THROWING.dropHoldS) this.dropCarried(f, 0.8);
      } else if (edge && !edge.down) {
        this.throwCarried(f);
      }
    }
    if (f.carrying && props && !f.spinHold) props.carry(f.carrying, this.holdPoint(f));
    return jump;
  }

  /**
   * Who `f` goes for: the enemy fighter it was given, or one of that enemy's summoned minions when the
   * situation calls for it (B10), with the choice held for a moment.
   */
  private aiPickTarget(f: FighterEntity, main: FighterEntity, stepS: number): FighterEntity {
    if (this.summons.list.length === 0) {
      f.aiTargetId = main.name;
      return main;
    }
    const foes = this.fighters.filter(
      (o) => o.team !== f.team && !o.combatant.isKo && (o === main || o.summon || o.combatant.seated),
    );
    // A rabbit about to go off is punched first: knocking it out defuses it (owner, 17/12/2026).
    const rabbit = foes.find((o) => o.summon?.rabbit && Math.hypot(o.x - f.x, o.y - f.y) <= RABBIT_DEFUSE_RANGE_M);
    if (rabbit) {
      f.aiTargetId = rabbit.name;
      f.aiTargetS = 0;
      return rabbit;
    }
    const id = chooseTarget(
      foes.map((o) => ({
        id: o.name,
        isSummon: o.summon !== undefined && o.summon !== null,
        distM: Math.hypot(o.x - f.x, o.y - f.y),
        hpFrac: o.combatant.health / o.combatant.healthMax,
        inBubble: o.combatant.seated,
      })),
      { reachM: this.aiMeleeReachM(f), currentId: f.aiTargetId, heldS: f.aiTargetS },
    );
    if (id !== f.aiTargetId) {
      f.aiTargetId = id;
      f.aiTargetS = 0;
    } else f.aiTargetS += stepS;
    return foes.find((o) => o.name === id) ?? main;
  }

  /** Soul Drain's returning particles: who was drained, who takes it back, how long since it landed. */
  private readonly drainFx: { by: FighterEntity; target: FighterEntity; ageS: number; count: number }[] = [];

  /** Age the returning Soul Drain particles and drop the finished ones. */
  /** Hunter's Nets still in the air: from the caster to the target while the net only opens (the leg wrap takes over once it holds). */
  private thrownNets(prisons: readonly PrisonTrack[]): NonNullable<AbilityVfxInput['nets']> {
    const out: NonNullable<AbilityVfxInput['nets']>[number][] = [];
    for (const pr of prisons) {
      const d = pr.def.delivery;
      if (pr.phase !== 'form' || d.type !== 'legTrap' || d.style !== 'net') continue;
      const a = this.fighters.find((f) => f.name === pr.casterId);
      const b = this.fighters.find((f) => f.name === pr.targetId);
      if (!a || !b) continue;
      out.push({ x0: a.x, y0: a.y, x1: b.x, y1: b.y, k: Math.min(1, pr.ageS / d.reactS) });
    }
    return out;
  }

  private liveDrains(dtS: number): { by: FighterEntity; target: FighterEntity; ageS: number; count: number }[] {
    for (let i = this.drainFx.length - 1; i >= 0; i--) {
      const d = this.drainFx[i]!;
      d.ageS += dtS;
      if (d.ageS > 0.85 + d.count * 0.045) this.drainFx.splice(i, 1);
    }
    return this.drainFx;
  }

  /** Objects Psion's Toss is raising: where they float and how long they have risen. */
  private readonly levitations: {
    f: FighterEntity;
    prop: ArenaProp;
    spec: TossDelivery;
    /** How long this object takes to rise: longer the heavier it is. */
    riseS: number;
    ageS: number;
    at: { x: number; y: number };
  }[] = [];

  /** The prop Telekinetic Toss would lift: the nearest within `rangeM`, any mass (PS1). */
  private tossCandidate(f: FighterEntity, rangeM: number): ArenaProp | null {
    return this.props?.pickupCandidate(f.x, f.y, f.aim, rangeM, 99, Number.POSITIVE_INFINITY, true) ?? null;
  }

  /**
   * Telekinetic Toss: his mind takes hold of the nearest prop right where it stands. It rises straight up from its own spot with a
   * purple glow beneath it (no hand lift, nothing carried), then `stepLevitations` throws it at his opponent.
   */
  private telekineticToss(f: FighterEntity, spec: TossDelivery): boolean {
    const props = this.props;
    if (!props || f.carrying) return false;
    const prop = this.tossCandidate(f, spec.rangeM);
    if (!prop) return false;
    const r = prop.rect;
    const at = { x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2 };
    props.pickUp(prop, this.fighters.indexOf(f), { ...at, heightM: 0 });
    const riseS = Math.min(spec.riseMaxS, spec.riseS + spec.riseSqrtS * Math.sqrt(Math.max(0, prop.kind.massKg)));
    this.levitations.push({ f, prop, spec, riseS, ageS: 0, at });
    this.characterSound(f, 'jump', 0.4);
    return true;
  }

  /** Rise the objects Psion holds, then throw each at the nearest opponent (or let it drop if he is put down meanwhile). */
  private stepLevitations(stepS: number): void {
    const props = this.props;
    for (let i = this.levitations.length - 1; i >= 0; i--) {
      const l = this.levitations[i]!;
      l.ageS += stepS;
      const k = Math.min(1, l.ageS / l.riseS);
      const heightM = l.spec.heightM * k * k * (3 - 2 * k);
      if (!props || l.prop.broken || !l.prop.held) {
        this.levitations.splice(i, 1);
        continue;
      }
      props.carry(l.prop, { ...l.at, heightM });
      if (l.f.combatant.isKo || !l.f.combatant.canAct) {
        props.release(l.prop, { x: 0, y: 0 }, heightM, 0, false); // his focus broke: it falls where it floated
        this.levitations.splice(i, 1);
        continue;
      }
      if (l.ageS < l.riseS) continue;
      const dir = this.tossDir(l.f, l.at); // aimed from where the object floats, not from Psion (owner, 08/12/2026)
      const speed = this.throwSpeed(l.f, l.prop) * l.spec.speedFactor;
      l.f.faceToward(dir.x, dir.y);
      props.release(
        l.prop,
        { x: dir.x * speed, y: dir.y * speed },
        Math.max(THROWING.launchHeightM, heightM),
        THROWING.launchUpMps,
        true,
        { power: this.throwPowerOf(l.f) * l.spec.powerFactor, fire: false },
      );
      this.queueSound('psi-hurl', 0.8);
      this.levitations.splice(i, 1);
    }
  }

  /** Toss goes at the nearest living opponent, whatever the distance (the thrown body does the rest). */
  private tossDir(f: FighterEntity, from: { x: number; y: number } = f): { x: number; y: number } {
    let best: FighterEntity | null = null;
    let bestD = Number.POSITIVE_INFINITY;
    for (const o of this.fighters) {
      if (o.team === f.team || o.combatant.isKo) continue;
      const d = Math.hypot(o.x - f.x, o.y - f.y);
      if (d < bestD) {
        best = o;
        bestD = d;
      }
    }
    const dx = best ? best.x - from.x : f.aim.x;
    const dy = best ? best.y - from.y : f.aim.y;
    const len = Math.hypot(dx, dy) || 1;
    return { x: dx / len, y: dy / len };
  }

  /** Lift a prop overhead (the player's pickup press and the AI's pickup share this). */
  private liftProp(f: FighterEntity, grab: ArenaProp): void {
    this.props?.pickUp(grab, this.fighters.indexOf(f), this.holdPoint(f));
    f.carrying = grab;
    f.liftTotalS =
      THROWING.liftTimeFor(grab.kind.massKg) *
      (f.def.objects.liftTimeFactor ?? 1) *
      (f.buff?.objects?.liftTimeFactor ?? 1);
    f.liftS = f.liftTotalS;
    this.characterSound(f, 'jump', 0.5);
  }

  /**
   * An AI fighter's furniture play (master plan B9): when it sees a chance it goes for a liftable
   * object near it, carries it, and throws it at the target from a distance, through the same lift
   * and throw code the player uses. Returns a move toward the object while it heads for one.
   */
  private aiProps(
    f: FighterEntity,
    target: FighterEntity,
    sees: boolean,
    stepS: number,
    diff: Difficulty,
  ): { approach: { x: number; y: number } | null; carrying: boolean } {
    const props = this.props;
    if (!props) return { approach: null, carrying: false };
    const c = f.combatant;
    f.aiPropCooldownS = Math.max(0, f.aiPropCooldownS - stepS);
    f.aiPropApproachS = Math.max(0, f.aiPropApproachS - stepS);
    const handless = this.handless(f);
    if (f.carrying && (f.carrying.broken || !c.canAct || c.bound || handless)) this.dropCarried(f, 0); // hit, wrapped or without hands: it falls
    if (handless) return { approach: null, carrying: false };
    if (f.carrying) {
      f.aiHeldS += stepS;
      if (!f.spinHold) props.carry(f.carrying, this.holdPoint(f));
    } else f.aiHeldS = 0;
    const free = c.canAct && !c.bound && !f.combo.attack && !f.caster?.cast && !f.airborne;
    const lift = f.def.objects;
    const cand = f.carrying
      ? null
      : props.pickupCandidate(
          f.x,
          f.y,
          f.aim,
          PROP_SEEK_M,
          99,
          f.buff?.objects?.maxLiftKg ?? lift.maxLiftKg,
          lift.liftsFurniture === true,
        );
    let propDist: number | null = null;
    let at = { x: 0, y: 0 };
    if (cand) {
      const r = cand.rect;
      propDist = Math.hypot(Math.max(r.x0 - f.x, 0, f.x - r.x1), Math.max(r.y0 - f.y, 0, f.y - r.y1));
      at = { x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2 };
    }
    const action = decideProp({
      carrying: f.carrying !== null,
      carryingReady: f.liftS <= 0,
      heldS: f.aiHeldS,
      free,
      targetDistM: sees ? Math.hypot(target.x - f.x, target.y - f.y) : null,
      targetAhead: true, // a throw turns to the target before it leaves the hands
      propDistM: propDist,
      reachM: THROWING.reachM + f.def.body.footRadiusM,
      cooldownS: f.aiPropCooldownS,
      // Only draw from the shared random stream when a pickup is actually possible, so fights with no
      // furniture in play are not perturbed by this feature.
      roll: cand && sees && free && f.aiPropCooldownS === 0 ? this.rng() : 1,
      appetitePerS: diff.propThrowPerS,
      dtS: stepS,
      throwRangeM: THROWING.aimRangeM,
    });
    if (action === 'throw') {
      if (sees && !f.combatant.bound) this.throwCarried(f);
      else this.dropCarried(f, 0.8);
      f.aiPropCooldownS = 6;
    } else if (action === 'pickup' && cand) {
      this.liftProp(f, cand);
    } else if (action === 'approach') {
      f.aiPropApproachS = 2.5;
    }
    // Heading for an object it has decided on.
    if (f.aiPropApproachS > 0 && cand && !f.carrying) {
      const dx = at.x - f.x;
      const dy = at.y - f.y;
      const d = Math.hypot(dx, dy) || 1;
      return { approach: { x: dx / d, y: dy / d }, carrying: false };
    }
    return { approach: null, carrying: f.carrying !== null };
  }

  /** The animation an ability plays: its own id, or its empowered form's while the caster's buff empowers it (Bohemeth's Ground Smash). */
  private poseId(f: FighterEntity, def: AbilityDef): string {
    return def.delivery.type === 'leap' && def.delivery.empowered && f.buff?.empowersLeap
      ? `${def.id}Empowered`
      : def.id;
  }

  /** How hard this fighter throws: its own power, raised while a buff (Bohemeth's ultimate) strengthens its arms. */
  private throwPowerOf(f: FighterEntity): number {
    return f.def.objects.throwPower * (f.buff?.objects?.throwPowerFactor ?? 1);
  }

  /** Where a carried object rides: over the head, a touch in front so it draws over the fighter. */
  private holdPoint(f: FighterEntity): { x: number; y: number; heightM: number } {
    // While lifting, it rises from the hands to overhead (eased: slow off the floor, then up).
    const k = this.liftProgress(f);
    const eased = k * k * (3 - 2 * k);
    const k0 = f.def.sizeScale ?? 1; // a bigger fighter holds it higher
    // An animal with hands holds it over its own head, which is higher than a man's.
    const holdM = this.abilities?.world.beast.of(f.name)?.d.holdM ?? THROWING.holdHeightM * k0;
    const heightM = THROWING.liftStartHeightM * k0 + (holdM - THROWING.liftStartHeightM * k0) * eased;
    return { x: f.x + f.aim.x * 0.08, y: f.y + f.aim.y * 0.08 + 0.02, heightM: heightM + f.hop.heightM };
  }

  /** 0..1 how far through lifting the carried object (1 = overhead). */
  private liftProgress(f: FighterEntity): number {
    return f.liftS > 0 && f.liftTotalS > 0 ? 1 - f.liftS / f.liftTotalS : 1;
  }

  private pickupFor(f: FighterEntity): ArenaProp | null {
    if (this.handless(f)) return null;
    return (
      this.props?.pickupCandidate(
        f.x,
        f.y,
        f.aim,
        THROWING.reachM + f.def.body.footRadiusM,
        THROWING.behindM,
        f.buff?.objects?.maxLiftKg ?? f.def.objects.maxLiftKg,
        f.def.objects.liftsFurniture === true,
      ) ?? null
    );
  }

  /** Where a throw goes: the locked target if roughly ahead and in range, else the way the fighter moves or faces. */
  private throwDir(f: FighterEntity): { x: number; y: number; distM: number | null } {
    const target = this.fighters.find((o) => o.team !== f.team && !o.combatant.isKo);
    const m = this.intents.move;
    let dir = Math.hypot(m.x, m.y) > 0.3 ? { x: m.x, y: m.y } : { x: f.aim.x, y: f.aim.y };
    let distM: number | null = null;
    if (target) {
      const dx = target.x - f.x;
      const dy = target.y - f.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.01 && d < THROWING.aimRangeM && (dx * f.aim.x + dy * f.aim.y) / d > -0.2) {
        dir = { x: dx, y: dy };
        distM = d;
      }
    }
    const len = Math.hypot(dir.x, dir.y) || 1;
    return { x: dir.x / len, y: dir.y / len, distM };
  }

  /** Throw speed for this fighter and object: lighter flies faster; throw power (data) adds. */
  private throwSpeed(f: FighterEntity, prop: ArenaProp): number {
    return THROWING.speedFor(prop.kind.massKg) * Math.sqrt(this.throwPowerOf(f));
  }

  /** Throw the carried object (TD-044) in the fighter's own style (TD-047: power, fire). */
  private throwCarried(f: FighterEntity, speedFactor = 1, powerFactor = 1): void {
    const prop = f.carrying;
    if (!prop || !this.props) return;
    const dir = this.throwDir(f);
    const arc = THROWING.arcFor(this.throwSpeed(f, prop) * speedFactor, dir.distM);
    const speed = arc.speedMps;
    f.faceToward(dir.x, dir.y);
    const fire = !!f.def.objects.ignitesThrown && f.def.capabilities.usesFireEffects;
    this.props.release(prop, { x: dir.x * speed, y: dir.y * speed }, THROWING.launchHeightM, arc.upMps, true, {
      power: this.throwPowerOf(f) * powerFactor,
      fire,
    });
    f.carrying = null;
    f.liftS = 0;
    f.interactTracking = false;
    f.throwFollowS = 0.28;
    this.characterSound(f, 'jump', 0.8);
    if (fire) this.queueSound('fire-whoosh', 0.8);
  }

  /**
   * Where the carried object would land if thrown now (the aim indicator): the height arc's flight
   * time times the throw speed, stopping short of walls and furniture.
   */
  get throwAim(): {
    from: { x: number; y: number };
    to: { x: number; y: number };
    radiusM: number;
    maxRangeM: number;
  } | null {
    const f = this.playerFighter;
    const prop = f.carrying;
    if (!prop || !this.physics) return null;
    const dir = this.throwDir(f);
    const g = THROWING.gravityMps2;
    // With a foe in reach the throw is aimed to land on them; otherwise the usual arc's flight carries it.
    const arc = THROWING.arcFor(this.throwSpeed(f, prop), dir.distM);
    const airS = (arc.upMps + Math.sqrt(arc.upMps * arc.upMps + 2 * g * THROWING.launchHeightM)) / g;
    let range = dir.distM ?? arc.speedMps * airS;
    const from = { x: f.x, y: f.y };
    // A throw flies over furniture, so only walls and doors cut the arc short.
    const hit = this.physics.castWorldRay(from, { x: f.x + dir.x * range, y: f.y + dir.y * range }, false);
    if (hit) range = Math.max(0.3, range * hit.fraction - 0.2);
    return { from, to: { x: f.x + dir.x * range, y: f.y + dir.y * range }, radiusM: 0.45, maxRangeM: 0 };
  }

  /** Put it down in front (or let it fall when hit). */
  private dropCarried(f: FighterEntity, forwardMps: number): void {
    const prop = f.carrying;
    f.carrying = null;
    f.liftS = 0;
    f.spinHold = false;
    f.interactTracking = false;
    if (!prop || !this.props || prop.broken) return;
    this.moveClearOfCarrier(f, prop);
    this.props.release(
      prop,
      { x: f.aim.x * forwardMps, y: f.aim.y * forwardMps },
      THROWING.holdHeightM * 0.6,
      0,
      false,
    );
  }

  /**
   * A dropped object comes down beside whoever held it, not inside them or anyone else (a knocked-down carrier used to end up standing in it): in front if
   * there is room, else behind, else to a side.
   */
  private moveClearOfCarrier(f: FighterEntity, prop: ArenaProp): void {
    const { w, d } = prop.size;
    const reachM = f.def.body.footRadiusM + Math.hypot(w, d) / 2;
    const { x, y } = f.aim;
    for (const [dx, dy] of [
      [x, y],
      [-x, -y],
      [-y, x],
      [y, -x],
    ] as const) {
      const at = { x: f.x + dx * reachM, y: f.y + dy * reachM };
      if (!this.physics?.isFree(at, Math.max(w, d) / 2)) continue;
      const onSomeone = this.fighters.some((g) => {
        const r = g.def.body.footRadiusM;
        return !g.combatant.isKo && Math.abs(g.x - at.x) < w / 2 + r && Math.abs(g.y - at.y) < d / 2 + r;
      });
      if (onSomeone) continue;
      this.props?.carry(prop, { ...at, heightM: THROWING.holdHeightM });
      return;
    }
  }

  /** Thrown objects hit fighters they fly into (not the thrower), once each. */
  private checkThrownHits(): void {
    if (!this.props) return;
    for (const prop of this.props.flying) {
      const fall = prop.looseFall;
      const body = prop.body;
      const flight = prop.flight;
      if (!fall || !body || !flight || fall.heightM > THROWING.hitMaxHeightM) continue;
      const v = body.linvel();
      const speed = Math.hypot(v.x, v.y);
      if (speed < THROWING.hitMinSpeedMps) continue;
      for (let i = 0; i < this.fighters.length; i++) {
        const target = this.fighters[i]!;
        if (i === flight.by || flight.hit.has(i) || target.combatant.isKo || !target.body) continue;
        if (this.fighters[flight.by]?.team === target.team) continue; // never the thrower's own side
        // Real contact only (HD), swept: the prop's rect now and where it was a step ago, so a fast throw cannot tunnel.
        const r = prop.rect;
        const back = { x: v.x / 60, y: v.y / 60 };
        const prev = { x0: r.x0 - back.x, y0: r.y0 - back.y, x1: r.x1 - back.x, y1: r.y1 - back.y };
        const mid = { x0: r.x0 - back.x / 2, y0: r.y0 - back.y / 2, x1: r.x1 - back.x / 2, y1: r.y1 - back.y / 2 };
        const reach = target.def.body.footRadiusM + 0.1;
        if (
          !circleTouchesRect(target, reach, r) &&
          !circleTouchesRect(target, reach, mid) &&
          !circleTouchesRect(target, reach, prev)
        )
          continue;
        const thrower = this.fighters[flight.by] ?? target;
        const mass = prop.kind.massKg;
        const dir = { x: v.x / speed, y: v.y / speed };
        const fire = flight.fire;
        const knocksDown = throwKnocksDown(prop.placement.kind, mass, massOf(target), THROWING.heavyFromKg);
        this.applyStrike(thrower, target, {
          damage: throwDamage(
            { kind: prop.placement.kind, massKg: mass, w: prop.kind.w, d: prop.kind.d, h: prop.kind.h },
            { speedMps: speed, power: flight.power },
          ),
          burn: fire ? THROWN_FIRE_BURN : undefined,
          heavy: knocksDown,
          knockbackMps: THROWING.knockbackFor(mass),
          dir,
          melee: false,
          impact: knocksDown ? 'knuckle-heavy' : 'knuckle-light',
        });
        this.props.thrownHit(prop, i, Math.max(5, mass * 3), { x: -dir.x, y: -dir.y });
      }
    }
  }

  /**
   * Soft target lock (TD-016): starting an attack turns the fighter to an opponent close enough to
   * be hit soon, unless they are well behind. Free movement in the 2.5D view needs it: you rarely
   * line up exactly with your opponent.
   */
  /**
   * The opponent the player locks on to: the nearest standing enemy within sight range with a clear
   * line of sight (walls and doors block it). None while the player is blinded (it cannot see).
   */
  private lockTarget(f: FighterEntity): FighterEntity | null {
    if (f.combatant.blinded || !this.physics) return null;
    let best: FighterEntity | null = null;
    // In the dark (Hunting Frenzy) it only finds someone inside its small circle of sight.
    let bestD = Math.min(TARGET_LOCK_SIGHT_M, f.combatant.sightM);
    for (const o of this.fighters) {
      if (o.team === f.team || o.combatant.isKo || o.appearS > 0) continue;
      const d = Math.hypot(o.x - f.x, o.y - f.y);
      if (d >= bestD || d < 1e-3) continue;
      if (this.physics.castWorldRay({ x: f.x, y: f.y }, { x: o.x, y: o.y }, false)) continue; // behind a wall
      best = o;
      bestD = d;
    }
    return best;
  }

  private softLock(f: FighterEntity): void {
    if (f.combatant.blinded) return; // blinded: it cannot find anyone to turn to
    let best: { x: number; y: number } | null = null;
    let bestD = SOFT_LOCK_M;
    for (const o of this.fighters) {
      if (o.team === f.team || o.combatant.isKo) continue;
      for (const at of this.seenAt(f, o)) {
        const dx = at.x - f.x;
        const dy = at.y - f.y;
        const d = Math.hypot(dx, dy);
        if (d < bestD && d > 1e-3 && (dx * f.aim.x + dy * f.aim.y) / d > -0.35) {
          best = at;
          bestD = d;
        }
      }
    }
    if (best) f.faceToward(best.x - f.x, best.y - f.y);
  }

  /** Where the player's beam pointed when it started (its key-driven sweep is limited to ±π from it). */
  private beamStartAngle = 0;

  /** The player is pouring a beam (the on-screen beam controls show). */
  get beaming(): boolean {
    return this.beamingName !== null;
  }

  /** The name of the beam the player is pouring, or null. */
  get beamingName(): string | null {
    return this.abilities?.world.beams.find((b) => b.casterId === this.playerFighter.name)?.def.name ?? null;
  }

  /** Mouse moves counted when the player's beam started: the beam follows the cursor once it moves. */
  private beamPointerMoves = -1;

  /**
   * Where a fighter steers its beam (owner, 12/11/2026). The player: a swipe on the touch screen,
   * or the mouse cursor once it moves (a cursor left lying somewhere does not yank the beam).
   * Opponents track the nearest standing fighter.
   */
  private beamSteer(f: FighterEntity, fresh: boolean): { x: number; y: number } | null {
    // Online (TD-190): a networked player's beam points where their own screen steered it (sent in their input frames).
    const net = (f === this.playerFighter ? this.intents : this.humanOf(f))?.netAim;
    if (net !== null && net !== undefined) return { x: Math.cos(net), y: Math.sin(net) };
    if (f === this.playerFighter && !this.match?.spectate) {
      const beam = this.abilities?.world.beams.find((b) => b.casterId === f.name);
      const angle = beam ? Math.atan2(beam.dir.y, beam.dir.x) : Math.atan2(f.aim.y, f.aim.x);
      if (fresh) {
        this.beamPointerMoves = this.intents.pointerMoves;
        this.beamStartAngle = angle;
      }
      // Keys (owner, 12/11/2026): held J sweeps the beam left and L right, up to half a turn each way
      // from where it started; the world turns it smoothly at the beam's own turn rate.
      const turn = this.intents.beamTurn;
      if (turn !== 0) {
        // On screen, left is anticlockwise: a smaller world angle (the 2.5D view keeps orientation).
        const want = Math.min(
          this.beamStartAngle + Math.PI,
          Math.max(this.beamStartAngle - Math.PI, angle + turn * (Math.PI / 2)),
        );
        return { x: Math.cos(want), y: Math.sin(want) };
      }
      const swipe = this.intents.swipe;
      if (swipe) return swipe;
      // Touch (owner, 12/11/2026): while the beam pours, the movement joystick aims it (the caster
      // is rooted, so the stick has nothing else to do); it moves the fighter again afterwards.
      const stick = this.intents.moveFrom('touch');
      if (stick && Math.hypot(stick.x, stick.y) > 0.2) return stick;
      if (this.intents.pointerMoves === this.beamPointerMoves) return null;
      const p = this.pointerOnFloor();
      return p ? { x: p.x - f.x, y: p.y - f.y } : null;
    }
    // An AI's beam follows where it last read the target, swinging no faster than its skill allows
    // (master plan B4): never an instant, perfect lock. Blinded or in the dark it holds its line.
    if (f.combatant.blinded) return null;
    if (f.aiBeam.active) return { x: Math.cos(f.aiBeam.angle), y: Math.sin(f.aiBeam.angle) };
    const foe = this.nearestSeenEnemy(f);
    return foe ? { x: foe.x - f.x, y: foe.y - f.y } : null;
  }

  /**
   * Where a fighter steers a flurry or a spin: the player's movement keys or stick (never a lock-on), a computer-controlled fighter's way to
   * the nearest enemy it can see. Null when nothing is held.
   */
  /** In Rift Emergence and not yet out: the body takes no controls. */
  private insidePortal(f: FighterEntity): boolean {
    const exit = this.abilities?.world.rift.emergeOf(f.name);
    return !!exit && exit.phase !== 'strike' && exit.phase !== 'air';
  }

  private steeringOf(f: FighterEntity): { x: number; y: number } | null {
    const exit = this.abilities?.world.rift.emergeOf(f.name);
    if (exit) {
      // The exit portal: a person steers it with the movement controls; the computer brings it up just behind its opponent.
      const human = f === this.playerFighter && !this.match?.spectate ? this.intents : this.humanOf(f);
      if (human) return { x: human.move.x, y: human.move.y };
      const foe = this.nearestSeenEnemy(f);
      if (!foe) return null;
      const v = foe.body?.linvel() ?? { x: 0, y: 0 };
      const to = f.brain?.exitPoint?.({ x: foe.x, y: foe.y, vx: v.x, vy: v.y, aim: foe.aim }) ?? {
        x: foe.x - foe.aim.x * 0.9,
        y: foe.y - foe.aim.y * 0.9,
      };
      return { x: to.x - exit.cx, y: to.y - exit.cy };
    }
    if (f === this.playerFighter && !this.match?.spectate) {
      const m = this.intents.move;
      return Math.hypot(m.x, m.y) > 0.15 ? { x: m.x, y: m.y } : null;
    }
    const foe = this.nearestSeenEnemy(f);
    return foe ? { x: foe.x - f.x, y: foe.y - f.y } : null;
  }

  /**
   * Arms that must lie on the line of an attack (owner, 25/12/2026): the arm a rocket fist runs out of, and forearms that have become cannons. Worked out from
   * where the shoulder is in this pose, so the hand or the muzzle points exactly the way the blow travels, whatever the distance or the slope on screen.
   */
  private aimedArms(f: FighterEntity, pose: Pose): Pose {
    const v = f.view;
    const world = this.abilities?.world;
    if (!v || !world) return pose;
    const size = f.def.sizeScale ?? 1;
    /** A spot `m` metres off along a direction on the floor, `z` high, from his feet in his own rig's metres. */
    const spot = (dir: { x: number; y: number }, m: number, z: number) => {
      const p = iso(dir.x * m, dir.y * m, z);
      return { x: Math.abs(p.x) / size, y: p.y / size };
    };
    const fist = world.fistOf(f.name);
    if (fist) {
      // Level with the shoulder it leaves from.
      const z = -shoulderOf(pose, v.rigBones, 'armFront').y * size;
      const at = spot({ x: fist.dirX, y: fist.dirY }, fist.extentM, z);
      return armTo(pose, v.rigBones, 'armFront', at, Math.min(1, fist.extentM / 0.7));
    }
    const cast = f.caster?.cast;
    if (!cast?.def.castItemStays || cast.def.delivery.type !== 'projectile') return pose;
    const d = cast.def.delivery;
    // Where the next shot will go: the steered line, or the opponent wherever he is now.
    const locked = d.chargeAim && cast.phase === 'windup' ? this.abilities?.lockedAimOf(f.name) : null;
    const live = world.burstAim(f.name) ? this.nearestSeenEnemy(f) : null;
    const foe = locked ?? live;
    const to = foe ? { x: foe.x - f.x, y: foe.y - f.y } : f.aim;
    const l = Math.hypot(to.x, to.y) || 1;
    const at = spot({ x: to.x / l, y: to.y / l }, Math.max(foe ? l : 4, 1.4), d.muzzle?.heightM ?? 1.05);
    const left = (cast.def.recoveryS - cast.t) / 0.3;
    const k = Math.min(1, cast.phase === 'windup' ? cast.t / 0.35 : left);
    // A cannon arm is always on its line; a palm only as far as it is thrust out.
    const out = (n: ArmName) => (d.chargeAim ? k : k * Math.max(0, 1 - pose[n].bend / 1.9));
    return armTo(armTo(pose, v.rigBones, 'armFront', at, out('armFront')), v.rigBones, 'armBack', at, out('armBack'));
  }

  /** Where a drawn fighter stands and where its hands are, for chains that leave or reach them. */
  private chainBody(f: FighterEntity): WitchBody {
    const h = f.view?.handTips();
    const lift = f.hop.heightM + f.abilityLift;
    const at = (p: { x: number; z: number } | undefined) => besideOnScreen(f.x, f.y, p?.x ?? 0, p?.z ?? lift + 1);
    return { x: f.x, y: f.y, lift, near: at(h?.near), far: at(h?.far) };
  }

  /** The Spiritual Monk's barriers to draw this frame, with his hands and the spirits he has standing. */
  private wardViews(): WardView[] {
    const views: WardView[] = [];
    for (const f of this.fighters) {
      const w = f.combatant.ward;
      if (!w || f.combatant.isKo) continue;
      const foe = this.nearestSeenEnemy(f);
      const [me, at] = [iso(f.x, f.y), foe && iso(foe.x, foe.y)];
      const body = this.chainBody(f);
      views.push({
        x: f.x,
        y: f.y,
        lift: body.lift,
        seat: f.seat,
        whole: w.wholeness,
        upS: w.upS,
        hitS: w.hitS,
        brokenS: w.brokenS,
        from: at ? Math.atan2(at.y - me.y, at.x - me.x) : 0,
        hands: [body.near, body.far],
        mending: !!f.buff?.mendSpirits,
        spirits: this.summons.standing(f).map((s) => ({
          x: s.x,
          y: s.y,
          heightM: 1.95,
          ageS: s.spiritAgeS,
          ordered: (s.buff?.outgoingDamageFactor ?? 1) > 1,
        })),
      });
    }
    return views;
  }

  /** Everything of Hexon's magic to draw this frame; undefined when there is none. */
  private witchScene(frameDtS: number): WitchScene | undefined {
    const world = this.abilities?.world;
    if (!world) return undefined;
    const reapers: ReaperView[] = [];
    const brands: { x: number; y: number; lift: number; k: number }[] = [];
    for (const f of this.fighters) {
      const out = f.heldWeapon === 'reapers' && !f.combatant.isKo;
      f.reaperForm = Math.min(1, Math.max(0, f.reaperForm + (out ? frameDtS * 4 : -frameDtS * 5)));
      if (f.reaperForm > 0) {
        const a = f.combo.attack;
        const long = a ? a.windupS + a.activeS + a.recoveryS : 1;
        reapers.push({
          body: this.chainBody(f),
          aim: f.aim,
          swing: a?.id.startsWith('reaper-') ? a.id : null,
          k: f.combo.progress,
          from: a ? a.windupS / long : 0,
          to: a ? (a.windupS + a.activeS) / long : 1,
          form: f.reaperForm,
        });
      }
      const cast = f.caster?.cast;
      if (cast?.def.delivery.type !== 'assault' || cast.def.vfx !== 'hexbreaker') continue;
      const rush = world.assaultOf(f.name);
      const foe = rush?.targetId ? this.fighterByName(rush.targetId) : this.nearestSeenEnemy(f);
      const reach = cast.def.aimRangeM ?? 6;
      if (!foe || (cast.phase === 'recovery' && !rush) || (!rush && Math.hypot(foe.x - f.x, foe.y - f.y) > reach))
        continue;
      const k = rush?.phase === 'stab' ? (rush.stab + rush.t) / cast.def.delivery.stabs : 0;
      brands.push({ x: foe.x, y: foe.y, lift: foe.hop.heightM + foe.abilityLift, k });
    }
    if (!reapers.length && !brands.length && !world.witch.list.length) return undefined;
    return {
      casts: world.witch.list,
      reapers,
      brands,
      body: (id) => {
        const f = this.fighterByName(id);
        return f ? this.chainBody(f) : null;
      },
    };
  }

  /** The hammer arms' last blow is held for a moment after the assault itself is over. */
  private lastBlow(f: FighterEntity): { phase: 'stab'; stab: number; t: number } | null {
    const h = f.view?.hammers;
    if (f.view?.castItem !== 'hydraulics' || !h || h.blow !== h.blows - 1 || h.t >= 1) return null;
    return { phase: 'stab', stab: h.blow, t: h.t };
  }

  /** Overdrive Protocol's hammer arms: which blow they are at, and where it lands in his own drawing. */
  private hammersOf(f: FighterEntity, def: AbilityDef, dtS: number): HammerState {
    const d = def.delivery;
    const a = this.abilities?.world.assaultOf(f.name);
    const held = a ? null : this.lastBlow(f);
    if (held && f.view && d.type === 'assault') return { ...f.view.hammers, t: held.t + dtS / d.stabIntervalS };
    const size = (f.def.sizeScale ?? 1) * f.growth;
    const dir = a?.dir ?? f.aim;
    const p = iso(dir.x * 1.25, dir.y * 1.25, 1);
    return {
      blow: a?.phase === 'stab' ? a.stab : null,
      blows: d.type === 'assault' ? d.stabs : 1,
      t: a?.phase === 'stab' ? a.t : 0,
      at: { x: Math.max(0.55, Math.abs(p.x) / size), y: p.y / size },
    };
  }

  /** The nearest living enemy this fighter can see (not blinded, inside its sight). */
  private nearestSeenEnemy(f: FighterEntity): FighterEntity | null {
    if (f.combatant.blinded) return null;
    let best: FighterEntity | null = null;
    let bestD = f.combatant.sightM;
    for (const o of this.fighters) {
      if (o.team === f.team || o.combatant.isKo || o.combatant.sheltered) continue;
      const d = Math.hypot(o.x - f.x, o.y - f.y);
      if (d < bestD) {
        best = o;
        bestD = d;
      }
    }
    return best;
  }

  /** Where an AI's beam points as it is released: its delayed, slew-limited aim, not the target's true position. */
  private aiBeamAim(f: FighterEntity, def: AbilityDef): { x: number; y: number } | null {
    if (def.delivery.type !== 'beam' || (f === this.playerFighter && !this.match?.spectate) || !f.aiBeam.active)
      return null;
    return { x: f.x + Math.cos(f.aiBeam.angle) * 5, y: f.y + Math.sin(f.aiBeam.angle) * 5 };
  }

  /** Advance an AI's beam aim while it charges or pours a beam; drop it when the beam is over. */
  private stepAiBeam(f: FighterEntity, stepS: number, diff: Difficulty): void {
    const beaming =
      f.caster?.cast?.def.delivery.type === 'beam' ||
      (this.abilities?.world.beams.some((b) => b.casterId === f.name) ?? false);
    if (!beaming) {
      f.aiBeam.stop();
      return;
    }
    const foe = this.nearestSeenEnemy(f);
    f.aiBeam.step(stepS, foe ? Math.atan2(foe.y - f.y, foe.x - f.x) : null, {
      reactionS: diff.beamReadS,
      trackRadPerS: diff.beamTrackRadPerS,
    });
  }

  /** A point-aimed ability being aimed by the player (Teleport), with the spot it will go to. */
  private pointAim: { slot: AbilitySlot; spot: { x: number; y: number } } | null = null;

  /** Start aiming a point-aimed ability, if it can be cast now: the target starts 3 m ahead. */
  private beginPointAim(f: FighterEntity, slot: AbilitySlot): void {
    if (!f.caster || !this.abilities) return;
    const block = f.caster.check(slot, {
      canAct: (f.combatant.canAct || this.abilities?.startableWhileDown(f, slot) === true) && !f.combo.attack,
      stamina: f.combatant.stamina,
      airborne: f.airborne,
    });
    this.lastAbilityBlock = block;
    if (block || (slot !== 'ult' && f.combatant.stamina < f.caster.def(slot).staminaCost)) return;
    const start = { x: f.x + f.aim.x * 3, y: f.y + f.aim.y * 3 };
    this.pointAim = { slot, spot: this.clampToReach(f, slot, this.insideMap(start)) };
  }

  /** Time Stop (Chronos): who stopped it (null = time runs), the blows held for when it resumes, and how many per target. */
  private stopOwner: string | null = null;
  /** Caught punches waiting for their counter (Unbreakable Instinct). */
  private counters: {
    atS: number;
    catcher: FighterEntity;
    victim: FighterEntity;
    base: number;
    knockbackMps: number;
    def: AbilityDef;
    /** Unbreakable Instinct: the quick strikes before the throw, their gap, their share of the damage, and how many have landed. */
    strikes: number;
    gapS: number;
    share: number;
    done: number;
    /** How far apart the bodies stand while the fist is held (both arms' reach) and while the counter punches land (the catcher's reach). */
    holdGapM: number;
    strikeGapM: number;
  }[] = [];
  private stopQueue: {
    attacker: FighterEntity;
    target: FighterEntity;
    s: Parameters<FightArenaScene['applyStrike']>[2];
  }[] = [];
  private stopHits = new Map<string, number>();
  /** Seconds since time resumed (presentation: the flash of the world catching up), or a large number. */
  resumeFlashS = 99;

  /** Is time stopped for this fighter (everyone but the one who stopped it)? */
  private isFrozen(f: FighterEntity): boolean {
    return this.stopOwner !== null && f.name !== this.stopOwner;
  }

  /** The screen effect for Time Stop: is it on, and how long since it ended. */
  get timeStopView(): { active: boolean; resumeS: number; held: number } {
    return { active: this.stopOwner !== null, resumeS: this.resumeFlashS, held: this.stopQueue.length };
  }

  private beginTimeStop(ownerName: string): void {
    const owner = this.fighterByName(ownerName);
    this.stopOwner = ownerName;
    this.stopQueue = [];
    this.stopHits.clear();
    for (const f of this.fighters) if (f.name !== ownerName) f.pinned = null;
    // Every moving body but the owner's is held where it stands (velocities remembered); queues start for furniture and walls.
    this.physics?.freeze(owner?.body ? [owner.body] : []);
    this.props?.freeze();
    this.walls?.freeze();
    for (const d of this.doors) d.freeze();
    this.dropPlayerInputs();
    this.shake.addTrauma(0.5);
  }

  private endTimeStop(): void {
    if (this.stopOwner === null) return;
    const ownerName = this.stopOwner;
    this.stopOwner = null;
    // Everything resumes with the speed it had, then every held blow lands at once: fighters take all their damage and the sum
    // of their knockback, furniture, walls and doors take theirs.
    this.physics?.thaw();
    const queued = this.stopQueue.splice(0, this.stopQueue.length);
    const push = new Map<FighterEntity, { x: number; y: number }>();
    // CH1 (owner 20/11/2026): the held blows stack. On each target, blow n lands for x(1 + 0.12 (n - 1)), at most x2.
    const blowsOn = new Map<FighterEntity, number>();
    for (const q of queued) {
      const n = (blowsOn.get(q.target) ?? 0) + 1;
      blowsOn.set(q.target, n);
      const stacked = Math.min(2, 1 + 0.12 * (n - 1));
      const landed = this.applyStrike(q.attacker, q.target, { ...q.s, damage: q.s.damage * stacked });
      // Q6: a dodge already under way still saves the target. Make it read as a real near miss, not a silent gap among the hits:
      // the blow whistles past, the dodger leaves an afterimage where the blow went through, and the frame shudders a little.
      if (!landed && q.target.combatant.invulnerable && !q.target.combatant.isKo) {
        this.ghosts.push({ of: q.target, x: q.target.x, y: q.target.y, ageS: 0, lifeS: 0.35 });
        this.queueSound('heavy-whoosh', 0.9);
        this.shake.addTrauma(0.12);
      }
      const after = q.target.body?.linvel();
      if (landed && after && !q.target.combatant.isKo) {
        const acc = push.get(q.target) ?? { x: 0, y: 0 };
        // The push this blow gave is added to the pushes of the others.
        acc.x += after.x;
        acc.y += after.y;
        push.set(q.target, acc);
      }
    }
    for (const [f, v] of push) {
      // The sum of many blows is capped like one blow (owner, 15/12/2026): a combo never carries a fighter across the map.
      const capped = capKnockVelocity(v.x, v.y);
      f.body?.setLinvel(capped, true);
      f.knockFlightS = Math.hypot(capped.x, capped.y) >= HEAVY_KNOCKBACK_MPS ? KNOCK_FLIGHT_S : f.knockFlightS;
    }
    this.stopHits.clear();
    const broke = (this.props?.thaw() ?? 0) + (this.walls?.thaw() ?? 0) + this.doors.filter((d) => d.thaw()).length;
    if (broke > 0) this.shake.addTrauma(0.35);
    this.resumeFlashS = 0;
    this.shake.addTrauma(0.95);
    this.shake.punch(0.12);
    this.hitstopS = Math.max(this.hitstopS, 0.12);
    void ownerName;
  }

  /** Temporal afterimages (Chronos): the live ones, aged by this frame. */
  private ghosts: { of: FighterEntity; x: number; y: number; ageS: number; lifeS: number }[] = [];
  private ageGhosts(dtS: number): void {
    for (const g of this.ghosts) g.ageS += dtS;
    this.ghosts = this.ghosts.filter((g) => g.ageS < g.lifeS);
  }

  /** A teleport the player aims (not one that picks its own spot, like "Behind You"). */
  private needsPointAim(f: FighterEntity, slot: AbilitySlot): boolean {
    const d = f.caster?.def(slot).delivery;
    return d?.type === 'teleport' && d.behindTargetM === undefined && d.retreatM === undefined;
  }

  /** How fast WASD or the joystick moves this ability's target (per ability data, owner 12/11/2026). */
  private aimSpeed(f: FighterEntity, slot: AbilitySlot): number {
    const d = f.caster?.def(slot).delivery;
    return (d && 'aimSpeedMps' in d ? d.aimSpeedMps : undefined) ?? DEFAULT_AIM_SPEED_MPS;
  }

  /** Keep a target on the floor of the map. */
  private insideMap(p: { x: number; y: number }): { x: number; y: number } {
    return this.clampToArena(p, 0.3);
  }

  /** Is this point on the arena's floor, `m` metres clear of its edge? A round arena (the Colosseum) is its circle, not its bounding box. */
  private onFloor(p: { x: number; y: number }, m: number): boolean {
    const round = this.arena.round;
    if (round && Math.hypot(p.x - round.cx, p.y - round.cy) > round.radiusM - m) return false;
    return p.x > m && p.y > m && p.x < this.arena.widthM - m && p.y < this.arena.heightM - m;
  }

  /** The nearest point to `p` that is on the floor, `m` metres clear of the edge (the circle of a round arena). */
  private clampToArena(p: { x: number; y: number }, m: number): { x: number; y: number } {
    let x = Math.min(this.arena.widthM - m, Math.max(m, p.x));
    let y = Math.min(this.arena.heightM - m, Math.max(m, p.y));
    const round = this.arena.round;
    if (round) {
      const dx = x - round.cx;
      const dy = y - round.cy;
      const d = Math.hypot(dx, dy);
      const max = round.radiusM - m;
      if (d > max && d > 0) {
        x = round.cx + (dx / d) * max;
        y = round.cy + (dy / d) * max;
      }
    }
    return { x, y };
  }

  /**
   * One step of targeting (owner, 12/11/2026): the same key confirms, Escape or ✕ cancels, being
   * hit or stunned calls it off, and the move input slides the target at the ability's aim speed.
   */
  private stepTargeting(f: FighterEntity, stepS: number): void {
    const slot = this.pointAim?.slot ?? this.leapSlot;
    const cancel = this.intents.consumeAimCancel();
    let confirm = false;
    for (let press = this.intents.consumeAbility(); press; press = this.intents.consumeAbility())
      if (press === slot) confirm = true; // other ability keys are ignored while aiming
    if (cancel || !f.combatant.canAct) {
      this.pointAim = null;
      this.ultAimPoint = null; // the meter and cooldown are kept
      return;
    }
    const m = this.intents.move;
    const speed = this.aimSpeed(f, slot) * stepS;
    if (this.pointAim) {
      const aim = this.pointAim;
      aim.spot = this.clampToReach(
        f,
        slot,
        this.insideMap({ x: aim.spot.x + m.x * speed, y: aim.spot.y + m.y * speed }),
      );
      if (Math.hypot(aim.spot.x - f.x, aim.spot.y - f.y) > 0.1) f.faceToward(aim.spot.x - f.x, aim.spot.y - f.y);
      if (!confirm || !this.abilities) return;
      this.pointAim = null;
      this.lastAbilityBlock = this.abilities.tryCast(f, aim.slot, aim.spot);
      return;
    }
    if (confirm) {
      this.ultimatePress(f, this.leapSlot);
      return;
    }
    this.steerUltimateAim(f, stepS);
  }

  /** Is the player choosing a target right now (Escape then cancels instead of opening settings)? */
  get targeting(): { slot: AbilitySlot; name: string } | null {
    const slot = this.pointAim?.slot ?? (this.ultAimPoint ? this.leapSlot : null);
    const def = slot ? this.playerFighter.caster?.def(slot) : undefined;
    return slot && def ? { slot, name: def.name } : null;
  }

  /** The point-aimed ability's aiming state (indicator and tests). */
  get pointAimState(): {
    from: { x: number; y: number };
    to: { x: number; y: number };
    radiusM: number;
    maxRangeM: number;
  } | null {
    const aim = this.pointAim;
    if (!aim) return null;
    const f = this.playerFighter;
    const d = f.caster?.def(aim.slot).delivery;
    return {
      from: { x: f.x, y: f.y },
      to: aim.spot,
      radiusM: f.def.body.footRadiusM + 0.15,
      maxRangeM: d?.type === 'teleport' ? d.maxRangeM : 0,
    };
  }

  private clampToReach(f: FighterEntity, slot: AbilitySlot, p: { x: number; y: number }): { x: number; y: number } {
    const d = f.caster?.def(slot).delivery;
    const range = d?.type === 'teleport' ? d.maxRangeM : 0;
    const dx = p.x - f.x;
    const dy = p.y - f.y;
    const len = Math.hypot(dx, dy);
    if (len <= range) return p;
    return { x: f.x + (dx / len) * range, y: f.y + (dy / len) * range };
  }

  /** Can a body stand here: inside the arena, clear of walls and furniture (Crystal Groundstrike keeps its zones on usable ground). */
  private standableAt(p: { x: number; y: number }, furniture = true): boolean {
    const r = 0.5;
    return this.onFloor(p, r) && (this.physics?.isFree(p, r, furniture) ?? true);
  }

  /**
   * Teleport (owner, 12/11/2026): land on the free spot nearest `to` that a body can stand on (never
   * inside walls or furniture, always inside the map). Returns where it landed, or null if no spot
   * is free nearby (the cast fizzles).
   */
  /** Where an illusion's image may be: on the floor, clear or over furniture low enough to jump; never in a wall or something tall. */
  private imageSpot(at: { x: number; y: number }): boolean {
    if (!this.onFloor(at, IMAGE_RADIUS_M)) return false;
    if (this.physics?.isFree(at, IMAGE_RADIUS_M) !== false) return true;
    const top = this.climbing?.heightAt(at.x, at.y, IMAGE_RADIUS_M) ?? 0;
    return top > 0 && top <= IMAGE_JUMP_M;
  }

  private teleportTo(f: FighterEntity, to: { x: number; y: number }): { x: number; y: number } | null {
    const p = this.freeSpotNear(f, to);
    if (!p) return null;
    f.combo.interrupt();
    f.placeAt(p);
    f.appearS = TELEPORT_APPEAR_S;
    f.appearTotalS = TELEPORT_APPEAR_S;
    return p;
  }

  /**
   * The free spot nearest `to` that `f` can stand on: inside the map, not in a wall or furniture, not on another
   * fighter. The one rule for where a body may be put (teleports, and putting back one that left the map).
   */
  private freeSpotNear(f: FighterEntity, to: { x: number; y: number }): { x: number; y: number } | null {
    const physics = this.physics;
    if (!physics) return null;
    const r = f.def.body.footRadiusM;
    const edge = r + 0.05;
    const inside = (p: { x: number; y: number }) => this.onFloor(p, edge);
    // Never past the arena's edge: the search starts from the nearest spot inside it.
    to = this.clampToArena(to, edge + 0.01);
    for (const ring of [0, 0.35, 0.7, 1.05, 1.4]) {
      const steps = ring === 0 ? 1 : 12;
      for (let k = 0; k < steps; k++) {
        const a = (k / steps) * Math.PI * 2;
        const p = { x: to.x + Math.cos(a) * ring, y: to.y + Math.sin(a) * ring };
        if (!inside(p) || !physics.isFree(p, r)) continue;
        const crowded = this.fighters.some(
          (o) => o !== f && !o.combatant.isKo && Math.hypot(o.x - p.x, o.y - p.y) < o.def.body.footRadiusM + r,
        );
        if (crowded) continue;
        return p;
      }
    }
    return null;
  }

  /**
   * A body is never outside the map (owner, 19/11/2026: a fighter ended up beyond the north wall). Walls stop
   * ordinary movement, but a hard knock or a fast dash can pass through a thin one; a fighter found outside is put
   * back on the nearest free spot inside (its spawn if there is none), at rest.
   */
  private keepInsideMap(f: FighterEntity): void {
    const x = f.curr.x;
    const y = f.curr.y;
    // The centre past the map's edge. A body stands against a wall with its centre a foot's width inside, never past it.
    const round = this.arena.round;
    const outside =
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      x < 0 ||
      y < 0 ||
      x > this.arena.widthM ||
      y > this.arena.heightM ||
      // A round arena: past its circle is past its wall, whatever the bounding box says (the ring's wall is thin and its top is not floor).
      (round !== undefined && Math.hypot(x - round.cx, y - round.cy) > round.radiusM - f.def.body.footRadiusM * 0.5);
    if (!outside) return;
    const to = Number.isFinite(x) && Number.isFinite(y) ? { x, y } : f.spawn;
    f.placeAt(this.freeSpotNear(f, to) ?? f.spawn);
  }

  /** I / F / ULT: start aiming the leap, or launch it at the aimed spot (owner, 11/11/2026). */
  private ultimatePress(f: FighterEntity, slot: AbilitySlot = 'ult'): void {
    if (!this.abilities || !f.caster) return;
    if (this.ultAimPoint) {
      const target = this.ultAim?.to ?? this.ultAimPoint;
      this.ultAimPoint = null;
      this.lastAbilityBlock = this.abilities.tryCast(f, this.leapSlot, target);
      return;
    }
    const block = f.caster.check(slot, {
      canAct: (f.combatant.canAct || this.abilities?.startableWhileDown(f, slot) === true) && !f.combo.attack,
      stamina: f.combatant.stamina,
      airborne: f.airborne,
    });
    this.lastAbilityBlock = block;
    if (block || (slot !== 'ult' && f.combatant.stamina < f.caster.def(slot).staminaCost)) return;
    this.leapSlot = slot;
    this.ultAimPoint = this.clampToRange(f, this.insideMap(this.abilities.aimFor(f, f.caster.def(slot))));
  }

  /** The floor point under the mouse cursor (null without a mouse over the game). */
  private pointerOnFloor(): { x: number; y: number } | null {
    const p = this.intents.pointer;
    const w = this.view?.world;
    if (!p || !w || w.scale.x === 0) return null;
    return isoToWorld((p.x - w.position.x) / w.scale.x, (p.y - w.position.y) / w.scale.y); // inverse of worldToScreen
  }

  /** Slide the aimed landing spot with WASD or the joystick, always within the leap's range. */
  private steerUltimateAim(f: FighterEntity, stepS: number): void {
    const aim = this.ultAimPoint;
    if (!aim || !f.caster) return;
    const m = this.intents.move;
    const speed = this.aimSpeed(f, this.leapSlot) * stepS;
    this.ultAimPoint = this.clampToRange(f, this.insideMap({ x: aim.x + m.x * speed, y: aim.y + m.y * speed }));
    if (Math.hypot(this.ultAimPoint.x - f.x, this.ultAimPoint.y - f.y) > 0.1)
      f.faceToward(this.ultAimPoint.x - f.x, this.ultAimPoint.y - f.y);
  }

  private ultRange(f: FighterEntity): number {
    const d = f.caster?.def(this.leapSlot).delivery;
    return d?.type === 'leap' ? leapForm(d, f.buff?.empowersLeap === true).maxRangeM : 0;
  }

  private clampToRange(f: FighterEntity, p: { x: number; y: number }): { x: number; y: number } {
    const range = this.ultRange(f);
    const dx = p.x - f.x;
    const dy = p.y - f.y;
    const len = Math.hypot(dx, dy);
    if (len <= range) return p;
    return { x: f.x + (dx / len) * range, y: f.y + (dy / len) * range };
  }

  /**
   * The ultimate's aiming state (indicator and tests): from the fighter to where it will
   * actually land (short of any wall or furniture in the way), the blast radius and the
   * maximum range.
   */
  get ultAim(): {
    from: { x: number; y: number };
    to: { x: number; y: number };
    radiusM: number;
    maxRangeM: number;
    straight: boolean;
  } | null {
    const aim = this.ultAimPoint;
    const f = this.playerFighter;
    const d = f.caster?.def(this.leapSlot).delivery;
    if (!aim || d?.type !== 'leap' || !this.physics) return null;
    const from = { x: f.x, y: f.y };
    const want = Math.hypot(aim.x - from.x, aim.y - from.y);
    let to = aim;
    if (want > 0.05 && !d.hail) {
      // (Hailing Light falls where it was aimed, whatever stands in between.)
      const hit = this.physics.castWorldRay(from, aim, true, true);
      if (hit) {
        const reach = Math.max(0, want * hit.fraction - 0.5);
        to = { x: from.x + ((aim.x - from.x) / want) * reach, y: from.y + ((aim.y - from.y) / want) * reach };
      }
    }
    return {
      from,
      to,
      radiusM: d.radiusM,
      maxRangeM: leapForm(d, f.buff?.empowersLeap === true).maxRangeM,
      straight: d.anchor !== undefined,
    };
  }

  /** The Open Zone opponent toggle, flipped at any moment (Settings): the dummy and AI opponents start or stop moving and fighting at once. */
  setOpponentActive(on: boolean): void {
    this.fightBack = on;
    this.dummyActive = on;
  }

  /** The dummy holds its ground and faces you; with "dummy attacks" on it jabs back when you are close. */
  private controlDummy(f: FighterEntity, stepS: number): void {
    const p = this.playerFighter;
    const c = f.combatant;
    // Blinded, or in the dark with the player outside its small circle of sight: it cannot find them.
    const sees = !c.blinded && Math.hypot(p.x - f.x, p.y - f.y) <= c.sightM;
    if (c.canAct && !f.combo.attack && sees) f.faceToward(p.x - f.x, p.y - f.y);
    // The moving dummy (Open Zone toggle): it walks up to you, circles and backs off, wanders when it cannot see you, and jabs in range.
    let move = { x: 0, y: 0 };
    let jump = false;
    if (this.dummyActive && c.canAct && c.state === 'free' && !f.combo.attack && !p.combatant.isKo) {
      const w = this.dummyWander;
      w.leftS -= stepS;
      if (w.leftS <= 0) {
        w.leftS = 1.2 + this.rng() * 1.8;
        const a = this.rng() * Math.PI * 2;
        w.x = Math.cos(a);
        w.y = Math.sin(a);
        w.strafe = this.rng() < 0.5 ? 1 : -1;
      }
      const dx = p.x - f.x;
      const dy = p.y - f.y;
      const d = Math.hypot(dx, dy) || 1;
      const open = (x: number, y: number): boolean =>
        this.physics?.isFree({ x: f.x + x * 0.6, y: f.y + y * 0.6 }, f.def.body.footRadiusM) !== false;
      if (!sees) {
        if (!open(w.x, w.y)) w.leftS = 0; // something in the way: another direction
        move = { x: w.x * 0.5, y: w.y * 0.5 };
      } else if (d > 1.5 || this.wallBetween(f, p)) {
        // Straight at you over whatever it can hop, otherwise round what is in the way.
        this.refreshNav();
        this.followRoute(f, p, stepS);
        const over =
          f.airborne ||
          (d < WALL_BLOCKS_HITS_WITHIN_M &&
            this.simTimeS >= w.walkUntilS &&
            !this.wallBetween(f, p) &&
            this.climbing?.hopWay(f, p));
        const to = f.aiRoute && !over ? f.aiRoute : p;
        const l = Math.hypot(to.x - f.x, to.y - f.y) || 1;
        move = { x: ((to.x - f.x) / l) * 0.75, y: ((to.y - f.y) / l) * 0.75 };
        if (over && !f.airborne && this.canHurdle(f) && this.climbing?.hurdleAhead(f, move)) {
          // A hop that came down where it left did not work: it walks round for a while instead of repeating it.
          if (w.hopFrom && Math.hypot(w.hopFrom.x - f.x, w.hopFrom.y - f.y) < 0.4) {
            w.walkUntilS = this.simTimeS + 4;
            w.hopFrom = null;
          } else {
            jump = true;
            w.hopFrom = { x: f.x, y: f.y };
          }
        }
      } else if (d < 0.85) move = { x: (-dx / d) * 0.6, y: (-dy / d) * 0.6 };
      else {
        if (!open((-dy / d) * w.strafe, (dx / d) * w.strafe)) w.strafe = -w.strafe;
        move = { x: (-dy / d) * 0.45 * w.strafe, y: (dx / d) * 0.45 * w.strafe };
      }
      const freed = this.neverStuck(f, move, !f.airborne && Math.hypot(move.x, move.y) > 0.3, p, stepS);
      move = freed.move;
      jump ||= freed.jump;
    }
    if (
      sees &&
      (this.dummyAttacks || this.dummyActive) &&
      c.state === 'free' &&
      f.landHoldS === 0 &&
      !f.combo.attack &&
      f.attackCooldownS === 0 &&
      !p.combatant.isKo &&
      // Within its jab's reach (reach + hit radius + body radius ≈ 1.4 m ahead, ±0.6 m to the side).
      (this.dummyActive
        ? Math.hypot(p.x - f.x, p.y - f.y) < 1.5
        : Math.abs(p.x - f.x) < 1.35 && Math.abs(p.y - f.y) < 0.6)
    ) {
      f.combo.press(GROUND);
      if (this.rng() < f.def.ai.aggression) f.combo.press(GROUND); // sometimes a follow-up (AI profile)
      f.attackCooldownS = f.def.ai.attackEveryS;
    }
    this.stepFighter(f, stepS, move, jump, f.def.ai.settleDecelMps2);
  }

  /**
   * A fighter opponent played by the AI (owner, 13/11/2026): it chases, punches in strings, throws
   * in heavy attacks, uses its abilities and ultimate when the distance suits them, and jumps or
   * climbs onto furniture after the player. Decisions come from `FighterBrain`; the actions go
   * through the same paths as the player's.
   */
  /** Keep the route round walls and furniture to `to` fresh: the next waypoint lands in `f.aiRoute` (null while the straight line is clear). */
  private followRoute(f: FighterEntity, to: { x: number; y: number }, stepS: number): void {
    f.aiRouteAgeS += stepS;
    if (f.aiRouteAgeS >= AI_ROUTE_EVERY_S) {
      f.aiRouteAgeS = 0;
      const from = { x: f.x, y: f.y };
      const goal = { x: to.x, y: to.y };
      const blocked = this.nav && !this.nav.clearLine(from, goal);
      const path = blocked ? this.nav!.path(from, goal) : null;
      f.aiRoute = path?.[0] ?? null;
    }
    if (f.aiRoute && Math.hypot(f.aiRoute.x - f.x, f.aiRoute.y - f.y) < NAV_CELL_M * 0.6)
      f.aiRouteAgeS = AI_ROUTE_EVERY_S;
  }

  /**
   * Rebuild the walking map once every `NAV_REFRESH_S` of fight time, however many AI fighters ask. It used to age by each asker's step, so with seven AI fighters
   * (4 vs 4) the whole map (a physics probe per cell) was rebuilt seven times as often.
   */
  private refreshNav(): void {
    if (!this.nav || !this.physics || this.simTimeS - this.navBuiltAtS < NAV_REFRESH_S) return;
    this.navBuiltAtS = this.simTimeS;
    this.nav.rebuild((at) => this.navBlocked(at));
  }

  /** The next waypoint of a leaping beast round walls and large obstacles, or null while the straight line is clear (or there is no way). */
  private leapRoute(from: { x: number; y: number }, to: { x: number; y: number }): { x: number; y: number } | null {
    if (!this.physics) return null;
    if (!this.leapNav || this.simTimeS - this.leapNavBuiltAtS >= NAV_REFRESH_S) {
      this.leapNav ??= new NavGrid(this.arena.widthM, this.arena.heightM, NAV_CELL_M);
      this.leapNavBuiltAtS = this.simTimeS;
      this.leapNav.rebuild((at) => this.navBlocked(at, true));
    }
    if (this.leapNav.clearLine(from, to)) return null;
    return this.leapNav.path(from, to)?.[0] ?? null;
  }

  /** A hunter's next waypoint toward `to` (the walking map is kept fresh as furniture moves and breaks). */
  private routeStep(f: FighterEntity, to: { x: number; y: number }, stepS: number): { x: number; y: number } | null {
    this.refreshNav();
    this.followRoute(f, to, stepS);
    return f.aiRoute;
  }

  /** Does a person work this fighter's controls (here or across the network)? */
  private humanControlled(f: FighterEntity): boolean {
    return (f === this.playerFighter && !this.match?.spectate) || this.humanOf(f) !== null;
  }

  /** Is `viewer` one of those `ill` is there to fool: not the caster, and not on his side? */
  private fooledBy(ill: Illusion, viewer: FighterEntity): boolean {
    return viewer.name !== ill.casterId && (ill.team === undefined || viewer.team !== ill.team);
  }

  /**
   * Where `viewer` takes `target` to be (TD-374): where it is, or, among Illusion Surgery's images, every standing one for a person and the one a
   * computer-controlled fighter has picked.
   */
  private seenAt(viewer: FighterEntity, target: FighterEntity): readonly { x: number; y: number }[] {
    const world = this.abilities?.world;
    if (world && world.shades.list.length > 0 && viewer.team !== target.team) {
      // Zanei's feint and wraiths pass for him: a person's aim finds them as it finds him, the computer's only the one it fell for.
      if (!this.humanControlled(viewer)) return [this.lureFor(viewer, target) ?? target];
      const lures = world.shades.list.filter((s) => s.casterId === target.name && isLure(s.kind) && s.goneS === null);
      if (lures.length > 0) return [target, ...lures];
    }
    const ill = world?.illusionOf(target.name);
    if (!ill || !this.fooledBy(ill, viewer)) return [target];
    if (!this.humanControlled(viewer)) {
      const k = ill.believed.get(viewer.name)?.k ?? -1;
      return [figureOf(ill, k) ?? target];
    }
    return ill.found.includes(viewer.name) ? ill.figures : [target, ...ill.figures];
  }

  /** The feint or wraith of `target`'s that this computer-controlled fighter takes for him, if it has fallen for one: the sharper it is, the less often. */
  private lureFor(viewer: FighterEntity, target: FighterEntity): ShadeView | null {
    const shades = this.abilities?.world.shades;
    if (!shades || shades.list.length === 0 || viewer.team === target.team) return null;
    return shades.takenFor(target.name, viewer.name, 0.8 - 0.5 * this.difficulty.castAwareness);
  }

  /** What a portal fighter's controller watches beyond the usual: his return portal, whether a move still carries him, and the other enemies. */
  private portalSense(f: FighterEntity, p: FighterEntity): NonNullable<BrainView['portal']> {
    const world = this.abilities?.world;
    const home = world?.rift.homeOf(f.name);
    const cast = p.caster?.cast;
    return {
      home: home ? { x: home.x, y: home.y } : null,
      driving: world?.driving(f.name) ?? false,
      foeRooted:
        p.combatant.state === 'stunned' ||
        p.landHoldS > 0 ||
        (cast !== null && cast !== undefined && cast.def.moveFactor === 0),
      others: this.fighters.filter((o) => o !== p && o.team !== f.team && !o.combatant.isKo && !o.combatant.sheltered),
    };
  }

  private controlAi(f: FighterEntity, stepS: number, target: FighterEntity = this.playerFighter): void {
    // 3 vs 3: a hurt AI fighter tags out to a fresher teammate now and then.
    if (this.teams) {
      const side = f === this.playerFighter ? 'player' : 'opponent';
      const to = this.teams.aiTagChoice(side);
      if (to !== null && this.rng() < stepS * 1.2 && this.teams.tryTag(side, this.canTag(f), to)) return;
    }
    if (this.insidePortal(f)) {
      f.sprinting = false;
      this.stepFighter(f, stepS, { x: 0, y: 0 }, false);
      return;
    }
    // Gripped: the only thing left is a Rewind out of it, for a fighter who has one ready.
    if (this.abilities?.world.seizedBy(f.name) && f.caster) {
      const rewind = ABILITY_SLOTS.find((s) => f.caster?.def(s).delivery.type === 'rewindTime');
      if (rewind) this.abilities.tryCast(f, rewind);
    }
    const p = this.aiPickTarget(f, target, stepS);
    const c = f.combatant;
    const own = brainDesignFor(f.def.ai.designId ?? f.def.ai.id, f.def.abilities, f.def.ai.brain);
    const design = f.buff?.beast ? asForm(own, f.buff.beast) : own;
    const form = this.abilities?.world.beast.of(f.name);
    if (!f.brain) f.brain = design.controller === 'portal' ? new PortalBrain() : new FighterBrain();
    const brain = f.brain;
    // Keep the walking map fresh (furniture moves and breaks), and the route to the target.
    this.refreshNav();
    // Among an illusion's images the computer goes for the one it believes in, and moves as it sees that one move.
    const fooled = this.abilities?.world.illusionOf(p.name);
    const decoy =
      fooled && this.fooledBy(fooled, f)
        ? figureOf(fooled, believe(fooled, f.name, this.rng, stepS))
        : this.lureFor(f, p);
    const at = decoy ?? p;
    this.followRoute(f, at, stepS);
    // Its own illusion standing, it swaps places now and then.
    const swapSlot = this.abilities?.world.illusionOf(f.name)
      ? AI_SLOTS.find((slot) => {
          const d = f.caster?.def(slot).delivery;
          return d?.type === 'illusion';
        })
      : undefined;
    if (swapSlot && this.rng() < stepS * AI_SWAP_PER_S) this.abilities?.tryCast(f, swapSlot);
    // Disappearing Act: an invisible target is only noticed from very close (the shimmer), otherwise the AI loses track of it.
    const sees =
      !p.combatant.isKo &&
      !p.combatant.sheltered &&
      !c.blinded &&
      Math.hypot(p.x - f.x, p.y - f.y) <= c.sightM &&
      (!p.buff?.invisible || Math.hypot(p.x - f.x, p.y - f.y) <= INVISIBLE_TELL_M);
    const caster = f.caster;
    // An ability allowed while knocked down (Rawa's Raja Paya) is used from the floor when a foe is in sight (owner, 15/12/2026).
    if (sees && caster && !caster.cast && this.abilities && (c.state === 'knockdown' || c.state === 'gettingUp')) {
      const downSlot = AI_SLOTS.find(
        (slot) =>
          this.abilities?.startableWhileDown(f, slot) === true &&
          caster.check(slot, { canAct: true, stamina: c.stamina, airborne: f.airborne }) === null &&
          (slot === 'ult' || c.stamina >= caster.def(slot).staminaCost),
      );
      if (downSlot) this.abilities.tryCast(f, downSlot, { x: p.x, y: p.y });
    }
    const ctx = { canAct: c.canAct && !f.combo.attack, stamina: c.stamina, airborne: f.airborne };
    const abilities = caster
      ? AI_SLOTS.map((slot) => ({
          slot,
          ready:
            caster.check(slot, ctx) === null &&
            (slot === 'ult' || c.stamina >= caster.def(slot).staminaCost) &&
            (!form || worthInForm(form, caster.def(slot), this.difficulty.timingSkill)),
          delivery: caster.def(slot).delivery.type,
          channel: isChannelled(caster.def(slot)),
          cleanses: ((d) => d.type === 'buff' && d.immune === true)(caster.def(slot).delivery),
          timing: timingOf(caster.def(slot), isChannelled(caster.def(slot))),
          strike: strikeOf(caster.def(slot)),
          switchesWeapon: (() => {
            const d = caster.def(slot).delivery;
            return d.type === 'arsenal' && d.swapsTo !== undefined;
          })(),
        }))
      : [];
    const pc = p.combatant.state;
    const still = { x: 0, y: 0 };
    const pv = decoy ? { x: decoy.vx, y: decoy.vy } : (p.body?.linvel() ?? still);
    // A watched battle (both sides AI) plays sharp and stays close (owner, 13/11/2026).
    const diff = this.match?.spectate
      ? showmanship(this.difficulty, c.health / c.healthMax, p.combatant.health / p.combatant.healthMax)
      : this.difficulty;
    this.stepAiBeam(f, stepS, diff);
    // Auto Repair: its foe's generator is a target in its own right when cutting it is an advantage (see shouldTargetGenerator).
    const engine = this.abilities?.world.repairs.find((r) => r.casterId === p.name && !r.wireCut && r.hp > 0);
    const engineDef = engine?.def.delivery.type === 'repair' ? engine.def.delivery : null;
    const goForEngine =
      sees &&
      engine !== undefined &&
      engineDef !== null &&
      shouldTargetGenerator({
        selfX: f.x,
        selfY: f.y,
        foeX: p.x,
        foeY: p.y,
        engineX: engine.x,
        engineY: engine.y,
        engineFrac: engine.hp / engineDef.engineHp,
        foeHpFrac: p.combatant.health / p.combatant.healthMax,
        selfHpFrac: c.health / c.healthMax,
        smartness: diff.punishSkill,
        alreadyTargeting: this.aiOnGenerator.has(f.name),
      });
    if (goForEngine) this.aiOnGenerator.add(f.name);
    else this.aiOnGenerator.delete(f.name);
    // Laser Pylons: an enemy's pylons fire across the whole arena, so one in reach is cut down before it does more harm (see shouldTargetPylon).
    const pylon = sees ? this.nearestEnemyPylon(f) : null;
    const goForPylon =
      !goForEngine &&
      pylon !== null &&
      pylon !== undefined &&
      shouldTargetPylon({
        selfX: f.x,
        selfY: f.y,
        foeX: p.x,
        foeY: p.y,
        pylonX: pylon.x,
        pylonY: pylon.y,
        pylonFrac: pylon.hp / pylon.maxHp,
        pylonLeftS: pylon.spec.durationS - pylon.ageS,
        smartness: diff.punishSkill,
        alreadyTargeting: this.aiOnPylon.has(f.name),
      });
    if (goForPylon) this.aiOnPylon.add(f.name);
    else this.aiOnPylon.delete(f.name);
    const goal = goForEngine
      ? { x: engine!.x, y: engine!.y, hpFrac: engine!.hp / engineDef!.engineHp }
      : goForPylon
        ? { x: pylon.x, y: pylon.y, hpFrac: pylon.hp / pylon.maxHp }
        : null;
    const out = brain.think({
      timeS: this.simTimeS,
      self: {
        x: f.x,
        y: f.y,
        floorM: f.hop.floorM ?? 0,
        airborne: f.airborne,
        canAct: c.canAct && f.landHoldS === 0,
        busy: f.combo.attack !== null || (caster?.cast ?? null) !== null,
        hpFrac: c.health / c.healthMax,
        ...(c.ward ? { summonHpFrac: this.worstSpirit(f) } : {}),
        ailing: c.status.active.length > 0 || (caster?.sealedLeftS ?? 0) > 0 || (caster?.cooldownTax ?? 1) > 1,
        maxHp: c.healthMax,
        mark: this.abilities?.world.markOf(f.name)?.phase ?? null,
        sovereign:
          f.buff?.sovereign && (f.heldWeapon === 'blades' || f.heldWeapon === 'longsword') && c.crystalArmourHp > 0
            ? {
                weapon: f.heldWeapon,
                armourFrac: c.crystalArmourHp / Math.max(1, c.crystalArmourMaxHp),
                bladesReachM: touchReachM(Object.values(SHARD_BLADE_MOVESET.moves), f.def.body.footRadiusM) * 0.9,
              }
            : null,
        basicDamage: basicDamageOf(f.def.moves),
      },
      target: goal
        ? {
            x: goal.x,
            y: goal.y,
            vx: 0,
            vy: 0,
            floorM: 0,
            hpFrac: goal.hpFrac,
            down: false,
            helpless: false,
            attacking: false,
            cursed: false,
            toxicity: 0,
            structure: true,
          }
        : sees
          ? {
              x: at.x,
              y: at.y,
              vx: pv.x,
              vy: pv.y,
              floorM: p.hop.floorM ?? 0,
              hpFrac: p.combatant.health / p.combatant.healthMax,
              down: pc === 'knockdown' || pc === 'gettingUp',
              // Openings: stunned, blinded, or stuck in a landing squat.
              helpless: pc === 'stunned' || p.combatant.blinded || p.landHoldS > 0,
              attacking: !this.isFrozen(p) && (p.combo.attack !== null || (p.caster?.cast ?? null) !== null),
              cursed: p.combatant.decayLeftS > 0,
              locked: (p.caster?.sealedLeftS ?? 0) > 0,
              taxed: (p.caster?.cooldownTax ?? 1) > 1,
              maxHp: p.combatant.healthMax,
              airborne: p.airborne,
              dodging: p.combatant.state === 'dodging',
              // In the recovery of a blow it has thrown (A3): past the active frames of its attack.
              recovering:
                p.combo.attack !== null &&
                p.combo.progress * attackDuration(p.combo.attack) > p.combo.attack.windupS + p.combo.attack.activeS,
              frozen: this.isFrozen(p),
              toxicity: p.combatant.toxicityStacks,
            }
          : null,
      hazards: this.hazardsAgainst(f),
      chargedShot: sees ? this.chargedShotAgainst(f) : null,
      foeCast: this.foeCastOf(p),
      otherFoes: this.otherFoesOf(f, p),
      open: (x, y) => this.physics?.isFree({ x, y }, f.def.body.footRadiusM) !== false,
      foeFiring: this.abilities?.world.streamFiring(p.name) ?? false,
      foeChannel: this.foeChannelling(p),
      meleeReachM: this.aiMeleeReachM(f),
      ownWall: this.abilities?.world.stone.pushableWall(f.name, f.x, f.y) ?? null,
      canClimb: f.def.capabilities.canJump,
      abilities,
      profile: this.overtimeOn
        ? { ...f.def.ai, aggression: Math.max(f.def.ai.aggression, TOURNAMENT_RULES.overtimeAiAggression) }
        : f.def.ai,
      forceEngage: this.overtimeOn,
      design,
      ...(design.controller === 'portal' ? { portal: this.portalSense(f, p) } : {}),
      difficulty: diff,
      route: f.aiRoute,
      random: () => this.rng(),
    });
    // A wall between it and its foe (the next room): nothing it throws can land, so it stops attacking the wall and walks the route to the door instead.
    // (Its own standing Ground Wall between them is cover, not an obstacle to walk round.)
    const ownCover = this.abilities?.world.stone.pushableWall(f.name, f.x, f.y) != null;
    const walled = sees && !goal && !ownCover && !out.holdCover && this.wallBetween(f, p);
    if (walled && f.aiRoute) {
      out.melee = false;
      out.heavy = false;
      out.ability = null;
      const rx = f.aiRoute.x - f.x;
      const ry = f.aiRoute.y - f.y;
      const rl = Math.hypot(rx, ry) || 1;
      out.move = { x: rx / rl, y: ry / rl };
      out.sprint = true;
    }
    // (It faces what it is after: the foe's pylon or generator when it has gone for that instead of the foe.)
    if (sees && c.canAct && !f.combo.attack && !caster?.cast) f.faceToward((goal ?? p).x - f.x, (goal ?? p).y - f.y);
    // Unsighted (blinded or in the dark): no turning to the target; it faces the way it moves.
    else if (!sees && c.canAct && !f.combo.attack && !caster?.cast && Math.hypot(out.move.x, out.move.y) > 0.1)
      f.faceToward(out.move.x, out.move.y);
    // Defending as its personality does: a dodge back, or the guard up for a moment.
    // (Open Zone opponent toggle OFF: no dodging either, it stands still and passive.)
    const passive = !this.fightBack && !this.match && f.team !== this.playerFighter.team;
    if (!passive && out.dodge && !f.airborne && !caster?.cast && c.tryDodge()) {
      f.combo.interrupt();
      this.startDodge(f);
      this.steerDodgeClear(f);
    }
    c.setGuard(out.guard && f.def.capabilities.canBlock && !f.combo.attack && !caster?.cast);
    const pushing =
      !passive && Math.hypot(out.move.x, out.move.y) > 0.3 && c.canAct && !f.combo.attack && !caster?.cast;
    const freed = this.neverStuck(f, out.move, pushing, p, stepS);
    let move = freed.move;
    if (freed.jump) out.jump = true;
    // Furniture (B9): heading for an object overrides the walk; a carrying AI does not also attack.
    const propPlay = this.aiProps(f, p, sees, stepS, diff);
    if (propPlay.approach && !f.aiUnstick && !out.holdCover) move = propPlay.approach;
    if (propPlay.carrying && f.carrying) {
      f.sprinting = false;
      // The same rules as the player's hands-full step: rooted while heaving it up, slowed once it is overhead.
      if (f.liftS > 0) {
        f.liftS = Math.max(0, f.liftS - stepS);
        this.stepFighter(f, stepS, { x: 0, y: 0 }, false);
        return;
      }
      const slow = Math.min(
        1,
        THROWING.carrySpeedFactor(f.carrying.kind.massKg) + (f.buff?.objects?.carrySpeedBonus ?? 0),
      );
      this.stepFighter(f, stepS, { x: move.x * slow, y: move.y * slow }, false);
      return;
    }
    // Stalking (Death Mark), the AI creeps in and holds every attack until the mark is charged.
    if (this.abilities?.world.markOf(f.name)?.phase === 'stalk') {
      out.ability = null;
      out.heavy = false;
      out.melee = false;
    }
    // Fight Back OFF (Open Zone): an AI opponent of the player holds every attack; it keeps moving.
    if (!this.fightBack && !this.match && f.team !== this.playerFighter.team) {
      out.ability = null;
      out.heavy = false;
      out.melee = false;
      // Opponent toggle OFF (owner, 02/12/2026): stationary as well as passive, for practice.
      move = { x: 0, y: 0 };
      out.jump = false;
      out.sprint = false;
    }
    if (sees && !goal && caster?.cast && this.abilities)
      this.abilities.reaim(f, aimPoint({ x: f.x, y: f.y }, { x: p.x, y: p.y }, pv, diff.predictLead * AI_LEAD_S));
    // A charged shot is not held while the foe closes in: let it go with what it has.
    const charging = caster?.cast?.def;
    if (
      charging?.delivery.type === 'projectile' &&
      charging.delivery.holdCharge &&
      sees &&
      Math.hypot(p.x - f.x, p.y - f.y) <= charging.delivery.holdCharge.aiReleaseWithinM
    )
      caster?.releaseCharge(charging.slot as AbilitySlot);
    // Aquaris's Surf (the half circle and the dash) is one move: no other attack is started until it ends.
    const ride = this.abilities?.world.water.rideOf(f.name);
    if (ride) {
      out.ability = null;
      out.heavy = false;
      out.melee = false;
    }
    if (out.ability && this.abilities) {
      const started = this.abilities.tryCast(f, out.ability.slot, out.ability.at) === null;
      // A beam starts aimed where the AI last read the target, then swings no faster than its skill.
      if (started && f.caster?.def(out.ability.slot).delivery.type === 'beam')
        f.aiBeam.start(Math.atan2(out.ability.at.y - f.y, out.ability.at.x - f.x));
    } else if (f.buff?.batForm) {
      // the bat's only attacks are its two abilities
    } else if (out.heavy) f.combo.pressHeavy(GROUND);
    else if (out.melee)
      f.combo.press(
        f.idleStyle === 'rift' ? { ...GROUND, forward: move.x * f.aim.x + move.y * f.aim.y > 0.7 } : GROUND,
      );
    f.sprinting = out.sprint || !!f.buff?.batForm;
    this.stepFighter(f, stepS, move, out.jump || this.aiShouldHurdle(f, move));
  }

  /**
   * Never stuck (owner, 13/11/2026): a computer fighter pushing against furniture, a wall or a body without moving slides aside for a moment (alternating
   * sides), hops if it can, and plans a fresh route to `p`.
   */
  private neverStuck(
    f: FighterEntity,
    wanted: { x: number; y: number },
    pushing: boolean,
    p: { x: number; y: number },
    stepS: number,
  ): { move: { x: number; y: number }; jump: boolean } {
    // Real movement since the last step (a body pressed into furniture keeps its velocity but not its place).
    const movedMps = f.aiLastPos ? Math.hypot(f.x - f.aiLastPos.x, f.y - f.aiLastPos.y) / stepS : 1;
    f.aiLastPos = { x: f.x, y: f.y };
    if (pushing && movedMps < 0.15) f.aiStuckS += stepS;
    else f.aiStuckS = Math.max(0, f.aiStuckS - stepS * 2);
    let jump = false;
    let move = wanted;
    if (f.aiStuckS > AI_STUCK_S && !f.aiUnstick) {
      // Slide along whichever way is open: a side (random first), else straight back out.
      const len = Math.hypot(move.x, move.y) || 1;
      const ux = move.x / len;
      const uy = move.y / len;
      const first = this.rng() < 0.5 ? 1 : -1;
      const options = [
        { x: -uy * first, y: ux * first },
        { x: uy * first, y: -ux * first },
        { x: -ux, y: -uy },
      ];
      const r = f.def.body.footRadiusM;
      const open = (d: { x: number; y: number }) =>
        !this.physics || this.physics.isFree({ x: f.x + d.x * 0.6, y: f.y + d.y * 0.6 }, r);
      // Boxed in again soon after the last slide (a corner with furniture): stop sliding about and go for the target.
      if (this.simTimeS - f.aiLastUnstickS < 3) {
        const tl = Math.hypot(p.x - f.x, p.y - f.y) || 1;
        options.unshift({ x: (p.x - f.x) / tl, y: (p.y - f.y) / tl });
      }
      f.aiBoxedCount = this.simTimeS - f.aiLastUnstickS < 6 ? f.aiBoxedCount + 1 : 1;
      f.aiLastUnstickS = this.simTimeS;
      if (f.aiBoxedCount >= 3) {
        // Walled into a pocket of furniture and walls: set down in the nearest free spot toward the target (never stuck).
        const tl = Math.hypot(p.x - f.x, p.y - f.y) || 1;
        const spot = this.freeSpotNear(f, { x: f.x + ((p.x - f.x) / tl) * 2.2, y: f.y + ((p.y - f.y) / tl) * 2.2 });
        if (spot) f.placeAt(spot);
        f.aiBoxedCount = 0;
      }
      const pick = options.find(open) ?? options[options.length - 1]!;
      f.aiUnstick = { x: pick.x, y: pick.y, leftS: AI_UNSTICK_S };
      f.aiStuckS = 0;
      f.aiRouteAgeS = AI_ROUTE_EVERY_S; // re-plan the way round
      if (f.def.capabilities.canJump && !f.airborne && this.climbing?.hurdleAhead(f, move)) jump = true; // only over what is really in the way
    }
    if (f.aiUnstick) {
      const u = f.aiUnstick;
      move = { x: u.x, y: u.y };
      u.leftS -= stepS;
      if (u.leftS <= 0) f.aiUnstick = null;
    }
    return { move, jump };
  }

  /** An AI hop over low furniture: only when it is held up against it, and not again straight away. */
  private aiShouldHurdle(f: FighterEntity, move: { x: number; y: number }): boolean {
    if (f.aiStuckS < AI_HURDLE_BLOCKED_S || this.simTimeS - f.aiHurdleAtS < AI_HURDLE_GAP_S) return false;
    if (!this.canHurdle(f) || !this.climbing?.hurdleAhead(f, move)) return false;
    f.aiHurdleAtS = this.simTimeS;
    return true;
  }

  /** An AI fighter or minion that can jump hops over low furniture in its way instead of pushing at it. */
  private canHurdle(f: FighterEntity): boolean {
    return f.def.capabilities.canJump && f.combatant.canAct && !f.combo.attack && !f.caster?.cast;
  }

  /** Can this fighter tag out now? On the ground, free, not mid-attack, not in a Punch Clash. */
  private canTag(f: FighterEntity): boolean {
    const c = f.combatant;
    return (
      !this.intro &&
      !this.matchResult &&
      !f.summon &&
      !c.seated &&
      c.canAct &&
      !f.airborne &&
      !f.carrying &&
      f.combo.attack === null &&
      !f.caster?.cast &&
      this.clashes.clash === null
    );
  }

  /**
   * 3 vs 3 tag (owner, 13/11/2026): the outgoing fighter leaves the arena (its body, view and bars
   * go), the incoming one takes its place, facing the enemy, protected for a moment.
   */
  private swapIn(side: 'player' | 'opponent', incoming: FighterEntity): void {
    const out = side === 'player' ? this.playerFighter : this.dummyFighter;
    if (out === incoming || !this.physics || !this.view || !this.overlay) return;
    const at = { x: out.x, y: out.y };
    this.abilities?.interrupt(out, true);
    out.combo.interrupt();
    if (out.carrying) this.dropCarried(out, 0);
    if (out.view) this.view.actors.remove(out.view.root);
    if (out.body) this.physics.removeBody(out.body);
    out.detach();
    incoming.attach(this.physics, this.view.actors, this.overlay);
    incoming.placeAt(at);
    if (side === 'player') this.playerFighter = incoming;
    else this.dummyFighter = incoming;
    const foe = side === 'player' ? this.dummyFighter : this.playerFighter;
    incoming.faceToward(foe.x - incoming.x, foe.y - incoming.y);
    this.characterSound(incoming, 'jump', 0.7);
    this.tags++;
  }

  /** Stolen Persona: copy the nearest enemy fighter (never a minion). The one copied is not touched. */
  private takePersona(f: FighterEntity, def: AbilityDef): void {
    const d = def.delivery;
    if (d.type !== 'persona') return;
    const foes = this.fighters.filter((o) => o.team !== f.team && !o.summon && !o.combatant.isKo);
    const gap = (o: FighterEntity) => Math.hypot(o.x - f.x, o.y - f.y);
    const foe = foes.sort((a, b) => gap(a) - gap(b))[0];
    if (!foe) return;
    wearPersona(f, foe.def, d);
    this.refit(f);
  }

  private endPersona(f: FighterEntity): void {
    // What it held in the copy's hands falls, and what the copy set going leaves with it: casts, holds, shots, fields, buffs and minions.
    this.dropCarried(f, 0);
    this.summons.clearOwnedBy(f);
    if (this.abilities) {
      this.abilities.world.clearOf(f.name, this.abilities);
      this.abilities.buff(f.name, null);
    }
    f.driveVelocity = null;
    f.abilityLift = 0;
    shedPersona(f);
    this.refit(f);
  }

  /**
   * A fighter that changed shape (Stolen Persona) gets a body and a drawing to match. The change is asked for in the middle of a step, while that step still
   * holds the old body, so it is made between steps.
   */
  private refit(f: FighterEntity): void {
    this.toRefit.add(f);
  }

  private applyRefits(): void {
    if (!this.physics || !this.view) return;
    for (const f of this.toRefit) {
      if (!f.body) continue;
      const at = { x: f.x, y: f.y };
      this.physics.removeBody(f.body);
      f.body = this.physics.addCharacterBody({
        position: at,
        radiusM: f.def.body.footRadiusM,
        massKg: f.def.body.massKg,
      });
      f.redraw(this.view.actors);
    }
    this.toRefit.clear();
  }

  private readonly toRefit = new Set<FighterEntity>();

  /** Magix's rabbit goes off: everyone of the other side within its radius is hurt and flung from it; the owner is not. */
  /** A pouncing minion's tackle or bite: a real hit credited to its summoner (a dodge avoids it). */
  private minionStrike(
    f: FighterEntity,
    target: FighterEntity,
    payload: AbilityPayload,
    dir: { x: number; y: number },
  ): void {
    const owner = f.summon?.owner;
    if (!owner || target.combatant.isKo || target.combatant.invulnerable) return;
    this.abilities?.hitFighter(owner.name, target.name, payload, dir, 0xb9d86a);
  }

  /**
   * Gutrot's Vomit Spill: acid in a cone in front of him. Everyone of the other side inside it takes the payload (direct damage, weakness, acid chip damage);
   * the cone is judged where it stands when the spit starts, and a dodge avoids it.
   */
  private acidCone(f: FighterEntity, spec: NonNullable<BuffEffect['spitBack']>): void {
    const aim = Math.atan2(f.aim.y, f.aim.x);
    for (const o of this.fighters) {
      if (o.team === f.team || o.combatant.isKo || !o.body || o.combatant.invulnerable) continue;
      const dx = o.x - f.x;
      const dy = o.y - f.y;
      const gap = Math.hypot(dx, dy);
      if (gap > spec.rangeM + o.def.body.footRadiusM) continue;
      let off = Math.atan2(dy, dx) - aim;
      off = Math.atan2(Math.sin(off), Math.cos(off));
      if (Math.abs(off) > spec.coneRad / 2 && gap > o.def.body.footRadiusM + 0.4) continue;
      this.abilities?.hitFighter(f.name, o.name, spec.payload, { x: dx / (gap || 1), y: dy / (gap || 1) }, 0xb9d86a);
    }
    this.abilities?.emit({
      kind: 'impact',
      ability: 'gutrotVomit',
      vfx: 'gutrot-vomit',
      sfx: 'gutrot-vomit',
      ...(spec.look ? { look: spec.look } : {}),
      x: f.x + f.aim.x * spec.rangeM * 0.5,
      y: f.y + f.aim.y * spec.rangeM * 0.5,
      dirX: f.aim.x,
      dirY: f.aim.y,
      radiusM: spec.rangeM,
    });
  }

  private rabbitBurst(f: FighterEntity, spec: NonNullable<SummonSpec['rabbit']>): void {
    const owner = f.summon?.owner;
    if (!owner) return;
    for (const o of this.fighters) {
      if (o.team === f.team || o.combatant.isKo || !o.body) continue;
      const gap = Math.hypot(o.x - f.x, o.y - f.y);
      if (gap > spec.radiusM + o.def.body.footRadiusM) continue;
      const away = gap > 1e-6 ? { x: (o.x - f.x) / gap, y: (o.y - f.y) / gap } : { x: 1, y: 0 };
      // A dodge (or any invulnerability) avoids the burst entirely, defeat included.
      if (o.combatant.invulnerable) continue;
      this.abilities?.hitFighter(
        owner.name,
        o.name,
        { damage: spec.damage, knockbackMps: spec.knockbackMps, heavy: true, strength: 260, impact: 'knuckle-heavy' },
        away,
        0xffd1ec,
      );
    }
    this.abilities?.emit({
      kind: 'impact',
      ability: 'aRabbit',
      vfx: 'magix-rabbit',
      sfx: 'confetti-pop',
      x: f.x,
      y: f.y,
      radiusM: spec.radiusM,
    });
  }

  /**
   * Open Zone character switch (owner plan O1): the fighter the player controls becomes another one, on the spot, with no page
   * reload and as often as wanted. The old fighter's body, view, casts, carried or floated object, summons and everything it had set
   * going are disposed first; the new one takes its place and facing. Practice only (a match or a team fight keeps its fighters).
   */
  replacePlayerFighter(id: string, loadout?: Loadout): boolean {
    return this.replaceFighter('player', id, loadout);
  }

  /**
   * The same swap for either side's fighter in a one-on-one (online Open Zone: either player may change character, and every screen follows). Not in a match,
   * a team fight or a 2 vs 2.
   */
  replaceFighter(role: 'player' | 'opponent', id: string, loadout?: Loadout): boolean {
    if (this.match || this.teams || this.squad.length > 0 || !this.physics || !this.view) return false;
    const out = role === 'player' ? this.playerFighter : this.dummyFighter;
    const loaded = withLoadout(loadCharacter(id, this.library), loadout);
    // The same fighter comes in again only to change its abilities, and keeps the health it had.
    const same = out.def.id === id;
    if (same && kitIds(loaded.def) === kitIds(out.def)) return false;
    // What the old fighter had going: summons, shots, clouds, drawn ink, a prop held by his mind.
    this.summons.clearOwnedBy(out);
    this.abilities?.world.clearOf(out.name, this.abilities);
    for (let i = this.levitations.length - 1; i >= 0; i--) {
      const l = this.levitations[i]!;
      if (l.f !== out) continue;
      this.props?.release(l.prop, { x: 0, y: 0 }, l.spec.heightM, 0, false);
      this.levitations.splice(i, 1);
    }
    if (role === 'player') {
      this.pointAim = null;
      this.ultAimPoint = null;
    }
    this.moveCalls.delete(out);
    const incoming = new FighterEntity(role === 'player' ? 'player' : 'dummy', loaded.def, out, role === 'player');
    if (role === 'opponent') incoming.team = 'opponent';
    this.swapIn(role, incoming);
    if (same) incoming.combatant.syncFromServer(Math.max(1, out.combatant.hp), out.combatant.stamina);
    this.tags--; // a swap here is not a 3 vs 3 tag
    (this.characters as { player: LoadedCharacter; opponent: LoadedCharacter })[role] = loaded;
    return true;
  }

  /**
   * Open Zone Change Opponent (owner, 20/12/2026): a new opponent replaces the old one on the spot, in the same arena with nothing reloaded. The old one's
   * summons, shots and held props go with it (`replaceFighter`); the new one starts fresh and is set down the usual starting gap from the player, facing
   * them, on clear floor (the countdown's rule), never on top of them. Local fights only: online, the server decides where everyone stands.
   */
  switchOpponent(id: string, loadout?: Loadout): boolean {
    if (!this.replaceFighter('opponent', id, loadout)) return false;
    this.squareUp();
    return true;
  }

  /** Tags made so far (tests and the HUD's swap flash). */
  tags = 0;

  /** 3 vs 3: both teams for the HUD (null in a one-on-one fight). */
  get teamHud(): TeamHudState | null {
    return this.teams?.hud ?? null;
  }

  /**
   * Tournament matches end (owner, 13/11/2026): the first KO decides it; at the time limit the
   * fighter with more health left (as a share of its maximum) wins. The result is reported once,
   * after a short pause so the KO plays out.
   */
  private decideMatch(): void {
    const p = this.playerFighter.combatant;
    const o = this.dummyFighter.combatant;
    const t = this.teams;
    if (!this.matchResult && t) {
      // 3 vs 3: a KO only ends it when the whole team is down; on time, the healthier team wins.
      const pDown = t.beaten('player');
      const oDown = t.beaten('opponent');
      if (pDown || oDown) {
        this.matchResult = { winner: oDown && !pDown ? 'player' : 'opponent', atS: this.simTimeS, by: 'ko' };
      } else if (!this.intro && this.simTimeS >= TEAM_TIME_LIMIT_S) {
        const lead = t.health('player') >= t.health('opponent');
        this.matchResult = { winner: lead ? 'player' : 'opponent', atS: this.simTimeS, by: 'time' };
      }
    } else if (!this.matchResult && this.squad.length > 0) {
      // 2 vs 2: the fight ends when both fighters of a side are down; on time, the healthier side wins.
      const down = (side: 'player' | 'opponent') => this.squadSide(side).every((m) => m.combatant.isKo);
      const share = (side: 'player' | 'opponent') =>
        this.squadSide(side).reduce((a, m) => a + m.combatant.hp / m.combatant.stats.maxHp, 0);
      if (down('player') || down('opponent')) {
        this.matchResult = {
          winner: down('opponent') && !down('player') ? 'player' : 'opponent',
          atS: this.simTimeS,
          by: 'ko',
        };
      } else if (!this.intro && this.simTimeS >= TEAM_TIME_LIMIT_S) {
        this.matchResult = {
          winner: share('player') >= share('opponent') ? 'player' : 'opponent',
          atS: this.simTimeS,
          by: 'time',
        };
      }
    } else if (!this.matchResult) {
      if (p.isKo || o.isKo) {
        this.matchResult = { winner: o.isKo && !p.isKo ? 'player' : 'opponent', atS: this.simTimeS, by: 'ko' };
      } else if (!this.intro && this.combatS >= TOURNAMENT_RULES.regulationS) {
        if (!this.overtimeOn) {
          // Regulation is over with both standing: overtime, with no healing for either side.
          this.overtimeOn = true;
          p.healingLocked = true;
          o.healingLocked = true;
          this.onOvertime?.();
        }
        if (this.combatS >= TOURNAMENT_RULES.regulationS + TOURNAMENT_RULES.overtimeS + TOURNAMENT_RULES.fallbackAfterS)
          this.matchResult = { winner: this.scoreWinner(), atS: this.simTimeS, by: 'time' };
      }
    }
    const r = this.matchResult;
    if (r && !this.matchEndSent && this.simTimeS - r.atS >= MATCH_END_PAUSE_S) {
      this.matchEndSent = true;
      this.onMatchEnd?.(r.winner);
    }
  }

  /**
   * Skip Battle (T2): run the real simulation, no rendering, until the match has ended and been
   * reported, for at most `budgetMs` of wall-clock time per call. Returns true once it is over.
   * The same `update` the live game runs, so the result is exactly what watching would give.
   */
  fastForward(budgetMs: number): boolean {
    const end = performance.now() + budgetMs;
    while (this.match && !this.matchEndSent && performance.now() < end) {
      this.update(1 / 60);
      this.drainEvents();
    }
    return this.matchEndSent;
  }

  /**
   * Battle Skip, instant (owner, 25/11/2026): no fast-forward, no waiting. The match is settled right now by running the same
   * simulation (stats, abilities, rules) in one go, to its reported end. A step cap stops a runaway fight; the rules end every
   * match well inside it, and anything still open at the cap is settled by the performance score.
   */
  skipToEnd(): void {
    if (!this.match || this.matchEndSent) return;
    const cap = Math.ceil(
      (TEAM_TIME_LIMIT_S +
        TOURNAMENT_RULES.regulationS +
        TOURNAMENT_RULES.overtimeS +
        TOURNAMENT_RULES.fallbackAfterS +
        MATCH_END_PAUSE_S +
        30) *
        60,
    );
    for (let i = 0; i < cap && !this.matchEndSent; i++) {
      this.update(1 / 60);
      this.drainEvents();
    }
    if (!this.matchEndSent) this.endMatchNow();
  }

  /** The performance-score winner (T1): deterministic, see `decideByScore`. */
  private scoreWinner(): 'player' | 'opponent' {
    const rec = (side: 'player' | 'opponent', c: Combatant): SideRecord => ({
      hpShare: this.teams ? this.teams.health(side) : c.hp / c.stats.maxHp,
      damageDealt: this.tally[side].damage,
      hitsLanded: this.tally[side].hits,
      knockdowns: this.tally[side].knockdowns,
      firstHitS: this.tally[side].firstHitS,
    });
    const r = decideByScore(rec('player', this.playerFighter.combatant), rec('opponent', this.dummyFighter.combatant));
    return r === 'a' ? 'player' : 'opponent';
  }

  /** Extra damage taken by both sides in overtime (1 outside it). */
  private overtimeFactor(): number {
    if (!this.overtimeOn) return 1;
    return 1 + TOURNAMENT_RULES.overtimeDamageRampPerS * (this.combatS - TOURNAMENT_RULES.regulationS);
  }

  /**
   * Settle a match early (the fight is left from Settings, owner 13/11/2026): whoever has more of
   * their health left wins; on a tie, `onTie` does (the side that stayed, when the player leaves
   * their own fight). Reported through `onMatchEnd` at once. The winner is the performance score
   * (T1): never a coin toss; `onTie` only settles a 3 vs 3 health tie.
   */
  endMatchNow(onTie: 'player' | 'opponent' = 'player'): void {
    if (!this.match || this.matchEndSent) return;
    let winner: 'player' | 'opponent';
    if (this.teams) {
      const ps = this.teams.health('player');
      const os = this.teams.health('opponent');
      winner = ps > os ? 'player' : ps < os ? 'opponent' : onTie;
    } else winner = this.scoreWinner();
    this.matchResult ??= { winner, atS: this.simTimeS, by: 'time' };
    this.matchEndSent = true;
    this.onMatchEnd?.(this.matchResult.winner);
  }

  /** Shared per-fighter step: attacks, movement by state, jump, landing. */
  private stepFighter(
    f: FighterEntity,
    stepS: number,
    moveIn: { x: number; y: number },
    jump: boolean,
    /** Stopping rate with no input (defaults to the fighter's own deceleration; the dummy settles slower). */
    idleDecel?: number,
  ): void {
    const body = f.body;
    if (!body) return;
    const c = f.combatant;
    // A firm landing squat (owner, 13/11/2026) only holds back new attacks and abilities for a moment; walking and jumping on are never delayed (owner, 10/12/2026).
    if (f.landHoldS > 0) f.landHoldS = Math.max(0, f.landHoldS - stepS);
    // In his jade bubble the monk stays where he is. Crystal Prison: both legs are held, so there is no walking and no jumping (he can still turn and fight).
    if (c.trapped || c.seated) {
      moveIn = { x: 0, y: 0 };
      jump = false;
      f.sprinting = false;
    }
    // Ink Serpent: wrapped, so no blows and no jumps (he can still walk and guard).
    if (c.bound) {
      jump = false;
      f.sprinting = false; // wrapped: walking only, no running
      f.combo.interrupt();
    }
    // What the feet stand on: the floor or the top of a piece of furniture.
    if (this.climbing) f.hop.floorM = this.climbing.floorFor(f);
    const air = f.airborne;
    // Nerve Lock (Dr. Puncture): a tap or heavy attack never gets going; this covers the player, the AI and minions alike.
    if (!c.canAct || c.netted) f.combo.interrupt();
    if (f.notice) {
      f.notice.leftS -= stepS;
      if (f.notice.leftS <= 0) f.notice = null;
    }
    this.abilities?.stepCaster(f, stepS);
    const cast = f.caster?.cast ?? null;

    // A frenzy buff plays the fighter's strikes faster (Hunting Frenzy: attack speed).
    const ev = f.combo.update(stepS * finalAttackSpeed(f.buff, berserkOf(f)) * f.combatant.pace, air);
    const attack = f.combo.attack;
    this.stepDoorway(f);
    const tuning = f.def.movement;
    const v = body.linvel();

    // A knocked-out body is no longer carried by the dash or leap it was in (a pouncer killed mid-leap ploughed on across the arena for its whole crumble).
    // Stunned and knocked-down bodies keep theirs: grabs and hauls drive them on purpose (owner, 18/12/2026).
    if (f.driveVelocity && c.isKo) {
      f.driveVelocity = null;
      f.abilityLift = 0;
    }
    let next: { x: number; y: number };
    f.moveIntent.x = 0;
    f.moveIntent.y = 0;
    if (f.driveVelocity) {
      next = f.driveVelocity; // dash or leap: the ability world moves the body
    } else if (c.trapped) {
      next = { x: 0, y: 0 }; // legs held in crystal: not even a shove moves him
    } else if (c.state === 'dodging') {
      // Fast off the mark, easing to a stop: speed falls linearly over the dodge, averaging
      // dodgeSpeedMps, so every dodge covers the same distance and ends without a slide.
      const speed = DEFENCE.dodgeSpeedMps * c.dodgeRate * 2 * (1 - c.dodgeProgress);
      next = { x: f.dodgeDir.x * speed, y: f.dodgeDir.y * speed };
    } else if (!c.canAct) {
      // Stunned, knocked down or KO: slide to a stop (further while flying from a heavy blow).
      // Whatever pushed him (a blow, a landing, an ability), he never slides faster than the one knock-back cap.
      const decel = f.knockFlightS > 0 ? KNOCK_FLIGHT_DECEL : SETTLE_DECEL;
      next = stepVelocity(v, { x: 0, y: 0 }, { maxSpeedMps: 0, accelMps2: 0, decelMps2: decel }, stepS);
      next = capKnockVelocity(next.x, next.y);
    } else {
      let move = moveIn;
      const factor = cast
        ? cast.def.moveFactor
        : c.state === 'guarding'
          ? 0.35
          : attack && !air
            ? attack.moveFactor
            : 1;
      move = { x: move.x * factor, y: move.y * factor };
      // Sonic Boom: held in the scream, it cannot walk toward the one screaming (it can still back away or sidestep).
      if (f.pinned) {
        f.pinned.leftS -= stepS;
        if (f.pinned.leftS <= 0) f.pinned = null;
        else {
          const toward = -(move.x * f.pinned.awayX + move.y * f.pinned.awayY);
          if (toward > 0) move = { x: move.x + f.pinned.awayX * toward, y: move.y + f.pinned.awayY * toward };
        }
      }
      // Feedback Pulse: the way they move wobbles for a moment (never a stun).
      if (c.disrupted) {
        const wob = Math.sin(this.simTimeS * 9) * 0.9;
        move = {
          x: move.x * Math.cos(wob) - move.y * Math.sin(wob),
          y: move.x * Math.sin(wob) + move.y * Math.cos(wob),
        };
      }
      f.moveIntent.x = move.x;
      f.moveIntent.y = move.y;
      const isIdle = move.x === 0 && move.y === 0;
      const decel =
        f.knockFlightS > 0 ? KNOCK_FLIGHT_DECEL : isIdle ? (idleDecel ?? tuning.decelMps2) : tuning.decelMps2;
      const stalkDelivery = this.abilities?.world.markOf(f.name);
      const stalking = stalkDelivery?.phase === 'stalk' && stalkDelivery.def.delivery.type === 'mark';
      const sprinting = f.sprinting && !stalking && !attack && !cast && c.state !== 'guarding' && (!air || f.airSprint);
      next = stepVelocity(
        v,
        move,
        {
          ...tuning,
          // Crouched and stalking, he creeps (Death Mark).
          maxSpeedMps:
            finalMaxSpeedMps(f.def, sprinting, f.buff, c.status) *
            (air ? (f.def.movement.jumpCarry ?? 1) : 1) *
            (stalking && stalkDelivery?.def.delivery.type === 'mark' ? stalkDelivery.def.delivery.moveFactor : 1),
          decelMps2: decel,
        },
        stepS,
      );
      if (f === this.playerFighter || this.humanOf(f) !== null || f.summon?.steered) {
        // Target lock (owner, 12/11/2026; the online second human gets it too): while an opponent is in sight the player always faces it,
        // whichever way they move (strafing, backing off). With nobody in sight, blinded, or the
        // opponent out of view, the fighter faces the way it moves.
        const lock = !cast && !this.targeting ? this.lockTarget(f) : null;
        if (lock) f.faceToward(lock.x - f.x, lock.y - f.y);
        else if (!attack && !cast && Math.hypot(moveIn.x, moveIn.y) > 0.1) f.faceToward(moveIn.x, moveIn.y);
      }
    }
    // A current (Ink Cyclone) drifts the body on top of its own movement, so walking or dodging out still works.
    if (f.current) {
      if (!c.isKo) next = { x: next.x + f.current.x, y: next.y + f.current.y };
      f.current = null;
    }
    body.setLinvel(next, true);

    // Parkour: a jump pressed just before landing is remembered and fires on touch-down (0.10 s buffer). A press that spends the double jump is not buffered.
    const parkour = this.course !== null && f === this.playerFighter;
    if (parkour) {
      const jb = stepJumpBuffer(
        f.jumpBufferS,
        jump && !(air && f.airJumpReady),
        canStartJump(f.hop) && c.canAct && !c.trapped && !c.bound && f.def.capabilities.canJump,
        stepS,
      );
      f.jumpBufferS = jb.bufferS;
      jump = jump || jb.fire;
    }
    if (jump && this.abilities?.world.seizedBy(f.name)) jump = false;
    if (f === this.playerFighter && this.abilities)
      this.abilities.freeFighter = this.noCooldowns && !this.match?.spectate ? f.name : null; // held: no jumping out of a grip
    if (jump && canStartJump(f.hop)) {
      // From the ground, or just after stepping off an edge (coyote time, B11).
      f.jumps++;
      f.airJumpReady = f.def.capabilities.canDoubleJump;
      // B11: a running jump keeps its sprint speed in the air (momentum), until landing.
      f.airSprint = f.sprinting && !attack && !cast && c.state !== 'guarding';
      this.characterSound(f, 'jump', 0.7);
    } else if (jump && air && f.airJumpReady) {
      // Double jump (capability): a second, slightly smaller push in the air.
      f.airJumpReady = false;
      f.jumps++;
      f.hop = { heightM: f.hop.heightM, verticalSpeedMps: tuning.jumpSpeedMps * 0.85 };
      this.characterSound(f, 'jump', 0.7);
    }
    if (parkour) {
      // Forgiving ledges: feet in the upper part of a platform's edge are vaulted up onto its top.
      const top = this.climbing?.vaultTop(f) ?? null;
      if (top !== null)
        f.hop = {
          ...f.hop,
          heightM: top,
          verticalSpeedMps: Math.max(f.hop.verticalSpeedMps, PARKOUR_MOVEMENT.ledgeVaultPopMps),
        };
    }
    f.hop = stepHop(f.hop, jump, tuning, stepS, parkour ? PARKOUR_MOVEMENT.fallGravityFactor : 1);
    this.climbing?.land(f, air);
    if (air && !f.airborne) {
      this.landingImpact(f);
      f.combo.landed();
      f.airJumpReady = false;
      f.airSprint = false;
      this.characterSound(f, 'land', 0.6);
    }

    if (ev.hit) {
      f.sweepHit.clear();
      this.resolveHit(f, ev.hit);
    } else if (ev.sweep) this.resolveHit(f, ev.sweep, true);
  }

  /**
   * A heavy landing (Bohemeth, owner 26/11/2026): coming down from a real height shoves everyone close away and staggers them for a
   * moment, with dust, a thud and a shake. No damage (his abilities carry the damage); the landing itself is a firm squat.
   */
  private landingImpact(f: FighterEntity): void {
    const li = f.def.landingImpact;
    if (!li || f.combatant.isKo) return;
    const dropM = f.fallPeakM - f.hop.heightM;
    if (dropM < li.minHeightM) return;
    const k = Math.min(1.4, dropM / (li.minHeightM * 2));
    for (const o of this.fighters) {
      if (o.team === f.team || o.combatant.isKo || !o.body || o.airborne) continue;
      const gap = Math.hypot(o.x - f.x, o.y - f.y);
      if (gap > li.radiusM + o.def.body.footRadiusM) continue;
      const near = 1 - 0.6 * Math.min(1, gap / li.radiusM);
      const away = gap > 1e-6 ? { x: (o.x - f.x) / gap, y: (o.y - f.y) / gap } : { x: 1, y: 0 };
      const push = li.knockbackMps * near * k * (1 - o.def.stats.knockbackResistance * 0.5);
      o.body.setLinvel({ x: away.x * push, y: away.y * push }, true);
      o.knockFlightS = Math.max(o.knockFlightS, 0.2);
      this.abilities?.hold(o.name, li.staggerS);
    }
    f.landDip = { depth: 1, ageS: 0 };
    f.landHoldS = Math.max(f.landHoldS, 0.22);
    this.shake.addTrauma(Math.min(0.7, 0.35 + dropM * 0.12));
    this.queueSound('wall-thud', 1.1);
    this.abilities?.emit({
      kind: 'impact',
      ability: 'landing',
      look: f.caster?.kit.a4.look,
      vfx: 'four-arm-smash',
      sfx: null,
      x: f.x,
      y: f.y,
      radiusM: li.radiusM,
    });
  }

  /**
   * Can the AI not walk here? Walls and furniture block it; a closed door does not: walking into one swings it open, so its doorway is a way through (it used to
   * seal every room of the House, and an AI whose foe stood in the next room just pounded the wall).
   */
  private navBlocked(at: { x: number; y: number }, leaping = false): boolean {
    const physics = this.physics;
    if (
      !physics ||
      physics.isFree(at, leaping ? LEAP_CLEARANCE_M : NAV_CLEARANCE_M, true, leaping ? 'leap' : undefined)
    )
      return false;
    for (const d of this.arena.doors ?? []) {
      // The door's own frame (a door can be turned): across its span, and a little either side of its leaf.
      const p = toBoxFrame(d, at.x, at.y);
      const alongY = d.y1 - d.y0 >= d.x1 - d.x0;
      const cx = (d.x0 + d.x1) / 2;
      const cy = (d.y0 + d.y1) / 2;
      const inSpan = alongY ? p.y >= d.y0 && p.y <= d.y1 : p.x >= d.x0 && p.x <= d.x1;
      const nearLine = alongY ? Math.abs(p.x - cx) <= 0.55 : Math.abs(p.y - cy) <= 0.55;
      if (inSpan && nearLine) return false;
    }
    return true;
  }

  /** Is a wall or door in the straight line between two fighters standing within close-combat range? */
  private wallBetween(a: FighterEntity, b: FighterEntity): boolean {
    if (!this.physics || Math.hypot(a.x - b.x, a.y - b.y) > WALL_BLOCKS_HITS_WITHIN_M) return false;
    // The arena's walls and doors only: an ability's own stone slab (Brock's ground line and wall) is passed through, the ray carries on past it.
    let from = { x: a.x, y: a.y };
    for (let guard = 0; guard < 8; guard++) {
      const hit = this.physics.castWorldRay(from, { x: b.x, y: b.y }, false);
      if (!hit) return false;
      if (!this.abilities?.isAbilitySolid(hit.body)) return true;
      const t = Math.min(1, hit.fraction + 0.02 / Math.max(0.05, Math.hypot(b.x - from.x, b.y - from.y)));
      from = { x: from.x + (b.x - from.x) * t, y: from.y + (b.y - from.y) * t };
      if (t >= 1) return false;
    }
    return false;
  }

  /**
   * The one hit path for melee and abilities (INV-5): combat rules, floating text,
   * parry, interruption, ultimate charge, burn, knockback, and the impact feel
   * (owner, 11/11/2026): white flash, contact sound, sparks along the blow,
   * attacker recoil, shake and hit-stop from the blow's impact profile.
   * `dir` scales the knockback velocity (melee uses facing plus a little sideways).
   * Returns true if the hit connected (anything but a dodge or an ignored hit).
   */
  private applyStrike(...args: Parameters<FightArenaScene['deliverStrike']>): boolean {
    const [attacker, target] = args;
    const world = this.abilities?.world;
    // A caster found out in his own illusion has faded: he and the fooled fighter cannot reach each other (TD-378).
    if (world?.veiled(attacker.name, target.name)) return false;
    // Prismor's crystal: whoever stands on the other side of it is out of reach of everything, both ways (owner, 26/12/2026).
    if (attacker !== target && world?.crystalWalls.parts(attacker, target)) return false;
    // A bodyguard steps into a close blow meant for the one it guards: the blow lands on its shields.
    const cover = args[2].melee && !args[2].unblockable ? this.summons.coverFor(target, attacker) : null;
    if (cover) {
      this.deliverStrike(attacker, cover, args[2]);
      return false;
    }
    const landed = this.deliverStrike(...args);
    if (landed) world?.identify(attacker.name, target.name);
    return landed;
  }

  private deliverStrike(
    attacker: FighterEntity,
    target: FighterEntity,
    s: {
      damage: number;
      heavy: boolean;
      knockbackMps: number;
      dir: { x: number; y: number };
      melee: boolean;
      burn?: Burn;
      impact: ImpactId;
      /** Breaks through any guard (the Punch Clash finisher). */
      unblockable?: boolean;
      /** A blow held by Time Stop, landing as time resumes: the target was frozen when it was struck, so no parry or counter catches it. */
      held?: boolean;
      /** Use this impact feel instead of the blow's profile (scaled finishers). */
      profile?: ImpactProfile;
      /** Punch or kick (picks the attacker's impact effect and sound). */
      category?: 'punch' | 'kick';
      /** The move's own contact sound (B18); absent = the Audio Profile's sound for its category. */
      sfx?: string;
      /** An effect on contact instead of the profile's default (Effects library id). */
      effect?: string | null;
      /** The target bounces off the floor. */
      groundBounce?: boolean;
      /** The target's body flashes this colour instead of the attacker's flash colour. */
      flashColour?: number;
      /** Stun the target this long if the blow lands unguarded (Crushing Strike). */
      stunS?: number;
      noFlinch?: boolean;
      electric?: boolean;
      interrupts?: boolean;
      /** Cannot be dodged (Sweet Kiss's burst). */
      sure?: boolean;
      /** A knockdown this blow causes ends face down (default: onto the back from the front, onto the face from behind). */
      fallFacing?: FallFacing;
    },
  ): boolean {
    if (!target.body || target.combatant.isKo) return false;
    // Nothing reaches through a wall (owner, 02/12/2026): a blow, bite, slash or blast between two fighters with a wall or door between them does not land,
    // whatever the wall looks like on screen (it fades to show who is behind it). Far shots are stopped by the walls themselves as they fly.
    if (attacker !== target && this.wallBetween(attacker, target)) return false;
    // The ultimate's heavier blows (Bohemeth): everything he lands knocks back harder while it lasts.
    if (attacker.buff?.knockbackFactor) s = { ...s, knockbackMps: s.knockbackMps * attacker.buff.knockbackFactor };
    // A boss's blows land heavier (BossTraits.knockbackDealt).
    const bossBlow = attacker.combatant.bossGuard;
    if (bossBlow) s = { ...s, knockbackMps: s.knockbackMps * bossBlow.knockbackDealt };
    // Time Stop: a blow on anything the stop holds is not applied; it is recorded and lands when time resumes.
    if (this.isFrozen(target)) {
      // A fighter held in time cannot guard, parry or turn to face the blow (planner §4.1, 05/12/2026): the held blow lands from front or behind.
      // A dodge already under way when time stopped still saves them (its invulnerability is part of the frozen state).
      this.stopQueue.push({ attacker, target, s: { ...s, unblockable: true, held: true } });
      this.stopHits.set(target.name, (this.stopHits.get(target.name) ?? 0) + 1);
      return true;
    }
    const t = target.body.translation();
    // A block only works when facing the attacker.
    // In front: the attacker is on the side the target faces (any direction in the 2.5D view).
    const fromFront = !s.unblockable && (attacker.x - t.x) * target.aim.x + (attacker.y - t.y) * target.aim.y > 0;
    // Summoned skeletons only hurt: no flinch, push, interruption or freeze (master plan B5).
    // Relentless Barrage (Goliath): while it runs nothing staggers, pushes or floors him (he still takes the damage).
    const staggers =
      attacker.def.capabilities.staggersTargets !== false &&
      !this.abilities?.world.isUnstoppable(target.name) &&
      // A boss is never stumbled, floored or cut short by an ordinary blow (it still takes the damage and a little push); a stun, lightning or a
      // counter blow still stops it, for a shorter time (BossTraits.stunTaken).
      !(target.combatant.bossGuard && !(s.electric || s.interrupts || (s.stunS ?? 0) > 0)) &&
      // Ability resistance: Titan's Charge shrugs off ordinary blows; lightning, a stun and a counter ability still stop it.
      !(this.abilities?.resistsOrdinaryBlows(target) && !(s.electric || s.interrupts || (s.stunS ?? 0) > 0));
    // Perfect Parry (Kenshiro): an attack from the front that connects while the stance is up is deflected and answered.
    const parryNow = s.held ? undefined : this.abilities?.world.parryOf(target.name);
    const catchSpec = parryNow?.def.delivery.type === 'parry' ? parryNow.def.delivery.catch : undefined;
    // Unbreakable Instinct (Goliath): only a physical melee punch from the front is caught; anything else in the window lands as normal.
    if (catchSpec && parryNow && s.melee && s.category === 'punch' && fromFront && !s.unblockable) {
      this.catchPunch(target, attacker, parryNow, s);
      return true;
    }
    // A parry that is `physicalOnly` (Kenshiro) deflects a melee blow that really connects, never a shot or other ability fire.
    const physicalOk = parryNow?.def.delivery.type !== 'parry' || !parryNow.def.delivery.physicalOnly || s.melee;
    const parry =
      catchSpec || !physicalOk
        ? undefined
        : fromFront ||
            (parryNow?.def.delivery.type === 'parry' && (parryNow.def.delivery.evade || parryNow.def.delivery.answer))
          ? parryNow
          : undefined;
    if (parry) {
      this.perfectParry(target, attacker, parry, s.damage);
      return true;
    }
    // A charged Death Mark triples the attacker's next landed blow (owner, 20/11/2026).
    const markFactor = this.abilities?.world.markFactor(attacker.name) ?? 1;
    const lostBefore = target.combatant.healthLost;
    const wasDown = target.combatant.state === 'knockdown';
    const alreadyDown = target.combatant.state === 'knockdown' || target.combatant.state === 'gettingUp'; // before this blow can knock him down
    // Mimic's animals: what each is good and bad at (`beast-traits.ts`).
    const behind = (attacker.x - t.x) * target.aim.x + (attacker.y - t.y) * target.aim.y <= 0;
    const going = target.body.linvel();
    const beast =
      beastDeals(attacker.buff?.trait, {
        hpShare: attacker.combatant.health / attacker.combatant.healthMax,
        onBackOrHelpless: behind || wasDown || target.combatant.state === 'stunned',
      }) *
      beastTakes(target.buff?.trait, {
        fromBehind: behind,
        heavy: s.heavy,
        moving: Math.hypot(going.x, going.y) > BEAST_MOVING_MPS,
        attacking: target.combo?.attack != null || !!this.abilities?.world.driving(target.name),
      });
    const result = target.combatant.receive(
      {
        baseDamage:
          s.damage *
            beast *
            markFactor *
            (this.match && !this.teams ? this.overtimeFactor() : 1) *
            (attacker.buff?.outgoingDamageFactor ?? 1) *
            (attacker.persona?.damageFactor ?? 1) +
          (s.damage > 0 ? (attacker.buff?.outgoingDamageBonus ?? 0) : 0),
        // Curse of Decay weakens everything the cursed fighter deals (owner, 12/11/2026).
        attackerPower: finalPower(attacker.def, attacker.combatant.status),
        heavy: s.heavy,
        fromFront,
        critRoll: this.rng(),
        staggers: staggers && !s.noFlinch,
        ...(s.sure ? { sure: true } : {}),
        // Which way he lies: a blow from the front puts him on his back, one from behind on his face, unless the blow says otherwise.
        fallFacing:
          s.fallFacing ?? ((attacker.x - t.x) * target.aim.x + (attacker.y - t.y) * target.aim.y > 0 ? 'up' : 'down'),
      },
      attacker.def.stats.critChance,
      attacker.def.stats.critMultiplier,
    );
    /** What this blow really took off him. */
    const lost = target.combatant.healthLost - lostBefore;
    // Who gets the credit if this is what finally floors the target (a minion's blow counts for whoever raised it): that fighter's finisher plays.
    if (lost > 0 && attacker !== target) target.lastDamager = attacker.summon?.owner ?? attacker;
    // Harmonic Shield: part of what the barrier soaked is thrown back at the attacker (damage only, no flinch).
    const reflected = target.combatant.takeBarrierReflect();
    if (reflected > 0 && !attacker.combatant.isKo) attacker.combatant.takeUnguardedDamage(reflected);
    // Rewind Time counts the hit points an enemy blow really removed from its caster (never the damage attempted, never his own).
    if (attacker !== target) this.abilities?.world.recordReceived(target.name, lost);
    // Hit Me If You Dare: count each blow that really hurt him (dodged and absorbed damage never counts).
    if (target.buff?.retaliation && attacker !== target && lost > 0) target.retaliationHits++;
    // Vomit Spill: a blow that really hurt him makes him spit acid back at whoever struck it (a minion's blow too).
    const spit = target.buff?.spitBack;
    if (spit && attacker !== target && !target.combatant.isKo && lost > 0 && target.spitGapS <= 0) {
      target.faceToward(attacker.x - target.x, attacker.y - target.y);
      target.spitGapS = spit.gapS;
      target.spitPoseS = spit.spitS;
      target.minionPose = 'vomit';
      this.acidCone(target, spit);
    }
    if (result.outcome === 'ignored') return false;
    // Mechanical Upgrade: his shoulder launchers took a share of that blow (they wear down; he is given the share back).
    if (!target.combatant.isKo && this.abilities) {
      const shared = this.abilities.world.launcherShare(target.name, lost);
      if (shared > 0) target.combatant.heal(shared);
    }
    this.tallyHit(attacker, target, lost, wasDown, result.outcome);
    // Magix's rabbit going off is not a knock-out: no "KO!" pops up over it.
    if (!(result.outcome === 'ko' && target.summon?.rabbit))
      this.events.push({
        kind: result.outcome,
        target: target.name,
        x: t.x,
        y: t.y - headTop(target),
        amount: result.damage,
      });

    if (result.outcome === 'dodged') return false;
    this.abilities?.noteLanded(attacker);
    // Fiery Fists: a flare of fire where a punch lands.
    if (attacker.buff?.fireFists && attacker.caster)
      this.abilities?.emit({
        kind: 'impact',
        ability: 'berserkerAwakening',
        look: attacker.caster.kit.ult.look,
        vfx: 'fiery-fists',
        sfx: 'fire-fists-hit',
        x: t.x,
        y: t.y,
        radiusM: 1.1,
      });
    const guarded = result.outcome === 'blocked' || result.outcome === 'parried';
    // A crystal weapon in his hands shatters the moment a blow gets through (a guard that held is not a hit).
    if (!guarded && this.abilities) {
      // Being hit breaks a stalk; a landed blow spends a charged mark.
      this.abilities.world.cancelStalk(target.name, this.abilities);
      // One blow that gets through ends Vesper's bat form (TD-184).
      if (target.buff?.batForm) {
        this.abilities.buff(target.name, null);
      }
      if (markFactor > 1) this.abilities.world.consumeMark(attacker.name, this.abilities);
    }
    if (guarded)
      target.shieldS = SHIELD_FLARE_S; // the guard flares where it took the blow (PRS-5)
    else {
      // Combo counter (PRS-4): landed hits close together chain; the second and later call out.
      attacker.comboCount = this.simTimeS - attacker.lastLandS <= COMBO_WINDOW_S ? attacker.comboCount + 1 : 1;
      attacker.lastLandS = this.simTimeS;
      if (attacker.comboCount >= 2) {
        this.events.push({
          kind: 'combo',
          target: target.name,
          x: t.x,
          y: t.y - headTop(target) - 0.45,
          amount: attacker.comboCount,
        });
      }
    }
    const profile = s.profile ?? (guarded ? IMPACTS.blocked : IMPACTS[s.impact]);
    this.impactFeel(attacker, target, s, profile, result.outcome, guarded);
    if (s.groundBounce && !guarded && target.combatant.state !== 'ko') {
      target.hop = { heightM: Math.max(0.02, target.hop.heightM), verticalSpeedMps: 3.6 }; // bounced off the floor
    }
    if (s.melee) this.clashes.contact(attacker, target, this.simTimeS); // a sustained exchange becomes a Punch Clash

    if (result.outcome === 'parried') {
      if (s.melee) {
        attacker.combatant.stun(result.attackerStunS);
        attacker.combo.interrupt();
        this.abilities?.interrupt(attacker, false);
      }
      this.shake.addTrauma(0.25);
      this.hitstopS = HITSTOP_HEAVY_S;
      return true;
    }

    // Voltar's electric stun progression (spec 5.6): only actual electrical damage dealt counts, one roll per valid hit.
    if (
      s.electric &&
      (result.outcome === 'hit' || result.outcome === 'crit' || result.outcome === 'ko') &&
      result.damage > 0
    )
      this.electricProgress(attacker, target, result.damage);
    // Damage dealt and taken fills the ultimate meters (OQ-04: charge meter).
    attacker.caster?.onDamage(result.damage, 0);
    target.caster?.onDamage(0, result.damage);
    // Ground Cannons: a landed hit on Brock collapses the rocks still waiting to fire (owner, 14/12/2026).
    if (result.damage > 0 && !guarded) this.abilities?.world.stone.collapseRocks(target.name);
    if (result.outcome !== 'blocked' && (staggers || result.outcome === 'ko')) {
      target.combo.interrupt();
      this.abilities?.interrupt(target, result.outcome === 'ko');
      if (s.burn && result.outcome !== 'ko') target.combatant.ignite(s.burn.dps, s.burn.durationS);
      if (s.stunS && result.outcome !== 'ko') target.combatant.stun(s.stunS);
    }

    // Unshakable Stance: most of every push is absorbed.
    // One cap for every blow (owner, 15/12/2026): nobody is thrown across the map, and a blow on a fighter who is already down shoves him only a little.
    // A boss is pushed by every blow, but only a share of it (BossTraits.knockbackTaken).
    const bossPush = target.combatant.bossGuard?.knockbackTaken;
    const pushes = staggers || (bossPush !== undefined && bossPush > 0 && !guarded);
    const speed = pushes
      ? Math.min(
          KNOCKBACK.maxSpeedMps,
          s.knockbackMps *
            result.knockbackScale *
            (bossPush ?? 1) *
            (1 - (target.buff?.unshakable?.knockbackResist ?? 0)) *
            (target.buff?.knockbackTaken ?? 1) *
            (alreadyDown ? KNOCKBACK.downedScale : 1),
        )
      : 0;
    if (target.combatant.trapped && result.outcome !== 'ko') return true; // held in crystal: no knock-back
    if (!pushes && result.outcome !== 'ko') return true; // no push: leave the target's own movement alone
    target.body.setLinvel({ x: s.dir.x * speed, y: s.dir.y * speed }, true);
    target.knockFlightS = speed >= HEAVY_KNOCKBACK_MPS ? KNOCK_FLIGHT_S : 0;
    target.wallSlammed = false; // a new flight may chip a wall again
    if (result.outcome === 'ko') {
      // Finished off by fire: the body burns away to ash (owner, 11/11/2026).
      if (s.impact === 'fire' || s.impact === 'fire-heavy' || s.burn) target.koByFire = true;
      this.hitstopS = Math.max(this.hitstopS, HITSTOP_KO_S); // a longer, cinematic freeze on the final blow
      this.shake.addTrauma(0.7);
      this.shake.punch(0.08);
    }
    return true;
  }

  /**
   * Spec 5.6: electrical damage dealt raises the attacker's stage (1..5, every `damagePerStage`); each valid hit makes ONE check against the
   * stage's chance to stun the target, which then cannot be stunned this way again for `chainImmunityS`.
   */
  private electricProgress(attacker: FighterEntity, target: FighterEntity, dealt: number): void {
    const ac = attacker.combatant;
    ac.electricDamage += dealt;
    if (target.combatant.isKo || target.combatant.electricImmuneS > 0) return;
    if (this.rng() < electricStage(ac.electricDamage).chance) {
      this.paralyse(target, ELECTRIC_STUN.stunS);
      target.combatant.electricImmuneS = ELECTRIC_STUN.chainImmunityS;
    }
  }

  /**
   * Paralysis (owner, 02/12/2026): it cuts the target's attack short midway, it does not merely stop a new one. A normal attack or ability that is under
   * way (wind-up, strike, dash, burst...) is cancelled; an ultimate that has begun is not (it keeps its own rules).
   */
  private paralyse(t: FighterEntity, durationS: number): void {
    const casting = t.caster?.cast?.def.slot === 'ult' || this.abilities?.world.drivingDef(t.name)?.slot === 'ult';
    t.combo.interrupt();
    t.scriptedAttack = null;
    if (!casting && this.abilities) {
      t.caster?.interrupt(true);
      this.abilities.world.cancel(t.name, this.abilities);
    }
    t.combatant.stun(durationS);
  }

  /** Record a landed blow for the fallback score (T1). */
  private tallyHit(
    attacker: FighterEntity,
    target: FighterEntity,
    lost: number,
    wasDown: boolean,
    outcome: HitOutcome,
  ): void {
    if (!this.match || outcome === 'dodged' || outcome === 'blocked' || outcome === 'parried') return;
    const side = attacker === this.playerFighter ? 'player' : attacker === this.dummyFighter ? 'opponent' : null;
    if (!side) return;
    const t = this.tally[side];
    t.damage += lost;
    t.hits++;
    t.firstHitS ??= this.combatS;
    if (!wasDown && target.combatant.state === 'knockdown') t.knockdowns++;
  }

  /** Flash, sound, sparks, recoil, shake and hit-stop for one contact. */
  private impactFeel(
    attacker: FighterEntity,
    target: FighterEntity,
    s: {
      dir: { x: number; y: number };
      melee: boolean;
      heavy: boolean;
      category?: 'punch' | 'kick';
      sfx?: string;
      effect?: string | null;
      flashColour?: number;
      noFlinch?: boolean;
    },
    profile: ImpactProfile,
    outcome: HitOutcome,
    guarded: boolean,
  ): void {
    const len = Math.hypot(s.dir.x, s.dir.y) || 1;
    const dir = { x: s.dir.x / len, y: s.dir.y / len };
    const fx = attacker.def.effects;
    if (!guarded) {
      // A magic attack flashes the body white a little longer, so the hit reads clearly (owner, 11/11/2026).
      target.flashS = Math.max(
        target.flashS,
        s.flashColour !== undefined ? Math.max(profile.flashS, 0.12) : profile.flashS,
      );
      target.flashColour = s.flashColour ?? colourOf(fx.flashColour);
      target.flashPeak = target.sinceFlashS < STEADY_FLASH_S ? 0.35 : 1;
      target.sinceFlashS = 0;
    }
    // A skeleton's blow neither freezes the fight nor shakes the screen (B5: no hit-reaction loops).
    if (attacker.def.capabilities.staggersTargets !== false) {
      // A no-flinch hit (a machine-gun round) never freezes the fight: a freeze per bullet slows the whole barrage and its target to a crawl.
      // A boss's blows land with more weight (BossTraits.impactScale).
      const weight = attacker.combatant.bossGuard ? BOSS_TRAITS.impactScale : 1;
      if (!s.noFlinch) this.hitstopS = Math.max(this.hitstopS, profile.hitstopS * fx.hitstopScale * weight);
      // In a crowded fight a tap or heavy attack never moves the camera (their sparks, flash and recoil stay).
      if (!(this.shake.calm && s.melee)) this.shake.addTrauma(profile.shake * fx.shakeScale * weight);
    }
    // The look of the contact comes from the attacker's Effects Profile (TD-039).
    const effectId = guarded
      ? fx.blockImpact
      : (s.effect ?? (s.heavy ? fx.heavyImpact : s.category === 'kick' ? fx.kickImpact : fx.punchImpact));
    const elemental = attacker.def.capabilities.usesElementalEffects;
    const effect = EFFECTS[effectId] ?? EFFECTS['impact-light']!;
    this.pushEffect(target.x - dir.x * 0.2, target.y, dir, elemental ? effect : withoutElements(effect));
    // Ability hits already play their own impact sound from the ability's hooks.
    if (s.melee) {
      const key: AudioKey =
        outcome === 'parried'
          ? 'parry'
          : guarded
            ? 'block'
            : s.category === 'kick'
              ? s.heavy
                ? 'heavyKick'
                : 'lightKick'
              : s.heavy
                ? 'heavyPunch'
                : 'lightPunch';
      if (s.sfx && !guarded && outcome !== 'parried') this.queueSound(s.sfx);
      else this.characterSound(guarded ? target : attacker, key);
    }
    if (outcome === 'ko' && !target.summon?.rabbit) this.characterSound(target, 'defeat');
    if (s.melee && profile.recoilMps > 0 && attacker.body) {
      // The striker bounces back a little off the contact.
      const v = attacker.body.linvel();
      attacker.body.setLinvel({ x: v.x - dir.x * profile.recoilMps, y: v.y - dir.y * profile.recoilMps }, true);
      attacker.recoilS = RECOIL_BOUNCE_S;
    }
  }

  /**
   * A knocked-back fighter slammed into a wall (its speed collapsed this step):
   * it bounces off (capability canWallBounce) or stops dead, with a thud.
   */
  private wallImpact(f: FighterEntity, before: { x: number; y: number }): void {
    const body = f.body;
    if (!body) return;
    const speed = Math.hypot(before.x, before.y);
    const after = body.linvel();
    if (speed < 3 || Math.hypot(after.x, after.y) > speed * 0.4) return;
    const dir = { x: before.x / speed, y: before.y / speed };
    const ahead = {
      x: f.x + dir.x * (f.def.body.footRadiusM + 0.25),
      y: f.y + dir.y * (f.def.body.footRadiusM + 0.25),
    };
    if (!this.physics?.castWorldRay({ x: f.x, y: f.y }, ahead)) return; // stopped by something else (a fighter)
    if (f.def.capabilities.canWallBounce) {
      body.setLinvel({ x: -before.x * 0.45, y: -before.y * 0.45 }, true);
      f.knockFlightS = Math.max(f.knockFlightS, 0.3);
    } else {
      body.setLinvel({ x: 0, y: 0 }, true);
      f.knockFlightS = 0;
    }
    this.characterSound(f, 'wallImpact', Math.min(1.4, speed / 7));
    this.shake.addTrauma(Math.min(0.5, speed / 20));
    f.flashS = Math.max(f.flashS, 0.06);
    this.pushEffect(ahead.x, ahead.y, { x: -dir.x, y: -dir.y }, 'impact-heavy', 0.7);
    this.wallHits++;
  }

  /** Spawn a library effect (sparks, embers, ring, scorch) at a contact point. */
  private pushEffect(
    x: number,
    y: number,
    dir: { x: number; y: number },
    effectId: string | EffectDef,
    scale = 1,
  ): void {
    const e = typeof effectId === 'string' ? EFFECTS[effectId] : effectId;
    if (!e) return;
    this.impacts.push({
      x,
      y,
      dir,
      sparks: Math.round((e.sparks?.count ?? 0) * scale),
      speedMps: e.sparks?.speedMps ?? 5,
      colour: e.sparks?.colour ?? e.ring?.colour ?? 0xffffff,
      burstM: (e.ring?.sizeM ?? 0.3) * Math.sqrt(scale),
      embers: e.embers ? Math.round(e.embers * scale) : undefined,
      scorchM: e.scorchM,
      shards: e.shards,
      splash: e.splash,
      mist: e.mist,
    });
  }

  /** Play one of a fighter's sounds for an event (its Audio Profile; variations picked at random). */
  private characterSound(f: FighterEntity, key: AudioKey, gain = 1): void {
    const list = f.def.audio[key];
    if (!list || list.length === 0) return;
    this.queueSound(list[Math.floor(this.fxRng() * list.length)]!, gain);
  }

  /** The cast each fighter's charge-up sound was last played for. */
  private readonly chargeHeard = new Map<string, unknown>();

  private queueSound(id: string, gain = 1): void {
    this.sounds.push({ id, gain });
    if (this.sounds.length > 48) this.sounds.shift();
  }

  /** Sounds to play now (melee contacts, clash beats, KOs, dusting and ability hooks), oldest first. */
  drainSoundCues(): { id: string; gain: number }[] {
    const ability = (this.abilities?.drainSounds() ?? []).map((id) => ({ id, gain: 1 }));
    return [...this.sounds.splice(0, this.sounds.length), ...ability];
  }

  /** Sound ids to play now (tests). */
  drainSounds(): string[] {
    return this.drainSoundCues().map((c) => c.id);
  }

  /** The Punch Clash HUD: live power and timer, and the result banner. */
  get clashHud(): { state: ClashHudState | null; banner: ClashBanner | null } {
    return { state: this.clashes.hud(), banner: this.clashes.banner };
  }

  /** Start a Punch Clash now (Practice option and tests). */
  startClash(): void {
    this.clashes.start();
  }

  /** Burn damage shows as small floating numbers, at most twice a second; it also charges the ultimate. */
  private showBurn(f: FighterEntity, damage: number): void {
    f.caster?.onDamage(0, damage);
    f.burnShown += damage;
    if (f.burnShown < 1 || f.burnTextS > 0) return;
    this.events.push({ kind: 'burn', target: f.name, x: f.x, y: f.y - headTop(f), amount: Math.round(f.burnShown) });
    f.burnShown = 0;
    f.burnTextS = 0.5;
  }

  /** What the other side has set going that hurts `f` to stand in or cross: warning rings, clouds, mines, beams and shots. */
  private hazardsAgainst(f: FighterEntity): Hazard[] {
    const world = this.abilities?.world;
    if (!world) return [];
    const foe = (casterId: string): boolean => {
      const c = this.fighterByName(casterId);
      return c !== undefined && c.team !== f.team;
    };
    const out: Hazard[] = [];
    // A pylon's laser once its line has stopped turning, and while it burns.
    for (const py of world.pylons.pylons) {
      if (!foe(py.casterId) || py.laser === 'idle' || (py.laser === 'aim' && !py.locked)) continue;
      out.push({
        kind: 'laser',
        x: py.x,
        y: py.y,
        radiusM: py.spec.widthM / 2,
        leftS: py.laser === 'aim' ? Math.max(0, py.spec.telegraphS - py.laserS) : 0,
        toX: py.endX,
        toY: py.endY,
      });
    }
    for (const t of world.telegraphs)
      if (foe(t.casterId))
        out.push({ kind: 'zone', x: t.x, y: t.y, radiusM: t.radiusM, leftS: Math.max(0, t.durationS - t.ageS) });
    // Rings that catch whoever is still inside when they close: Necro's death symbol, and Hexon's grave chains and eclipse.
    for (const s of world.seals.list)
      if (foe(s.casterId) && s.phase === 'charge')
        out.push({ kind: 'zone', x: s.x, y: s.y, radiusM: s.radiusM, leftS: Math.max(0, s.dur - s.t) });
    for (const w of world.witch.list)
      if (foe(w.casterId) && (w.phase === 'burrow' || w.phase === 'warn'))
        out.push({ kind: 'zone', x: w.x, y: w.y, radiusM: w.radiusM, leftS: Math.max(0, w.dur - w.t) });
    for (const c of world.clouds) {
      if (!foe(c.casterId)) continue;
      if (c.mine)
        out.push({ kind: 'mine', x: c.x, y: c.y, radiusM: c.mine.triggerRadiusM, leftS: Number.POSITIVE_INFINITY });
      else
        out.push({ kind: c.fog ? 'fog' : 'zone', x: c.x, y: c.y, radiusM: c.radiusM, leftS: Number.POSITIVE_INFINITY });
    }
    for (const b of world.beams) {
      const d = b.def.delivery;
      if (foe(b.casterId) && d.type === 'beam')
        out.push({ kind: 'beam', x: b.from.x, y: b.from.y, radiusM: d.widthM / 2, leftS: 0, toX: b.to.x, toY: b.to.y });
    }
    for (const p of world.projectiles) {
      const d = p.def.delivery;
      if (foe(p.casterId) && d.type === 'projectile')
        out.push({
          kind: 'shot',
          x: p.x,
          y: p.y,
          radiusM: d.radiusM,
          leftS: 0,
          toX: p.x + p.dir.x * 7,
          toY: p.y + p.dir.y * 7,
        });
    }
    return out;
  }

  /** The nearest standing pylon of any enemy. */
  private nearestEnemyPylon(f: FighterEntity): Pylon | null {
    const pylons = this.abilities?.world.pylons;
    if (!pylons || pylons.pylons.length === 0) return null;
    let best: Pylon | null = null;
    for (const o of this.fighters) {
      if (o.team === f.team) continue;
      const py = pylons.nearestStanding(o.name, f);
      if (py && (!best || Math.hypot(py.x - f.x, py.y - f.y) < Math.hypot(best.x - f.x, best.y - f.y))) best = py;
    }
    return best;
  }

  /** Where each AI last found shelter from a charged shot, and when it looked. */
  private readonly aiCover = new Map<string, { spot: { x: number; y: number } | null; atS: number }>();

  /** The nearest enemy charging an aimed shot (Siege Protocol), with what `f` can do about it. */
  private chargedShotAgainst(f: FighterEntity): BrainView['chargedShot'] {
    const physics = this.physics;
    if (!physics) return null;
    let from: FighterEntity | null = null;
    let leftS = 0;
    let halfM = 0;
    for (const o of this.fighters) {
      if (o.team === f.team || o.combatant.isKo) continue;
      const cast = o.caster?.cast;
      const d = cast?.def.delivery;
      if (cast?.phase !== 'windup' || d?.type !== 'projectile' || !d.chargeAim) continue;
      if (from && Math.hypot(o.x - f.x, o.y - f.y) >= Math.hypot(from.x - f.x, from.y - f.y)) continue;
      from = o;
      leftS = Math.max(0, cast.def.castS - cast.t);
      halfM = d.radiusM * 0.7;
    }
    if (!from) {
      this.aiCover.delete(f.name);
      return null;
    }
    const foe = from;
    // Shielded: the whole width of the shot is stopped before it gets there.
    const shielded = (at: { x: number; y: number }): boolean => {
      const l = Math.hypot(at.x - foe.x, at.y - foe.y) || 1;
      const nx = -(at.y - foe.y) / l;
      const ny = (at.x - foe.x) / l;
      return [-halfM, 0, halfM].every(
        (k) =>
          physics.castWorldRay(
            { x: foe.x + nx * k, y: foe.y + ny * k },
            { x: at.x + nx * k, y: at.y + ny * k },
            true,
            true,
          ) !== null,
      );
    };
    const covered = shielded(f);
    let memo = this.aiCover.get(f.name);
    if (!covered && (!memo || (memo.spot ? !shielded(memo.spot) : this.simTimeS - memo.atS > 0.25))) {
      memo = { spot: this.findCover(f, shielded), atS: this.simTimeS };
      this.aiCover.set(f.name, memo);
    }
    return {
      x: foe.x,
      y: foe.y,
      leftS,
      speedMps: f.def.movement.maxSpeedMps * SPRINT.speedFactor,
      covered,
      coverSpot: covered ? null : (memo?.spot ?? null),
    };
  }

  /** The closest shielded spot that can be run to in a straight line, searching outward in rings. */
  private findCover(
    f: FighterEntity,
    shielded: (at: { x: number; y: number }) => boolean,
  ): { x: number; y: number } | null {
    const physics = this.physics!;
    for (const r of [0.8, 1.6, 2.5, 3.5, 4.5, 6]) {
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        const at = { x: f.x + Math.cos(a) * r, y: f.y + Math.sin(a) * r };
        if (!physics.isFree(at, f.def.body.footRadiusM)) continue;
        if (physics.castWorldRay(f, at, true) !== null || !shielded(at)) continue;
        return at;
      }
    }
    return null;
  }

  /** Every other enemy on its feet: in a team fight any of them can break a wind-up. */
  private otherFoesOf(f: FighterEntity, target: FighterEntity): { x: number; y: number; attacking: boolean }[] {
    const out: { x: number; y: number; attacking: boolean }[] = [];
    for (const o of this.fighters) {
      if (o === target || o.team === f.team || o.combatant.isKo || !o.combatant.canAct || this.isFrozen(o)) continue;
      out.push({ x: o.x, y: o.y, attacking: o.combo.attack !== null });
    }
    return out;
  }

  /** Is this fighter pouring a beam, firing a stream or winding up an ability a hit breaks (so hitting it stops the ability)? */
  private foeChannelling(p: FighterEntity): boolean {
    if (p.combatant.isKo) return false;
    const cast = p.caster?.cast;
    if (cast && isChannelled(cast.def)) return true;
    const w = this.abilities?.world;
    return Boolean(w && (w.beams.some((b) => b.casterId === p.name) || w.streamFiring(p.name)));
  }

  /** The opponent's cast under way, as a player can see it: how far it reaches and whether it is the ultimate. */
  private foeCastOf(p: FighterEntity): BrainView['foeCast'] {
    const cast = p.caster?.cast;
    if (!cast || this.isFrozen(p)) return null; // a frozen caster's wind-up is not going anywhere
    const d = cast.def.delivery;
    const reach =
      d.type === 'nova' ? d.radiusM + (d.atTarget ? cast.def.aimRangeM : 0) : Math.max(2.5, cast.def.aimRangeM);
    return {
      reachM: reach,
      ult: cast.def.slot === 'ult',
      id: cast.def.id,
      cooldownS: cast.def.cooldownS,
      area: d.type === 'nova',
    };
  }

  /** Where the AI closes to for its ordinary blows: the distance they really touch at (HD), 10 % inside it so they land. */
  private aiMeleeReachM(f: FighterEntity): number {
    // The Sovereign's longsword reaches further than his dual swords or hands: he closes to where it really touches.
    const moves = f.heldWeapon === 'longsword' ? CRYSTAL_LONGSWORD_MOVESET.moves : f.def.moves;
    return touchReachM(Object.values(moves), f.def.body.footRadiusM) * 0.9;
  }

  /** An attack reached its active window: check its hit capsule against other fighters and doors. */
  /** AI fighters currently going for their foe's generator rather than the foe. */
  private readonly aiOnGenerator = new Set<string>();
  /** AI fighters currently going for their foe's Laser Pylon rather than the foe. */
  private readonly aiOnPylon = new Set<string>();

  /** Neck or shoulder anchor that follows the body when it falls (wire plug, back launcher). */
  private bodyAnchor(f: FighterEntity, h: number): { neckDx: number; neckZ: number; rot: number } {
    return tiltedPoint(f, h);
  }

  /**
   * A blow thrown through a portal (Riftwalker's Doorway strike): the spot is taken as the attack begins (the opponent ahead within reach, in sight),
   * the portal opens beside it, and the fist comes out there however the opponent has moved since. Breaking the attack off shuts it.
   */
  private stepDoorway(f: FighterEntity): void {
    const a = f.combo.attack;
    const rift = this.abilities?.world.rift;
    if (!a?.portalM || !f.body) {
      if (f.portalSpot) rift?.closeJab(f.name);
      f.portalSpot = null;
      return;
    }
    const total = attackDuration(a);
    if (f.portalSpot || f.combo.progress * total >= a.windupS) return;
    const from = f.body.translation();
    let spot = { x: from.x + f.aim.x * a.portalM * 0.6, y: from.y + f.aim.y * a.portalM * 0.6 };
    let best = a.portalM;
    const blind = f.combatant.blindLeftS > 0;
    for (const o of this.fighters) {
      if (blind || o.team === f.team || !o.body || o.combatant.isKo) continue;
      const at = o.body.translation();
      const d = Math.hypot(at.x - from.x, at.y - from.y);
      const ahead = ((at.x - from.x) * f.aim.x + (at.y - from.y) * f.aim.y) / (d || 1);
      if (d <= best && ahead > 0.3) {
        best = d;
        spot = { x: at.x, y: at.y };
      }
    }
    const wall = this.abilities?.blocked(from, spot, true) ?? null;
    if (wall !== null) spot = { x: from.x + (spot.x - from.x) * wall, y: from.y + (spot.y - from.y) * wall };
    f.portalSpot = spot;
    rift?.openJab(f.name, from, spot, a.windupS, total);
  }

  private resolveHit(attacker: FighterEntity, blow: AttackDef, again = false): void {
    // Lucky Hat's range boost lengthens the reach of his blows while it lasts.
    const ranged = attacker.buff?.rangeFactor ? { ...blow, reachM: blow.reachM * attacker.buff.rangeFactor } : blow;
    const body = attacker.body;
    if (!body) return;
    const p = body.translation();
    // A portal blow counts only where its fist comes out, and knocks away from the caster.
    const spot = blow.portalM ? attacker.portalSpot : null;
    const a = spot ? { ...ranged, contact: true } : ranged;
    const away = spot ? Math.hypot(spot.x - p.x, spot.y - p.y) || 1 : 1;
    const dir = spot
      ? { x: (spot.x - p.x) / away, y: (spot.y - p.y) / away }
      : { x: attacker.aim.x, y: attacker.aim.y };
    const capsule = spot
      ? { ax: spot.x, ay: spot.y, bx: spot.x, by: spot.y, radius: a.hitRadiusM }
      : hitCapsule(p, dir, a);
    // A blow can knock an enemy boomerang out of the air (owner, 21/12/2026: it does not come back then).
    if (!again && this.abilities)
      this.abilities.world.interceptShots(
        attacker.name,
        { x: p.x + dir.x * a.reachM * 0.6, y: p.y + dir.y * a.reachM * 0.6 },
        a.reachM * 0.6,
        this.abilities,
      );
    // A contact move reaches walls, doors and furniture only with its fist, as it reaches bodies.
    const box = blowBox(capsule, a);
    let connected = false;
    let hitFighter = false; // fighter contacts shake through their impact profile
    let reachedFighter = false; // the blow reached someone (even if blocked or dodged): not a miss

    if (a.jet && !again)
      this.abilities?.emit({
        kind: 'release',
        ability: 'tideJet',
        vfx: 'water-jet',
        sfx: 'cannon-splash',
        x: p.x + dir.x * 0.5,
        y: p.y + dir.y * 0.5,
        radiusM: a.reachM,
        dirX: dir.x,
        dirY: dir.y,
      });
    if (a.lungeMps > 0 && !again) {
      const v = body.linvel();
      body.setLinvel({ x: v.x + dir.x * a.lungeMps, y: v.y + dir.y * a.lungeMps }, true);
    }

    // An enemy's blow dispels any false image it touches, and stuns the striker (TD-381).
    for (const ill of this.abilities?.world.illusions ?? []) {
      const caster = this.fighters.find((f) => f.name === ill.casterId);
      if (!caster || !this.fooledBy(ill, attacker)) continue;
      for (const d of [...ill.figures]) {
        if (d.goneS !== null || !blowTouches(capsule, a, d.x, d.y, caster.def.body.footRadiusM)) continue;
        this.abilities?.world.strikeImage(ill, d.id, attacker.name);
        reachedFighter = true;
      }
    }

    // Nor do Zanei's feint, clones or wraiths outlast an enemy's blow.
    const shades = this.abilities?.world.shades;
    if (shades && shades.list.length > 0)
      for (const s of [...shades.targets(this.abilities!.fighters())]) {
        if (s.team === attacker.team || !blowTouches(capsule, a, s.x, s.y, s.radiusM)) continue;
        const shade = parseShadeId(s.id);
        if (shade) shades.strike(shade.k, attacker.name, this.abilities!);
        reachedFighter = true;
      }

    for (const target of this.fighters) {
      if (target.team === attacker.team || !target.body || target.combatant.isKo) continue;
      if (again && attacker.sweepHit.has(target.name)) continue; // a swing hits each target once
      const t = target.body.translation();
      if (!blowTouches(capsule, a, t.x, t.y, target.def.body.footRadiusM)) continue;
      reachedFighter = true;
      // Knocked back along the blow, nudged a little toward where the target actually stands.
      const tx = t.x - p.x;
      const ty = t.y - p.y;
      const tl = Math.hypot(tx, ty) || 1;
      const kx = dir.x * 0.75 + (tx / tl) * 0.25;
      const ky = dir.y * 0.75 + (ty / tl) * 0.25;
      const kl = Math.hypot(kx, ky) || 1;
      // A frenzy buff (Hunting Frenzy, owner 12/11/2026) sharpens the knife.
      const frenzy = attacker.buff;
      // A buff may set what a tap or heavy attack does outright: read fresh for each blow, so it cannot stack and ends with the buff.
      const set = a.heavy ? frenzy?.heavyDamage : frenzy?.tapDamage;
      const strike = {
        damage:
          (set ?? a.damage) * finalMeleeDamageFactor(frenzy, berserkOf(attacker)) * exploitFactor(attacker, target),
        heavy: a.heavy,
        knockbackMps: a.knockbackSpeedMps,
        melee: true,
        impact: a.impact,
        category: a.category,
        effect: a.effect,
        sfx: a.sfx ?? undefined,
        groundBounce: a.groundBounce,
        burn: a.burn ?? undefined,
      };
      if (this.applyStrike(attacker, target, { ...strike, dir: { x: kx / kl, y: ky / kl } })) {
        connected = true;
        hitFighter = true;
        if (attacker.summon?.spear) this.summons.poked(attacker, target);
        if (a.sweep) attacker.sweepHit.add(target.name);
        if (frenzy?.meleeBleed || a.bleed)
          target.combatant.bleed(a.bleedDps ?? frenzy?.meleeBleedDps ?? 0, frenzy?.meleeBleedS);
        if (a.poison) target.combatant.poison(a.poison);
        if (a.paralyse && !target.combatant.isKo && this.rng() < a.paralyse.chance)
          this.paralyse(target, a.paralyse.durationS);
        if (a.infection)
          target.combatant.infect(a.infection.durationS, a.infection.attackFactor, a.infection.defenceFactor);
      }
    }

    // A later look along a sweeping blow only looks for fighters it has newly reached; the rest was settled by the first.
    if (again) {
      if (hitFighter) {
        attacker.hits++;
        this.shake.punch(a.zoomPunch);
      }
      return;
    }

    // Kurojin's serpent and bull have finite health: a blow that reaches one hurts it, and a defeated creature's attack ends with it (spec 5.5).
    if (this.abilities) {
      for (const cr of this.abilities.world.ink.creatures()) {
        const owner = this.fighters.find((o) => o.name === cr.casterId);
        if (!owner || owner.team === attacker.team) continue;
        if (!blowTouches(capsule, a, cr.x, cr.y, cr.radiusM)) continue;
        connected = true;
        this.abilities.world.ink.hurtCreature(cr.id, a.damage * attacker.def.stats.power, this.abilities);
        this.queueSound('impact-light', 0.6);
      }
    }

    // Kurojin's serpent and bull have finite health: a blow that reaches one hurts it, and a defeated creature's attack ends with it (spec 5.5).
    if (this.abilities) {
      for (const cr of this.abilities.world.ink.creatures()) {
        const owner = this.fighters.find((o) => o.name === cr.casterId);
        if (!owner || owner.team === attacker.team) continue;
        if (!blowTouches(capsule, a, cr.x, cr.y, cr.radiusM)) continue;
        connected = true;
        this.abilities.world.ink.hurtCreature(cr.id, a.damage * attacker.def.stats.power, this.abilities);
      }
      // Brock's Ground Wall: his own blow shoves it forward; anyone else's wears it down.
      if (
        this.abilities.world.stone.blow(
          attacker.name,
          { x: capsule.ax, y: capsule.ay },
          { x: capsule.bx, y: capsule.by },
          a.hitRadiusM * 0.5,
          dir,
          a.damage * attacker.def.stats.power,
          this.abilities,
        )
      ) {
        connected = true;
        this.queueSound('impact-light', 0.6);
      }
      // Geargrind's Laser Pylons: a blow that reaches one wears it down.
      for (const py of this.abilities.world.pylons.pylons) {
        const owner = this.fighters.find((o) => o.name === py.casterId);
        if (!owner || owner.team === attacker.team || !blowTouches(capsule, a, py.x, py.y, 0.5)) continue;
        connected = true;
        this.abilities.world.pylons.hurt(py, a.damage * attacker.def.stats.power, this.abilities);
        this.queueSound('impact-light', 0.6);
      }
      // Geargrind's Attack Drone hovers by his shoulder: a blow that reaches it wears it down.
      for (const dr of this.abilities.world.drones) {
        const owner = this.fighters.find((o) => o.name === dr.casterId);
        if (!owner || owner.team === attacker.team || !blowTouches(capsule, a, dr.x, dr.y, 0.45)) continue;
        connected = true;
        this.abilities.world.hurtDrone(dr, a.damage * attacker.def.stats.power, this.abilities);
        this.queueSound('impact-light', 0.6);
      }
      // Geargrind's generator: a blow that reaches it wears it down, or snaps the wire it is hit through.
      for (const eng of this.abilities.world.repairs) {
        const owner = this.fighters.find((o) => o.name === eng.casterId);
        if (!owner || owner.team === attacker.team) continue;
        if (!blowTouches(capsule, a, eng.x, eng.y, 0.5)) continue;
        connected = true;
        this.abilities.world.hurtEngine(eng.casterId, a.damage * attacker.def.stats.power, this.abilities);
        this.queueSound('impact-light', 0.6);
      }
    }

    for (const door of this.doors) {
      if (door.broken || !capsuleTouchesRect(box, door.spec)) continue;
      connected = true;
      const broke = door.applyImpact({
        kind: a.blow === 'kick' ? 'kick' : 'strike',
        strength: a.strength,
        direction: { x: dir.x, y: dir.y },
      });
      if (broke) {
        this.shake.addTrauma(0.75);
        this.shake.punch(0.08);
      }
    }

    // Breakable wall sections: every blow chips the section it lands on (owner, 11/11/2026).
    // Damage builds up on the one section the blow lands on (wall-break power: Inferno's flaming fists
    // crack stone far faster, owner 12/11/2026).
    const wallHit = this.walls?.hitWhere((r) => capsuleTouchesRect(box, r), {
      damage:
        a.damage * MELEE_OBJECT_DAMAGE_SCALE * attacker.def.stats.power * (attacker.def.objects.wallBreakPower ?? 1),
      direction: { x: dir.x, y: dir.y },
      at: { x: capsule.bx, y: capsule.by },
      fire: attacker.def.capabilities.usesFireEffects === true,
    });
    if (wallHit && wallHit.hit > 0) connected = true;

    // Furniture: moves or breaks depending on its durability.
    const props = this.props?.hitWhere((r) => capsuleTouchesRect(box, r), {
      blow: a.blow === 'kick' ? 'kick' : 'strike',
      damage: a.damage * MELEE_OBJECT_DAMAGE_SCALE * attacker.def.stats.power,
      strength: a.strength,
      direction: { x: dir.x, y: dir.y },
    });
    if (props && props.hit > 0) {
      connected = true;
      if (props.broke > 0) this.shake.addTrauma(0.35);
    }

    if (connected) {
      attacker.hits++;
      // Passive (Aerion's Aerial Momentum): every blow that lands on a fighter adds a stack of speed.
      const passive = attacker.caster?.kit.passive;
      if (hitFighter && passive?.id === 'momentum')
        attacker.combatant.gainMomentum(passive.speedPerStack, passive.maxStacks, passive.durationS);
      if (
        hitFighter &&
        (passive?.id === 'mastery' ||
          passive?.id === 'focus' ||
          passive?.id === 'efficiency' ||
          passive?.id === 'resonance' ||
          passive?.id === 'temporal' ||
          passive?.id === 'precision')
      )
        attacker.combatant.gainMastery(1, passive.maxStacks);
      if (!hitFighter) this.shake.addTrauma(a.trauma);
      this.shake.punch(a.zoomPunch);
    }
    if (!reachedFighter) {
      // A boss's heavy blow that hits nobody leaves it open (BossTraits.whiffRecoveryS): the opening its opponents punish.
      const boss = attacker.combatant.bossGuard;
      if (!again && a.heavy && boss) attacker.combatant.whiffed(boss.whiffRecoveryS);
      // MISS (PRS-4), only when someone was close enough that the swing was meant for them.
      const near = this.fighters.some(
        (o) => o.team !== attacker.team && !o.combatant.isKo && Math.hypot(o.x - p.x, o.y - p.y) < MISS_CALLOUT_RANGE_M,
      );
      if (near) {
        this.events.push({ kind: 'miss', target: attacker.name, x: p.x, y: p.y - headTop(attacker), amount: 0 });
        this.queueSound('whiff-miss', 0.8);
      }
    }
  }

  /**
   * Unbreakable Instinct (Goliath): the punch is caught in one hand. Its attacker's swing stops dead (no damage) and they are held helpless for the
   * hold; then `stepCounters` answers with the counter punch, 1.2 times the caught punch's force.
   */
  private catchPunch(
    catcher: FighterEntity,
    puncher: FighterEntity,
    parry: Parry,
    s: { damage: number; dir: { x: number; y: number } },
  ): void {
    const d = parry.def.delivery;
    if (d.type !== 'parry' || !d.catch) return;
    this.abilities?.world.consumeParry(catcher.name);
    catcher.faceToward(puncher.x - catcher.x, puncher.y - catcher.y);
    puncher.combo.interrupt();
    puncher.scriptedAttack = null;
    this.abilities?.interrupt(puncher, false);
    puncher.combatant.stun(d.catch.holdS + (d.catch.strikes ?? 0) * (d.catch.strikeGapS ?? 0.15) + 0.2);
    puncher.body?.setLinvel({ x: 0, y: 0 }, true);
    catcher.catchS = d.catch.holdS;
    puncher.caughtS = d.catch.holdS;
    catcher.catchPartner = puncher.name;
    puncher.catchPartner = catcher.name;
    const force =
      (s.damage * (puncher.buff?.outgoingDamageFactor ?? 1) * finalPower(puncher.def, puncher.combatant.status)) /
      Math.max(0.01, finalPower(catcher.def, catcher.combatant.status));
    this.counters.push({
      atS: this.simTimeS + d.catch.holdS,
      catcher,
      victim: puncher,
      base: force * d.catch.counterFactor,
      knockbackMps: d.catch.counterKnockbackMps,
      def: parry.def,
      strikes: d.catch.strikes ?? 0,
      gapS: d.catch.strikeGapS ?? 0.15,
      share: d.catch.strikeShare ?? 0.5,
      done: 0,
      holdGapM: this.armReachM(catcher) + this.armReachM(puncher),
      strikeGapM: this.armReachM(catcher) * CATCH_STRIKE_REACH,
    });
    this.events.push({
      kind: 'parried',
      target: catcher.name,
      x: catcher.x,
      y: catcher.y - headTop(catcher),
      amount: 0,
    });
    this.abilities?.emit({
      kind: 'impact',
      ability: parry.def.id,
      look: parry.def.look,
      vfx: parry.def.vfx,
      sfx: parry.def.sfx.impact,
      x: (catcher.x + puncher.x) / 2,
      y: (catcher.y + puncher.y) / 2,
      radiusM: 0.9,
    });
    this.shake.addTrauma(0.3);
    this.hitstopS = HITSTOP_HEAVY_S;
    this.queueSound('parry', 1);
  }

  /** How far a fighter's arm reaches from the shoulder, in metres (the rig's bones; the same for every fighter, so any size or build works). */
  private armReachM(f: FighterEntity): number {
    return (f.def.bones.upperArm + f.def.bones.foreArm) * (f.def.sizeScale ?? 1);
  }

  /** Eases the held fighter along the line to the catcher until the two stand `gapM` apart: the caught fist stays in the catcher's hand. */
  private drawIn(c: { catcher: FighterEntity; victim: FighterEntity }, gapM: number, stepS: number): void {
    const dx = c.victim.x - c.catcher.x;
    const dy = c.victim.y - c.catcher.y;
    const d = Math.hypot(dx, dy) || 1;
    const next = d + Math.max(-CATCH_DRAW_MPS * stepS, Math.min(CATCH_DRAW_MPS * stepS, gapM - d));
    if (next === d) return;
    c.victim.body?.setTranslation({ x: c.catcher.x + (dx / d) * next, y: c.catcher.y + (dy / d) * next }, true);
  }

  /** Counts the holds down and throws each counter punch when its hold ends (a KO on either side cancels it). */
  private stepCounters(stepS: number): void {
    for (const f of this.fighters) {
      f.catchS = Math.max(0, f.catchS - stepS);
      f.caughtS = Math.max(0, f.caughtS - stepS);
      f.counterS = Math.max(0, f.counterS - stepS);
    }
    for (let i = this.counters.length - 1; i >= 0; i--) {
      const c = this.counters[i]!;
      if (c.catcher.combatant.isKo || c.victim.combatant.isKo) {
        this.counters.splice(i, 1);
        c.catcher.catchS = 0;
        c.victim.caughtS = 0;
        continue;
      }
      c.victim.body?.setLinvel({ x: 0, y: 0 }, true); // the held arm keeps them where they stand
      // The fist stays in his hand: first at full arm's length from each other, then pulled in so the counter punches land on the body.
      this.drawIn(c, this.simTimeS < c.atS ? c.holdGapM : c.strikeGapM, stepS);
      const away = { x: c.victim.x - c.catcher.x, y: c.victim.y - c.catcher.y };
      const len = Math.hypot(away.x, away.y) || 1;
      const dir = { x: away.x / len, y: away.y / len };
      // The quick strikes (one per gap after the hold), then the throw: the last blow, heavy, with all the knockback.
      while (c.done <= c.strikes && this.simTimeS >= c.atS + c.done * c.gapS) {
        const last = c.done === c.strikes;
        c.catcher.catchS = 0;
        c.catcher.counterS = COUNTER_SWING_S;
        c.catcher.counterPush = last;
        c.victim.caughtS = last ? 0 : c.gapS + 0.1;
        c.catcher.faceToward(away.x, away.y);
        const quick = c.strikes > 0 && !last;
        this.applyStrike(c.catcher, c.victim, {
          damage: c.strikes === 0 ? c.base : quick ? (c.base * c.share) / c.strikes : c.base * (1 - c.share),
          heavy: last,
          knockbackMps: quick ? 1.5 : c.knockbackMps,
          dir,
          melee: false,
          impact: 'knuckle-heavy',
          unblockable: true,
          flashColour: c.def.look?.hitFlash,
        });
        if (last) this.shake.addTrauma(0.35);
        c.done++;
      }
      if (c.done > c.strikes) this.counters.splice(i, 1);
    }
  }

  /** Hit Me If You Dare ends: for the next few seconds each of his blows does extra damage for every hit he took (owner, 24/12/2026). */
  private startPayback(f: FighterEntity): (BuffEffect & { leftS: number }) | null {
    const r = f.buff?.retaliation;
    if (!r) return null;
    const bonus = f.retaliationHits * r.bonusPerHit;
    const def = f.buffSourceId && f.caster ? f.caster.slotOf(f.buffSourceId) : null;
    const source = def && f.caster ? f.caster.def(def) : null;
    if (source)
      this.abilities?.emit({
        kind: 'impact',
        ability: source.id,
        look: source.look,
        vfx: source.vfx,
        sfx: source.sfx.impact,
        x: f.x,
        y: f.y,
        radiusM: 1.6,
      });
    this.shake.addTrauma(0.4);
    return {
      durationS: r.paybackS,
      speedFactor: r.paybackSpeedFactor ?? 1,
      damageTakenFactor: 1,
      outgoingDamageBonus: bonus,
      label: `PAYBACK +${Math.round(bonus)}`,
      leftS: r.paybackS,
    };
  }

  /**
   * Perfect Parry: the blow is deflected (no damage), its attacker staggers, and the parrier strikes back at once with
   * the ability's payload. A parry builds Sword Mastery, and the stance is spent.
   */
  private perfectParry(target: FighterEntity, attacker: FighterEntity, parry: Parry, blowDamage: number): void {
    const d = parry.def.delivery;
    this.abilities?.world.consumeParry(target.name);
    if (d.type === 'parry' && d.answer && this.abilities) {
      // Tactical Counter: the blow is dodged outright and answered with pistol rounds, side-on to the attacker.
      target.combatant.grantInvulnerability(0.5);
      target.faceToward(attacker.x - target.x, attacker.y - target.y);
      this.events.push({ kind: 'dodged', target: target.name, x: target.x, y: target.y - headTop(target), amount: 0 });
      this.abilities.world.startAnswer(target.name, parry.def, { x: target.aim.x, y: target.aim.y });
      this.queueSound('parry', 1);
      return;
    }
    target.combatant.grantInvulnerability(0.4);
    target.shieldS = SHIELD_FLARE_S;
    attacker.combatant.stun(d.type === 'parry' ? d.stunS : 0.8);
    attacker.combo.interrupt();
    this.abilities?.interrupt(attacker, false);
    this.events.push({
      kind: 'parried',
      target: target.name,
      x: target.x,
      y: target.y - headTop(target),
      amount: 0,
    });
    this.shake.addTrauma(0.3);
    this.hitstopS = HITSTOP_HEAVY_S;
    this.queueSound('parry', 1);
    const passive = target.caster?.kit.passive;
    if (passive?.id === 'mastery') target.combatant.gainMastery(3, passive.maxStacks);
    const p = parry.def.payload;
    // Static Break: he is not where the blow landed; he reappears behind the attacker, in a flash of lightning, for the counter.
    if (d.type === 'parry' && d.evade && this.abilities) {
      const spot = {
        x: attacker.x - attacker.aim.x * (attacker.def.body.footRadiusM + 0.75),
        y: attacker.y - attacker.aim.y * (attacker.def.body.footRadiusM + 0.75),
      };
      this.abilities.emit({
        kind: 'release',
        ability: parry.def.id,
        look: parry.def.look,
        vfx: parry.def.vfx,
        sfx: parry.def.sfx.release,
        x: target.x,
        y: target.y,
      });
      const landed = this.abilities.teleport(target.name, spot);
      if (landed) target.faceToward(attacker.x - landed.x, attacker.y - landed.y);
    }
    const away = { x: attacker.x - target.x, y: attacker.y - target.y };
    const len = Math.hypot(away.x, away.y) || 1;
    // The counter: the parrier's own payload, answered in the same instant (the attacker is stunned and cannot parry it).
    // Kenshiro's counter returns `counterFactor` times the blow that was deflected; the others answer with their own fixed payload.
    const counterBase = d.type === 'parry' && d.counterFactor !== undefined ? blowDamage * d.counterFactor : p.damage;
    this.applyStrike(target, attacker, {
      damage: counterBase * (target.buff?.abilityDamageFactor ?? 1),
      heavy: p.heavy,
      knockbackMps: p.knockbackMps,
      dir: { x: away.x / len, y: away.y / len },
      melee: false,
      impact: p.impact ?? 'knuckle-heavy',
      flashColour: parry.def.look?.hitFlash,
      ...(p.electric ? { electric: true } : {}),
    });
  }

  /** A fighter flying from a heavy knockback smashes a door, and shoves or breaks furniture, that it hits. */
  private checkDoorImpact(f: FighterEntity, stepS: number): void {
    if (f.knockFlightS <= 0 || !f.body) return;
    const v = f.body.linvel();
    const speed = Math.hypot(v.x, v.y);
    if (speed === 0) return;
    const pos = f.body.translation();
    const reach = f.def.body.footRadiusM + speed * stepS + 0.05;
    const strength = f.def.body.massKg * speed;
    const direction = { x: v.x / speed, y: v.y / speed };
    const props = this.props?.hitWhere((r) => circleTouchesRect(pos, reach, r), {
      blow: 'knockback',
      damage: strength * KNOCK_PROP_DAMAGE,
      strength,
      direction,
    });
    if (props && props.broke > 0) this.shake.addTrauma(0.35);
    // A body slammed into the wall chips it too (once per flight).
    if (!f.wallSlammed) {
      const slam = this.walls?.hitWhere((r) => circleTouchesRect(pos, reach, r), {
        damage: strength * WALL_SLAM_PER_STRENGTH,
        direction,
        at: pos,
      });
      if (slam && slam.hit > 0) f.wallSlammed = true;
    }
    for (const door of this.doors) {
      if (door.broken || !circleTouchesRect(pos, reach, door.spec)) continue;
      const broke = door.applyImpact({ kind: 'knockback', strength, direction });
      if (broke) {
        this.shake.addTrauma(0.75);
        this.shake.punch(0.08);
      }
    }
  }

  render(alpha: number, frameDtS: number): void {
    this.beastFrames.step(frameDtS);
    if (!this.view || !this.camera) return;
    // Clash slow motion: animation, particles and effects slow with the simulation; the camera and shake stay on the real clock so the framing stays smooth.
    const realDtS = frameDtS;
    frameDtS *= this.clashes.timeScale;
    // The two clashers animate in real time; everyone and everything else is slowed (owner, 20/12/2026).
    const positions = this.fighters.map((f) =>
      this.renderFighter(f, alpha, this.clashes.holds(f) ? realDtS : frameDtS),
    );
    this.drawWarmupRings(frameDtS);
    const me = positions[this.fighters.indexOf(this.handOf(this.playerFighter))] as { x: number; y: number };
    // The camera frames the player and the other fighter; in Zombie Survival, the player and the few zombies closest to them.
    const others = this.course
      ? this.courseLookahead()
      : this.horde
        ? positions
            .slice(1)
            .filter((_, i) => !this.fighters[i + 1]?.combatant.isKo)
            .sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))
            .slice(0, 3)
            .filter((p) => Math.hypot(p.x - me.x, p.y - me.y) < 9)
        : this.squad.length > 2
          ? // 4 vs 4: everyone still standing is framed, so the whole fight stays in view.
            positions.slice(1).filter((_, i) => !this.fighters[i + 1]?.combatant.isKo)
          : [positions[1] as { x: number; y: number }];
    // Fooled by an illusion, the camera stays with the player: framing the real one would point him out.
    this.fighters.forEach((f, i) => {
      if (!this.foolingPlayer(f)) return;
      const n = others.indexOf(positions[i]!);
      if (n >= 0) others.splice(n, 1, me);
    });

    for (const door of this.doors) {
      const view = this.view.doors.get(door.spec.id);
      if (!view) continue;
      if (door.broken) view.showBroken(door.pieces, (node) => this.view?.actors.add(node, 0));
      else view.showSwing(door.swing, door.swingSide);
    }
    this.renderProps();
    this.renderWalls();
    this.view.update?.(frameDtS, this.shake.trauma);
    this.renderAbilityFx(frameDtS);
    // Walls behind a fighter never fade and stay behind them in depth; only walls in front fade (shared rules).
    this.backWalls.apply(
      this.view.actors,
      this.wallPieces.filter((w) => !w.node.destroyed && w.node.visible),
      [
        ...this.fighters.flatMap((f) => (f.view ? [{ x: f.x, y: f.y, z: f.view.root.zIndex }] : [])),
        ...this.imageFigures().map((i) => ({ x: i.x, y: i.y, z: i.view.root.zIndex })),
      ],
      undefined,
      this.standingProps(),
    );
    this.depthAgainstProps();
    this.view.actors.update();
    // Keep both fighters visible: fade whatever stands in front of them.
    const viewers = this.fighters.flatMap((f) =>
      f.view
        ? [
            {
              node: f.view.root,
              depth: () => f.view?.root.zIndex ?? 0,
              at: { x: f.x, y: f.y },
              floorM: f.hop.floorM ?? 0,
              body: f.view.bodyExtentM(),
              pointsOf: () => f.view?.bodyPoints() ?? [],
            },
          ]
        : [],
    );
    // Furniture fades for an illusion's images too, or only the real one would be seen through it.
    for (const i of this.imageFigures())
      viewers.push({
        node: i.view.root,
        depth: () => i.view.root.zIndex,
        at: { x: i.x, y: i.y },
        floorM: this.climbing?.heightAt(i.x, i.y, IMAGE_RADIUS_M) ?? 0,
        body: i.view.bodyExtentM(),
        pointsOf: () => i.view.bodyPoints() ?? [],
      });
    this.occlusion?.update(viewers, realDtS);

    // Frame the player and the dummy (aiming at torsos), then apply impact shake.
    const { width, height } = this.viewport();
    const focus = this.clashes.focus();
    this.camera.framing =
      typeof document !== 'undefined' && document.body.classList.contains('touch-mode')
        ? TOUCH_FRAMING
        : DEFAULT_FRAMING;
    const dive = this.abilities?.world.rift.emergeOf(this.playerFighter.name);
    const steering = dive && dive.phase === 'inside' && !this.match?.spectate ? dive : null;
    const cam = this.camera.update(
      // While the player steers Rift Emergence's exit, the view follows the portal rather than the spot left behind.
      iso(steering?.bx ?? me.x, steering?.by ?? me.y, 0.8),
      others.map((o) => iso(o.x, o.y, 0.8)),
      realDtS,
      width,
      height,
      focus ? { ...focus, ...iso(focus.x, focus.y, 0.9) } : null,
    );
    const shake = this.shake.update(realDtS);
    let scale = cam.scale * shake.zoom;
    let cx = cam.x + shake.offsetX;
    let cy = cam.y + shake.offsetY;
    if (this.overview) {
      const b = this.viewBounds();
      const fit = fitRectToView(b.maxX - b.minX, b.maxY - b.minY, width, height, 8);
      scale = fit.scale;
      cx = (b.minX + b.maxX) / 2;
      cy = (b.minY + b.maxY) / 2;
    }
    if (this.course && !this.overview) {
      // Parkour framing: pull back and look ahead at ledges, gaps and in the air (see `parkour-camera.ts`); fights keep their own camera.
      const f = this.playerFighter;
      const v = f.body?.linvel() ?? { x: 0, y: 0 };
      const adj = this.parkourCamera.update(this.course.course.pads, f, v, f.airborne, realDtS);
      const look = iso(adj.look.x, adj.look.y, 0);
      scale /= adj.zoomFactor;
      cx += look.x;
      cy += look.y;
    }
    this.view.world.scale.set(scale);
    this.view.world.position.set(width / 2 - cx * scale, height / 2 - cy * scale);
    this.lightView(cx, cy, width / scale, height / scale);
    this.culler ??= new ViewCuller(new Set([...this.view.props.values(), ...this.view.occluders]));
    const reach = CULL_MARGIN_PX / scale;
    const rect = this.cullRect;
    rect.minX = cx - width / 2 / scale - reach;
    rect.maxX = cx + width / 2 / scale + reach;
    rect.minY = cy - height / 2 / scale - reach;
    rect.maxY = cy + height / 2 / scale + reach;
    this.culler.apply(rect);
    this.cameraState = {
      ...cam,
      x: cx,
      y: cy,
      scale,
      trauma: this.shake.trauma,
      shakeOffset: Math.hypot(shake.offsetX, shake.offsetY),
      zoom: shake.zoom,
    };
  }

  /** Before each drawn frame, with the renderer at hand: the pictures that frame is made of. */
  beforeDraw(renderer: Renderer): void {
    this.paintScenery(renderer);
    if (!this.view) return;
    this.afterImages ??= new AfterImages(this.view.actors.container);
    this.afterImages.show(renderer, this.leftBehind(), this.simTimeS);
  }

  private afterImages: AfterImages | null = null;

  /** The graphics memory was lost and is back, empty: whatever was painted once is painted again. */
  repaint(): void {
    this.scenery?.forget();
    this.afterImages?.destroy();
    this.afterImages = null;
  }

  /** The faded copies fighters have left of themselves: trails, decoys, and a rewind's walk back. */
  private leftBehind(): AfterImage[] {
    const world = this.abilities?.world;
    const out: AfterImage[] = this.ghosts.flatMap(({ of, x, y, ageS, lifeS }) => {
      const image = { x, y, dirX: of.aim.x, dirY: of.aim.y, left: 1 - ageS / lifeS };
      return of.view
        ? [{ ...image, ...TIME_IMAGE, view: of.view, key: `g${of.name}${x.toFixed(2)},${y.toFixed(2)}` }]
        : [];
    });
    if (!world) return out;
    const look = (def: AbilityDef): Pick<AfterImage, 'style' | 'dark' | 'light'> => {
      const pal = def.look?.palette;
      if (!pal) return TIME_IMAGE;
      const style = pal.matter === 'lightning' ? 'bolt' : def.look?.afterimages ? 'time' : 'plain';
      return { style, dark: pal.deep, light: pal.bright };
    };
    const viewOf = (id: string) => this.fighters.find((f) => f.name === id)?.view;
    for (const d of world.decoys) {
      const view = viewOf(d.casterId);
      const key = `d${d.casterId}${d.x.toFixed(2)},${d.y.toFixed(2)}`;
      if (view)
        out.push({
          key,
          view,
          x: d.x,
          y: d.y,
          dirX: d.dir.x,
          dirY: d.dir.y,
          left: 1 - d.ageS / d.lifeS,
          ...look(d.def),
        });
    }
    for (const r of world.rewinds) {
      const view = r.replayLeftS > 0 ? viewOf(r.casterId) : null;
      if (!view) continue;
      // The path replays from its end back to its start: he is clearest where the rewind has got to, and there are only ever a few of him.
      const reached = (r.replayLeftS / Math.max(0.01, r.replayTotalS)) * (r.path.length - 1);
      const every = Math.max(1, Math.round(r.path.length / 14));
      for (let i = 0; i < r.path.length; i += every) {
        const [behind, p] = [Math.abs(i - reached) / Math.max(1, r.path.length * 0.3), r.path[i]!];
        if (behind < 1)
          out.push({
            key: `r${r.casterId}${i}`,
            view,
            x: p.x,
            y: p.y,
            dirX: 1,
            dirY: 0,
            left: 1 - behind,
            ...look(r.def),
          });
      }
    }
    return out;
  }

  /** The scenery behind the fight as a picture painted once (`PaintedScenery`). At the highest sharpness it is drawn live. */
  private paintScenery(renderer: Renderer): void {
    const { view } = this;
    if (!view || !this.cameraState) return;
    if (graphicsDetail().texture === 'high') {
      this.scenery?.release();
      this.scenery = null;
      return;
    }
    this.scenery ??= new PaintedScenery(view.still);
    this.scenery.paint(renderer, this.cullRect, view.world.scale.x * renderer.resolution);
  }

  /** Light what the camera sees, `w` by `h` screen metres round (`cx`, `cy`). Low lighting goes without. */
  private lightView(cx: number, cy: number, w: number, h: number): void {
    const world = this.view?.world;
    // The online server runs this scene with no screen to draw on.
    if (!world || typeof document === 'undefined') return;
    const lit = graphicsDetail().lighting !== 'low';
    if (lit) {
      this.sceneLight ??= new SceneLight(this.arena.look.light);
      // Over everything else in the world, also what was put there later.
      if (world.children.at(-1) !== this.sceneLight) world.addChild(this.sceneLight);
      this.sceneLight.cover(cx - w / 2, cy - h / 2, w, h);
    } else this.sceneLight?.removeFromParent();

    const bends = lit ? (this.vfx?.airBends ?? []) : [];
    if (bends.length === 0) {
      if (this.airBend && world.filters?.length) world.filters = [];
      return;
    }
    if (!this.airBend) {
      this.airBend = new AirBendFilter();
      world.filterArea = new Rectangle();
    }
    if (!world.filters?.length) world.filters = [this.airBend];
    const area = world.filterArea!;
    area.x = cx - w / 2;
    area.y = cy - h / 2;
    area.width = w;
    area.height = h;
    this.airBend.follow(world.position, world.scale.x);
    this.airBend.bend(bends.map((b) => ({ at: iso(b.x, b.y, b.z), radiusM: b.radiusM, strength: b.strength })));
  }

  /**
   * Breakable wall sections: dust and a thud on every chip, cracks as a section weakens, and a hole
   * with rubble when one gives way (owner, 11/11/2026).
   */
  private renderWalls(): void {
    const view = this.view;
    if (!view || !this.walls) return;
    for (const e of this.walls.drainEvents()) {
      const nodes = view.walls[e.index] ?? [];
      const puff = Array.from({ length: 6 }, (_, k) => ({
        x: e.x + ((k % 3) - 1) * 0.12,
        y: e.y,
        z: 0.4 + (k % 3) * 0.45,
      }));
      if (e.kind === 'break') {
        for (const n of nodes) n.visible = false;
        this.queueSound('break-wall', 1.2);
        this.shake.addTrauma(0.4);
        this.frameDust.push({ points: puff, colour: 0xe6ded2, colours: [0xd9d1c4, 0xbfb6a8, 0xf4f0ea], count: 140 });
        this.props?.debris.add({
          position: { x: e.x, y: e.y },
          halfExtents: { x: 0.1, y: 0.06 },
          velocity: { x: e.dir.x * 2.5, y: e.dir.y * 2.5 },
          spin: 5,
          massKg: 3,
          colour: 0xd9d1c4,
          heightM: 1,
          verticalSpeedMps: 1.5,
        });
        for (let k = 0; k < 7; k++) {
          this.props?.debris.add({
            position: { x: e.x + ((k % 3) - 1) * 0.15, y: e.y + ((k % 2) - 0.5) * 0.15 },
            halfExtents: { x: 0.05 + (k % 3) * 0.03, y: 0.04 },
            velocity: {
              x: e.dir.x * (1.5 + k * 0.3) - e.dir.y * ((k % 3) - 1),
              y: e.dir.y * (1.5 + k * 0.3) + e.dir.x * ((k % 3) - 1),
            },
            spin: (k % 2 ? 1 : -1) * (4 + k),
            massKg: 1,
            colour: k % 2 ? 0xbfb6a8 : 0xe6ded2,
            heightM: 0.4 + (k % 4) * 0.4,
            verticalSpeedMps: 1 + (k % 3) * 0.6,
          });
        }
      } else {
        this.queueSound('wall-thud', 0.5);
        // Progressive damage on exactly this section (owner, 12/11/2026): cracks spread, plaster
        // spalls, the face caves in; fire blackens it and leaves the cracks glowing.
        let state = this.wallDamage.get(e.index);
        if (!state) {
          state = { damage: 0, scorch: 0, overlays: nodes.map((n) => n.addChild(new Graphics())) };
          this.wallDamage.set(e.index, state);
        }
        state.damage = 1 - e.left;
        if (e.fire) state.scorch = Math.min(1, state.scorch + 0.2);
        for (const g of state.overlays) drawWallDamage(g, { ...state, seed: e.index });
        // More dust and flying chips the weaker it gets; embers when fire hits it.
        this.frameDust.push({ points: puff.slice(0, 3), colour: 0xe6ded2, count: 14 + Math.round(state.damage * 30) });
        if (state.damage > 0.4) {
          for (let k = 0; k < 2; k++)
            this.props?.debris.add({
              position: { x: e.x, y: e.y },
              halfExtents: { x: 0.03 + k * 0.02, y: 0.025 },
              velocity: { x: e.dir.x * -1.5 + (k - 0.5), y: e.dir.y * -1.5 + (0.5 - k) },
              spin: k ? 6 : -6,
              massKg: 0.3,
              colour: k ? 0xbfb6a8 : 0xe6ded2,
              heightM: 1 + k * 0.2,
              verticalSpeedMps: 1.2,
            });
        }
        if (e.fire) this.frameFlames.push({ points: [{ x: e.x, y: e.y, z: 1.1 }], strength: 0.6 });
      }
    }
  }

  /**
   * A car explodes (server or single player; a phone only draws it): every fighter inside the blast is hurt by how close they stood and thrown away from the
   * centre, once. The blast is credited to whoever set the car alight; with no one to blame it counts against the victim itself, like a thrown prop.
   */
  private carBlast(b: PropBlast): void {
    const credit = b.by ? this.fighters.find((f) => f.name === b.by) : undefined;
    for (const target of this.fighters) {
      if (target.combatant.isKo || !target.body) continue;
      const dx = target.x - b.x;
      const dy = target.y - b.y;
      const dist = Math.hypot(dx, dy);
      const reach = b.radiusM + target.def.body.footRadiusM;
      if (dist > reach) continue;
      const near = 1 - Math.min(1, dist / reach);
      const len = dist || 1;
      this.applyStrike(credit ?? target, target, {
        damage: Math.round(CAR_EXPLOSION.minDamage + (CAR_EXPLOSION.maxDamage - CAR_EXPLOSION.minDamage) * near),
        heavy: near > 0.35,
        knockbackMps:
          CAR_EXPLOSION.minKnockbackMps + (CAR_EXPLOSION.maxKnockbackMps - CAR_EXPLOSION.minKnockbackMps) * near,
        dir: dist < 0.05 ? { x: 0, y: 1 } : { x: dx / len, y: dy / len },
        melee: false,
        impact: near > 0.35 ? 'knuckle-heavy' : 'knuckle-light',
        sure: true, // a blast cannot be dodged or guarded
        unblockable: true,
        burn: near > 0.5 ? THROWN_FIRE_BURN : undefined,
      });
    }
  }

  /** Furniture sounds and particles by material: splinters and sawdust, sparks off steel, glints off glass. */
  private propFeedback(): void {
    for (const e of this.props?.drainEvents() ?? []) {
      if (e.kind === 'wreck' || e.kind === 'explode') {
        // A car gives up (panels, glass and a crunch) or blows up (a fireball, a boom and a shaking screen); the effects go through the ability effects so a
        // phone and the server draw the same thing.
        this.abilities?.emit({
          kind: 'impact',
          ability: 'prop-car',
          vfx: e.kind === 'explode' ? 'car-explosion' : 'car-wreck',
          sfx: e.kind === 'explode' ? 'bomb-blast' : 'break-metal',
          x: e.x,
          y: e.y,
          radiusM: e.kind === 'explode' ? e.sizeM : 1.8,
        });
        if (e.kind === 'explode') this.queueSound('fireball-boom', 1.2);
        else this.queueSound('break-glass', 1);
        continue;
      }
      if (e.kind === 'break' && e.prop === 'fire-extinguisher') {
        // A burst extinguisher: a hiss and a big white cloud of foam (Phase 7).
        this.queueSound('foam-burst', 1);
        const pts = Array.from({ length: 10 }, (_, k) => ({
          x: e.x + ((k % 3) - 1) * 0.3,
          y: e.y + ((k % 4) - 1.5) * 0.25,
          z: 0.2 + (k % 5) * 0.25,
        }));
        this.frameDust.push({ points: pts, colour: 0xf4f6f8, colours: [0xffffff, 0xe6ecf2, 0xd9e2ea], count: 160 });
      }
      const sound = PROP_SOUNDS[e.material]?.[e.kind];
      // A hit is as loud as it was hard (owner, 12/11/2026: "matches the intensity of the collision").
      if (sound)
        this.queueSound(
          sound,
          e.kind === 'break' ? Math.min(1.4, 0.8 + e.sizeM * 0.3) : 0.45 + 0.75 * (e.force ?? 0.33),
        );
      const len = Math.hypot(e.dir.x, e.dir.y) || 1;
      const dir = { x: e.dir.x / len || 1, y: e.dir.y / len };
      const big = e.kind === 'break';
      if (e.material === 'metal' || e.material === 'glass' || e.material === 'ceramic') {
        const spark: ImpactProfile = {
          ...IMPACTS['knuckle-light'],
          sparks: big ? 22 : 8,
          sparkSpeedMps: big ? 7 : 4,
          sparkColour: e.material === 'metal' ? 0xffd27a : 0xd8f6ff,
          burstM: big ? 0.5 : 0.25,
        };
        this.impacts.push(burstFromProfile(e.x, e.y + (1.1 - e.z), dir, spark));
      }
      if (big && e.material !== 'metal' && e.material !== 'glass') {
        // A puff of sawdust, stuffing or soil where it broke.
        const colour = e.material === 'wood' ? 0xc9a27a : e.material === 'plant' ? 0x7a5a3a : 0xe6e1d6;
        const points = Array.from({ length: 5 }, (_, i) => ({
          x: e.x + (i - 2) * 0.12,
          y: e.y,
          z: e.z * (0.4 + i * 0.15),
        }));
        this.frameDust.push({ points, colour, count: Math.round(10 + e.sizeM * 14) });
      }
    }
  }

  /** Moving props follow their bodies; broken ones are replaced by their pieces; fallen desk items lie on the floor. */
  private renderProps(): void {
    const view = this.view;
    if (!view || !this.props) return;
    for (const prop of this.props.props) {
      const node = view.props.get(prop.index);
      if (!node) continue;
      if (prop.broken || prop.phased || (prop.blink && Math.floor(this.simTimeS * 10) % 2 === 0)) {
        node.visible = false;
        continue;
      }
      if (prop.blink || prop.placement.kind === 'platform') node.visible = true;
      const pose = prop.pose;
      const at = iso(pose.x, pose.y);
      node.position.set(at.x, at.y);
      carAnimator(node)?.(
        {
          hpFraction: prop.hp === null || !prop.kind.durability ? 1 : prop.hp / prop.kind.durability,
          wrecked: prop.wrecked,
          exploded: prop.exploded,
          burning: prop.burnS > 0,
          fuse: prop.fuseRatio,
        },
        this.simTimeS,
      );
      // Furniture keeps its upright drawing when it slides (a spin would tilt the whole picture);
      // small loose items still tumble.
      node.rotation = prop.kind.solid ? 0 : pose.angle * 0.3;
      // Tumbling (owner, 12/11/2026): the drawing rolls over about the bottom edge on the side it
      // falls to, so a piece on its side lies on the floor and an upside-down one sits on its top.
      let tumbleLift = 0;
      if (Math.abs(prop.roll) > 1e-3) {
        const { w, d, h } = prop.size;
        const side = Math.sign(prop.roll);
        const edge = side * (w / 2 + d / 2) * ISO_C * 0.6;
        node.rotation += prop.roll;
        node.pivot.x = edge;
        node.position.x = at.x + edge;
        const over = Math.abs(prop.roll) - Math.PI / 2; // past lying on its side: lift it clear of the floor
        tumbleLift = over > 0 ? Math.sin(over) * h : 0;
        node.position.y = at.y - tumbleLift;
      } else node.pivot.x = 0;
      // Thrown, it is never faded; carried, it stays solid only for its own carrier and fades over anyone else it covers.
      this.occlusion?.setExempt(node, prop.flight !== null);
      const carrierView =
        prop.held !== null && prop.carrier !== null ? this.fighters[prop.carrier]?.view?.root : undefined;
      this.occlusion?.setCarried(node, carrierView ?? null);
      const lift = prop.held?.heightM ?? prop.looseFall?.heightM ?? null;
      if (lift === null && this.grounded.has(prop.index)) node.pivot.y = 0; // replanted furniture
      if (lift !== null) {
        // The drawing has its desk height built in: draw it at its carried or falling height instead.
        node.pivot.y = lift - (prop.placement.elevationM ?? 0);
        if (!this.grounded.has(prop.index)) {
          this.grounded.add(prop.index);
          view.actors.remove(node);
          view.actors.add(node, 0);
        }
      }
    }
    this.debrisView?.sync(this.props.debris.pieces);
  }

  /**
   * Falling and landing (owner, 13/11/2026): a fall from a height (more than a normal jump's drop so
   * far) blends into a physical falling pose; every landing dips into a squat as deep as the drop
   * was long, held through a firm landing's hold, then rises back into the stance.
   */
  private fallAndLandPose(f: FighterEntity, pose: Pose, frameDtS: number): Pose {
    let out = pose;
    const plain = !f.combo.attack && !f.caster?.cast && f.combatant.canAct;
    const fallen = f.fallPeakM - f.hop.heightM;
    const falling = f.airborne && f.hop.verticalSpeedMps < 0 && plain;
    const target = falling ? Math.min(1, Math.max(0, (fallen - 0.9) / 0.9)) : 0;
    f.fallWeight += (target - f.fallWeight) * smoothing(falling ? 10 : 30, frameDtS);
    const rifter = f.idleStyle === 'rift';
    if (f.fallWeight > 0.01) out = blendPose(out, rifter ? riftFallPose(out) : fallPose(out), f.fallWeight);
    if (f.airborne && plain && f.body) {
      // Reading the jump (owner, 10/12/2026): the body stretches into a fast or long jump on the way up, and reaches for the landing as it comes down.
      const v = f.body.linvel();
      const reach = Math.min(1, Math.hypot(v.x, v.y) / 5);
      if (f.hop.verticalSpeedMps > 0) {
        const rise = Math.min(1, f.hop.verticalSpeedMps / Math.max(1, f.def.movement.jumpSpeedMps));
        out = jumpStretchPose(out, reach * rise);
      } else {
        const fc = this.climbing?.forecast(f);
        if (fc) out = landingReachPose(out, (1 - Math.min(1, fc.timeS / 0.32)) * (0.4 + 0.6 * reach));
      }
    }
    const dip = f.landDip;
    if (dip && f.combo.attack)
      dip.ageS = 0; // an aerial attack plays out first, then the landing
    else if (dip) {
      dip.ageS += frameDtS;
      const downS = 0.07;
      const upS = 0.16 + dip.depth * 0.22;
      const hold = f.landHoldS;
      const w = dip.ageS < downS ? dip.ageS / downS : hold > 0 ? 1 : Math.max(0, 1 - (dip.ageS - downS) / upS);
      if (hold > 0) dip.ageS = downS; // the rise starts when the hold ends
      if (w <= 0) f.landDip = null;
      else out = blendPose(out, (rifter ? riftLandPose : landSquatPose)(out), dip.depth * w * w * (3 - 2 * w));
    }
    return out;
  }

  /** Fire effects: projectiles, trails, telegraphs, bursts and flames on burning things; big blasts shake the camera. */
  private renderAbilityFx(frameDtS: number): void {
    if (!this.vfx || !this.abilities) return;
    const fx = this.abilities.drainFx();
    for (const e of fx) {
      if (e.kind !== 'impact') continue;
      // A look can ask for its own shake (Grapple Slam); otherwise only wide blasts shake.
      const own = e.look?.impact?.shake;
      if (own === undefined && (e.radiusM ?? 0) < 2) continue;
      this.shake.addTrauma(own ?? ((e.radiusM ?? 0) >= 2.8 ? 0.85 : 0.5)); // the Eruption slam hits hardest
      // Anyone's ultimate flashes the showcase (the partner's and the second foe's in a 2 vs 2 too), so both screens of an online fight show it.
      if (this.fighters.some((f) => f.caster?.def('ult').id === e.ability)) {
        this.showcases++; // an ultimate landed: the showcase flash (PRS-8)
      }
      this.shake.punch(0.06);
    }
    const charges: ChargeFx[] = [];
    const riftCircles: RiftCircle[] = [];
    const skyOrbs: SkyOrb[] = [];
    const fields: NonNullable<AbilityVfxInput['fields']>[number][] = [];
    const auras: AuraFx[] = [];
    const trails: DashTrailFx[] = [];
    const burning: BurningThing[] = this.frameBurning.splice(0, this.frameBurning.length);
    const smoke = this.frameSmoke.splice(0, this.frameSmoke.length);
    for (const f of this.fighters) {
      const c = f.combatant;
      if (c.burning) {
        // Burning aftermath (owner, 11/11/2026): flames all over the body, shrinking as the burn
        // runs out, embers flying off, then smoke that fades after it goes out.
        f.burnTotalS = Math.max(f.burnTotalS, c.burnLeftS);
        const left = f.burnTotalS > 0 ? c.burnLeftS / f.burnTotalS : 1;
        const h = f.hop.heightM;
        burning.push({ x: f.x, y: f.y, heightM: h + 0.6 + 0.7 * left, baseM: h, widthM: 0.5 });
        const o = screenSideToWorld(0.18 * f.facing);
        burning.push({ x: f.x + o.x, y: f.y + o.y, heightM: h + 1.0 + 0.6 * left, baseM: h + 0.6, widthM: 0.42 });
        if (this.fxRng() < 0.35) {
          this.frameFlames.push({
            points: [besideOnScreen(f.x, f.y, (this.fxRng() - 0.5) * 0.4, h + 0.3 + this.fxRng() * 1.2)],
            strength: 0.35 * left + 0.1,
          });
        }
        if (this.fxRng() < 0.25) smoke.push({ x: f.x, y: f.y, z: h + 1.4, count: 1 });
        f.smokeS = BURN_SMOKE_S;
      } else {
        f.burnTotalS = 0;
        if (f.smokeS > 0 && !c.isKo) {
          f.smokeS = Math.max(0, f.smokeS - frameDtS);
          if (this.fxRng() < 0.5 * (f.smokeS / BURN_SMOKE_S))
            smoke.push({ x: f.x, y: f.y, z: 1 + this.fxRng() * 0.5, count: 1 });
        }
      }
      // Bleeding (Shroud's cuts): a few dark-crimson sparks now and then, never blood drops (spec 11.1).
      if (c.bleeding && !c.isKo && this.fxRng() < 0.15)
        this.frameDust.push({
          points: [{ x: f.x, y: f.y, z: 0.9 + this.fxRng() * 0.5 }],
          colour: 0x6a2432,
          colours: [0x9a3a4a, 0x6a2432, 0x7a2e3c],
          count: 1,
        });
      // Casts charging (Magic Attack VFX Standard): the element gathers to the hand, and around
      // the body for beams and leaps.
      const cast = f.caster?.cast;
      if (cast && !c.isKo) {
        const { portal, skyOrb, palette } = cast.def.look ?? {};
        // The rift opens through the wind-up; the beam that follows it keeps it open (below).
        if (portal && palette && cast.phase === 'windup')
          riftCircles.push({
            x: f.x,
            y: f.y,
            dirX: f.aim.x,
            dirY: f.aim.y,
            open: f.caster!.phaseProgress,
            radiusM: portal.radiusM,
            palette,
          });
        if (skyOrb && palette && cast.phase === 'windup')
          skyOrbs.push({ x: f.x, y: f.y, progress: f.caster!.phaseProgress, orb: skyOrb, palette });
      }
      // The charge-up sound is heard once per cast, when its wind-up starts (an event, not a loop).
      if (cast?.phase === 'windup' && cast.def.castS >= CHARGE_SOUND_MIN_S) {
        if (this.chargeHeard.get(f.name) !== cast) {
          this.chargeHeard.set(f.name, cast);
          this.queueSound('ability-charge', 0.6);
        }
      } else if (this.chargeHeard.has(f.name)) this.chargeHeard.delete(f.name);
      // A volley stays in the hands until its last shot has left them (the shots go at fixed gaps from the release).
      const volley =
        (cast?.def.look?.spell || cast?.def.look?.star) && cast.def.delivery.type === 'projectile'
          ? cast.def.delivery.burst
          : undefined;
      const left =
        volley && cast?.phase === 'recovery'
          ? volley.count - 1 - Math.floor((f.caster!.phaseProgress * cast.def.recoveryS) / volley.gapS)
          : volley?.count;
      const gapK =
        volley && cast?.phase === 'recovery'
          ? ((f.caster!.phaseProgress * cast.def.recoveryS) / volley.gapS) % 1
          : undefined;
      const held = cast?.phase === 'windup' || (volley !== undefined && left! > 0);
      if (held && cast?.def.look?.charge && f.view && !c.isKo) {
        const tip = f.view.limbTips().fists[0];
        const hand = tip ? besideOnScreen(f.x, f.y, tip.x, tip.z) : { x: f.x, y: f.y, z: 1 };
        const hands =
          cast.def.look.charge.crackle || cast.def.look.spell || cast.def.look.star
            ? f.view.limbTips().fists.map((t) => besideOnScreen(f.x, f.y, t.x, t.z + f.abilityLift))
            : undefined;
        charges.push({
          x: f.x,
          y: f.y,
          hand,
          ...(hands ? { hands } : {}),
          dir: f.aim,
          ...(volley ? { all: volley.count, left } : {}),
          progress:
            cast.def.look.star && gapK !== undefined ? gapK : cast.phase === 'windup' ? f.caster!.phaseProgress : 1,
          look: cast.def.look,
          body: cast.def.delivery.type !== 'projectile',
        });
      }
      // Vibration Punch: the field of rippling air is held at the punching fist through the wind-up, reaches out as the blow lands, and
      // fades with the recovery (it is read off the arm every frame, so it follows the animation exactly).
      if (cast && cast.def.look?.field === 'vibration' && cast.def.delivery.type === 'strike' && f.view && !c.isKo) {
        const tip = f.view.limbTips().fists[0];
        if (tip) {
          const fist = besideOnScreen(f.x, f.y, tip.x, tip.z);
          const windup = cast.phase === 'windup';
          const k = f.caster!.phaseProgress;
          // From the fist to the end of the blow's reach (measured from his feet), never behind the knuckles.
          const along = (fist.x - f.x) * f.aim.x + (fist.y - f.y) * f.aim.y;
          fields.push({
            fist,
            dirX: f.aim.x,
            dirY: f.aim.y,
            lengthM: Math.max(0.4, cast.def.delivery.reachM - along),
            widthM: cast.def.delivery.radiusM,
            extend: windup ? 0 : Math.min(1, cast.t / 0.08),
            charge: windup ? k : 1,
            alpha: windup ? 0.25 + 0.5 * k : Math.max(0, 1 - Math.max(0, k - 0.35) / 0.65),
            palette: cast.def.look.palette,
          });
        }
      }
      // A fury buff: red motes and steam rise off the body, with a red glow on the floor.
      if (f.buff && !c.isKo) {
        const look = f.caster?.def('ult').look;
        if (look)
          auras.push({
            x: f.x,
            y: f.y,
            palette: look.palette,
            strength: Math.min(1, f.buff.leftS),
            quiet: look.aura === 'quiet',
          });
      }
      // A charge (a dash with a look): dust kicked up behind the feet.
      if (f.driveVelocity && cast?.def.delivery.type === 'dash' && cast.def.look?.flight) {
        const sp = Math.hypot(f.driveVelocity.x, f.driveVelocity.y) || 1;
        trails.push({
          x: f.x,
          y: f.y,
          dirX: f.driveVelocity.x / sp,
          dirY: f.driveVelocity.y / sp,
          look: cast.def.look,
        });
      }
      // Eruption in the air: the whole body wrapped in flames and glowing embers (only the leaper's
      // own leap; a fighter hoisted by a grab is lifted too, without fire).
      if (f.abilityLift > 0.05 && cast?.def.delivery.type === 'leap' && !cast.def.look?.airBody) {
        const pts = [0.2, 0.6, 1.0, 1.4].map((z) =>
          besideOnScreen(f.x, f.y, (this.fxRng() - 0.5) * 0.3, f.abilityLift + z),
        );
        this.frameFlames.push({ points: pts, strength: 1 });
        burning.push({ x: f.x, y: f.y, heightM: f.abilityLift + 1.1, baseM: f.abilityLift, widthM: 0.75 });
        burning.push({ x: f.x, y: f.y, heightM: f.abilityLift + 1.8, baseM: f.abilityLift + 0.8, widthM: 0.55 });
      }
    }
    for (const p of this.props?.props ?? []) {
      if (p.burnS > 0 && !p.broken) {
        const lift = p.held?.heightM ?? p.looseFall?.heightM ?? 0;
        burning.push({ x: p.pose.x, y: p.pose.y, heightM: lift + p.size.h + 0.35, baseM: lift });
      }
    }
    const world = this.abilities.world;
    // Grave Chains: from the caster to the flying hook, then to the enemy being dragged in. Kamaw's are a real steel chain from his hand with
    // the sickle blade on the far end: spinning while it flies, biting into the floor (Gravehook), or hooked on the victim (Hook and Drag).
    type Chain = {
      from: { x: number; y: number };
      to: { x: number; y: number };
      palette: MagicLook['palette'];
      steel?: { blade: 'spin' | 'hooked' | 'embedded'; toZ: number; fromZ?: number; scarf?: boolean; reel?: number };
    };
    const chains: Chain[] = [];
    // A steel chain starts at the ring on the end of the sickle's handle in his hand (it is a chained weapon, like nunchucks).
    const ringOf = (f: FighterEntity): { from: { x: number; y: number }; fromZ: number } => {
      const t = f.view?.chainTip();
      if (!t) return { from: { x: f.x, y: f.y }, fromZ: 0.62 };
      const w = besideOnScreen(f.x, f.y, t.x, t.z);
      return { from: { x: w.x, y: w.y }, fromZ: t.z };
    };
    const out = new Map<string, { x: number; y: number }>();
    for (const p of world.projectiles) {
      const caster =
        (p.def.payload.pull || p.def.look?.steelChain || p.def.look?.scarfChain) && p.def.look
          ? this.fighterByName(p.casterId)
          : null;
      if (!caster || !p.def.look) continue;
      const ring = p.def.look.steelChain || p.def.look.scarfChain ? ringOf(caster) : null;
      const steel = ring
        ? { blade: 'spin' as const, toZ: 0.55, fromZ: ring.fromZ, ...(p.def.look.scarfChain ? { scarf: true } : {}) }
        : undefined;
      chains.push({
        from: ring?.from ?? { x: caster.x, y: caster.y },
        to: { x: p.x, y: p.y },
        palette: p.def.look.palette,
        ...(steel ? { steel } : {}),
      });
      if (steel) out.set(p.casterId, { x: p.x, y: p.y });
    }
    // Gravehook Launch: the tether from the thrower to the sickle embedded in the ground.
    for (const t of world.tethers()) {
      const caster = this.fighterByName(t.casterId);
      const look = caster?.caster
        ? ABILITY_SLOTS.map((sl) => caster.caster!.def(sl)).find((d) => d.delivery.type === 'leap' && d.delivery.anchor)
            ?.look
        : undefined;
      if (!caster || !look) continue;
      const ring = look.steelChain || look.scarfChain ? ringOf(caster) : null;
      // Scarves: the nearer he is slung to the hook, the more of the line has been drawn back into his sleeve.
      const dNow = Math.hypot(t.x - caster.x, t.y - caster.y);
      const d0 = this.tetherStart.get(t.casterId) ?? dNow;
      if (!this.tetherStart.has(t.casterId)) this.tetherStart.set(t.casterId, dNow);
      const pulled = Math.min(0.65, Math.max(0, 1 - dNow / Math.max(0.5, d0)));
      const steel = ring
        ? {
            blade: 'embedded' as const,
            // A knife stands in the floor on its blade, the line tied to the top of it; a sickle lies hooked flat.
            toZ: look.scarfChain ? 0.3 : 0.05,
            fromZ: ring.fromZ,
            ...(look.scarfChain ? { scarf: true, reel: pulled } : {}),
          }
        : undefined;
      chains.push({
        from: ring?.from ?? { x: caster.x, y: caster.y },
        to: { x: t.x, y: t.y },
        palette: look.palette,
        ...(steel ? { steel } : {}),
      });
      if (steel) out.set(t.casterId, { x: t.x, y: t.y });
    }
    world.forEachPull((casterId, targetId) => {
      const caster = this.fighterByName(casterId);
      const target = this.fighterByName(targetId);
      const kit = caster?.caster;
      const look = kit ? ABILITY_SLOTS.map((s) => kit.def(s)).find((d) => d.payload.pull)?.look : undefined;
      if (!caster || !target || !look) return;
      const ring = look.steelChain || look.scarfChain ? ringOf(caster) : null;
      const steel = ring
        ? { blade: 'hooked' as const, toZ: 0.3, fromZ: ring.fromZ, ...(look.scarfChain ? { scarf: true } : {}) }
        : undefined;
      chains.push({
        from: ring?.from ?? { x: caster.x, y: caster.y },
        to: { x: target.x, y: target.y },
        palette: look.palette,
        ...(steel ? { steel } : {}),
      });
      if (steel) out.set(casterId, { x: target.x, y: target.y });
    });
    // Pusaran Sabit: the sabit whirls round him on its chain, the blade a little behind the turning body so the chain trails with the momentum.
    for (const f of this.fighters) {
      const fl = f.caster?.cast?.def.id === 'pusaranSabit' ? world.flurryOf(f.name) : null;
      if (!fl || !f.view) continue;
      const ring = ringOf(f);
      const turn = Math.max(0, Math.min(1, (fl.ageS - 0.1) / 1.15)) * 3 * Math.PI * 2 - 0.9;
      const reach = fl.blow >= 3 ? 2.3 : 1.7;
      const to = { x: f.x + Math.cos(turn) * reach, y: f.y + Math.sin(turn) * reach };
      chains.push({
        from: ring.from,
        to,
        palette: f.caster!.cast!.def.look?.palette ?? { deep: 0, hot: 0, bright: 0, core: 0 },
        steel: { blade: 'spin', toZ: 0.7 + 0.1 * Math.sin(turn * 2), fromZ: ring.fromZ },
      });
      out.set(f.name, to);
    }
    // When the sickle comes free (it missed, or the drag is over) the chain reels it back into the hand instead of it vanishing.
    for (const id of [...this.tetherStart.keys()])
      if (!world.tethers().some((t) => t.casterId === id)) this.tetherStart.delete(id);
    for (const [id, last] of this.sickleOut) {
      if (out.has(id)) continue;
      const caster = this.fighterByName(id);
      const look = caster?.caster
        ? ABILITY_SLOTS.map((sl) => caster.caster!.def(sl)).find((d) => d.look?.steelChain || d.look?.scarfChain)?.look
        : undefined;
      if (caster && look)
        this.sickleReturn.set(id, {
          x: last.x,
          y: last.y,
          t: 0,
          palette: look.palette,
          scarf: look.scarfChain === true,
        });
    }
    this.sickleOut = out;
    for (const [id, r] of this.sickleReturn) {
      const caster = this.fighterByName(id);
      // Steel reels in at once; scarves are gathered up into the sleeve more slowly so the bunching can be seen.
      r.t += frameDtS / (r.scarf ? 0.55 : 0.28);
      if (!caster || r.t >= 1 || out.has(id)) {
        this.sickleReturn.delete(id);
        continue;
      }
      const k = r.t * r.t;
      const ring = ringOf(caster);
      chains.push({
        from: ring.from,
        to: { x: r.x + (ring.from.x - r.x) * k, y: r.y + (ring.from.y - r.y) * k },
        palette: r.palette,
        steel: {
          blade: 'spin',
          toZ: 0.55 + (ring.fromZ - 0.55) * k,
          fromZ: ring.fromZ,
          ...(r.scarf ? { scarf: true, reel: r.t } : {}),
        },
      });
    }
    for (const f of this.fighters)
      if (f.view && f.def.effects.held === 'sickle')
        f.view.sickleOut = out.has(f.name) || this.sickleReturn.has(f.name);
    const impacts = this.impacts.splice(0, this.impacts.length);
    const dust = this.frameDust.splice(0, this.frameDust.length);
    const limbFlames = this.frameFlames.splice(0, this.frameFlames.length);
    this.limbFlameStrength = limbFlames.reduce((m, l) => Math.max(m, l.strength), 0);
    this.resumeFlashS += frameDtS;
    for (const b of world.beams) {
      const portal = b.def.look?.portal;
      if (portal)
        riftCircles.push({
          x: b.from.x,
          y: b.from.y,
          dirX: b.dir.x,
          dirY: b.dir.y,
          open: 1,
          radiusM: portal.radiusM,
          palette: b.def.look!.palette,
        });
    }
    this.ageGhosts(frameDtS);
    this.vfx.update(frameDtS, {
      riftCircles,
      skyOrbs,
      magix: this.abilities?.world.magix,
      hearts: world.hearts.map((h) => ({
        x: h.x,
        y: h.y,
        ageS: h.ageS,
        fuseS: h.def.delivery.type === 'projectile' && h.def.delivery.heart ? h.def.delivery.heart.fuseS : 1,
      })),
      stone: this.abilities?.world.stone,
      seals: this.abilities?.world.seals.list,
      wards: this.wardViews(),
      witch: this.witchScene(frameDtS),
      shades: this.shadeScene(),
      rift: this.abilities
        ? {
            world: this.abilities.world.rift,
            // Rift Emergence's exit is secret from the other side until he comes out of it.
            hides: (id) =>
              !this.match?.spectate && (this.fighterByName(id) ?? this.playerFighter).team !== this.playerFighter.team,
            look: (id) => {
              const { look } = (this.fighterByName(id) ?? this.playerFighter).def;
              return { colour: look.limb, outline: look.outline, widthM: look.limbWidthM };
            },
          }
        : undefined,
      crystalWalls: this.abilities?.world.crystalWalls,
      sound: this.abilities?.world.sound,
      water: this.abilities
        ? {
            world: this.abilities.world.water,
            at: (id) => {
              const o = this.fighters.find((x) => x.name === id);
              return o ? { x: o.x, y: o.y } : null;
            },
            wards: this.fighters.filter((x) => x.buff?.shotWard && !x.combatant.isKo).map((x) => ({ x: x.x, y: x.y })),
          }
        : undefined,
      ink: this.abilities
        ? {
            world: this.abilities.world.ink,
            at: (id) => {
              const f = id ? this.fighterByName(id) : null;
              return f
                ? {
                    x: f.x,
                    y: f.y,
                    lift: f.hop.heightM + f.abilityLift,
                    lean: f.view?.motion ?? 0,
                    lie: Math.min(1, Math.abs(f.tilt) / 1.3),
                    facing: f.facing,
                    depth: f.view?.root.zIndex,
                  }
                : null;
            },
          }
        : undefined,
      limbFlames,
      exhausts: this.fighters.flatMap((f) => {
        const rush = f.caster?.cast?.def.castItem === 'hydraulics' ? world.assaultOf(f.name) : null;
        if (!rush) return [];
        // Full thrust while he rushes in, and a kick of it behind every blow.
        const power = rush.phase === 'approach' ? 1 : 0.75 * (1 - rush.t / 0.45);
        if (power <= 0.05) return [];
        const { x: dirX, y: dirY } = rush.dir;
        return [{ x: f.x - dirX * 0.32, y: f.y - dirY * 0.32, z: 1.05 + f.hop.heightM, dirX, dirY, power }];
      }),
      levitations: this.levitations.map((l) => {
        const k = Math.min(1, l.ageS / l.riseS);
        const sz = l.prop.size;
        return {
          x: l.at.x,
          y: l.at.y,
          heightM: l.spec.heightM * k,
          k,
          radiusM: Math.max(0.35, Math.max(sz.w, sz.d) / 2),
          palette: l.f.caster?.def('a2').look?.palette ?? {
            deep: 0x2a1650,
            hot: 0x8a4fe0,
            bright: 0xc7a1ff,
            core: 0xf4eaff,
          },
        };
      }),
      aim: this.ultAim ?? this.pointAimState ?? this.throwAim,
      impacts,
      dust,
      projectiles: world.projectiles,
      zones: world.zones,
      clouds: world.clouds,
      grenades: world.grenades,
      funnels: world.funnels,
      nets: this.thrownNets(world.prisons),
      cages: world.cages,
      fields,
      drains: this.liveDrains(frameDtS).map((d) => {
        const chest = (f: FighterEntity) => ({ x: f.x, y: f.y, z: f.hop.heightM + 1.1 });
        return {
          from: chest(d.target),
          to: chest(d.by),
          ageS: d.ageS,
          count: d.count,
          palette: d.by.caster?.def('a1').look?.palette ?? DRAIN_FALLBACK,
        };
      }),
      afflicted: this.fighters.flatMap((o) =>
        o.combatant.muteLeftS > 0 || o.combatant.shatterLeftS > 0 || o.combatant.ageLeftS > 0 || this.isFrozen(o)
          ? [
              {
                x: o.x,
                y: o.y,
                muteS: o.combatant.muteLeftS,
                shatterS: o.combatant.shatterLeftS,
                ageS: o.combatant.ageLeftS,
                frozen: this.isFrozen(o),
                heldHits: this.stopHits.get(o.name) ?? 0,
                heightM: headTop(o),
              },
            ]
          : [],
      ),
      rewindTrails: world.rewinds.flatMap((r) =>
        r.replayLeftS > 0
          ? [
              {
                path: r.path,
                k: 1 - r.replayLeftS / Math.max(0.01, r.replayTotalS),
                palette: r.def.look?.palette ?? null,
              },
            ]
          : [],
      ),
      rewindMarks: world.rewinds.flatMap((r) =>
        r.replayLeftS <= 0
          ? [
              {
                x: r.origin.x,
                y: r.origin.y,
                k: r.ageS / Math.max(0.1, r.def.delivery.type === 'rewindTime' ? r.def.delivery.durationS : 4),
                palette: r.def.look?.palette ?? null,
              },
            ]
          : [],
      ),
      decoys: world.decoys.map((d) => ({
        x: d.x,
        y: d.y,
        dirX: d.dir.x,
        ageS: d.ageS,
        lifeS: d.lifeS,
        palette: d.def.look?.palette ?? null,
      })),
      fists: this.fighters.flatMap((f) => {
        const fo = world.fistOf(f.name);
        if (!fo) return [];
        const arm = f.view?.frontArm();
        const put = (p: { x: number; z: number }) => besideOnScreen(f.x, f.y, p.x, p.z);
        const chest = { x: f.x, y: f.y, z: 1.15 };
        const [shoulder, elbow, hand] = arm ? [put(arm[0]), put(arm[1]), put(arm[2])] : [chest, chest, chest];
        const z = shoulder.z;
        return [{ x: f.x, y: f.y, z, elbow, hand, dirX: fo.dirX, dirY: fo.dirY, extentM: fo.extentM }];
      }),
      engines: world.repairs.flatMap((r) => {
        const owner = this.fighterByName(r.casterId);
        const d = r.def.delivery;
        if (!owner?.view || d.type !== 'repair') return [];
        return [
          {
            x: r.x,
            y: r.y,
            ownerX: owner.x,
            ownerY: owner.y,
            ...this.bodyAnchor(owner, owner.view.shoulderRiseM * (owner.def.sizeScale ?? 1)),
            k: Math.max(0, r.hp / d.engineHp),
            cut: r.wireCut,
            ageS: r.ageS,
            palette: r.def.look?.palette ?? null,
          },
        ];
      }),
      launchers: world.launchers.flatMap((set) => {
        const owner = this.fighterByName(set.casterId);
        const d = set.def.delivery;
        if (!owner?.view || d.type !== 'buff' || !d.launchers) return [];
        const l = d.launchers;
        const anchor = this.bodyAnchor(owner, owner.view.shoulderRiseM * (owner.def.sizeScale ?? 1));
        return set.hp.map((hp, k) => ({
          casterId: set.casterId,
          x: owner.x,
          y: owner.y,
          shoulderZ: anchor.neckZ,
          dx: anchor.neckDx,
          rot: anchor.rot,
          // On his back: the side he is not facing.
          side: (k % 2 === 0 ? -owner.facing : owner.facing) as -1 | 1,
          k: Math.max(0, hp / l.hp),
          charge: Math.max(0, Math.min(1, 1 - (set.fireInS[k] ?? 0) / l.intervalS)),
          palette: set.def.look?.palette ?? null,
        }));
      }),
      pylons: world.pylons.pylons.map((p) => ({
        x: p.x,
        y: p.y,
        z: p.z,
        ageS: p.ageS,
        hpK: Math.max(0, p.hp / p.maxHp),
        laser: p.laser,
        locked: p.locked,
        lockK: p.locked ? Math.min(1, (p.laserS - (p.spec.telegraphS - p.spec.lockS)) / p.spec.lockS) : 0,
        laserK: p.laser === 'aim' ? p.laserS / p.spec.telegraphS : p.laser === 'fire' ? p.laserS / p.spec.beamS : 0,
        dirX: p.dirX,
        dirY: p.dirY,
        endX: p.endX,
        endY: p.endY,
        widthM: p.spec.widthM,
        litS: p.spec.beamS,
        hurtS: p.hurtS,
        standK: p.phase === 'leave' ? Math.max(0, 1 - p.phaseS / PYLON_LEAVE_S) : 1,
      })),
      siegeCharges: this.fighters.flatMap((f) => {
        const cast = f.caster?.cast;
        const b = cast?.def.delivery;
        if (!cast || b?.type !== 'projectile' || !b.chargeAim || cast.phase !== 'windup') return [];
        const aim = this.abilities?.lockedAimOf(f.name);
        if (!aim) return [];
        const dir = { x: aim.x - f.x, y: aim.y - f.y };
        const l = Math.hypot(dir.x, dir.y) || 1;
        const ux = dir.x / l;
        const uy = dir.y / l;
        const from = { x: f.x + ux * 0.45, y: f.y + uy * 0.45 };
        const far = { x: from.x + ux * b.maxRangeM, y: from.y + uy * b.maxRangeM };
        // The shot stops at the first wall or piece of furniture, so the line does too.
        const block = this.abilities?.blocked(from, far, true) ?? null;
        const reach = b.maxRangeM * (block ?? 1);
        const arm = f.view?.frontArm();
        return [
          {
            x: f.x,
            y: f.y,
            dirX: ux,
            dirY: uy,
            endX: from.x + ux * reach,
            endY: from.y + uy * reach,
            hand: arm ? besideOnScreen(f.x, f.y, arm[2].x, arm[2].z) : { x: f.x, y: f.y, z: 1.05 },
            k: Math.min(1, cast.t / Math.max(0.01, cast.def.castS)),
            widthM: b.radiusM * 2,
          },
        ];
      }),
      drones: world.drones.map((dr) => {
        const d = dr.def.delivery;
        return {
          x: dr.x,
          y: dr.y,
          ageS: dr.ageS,
          k: d.type === 'drone' ? dr.hp / d.hp : 1,
          aimX: dr.aimX,
          aimY: dr.aimY,
          palette: dr.def.look?.palette ?? null,
        };
      }),
      barriers: this.fighters.flatMap((f) => {
        const c = f.combatant;
        // A stolen persona's shield is not drawn: a bubble would give away which of the two is the copy (owner brief: no illusion effects).
        if (c.barrierHp <= 0 || f.persona) return [];
        const look = f.caster
          ? ABILITY_SLOTS.map((sl) => f.caster!.def(sl)).find((d) => d.delivery.type === 'barrier')?.look
          : undefined;
        return [
          {
            x: f.x,
            y: f.y,
            k: c.barrierHp / Math.max(1, c.barrierMaxHp),
            hitS: c.barrierHitS,
            palette: look?.palette ?? null,
            sonic: look?.barrierStyle === 'sonic',
          },
        ];
      }),
      whirls: this.fighters.flatMap((f) => {
        const w = f.caster?.cast?.def.id === 'humanSickleBeyblade' ? null : world.whirlOf(f.name); // Kamaw's spin has its own look
        return w ? [{ x: f.x, y: f.y, ...w, palette: f.caster?.cast?.def.look?.palette ?? null }] : [];
      }),
      parries: world.parries.flatMap((p) => {
        const c = this.fighterByName(p.casterId);
        return c ? [{ x: c.x, y: c.y, k: p.leftS / p.totalS, palette: p.def.look?.palette ?? null }] : [];
      }),
      // Puncture Point: a nerve pulse runs through whoever has every ability locked.
      disrupted: this.fighters.flatMap((f) =>
        f.caster?.sealedAll && !f.combatant.isKo
          ? [{ x: f.x, y: f.y, h: f.hop.heightM, leftS: f.caster.sealedLeftS }]
          : [],
      ),
      marks: world.marks.flatMap((m) => {
        const t = this.fighterByName(m.targetId);
        return t ? [{ x: t.x, y: t.y, phase: m.phase, ageS: m.ageS }] : [];
      }),
      telegraphs: world.telegraphs,
      rooted: world.telegraphs.flatMap((tg) =>
        [...(tg.gripped ?? [])].flatMap((id) => {
          const f = this.fighterByName(id);
          return f ? [{ x: f.x, y: f.y }] : [];
        }),
      ),
      lanes: this.fighters.flatMap((f) =>
        f.pounceLane && !f.combatant.isKo
          ? [{ x: f.x, y: f.y, toX: f.pounceLane.toX, toY: f.pounceLane.toY, widthM: 0.7, k: f.pounceLane.k }]
          : [],
      ),
      hails: world.hails,
      slideTrail: world.slideTrail,
      fx,
      burning,
      charges,
      auras,
      hearths: this.fighters.filter(
        (f) => f.view && !f.combatant.isKo && f.def.capabilities.usesFireEffects && f.def.effects.head === 'flame',
      ),
      trails,
      beams: world.pours.length > 0 ? [...world.beams, ...world.pours] : world.beams,
      throatOf: (id) => {
        const view = this.fighterByName(id)?.view;
        const throat = view?.throat();
        return throat ? { ...throat, depth: view!.root.zIndex } : null;
      },
      beyblades: this.fighters.flatMap((f) => {
        const w = f.caster?.cast?.def.id === 'humanSickleBeyblade' ? world.whirlOf(f.name) : null;
        return w && f.view
          ? [
              {
                x: f.x,
                y: f.y,
                lift: f.abilityLift,
                angle: f.view.spinAngle,
                radiusM: w.radiusM,
                ending: w.ending ?? 0,
              },
            ]
          : [];
      }),
      chains,
      smoke,
    });
  }

  /** Props for tests and the debug hook. */
  get propStates(): PropState[] {
    return this.props?.states ?? [];
  }

  /** Peak jump height (animation blending), from the fighter's own data. */
  private peakHop(f: FighterEntity): number {
    return f.def.movement.jumpSpeedMps ** 2 / (2 * f.def.movement.hopGravityMps2);
  }

  /** Pose, reactions, knockdown tilt and bars for one fighter; returns its drawn position. */
  private renderFighter(f: FighterEntity, alpha: number, frameDtS: number): { x: number; y: number } {
    const x = f.prev.x + (f.curr.x - f.prev.x) * alpha;
    const y = f.prev.y + (f.curr.y - f.prev.y) * alpha;
    const heightM = f.prevHop + (f.hop.heightM - f.prevHop) * alpha;
    if (!f.view) return { x, y };
    const c = f.combatant;
    const v = f.body?.linvel() ?? { x: 0, y: 0 };
    const down = c.state === 'knockdown' || c.state === 'ko';

    // Out of the fight for 3 s (owner, 12/11/2026): no attack, cast, block, dodge, aim or hit.
    const fighting =
      f.combo.attack !== null ||
      f.scriptedAttack !== null ||
      f.caster?.cast != null ||
      c.state !== 'free' ||
      c.hp < f.calmHp ||
      f.carrying !== null ||
      (f === this.playerFighter && this.targeting !== null) ||
      (this.abilities?.world.illusionOf(f.name) ?? null) !== null;
    f.calmS = fighting ? 0 : f.calmS + frameDtS;
    f.calmHp = c.hp;
    const charging = f.driveVelocity !== null && f.caster?.cast?.def.delivery.type === 'dash';
    const stance = monkStance(f);
    let pose = f.animator.update(this.isFrozen(f) ? 0 : frameDtS, {
      speedMps: down || c.state === 'stunned' || c.state === 'gettingUp' ? 0 : Math.hypot(v.x, v.y),
      maxSpeedMps: f.def.movement.maxSpeedMps,
      size: (f.def.sizeScale ?? 1) * f.growth,
      // Jump height over what the feet stand on: standing on a desk is not being in the air.
      heightM: Math.max(0, heightM - (f.hop.floorM ?? 0)),
      peakHeightM: this.peakHop(f),
      verticalSpeedMps: f.hop.verticalSpeedMps,
      // Walk unless sprinting (Shift) or driven by a charge (owner, 12/11/2026).
      sprinting: f.sprinting || charging,
      relaxed: f.calmS >= RELAX_AFTER_S,
      backwards: v.x * f.aim.x + v.y * f.aim.y < -0.4 * Math.hypot(v.x, v.y),
    });
    if (isWielded(f.weaponKind) && !down) pose = wieldPose(pose, f.weaponKind, f.weaponForm);
    const rifter = f.idleStyle === 'rift';
    const attack = f.combo.attack;
    if (attack) pose = strikePose(pose, f.strikeClip(attack.animationState, f.combo.variant), f.combo.progress, attack);
    // The poison jar comes out of the coat pocket part-way through the heavy's wind-up and is gone at the smash.
    {
      const total = attack ? attack.windupS + attack.activeS + attack.recoveryS : 1;
      const tWind = attack ? attack.windupS / total : 1;
      const p = f.combo.progress;
      const cast = f.caster?.cast;
      f.view.jar =
        attack?.id === 'jar-smash' && p > tWind * 0.4 && p < tWind + (attack.activeS / total) * 0.4
          ? Math.min(1, (p - tWind * 0.4) / (tWind * 0.3))
          : // Toxic Jar (spell): the jar is in the throwing hand for the whole wind-up and leaves it at the throw.
            cast?.def.id === 'toxicJar' && cast.phase === 'windup'
            ? Math.min(1, cast.t / 0.12)
            : 0;
      f.view.grenade = cast?.def.id === 'grenade' && cast.phase === 'windup' ? Math.min(1, cast.t / 0.1) : 0;
    }
    if (f.scriptedAttack) {
      const sa = f.scriptedAttack;
      pose = strikePose(pose, sa.clip, Math.min(1, sa.t / attackDuration(sa.timing)), sa.timing);
    }
    pose = this.clashPose(f, pose);
    pose = this.fallAndLandPose(f, pose, frameDtS);
    if (f === this.playerFighter && this.ultAimPoint) {
      // Jump preparation: a deep, springy crouch held (with a little bounce) while aiming.
      this.aimPrepT += frameDtS;
      pose = abilityPose(
        pose,
        f.caster ? this.poseId(f, f.caster.def(this.leapSlot)) : '',
        'windup',
        0.85 + 0.15 * Math.sin(this.aimPrepT * 7),
        false,
      );
    }
    // Age Acceleration: the body ages in front of you (greys and hunches over about 0.7 s), holds, then comes back to normal.
    {
      const left = f.combatant.ageLeftS;
      f.agePeakS = left > 0 ? Math.max(f.agePeakS, left) : 0;
      f.view.aged = left > 0 ? Math.min(1, (f.agePeakS - left) / 0.7, left / 0.9) : 0;
    }
    if (f.view.aged > 0) pose = { ...pose, lean: pose.lean + f.view.aged * 0.35, head: pose.head + f.view.aged * 0.25 };
    f.view.tickSlash(frameDtS);
    const cast = f.caster?.cast;
    const locomotion = pose;
    // A rocket fist outlasts its cast: he stays braced in the punch until it is back on his arm.
    const fist = c.isKo ? null : (this.abilities?.world.fistOf(f.name) ?? null);
    if (fist) pose = abilityPose(pose, fist.ability, 'recovery', fist.k, false, false);
    else if (cast && f.caster) {
      pose = abilityPose(
        pose,
        this.poseId(f, cast.def),
        cast.phase,
        f.caster.phaseProgress,
        f.abilityLift > 0.05,
        f.driveVelocity !== null,
        this.abilities?.world.grabOutcome(f.name),
      );
      const assault = this.abilities?.world.assaultOf(f.name) ?? this.lastBlow(f);
      if (assault) pose = assaultPose(pose, assault, cast.def.id);
      const spin = this.abilities?.world.spinOf(f.name);
      if (spin) pose = spinPose(pose, spin);
      const barrage = this.abilities?.world.barrageOf(f.name);
      if (barrage) pose = barragePose(pose, barrage);
      // Kamaw: his flurries follow the blow that has just landed; the beyblade is a tight crouch, the sickle held out.
      const kamawFlurry = this.abilities?.world.flurryOf(f.name);
      if (kamawFlurry) pose = kamawFlurryPose(pose, kamawFlurry, cast.def.id, locomotion);
      const pulled = cast.def.id === 'jeratRawa' ? this.abilities?.world.pullOf(f.name) : null;
      if (pulled) pose = jeratKneePose(pose, pulled);
      if (cast.def.id === 'humanSickleBeyblade' && (this.abilities?.world.whirlOf(f.name) || cast.phase === 'windup'))
        pose =
          cast.phase === 'windup'
            ? blendPose(pose, beybladePose(pose), f.caster.phaseProgress ** 2)
            : beybladePose(pose);
      const swoop = this.abilities?.world.swoopOf(f.name);
      if (swoop !== null && swoop !== undefined) pose = swoopPose(pose, swoop);
      f.view.gale = typeof swoop === 'number' ? swoopWind(swoop) : null;
      const judgement = this.abilities?.world.judgementOf(f.name);
      if (judgement) pose = judgementPose(pose, judgement);
      // A slashing knife leaves its red ribbon (Rending Flurry).
      const slashLook = cast.def.look?.slash;
      const d = cast.def.delivery;
      f.view.slash =
        assault?.phase === 'stab' && slashLook && d.type === 'assault'
          ? { index: assault.stab, last: assault.stab >= d.stabs - 1, ...slashLook }
          : judgement?.phase === 'cut' && slashLook && d.type === 'judgement'
            ? { index: judgement.cuts, last: judgement.cuts >= d.strikes, ...slashLook }
            : d.type === 'dash' && slashLook && f.driveVelocity
              ? { index: 0, last: true, ...slashLook }
              : null;
    } else {
      f.view.slash = null;
      f.view.gale = null;
    }
    // Death Mark: he sinks into a stalking crouch while it charges, and his eyes burn red once it is ready.
    const mark = this.abilities?.world.markOf(f.name);
    f.stalkAmount += ((mark?.phase === 'stalk' ? 1 : 0) - f.stalkAmount) * smoothing(10, frameDtS);
    f.eyeGlowAmount += ((mark?.phase === 'ready' ? 1 : 0) - f.eyeGlowAmount) * smoothing(14, frameDtS);
    if (f.stalkAmount > 0.01) pose = stalkPose(pose, f.stalkAmount);
    f.view.eyeGlow = f.eyeGlowAmount;

    // Carrying overhead: arms up (blended); a throw whips them forward for a moment.
    const carryTarget = f.carrying && !f.spinHold ? this.liftProgress(f) : 0; // the arms rise with the lift
    f.carryWeight += (carryTarget - f.carryWeight) * smoothing(16, frameDtS);
    if (f.carryWeight > 0.01) pose = blendPose(pose, carryPose(pose), f.carryWeight);
    if (f.throwFollowS > 0) {
      f.throwFollowS = Math.max(0, f.throwFollowS - frameDtS);
      pose = blendPose(pose, throwPose(pose), Math.min(1, f.throwFollowS / 0.12));
    }
    // His portals have the last word on his body: walking into one, or throwing a limb through one.
    if (this.abilities) {
      pose = riftCasterPose(this.abilities.world.rift, f.name, pose);
      pose = soundCasterPose(this.abilities.world.sound, f.name, pose);
      pose = witchCasterPose(this.abilities.world.witch.list, f.name, pose, this.simTimeS);
    }

    // The Masterpiece: the brush is on the page, wherever the stroke has got to.
    const page = this.abilities?.world.ink.masterpieces.find((m) => m.casterId === f.name);
    const tip = page && !c.isKo ? brushOnPage(page, iso) : null;
    f.view.painting = null;
    if (page && tip) {
      const at = iso(f.x, f.y);
      const size = (f.def.sizeScale ?? 1) * f.growth;
      const on = { x: Math.abs(tip.x - at.x) / size, y: (tip.y - at.y) / size };
      const k = Math.min(1, page.ageS / 0.25);
      pose = paintingPose(pose, on.x, -on.y, k);
      f.view.painting = { ...on, k };
    }

    if (down) pose = { ...pose, ...LOOSE };
    // One action runs into the next: a combo flows on from where the last blow left the body.
    pose = f.handover.next(
      attack
        ? `${attack.id}|${f.combo.variant}`
        : cast
          ? `cast ${cast.def.id}`
          : f.scriptedAttack
            ? 'scripted'
            : stance,
      pose,
      frameDtS,
    );

    // Reactions blend in and out smoothly.
    // Dodging plays the character's own Dodge clip below (roll or flame), not a reaction pose.
    const reaction = c.state === 'guarding' ? 'block' : c.state === 'stunned' ? 'flinch' : null;
    if (reaction) f.lastReaction = reaction;
    // A fresh blow (the time left jumps up) throws him again, the other way from the last one.
    if (c.stunned > f.hurtLeftS + 0.05) {
      f.blows++;
      f.hurtAgeS = 0;
    }
    f.hurtLeftS = c.stunned;
    f.hurtAgeS += frameDtS;
    f.reactWeight += ((reaction ? 1 : 0) - f.reactWeight) * smoothing(reaction === 'flinch' ? 30 : 18, frameDtS);
    if (f.lastReaction && f.reactWeight > 0.01) {
      const block = f.lastReaction === 'block';
      const reacting = rifter
        ? (block ? riftBlockPose : riftFlinchPose)(pose)
        : block
          ? guardPose(pose, f.idleStyle)
          : hurtPose(pose, f.idleStyle, f.blows, f.hurtAgeS);
      pose = blendPose(pose, reacting, f.reactWeight);
    }
    // Falling, lying and getting up are keyed animations (owner, 11/11/2026); tilt is smoothed so a KO from any pose blends in.
    let lift = 0;
    let tiltTarget = 0;
    // Riftwalker knocked out drops to one knee before he falls.
    const kneeling = rifter && c.state === 'ko' && c.downTimeS < RIFT_KNEEL_S;
    if (kneeling) pose = riftDefeatPose(pose, c.downTimeS / 0.3);
    const fallTimeS = rifter && c.state === 'ko' ? c.downTimeS - RIFT_KNEEL_S : c.downTimeS;
    const frame =
      down && !kneeling
        ? knockdownFrame(pose, fallTimeS, c.downFacing)
        : c.state === 'gettingUp'
          ? riseFrame(pose, c.getUpProgress, c.downFacing, f.idleStyle)
          : null;
    if (frame) {
      pose = !rifter
        ? frame.pose
        : c.state === 'gettingUp'
          ? riftRisePose(frame.pose, c.getUpProgress)
          : riftDownPose(frame.pose, fallTimeS, c.downFacing);
      tiltTarget = frame.tiltRad;
      lift = frame.liftM;
    }
    // The rabbit falls its own way: over backwards, not laid flat like a man.
    f.view.animalFaintS = down && f.view.animal ? c.downTimeS : undefined;
    if (f.view.animal) {
      tiltTarget = 0;
      lift = 0;
    }
    // Goliath: the caught fist, the counter punch and the shrug that replaces a knockdown override whatever else the body was doing.
    if (!c.isKo) {
      if (f.caughtS > 0) pose = caughtPose(pose);
      else if (f.catchS > 0) pose = catchPose(pose);
      else if (f.counterS > 0)
        pose = f.counterPush
          ? pushPose(pose, f.counterS / COUNTER_SWING_S)
          : counterPose(pose, f.counterS / COUNTER_SWING_S);
      else if (c.shrugS > 0) pose = shrugPose(pose, c.shrugS / SHRUG_S);
    }
    // Vampiric Devour: the biter folds over the neck, the one bitten is dragged in and goes slack (both drawn here so it works the same in every battle).
    const devour = !c.isKo && this.abilities ? this.abilities.world.devourOf(f.name, this.abilities) : null;
    if (devour) pose = devourPose(pose, devour);
    // Vigorous Infection: the biter's head rears and snaps with each bite; the bitten one is jolted by each.
    const infection = !c.isKo && this.abilities ? this.abilities.world.infectionOf(f.name, this.abilities) : null;
    if (infection) pose = infectionPose(pose, infection);
    if (f.minionPose && !c.isKo) pose = minionPose(pose, f.minionPose, this.simTimeS);
    // Both hands stay on a warrior's spear between pokes, standing or walking.
    if (f.def.effects.held === 'tribal-spear' && !c.isKo && !f.combo.attack) pose = spearGuardPose(pose);
    // Spin Cycle (spec 5.5): the swung fighter hangs from the leg the swinger has taken, body flung out level with the floor, feet to the hand.
    const spun = !c.isKo && this.abilities ? this.abilities.world.spunBy(f.name, this.abilities) : null;
    if (spun) {
      const out = iso(spun.outX, spun.outY);
      tiltTarget = (out.x >= 0 ? -1 : 1) * f.facing * (Math.PI / 2) * 0.92 * spun.hold;
    }
    f.tilt += (tiltTarget - f.tilt) * smoothing(frame || spun ? 40 : 12, frameDtS);
    if (rifter && this.matchResult?.winner === f.team && c.state === 'free' && !f.combo.attack) {
      f.wonS += frameDtS;
      pose = riftVictoryPose(pose, f.def.bones, f.wonS);
    } else f.wonS = 0;

    // Hit flash: white for a few frames, fading out at the end.
    let flash = f.flashS > 0 ? Math.min(1, f.flashS / 0.04) * f.flashPeak : 0;
    let flashColour = f.flashColour;
    if (c.isKo && f.finisherTint) {
      flash = f.finisherTint.amount;
      flashColour = f.finisherTint.colour;
    } else if (c.isKo && (f.koByFire || c.koByBurn)) {
      // Death by fire: the body chars dark as the flames take it, before it crumbles to ash.
      const char = Math.min(1, Math.max(0, c.koAge / (KO_DISSOLVE_FROM_S + 0.4)));
      if (char > flash) {
        flash = char * 0.9;
        flashColour = CHARCOAL;
      }
    }
    // The striker's little bounce off a landed blow.
    const bounce = f.recoilS > 0 ? 0.07 * Math.sin(Math.PI * (1 - f.recoilS / RECOIL_BOUNCE_S)) : 0;
    // Kenshiro's blades glow crimson under Focus Stance, and faintly when Sword Mastery is ready to be spent.
    {
      const mastery = f.caster?.kit.passive?.mastery;
      const target =
        f.buffSourceId === 'focusStance'
          ? 1
          : mastery && c.masteryStacks >= mastery.threshold
            ? 0.7
            : c.masteryEmpoweredS > 0
              ? 1
              : 0;
      f.focusNow += (target - f.focusNow) * smoothing(8, frameDtS);
      f.view.focus = f.focusNow;
    }
    // Prismor's Shard Blade: two crystal swords grow from his hands while it lasts and shatter when it ends; the blade finale and the
    // hammer slam show their own transformation through `weaponStrike`. Crystal Sovereign (his ultimate) grows a suit of crystal armour and
    // a two-handed longsword; the armour breaks or runs out on its own clock.
    {
      const armourEnded = c.takeCrystalBreak();
      const cast = f.caster?.cast;
      let kind: string | null = null;
      if (f.heldWeapon === 'blades') kind = 'blades';
      else if (f.heldWeapon === 'longsword') kind = 'longsword';
      if (kind) {
        if (f.weaponKind !== kind) f.weaponForm = 0; // a new crystal grows from nothing
        f.weaponKind = kind;
        f.weaponForm = Math.min(1, f.weaponForm + frameDtS * 4);
      } else if (f.weaponKind) {
        // It is over: the crystal shatters into fragments at his hands.
        this.abilities?.emit({
          kind: 'impact',
          ability: 'crystal',
          look: f.caster?.def('ult').look,
          vfx: 'crystal-shatter',
          sfx: 'crystal-shatter',
          x: f.x + f.facing * 0.5,
          y: f.y,
          radiusM: 1.2,
        });
        f.weaponKind = null;
        f.weaponForm = 0;
      }
      f.view.weapon = f.weaponKind ? { kind: f.weaponKind, form: f.weaponForm } : null;
      const strikeId = f.combo.attack?.id;
      const slammed = f.view.weaponStrike?.kind === 'hammer' ? f.view.weaponStrike.k : 1;
      f.view.weaponStrike =
        strikeId === 'shard-finale'
          ? { kind: 'finale', k: f.combo.progress }
          : strikeId === 'shard-hammer'
            ? { kind: 'hammer', k: f.combo.progress }
            : null;
      if (strikeId === 'shard-hammer' && attack) {
        // The head comes down: the floor splits under it whether or not anyone was there.
        const lands = (attack.windupS + 0.03) / (attack.windupS + attack.activeS + attack.recoveryS);
        if (slammed < lands && f.combo.progress >= lands)
          this.vfx?.breakGround({ x: f.x + f.aim.x * 1.35, y: f.y + f.aim.y * 1.35 }, 0.75, 0.62, f.aim);
      }
      // Crystal Prison: the crystal climbs both legs while it forms, and is solid once locked.
      const prison = this.abilities?.world.prisons.find((p) => p.targetId === f.name);
      const prisonD = prison?.def.delivery;
      const legTarget = !prison
        ? 0
        : prison.phase === 'held'
          ? 1
          : prisonD?.type === 'legTrap'
            ? Math.min(0.9, (prison.ageS / prisonD.reactS) * 0.9)
            : 0;
      if (prisonD) {
        f.view.legTrapVines = prisonD.type === 'legTrap' && prisonD.style === 'vines';
        f.view.legTrapNet = prisonD.type === 'legTrap' && prisonD.style === 'net';
      }
      f.view.legTrap += (legTarget - f.view.legTrap) * smoothing(legTarget > f.view.legTrap ? 12 : 30, frameDtS);
      // The Sovereign forms in stages: crystal gathers during the wind-up, the suit snaps whole when the buff begins.
      const sovereignCast = cast?.def.id === 'crystalSovereign' && f.caster ? cast : null;
      const forming = sovereignCast ? (sovereignCast.phase === 'windup' ? 0.5 * f.caster!.phaseProgress : 0.5) : 0;
      const armourTarget = c.crystalArmourHp > 0 ? 1 : forming;
      f.view.crystalArmour += (armourTarget - f.view.crystalArmour) * smoothing(armourTarget > 0 ? 9 : 30, frameDtS);
      if (Math.abs(f.view.crystalArmour - armourTarget) < 0.01) f.view.crystalArmour = armourTarget;
      // The armour's end: it bursts into crystal fragments, harder when the blows broke it than when its time ran out.
      if (armourEnded)
        this.abilities?.emit({
          kind: 'impact',
          ability: 'crystal',
          look: armourEnded === 'broke' ? f.caster?.def('ult').look : undefined,
          vfx: 'crystal-shatter',
          sfx: 'crystal-shatter',
          x: f.x,
          y: f.y,
          radiusM: armourEnded === 'broke' ? 2.2 : 1.4,
        });
    }
    // Psychic Barrier: when it breaks (or runs out) it bursts into floating fragments where he stands.
    if (c.takeBarrierBreak() && f.caster) {
      const bd = ABILITY_SLOTS.map((sl) => f.caster!.def(sl)).find((d) => d.delivery.type === 'barrier');
      if (bd)
        this.abilities?.emit({
          kind: 'impact',
          ability: bd.id,
          look: bd.look,
          vfx: 'barrier-break',
          sfx: bd.look?.barrierStyle === 'sonic' ? 'sonic-shatter' : 'barrier-break',
          x: f.x,
          y: f.y,
          radiusM: 1.4,
        });
    }
    // Wind Blade: the whole body turns, and the wings stay spread and beating hard.
    const whirl = this.abilities?.world.whirlOf(f.name);
    const beyCast = f.caster?.cast?.def.id === 'humanSickleBeyblade' ? f.caster.cast : null;
    const kamawSpin = this.abilities?.world.flurryOf(f.name);
    const spinCycle = this.abilities?.world.spinOf(f.name);
    const blow = f.combo.attack;
    const way = blow ? f.strikeClip(blow.animationState, f.combo.variant).turn : undefined;
    const turn = blow && way ? { way, k: turnAt(f.combo.progress, blow) } : null;
    if (beyCast) {
      // Human Sickle Beyblade: the body speeds up into the spin over the wrap, spins steadily while it runs, and slows as it ends.
      const rate =
        beyCast.phase === 'windup'
          ? Math.max(0, f.caster!.phaseProgress - 0.35) * 1.5
          : whirl
            ? 1 - (whirl.ending ?? 0)
            : 0.3;
      f.view.spinAngle = (f.view.spinAngle + frameDtS * Math.PI * 2 * 4 * rate) % (Math.PI * 2 * 64);
      const wrapIn =
        beyCast.phase === 'windup'
          ? Math.min(1, Math.max(0, (f.caster!.phaseProgress - 0.15) / 0.75))
          : whirl
            ? 1 - (whirl.ending ?? 0) * 0.9
            : Math.max(0, 1 - f.caster!.phaseProgress * 1.6);
      f.view.chainWrap = wrapIn;
    } else {
      f.view.chainWrap = 0;
      if (kamawSpin && f.caster?.cast?.def.id === 'pusaranSabit') {
        // Pusaran Sabit: three quick turns, then he plants for the slash.
        const a = kamawSpin.ageS;
        f.view.spinAngle = a > 0.1 && a < 1.25 ? ((a - 0.1) / 1.15) * 3 * Math.PI * 2 : 0;
      } else if (kamawSpin && f.caster?.cast?.def.id === 'heavyClub') {
        // Whirling Club: three full turns of the whole body with the club, each one finishing as its blow lands; then he stops and finds his balance.
        const a = kamawSpin.ageS;
        const turn = a < 0.5 ? 0 : a < 1.05 ? 1 : 2;
        const from = 0.05 + turn * 0.55;
        f.view.spinAngle = a > from && a < from + 0.35 ? ((a - from) / 0.35) * Math.PI * 2 : 0;
      } else if (kamawSpin && f.caster?.cast?.def.id === 'crescentExecution') {
        // Crescent Execution: a full turn one way, then a full turn back.
        const a = kamawSpin.ageS;
        f.view.spinAngle =
          a > 0.04 && a < 0.36
            ? ((a - 0.04) / 0.32) * Math.PI * 2
            : a > 0.4 && a < 0.78
              ? -((a - 0.4) / 0.38) * Math.PI * 2
              : 0;
      } else if (turn?.way === 'spin') {
        f.view.spinAngle = turn.k * Math.PI * 2;
      } else if (f.caster?.cast?.def.id === 'staffCyclone') {
        // Staff Cyclone: right round behind the staff.
        const k = f.caster.cast.phase === 'recovery' ? Math.min(1, f.caster.cast.t / 0.42) : 0;
        f.view.spinAngle = k < 1 ? (1 - (1 - k) ** 2) * Math.PI * 2 : 0;
      } else if (spinCycle?.phase === 'spin') {
        // Spin Cycle (Bohemeth): he turns on the spot as many times as the swing lasts, the swung fighter flying round with him.
        f.view.spinAngle = spinCycle.progress * spinCycle.turns * Math.PI * 2;
      } else f.view.spinAngle = whirl ? whirl.ageS * Math.PI * 2 * 3.2 : 0;
      // Cloud Somersault: once head over heels while it carries him; stopped short, he still comes round onto his feet.
      const over = this.abilities?.world.drivingDef(f.name)?.id === 'cloudSomersault';
      if (turn?.way === 'flip') f.view.flip = turn.k * Math.PI * 2;
      else if (over || f.view.flip > 0) {
        const turned = f.view.flip + (frameDtS * Math.PI * 2) / (over ? 0.5 : 0.24);
        f.view.flip = turned < Math.PI * 2 ? turned : over ? Math.PI * 2 - 0.001 : 0;
      }
    }
    // Winged fighters (Aerion) hover a little off the floor while standing, bobbing gently, and their wings follow what
    // they do: folded at rest, wide in the air, beating harder with momentum.
    let hoverLift = 0;
    const hoverM = f.view.hoverM;
    if (hoverM > 0) {
      const air = heightM + lift + f.abilityLift;
      // A fighter held by Crystal Prison is dragged down to the floor and kept there.
      const standing = air < 0.05 && !c.isKo && !c.trapped && c.state !== 'knockdown' && c.state !== 'dodging';
      f.hoverNow += ((standing ? 1 : 0) - f.hoverNow) * smoothing(8, frameDtS);
      hoverLift =
        hoverM *
        f.hoverNow *
        (c.ward ? f.seat : 1) *
        (1 + 0.22 * Math.sin(this.simTimeS * 2.4) + 0.3 * f.view.motion * Math.sin(this.simTimeS * 4.2));
      const moving = f.view.motion;
      // In Sky Dive's stoop the wings are folded tight.
      const stooping = (this.abilities?.world.swoopOf(f.name) ?? 0) > 0.56;
      const spreadTarget = stooping ? 0.05 : air > 0.25 ? 0.9 : 0.5 + 0.3 * moving;
      const flapTarget = whirl
        ? 1
        : stooping
          ? 0
          : air > 0.25
            ? 0.7
            : Math.min(0.5, moving * 0.15 + c.momentumStacks * 0.05);
      if (whirl) f.wingSpreadNow = 1;
      f.wingSpreadNow += (spreadTarget - f.wingSpreadNow) * smoothing(stooping ? 22 : 9, frameDtS);
      f.wingFlapNow += (flapTarget - f.wingFlapNow) * smoothing(7, frameDtS);
      f.view.wingSpread = f.wingSpreadNow;
      f.view.wingFlap = f.wingFlapNow;
    }
    // Celestial Annihilation: he floats up through the wind-up and settles as he recovers.
    const floating = f.caster?.cast;
    const float = floating?.def.look?.skyOrb;
    if (floating && float && !c.isKo) {
      const k = f.caster!.phaseProgress;
      hoverLift += float.floatM * (floating.phase === 'windup' ? Math.min(1, k * 4) : 1 - k);
    }
    // Vesper is drawn as a bat in Umbral Flight, and for a moment in his ordinary dodge (no extra invulnerability, TD-184).
    f.view.batForm = f.buff?.batForm || (c.state === 'dodging' && f.def.effects?.dodgeForm === 'bat') ? 1 : 0;
    const drawnHeight = heightM + lift + f.abilityLift + bounce + hoverLift;
    // Dodge (owner, 11/11/2026): each character's own Dodge clip from its Animation Profile.
    const dodge: DodgeLook = {};
    if (c.state === 'dodging') {
      const p = c.dodgeProgress;
      const clip = f.def.animation.clips.Dodge[0];
      if (clip?.kind === 'procedural' && clip.id === 'proc.dodge.flame') {
        dodge.flame = Math.min(1, p / 0.2, (1 - p) / 0.2);
        const o = screenSideToWorld(f.facing * 0.3);
        this.frameFlames.push({ points: [{ x: x + o.x, y: y + o.y, z: 0.8 }], strength: 0.9 });
      } else if (clip?.kind === 'procedural' && clip.id === 'proc.dodge.shade') {
        // Shroud: a low backward skitter, trailing dark smoke.
        const amount = Math.min(1, p / 0.1, (1 - p) / 0.3);
        pose = blendPose(pose, shadeDodgePose(pose), amount);
        if (this.fxRng() < 0.7)
          this.frameDust.push({
            points: [{ x, y, z: 0.25 + this.fxRng() * 0.7 }],
            colour: 0x111116,
            colours: [0x0b0b0f, 0x1d1d26, 0x2b2b36],
            count: 3,
          });
      } else if (clip?.kind === 'procedural' && clip.id === 'proc.dodge.roll') {
        pose = blendPose(pose, tuckPose(pose), Math.min(1, p / 0.15, (1 - p) / 0.15));
        dodge.roll = p;
      } else if (clip?.kind === 'procedural' && clip.id === 'proc.dodge.slip') {
        pose = blendPose(pose, slipDodgePose(pose, p), Math.min(1, p / 0.1, (1 - p) / 0.25));
      } else {
        // Quick dodge (the default): snap into the back-step pose, then ease out of it.
        const sx = (f.dodgeDir.x - f.dodgeDir.y) * ISO_C; // the dash on screen
        const sy = (f.dodgeDir.x + f.dodgeDir.y) * ISO_C * ISO_T;
        const amount = Math.min(1, p / 0.12, (1 - p) / 0.3);
        const forward = f.dodgeDir.x * f.aim.x + f.dodgeDir.y * f.aim.y;
        const step = rifter ? riftDodgePose(pose, forward) : (dodgeManner(pose, f.idleStyle) ?? quickDodgePose(pose));
        pose = blendPose(pose, step, amount);
        dodge.dash = { amount, dirX: sx, dirY: sy };
      }
    }
    pose = spiritLight(
      f,
      seated(f, pose, down, frameDtS),
      frameDtS,
      this.abilities?.world.poles.find((p) => p.casterId === f.name),
    );
    // Showstopper's cartwheel: three full turns of the body, the heels coming down from over her head onto the foe on each one.
    const cartwheel = f.caster?.cast?.def.id === 'showstopper' ? this.abilities?.world.flurryOf(f.name) : null;
    if (cartwheel && cartwheel.ageS < CARTWHEEL_TURNS * CARTWHEEL_TURN_S) {
      dodge.roll = cartwheelRoll(cartwheel.ageS);
      dodge.clockwise = true; // owner 16/12/2026: always clockwise on screen
    }
    // Readable defence and status (PRS-5, PRS-6): a shield while guarding that flares on a block,
    // and stars circling the head while stunned.
    f.view.guard = c.state === 'guarding' ? 1 : 0;
    f.view.shieldFlare = f.shieldS / SHIELD_FLARE_S;
    f.view.stunned = c.state === 'stunned';
    f.thrownCatchS = Math.max(0, f.thrownCatchS - frameDtS);
    const cc = f.caster?.cast;
    // A thrown weapon (spear, boomerang) has left the hand once it is released: only the one in the air is drawn.
    const thrown = cc?.phase === 'recovery' && cc.def.delivery.type === 'projectile' && !cc.def.castItemStays;
    f.view.castItem = (thrown ? null : cc?.def.castItem) ?? (f.thrownCatchS > 0 ? f.caughtItem : null);
    f.view.handEmpty = thrown && cc.def.castItem !== undefined;
    // Iaido (owner, 22/12/2026): sheathed at rest, through the charge of One Cut and again once its finish has been held.
    if (cc?.def.delivery.type === 'dash' && cc.def.delivery.finishSlash)
      f.drawnS = cc.phase === 'windup' || cc.t > cc.def.recoveryS * 0.65 ? 0 : SHEATH_AFTER_S;
    else if (f.combo.attack || cc || c.state !== 'free' || f.airborne || this.clashes.holds(f))
      f.drawnS = SHEATH_AFTER_S;
    else f.drawnS = Math.max(0, f.drawnS - frameDtS);
    f.view.sheathed = f.drawnS <= 0;
    const spent = cc?.phase === 'recovery' && cc.def.castItemStays ? (cc.t / Math.max(0.01, cc.def.recoveryS)) ** 3 : 0;
    f.view.castCharge = cc
      ? cc.phase === 'windup'
        ? Math.min(1, cc.t / Math.max(0.01, cc.def.castS))
        : Math.max(0, 1 - spent)
      : 0;
    f.view.bowDraw = cc?.phase === 'windup' && cc.def.sfx.cast === 'bow-draw' ? bowDrawAt(f.view.castCharge) : 0;
    if (f.view.castItem === 'hydraulics' && cc) f.view.hammers = this.hammersOf(f, cc.def, frameDtS);
    f.spearForm += ((f.heldWeapon === 'spear' ? 1 : 0) - f.spearForm) * smoothing(9, frameDtS);
    f.view.spearForm = f.spearForm < 0.01 ? 0 : f.spearForm;
    f.view.bound = c.bound;
    // A fury buff (Rampage Mode) flushes the body red, easing off in its last second.
    // (Magix's labelled buff, Lucky Hat, is not fury: no red flush.)
    f.view.rage = f.buff && !f.buff.label && !f.buff.fireFists ? Math.min(1, f.buff.leftS) : 0;
    // Fiery Fists: the flames take hold over the first half second and die away smoothly in the last one.
    const fistsTo = f.buff?.fireFists && !c.isKo ? Math.min(1, f.buff.leftS / 0.8) : 0;
    // The Awakening's crimson aura grows with the health he has lost (strength and fury 0.4..1), and goes with the buff.
    const awake = f.buff?.hpScaling && !c.isKo ? berserkOf(f) : undefined;
    f.view.aura = awake
      ? {
          colour: 0xd0201a,
          strength: 1.1 + (1 - c.hp / Math.max(1, c.stats.maxHp)) * 1.2,
          fury: 0.4 + 0.6 * (1 - c.hp / Math.max(1, c.stats.maxHp)),
        }
      : f.view.aura?.fury !== undefined
        ? null
        : f.view.aura;
    f.view.fireFists += (fistsTo - f.view.fireFists) * smoothing(fistsTo > f.view.fireFists ? 6 : 8, frameDtS);
    if (f.view.fireFists < 0.01 && fistsTo === 0) f.view.fireFists = 0;
    const voltTo = f.buff?.electrified && !c.isKo ? Math.min(1, f.buff.leftS / 0.5) : 0;
    f.view.volt += (voltTo - f.view.volt) * smoothing(voltTo > f.view.volt ? 8 : 6, frameDtS);
    if (f.view.volt < 0.01 && voltTo === 0) f.view.volt = 0;
    // Afterimage: temporal ghosts trail a fighter who is being driven by an ability that leaves them.
    const driven = f.driveVelocity !== null ? f.caster?.cast?.def : undefined;
    // A dash that drops images of its own needs no second trail.
    const afterimageLook =
      driven?.look?.afterimages === true && !(driven.delivery.type === 'dash' && driven.delivery.afterimages);
    if (afterimageLook && !c.isKo) {
      f.ghostS -= frameDtS;
      if (f.ghostS <= 0) {
        f.ghostS = 0.06;
        this.ghosts.push({ of: f, x: f.x, y: f.y, ageS: 0, lifeS: 0.45 });
        if (this.ghosts.length > 60) this.ghosts.shift();
      }
    }
    // A shout (Reson): the mouth opens through the wind-up and stays open while the scream pours.
    {
      const sl = f.caster?.cast?.def.look?.shout;
      const screaming = this.abilities?.world.beams.some((b) => b.casterId === f.name && b.def.look?.shout) ?? false;
      // The whole view trembles for as long as the scream pours (owner, 21/11/2026: a shaking feel).
      if (screaming) this.shake.addTrauma(Math.max(0, 0.4 - this.shake.trauma));
      f.view.shout = sl
        ? { kind: sl, k: f.caster?.cast?.phase === 'windup' ? Math.min(1, 0.3 + f.caster.phaseProgress) : 1 }
        : screaming
          ? { kind: 'scream', k: 1 }
          : f.combo.attack?.id === 'monster-bite'
            ? { kind: 'scream', k: Math.min(1, 0.3 + f.combo.progress * 1.4) }
            : null;
    }
    // Armour plating (Overdrive): the plates slide out and lock, then fold away at the end.
    const platingTo = f.buff?.plating ? Math.min(1, f.buff.leftS / 0.4) : 0;
    f.view.plating += (platingTo - f.view.plating) * smoothing(8, frameDtS);
    if (Math.abs(f.view.plating - platingTo) < 1e-3) f.view.plating = platingTo;
    // Mechanical Upgrade: the heavy suit and shoulder mounts for as long as his launchers stand.
    const upgradeTo = this.abilities?.world.launchers.some((l) => l.casterId === f.name) ? 1 : 0;
    f.view.upgrade += (upgradeTo - f.view.upgrade) * smoothing(8, frameDtS);
    if (Math.abs(f.view.upgrade - upgradeTo) < 1e-3) f.view.upgrade = upgradeTo;
    // Blue Inferno: dark skin and blue flames ease in on the cast and out over its last half second.
    const blueTo = f.buff?.blueFlames ? Math.min(1, f.buff.leftS / 0.5) : 0;
    f.view.blueFire += (blueTo - f.view.blueFire) * smoothing(7, frameDtS);
    if (Math.abs(f.view.blueFire - blueTo) < 1e-3) f.view.blueFire = blueTo;
    // Blinded (Soul Drain): dark smoke wraps the head, thinning in its last half second.
    f.view.blind = Math.min(1, c.blindLeftS / 0.5);
    // Cursed (Curse of Decay) and in the dark (Hunting Frenzy), each easing off at its end.
    f.view.decay = Math.min(1, c.decayLeftS / 0.5);
    f.view.dark = Math.min(1, c.darkLeftS / 0.5);
    f.view.infection = c.infectionStacks;
    // Magic at work (owner, 12/11/2026): casting, or a power buff, lights the staff skull's eyes and
    // gathers violet energy; a staff strike swings the staff with the arm.
    const casting = f.caster?.cast !== null && f.caster?.cast !== undefined;
    const empowered = (f.buff?.abilityDamageFactor ?? 1) > 1;
    f.magicGlow += ((casting || empowered ? 1 : 0) - f.magicGlow) * smoothing(8, frameDtS);
    f.staffSwing += ((f.combo.attack ? 1 : 0) - f.staffSwing) * smoothing(18, frameDtS);
    f.view.magic = f.magicGlow;
    f.view.heldSwing = f.staffSwing;
    // Vesper's Bat Tempest: his arms swing in turn, left, right, left, right, as each swarm leaves.
    const tempest = c.isKo ? null : this.abilities?.world.burstState(f.name);
    if (tempest?.id === 'batTempest') pose = batTempestPose(pose, tempest.fired, tempest.sinceS, tempest.gapS);
    if (tempest?.id === 'shadowShuriken') pose = starThrowPose(pose, tempest.fired, tempest.sinceS / tempest.gapS);
    if (tempest?.id === 'repulseBlaster') pose = repulsePose(pose, tempest.fired, tempest.sinceS, tempest.gapS);
    // Aquaris's Surf: the same surfing stance from the first step of the curve to the end of the glide.
    const surf = c.isKo ? undefined : this.abilities?.world.water.rideOf(f.name);
    if (surf) pose = surfPose(pose, surf.phase !== 'arc');
    // Gunsmith's machine gun (Machine Gun Rampage): drawn over the wind-up, held while it fires and put away after, the pistols dropped and
    // retrieved either side of it. `gunMg` runs 0..1 in about 0.6 s each way.
    if (f.def.effects.held === 'pistols') {
      const mgOn =
        f.caster?.cast?.def.id === 'machineGunRampage' || this.abilities?.world.burstOf(f.name) === 'machineGunRampage';
      const v = f.view;
      const castId = f.caster?.cast?.def.id;
      // One shooting arm out, the other straight down at his side (Ricochet Shot, Quick Draw).
      v.gunOne =
        castId === 'quickdrawExecution' ||
        castId === 'ricochetShot' ||
        this.abilities?.world.burstOf(f.name) === 'quickdrawExecution';
      // Dual Barrage and Quick Draw: the guns turn once round his finger as they come up.
      const cast = f.caster?.cast;
      const twirl =
        cast?.phase === 'windup' && (castId === 'dualBarrage' || castId === 'quickdrawExecution') && !c.isKo
          ? f.caster!.phaseProgress ** 0.7 * Math.PI * 2
          : 0;
      v.gunSpin = { near: twirl, far: twirl };
      // Shotgun Blast: both pistols drop and a shotgun comes out into one hand (the machine gun swap, quicker).
      const sgOn = castId === 'explosiveRounds';
      if (sgOn) v.gunKind = 'sg';
      else if (mgOn) v.gunKind = 'mg';
      const swapOn = mgOn || sgOn;
      if (swapOn) v.gunMgDir = 1;
      else if (v.gunMg > 0) v.gunMgDir = -1;
      v.gunMg = Math.min(1, Math.max(0, v.gunMg + (swapOn ? 1 : -1) * frameDtS * (v.gunKind === 'sg' ? 2.6 : 1.7)));
      if (f.combatant.isKo) v.gunMg = 0;
      pose = gunSwapPose(pose, v.gunMg, v.gunMgDir);
      // Firing: the arms and guns turn to point where the shots go (the muzzle on the enemy), up or down the screen as well as ahead.
      const aim = c.isKo ? null : this.abilities?.world.burstAim(f.name);
      if (aim) {
        const sc = iso(aim.x, aim.y);
        const ang = Math.max(-1.2, Math.min(1.2, Math.atan2(sc.y, Math.abs(sc.x) + 1e-3)));
        v.gunAim = v.gunAim === null ? ang : v.gunAim + (ang - v.gunAim) * smoothing(18, frameDtS);
        const root = Math.PI / 2 - v.gunAim - pose.lean;
        pose =
          v.gunMg > 0.7
            ? { ...pose, armFront: { root: root + 0.05, bend: 0.12 }, armBack: { root: root - 0.5, bend: 1.45 } }
            : { ...pose, armFront: { root, bend: 0.06 }, armBack: { root: root - 0.06, bend: 0.1 } };
      } else v.gunAim = null;
      // Idle (owner, 26/11/2026): both pistols aimed at the opponent, one arm straight out, the other bent close to the waist, its gun forward.
      if (
        !aim &&
        !c.isKo &&
        v.gunMg <= 0 &&
        !f.caster?.cast &&
        !f.combo.attack &&
        c.canAct &&
        !f.airborne &&
        v.motion < 0.08
      ) {
        let foe: FighterEntity | null = null;
        let best = Infinity;
        for (const o of this.fighters) {
          if (o.team === f.team || o.combatant.isKo) continue;
          const d = Math.hypot(o.x - f.x, o.y - f.y);
          if (d < best) {
            best = d;
            foe = o;
          }
        }
        if (foe) {
          const sc = iso(foe.x - f.x, foe.y - f.y);
          const ang = Math.max(-1.0, Math.min(1.0, Math.atan2(sc.y, Math.abs(sc.x) + 1e-3)));
          v.gunAim = v.gunAim === null ? ang : v.gunAim + (ang - v.gunAim) * smoothing(10, frameDtS);
          const root = Math.PI / 2 - v.gunAim - pose.lean;
          pose = { ...pose, armFront: { root, bend: 0.07 }, armBack: { root: 0.28, bend: Math.max(0.5, root - 0.28) } };
        }
      }
      // A one-arm shot (Quick Draw's burst): the non-shooting arm stays straight down at his side.
      if (aim && v.gunOne) pose = { ...pose, armBack: { root: 0.07, bend: 0.1 } };
      // A single shot (Ricochet Shot, Quick Draw's wind-up, the shotgun): the shooting arm points along the aim, so the muzzle is where the bullet leaves.
      const singleShot = castId === 'ricochetShot' || castId === 'quickdrawExecution';
      if (!aim && !c.isKo && (singleShot || (v.gunKind === 'sg' && v.gunMg > 0.3))) {
        const sc = iso(f.aim.x, f.aim.y);
        const ang = Math.max(-1.2, Math.min(1.2, Math.atan2(sc.y, Math.abs(sc.x) + 1e-3)));
        v.gunAim = v.gunAim === null ? ang : v.gunAim + (ang - v.gunAim) * smoothing(18, frameDtS);
        if (singleShot || v.gunMg > 0.7) {
          const root = Math.PI / 2 - v.gunAim - pose.lean;
          pose = { ...pose, armFront: { root, bend: 0.05 }, armBack: { root: 0.07, bend: 0.1 } };
        }
      }
    }
    if (!c.isKo) pose = this.aimedArms(f, pose);
    // Rampage Mode (owner, 13/11/2026): he swells 10% bigger over a moment, and back when it ends.
    // Vesper's bat is drawn much smaller (Addendum 3.2); presentation only, his hit body is unchanged.
    const growTo =
      (f.buff?.sizeFactor ?? f.buff?.batForm?.sizeFactor ?? 1) * (this.abilities?.world.swellOf(f.name) ?? 1);
    if (f.growth !== growTo) {
      f.growth += (growTo - f.growth) * smoothing(6, frameDtS);
      if (Math.abs(f.growth - growTo) < 1e-3) f.growth = growTo;
      f.view.setGrowth(f.growth);
    }
    f.view.floorM = f.hop.floorM ?? 0;
    f.view.blobShadow = this.course !== null && f === this.playerFighter;
    f.view.worldAt.x = x;
    f.view.worldAt.y = y;
    const rifts = this.abilities?.world.rift;
    const inRift = rifts ? riftBody(rifts, f.name, x, y) : null;
    if (inRift?.at) {
      f.view.worldAt.x = inRift.at.x;
      f.view.worldAt.y = inRift.at.y;
    }
    // On an online screen nothing drives the body here, so the fall's height comes from the portal itself.
    const riftLift = inRift && rifts?.remote ? inRift.liftM : 0;
    f.view.portalClip(inRift?.clip ?? null);
    // His spinning kick turns his back on the foe through the middle of the wind-up.
    let facing = f.facing;
    const swing = f.combo.attack;
    if (rifter && swing) {
      const wound = (f.combo.progress * attackDuration(swing)) / swing.windupS;
      if (swing.animationState === 'SpinningKick' && wound > 0.2 && wound < 0.75) facing = f.facing === 1 ? -1 : 1;
    }
    const preparing = f.caster?.cast;
    f.view.riftCharge = swing?.portalM
      ? Math.min(1, (f.combo.progress * attackDuration(swing)) / swing.windupS)
      : preparing && preparing.phase === 'windup' && isRiftCast(preparing.def.id)
        ? f.caster!.phaseProgress
        : 0;
    f.view.riftRipple = rifter && c.state === 'dodging' ? Math.sin(c.dodgeProgress * Math.PI) : 0;
    const beast = this.abilities?.world.beast.of(f.name) ?? null;
    f.view.beast = this.beastFrames.of(f, beast, beast ? this.nearestFoeM(f) : Infinity, frameDtS);
    const bite = this.biteOn(f);
    f.view.bitten = bite;
    f.view.draw(pose, facing, drawnHeight + riftLift, f.tilt, flash, flashColour, dodge);
    this.drawIllusion(f, { pose, heightM: drawnHeight }, frameDtS);
    this.drawShadeImages(f, frameDtS);
    const fooling = this.foolingPlayer(f);
    // Disappearing Act (owner, 15/12/2026): what this screen shows of a vanished fighter depends on who is looking (see below). Nothing that
    // shows where he is (dust, trails, footsteps, the tag and bars over him) is drawn for a viewer who must not see him.
    // Nor anything that would pick out the real one of four: no dust, limb effects, tag or bars.
    const unseen = inRift?.hidden === true || this.vanishedFromViewer(f) || this.foolingPlayer(f) !== null;
    if (!unseen) this.limbEffects(f, x, y);
    const stepDust = f.def.effects.aura ? EFFECTS[f.def.effects.aura]?.stepDust : undefined;
    for (let n = f.animator.takeFootfalls(); n > 0; n--) {
      if (!unseen) this.characterSound(f, 'footstep', 0.5);
      // Heavy feet kick up dust (an Effects Profile aura).
      if (stepDust && !f.airborne && !unseen)
        this.frameDust.push({
          points: [{ x, y, z: 0.05 }],
          colour: stepDust[0]!,
          colours: stepDust,
          onlyColours: true,
          count: 10,
        });
    }
    const at = iso(inRift?.at?.x ?? x, inRift?.at?.y ?? y);
    f.view.root.position.set(
      bite ? at.x + (bite.x - at.x) * bite.k : at.x,
      bite ? at.y + (bite.y - at.y) * bite.k : at.y,
    );
    const vel = f.body?.linvel();
    f.view.motion = vel ? Math.min(1, Math.hypot(vel.x, vel.y) / Math.max(1, f.def.movement.maxSpeedMps)) : 0;
    this.koDissolve(f, x, y, drawnHeight, frameDtS);
    this.inkCreatureFx(f, x, y, drawnHeight, frameDtS);
    // Disappearing Act, per viewer: Magix sees himself as he is; a human opponent sees nothing of him at all (no shimmer, shadow, bars or name); a
    // spectator sees only a small ring on the floor; in a fight against the computer it still catches him from very close, as before.
    const vanished = f.buff?.invisible === true && !c.isKo;
    const foe = f === this.playerFighter ? this.dummyFighter : this.playerFighter;
    const seenBy = this.vanishedFromViewer(f)
      ? 0
      : f === this.playerFighter && !this.match?.spectate
        ? this.onlineClient
          ? 1
          : 0.32
        : Math.hypot(foe.x - f.x, foe.y - f.y) <= INVISIBLE_TELL_M && !this.onlineClient
          ? 0.3
          : 0;
    f.vanishAlpha += ((vanished ? seenBy : 1) - f.vanishAlpha) * smoothing(10, frameDtS);
    if (vanished && unseen) f.vanishAlpha = 0; // never a fading ghost for a viewer who must not see him
    if (f.vanishAlpha < 0.995) f.view.root.alpha = Math.min(f.view.root.alpha, f.vanishAlpha);
    // Found out in his illusion (TD-378): gone from the fooled screen (the images draw him fading), faint on every other so it reads that he is out of reach.
    const found = this.abilities?.world.illusionOf(f.name)?.found;
    if (found?.length) {
      const gone = fooling !== null && found.includes(this.playerFighter.name);
      f.view.root.alpha = gone ? 0 : Math.min(f.view.root.alpha, fooling ? 1 : FOUND_ALPHA);
    }
    // A stream of darkness has no body to be seen (Shadow Veil).
    if (inRift?.hidden || this.abilities?.world.shades.rushing(f.name)) f.view.root.alpha = 0;
    const lost = this.lostInSmoke(f);
    f.view.shaded = lost ? CLONE_SHADE : 0;
    if (f.summon?.spear && (f.summon.ageS ?? 0) < SPIRIT_IN_S)
      f.view.root.alpha = Math.min(f.view.root.alpha, (f.summon.ageS ?? 0) / SPIRIT_IN_S);
    else if (inRift && inRift.alpha < 1) f.view.root.alpha = Math.min(f.view.root.alpha, inRift.alpha);
    this.drawVanishRing(f, at, vanished && !!this.match?.spectate);
    // The tag over the bar: the stat Lucky Hat raised, or the seal on his abilities and its time left.
    const sealed = f.caster?.locked;
    f.bars?.setTag(
      unseen
        ? null
        : (f.notice?.text ??
            f.buff?.label ??
            formTag(this.abilities?.world.beast.of(f.name)) ??
            // Beside the health bar too, where he has one (`fighterEffects`).
            (this.listsEffectsOf(f)
              ? null
              : c.paralysedLeftS > 0
                ? `PARALYSED ${c.paralysedLeftS.toFixed(1)}s`
                : (f.caster?.sealedLeftS ?? 0) > 0
                  ? `${f.caster!.sealedAll ? 'ALL LOCKED' : 'NERVE LOCK'} ${f.caster!.sealedLeftS.toFixed(1)}s`
                  : sealed
                    ? `LOCKED ${sealed.leftS.toFixed(1)}s`
                    : c.lockedOut
                      ? `DAZZLED ${c.lockoutLeftS.toFixed(1)}s`
                      : (f.caster?.cooldownTax ?? 1) > 1
                        ? `DEAD ARM +${Math.round((f.caster!.cooldownTax - 1) * 100)}%`
                        : null)),
    );
    f.bars?.draw(
      at.x,
      // A fallen animal is still a big heap on the floor: the bars stay clear of it.
      at.y - heightM - headTop(f) * Math.max(f.buff?.beast ? 0.75 : 0, Math.cos(f.tilt)),
      c.health / c.healthMax,
      c.stamina / c.stats.maxStamina,
      // 2 vs 2 keeps health in the top HUD only: no small bars over the fighters' heads.
      !c.isKo &&
        !lost &&
        !fooling &&
        !inRift?.hidden &&
        (inRift?.alpha ?? 1) >= 1 &&
        f.vanishAlpha > 0.5 &&
        this.squad.length === 0,
    );
    return { x, y };
  }

  /**
   * Disappearing Act: must this screen show nothing of `f`? True for a vanished fighter seen by a human opponent online (always), or by a spectator
   * (who gets the ring instead). The vanished fighter's own screen and a fight against the computer keep their usual faint view.
   */
  private vanishedFromViewer(f: FighterEntity): boolean {
    if (f.buff?.invisible !== true || f.combatant.isKo) return false;
    if (this.match?.spectate) return true;
    return this.onlineClient && f !== this.playerFighter;
  }

  /** The images of `f`'s illusion: drawn alike for those it fools, faintly for its own side and spectators, and faded out when it ends. */
  private drawIllusion(f: FighterEntity, drawn: { pose: Pose; heightM: number }, frameDtS: number): void {
    if (!this.view) return;
    const ill = this.abilities?.world.illusionOf(f.name);
    let images = this.illusionImages.get(f.name);
    if (!ill) {
      images?.fadeOut(f, frameDtS);
      return;
    }
    if (!images) {
      images = new IllusionImages(
        this.view.actors,
        this.overlay!,
        (px, py) => iso(px, py),
        (px, py) => this.climbing?.heightAt(px, py, IMAGE_RADIUS_M) ?? 0,
      );
      this.illusionImages.set(f.name, images);
    }
    const pace = this.abilities!.pace(f.name);
    const attack = f.combo.attack;
    const progress = f.combo.progress;
    images.draw(
      ill,
      f,
      {
        heightM: drawn.heightM,
        ...pace,
        strike: attack
          ? (pose) => strikePose(pose, f.strikeClip(attack.animationState, f.combo.variant), progress, attack)
          : null,
      },
      this.foolingPlayer(f) ? 1 : OWN_IMAGE_ALPHA,
      frameDtS,
    );
  }

  /** The illusion `f` is fooling this screen's player with, if any. Spectators, the caster's own side and everyone else are not fooled. */
  private foolingPlayer(f: FighterEntity): Illusion | null {
    if (this.match?.spectate) return null;
    const ill = this.abilities?.world.illusionOf(f.name);
    return ill && this.fooledBy(ill, this.playerFighter) ? ill : null;
  }

  /** How long the player's own sight is still distorted by an illusion, seconds (0 when it is not). */
  get illusionDazeS(): number {
    if (this.match?.spectate) return 0;
    return this.abilities?.world.illusions.find((i) => this.fooledBy(i, this.playerFighter))?.leftS ?? 0;
  }

  /** The false images drawn for each caster. */
  private readonly illusionImages = new Map<string, IllusionImages>();
  /** The bodies of Zanei's shadow arts, for each fighter who has made any. */
  private readonly shadeImages = new Map<string, ShadeImages>();

  /** Zanei's feint, clones and wraiths. */
  private drawShadeImages(f: FighterEntity, frameDtS: number): void {
    const shades = this.abilities?.world.shades.list;
    let images = this.shadeImages.get(f.name);
    if (!images) {
      if (!this.view || !shades?.some((s) => s.casterId === f.name && isBody(s.kind))) return;
      images = new ShadeImages(this.view.actors, (x, y) => iso(x, y));
      this.shadeImages.set(f.name, images);
    }
    images.draw(shades ?? [], f, this.abilities!.pace(f.name).runMps, frameDtS);
  }

  /** Does this screen see through the shadows of `casterId`: is it his own, a partner's or a spectator's? */
  private seesThrough(casterId: string): boolean {
    if (this.match?.spectate) return true;
    const caster = this.fighters.find((f) => f.name === casterId);
    return !caster || caster.team === this.playerFighter.team;
  }

  /** What Zanei's shadows do to the player's view: the grey of his smoke for his opponents, and the dusk his own side has instead of the dark. */
  private shadeSight(f: FighterEntity): { gloomK: number; duskK: number } {
    let [gloomK, duskK] = [0, 0];
    for (const s of this.abilities?.world.shades.list ?? []) {
      const own = this.match?.spectate || this.fighters.find((o) => o.name === s.casterId)?.team === f.team;
      if (s.kind === 'field' && !own) gloomK = Math.max(gloomK, fieldLevel(s));
      if (s.kind === 'dusk' && own) duskK = Math.max(duskK, Math.min(1, s.ageS / 0.2, (s.lifeS - s.ageS) / 0.6));
    }
    return { gloomK, duskK };
  }

  /** Inside his own smoke, on an opponent's screen, he is one shadow among the others. */
  private lostInSmoke(f: FighterEntity): boolean {
    const field = this.abilities?.world.shades.list.find((s) => s.kind === 'field' && s.casterId === f.name);
    return !!field && field.goneS === null && !f.combatant.isKo && !this.seesThrough(f.name);
  }

  private shadeScene(): ShadeScene | undefined {
    const list = this.abilities?.world.shades.list ?? [];
    if (list.length === 0) return undefined;
    return {
      list,
      clear: (casterId) => this.seesThrough(casterId),
      caster: (casterId) => this.fighters.find((f) => f.name === casterId),
      enemies: (casterId) => {
        const team = this.fighters.find((f) => f.name === casterId)?.team;
        return this.fighters.filter((f) => f.team !== team && !f.combatant.isKo);
      },
    };
  }

  private readonly beastFrames = new BeastFrames();

  /** How far off this fighter's nearest standing foe is, metres. */
  private nearestFoeM(f: FighterEntity): number {
    let near = Infinity;
    for (const o of this.fighters)
      if (o.team !== f.team && !o.combatant.isKo) near = Math.min(near, Math.hypot(o.x - f.x, o.y - f.y));
    return near;
  }

  /** A spectator's only sign of a vanished fighter: a small ring on the floor under him. */
  private drawVanishRing(f: FighterEntity, at: { x: number; y: number }, on: boolean): void {
    if (!on || !this.overlay) {
      if (f.vanishRing) f.vanishRing.visible = false;
      return;
    }
    if (!f.vanishRing) {
      f.vanishRing = new Graphics();
      this.overlay.addChild(f.vanishRing);
    }
    f.vanishRing.visible = true;
    f.vanishRing.clear();
    f.vanishRing.ellipse(at.x, at.y, 0.42, 0.21).stroke({ width: 0.05, color: 0xdfe6ff, alpha: 0.55 });
  }

  /** During a Punch Clash: the striker punches (jab and hook alternate), the other blocks; both swing on a collision. */
  private clashPose(f: FighterEntity, pose: Pose): Pose {
    const c = this.clashes.clash;
    if (!c) return pose;
    const beat = this.clashes.beat;
    const side = this.clashes.sideOf(f);
    if (!side) return pose;
    if (c.phase === 'intro' || !beat) return blockPose(pose);
    if (beat.by !== side && beat.by !== 'both') return blockPose(pose);
    // The Animation Profile's ClashLoop clips alternate beat by beat.
    const clip = f.strikeClip('ClashLoop', beat.index);
    // Fit a whole punch (snap and return) into the beat: faster as the clash speeds up.
    const p = 0.22 + 0.7 * Math.min(1, beat.t / beat.intervalS);
    return strikePose(pose, clip, p, CLASH_BEAT_TIMING);
  }

  /**
   * Effects Profile limb trail and aura (TD-039): flames around the striking
   * fists or feet while attacking (Inferno: owner request "visible flames around
   * Inferno's fists during punches and combos"), and embers drifting off the body.
   */
  private limbEffects(f: FighterEntity, x: number, y: number): void {
    if (!f.view || !f.def.capabilities.usesElementalEffects || f.combatant.isKo) return;
    const trail = f.def.effects.limbTrail ? EFFECTS[f.def.effects.limbTrail] : undefined;
    const aura = f.def.effects.aura ? EFFECTS[f.def.effects.aura] : undefined;
    const attack = f.combo.attack;
    if (trail?.limbFlames && (attack || f.scriptedAttack)) {
      const tips = f.view.limbTips();
      const limbs = attack?.category === 'kick' ? tips.feet : tips.fists;
      // Strongest at the strike, gentler in the wind-up and recovery.
      const pr = attack ? f.combo.progress : 0.5;
      const strength = Math.max(0.25, 1 - Math.abs(pr - 0.4) * 1.6);
      this.frameFlames.push({
        points: limbs.map((p) => besideOnScreen(x, y, p.x, p.z)),
        // A toxic trail is a thin wisp, not a blaze: it must never hide the karate or the jar.
        strength: trail.limbPalette ? strength * 0.3 : strength,
        ...(trail.limbPalette ? { palette: trail.limbPalette } : {}),
      });
    } else if (trail?.limbFlames && f.def.capabilities.usesFireEffects) {
      // A faint glow on the fists in the guard.
      const tips = f.view.limbTips();
      this.frameFlames.push({ points: tips.fists.map((p) => besideOnScreen(x, y, p.x, p.z)), strength: 0.05 });
    }
    if (aura?.bodyEmbers && this.fxRng() < 0.12) {
      this.frameFlames.push({
        points: [besideOnScreen(x, y, (this.fxRng() - 0.5) * 0.5, 0.3 + this.fxRng() * 1.3)],
        strength: 0.1,
      });
    }
  }

  /**
   * Who finished this fighter off (owner, 10/12/2026): the character whose finisher plays, or null for the usual fade. Only a real fighter can earn one (never a
   * minion), and only one still standing when the other fell: if the winner went down first or at the same moment, the loser just fades.
   */
  private finisherWinner(f: FighterEntity): string | null {
    const killer = f.lastDamager;
    if (!killer || killer === f || killer.summon || killer.combatant.isKo) return null;
    return finisherFor(killer.def.id) ? killer.def.id : null;
  }

  /** Online client: the server's word on this fighter's finisher ('' = none), taken once the fighter has fallen. */
  private adoptFinisher(f: FighterEntity, fin: string | undefined): void {
    if (fin === undefined || f.finisher !== undefined || !f.combatant.isKo) return;
    f.finisher = fin === '' ? null : fin;
  }

  /**
   * The finisher of the loser (owner, 10/12/2026), drawn in place of the usual dust fade: the winner's own look, particles, body effect and sound, timed from the
   * fall. Presentation only; it changes nothing in the fight. Returns false when that finisher is switched off, so the usual fade runs.
   */
  private finisherFx(
    f: FighterEntity,
    view: NonNullable<FighterEntity['view']>,
    x: number,
    y: number,
    heightM: number,
    frameDtS: number,
  ): boolean {
    const setting = f.finisher ? finisherFor(f.finisher) : null;
    if (!setting) return false;
    const durationS = Math.min(FINISHER_MAX_S, Math.max(FINISHER_MIN_S, setting.durationS));
    const timeS = f.combatant.koAge - FINISHER_DELAY_S;
    f.finisherTimeS = timeS;
    view.root.alpha = 1;
    if (timeS < 0) return true; // the body is still falling
    const k = timeS / durationS;
    if (k >= 1) {
      view.root.alpha = 0;
      view.setStretch(1, 1);
      view.burnAway = 0;
      f.finisherTint = null;
      return true;
    }
    if (!f.finisherSounded) {
      f.finisherSounded = true;
      this.queueSound(soundOf(setting), 0.9 * setting.volume);
    }
    const rot = -f.facing * f.tilt;
    const out = finisherFrame({
      style: styleOf(setting),
      k,
      timeS,
      dtS: frameDtS,
      intensity: setting.intensity,
      rng: () => this.fxRng(),
      foot: { x, y, z: 0 },
      at: (frac) =>
        besideOnScreen(
          x,
          y,
          HEAD_TOP_M * frac * Math.sin(rot),
          Math.max(0, heightM + HEAD_TOP_M * frac * Math.cos(rot)),
        ),
      awayX: -f.facing,
    });
    view.root.alpha = out.alpha;
    view.setGrowth(out.growth);
    view.setStretch(out.stretchX, out.stretchY);
    view.burnAway = out.burn;
    f.finisherTint = out.tint;
    if (out.shake > 0) this.shake.addTrauma(out.shake * setting.intensity);
    for (const d of out.dust) this.frameDust.push(d);
    for (const b of out.burning) this.frameBurning.push(b);
    for (const s of out.smoke) this.frameSmoke.push(s);
    return true;
  }

  /**
   * KO (owner, 11/11/2026): the fighter faints (the fall), lies still for a beat,
   * then dissolves into dust that drifts away while the figure fades out.
   */
  private koDissolve(f: FighterEntity, x: number, y: number, heightM: number, frameDtS: number): void {
    const view = f.view;
    if (!view) return;
    const c = f.combatant;
    if (!c.isKo) {
      // Reappearing after a teleport: the body fades back in from nothing.
      const k = f.appearS > 0 ? 1 - f.appearS / f.appearTotalS : 1;
      view.root.alpha = k * k * (3 - 2 * k);
      view.burnAway = 0;
      return;
    }
    if (c.expired) {
      // A minion whose time ran out just fades away where it stands: no fall, no dust, no finisher (owner, 11/12/2026).
      const k = Math.min(1, Math.max(0, c.koAge / MINION_FADE_S));
      view.root.alpha = 1 - k * k * (3 - 2 * k);
      view.burnAway = 0;
      return;
    }
    if (f.finisher && this.finisherFx(f, view, x, y, heightM, frameDtS)) return;
    if (!f.def.capabilities.canDisintegrate) {
      view.root.alpha = 1; // stays down until it gets up again (capability off)
      return;
    }
    const k = Math.min(1, Math.max(0, (c.koAge - KO_DISSOLVE_FROM_S) / KO_DISSOLVE_S));
    // Points along the (tilted) body from the feet to the head, as floor position plus height.
    const rot = -f.facing * f.tilt;
    const along = (d: number) => besideOnScreen(x, y, d * Math.sin(rot), Math.max(0, heightM + d * Math.cos(rot)));
    const byFire = f.koByFire || c.koByBurn;
    if (byFire) {
      // Death by fire (owner, 11/11/2026), its own ending in place of the usual dust fade: a
      // burning edge moves up the charred body from the feet to the head; behind it the body is
      // gone, on it flames lick and only embers, ash and smoke come away. No fade, no grey dust.
      view.root.alpha = 1;
      view.burnAway = k;
      if (k <= 0 || k >= 1) return;
      if (!f.dustSounded) {
        f.dustSounded = true;
        this.characterSound(f, 'disintegration');
      }
      const front = along(HEAD_TOP_M * k);
      this.frameBurning.push({ x: front.x, y: front.y, heightM: front.z + 0.45, baseM: Math.max(0, front.z - 0.1) });
      if (this.fxRng() < 0.7) this.frameSmoke.push({ ...front, z: front.z + 0.2, count: 1 });
      const ash = EFFECTS[FIRE_DEATH_EFFECT];
      this.frameDust.push({
        points: [front, along(HEAD_TOP_M * Math.max(0, k - 0.06))],
        colour: CHARCOAL,
        colours: ash?.dust,
        onlyColours: true,
        embers: ash?.embers ? Math.round((ash.embers * frameDtS) / 0.8) : 0,
        count: Math.round(200 * frameDtS),
      });
      return;
    }
    view.root.alpha = 1 - k * k * (3 - 2 * k);
    if (k <= 0 || k >= 1) return;
    if (!f.dustSounded) {
      f.dustSounded = true;
      this.characterSound(f, 'disintegration');
    }
    const points = Array.from({ length: 7 }, (_, i) => along((HEAD_TOP_M * i) / 6));
    // Most dust leaves early, thinning out as the last of the body fades.
    const count = Math.round(260 * frameDtS * (1.2 - k));
    // The look of the dust comes from the fighter's Effects Profile (grey dust, or embers and ash). Ink creatures melt back into ink.
    const fx = EFFECTS[f.def.effects.disintegration];
    const ink = isInkCreature(f);
    this.frameDust.push({
      points,
      colour: f.def.look.limb,
      colours: ink ? INK_SPLASH : fx?.dust,
      ...(ink ? { onlyColours: true } : {}),
      embers: fx?.embers ? Math.round((fx.embers * frameDtS) / 1.6) : 0,
      count,
    });
  }

  /**
   * Ink creatures (Inkmaster's clones and monster): they rise out of a pool of ink, splash ink where they are hurt and sink back into
   * the floor when they go. Presentation only.
   */
  private inkCreatureFx(f: FighterEntity, x: number, y: number, heightM: number, frameDtS: number): void {
    const view = f.view;
    if (!view || !isInkCreature(f)) return;
    const c = f.combatant;
    const big = f.def.effects.body === 'inkbeast';
    const span = (heightM + 1.0) * (big ? 1.8 : 1);
    if (big) view.wild = this.wildAct(f);
    if (c.isKo) {
      // Melting: the figure sinks and pools as it fades, then drips away.
      const k = Math.min(1, Math.max(0, (c.koAge - KO_DISSOLVE_FROM_S) / KO_DISSOLVE_S));
      view.setGrowth(1 - 0.4 * k);
      if (k > 0 && k < 1)
        this.frameDust.push({
          points: [{ x, y, z: 0.05 }],
          colour: 0x050505,
          colours: INK_SPLASH,
          onlyColours: true,
          count: Math.round(70 * frameDtS),
        });
      return;
    }
    f.inkAgeS += frameDtS;
    // The beast's own blows leave great strokes of ink in the air the moment they go through, whether or not anyone is there.
    const blow = big ? f.combo.attack : null;
    const lands = blow ? blow.windupS / (blow.windupS + blow.activeS + blow.recoveryS) : 1;
    if (blow && f.inkBlowK < lands && f.combo.progress >= lands) {
      const { reachM, hitRadiusM: radiusM } = blow;
      if (blow.heavy)
        this.vfx?.inkBlow('bite', { x: f.x + f.aim.x * reachM, y: f.y + f.aim.y * reachM }, f.aim, radiusM);
      else this.vfx?.inkBlow('claw', f, f.aim, reachM + radiusM * 0.6);
    }
    f.inkBlowK = blow ? f.combo.progress : 1;
    if (f.inkAgeS < INK_RISE_S) {
      // Rising: it wells up out of a pool, a splash ringing the spot.
      const k = f.inkAgeS / INK_RISE_S;
      const e = 1 - (1 - k) * (1 - k);
      view.setGrowth(0.35 + 0.65 * e);
      view.root.alpha = Math.min(view.root.alpha, 0.25 + 0.75 * e);
      this.frameDust.push({
        points: [0, 1, 2, 3].map((i) => ({
          x: x + Math.cos(i * 1.6 + f.inkAgeS * 7) * 0.35,
          y: y + Math.sin(i * 1.6 + f.inkAgeS * 7) * 0.35,
          z: 0.1 + k * span * 0.5,
        })),
        colour: 0x050505,
        colours: INK_SPLASH,
        onlyColours: true,
        count: Math.round(70 * frameDtS * (1 - k * 0.5)),
      });
    } else view.setGrowth(1);
    // Hurt: a spray of ink flies off the body where it was struck.
    const hp = c.hp;
    if (f.inkHp !== null && hp < f.inkHp - 0.01) {
      const lost = f.inkHp - hp;
      this.frameDust.push({
        points: [0.35, 0.55, 0.75].map((z) => ({ x, y, z: heightM + span * z * 0.6 })),
        colour: 0x050505,
        colours: INK_SPLASH,
        onlyColours: true,
        count: Math.min(26, 6 + Math.round(lost * 0.35)),
      });
    }
    f.inkHp = hp;
  }

  /** What the ink monster is doing, for its head, jaw and tail. */
  private wildAct(f: FighterEntity): WildAct {
    const { combatant: c, caster } = f;
    const blow = f.combo.attack;
    const cast = caster?.cast;
    const act = {
      pace: f.view?.motion ?? 0,
      hurt: c.state === 'stunned' ? 1 : 0,
      ageS: f.inkAgeS,
      gone: c.isKo ? Math.min(1, c.koAge / (KO_DISSOLVE_FROM_S + KO_DISSOLVE_S * 0.5)) : 0,
    };
    if (blow) {
      const lands = blow.windupS / (blow.windupS + blow.activeS + blow.recoveryS);
      const k = f.combo.progress;
      return {
        ...act,
        move: blow.heavy ? 'bite' : 'claw',
        wound: Math.min(1, k / lands),
        struck: k > lands ? (k - lands) / (1 - lands) : 0,
      };
    }
    if (!cast) return { ...act, move: null, wound: 0, struck: 0 };
    const move = cast.def.delivery.type === 'beam' ? 'breath' : 'slam';
    if (cast.phase === 'windup') return { ...act, move, wound: caster!.phaseProgress, struck: 0 };
    return { ...act, move, wound: 1, struck: Math.max(0.01, caster!.phaseProgress) };
  }

  debugStats(): Record<string, string | number> {
    const p = this.player;
    return {
      pos: `${p.x.toFixed(1)}, ${p.y.toFixed(1)}`,
      hp: `${p.hp}/${this.dummy.hp}`,
      stamina: p.stamina.toFixed(0),
      state: `${p.state}/${this.dummy.state}`,
      attack: p.attack ?? '-',
      zoom: this.cameraState ? `${this.cameraState.shortSideM.toFixed(1)} m` : '-',
      doors: this.doors.map((d) => (d.broken ? 'broken' : d.open ? 'open' : 'closed')).join(',') || '-',
      'dummy attacks': this.dummyAttacks ? 'on' : 'off',
    };
  }

  unload(): void {
    for (const f of this.fighters) f.detach();
    this.summons.list.length = 0;
    this.scenery?.destroy();
    this.scenery = null;
    this.afterImages?.destroy();
    this.afterImages = null;
    this.view?.destroy();
    this.physics?.dispose();
    this.view = null;
    this.culler = null;
    this.overlay = null;
    this.physics = null;
    this.camera = null;
    this.doors = [];
    this.props = null;
    this.abilities = null;
    this.occlusion = null;
    this.vfx = null; // destroyed with the arena view
    this.illusionImages.clear();
    this.shadeImages.clear();
    this.debrisView?.destroy();
    this.debrisView = null;
    this.grounded.clear();
  }
}

/** An AI fighter goes for a hostile rabbit this close before it blows. */
const RABBIT_DEFUSE_RANGE_M = 5;

/** A long ability that stops when its caster is hit: a beam, a long stream of shots, or anything flagged `breaksOnHit` (owner, 26/11/2026). */
function isChannelled(def: AbilityDef): boolean {
  const d = def.delivery;
  return Boolean(def.breaksOnHit) || d.type === 'beam' || (d.type === 'projectile' && (d.burst?.count ?? 0) >= 20);
}

/** What a landed blow of an ability does, for the AI's choice of a blow (Shroud's ready Death Mark): its damage, reach and wind-up; a teleport only sets one up. */
function strikeOf(def: AbilityDef): { damage: number; reachM: number; windupS: number; setup?: boolean } | undefined {
  if (def.delivery.type === 'teleport')
    return { damage: 0, reachM: def.delivery.maxRangeM, windupS: def.castS, setup: true };
  if (def.payload.damage <= 0 || def.aimRangeM <= 0) return undefined;
  const own = def.delivery.type === 'beastMove' ? def.delivery.windupS : 0;
  return { damage: def.payload.damage, reachM: def.aimRangeM, windupS: def.castS + own };
}

/** Over Mimic's head: the animal he is and how long it lasts. */
function formTag(form: Beast | null | undefined): string | null {
  if (!form || form.phase === 'morph' || form.phase === 'revert') return null;
  return `${form.d.beast.toUpperCase()} ${Math.max(0, form.d.durationS - form.ageS).toFixed(1)}s`;
}

/** Whether a computer player in an animal's shape should use this now: a skilled one starts nothing the form will not last long enough to land. */
function worthInForm(form: Beast, def: AbilityDef, skill: number): boolean {
  const leftS = form.d.durationS - form.ageS;
  const d = def.delivery;
  // Changing back early gains nothing: his transformations recover all the while, and a beaten animal costs him no health.
  if (d.type === 'unshift') return false;
  if (d.type !== 'beastMove' || skill < 0.5) return true;
  const rushS = d.travel ? d.travel.rangeM / d.travel.speedMps : 0;
  return leftS > d.windupS + (d.hop?.s ?? 0) + rushS + d.strikeS + (d.grip?.holdS ?? 0);
}

/** The hardest single blow of a fighter's hand-to-hand moves, light and heavy. */
function basicDamageOf(moves: Readonly<Record<string, AttackDef>>): { light: number; heavy: number } {
  let light = 0;
  let heavy = 0;
  for (const m of Object.values(moves)) {
    if (m.heavy) heavy = Math.max(heavy, m.damage);
    else light = Math.max(light, m.damage);
  }
  return { light, heavy };
}
