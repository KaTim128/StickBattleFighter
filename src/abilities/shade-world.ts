import type {
  AbilityDef,
  AbilityPayload,
  ShadeBlow,
  ShadowDuetDelivery,
  ShadowExecutionDelivery,
  ShadowFeintDelivery,
  ShadowRushDelivery,
  ShadowStormDelivery,
  VeilSpec,
} from './ability-def';
import type { AbilityHost, AbilityTarget, Vec2 } from './ability-world';

/**
 * Zanei's shadow arts (owner briefs 23/12/2026 and 26/12/2026): everything of his that stands or moves in the arena by itself. The feint he leaves in his
 * place, the two clones of his jutsu and the wraiths of his ultimate are bodies an enemy can strike; the storm's tornadoes, the ultimate's field, the stream
 * of darkness he becomes and the dusk (the second of darkness as his own side sees it) are not. The simulation lives here; `ShadeView` is the plain part of
 * it the drawing, a snapshot and an online client read.
 */
export type ShadeKind = 'feint' | 'clone' | 'wraith' | 'storm' | 'field' | 'rush' | 'dusk';

export interface ShadeView {
  readonly id: number;
  readonly kind: ShadeKind;
  readonly casterId: string;
  readonly ability: string;
  /** Which of its set it is (the left or the right clone, the first or the second tornado). */
  readonly k: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** The way it faces (unit vector). */
  dx: number;
  dy: number;
  ageS: number;
  readonly lifeS: number;
  readonly radiusM: number;
  /** Seconds into fading away, or null while it stands. */
  goneS: number | null;
  /** It was struck, not timed out: it bursts instead of fading. */
  burst: boolean;
  /** The blow a clone is throwing, and how far through it is (0 to 1). */
  act: string | null;
  actK: number;
}

interface Shade extends ShadeView {
  readonly def: AbilityDef;
  readonly targetId: string | null;
  /** The next blow of its script (a wraith: -1 while it only circles; the field: how many have risen), and the wait before it, seconds. */
  step: number;
  waitS: number;
  /** Where round its target a clone attacks from, radians; the way a tornado is heading; the field: seconds until the next wraith may come in. */
  angle: number;
  readonly script: readonly ShadeBlow[];
  /** Who it has already caught (the rush: everyone he has passed; a tornado: when it may catch them again). */
  readonly caught: Map<string, number>;
  /** Computer-controlled enemies who have made up their minds about it: true = taken for him. */
  readonly believed: Map<string, boolean>;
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

const PREFIX = 'shade:';
/** The target id of one shade (as `imageId` for a false image). */
export const shadeId = (casterId: string, id: number): string => `${PREFIX}${id}\t${casterId}`;
export function parseShadeId(id: string): { casterId: string; k: number } | null {
  if (!id.startsWith(PREFIX)) return null;
  const tab = id.indexOf('\t');
  return { casterId: id.slice(tab + 1), k: Number(id.slice(PREFIX.length, tab)) };
}

/** Bodies an enemy can strike. */
export const isBody = (kind: ShadeKind): boolean => kind === 'feint' || kind === 'clone' || kind === 'wraith';
/** The ones that pass for him. */
export const isLure = (kind: ShadeKind): boolean => kind === 'feint' || kind === 'wraith';

/** Blows thrown with a blade of shadow in the hand. */
export const isBladeBlow = (blow: string): boolean => blow === 'slash' || blow === 'crossCut' || blow === 'thrust';

/** How long a struck shade takes to burst, and one that ran out to fade, seconds. */
export const SHADE_BURST_S = 0.45;
export const SHADE_FADE_S = 0.9;
/** A clone's blow: the wind-up before it lands, and the whole of it, seconds. */
const BLOW_WIND_S = 0.17;
const BLOW_S = 0.34;
/** How near its spot beside the target a clone must be to begin, and how far round the target its next blow comes from. */
const FLANK_REACHED_M = 0.45;
const FLANK_STEP_RAD = 0.5;
const FLANK_RAD = 1.75;
const STANDOFF_M = 0.95;
/** A feint stops this far short of its mark, its blow drawn back. */
const FEINT_STOP_M = 1.05;
/** A wraith is risen this long after it began to; it circles this fast, and gives up its place after this long without a turn. */
const RISE_S = 0.5;
const FIELD_RISE_S = 1.5;
const CIRCLE_RAD_S = 0.32;
const RING_S = 6;
/** No wraith rises this near the field's end, seconds. */
const LAST_RISE_S = 1.2;
/** The dark of a veil thins over this long; his own side's dusk ends with it. */
const DUSK_TAIL_S = 0.6;
const STORM_AGAIN_S = 0.8;
const PROBE_M = 0.45;
const TURNS = [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8] as const;

const unit = (x: number, y: number): Vec2 => {
  const d = Math.hypot(x, y);
  return d > 1e-6 ? { x: x / d, y: y / d } : { x: 1, y: 0 };
};

/** How thick the smoke of a field stands, 0 to 1: it gathers slowly and is gone soon after its time. */
export const fieldLevel = (s: ShadeView): number =>
  s.goneS === null ? Math.min(1, s.ageS / FIELD_RISE_S) : Math.max(0, 1 - s.goneS / (SHADE_FADE_S * 0.8));

/** The same shades with their fighters under other names: seat numbers on the wire, local names on a screen. */
export const renameShades = (list: readonly ShadeView[], name: (id: string) => string): ShadeView[] =>
  list.map((s) => ({ ...s, casterId: name(s.casterId) }));

export class ShadeWorld {
  list: ShadeView[] = [];
  /** An online client draws the server's list and only carries it on between two of its words. */
  remote = false;
  private seq = 0;

