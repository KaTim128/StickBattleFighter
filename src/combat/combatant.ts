/**
 * The shared combat rules for every fighter (INV-5, Phase 5): health, damage,
 * critical hits, block, parry (counter), guard break, dodge with
 * invulnerability, stamina, stun, knockdown and KO. Pure state + rules, no
 * physics or rendering, so every rule is unit-testable.
 *
 * NOTE: all numbers come from data (fighter `stats`, `DEFENCE` below) and are
 * PROVISIONAL baselines pending the owner's stat decision (OQ-05, TD-030).
 */

import { BLEED, type DotSink, StatusEffects } from './status-effects';
import { Ward, type WardSpec } from './ward';

export interface CombatStats {
  readonly maxHp: number;
  readonly maxStamina: number;
  /** Stamina regained per second once regeneration starts. */
  readonly staminaRegenPerS: number;
  /** Pause after spending stamina (or blocking) before it regenerates. */
  readonly staminaRegenDelayS: number;
  /** Outgoing damage multiplier (spec stat: Power). */
  readonly power: number;
  /** Incoming damage divisor (spec stat: Defence). */
  readonly defence: number;
  /** Dodging skill (default 1): scales how fast a dodge recharges and how long it is untouchable. */
  readonly avoid?: number;
  /** 0..1 chance a landed hit is critical (spec stat: Critical Chance). */
  readonly critChance: number;
  /** Damage multiplier on a critical hit (spec stat: Critical Damage). */
  readonly critMultiplier: number;
  /** 0..1 fraction of knockback ignored (spec stat: Knockback Resistance). */
  readonly knockbackResistance: number;
  /** 0..1: shortens hit stun (character data). */
  readonly hitStunResistance?: number;
  /** False: a well-timed block is only a block, never a parry (character capability). */
  readonly canParry?: boolean;
  /** Hard to stagger but not immune: its stuns and flinches are shortened, and it cannot be floored again within the gap. */
  readonly steady?: { readonly stunTaken: number; readonly knockdownGapS: number };
  /** A barrier that always stands round this fighter until a blow breaks it (the Spiritual Monk). */
  readonly ward?: WardSpec;
  /** Body weight: heavier fighters recover from a dodge more slowly (owner, 11/11/2026). */
  readonly massKg?: number;
}

/**
 * Dodge cooldown by weight (owner, 11/11/2026: "the dodge cooldown depends on the weight of the
 * stickman"): a light 55 kg fighter waits about 0.45 s, a 70 kg one 0.54 s, a 140 kg one 0.92 s.
 */
export function dodgeCooldownFor(massKg: number): number {
  return Math.min(1.5, Math.max(0.3, DEFENCE.dodgeCooldownBaseS + massKg * DEFENCE.dodgeCooldownPerKgS));
}

/** Shared defensive timings and costs (same for every fighter unless a kit overrides them later). */
export const DEFENCE = {
  /** Hold Button 1 this long to raise the guard (CONTROL_SCHEME, REQ-CTL-11). */
  blockHoldS: 0.18,
  /** Fraction of damage that still gets through a block. */
  chipFraction: 0.15,
  /** Stamina lost per point of blocked damage. */
  blockStaminaPerDamage: 0.6,
  /** Knockback kept when blocking. */
  blockKnockbackFraction: 0.2,
  /** Guard raised within this long before a hit = parry (counter). */
  parryWindowS: 0.15,
  parryStunS: 0.7,
  guardBreakStunS: 0.9,
  dodgeCost: 25,
  dodgeDurationS: 0.24,
  dodgeInvulnS: 0.18,
  dodgeSpeedMps: 10,
  /** Cooldown after a dodge = base + per-kilogram × body weight (see dodgeCooldownFor). */
  dodgeCooldownBaseS: 0.15,
  dodgeCooldownPerKgS: 0.0055,
  /**
   * Dodge fatigue (owner, 13/11/2026: "the dodge should not be used as an exploit ... by spamming"):
   * a dodge started within this long of the previous one becoming ready again is part of a chain;
   * every extra link costs more stamina, waits longer and is invulnerable for less (none from the
   * fourth on). Resting this long with the dodge ready resets the chain.
   */
  dodgeChainWindowS: 1.2,
  dodgeChainCostStep: 0.5,
  dodgeChainCooldownStep: 0.6,
  dodgeChainInvuln: [1, 0.55, 0.2, 0] as readonly number[],
  lightStunS: 0.22,
  /** Time on the floor after a heavy hit (the fall plus lying still). */
  heavyKnockdownS: 1.1,
  /** Getting back up (animated; cannot act, cannot be hit). */
  getUpS: 0.55,
  /** Extra invulnerability once standing again (and after a respawn). */
  getUpInvulnS: 0.2,
  /** KO: faint, lie still, dissolve into dust (presentation), then respawn (Practice). */
  koRespawnS: 3,
} as const;

export interface IncomingHit {
  readonly baseDamage: number;
  readonly attackerPower: number;
  /** Heavy hits knock down instead of flinching. */
  readonly heavy: boolean;
  /** The attacker is in front of this fighter (blocks only work facing the blow). */
  readonly fromFront: boolean;
  /** Uniform 0..1 random roll for the critical check (seeded by the caller). */
  readonly critRoll: number;
  /** False: the hit only damages, with no flinch or knockdown (a skeleton's blows; default true). */
  readonly staggers?: boolean;
  /** The blow cannot be dodged: it lands even in a dodge's invulnerable moment (Crazella's Sweet Kiss burst). */
  readonly sure?: boolean;
  /**
   * How a fall this blow causes ends (owner, 16/12/2026): on the back (`up`, the face to the sky) or on the front (`down`, the head to the floor). Left out,
   * a blow from the front throws him onto his back and one from behind onto his face.
   */
  readonly fallFacing?: FallFacing;
}

export type FallFacing = 'up' | 'down';

export type HitOutcome = 'hit' | 'crit' | 'blocked' | 'parried' | 'guardBreak' | 'dodged' | 'ko' | 'ignored';

export interface HitResult {
  readonly outcome: HitOutcome;
  /** Health actually lost. */
  readonly damage: number;
  /** Multiply the attack's knockback by this (0 = none). */
  readonly knockbackScale: number;
  /** Stun to apply to the ATTACKER (parry). */
  readonly attackerStunS: number;
}

export type CombatState = 'free' | 'guarding' | 'dodging' | 'stunned' | 'knockdown' | 'gettingUp' | 'ko';

