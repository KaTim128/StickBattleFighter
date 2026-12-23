import type { AbilityDef, AbilityPayload, RiftStrikeMove } from './ability-def';
import type { AbilityHost, AbilityTarget, Beam, Projectile } from './ability-world';

type Vec2 = { x: number; y: number };

/**
 * Riftwalker's portals (TD-383): Infinite Drop, Dimensional Return, Reverse Dimension, Dimensional Kick, Dimensional Reflect and the Dimensional
 * Onslaught ultimate. Each effect under way is one plain record, so the server can send the list as it stands and every screen draws the same portals
 * at the same moment (`remote`). Nothing here rolls a die.
 */
interface Base {
  readonly casterId: string;
  readonly abilityId: string;
  /** Seconds since the current phase began. */
  t: number;
}

/** A pair of portals, floor and overhead, at one spot: it warns, takes whoever is standing on it, drops them through `loops` times and lets them go. */
export interface DropRift extends Base {
  readonly kind: 'drop';
  readonly x: number;
  readonly y: number;
  readonly radiusM: number;
  readonly heightM: number;
  phase: 'open' | 'fall' | 'close';
  target: string | null;
  /** Completed trips through the pair. */
  loops: number;
  /** The fallen body's height off the floor (negative: part way into the floor portal). */
  z: number;
}

/** The personal portal left behind, to step back to. */
export interface HomeRift extends Base {
  readonly kind: 'home';
  readonly x: number;
  readonly y: number;
  leftS: number;
  readonly durationS: number;
}

/** The moment of stepping out of the personal portal: the portal closing behind him and the landing. */
export interface ArriveRift extends Base {
  readonly kind: 'arrive';
  readonly x: number;
  readonly y: number;
}

export interface ReverseRift extends Base {
  readonly kind: 'reverse';
  /** The portal he backs into. */
  readonly ax: number;
  readonly ay: number;
  /** Where he steps out, fixed when he vanishes. */
  bx: number;
  by: number;
  /** The way he faced going in (`dx,dy`), then the way the punch is thrown (`px,py`). */
  readonly dx: number;
  readonly dy: number;
  px: number;
  py: number;
  readonly targetId: string;
  phase: 'walk' | 'gone' | 'punch' | 'done';
}

export interface KickRift extends Base {
  readonly kind: 'kick';
  readonly target: string;
  readonly ax: number;
  readonly ay: number;
  readonly bx: number;
  readonly by: number;
  /** The launch direction out of the exit. */
  readonly dx: number;
  readonly dy: number;
  phase: 'through' | 'out';
}

export interface MirrorRift extends Base {
  readonly kind: 'mirror';
  /** The entrance, in front of him, facing `dx,dy`; the exit beside him. */
  readonly ax: number;
  readonly ay: number;
  readonly bx: number;
  readonly by: number;
  readonly dx: number;
  readonly dy: number;
  readonly widthM: number;
  leftS: number;
  /** Something has been sent back; it closes once nothing more has come for a moment. */
  used: boolean;
  quietS: number;
  /** Where the exit is aimed right now. */
  ex: number;
  ey: number;
}

export interface StormStrike {
  readonly move: RiftStrikeMove;
  /** Where the target stood when the portal opened: the blow lands there, wherever they are now. */
  readonly x: number;
  readonly y: number;
  /** The portal it comes out of. */
  readonly px: number;
  readonly py: number;
  readonly pz: number;
  /** When it lands, seconds into the ultimate, and the warning before that. */
  readonly atS: number;
  readonly warnS: number;
  done: boolean;
}

export interface StormRift extends Base {
  readonly kind: 'storm';
  readonly target: string;
  /** Blows started (their portals open), the last one or two of which are still in sight. */
  strikes: StormStrike[];
  next: number;
}

/** The small portal of a Doorway strike: the fist comes out of it at `x,y`, fixed when the attack began. */
export interface JabRift extends Base {
  readonly kind: 'jab';
  /** Where the fist lands, and the portal it comes out of. */
  readonly x: number;
  readonly y: number;
  readonly px: number;
  readonly py: number;
  /** Seconds into the attack when the fist arrives, and when the portal has closed. */
  readonly atS: number;
  readonly endS: number;
}

