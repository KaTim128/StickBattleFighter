import type { AbilityDef, AbilityPayload, SquadronDelivery } from './ability-def';
import type { AbilityHost, AbilityTarget, Projectile } from './ability-world';

type Vec2 = { x: number; y: number };

/**
 * Geargrind's Drone Squadron (owner, 13/12/2026): four drones that fly on their own for the length of the ultimate. Simulated here, step by step and
 * with no randomness, so the server and every screen fly the same squadron; drawn by `src/vfx/gear-vfx.ts` from this state. Every blow goes through the
 * shared hit path (`hit`), every shot is an ordinary projectile, so stuns, knockback and knockdowns obey the usual combat rules.
 */
export type SquadRole = 'voltwing' | 'strikewing' | 'razorwing' | 'aegiswing';
export const SQUAD_ROLES: readonly SquadRole[] = ['voltwing', 'strikewing', 'razorwing', 'aegiswing'];

/** How high a drone flies when it has arrived, and how high it drops in from or leaves to, in metres. */
export const SQUAD_HOVER_M = 1.7;
export const SQUAD_SKY_M = 9;
/** The farthest a drone strays from the caster, metres: they stay "associated with" him. */
const LEASH_M = 14;
/** The least time between two shots from different drones, so the volleys come one after another instead of all at once. */
const VOLLEY_GAP_S = 0.22;
/** How close an enemy shot must come to a drone's body to wear it down, metres. */
const BODY_HIT_M = 0.5;
/** How far ahead of an Aegiswing its shield screen reaches, and how far behind it, metres. */
const SHIELD_AHEAD_M = 1.5;
const SHIELD_BEHIND_M = 0.5;
/** Headings tried, in turn, when the straight way is blocked: radians either side. */
/** How fast each attacker circles its foe, radians per second (opposite ways, the melee drone quickest). */
const ORBIT_RAD_PER_S = { voltwing: 0.9, strikewing: -0.55, razorwing: 1.5 } as const;
const DETOURS = [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9, 2.6, -2.6];

export interface SquadDrone {
  readonly id: string;
  readonly casterId: string;
  readonly def: AbilityDef;
  readonly spec: SquadronDelivery;
  readonly role: SquadRole;
  x: number;
  y: number;
  /** Height above the floor, metres. */
  z: number;
  hp: number;
  readonly maxHp: number;
  /** Seconds since it was deployed. */
  ageS: number;
  phase: 'descend' | 'active' | 'leave';
  phaseS: number;
  /** Seconds until it may attack again, and since it last did (the attack animation). */
  cdS: number;
  attackS: number;
  /** Razorwing: how much longer it keeps away after a slash. */
  backoffS: number;
  /** Where it faces (unit vector). */
  aimX: number;
  aimY: number;
  /** Aegiswing: the shield's hit points left, how long it stays broken, and whether it has already come back once. */
  shieldHp: number;
  shieldMaxHp: number;
  shieldBrokenS: number;
  shieldRestored: boolean;
  /** Seconds since the last shot or blow that landed on it (a flash). */
  hurtS: number;
  /** Where it is on its circle round the foe, radians (it keeps circling: it never hangs still). */
  orbitA: number;
}

const norm = (x: number, y: number): Vec2 => {
  const l = Math.hypot(x, y);
  return l > 1e-6 ? { x: x / l, y: y / l } : { x: 1, y: 0 };
};
const rot = (v: Vec2, a: number): Vec2 => ({
  x: v.x * Math.cos(a) - v.y * Math.sin(a),
  y: v.x * Math.sin(a) + v.y * Math.cos(a),
});
const ease = (u: number): number => {
  const k = Math.min(1, Math.max(0, u));
  return k * k * (3 - 2 * k);
};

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

export class SquadronWorld {
  readonly drones: SquadDrone[] = [];
  private nowS = 0;
  private seq = 0;
  /** When each caster's squadron last loosed a shot (world seconds). */
  private readonly lastFireS = new Map<string, number>();

  constructor(
    private readonly nearest: (casterId: string, at: Vec2, rangeM: number, host: AbilityHost) => AbilityTarget | null,
    private readonly friendly: (f: AbilityTarget, casterId: string, host: AbilityHost) => boolean,
    private readonly hit: HitFn,
    private readonly projectiles: () => Projectile[],
  ) {}

  /** Ids of the abilities whose squadron is still out (their cooldown waits for it). */
  runningIds(casterId: string): string[] {
    return this.drones.filter((d) => d.casterId === casterId).map((d) => d.def.id);
  }

