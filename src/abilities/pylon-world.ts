import type { AbilityDef, AbilityPayload, PylonsDelivery } from './ability-def';
import type { AbilityHost, AbilityTarget, Projectile } from './ability-world';

type Vec2 = { x: number; y: number };

/**
 * Geargrind's Laser Pylons (owner, 13/12/2026): small attack pillars that fall from the sky, stand on the ground and fire quick lasers along a line to the
 * end of the arena. Simulated here, step by step and with no randomness, so the server and every screen run the same pylons; drawn by `src/vfx/gear-vfx.ts`
 * from this state. Every laser goes through the shared hit path (`hit`), so damage, knockback and dodging obey the usual combat rules, and every pylon can be
 * destroyed by shots (`shotsAtIt`) or blows (`hurt`).
 */

/** How high a pylon starts its fall, metres. */
export const PYLON_SKY_M = 9;
/** How close an enemy shot must come to a pylon's body to wear it down, metres. */
const BODY_HIT_M = 0.6;
/** Seconds a pylon takes to fold away when its time is up. */
export const PYLON_LEAVE_S = 0.5;
/** Where a pylon is tried, in turn: the share of the distance ahead and of the sideways gap, until the way from the caster is clear. */
const PLACEMENTS: readonly (readonly [number, number])[] = [
  [1, 1],
  [1, 0.6],
  [0.7, 0.6],
  [0.5, 0.4],
  [0.3, 0],
];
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
  /** The locked line (unit direction and where it ends: the far wall, or the line's full length). */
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

  /** Send the pylons down in front of the caster, side by side across his aim. A recast replaces the pair already out. */
  deploy(casterId: string, def: AbilityDef, spec: PylonsDelivery, at: Vec2, dir: Vec2, host: AbilityHost): void {
    this.recall(casterId, host, 'pylon-fold');
    const ahead = norm(dir.x, dir.y);
    const across = { x: -ahead.y, y: ahead.x };
    for (let i = 0; i < spec.count; i++) {
      const side = (i - (spec.count - 1) / 2) * spec.spreadM;
      // Never inside a wall or a piece of furniture: the full spot if the way from him is clear, else a spot nearer him and nearer his line, else one short of the obstacle.
      let spot = { x: at.x, y: at.y };
      let found = false;
      for (const [ahead_k, side_k] of PLACEMENTS) {
        const c = {
          x: at.x + ahead.x * spec.placeM * ahead_k + across.x * side * side_k,
          y: at.y + ahead.y * spec.placeM * ahead_k + across.y * side * side_k,
        };
        spot = c;
        if (host.blocked(at, c, true) === null) {
          found = true;
          break;
        }
      }
      if (!found) {
        const block = host.blocked(at, spot, true) ?? 1;
        const k = Math.max(0.2, block - 0.12);
        spot = { x: at.x + (spot.x - at.x) * k, y: at.y + (spot.y - at.y) * k };
      }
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
        cdS: 0.4 + i * spec.staggerS,
        laser: 'idle',
        laserS: 0,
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
      x: at.x,
      y: at.y,
    });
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

  /** One standing pylon: wait, lock a line to the nearest opponent, show it, fire it. */
  private act(p: Pylon, host: AbilityHost, dtS: number): void {
    const s = p.spec;
    if (p.laser === 'idle') {
      p.cdS -= dtS;
      if (p.cdS > 0) return;
      const foe = this.nearest(p.casterId, p, s.rangeM, host);
      if (!foe) return;
      const dir = norm(foe.x - p.x, foe.y - p.y);
      const from = { x: p.x + dir.x * MUZZLE_M, y: p.y + dir.y * MUZZLE_M };
      const far = { x: from.x + dir.x * s.lineM, y: from.y + dir.y * s.lineM };
      // A laser is stopped only by the arena's walls: it pierces furniture and fighters alike.
      const reach = s.lineM * (host.blocked(from, far, false) ?? 1);
      p.dirX = dir.x;
      p.dirY = dir.y;
      p.endX = from.x + dir.x * reach;
      p.endY = from.y + dir.y * reach;
      p.laser = 'aim';
      p.laserS = 0;
      host.emit({
        kind: 'release',
        ability: p.def.id,
        look: p.def.look,
        vfx: 'pylon-aim',
        sfx: 'pylon-charge',
        x: p.x,
        y: p.y,
        dirX: dir.x,
        dirY: dir.y,
      });
      return;
    }
    p.laserS += dtS;
    if (p.laser === 'aim') {
      if (p.laserS < s.telegraphS) return;
      p.laser = 'fire';
      p.laserS = 0;
      this.discharge(p, host);
      return;
    }
    if (p.laserS >= s.beamS) {
      p.laser = 'idle';
      p.laserS = 0;
      p.cdS = s.intervalS;
    }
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
    // Where it ends, it scorches whatever stopped it.
    host.hitEnvironment(p.casterId, to, 0.3, p.def.payload, dir, true);
  }
}