export type Rift = JabRift | ArriveRift | DropRift | HomeRift | ReverseRift | KickRift | MirrorRift | StormRift;

/** A copy of the list with every fighter it names run through `rename`: the server sends seats, each screen reads them back as its own fighters. */
export function renameRifts(list: readonly Rift[], rename: (id: string) => string): Rift[] {
  return list.map((r) => {
    const casterId = rename(r.casterId);
    if (r.kind === 'drop') return { ...r, casterId, target: r.target === null ? null : rename(r.target) };
    if (r.kind === 'reverse') return { ...r, casterId, targetId: rename(r.targetId) };
    if (r.kind === 'kick') return { ...r, casterId, target: rename(r.target) };
    if (r.kind === 'storm')
      return { ...r, casterId, target: rename(r.target), strikes: r.strikes.map((s) => ({ ...s })) };
    return { ...r, casterId };
  });
}

/** How long a blow's portal and limb stay after it lands. */
export const STRIKE_LINGER_S = 0.25;
/** How long before it lands a blow starts through its portals. */
export const STRIKE_THRUST_S = 0.1;

/**
 * How far through its portals an ultimate blow is, 0..1, `untilS` before it lands (negative after). His own limb going in and the same limb coming out
 * beside the target both follow this, so they are never out of step.
 */
export function strikeReach(untilS: number): number {
  if (untilS > STRIKE_THRUST_S) return 0;
  if (untilS > 0) return 1 - untilS / STRIKE_THRUST_S;
  return Math.max(0, Math.min(1, 1 - (-untilS - 0.08) / 0.15));
}
const DROP_CLOSE_S = 0.35;
/** A body this far into the floor portal has gone through it. */
export const DROP_SINK_M = 1.6;
const MIRROR_EXIT_ANGLE_RAD = Math.PI * 0.55;
const STORM_END_S = 0.45;
const ARRIVE_S = 0.45;
/** The attack id the Doorway strike's portal is filed under (it is a blow, not an ability). */
export const JAB_PORTAL_ID = 'rift-doorway';

const norm = (x: number, y: number): Vec2 => {
  const l = Math.hypot(x, y);
  return l < 1e-6 ? { x: 1, y: 0 } : { x: x / l, y: y / l };
};
const turn = (v: Vec2, a: number): Vec2 => ({
  x: v.x * Math.cos(a) - v.y * Math.sin(a),
  y: v.x * Math.sin(a) + v.y * Math.cos(a),
});

/** How far along a→b the segment crosses the mirror's entrance from in front, 0..1, or null. */
export function mirrorCrossing(m: MirrorRift, from: Vec2, to: Vec2): number | null {
  const a = (from.x - m.ax) * m.dx + (from.y - m.ay) * m.dy;
  const b = (to.x - m.ax) * m.dx + (to.y - m.ay) * m.dy;
  if (a < 0 || b > 0 || a === b) return null;
  const k = a / (a - b);
  const x = from.x + (to.x - from.x) * k - m.ax;
  const y = from.y + (to.y - from.y) * k - m.ay;
  return Math.abs(-x * m.dy + y * m.dx) <= m.widthM / 2 ? k : null;
}

export class RiftWorld {
  /** Everything under way. */
  list: Rift[] = [];
  /** An online screen: the server says where the portals are, so none is made or changed here. */
  remote = false;
  private readonly defs = new Map<string, AbilityDef>();
  private readonly hpWas = new Map<string, number>();
  private host: AbilityHost | null = null;

  constructor(
    private readonly nearest: (casterId: string, at: Vec2, rangeM: number, host: AbilityHost) => AbilityTarget | null,
    private readonly friendly: (f: AbilityTarget, casterId: string, host: AbilityHost) => boolean,
    private readonly hit: (
      host: AbilityHost,
      casterId: string,
      targetId: string,
      payload: AbilityPayload,
      dir: Vec2,
      hitFlash?: number,
      abilityId?: string,
      def?: AbilityDef,
    ) => boolean,
  ) {}

  private of<K extends Rift['kind']>(kind: K, casterId: string): Extract<Rift, { kind: K }> | null {
    return (this.list.find((r) => r.kind === kind && r.casterId === casterId) as Extract<Rift, { kind: K }>) ?? null;
  }

