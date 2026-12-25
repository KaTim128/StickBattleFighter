import { berserkOf } from '../../abilities/berserk';
import type { CameraFocus } from '../../camera/follow-camera';
import { type ClashResult, type ClashSide, ClashTrigger, PunchClash } from '../../combat/clash';
import { type ClashCondition, clashCondition, extraTaps, STEADY } from '../../combat/clash-condition';
import { clashDamage } from '../../combat/clash-model';
import { CLASH, scaleBy } from '../../data/combat/clash';
import { IMPACTS, type ImpactProfile } from '../../data/combat/impacts';
import type { FighterEntity } from './fighter-entity';

/** What the clash needs from the fight scene. */
export interface ClashHost {
  readonly player: FighterEntity;
  readonly opponent: FighterEntity;
  /** A fighter's mashing speed when the AI mashes for it, presses per second (its data, clash strength and the difficulty). */
  mashRateOf(f: FighterEntity): number;
  /** How strongly this fighter wins a clash (strength, weight and martial art): every mash press counts this much. */
  clashFactorOf(f: FighterEntity): number;
  /** Does a person mash for this fighter (the player, outside a watched battle)? Everyone else is mashed for by the AI. */
  isMashedByPlayer(f: FighterEntity): boolean;
  /** May this fighter clash at all (a real fighter, not a minion or a zombie)? */
  canClash(f: FighterEntity): boolean;
  random(): number;
  /** Mash presses the player made this step (Button 1 taps). */
  takeMashPresses(): number;
  /** Land the finisher through the shared hit path (unblockable, with a custom impact profile). */
  finisher(
    winner: FighterEntity,
    loser: FighterEntity,
    s: { damage: number; knockbackMps: number; profile: ImpactProfile },
  ): void;
  sound(id: string, gain: number): void;
  /** A fighter's own effect for a clash moment (its Effects Profile), scaled. */
  effect(
    f: FighterEntity,
    key: 'clash' | 'finisher',
    x: number,
    y: number,
    dir: { x: number; y: number },
    scale: number,
  ): void;
  /** A fighter's own sound for an event (its Audio Profile). */
  characterSound(f: FighterEntity, key: 'clash' | 'finisher' | 'block' | 'lightPunch', gain: number): void;
  impact(x: number, y: number, dir: { x: number; y: number }, profile: ImpactProfile): void;
  shake(trauma: number, punch: number): void;
  hitstop(seconds: number): void;
  /** Interrupt attacks and ability casts and put the fighter on its guard footing. */
  lockUp(f: FighterEntity): void;
  /** True if a fighter body of `radiusM` can stand at `at` clear of walls and planted furniture. */
  spotFree(at: { x: number; y: number }, radiusM: number): boolean;
}

/** One exchange beat, for the animation: who punches (or both: fists collide). */
export interface ClashBeat {
  readonly by: ClashSide | 'both';
  /** Seconds since the beat. */
  t: number;
  /** Seconds until the next beat (the animation fits the punch into this). */
  readonly intervalS: number;
  /** Which punch shape (alternates jab and hook). */
  readonly index: number;
}

/** What the HUD shows. */
export interface ClashHudState {
  readonly phase: 'intro' | 'mash' | 'done';
  readonly remainingS: number;
  readonly powerA: number;
  readonly powerB: number;
  readonly final: boolean;
  readonly intensity: number;
  /** What shape the two were in as it began, and how many more taps that costs side A (0.15 = 15% more, below 0 = fewer). */
  readonly conditionA: ClashCondition;
  readonly conditionB: ClashCondition;
  readonly extraTaps: number;
}

export interface ClashBanner {
  /** "<WINNER NAME> WON!" (C1), or STALEMATE! */
  readonly text: string;
  readonly kind: 'win' | 'lose' | 'tie';
  ageS: number;
}

