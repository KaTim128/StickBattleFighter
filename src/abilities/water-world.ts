import type {
  AbilityDef,
  AbilityPayload,
  BeamDelivery,
  PillarsDelivery,
  SurfDelivery,
  TideDelivery,
} from './ability-def';
import type { AbilityHost, AbilityTarget, Vec2 } from './ability-world';

/**
 * Aquaris's water (owner 16/12/2026): Surf (a half-circle curve round the foe that ends in a dash at him), Rising Currents (water pillars that throw
 * the foe up) and Ocean's Wrath (a wave that carries the foe and ends in a knockdown). Every blow goes through the shared `hit`, so dodges, guards,
 * walls and recovery states behave as for any ability.
 */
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
type LiftFn = (
  casterId: string,
  def: AbilityDef,
  dir: Vec2,
  f: AbilityTarget,
  spec: PillarsDelivery['lift'],
  host: AbilityHost,
) => void;

export interface SurfRide {
  readonly casterId: string;
  readonly targetId: string;
  readonly def: AbilityDef;
  readonly spec: SurfDelivery;
  ageS: number;
  /** +1 round anticlockwise, -1 clockwise (the player's steering flips it). */
  sign: 1 | -1;
  speedMps: number;
  /** `glide`: the tide carrying him on past the foe after the blow, slowing to a stop. */
  phase: 'arc' | 'dash' | 'glide';
  /** Angle swept so far round the foe (the half circle), and the last angle seen. */
  swept: number;
  lastAngle: number;
  hitDone: boolean;
  /** Time spent dashing. */
  dashS: number;
  /** The way the dash was heading when it landed (the glide keeps to it). */
  glideX: number;
  glideY: number;
}

/** A patch of wet floor the Water Cannon left (owner, 16/12/2026). */
export interface WetPatch {
  readonly casterId: string;
  readonly def: AbilityDef;
  readonly spec: NonNullable<BeamDelivery['wetFloor']>;
  readonly x: number;
  readonly y: number;
  /** Seconds since it was last soaked. */
  ageS: number;
}

/** A fighter's last position, his running time on wet floor and the time to his next slip roll. */
interface WetWalker {
  x: number;
  y: number;
  rollInS: number;
}

/** The Water Vortex wall stands this far from its owner's centre (owner, 16/12/2026: well clear of him): shots break against it, not against him. */
export const WARD_RADIUS_M = 1.9;

/** A fall on the wet floor: a knockdown only, which no guard or dodge stops. */
const SLIP_PAYLOAD: AbilityPayload = { damage: 0, knockbackMps: 0, heavy: true, strength: 0, sure: true };
/** Wet patches never number more than this (the oldest are dropped). */
const MAX_WET_PATCHES = 60;

export interface Pillar {
  readonly id: string;
  readonly casterId: string;
  readonly def: AbilityDef;
  readonly spec: PillarsDelivery;
  readonly x: number;
  readonly y: number;
  /** Time until the ripple starts, then the age since it did. */
  delayS: number;
  ageS: number;
  erupted: boolean;
  readonly hitIds: Set<string>;
}

export interface Tide {
  readonly casterId: string;
  readonly def: AbilityDef;
  readonly spec: TideDelivery;
  readonly x0: number;
  readonly y0: number;
  readonly dir: Vec2;
  /** How far the front has run. */
  frontM: number;
  tickLeftS: number;
  readonly carried: Set<string>;
}

const norm = (v: Vec2): Vec2 => {
  const l = Math.hypot(v.x, v.y);
  return l < 1e-6 ? { x: 1, y: 0 } : { x: v.x / l, y: v.y / l };
};
/** The dash gives up after this long, and carries on this far past the foe after the blow. */
const DASH_MAX_S = 1.2;
/** After the blow the tide carries him on, its speed dying away at this rate (per second), until it is slower than the stop speed. */
const GLIDE_DECAY_PER_S = 9;
const GLIDE_STOP_MPS = 2.5;
const PILLAR_REACH_PAD_M = 0.15;