  jabOf(casterId: string): JabRift | null {
    return this.of('jab', casterId);
  }

  /** Open the Doorway strike's portal beside `spot`, on the side of it seen from `from`. The server's on an online screen. */
  openJab(casterId: string, from: Vec2, spot: Vec2, atS: number, endS: number): void {
    if (this.remote) return;
    this.closeJab(casterId);
    const dir = norm(spot.x - from.x, spot.y - from.y);
    const side = turn(dir, Math.PI * 0.6);
    this.list.push({
      kind: 'jab',
      casterId,
      abilityId: JAB_PORTAL_ID,
      t: 0,
      x: spot.x,
      y: spot.y,
      px: spot.x + side.x * 0.75,
      py: spot.y + side.y * 0.75,
      atS,
      endS,
    });
  }

  /** The attack was broken off: its portal shuts with it. */
  closeJab(casterId: string): void {
    if (this.remote) return;
    const jab = this.jabOf(casterId);
    if (jab) this.drop(jab);
  }

  homeOf(casterId: string): HomeRift | null {
    return this.of('home', casterId);
  }

  stormOf(casterId: string): StormRift | null {
    return this.of('storm', casterId);
  }

  reverseOf(casterId: string): ReverseRift | null {
    return this.of('reverse', casterId);
  }

  /** Is the caster still carrying one of these out (he may not act until it is done)? */
  driving(casterId: string): AbilityDef | null {
    const r = this.list.find(
      (x) =>
        x.casterId === casterId &&
        ((x.kind === 'reverse' && x.phase !== 'done') ||
          x.kind === 'storm' ||
          (x.kind === 'kick' && x.phase === 'through')),
    );
    return r ? (this.defs.get(r.abilityId) ?? null) : null;
  }

  /** Ability ids of this caster still being carried out (their cooldown waits). */
  runningIds(casterId: string): string[] {
    const out: string[] = [];
    for (const r of this.list) if (r.casterId === casterId && r.kind !== 'jab') out.push(r.abilityId);
    return out;
  }

  /** May the ultimate be set up: an enemy far enough off, and not too far. */
  stormRefused(casterId: string, def: AbilityDef, host: AbilityHost): boolean {
    const d = def.delivery;
    if (d.type !== 'riftStorm') return false;
    const foe = this.nearest(casterId, host.position(casterId), d.rangeM, host);
    if (!foe) return true;
    const at = host.position(casterId);
    return Math.hypot(foe.x - at.x, foe.y - at.y) < d.minM;
  }

  /** Step back to the personal portal; false when he has none. */
  useHome(casterId: string, host: AbilityHost): boolean {
    const home = this.homeOf(casterId);
    const def = home && this.defs.get(home.abilityId);
    if (!home || !def) return false;
    const from = host.position(casterId);
    const landed = host.teleport?.(casterId, { x: home.x, y: home.y }) ?? null;
    if (!landed) return false;
    this.drop(home);
    this.list.push({ kind: 'arrive', casterId, abilityId: home.abilityId, t: 0, x: landed.x, y: landed.y });
    this.fx(host, def, 'rift-out', 'rift-warp', from, 0.8);
    this.fx(host, def, 'rift-in', 'rift-close', landed, 0.9);
    return true;
  }

