import type { AbilityDef, AbilityPayload } from './ability-def';
import type { AbilityHost, AbilityTarget, Beam, Projectile } from './ability-world';
import { onFloor } from './beast-arrival';

type Vec2 = { x: number; y: number };

/**
 * Riftwalker's portals (TD-383, TD-390): Rift Emergence, Dimensional Return, Reverse Dimension, Dimensional Kick, Dimensional Reflect and the Infinite
 * Drop ultimate. Each effect under way is one plain record, so the server can send the list as it stands and every screen draws the same portals
 * at the same moment (`remote`). Nothing here rolls a die.
 */
interface Base {
  readonly casterId: string;
  readonly abilityId: string;
  /** Seconds since the current phase began. */
  t: number;
}

/** A pair of portals, floor and overhead, at one spot: it warns, takes every enemy standing on it (and any who step in while it runs), loops them through ever faster and slams them down. */
export interface DropRift extends Base {
  readonly kind: 'drop';
  readonly x: number;
  readonly y: number;
  readonly radiusM: number;
  readonly heightM: number;
  /** How many loops there are, and how fast the first and last go (loops a second): kept here so every screen can draw the fall itself. */
  readonly of: number;
  readonly firstLoopsPerS: number;
  readonly lastLoopsPerS: number;
  phase: 'open' | 'sink' | 'fall' | 'slam' | 'close';
  /** Everyone falling, in the order they were taken. */
  targets: string[];
  /** Completed trips through the pair. */
  loops: number;
  /** The falling bodies' height off the floor (negative: part way into the floor portal). */
  z: number;
}

