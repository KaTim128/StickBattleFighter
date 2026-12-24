import type { AbilitySlot, Delivery } from '../abilities/ability-def';
import {
  type AiController,
  type BrainOutput,
  type BrainView,
  FighterBrain,
  type Hazard,
  type Vec2,
} from './fighter-brain';
import { castRisk, riskAccepted } from './move-timing';

/**
 * The dedicated controller of a portal fighter (TD-394, owner brief 24/12/2026). The shared `FighterBrain` is kept for the footwork it
 * already does well (defending, hazards, routes, punch strings) with no abilities to choose; this class reads the fight, keeps a combat
 * state, chooses every ability for what it does, and remembers how the opponent answers. It only ever reads what a player can see, and it
 * plays by the same cooldowns, stamina and interruptions.
 */
export type PortalState = 'casual' | 'pressure' | 'defence' | 'domination';

type Kind = 'dive' | 'home' | 'reverse' | 'kick' | 'mirror' | 'drop';

const KINDS: Partial<Record<Delivery['type'], Kind>> = {
  riftEmerge: 'dive',
  riftHome: 'home',
  riftReverse: 'reverse',
  riftKick: 'kick',
  riftMirror: 'mirror',
  riftDrop: 'drop',
};

/** How long after casting a blow its result is known, seconds. */
const RESULT_AFTER_S: Partial<Record<Kind, number>> = { dive: 4, reverse: 2.2, kick: 1.3, drop: 6 };
/** Spacing held in each state, metres. */
const SPACING: Readonly<Record<PortalState, readonly [number, number]>> = {
  casual: [2.8, 5],
  pressure: [1, 2.2],
  defence: [4, 7],
  domination: [2, 4],
};
const STATE_HOLD_S = 1;
/** A score below this is not worth a cooldown. */
const WORTH_IT = 1;

export class PortalBrain implements AiController {
  private readonly basics = new FighterBrain();
  private current: PortalState = 'casual';
  private stateSinceS = 0;
  private nextThinkS = 1;
  private nextAbilityS = 1.2;
  private pressureUntilS = 0;
  private strollUntilS = 0;
  private nextStrollS = 3;
  private openSinceS = -1;
  /** When the foe's swing or cast began (Infinity: none). */
  private strikeSinceS = Number.POSITIVE_INFINITY;
  private threatSinceS = -1;
  private readyUltSinceS = -1;
  private lastKind: Kind | null = null;
  private readonly usedSlots = new Set<AbilitySlot>();
  private lastSelfHp = 1;
  private recentHurt = 0;
  private hurtAtS = -10;
  /** What the opponent has shown: rushing in, shooting, backing off (each 0..1), and how its blows answer his. */
  private rushes = 0;
  private shoots = 0;
  private keepsAway = 0;
  private sawShot = false;
  private lastAtS = 0;
  private readonly record: Partial<Record<Kind, { hits: number; misses: number; broken: number }>> = {};
  /** Which side it slips to when it gets out of the way: -1 to 1. */
  private slip = 0;
  private pending: { kind: Kind; atS: number; dueS: number; foeHp: number; hurt: boolean } | null = null;
  private easy = false;
  private predicts = 0;
  private adapts = false;

  get state(): PortalState {
    return this.current;
  }

  get fightPhase() {
    return this.basics.fightPhase;
  }

  get used(): ReadonlySet<AbilitySlot> {
    return this.usedSlots;
  }

  /** What it has seen the opponent do (for tests and tuning). */
  get memory() {
    return {
      rushes: this.rushes,
      shoots: this.shoots,
      keepsAway: this.keepsAway,
      slip: this.slip,
      record: this.record,
    };
  }

  /**
   * Where to bring the dive's exit up: just behind the foe; a sharper mind leads its walk, and shifts to the side it has been slipping to
   * when dives keep missing.
   */
  exitPoint(foe: { x: number; y: number; vx: number; vy: number; aim: Vec2 }): Vec2 {
    const lead = 0.3 * this.predicts;
    const side = this.adapts && this.misses('dive') > 0 ? this.slip * 1.1 : 0;
    return {
      x: foe.x + foe.vx * lead - foe.aim.x * 0.9 - foe.aim.y * side,
      y: foe.y + foe.vy * lead - foe.aim.y * 0.9 + foe.aim.x * side,
    };
  }

