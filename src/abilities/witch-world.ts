import type {
  AbilityDef,
  AbilityPayload,
  ChainHookDelivery,
  EclipseDelivery,
  GraveChainsDelivery,
} from './ability-def';
import type { AbilityHost, AbilityTarget, Vec2 } from './ability-world';

/**
 * Hexon's chains: the thrown hook (Soul Snatcher and Hexbound Pursuit), the chains from under the floor (Gravebound Chains) and his
 * ultimate, Eclipse of the Damned. The simulation lives here; `WitchView` is the plain part of it the drawing (and an online client) reads.
 */
export type WitchPhase =
  | 'fly'
  | 'reel'
  | 'wind'
  | 'strike'
  | 'retract'
  | 'burrow'
  | 'hold'
  | 'release'
  | 'grow'
  | 'warn'
  | 'gather'
  | 'hang'
  | 'slam'
  | 'aftermath';

export interface WitchView {
  readonly kind: 'hook' | 'grave' | 'eclipse';
  readonly casterId: string;
  readonly ability: string;
  phase: WitchPhase;
  /** Seconds into the phase, and how long the phase lasts. */
  t: number;
  dur: number;
  /** The hook's tip, the spot the floor chains rise at, or the middle of the seal. */
  x: number;
  y: number;
  /** The reach of the seal or the eruption, metres. */
  radiusM: number;
  /** Who is hooked, caught or marked. */
  ids: string[];
  /** A hook that took hold: he is the one travelling along the chain. */
  zip?: boolean;
}

interface WitchCast extends WitchView {
  readonly def: AbilityDef;
  readonly dir: Vec2;
  travelledM: number;
  /** Where each captive stood when the hauling began, and its place in the knot at the middle. */
  readonly from: Map<string, Vec2>;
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

const RETRACT_S = 0.25;
/** How long the finishing kick or knee is seen after it lands. */
const STRIKE_S = 0.32;
const RELEASE_S = 0.6;
const AFTERMATH_S = 0.9;
/** A hook or a haul that has not arrived after this long gives up. */
const REEL_MAX_S = 1.2;
/** The height the captives' feet reach is the spec's `liftM`; a knot this tight keeps their bodies apart on screen. */
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

const unit = (x: number, y: number): Vec2 => {
  const d = Math.hypot(x, y);
  return d > 1e-6 ? { x: x / d, y: y / d } : { x: 1, y: 0 };
};
const ease = (k: number): number => k * k * (3 - 2 * k);

/** The same casts with their fighters under other names: seat numbers on the wire, local names on a screen. */
export const renameWitch = (list: readonly WitchView[], name: (id: string) => string): WitchView[] =>
  list.map((c) => ({ ...c, casterId: name(c.casterId), ids: c.ids.map(name) }));

export class WitchWorld {
  list: WitchView[] = [];
  /** An online client draws the server's list and never steps it. */
  remote = false;

  constructor(
    private readonly friendly: (f: AbilityTarget, casterId: string, host: AbilityHost) => boolean,
    private readonly hit: HitFn,
  ) {}

  private get casts(): WitchCast[] {
    return this.list as WitchCast[];
  }

  /** The plain state, for an online snapshot. */
  view(): WitchView[] {
    return this.list.map(({ kind, casterId, ability, phase, t, dur, x, y, radiusM, ids, zip }) => ({
      kind,
      casterId,
      ability,
      phase,
      t,
      dur,
      x,
      y,
      radiusM,
      ids: [...ids],
      ...(zip ? { zip } : {}),
    }));
  }

  runningIds(casterId: string): string[] {
    return this.list.filter((c) => c.casterId === casterId && !SETTLING.has(c.phase)).map((c) => c.ability);
  }

  private start(casterId: string, def: AbilityDef, kind: WitchView['kind'], dir: Vec2, over: Partial<WitchCast>): void {
    this.list.push({
      kind,
      casterId,
      ability: def.id,
      def,
      dir,
      phase: 'fly',
      t: 0,
      dur: 0,
      x: 0,
      y: 0,
      radiusM: 0,
      ids: [],
      travelledM: 0,
      from: new Map(),
      ...over,
    } as WitchCast);
  }

  throwHook(casterId: string, def: AbilityDef, dir: Vec2, host: AbilityHost): void {
    const at = host.position(casterId);
    host.face?.(casterId, dir);
    this.start(casterId, def, 'hook', dir, { x: at.x + dir.x * 0.4, y: at.y + dir.y * 0.4 });
  }