/** What is kept on the floor timer while an ultimate holds a fallen fighter: longer than any simulation step. */
const HOLD_DOWN_S = 0.1;
/** How long the shrug that replaces a knockdown shows (Unshakable Stance), seconds. */
export const SHRUG_S = 0.4;

/** How long a released grip leaves its victim catching themselves, seconds. */
const HOLD_RELEASE_S = 0.15;

/** How far a fighter can make anything out through Zanei's veil, metres (the computer; a person has the blur itself). */
const VEILED_SIGHT_M = 3;

export class Combatant {
  hp: number;
  stamina: number;

  /** Online client (TD-188): take health and stamina from the server, which alone decides damage. The one place a client sets them outright.
   * A fighter that comes in again with other abilities (Open Zone) takes over what it had left the same way. */
  syncFromServer(hp: number, stamina: number | null): void {
    const was = this.hp;
    this.hp = Math.max(0, Math.min(this.stats.maxHp, hp));
    if (stamina !== null) this.stamina = Math.max(0, Math.min(this.stats.maxStamina, stamina));
    // A KO is the server's call: it starts here, never from a local hit (see `serverHealth`).
    if (this.hp === 0 && was > 0 && !this.isKo) this.enterKo();
  }

  /**
   * Online client (TD-213): take the server's stun, knockdown and get-up timers (seconds remaining, as it had them `latencyS` ago). The server decides how
   * long a hit holds you, so no screen frees a fighter earlier or later than it. Server says "affected": adopt its time (less the trip), unless ours is
   * already within a hair. Server says "free" while we are still down: ours came from a local hit the server never judged that way, so it ends once the
   * server has had time to say otherwise (`unconfirmedS`), never at once, or a fresh local flinch would flicker off.
   */
  syncTimers(stunS: number, knockdownS: number, getUpS: number, latencyS: number, dtS: number): void {
    if (this.koAgeS >= 0) return;
    const adopt = (local: number, server: number): number => {
      if (server <= 0) return local;
      const theirs = Math.max(0, server - latencyS);
      return Math.abs(local - theirs) < 0.06 ? local : theirs;
    };
    if (stunS > 0 || knockdownS > 0 || getUpS > 0) {
      this.unconfirmedS = 0;
      this.stunS = adopt(this.stunS, stunS);
      if (knockdownS > 0 && this.knockdownS === 0 && this.getUpS === 0) this.downS = 0; // a fall the server has that we have not seen yet
      this.knockdownS = adopt(this.knockdownS, knockdownS);
      // A fall that ended during the trip here is already a get-up: never a moment on his feet and back to the floor.
      const over = latencyS - knockdownS;
      if (knockdownS <= 0) this.getUpS = adopt(this.getUpS, getUpS);
      else if (this.knockdownS > 0) this.getUpS = 0;
      else if (this.getUpS === 0) this.getUpS = Math.max(0, DEFENCE.getUpS - over);
      return;
    }
    if (this.stunS > 0 || this.knockdownS > 0 || this.getUpS > 0) {
      this.unconfirmedS += dtS;
      if (this.unconfirmedS > latencyS * 2 + 0.2) {
        this.stunS = 0;
        this.knockdownS = 0;
        this.getUpS = 0;
        this.downS = 0;
        this.unconfirmedS = 0;
      }
    } else this.unconfirmedS = 0;
  }

  /** The stun, knockdown and get-up timers in seconds, for the online snapshot. */
  get timers(): readonly [number, number, number] {
    return [this.stunS, this.knockdownS, this.getUpS];
  }

  private unconfirmedS = 0;

  /**
   * Online client (TD-190): health belongs to the server. Local hits still flinch, stagger, knock back and show their effects at once, but they change no
   * health and never KO; `syncFromServer` alone moves the bar. Without this a local hit the server judged differently (another crit roll, a hair's
   * difference in position) showed a drop, a jump back and a second drop, or a KO fall the server never had.
   */
  serverHealth = false;

  /**
   * A second body with a health of its own (Mimic's animals). While it is on, everything that hurts is taken by it and his own health stays as it is; a blow
   * that empties it ends it there, and what that blow had left over is lost.
   */
  private body: { hp: number; readonly max: number } | null = null;

  wearBody(hp: number, max = hp): void {
    if (!this.isKo) this.body = { hp, max };
  }

  shedBody(): void {
    this.body = null;
  }

  get inBody(): boolean {
    return this.body !== null;
  }

  /** The health of whatever body he is in now, and its full measure: what the bars show and an opponent sees. `hp` is always his own. */
  get health(): number {
    return this.body?.hp ?? this.hp;
  }

  get healthMax(): number {
    return this.body?.max ?? this.stats.maxHp;
  }

  /** All the health ever taken off this fighter, whichever body he was in: the difference across a blow is what it really cost. */
  healthLost = 0;
  /** The part of `healthLost` that was reflected onto this fighter by a link. */
  private reflectedLost = 0;

  /** Health lost from everything but a reflection: what a link answers for. */
  get linkableLoss(): number {
    return this.healthLost - this.reflectedLost;
  }

  /** Reflected damage: straight from health (the blow it echoes was already reduced by the victim's defence), never while nothing can hurt. */
  takeReflectedDamage(damage: number): void {
    if (this.invulnerable) return;
    const before = this.healthLost;
    this.takeUnguardedDamage(damage);
    this.reflectedLost += this.healthLost - before;
  }

  /** Lose health (a hit, chip, burn), unless the server owns it. */
  private loseHp(amount: number, floor = 0): void {
    if (this.serverHealth) return;
    const was = this.health;
    const now = Math.max(floor, was - amount);
    this.healthLost += Math.max(0, was - now);
    if (!this.body) this.hp = now;
    else if (now > 0) this.body.hp = now;
    else this.body = null;
  }

  private enterKo(): void {
    this.body = null;
    if (this.knockdownS === 0) this.downS = 0;
    this.koAgeS = 0;
    this.stunS = 0;
    this.knockdownS = 0;
    this.getUpS = 0;
    this.guardUp = false;
  }

  /** Which way the current (or last) fall lies, face up on the back or face down; set when a fall begins and kept until the next one. */
  downFacing: FallFacing = 'up';
  private guardUp = false;
  private guardAgeS = 0;
  private stunS = 0;
  private knockdownS = 0;
  /** Time left before a `steady` fighter can be floored again. */
  private steadyS = 0;
  private paralysedS = 0;
  /** Overtime (tournament T1): nothing heals while this is set. */
  healingLocked = false;
  private getUpS = 0;
  private downS = 0;
  private invulnS = 0;
  /**
   * Every timed effect on this fighter (burn, bleed, blind, Curse of Decay, darkness) lives in the
   * status registry (TD-073); the methods below are the stable entry points the abilities use.
   */
  readonly status = new StatusEffects();
  /** The curse ran out during the last update (the scene plays its fading effect once). */
  decayEnded = false;
  private dodgeS = 0;
  private dodgeCooldownS = 0;
  /** Dodges in the current chain (0 when rested) and time since the last one. */
  private dodgeChain = 0;
  /** How much faster dodges go and come back right now (a buff); set by the fight each step. */
  dodgeRate = 1;