export class WaterWorld {
  readonly rides: SurfRide[] = [];
  readonly pillars: Pillar[] = [];
  readonly tides: Tide[] = [];
  readonly wets: WetPatch[] = [];
  private readonly walkers = new Map<string, WetWalker>();
  private seq = 0;

  constructor(
    private readonly nearest: (casterId: string, at: Vec2, rangeM: number, host: AbilityHost) => AbilityTarget | null,
    private readonly friendly: (f: AbilityTarget, casterId: string, host: AbilityHost) => boolean,
    private readonly hit: HitFn,
    private readonly lift: LiftFn,
    private readonly rng: () => number,
  ) {}

  runningIds(casterId: string): string[] {
    const ids = new Set<string>();
    for (const r of this.rides) if (r.casterId === casterId) ids.add(r.def.id);
    for (const p of this.pillars) if (p.casterId === casterId) ids.add(p.def.id);
    for (const t of this.tides) if (t.casterId === casterId) ids.add(t.def.id);
    return [...ids];
  }

  clearOf(casterId: string): void {
    for (let i = this.rides.length - 1; i >= 0; i--) if (this.rides[i]!.casterId === casterId) this.rides.splice(i, 1);
    for (let i = this.pillars.length - 1; i >= 0; i--)
      if (this.pillars[i]!.casterId === casterId) this.pillars.splice(i, 1);
    for (let i = this.tides.length - 1; i >= 0; i--) if (this.tides[i]!.casterId === casterId) this.tides.splice(i, 1);
  }

  /** A blow on the rider ends the ride where it is (owner, 17/12/2026): no more dash, no glide. Returns whether there was one. */
  cancelRide(casterId: string, host: AbilityHost): boolean {
    const i = this.rides.findIndex((r) => r.casterId === casterId);
    if (i < 0) return false;
    this.rides.splice(i, 1);
    host.drive(casterId, null, 0);
    return true;
  }

  /** The surf this caster is riding or dashing (presentation). */
  rideOf(casterId: string): SurfRide | undefined {
    return this.rides.find((r) => r.casterId === casterId);
  }

  release(casterId: string, def: AbilityDef, aim: Vec2, host: AbilityHost): boolean {
    const d = def.delivery;
    if (d.type === 'surf') return this.startSurf(casterId, def, d, host);
    if (d.type === 'pillars') return this.startPillars(casterId, def, d, aim, host);
    if (d.type === 'tide') return this.startTide(casterId, def, d, aim, host);
    return false;
  }

  update(dtS: number, host: AbilityHost): void {
    for (let i = this.rides.length - 1; i >= 0; i--)
      if (this.stepRide(this.rides[i]!, dtS, host)) this.rides.splice(i, 1);
    for (let i = this.pillars.length - 1; i >= 0; i--)
      if (this.stepPillar(this.pillars[i]!, dtS, host)) this.pillars.splice(i, 1);
    for (let i = this.tides.length - 1; i >= 0; i--)
      if (this.stepTide(this.tides[i]!, dtS, host)) this.tides.splice(i, 1);
    this.stepWets(dtS, host);
  }

  // ---- Wet floor ---------------------------------------------------------------------------------------------------------------------------

  /** A Water Cannon tick soaks the floor along the stream: patches every little way from its start to its end, each refreshed if one is already there. */
  soak(casterId: string, def: AbilityDef, from: Vec2, to: Vec2, spec: NonNullable<BeamDelivery['wetFloor']>): void {
    const len = Math.hypot(to.x - from.x, to.y - from.y);
    const step = spec.radiusM * 1.2;
    const n = Math.max(1, Math.ceil(len / step));
    for (let i = 0; i <= n; i++) {
      const x = from.x + ((to.x - from.x) * i) / n;
      const y = from.y + ((to.y - from.y) * i) / n;
      const old = this.wets.find((w) => w.casterId === casterId && Math.hypot(w.x - x, w.y - y) < spec.radiusM * 0.6);
      if (old) old.ageS = 0;
      else this.wets.push({ casterId, def, spec, x, y, ageS: 0 });
    }
    if (this.wets.length > MAX_WET_PATCHES) this.wets.splice(0, this.wets.length - MAX_WET_PATCHES);
  }