/**
 * Runs the Punch Clash inside a fight scene (owner request 11/11/2026):
 * watches for a sustained exchange, locks both fighters face to face, counts
 * the player's mashing against the opponent's, drives the rapid exchange
 * (sparks, flashes, sounds and shake that grow with intensity), frames the
 * camera ever closer, then plays the scaled finisher or the stalemate and
 * hands the camera back.
 */
/** Phase lengths the finisher clip is played over. */
const FINISHER_TIMING = { windupS: 0.17, activeS: 0.1, recoveryS: 0.34 } as const;

/** The two fighters of the one clash that is running: side 'a' is the player when they are in it. */
export interface ClashPair {
  readonly a: FighterEntity;
  readonly b: FighterEntity;
}

/** The shape this fighter is in right now, from its real health, statuses and buff. */
export function conditionOf(f: FighterEntity): ClashCondition {
  const c = f.combatant;
  const b = f.buff;
  return clashCondition({
    health: c.health / Math.max(1, c.healthMax),
    power: c.attackFactor * (b?.outgoingDamageFactor ?? 1) * (b?.meleeDamageFactor ?? 1) * (berserkOf(f)?.damage ?? 1),
    speed: c.status.speedFactor * (b?.speedFactor ?? 1),
    guard: c.status.defenceFactor / (c.status.damageTakenFactor * (b?.damageTakenFactor ?? 1)),
    blind: c.blindLeftS > 0,
    hurting: c.burning || c.bleeding || c.toxicityStacks > 0,
  });
}

/**
 * The match's one clash controller (owner, 20/12/2026): any two opposing fighters can clash (the player's pair or two AI fighters in a team battle), but
 * only ONE clash runs at a time across the whole match. While it runs, no other pair can start one, their exchange streaks reset when it ends and they
 * must build a fresh exchange (the shared cooldown), so two clashes never overlap and no fighter is ever in two.
 */
export class SceneClash {
  clash: PunchClash | null = null;
  pair: ClashPair | null = null;
  beat: ClashBeat | null = null;
  /** Fixed as the clash begins, so what the HUD says holds to the end of it. */
  private condition = { a: STEADY, b: STEADY };
  banner: ClashBanner | null = null;
  lastResult: ClashResult | null = null;
  /** Every opposing pair's exchange so far (each with its own sustained-exchange count). */
  private readonly watches: { a: FighterEntity; b: FighterEntity; trigger: ClashTrigger }[] = [];
  private beats = 0;
  private outroS = 0;
  /** The whole scene's speed while a clash plays (1 = normal): eased, never jumped. */
  private scale = 1;
  private focusAt: { x: number; y: number } = { x: 0, y: 0 };
  private lastShortSideM: number = CLASH.cameraStartShortSideM;
  /** Where each fighter is held during the clash, and where each came from (they glide in). */
  private spots: { a: { x: number; y: number }; b: { x: number; y: number } } | null = null;
  private from: { a: { x: number; y: number }; b: { x: number; y: number } } | null = null;

  constructor(private readonly host: ClashHost) {}

  get active(): boolean {
    return this.clash !== null;
  }

  /** The whole scene's time scale now (1 normally; lower while a clash plays, easing back afterwards). */
  get timeScale(): number {
    return this.scale;
  }

  /** Is this fighter locked in the running clash (the scene must not move or act for it)? */
  holds(f: FighterEntity): boolean {
    return this.pair !== null && (this.pair.a === f || this.pair.b === f);
  }

  /** Which side of the running clash this fighter is on. */
  sideOf(f: FighterEntity): ClashSide | null {
    if (!this.pair) return null;
    return this.pair.a === f ? 'a' : this.pair.b === f ? 'b' : null;
  }

