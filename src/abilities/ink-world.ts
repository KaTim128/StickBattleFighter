import type {
  AbilityDef,
  BullDelivery,
  MasterpieceDelivery,
  SerpentDelivery,
  SummonSpec,
  VortexDelivery,
} from './ability-def';
import type { AbilityHost, AbilityTarget } from './ability-world';
import { beastEntry, floorCentre, onFloor } from './beast-arrival';

type Vec2 = { x: number; y: number };

/**
 * Inkmaster's living ink (new fighter): the serpent, the bull, the cyclone and the Masterpiece ritual. They are
 * simulated here and drawn from this state by the VFX layer, so they behave identically against human and AI fighters.
 * Every hit goes through `AbilityHost.hitFighter` (the shared combat engine); nothing here damages anyone directly.
 */

/** The serpent's body is this many metres long, drawn along its recent path. */
export const SERPENT_LENGTH_M = 3.4;
/** The bull never comes closer than this to the edge of the map, metres. */
export /** How far ahead, and how far to each side of its spine, a leaping beast looks for something in its way. */
const LEAP_LOOK_M = 1.5;
/** How often it re-plans its way round obstacles, how much sharper it turns while doing so, and its pace through the corners (share of full). */
const ROUTE_EVERY_S = 0.3;
const ROUTE_TURN = 3;
const ROUTE_PACE = 0.6;
const LEAP_PROBES_M = [0, -0.55, 0.55] as const;
/** Extra ground a leap may stretch to when its usual length would come down on the thing (a car met end-on), metres. */
const LEAP_STRETCH_M = [0, 1.3, 2.6] as const;
/** A rampaging beast breaks fragile things this far ahead of its middle, and this far round that point. */
const SMASH_AHEAD_M = 0.8;
const SMASH_RADIUS_M = 0.9;
const BULL_MARGIN_M = 1.6;
/**
 * Its body on the floor (owner, 26/12/2026: it stood half inside the ruins and on the wall): circles along its length, metres ahead of its middle and how wide.
 */
const BODY_M = [
  { ahead: 1.15, r: 0.5 },
  { ahead: 0.1, r: 0.6 },
  { ahead: -0.9, r: 0.45 },
] as const;
/** Caught against something, it steps clear: how far it looks for room, and how fast it moves there. */
const MAKE_ROOM_M = [0.15, 0.35, 0.6, 0.9, 1.3, 1.8] as const;
const MAKE_ROOM_MPS = 3.5;
/** A long beast's ram reaches forward from its middle to its head, this far ahead. */
const HORNS_AHEAD_M = 0.7;
/** How long an arriving beast takes to fade into view. */
const ARRIVE_FADE_S = 0.45;
/** After its horns land the bull holds as a bursting splash of ink this long. */
export const BULL_BURST_S = 0.55;
/** How long the ink trail behind the bull is, metres. */
export const BULL_TRAIL_M = 5;
/** A bitten target's wrap and a missed bite both leave the serpent this long before it may bite again. */
const BITE_PAUSE_S = 0.7;
/** The serpent fades out over this long once it has finished. */
export const INK_FADE_S = 0.6;
/** The vortex fades after its collapse over this long. */
/** How far in front of the painter the great scroll hangs: within reach of the brush, metres. */
const PAGE_AHEAD_M = 1.7;

/** How long a spoilt painting takes to run off its scroll, seconds. */
export const RUIN_S = 1.1;
export const COLLAPSE_S = 0.7;

export interface Serpent {
  readonly id: string;
  hp: number;
  readonly casterId: string;
  readonly def: AbilityDef;
  readonly spec: SerpentDelivery;
  x: number;
  y: number;
  heading: number;
  ageS: number;
  /** Drawn stroke by stroke ('form'), hunting, wrapped round its prey, or dissolving. */
  phase: 'form' | 'hunt' | 'wrap' | 'fade';
  phaseS: number;
  targetId: string | null;
  biteReadyS: number;
  /** Where it was drawn (the brush point), and its recent path, newest first. */
  readonly home: Vec2;
  readonly trail: Vec2[];
  /** It has coiled round someone: when it lets go it dissolves where it stands (never slides back to where it was drawn). */
  wrapped: boolean;
}

export interface Bull {
  readonly id: string;
  hp: number;
  readonly casterId: string;
  readonly def: AbilityDef;
  readonly spec: BullDelivery;
  x: number;
  y: number;
  heading: number;
  /** Metres per second along its heading (it builds up to a full charge and bleeds off again when it misses). */
  speed: number;
  /** -1..1: how hard it is turning right now (the body leans into the corner). */
  lean: number;
  /** How far its legs have cycled (grows with the ground it covers, so the gallop matches its speed). */
  gait: number;
  ageS: number;
  /** Rises from a burst of ink, paws the ground and snorts, charges, rams (a hit) or slows (a miss), then scatters into ink. */
  phase: 'form' | 'paw' | 'charge' | 'ram' | 'slow' | 'turn' | 'fade';
  phaseS: number;
  targetId: string | null;
  /** Its curved charge (the Ancient Bison): the planned arc, how far along it is, and what it has corrected. */
  readonly arc: ChargeArc;
  /** Fighters it has already swept past (a dodged charge does not hit the same one twice). */
  readonly passed: Set<string>;
  /** A rampaging bull (the Ancient Bison): when it last struck each fighter, in its own age (seconds). */
  readonly struckAt: Map<string, number>;
  /** Where the horns landed, or null. */
  burstAt: Vec2 | null;
  /** Ground still to cover in the leap over something small, or 0 when its feet are down. */
  leapM: number;
  /** The whole length of the leap it is in (or was last in), so the arc can be drawn. */
  leapSpanM: number;
  /** The waypoint it is making for round something it cannot leap (null: straight at its target), and how old that answer is. */
  route: Vec2 | null;
  routeAgeS: number;
  /** Where it rose from, or where an arriving one stopped. */
  readonly home: Vec2;
  /** Galloping in from the floor's edge (`BullDelivery.arrive`): the way in; null for one that rose where it stands. */
  readonly arrive: Vec2 | null;
  /** 0..1 how much of it has crossed into the map: it is drawn that faded until it is all inside. */
  shown: number;
  /** Where its body has been, newest first: dust and ink follow this path behind it. */
  readonly trail: Vec2[];
}

export interface ChargeArc {
  /** Which way the arc bulges (+1 or -1), chosen as the head goes down. */
  side: number;
  /** Radians of turn per metre run. */
  curvature: number;
  /** Metres from the start to the mark, and metres run so far. */
  markM: number;
  runM: number;
  correctedRad: number;
  /** The path is fixed and drawn on the floor. */
  locked: boolean;
  /** Seconds since it went past the mark. */
  pastS: number;
}

export const newArc = (): ChargeArc => ({
  side: 0,
  curvature: 0,
  markM: 0,
  runM: 0,
  correctedRad: 0,
  locked: false,
  pastS: 0,
});