  /** Start one of the portal deliveries; false if `def` is not one. */
  release(casterId: string, def: AbilityDef, aim: Vec2, host: AbilityHost): boolean {
    const d = def.delivery;
    if (
      d.type !== 'riftDrop' &&
      d.type !== 'riftHome' &&
      d.type !== 'riftReverse' &&
      d.type !== 'riftKick' &&
      d.type !== 'riftMirror' &&
      d.type !== 'riftStorm'
    )
      return false;
    this.host = host;
    this.defs.set(def.id, def);
    if (this.remote) return true;
    const at = host.position(casterId);
    const dir = norm(aim.x - at.x, aim.y - at.y);
    const base = { casterId, abilityId: def.id, t: 0 };
    // One of each kind per caster: a new one takes the old one's place.
    for (const old of [...this.list]) if (old.casterId === casterId && old.abilityId === def.id) this.end(old);
    if (d.type === 'riftHome') {
      this.list.push({ ...base, kind: 'home', x: at.x, y: at.y, leftS: d.durationS, durationS: d.durationS });
      this.fx(host, def, 'rift-in', def.sfx.release, at, 0.9);
    } else if (d.type === 'riftDrop') {
      const foe = this.nearest(casterId, at, d.rangeM, host);
      const reach = Math.min(d.rangeM, Math.hypot(aim.x - at.x, aim.y - at.y));
      const spot = foe ?? { x: at.x + dir.x * reach, y: at.y + dir.y * reach };
      this.list.push({
        ...base,
        kind: 'drop',
        x: spot.x,
        y: spot.y,
        radiusM: d.radiusM,
        heightM: d.heightM,
        phase: 'open',
        target: null,
        loops: 0,
        z: 0,
      });
      this.fx(host, def, 'rift-warn', def.sfx.release, spot, d.radiusM);
    } else if (d.type === 'riftReverse') {
      const foe = this.nearest(casterId, at, d.rangeM, host);
      const face = foe ? norm(foe.x - at.x, foe.y - at.y) : dir;
      this.list.push({
        ...base,
        kind: 'reverse',
        ax: at.x - face.x * d.backM,
        ay: at.y - face.y * d.backM,
        bx: at.x,
        by: at.y,
        dx: face.x,
        dy: face.y,
        px: face.x,
        py: face.y,
        targetId: foe?.id ?? '',
        phase: 'walk',
      });
      this.hpWas.set(casterId, this.fighter(host, casterId)?.hp ?? 0);
      this.fx(host, def, 'rift-in', def.sfx.release, { x: at.x - face.x * d.backM, y: at.y - face.y * d.backM }, 1);
    } else if (d.type === 'riftKick') {
      this.kick(casterId, def, dir, host);
    } else if (d.type === 'riftMirror') {
      const side = turn(dir, MIRROR_EXIT_ANGLE_RAD);
      this.list.push({
        ...base,
        kind: 'mirror',
        ax: at.x + dir.x * d.aheadM,
        ay: at.y + dir.y * d.aheadM,
        bx: at.x + side.x * d.sideM,
        by: at.y + side.y * d.sideM,
        dx: dir.x,
        dy: dir.y,
        widthM: d.widthM,
        leftS: d.durationS,
        used: false,
        quietS: 0,
        ex: dir.x,
        ey: dir.y,
      });
      this.hpWas.set(casterId, this.fighter(host, casterId)?.hp ?? 0);
      this.fx(host, def, 'rift-in', def.sfx.release, { x: at.x + dir.x * d.aheadM, y: at.y + dir.y * d.aheadM }, 0.9);
    } else {
      const foe = this.nearest(casterId, at, d.rangeM, host);
      if (!foe) {
        this.fx(host, def, 'rift-out', 'rift-close', at, 0.8);
        return true;
      }
      this.list.push({ ...base, kind: 'storm', target: foe.id, strikes: [], next: 0 });
      this.fx(host, def, 'rift-in', def.sfx.release, at, 1.2);
    }
    return true;
  }

  /** The kick itself: it connects with whoever is in front and in reach, and sends them through. */
  private kick(casterId: string, def: AbilityDef, dir: Vec2, host: AbilityHost): void {
    const d = def.delivery;
    if (d.type !== 'riftKick') return;
    const at = host.position(casterId);
    const foe = host
      .fighters()
      .find(
        (f) =>
          !this.friendly(f, casterId, host) &&
          f.hittable &&
          !f.dodging &&
          Math.hypot(f.x - at.x, f.y - at.y) <= d.reachM + f.radiusM &&
          (f.x - at.x) * dir.x + (f.y - at.y) * dir.y > 0 &&
          Math.abs((f.x - at.x) * dir.y - (f.y - at.y) * dir.x) <= d.reachM * 0.55,
      );
    if (!foe || !this.hit(host, casterId, foe.id, def.payload, dir, def.look?.hitFlash, def.id, def)) return;
    // The exit: off to one side of where they stood (never back to it), wherever there is most room, aimed away from him.
    let best = { x: foe.x, y: foe.y };
    let bestScore = -1;
    for (const a of [Math.PI / 2, -Math.PI / 2, Math.PI * 0.75, -Math.PI * 0.75, 0]) {
      const u = turn(dir, a);
      const to = { x: foe.x + u.x * d.exitM, y: foe.y + u.y * d.exitM };
      const block = host.blocked(foe, to);
      const k = block === null ? 1 : Math.max(0, block - 0.15);
      const spot = { x: foe.x + u.x * d.exitM * k, y: foe.y + u.y * d.exitM * k };
      if (host.standable && !host.standable(spot)) continue;
      const score = Math.hypot(spot.x - at.x, spot.y - at.y);
      if (score > bestScore) {
        bestScore = score;
        best = spot;
      }
    }
    const away = norm(best.x - at.x, best.y - at.y);
    this.list.push({
      casterId,
      abilityId: def.id,
      t: 0,
      kind: 'kick',
      target: foe.id,
      ax: foe.x,
      ay: foe.y,
      bx: best.x,
      by: best.y,
      dx: away.x,
      dy: away.y,
      phase: 'through',
    });
    host.hold?.(foe.id, d.throughS + 0.05);
    host.veil?.(foe.id, true);
    this.fx(host, def, 'rift-in', 'rift-warp', foe, 1);
  }