  private stepWets(dtS: number, host: AbilityHost): void {
    for (let i = this.wets.length - 1; i >= 0; i--) {
      const w = this.wets[i]!;
      w.ageS += dtS;
      if (w.ageS >= w.spec.durationS) this.wets.splice(i, 1);
    }
    if (this.wets.length === 0) {
      this.walkers.clear();
      return;
    }
    for (const f of host.fighters()) {
      const last = this.walkers.get(f.id);
      this.walkers.set(f.id, { x: f.x, y: f.y, rollInS: last?.rollInS ?? 0 });
      if (!last || !f.hittable || dtS <= 0) continue;
      const patch = this.wets.find(
        (w) =>
          !this.friendly(f, w.casterId, host) && Math.hypot(f.x - w.x, f.y - w.y) <= w.spec.radiusM + f.radiusM * 0.5,
      );
      const cur = this.walkers.get(f.id)!;
      const speed = Math.hypot(f.x - last.x, f.y - last.y) / dtS;
      if (!patch || speed < patch.spec.runMps) {
        cur.rollInS = 0; // off the wet floor, or only walking on it: the next run onto it rolls straight away
        continue;
      }
      cur.rollInS = last.rollInS - dtS;
      if (cur.rollInS > 0) continue;
      cur.rollInS = patch.spec.rollEveryS;
      if (this.rng() >= patch.spec.slipChance) continue;
      const dir = { x: (f.x - last.x) / (speed * dtS), y: (f.y - last.y) / (speed * dtS) };
      this.hit(host, patch.casterId, f.id, SLIP_PAYLOAD, dir, undefined, patch.def.id, patch.def);
      host.emit({
        kind: 'impact',
        ability: patch.def.id,
        look: patch.def.look,
        vfx: 'vortex-splash',
        sfx: patch.def.sfx.impact,
        x: f.x,
        y: f.y,
        radiusM: 0.9,
      });
    }
  }

  // ---- Surf ------------------------------------------------------------------------------------------------------------------------------

  private startSurf(casterId: string, def: AbilityDef, d: SurfDelivery, host: AbilityHost): boolean {
    const at = host.position(casterId);
    const foe = this.nearest(casterId, at, 30, host);
    if (!foe) return false;
    this.clearOf(casterId);
    this.rides.push({
      casterId,
      targetId: foe.id,
      def,
      spec: d,
      ageS: 0,
      sign: 1,
      speedMps: 0,
      phase: 'arc',
      swept: 0,
      lastAngle: Math.atan2(at.y - foe.y, at.x - foe.x),
      hitDone: false,
      dashS: 0,
      glideX: 0,
      glideY: 0,
    });
    host.emit({ kind: 'cast', ability: def.id, look: def.look, vfx: def.vfx, sfx: def.sfx.cast, x: at.x, y: at.y });
    return true;
  }

  private endRide(r: SurfRide, host: AbilityHost): void {
    host.drive(r.casterId, null, 0);
    const at = host.position(r.casterId);
    host.emit({
      kind: 'impact',
      ability: r.def.id,
      look: r.def.look,
      vfx: 'surf-end',
      sfx: r.def.sfx.impact,
      x: at.x,
      y: at.y,
      radiusM: 1.4,
    });
  }