/** A mark this close still gets a run-up's worth of arc. */
const MIN_CHORD_M = 4;
/** How fast it swings its body onto the planned line while its head is down, rad/s. */
const LINE_UP_RAD_PER_S = 4;
/** Turning round: at least and at most this long, and how squarely it must face its mark before its head goes down. */
const TURN_MIN_S = 0.35;
const TURN_MAX_S = 2.5;
/** Walking round something this long, it gives up and charges from where it is. */
const ROUTE_MAX_S = 4;
const TURN_FACING_RAD = 0.25;

export interface Vortex {
  readonly casterId: string;
  readonly def: AbilityDef;
  readonly spec: VortexDelivery;
  x: number;
  y: number;
  ageS: number;
  sinceTickS: number;
  collapsed: boolean;
  /** Seconds since the collapse (0 before). */
  collapseS: number;
}

/** A stick figure being brushed onto the floor (Ink Clone): quick strokes, then the clone rises from its pool. */
export interface DrawnFigure {
  readonly casterId: string;
  readonly def: AbilityDef;
  readonly spec: SummonSpec;
  x: number;
  y: number;
  ageS: number;
}

/** A brush slash cutting through the air in front of Inkmaster (Ink Slash): drawn for a moment, then gone. */
export interface InkSlash {
  readonly x: number;
  readonly y: number;
  readonly dirX: number;
  readonly dirY: number;
  readonly reachM: number;
  /** Which slash of the three this is (0 = left to right, 1 = back the other way, 2 = a wide overhead cut). */
  readonly index: number;
  ageS: number;
}

export interface Masterpiece {
  readonly casterId: string;
  readonly def: AbilityDef;
  readonly drawS: number;
  readonly summon: MasterpieceDelivery['summon'];
  /** Where the scroll hangs, in front of the caster. */
  x: number;
  y: number;
  ageS: number;
  /** The monster has torn out: the scroll tears and fades for this long. */
  awakenS: number;
  /** The painting was spoilt before it was finished: the ink runs off the page for this long, and nothing comes of it. */
  ruinS: number;
  /** The painter's health as the last stroke went down (a blow that hurts him spoils a `breaksOnHit` painting). */
  hp: number;
  /** Where the artist stands (an ink stream runs from his brush to the scroll). */
  cx: number;
  cy: number;
}

const norm = (v: Vec2): Vec2 => {
  const l = Math.hypot(v.x, v.y) || 1;
  return { x: v.x / l, y: v.y / l };
};

/** Shortest signed angle from `a` to `b`. */
const angleDiff = (a: number, b: number): number => {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
};

export class InkWorld {
  readonly serpents: Serpent[] = [];
  readonly bulls: Bull[] = [];
  readonly vortices: Vortex[] = [];
  readonly masterpieces: Masterpiece[] = [];
  readonly figures: DrawnFigure[] = [];
  readonly slashes: InkSlash[] = [];
  /** A wrapped target cannot be wrapped again until this world time. */
  private readonly wrapImmuneUntilS = new Map<string, number>();
  private nowS = 0;

  constructor(
    private readonly nearestEnemy: (
      casterId: string,
      at: Vec2,
      rangeM: number,
      host: AbilityHost,
    ) => AbilityTarget | null,
    private readonly friendly: (f: AbilityTarget, casterId: string, host: AbilityHost) => boolean,
  ) {}

  /** Does `casterId` have anything of this ability still running (its cooldown waits for it)? */
  runningIds(casterId: string): string[] {
    const ids: string[] = [];
    for (const v of this.vortices) if (v.casterId === casterId) ids.push(v.def.id);
    for (const m of this.masterpieces) if (m.casterId === casterId) ids.push(m.def.id);
    return ids;
  }

  /** Start one of the ink deliveries; false if `def` is not one. */
  release(casterId: string, def: AbilityDef, aim: Vec2, host: AbilityHost): boolean {
    const d = def.delivery;
    const at = host.position(casterId);
    const dir = norm({ x: aim.x - at.x, y: aim.y - at.y });
    switch (d.type) {
      case 'serpent': {
        const home = { x: at.x + dir.x * 1.1, y: at.y + dir.y * 1.1 };
        this.serpents.push({
          id: `ink-serpent-${++this.creatureSeq}`,
          hp: d.hp,
          casterId,
          def,
          spec: d,
          x: home.x,
          y: home.y,
          heading: Math.atan2(dir.y, dir.x),
          ageS: 0,
          phase: 'form',
          phaseS: 0,
          targetId: null,
          biteReadyS: 0,
          home,
          trail: [{ ...home }],
          wrapped: false,
        });
        return true;
      }
      case 'bull': {
        // One bull per caster: a new drawing replaces the old one.
        for (let i = this.bulls.length - 1; i >= 0; i--)
          if (this.bulls[i]!.casterId === casterId) this.bulls.splice(i, 1);
        const want = d.spawnM;
        const block = host.blocked(at, { x: at.x + dir.x * want, y: at.y + dir.y * want });
        const reach = block === null ? want : Math.max(1, want * block - 0.6);
        const size = host.bounds?.();
        const entry =
          d.arrive && size
            ? beastEntry(at, size, d.arrive.edgeM, d.arrive.runM, (from, to) => !this.clearRun(host, from, to))
            : null;
        const home = entry?.to ?? { x: at.x + dir.x * reach, y: at.y + dir.y * reach };
        const from = entry?.from ?? home;
        const foe = this.nearestEnemy(casterId, home, 30, host);
        this.bulls.push({
          id: `ink-bull-${++this.creatureSeq}`,
          arc: newArc(),
          hp: d.hp,
          casterId,
          def,
          spec: d,
          x: from.x,
          y: from.y,
          heading: entry
            ? Math.atan2(entry.inward.y, entry.inward.x)
            : foe
              ? Math.atan2(foe.y - home.y, foe.x - home.x)
              : Math.atan2(dir.y, dir.x),
          arrive: entry?.inward ?? null,
          shown: entry ? 0 : 1,
          speed: 0,
          lean: 0,
          gait: 0,
          ageS: 0,
          phase: 'form',
          phaseS: 0,
          targetId: foe?.id ?? null,
          passed: new Set(),
          struckAt: new Map(),
          burstAt: null,
          leapM: 0,
          leapSpanM: 0,
          route: null,
          routeAgeS: ROUTE_EVERY_S,
          home,
          trail: [{ ...from }],
        });
        return true;
      }
      case 'vortex': {
        const want = Math.min(d.placeM, Math.hypot(aim.x - at.x, aim.y - at.y));
        const end = { x: at.x + dir.x * want, y: at.y + dir.y * want };
        const block = host.blocked(at, end);
        const reach = block === null ? want : Math.max(0, want * block - 0.5);
        this.vortices.push({
          casterId,
          def,
          spec: d,
          x: at.x + dir.x * reach,
          y: at.y + dir.y * reach,
          ageS: 0,
          sinceTickS: 0,
          collapsed: false,
          collapseS: 0,
        });
        return true;
      }
      case 'summon': {
        // Ink Clone: a stick figure is drawn on the floor first, then the clone rises where it was drawn.
        this.figures.push({ casterId, def, spec: d, x: at.x + dir.x * 1.9, y: at.y + dir.y * 1.9, ageS: 0 });
        return true;
      }
      case 'masterpiece': {
        this.masterpieces.push({
          casterId,
          def,
          drawS: d.drawS,
          summon: d.summon,
          x: at.x + dir.x * PAGE_AHEAD_M,
          y: at.y + dir.y * PAGE_AHEAD_M,
          ageS: 0,
          awakenS: 0,
          ruinS: 0,
          hp: host.fighters().find((f) => f.id === casterId)?.hp ?? 0,
          cx: at.x,
          cy: at.y,
        });
        return true;
      }
      default:
        return false;
    }
  }