  constructor(
    private readonly nearest: (casterId: string, at: Vec2, rangeM: number, host: AbilityHost) => AbilityTarget | null,
    private readonly friendly: (f: AbilityTarget, casterId: string, host: AbilityHost) => boolean,
    private readonly hit: HitFn,
    private readonly rng: () => number,
  ) {}

  private get shades(): Shade[] {
    return this.list as Shade[];
  }

  /** The plain state, for an online snapshot. */
  view(): ShadeView[] {
    const two = (v: number): number => Math.round(v * 100) / 100;
    return this.list.map((s) => ({
      id: s.id,
      kind: s.kind,
      casterId: s.casterId,
      ability: s.ability,
      k: s.k,
      x: two(s.x),
      y: two(s.y),
      vx: two(s.vx),
      vy: two(s.vy),
      dx: two(s.dx),
      dy: two(s.dy),
      ageS: two(s.ageS),
      lifeS: s.lifeS,
      radiusM: s.radiusM,
      goneS: s.goneS === null ? null : two(s.goneS),
      burst: s.burst,
      act: s.act,
      actK: two(s.actK),
    }));
  }

  /** Online: the server's list. His own rush is kept as this screen runs it, so it starts the moment the button is pressed. */
  adopt(list: readonly ShadeView[]): void {
    this.list = [...this.list.filter((s) => s.kind === 'rush'), ...list.filter((s) => s.kind !== 'rush')];
  }

  /** The abilities whose work is not done: he is still rushing, or his clones or his field are. */
  runningIds(casterId: string): string[] {
    const ids = new Set<string>();
    for (const s of this.list)
      if (
        s.casterId === casterId &&
        s.goneS === null &&
        (s.kind === 'rush' || s.kind === 'clone' || s.kind === 'field')
      )
        ids.add(s.ability);
    return [...ids];
  }

  /** Is he a stream of darkness right now (no body to be seen)? */
  rushing(casterId: string): ShadeView | undefined {
    return this.list.find((s) => s.kind === 'rush' && s.casterId === casterId && s.goneS === null);
  }

  /** The bodies standing for `real`'s casters, for blows, shots and aim to find. */
  targets(real: readonly AbilityTarget[]): AbilityTarget[] {
    const out: AbilityTarget[] = [];
    for (const s of this.list) {
      if (!isBody(s.kind) || s.goneS !== null) continue;
      const caster = real.find((f) => f.id === s.casterId);
      if (!caster) continue;
      out.push({
        ...caster,
        id: shadeId(s.casterId, s.id),
        x: s.x,
        y: s.y,
        hittable: true,
        dodging: false,
        feetM: 0,
        lyingAt: undefined,
        facing: { x: s.dx, y: s.dy },
      });
    }
    return out;
  }

  /** The caster is down or gone: everything of his ends. */
  clearOf(casterId: string): void {
    this.list = this.list.filter((s) => s.casterId !== casterId);
  }