  /**
   * Immune to every debuff (Dr. Pulse's Iron Pulse); set by the fight each step. As it begins, whatever he already carries is gone. Blows still hurt him
   * and a heavy one still knocks him down.
   */
  set immune(on: boolean) {
    if (on && !this.status.warded) {
      this.status.cleanse();
      this.slowQueued = null;
      this.stunS = 0;
      this.paralysedS = 0;
    }
    this.status.warded = on;
  }

  get immune(): boolean {
    return this.status.warded;
  }

  private lastDodgeCooldownS = 1;
  /** Seconds the dodge has been ready (off cooldown) since the last one. */
  private sinceDodgeReadyS = Number.POSITIVE_INFINITY;
  private sinceStaminaUseS = 0;
  private koAgeS = -1;
  /** Gone because its time ran out, not knocked out: it fades away and never plays the KO fall (owner, 11/12/2026). */
  private expiredFlag = false;
  private burnKo = false;
  private dotTaken = 0;
  /** Built once so the per-step tick allocates nothing (performance rule). */
  private readonly dotSink: DotSink = (id, amount) => {
    const dealt = this.takeDot(id, amount);
    this.dotTaken += dealt;
    return dealt;
  };
  /** Out of the fight altogether (Rift Emergence): nothing lands, not even a sure hit, and damage over time waits. */
  sheltered = false;
  /** Multiplies damage taken (a durability buff such as Rampage Mode sets 0.85). */
  damageTakenScale = 1;
  /** Unshakable Stance (Goliath): a floored blow only makes him shrug; `shrugS` is the seconds of that shrug left (the recovery pose). */
  knockdownImmune = false;
  /** Hits deal their damage and nothing else: no stagger, stun or fall (Hit Me If You Dare's stand). */
  unflinching = false;
  /**
   * A boss (owner, 18/12/2026): ordinary blows never knock it down, stumble or flinch it (damage is taken in full); a stun lasts `stunTaken` of its length, and
   * the scene pushes it by `knockbackTaken` of a blow's push. Set once for a boss and never cleared by a reset; null for everyone else.
   */
  bossGuard: {
    readonly knockbackTaken: number;
    readonly stunTaken: number;
    /** How much harder its own blows push. */
    readonly knockbackDealt: number;
    /** Seconds it is open after a heavy blow that hits nobody. */
    readonly whiffRecoveryS: number;
  } | null = null;
  shrugS = 0;

  /** The barrier that always stands round him, for a fighter who has one. */
  readonly ward: Ward | null;

  constructor(readonly stats: CombatStats) {
    this.ward = stats.ward ? new Ward(stats.ward) : null;
    this.hp = stats.maxHp;
    this.stamina = stats.maxStamina;
  }

  get state(): CombatState {
    if (this.koAgeS >= 0) return this.expiredFlag ? 'free' : 'ko';
    if (this.knockdownS > 0) return 'knockdown';
    if (this.getUpS > 0) return 'gettingUp';
    if (this.stunS > 0) return 'stunned';
    if (this.dodgeS > 0) return 'dodging';
    if (this.guardUp) return 'guarding';
    return 'free';
  }

  /** Can start attacks, blocks, dodges and jumps. */
  get canAct(): boolean {
    if (this.koAgeS >= 0) return false; // an expired minion reads as free but is out of the fight
    return this.state === 'free' || this.state === 'guarding';
  }

  get isKo(): boolean {
    return this.koAgeS >= 0;
  }

  /** Seconds since KO (for respawn timing); -1 when not KO. */
  get koAge(): number {
    return this.koAgeS;
  }

  /** Seconds since the fighter was knocked down or KO'd (drives the fall animation); 0 when standing. */
  get downTimeS(): number {
    return this.downS;
  }

  /** 0..1 through getting back up; 0 when not getting up. */
  get getUpProgress(): number {
    return this.getUpS > 0 ? 1 - this.getUpS / DEFENCE.getUpS : 0;
  }

  get stunned(): number {
    return Math.max(this.stunS, this.knockdownS);
  }

  /** Whether the guard is up right now. */
  get guarding(): boolean {
    return this.guardUp;
  }

  /** Raise or lower the guard (ignored while unable to act). */
  setGuard(want: boolean): void {
    if (want && !this.guardUp && this.canAct && !this.netted) {
      this.guardUp = true;
      this.guardAgeS = 0;
    } else if (!want || !this.canAct) {
      this.guardUp = false;
    }
  }

  /** Start a dodge if allowed; returns true if it started. */
  tryDodge(): boolean {
    const chain = this.dodgeChainLength;
    const cost = this.dodgeCostFor(chain);
    if (!this.canAct || this.trapped || this.seated || this.bound || this.dodgeCooldownS > 0 || this.stamina < cost)
      return false;
    this.guardUp = false;
    this.stamina -= cost;
    this.sinceStaminaUseS = 0;
    this.dodgeS = DEFENCE.dodgeDurationS;
    const k = DEFENCE.dodgeChainInvuln[Math.min(chain, DEFENCE.dodgeChainInvuln.length - 1)]!;
    if (k > 0) this.invulnS = Math.max(this.invulnS, DEFENCE.dodgeInvulnS * k * (this.stats.avoid ?? 1));
    this.dodgeCooldownS = this.dodgeCooldownTotalS * (1 + DEFENCE.dodgeChainCooldownStep * chain);
    this.lastDodgeCooldownS = this.dodgeCooldownS;
    this.dodgeChain = chain + 1;
    this.sinceDodgeReadyS = 0;
    return true;
  }

  /** Stamina for a dodge that is link `chain` (0 = the first) of a chain. */
  private dodgeCostFor(chain: number): number {
    return DEFENCE.dodgeCost * (1 + DEFENCE.dodgeChainCostStep * chain);
  }

  /** Hits pass through right now (a dodge's protection, getting up, a respawn). */
  get invulnerable(): boolean {
    return this.sheltered || this.invulnS > 0;
  }