  think(v: BrainView): BrainOutput {
    const d = v.difficulty;
    this.easy = d.punishSkill < 0.2;
    this.predicts = d.predictLead;
    this.adapts = d.adapts;
    this.observe(v);
    this.settle(v);
    const [lo, hi] = SPACING[this.current];
    const out = this.basics.think({
      ...v,
      abilities: [],
      design: {
        ...v.design,
        preferredRangeM: [lo, hi],
        movement: this.current === 'pressure' ? 'direct' : 'circle',
        meleeBias: this.current === 'pressure' ? 0.85 : this.current === 'defence' ? 0.15 : v.design.meleeBias,
        retreatBelowHp: 0,
      },
    });
    const t = v.target;
    if (!t || t.structure || !v.self.canAct) return out;
    this.choose(v, out);
    if (!out.ability) this.stroll(v, out);
    return out;
  }

  // ---------------------------------------------------------------- perception

  private observe(v: BrainView): void {
    const now = v.timeS;
    const dt = Math.min(0.5, Math.max(0, now - this.lastAtS));
    this.lastAtS = now;
    const s = v.self;
    const lost = this.lastSelfHp - s.hpFrac;
    this.lastSelfHp = s.hpFrac;
    this.recentHurt = Math.max(0, this.recentHurt - dt * 0.12) + Math.max(0, lost);
    if (lost > 0) this.hurtAtS = now;
    if (lost > 0 && this.pending) this.pending.hurt = true;
    const t = v.target;
    if (!t) return;
    const dx = t.x - s.x;
    const dy = t.y - s.y;
    const dist = Math.hypot(dx, dy) || 1e-6;
    const closing = -(t.vx * dx + t.vy * dy) / dist;
    const k = Math.min(1, dt / 6);
    this.rushes += ((closing > 2 ? 1 : 0) - this.rushes) * k;
    this.keepsAway += ((dist > 5 ? 1 : 0) - this.keepsAway) * k;
    const shot = v.foeFiring === true || (v.hazards?.some((h) => h.kind === 'shot' || h.kind === 'beam') ?? false);
    if (shot && !this.sawShot) this.shoots = Math.min(1, this.shoots + 0.25);
    else this.shoots = Math.max(0, this.shoots - dt / 40);
    this.sawShot = shot;
    const p = this.pending;
    if (p && now >= p.dueS) {
      const r = this.record[p.kind] ?? { hits: 0, misses: 0, broken: 0 };
      this.record[p.kind] = r;
      if (t.hpFrac < p.foeHp - 1e-6) r.hits++;
      else {
        r.misses++;
        if (p.hurt) r.broken++;
        // Which way it got out: the side of the line between them it is moving to.
        const lateral = (dx * t.vy - dy * t.vx) / dist;
        if (Math.abs(lateral) > 0.8) this.slip = this.slip * 0.5 + Math.sign(lateral) * 0.5;
      }
      this.pending = null;
    }
  }

  private misses(kind: Kind): number {
    const r = this.record[kind];
    return r ? Math.max(0, r.misses - r.hits) : 0;
  }

  // ---------------------------------------------------------------- the combat state

  private settle(v: BrainView): void {
    const now = v.timeS;
    const t = v.target;
    const s = v.self;
    const crowd = this.crowd(v);
    const ult = v.abilities.some((a) => a.ready && this.kindOf(v, a.slot) === 'drop');
    let want: PortalState = 'casual';
    if (t && ult && (t.down || t.helpless || t.hpFrac < 0.3 || now - this.readyUltSinceS > 20)) want = 'domination';
    if (t && (t.helpless || t.recovering || now < this.pressureUntilS))
      want = want === 'domination' ? want : 'pressure';
    if (s.hpFrac < 0.3 || this.recentHurt > 0.18 || crowd >= 2) want = 'defence';
    this.readyUltSinceS = ult ? (this.readyUltSinceS < 0 ? now : this.readyUltSinceS) : -1;
    if (want === this.current) return;
    // Danger and openings are answered at once; anything else waits until the last state has had its time.
    if (want !== 'defence' && want !== 'pressure' && now - this.stateSinceS < STATE_HOLD_S) return;
    this.current = want;
    this.stateSinceS = now;
  }