  /** A blow cut him short: only the rush is his own body. */
  cancel(casterId: string, host: AbilityHost): void {
    if (!this.rushing(casterId)) return;
    this.list = this.list.filter((s) => s.kind !== 'rush' || s.casterId !== casterId);
    host.drive(casterId, null, 0);
  }

  /**
   * Which lure of `casterId`'s a computer-controlled enemy takes for him, if any. It makes up its mind once about each (`gullible` is the chance it falls
   * for one), so a lure never forces a blow.
   */
  takenFor(casterId: string, enemy: string, gullible: number): ShadeView | null {
    for (const s of this.shades) {
      if (s.casterId !== casterId || !isLure(s.kind) || s.goneS !== null) continue;
      let falls = s.believed.get(enemy);
      if (falls === undefined) {
        falls = this.rng() < gullible;
        s.believed.set(enemy, falls);
      }
      if (falls) return s;
    }
    return null;
  }

  private add(kind: ShadeKind, casterId: string, def: AbilityDef, at: Vec2, dir: Vec2, over: Partial<Shade>): Shade {
    const s: Shade = {
      id: ++this.seq,
      kind,
      casterId,
      ability: def.id,
      def,
      k: 0,
      x: at.x,
      y: at.y,
      vx: 0,
      vy: 0,
      dx: dir.x,
      dy: dir.y,
      ageS: 0,
      lifeS: 1,
      radiusM: 0,
      goneS: null,
      burst: false,
      act: null,
      actK: 0,
      targetId: null,
      step: 0,
      waitS: 0,
      angle: 0,
      script: [],
      caught: new Map(),
      believed: new Map(),
      ...over,
    };
    this.list.push(s);
    return s;
  }

  release(casterId: string, def: AbilityDef, aim: Vec2, host: AbilityHost): void {
    const d = def.delivery;
    if (this.remote && d.type !== 'shadowRush') return;
    const at = host.position(casterId);
    const dir = unit(aim.x - at.x, aim.y - at.y);
    if (d.type === 'shadowRush') this.startRush(casterId, def, d, at, dir, host);
    else if (d.type === 'shadowStorm') this.startStorm(casterId, def, d, at, dir, host);
    else if (d.type === 'shadowDuet') this.startDuet(casterId, def, d, at, dir, host);
    else if (d.type === 'shadowFeint') this.startFeint(casterId, def, d, at, dir, host);
    else if (d.type === 'shadowExecution') this.startField(casterId, def, d, at, host);
  }

  update(dtS: number, host: AbilityHost): void {
    if (this.list.length === 0) return;
    for (const s of [...this.shades]) {
      s.ageS += dtS;
      if (s.goneS !== null) s.goneS += dtS;
      if (this.remote && s.kind !== 'rush') {
        s.x += s.vx * dtS;
        s.y += s.vy * dtS;
        if (s.act) s.actK = Math.min(1, s.actK + dtS / BLOW_S);
        continue;
      }
      if (s.goneS !== null) {
        if (s.goneS >= (s.burst ? SHADE_BURST_S : SHADE_FADE_S)) this.drop(s);
        continue;
      }
      const d = s.def.delivery;
      if (!host.fighters().some((f) => f.id === s.casterId && f.hittable)) {
        if (s.kind === 'rush') host.drive(s.casterId, null, 0);
        this.drop(s);
      } else if (s.kind === 'dusk') {
        if (s.ageS >= s.lifeS) this.drop(s);
      } else if (d.type === 'shadowRush') this.stepRush(s, d, host);
      else if (d.type === 'shadowStorm') this.stepStorm(s, d, dtS, host);
      else if (d.type === 'shadowDuet') this.stepClone(s, d, dtS, host);
      else if (d.type === 'shadowFeint') this.stepFeint(s, d, dtS, host);
      else if (d.type === 'shadowExecution') {
        if (s.kind === 'field') this.stepField(s, d, dtS, host);
        else this.stepWraith(s, d, dtS, host);
      }
    }
  }