  /** 0..1 how far through the current dodge cooldown (1 = ready; HUD). */
  get dodgeReadiness(): number {
    return this.dodgeCooldownS <= 0 ? 1 : 1 - this.dodgeCooldownS / this.lastDodgeCooldownS;
  }

  /** How many dodges in a row so far (0 once rested; tests and the HUD). */
  get dodgeChainLength(): number {
    return this.sinceDodgeReadyS < DEFENCE.dodgeChainWindowS ? this.dodgeChain : 0;
  }

  /** Full cooldown after starting a dodge (its own duration plus the weight-based wait). */
  get dodgeCooldownTotalS(): number {
    return (
      (DEFENCE.dodgeDurationS + dodgeCooldownFor(this.stats.massKg ?? 70) / (this.stats.avoid ?? 1)) / this.dodgeRate
    );
  }

  /** Seconds until the next dodge is allowed (HUD). */
  get dodgeCooldownLeftS(): number {
    return this.dodgeCooldownS;
  }

  /** 0..1 through the current dodge (animation); 0 when not dodging. */
  get dodgeProgress(): number {
    return this.dodgeS > 0 ? 1 - this.dodgeS / DEFENCE.dodgeDurationS : 0;
  }

  /** Spend stamina for an ability (REQ-ABL-1). Returns false, spending nothing, if there is not enough. */
  spendStamina(cost: number): boolean {
    if (this.stamina < cost) return false;
    this.stamina -= cost;
    this.sinceStaminaUseS = 0;
    return true;
  }

  /** Cannot be hit for a while (e.g. airborne during an ultimate's leap). */
  grantInvulnerability(seconds: number): void {
    this.invulnS = Math.max(this.invulnS, seconds);
  }

  /** End any invulnerability now (a Punch Clash ends: the finisher must land). */
  clearInvulnerability(): void {
    this.invulnS = 0;
  }

  /** Set on fire: damage over time; a new burn refreshes the timer and keeps the stronger rate. */
  ignite(dps: number, durationS: number): void {
    if (this.sheltered) return;
    if (this.isKo) return;
    this.status.apply('burn', durationS, { dps });
  }

  /**
   * Bleeding (Shroud's knife; owner decision 17/11/2026, TD-072): for `BLEED.durationS` this fighter
   * takes `BLEED.damageTakenFactor` times the damage from every source. A new cut refreshes the time
   * and never raises the factor.
   */
  bleed(dps = 0, durationS: number = BLEED.durationS): void {
    if (this.isKo) return;
    // `dps` > 0 (Kamaw's cuts, owner 26/11/2026): the wound also costs health while it lasts. Reapplying refreshes the time and keeps the
    // strongest rate; it never stacks.
    this.status.apply('bleed', durationS, { damageTakenFactor: BLEED.damageTakenFactor, ...(dps > 0 ? { dps } : {}) });
  }

  /**
   * Poison (Vexoris, TD-115): adds toxicity stacks. One application is one call: the caller makes sure a
   * single attack, cloud or hit event applies it once per target.
   */
  poison(stacks: number): void {
    if (this.isKo || this.immune) return;
    this.status.toxicity.apply(stacks);
  }

  /**
   * Infection (Gutrot, zombies): one more stack; the victim then deals `attackFactor` of its damage per stack until the time runs out. A bite also wears
   * its defence down (`defenceFactor` per stack, owner 11/12/2026).
   */
  infect(durationS: number, attackFactor: number, defenceFactor = 1): void {
    if (this.isKo) return;
    this.status.apply('infection', durationS, { attackFactor, defenceFactor });
  }

  get infectionStacks(): number {
    return this.status.stacks('infection');
  }

  get toxicityStacks(): number {
    return this.status.toxicity.stacks;
  }

  get bleeding(): boolean {
    return this.status.has('bleed');
  }

  get burning(): boolean {
    return this.status.has('burn');
  }

  /** Seconds of burning left (flames shrink as it runs out). */
  get burnLeftS(): number {
    return this.status.leftS('burn');
  }

  /** The KO came from burning (the burn finished the fighter off). */
  get koByBurn(): boolean {
    return this.burnKo;
  }

  /** Stun this fighter (e.g. its attack was parried). */
  stun(seconds: number): void {
    if (this.immune) return;
    this.guardUp = false;
    this.stunS = Math.max(this.stunS, seconds * (this.bossGuard?.stunTaken ?? this.stats.steady?.stunTaken ?? 1));
  }

  /** A grip let go: whatever was left of the helplessness it gave ends almost at once. */
  endHold(): void {
    this.stunS = Math.min(this.stunS, HOLD_RELEASE_S);
  }

  /** Striking a false Dr. Pulse (TD-381): a plain stun that does not add up, with any health cost straight off. */
  punish(damage: number, stunS: number): void {
    if (this.isKo || this.sheltered) return;
    this.takeDot('wrong-guess', damage);
    if (!this.isKo) this.stun(stunS);
  }

  /** Needle paralysis (Dr. Puncture): unlike other stuns, each one adds to the time left. */
  paralyse(seconds: number): void {
    if (this.isKo || this.immune || seconds <= 0) return;
    this.guardUp = false;
    this.stunS += seconds * (this.bossGuard?.stunTaken ?? this.stats.steady?.stunTaken ?? 1);
    this.paralysedS = this.stunS;
  }

  get stunLeftS(): number {
    return this.stunS;
  }

  get paralysedLeftS(): number {
    return Math.min(this.paralysedS, this.stunS);
  }

  /** A blow that hit nobody (a boss's heavy, an over-reached dash): left open this long (a plain stun, not shortened by its stun resistance). */
  whiffed(seconds: number): void {
    if (this.isKo || seconds <= 0) return;
    this.guardUp = false;
    this.stunS = Math.max(this.stunS, seconds);
  }