  /** Whether this caster has any drone out. */
  has(casterId: string): boolean {
    return this.drones.some((d) => d.casterId === casterId);
  }

  /** Send the four drones in from above, around the caster. A recast replaces a squadron already out. */
  deploy(casterId: string, def: AbilityDef, spec: SquadronDelivery, at: Vec2, host: AbilityHost): void {
    this.recall(casterId, host, 'squad-leave');
    SQUAD_ROLES.forEach((role, i) => {
      const a = i * (Math.PI / 2) + Math.PI / 4;
      this.drones.push({
        id: `${casterId}:${role}:${this.seq++}`,
        casterId,
        def,
        spec,
        role,
        x: at.x + Math.cos(a) * 1.6,
        y: at.y + Math.sin(a) * 1.6,
        z: SQUAD_SKY_M,
        hp: spec[role].hp,
        maxHp: spec[role].hp,
        ageS: 0,
        phase: 'descend',
        phaseS: 0,
        cdS: 1.2 + i * 0.25,
        attackS: 9,
        backoffS: 0,
        aimX: Math.cos(a),
        aimY: Math.sin(a),
        shieldHp: role === 'aegiswing' ? spec.aegiswing.shieldHp : 0,
        shieldMaxHp: role === 'aegiswing' ? spec.aegiswing.shieldHp : 0,
        shieldBrokenS: 0,
        shieldRestored: false,
        hurtS: 9,
        orbitA: a,
      });
    });
    host.emit({
      kind: 'release',
      ability: def.id,
      look: def.look,
      vfx: 'squad-deploy',
      sfx: def.sfx.release,
      x: at.x,
      y: at.y,
    });
  }

  /** Remove a caster's drones at once (they fall away where they are, no flight). */
  private recall(casterId: string, host: AbilityHost, vfx: string): void {
    for (let i = this.drones.length - 1; i >= 0; i--) {
      const d = this.drones[i]!;
      if (d.casterId !== casterId) continue;
      this.drones.splice(i, 1);
      host.emit({ kind: 'impact', ability: d.def.id, look: d.def.look, vfx, sfx: null, x: d.x, y: d.y, radiusM: 0.5 });
    }
  }

  /** Everything is gone (a new fight, the match ended). */
  clear(): void {
    this.drones.length = 0;
    this.lastFireS.clear();
  }

  update(dtS: number, host: AbilityHost): void {
    this.nowS += dtS;
    if (this.drones.length === 0) return;
    const fighters = host.fighters();
    // A caster who has fallen (or is gone) takes his squadron with him, at once.
    for (const id of new Set(this.drones.map((d) => d.casterId))) {
      const owner = fighters.find((f) => f.id === id);
      if (!owner || !owner.hittable) this.recall(id, host, 'squad-down');
    }
    const foes = new Map<string, AbilityTarget | null>();
    for (let i = this.drones.length - 1; i >= 0; i--) {
      const d = this.drones[i]!;
      const owner = fighters.find((f) => f.id === d.casterId)!;
      if (!foes.has(d.casterId)) foes.set(d.casterId, this.nearest(d.casterId, owner, 16, host));
      const foe = foes.get(d.casterId) ?? null;
      d.ageS += dtS;
      d.attackS += dtS;
      d.cdS -= dtS;
      d.backoffS -= dtS;
      d.hurtS += dtS;
      this.shotsAtIt(d, host, dtS);
      if (d.hp <= 0) {
        this.drones.splice(i, 1);
        host.emit({
          kind: 'impact',
          ability: d.def.id,
          look: d.def.look,
          vfx: 'squad-down',
          sfx: 'squad-down',
          x: d.x,
          y: d.y,
          radiusM: 0.6,
        });
        continue;
      }
      if (d.phase === 'descend') this.descend(d, owner, dtS);
      else if (d.phase === 'leave') {
        if (this.leave(d, owner, dtS)) {
          this.drones.splice(i, 1);
          host.emit({
            kind: 'impact',
            ability: d.def.id,
            look: d.def.look,
            vfx: 'squad-leave',
            sfx: 'squad-leave',
            x: d.x,
            y: d.y,
            radiusM: 0.4,
          });
        }
      } else {
        if (d.ageS >= d.spec.durationS) {
          d.phase = 'leave';
          d.phaseS = 0;
          continue;
        }
        this.act(d, owner, foe, host, dtS);
      }
    }
  }