  /** An enemy's blow reached a body: the feint goes off, a clone or a wraith is cut down. */
  strike(id: number, attackerId: string, host: AbilityHost): void {
    const s = this.shades.find((x) => x.id === id);
    if (this.remote || !s || s.goneS !== null) return;
    this.end(s, true);
    const d = s.def.delivery;
    if (d.type !== 'shadowFeint') {
      this.fx(host, s, 'shade-burst', null, 1);
      return;
    }
    this.fx(host, s, 'shade-thorns', s.def.sfx.impact, d.burstRadiusM);
    const near = this.enemiesWithin(s, d.burstRadiusM, host);
    // The thorns find whoever struck it, however far off they stood.
    const striker = near.some((f) => f.id === attackerId) ? undefined : this.find(host, attackerId);
    if (striker) this.fx(host, s, 'shade-thorns', null, 0.9, striker);
    for (const f of striker ? [...near, striker] : near)
      this.hit(
        host,
        s.casterId,
        f.id,
        s.def.payload,
        unit(f.x - s.x, f.y - s.y),
        s.def.look?.hitFlash,
        s.ability,
        s.def,
      );
  }

  // ---- Shared ------------------------------------------------------------------------------------------------------------------------------

  private drop(s: Shade): void {
    const i = this.list.indexOf(s);
    if (i >= 0) this.list.splice(i, 1);
  }

  private end(s: Shade, burst: boolean): void {
    s.goneS = 0;
    s.burst = burst;
    s.vx = 0;
    s.vy = 0;
  }

  private fx(host: AbilityHost, s: Shade, vfx: string, sfx: string | null, radiusM: number, at: Vec2 = s): void {
    host.emit({ kind: 'impact', ability: s.ability, look: s.def.look, vfx, sfx, x: at.x, y: at.y, radiusM });
  }

  private enemiesWithin(s: Shade, radiusM: number, host: AbilityHost, at: Vec2 = s): AbilityTarget[] {
    return host
      .fighters()
      .filter(
        (f) =>
          f.hittable &&
          !parseShadeId(f.id) &&
          !this.friendly(f, s.casterId, host) &&
          Math.hypot(f.x - at.x, f.y - at.y) <= radiusM + f.radiusM,
      );
  }

  /** Move toward a spot at up to `mps`, turning aside for whatever stands in the way. False when nothing it tries gets it on. */
  private walk(s: Shade, to: Vec2, mps: number, dtS: number, host: AbilityHost): boolean {
    const gap = Math.hypot(to.x - s.x, to.y - s.y);
    const step = Math.min(mps * dtS, gap);
    if (step < 1e-4) {
      s.vx = 0;
      s.vy = 0;
      return true;
    }
    const base = Math.atan2(to.y - s.y, to.x - s.x);
    for (const turn of TURNS) {
      const a = base + turn * (s.k % 2 === 0 ? 1 : -1);
      const u = { x: Math.cos(a), y: Math.sin(a) };
      if (host.blocked(s, { x: s.x + u.x * (step + PROBE_M), y: s.y + u.y * (step + PROBE_M) }) !== null) continue;
      s.x += u.x * step;
      s.y += u.y * step;
      s.vx = (u.x * step) / dtS;
      s.vy = (u.y * step) / dtS;
      s.dx = u.x;
      s.dy = u.y;
      return true;
    }
    s.vx = 0;
    s.vy = 0;
    return false;
  }

  private face(s: Shade, at: Vec2): void {
    const u = unit(at.x - s.x, at.y - s.y);
    s.dx = u.x;
    s.dy = u.y;
  }

  private find(host: AbilityHost, id: string | null): AbilityTarget | undefined {
    return id === null ? undefined : host.fighters().find((f) => f.id === id && f.hittable);
  }

  /** `veil` over every enemy's eyes at once, wherever they are; his own side only sees the arena sink for that moment. */
  private darken(casterId: string, def: AbilityDef, veil: VeilSpec, at: Vec2, host: AbilityHost): void {
    this.list = this.list.filter((s) => s.kind !== 'dusk' || s.casterId !== casterId);
    this.add('dusk', casterId, def, at, { x: 1, y: 0 }, { lifeS: veil.blackS + DUSK_TAIL_S });
    for (const f of host.fighters())
      if (f.hittable && !parseShadeId(f.id) && !this.friendly(f, casterId, host)) host.shroud?.(f.id, veil);
  }

  // ---- Shadow Veil -------------------------------------------------------------------------------------------------------------------------