  /** Everything of this caster ends (it fell, or the battle reset). */
  /** A brush slash for the ink look (the hit itself is the ability's strike): shown briefly in front of the caster. */
  slash(at: Vec2, dir: Vec2, reachM: number, index = 0): void {
    this.slashes.push({ x: at.x, y: at.y, dirX: dir.x, dirY: dir.y, reachM, index, ageS: 0 });
  }

  private creatureSeq = 0;

  /**
   * Kurojin's attack-capable creatures that can be struck right now (the serpent hunting or coiled, the bull pawing or charging): where they are and
   * how big, so melee, projectiles and the like can hurt them (spec 5.5). Creatures still forming or already dissolving are not targets.
   */
  creatures(): {
    id: string;
    kind: 'serpent' | 'bull';
    casterId: string;
    x: number;
    y: number;
    radiusM: number;
    hp: number;
  }[] {
    const out: {
      id: string;
      kind: 'serpent' | 'bull';
      casterId: string;
      x: number;
      y: number;
      radiusM: number;
      hp: number;
    }[] = [];
    for (const s of this.serpents)
      if ((s.phase === 'hunt' || s.phase === 'wrap') && s.hp > 0)
        out.push({
          id: s.id,
          kind: 'serpent',
          casterId: s.casterId,
          x: s.x,
          y: s.y,
          radiusM: Math.max(0.5, s.spec.radiusM),
          hp: s.hp,
        });
    for (const b of this.bulls)
      if (
        (b.phase === 'paw' || b.phase === 'charge' || (b.spec.curve && (b.phase === 'slow' || b.phase === 'turn'))) &&
        b.hp > 0
      )
        out.push({
          id: b.id,
          kind: 'bull',
          casterId: b.casterId,
          x: b.x,
          y: b.y,
          radiusM: Math.max(0.7, b.spec.radiusM * (b.spec.rampage ? 0.7 : 1)),
          hp: b.hp,
        });
    return out;
  }

  /**
   * Damage one creature. At zero it is defeated: its pending attack ends with it (a serpent coiled round someone lets go; the bull's charge is
   * cancelled), it bursts into ink, and nothing it had queued can land later. Returns true when this blow defeated it.
   */
  hurtCreature(id: string, damage: number, host: AbilityHost): boolean {
    const s = this.serpents.find((x) => x.id === id);
    const b = s ? undefined : this.bulls.find((x) => x.id === id);
    const creature = s ?? b;
    if (!creature || creature.hp <= 0 || damage <= 0) return false;
    creature.hp -= damage;
    if (creature.hp > 0) return false;
    creature.hp = 0;
    if (s) {
      this.fade(s, host); // lets go of anyone it had wrapped
      s.biteReadyS = 1e9;
    } else if (b) {
      b.speed = 0;
      this.bullFade(b, host);
    }
    host.emit({
      kind: 'impact',
      ability: creature.def.id,
      look: creature.def.look,
      vfx: 'ink-splash',
      sfx: 'ink-splash',
      x: creature.x,
      y: creature.y,
      radiusM: 1.3,
    });
    return true;
  }

  clearOf(casterId: string): void {
    for (const list of [this.serpents, this.bulls, this.vortices, this.masterpieces, this.figures] as {
      casterId: string;
    }[][])
      for (let i = list.length - 1; i >= 0; i--) if (list[i]!.casterId === casterId) list.splice(i, 1);
  }

  clear(): void {
    this.serpents.length = 0;
    this.bulls.length = 0;
    this.vortices.length = 0;
    this.masterpieces.length = 0;
    this.figures.length = 0;
    this.slashes.length = 0;
    this.wrapImmuneUntilS.clear();
  }

  /** Is the caster still standing? Everything it drew ends the moment it falls. */
  private casterStanding(casterId: string, host: AbilityHost): boolean {
    return host.fighters().some((f) => f.id === casterId && f.hittable);
  }

