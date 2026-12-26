import type { AbilitySlot, Delivery } from '../abilities/ability-def';
import type { AbilityTactic, BrainDesign } from '../data/ai/brains';
import type { Difficulty } from '../data/ai/difficulty';
import { type ChargedShot, planAgainstCharge } from './counter-play';
import { FoeReader } from './foe-reader';
import { castRisk, type MoveTiming, riskAccepted, type Threat } from './move-timing';

/**
 * Fighter AI (owner, 13/11/2026). One shared engine that plays each fighter by its OWN brain design
 * (`src/data/ai/brains.ts`: range, movement, defence, a tactic per ability, combo chains), at a
 * difficulty that sets how SMART it is (`src/data/ai/difficulty.ts`). Pure decisions, no engine:
 * the scene describes what the fighter perceives each step and applies the answer through the same
 * actions a player has (move, jump, melee, heavy, abilities, dodge, guard), so the AI plays by the
 * same rules (INV-5, INV-6). No character names here: personality lives in the designs.
 */
export type BrainSlot = AbilitySlot;

/** How the fight is going for one side (A5). */
export type FightPhase = 'opening' | 'even' | 'ahead' | 'behind' | 'critical';

/** Time Stop: a frozen foe is struck only from this fraction of melee reach, so every blow connects (planner §4.1). */
const FROZEN_SWING_K = 0.75;
const POSTURE_EVERY_S = 0.15;
/** The first seconds of a fight, before anything has happened. */
const OPENING_S = 5;

/** The reaction time a fighter's own `reactionS` is measured against: at this value the difficulty's reaction is used as it stands. */
const REFERENCE_REACTION_S = 0.25;
/** The aggression most fighters have: at this value the pauses between decisions are the level's own. */
const TYPICAL_AGGRESSION = 0.6;

/**
 * The difficulty as this one fighter plays it (owner, 15/12/2026: every AI setting must change the fight). A slower `reactionS` than the reference
 * stretches the level's reaction time (a ponderous brute), a quicker one shortens it; an `aggression` above the typical 0.6 shortens the pauses between its decisions
 * (it goes at the foe sooner), a low one lengthens them. Both stay within a band so no setting makes it superhuman or frozen.
 */
export function personalDifficulty(base: Difficulty, profile: BrainView['profile']): Difficulty {
  const reactionK = Math.min(2.5, Math.max(0.4, profile.reactionS / REFERENCE_REACTION_S));
  const tempoK = Math.min(1.1, Math.max(0.9, 1 - 0.3 * (profile.aggression - TYPICAL_AGGRESSION)));
  return { ...base, reactionS: base.reactionS * reactionK, tempo: base.tempo * tempoK };
}

export interface Vec2 {
  readonly x: number;
  readonly y: number;
}

/**
 * Something the opponent has put down or set going that hurts to stand in or cross: a warning ring about to burst, a lingering
 * cloud or fog, an armed mine, a beam, a shot in flight. Everything here is visible on screen to a player too.
 */
/** A design whose far preferred range is within this (metres) and that leans on melee counts as melee-focused. */
export const MELEE_FOCUSED_MAX_RANGE_M = 3.5;

export interface Hazard {
  readonly kind: 'zone' | 'fog' | 'mine' | 'beam' | 'shot' | 'laser';
  readonly x: number;
  readonly y: number;
  /** Its radius, or half its width for a beam or shot. */
  readonly radiusM: number;
  /** Seconds until it goes off (a warning ring); Infinity for what lingers. */
  readonly leftS: number;
  /** A beam's or shot's far end. */
  readonly toX?: number;
  readonly toY?: number;
}

/** Farther than this from the edge of a warning ring counts as deep inside it, and how fast it reckons it can run out (m/s). */
const WIDE_RING_M = 2.5;
const RUN_MPS = 4.5;

/** A pylon's laser this close to firing is dodged, not walked out of. */
const LASER_DODGE_AT_S = 0.15;

export interface BrainView {
  readonly timeS: number;
  readonly self: {
    readonly x: number;
    readonly y: number;
    /** What the feet stand on (0 = the floor). */
    readonly floorM: number;
    readonly airborne: boolean;
    readonly canAct: boolean;
    /** An attack or cast is under way (nothing new starts). */
    readonly busy: boolean;
    /** Health as a share of its maximum. */
    readonly hpFrac: number;
    /** The worst hurt of those it has called, as a share of that one's health. Absent: none standing. */
    readonly summonHpFrac?: number;
    /** Something is wearing it down that one of its own abilities would clear (see `cleanses`). */
    readonly ailing?: boolean;
    /** Its own maximum health (A1: a fragile fighter plays more carefully). */
    readonly maxHp?: number;
    /** Its Death Mark (Shroud): being stalked while the mark charges, or ready to be spent on its next landed attack. Absent: none. */
    readonly mark?: 'stalk' | 'ready' | null;
    /** Prismor's Crystal Sovereign: which weapon is in his hands (dual swords or the two-handed longsword) while the armour is up. Absent: no such kit. */
    readonly sovereign?: {
      readonly weapon: 'blades' | 'longsword';
      readonly armourFrac: number;
      /** Where the dual swords' ordinary blows touch (the distance the quick weapon fights at). */
      readonly bladesReachM: number;
    } | null;
    /** The hardest single blow of its hand-to-hand moves, light and heavy (what a ready Death Mark would triple). */
    readonly basicDamage?: { readonly light: number; readonly heavy: number };
  };
  /** The opponent, or null when it cannot be seen (blinded, in the dark, gone). */
  readonly target: {
    readonly x: number;
    readonly y: number;
    readonly vx: number;
    readonly vy: number;
    readonly floorM: number;
    readonly hpFrac: number;
    /** Knocked down or getting up: nothing lands; wait. */
    readonly down: boolean;
    /** Stunned, blinded or stuck in a whiffed blow's recovery: an opening. */
    readonly helpless: boolean;
    /** Swinging or casting at the moment. */
    readonly attacking: boolean;
    readonly cursed: boolean;
    /** Its abilities are locked (Nerve Lock), or its cooldowns already made longer (Dead Arm): both are shown over its head. */
    readonly locked?: boolean;
    readonly taxed?: boolean;
    /** Off the ground, or in its dodge, as seen on screen. */
    readonly airborne?: boolean;
    readonly dodging?: boolean;
    /** Its maximum health, as its health bar shows it (observable, A1). */
    readonly maxHp?: number;
    /** In the recovery of a blow it has already thrown: an opening (A3). */
    readonly recovering?: boolean;
    /** Frozen by Time Stop: nothing it does matters until time resumes (CH2). */
    readonly frozen?: boolean;
    /** Toxicity stacks it carries (Vexoris's poison). */
    readonly toxicity: number;
    /** A machine of the foe's (a Laser Pylon, a generator), not the foe: it is walked up to and struck however the fighter usually keeps its distance. */
    readonly structure?: boolean;
  } | null;
  /** Hazards from the opponent's side (A: hazard sense). Absent = none known. */
  readonly hazards?: readonly Hazard[];
  /** An enemy is charging an aimed shot (Siege Protocol). */
  readonly chargedShot?: ChargedShot | null;
  /** The opponent is mid-cast: how far its ability reaches and whether it is its ultimate (cast awareness). */
  readonly foeCast?: {
    readonly reachM: number;
    readonly ult: boolean;
    /** Which ability it is and the cooldown printed on it (what a player who knows the fighter knows). */
    readonly id?: string;
    readonly cooldownS?: number;
    /** It covers ground all round (step back from it) rather than a line (step aside). */
    readonly area?: boolean;
  } | null;
  /** Is this spot free to step to (no wall or furniture)? Absent: unknown, so assumed free. */
  open?(x: number, y: number): boolean;
  /** The opponent is firing a sustained stream of shots (a machine gun): keep moving, never stand in it. */
  readonly foeFiring?: boolean;
  readonly meleeReachM: number;
  /** Brock's own standing Ground Wall (a blow of his shoves it forward): where it is and how far it can slide. Absent: none. */
  readonly ownWall?: { readonly x: number; readonly y: number; readonly pushM: number } | null;
  readonly canClimb: boolean;
  /** The other enemies standing (team fights): any of them may break a wind-up. Absent: none. */
  readonly otherFoes?: readonly { readonly x: number; readonly y: number; readonly attacking: boolean }[];
  /** `channel`: a long ability (a beam, a machine-gun stream, a wind-up that a hit breaks) that stops if its caster is hit. */
  readonly abilities: readonly {
    readonly slot: AbilitySlot;
    readonly ready: boolean;
    readonly channel?: boolean;
    /** It clears what ails its caster and keeps more off (Dr. Pulse's Iron Pulse). */
    readonly cleanses?: boolean;
    /** How long it leaves its caster open and what it needs (absent: not weighed). */
    readonly timing?: MoveTiming;
    /** How the ability is delivered: a dedicated controller chooses by what an ability does, whichever slot it sits in. */
    readonly delivery?: Delivery['type'];
    /** Using it switches the weapon in hand while Crystal Sovereign's armour is up (Prismor's Shard Blade). */
    readonly switchesWeapon?: boolean;
    /** What a landed blow of this ability does and how far it reaches, how long its wind-up is, and whether it only sets a blow up (a teleport). */
    readonly strike?: {
      readonly damage: number;
      readonly reachM: number;
      readonly windupS: number;
      readonly setup?: boolean;
    };
  }[];
  /** What a dedicated portal controller also watches (absent for every other fighter). */
  readonly portal?: {
    /** His standing return portal. */
    readonly home: Vec2 | null;
    /** A portal move of his is still carrying him: nothing new starts. */
    readonly driving: boolean;
    /** The opponent cannot walk away just now (a rooted cast, held, stunned, down). */
    readonly foeRooted: boolean;
    /** The other enemies standing. */
    readonly others: readonly Vec2[];
  };
  /** The opponent is pouring a beam or firing a stream, or winding up an ability a hit breaks: hitting it stops the ability. */
  readonly foeChannel?: boolean;
  readonly profile: { readonly aggression: number; readonly attackEveryS: number; readonly reactionS: number };
  readonly design: BrainDesign;
  /** Overtime: never retreat or hit-and-run, always engage (tournament T1). */
  readonly forceEngage?: boolean;
  readonly difficulty: Difficulty;
  /** The next waypoint toward the target when walls or furniture are in the way (REQ-AI-5). */
  readonly route: Vec2 | null;
  random(): number;
}