  receive(hit: IncomingHit, critChance = 0, critMultiplier = 1): HitResult {
    const none = (outcome: HitOutcome): HitResult => ({ outcome, damage: 0, knockbackScale: 0, attackerStunS: 0 });
    if (this.isKo) return none('ignored');
    if (this.sheltered) return none('dodged');
    if (this.invulnS > 0 && !hit.sure) return none('dodged');

    let raw =
      ((hit.baseDamage * hit.attackerPower) / (this.stats.defence * this.defenceFactor)) *
      this.damageTakenScale *
      this.status.damageTakenFactor;
    // Psychic Barrier: the shield takes the blow first; a blow it fully absorbs does nothing else (no flinch, no push).
    if (this.barrierHp > 0) {
      const taken = Math.min(this.barrierHp, raw);
      this.barrierHp -= taken;
      this.barrierReflectPending += taken * this.barrierReflect;
      raw -= taken;
      this.barrierHitS = 0;
      if (this.barrierHp <= 0) this.endBarrier();
      if (raw <= 0.01) return none('blocked');
    }
    // Crystal armour (Crystal Sovereign, owner 16/12/2026): a health pool of its own that takes the damage before Prismor does, from any side. It breaks only when
    // that pool is empty (or its time is up), and what a breaking blow has left over goes through to him. A blow it absorbs whole does no more than that.
    if (this.crystalArmourHp > 0) {
      const taken = Math.min(this.crystalArmourHp, raw);
      this.crystalArmourHp -= taken;
      this.crystalArmourHitS = 0;
      raw -= taken;
      if (this.crystalArmourHp <= 0) this.endCrystalArmour('broke');
      if (raw <= 0.01) return none('blocked');
    }
    const kbKeep = 1 - this.stats.knockbackResistance;

    if (this.guardUp && hit.fromFront) {
      if (this.stats.canParry !== false && this.guardAgeS <= DEFENCE.parryWindowS) {
        return { outcome: 'parried', damage: 0, knockbackScale: 0, attackerStunS: DEFENCE.parryStunS };
      }
      const chip = Math.round(raw * DEFENCE.chipFraction);
      this.loseHp(chip, 1); // chip damage never KOs
      this.stamina -= raw * DEFENCE.blockStaminaPerDamage;
      this.sinceStaminaUseS = 0;
      if (this.stamina <= 0) {
        this.stamina = 0;
        this.guardUp = false;
        this.stunS = DEFENCE.guardBreakStunS;
        return { outcome: 'guardBreak', damage: chip, knockbackScale: kbKeep * 0.6, attackerStunS: 0 };
      }
      return {
        outcome: 'blocked',
        damage: chip,
        knockbackScale: kbKeep * DEFENCE.blockKnockbackFraction,
        attackerStunS: 0,
      };
    }

    // The jade bubble takes every blow, the one that breaks it too. Online the server alone breaks it (`Ward.adopt`).
    if (this.ward?.up) {
      if (this.serverHealth) this.ward.hitS = 0;
      else this.ward.blow(raw);
      return none('blocked');
    }

    const crit = hit.critRoll < critChance;
    const damage = Math.round(crit ? raw * critMultiplier : raw);
    this.loseHp(damage);
    this.guardUp = false;
    if (this.hp === 0) {
      if (this.knockdownS === 0) {
        this.downS = 0; // the KO fall starts now (or continues one already under way)
        this.downFacing = hit.fallFacing ?? (hit.fromFront ? 'up' : 'down');
      }
      this.koAgeS = 0;
      this.stunS = 0;
      this.knockdownS = 0;
      this.getUpS = 0;
      return { outcome: 'ko', damage, knockbackScale: kbKeep, attackerStunS: 0 };
    }
    if (
      hit.staggers === false ||
      this.unflinching ||
      this.bossGuard !== null ||
      this.knockdownS > 0 ||
      this.getUpS > 0
    ) {
      // Damage only: no flinch and no fall (skeletons, B5; no-flinch stabs, B6). A fighter already
      // down or getting up is never knocked down or stunned afresh, so no chain of hits can keep the
      // fall going or restart the get-up (B6).
    } else if (hit.heavy && this.knockdownImmune) {
      this.shrugS = SHRUG_S; // refuses to fall: no knockdown, no stun, just the recovery shrug
    } else if (hit.heavy && this.steadyS <= 0) {
      this.steadyS = this.stats.steady?.knockdownGapS ?? 0;
      if (this.knockdownS === 0) {
        this.downS = 0; // a fresh fall (a hit while already down keeps the fall going)
        this.downFacing = hit.fallFacing ?? (hit.fromFront ? 'up' : 'down');
      }
      this.knockdownS = DEFENCE.heavyKnockdownS;
    } else {
      const shortened = (1 - (this.stats.hitStunResistance ?? 0)) * (this.stats.steady?.stunTaken ?? 1);
      this.stunS = Math.max(this.stunS, DEFENCE.lightStunS * shortened);
    }
    return { outcome: crit ? 'crit' : 'hit', damage, knockbackScale: kbKeep, attackerStunS: 0 };
  }

  /**
   * Damage that ignores guard and dodge and flinches nobody (a test or debug hit, a scripted KO). Falling never hurts
   * (owner, 20/11/2026): nothing in the game calls this for a landing. Can KO.
   */
  takeUnguardedDamage(damage: number): void {
    if (this.isKo || damage <= 0) return;
    this.loseHp(damage);
    this.guardUp = false;
    if (this.hp === 0) {
      this.downS = 0;
      this.koAgeS = 0;
      this.stunS = 0;
      this.knockdownS = 0;
      this.getUpS = 0;
    }
  }

  /** True once a minion's time ran out (it is out of the fight and fading, never knocked out). */
  get expired(): boolean {
    return this.expiredFlag;
  }

  /** Out of the fight at once, as at a KO, but fading away: a minion whose time is up is not knocked out (no fall, no KO state). */
  expire(): void {
    if (this.hp === 0) return;
    this.expiredFlag = true;
    this.body = null;
    this.hp = 0;
    this.guardUp = false;
    this.downS = 0;
    this.koAgeS = 0;
    this.stunS = 0;
    this.knockdownS = 0;
    this.getUpS = 0;
  }

  /**
   * An enemy's ultimate is under way (owner, 24/12/2026): a fighter who is down stays down until it is over, so no get-up protection, dodge or
   * step takes them out of it. Someone already rising goes back down.
   */
  holdDown(): void {
    if (this.isKo || (this.knockdownS === 0 && this.getUpS === 0)) return;
    this.knockdownS = Math.max(this.knockdownS, HOLD_DOWN_S);
    this.getUpS = 0;
    this.invulnS = 0;
  }

  /** Up at once, from a knockdown or the get-up (Unshakable Stance starts while he is on the floor). */
  standUp(): void {
    if (this.hp === 0) return;
    this.knockdownS = 0;
    this.getUpS = 0;
    this.downS = 0;
    this.shrugS = SHRUG_S;
  }

  /** Blinded (it cannot lock on to anyone; the AI cannot find its target; a player's view darkens). */
  get blinded(): boolean {
    return this.status.has('blind');
  }

  /** Seconds of blindness left (presentation: the smoke over the eyes thins as it ends). */
  get blindLeftS(): number {
    return this.status.leftS('blind');
  }

  /** Seconds of Curse of Decay left (0 = none). */
  get decayLeftS(): number {
    return this.status.leftS('decay');
  }

