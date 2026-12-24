/**
 * What an AI has SEEN its opponent do (owner brief, 24/12/2026): which abilities were used and so are probably still cooling down, the windows that
 * opens (a wasted big move, a swing that missed, a dodge just spent) and the habits that show over a fight (jumping in, running away, leaning on one
 * move). Everything comes from what is on screen plus the cooldown printed on the ability; nothing reads the opponent's meters. Pure and cheap: a few
 * numbers updated once a decision.
 */
import type { BrainView } from './fighter-brain';

/** A move on at least this cooldown, or an ultimate, is a "big" one worth punishing once spent. */
const BIG_COOLDOWN_S = 8;
/** How long after a big move ends the AI presses while it cannot come again. */
const PRESSURE_S = 5;
/** How long a swing that hit nothing leaves its thrower open. */
const WHIFF_OPEN_S = 0.7;
/** A dodge just used is not there again for about this long. */
const DODGE_GONE_S = 1.6;
/** Habits fade over about this long, seconds. */
const HABIT_S = 12;
/** A blow only counts as missed if it was thrown from near enough to have landed. */
const WHIFF_RANGE_K = 2;
/** This many uses of one move makes it a habit. */
const LEANS_ON_USES = 3;

export class FoeReader {
  private readonly backAtS = new Map<string, number>();
  private readonly uses = new Map<string, number>();
  private casting: { id: string; big: boolean } | null = null;
  private pressureUntilS = 0;
  private openUntilS = 0;
  private noDodgeUntilS = 0;
  private swing: { hpFrac: number; near: boolean } | null = null;
  private wasDodging = false;
  private wasLeaping = false;
  private lastS = 0;
  /** Decaying counts and shares that make up the habits. */
  private leaps = 0;
  private retreating = 0;

  observe(v: BrainView): void {
    const now = v.timeS;
    const dt = Math.min(0.5, Math.max(0, now - this.lastS));
    this.lastS = now;
    this.leaps *= Math.exp(-dt / HABIT_S);

    const cast = v.foeCast;
    if (cast?.id && this.casting?.id !== cast.id) {
      this.casting = { id: cast.id, big: cast.ult || (cast.cooldownS ?? 0) >= BIG_COOLDOWN_S };
      this.backAtS.set(cast.id, now + (cast.cooldownS ?? 0));
      this.uses.set(cast.id, (this.uses.get(cast.id) ?? 0) + 1);
    } else if (!cast && this.casting) {
      if (this.casting.big) this.pressureUntilS = now + PRESSURE_S;
      this.casting = null;
    }

    const t = v.target;
    if (!t) {
      this.swing = null;
      return;
    }
    const dist = Math.hypot(t.x - v.self.x, t.y - v.self.y);
    if (t.attacking && !this.swing) this.swing = { hpFrac: v.self.hpFrac, near: dist <= v.meleeReachM * WHIFF_RANGE_K };
    else if (!t.attacking && this.swing) {
      if (this.swing.near && v.self.hpFrac >= this.swing.hpFrac) this.openUntilS = now + WHIFF_OPEN_S;
      this.swing = null;
    }
    if (t.dodging && !this.wasDodging) this.noDodgeUntilS = now + DODGE_GONE_S;
    this.wasDodging = t.dodging === true;
    const leaping = t.airborne === true && t.attacking;
    if (leaping && !this.wasLeaping) this.leaps += 1;
    this.wasLeaping = leaping;
    const away = dist > 1e-3 ? (t.vx * (t.x - v.self.x) + t.vy * (t.y - v.self.y)) / dist : 0;
    this.retreating += ((away > 1.5 ? 1 : 0) - this.retreating) * Math.min(1, dt / (HABIT_S / 3));
  }

  /** A big move has just been spent: press while it cannot come again. */
  pressing(nowS: number): boolean {
    return nowS < this.pressureUntilS;
  }

  /** A swing has just missed: open for a moment. */
  whiffed(nowS: number): boolean {
    return nowS < this.openUntilS;
  }

  /** It has just dodged, so it cannot dodge the next thing. */
  dodgeSpent(nowS: number): boolean {
    return nowS < this.noDodgeUntilS;
  }

  get jumpsIn(): boolean {
    return this.leaps >= 2;
  }

  get runsAway(): boolean {
    return this.retreating > 0.45;
  }

  /** It keeps coming back to this one move. */
  leansOn(id: string): boolean {
    return (this.uses.get(id) ?? 0) >= LEANS_ON_USES;
  }

  /** The move it leans on was seen used and is probably still cooling down: the moment to step up. */
  favouriteSpent(nowS: number): boolean {
    for (const [id, backAtS] of this.backAtS) if (backAtS > nowS && this.leansOn(id)) return true;
    return false;
  }
}