  update(dtS: number, host: AbilityHost): void {
    this.host = host;
    for (const r of [...this.list]) {
      r.t += dtS;
      // An online screen only runs the clocks between the server's words.
      if (this.remote) {
        if (r.kind === 'home' || r.kind === 'mirror') r.leftS = Math.max(0, r.leftS - dtS);
        continue;
      }
      const def = this.defs.get(r.abilityId);
      const caster = this.fighter(host, r.casterId);
      if (r.kind === 'jab') {
        if (r.t >= r.endS || !caster || (caster.hp ?? 1) <= 0) this.drop(r);
        continue;
      }
      if (!def || !caster || (caster.hp ?? 1) <= 0) {
        this.end(r);
        continue;
      }
      if (r.kind === 'arrive') {
        if (r.t >= ARRIVE_S) this.end(r);
      } else if (r.kind === 'home') {
        r.leftS -= dtS;
        if (r.leftS <= 0) {
          this.fx(host, def, 'rift-out', 'rift-close', r, 0.8);
          this.end(r);
        }
      } else if (r.kind === 'drop') this.stepDrop(r, def, host);
      else if (r.kind === 'reverse') this.stepReverse(r, def, caster, host);
      else if (r.kind === 'kick') this.stepKick(r, def, host);
      else if (r.kind === 'mirror') this.stepMirror(r, dtS, def, caster, host);
      else this.stepStorm(r, def, caster, host);
    }
  }

  private stepDrop(r: DropRift, def: AbilityDef, host: AbilityHost): void {
    const d = def.delivery;
    if (d.type !== 'riftDrop') return;
    if (r.phase === 'open') {
      if (r.t < d.openS) return;
      // Only someone still standing on the floor portal falls in: walking or dodging off it in time is the way out.
      const caught = host
        .fighters()
        .find(
          (f) =>
            !this.friendly(f, r.casterId, host) &&
            f.hittable &&
            !f.dodging &&
            Math.hypot(f.x - r.x, f.y - r.y) <= d.radiusM,
        );
      r.t = 0;
      if (!caught) {
        r.phase = 'close';
        return;
      }
      r.phase = 'fall';
      r.target = caught.id;
      this.fx(host, def, 'rift-in', 'rift-warp', r, d.radiusM);
      return;
    }
    if (r.phase === 'close') {
      if (r.t >= DROP_CLOSE_S) this.end(r);
      return;
    }
    const target = r.target ? this.fighter(host, r.target) : undefined;
    if (!target?.hittable) {
      this.end(r);
      return;
    }
    host.hold?.(target.id, 0.2);
    const pull = { x: (r.x - target.x) * 12, y: (r.y - target.y) * 12 };
    const span = d.heightM + DROP_SINK_M;
    if (r.loops < d.loops) {
      // Falling ever faster from the overhead portal into the one in the floor.
      const u = Math.min(1, r.t / d.loopS);
      r.z = d.heightM - span * u * u;
      host.drive(target.id, pull, r.z);
      if (u < 1) return;
      r.t = 0;
      r.loops++;
      this.hit(host, r.casterId, target.id, def.payload, { x: 0, y: 0 }, def.look?.hitFlash, def.id, def);
      this.fx(host, def, 'rift-through', 'rift-warp', r, d.radiusM);
      return;
    }
    // The floor portal has shut: one last fall from above, onto solid ground.
    const u = Math.min(1, r.t / d.loopS);
    r.z = d.heightM * (1 - u * u);
    host.drive(target.id, pull, r.z);
    if (u < 1) return;
    host.drive(target.id, null, 0);
    r.target = null;
    this.hit(host, r.casterId, target.id, d.landing, { x: 0, y: 1 }, def.look?.hitFlash, def.id, def);
    this.fx(host, def, def.sfx.impact, def.sfx.impact, r, 1.2);
    r.t = 0;
    r.phase = 'close';
  }