  private crowd(v: BrainView): number {
    const s = v.self;
    let near = v.target && Math.hypot(v.target.x - s.x, v.target.y - s.y) < 3.5 ? 1 : 0;
    for (const f of v.portal?.others ?? []) if (Math.hypot(f.x - s.x, f.y - s.y) < 3.5) near++;
    return near;
  }

  // ---------------------------------------------------------------- choosing

  private kindOf(v: BrainView, slot: AbilitySlot): Kind | null {
    const type = v.abilities.find((a) => a.slot === slot)?.delivery;
    return type ? (KINDS[type] ?? null) : null;
  }

  private choose(v: BrainView, out: BrainOutput): void {
    const now = v.timeS;
    const t = v.target!;
    const s = v.self;
    const d = v.difficulty;
    const sense = v.portal;
    const threat = this.shotThreat(v);
    this.threatSinceS = threat ? (this.threatSinceS < 0 ? now : this.threatSinceS) : -1;
    const open = t.helpless || t.down || (t.recovering === true && d.punishSkill >= 0.35) || sense?.foeRooted === true;
    this.strikeSinceS = t.attacking ? Math.min(this.strikeSinceS, now) : Number.POSITIVE_INFINITY;
    this.openSinceS = open ? (this.openSinceS < 0 ? now : this.openSinceS) : -1;
    if (s.busy || sense?.driving) return;
    // The mirror answers a shot on its own clock, after the reaction time; nothing else is allowed to jump that queue.
    if (threat && now - this.threatSinceS >= d.reactionS) {
      const mirror = v.abilities.find((a) => a.ready && this.kindOf(v, a.slot) === 'mirror');
      if (mirror && v.random() >= d.mistakeChance) {
        this.cast(v, out, mirror.slot, 'mirror', { x: threat.x, y: threat.y });
        return;
      }
    }
    if (now < this.nextThinkS) return;
    this.nextThinkS = now + Math.max(0.12, d.reactionS * 0.8);
    if (now < this.nextAbilityS) return;

    const dx = t.x - s.x;
    const dy = t.y - s.y;
    const dist = Math.hypot(dx, dy) || 1e-6;
    const closing = -(t.vx * dx + t.vy * dy) / dist;
    const speed = Math.hypot(t.vx, t.vy);
    /** An opening it has had time to see. */
    const seen = this.openSinceS >= 0 && now - this.openSinceS >= d.reactionS;
    /** Hurt a moment ago with the foe at arm's length, however small the hurt. */
    const bitten = now - this.hurtAtS < 1;
    const pressed = dist < 2.2 && (t.attacking || closing > 1.5 || bitten);
    const crowd = this.crowd(v);

    let best: { slot: AbilitySlot; kind: Kind; score: number; at: Vec2 } | null = null;
    for (const a of v.abilities) {
      const kind = this.kindOf(v, a.slot);
      if (!kind) continue;
      const portalHome = kind === 'home' ? (sense?.home ?? null) : null;
      // Stepping back to a portal already standing costs nothing and is ready whatever the cooldown says.
      if (!a.ready && !portalHome) continue;
      let score = 0;
      let at: Vec2 = { x: t.x + t.vx * 0.3 * d.predictLead, y: t.y + t.vy * 0.3 * d.predictLead };
      if (kind === 'kick') {
        if (dist <= 1.9 && !t.down) {
          score = 1.2;
          if (closing > 1.5) score += 0.8 + this.rushes;
          if (seen && t.recovering) score += 0.9;
          if (dist < 1.2 || crowd >= 2) score += 0.5;
          // A blow already coming would beat the wind-up.
          if (t.attacking && !t.recovering) score -= this.easy ? 0 : 0.9;
        }
      } else if (kind === 'reverse') {
        if (dist <= 8.5 && !t.down) {
          score = 0.55;
          if (seen && (t.recovering || sense?.foeRooted || t.helpless)) score += 1.6 * Math.max(0.4, d.punishSkill);
          else if (t.attacking && d.punishSkill >= 0.35) score += 0.7;
          if (speed < 1 && dist > 2.5) score += 0.3;
          if (dist < 2.5 && !t.recovering && !t.helpless) score -= this.easy ? 0 : 0.8;
          // The walk into the portal is broken by any blow: not into a stream of fire.
          if (v.foeFiring) score -= this.easy ? 0 : 1.2;
          if (speed > 3.5) score -= 0.4;
          if (this.easy) score += 0.3;
        }
      } else if (kind === 'dive') {
        if (dist <= 10) {
          if (!t.down) score = dist > 2.5 ? 1.05 : 0.6;
          if (this.keepsAway > 0.4 && dist > 4) score += 0.5;
          if (seen && !t.down) score += 0.4;
          // Under the floor nothing can touch him: the way out of a crowd or a corner.
          if (this.current === 'defence' && (crowd >= 2 || pressed)) score = 1.6;
          if (v.foeCast?.ult && dist < v.foeCast.reachM + 1) score += 1.2 * d.castAwareness;
        }
      } else if (kind === 'home') {
        if (portalHome) {
          const safe = this.safety(v, portalHome);
          const here = this.safety(v, s);
          if ((pressed || this.current === 'defence' || crowd >= 2) && safe > 3 && safe > here + 1.5) {
            // Already bleeding at close quarters, leaving beats staying to trade.
            score = 1.5 + (s.hpFrac < 0.35 ? 0.5 : 0) + (bitten && pressed ? 0.8 : 0) + this.rushes * 0.5;
            at = portalHome;
          }
        } else if (dist > 4 && !t.attacking && crowd === 0 && this.safety(v, s) > 4) score = 1.05 + this.rushes * 0.3;
      } else if (kind === 'drop') {
        if (dist <= 9.5) {
          const pinned = t.helpless || t.down || sense?.foeRooted === true;
          if (pinned && this.openSinceS >= 0 && now - this.openSinceS >= d.reactionS * 0.5) score = 3;
          else if (seen && t.recovering && speed < 1.5) score = 2;
          // Kept too long for the perfect moment: a slow or distracted foe will do.
          else if (now - this.readyUltSinceS > (this.easy ? 4 : 25) && speed < 1.5) score = 1.2;
          if (score > 0 && pressed && !pinned) score -= 1.2;
          at = { x: t.x, y: t.y };
        }
      }
      if (score <= 0) continue;
      if (a.timing && d.timingSkill > 0) {
        // The same weighing of the wind-up as every other fighter: is there time to finish it?
        const risk = castRisk(a.timing, [
          {
            distM: dist,
            striking: t.attacking && !t.recovering && now - this.strikeSinceS >= d.reactionS,
            incoming: v.foeFiring === true,
            busyS: t.down ? 0.9 : seen ? (sense?.foeRooted || t.helpless ? 0.6 : 0.35) : 0,
          },
          ...(v.otherFoes ?? []).map((f) => ({
            distM: Math.hypot(f.x - s.x, f.y - s.y),
            striking: f.attacking,
            incoming: false,
            busyS: 0,
          })),
        ]);
        const waited = kind === 'drop' && now - this.readyUltSinceS > 25;
        if (risk > riskAccepted(d.timingSkill, { ult: kind === 'drop', trade: kind === 'kick', waited })) continue;
        score -= risk * d.timingSkill * 0.6;
      }
      // Variety and memory: the same trick twice running, or one that keeps being slipped or broken, is worth less.
      if (kind === this.lastKind && kind !== 'home') score -= 0.45;
      if (d.adapts && kind !== 'drop') {
        score -= Math.min(0.8, this.misses(kind) * 0.3);
        score -= Math.min(0.9, (this.record[kind]?.broken ?? 0) * 0.3);
      }
      score += (v.random() - 0.5) * (this.easy ? 1 : 0.35);
      if (score >= WORTH_IT && (!best || score > best.score)) best = { slot: a.slot, kind, score, at };
    }
    if (!best) return;
    if (v.random() < d.mistakeChance) {
      this.nextAbilityS = now + 0.8 * d.tempo;
      return;
    }
    this.cast(v, out, best.slot, best.kind, best.at);
  }