  private startRush(casterId: string, def: AbilityDef, d: ShadowRushDelivery, at: Vec2, dir: Vec2, host: AbilityHost) {
    const foe = this.nearest(casterId, at, d.distanceM, host);
    const to = foe ? unit(foe.x - at.x, foe.y - at.y) : dir;
    // Long enough to come out behind whoever he is going through, and no shorter than a real dash.
    const wantM = foe ? Math.hypot(foe.x - at.x, foe.y - at.y) + foe.radiusM + d.pastM : d.distanceM;
    const lengthM = Math.min(d.distanceM + d.pastM, Math.max(d.distanceM * 0.5, wantM));
    host.face?.(casterId, to);
    if (!this.remote) this.darken(casterId, def, d.veil, at, host);
    this.add('rush', casterId, def, at, to, {
      lifeS: lengthM / d.speedMps,
      radiusM: d.passRadiusM,
      vx: to.x * d.speedMps,
      vy: to.y * d.speedMps,
    });
  }

  private stepRush(s: Shade, d: ShadowRushDelivery, host: AbilityHost): void {
    const at = host.position(s.casterId);
    s.x = at.x;
    s.y = at.y;
    for (const f of this.enemiesWithin(s, d.passRadiusM, host)) {
      if (s.caught.has(f.id)) continue;
      s.caught.set(f.id, s.ageS);
      this.fx(host, s, 'shade-pass', s.def.sfx.impact, 0.9, f);
    }
    if (s.ageS < s.lifeS) {
      host.drive(s.casterId, { x: s.vx, y: s.vy }, 0);
      return;
    }
    host.drive(s.casterId, null, 0);
    // Whole again, and already turned on the nearest of those he went through.
    const back = [...s.caught.keys()]
      .flatMap((id) => this.find(host, id) ?? [])
      .sort((a, b) => Math.hypot(a.x - at.x, a.y - at.y) - Math.hypot(b.x - at.x, b.y - at.y))[0];
    if (back) host.face?.(s.casterId, unit(back.x - at.x, back.y - at.y));
    this.fx(host, s, 'shade-reform', null, 1);
    this.end(s, false);
  }

  // ---- Shadow Storm ------------------------------------------------------------------------------------------------------------------------

  private startStorm(
    casterId: string,
    def: AbilityDef,
    d: ShadowStormDelivery,
    at: Vec2,
    dir: Vec2,
    host: AbilityHost,
  ) {
    this.darken(casterId, def, d.dark, at, host);
    for (let k = 0; k < d.count; k++) {
      const side = d.count > 1 ? (k / (d.count - 1)) * 2 - 1 : 0;
      const want = {
        x: at.x + dir.x * d.aheadM - dir.y * side * d.spreadM,
        y: at.y + dir.y * d.aheadM + dir.x * side * d.spreadM,
      };
      const stop = host.blocked(at, want, false);
      const reach = stop === null ? 1 : Math.max(0.15, stop * 0.85);
      const spot = { x: at.x + (want.x - at.x) * reach, y: at.y + (want.y - at.y) * reach };
      const s = this.add('storm', casterId, def, spot, dir, {
        k,
        lifeS: d.durationS,
        radiusM: d.radiusM,
        // Each sets off its own way: outward, then wherever its own drift takes it.
        angle: Math.atan2(dir.y, dir.x) + side * 1.1,
      });
      this.fx(host, s, 'shade-storm', k === 0 ? def.sfx.impact : null, d.radiusM);
    }
  }

  private stepStorm(s: Shade, d: ShadowStormDelivery, dtS: number, host: AbilityHost): void {
    if (s.ageS >= s.lifeS) {
      this.end(s, false);
      return;
    }
    // A slow weave of its own: it follows nobody, and the two never move alike.
    const phase = s.k * 2.3 + 0.7;
    s.angle += (Math.sin(s.ageS * (0.9 + s.k * 0.35) + phase) * 1.3 + Math.sin(s.ageS * 2.1 + phase * 2) * 0.6) * dtS;
    const ahead = { x: s.x + Math.cos(s.angle) * (d.radiusM * 0.6), y: s.y + Math.sin(s.angle) * (d.radiusM * 0.6) };
    if (host.blocked(s, ahead, false) !== null || host.standable?.(ahead, false) === false) {
      s.angle += (s.k % 2 === 0 ? 1 : -1) * 5 * dtS;
      s.vx = 0;
      s.vy = 0;
    } else {
      s.vx = Math.cos(s.angle) * d.speedMps;
      s.vy = Math.sin(s.angle) * d.speedMps;
      s.x += s.vx * dtS;
      s.y += s.vy * dtS;
    }
    for (const f of this.enemiesWithin(s, d.radiusM, host)) {
      if ((s.caught.get(f.id) ?? Number.NEGATIVE_INFINITY) > s.ageS) continue;
      const fresh = !s.caught.has(f.id);
      s.caught.set(f.id, s.ageS + STORM_AGAIN_S);
      host.shroud?.(f.id, d.veil);
      if (fresh) this.fx(host, s, 'shade-pass', s.def.sfx.impact, 1.2, f);
    }
  }