  update(dtS: number, host: AbilityHost): void {
    this.nowS += dtS;
    this.updateSerpents(dtS, host);
    this.updateBulls(dtS, host);
    this.updateVortices(dtS, host);
    this.updateMasterpieces(dtS, host);
    this.updateFigures(dtS, host);
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      this.slashes[i]!.ageS += dtS;
      if (this.slashes[i]!.ageS > 0.4) this.slashes.splice(i, 1);
    }
  }

  private updateSerpents(dtS: number, host: AbilityHost): void {
    for (let i = this.serpents.length - 1; i >= 0; i--) {
      const s = this.serpents[i]!;
      s.ageS += dtS;
      s.phaseS += dtS;
      s.biteReadyS = Math.max(0, s.biteReadyS - dtS);
      if (!this.casterStanding(s.casterId, host) && s.phase !== 'fade') this.fade(s, host);
      if (s.phase === 'form') {
        if (s.phaseS >= s.spec.formS) {
          s.phase = 'hunt';
          s.phaseS = 0;
          const t = this.nearestEnemy(s.casterId, s, 16, host);
          s.targetId = t?.id ?? null;
          host.emit({
            kind: 'impact',
            ability: s.def.id,
            look: s.def.look,
            vfx: 'ink-serpent-live',
            sfx: s.def.sfx.release,
            x: s.x,
            y: s.y,
            radiusM: 1,
          });
        }
      } else if (s.phase === 'hunt') {
        this.huntStep(s, dtS, host);
      } else if (s.phase === 'wrap') {
        const t = host.fighters().find((f) => f.id === s.targetId);
        if (t) {
          // It coils round its prey for the whole hold, then lets go.
          s.x = t.x;
          s.y = t.y;
          // The body that chased is gathered onto the prey, so unwinding never swings it back along the old path.
          s.trail.length = 0;
          s.trail.push({ x: t.x, y: t.y });
        }
        // It holds for exactly `restrainS` (the binding runs on its own clock to the same length), then unwinds and bursts into ink.
        if (s.phaseS >= s.spec.restrainS || !t?.hittable) this.fade(s, host);
      } else if (s.phaseS >= INK_FADE_S) {
        this.serpents.splice(i, 1);
      }
    }
  }

  /** The serpent lets go (its time is up, the prey fell, or its caster did) and dissolves; the binding always ends with it. */
  private fade(s: Serpent, host?: AbilityHost): void {
    if (s.phase === 'wrap' && host) {
      const t = host.fighters().find((f) => f.id === s.targetId);
      host.bind?.(s.targetId ?? '', 0);
      if (t)
        host.emit({
          kind: 'impact',
          ability: s.def.id,
          look: s.def.look,
          vfx: 'ink-splash',
          sfx: 'ink-pool',
          x: t.x,
          y: t.y,
          radiusM: 1.1,
        });
    }
    s.phase = 'fade';
    s.phaseS = 0;
  }

  private huntStep(s: Serpent, dtS: number, host: AbilityHost): void {
    const spec = s.spec;
    let target = host.fighters().find((f) => f.id === s.targetId && f.hittable);
    if (!target) {
      const t = this.nearestEnemy(s.casterId, s, 16, host);
      s.targetId = t?.id ?? null;
      target = t ?? undefined;
    }
    if (!target || s.ageS > spec.lifeS) {
      this.fade(s, host);
      return;
    }
    // It turns toward the target no faster than its turn rate, so a sidestep or a dodge throws it off.
    const want = Math.atan2(target.y - s.y, target.x - s.x);
    const turn = Math.max(-spec.turnRadPerS * dtS, Math.min(spec.turnRadPerS * dtS, angleDiff(s.heading, want)));
    s.heading += turn;
    const step = spec.speedMps * dtS;
    const from = { x: s.x, y: s.y };
    const to = { x: s.x + Math.cos(s.heading) * step, y: s.y + Math.sin(s.heading) * step };
    if (host.blocked(from, to) !== null) {
      this.fade(s, host); // it splashes against a wall or furniture
      host.emit({
        kind: 'impact',
        ability: s.def.id,
        look: s.def.look,
        vfx: 'ink-splash',
        sfx: null,
        x: s.x,
        y: s.y,
        radiusM: 0.8,
      });
      return;
    }
    s.x = to.x;
    s.y = to.y;
    s.trail.unshift({ x: s.x, y: s.y });
    // The body keeps only its own length of path.
    let len = 0;
    for (let k = 1; k < s.trail.length; k++) {
      len += Math.hypot(s.trail[k]!.x - s.trail[k - 1]!.x, s.trail[k]!.y - s.trail[k - 1]!.y);
      if (len > SERPENT_LENGTH_M) {
        s.trail.length = k + 1;
        break;
      }
    }
    if (s.biteReadyS > 0) return;
    for (const f of host.fighters()) {
      if (!f.hittable || this.friendly(f, s.casterId, host)) continue;
      if (Math.hypot(f.x - s.x, f.y - s.y) > spec.radiusM + f.radiusM) continue;
      const dir = norm({ x: f.x - from.x, y: f.y - from.y });
      const landed = host.hitFighter(s.casterId, f.id, s.def.payload, dir, s.def.look?.hitFlash);
      s.biteReadyS = BITE_PAUSE_S;
      if (!landed) continue; // a dodged bite: it carries on hunting
      host.emit({
        kind: 'impact',
        ability: s.def.id,
        look: s.def.look,
        vfx: s.def.vfx,
        sfx: s.def.sfx.impact,
        x: f.x,
        y: f.y,
        radiusM: 1,
      });
      // Wrapped: held by the legs for a short time, then released; never twice in a row.
      if ((this.wrapImmuneUntilS.get(f.id) ?? 0) <= this.nowS) {
        this.wrapImmuneUntilS.set(f.id, this.nowS + spec.restrainS + spec.immuneS);
        host.bind?.(f.id, spec.restrainS);
        s.targetId = f.id;
        s.phase = 'wrap';
        s.wrapped = true;
        s.phaseS = 0;
      } else this.fade(s, host);
      return;
    }
  }

  private updateBulls(dtS: number, host: AbilityHost): void {
    for (let i = this.bulls.length - 1; i >= 0; i--) {
      const b = this.bulls[i]!;
      const spec = b.spec;
      b.ageS += dtS;
      b.phaseS += dtS;
      if (b.phase === 'fade') {
        this.finishLeap(b, dtS);
        if (b.phaseS >= INK_FADE_S) this.bulls.splice(i, 1);
        continue;
      }
      const activeS = spec.rampage ? b.ageS - spec.formS - spec.pawS : b.ageS;
      if (!this.casterStanding(b.casterId, host) || (activeS > spec.durationS && b.leapM <= 0)) {
        this.bullFade(b, host);
        continue;
      }
      // It tracks the same opponent for the whole charge (and picks the nearest again if that one is gone).
      let target = host.fighters().find((f) => f.id === b.targetId && f.hittable) as AbilityTarget | undefined;
      if (!target) {
        target = this.nearestEnemy(b.casterId, b, 30, host) ?? undefined;
        b.targetId = target?.id ?? null;
      }
      if (b.phase === 'form') {
        if (b.arrive && spec.arrive) this.gallopIn(b, dtS);
        if (b.phaseS >= spec.formS) {
          b.phase = 'paw';
          b.phaseS = 0;
          b.speed = 0;
          b.shown = 1;
          if (b.arrive) continue; // it ran in: nothing bursts up out of the floor
          host.emit({
            kind: 'impact',
            ability: b.def.id,
            look: b.def.look,
            vfx: 'ink-bull-rise',
            sfx: b.def.sfx.release,
            x: b.x,
            y: b.y,
            radiusM: 1.6,
          });
        }
      } else if (b.phase === 'paw') {
        // Head down, one hoof scraping the ground; it squares up to the opponent (or to the start of its arc) while it gets ready.
        if (spec.rampage) this.makeRoom(b, dtS, host);
        if (spec.curve) this.lineUp(b, target ?? null, dtS, host);
        else if (target)
          b.heading += clampTurn(angleDiff(b.heading, Math.atan2(target.y - b.y, target.x - b.x)), 3 * dtS);
        if (b.phaseS >= spec.pawS) {
          b.phase = 'charge';
          b.phaseS = 0;
          host.emit({
            kind: 'impact',
            ability: b.def.id,
            look: b.def.look,
            vfx: 'ink-bull-start',
            sfx: 'bull-charge',
            x: b.x,
            y: b.y,
            radiusM: 1.4,
            dirX: Math.cos(b.heading),
            dirY: Math.sin(b.heading),
          });
        }
      } else if (b.phase === 'charge') {
        if (spec.curve) this.arcStep(b, target ?? null, dtS, host);
        else this.chargeStep(b, target ?? null, dtS, host);
      } else if (b.phase === 'slow') {
        // In the air it keeps its pace and its line until it has landed.
        if (b.leapM <= 0) b.speed = Math.max(0, b.speed - (spec.speedMps / spec.slowS) * dtS);
        b.lean *= 0.9;
        if (spec.curve) b.heading += b.arc.curvature * b.speed * dtS; // still on its arc: it never doubles back at a run
        this.bullMove(b, dtS, host);
        if (b.phaseS >= spec.slowS && b.leapM <= 0) {
          if (!spec.curve) this.bullFade(b, host);
          else if (b.phase === 'slow') this.turnRound(b);
        }
      } else if (b.phase === 'turn') {
        this.turnStep(b, target ?? null, dtS, host);
      } else if (b.phase === 'ram') {
        b.speed = 0;
        b.lean = 0;
        if (b.phaseS >= BULL_BURST_S) {
          b.phase = 'fade';
          b.phaseS = 0;
        }
      }
    }
  }

  /** The run in from the floor's edge, easing off to a stop; harmless until the charge proper. */
  private gallopIn(b: Bull, dtS: number): void {
    const { runM } = b.spec.arrive!;
    const k = Math.min(1, b.phaseS / b.spec.formS);
    const gone = runM * k * (2 - k);
    b.x = b.home.x + b.arrive!.x * (gone - runM);
    b.y = b.home.y + b.arrive!.y * (gone - runM);
    b.speed = (2 * runM * (1 - k)) / b.spec.formS;
    b.gait += b.speed * dtS * 2.2;
    b.shown = Math.min(1, b.phaseS / ARRIVE_FADE_S);
    b.trail.unshift({ x: b.x, y: b.y });
    b.trail.length = Math.min(b.trail.length, 24);
  }

  /** It scatters into ink where it stands (a miss that has run its course, a wall, or its caster going down). */
  private bullFade(b: Bull, host: AbilityHost): void {
    b.phase = 'fade';
    b.phaseS = 0;
    host.emit({
      kind: 'impact',
      ability: b.def.id,
      look: b.def.look,
      vfx: 'ink-splash',
      sfx: 'ink-splash',
      x: b.x,
      y: b.y,
      radiusM: 1.2,
    });
  }

  /**
   * The charge: it builds up speed, then curves toward its opponent no faster than its turn rate (less when it is going flat out, and not
   * at all once it has committed inside `commitM`), so a sidestep at the right moment or a dodge throws it off. The horns land on the
   * first opponent it reaches; a dodged pass is not a hit, and it carries on, then slows and scatters.
   */
  private chargeStep(b: Bull, target: AbilityTarget | null, dtS: number, host: AbilityHost): void {
    const spec = b.spec;
    b.speed = Math.min(spec.speedMps, b.speed + spec.accelMps2 * dtS);
    let turned = 0;
    b.routeAgeS += dtS;
    if (b.spec.leap && target && b.leapM <= 0 && b.routeAgeS >= ROUTE_EVERY_S) {
      b.routeAgeS = 0;
      b.route = host.route?.({ x: b.x, y: b.y }, { x: target.x, y: target.y }) ?? null;
    }
    if (target && b.route && b.leapM <= 0) {
      // Round a wall: it eases off and swings hard onto the way through, then picks up speed again in the open.
      b.speed = Math.min(b.speed, spec.speedMps * ROUTE_PACE);
      const want = Math.atan2(b.route.y - b.y, b.route.x - b.x);
      turned = clampTurn(angleDiff(b.heading, want), spec.turnRadPerS * ROUTE_TURN * dtS);
      b.heading += turned;
    } else if (target) {
      const dist = Math.hypot(target.x - b.x, target.y - b.y);
      const ahead = Math.cos(angleDiff(b.heading, Math.atan2(target.y - b.y, target.x - b.x))) > 0.2;
      // Inside the commit distance, or once it has gone past, it holds its line: it cannot turn on a sixpence.
      // In mid-leap it holds its line, and takes up the chase again when it lands.
      if (dist > spec.commitM && (ahead || spec.rampage) && b.leapM <= 0) {
        const rate = spec.turnRadPerS * (1.15 - 0.5 * (b.speed / spec.speedMps));
        turned = clampTurn(angleDiff(b.heading, Math.atan2(target.y - b.y, target.x - b.x)), rate * dtS);
        b.heading += turned;
      }
      // Once it has run past its opponent it loses interest, slows and scatters.
      if (!spec.rampage && !ahead && dist > 1.8 && b.phaseS > 0.5) {
        b.phase = 'slow';
        b.phaseS = 0;
        return;
      }
    }
    this.leanInto(b, turned, dtS);
    if (!this.bullMove(b, dtS, host)) return;
    this.hornsStrike(b, host);
    if (b.phase === 'charge' && !spec.rampage && b.phaseS >= spec.chargeS) {
      b.phase = 'slow';
      b.phaseS = 0;
    }
  }

  /** The body leans into the corner in proportion to how hard it is turning. */
  private leanInto(b: Bull, turned: number, dtS: number): void {
    const maxTurn = b.spec.turnRadPerS * 0.65 * dtS || 1;
    b.lean += (Math.max(-1, Math.min(1, turned / maxTurn)) - b.lean) * Math.min(1, dtS * 8);
  }

  /**
   * The arc from here through `target`: it sets out `bendRad` off the straight line (less when the arc would be tighter than it can run) and
   * swings back through the mark.
   */
  private planArc(b: Bull, target: Vec2): { heading: number; curvature: number; markM: number } {
    const c = b.spec.curve!;
    const chord = Math.max(MIN_CHORD_M, Math.hypot(target.x - b.x, target.y - b.y));
    const bend = Math.max(0.05, Math.min(c.bendRad, Math.asin(Math.min(1, chord / (2 * c.minRadiusM)))));
    return {
      heading: Math.atan2(target.y - b.y, target.x - b.x) - b.arc.side * bend,
      curvature: (b.arc.side * 2 * Math.sin(bend)) / chord,
      markM: (chord * bend) / Math.sin(bend),
    };
  }

  /** The wind-up of a curved charge: it swings onto the start of its arc, then fixes it so it can be read and dodged. */
  private lineUp(b: Bull, target: AbilityTarget | null, dtS: number, host: AbilityHost): void {
    const c = b.spec.curve!;
    const arc = b.arc;
    if (arc.locked || !target) return;
    if (arc.side === 0) {
      // Bulge toward the open middle of the floor, so the arc is not run into the boundary.
      const floor = host.bounds?.();
      const mid = floor ? floorCentre(floor) : null;
      const cross = mid ? (target.x - b.x) * (mid.y - b.y) - (target.y - b.y) * (mid.x - b.x) : 0;
      arc.side = cross > 0 ? -1 : 1;
    }
    const plan = this.planArc(b, target);
    const lock = b.phaseS >= b.spec.pawS - c.lockS;
    b.heading = lock
      ? plan.heading
      : b.heading + clampTurn(angleDiff(b.heading, plan.heading), LINE_UP_RAD_PER_S * dtS);
    if (!lock) return;
    arc.locked = true;
    arc.curvature = plan.curvature;
    arc.markM = plan.markM;
  }

  /**
   * A curved charge: the fixed arc, with only a small, late-limited correction for an opponent who has moved. Past the mark it holds the same
   * arc, then slows and walks round.
   */
  private arcStep(b: Bull, target: AbilityTarget | null, dtS: number, host: AbilityHost): void {
    const spec = b.spec;
    const c = spec.curve!;
    const arc = b.arc;
    b.speed = Math.min(spec.speedMps, b.speed + spec.accelMps2 * dtS);
    const step = b.speed * dtS;
    // In mid-leap it corrects nothing: it can only follow the curve it left the floor on.
    let turned = arc.curvature * step;
    if (b.leapM <= 0) {
      if (target && arc.pastS === 0 && b.phaseS > c.commitS && arc.correctedRad < c.correctRad) {
        const dist = Math.hypot(target.x - b.x, target.y - b.y);
        if (dist > spec.commitM) {
          // What the arc it is on would see from here if the mark had not moved; only the difference is corrected.
          const onArc = Math.asin(Math.max(-1, Math.min(1, (arc.curvature * dist) / 2)));
          const off = angleDiff(b.heading + onArc, Math.atan2(target.y - b.y, target.x - b.x));
          const fix = clampTurn(off, Math.min(c.correctRadPerS * dtS, c.correctRad - arc.correctedRad));
          arc.correctedRad += Math.abs(fix);
          turned += fix;
        }
      }
    }
    b.heading += turned;
    this.leanInto(b, turned, dtS);
    if (!this.bullMove(b, dtS, host)) return;
    arc.runM += step;
    this.hornsStrike(b, host);
    const behind =
      target !== null &&
      b.phaseS > c.commitS &&
      Math.cos(angleDiff(b.heading, Math.atan2(target.y - b.y, target.x - b.x))) < 0.2;
    if (arc.pastS > 0 || behind || arc.runM >= arc.markM) arc.pastS += dtS;
    if (b.phase === 'charge' && b.leapM <= 0 && (arc.pastS >= c.followS || b.phaseS >= spec.chargeS)) {
      b.phase = 'slow';
      b.phaseS = 0;
    }
  }

  /** Stop and come about: the next charge is planned afresh. */
  private turnRound(b: Bull): void {
    b.phase = 'turn';
    b.phaseS = 0;
    b.speed = 0;
    b.leapM = 0;
    b.lean = 0;
    b.route = null;
    b.routeAgeS = ROUTE_EVERY_S;
    Object.assign(b.arc, newArc());
  }

  /** It walks round to face its opponent (finding a way past anything tall), then puts its head down again. */
  private turnStep(b: Bull, target: AbilityTarget | null, dtS: number, host: AbilityHost): void {
    const spec = b.spec;
    if (!target) return;
    b.routeAgeS += dtS;
    if (b.routeAgeS >= ROUTE_EVERY_S) {
      b.routeAgeS = 0;
      b.route = host.route?.({ x: b.x, y: b.y }, { x: target.x, y: target.y }) ?? null;
    }
    const at = b.route ?? target;
    const off = angleDiff(b.heading, Math.atan2(at.y - b.y, at.x - b.x));
    b.heading += clampTurn(off, spec.turnRadPerS * (b.route ? ROUTE_TURN : 1) * dtS);
    // It walks only to get a clear line or a run-up; otherwise it comes about where it stands.
    const far = Math.hypot(target.x - b.x, target.y - b.y) > MIN_CHORD_M;
    b.speed = b.route ? spec.curve!.walkMps : far ? spec.curve!.walkMps * 0.5 : 0;
    if (b.speed <= 0) this.makeRoom(b, dtS, host);
    this.bullMove(b, dtS, host);
    const ready = !b.route && Math.abs(off) <= TURN_FACING_RAD && b.phaseS >= TURN_MIN_S;
    if (ready || b.phaseS >= (b.route ? ROUTE_MAX_S : TURN_MAX_S)) {
      b.phase = 'paw';
      b.phaseS = 0;
      b.speed = 0;
      b.passed.clear();
    }
  }

  /** The horns land on whoever they reach on the way. */
  private hornsStrike(b: Bull, host: AbilityHost): void {
    const spec = b.spec;
    for (const f of host.fighters()) {
      if (!f.hittable || this.friendly(f, b.casterId, host) || b.passed.has(f.id)) continue;
      if (spec.curve && (f.feetM ?? 0) >= spec.curve.jumpOverM) continue; // jumped clean over the horns
      const ahead = spec.rampage
        ? Math.max(0, Math.min(HORNS_AHEAD_M, (f.x - b.x) * Math.cos(b.heading) + (f.y - b.y) * Math.sin(b.heading)))
        : 0;
      const horns = { x: b.x + Math.cos(b.heading) * ahead, y: b.y + Math.sin(b.heading) * ahead };
      if (Math.hypot(f.x - horns.x, f.y - horns.y) > spec.radiusM + f.radiusM) continue;
      if (spec.rampage && b.ageS - (b.struckAt.get(f.id) ?? -1e9) < spec.rampage.rehitS) continue;
      const dir = { x: Math.cos(b.heading), y: Math.sin(b.heading) };
      const landed = host.hitFighter(b.casterId, f.id, b.def.payload, dir, b.def.look?.hitFlash);
      if (spec.rampage)
        b.struckAt.set(f.id, b.ageS); // a dodged pass counts too: it cannot re-hit the same instant
      else if (!landed) {
        b.passed.add(f.id); // dodged (or guarded): it thunders past
        continue;
      }
      if (!landed) continue;
      if (spec.rampage) {
        // The blow rocks it: it loses pace for a beat, then builds up again, and carries on through whoever is next.
        b.speed *= spec.rampage.recoverFactor;
        host.emit({
          kind: 'impact',
          ability: b.def.id,
          look: b.def.look,
          vfx: b.def.vfx,
          sfx: b.def.sfx.impact,
          x: f.x,
          y: f.y,
          radiusM: 2.6,
          dirX: dir.x,
          dirY: dir.y,
        });
        continue;
      }
      b.burstAt = { x: f.x, y: f.y };
      b.phase = 'ram';
      b.phaseS = 0;
      host.emit({
        kind: 'impact',
        ability: b.def.id,
        look: b.def.look,
        vfx: b.def.vfx,
        sfx: b.def.sfx.impact,
        x: f.x,
        y: f.y,
        radiusM: 2,
        dirX: dir.x,
        dirY: dir.y,
      });
      return;
    }
  }

  /** Its way ahead is stopped here: a rampaging beast goes through fragile things. */
  private bullBlocked(b: Bull, host: AbilityHost, from: Vec2, to: Vec2): number | null {
    return b.spec.rampage && host.blockedCharging ? host.blockedCharging(from, to) : host.blocked(from, to);
  }

  /** How far to leap when something low enough lies just ahead (across the width of its chest) with room to land beyond it; 0 when not. */
  private hurdleAhead(b: Bull, host: AbilityHost): number {
    if (!host.blockedLeaping) return 0;
    const hx = Math.cos(b.heading);
    const hy = Math.sin(b.heading);
    const sides = LEAP_PROBES_M.map((side) => ({ x: b.x - hy * side, y: b.y + hx * side }));
    const low = sides.filter(
      (at) => this.bullBlocked(b, host, at, { x: at.x + hx * LEAP_LOOK_M, y: at.y + hy * LEAP_LOOK_M }) !== null,
    );
    if (low.length === 0) return 0;
    for (const stretch of LEAP_STRETCH_M) {
      const land = b.spec.leap!.lengthM + stretch;
      const clear = low.every((at) => {
        const spot = { x: at.x + hx * land, y: at.y + hy * land };
        // Nothing tall on the way, and never down on top of the thing itself.
        return (
          host.blockedLeaping!(at, spot) === null &&
          this.bullBlocked(b, host, spot, { x: spot.x + hx * 0.1, y: spot.y + hy * 0.1 }) === null
        );
      });
      // Where the curve it is running brings it down, and the way it faces then: the whole animal needs room there.
      const half = (b.arc.curvature * land) / 2;
      const chord = Math.abs(half) < 1e-4 ? land : (land * Math.sin(half)) / half;
      const down = { x: b.x + Math.cos(b.heading + half) * chord, y: b.y + Math.sin(b.heading + half) * chord };
      const floor = host.bounds?.();
      const on = !floor || onFloor(floor, down, b.spec.arrive?.edgeM ?? BULL_MARGIN_M);
      if (clear && on && this.bodyFits(host, down, b.heading + half * 2)) return land;
    }
    return 0;
  }

  /** Is there room for the whole animal here, facing this way? */
  private bodyFits(host: AbilityHost, at: Vec2, heading: number): boolean {
    if (!host.beastFits) return true;
    const hx = Math.cos(heading);
    const hy = Math.sin(heading);
    return BODY_M.every((c) => host.beastFits!({ x: at.x + hx * c.ahead, y: at.y + hy * c.ahead }, c.r));
  }

  /** Is the way in from the floor's edge wide enough for it all along? */
  private clearRun(host: AbilityHost, from: Vec2, to: Vec2): boolean {
    if (host.blocked(from, to) !== null) return false;
    const heading = Math.atan2(to.y - from.y, to.x - from.x);
    return [0, 0.25, 0.5, 0.75].every((k) =>
      this.bodyFits(host, { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k }, heading),
    );
  }

  /** Part of it has come up against something (it swings round on the spot): it steps to the nearest place it fits. */
  private makeRoom(b: Bull, dtS: number, host: AbilityHost): void {
    if (this.bodyFits(host, b, b.heading)) return;
    const floor = host.bounds?.();
    for (const far of MAKE_ROOM_M)
      for (let i = 0; i < 12; i++) {
        const a = b.heading + (i / 12) * Math.PI * 2;
        const to = { x: b.x + Math.cos(a) * far, y: b.y + Math.sin(a) * far };
        if (floor && !onFloor(floor, to, b.spec.arrive?.edgeM ?? BULL_MARGIN_M)) continue;
        if (!this.bodyFits(host, to, b.heading)) continue;
        const step = Math.min(far, MAKE_ROOM_MPS * dtS);
        b.x += Math.cos(a) * step;
        b.y += Math.sin(a) * step;
        return;
      }
  }

  /** Struck down (or out of time) in mid-air: it still comes down where it was going to land. */
  private finishLeap(b: Bull, dtS: number): void {
    if (b.leapM <= 0) return;
    const step = Math.min(b.leapM, Math.max(b.speed, 6) * dtS);
    b.x += Math.cos(b.heading) * step;
    b.y += Math.sin(b.heading) * step;
    b.leapM -= step;
  }

  /** Move along its heading; false if it ran into a wall or furniture (it splashes against it) or the edge of the map. */
  private bullMove(b: Bull, dtS: number, host: AbilityHost): boolean {
    if (b.speed <= 0) return true;
    const from = { x: b.x, y: b.y };
    const to = { x: b.x + Math.cos(b.heading) * b.speed * dtS, y: b.y + Math.sin(b.heading) * b.speed * dtS };
    const floor = host.bounds?.();
    const out = floor !== undefined && !onFloor(floor, to, b.spec.arrive?.edgeM ?? BULL_MARGIN_M);
    if (out && b.spec.curve) {
      // The boundary ends the run: it pulls up and comes about.
      if (b.phase !== 'turn') this.turnRound(b);
      return false;
    }
    if (out && b.spec.rampage) {
      // At the boundary it wheels back onto the floor: it never climbs the wall or runs off the edge.
      const centre = floorCentre(floor);
      b.leapM = 0;
      b.speed *= 0.5;
      b.heading = Math.atan2(centre.y - b.y, centre.x - b.x);
      b.routeAgeS = 0;
      b.route = null;
      return true;
    }
    if (b.spec.rampage) {
      const dir = { x: Math.cos(b.heading), y: Math.sin(b.heading) };
      const head = { x: b.x + dir.x * SMASH_AHEAD_M, y: b.y + dir.y * SMASH_AHEAD_M };
      host.smashFragile?.(head, SMASH_RADIUS_M, dir, b.casterId);
    }
    const leap = b.spec.leap;
    if (leap && b.leapM <= 0 && b.phase !== 'turn') {
      b.leapM = this.hurdleAhead(b, host);
      if (b.leapM > 0) b.leapSpanM = b.leapM;
    }
    if (b.leapM <= 0 && b.spec.rampage) this.makeRoom(b, dtS, host);
    const nose = { x: to.x + Math.cos(b.heading) * BODY_M[0].ahead, y: to.y + Math.sin(b.heading) * BODY_M[0].ahead };
    const hit =
      b.leapM > 0
        ? (host.blockedLeaping ?? host.blocked).call(host, from, to)
        : b.spec.rampage && host.beastFits?.(nose, BODY_M[0].r) === false
          ? 0
          : this.bullBlocked(b, host, from, to);
    if (hit !== null && b.spec.rampage) {
      b.leapM = 0;
      // Walking round, it simply does not step into the thing.
      if (b.phase === 'turn') return false;
      if (b.spec.curve) this.turnRound(b);
      else {
        // A rampaging bull shoulders off the obstacle: it loses pace, swings away from it and charges on.
        b.speed *= 0.35;
        b.heading = b.route ? Math.atan2(b.route.y - b.y, b.route.x - b.x) : b.heading + Math.PI * 0.6;
        b.routeAgeS = ROUTE_EVERY_S;
      }
      host.emit({
        kind: 'impact',
        ability: b.def.id,
        look: b.def.look,
        vfx: 'ink-splash',
        sfx: b.def.sfx.impact,
        x: b.x,
        y: b.y,
        radiusM: 1.8,
        dirX: Math.cos(b.heading),
        dirY: Math.sin(b.heading),
      });
      return !b.spec.curve;
    }
    if (out || hit !== null) {
      b.phase = 'ram';
      b.phaseS = 0;
      b.speed = 0;
      host.emit({
        kind: 'impact',
        ability: b.def.id,
        look: b.def.look,
        vfx: 'ink-splash',
        sfx: 'ink-splash',
        x: b.x,
        y: b.y,
        radiusM: 1.4,
        dirX: Math.cos(b.heading),
        dirY: Math.sin(b.heading),
      });
      return false;
    }
    b.gait += b.speed * dtS * 2.2;
    b.leapM = Math.max(0, b.leapM - b.speed * dtS);
    b.x += to.x - from.x;
    b.y += to.y - from.y;
    b.trail.unshift({ x: b.x, y: b.y });
    let len = 0;
    for (let k = 1; k < b.trail.length; k++) {
      len += Math.hypot(b.trail[k]!.x - b.trail[k - 1]!.x, b.trail[k]!.y - b.trail[k - 1]!.y);
      if (len > BULL_TRAIL_M) {
        b.trail.length = k + 1;
        break;
      }
    }
    return true;
  }

  private updateVortices(dtS: number, host: AbilityHost): void {
    for (let i = this.vortices.length - 1; i >= 0; i--) {
      const v = this.vortices[i]!;
      const spec = v.spec;
      if (v.collapsed) {
        v.collapseS += dtS;
        if (v.collapseS >= COLLAPSE_S) this.vortices.splice(i, 1);
        continue;
      }
      v.ageS += dtS;
      v.sinceTickS += dtS;
      const standing = this.casterStanding(v.casterId, host);
      const tick = v.sinceTickS >= spec.tickS;
      if (tick) v.sinceTickS -= spec.tickS;
      for (const f of host.fighters()) {
        if (!f.hittable || this.friendly(f, v.casterId, host)) continue;
        const dx = v.x - f.x;
        const dy = v.y - f.y;
        const dist = Math.hypot(dx, dy);
        if (dist > spec.radiusM + f.radiusM) continue;
        // A current toward the centre, weaker than walking: it eases off at the centre so nobody is held there.
        if (dist > 0.4) host.nudge?.(f.id, { x: (dx / dist) * spec.pullMps, y: (dy / dist) * spec.pullMps });
        if (tick && standing)
          host.hitFighter(v.casterId, f.id, v.def.payload, norm({ x: -dx, y: -dy }), v.def.look?.hitFlash);
      }
      if (v.ageS >= spec.durationS || !standing) {
        v.collapsed = true;
        if (standing) this.collapse(v, host);
      }
    }
  }

  /** The dramatic ending: everything inside is thrown outward by one collapsing burst. */
  private collapse(v: Vortex, host: AbilityHost): void {
    const spec = v.spec;
    host.emit({
      kind: 'impact',
      ability: v.def.id,
      look: v.def.look,
      vfx: 'ink-collapse',
      sfx: v.def.sfx.impact,
      x: v.x,
      y: v.y,
      radiusM: spec.collapseRadiusM,
    });
    const burst = {
      ...v.def.payload,
      damage: spec.collapseDamage,
      knockbackMps: spec.collapseKnockbackMps,
      noFlinch: false,
    };
    for (const f of host.fighters()) {
      if (!f.hittable || this.friendly(f, v.casterId, host)) continue;
      const dist = Math.hypot(f.x - v.x, f.y - v.y);
      if (dist > spec.collapseRadiusM + f.radiusM) continue;
      host.hitFighter(v.casterId, f.id, burst, norm({ x: f.x - v.x, y: f.y - v.y }), v.def.look?.hitFlash);
    }
  }

  private updateFigures(dtS: number, host: AbilityHost): void {
    for (let i = this.figures.length - 1; i >= 0; i--) {
      const f = this.figures[i]!;
      f.ageS += dtS;
      if (!this.casterStanding(f.casterId, host)) {
        this.figures.splice(i, 1);
        continue;
      }
      if (f.ageS >= (f.spec.drawS ?? 0)) {
        this.figures.splice(i, 1);
        host.emit({
          kind: 'impact',
          ability: f.def.id,
          look: f.def.look,
          vfx: 'ink-clone-rise',
          sfx: f.def.sfx.impact,
          x: f.x,
          y: f.y,
          radiusM: 1.4,
        });
        host.summon?.(f.casterId, f.spec);
      }
    }
  }

  private updateMasterpieces(dtS: number, host: AbilityHost): void {
    for (let i = this.masterpieces.length - 1; i >= 0; i--) {
      const m = this.masterpieces[i]!;
      if (m.awakenS > 0) {
        m.awakenS += dtS;
        if (m.awakenS >= 1.4) this.masterpieces.splice(i, 1);
        continue;
      }
      if (m.ruinS > 0) {
        m.ruinS += dtS;
        if (m.ruinS >= RUIN_S) this.masterpieces.splice(i, 1);
        continue;
      }
      m.ageS += dtS;
      const cp = host.position(m.casterId);
      m.cx = cp.x;
      m.cy = cp.y;
      const painter = host.fighters().find((f) => f.id === m.casterId && f.hittable);
      const hp = painter?.hp ?? m.hp;
      if (!painter || (m.def.breaksOnHit && (hp < m.hp - 0.01 || painter.canAct === false))) {
        // The drawing is ruined: the ink runs off the scroll and the painter's hands are free again.
        m.ruinS = 0.0001;
        host.emit({
          kind: 'fizzle',
          ability: m.def.id,
          look: m.def.look,
          vfx: 'ink-ruin',
          sfx: 'ink-ruin',
          x: m.x,
          y: m.y,
        });
        host.abortCast?.(m.casterId);
        continue;
      }
      m.hp = hp;
      if (m.ageS >= m.drawS) {
        m.awakenS = 0.0001;
        host.emit({
          kind: 'impact',
          ability: m.def.id,
          look: m.def.look,
          vfx: 'masterpiece-awaken',
          sfx: m.def.sfx.impact,
          x: m.x,
          y: m.y,
          radiusM: 3,
        });
        host.summon?.(m.casterId, m.summon);
      }
    }
  }
}

/** A turn of `want` radians limited to at most `max` either way. */
function clampTurn(want: number, max: number): number {
  return Math.max(-max, Math.min(max, want));
}