  private stepReverse(r: ReverseRift, def: AbilityDef, caster: AbilityTarget, host: AbilityHost): void {
    const d = def.delivery;
    if (d.type !== 'riftReverse') return;
    if (r.phase === 'walk') {
      if (this.struck(caster)) {
        this.end(r);
        return;
      }
      // Backing in, still facing where the fight is.
      const speed = (d.backM + 0.5) / d.walkS;
      host.drive(r.casterId, { x: -r.dx * speed, y: -r.dy * speed }, 0);
      host.face?.(r.casterId, { x: r.dx, y: r.dy });
      if (r.t < d.walkS) return;
      host.drive(r.casterId, null, 0);
      host.veil?.(r.casterId, true);
      // The exit opens behind the opponent as they stand now; where they go after this is up to them.
      const foe = this.fighter(host, r.targetId);
      const back = foe?.facing ? norm(foe.facing.x, foe.facing.y) : { x: r.dx, y: r.dy };
      const at = foe ?? { x: r.ax + r.dx * 3, y: r.ay + r.dy * 3 };
      r.bx = at.x - back.x * d.behindM;
      r.by = at.y - back.y * d.behindM;
      r.px = back.x;
      r.py = back.y;
      r.phase = 'gone';
      r.t = 0;
      this.fx(host, def, 'rift-warn', def.sfx.release, { x: r.bx, y: r.by }, 1);
      return;
    }
    if (r.phase === 'gone') {
      if (r.t < d.hiddenS) return;
      const landed = host.teleport?.(r.casterId, { x: r.bx, y: r.by }) ?? null;
      host.veil?.(r.casterId, false);
      if (landed) {
        r.bx = landed.x;
        r.by = landed.y;
      }
      host.face?.(r.casterId, { x: r.px, y: r.py });
      r.phase = 'punch';
      r.t = 0;
      this.fx(host, def, 'rift-out', 'rift-warp', { x: r.bx, y: r.by }, 1);
      return;
    }
    if (r.phase === 'punch') {
      if (this.struck(caster)) {
        this.end(r);
        return;
      }
      host.face?.(r.casterId, { x: r.px, y: r.py });
      if (r.t < d.windupS) return;
      r.phase = 'done';
      r.t = 0;
      const at = host.position(r.casterId);
      for (const f of host.fighters()) {
        if (this.friendly(f, r.casterId, host) || !f.hittable || f.dodging) continue;
        const dist = Math.hypot(f.x - at.x, f.y - at.y);
        if (dist > d.reachM + f.radiusM) continue;
        if (dist > 0.4 && (f.x - at.x) * r.px + (f.y - at.y) * r.py <= 0) continue;
        if (this.hit(host, r.casterId, f.id, def.payload, { x: r.px, y: r.py }, def.look?.hitFlash, def.id, def))
          this.fx(host, def, def.sfx.impact, def.sfx.impact, f, 0.9);
        break;
      }
      return;
    }
    if (r.t >= DROP_CLOSE_S) this.end(r);
  }

  private stepKick(r: KickRift, def: AbilityDef, host: AbilityHost): void {
    const d = def.delivery;
    if (d.type !== 'riftKick') return;
    if (r.phase === 'through') {
      if (r.t < d.throughS) return;
      r.phase = 'out';
      r.t = 0;
      host.veil?.(r.target, false);
      host.hold?.(r.target, 0);
      host.teleport?.(r.target, { x: r.bx, y: r.by });
      this.hit(host, r.casterId, r.target, d.launch, { x: r.dx, y: r.dy }, def.look?.hitFlash, def.id, def);
      this.fx(host, def, 'rift-out', def.sfx.impact, { x: r.bx, y: r.by }, 1.1);
    } else if (r.t >= DROP_CLOSE_S) this.end(r);
  }