  // ---- Shadow Jutsu ------------------------------------------------------------------------------------------------------------------------

  private startDuet(casterId: string, def: AbilityDef, d: ShadowDuetDelivery, at: Vec2, dir: Vec2, host: AbilityHost) {
    const foe = this.nearest(casterId, at, def.aimRangeM, host);
    const to = foe ? unit(foe.x - at.x, foe.y - at.y) : dir;
    d.scripts.forEach((_, k) => {
      const side = k % 2 === 0 ? 1 : -1;
      const beside = { x: at.x - to.y * side * d.besideM, y: at.y + to.x * side * d.besideM };
      const free = host.blocked(at, beside) === null ? beside : at;
      const s = this.add('clone', casterId, def, free, to, {
        k,
        targetId: foe?.id ?? null,
        lifeS: d.maxRunS,
        angle: side * FLANK_RAD,
        // They set off a beat apart, so their blows fall between each other's.
        waitS: 0.12 + k * BLOW_WIND_S,
      });
      this.fx(host, s, 'shade-rise', null, 0.9);
    });
  }

  private stepClone(s: Shade, d: ShadowDuetDelivery, dtS: number, host: AbilityHost): void {
    const foe = this.find(host, s.targetId);
    const script = d.scripts[s.k] ?? [];
    if (!foe || s.step >= script.length) {
      this.end(s, false);
      return;
    }
    s.waitS -= dtS;
    if (s.step === 0 && s.act === null && s.waitS > 0) return;
    // Its own side of the target, reckoned from where he himself stands, so the two never share a path.
    const me = host.position(s.casterId);
    const base = Math.atan2(me.y - foe.y, me.x - foe.x);
    const away = foe.radiusM + STANDOFF_M;
    const spot = { x: foe.x + Math.cos(base + s.angle) * away, y: foe.y + Math.sin(base + s.angle) * away };
    if (s.act === null) {
      const near = Math.hypot(spot.x - s.x, spot.y - s.y) <= FLANK_REACHED_M;
      if (!near) {
        // Too long on the way (the target ran, or something is in between): it comes apart.
        if (s.ageS > s.lifeS + s.step * (BLOW_S + d.gapS) || !this.walk(s, spot, d.runMps, dtS, host))
          this.end(s, false);
        return;
      }
      this.face(s, foe);
      if (s.waitS > 0) {
        s.vx = 0;
        s.vy = 0;
        return;
      }
      s.act = script[s.step] ?? null;
      s.actK = 0;
      return;
    }
    const before = s.actK * BLOW_S;
    s.actK = Math.min(1, s.actK + dtS / BLOW_S);
    s.vx = 0;
    s.vy = 0;
    if (before < BLOW_WIND_S && s.actK * BLOW_S >= BLOW_WIND_S) {
      this.face(s, foe);
      const last = s.step === script.length - 1;
      if (Math.hypot(foe.x - s.x, foe.y - s.y) <= d.reachM + foe.radiusM) {
        const to = { x: s.dx, y: s.dy };
        const payload = last ? d.finish : s.def.payload;
        if (this.hit(host, s.casterId, foe.id, payload, to, s.def.look?.hitFlash, s.ability, s.def))
          this.fx(host, s, last ? 'shade-finish' : 'shade-blow', s.def.sfx.impact, last ? 1.3 : 0.7, foe);
      }
    }
    if (s.actK < 1) return;
    s.act = null;
    s.actK = 0;
    s.step++;
    s.waitS = d.gapS;
    s.angle += FLANK_STEP_RAD * Math.sign(s.angle);
  }

  // ---- Shadow Step Feint -------------------------------------------------------------------------------------------------------------------