  private stepRide(r: SurfRide, dtS: number, host: AbilityHost): boolean {
    if (r.phase === 'glide') {
      // After the knockdown he is not stopped dead: the tide runs on a short way and settles beside the foe.
      r.speedMps *= Math.exp(-GLIDE_DECAY_PER_S * dtS);
      if (r.speedMps < GLIDE_STOP_MPS) {
        this.endRide(r, host);
        return true;
      }
      host.drive(r.casterId, { x: r.glideX * r.speedMps, y: r.glideY * r.speedMps }, 0);
      return false;
    }
    const foe = host.fighters().find((f) => f.id === r.targetId);
    const me = host.fighters().find((f) => f.id === r.casterId);
    if (!foe?.hittable || !me?.hittable) {
      host.drive(r.casterId, null, 0);
      return true;
    }
    const d = r.spec;
    const rx = me.x - foe.x;
    const ry = me.y - foe.y;
    const dist = Math.hypot(rx, ry) || 1;
    host.face?.(r.casterId, { x: -rx / dist, y: -ry / dist });
    if (r.phase === 'arc') {
      r.ageS += dtS;
      // The curve of the D: round the foe at the set distance, the keys choosing the side, speed building up.
      const tx = -ry / dist;
      const ty = rx / dist;
      const input = host.moveInput?.(r.casterId);
      if (input && r.swept < 0.2) {
        const along = input.x * tx + input.y * ty;
        if (Math.abs(along) > 0.35) r.sign = along > 0 ? 1 : -1;
      }
      r.speedMps = Math.min(d.speedMps, r.speedMps + d.accelMps2 * dtS);
      const radial = (d.orbitM - dist) * 3;
      host.drive(
        r.casterId,
        {
          x: tx * r.sign * r.speedMps + (rx / dist) * radial,
          y: ty * r.sign * r.speedMps + (ry / dist) * radial,
        },
        0,
      );
      const angle = Math.atan2(ry, rx);
      let step = (angle - r.lastAngle) * r.sign;
      if (step > Math.PI) step -= Math.PI * 2;
      if (step < -Math.PI) step += Math.PI * 2;
      r.lastAngle = angle;
      r.swept += Math.max(0, step);
      if (r.swept >= Math.PI) {
        // Half a circle done: straight at the opponent.
        r.phase = 'dash';
        r.speedMps = Math.max(r.speedMps, d.dash.speedMps * 0.6);
      } else if (r.ageS >= d.durationS) {
        this.endRide(r, host);
        return true;
      }
      return false;
    }
    // The dash: the straight edge of the D, at the foe's present position, faster as it goes.
    r.dashS += dtS;
    r.speedMps = Math.min(d.dash.speedMps, r.speedMps + d.accelMps2 * 3 * dtS);
    const toX = (foe.x - me.x) / dist;
    const toY = (foe.y - me.y) / dist;
    host.drive(r.casterId, { x: toX * r.speedMps, y: toY * r.speedMps }, 0);
    if (!r.hitDone && dist <= d.dash.hitRadiusM + foe.radiusM) {
      r.hitDone = true;
      const dir = norm({ x: foe.x - me.x, y: foe.y - me.y });
      // The tide sweeps on past him, bending away to the side he was circling so his body never shoves the fallen foe.
      const gx = dir.x * 0.3 - dir.y * r.sign * 0.95;
      const gy = dir.y * 0.3 + dir.x * r.sign * 0.95;
      const gl = Math.hypot(gx, gy) || 1;
      r.glideX = gx / gl;
      r.glideY = gy / gl;
      this.hit(host, r.casterId, foe.id, r.def.payload, dir, r.def.look?.hitFlash, r.def.id, r.def);
      host.emit({
        kind: 'impact',
        ability: r.def.id,
        look: r.def.look,
        vfx: r.def.vfx,
        sfx: r.def.sfx.impact,
        x: foe.x,
        y: foe.y,
        radiusM: 2.2,
        dirX: dir.x,
        dirY: dir.y,
      });
    }
    if (r.hitDone) {
      r.phase = 'glide';
      return false;
    }
    if (r.dashS >= DASH_MAX_S) {
      this.endRide(r, host);
      return true;
    }
    return false;
  }