  private stepMirror(r: MirrorRift, dtS: number, def: AbilityDef, caster: AbilityTarget, host: AbilityHost): void {
    const d = def.delivery;
    if (d.type !== 'riftMirror') return;
    r.leftS -= dtS;
    r.quietS += dtS;
    const foe = this.nearest(r.casterId, { x: r.bx, y: r.by }, Number.POSITIVE_INFINITY, host);
    if (foe) {
      const aim = norm(foe.x - r.bx, foe.y - r.by);
      r.ex = aim.x;
      r.ey = aim.y;
    }
    if (this.struck(caster) || r.leftS <= 0 || (r.used && r.quietS >= d.quietS)) {
      this.fx(host, def, 'rift-out', 'rift-close', { x: r.ax, y: r.ay }, 0.8);
      this.end(r);
    }
  }

  private stepStorm(r: StormRift, def: AbilityDef, caster: AbilityTarget, host: AbilityHost): void {
    const d = def.delivery;
    if (d.type !== 'riftStorm') return;
    // Reaching him and breaking his stance is the answer to it: a flinch, stun or knockdown shuts every portal.
    if (caster.canAct === false) {
      this.fx(host, def, 'rift-out', 'rift-close', caster, 1.2);
      this.end(r);
      return;
    }
    const all = d.strikes.length;
    while (r.next <= all) {
      const spec = r.next < all ? d.strikes[r.next]! : d.finish;
      if (r.t < spec.atS - spec.warnS) break;
      r.next++;
      const foe = this.fighter(host, r.target);
      if (!foe?.hittable) continue;
      // The portal's place is fixed now, from where the target is now: it never follows them afterwards.
      const toCaster = norm(caster.x - foe.x, caster.y - foe.y);
      const from = turn(toCaster, spec.angleRad);
      const out = spec.move === 'slam' ? 0 : d.portalM;
      const strike: StormStrike = {
        move: spec.move,
        x: foe.x,
        y: foe.y,
        px: foe.x + from.x * out,
        py: foe.y + from.y * out,
        pz: spec.heightM,
        atS: spec.atS,
        warnS: spec.warnS,
        done: false,
      };
      r.strikes.push(strike);
      this.fx(host, def, 'rift-warn', def.sfx.release, strike, spec.reachM);
    }
    for (const s of r.strikes) {
      if (s.done || r.t < s.atS) continue;
      s.done = true;
      const slam = s.move === 'slam';
      const spec = slam ? d.finish : d.strikes.find((x) => x.atS === s.atS)!;
      let landed = false;
      for (const f of host.fighters()) {
        if (this.friendly(f, r.casterId, host) || !f.hittable || f.dodging) continue;
        if (Math.hypot(f.x - s.x, f.y - s.y) > spec.reachM) continue;
        const dir = slam ? norm(f.x - caster.x, f.y - caster.y) : norm(s.x - s.px, s.y - s.py);
        landed = this.hit(host, r.casterId, f.id, spec.payload, dir, def.look?.hitFlash, def.id, def) || landed;
      }
      if (slam) this.fx(host, def, 'rift-shockwave', 'rift-shockwave', s, spec.reachM * 2.2);
      else if (landed) this.fx(host, def, 'rift-through', def.sfx.impact, s, 0.5);
    }
    const linger = r.strikes.filter((s) => r.t < s.atS + STRIKE_LINGER_S);
    if (linger.length !== r.strikes.length) r.strikes = linger;
    if (r.t >= d.finish.atS + STORM_END_S) {
      this.fx(host, def, 'rift-out', 'rift-close', caster, 1);
      this.end(r);
    }
  }