  private startFeint(
    casterId: string,
    def: AbilityDef,
    d: ShadowFeintDelivery,
    at: Vec2,
    dir: Vec2,
    host: AbilityHost,
  ): void {
    this.list = this.list.filter((s) => s.kind !== 'feint' || s.casterId !== casterId);
    const foe = this.nearest(casterId, at, 12, host);
    const facing = foe ? unit(foe.x - at.x, foe.y - at.y) : dir;
    const input = host.moveInput?.(casterId);
    // Where he is steering; otherwise off to one side of the enemy, past its shoulder.
    const steered = input && Math.hypot(input.x, input.y) > 0.35 ? unit(input.x, input.y) : null;
    const side = this.rng() < 0.5 ? 1 : -1;
    const ways = steered
      ? [steered, unit(-facing.y * side, facing.x * side)]
      : [1, -1].map((k) => unit(facing.x * 0.45 - facing.y * side * k, facing.y * 0.45 + facing.x * side * k));
    let landed: Vec2 | null = null;
    for (const way of [...ways, { x: -facing.x, y: -facing.y }]) {
      const want = { x: at.x + way.x * d.stepM, y: at.y + way.y * d.stepM };
      const stop = host.blocked(at, want);
      if (stop !== null && stop < 0.45) continue;
      const k = stop === null ? 1 : stop * 0.85;
      landed = host.teleport?.(casterId, { x: at.x + way.x * d.stepM * k, y: at.y + way.y * d.stepM * k }) ?? null;
      if (landed) break;
    }
    const s = this.add('feint', casterId, def, at, facing, { targetId: foe?.id ?? null, lifeS: d.standS });
    const now = landed ?? at;
    if (foe) host.face?.(casterId, unit(foe.x - now.x, foe.y - now.y));
    this.fx(host, s, 'shade-reform', null, 1, now);
  }

  private stepFeint(s: Shade, d: ShadowFeintDelivery, dtS: number, host: AbilityHost): void {
    if (s.ageS >= s.lifeS) {
      this.end(s, false);
      this.fx(host, s, 'shade-fade', null, 1);
      return;
    }
    const foe = this.find(host, s.targetId);
    s.act = null;
    if (foe && Math.hypot(foe.x - s.x, foe.y - s.y) > FEINT_STOP_M + foe.radiusM) {
      this.walk(s, foe, d.walkMps, dtS, host);
      return;
    }
    s.vx = 0;
    s.vy = 0;
    if (!foe) return;
    // Over its mark with the blow drawn back: it never lands one.
    this.face(s, foe);
    s.act = 'feint';
    s.actK = 0;
  }

  // ---- Shadow Execution --------------------------------------------------------------------------------------------------------------------

  private startField(casterId: string, def: AbilityDef, d: ShadowExecutionDelivery, at: Vec2, host: AbilityHost): void {
    this.list = this.list.filter((s) => (s.kind !== 'field' && s.kind !== 'wraith') || s.casterId !== casterId);
    const s = this.add('field', casterId, def, at, { x: 1, y: 0 }, { lifeS: d.durationS, radiusM: d.radiusM });
    s.waitS = FIELD_RISE_S * 0.6;
    this.fx(host, s, 'shade-field', def.sfx.impact, d.radiusM);
  }

  private stepField(s: Shade, d: ShadowExecutionDelivery, dtS: number, host: AbilityHost): void {
    const wraiths = this.shades.filter((w) => w.kind === 'wraith' && w.casterId === s.casterId && w.goneS === null);
    if (s.ageS >= s.lifeS) {
      for (const w of wraiths) this.end(w, false);
      this.end(s, false);
      return;
    }
    const enemies = this.enemiesWithin(s, Number.POSITIVE_INFINITY, host);
    for (const f of enemies) host.gloom?.(f.id, d.gloom);
    s.waitS -= dtS;
    s.angle -= dtS;
    const inside = enemies.filter((f) => Math.hypot(f.x - s.x, f.y - s.y) <= d.radiusM);
    if (inside.length > 0 && s.waitS <= 0 && wraiths.length < d.clones && s.ageS < s.lifeS - LAST_RISE_S) {
      // Whoever has the fewest round them gets the next one.
      const round = (f: AbilityTarget): number => wraiths.filter((w) => w.targetId === f.id).length;
      const foe = inside.reduce((a, b) => (round(b) < round(a) ? b : a));
      const spot = this.ringSpot(foe, d.ringM, wraiths, host);
      if (spot) {
        const script = d.scripts[s.step % d.scripts.length] ?? [];
        const w = this.add('wraith', s.casterId, s.def, spot.at, unit(foe.x - spot.at.x, foe.y - spot.at.y), {
          k: s.step,
          targetId: foe.id,
          lifeS: RING_S,
          angle: spot.angle,
          script,
          step: -1,
        });
        this.fx(host, w, 'shade-rise', s.def.sfx.release, 0.9);
        s.step++;
      }
      s.waitS = d.everyS;
    }
    // One or two at a time, whoever has waited longest first.
    if (s.angle <= 0 && wraiths.filter((w) => w.step >= 0).length < d.atOnce) {
      const next = wraiths.filter((w) => w.step < 0 && w.ageS >= RISE_S).sort((a, b) => b.ageS - a.ageS)[0];
      if (next) {
        next.step = 0;
        next.waitS = 0;
        s.angle = d.turnS;
      }
    }
  }

