import type { AbilityDef, AbilityPayload, PylonsDelivery } from './ability-def';
import type { AbilityHost, AbilityTarget, Projectile } from './ability-world';

type Vec2 = { x: number; y: number };

/**
 * Geargrind's Laser Pylons (owner, 13/12/2026; reworked 14/12/2026): attack pylons that fall from the sky near the middle of the arena, charge for exactly
 * four seconds and fire one very powerful laser that passes through walls and furniture. Simulated here, step by step and with no randomness, so the server and every screen run the same pylons; drawn by `src/vfx/gear-vfx.ts`
 * from this state. Every laser goes through the shared hit path (`hit`), so damage, knockback and dodging obey the usual combat rules, and every pylon can be
 * destroyed by shots (`shotsAtIt`) or blows (`hurt`).
 */

/** How high a pylon starts its fall, metres. */
export const PYLON_SKY_M = 9;
/** How close an enemy shot must come to a pylon's body to wear it down, metres. */
const BODY_HIT_M = 0.6;
/** Seconds a pylon takes to fold away when its time is up. */
export const PYLON_LEAVE_S = 0.5;
/** How far from the arena's middle a spot is searched for (metres, in steps), and the directions tried at each step. */
const SEARCH_STEP_M = 0.75;
const SEARCH_MAX_M = 9;
const SEARCH_ANGLES = 12;
/** The share of the gap between pylons below which two are too close together. */
const MIN_APART = 0.6;
/** How fast a charging pylon turns toward its opponent, radians per second. */
const TURN_RAD_PER_S = 2.6;
/** How far from a pylon's foot the laser starts, metres (the lens on its head, not its base). */
const MUZZLE_M = 0.4;

export interface Pylon {
  readonly id: string;
  readonly casterId: string;
  readonly def: AbilityDef;
  readonly spec: PylonsDelivery;
  readonly x: number;
  readonly y: number;
  /** Height of its foot above the floor, metres: the sky while it falls, then 0. */
  z: number;
  hp: number;
  readonly maxHp: number;
  /** Seconds since it was sent down. */
  ageS: number;
  phase: 'drop' | 'active' | 'leave';
  phaseS: number;
  /** Seconds until it may start its next laser. */
  cdS: number;
  /** The laser: idle, showing its line (the dodge window), or lit. `laserS` counts the seconds in that stage. */
  laser: 'idle' | 'aim' | 'fire';
  laserS: number;
  /** The line: unit direction (it follows the opponent while charging, then is locked) and where it ends (the line's full length: nothing stops it). */
  locked: boolean;
  dirX: number;
  dirY: number;
  endX: number;
  endY: number;
  /** Seconds since a shot or blow last landed on it (a flash). */
  hurtS: number;
}

const norm = (x: number, y: number): Vec2 => {
  const l = Math.hypot(x, y);
  return l > 1e-6 ? { x: x / l, y: y / l } : { x: 1, y: 0 };
};

/** Distance from a point to the segment a-b. */
function segmentDistance(a: Vec2, b: Vec2, p: Vec2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 > 1e-9 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)) : 0;
  return Math.hypot(a.x + dx * t - p.x, a.y + dy * t - p.y);
}

type HitFn = (
  host: AbilityHost,
  casterId: string,
  targetId: string,
  payload: AbilityPayload,
  dir: Vec2,
  hitFlash?: number,
  abilityId?: string,
  def?: AbilityDef,
) => boolean;

export class PylonWorld {
  readonly pylons: Pylon[] = [];
  private seq = 0;

  constructor(
    private readonly nearest: (casterId: string, at: Vec2, rangeM: number, host: AbilityHost) => AbilityTarget | null,
    private readonly friendly: (f: AbilityTarget, casterId: string, host: AbilityHost) => boolean,
    private readonly hit: HitFn,
    private readonly projectiles: () => Projectile[],
  ) {}

  /** Ids of the abilities whose pylons are still out (their cooldown waits for them). */
  runningIds(casterId: string): string[] {
    return this.pylons.filter((p) => p.casterId === casterId).map((p) => p.def.id);
  }

  /** Whether this caster has any pylon out. */
  has(casterId: string): boolean {
    return this.pylons.some((p) => p.casterId === casterId);
  }