  private cast(v: BrainView, out: BrainOutput, slot: AbilitySlot, kind: Kind, at: Vec2): void {
    const now = v.timeS;
    const d = v.difficulty;
    out.ability = { slot, at };
    out.melee = false;
    out.heavy = false;
    out.dodge = false;
    out.guard = false;
    this.usedSlots.add(slot);
    this.lastKind = kind;
    const due = RESULT_AFTER_S[kind];
    // One result is awaited at a time, so a quick second move never wipes the first one's.
    if (due !== undefined && v.target && !this.pending)
      this.pending = { kind, atS: now, dueS: now + due, foeHp: v.target.hpFrac, hurt: false };
    // A follow-up: after a dive or a punch from behind he presses in, after a kick he may step away.
    if (kind === 'dive' || kind === 'reverse') this.pressureUntilS = now + due! * (d.comboSkill >= 0.4 ? 1 : 0.6);
    const chains = v.random() < d.comboSkill && (kind === 'kick' || kind === 'reverse' || kind === 'dive');
    this.nextAbilityS = now + (chains ? 0.7 : 1.6 + v.random() * 1.8) * d.tempo;
  }

  /** The nearest enemy to a spot, and nothing dangerous lying on it: how good a place it is to be. */
  private safety(v: BrainView, p: Vec2): number {
    for (const h of v.hazards ?? []) if (distanceTo(h, p) < h.radiusM + 0.6) return 0;
    let best = v.target ? Math.hypot(v.target.x - p.x, v.target.y - p.y) : 99;
    for (const f of v.portal?.others ?? []) best = Math.min(best, Math.hypot(f.x - p.x, f.y - p.y));
    return best;
  }