  /** The free spot on the ring round `foe` that is furthest from the wraiths already standing there. */
  private ringSpot(
    foe: AbilityTarget,
    ringM: number,
    others: readonly Shade[],
    host: AbilityHost,
  ): { at: Vec2; angle: number } | null {
    let best: { at: Vec2; angle: number } | null = null;
    let bestM = 0.7; // never on top of another
    const from = this.rng() * Math.PI * 2;
    for (let i = 0; i < 8; i++) {
      const angle = from + (i / 8) * Math.PI * 2;
      const at = { x: foe.x + Math.cos(angle) * ringM, y: foe.y + Math.sin(angle) * ringM };
      if (host.blocked(foe, at) !== null || host.standable?.(at, false) === false) continue;
      const gap = Math.min(ringM * 2, ...others.map((w) => Math.hypot(w.x - at.x, w.y - at.y)));
      if (gap > bestM) {
        bestM = gap;
        best = { at, angle };
      }
    }
    return best;
  }

  private stepWraith(s: Shade, d: ShadowExecutionDelivery, dtS: number, host: AbilityHost): void {
    const foe = this.find(host, s.targetId);
    const field = this.shades.find((f) => f.kind === 'field' && f.casterId === s.casterId && f.goneS === null);
    // It only lives round an enemy who is still in the smoke.
    if (
      !foe ||
      !field ||
      s.ageS >= s.lifeS ||
      s.step >= s.script.length ||
      Math.hypot(foe.x - field.x, foe.y - field.y) > d.radiusM
    ) {
      this.end(s, false);
      return;
    }
    s.vx = 0;
    s.vy = 0;
    if (s.ageS < RISE_S) return;
    if (s.step < 0) {
      s.angle += CIRCLE_RAD_S * (s.k % 2 === 0 ? 1 : -1) * dtS;
      const spot = { x: foe.x + Math.cos(s.angle) * d.ringM, y: foe.y + Math.sin(s.angle) * d.ringM };
      this.walk(s, spot, d.runMps * 0.4, dtS, host);
      this.face(s, foe);
      return;
    }
    if (s.act === null) {
      s.waitS -= dtS;
      const gap = Math.hypot(foe.x - s.x, foe.y - s.y);
      if (gap > foe.radiusM + STANDOFF_M) {
        this.walk(s, foe, d.runMps, dtS, host);
        return;
      }
      this.face(s, foe);
      if (s.waitS > 0) return;
      s.act = s.script[s.step] ?? null;
      s.actK = 0;
      return;
    }
    const before = s.actK * BLOW_S;
    s.actK = Math.min(1, s.actK + dtS / BLOW_S);
    if (before < BLOW_WIND_S && s.actK * BLOW_S >= BLOW_WIND_S) {
      this.face(s, foe);
      if (Math.hypot(foe.x - s.x, foe.y - s.y) <= d.reachM + foe.radiusM) {
        const blade = isBladeBlow(s.act);
        const payload = blade ? d.blade : s.def.payload;
        if (this.hit(host, s.casterId, foe.id, payload, { x: s.dx, y: s.dy }, s.def.look?.hitFlash, s.ability, s.def))
          this.fx(host, s, 'shade-blow', blade ? 'shade-blade-cut' : 'shade-wraith-blow', 0.7, foe);
      }
    }
    if (s.actK < 1) return;
    s.act = null;
    s.actK = 0;
    s.step++;
    s.waitS = d.gapS;
  }
}