/** What the scene asks of any computer controller: this one, or a fighter's own (`portal-brain.ts`). */
export interface AiController {
  think(v: BrainView): BrainOutput;
  readonly fightPhase: FightPhase;
  readonly used: ReadonlySet<AbilitySlot>;
  /** Where a dive's exit should come up, given the foe it is after. */
  exitPoint?(foe: { x: number; y: number; vx: number; vy: number; aim: Vec2 }): Vec2;
}

export interface BrainOutput {
  move: Vec2;
  jump: boolean;
  sprint: boolean;
  melee: boolean;
  heavy: boolean;
  dodge: boolean;
  guard: boolean;
  ability: { slot: AbilitySlot; at: Vec2 } | null;
  /** Staying behind something: the scene's walk round walls and errands to furniture do not pull it out. */
  holdCover?: boolean;
}

const CLIMB_AFTER_M = 0.5;
/** A jump that lands within this distance of where it started, still below its goal, failed. */
const JUMP_FAIL_RADIUS_M = 1.4;
/** How many failed jumps from about the same spot make it give that approach up. */
const JUMP_FAILS_TO_DETOUR = 2;
/** How long it walks a different line before trying again, seconds. */
const DETOUR_S = 1.4;
/** How long a combo chain stays open after its first ability, seconds. */
const COMBO_WINDOW_S = 2.5;
/** A punch string or heavy not thrown for this long is due at the next chance, seconds. */
/** Shoving a wall (Brock): the foe must stand this far beyond it, within this cone of the wall's line; how far the wall may be to kick or to step toward. */
const WALL_KICK_BEHIND_M = 1.2;
const WALL_KICK_COS = Math.cos((35 * Math.PI) / 180);
const WALL_KICK_SLACK_M = 0.3; // the wall centre is out in front of it: the blow reaches the near face, so it only needs to be this close
const WALL_KICK_APPROACH_M = 3.2;
const WALL_KICK_LINEUP_M = 7; // how far from its wall Brock will walk round to line the foe up behind it
const WALL_KICK_GAP_S = 1.2;
/** Sheltering behind its own wall: how far behind the wall it stands, and how far away the wall can be for it to be worth running to. */
const SHELTER_BEHIND_M = 1.1;
const SHELTER_MAX_M = 6;
const BASIC_ROTATION_S = 12;
/** A planner holds an ability for its moment at most this long, seconds. */
const PLANNER_PATIENCE_S = 20;
/** An ultimate held back for its moment is still used after this many seconds, so it never sits unused for good. */
const ULT_PATIENCE_S = 40;
/** Making room for a big move: how long it slips away for, and how long before it may again. */
const MAKE_ROOM_S = 0.9;
const MAKE_ROOM_GAP_S = 5;
/** About how long a knocked-down foe is out of the fight, seconds (fall and getting up). */
const DOWN_FOR_S = 1.3;
/** Death Mark: while it charges Shroud keeps between these distances from the opponent (outside its melee and most of its reach). */
const MARK_SAFE_LO_M = 5.5;
const MARK_SAFE_HI_M = 8;
/** Death Mark ready: how long it waits for a good moment before it takes the best blow it has, and the chance that counts as good enough to go now. */
const MARK_PATIENCE_S = 3.5;
const MARK_GO_CHANCE = 0.5;
const MARK_LATE_CHANCE = 0.3;
/** How far ahead a projectile is aimed at full prediction, in seconds of the target's motion. */
export const AI_LEAD_S = 0.5;
/** A lead never carries the aimed spot further than this from where the foe really stands, metres. */
const LEAD_MAX_M = 3;

/**
 * Where an AI aims a directional ability: the foe's actual position pushed ahead by its motion (`leadS` seconds), never further than
 * `LEAD_MAX_M` and never to the far side of the caster. A foe flung past the caster, or one skimming by at speed, would otherwise draw the
 * ability behind the AI while the foe stands in front of it (owner, 15/12/2026).
 */
export function aimPoint(self: Vec2, foe: Vec2, foeVel: Vec2, leadS: number): Vec2 {
  let dx = foeVel.x * leadS;
  let dy = foeVel.y * leadS;
  const len = Math.hypot(dx, dy);
  if (len > LEAD_MAX_M) {
    dx = (dx / len) * LEAD_MAX_M;
    dy = (dy / len) * LEAD_MAX_M;
  }
  const ahead = { x: foe.x + dx, y: foe.y + dy };
  const toFoe = { x: foe.x - self.x, y: foe.y - self.y };
  const toAim = { x: ahead.x - self.x, y: ahead.y - self.y };
  // The lead may only bend the aim a little: past 45 degrees from the line to the foe it is dropped.
  const cos =
    (toFoe.x * toAim.x + toFoe.y * toAim.y) / (Math.hypot(toFoe.x, toFoe.y) * Math.hypot(toAim.x, toAim.y) || 1);
  return cos < 0.7 ? { x: foe.x, y: foe.y } : ahead;
}

/** Backing off longer than this without a break, it turns and fights instead (no endless retreat). */
const RETREAT_LIMIT_S = 3;
/** How far ahead it looks for a wall before stepping back, metres. */
const LOOK_BACK_M = 1.2;
/** A bait: how long it steps in or shifts, then how long it draws back, and the pause before the next one. */
const BAIT_IN_S = 0.45;
const BAIT_OUT_S = 0.5;
const BAIT_GAP_S = 6;

type BaitKind = 'stepInOut' | 'sidestep' | 'drawBack';
const BAITS: readonly BaitKind[] = ['stepInOut', 'sidestep', 'drawBack'];

/** How long an unsighted AI still heads for where it last saw its target (seconds). */
const UNSIGHTED_MEMORY_S = 4;
/**
 * An overdue punch string or heavy brings it in from this far (owner: every fighter uses its whole
 * kit; a keep-away fighter like Necro would otherwise never get close enough for its heavy).
 */
const BASIC_DUE_CHASE_M = 9;

export class FighterBrain implements AiController {
  private lastS = 0;
  private nextAbilityS = 1.2;
  private nextHeavyS = 2;
  private nextMeleeS = 0;
  private nextWallKickS = 0;
  private burstLeft = 0;
  private nextJumpS = 0;
  /** A jump up toward a higher floor is waiting to be judged: where and when it left the ground. */
  private jumpFrom: Vec2 | null = null;
  private jumpAtS = 0;
  private failedJumps = 0;
  private detourUntilS = 0;
  private detourDir: Vec2 = { x: 0, y: 0 };
  private detourSide = 1;
  private personalBase: Difficulty | null = null;
  private personalFor: BrainView['profile'] | null = null;
  private personalCached: Difficulty | null = null;
  private strafe = 1;
  /** Death Mark: when the mark became ready, and a probe of where he stood a moment ago (a wall behind him flips the way he circles). */
  private markReadyS = -1;
  private ringProbe: { x: number; y: number; atS: number } | null = null;
  private nextMarkDodgeS = 0;
  private nextWeaveS = 0;
  private channelSeenS = -1;
  private nextStrafeS = 0;
  private hesitateUntilS = 0;
  private guardUntilS = 0;
  private retreatUntilS = 0;
  private commitUntilS = 0;
  /** A big move is ready and only the danger holds it back: when that was last so, and when it may next step away to make room for it. */
  private heldBackS = -10;
  private nextRoomS = 0;
  private roomUntilS = 0;
  /** When the foe was seen to go down (-1: it is up). */
  private downSinceS = -1;
  private brawl = false;
  private nextPhaseS = 0;
  private threatSeenS = -1;
  /** Where the target was last seen, and when (game seconds); null before it was ever seen. */
  private lastSeen: { x: number; y: number; atS: number; vx: number; vy: number } | null = null;
  /** Unsighted: the way it is searching, until when. */
  private searchDir = { x: 1, y: 0 };
  private nextSearchTurnS = 0;
  private readonly reader = new FoeReader();
  private backingSinceS = -1;
  private nextBaitS = 4;
  private bait: { kind: BaitKind; startS: number } | null = null;
  private sidestepUntilS = 0;
  private lastBait: BaitKind | null = null;
  private threatHandled = false;
  private openingSeenS = -1;
  private comboNext: AbilitySlot | null = null;
  private comboUntilS = 0;
  private readonly lastUsed = new Map<AbilitySlot, number>();
  /** Adaptation: how much the player keeps in close (0..1, smoothed). */
  private playerClose = 0.5;
  /** When the player started its recent attacks (reading its rhythm). */
  private readonly playerSwings: number[] = [];
  private wasAttacking = false;
  private stringEndS = -10;
  private lastHeavyS = 0;
  private lastStringS = 0;
  private nextReadS = 0;
  /** A5: where the fight stands, re-read a few times a second (A6: cheap per-step decisions, the evaluation cached). */
  private phase: FightPhase = 'opening';
  private fragile = false;
  private sturdy = false;
  private nextPostureS = 0;

  /** The current reading of the fight (for tests and tuning). */
  get fightPhase(): FightPhase {
    return this.phase;
  }

  /**
   * Stat, health and opponent awareness (A1, A2, A5), from what a player can see too: both health bars, their sizes and
   * how the fight is going. Smarter tiers only; Easy keeps playing from its design alone.
   */

  /** The difficulty with this fighter's own reaction time and aggression laid on (cached: it only changes with the level or the profile). */
  private personal(v: BrainView): Difficulty {
    if (this.personalBase !== v.difficulty || this.personalFor !== v.profile || !this.personalCached) {
      this.personalBase = v.difficulty;
      this.personalFor = v.profile;
      this.personalCached = personalDifficulty(v.difficulty, v.profile);
    }
    return this.personalCached;
  }

  private readPosture(v: BrainView): void {
    const now = v.timeS;
    if (now < this.nextPostureS) return;
    this.nextPostureS = now + POSTURE_EVERY_S;
    const s = v.self;
    const t = v.target;
    if (!t || v.difficulty.punishSkill < 0.35) {
      this.phase = 'even';
      this.fragile = false;
      this.sturdy = false;
      return;
    }
    const selfMax = s.maxHp ?? 1000;
    const foeMax = t.maxHp ?? selfMax;
    const toughness = selfMax / Math.max(1, foeMax);
    this.fragile = toughness < 0.85;
    this.sturdy = toughness > 1.2;
    const selfHp = s.hpFrac * selfMax;
    const foeHp = t.hpFrac * foeMax;
    if (now < OPENING_S && s.hpFrac > 0.95 && t.hpFrac > 0.95) this.phase = 'opening';
    else if (s.hpFrac < 0.25 || selfHp < foeHp * 0.4) this.phase = 'critical';
    else if (selfHp < foeHp * 0.7) this.phase = 'behind';
    else if (selfHp > foeHp * 1.35) this.phase = 'ahead';
    else this.phase = 'even';
  }