  /** The drone drops in and drifts out to its place around the caster. */
  private descend(d: SquadDrone, owner: AbilityTarget, dtS: number): void {
    d.phaseS += dtS;
    const k = ease(d.phaseS / d.spec.descendS);
    d.z = SQUAD_SKY_M + (SQUAD_HOVER_M - SQUAD_SKY_M) * k;
    const slot = SQUAD_ROLES.indexOf(d.role);
    const a = slot * (Math.PI / 2) + Math.PI / 4;
    const want = { x: owner.x + Math.cos(a) * 3.2, y: owner.y + Math.sin(a) * 3.2 };
    d.x += (want.x - d.x) * Math.min(1, dtS * 2.5);
    d.y += (want.y - d.y) * Math.min(1, dtS * 2.5);
    if (d.phaseS >= d.spec.descendS) {
      d.phase = 'active';
      d.phaseS = 0;
      d.z = SQUAD_HOVER_M;
    }
  }

  /** Time is up: it climbs and drifts away from the caster. True once it is out of sight. */
  private leave(d: SquadDrone, owner: AbilityTarget, dtS: number): boolean {
    d.phaseS += dtS;
    const k = ease(d.phaseS / d.spec.leaveS);
    d.z = SQUAD_HOVER_M + (SQUAD_SKY_M - SQUAD_HOVER_M) * k;
    const away = norm(d.x - owner.x, d.y - owner.y);
    d.x += away.x * 3 * dtS;
    d.y += away.y * 3 * dtS;
    return d.phaseS >= d.spec.leaveS;
  }

  /** Enemy shots that reach a drone: an Aegiswing's shield takes them first; anything else that touches the body wears it down. */
  private shotsAtIt(d: SquadDrone, host: AbilityHost, dtS: number): void {
    if (d.phase === 'leave' && d.z > SQUAD_HOVER_M + 3) return; // already high above the arena
    if (d.shieldBrokenS > 0) {
      d.shieldBrokenS -= dtS;
      if (d.shieldBrokenS <= 0 && !d.shieldRestored) {
        d.shieldRestored = true; // it comes back once, and only partly: the guard is never endless
        d.shieldHp = d.shieldMaxHp * d.spec.aegiswing.restoreShare;
        host.emit({
          kind: 'impact',
          ability: d.def.id,
          look: d.def.look,
          vfx: 'aegis-restore',
          sfx: 'aegiswing-block',
          x: d.x,
          y: d.y,
          radiusM: 0.8,
        });
      }
    }
    const shots = this.projectiles();
    for (let j = shots.length - 1; j >= 0; j--) {
      const p = shots[j]!;
      if (this.friendly({ id: p.casterId, x: 0, y: 0, radiusM: 0, hittable: true }, d.casterId, host)) continue;
      const rx = p.x - d.x;
      const ry = p.y - d.y;
      if (d.role === 'aegiswing' && d.shieldHp > 0) {
        const along = rx * d.aimX + ry * d.aimY;
        const across = Math.abs(rx * d.aimY - ry * d.aimX);
        if (along > -SHIELD_BEHIND_M && along < SHIELD_AHEAD_M && across <= d.spec.aegiswing.shieldHalfM) {
          d.shieldHp -= p.def.payload.damage * (p.damageFactor ?? 1);
          shots.splice(j, 1);
          d.hurtS = 0;
          host.emit({
            kind: 'impact',
            ability: d.def.id,
            look: d.def.look,
            vfx: 'aegis-block',
            sfx: 'aegiswing-block',
            x: p.x,
            y: p.y,
            radiusM: 0.4,
          });
          if (d.shieldHp <= 0) {
            d.shieldHp = 0;
            d.shieldBrokenS = d.spec.aegiswing.brokenS;
            host.emit({
              kind: 'impact',
              ability: d.def.id,
              look: d.def.look,
              vfx: 'aegis-break',
              sfx: 'aegiswing-break',
              x: d.x,
              y: d.y,
              radiusM: 1,
            });
          }
          continue;
        }
      }
      if (Math.hypot(rx, ry) > BODY_HIT_M) continue;
      d.hp -= p.def.payload.damage * (p.damageFactor ?? 1);
      d.hurtS = 0;
      shots.splice(j, 1);
      host.emit({
        kind: 'impact',
        ability: d.def.id,
        look: d.def.look,
        vfx: 'squad-hit',
        sfx: 'drone-hit',
        x: d.x,
        y: d.y,
        radiusM: 0.3,
      });
    }
  }