  /** A melee contact (hit or block) by `by` on `victim`: feeds that pair's own trigger. */
  contact(by: FighterEntity, victim: FighterEntity, timeS: number): void {
    if (this.clash || by === victim || !this.host.canClash(by) || !this.host.canClash(victim)) return;
    let w = this.watches.find((x) => (x.a === by && x.b === victim) || (x.a === victim && x.b === by));
    if (!w) {
      // The player's fighter is always side 'a'; otherwise the first to strike.
      const [a, b] = victim === this.host.player ? [victim, by] : [by, victim];
      w = { a, b, trigger: new ClashTrigger() };
      this.watches.push(w);
    }
    w.trigger.record(w.a === by ? 'a' : 'b', timeS);
  }

  /** Check every pair's trigger; start the first ready clash (and only if none is running). */
  maybeStart(timeS: number): boolean {
    if (this.clash) return false;
    for (let i = this.watches.length - 1; i >= 0; i--) {
      const w = this.watches[i]!;
      if (w.a.combatant.isKo || w.b.combatant.isKo) this.watches.splice(i, 1);
    }
    for (const w of this.watches) {
      if (!this.eligible(w.a) || !this.eligible(w.b)) continue;
      if (!w.trigger.ready(timeS, Math.hypot(w.a.x - w.b.x, w.a.y - w.b.y))) continue;
      this.start(w.a, w.b);
      return true;
    }
    return false;
  }

  /**
   * The point the two fighters lock up around: their midpoint, or the nearest point on a widening ring where both
   * lock-up spots are clear of solids (a clash must never glide a fighter into a car or a wall). Side by side on
   * screen (2.5D view, TD-045), along the world direction `across`.
   */
  private lockUpCentre(
    a: FighterEntity,
    b: FighterEntity,
    across: { x: number; y: number },
    half: number,
  ): { x: number; y: number } {
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const fits = (c: { x: number; y: number }) =>
      this.host.spotFree({ x: c.x - across.x * half, y: c.y - across.y * half }, a.def.body.footRadiusM) &&
      this.host.spotFree({ x: c.x + across.x * half, y: c.y + across.y * half }, b.def.body.footRadiusM);
    if (fits(mid)) return mid;
    for (let ring = 1; ring <= 12; ring++) {
      const r = ring * 0.3;
      for (let k = 0; k < 8 + ring * 2; k++) {
        const ang = (k / (8 + ring * 2)) * Math.PI * 2;
        const c = { x: mid.x + Math.cos(ang) * r, y: mid.y + Math.sin(ang) * r };
        if (fits(c)) return c;
      }
    }
    return mid;
  }