  /** A shot or beam coming his way (not a ring or a mine: those cannot be sent back). */
  private shotThreat(v: BrainView): Vec2 | null {
    for (const h of v.hazards ?? []) {
      if (h.kind !== 'shot' && h.kind !== 'beam') continue;
      if (distanceTo(h, v.self) <= h.radiusM + 0.8) return { x: h.x, y: h.y };
    }
    const t = v.target;
    return v.foeFiring && t ? { x: t.x, y: t.y } : null;
  }

  /** With nothing pressing he now and then slows to an easy walk rather than circling hard. */
  private stroll(v: BrainView, out: BrainOutput): void {
    const now = v.timeS;
    const t = v.target!;
    if (this.current !== 'casual' || t.attacking || v.foeFiring || out.melee || out.heavy) return;
    if (Math.hypot(t.x - v.self.x, t.y - v.self.y) < 3) return;
    if (now >= this.nextStrollS) {
      this.strollUntilS = now + 0.6 + v.random() * 0.9;
      this.nextStrollS = this.strollUntilS + 2 + v.random() * 3;
    }
    if (now >= this.strollUntilS) return;
    out.move = { x: out.move.x * 0.4, y: out.move.y * 0.4 };
    out.sprint = false;
  }
}

/** From a spot to a hazard's centre, or to the line a shot or beam travels. */
function distanceTo(h: Hazard, p: Vec2): number {
  if (h.toX === undefined || h.toY === undefined) return Math.hypot(p.x - h.x, p.y - h.y);
  const sx = h.toX - h.x;
  const sy = h.toY - h.y;
  const k = Math.max(0, Math.min(1, ((p.x - h.x) * sx + (p.y - h.y) * sy) / (sx * sx + sy * sy || 1)));
  return Math.hypot(p.x - h.x - sx * k, p.y - h.y - sy * k);
}