/** Rift Emergence: the portal at his feet, the exit being steered, and coming out of it. */
export interface EmergeRift extends Base {
  readonly kind: 'emerge';
  /** The entrance, under where he stood. */
  readonly ax: number;
  readonly ay: number;
  /** Where the player is steering to, and the nearest place he can really come out (the portal that is shown). */
  cx: number;
  cy: number;
  bx: number;
  by: number;
  /** How long the fall into the entrance and the time inside last, kept here so every screen can draw them. */
  readonly enterS: number;
  readonly durationS: number;
  phase: 'enter' | 'inside' | 'rise' | 'strike' | 'air';
  blow: 'uppercut' | 'punch';
  /** The way his blow goes. */
  dx: number;
  dy: number;
  struck: boolean;
  /** Whoever the uppercut threw up, and how high they are. */
  launched: string[];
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

export type Rift = JabRift | ArriveRift | DropRift | EmergeRift | HomeRift | ReverseRift | KickRift | MirrorRift;

/** A copy of the list with every fighter it names run through `rename`: the server sends seats, each screen reads them back as its own fighters. */
export function renameRifts(list: readonly Rift[], rename: (id: string) => string): Rift[] {
  return list.map((r) => {
    const casterId = rename(r.casterId);
    if (r.kind === 'drop') return { ...r, casterId, targets: r.targets.map(rename) };
    if (r.kind === 'reverse') return { ...r, casterId, targetId: rename(r.targetId) };
    if (r.kind === 'kick') return { ...r, casterId, target: rename(r.target) };
    if (r.kind === 'emerge') return { ...r, casterId, launched: r.launched.map(rename) };
    return { ...r, casterId };
  });
}

const DROP_CLOSE_S = 0.35;
/** A body this far into the floor portal has gone through it. */
export const DROP_SINK_M = 1.6;
const MIRROR_EXIT_ANGLE_RAD = Math.PI * 0.55;
/** The last plunge onto the shut floor, after the eighth loop. */
const DROP_SLAM_S = 0.1;
/** Rift Emergence: the exit shows to everyone this long before he is out of it, the blow lands this far into coming out, and the pose lasts this long. */
export const EMERGE_RISE_S = 0.18;
export const EMERGE_HIT_S = 0.12;
export const EMERGE_STRIKE_S = 0.4;
/** The exit portal keeps this far in from the edge of the floor. */
const EMERGE_MARGIN_M = 0.55;
/** A foe this far round from where they face (cosine) has the exit behind them. */
const BEHIND_COS = -0.4;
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

/** How far the floor portal's rim reaches past the head and feet of the body it opens under. */
const DROP_RIM_M = 0.25;

type DropTiming = Pick<DropRift, 'heightM' | 'firstLoopsPerS' | 'lastLoopsPerS' | 'of'>;

/** Seconds to sink from standing into the floor portal, reaching the first loop's speed as they go under. */
export const dropSinkS = (r: DropTiming): number => (2 * DROP_SINK_M) / (r.firstLoopsPerS * (r.heightM + DROP_SINK_M));

/** Loops fallen (whole and part) `t` seconds into the loop: the speed rises evenly from the first loop's to the last's. */
export function dropLoopsAt(r: DropTiming, t: number): number {
  const accel = (r.lastLoopsPerS ** 2 - r.firstLoopsPerS ** 2) / (2 * r.of);
  const all = (2 * r.of) / (r.firstLoopsPerS + r.lastLoopsPerS);
  const s = Math.min(t, all);
  return r.firstLoopsPerS * s + (accel * s * s) / 2;
}

/** The body's height `r.t` seconds into its current phase. */
function dropHeight(r: DropRift): number {
  const span = r.heightM + DROP_SINK_M;
  if (r.phase === 'sink') return -DROP_SINK_M * Math.min(1, r.t / dropSinkS(r)) ** 2;
  if (r.phase === 'fall') {
    const p = dropLoopsAt(r, r.t);
    return p >= r.of ? -DROP_SINK_M : r.heightM - span * (p - Math.floor(p));
  }
  return r.heightM * Math.max(0, 1 - r.t / DROP_SLAM_S);
}

/** How deep Rift Emergence takes him: far enough that nothing of him shows above the floor. */
export const EMERGE_SINK_M = 2.1;

/** Seconds since he began to come up out of the exit (the warning and the drive up to his blow), or -1 when he is not coming out. */
function comingOutS(r: Pick<EmergeRift, 'phase' | 't'>): number {
  if (r.phase === 'rise') return r.t;
  return r.phase === 'strike' ? EMERGE_RISE_S + r.t : -1;
}

/** Where Rift Emergence's caster is against the floor: sinking into the entrance, or rising out of the exit. */
export function emergeHeight(r: Pick<EmergeRift, 'phase' | 't' | 'enterS'>): number {
  if (r.phase === 'enter') return -EMERGE_SINK_M * Math.min(1, Math.max(0, (r.t / r.enterS - 0.3) / 0.7)) ** 1.6;
  const up = comingOutS(r);
  if (up < 0) return 0;
  const u = Math.min(1, up / (EMERGE_RISE_S + EMERGE_HIT_S));
  return u >= 1 ? 0 : -EMERGE_SINK_M * (1 - u) ** 1.5;
}

/** How solid he and the exit are as he comes out, faint at first and whole once he is out. */
export function emergeFade(r: Pick<EmergeRift, 'phase' | 't'>): number {
  const up = comingOutS(r);
  if (up < 0) return 1;
  const k = Math.min(1, up / (EMERGE_RISE_S + EMERGE_HIT_S + 0.05));
  return 0.35 + 0.65 * k * k * (3 - 2 * k);
}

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

  emergeOf(casterId: string): EmergeRift | null {
    return this.of('emerge', casterId);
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
          (x.kind === 'emerge' && x.phase !== 'air') ||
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

  /** May the ultimate be opened: an enemy near enough to open it under. */
  dropRefused(casterId: string, def: AbilityDef, host: AbilityHost): boolean {
    const d = def.delivery;
    if (d.type !== 'riftDrop' || def.slot !== 'ult') return false;
    return !this.nearest(casterId, host.position(casterId), d.rangeM, host);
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
      d.type !== 'riftEmerge'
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
      // Under the middle of a body that is down, and wide enough to take all of it (owner, 26/12/2026).
      const spot = foe ? (foe.lyingAt ?? foe) : { x: at.x + dir.x * reach, y: at.y + dir.y * reach };
      const radiusM = Math.max(d.radiusM, (foe?.bodyHalfM ?? 0) + DROP_RIM_M);
      this.list.push({
        ...base,
        kind: 'drop',
        x: spot.x,
        y: spot.y,
        radiusM,
        heightM: d.heightM,
        of: d.loops,
        firstLoopsPerS: d.firstLoopsPerS,
        lastLoopsPerS: d.lastLoopsPerS,
        phase: 'open',
        targets: [],
        loops: 0,
        z: 0,
      });
      this.fx(host, def, 'rift-warn', def.sfx.release, spot, radiusM);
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
      this.list.push({
        ...base,
        kind: 'emerge',
        ax: at.x,
        ay: at.y,
        cx: at.x,
        cy: at.y,
        bx: at.x,
        by: at.y,
        enterS: d.enterS,
        durationS: d.durationS,
        phase: 'enter',
        blow: 'uppercut',
        dx: dir.x,
        dy: dir.y,
        struck: false,
        launched: [],
        z: 0,
      });
      host.shelter?.(casterId, true);
      this.fx(host, def, 'rift-in', def.sfx.release, at, 1);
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
        if (r.kind === 'drop' && r.targets.length > 0) r.z = dropHeight(r);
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
      else this.stepEmerge(r, dtS, def, caster, host);
    }
  }