  /** Multiplier on the damage this fighter deals (Curse of Decay: 0.7 while it lasts). */
  get attackFactor(): number {
    return this.status.attackFactor;
  }

  /** Multiplier on this fighter's defence (Curse of Decay: 0.8 while it lasts). */
  get defenceFactor(): number {
    return this.status.defenceFactor;
  }

  /** Cursed for `seconds`: a new curse refreshes the time; the weakening never stacks. */
  decay(seconds: number, attackFactor: number, defenceFactor: number): void {
    if (this.koAgeS >= 0) return;
    this.status.apply('decay', seconds, { attackFactor, defenceFactor });
  }

  /** Seconds of darkness left (0 = it sees normally). */
  get darkLeftS(): number {
    return this.status.leftS('dark');
  }

  /** How far it can see, metres: unlimited, or the small circle left to it in the dark. */
  get sightM(): number {
    return this.status.sightM;
  }

  /** Plunged into darkness for `seconds`, seeing only `sightM` round itself. Refreshes, never stacks. */
  darken(seconds: number, sightM: number): void {
    if (this.koAgeS >= 0) return;
    this.status.apply('dark', seconds, { sightM });
  }

  /** Choked by a poison fog (Plague Bloom): renewed every step it stands in it, so it ends a moment after leaving. */
  fog(chipDps: number, speedFactor: number, sightM: number): void {
    if (this.koAgeS >= 0) return;
    this.status.apply('fog', 0.35, { dps: chipDps, speedFactor, sightM });
  }

  /** Its sight is taken in stages (Zanei): nearly black for `blackS`, then a blur that clears by `durationS`. A longer one replaces a shorter one. */
  shroud(veil: { readonly blackS: number; readonly durationS: number }): void {
    if (this.koAgeS >= 0 || this.immune || veil.durationS <= this.veilLeftS) return;
    this.veilOf = veil;
    this.status.apply('veil', veil.durationS, { sightM: VEILED_SIGHT_M });
  }

  /** The veil running, as it was cast (presentation: how dark and how blurred the view is by now). */
  veilOf: { readonly blackS: number; readonly durationS: number } = { blackS: 0, durationS: 0 };

  get veilLeftS(): number {
    return this.status.leftS('veil');
  }

  /** Online: the veil as the server has it (null: none). */
  adoptVeil(v: readonly [leftS: number, blackS: number, durationS: number] | null): void {
    this.status.clear('veil');
    if (!v || this.koAgeS >= 0) return;
    this.veilOf = { blackS: v[1], durationS: v[2] };
    this.status.apply('veil', v[0], { sightM: VEILED_SIGHT_M });
  }

  /** Thick darkness round it (Zanei): renewed every step it is in it, so it ends a moment after. */
  gloom(g: { readonly sightM: number; readonly speedFactor: number; readonly paceFactor: number }): void {
    if (this.koAgeS >= 0) return;
    this.status.apply('gloom', 0.3, g);
  }

  get gloomLeftS(): number {
    return this.status.leftS('gloom');
  }

  /** How fast its attacks and casts run right now. */
  get pace(): number {
    return this.abilityPace * this.status.paceFactor;
  }

  /** Electrical damage this fighter has dealt this match (Voltar's stun-chance stages, spec 5.6) and the target-side chain protection. */
  electricDamage = 0;
  electricImmuneS = 0;
  /** Crystal armour: the health it has left, the pool it started with, the seconds it has left, and seconds since it last took a blow. */
  crystalArmourHp = 0;
  crystalArmourMaxHp = 0;
  crystalArmourLeftS = 0;
  crystalArmourHitS = 9;
  private armourEnd: 'broke' | 'expired' | null = null;

  /**
   * Put crystal armour on: a pool of `hp` that takes the damage first, for at most `seconds`. Its pool and its time run on their own clocks from here, so
   * nothing else (a weapon change, another ability) resets either.
   */
  raiseCrystalArmour(hp: number, seconds: number): void {
    if (this.koAgeS >= 0) return;
    this.crystalArmourHp = hp;
    this.crystalArmourMaxHp = hp;
    this.crystalArmourLeftS = seconds;
    this.crystalArmourHitS = 9;
    this.armourEnd = null;
  }

  private endCrystalArmour(how: 'broke' | 'expired'): void {
    this.crystalArmourHp = 0;
    this.crystalArmourLeftS = 0;
    this.armourEnd = how;
  }

  /** How the armour ended since the last call (presentation: the shattering burst and the stagger): by taking all it could, or by running out of time. */
  takeCrystalBreak(): 'broke' | 'expired' | null {
    const how = this.armourEnd;
    this.armourEnd = null;
    return how;
  }

  /** Psion's Psychic Barrier: damage it can still absorb, its starting value, seconds left, and seconds since it was last struck. */
  barrierHp = 0;
  barrierMaxHp = 0;
  barrierLeftS = 0;
  barrierHitS = 9;
  private barrierBreakPending = false;

  /** Share of what the barrier absorbs that is returned to the attacker (Reson's Harmonic Shield), and what is waiting to be returned. */
  private barrierReflect = 0;
  private barrierReflectPending = 0;

  /** The damage the barrier has bounced back since the last call (the scene applies it to the attacker). */
  takeBarrierReflect(): number {
    const r = this.barrierReflectPending;
    this.barrierReflectPending = 0;
    return r;
  }

  /**
   * Set health to this share of the maximum (0..1). Not healing: Mirror Act's change of body carries the real health fraction across
   * to the copy and back, so nothing is gained or lost by it. (HL: this and `heal` are the only ways health goes up.)
   */
  setHealthFraction(fraction: number): void {
    this.hp = Math.max(1, Math.min(this.stats.maxHp, this.stats.maxHp * fraction));
  }

  raiseBarrier(hp: number, seconds: number, reflect = 0): void {
    if (this.koAgeS >= 0) return;
    this.barrierReflect = reflect;
    this.barrierHp = hp;
    this.barrierMaxHp = hp;
    this.barrierLeftS = seconds;
    this.barrierHitS = 9;
  }

  /** Take the barrier away (Stolen Persona ending): no fragments. */
  clearBarrier(): void {
    this.barrierHp = 0;
    this.barrierLeftS = 0;
  }

  /** True once after the barrier broke or ran out (the fragments fly); resets on read. */
  takeBarrierBreak(): boolean {
    const b = this.barrierBreakPending;
    this.barrierBreakPending = false;
    return b;
  }