  burrow(
    casterId: string,
    def: AbilityDef,
    d: GraveChainsDelivery,
    spot: Vec2,
    targetId: string | null,
    host: AbilityHost,
  ): void {
    this.start(casterId, def, 'grave', unit(spot.x - host.position(casterId).x, spot.y - host.position(casterId).y), {
      phase: 'burrow',
      dur: d.warnS,
      x: spot.x,
      y: spot.y,
      radiusM: d.radiusM,
      ids: targetId ? [targetId] : [],
    });
    host.emit({
      kind: 'telegraph',
      ability: def.id,
      look: def.look,
      vfx: def.vfx,
      sfx: def.sfx.cast,
      x: spot.x,
      y: spot.y,
      radiusM: d.radiusM,
    });
  }

  eclipse(casterId: string, def: AbilityDef, d: EclipseDelivery, host: AbilityHost): void {
    const at = host.position(casterId);
    this.start(
      casterId,
      def,
      'eclipse',
      { x: 1, y: 0 },
      {
        phase: 'grow',
        dur: d.growS,
        x: at.x,
        y: at.y,
        radiusM: d.radiusM,
      },
    );
    this.fx(host, def, at, 'telegraph', 'eclipse-seal', def.sfx.cast, d.radiusM);
  }

  /** The caster is stopped or down: everything of his ends and whoever he held is let go. */
  clearOf(casterId: string, host?: AbilityHost): void {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const c = this.casts[i]!;
      if (c.casterId !== casterId) continue;
      if (host) this.letGo(c, host);
      this.list.splice(i, 1);
    }
  }