  /** Which abilities it has used, for tests and tuning. */
  get used(): ReadonlySet<AbilitySlot> {
    return new Set(this.lastUsed.keys());
  }

  /**
   * Fighting without sight: head for the target's last known position and swing when there (the
   * target may well have moved); once that memory is stale or reached, wander in a direction that
   * changes every second or so, guarding at random. It never stands still and never reads the
   * target's real position.
   */
  private unsighted(v: BrainView, out: BrainOutput): BrainOutput {
    const now = v.timeS;
    const s = v.self;
    const mem = this.lastSeen;
    if (mem && now - mem.atS < UNSIGHTED_MEMORY_S) {
      // A fair estimate from what it last saw (spec 5.3.1): the last position moved on by the last seen velocity for the time since, with
      // growing uncertainty; never the target's true position.
      const since = Math.min(1.2, now - mem.atS);
      const ex = mem.x + mem.vx * since * 0.6;
      const ey = mem.y + mem.vy * since * 0.6;
      const dx = ex - s.x;
      const dy = ey - s.y;
      const d = Math.hypot(dx, dy);
      if (d > v.meleeReachM * 0.8) {
        out.move = this.roundWhatItFeels(v, { x: dx / d, y: dy / d });
        return out;
      }
      // At the spot: a strike where it was, then search from here.
      if (!s.busy && now >= this.nextMeleeS) {
        out.melee = true;
        this.nextMeleeS = now + v.profile.attackEveryS;
      }
      this.lastSeen = null;
      return out;
    }
    if (now >= this.nextSearchTurnS) {
      const a = v.random() * Math.PI * 2;
      this.searchDir = { x: Math.cos(a), y: Math.sin(a) };
      this.nextSearchTurnS = now + 0.7 + v.random() * 0.9;
      // Now and then it raises its guard for a moment instead (it cannot see what is coming).
      if (v.random() < 0.25) this.guardUntilS = now + 0.4;
    }
    if (now < this.guardUntilS) {
      out.guard = true;
      return out;
    }
    this.searchDir = this.roundWhatItFeels(v, this.searchDir);
    out.move = this.searchDir;
    if (!s.busy && now >= this.nextMeleeS && v.random() < 0.02) {
      out.melee = true; // a wild swing into the dark
      this.nextMeleeS = now + v.profile.attackEveryS;
    }
    return out;
  }

  /** Unsighted, it still feels a wall or a desk it walks into, and turns the least it can to get past it instead of pushing on (owner, 13/11/2026: never idle). */
  private roundWhatItFeels(v: BrainView, dir: Vec2): Vec2 {
    if (!v.open) return dir;
    for (const turn of [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4]) {
      const [c, n] = [Math.cos(turn), Math.sin(turn)];
      const d = { x: dir.x * c - dir.y * n, y: dir.x * n + dir.y * c };
      if (v.open(v.self.x + d.x * LOOK_BACK_M, v.self.y + d.y * LOOK_BACK_M)) return d;
    }
    return dir;
  }

  /** One decision, then the hazard sense: a smart opponent never walks into what the other side has set going. */
  think(v: BrainView): BrainOutput {
    if (v.difficulty.readSkill > 0) this.reader.observe(v);
    return this.avoidHazards(v, this.counterCharge(v, this.keepRoom(v, this.decide(v))));
  }

  /** A charged shot is answered (see `planAgainstCharge`): reach him, hide, or dodge. From Normal up, after its reaction time. */
  private counterCharge(v: BrainView, out: BrainOutput): BrainOutput {
    const c = v.chargedShot;
    if (!c || v.difficulty.punishSkill < 0.3) {
      this.chargeSeenS = -1;
      return out;
    }
    if (this.chargeSeenS < 0) this.chargeSeenS = v.timeS;
    const s = v.self;
    if (!s.canAct || v.timeS - this.chargeSeenS < this.personal(v).reactionS) return out;
    const plan = planAgainstCharge(s, v.meleeReachM, c);
    const dx = c.x - s.x;
    const dy = c.y - s.y;
    const dist = Math.hypot(dx, dy) || 1e-6;
    out.jump = false;
    out.guard = false;
    out.sprint = true;
    if (plan.kind === 'rush') {
      const near = dist <= v.meleeReachM;
      out.move = near ? { x: 0, y: 0 } : { x: dx / dist, y: dy / dist };
      if (near && !s.busy) out.melee = true;
      return out;
    }
    out.melee = false;
    out.heavy = false;
    out.ability = null;
    if (plan.kind === 'sidestep') {
      out.move = { x: -dy / dist, y: dx / dist };
      out.dodge = plan.dodge;
      return out;
    }
    out.holdCover = true;
    const to = plan.kind === 'hide' ? { x: plan.x - s.x, y: plan.y - s.y } : { x: 0, y: 0 };
    const far = Math.hypot(to.x, to.y);
    out.move = far > 0.2 ? { x: to.x / far, y: to.y / far } : { x: 0, y: 0 };
    return out;
  }

  /**
   * Stepping back into a wall or a desk goes nowhere: it slides along whichever side is open instead. Backing off for too long it stops running and
   * turns to fight. Both only for those who move well enough to think about it.
   */
  private keepRoom(v: BrainView, out: BrainOutput): BrainOutput {
    const t = v.target;
    const len = Math.hypot(out.move.x, out.move.y);
    if (!t || v.difficulty.moveSkill < 0.4 || len < 0.1) {
      this.backingSinceS = -1;
      return out;
    }
    const s = v.self;
    const tx = t.x - s.x;
    const ty = t.y - s.y;
    const dist = Math.hypot(tx, ty) || 1;
    const heading = (out.move.x * tx + out.move.y * ty) / (len * dist);
    if (heading > -0.5) {
      this.backingSinceS = -1;
      return out;
    }
    if (this.backingSinceS < 0) this.backingSinceS = v.timeS;
    else if (v.timeS - this.backingSinceS > RETREAT_LIMIT_S && s.mark !== 'stalk') {
      // Enough running: it stops giving ground and circles, facing the foe (a keep-away fighter is not pushed into a brawl).
      this.retreatUntilS = 0;
      this.sidestepUntilS = v.timeS + 1.5;
      this.backingSinceS = -1;
    }
    const open = (d: Vec2) => v.open?.(s.x + d.x * LOOK_BACK_M, s.y + d.y * LOOK_BACK_M) !== false;
    if (open({ x: out.move.x / len, y: out.move.y / len })) return out;
    const side = { x: -ty / dist, y: tx / dist };
    const first = { x: side.x * this.strafe, y: side.y * this.strafe };
    const other = { x: -first.x, y: -first.y };
    if (open(first)) out.move = first;
    else if (open(other)) {
      this.strafe = -this.strafe;
      out.move = other;
    }
    return out;
  }

  /**
   * Baiting: now and then, at middle range against a foe with something to waste, it steps in and out, cuts across, or draws back, and is ready to
   * answer whatever that pulls out. Never the same trick twice running.
   */
  private baiting(v: BrainView, toward: Vec2, dist: number): Vec2 | null {
    const diff = v.difficulty;
    const now = v.timeS;
    if (this.bait) {
      const age = now - this.bait.startS;
      if (age >= BAIT_IN_S + BAIT_OUT_S || v.foeCast || v.target!.attacking) {
        // It bit, or the trick is over: be ready to go in after it.
        this.bait = null;
        this.commitUntilS = now + 1.2;
        return null;
      }
      const side = { x: -toward.y * this.strafe, y: toward.x * this.strafe };
      const first = age < BAIT_IN_S;
      if (this.bait.kind === 'stepInOut') return first ? toward : { x: -toward.x, y: -toward.y };
      if (this.bait.kind === 'sidestep') return first ? side : { x: -side.x, y: -side.y };
      return first ? { x: -toward.x, y: -toward.y } : toward;
    }
    if (diff.baitSkill <= 0 || now < this.nextBaitS || v.forceEngage || this.phase === 'critical') return null;
    if (dist < v.meleeReachM * 1.4 || dist > v.meleeReachM * 4 || this.reader.pressing(now)) return null;
    this.nextBaitS = now + BAIT_GAP_S * (0.7 + v.random() * 0.8);
    if (v.random() >= diff.baitSkill) return null;
    const choices = BAITS.filter((k) => k !== this.lastBait);
    const kind = choices[Math.floor(v.random() * choices.length)]!;
    this.bait = { kind, startS: now };
    this.lastBait = kind;
    return this.baiting(v, toward, dist);
  }

  private hazardSeenS = -1;
  private chargeSeenS = -1;
  private hazardBlind = false;
  private nextCastReadS = 0;