  /** Every enemy standing on the floor portal who is not already falling. */
  private onPortal(r: DropRift, radiusM: number, host: AbilityHost): AbilityTarget[] {
    return host
      .fighters()
      .filter(
        (f) =>
          !this.friendly(f, r.casterId, host) &&
          f.hittable &&
          !f.dodging &&
          !r.targets.includes(f.id) &&
          Math.hypot((f.lyingAt ?? f).x - r.x, (f.lyingAt ?? f).y - r.y) <= radiusM,
      );
  }

  private stepDrop(r: DropRift, def: AbilityDef, host: AbilityHost): void {
    const d = def.delivery;
    if (d.type !== 'riftDrop') return;
    if (r.phase === 'open') {
      if (r.t < d.openS) return;
      // Only those still standing on the floor portal fall in: walking or dodging off it in time is the way out.
      const caught = this.onPortal(r, r.radiusM, host);
      r.t = 0;
      if (caught.length === 0) {
        r.phase = 'close';
        return;
      }
      r.phase = 'sink';
      r.targets = caught.map((f) => f.id);
      this.fx(host, def, 'rift-in', 'rift-warp', r, r.radiusM);
      return;
    }
    if (r.phase === 'close') {
      if (r.t >= DROP_CLOSE_S) this.end(r);
      return;
    }
    r.targets = r.targets.filter((id) => this.fighter(host, id)?.hittable);
    if (r.targets.length === 0) {
      this.end(r);
      return;
    }
    // While the pair is open, stepping between the portals means falling with the rest, for the loops that are left.
    if (r.phase !== 'slam') {
      const late = this.onPortal(r, r.radiusM, host);
      if (late.length > 0) {
        r.targets = [...r.targets, ...late.map((f) => f.id)];
        this.fx(host, def, 'rift-in', 'rift-warp', r, r.radiusM);
      }
    }
    if (r.phase === 'sink' && r.t >= dropSinkS(r)) {
      r.t -= dropSinkS(r);
      r.phase = 'fall';
    }
    if (r.phase === 'fall') {
      const done = Math.min(r.of, Math.floor(dropLoopsAt(r, r.t) + 1e-9));
      while (r.loops < done) {
        r.loops++;
        for (const id of r.targets)
          this.hit(host, r.casterId, id, def.payload, { x: 0, y: 0 }, def.look?.hitFlash, def.id, def);
        this.fx(host, def, 'rift-through', 'rift-warp', r, r.radiusM * (1 + (r.loops / r.of) * 0.9));
      }
      if (r.loops >= r.of) {
        // The eighth loop is done: the floor portal shuts and there is ground under them again.
        r.t = 0;
        r.phase = 'slam';
      }
    }
    r.z = dropHeight(r);
    for (const [i, id] of r.targets.entries()) {
      const target = this.fighter(host, id);
      if (!target) continue;
      host.hold?.(id, 0.2);
      // Drawn gently to the middle of the portal as they go under; several fall side by side rather than through each other.
      const a = (i / r.targets.length) * Math.PI * 2;
      const spread = r.targets.length > 1 ? r.radiusM * 0.5 : 0;
      const middle = target.lyingAt ?? target; // a body lying down goes in by its middle, not its feet
      const pull = { x: (r.x + Math.cos(a) * spread - middle.x) * 8, y: (r.y + Math.sin(a) * spread - middle.y) * 8 };
      host.drive(id, pull, r.z);
    }
    if (r.phase !== 'slam' || r.t < DROP_SLAM_S) return;
    const fallen = r.targets;
    r.targets = [];
    const at = host.position(r.casterId);
    for (const id of fallen) {
      host.drive(id, null, 0);
      this.hit(host, r.casterId, id, d.landing, norm(r.x - at.x, r.y - at.y), def.look?.hitFlash, def.id, def);
    }
    this.fx(host, def, 'rift-shockwave', 'rift-shockwave', r, 2.6);
    this.fx(host, def, def.sfx.impact, def.sfx.impact, r, 1.4);
    r.t = 0;
    r.phase = 'close';
  }