  /** The caster's pylon nearest to `from`, if any is standing and can be hurt (the AI goes for it when it is worth it). */
  nearestStanding(casterId: string, from: Vec2): Pylon | null {
    let best: Pylon | null = null;
    let bestD = Number.POSITIVE_INFINITY;
    for (const p of this.pylons) {
      if (p.casterId !== casterId || p.phase !== 'active' || p.hp <= 0) continue;
      const d = Math.hypot(p.x - from.x, p.y - from.y);
      if (d < bestD) {
        best = p;
        bestD = d;
      }
    }
    return best;
  }

  /**
   * Send the pylons down near the middle of the arena (owner, 14/12/2026): each is set a decent gap from the others across the caster's line to the
   * opponent, and moved to the nearest spot with room round it when furniture, a wall or the edge is in the way. One set per caster: a recast replaces it.
   */
  deploy(casterId: string, def: AbilityDef, spec: PylonsDelivery, at: Vec2, dir: Vec2, host: AbilityHost): void {
    this.recall(casterId, host, 'pylon-fold');
    const ahead = norm(dir.x, dir.y);
    const across = { x: -ahead.y, y: ahead.x };
    const bounds = host.bounds?.();
    const middle =
      bounds && Number.isFinite(bounds.w) && Number.isFinite(bounds.h) ? { x: bounds.w / 2, y: bounds.h / 2 } : at;
    const placed: Vec2[] = [];
    for (let i = 0; i < spec.count; i++) {
      const side = (i - (spec.count - 1) / 2) * spec.spreadM;
      const want = { x: middle.x + across.x * side, y: middle.y + across.y * side };
      const spot =
        this.clearSpot(want, middle, spec, placed, host, true) ??
        this.clearSpot(want, middle, spec, placed, host, false) ??
        want;
      placed.push(spot);
      this.pylons.push({
        id: `${casterId}:pylon:${this.seq++}`,
        casterId,
        def,
        spec,
        x: spot.x,
        y: spot.y,
        z: PYLON_SKY_M,
        hp: spec.hp,
        maxHp: spec.hp,
        ageS: 0,
        phase: 'drop',
        phaseS: 0,
        cdS: spec.dropS + i * spec.staggerS,
        laser: 'idle',
        laserS: 0,
        locked: false,
        dirX: ahead.x,
        dirY: ahead.y,
        endX: spot.x,
        endY: spot.y,
        hurtS: 9,
      });
    }
    host.emit({
      kind: 'release',
      ability: def.id,
      look: def.look,
      vfx: 'pylon-call',
      sfx: def.sfx.release,
      x: middle.x,
      y: middle.y,
    });
  }