  // ---- Rising Currents -------------------------------------------------------------------------------------------------------------------

  private startPillars(casterId: string, def: AbilityDef, d: PillarsDelivery, aim: Vec2, host: AbilityHost): boolean {
    const at = host.position(casterId);
    const foe = this.nearest(casterId, at, 30, host);
    const centre = foe ? { x: foe.x, y: foe.y } : aim;
    const off = this.rng() * Math.PI * 2;
    const id = `pillar-${++this.seq}`;
    let placed = 0;
    for (let i = 0; i < d.count; i++) {
      // Spread round the foe, apart from one another; a spot inside a wall or furniture slides inward until it is clear.
      const a = off + (i / d.count) * Math.PI * 2;
      // The first erupts right where he stands (the ripple warns him); the rest ring him, close enough to catch him as he is thrown or knocked about.
      let r = i === 0 ? 0 : d.spreadM;
      let x = centre.x + Math.cos(a) * r;
      let y = centre.y + Math.sin(a) * r;
      while (host.standable && !host.standable({ x, y }, true) && r > d.radiusM * 0.6) {
        r = Math.max(d.radiusM * 0.6, r * 0.8);
        x = centre.x + Math.cos(a) * r;
        y = centre.y + Math.sin(a) * r;
      }
      if (host.standable && !host.standable({ x, y }, true)) continue;
      this.pillars.push({
        id: `${id}-${i}`,
        casterId,
        def,
        spec: d,
        x,
        y,
        delayS: placed * d.staggerS,
        ageS: 0,
        erupted: false,
        hitIds: new Set(),
      });
      placed++;
    }
    host.emit({ kind: 'cast', ability: def.id, look: def.look, vfx: def.vfx, sfx: def.sfx.cast, x: at.x, y: at.y });
    return placed > 0;
  }

  private stepPillar(p: Pillar, dtS: number, host: AbilityHost): boolean {
    const d = p.spec;
    if (p.delayS > 0) {
      p.delayS -= dtS;
      if (p.delayS > 0) return false;
      p.ageS = -p.delayS; // carry the overshoot
      host.emit({
        kind: 'telegraph',
        ability: p.def.id,
        look: p.def.look,
        vfx: 'water-ripple',
        sfx: 'water-ripple',
        x: p.x,
        y: p.y,
        radiusM: d.radiusM,
      });
      p.delayS = 0;
      return false;
    }
    p.ageS += dtS;
    if (!p.erupted) {
      if (p.ageS < d.warnS) return false;
      p.erupted = true;
      host.emit({
        kind: 'impact',
        ability: p.def.id,
        look: p.def.look,
        vfx: p.def.vfx,
        sfx: p.def.sfx.impact,
        x: p.x,
        y: p.y,
        radiusM: d.radiusM,
      });
    }
    if (p.ageS >= d.warnS + d.lifeS) {
      host.emit({
        kind: 'impact',
        ability: p.def.id,
        look: p.def.look,
        vfx: 'pillar-fall',
        sfx: 'pillar-fall',
        x: p.x,
        y: p.y,
        radiusM: d.radiusM,
      });
      return true;
    }
    for (const f of host.fighters()) {
      if (!f.hittable || this.friendly(f, p.casterId, host) || p.hitIds.has(f.id)) continue;
      if (Math.hypot(f.x - p.x, f.y - p.y) > d.radiusM + f.radiusM + PILLAR_REACH_PAD_M) continue;
      const dir = norm({ x: f.x - p.x, y: f.y - p.y });
      if (!this.hit(host, p.casterId, f.id, p.def.payload, dir, p.def.look?.hitFlash, p.def.id, p.def)) continue;
      p.hitIds.add(f.id); // once per pillar per opponent, however long it stands
      this.lift(p.casterId, p.def, dir, f, d.lift, host);
    }
    return false;
  }