  /**
   * The nearest place to `p` he can come out: on the floor, out of the walls, beside anything heavy or unbreakable, and under furniture only if every
   * piece there is weak enough to punch through. Null when there is nowhere near.
   */
  exitSpot(p: Vec2, host: AbilityHost): Vec2 | null {
    for (let ring = 0; ring <= 14; ring++) {
      const steps = ring === 0 ? 1 : 16;
      for (let k = 0; k < steps; k++) {
        const a = (k / steps) * Math.PI * 2;
        const q = { x: p.x + Math.cos(a) * ring * 0.2, y: p.y + Math.sin(a) * ring * 0.2 };
        if (host.bounds && !onFloor(host.bounds(), q, EMERGE_MARGIN_M)) continue;
        if (host.standable && !host.standable(q, false)) continue;
        const under = host.furnitureAt?.(q) ?? 'none';
        if (under === 'solid' || (under === 'none' && host.standable && !host.standable(q, true))) continue;
        return q;
      }
    }
    return null;
  }

  private stepEmerge(r: EmergeRift, dtS: number, def: AbilityDef, caster: AbilityTarget, host: AbilityHost): void {
    const d = def.delivery;
    if (d.type !== 'riftEmerge') return;
    if (r.phase === 'enter') {
      host.drive(r.casterId, { x: 0, y: 0 }, emergeHeight(r));
      if (r.t < d.enterS) return;
      r.phase = 'inside';
      r.t = 0;
      host.drive(r.casterId, null, 0);
      this.fx(host, def, 'rift-out', 'rift-close', { x: r.ax, y: r.ay }, 0.8);
      return;
    }
    if (r.phase === 'inside') {
      this.steerExit(r, dtS, d.portalMps, host);
      if (r.t < d.durationS - 1e-9) return;
      r.phase = 'rise';
      r.t = 0;
      const to = { x: r.bx, y: r.by };
      // Weak furniture over the exit takes the blow from underneath.
      host.punchFurniture?.(to, { x: r.dx, y: r.dy }, r.casterId, def.payload.damage);
      this.fx(host, def, 'rift-warn', 'rift-charge', to, d.reachM);
      return;
    }
    if (r.phase === 'rise') {
      if (r.t < EMERGE_RISE_S) {
        const near = this.emergeTarget(r, d.reachM, host);
        if (near) host.face?.(r.casterId, norm(near.x - r.bx, near.y - r.by));
        host.drive(r.casterId, { x: 0, y: 0 }, emergeHeight(r));
        return;
      }
      const to = { x: r.bx, y: r.by };
      const foe = this.emergeTarget(r, d.reachM, host);
      host.teleport?.(r.casterId, to);
      host.shelter?.(r.casterId, false);
      r.blow = 'uppercut';
      if (foe) {
        const gap = Math.hypot(to.x - foe.x, to.y - foe.y);
        const faces = foe.facing ? norm(foe.facing.x, foe.facing.y) : null;
        if (faces && gap > 0.35 && ((to.x - foe.x) * faces.x + (to.y - foe.y) * faces.y) / gap < BEHIND_COS)
          r.blow = 'punch';
        const here = host.position(r.casterId);
        const way = norm(foe.x - here.x, foe.y - here.y);
        r.dx = way.x;
        r.dy = way.y;
      }
      host.face?.(r.casterId, { x: r.dx, y: r.dy });
      r.phase = 'strike';
      r.t = 0;
      host.drive(r.casterId, { x: 0, y: 0 }, emergeHeight(r));
      this.fx(host, def, 'rift-out', 'rift-warp', to, 1.2);
      return;
    }
    if (r.phase === 'strike') {
      host.face?.(r.casterId, { x: r.dx, y: r.dy });
      // Up out of the floor behind the blow, and then he has his feet again.
      if (r.t < EMERGE_HIT_S) host.drive(r.casterId, { x: 0, y: 0 }, emergeHeight(r));
      else if (!r.struck) host.drive(r.casterId, null, 0);
      if (!r.struck && r.t >= EMERGE_HIT_S) {
        r.struck = true;
        this.strikeOut(r, def, caster, host);
      }
      this.stepLaunched(r, d.liftM, d.liftS, host);
      if (r.t >= EMERGE_STRIKE_S) {
        r.phase = 'air';
        r.t = 0;
      }
      return;
    }
    this.stepLaunched(r, d.liftM, d.liftS, host);
  }