  /**
   * Hazard sense (difficulty `hazardSense`): after its reaction time it steps out of a ring, cloud or beam it is standing in, and
   * the better tiers also refuse to walk into one. Easy never notices them.
   */
  private avoidHazards(v: BrainView, out: BrainOutput): BrainOutput {
    // A close-range fighter treats a poison fog as ground to fight on, not a wall: it only chips and slows, and its foe stands inside it (Plague Bloom, owner 20/12/2026).
    const meleeFocused = v.design.meleeBias >= 0.6 && v.design.preferredRangeM[1] <= MELEE_FOCUSED_MAX_RANGE_M;
    const hs = meleeFocused ? v.hazards?.filter((h) => h.kind !== 'fog') : v.hazards;
    const sense = v.difficulty.hazardSense;
    if (!hs || hs.length === 0 || sense <= 0) {
      this.hazardSeenS = -1;
      return out;
    }
    const s = v.self;
    const now = v.timeS;
    let px = 0;
    let py = 0;
    let threatened = false;
    let urgent = false;
    let dodgeNow = false;
    let run = false;
    const inside = (x: number, y: number): { x: number; y: number; soon: boolean } | null => {
      let ax = 0;
      let ay = 0;
      let hit = false;
      let soon = false;
      for (const h of hs) {
        let cx = h.x;
        let cy = h.y;
        if (
          (h.kind === 'beam' || h.kind === 'shot' || h.kind === 'laser') &&
          h.toX !== undefined &&
          h.toY !== undefined
        ) {
          const sx = h.toX - h.x;
          const sy = h.toY - h.y;
          const len2 = sx * sx + sy * sy || 1;
          const k = Math.max(0, Math.min(1, ((x - h.x) * sx + (y - h.y) * sy) / len2));
          cx = h.x + sx * k;
          cy = h.y + sy * k;
        }
        const d = Math.hypot(x - cx, y - cy);
        const margin = h.radiusM + (h.kind === 'mine' ? 0.7 : 0.5);
        if (d >= margin) continue;
        // A ring that is not about to burst is only worth leaving once it nears; what lingers or flies is always worth it.
        // From deep inside a wide ring the way out is long: it sets off earlier and does not stop to cast.
        const wayOutM = margin - d;
        const wide = h.kind === 'zone' && wayOutM > WIDE_RING_M;
        if (h.kind === 'zone' && h.leftS > (wide ? wayOutM / RUN_MPS + 1.6 : 1.6)) continue;
        if (wide) run = true;
        hit = true;
        if (h.leftS < 0.8 || h.kind === 'beam' || h.kind === 'shot' || h.kind === 'laser') soon = true;
        // About to fire with no time left to walk clear: dodge through it.
        if (h.kind === 'laser' && h.leftS <= LASER_DODGE_AT_S) dodgeNow = true;
        const away = d < 1e-3 ? { x: 1, y: 0 } : { x: (x - cx) / d, y: (y - cy) / d };
        ax += away.x * (margin - d + 0.3);
        ay += away.y * (margin - d + 0.3);
      }
      return hit ? { x: ax, y: ay, soon } : null;
    };
    const here = inside(s.x, s.y);
    if (here) {
      threatened = true;
      urgent = here.soon;
      px = here.x;
      py = here.y;
    }
    if (!threatened) {
      // The better tiers also refuse to walk into one: the step it is about to take lands inside a hazard.
      this.hazardSeenS = -1;
      const mv = Math.hypot(out.move.x, out.move.y);
      if (sense >= 0.7 && mv > 0.1 && !s.busy) {
        const ahead = inside(s.x + (out.move.x / mv) * 1.1, s.y + (out.move.y / mv) * 1.1);
        if (ahead) {
          const tx = -ahead.y;
          const ty = ahead.x; // slide along the edge rather than in
          const dot = tx * out.move.x + ty * out.move.y;
          const sgn = dot >= 0 ? 1 : -1;
          const tl = Math.hypot(tx, ty) || 1;
          out.move = { x: (tx / tl) * sgn, y: (ty / tl) * sgn };
          out.sprint = false;
        }
      }
      return out;
    }
    if (this.hazardSeenS < 0) {
      this.hazardSeenS = now;
      this.hazardBlind = v.random() >= sense; // misses it this time: the lower tiers keep standing there
    }
    if (this.hazardBlind || now - this.hazardSeenS < this.personal(v).reactionS) return out;
    const l = Math.hypot(px, py) || 1;
    out.move = { x: px / l, y: py / l };
    out.sprint = true;
    out.jump = false;
    if (dodgeNow) out.dodge = true;
    if (run) out.ability = null;
    if (urgent || run) {
      out.melee = false;
      out.heavy = false;
    }
    return out;
  }