  /** One drone's behaviour while it is on station: where to fly and whether to attack. */
  private act(d: SquadDrone, owner: AbilityTarget, foe: AbilityTarget | null, host: AbilityHost, dtS: number): void {
    const s = d.spec;
    const slot = SQUAD_ROLES.indexOf(d.role);
    const idle = (): Vec2 => {
      const a = slot * (Math.PI / 2) + Math.PI / 4 + d.ageS * 0.35;
      return { x: owner.x + Math.cos(a) * 2.6, y: owner.y + Math.sin(a) * 2.6 };
    };
    let want: Vec2 = idle();
    let speed = 5;
    let face: Vec2 = foe ? norm(foe.x - d.x, foe.y - d.y) : { x: d.aimX, y: d.aimY };
    if (d.role === 'voltwing' || d.role === 'strikewing' || d.role === 'razorwing') {
      // Each circles the foe the whole time, at its own radius and pace and in its own direction, so the three keep changing places.
      d.orbitA += ORBIT_RAD_PER_S[d.role] * dtS;
    }
    if (d.role === 'voltwing' || d.role === 'strikewing') {
      const cfg = d.role === 'voltwing' ? s.voltwing : s.strikewing;
      speed = cfg.flyMps;
      if (foe) want = { x: foe.x + Math.cos(d.orbitA) * cfg.orbitM, y: foe.y + Math.sin(d.orbitA) * cfg.orbitM };
      this.shoot(d, cfg, foe, host);
    } else if (d.role === 'razorwing') {
      speed = s.razorwing.speedMps;
      if (foe) {
        const r = d.backoffS > 0 ? s.razorwing.reachM * 2.4 : s.razorwing.reachM * 0.8;
        want = { x: foe.x + Math.cos(d.orbitA) * r, y: foe.y + Math.sin(d.orbitA) * r };
        this.slash(d, foe, host);
      }
    } else {
      // The guardian: always straight in front of him, turning with him like a shield held out ahead.
      speed = s.aegiswing.speedMps;
      const ahead = owner.facing ?? this.threatDir(owner, foe);
      if (ahead) {
        const f = norm(ahead.x, ahead.y);
        want = { x: owner.x + f.x * s.aegiswing.guardM, y: owner.y + f.y * s.aegiswing.guardM };
        face = f;
      }
    }
    // Never stray far from the caster.
    const lead = Math.hypot(want.x - owner.x, want.y - owner.y);
    if (lead > LEASH_M) {
      want = { x: owner.x + ((want.x - owner.x) / lead) * LEASH_M, y: owner.y + ((want.y - owner.y) / lead) * LEASH_M };
    }
    this.fly(d, want, speed, dtS, owner, foe, host);
    const turn = Math.min(1, dtS * (d.role === 'aegiswing' ? 7 : 5));
    const f = norm(d.aimX + (face.x - d.aimX) * turn, d.aimY + (face.y - d.aimY) * turn);
    d.aimX = f.x;
    d.aimY = f.y;
    d.z = SQUAD_HOVER_M + Math.sin(d.ageS * (1.6 + slot * 0.3) + slot) * 0.12;
  }

  /**
   * The way the caster is most threatened from: toward the nearest enemy shot that is really heading for him, else toward the nearest foe. Null when
   * there is nobody (the guard then simply hovers with him).
   */
  private threatDir(owner: AbilityTarget, foe: AbilityTarget | null): Vec2 | null {
    let best: Vec2 | null = null;
    let bestD = 10;
    for (const p of this.projectiles()) {
      if (p.casterId === owner.id) continue;
      const to = { x: owner.x - p.x, y: owner.y - p.y };
      const dist = Math.hypot(to.x, to.y);
      if (dist > bestD || p.dir.x * to.x + p.dir.y * to.y <= 0) continue; // moving away from him
      const miss = Math.abs(to.x * p.dir.y - to.y * p.dir.x); // how far the shot's line passes from him
      if (miss > 2) continue;
      best = norm(p.x - owner.x, p.y - owner.y);
      bestD = dist;
    }
    if (best) return best;
    return foe ? norm(foe.x - owner.x, foe.y - owner.y) : null;
  }