  private endBarrier(): void {
    this.barrierHp = 0;
    this.barrierLeftS = 0;
    this.barrierBreakPending = true;
  }

  /** Sword Mastery (Kenshiro's passive): stacks built by landed blows and parries; spent by the next sword ability. */
  masteryStacks = 0;
  /** Seconds left of an enhancement already unlocked (it covers all of that ability's hits). */
  masteryEmpoweredS = 0;

  gainMastery(stacks: number, cap: number): void {
    if (this.koAgeS >= 0) return;
    this.masteryStacks = Math.min(cap, this.masteryStacks + stacks);
  }

  /**
   * The damage factor for a sword ability's hit: at the threshold the stacks are spent and the enhancement runs for
   * `windowS` (so every hit of that one ability gets it); otherwise 1.
   */
  swordFactor(threshold: number, factor: number, windowS: number): number {
    if (this.masteryEmpoweredS > 0) return factor;
    if (this.masteryStacks < threshold) return 1;
    this.masteryStacks = 0;
    this.masteryEmpoweredS = windowS;
    return factor;
  }

  /** One more stack of aerial momentum (Aerion's passive): `speedPerStack` faster each, up to `maxStacks`, for `durationS`. */
  gainMomentum(speedPerStack: number, maxStacks: number, durationS: number): void {
    if (this.koAgeS >= 0) return;
    if (this.status.stacks('momentum') >= maxStacks) {
      // At the cap a blow only renews the time.
      this.status.refresh('momentum', durationS);
      return;
    }
    this.status.apply('momentum', durationS, { speedFactor: 1 + speedPerStack });
  }

  get momentumStacks(): number {
    return this.status.stacks('momentum');
  }

  /** Seconds of fog left on it (presentation: the green haze over the view). */
  get fogLeftS(): number {
    return this.status.leftS('fog');
  }

  /** Blind for `seconds` (a longer blind replaces a shorter one; never stacks). */
  blind(seconds: number, light = false, from: string | null = null): void {
    if (this.koAgeS >= 0) return;
    this.status.apply('blind', seconds);
    // Presentation only: whose blind this is, so the veil can wear that fighter's colours.
    this.blindSource = from;
    // A flash of light (Blinding Light): the same blindness, but the view whites out.
    if (light) this.status.apply('glare', seconds);
  }

  /** The fighter id that blinded this one last (presentation only: the veil's colours). */
  blindSource: string | null = null;

  /** Seconds the blindness is a glare of light (the white-out), or 0. */
  get glareLeftS(): number {
    return this.status.has('blind') ? this.status.leftS('glare') : 0;
  }

  /** Blinding Light: no abilities and no ultimate for `seconds`, and cooldowns and the ultimate meter stand still (it never stacks). */
  lockout(seconds: number): void {
    if (this.koAgeS >= 0) return;
    this.status.apply('lockout', seconds);
  }

  get lockedOut(): boolean {
    return this.status.has('lockout');
  }

  get lockoutLeftS(): number {
    return this.status.leftS('lockout');
  }

  /** A slow that starts `delayS` from now (Blinding Light: blind first, then slow). A newer one replaces a waiting one. */
  private slowQueued: { delayS: number; durationS: number; speedFactor: number } | null = null;

  slowAfter(delayS: number, seconds: number, speedFactor: number): void {
    if (this.koAgeS >= 0 || this.immune) return;
    if (delayS <= 0) this.slow(seconds, speedFactor);
    else this.slowQueued = { delayS, durationS: seconds, speedFactor };
  }

  /** Ink splashed over the middle of the view for `seconds` (Ink Dragon): presentation only, it does not stop targeting. */
  inkSplat(seconds: number): void {
    if (this.koAgeS >= 0) return;
    this.status.apply('inksplat', seconds);
  }

  /** Seconds of ink left over the view. */
  get inkSplatLeftS(): number {
    return this.status.leftS('inksplat');
  }

  /** Feedback Pulse (Reson): their movement direction wobbles for `seconds` (a longer one replaces a shorter one). */
  disrupt(seconds: number): void {
    if (this.koAgeS >= 0) return;
    this.status.apply('disrupt', seconds);
  }

  /** Resonance Break: no abilities for `seconds`. */
  /** Crystal Prison: both legs held in crystal for exactly `seconds` (0 frees them). No walking, jumping, dodging or flying; damage still lands. */
  trapLegs(seconds: number, netted = false): void {
    if (seconds <= 0 || this.koAgeS >= 0) {
      this.status.clear('trap');
      this.status.clear('net');
      return;
    }
    this.status.apply('trap', seconds);
    if (netted) {
      this.status.apply('net', seconds);
      this.guardUp = false;
    }
  }

  /** Caught in Kahrok's net: held, unable to guard or make normal attacks, free to use abilities. */
  get netted(): boolean {
    return this.status.has('net');
  }

  /** Ink Serpent: wrapped for exactly `seconds` (0 frees). Abilities, attacks, jumps and dodges are refused; walking is not. */
  bind(seconds: number): void {
    if (seconds <= 0 || this.koAgeS >= 0) this.status.clear('bind');
    else this.status.apply('bind', seconds);
  }

  get bound(): boolean {
    return this.status.has('bind');
  }

  get bindLeftS(): number {
    return this.status.leftS('bind');
  }

  /** Sitting in the jade bubble (Spiritual Monk's ultimate): he cannot leave the spot. */
  get seated(): boolean {
    return this.ward?.up ?? false;
  }

  get trapped(): boolean {
    return this.status.has('trap');
  }

  get trapLeftS(): number {
    return this.status.leftS('trap');
  }

  mute(seconds: number): void {
    if (this.koAgeS >= 0) return;
    this.status.apply('mute', seconds);
  }

  get muted(): boolean {
    return this.status.has('mute');
  }

  get muteLeftS(): number {
    return this.status.leftS('mute');
  }

  /** Resonance Break: defence multiplied by `defenceFactor` for `seconds` (the lowest factor in force wins; it never stacks). */
  shatter(seconds: number, defenceFactor: number): void {
    if (this.koAgeS >= 0) return;
    this.status.apply('shatter', seconds, { defenceFactor });
  }

  get shatterLeftS(): number {
    return this.status.leftS('shatter');
  }

  /** Afterimage: slowed for `seconds` (movement and ability use); a longer one replaces a shorter one. */
  slow(seconds: number, speedFactor: number): void {
    if (this.koAgeS >= 0) return;
    this.status.apply('slow', seconds, { speedFactor });
  }

  /** How fast its ability wind-ups and cooldowns run: 1 normally, slower while slowed, 0 while time is stopped around it. */
  abilityPace = 1;