  /** Start a clash now between two fighters (default: the player and the opponent; also the Practice/test entry point). Ignored while one is running. */
  start(a: FighterEntity = this.host.player, b: FighterEntity = this.host.opponent): void {
    if (this.clash) return;
    this.pair = { a, b };
    this.condition = { a: conditionOf(a), b: conditionOf(b) };
    this.clash = new PunchClash(
      this.host.mashRateOf(b) * this.condition.b.factor,
      () => this.host.random(),
      this.host.isMashedByPlayer(a) ? null : this.host.mashRateOf(a) * this.condition.a.factor,
    );
    this.beats = 0;
    this.beat = null;
    this.banner = null;
    this.outroS = 0;
    // Lock up face to face, level, at clash distance.
    const across = { x: Math.SQRT1_2, y: -Math.SQRT1_2 };
    const aLeft = a.x - a.y <= b.x - b.y;
    const half = (CLASH.gapM / 2) * (aLeft ? 1 : -1);
    const mid = this.lockUpCentre(a, b, across, half);
    this.spots = {
      a: { x: mid.x - across.x * half, y: mid.y - across.y * half },
      b: { x: mid.x + across.x * half, y: mid.y + across.y * half },
    };
    this.from = { a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y } };
    a.faceToward(this.spots.b.x - this.spots.a.x, this.spots.b.y - this.spots.a.y);
    b.faceToward(this.spots.a.x - this.spots.b.x, this.spots.a.y - this.spots.b.y);
    for (const f of [a, b]) {
      this.host.lockUp(f);
      f.combatant.grantInvulnerability(CLASH.introS + CLASH.mashS + 0.2); // nothing from outside interrupts it
    }
    this.focusAt = { x: mid.x, y: mid.y }; // the floor point between them (the scene adds the height)
    this.host.sound('clash-start', 1);
    this.host.shake(0.3, 0.04);
  }

  /** True if any pair's sustained exchange would start a clash now at this distance (tests and the cooldown check). */
  ready(timeS: number, distanceM: number): boolean {
    return this.watches.some((w) => w.trigger.ready(timeS, distanceM));
  }

  /** The clash ended (or was cut short): every pair forgets its streak and the shared cooldown starts. */
  private ended(timeS: number): void {
    for (const w of this.watches) w.trigger.ended(timeS);
    this.clash = null;
    this.pair = null;
    this.spots = null;
    this.from = null;
  }

  /** Where the scene's speed should be heading right now. */
  private targetScale(): number {
    const m = CLASH.slowMo;
    const c = this.clash;
    if (c) return c.phase === 'intro' ? m.introScale : c.final ? m.finalScale : m.mashScale;
    return this.outroS > 0 ? m.finishScale : 1;
  }

  /**
   * One step of REAL time (the clash and its slow motion run on the wall clock, so the mash window is as long as ever; the scene's own steps are scaled by
   * `timeScale`). Returns true while the clash owns its two fighters.
   */
  step(stepS: number, timeS: number): boolean {
    if (this.banner) this.banner.ageS += stepS;
    if (this.banner && this.banner.ageS > 1.6) this.banner = null;
    if (this.beat) this.beat.t += stepS;
    if (!this.clash) this.outroS = Math.max(0, this.outroS - stepS);
    const target = this.targetScale();
    const rate = target < this.scale ? CLASH.slowMo.easeInPerS : CLASH.slowMo.easeOutPerS;
    this.scale += (target - this.scale) * Math.min(1, rate * stepS);
    if (Math.abs(this.scale - target) < 0.005) this.scale = target;
    const pair = this.pair;
    if (!this.clash || !pair) return false;
    const { a, b } = pair;
    if (a.combatant.isKo || b.combatant.isKo) {
      // Someone burned out mid-clash: end it with no finisher.
      this.ended(timeS);
      for (const f of [a, b]) f.combatant.clearInvulnerability();
      return false;
    }
    // Hold both fighters on their spots: they glide in over the lock-up (never snapping), then stay put.
    if (this.spots && this.from) {
      const k = this.clash.phase === 'intro' ? Math.min(1, this.clash.t / CLASH.introS) : 1;
      const ease = k * k * (3 - 2 * k);
      for (const [f, at, was] of [
        [a, this.spots.a, this.from.a],
        [b, this.spots.b, this.from.b],
      ] as const) {
        f.body?.setTranslation({ x: was.x + (at.x - was.x) * ease, y: was.y + (at.y - was.y) * ease }, true);
        f.body?.setLinvel({ x: 0, y: 0 }, true);
      }
    }
    if (this.host.isMashedByPlayer(a)) {
      const presses = this.host.takeMashPresses();
      const weight = this.host.clashFactorOf(a) * this.condition.a.factor;
      for (let i = 0; i < presses; i++) this.clash.press('a', weight);
    }
    // The two clashers fight in REAL time (owner, 20/12/2026): the exchange cadence and the mash clock never slow; only the rest of the scene does.
    const out = this.clash.update(stepS, 1);
    const interval = 1 / this.rate();
    for (let i = 0; i < out.exchanges; i++) this.exchange(interval);
    if (out.result) this.finish(out.result, timeS);
    return true;
  }

  /** Camera target: closer and closer as the clash builds, tightest at the end; held briefly after. */
  focus(): CameraFocus | null {
    const c = this.clash;
    if (c) {
      const shortSideM =
        c.phase === 'intro'
          ? CLASH.cameraStartShortSideM
          : c.final
            ? CLASH.cameraFinalShortSideM
            : CLASH.cameraStartShortSideM +
              (CLASH.cameraEndShortSideM - CLASH.cameraStartShortSideM) *
                Math.min(1, (c.t - CLASH.introS) / (CLASH.mashS - CLASH.finalS));
      this.lastShortSideM = shortSideM;
      return { ...this.focusAt, shortSideM };
    }
    return this.outroS > 0 ? { ...this.focusAt, shortSideM: this.lastShortSideM } : null;
  }

  hud(): ClashHudState | null {
    const c = this.clash;
    if (!c) return null;
    return {
      phase: c.phase,
      remainingS: c.remainingS,
      powerA: c.powerA,
      powerB: c.powerB,
      final: c.final,
      intensity: c.intensity,
      conditionA: this.condition.a,
      conditionB: this.condition.b,
      extraTaps: extraTaps(this.condition.a, this.condition.b),
    };
  }

  private eligible(f: FighterEntity): boolean {
    const c = f.combatant;
    if (!f.def.capabilities.canUsePunchClash) return false; // capability (TD-039)
    return (
      !c.isKo &&
      (c.state === 'free' || c.state === 'guarding' || c.state === 'stunned') &&
      !f.airborne &&
      !f.caster?.cast
    );
  }

  private rate(): number {
    const c = this.clash;
    if (!c) return CLASH.exchangeRateStart;
    if (c.final) return CLASH.exchangeRateFinal;
    const k = Math.min(1, Math.max(0, (c.t - CLASH.introS) / CLASH.mashS));
    return CLASH.exchangeRateStart + (CLASH.exchangeRateEnd - CLASH.exchangeRateStart) * k;
  }

  /** One beat of the rapid exchange: a punch blocked, or both fists colliding. Effects grow with intensity. */
  private exchange(intervalS: number): void {
    const c = this.clash;
    if (!c) return;
    if (!this.pair) return;
    const { a, b } = this.pair;
    this.beats++;
    const by: ClashSide | 'both' = this.beats % 4 === 0 ? 'both' : this.beats % 2 === 0 ? 'a' : 'b';
    this.beat = { by, t: 0, intervalS, index: this.beats };
    const i = c.intensity + (c.final ? 0.35 : 0);
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const striker = by === 'b' ? b : a;
    const defender = by === 'b' ? a : b;
    // Toward the defender (any direction in the 2.5D view); a collision bursts up-screen (world −x −y).
    const dir = by === 'both' ? { x: -Math.SQRT1_2, y: -Math.SQRT1_2 } : { x: striker.aim.x, y: striker.aim.y };
    const base = by === 'both' ? IMPACTS['knuckle-heavy'] : IMPACTS.blocked;
    const profile: ImpactProfile = {
      ...base,
      sparks: Math.round(6 + 16 * i),
      sparkSpeedMps: 4 + 4 * i,
      sparkColour: by === 'a' ? 0xffb060 : by === 'b' ? 0xfff4d6 : 0xffffff,
      burstM: 0.3 + 0.35 * i,
    };
    const at = by === 'both' ? mid : { x: mid.x + dir.x * 0.15, y: mid.y + dir.y * 0.15 };
    this.host.impact(at.x, at.y, dir, profile);
    if (by === 'both') {
      a.flashS = Math.max(a.flashS, 0.04 + 0.04 * i);
      b.flashS = Math.max(b.flashS, 0.04 + 0.04 * i);
    } else {
      defender.flashS = Math.max(defender.flashS, 0.03 + 0.04 * i);
    }
    // Each fighter's own clash effect and sounds (Effects and Audio Profiles, TD-039).
    this.host.effect(striker, 'clash', at.x, at.y, dir, 0.3 + 0.7 * Math.min(1, i));
    const gain = 0.6 + 0.7 * Math.min(1.3, i);
    if (by === 'both') this.host.characterSound(striker, 'clash', gain);
    else if (this.beats % 3 === 0) this.host.characterSound(striker, 'lightPunch', gain);
    else this.host.characterSound(defender, 'block', gain);
    this.host.shake(0.07 + 0.16 * i, by === 'both' ? 0.01 + 0.015 * i : 0);
    if (by === 'both') this.host.hitstop(CLASH.beatHitstopS); // an impact frame where the fists meet
  }

  private finish(result: ClashResult, timeS: number): void {
    if (!this.pair) return;
    const { a, b } = this.pair;
    this.lastResult = result;
    this.ended(timeS);
    this.outroS = CLASH.outroS;
    for (const f of [a, b]) f.combatant.clearInvulnerability();
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };

    if (result.winner === null) {
      // Stalemate: the punches meet head-on and both are thrown back.
      for (const f of [a, b]) {
        const away = Math.sign(f.x - mid.x) || 1;
        f.body?.setLinvel({ x: away * CLASH.stalemateKnockbackMps, y: 0 }, true);
        f.knockFlightS = 0.5;
        f.combatant.stun(CLASH.stalemateStunS);
        f.flashS = 0.12;
      }
      const profile: ImpactProfile = {
        ...IMPACTS['knuckle-heavy'],
        sparks: 40,
        sparkSpeedMps: 9,
        sparkColour: 0xffffff,
        burstM: 1.1,
      };
      this.host.impact(mid.x, mid.y, { x: a.aim.x, y: a.aim.y }, profile);
      this.host.impact(mid.x, mid.y, { x: b.aim.x, y: b.aim.y }, profile);
      this.host.characterSound(a, 'clash', 1.5);
      this.host.characterSound(b, 'clash', 1.2);
      this.host.effect(a, 'clash', mid.x, mid.y, { x: b.aim.x, y: b.aim.y }, 1.5);
      this.host.effect(b, 'clash', mid.x, mid.y, { x: a.aim.x, y: a.aim.y }, 1.5);
      this.host.shake(0.65, 0.07);
      this.host.hitstop(0.08);
      this.banner = { text: 'STALEMATE!', kind: 'tie', ageS: 0 };
      return;
    }

    const winner = result.winner === 'a' ? a : b;
    const loser = result.winner === 'a' ? b : a;
    const g = result.gap;
    const profile: ImpactProfile = {
      ...IMPACTS['knuckle-heavy'],
      sparks: Math.round(scaleBy(CLASH.finishSparks, g)),
      sparkSpeedMps: 8 + 5 * g,
      burstM: 0.8 + 0.6 * g,
      recoilMps: CLASH.winnerRecoilMps,
      hitstopS: scaleBy(CLASH.finishHitstopS, g),
      shake: scaleBy(CLASH.finishShake, g),
    };
    // The winner's ClashFinisher animation (from its Animation Profile).
    winner.scriptedAttack = { clip: winner.strikeClip('ClashFinisher'), timing: FINISHER_TIMING, t: 0 };
    this.host.finisher(winner, loser, {
      damage: clashDamage(g, result.winner === 'a' ? result.tapsB : result.tapsA),
      knockbackMps: scaleBy(CLASH.finishKnockbackMps, g),
      profile,
    });
    this.host.characterSound(winner, 'finisher', 1 + 0.5 * g);
    this.host.effect(winner, 'finisher', loser.x, loser.y, { x: winner.aim.x, y: winner.aim.y }, 0.7 + 0.6 * g);
    this.host.shake(0, 0.06 + 0.05 * g);
    // C1 (spec §16): the banner names the fighter who won, whichever side the viewer is on.
    this.banner = {
      text: `${winner.def.displayName.toUpperCase()} WON!`,
      kind: result.winner === 'a' ? 'win' : 'lose',
      ageS: 0,
    };
  }
}