  private steerExit(r: EmergeRift, dtS: number, speedMps: number, host: AbilityHost): void {
    const input = host.moveInput?.(r.casterId);
    const push = input ? Math.hypot(input.x, input.y) : 0;
    if (!input || push < 0.05) return;
    const step = (Math.min(1, push) * speedMps * dtS) / push;
    const floor = host.bounds?.();
    const fits = (p: Vec2) => !floor || onFloor(floor, p, EMERGE_MARGIN_M);
    const to = { x: r.cx + input.x * step, y: r.cy + input.y * step };
    // Along the edge of the floor the portal slides rather than sticks.
    const next = [to, { x: to.x, y: r.cy }, { x: r.cx, y: to.y }].find(fits);
    if (!next) return;
    r.cx = next.x;
    r.cy = next.y;
    const spot = this.exitSpot(next, host);
    if (!spot) return;
    r.bx = spot.x;
    r.by = spot.y;
  }

  private emergeTarget(r: EmergeRift, reachM: number, host: AbilityHost): AbilityTarget | null {
    let best: AbilityTarget | null = null;
    let bestD = Number.POSITIVE_INFINITY;
    for (const f of host.fighters()) {
      if (this.friendly(f, r.casterId, host) || !f.hittable) continue;
      const gap = Math.hypot(f.x - r.bx, f.y - r.by);
      if (gap <= reachM + f.radiusM && gap < bestD) {
        best = f;
        bestD = gap;
      }
    }
    return best;
  }

  /** The blow itself, measured round the exit portal the player chose. */
  private strikeOut(r: EmergeRift, def: AbilityDef, caster: AbilityTarget, host: AbilityHost): void {
    const d = def.delivery;
    if (d.type !== 'riftEmerge') return;
    const payload = r.blow === 'punch' ? d.punch : def.payload;
    for (const f of host.fighters()) {
      if (this.friendly(f, r.casterId, host) || !f.hittable || f.dodging) continue;
      if (Math.hypot(f.x - r.bx, f.y - r.by) > d.reachM + f.radiusM) continue;
      const dir = norm(f.x - caster.x, f.y - caster.y);
      if (!this.hit(host, r.casterId, f.id, payload, dir, def.look?.hitFlash, def.id, def)) continue;
      this.fx(host, def, def.sfx.impact, def.sfx.impact, f, 1.1);
      if (r.blow === 'uppercut') {
        r.launched.push(f.id);
        host.hold?.(f.id, d.liftS + 0.1);
      }
    }
  }

  /** Whoever the uppercut threw up rises and falls back. */
  private stepLaunched(r: EmergeRift, liftM: number, liftS: number, host: AbilityHost): void {
    if (!r.struck) return;
    const u = Math.min(1, Math.max(0, r.t + (r.phase === 'air' ? EMERGE_STRIKE_S : 0) - EMERGE_HIT_S) / liftS);
    r.z = liftM * 4 * u * (1 - u);
    for (const id of r.launched) host.drive(id, u >= 1 ? null : { x: 0, y: 0 }, u >= 1 ? 0 : r.z);
    if (u >= 1) r.launched = [];
    if (r.phase === 'air' && r.launched.length === 0) this.drop(r);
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
      if (r.casterId === casterId && (r.kind === 'reverse' || r.kind === 'mirror')) this.end(r);
  }

  /** The caster is down or gone: everything of his shuts, and anyone held by it is let go. */
  clearOf(casterId: string): void {
    for (const r of [...this.list]) if (r.casterId === casterId) this.end(r);
  }

  private end(r: Rift): void {
    const h = this.host;
    if (h && !this.remote) {
      if (r.kind === 'drop')
        for (const id of r.targets) {
          h.drive(id, null, 0);
          h.hold?.(id, 0);
        }
      if (r.kind === 'kick' && r.phase === 'through') {
        h.veil?.(r.target, false);
        h.hold?.(r.target, 0);
      }
      if (r.kind === 'emerge') {
        if (r.phase === 'enter' || r.phase === 'inside' || r.phase === 'rise') {
          h.drive(r.casterId, null, 0);
          h.shelter?.(r.casterId, false);
        }
        for (const id of r.launched) {
          h.drive(id, null, 0);
          h.hold?.(id, 0);
        }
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