  private decide(v: BrainView): BrainOutput {
    const out: BrainOutput = {
      move: { x: 0, y: 0 },
      jump: false,
      sprint: false,
      melee: false,
      heavy: false,
      dodge: false,
      guard: false,
      ability: null,
    };
    const now = v.timeS;
    const dtS = Math.max(0, now - this.lastS);
    this.lastS = now;
    const s = v.self;
    const t = v.target;
    if (!s.canAct) return out;
    // Unsighted (blinded, or the target outside its sight in the dark; owner, 13/11/2026): it never
    // freezes and never knows where the target is. It goes for where it last saw it and strikes
    // there, or searches unpredictably, guarding now and then.
    if (!t) return this.unsighted(v, out);
    this.lastSeen = { x: t.x, y: t.y, atS: now, vx: t.vx, vy: t.vy };
    // A foe frozen in Time Stop cannot strike, cast or dodge: nothing it is doing is a threat to read (Chronos's Time Stop, owner 04/12/2026).
    const reacting = !t.frozen;
    const diff = this.personal(v);
    const d = v.design;
    this.readPosture(v);
    const dx = t.x - s.x;
    const dy = t.y - s.y;
    const dist = Math.hypot(dx, dy) || 1e-6;
    const toward = { x: dx / dist, y: dy / dist };

    // Cast awareness: it reads the opponent's wind-up. Inside its reach it gives ground before the ability goes off; a smart tier
    // also gets in to interrupt an ultimate (see `pickAbility`), and one that cannot be seen coming is simply taken.
    if (reacting && v.foeCast && diff.castAwareness > 0 && now >= this.nextCastReadS) {
      this.nextCastReadS = now + Math.max(0.35, diff.reactionS * 2);
      // A move it has seen again and again is read more surely.
      const known = diff.readSkill >= 0.6 && v.foeCast.id !== undefined && this.reader.leansOn(v.foeCast.id);
      const sees = diff.castAwareness * (known ? 1 : v.foeCast.ult ? 0.8 : 0.5);
      if (dist < v.foeCast.reachM + 1 && v.random() < sees) {
        if (!(v.foeCast.ult && diff.castAwareness >= 0.6 && dist < 3.2)) {
          // Something aimed down a line is stepped out of sideways; what covers the ground all round is backed away from.
          if (diff.readSkill >= 0.6 && v.foeCast.area === false && v.random() < 0.7) {
            this.strafe = v.random() < 0.5 ? -1 : 1;
            this.sidestepUntilS = now + 0.45;
          } else this.retreatUntilS = now + 0.7 + diff.reactionS;
        }
      }
    }

    // Adapting to the player (Hard and up): does the player rush in or keep away?
    if (diff.adapts) this.playerClose += ((dist < 2 ? 1 : 0) - this.playerClose) * Math.min(1, dtS / 5);

    // The player's rhythm: how many attacks it started in the last few seconds.
    if (t.attacking && !this.wasAttacking) this.playerSwings.push(now);
    this.wasAttacking = t.attacking;
    while (this.playerSwings.length > 0 && now - this.playerSwings[0]! > 4) this.playerSwings.shift();
    const swingRate = this.playerSwings.length / 4;
    // Anticipating (smarter opponents): close to a player who keeps swinging, it defends before
    // the blow lands (a fast jab beats any reaction; a read does not).
    if (reacting && diff.adapts && dist < v.meleeReachM * 1.5 && swingRate > 0.3 && now >= this.nextReadS && !s.busy) {
      this.nextReadS = now + Math.max(0.3, diff.reactionS * 3);
      if (v.random() < diff.defendSkill * 0.6) {
        const block = d.defence === 'block' || (d.defence === 'mixed' && v.random() < 0.5);
        if (block) this.guardUntilS = now + 0.5;
        else out.dodge = true;
        this.nextReadS = now + 1.5; // then back on the attack before reading again
      }
    }
    // A3: a player who swings on a steady beat is met just before the next swing (a read, not a reaction).
    if (
      reacting &&
      diff.adapts &&
      this.playerSwings.length >= 3 &&
      now >= this.nextReadS &&
      !s.busy &&
      dist < v.meleeReachM * 1.7
    ) {
      const n = this.playerSwings.length;
      const i1 = this.playerSwings[n - 1]! - this.playerSwings[n - 2]!;
      const i2 = this.playerSwings[n - 2]! - this.playerSwings[n - 3]!;
      const due = this.playerSwings[n - 1]! + i1;
      if (Math.abs(i1 - i2) < 0.25 && i1 > 0.35 && now >= due - 0.2 && now <= due + 0.05) {
        this.nextReadS = now + 1.2;
        if (v.random() < diff.defendSkill * 0.7) {
          if (d.defence === 'block' || (d.defence === 'mixed' && v.random() < 0.5)) this.guardUntilS = now + 0.5;
          else out.dodge = true;
        }
      }
    }
    // Reading an incoming blow: after its reaction time, it may dodge or block (by personality).
    if (reacting && t.attacking && dist < 2.4) {
      if (this.threatSeenS < 0) this.threatSeenS = now;
      if (!this.threatHandled && now - this.threatSeenS >= diff.reactionS) {
        this.threatHandled = true;
        // A2/A5: hurt and behind it defends harder; well ahead it can afford to trade.
        const care = this.phase === 'critical' ? 1.25 : this.phase === 'ahead' ? 0.85 : this.fragile ? 1.1 : 1;
        if (v.random() < Math.min(1, diff.defendSkill * care)) {
          // A reader keeps its dodge for what cannot be blocked: an ordinary swing is met with the guard by anyone who can raise it.
          const plainSwing = !v.foeCast && diff.readSkill >= 0.6 && d.defence === 'mixed';
          const block = plainSwing || d.defence === 'block' || (d.defence === 'mixed' && v.random() < 0.5);
          if (block) this.guardUntilS = now + 0.55;
          else out.dodge = true;
        }
      }
    } else {
      this.threatSeenS = -1;
      this.threatHandled = false;
    }
    if (now < this.guardUntilS) {
      out.guard = true;
      return out;
    }
    if (out.dodge) return out;

    // Death Mark (Shroud): charging, he keeps away and slips blows; ready, he waits for the moment and picks the blow that will triple best.
    if (s.mark !== 'ready') this.markReadyS = -1;
    if (!t.structure && s.mark === 'stalk') return this.markStalk(v, out, dist, toward);
    if (!t.structure && s.mark === 'ready') {
      const plan = this.markReady(v, out, dist, toward, !!t.frozen);
      if (plan) return plan;
    }

    // An easier opponent hesitates now and then: no attack for a moment, but it keeps moving
    // round the target (owner, 13/11/2026: an AI never stands idle).
    const hesitating = (): BrainOutput => {
      out.move = { x: -toward.y * this.strafe * 0.45, y: toward.x * this.strafe * 0.45 };
      return out;
    };
    if (reacting && now < this.hesitateUntilS) return hesitating();
    if (reacting && diff.hesitatePerS > 0 && v.random() < diff.hesitatePerS * dtS) {
      this.hesitateUntilS = now + 0.4 + v.random() * 0.5;
      return hesitating();
    }

    // Seeing an opening takes its reaction time; spotting it at all takes skill.
    let punishing = false;
    const read = diff.readSkill;
    const missed = read >= 0.5 && this.reader.whiffed(now) && dist <= v.meleeReachM * 2.2;
    const spent = read >= 0.5 && (this.reader.pressing(now) || this.reader.favouriteSpent(now));
    const opening =
      missed || t.helpless || (diff.punishSkill >= 0.35 && t.recovering === true && dist <= v.meleeReachM * 2.2);
    // A foe that has wasted its big move, or keeps running, is gone after.
    if (spent || (read >= 0.5 && this.reader.runsAway)) this.commitUntilS = Math.max(this.commitUntilS, now + 0.5);
    // A foe pouring a beam or stream is open to being hit, and a hit stops it: a smart tier closes in to break it.
    if (v.foeChannel && diff.castAwareness >= 0.3 && dist <= v.meleeReachM * 5) {
      if (this.channelSeenS < 0) this.channelSeenS = now;
      punishing = now - this.channelSeenS >= diff.reactionS;
    } else this.channelSeenS = -1;
    if (t.frozen)
      punishing = true; // CH2: a foe frozen in Time Stop cannot answer: pile every blow in
    else if (opening) {
      if (this.openingSeenS < 0) this.openingSeenS = v.random() < diff.punishSkill ? now : Number.POSITIVE_INFINITY;
      punishing = now - this.openingSeenS >= diff.reactionS;
    } else this.openingSeenS = -1;

    // Where it wants to stand: its design's range, pushed out when hurt or (adapting) when rushed.
    let [lo, hi] = d.preferredRangeM;
    // Movement skill: a novice holds its range loosely and wanders; an expert keeps the exact distance its design wants.
    lo = Math.max(0.8, lo - 1.0 * (1 - diff.moveSkill));
    hi += 1.5 * (1 - diff.moveSkill);
    // A1/A2: a fragile fighter keeps further off, a sturdy one presses in; hurt and behind, even a brawler gives ground.
    if (this.fragile) {
      lo += 0.8;
      hi += 0.8;
    } else if (this.sturdy) {
      lo = Math.max(1, lo - 0.5);
      hi = Math.max(lo, hi - 0.5);
    }
    const retreatBelow = d.retreatBelowHp + (this.fragile ? 0.1 : 0) + (this.phase === 'critical' ? 0.1 : 0);
    if (retreatBelow > 0 && s.hpFrac < retreatBelow && !t.frozen && !v.forceEngage) lo = hi;
    if (diff.adapts && d.movement === 'kite' && this.playerClose > 0.5) {
      lo += 1;
      hi += 1;
    }

    // Chase onto furniture after a player standing on it.
    // (The walking route leads to the foe, not to a machine it has gone for instead.)
    const route = t.structure ? null : v.route;
    let chase = toward;
    if (route) {
      const rx = route.x - s.x;
      const ry = route.y - s.y;
      const rl = Math.hypot(rx, ry) || 1;
      chase = { x: rx / rl, y: ry / rl };
    }
    if (t.floorM - s.floorM > CLIMB_AFTER_M && v.canClimb) {
      // Failed jumps teach it: a jump that comes down where it left, still below the goal, did not work. After a couple from the same spot it stops
      // jumping there, backs off and comes in from a different side (alternating), instead of repeating the same jump for ever.
      if (this.jumpFrom && !s.airborne && now - this.jumpAtS > 0.45) {
        const near = Math.hypot(s.x - this.jumpFrom.x, s.y - this.jumpFrom.y) <= JUMP_FAIL_RADIUS_M;
        this.failedJumps = near ? this.failedJumps + 1 : 0;
        this.jumpFrom = null;
        if (this.failedJumps >= JUMP_FAILS_TO_DETOUR) {
          const len = Math.hypot(chase.x, chase.y) || 1;
          const px = (-chase.y / len) * this.detourSide;
          const py = (chase.x / len) * this.detourSide;
          const dx = px - (chase.x / len) * 0.6;
          const dy = py - (chase.y / len) * 0.6;
          const dl = Math.hypot(dx, dy) || 1;
          this.detourDir = { x: dx / dl, y: dy / dl };
          this.detourSide = -this.detourSide;
          this.detourUntilS = now + DETOUR_S;
          this.failedJumps = 0;
          this.nextJumpS = this.detourUntilS + 0.3;
        }
      }
      if (now < this.detourUntilS) {
        out.move = this.detourDir;
        return out;
      }
      out.move = chase;
      if (dist < 2.2 && !s.airborne && now >= this.nextJumpS) {
        out.jump = true;
        this.nextJumpS = now + 1.1;
        this.jumpFrom = { x: s.x, y: s.y };
        this.jumpAtS = now;
      }
      return out;
    }
    this.jumpFrom = null;
    this.failedJumps = 0;

    // Basic attacks rotate like abilities: one not thrown for a while is due.
    const heavyDue = now - this.lastHeavyS > BASIC_ROTATION_S;
    const stringDue = now - this.lastStringS > BASIC_ROTATION_S;
    // Up close, a fighter who loves melee often fights hand to hand instead of reaching for an
    // ability (and always does when a punch string or its heavy is due).
    // A foe frozen by Time Stop (planner §4.1, 05/12/2026) is fought hand to hand: abilities do not run while time is stopped, so a cast would only
    // waste the window.
    const handToHand =
      (t.frozen && dist <= v.meleeReachM * 3) ||
      (dist <= v.meleeReachM * 1.1 && (stringDue || heavyDue || v.random() < d.meleeBias * 0.5));

    // A standing wall of its own with the foe lined up behind it: a blow sends the wall sliding into him (Brock's Ground Wall). Conditional: only when
    // the foe really is beyond it and close enough for the push to reach, and not more often than the wall can be sent.
    const wallKick = this.wallKick(v, dist, now);
    if (wallKick === 'kick') {
      out.melee = true;
      this.nextWallKickS = now + WALL_KICK_GAP_S;
      this.nextMeleeS = now + v.profile.attackEveryS;
      return out;
    }
    if (wallKick !== null) {
      out.move = wallKick;
      return out;
    }
    // Under a beam or a stream of fire with its own wall standing between: it ducks in behind the wall and lets the wall take it (and hits the wall
    // forward as soon as the foe is lined up beyond it, above), instead of weaving round it into the line of fire.
    const shelter = this.shelterSpot(v);
    if (shelter) {
      const sx = shelter.x - s.x;
      const sy = shelter.y - s.y;
      const sd = Math.hypot(sx, sy);
      out.move = sd > 0.35 ? { x: sx / sd, y: sy / sd } : { x: 0, y: 0 };
      out.sprint = sd > 1.5;
      return out;
    }

    // ---------------------------------------------------------------- abilities
    // A machine is walked up to and struck: casting at it from a few metres off roots the caster, and much of a kit cannot wear it down.
    this.downSinceS = t.down ? (this.downSinceS < 0 ? now : this.downSinceS) : -1;
    // A foe on the floor can be neither hit nor hit back: the time to call a beast, raise a wall or power up, for those who think of it.
    const setUp = t.down && diff.timingSkill >= 0.5 && now - this.downSinceS >= diff.reactionS;
    if (!s.busy && (!t.down || setUp) && !handToHand && !t.structure && now >= this.nextAbilityS) {
      const pick = this.pickAbility(v, dist, punishing);
      if (pick) {
        const lead = diff.predictLead * AI_LEAD_S;
        out.ability = {
          slot: pick.slot,
          at: aimPoint({ x: s.x, y: s.y }, { x: t.x, y: t.y }, { x: t.vx, y: t.vy }, lead),
        };
        this.lastUsed.set(pick.slot, now);
        const chain = d.combos.find(([first]) => first === pick.slot);
        this.comboNext = chain ? chain[1] : null;
        this.comboUntilS = now + COMBO_WINDOW_S;
        // A chained follow-up comes quickly; otherwise a breath between abilities.
        this.nextAbilityS = now + (this.comboNext ? 0.6 : 1.3 + v.random() * 1.4) * diff.tempo;
        const role = pick.tactic.role;
        if (role === 'ambush' || role === 'gapClose') this.commitUntilS = now + 2;
        if (d.hitAndRunS > 0 && role === 'burst') this.retreatUntilS = now + 0.8 + d.hitAndRunS;
        return out;
      }
      this.nextAbilityS = now + 0.4 * diff.tempo;
      // Its big move is ready but would be broken: it slips away for a moment to make the room it needs.
      if (this.heldBackS === now && diff.timingSkill >= 0.7 && now >= this.nextRoomS && !v.forceEngage) {
        this.roomUntilS = now + MAKE_ROOM_S;
        this.nextRoomS = now + MAKE_ROOM_GAP_S;
      }
    }

    // ---------------------------------------------------------------- melee
    // Its fighting phase: brutes always brawl; others go in and out by their love of melee.
    if (now >= this.nextPhaseS) {
      const push = this.phase === 'ahead' || this.sturdy ? 0.15 : this.phase === 'critical' || this.fragile ? -0.15 : 0;
      this.brawl = d.movement === 'direct' || v.random() < d.meleeBias + push;
      this.nextPhaseS = now + 2.5 + v.random() * 2.5;
    }
    // Melee-minded fighters close in to punish an opening; casters punish with their spells.
    // A due basic attack brings even a caster in for a moment.
    const committed =
      now < this.commitUntilS ||
      (punishing && d.meleeBias >= 0.5) ||
      ((heavyDue || stringDue) && dist < BASIC_DUE_CHASE_M);
    // Kiters and stalkers step in only briefly (their hit and run takes them out again).
    const wantsClose = d.movement === 'direct' || committed || this.brawl || t.frozen || t.structure === true;
    const reach = v.meleeReachM;
    // A sloppy opponent swings from a little too far. A frozen foe is only struck from well inside reach: blows from the edge whiff, and a held
    // blow that never connected is a blow lost from the stop.
    const swingRange = t.frozen ? reach * FROZEN_SWING_K : v.random() < diff.mistakeChance ? reach * 1.5 : reach;
    const cornered = dist <= reach;
    if (dist <= swingRange && !s.busy && !t.down && (wantsClose || cornered)) {
      // The heavy mostly finishes a punch string (string, then heavy), now and then opens one.
      const finisher = this.burstLeft <= 0 && now - this.stringEndS < 1.2;
      const heavyChance =
        stringDue && !heavyDue ? 0 : heavyDue ? 1 : d.heavyBias * (finisher ? 1 : 0.4) * (punishing ? 1.5 : 1);
      if (now >= this.nextHeavyS && v.random() < heavyChance) {
        out.heavy = true;
        this.lastHeavyS = now;
        this.nextHeavyS = now + (2.5 + v.random() * 2.5) * diff.tempo;
        if (d.hitAndRunS > 0) this.retreatUntilS = now + 0.6 + d.hitAndRunS;
        return out;
      }
      if (now >= this.nextMeleeS) {
        if (this.burstLeft <= 0) this.burstLeft = Math.min(diff.maxString, 2 + Math.floor(v.random() * 3));
        out.melee = true;
        this.lastStringS = now;
        this.burstLeft--;
        // Against a frozen foe the strings run back to back: there is no reply to wait for.
        this.nextMeleeS =
          now + (this.burstLeft > 0 || t.frozen ? 0.3 : v.profile.attackEveryS * (0.7 + v.random() * 0.6) * diff.tempo);
        if (this.burstLeft <= 0) {
          this.stringEndS = now;
          if (d.hitAndRunS > 0) this.retreatUntilS = now + d.hitAndRunS;
        }
      }
    }
    if (s.busy) return out;

    // ---------------------------------------------------------------- movement
    if (now >= this.nextStrafeS) {
      this.strafe = v.random() < 0.5 ? -1 : 1;
      this.nextStrafeS = now + (1 + v.random() * 1.5) * (1.4 - 0.6 * diff.moveSkill);
    }
    const side = { x: -toward.y * this.strafe, y: toward.x * this.strafe };
    // Under a sustained stream of fire it keeps moving across the line of fire, switching side often, rather than standing in it.
    if (v.foeFiring && diff.moveSkill > 0 && dist > v.meleeReachM * 1.5 && !t.down) {
      if (now >= this.nextWeaveS) {
        this.strafe = -this.strafe;
        this.nextWeaveS = now + 0.35 + v.random() * 0.4 * (1.3 - diff.moveSkill);
      }
      const w = { x: -toward.y * this.strafe, y: toward.x * this.strafe };
      out.move = { x: w.x * 0.95 + toward.x * 0.2, y: w.y * 0.95 + toward.y * 0.2 };
      return out;
    }
    const away = (k: number, sideK: number): Vec2 => ({
      x: -toward.x * k + side.x * sideK,
      y: -toward.y * k + side.y * sideK,
    });
    if (now < this.sidestepUntilS) {
      out.move = side;
      out.sprint = true;
      return out;
    }
    if (t.down) {
      // Give it room to get up; a reader waits just outside reach, ready for the moment it can be hit again.
      const wait = reach * 1.2;
      // With something ready that closes a gap, it makes the gap instead.
      const charge = v.abilities.some((a) => a.ready && d.tactics[a.slot].role === 'gapClose');
      if (diff.readSkill >= 0.6 && d.meleeBias >= 0.4 && !charge && !v.forceEngage)
        out.move =
          dist > wait + 0.3 ? chase : dist < wait - 0.3 ? away(0.6, 0.3) : { x: side.x * 0.4, y: side.y * 0.4 };
      else out.move = away(0.3, 0.3);
      return out;
    }
    // A foe that keeps leaping in is let land first: step across its path, then it is in recovery.
    if (diff.readSkill >= 0.6 && this.reader.jumpsIn && t.airborne && t.attacking && dist < reach * 2.5) {
      out.move = side;
      out.sprint = true;
      return out;
    }
    // Time Stop (CH2): a frozen foe well inside reach is struck from where he stands, with no slipping back or sidestepping while the blows pour in;
    // one at the edge of reach is closed on first (05/12/2026: standing at the edge left every swing short).
    if (t.frozen) {
      if (dist > reach * FROZEN_SWING_K) out.move = chase;
      return out;
    }
    // A fighter that exploits weakness does not slip back out while the foe's abilities are locked.
    const pressing = d.pressWeakened === true && t.locked === true;
    if (now < this.roomUntilS && !t.down && !punishing && !v.forceEngage) {
      out.move = away(1, 0.3);
      out.sprint = true;
      return out;
    }
    if (now < this.retreatUntilS && !punishing && !pressing && !v.forceEngage && !t.structure) {
      out.move = away(1, 0.4); // hit and run: slip back out
      return out;
    }
    if (!punishing && !t.structure) {
      const trick = this.baiting(v, toward, dist);
      if (trick) {
        out.move = trick;
        return out;
      }
    }
    // A weaving fighter comes in on a curve: the way in is turned to its strafing side, which changes now and then.
    const turn = dist > reach * 1.5 ? this.strafe * (d.weave ?? 0) * diff.moveSkill : 0;
    const approach: Vec2 = {
      x: chase.x * Math.cos(turn) - chase.y * Math.sin(turn),
      y: chase.x * Math.sin(turn) + chase.y * Math.cos(turn),
    };
    if (wantsClose) {
      out.move =
        dist > reach * 0.85 ? approach : dist < reach * 0.45 ? away(0.6, 0.3) : { x: side.x * 0.35, y: side.y * 0.35 };
      out.sprint = dist > 9 - 5 * diff.moveSkill;
      return out;
    }
    if (dist > hi) {
      out.move = approach;
      out.sprint = dist > hi + 8 - 5 * diff.moveSkill;
    } else if (dist < lo) out.move = away(1, 0.35);
    else
      out.move = {
        x: side.x * (d.movement === 'stalk' ? 0.7 : 0.45),
        y: side.y * (d.movement === 'stalk' ? 0.7 : 0.45),
      };
    return out;
  }