  update(dtS: number, host: AbilityHost): void {
    if (this.remote) return;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const c = this.casts[i]!;
      // Beaten by anything at all, a burn included: whoever he held is free at once.
      if (!this.fighter(host, c.casterId)?.hittable) {
        this.letGo(c, host);
        this.list.splice(i, 1);
        continue;
      }
      c.t += dtS;
      const d = c.def.delivery;
      const done =
        d.type === 'chainHook'
          ? this.stepHook(c, d, dtS, host)
          : d.type === 'graveChains'
            ? this.stepGrave(c, d, host)
            : d.type === 'eclipse'
              ? this.stepEclipse(c, d, host)
              : true;
      if (done) this.list.splice(this.list.indexOf(c), 1);
    }
  }

  private next(c: WitchCast, phase: WitchPhase, dur: number): void {
    c.phase = phase;
    c.t = 0;
    c.dur = dur;
  }

  private fighter(host: AbilityHost, id: string | undefined): AbilityTarget | undefined {
    return id === undefined ? undefined : host.fighters().find((f) => f.id === id);
  }

  private fx(
    host: AbilityHost,
    def: AbilityDef,
    at: Vec2,
    kind: 'impact' | 'telegraph' | 'release',
    vfx: string,
    sfx: string | null,
    radiusM?: number,
  ): void {
    host.emit({ kind, ability: def.id, look: def.look, vfx, sfx, x: at.x, y: at.y, radiusM });
  }

  /** Keeps a captive helpless (again, should something have freed it) and puts its body where the chains want it. */
  private grip(host: AbilityHost, f: AbilityTarget, leftS: number, velocity: Vec2, heightM: number): void {
    if (f.canAct !== false) host.hold?.(f.id, leftS);
    host.drive(f.id, velocity, heightM);
  }

  private letGo(c: WitchCast, host: AbilityHost): void {
    if (c.kind === 'hook' && c.zip && (c.phase === 'reel' || c.phase === 'wind')) host.drive(c.casterId, null, 0);
    if (c.kind === 'eclipse' && !SETTLING.has(c.phase)) host.drive(c.casterId, null, 0);
    // Marks and a seal still counting down hold nobody.
    if (c.phase === 'burrow' || c.phase === 'grow' || c.phase === 'warn' || SETTLING.has(c.phase)) return;
    if (c.kind === 'hook' && !this.holds(host, c)) return;
    for (const id of c.ids) {
      host.drive(id, null, 0);
      host.unhold?.(id);
    }
  }

  /** Does the chain keep the hooked enemy helpless? Not the hex he follows himself, and not a body nothing can hold. */
  private holds(host: AbilityHost, c: WitchCast): boolean {
    const d = c.def.delivery;
    return d.type === 'chainHook' && d.pulls === 'lighter' && host.unmovable?.(c.ids[0]!) !== true;
  }

  private stepHook(c: WitchCast, d: ChainHookDelivery, dtS: number, host: AbilityHost): boolean {
    const me = host.position(c.casterId);
    if (c.phase === 'retract' || c.phase === 'strike') return c.t >= c.dur;
    if (c.phase === 'fly') {
      const from = { x: c.x, y: c.y };
      const step = Math.min(d.speedMps * dtS, d.maxRangeM - c.travelledM);
      const to = { x: c.x + c.dir.x * step, y: c.y + c.dir.y * step };
      const wall = host.blocked(from, to, true, true);
      c.travelledM += step;
      c.x = to.x;
      c.y = to.y;
      for (const f of host.fighters()) {
        if (!f.hittable || this.friendly(f, c.casterId, host)) continue;
        if (Math.hypot(f.x - to.x, f.y - to.y) > d.radiusM + f.radiusM) continue;
        // A guard toward him turns the chain; a dodge slips it. Either way the hit is offered, so the guard wears and the dodge reads.
        const guarded = host.guarding?.(c.casterId, f.id) === true;
        const landed = this.hit(host, c.casterId, f.id, c.def.payload, c.dir, c.def.look?.hitFlash, c.def.id, c.def);
        if (!landed || f.dodging) continue;
        if (guarded) {
          this.next(c, 'retract', RETRACT_S);
          return false;
        }
        c.ids = [f.id];
        const mine = this.fighter(host, c.casterId)?.massKg ?? 0;
        c.zip = d.pulls === 'self' || host.unmovable?.(f.id) === true || (f.massKg ?? 0) > mine;
        this.fx(host, c.def, f, 'impact', 'hex-mark', c.def.sfx.impact, 0.8);
        this.next(c, 'reel', REEL_MAX_S);
        return false;
      }
      if (wall !== null || c.travelledM >= d.maxRangeM) this.next(c, 'retract', RETRACT_S);
      return false;
    }
    const foe = this.fighter(host, c.ids[0]);
    if (!foe?.hittable) {
      this.letGo(c, host);
      this.next(c, 'retract', RETRACT_S);
      return false;
    }
    c.x = foe.x;
    c.y = foe.y;
    const dx = foe.x - me.x;
    const dy = foe.y - me.y;
    const gap = Math.hypot(dx, dy);
    const toFoe = unit(dx, dy);
    host.face?.(c.casterId, toFoe);
    if (c.phase === 'reel') {
      const arrived = gap <= d.meetM + foe.radiusM || c.t >= c.dur;
      const v = arrived ? 0 : Math.min(d.reelMps, (gap - d.meetM) / dtS);
      const leftS = REEL_MAX_S - c.t + d.windS;
      const pull = c.zip ? 0 : -v;
      if (this.holds(host, c)) this.grip(host, foe, leftS, { x: toFoe.x * pull, y: toFoe.y * pull }, 0);
      if (c.zip)
        host.drive(c.casterId, { x: toFoe.x * v, y: toFoe.y * v }, arrived ? 0.5 : 0.35 + 0.45 * Math.min(1, gap / 4));
      if (arrived) this.next(c, 'wind', d.windS);
      return false;
    }
    if (this.holds(host, c)) this.grip(host, foe, d.windS, { x: 0, y: 0 }, 0);
    if (c.zip) host.drive(c.casterId, { x: 0, y: 0 }, 0.5 * (1 - c.t / Math.max(0.01, c.dur)));
    if (c.t < c.dur) return false;
    host.drive(c.casterId, null, 0);
    if (this.holds(host, c)) {
      host.drive(foe.id, null, 0);
      host.unhold?.(foe.id);
    }
    // Stepped out of reach in the last beat (a zip cannot be, a drag holds): only a blow that reaches lands.
    if (gap <= d.meetM + foe.radiusM + 0.6) {
      this.hit(host, c.casterId, foe.id, d.finish, toFoe, c.def.look?.hitFlash, c.def.id, c.def);
      this.fx(host, c.def, foe, 'impact', 'hex-burst', c.def.sfx.impact, 1.4);
    }
    c.ids = [];
    this.next(c, 'strike', STRIKE_S);
    return false;
  }

  private stepGrave(c: WitchCast, d: GraveChainsDelivery, host: AbilityHost): boolean {
    if (c.phase === 'burrow') {
      const target = this.fighter(host, c.ids[0]);
      // They follow their quarry only at the start: after that the spot is set and can be walked out of.
      if (target && c.t <= d.trackS) {
        c.x = target.x;
        c.y = target.y;
      }
      if (c.t < c.dur) return false;
      c.ids = [];
      for (const f of host.fighters()) {
        if (!f.hittable || this.friendly(f, c.casterId, host) || host.unmovable?.(f.id)) continue;
        if (f.dodging || (f.feetM ?? 0) > d.jumpOverM) continue;
        if (Math.hypot(f.x - c.x, f.y - c.y) > d.radiusM + f.radiusM) continue;
        const out = unit(f.x - c.x, f.y - c.y);
        if (this.hit(host, c.casterId, f.id, c.def.payload, out, c.def.look?.hitFlash, c.def.id, c.def))
          c.ids.push(f.id);
      }
      this.fx(host, c.def, c, 'impact', 'grave-burst', c.def.sfx.release, d.radiusM);
      this.next(c, c.ids.length ? 'hold' : 'release', c.ids.length ? d.holdS : RELEASE_S);
      return false;
    }
    if (c.phase === 'hold') {
      c.ids = c.ids.filter((id) => this.fighter(host, id)?.hittable);
      for (const id of c.ids) this.grip(host, this.fighter(host, id)!, d.holdS - c.t, { x: 0, y: 0 }, 0);
      if (c.t < c.dur && c.ids.length) return false;
      this.letGo(c, host);
      this.next(c, 'release', RELEASE_S);
      return false;
    }
    return c.t >= c.dur;
  }

  private stepEclipse(c: WitchCast, d: EclipseDelivery, host: AbilityHost): boolean {
    if (c.phase === 'aftermath') return c.t >= c.dur;
    // He stands at the heart of the seal for the whole rite.
    host.drive(c.casterId, { x: 0, y: 0 }, 0);
    const inside = (): string[] =>
      host
        .fighters()
        .filter(
          (f) =>
            f.hittable &&
            !this.friendly(f, c.casterId, host) &&
            !host.unmovable?.(f.id) &&
            Math.hypot(f.x - c.x, f.y - c.y) <= d.radiusM,
        )
        .map((f) => f.id);
    if (c.phase === 'grow' || c.phase === 'warn') {
      // Whoever is inside wears the mark; stepping out sheds it.
      c.ids = inside();
      if (c.t < c.dur) return false;
      if (c.phase === 'grow') {
        this.next(c, 'warn', d.warnS);
        return false;
      }
      c.from.clear();
      for (const id of c.ids) {
        const f = this.fighter(host, id)!;
        c.from.set(id, { x: f.x, y: f.y });
        this.fx(host, c.def, f, 'impact', 'grave-burst', 'grave-erupt', 0.9);
      }
      if (c.ids.length) this.next(c, 'gather', d.gatherS);
      else {
        host.drive(c.casterId, null, 0);
        this.next(c, 'aftermath', AFTERMATH_S);
      }
      return false;
    }
    c.ids = c.ids.filter((id) => this.fighter(host, id)?.hittable);
    const left =
      (c.phase === 'gather' ? d.gatherS + d.hangS + d.slamS : c.phase === 'hang' ? d.hangS + d.slamS : d.slamS) - c.t;
    const k = Math.min(1, c.t / Math.max(0.01, c.dur));
    const height =
      c.phase === 'gather'
        ? d.liftM * ease(k)
        : c.phase === 'hang'
          ? d.liftM + Math.sin(c.t * 14) * 0.06
          : d.liftM * (1 - k * k);
    c.ids.forEach((id, i) => {
      const f = this.fighter(host, id)!;
      // A place each round the middle, so they hang together and crash together without sharing one spot.
      const r = c.ids.length > 1 ? d.clusterM * Math.sqrt((i + 1) / c.ids.length) : 0;
      const to = { x: c.x + Math.cos(i * GOLDEN) * r, y: c.y + 0.9 + Math.sin(i * GOLDEN) * r * 0.7 };
      const from = c.from.get(id) ?? to;
      const q = c.phase === 'gather' ? ease(k) : 1;
      const want = { x: from.x + (to.x - from.x) * q, y: from.y + (to.y - from.y) * q };
      const v = unit(want.x - f.x, want.y - f.y);
      const speed = Math.min(16, Math.hypot(want.x - f.x, want.y - f.y) * 20);
      this.grip(host, f, left, { x: v.x * speed, y: v.y * speed }, height);
    });
    if (c.t < c.dur) return false;
    if (c.phase === 'gather') this.next(c, 'hang', d.hangS);
    else if (c.phase === 'hang') this.next(c, 'slam', d.slamS);
    else {
      this.letGo(c, host);
      host.drive(c.casterId, null, 0);
      // One blow each, however many chains hold them.
      for (const id of c.ids) {
        const f = this.fighter(host, id)!;
        this.hit(
          host,
          c.casterId,
          id,
          c.def.payload,
          unit(f.x - c.x, f.y - c.y),
          c.def.look?.hitFlash,
          c.def.id,
          c.def,
        );
      }
      this.fx(host, c.def, { x: c.x, y: c.y + 0.9 }, 'impact', 'eclipse-crash', c.def.sfx.impact, 3.4);
      this.next(c, 'aftermath', AFTERMATH_S);
    }
    return false;
  }
}

/** Phases in which nothing is held and the caster is free again. */
const SETTLING: ReadonlySet<WitchPhase> = new Set(['retract', 'strike', 'release', 'aftermath']);