  /** Voltwing's bolt or Strikewing's round: at the foe in range, in the open, never at the same moment as another drone's. */
  private shoot(
    d: SquadDrone,
    cfg: { rangeM: number; intervalS: number; speedMps: number; radiusM: number; payload: AbilityPayload },
    foe: AbilityTarget | null,
    host: AbilityHost,
  ): void {
    if (!foe || d.cdS > 0) return;
    if (this.nowS - (this.lastFireS.get(d.casterId) ?? -9) < VOLLEY_GAP_S) return;
    const dist = Math.hypot(foe.x - d.x, foe.y - d.y);
    if (dist > cfg.rangeM || dist < 0.8) return;
    if (host.blocked({ x: d.x, y: d.y }, foe, true) !== null) return;
    const dir = norm(foe.x - d.x, foe.y - d.y);
    d.cdS = cfg.intervalS;
    d.attackS = 0;
    d.aimX = dir.x;
    d.aimY = dir.y;
    this.lastFireS.set(d.casterId, this.nowS);
    const shot = `${d.role}-bolt`;
    this.projectiles().push({
      casterId: d.casterId,
      def: {
        ...d.def,
        id: shot,
        vfx: shot,
        payload: cfg.payload,
        delivery: { type: 'projectile', speedMps: cfg.speedMps, radiusM: cfg.radiusM, maxRangeM: cfg.rangeM + 3 },
      },
      x: d.x + dir.x * 0.5,
      y: d.y + dir.y * 0.5,
      dir,
      travelledM: 0,
      trail: [],
      z: d.z,
    });
    host.emit({
      kind: 'release',
      ability: d.def.id,
      look: d.def.look,
      vfx: `${d.role}-fire`,
      sfx: `${d.role}-fire`,
      x: d.x + dir.x * 0.5,
      y: d.y + dir.y * 0.5,
      dirX: dir.x,
      dirY: dir.y,
      z: d.z,
    });
  }

  /** Razorwing's blow: a fast slash at a foe within reach. */
  private slash(d: SquadDrone, foe: AbilityTarget, host: AbilityHost): void {
    const r = d.spec.razorwing;
    if (d.cdS > 0 || d.backoffS > 0) return;
    if (Math.hypot(foe.x - d.x, foe.y - d.y) > r.reachM + foe.radiusM) return;
    const dir = norm(foe.x - d.x, foe.y - d.y);
    d.attackS = 0;
    d.aimX = dir.x;
    d.aimY = dir.y;
    const landed = this.hit(host, d.casterId, foe.id, r.payload, dir, d.def.look?.hitFlash, 'razorwing', d.def);
    d.cdS = landed ? r.intervalS : r.intervalS * 0.6;
    d.backoffS = landed ? r.backoffS : r.backoffS * 0.6;
    host.emit({
      kind: 'impact',
      ability: d.def.id,
      look: d.def.look,
      vfx: 'razorwing-slash',
      sfx: landed ? 'razorwing-slash' : null,
      x: foe.x,
      y: foe.y,
      dirX: dir.x,
      dirY: dir.y,
      radiusM: 0.6,
    });
  }

  /**
   * Fly toward `want` at `speed`, keeping the drones apart from one another, the caster and the foe, and going round walls and furniture: if the straight
   * way is blocked it tries headings either side until one is clear (a drone that finds none holds still rather than pass through).
   */
  private fly(
    d: SquadDrone,
    want: Vec2,
    speed: number,
    dtS: number,
    owner: AbilityTarget,
    foe: AbilityTarget | null,
    host: AbilityHost,
  ): void {
    const gap = d.spec.spacingM;
    const dx = want.x - d.x;
    const dy = want.y - d.y;
    const dist = Math.hypot(dx, dy);
    let hx = dist > 1e-6 ? dx / dist : 0;
    let hy = dist > 1e-6 ? dy / dist : 0;
    const push = (ox: number, oy: number, least: number): void => {
      const sx = d.x - ox;
      const sy = d.y - oy;
      const sd = Math.hypot(sx, sy);
      if (sd >= least) return;
      const k = ((least - sd) / least) * 1.6;
      hx += (sx / Math.max(sd, 0.05)) * k;
      hy += (sy / Math.max(sd, 0.05)) * k;
    };
    for (const o of this.drones) if (o !== d && o.phase !== 'leave') push(o.x, o.y, gap);
    push(owner.x, owner.y, gap * 0.7);
    // Only the hunter goes in close to a foe; the others keep their distance from it.
    if (foe && d.role !== 'razorwing') push(foe.x, foe.y, gap * 1.6);
    const len = Math.hypot(hx, hy);
    if (len < 1e-6) return;
    hx /= len;
    hy /= len;
    const step = Math.min(Math.max(dist, 0.001), speed * dtS);
    if (dist < 0.08 && len < 1.01) return;
    const from = { x: d.x, y: d.y };
    for (const a of DETOURS) {
      const h = rot({ x: hx, y: hy }, a);
      const to = { x: d.x + h.x * (step + 0.6), y: d.y + h.y * (step + 0.6) };
      if (host.blocked(from, to, true) !== null) continue;
      d.x += h.x * step;
      d.y += h.y * step;
      return;
    }
  }
}