  /**
   * Choose an ability: a combo follow-up first (by skill), then any ready ability whose tactic
   * fits the distance and the moment, weighted by its design, by how well its conditions are met
   * and by how long since it was last used (so the whole kit gets used, never one move on repeat).
   */
  /**
   * Whether to shove its own wall at the foe: 'kick' when the wall is in reach and the foe stands beyond it in line, a step toward the wall when it is just out
   * of reach, null when there is nothing to do. The foe must be past the wall but within the wall's slide, and not down.
   */
  private shelterSpot(v: BrainView): Vec2 | null {
    const w = v.ownWall;
    const t = v.target;
    const s = v.self;
    if (!w || !t || t.down || !s.canAct || !(v.foeFiring || v.foeChannel)) return null;
    const wd = Math.hypot(w.x - s.x, w.y - s.y);
    const fx = w.x - t.x;
    const fy = w.y - t.y;
    const fd = Math.hypot(fx, fy);
    // The wall must be nearer the foe than it is to us, close enough to reach, and roughly on the line of fire.
    if (fd < 0.01 || wd > SHELTER_MAX_M || Math.hypot(t.x - s.x, t.y - s.y) <= wd + 0.5) return null;
    const ux = fx / fd;
    const uy = fy / fd;
    const spot = { x: w.x + ux * SHELTER_BEHIND_M, y: w.y + uy * SHELTER_BEHIND_M };
    // Already past the wall on the other side from the foe? Then the wall is not covering it: no shelter.
    const lineCos = ((s.x - t.x) * ux + (s.y - t.y) * uy) / (Math.hypot(s.x - t.x, s.y - t.y) || 1);
    return lineCos < 0.3 ? null : spot;
  }

  private wallKick(v: BrainView, dist: number, now: number): 'kick' | Vec2 | null {
    const w = v.ownWall;
    const t = v.target;
    const s = v.self;
    if (!w || !t || t.down || s.busy || !s.canAct || now < this.nextWallKickS || now < this.nextMeleeS) return null;
    const wx = w.x - s.x;
    const wy = w.y - s.y;
    const tx = t.x - s.x;
    const ty = t.y - s.y;
    const wd = Math.hypot(wx, wy);
    const td = Math.hypot(tx, ty);
    if (wd < 0.01) return null;
    const lined =
      td >= wd + WALL_KICK_BEHIND_M && td <= wd + w.pushM && (wx * tx + wy * ty) / (wd * td) >= WALL_KICK_COS;
    if (lined) {
      if (wd <= v.meleeReachM + WALL_KICK_SLACK_M) return 'kick';
      if (wd <= WALL_KICK_APPROACH_M) return { x: wx / wd, y: wy / wd };
      return null;
    }
    // The foe is on the far side of the wall but not in line with it: walk round to the spot on this side of the wall straight back from him, so the next
    // blow sends it at him (whether he stands idle behind it or is firing at it).
    const fx = t.x - w.x;
    const fy = t.y - w.y;
    const fd = Math.hypot(fx, fy);
    if (fd < WALL_KICK_BEHIND_M || fd > w.pushM || wd > WALL_KICK_LINEUP_M) return null;
    const back = Math.max(0.6, v.meleeReachM * 0.8);
    const spot = { x: w.x - (fx / fd) * back, y: w.y - (fy / fd) * back };
    const sx = spot.x - s.x;
    const sy = spot.y - s.y;
    const sd = Math.hypot(sx, sy);
    return sd > 0.45 ? { x: sx / sd, y: sy / sd } : null;
  }

  /**
   * Where to move to hold a ring round the target between `lo` and `hi` metres: backing off when inside it, drifting in when outside, circling all the
   * while so he is never a still mark. Cornered (a wall behind him: he is not getting anywhere), he reverses the way he circles.
   */
  private ringMove(v: BrainView, toward: Vec2, dist: number, lo: number, hi: number): Vec2 {
    const s = v.self;
    const now = v.timeS;
    if (!this.ringProbe) this.ringProbe = { x: s.x, y: s.y, atS: now };
    else if (now - this.ringProbe.atS >= 0.5) {
      if (Math.hypot(s.x - this.ringProbe.x, s.y - this.ringProbe.y) < 0.25) this.strafe = -this.strafe;
      this.ringProbe = { x: s.x, y: s.y, atS: now };
    }
    const side = { x: -toward.y * this.strafe, y: toward.x * this.strafe };
    let mx: number;
    let my: number;
    if (dist < lo) {
      const push = Math.min(1, 0.7 + (lo - dist) / 4);
      mx = -toward.x * push + side.x * 0.5;
      my = -toward.y * push + side.y * 0.5;
    } else if (dist > hi) {
      mx = toward.x * 0.4 + side.x * 0.5;
      my = toward.y * 0.4 + side.y * 0.5;
    } else {
      mx = side.x * 0.7;
      my = side.y * 0.7;
    }
    const l = Math.hypot(mx, my) || 1;
    return { x: mx / l, y: my / l };
  }

  /**
   * Death Mark charging (Shroud): any attack of his own, or a hit on him, breaks the stalk, so he does not attack. He holds a safe ring round the
   * opponent, circling, backing away the moment it comes close, and dodging a blow that is about to land.
   */
  private markStalk(v: BrainView, out: BrainOutput, dist: number, toward: Vec2): BrainOutput {
    const t = v.target!;
    const now = v.timeS;
    out.move = this.ringMove(v, toward, dist, MARK_SAFE_LO_M, MARK_SAFE_HI_M);
    out.sprint = dist < MARK_SAFE_LO_M - 1.5; // nearly on him: run, the stalk's crouch is slow
    if (!t.frozen && t.attacking && dist < 3.6 && now >= this.nextMarkDodgeS && !v.self.busy) {
      this.nextMarkDodgeS = now + 0.9;
      if (v.random() < this.personal(v).defendSkill) out.dodge = true;
    }
    return out;
  }