  /** Is there room for a pylon here: inside the arena and clear of walls and furniture all round its foot? */
  private roomAt(c: Vec2, spec: PylonsDelivery, host: AbilityHost): boolean {
    if (!host.standable) return true;
    if (!host.standable(c, true)) return false;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      if (!host.standable({ x: c.x + Math.cos(a) * spec.clearM, y: c.y + Math.sin(a) * spec.clearM }, true))
        return false;
    }
    return true;
  }

  /** The spot with room nearest to `want` (searched outward in rings, the same on every machine), keeping its gap from the pylons already set. */
  private clearSpot(
    want: Vec2,
    middle: Vec2,
    spec: PylonsDelivery,
    placed: readonly Vec2[],
    host: AbilityHost,
    keepApart: boolean,
  ): Vec2 | null {
    const apart = (c: Vec2): boolean =>
      !keepApart || placed.every((p) => Math.hypot(p.x - c.x, p.y - c.y) >= spec.spreadM * MIN_APART);
    const fits = (c: Vec2): boolean => apart(c) && this.roomAt(c, spec, host);
    if (fits(want)) return want;
    for (let r = SEARCH_STEP_M; r <= SEARCH_MAX_M; r += SEARCH_STEP_M) {
      let best: Vec2 | null = null;
      let bestD = Number.POSITIVE_INFINITY;
      for (let k = 0; k < SEARCH_ANGLES; k++) {
        const a = (k / SEARCH_ANGLES) * Math.PI * 2;
        const c = { x: want.x + Math.cos(a) * r, y: want.y + Math.sin(a) * r };
        if (!fits(c)) continue;
        // Of the spots on this ring, the one nearest the arena's middle: they stay together near the centre.
        const d = Math.hypot(c.x - middle.x, c.y - middle.y);
        if (d < bestD) {
          best = c;
          bestD = d;
        }
      }
      if (best) return best;
    }
    return null;
  }

  /** Remove a caster's pylons at once. */
  private recall(casterId: string, host: AbilityHost, vfx: string): void {
    for (let i = this.pylons.length - 1; i >= 0; i--) {
      const p = this.pylons[i]!;
      if (p.casterId !== casterId) continue;
      this.pylons.splice(i, 1);
      host.emit({ kind: 'impact', ability: p.def.id, look: p.def.look, vfx, sfx: null, x: p.x, y: p.y, radiusM: 0.6 });
    }
  }

  /** Everything is gone (a new fight, the match ended). */
  clear(): void {
    this.pylons.length = 0;
  }

  /** A blow or burst reaches a pylon: it loses `damage` durability (it goes down at 0 on the next update). */
  hurt(p: Pylon, damage: number, host: AbilityHost): void {
    if (p.hp <= 0 || p.phase !== 'active') return;
    p.hp -= damage;
    p.hurtS = 0;
    host.emit({
      kind: 'impact',
      ability: p.def.id,
      look: p.def.look,
      vfx: 'pylon-hit',
      sfx: 'pylon-hit',
      x: p.x,
      y: p.y,
      radiusM: 0.35,
    });
  }

  update(dtS: number, host: AbilityHost): void {
    if (this.pylons.length === 0) return;
    const fighters = host.fighters();
    // A caster who has fallen (or is gone) takes his pylons with him, at once.
    for (const id of new Set(this.pylons.map((p) => p.casterId))) {
      const owner = fighters.find((f) => f.id === id);
      if (!owner || !owner.hittable) this.recall(id, host, 'pylon-down');
    }
    for (let i = this.pylons.length - 1; i >= 0; i--) {
      const p = this.pylons[i]!;
      p.ageS += dtS;
      p.hurtS += dtS;
      if (p.phase === 'active') this.shotsAtIt(p, host);
      if (p.hp <= 0) {
        this.pylons.splice(i, 1);
        host.emit({
          kind: 'impact',
          ability: p.def.id,
          look: p.def.look,
          vfx: 'pylon-down',
          sfx: 'pylon-down',
          x: p.x,
          y: p.y,
          radiusM: 0.9,
        });
        continue;
      }
      if (p.phase === 'drop') this.drop(p, host, dtS);
      else if (p.phase === 'leave') {
        p.phaseS += dtS;
        if (p.phaseS >= PYLON_LEAVE_S) {
          this.pylons.splice(i, 1);
          host.emit({
            kind: 'impact',
            ability: p.def.id,
            look: p.def.look,
            vfx: 'pylon-fold',
            sfx: null,
            x: p.x,
            y: p.y,
            radiusM: 0.5,
          });
        }
      } else {
        if (p.ageS >= p.spec.durationS) {
          p.phase = 'leave';
          p.phaseS = 0;
          p.laser = 'idle';
          continue;
        }
        this.act(p, host, dtS);
      }
    }
  }

  /** The pylon falls, faster and faster, and lands on its feet. */
  private drop(p: Pylon, host: AbilityHost, dtS: number): void {
    p.phaseS += dtS;
    const k = Math.min(1, p.phaseS / p.spec.dropS);
    p.z = PYLON_SKY_M * (1 - k * k);
    if (k < 1) return;
    p.phase = 'active';
    p.phaseS = 0;
    p.z = 0;
    host.emit({
      kind: 'impact',
      ability: p.def.id,
      look: p.def.look,
      vfx: 'pylon-land',
      sfx: 'pylon-land',
      x: p.x,
      y: p.y,
      radiusM: 1.1,
    });
  }

  /** Enemy shots that reach a pylon wear it down. */
  private shotsAtIt(p: Pylon, host: AbilityHost): void {
    const shots = this.projectiles();
    for (let j = shots.length - 1; j >= 0; j--) {
      const s = shots[j]!;
      if (this.friendly({ id: s.casterId, x: 0, y: 0, radiusM: 0, hittable: true }, p.casterId, host)) continue;
      if (Math.hypot(s.x - p.x, s.y - p.y) > BODY_HIT_M) continue;
      shots.splice(j, 1);
      this.hurt(p, s.def.payload.damage * (s.damageFactor ?? 1), host);
    }
  }

  /**
   * One standing pylon: rest, then charge for exactly `telegraphS` seconds (turning toward the nearest opponent), lock the line for the last `lockS`
   * seconds, fire once, and rest again.
   */
  private act(p: Pylon, host: AbilityHost, dtS: number): void {
    const s = p.spec;
    if (p.laser === 'idle') {
      p.cdS -= dtS;
      if (p.cdS > 0) return;
      if (!this.nearest(p.casterId, p, s.rangeM, host)) return;
      p.laser = 'aim';
      p.laserS = 0;
      p.locked = false;
      host.emit({
        kind: 'release',
        ability: p.def.id,
        look: p.def.look,
        vfx: 'pylon-aim',
        sfx: 'pylon-charge',
        x: p.x,
        y: p.y,
        dirX: p.dirX,
        dirY: p.dirY,
      });
      return;
    }
    if (p.laser === 'aim') {
      p.laserS += dtS;
      if (!p.locked) {
        const foe = this.nearest(p.casterId, p, s.rangeM, host);
        if (foe) this.turnToward(p, norm(foe.x - p.x, foe.y - p.y), dtS);
        this.drawLine(p);
        if (p.laserS >= s.telegraphS - s.lockS) p.locked = true; // from here the line no longer moves
      }
      if (p.laserS < s.telegraphS) return;
      p.laser = 'fire';
      p.laserS = 0;
      this.discharge(p, host);
      return;
    }
    p.laserS += dtS;
    if (p.laserS >= s.beamS) {
      p.laser = 'idle';
      p.laserS = 0;
      p.locked = false;
      p.cdS = s.intervalS;
    }
  }

  /** Swing the pylon's line toward `want`, no faster than its turn rate. */
  private turnToward(p: Pylon, want: Vec2, dtS: number): void {
    const now = Math.atan2(p.dirY, p.dirX);
    let delta = Math.atan2(want.y, want.x) - now;
    delta = Math.atan2(Math.sin(delta), Math.cos(delta));
    const step = Math.max(-TURN_RAD_PER_S * dtS, Math.min(TURN_RAD_PER_S * dtS, delta));
    p.dirX = Math.cos(now + step);
    p.dirY = Math.sin(now + step);
  }

  /** Where the line ends: the laser is stopped by nothing (walls and furniture included), so it always runs its full length. */
  private drawLine(p: Pylon): void {
    const from = { x: p.x + p.dirX * MUZZLE_M, y: p.y + p.dirY * MUZZLE_M };
    p.endX = from.x + p.dirX * p.spec.lineM;
    p.endY = from.y + p.dirY * p.spec.lineM;
  }

  /** The laser goes off: everything on its line is hit once. */
  private discharge(p: Pylon, host: AbilityHost): void {
    const dir = { x: p.dirX, y: p.dirY };
    const from = { x: p.x + dir.x * MUZZLE_M, y: p.y + dir.y * MUZZLE_M };
    const to = { x: p.endX, y: p.endY };
    host.emit({
      kind: 'release',
      ability: p.def.id,
      look: p.def.look,
      vfx: 'pylon-fire',
      sfx: p.def.sfx.cast,
      x: p.x,
      y: p.y,
      dirX: dir.x,
      dirY: dir.y,
    });
    for (const f of host.fighters()) {
      if (this.friendly(f, p.casterId, host) || !f.hittable) continue;
      if (segmentDistance(from, to, f) > p.spec.widthM / 2 + f.radiusM) continue;
      if (!this.hit(host, p.casterId, f.id, p.def.payload, dir, p.def.look?.hitFlash, p.def.id, p.def)) continue;
      host.emit({
        kind: 'impact',
        ability: p.def.id,
        look: p.def.look,
        vfx: 'pylon-hit-laser',
        sfx: p.def.sfx.impact,
        x: f.x,
        y: f.y,
        radiusM: 0.4,
      });
    }
  }
}