  /**
   * A shot about to fly from `from` to `to`: an enemy's mirror in the way takes it and sends the same shot, now the mirror owner's, out of the exit
   * toward its nearest enemy. True when it was taken. One shot in, one shot out.
   */
  reflectShot(p: Projectile, from: Vec2, to: Vec2, host: AbilityHost): boolean {
    for (const m of this.list) {
      if (m.kind !== 'mirror' || p.mirrored === m.casterId) continue;
      const shooter = this.fighter(host, p.casterId);
      if (!shooter || this.friendly(shooter, m.casterId, host)) continue;
      if (mirrorCrossing(m, from, to) === null) continue;
      m.used = true;
      m.quietS = 0;
      p.casterId = m.casterId;
      p.mirrored = m.casterId;
      p.x = m.bx;
      p.y = m.by;
      p.dir = { x: m.ex, y: m.ey };
      p.travelledM = 0;
      p.back = false;
      delete p.clip;
      delete p.arcPerM;
      const def = this.defs.get(m.abilityId);
      if (def) this.fx(host, def, 'rift-through', 'rift-warp', { x: m.bx, y: m.by }, 0.5);
      return true;
    }
    return false;
  }

  /**
   * A beam that reaches an enemy's mirror stops at it and pours out of the exit instead: `b.to` is cut to the entrance and `b.bounce` is the second
   * stretch, which hurts for the mirror's owner. The mirror then lasts up to its full time from the first touch.
   */
  reflectBeam(b: Beam, lengthM: number, host: AbilityHost): void {
    delete b.bounce;
    for (const m of this.list) {
      if (m.kind !== 'mirror') continue;
      const shooter = this.fighter(host, b.casterId);
      if (!shooter || this.friendly(shooter, m.casterId, host)) continue;
      const k = mirrorCrossing(m, b.from, b.to);
      if (k === null) continue;
      b.to = { x: b.from.x + (b.to.x - b.from.x) * k, y: b.from.y + (b.to.y - b.from.y) * k };
      const def = this.defs.get(m.abilityId);
      if (!m.used && def?.delivery.type === 'riftMirror') m.leftS = def.delivery.durationS;
      m.used = true;
      m.quietS = 0;
      const from = { x: m.bx, y: m.by };
      const far = { x: m.bx + m.ex * lengthM, y: m.by + m.ey * lengthM };
      const block = host.blocked(from, far, false);
      const end = block === null ? far : { x: from.x + m.ex * lengthM * block, y: from.y + m.ey * lengthM * block };
      b.bounce = { casterId: m.casterId, from, to: end };
      return;
    }
  }

  /** The caster was interrupted: what still depends on him shuts. The personal portal and a fall already under way carry on. */
  cancel(casterId: string): void {
    for (const r of [...this.list])
      if (r.casterId === casterId && (r.kind === 'reverse' || r.kind === 'storm' || r.kind === 'mirror')) this.end(r);
  }

  /** The caster is down or gone: everything of his shuts, and anyone held by it is let go. */
  clearOf(casterId: string): void {
    for (const r of [...this.list]) if (r.casterId === casterId) this.end(r);
  }

  private end(r: Rift): void {
    const h = this.host;
    if (h && !this.remote) {
      if (r.kind === 'drop' && r.target) {
        h.drive(r.target, null, 0);
        h.hold?.(r.target, 0);
      }
      if (r.kind === 'kick' && r.phase === 'through') {
        h.veil?.(r.target, false);
        h.hold?.(r.target, 0);
      }
      if (r.kind === 'reverse') {
        if (r.phase === 'walk') h.drive(r.casterId, null, 0);
        h.veil?.(r.casterId, false);
      }
    }
    this.drop(r);
  }

  private drop(r: Rift): void {
    const i = this.list.indexOf(r);
    if (i >= 0) this.list.splice(i, 1);
  }

  private fighter(host: AbilityHost, id: string): AbilityTarget | undefined {
    return host.fighters().find((f) => f.id === id);
  }

  /** Has he been hit out of it since the last step (hurt and unable to act)? Dodging on his own does not count. */
  private struck(caster: AbilityTarget): boolean {
    const was = this.hpWas.get(caster.id) ?? 0;
    const now = caster.hp ?? 0;
    this.hpWas.set(caster.id, now);
    return now < was && caster.canAct === false;
  }

  private fx(host: AbilityHost, def: AbilityDef, vfx: string, sfx: string, at: Vec2, radiusM: number): void {
    host.emit({ kind: 'impact', ability: def.id, look: def.look, vfx, sfx, x: at.x, y: at.y, radiusM });
  }
}