  get slowed(): boolean {
    return this.status.has('slow');
  }

  /** Age Acceleration: damage over time and a defence cut for `seconds`. */
  age(seconds: number, dps: number, defenceFactor: number): void {
    if (this.koAgeS >= 0) return;
    this.status.apply('aging', seconds, { dps, defenceFactor });
  }

  get ageLeftS(): number {
    return this.status.leftS('aging');
  }

  get disrupted(): boolean {
    return this.status.has('disrupt');
  }

  /** Advance timers. Returns damage-over-time taken this step (for floating numbers and the ultimate meter). */
  update(dtS: number): number {
    if (this.isKo) {
      this.status.clear('burn');
      this.status.clear('bleed');
      this.status.clear('toxicity');
      this.status.clear('trap');
      this.status.clear('bind');
      this.status.clear('lockout');
      this.slowQueued = null;
      this.crystalArmourHp = 0;
      this.crystalArmourLeftS = 0;
    }
    this.dotTaken = 0;
    this.masteryEmpoweredS = Math.max(0, this.masteryEmpoweredS - dtS);
    if (this.barrierLeftS > 0) {
      this.barrierHitS += dtS;
      this.barrierLeftS -= dtS;
      if (this.barrierLeftS <= 0) this.endBarrier();
    }
    if (!this.isKo) this.ward?.update(dtS);
    this.crystalArmourHitS += dtS;
    if (this.crystalArmourLeftS > 0) {
      this.crystalArmourLeftS -= dtS;
      if (this.crystalArmourLeftS <= 0 && this.crystalArmourHp > 0) this.endCrystalArmour('expired');
    }
    if (this.slowQueued) {
      this.slowQueued.delayS -= dtS;
      if (this.slowQueued.delayS <= 0) {
        const q = this.slowQueued;
        this.slowQueued = null;
        this.slow(q.durationS, q.speedFactor);
      }
    }
    this.status.tick(dtS, this.dotSink);
    const burned = this.dotTaken;
    this.decayEnded = this.status.endedLastTick('decay');
    if (this.koAgeS >= 0) {
      this.koAgeS += dtS;
      this.downS += dtS;
      return burned;
    }
    if (this.guardUp) this.guardAgeS += dtS;
    this.stunS = Math.max(0, this.stunS - dtS);
    this.paralysedS = Math.max(0, this.paralysedS - dtS);
    this.shrugS = Math.max(0, this.shrugS - dtS);
    this.steadyS = Math.max(0, this.steadyS - dtS);
    if (this.knockdownS > 0) {
      this.downS += dtS;
      this.knockdownS = Math.max(0, this.knockdownS - dtS);
      if (this.knockdownS === 0) {
        // Get up: animated, and safe from hits until a moment after standing.
        this.getUpS = DEFENCE.getUpS;
        this.invulnS = DEFENCE.getUpS + DEFENCE.getUpInvulnS;
      }
    } else if (this.getUpS > 0) {
      this.getUpS = Math.max(0, this.getUpS - dtS);
      if (this.getUpS === 0) this.downS = 0;
    }
    this.invulnS = Math.max(0, this.invulnS - dtS);
    this.electricImmuneS = Math.max(0, this.electricImmuneS - dtS);
    this.dodgeS = Math.max(0, this.dodgeS - dtS);
    if (this.dodgeCooldownS <= 0) this.sinceDodgeReadyS += dtS;
    this.dodgeCooldownS = Math.max(0, this.dodgeCooldownS - dtS);

    // Stamina regenerates after a pause, but not while holding the guard.
    this.sinceStaminaUseS += dtS;
    if (!this.guardUp && this.sinceStaminaUseS >= this.stats.staminaRegenDelayS) {
      this.stamina = Math.min(this.stats.maxStamina, this.stamina + this.stats.staminaRegenPerS * dtS);
    }
    return burned;
  }

  /** Damage over time from a burn; a KO by it clears the effects and remembers a burn did it. */
  private takeDot(id: string, amount: number): number {
    if (this.isKo || this.sheltered) return 0;
    const damage = Math.min(this.health, amount * this.status.damageTakenFactor);
    this.loseHp(damage);
    if (this.hp <= 0) {
      this.hp = 0;
      if (this.knockdownS === 0) this.downS = 0;
      this.koAgeS = 0;
      this.stunS = 0;
      this.knockdownS = 0;
      this.getUpS = 0;
      this.status.clear('burn');
      this.status.clear('bleed');
      this.status.clear('toxicity');
      if (id === 'burn') this.burnKo = true;
    }
    return damage;
  }

  /**
   * The only way HP goes up during a fight (HL, owner 22/11/2026): nothing heals passively, from waiting
   * or from tagging out. Callers are abilities that are defined as healing, and never revive a KO.
   */
  heal(amount: number): void {
    if (this.hp <= 0 || amount <= 0 || this.healingLocked || this.serverHealth) return;
    this.hp = Math.min(this.stats.maxHp, this.hp + amount);
  }

  /** Stamina back to full (Zombie Survival's second wind between waves); health is untouched. */
  refillStamina(): void {
    if (!this.isKo) this.stamina = this.stats.maxStamina;
  }

  /** A player who left an online 2 vs 2 for good is out of the fight at once (their side plays on). */
  eliminate(): void {
    if (this.isKo) return;
    this.hp = 0;
    this.enterKo();
  }

  /** Debug hook only (`__stickmanDebug.setDummyHp`): sets HP directly, never below 1 or above the maximum. */
  setHpForDebug(hp: number): void {
    this.hp = Math.max(1, Math.min(this.stats.maxHp, hp));
  }

  /** Back on its feet at full health and stamina (KO respawn, Practice Zone). */
  reset(): void {
    this.status.clearAll();
    this.ward?.reset();
    this.slowQueued = null;
    this.decayEnded = false;
    this.body = null;
    this.hp = this.stats.maxHp;
    this.stamina = this.stats.maxStamina;
    this.guardUp = false;
    this.stunS = 0;
    this.knockdownS = 0;
    this.steadyS = 0;
    this.paralysedS = 0;
    this.getUpS = 0;
    this.downS = 0;
    this.invulnS = DEFENCE.getUpInvulnS;
    this.dodgeS = 0;
    this.dodgeCooldownS = 0;
    this.koAgeS = -1;
    this.expiredFlag = false;
    this.burnKo = false;
    this.knockdownImmune = false;
    this.shrugS = 0;
  }
}

/** Small seeded random generator (mulberry32) so crits and AI choices are reproducible in tests. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