  /**
   * Death Mark ready (Shroud): the next landed blow does triple. Every blow he could throw is scored by its damage and the chance it lands (reach, the
   * foe's speed, a long wind-up it could evade or interrupt, a foe about to hit him first, an opening), cooldowns having already left the list. He goes
   * when the best one is a good bet or the foe is open, takes the best he has after a while, and until then circles at the best blow's range.
   */
  private markReady(v: BrainView, out: BrainOutput, dist: number, toward: Vec2, frozen: boolean): BrainOutput | null {
    const s = v.self;
    const t = v.target!;
    const now = v.timeS;
    if (this.markReadyS < 0) this.markReadyS = now;
    const open = t.helpless || t.recovering === true || frozen;
    const speed = Math.hypot(t.vx, t.vy);
    type Option = {
      slot: AbilitySlot | null;
      heavy: boolean;
      setup: boolean;
      value: number;
      chance: number;
      reachM: number;
    };
    const options: Option[] = [];
    const chanceOf = (reachM: number, windupS: number, base: number, speedK: number): number => {
      let p = (base * (1 - Math.min(0.35, speed * speedK))) / (1 + windupS * 1.2);
      if (t.attacking && !open) p *= 0.6; // it can hit him first, or knock the blow out of the air
      if (open) p = Math.min(1, p * 1.5);
      if (dist > reachM) p *= Math.max(0.25, 1 - (dist - reachM) / 3); // still to be closed
      return t.down ? 0 : Math.max(0, Math.min(1, p));
    };
    for (const a of v.abilities) {
      if (!a.ready || !a.strike) continue;
      const st = a.strike;
      if (st.setup) {
        // A teleport behind it does no harm itself but puts the next heavy blow where it is not facing.
        const heavy = s.basicDamage?.heavy ?? 0;
        if (heavy > 0 && dist > v.meleeReachM * 1.4 && dist <= st.reachM)
          options.push({
            slot: a.slot,
            heavy: false,
            setup: true,
            value: heavy * 0.75,
            chance: open || t.attacking ? 0.8 : 0.55,
            reachM: st.reachM,
          });
        continue;
      }
      const chance = chanceOf(st.reachM, st.windupS, 0.85, 1 / 14);
      options.push({ slot: a.slot, heavy: false, setup: false, value: st.damage, chance, reachM: st.reachM });
    }
    const basic = s.basicDamage;
    if (basic && basic.heavy > 0)
      options.push({
        slot: null,
        heavy: true,
        setup: false,
        value: basic.heavy,
        chance: chanceOf(v.meleeReachM, 0.3, 0.7, 1 / 18),
        reachM: v.meleeReachM,
      });
    if (basic && basic.light > 0)
      options.push({
        slot: null,
        heavy: false,
        setup: false,
        value: basic.light,
        chance: chanceOf(v.meleeReachM, 0.1, 0.85, 1 / 18),
        reachM: v.meleeReachM,
      });
    let best: Option | null = null;
    for (const o of options) if (!best || o.value * o.chance > best.value * best.chance) best = o;
    // A blow that cannot yet land, or no blow at all: hold the ring at the range of the best blow, circling.
    if (!best || s.busy) {
      out.move = this.ringMove(v, toward, dist, MARK_SAFE_LO_M, MARK_SAFE_HI_M);
      return out;
    }
    const waited = now - this.markReadyS;
    const go =
      frozen ||
      (best.chance >= MARK_GO_CHANCE && dist <= best.reachM) ||
      (open && dist <= best.reachM) ||
      (waited >= MARK_PATIENCE_S && best.chance >= MARK_LATE_CHANCE && dist <= best.reachM);
    if (go && now >= this.nextAbilityS) {
      if (best.slot) {
        out.ability = {
          slot: best.slot,
          at: aimPoint(
            { x: s.x, y: s.y },
            { x: t.x, y: t.y },
            { x: t.vx, y: t.vy },
            this.personal(v).predictLead * AI_LEAD_S,
          ),
        };
        this.lastUsed.set(best.slot, now);
        this.nextAbilityS = now + 0.6;
        return out;
      }
      if (best.heavy) out.heavy = true;
      else out.melee = true;
      out.move = toward;
      return out;
    }
    // Not yet: out of the best blow's reach he closes to it (carefully, circling) once it is worth going, otherwise he keeps the ring and waits for a moment.
    const worth = open || waited >= MARK_PATIENCE_S * 0.5 || best.value * best.chance >= 40;
    const want = Math.max(1.2, best.reachM * 0.85);
    if (dist > best.reachM && worth) {
      const side = { x: -toward.y * this.strafe, y: toward.x * this.strafe };
      out.move = { x: toward.x * 0.85 + side.x * 0.3, y: toward.y * 0.85 + side.y * 0.3 };
      out.sprint = dist > want + 2;
      return out;
    }
    out.move = this.ringMove(
      v,
      toward,
      dist,
      Math.min(MARK_SAFE_LO_M, want + 0.5),
      Math.max(MARK_SAFE_LO_M, want + 1.5),
    );
    if (!t.frozen && t.attacking && dist < 3.6 && now >= this.nextMarkDodgeS) {
      this.nextMarkDodgeS = now + 0.9;
      if (v.random() < this.personal(v).defendSkill) out.dodge = true;
    }
    return out;
  }

  /** When the weapon was last changed: a swap costs a cast, so it is never made twice in quick succession. */
  private weaponChangedS = -99;
  private lastWeapon: 'blades' | 'longsword' | null = null;

  /** The weapon worth switching to now, or null to keep the one in hand (a clear preference is needed, and a pause since the last change). */
  private weaponWanted(v: BrainView, dist: number): 'blades' | 'longsword' | null {
    const sov = v.self.sovereign;
    const t = v.target;
    if (!sov || !t) return null;
    if (this.lastWeapon !== sov.weapon) {
      this.lastWeapon = sov.weapon;
      this.weaponChangedS = v.timeS;
    }
    if (v.timeS - this.weaponChangedS < WEAPON_SWITCH_PAUSE_S) return null;
    const score = weaponScores({
      distM: dist,
      foeHpFrac: t.hpFrac,
      foeOpen: t.helpless || t.down || !!t.frozen,
      foeAttacking: t.attacking,
      foeSpeedMps: Math.hypot(t.vx, t.vy),
      armourFrac: sov.armourFrac,
      bladesReachM: sov.bladesReachM,
    });
    const want = score.longsword > score.blades ? 'longsword' : 'blades';
    if (want === sov.weapon) return null;
    // Hysteresis: the other weapon must be clearly better, not just a hair ahead.
    return Math.abs(score.longsword - score.blades) >= WEAPON_SWITCH_GAP ? want : null;
  }

  /** How likely a foe is to reach it before this ability goes off, from what it has had time to see. */
  private risk(v: BrainView, a: BrainView['abilities'][number], dist: number, punishing: boolean): number {
    const t = v.target!;
    const now = v.timeS;
    if (!a.timing) return 0;
    const skill = this.personal(v);
    const down = t.down ? Math.max(0.35, DOWN_FOR_S - (now - this.downSinceS)) : 0;
    const open = t.frozen ? 3 : t.helpless ? 0.6 : t.recovering || this.reader.whiffed(now) ? 0.35 : 0;
    const threats: Threat[] = [
      {
        distM: dist,
        // A swing is only read after its reaction time, like any other blow.
        striking: t.attacking && (dist >= 2.4 || (this.threatSeenS >= 0 && now - this.threatSeenS >= skill.reactionS)),
        incoming: v.foeFiring === true || (v.foeCast != null && dist <= v.foeCast.reachM + 0.5),
        busyS: down > 0 ? down : punishing ? open : 0,
      },
    ];
    for (const f of v.otherFoes ?? [])
      threats.push({
        distM: Math.hypot(f.x - v.self.x, f.y - v.self.y),
        striking: f.attacking,
        incoming: false,
        busyS: 0,
      });
    // A mine about to blow or a warning ring underfoot spoils it as surely as a fist.
    const doomed = v.hazards?.some(
      (h) =>
        h.toX === undefined && h.leftS < a.timing!.exposedS && Math.hypot(h.x - v.self.x, h.y - v.self.y) < h.radiusM,
    );
    return doomed && a.timing.breakable ? 1 : castRisk(a.timing, threats);
  }

  private accepts(v: BrainView, a: BrainView['abilities'][number], tac: AbilityTactic, dist: number): number {
    const ult = a.slot === 'ult';
    return riskAccepted(this.personal(v).timingSkill, {
      ult,
      trade: !ult && dist <= v.meleeReachM * 1.6 && (a.timing?.exposedS ?? 0) < 0.7 && tac.role !== 'zone',
      waited: v.timeS - (this.lastUsed.get(a.slot) ?? 0) > (ult ? ULT_PATIENCE_S : PLANNER_PATIENCE_S),
    });
  }