  // ---- Ocean's Wrath ---------------------------------------------------------------------------------------------------------------------

  private startTide(casterId: string, def: AbilityDef, d: TideDelivery, aim: Vec2, host: AbilityHost): boolean {
    const at = host.position(casterId);
    const dir = norm({ x: aim.x - at.x, y: aim.y - at.y });
    host.face?.(casterId, dir);
    this.tides.push({
      casterId,
      def,
      spec: d,
      x0: at.x,
      y0: at.y,
      dir,
      frontM: 0,
      tickLeftS: d.tickS,
      carried: new Set(),
    });
    host.emit({ kind: 'cast', ability: def.id, look: def.look, vfx: def.vfx, sfx: def.sfx.cast, x: at.x, y: at.y });
    return true;
  }

  private inside(t: Tide, f: AbilityTarget): boolean {
    const rx = f.x - t.x0;
    const ry = f.y - t.y0;
    const along = rx * t.dir.x + ry * t.dir.y;
    const across = -rx * t.dir.y + ry * t.dir.x;
    return (
      along <= t.frontM + f.radiusM &&
      along >= t.frontM - t.spec.depthM - f.radiusM &&
      Math.abs(across) <= t.spec.widthM / 2 + f.radiusM
    );
  }

  /**
   * Cover (owner, 18/12/2026): a pillar, a tall object or any furniture between where the wave started and a fighter shadows him: the water breaks on it and
   * does not reach what is behind. The line runs from the cast point, shifted sideways to level with the fighter across the wave, to the fighter.
   */
  private shielded(t: Tide, f: AbilityTarget, host: AbilityHost): boolean {
    const rx = f.x - t.x0;
    const ry = f.y - t.y0;
    const across = -rx * t.dir.y + ry * t.dir.x;
    const from = { x: t.x0 - t.dir.y * across, y: t.y0 + t.dir.x * across };
    return host.blocked(from, { x: f.x, y: f.y }, true) !== null;
  }

  private stepTide(t: Tide, dtS: number, host: AbilityHost): boolean {
    const d = t.spec;
    const from = { x: t.x0 + t.dir.x * t.frontM, y: t.y0 + t.dir.y * t.frontM };
    t.frontM = Math.min(d.rangeM, t.frontM + d.speedMps * dtS);
    const to = { x: t.x0 + t.dir.x * t.frontM, y: t.y0 + t.dir.y * t.frontM };
    const stopped = host.blocked(from, to, false) !== null;
    const end = stopped || t.frontM >= d.rangeM;
    const now = new Set<string>();
    t.tickLeftS -= dtS;
    const tick = t.tickLeftS <= 0;
    if (tick) t.tickLeftS += d.tickS;
    for (const f of host.fighters()) {
      if (
        !f.hittable ||
        this.friendly(f, t.casterId, host) ||
        f.dodging ||
        !this.inside(t, f) ||
        this.shielded(t, f, host)
      )
        continue;
      now.add(f.id);
      if (tick && !end) this.hit(host, t.casterId, f.id, t.def.payload, t.dir, t.def.look?.hitFlash, t.def.id, t.def);
      if (!end) host.drive(f.id, { x: t.dir.x * d.carryMps, y: t.dir.y * d.carryMps }, 0);
    }
    for (const id of t.carried) if (!now.has(id) || end) host.drive(id, null, 0);
    t.carried.clear();
    if (!end) for (const id of now) t.carried.add(id);
    if (!end) return false;
    for (const id of now) this.hit(host, t.casterId, id, d.finish, t.dir, t.def.look?.hitFlash, t.def.id, t.def);
    host.emit({
      kind: 'impact',
      ability: t.def.id,
      look: t.def.look,
      vfx: 'wave-crash',
      sfx: 'wave-crash',
      x: to.x,
      y: to.y,
      radiusM: d.widthM / 2,
      dirX: t.dir.x,
      dirY: t.dir.y,
    });
    return true;
  }
}