  private pickAbility(
    v: BrainView,
    dist: number,
    punishing: boolean,
  ): { slot: AbilitySlot; tactic: AbilityTactic } | null {
    const d = v.design;
    const diff = this.personal(v);
    const t = v.target!;
    const now = v.timeS;
    const ready = v.abilities.filter((a) => a.ready);
    if (ready.length === 0) return null;
    const sloppy = v.random() < diff.mistakeChance;
    const inBand = (tac: AbilityTactic, slack: number) => dist >= tac.minM / slack && dist <= tac.maxM * slack;

    if (this.comboNext && now < this.comboUntilS && v.random() < diff.comboSkill) {
      const next = this.comboNext;
      this.comboNext = null;
      const tac = d.tactics[next];
      const a = ready.find((x) => x.slot === next);
      if (a && !t.down && inBand(tac, 1.3) && this.risk(v, a, dist, punishing) <= this.accepts(v, a, tac, dist))
        return { slot: next, tactic: tac };
    }

    let total = 0;
    const weighted: { slot: AbilitySlot; tactic: AbilityTactic; w: number }[] = [];
    // Crystal Sovereign: a switch of weapon is a decision, never a roll of the dice.
    const wantWeapon = v.self.sovereign ? this.weaponWanted(v, dist) : null;
    for (const a of ready) {
      const tac = d.tactics[a.slot];
      if (a.switchesWeapon && v.self.sovereign) {
        if (!wantWeapon || wantWeapon === v.self.sovereign.weapon) continue;
        weighted.push({ slot: a.slot, tactic: tac, w: tac.weight * 6 });
        total += tac.weight * 6;
        continue;
      }
      const timed = a.timing;
      const care = sloppy ? 0 : diff.timingSkill;
      // On a foe that is down only what needs no target can be started.
      if (t.down && (!timed || timed.needsTarget)) continue;
      const risk = this.risk(v, a, dist, punishing);
      /** A long set-up with nobody able to stop it: that is its moment, wherever the foe stands. */
      const safeSetUp =
        care >= 0.5 &&
        timed !== undefined &&
        !timed.needsTarget &&
        !timed.answersThreat &&
        risk < 0.1 &&
        (t.down || punishing || dist > 5);
      if (!inBand(tac, sloppy ? 1.5 : safeSetUp ? 1.6 : 1) && !(safeSetUp && t.down)) continue;
      // It cannot reach: a wasted cooldown.
      if (care >= 0.3 && timed?.aroundM !== undefined && timed.needsTarget && dist > timed.aroundM + 0.6) continue;
      if (care > 0 && risk > this.accepts(v, a, tac, dist)) {
        if (a.slot === 'ult') this.heldBackS = now;
        continue;
      }
      let w = tac.weight * (1 - 0.6 * care * risk);
      if (safeSetUp) w *= 2;
      // A foe in the middle of its dodge cannot be touched.
      if (care >= 0.5 && t.dodging && timed?.needsTarget && timed.exposedS < 0.3) w *= 0.3;
      const when = tac.when;
      // Even a planner never sits on an ability for good: unused for long, it gets used.
      const plan = diff.cooldownPlanning && now - (this.lastUsed.get(a.slot) ?? 0) < PLANNER_PATIENCE_S;
      // A condition not met: a planner saves the ability; a simpler opponent uses it anyway, less often.
      const unmet = (ok: boolean, bonus: number): boolean => {
        if (ok) {
          w *= bonus;
          return false;
        }
        if (plan) return true;
        w *= 0.35;
        return false;
      };
      if (when) {
        if (
          when.targetHpBelow !== undefined &&
          unmet(t.hpFrac < when.targetHpBelow || (safeSetUp && a.slot === 'ult'), 1.6)
        )
          continue;
        if (when.selfHpBelow !== undefined && unmet(v.self.hpFrac < when.selfHpBelow, 1.5)) continue;
        if (when.summonHpBelow !== undefined && unmet((v.self.summonHpFrac ?? 9) < when.summonHpBelow, 1.5)) continue;
        if (when.toxicityBelow !== undefined && unmet(t.toxicity < when.toxicityBelow, 1.6)) continue;
        if (when.targetCursed !== undefined && unmet(t.cursed === when.targetCursed, 1.8)) continue;
        if (when.targetHelpless !== undefined && unmet(t.helpless, 2)) continue;
        if (when.targetAttacking !== undefined && unmet(t.attacking, 3)) continue;
        if (when.targetLocked !== undefined && unmet((t.locked ?? false) === when.targetLocked, 1.4)) continue;
      }
      if (punishing && (tac.role === 'burst' || tac.role === 'control')) w *= 1.8;
      // A weakening that is still to be applied is worth far more than the blow that carries it.
      if (tac.untaxedBoost && !t.taxed) w *= tac.untaxedBoost;
      // A4: expect the ability to connect. Far off its band's centre or aimed at a quick mover it is a poor bet; a smart
      // planner saves it, others just use it less.
      const chance = safeSetUp ? 1 : hitChance(tac, dist, t);
      if (diff.cooldownPlanning && chance < 0.3 && tac.role !== 'buff' && tac.role !== 'escape') continue;
      // The ultimate is its big moment: a smarter tier fires it only when it should connect and there is a reason (an opening,
      // a hurt foe, or it is losing), never just because the foe is standing there. It still never sits on it for good.
      if (a.slot === 'ult' && now - (this.lastUsed.get('ult') ?? 0) < ULT_PATIENCE_S) {
        if (chance < diff.ultPatience) continue;
        const moment =
          safeSetUp ||
          punishing ||
          t.helpless ||
          t.hpFrac < 0.5 ||
          this.phase === 'behind' ||
          this.phase === 'critical';
        if (diff.ultNeedsMoment && !moment) continue;
      }
      // A channelled ability stops when its caster is hit: a planner does not start one with a free foe at its shoulder, and a foe that
      // is itself channelling cannot answer, so a channel is safer then.
      if (
        a.channel &&
        diff.cooldownPlanning &&
        dist < v.meleeReachM * 2 &&
        !t.helpless &&
        !t.down &&
        !t.frozen &&
        !t.attacking
      )
        w *= 0.2;
      if (a.cleanses && v.self.ailing) w *= 3;
      if (a.channel && v.foeChannel) w *= 0.5; // two channels trading in the open: hitting it matters more
      if (v.foeChannel && diff.castAwareness >= 0.3 && (tac.role === 'burst' || tac.role === 'gapClose')) w *= 2;
      // Interrupting an ultimate that is winding up (a smart tier closes in on it).
      if (v.foeCast?.ult && diff.castAwareness >= 0.6 && (tac.role === 'burst' || tac.role === 'gapClose')) w *= 2.5;
      // Movement abilities (dashes, teleports) are used readily only by those who move well.
      if (tac.role === 'escape' || tac.role === 'gapClose') w *= 0.4 + 0.9 * diff.moveSkill;
      w *= 0.4 + 0.6 * chance;
      if (diff.readSkill >= 0.5) {
        // Its foe cannot dodge or answer just now: land the heavy stuff. Running foes are caught with what closes or holds them.
        if (
          (this.reader.pressing(now) || this.reader.dodgeSpent(now)) &&
          (tac.role === 'burst' || tac.role === 'control')
        )
          w *= 1 + diff.readSkill;
        if (this.reader.runsAway && (tac.role === 'gapClose' || tac.role === 'control')) w *= 1.6;
        // Nowhere to go behind it: something that hits an area or holds it is very hard to leave.
        if (cornered(v) && (tac.role === 'burst' || tac.role === 'control' || tac.role === 'zone')) w *= 1.4;
      }
      // A5: how the fight is going shapes what it reaches for.
      if (this.phase === 'opening' && tac.role === 'burst') w *= 0.7;
      if ((this.phase === 'behind' || this.phase === 'critical') && tac.role === 'burst') w *= 1.3;
      if (this.phase === 'critical' && (tac.role === 'escape' || tac.role === 'buff')) w *= 1.5;
      if (this.phase === 'ahead' && (tac.role === 'poke' || tac.role === 'zone')) w *= 1.15;
      // Rotation: an ability waiting longer becomes more likely.
      const since = now - (this.lastUsed.get(a.slot) ?? -30);
      w *= 1 + Math.min(2, since / 6);
      weighted.push({ slot: a.slot, tactic: tac, w });
      total += w;
    }
    // With its big move held back only by the danger, what holds or throws the foe off comes first: that makes the opening.
    if (this.heldBackS === now)
      for (const c of weighted)
        if (c.tactic.role === 'control') {
          total += c.w * 0.6;
          c.w *= 1.6;
        }
    if (weighted.length === 0) return null;
    let r = v.random() * total;
    for (const c of weighted) {
      r -= c.w;
      if (r <= 0) return c;
    }
    return weighted[weighted.length - 1]!;
  }
}

/** Is there a wall or a piece of furniture just behind the foe, seen from here? */
function cornered(v: BrainView): boolean {
  const t = v.target!;
  const dx = t.x - v.self.x;
  const dy = t.y - v.self.y;
  const d = Math.hypot(dx, dy) || 1;
  return v.open?.(t.x + (dx / d) * LOOK_BACK_M, t.y + (dy / d) * LOOK_BACK_M) === false;
}

/** The fewest seconds between two changes of weapon, and how far ahead the other weapon must score to be worth the cast. */
const WEAPON_SWITCH_PAUSE_S = 2.5;
const WEAPON_SWITCH_GAP = 0.8;

export interface WeaponContext {
  readonly distM: number;
  readonly foeHpFrac: number;
  /** Stunned, blinded, knocked down or frozen: a slow heavy blow cannot be dodged. */
  readonly foeOpen: boolean;
  readonly foeAttacking: boolean;
  readonly foeSpeedMps: number;
  /** Share of the armour's health left (0..1). */
  readonly armourFrac: number;
  /** Where the dual swords' ordinary blows touch. */
  readonly bladesReachM: number;
}

/**
 * Crystal Sovereign (owner, 16/12/2026): how well each weapon suits the moment. The dual swords are quick and aggressive, so they win up close, against
 * an attacker or a fast mover, to finish a nearly beaten foe and when the armour is nearly spent and he must stay light. The longsword is slow and heavy
 * but reaches far, so it wins at the edge of the dual swords' reach, against a healthy foe it can take big chunks from, and above all against an open one.
 */
export function weaponScores(c: WeaponContext): { readonly blades: number; readonly longsword: number } {
  let blades = 0;
  let longsword = 0;
  if (c.distM <= c.bladesReachM * 0.85) blades += 1.2;
  else if (c.distM <= c.bladesReachM * 1.5) longsword += 1.1;
  else longsword += 0.5; // too far for either: the long blade closes the gap sooner
  if (c.foeOpen) longsword += 1.6;
  if (c.foeAttacking && !c.foeOpen) blades += 0.7; // a slow wind-up would be punished
  if (c.foeSpeedMps > 4) blades += 0.5;
  if (c.foeHpFrac > 0.6) longsword += 0.5;
  else if (c.foeHpFrac < 0.3 && !c.foeOpen) blades += 0.7;
  if (c.armourFrac < 0.25) blades += 0.4;
  return { blades, longsword };
}

/**
 * A4: how likely an ability is to connect now (0..1), from where the target stands in the ability's own range band, how fast it
 * is moving and whether it is open. A guess from what a player could also see, never the target's hidden state.
 */
export function hitChance(
  tac: AbilityTactic,
  dist: number,
  t: { readonly vx: number; readonly vy: number; readonly helpless: boolean; readonly frozen?: boolean },
): number {
  if (t.frozen) return 1;
  const span = Math.max(0.5, (tac.maxM - tac.minM) / 2);
  const centre = (tac.minM + tac.maxM) / 2;
  let p = 1 - 0.45 * Math.min(1, Math.abs(dist - centre) / span);
  // Projectiles and zones can be walked out of; bursts and control land on whoever is close.
  if (tac.role === 'poke' || tac.role === 'zone') p *= 1 - Math.min(0.5, Math.hypot(t.vx, t.vy) / 12);
  if (t.helpless) p = Math.min(1, p * 1.4);
  return Math.max(0, Math.min(1, p));
}
