import type {
  AbilityDef,
  AbilityPayload,
  CataclysmDelivery,
  GroundStepDelivery,
  GroundWallDelivery,
  RockCannonsDelivery,
  StoneFistDelivery,
  StoneHandsDelivery,
} from './ability-def';
import type { AbilityHost, AbilityTarget } from './ability-world';

type Vec2 = { x: number; y: number };

/**
 * Quarrion's stone (owner, 11/12/2026): the Ground Wall, the Ground Cannons, the Ground Step line, the Seismic Fist, the Boulder Snare and the Tectonic
 * Cataclysm. Simulated here and drawn from this state by `src/vfx/stone-vfx.ts`; every hit goes through `AbilityHost.hitFighter`, so stone obeys the
 * shared combat rules. The wall is also a real solid in the physics world (`AbilityHost.solid`), so bodies cannot walk through it.
 */

/** How long a wall crumbles for once it is spent, and a burst rock or a sunk pillar lingers. */
export const CRUMBLE_S = 0.6;
export const ROCK_BURST_S = 0.35;
/** How long a pillar or fist stays up before it sinks again. */
export const PILLAR_STAND_S = 0.7;
export const PILLAR_SINK_S = 0.4;
/** Height the cannon rocks hang at, metres. */
export const ROCK_HOVER_M = 1.15;
/** How far ahead of its front face a sliding wall looks for furniture, metres. */
const FURNITURE_LOOKAHEAD_M = 0.35;
/** Extra stone broken away either side of furniture it cannot carry, metres. */
const CUT_MARGIN_M = 0.3;
/** A piece of wall narrower than this is rubble, not a wall. */
const MIN_PIECE_M = 0.6;
/** The share of a wall's blow that jolts furniture it breaks around: heavy things move only slightly. */
const FURNITURE_JOLT_SHARE = 0.25;

export interface StoneWall {
  readonly id: string;
  readonly casterId: string;
  readonly def: AbilityDef;
  readonly spec: GroundWallDelivery;
  x: number;
  y: number;
  /**
   * Where the wall rose, and the id of the wall that rose there (owner, 13/12/2026): the cracks and heaved earth round its foot belong to the floor,
   * so they stay here when the wall is pushed away, and are drawn once even if the wall breaks into pieces.
   */
  readonly homeX: number;
  readonly homeY: number;
  readonly homeId: string;
  /** Unit direction it faces (the way it is pushed by default). */
  readonly dirX: number;
  readonly dirY: number;
  hp: number;
  readonly maxHp: number;
  /** How wide this piece is: the spec's width, or less once a section has broken away (owner, 12/12/2026). */
  widthM: number;
  ageS: number;
  phase: 'rise' | 'stand' | 'slide' | 'crumble';
  /** Direction and distance of the push now under way. */
  slideX: number;
  slideY: number;
  pushedM: number;
  /** Fighters already struck by this push. */
  readonly struck: Set<string>;
  /** Seconds since the last hit (a flash). */
  hurtS: number;
  crumbleS: number;
}

export interface StoneRock {
  readonly id: string;
  readonly casterId: string;
  readonly def: AbilityDef;
  readonly spec: RockCannonsDelivery;
  readonly index: number;
  /** Where it hangs round the caster (radians on the ring). */
  ang: number;
  x: number;
  y: number;
  /** Height off the floor, metres. */
  z: number;
  vx: number;
  vy: number;
  ageS: number;
  phase: 'rise' | 'orbit' | 'fly' | 'burst';
  travelledM: number;
  burstS: number;
  /** Which of the rocks' looks this one is (they are all different shapes). */
  readonly look: number;
  /** Tumble phase and rate (presentation). */
  spin: number;
  readonly spinRate: number;
}

export interface StoneSlab {
  readonly x: number;
  readonly y: number;
  ageS: number;
  readonly index: number;
}

export interface StoneLine {
  readonly id: string;
  readonly casterId: string;
  readonly def: AbilityDef;
  readonly spec: GroundStepDelivery;
  readonly originX: number;
  readonly originY: number;
  readonly dirX: number;
  readonly dirY: number;
  /** How far along the line the ground is clear (a wall or furniture ahead ends the ridge there), checked once when it starts, before any slab is solid. */
  readonly limitM: number;
  readonly slabs: StoneSlab[];
  ageS: number;
  /** The line stopped early (a wall, a piece of furniture). */
  stopped: boolean;
  readonly struck: Set<string>;
}

export interface StoneFist {
  readonly casterId: string;
  readonly def: AbilityDef;
  readonly spec: StoneFistDelivery;
  readonly x: number;
  readonly y: number;
  ageS: number;
  phase: 'warn' | 'erupt' | 'sink';
  phaseS: number;
}

export interface StoneHands {
  readonly casterId: string;
  readonly def: AbilityDef;
  readonly spec: StoneHandsDelivery;
  readonly x: number;
  readonly y: number;
  ageS: number;
  phase: 'warn' | 'close' | 'hold' | 'break';
  phaseS: number;
  targetId: string | null;
  tickS: number;
}

export interface StonePillar {
  readonly x: number;
  readonly y: number;
  readonly radiusM: number;
  readonly big: boolean;
  /** Seconds after the ultimate's crack ends that it erupts at. */
  readonly atS: number;
  phase: 'wait' | 'erupt' | 'sink';
  phaseS: number;
}

export interface Cataclysm {
  readonly casterId: string;
  readonly def: AbilityDef;
  readonly spec: CataclysmDelivery;
  readonly x: number;
  readonly y: number;
  ageS: number;
  readonly pillars: StonePillar[];
}

/** A small repeatable dice (mulberry32) seeded from the number of the cast: the same on every machine. */
function castDice(n: number): () => number {
  let a = (Math.imul(n + 1, 0x9e3779b9) ^ 0x51ed270b) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const norm = (v: Vec2): Vec2 => {
  const l = Math.hypot(v.x, v.y);
  return l < 1e-6 ? { x: 1, y: 0 } : { x: v.x / l, y: v.y / l };
};

/** Distance from (px, py) to the oriented box centred at (cx, cy) facing (dx, dy), half-depth `hd` along it and half-width `hw` across it. */
export function boxDistance(
  cx: number,
  cy: number,
  dx: number,
  dy: number,
  hd: number,
  hw: number,
  px: number,
  py: number,
): number {
  const rx = px - cx;
  const ry = py - cy;
  const lx = rx * dx + ry * dy;
  const ly = -rx * dy + ry * dx;
  return Math.hypot(Math.max(Math.abs(lx) - hd, 0), Math.max(Math.abs(ly) - hw, 0));
}

/** Hit points a wall has left as a fraction, 0..1. */
export const wallHealth = (w: StoneWall): number => Math.max(0, w.hp) / w.maxHp;

export class StoneWorld {
  readonly walls: StoneWall[] = [];
  readonly rocks: StoneRock[] = [];
  readonly lines: StoneLine[] = [];
  readonly fists: StoneFist[] = [];
  readonly hands: StoneHands[] = [];
  readonly quakes: Cataclysm[] = [];
  private seq = 0;
  /** How many quakes this fight has seen (the seed of the next one's pillar spots: every screen counts the same casts, whatever it calls the caster). */
  private quakesStarted = 0;
  /** The host of the last release or step: a wall's solid and a snared fighter must be let go when their caster falls, which `clearOf` has no host for. */
  private host: AbilityHost | null = null;

  constructor(
    private readonly nearest: (casterId: string, at: Vec2, rangeM: number, host: AbilityHost) => AbilityTarget | null,
    private readonly friendly: (f: AbilityTarget, casterId: string, host: AbilityHost) => boolean,
    private readonly rng: () => number,
    /** Throw a target up and let it fall (the shared lift of Floating Prison and Tornado Surge). */
    private readonly lift: (
      casterId: string,
      def: AbilityDef,
      dir: Vec2,
      target: AbilityTarget,
      spec: { liftS: number; liftM: number; fallDamage: number },
      host: AbilityHost,
    ) => void,
  ) {}

  /** The caster's own standing wall nearest to (x, y), the one a blow of his would send sliding; null when he has none or it is already moving. */
  pushableWall(casterId: string, x: number, y: number): { x: number; y: number; pushM: number } | null {
    let best: StoneWall | null = null;
    let bestD = Infinity;
    for (const w of this.walls) {
      if (w.casterId !== casterId || w.phase !== 'stand') continue;
      const d = Math.hypot(w.x - x, w.y - y);
      if (d < bestD) {
        bestD = d;
        best = w;
      }
    }
    return best ? { x: best.x, y: best.y, pushM: best.spec.pushM } : null;
  }

  /** Ability ids of this caster that are still being carried out (their cooldown waits). */
  runningIds(casterId: string): string[] {
    const ids = new Set<string>();
    for (const r of this.rocks) if (r.casterId === casterId && r.phase !== 'burst') ids.add(r.def.id);
    for (const l of this.lines) if (l.casterId === casterId && !this.lineDone(l)) ids.add(l.def.id);
    for (const f of this.fists) if (f.casterId === casterId && f.phase !== 'sink') ids.add(f.def.id);
    for (const h of this.hands) if (h.casterId === casterId && h.phase !== 'break') ids.add(h.def.id);
    for (const q of this.quakes) if (q.casterId === casterId) ids.add(q.def.id);
    return ids.size ? [...ids] : [];
  }

  private lineDone(l: StoneLine): boolean {
    return l.stopped || l.slabs.length >= l.spec.steps;
  }

  /** Start one of Quarrion's deliveries. Returns false if `def` is not one of them. */
  release(casterId: string, def: AbilityDef, aim: Vec2, host: AbilityHost): boolean {
    this.host = host;
    const d = def.delivery;
    const at = host.position(casterId);
    const dir = norm({ x: aim.x - at.x, y: aim.y - at.y });
    switch (d.type) {
      case 'groundWall': {
        // One wall per caster: a new one replaces the old.
        for (let i = this.walls.length - 1; i >= 0; i--) {
          const w = this.walls[i]!;
          if (w.casterId === casterId) this.dropWall(i, host);
        }
        const want = d.distM;
        const block = host.blocked(at, {
          x: at.x + dir.x * (want + d.thicknessM),
          y: at.y + dir.y * (want + d.thicknessM),
        });
        const dist = block === null ? want : Math.max(d.thicknessM + 0.4, (want + d.thicknessM) * block - d.thicknessM);
        const wall: StoneWall = {
          id: `stone-wall-${++this.seq}`,
          casterId,
          def,
          spec: d,
          x: at.x + dir.x * dist,
          y: at.y + dir.y * dist,
          homeX: at.x + dir.x * dist,
          homeY: at.y + dir.y * dist,
          homeId: `stone-wall-${this.seq}`,
          dirX: dir.x,
          dirY: dir.y,
          hp: d.hp,
          maxHp: d.hp,
          widthM: d.widthM,
          ageS: 0,
          phase: 'rise',
          slideX: dir.x,
          slideY: dir.y,
          pushedM: 0,
          struck: new Set(),
          hurtS: 1,
          crumbleS: 0,
        };
        this.walls.push(wall);
        this.syncSolid(wall, host);
        this.shoveAway(wall, host);
        host.emit({
          kind: 'impact',
          ability: def.id,
          look: def.look,
          vfx: def.vfx,
          sfx: def.sfx.impact,
          x: wall.x,
          y: wall.y,
          radiusM: d.widthM * 0.5,
        });
        return true;
      }
      case 'rockCannons': {
        for (let i = this.rocks.length - 1; i >= 0; i--)
          if (this.rocks[i]!.casterId === casterId) this.rocks.splice(i, 1);
        const base = Math.atan2(dir.y, dir.x) + Math.PI / 4;
        for (let k = 0; k < d.count; k++) {
          const ang = base + (k * Math.PI * 2) / d.count;
          this.rocks.push({
            id: `stone-rock-${++this.seq}`,
            casterId,
            def,
            spec: d,
            index: k,
            ang,
            x: at.x + Math.cos(ang) * d.ringM,
            y: at.y + Math.sin(ang) * d.ringM,
            z: 0,
            vx: 0,
            vy: 0,
            ageS: 0,
            phase: 'rise',
            travelledM: 0,
            burstS: 0,
            look: k,
            spin: this.rng() * Math.PI * 2,
            spinRate: (this.rng() < 0.5 ? -1 : 1) * (1.2 + this.rng() * 1.2),
          });
        }
        return true;
      }
      case 'groundStep': {
        for (let i = this.lines.length - 1; i >= 0; i--)
          if (this.lines[i]!.casterId === casterId) {
            this.dropLine(this.lines[i]!, host);
            this.lines.splice(i, 1);
          }
        const total = d.startM + (d.steps - 1) * d.segM + d.wallM * 0.5;
        const ahead = host.blocked({ x: at.x, y: at.y }, { x: at.x + dir.x * total, y: at.y + dir.y * total });
        this.lines.push({
          limitM: ahead === null ? Number.POSITIVE_INFINITY : ahead * total,
          id: `stone-line-${++this.seq}`,
          casterId,
          def,
          spec: d,
          originX: at.x,
          originY: at.y,
          dirX: dir.x,
          dirY: dir.y,
          slabs: [],
          ageS: 0,
          stopped: false,
          struck: new Set(),
        });
        return true;
      }
      case 'stoneFist': {
        const spot = this.spotWithin(at, aim, d.rangeM);
        this.fists.push({ casterId, def, spec: d, x: spot.x, y: spot.y, ageS: 0, phase: 'warn', phaseS: 0 });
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
        return true;
      }
      case 'stoneHands': {
        // Around the nearest enemy that stood in range when the hands were called: the spot is fixed now and never follows.
        const foe = this.nearest(casterId, at, d.rangeM, host);
        const spot = foe ? { x: foe.x, y: foe.y } : this.spotWithin(at, aim, d.rangeM);
        this.hands.push({
          casterId,
          def,
          spec: d,
          x: spot.x,
          y: spot.y,
          ageS: 0,
          phase: 'warn',
          phaseS: 0,
          targetId: null,
          tickS: 0,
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
        return true;
      }
      case 'cataclysm': {
        const spot = this.spotWithin(at, aim, d.rangeM);
        const pillars: StonePillar[] = [];
        const spread = d.radiusM - d.pillarRadiusM;
        // The pillars' spots come from this cast's own numbers, never the fight's shared dice, so the server and every phone raise them in the same places.
        const dice = castDice(this.quakesStarted++);
        // Each pillar at its own random spot inside the circle, kept apart so none sits on another.
        for (let i = 0; i < d.pillars; i++) {
          let best: Vec2 = spot;
          let bestGap = -1;
          for (let tries = 0; tries < 14; tries++) {
            const a = dice() * Math.PI * 2;
            const r = Math.sqrt(dice()) * spread;
            const p = { x: spot.x + Math.cos(a) * r, y: spot.y + Math.sin(a) * r };
            let gap = Math.hypot(p.x - spot.x, p.y - spot.y) < d.finalRadiusM + d.pillarRadiusM ? 0 : 99;
            for (const o of pillars) gap = Math.min(gap, Math.hypot(p.x - o.x, p.y - o.y));
            if (gap > bestGap) {
              bestGap = gap;
              best = p;
            }
            if (gap >= d.pillarRadiusM * 2.1) break;
          }
          pillars.push({
            x: best.x,
            y: best.y,
            radiusM: d.pillarRadiusM,
            big: false,
            atS: d.crackS + i * d.gapS,
            phase: 'wait',
            phaseS: 0,
          });
        }
        pillars.push({
          x: spot.x,
          y: spot.y,
          radiusM: d.finalRadiusM,
          big: true,
          atS: d.crackS + (d.pillars - 1) * d.gapS + d.finalS,
          phase: 'wait',
          phaseS: 0,
        });
        this.quakes.push({ casterId, def, spec: d, x: spot.x, y: spot.y, ageS: 0, pillars });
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
        return true;
      }
      default:
        return false;
    }
  }

  /** The spot he aimed at, no further than `rangeM` from him. */
  private spotWithin(at: Vec2, aim: Vec2, rangeM: number): Vec2 {
    const dx = aim.x - at.x;
    const dy = aim.y - at.y;
    const l = Math.hypot(dx, dy);
    if (l <= rangeM || l < 1e-6) return { x: aim.x, y: aim.y };
    return { x: at.x + (dx / l) * rangeM, y: at.y + (dy / l) * rangeM };
  }

  private enemies(casterId: string, host: AbilityHost): AbilityTarget[] {
    return host.fighters().filter((f) => f.hittable && !this.friendly(f, casterId, host));
  }

  /** A hit that obeys the shared combat rules; true if it connected (not dodged). */
  private strike(
    host: AbilityHost,
    casterId: string,
    def: AbilityDef,
    target: AbilityTarget,
    payload: AbilityPayload,
    dir: Vec2,
  ): boolean {
    return host.hitFighter(casterId, target.id, payload, dir, def.look?.hitFlash);
  }

  // ------------------------------------------------------------------ walls

  /** The solid the physics world holds for this wall: full size, turned to face where it faces. */
  private syncSolid(w: StoneWall, host: AbilityHost): void {
    host.solid?.(w.id, {
      x: w.x,
      y: w.y,
      halfD: w.spec.thicknessM / 2,
      halfW: w.widthM / 2,
      angleRad: Math.atan2(w.dirY, w.dirX),
    });
  }

  private dropWall(i: number, host: AbilityHost): void {
    const w = this.walls[i]!;
    host.solid?.(w.id, null);
    this.walls.splice(i, 1);
  }

  /** Bodies caught where a wall appears are set down just outside it (they are not crushed). */
  private shoveAway(w: StoneWall, host: AbilityHost): void {
    const hd = w.spec.thicknessM / 2;
    const hw = w.widthM / 2;
    for (const f of host.fighters()) {
      if (!f.hittable) continue;
      if (boxDistance(w.x, w.y, w.dirX, w.dirY, hd, hw, f.x, f.y) >= f.radiusM) continue;
      host.nudge?.(f.id, { x: w.dirX * 6, y: w.dirY * 6 });
    }
  }

  /** Where a body at (x, y) stands against this wall, in the wall's own frame: along its facing and across it. */
  private local(w: StoneWall, x: number, y: number): { along: number; across: number } {
    const rx = x - w.x;
    const ry = y - w.y;
    return { along: rx * w.slideX + ry * w.slideY, across: -rx * w.slideY + ry * w.slideX };
  }

  /**
   * A blow reached the wall: from its own caster it shoves it along `dir`; from anyone else it wears it down by `damage`. `a` to `b` is the swept
   * path of the blow and `radiusM` how fat it is. Returns true when a wall was touched.
   */
  blow(attackerId: string, a: Vec2, b: Vec2, radiusM: number, dir: Vec2, damage: number, host: AbilityHost): boolean {
    let touched = false;
    for (const w of this.walls) {
      if (w.phase === 'crumble') continue;
      const hd = w.spec.thicknessM / 2;
      const hw = w.widthM / 2;
      let reached = false;
      for (let i = 0; i <= 6 && !reached; i++) {
        const t = i / 6;
        const px = a.x + (b.x - a.x) * t;
        const py = a.y + (b.y - a.y) * t;
        reached = boxDistance(w.x, w.y, w.dirX, w.dirY, hd, hw, px, py) <= radiusM;
      }
      if (!reached) continue;
      touched = true;
      if (attackerId === w.casterId) this.push(w, dir);
      else this.hurtWall(w, damage, host);
    }
    return touched;
  }

  /** Shoved: slides away along `dir` (the blow's direction) for up to `pushM`. A wall already sliding takes the new heading and a fresh run. */
  private push(w: StoneWall, dir: Vec2): void {
    if (w.phase === 'rise') return;
    const d = norm(dir);
    w.slideX = d.x;
    w.slideY = d.y;
    w.pushedM = 0;
    w.struck.clear();
    w.phase = 'slide';
  }

  /** Something wore the wall down (a blow, a shot): its hit points drop and it flashes; at zero it crumbles. */
  hurtWall(w: StoneWall, damage: number, host: AbilityHost): void {
    if (w.phase === 'crumble') return;
    w.hp -= damage;
    w.hurtS = 0;
    host.emit({
      kind: 'impact',
      ability: w.def.id,
      look: w.def.look,
      vfx: w.def.vfx,
      sfx: w.def.sfx.impact,
      x: w.x,
      y: w.y,
      radiusM: 0.8,
    });
    if (w.hp <= 0) this.breakWall(w, host);
  }

  private breakWall(w: StoneWall, host: AbilityHost): void {
    w.hp = 0;
    w.phase = 'crumble';
    w.crumbleS = 0;
    host.solid?.(w.id, null);
    host.emit({
      kind: 'impact',
      ability: w.def.id,
      look: w.def.look,
      vfx: w.def.vfx,
      sfx: w.def.sfx.release,
      x: w.x,
      y: w.y,
      radiusM: w.widthM * 0.6,
    });
  }

  /** Enemy shots and blows that reach a wall wear it down: the wall (if any) a segment from `from` to `to` crosses, for the shooter's enemies. */
  shotAt(shooterId: string, from: Vec2, to: Vec2, radiusM: number, damage: number, host: AbilityHost): boolean {
    for (const w of this.walls) {
      if (w.phase === 'crumble' || w.casterId === shooterId) continue;
      const hd = w.spec.thicknessM / 2;
      const hw = w.widthM / 2;
      let reached = false;
      for (let i = 0; i <= 8 && !reached; i++) {
        const t = i / 8;
        reached =
          boxDistance(w.x, w.y, w.dirX, w.dirY, hd, hw, from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t) <=
          radiusM;
      }
      if (!reached) continue;
      this.hurtWall(w, damage, host);
      return true;
    }
    return false;
  }

  private stepWall(w: StoneWall, dtS: number, host: AbilityHost): boolean {
    w.ageS += dtS;
    w.hurtS += dtS;
    const d = w.spec;
    if (w.phase === 'crumble') {
      w.crumbleS += dtS;
      return w.crumbleS >= CRUMBLE_S;
    }
    const caster = host.fighters().find((f) => f.id === w.casterId);
    if (w.ageS >= d.lifeS || (caster && !caster.hittable)) {
      this.breakWall(w, host);
      return false;
    }
    if (w.phase === 'rise' && w.ageS >= d.riseS) w.phase = 'stand';
    if (w.phase !== 'slide') return false;
    const step = d.pushSpeedMps * dtS;
    const hd = d.thicknessM / 2;
    let hw = w.widthM / 2;
    // Its own solid is lifted while it looks ahead, or the rays would start inside it and report it blocked at once.
    host.solid?.(w.id, null);
    // Its front face meets a wall or the edge of the arena: the run ends there. Furniture never ends it (owner, 12/12/2026): light pieces are
    // carried along, heavier ones make the section in front of them break away so the rest keeps going.
    const face = { x: w.x + w.slideX * hd, y: w.y + w.slideY * hd };
    let clear = true;
    for (const side of [-0.85, 0, 0.85]) {
      const from = { x: face.x - w.slideY * hw * side, y: face.y + w.slideX * hw * side };
      const to = { x: from.x + w.slideX * (step + 0.12), y: from.y + w.slideY * (step + 0.12) };
      if (host.blocked(from, to, false) !== null) clear = false;
    }
    const ahead = { x: w.x + w.slideX * (hd + step), y: w.y + w.slideY * (hd + step) };
    if (host.standable && !host.standable(ahead, false)) clear = false;
    if (clear && host.shove) {
      const reachM = hd + step + FURNITURE_LOOKAHEAD_M;
      const stays = host.shove(
        {
          x: w.x + w.slideX * (reachM - hd) * 0.5,
          y: w.y + w.slideY * (reachM - hd) * 0.5,
          halfD: (reachM + hd) / 2,
          halfW: hw,
          angleRad: Math.atan2(w.slideY, w.slideX),
        },
        { x: w.slideX, y: w.slideY },
        d.pushSpeedMps,
      );
      if (stays.length > 0) {
        if (!this.breakAway(w, stays, host)) return false;
        hw = w.widthM / 2;
      }
    }
    // Whoever the front face runs into takes the push once.
    for (const f of this.enemies(w.casterId, host)) {
      if (w.struck.has(f.id)) continue;
      const l = this.local(w, f.x, f.y);
      if (l.along < hd - 0.15 || l.along > hd + f.radiusM + 0.45 + step) continue;
      if (Math.abs(l.across) > hw + f.radiusM * 0.6) continue;
      w.struck.add(f.id);
      this.strike(host, w.casterId, w.def, f, w.def.payload, { x: w.slideX, y: w.slideY });
    }
    if (!clear) {
      w.phase = 'stand';
      this.syncSolid(w, host);
      host.emit({
        kind: 'impact',
        ability: w.def.id,
        look: w.def.look,
        vfx: w.def.vfx,
        sfx: w.def.sfx.impact,
        x: face.x,
        y: face.y,
        radiusM: 1,
      });
      return false;
    }
    w.x += w.slideX * step;
    w.y += w.slideY * step;
    w.pushedM += step;
    this.syncSolid(w, host);
    // A body in front is carried along rather than ground into the stone.
    for (const f of host.fighters()) {
      if (!f.hittable || f.id === w.casterId) continue;
      if (boxDistance(w.x, w.y, w.slideX, w.slideY, hd, hw, f.x, f.y) < f.radiusM)
        host.nudge?.(f.id, { x: w.slideX * d.pushSpeedMps, y: w.slideY * d.pushSpeedMps });
    }
    if (w.pushedM >= d.pushM) w.phase = 'stand';
    return false;
  }

  /**
   * The wall runs into furniture it cannot carry (owner, 12/12/2026): the stretch of wall in front of each such piece breaks off into rubble, the
   * furniture is jolted a little by the blow, and what is left of the wall (one piece each side) carries on. Returns false if nothing was left (it crumbles).
   */
  private breakAway(w: StoneWall, stays: readonly { x: number; y: number; r: number }[], host: AbilityHost): boolean {
    const hw = w.widthM / 2;
    const cuts: [number, number][] = [];
    for (const p of stays) {
      const a = this.local(w, p.x, p.y).across;
      cuts.push([a - p.r - CUT_MARGIN_M, a + p.r + CUT_MARGIN_M]);
      host.hitEnvironment(
        w.casterId,
        { x: p.x, y: p.y },
        p.r + 0.1,
        {
          ...w.def.payload,
          damage: w.def.payload.damage * FURNITURE_JOLT_SHARE,
          strength: w.def.payload.strength * FURNITURE_JOLT_SHARE,
        },
        { x: w.slideX, y: w.slideY },
        true,
      );
      host.emit({
        kind: 'impact',
        ability: w.def.id,
        look: w.def.look,
        vfx: w.def.vfx,
        sfx: w.def.sfx.impact,
        x: p.x - w.slideX * 0.4,
        y: p.y - w.slideY * 0.4,
        radiusM: Math.max(0.8, p.r + CUT_MARGIN_M),
      });
    }
    cuts.sort((a, b) => a[0] - b[0]);
    const keep: [number, number][] = [];
    let from = -hw;
    for (const [c0, c1] of cuts) {
      if (c0 > from) keep.push([from, Math.min(c0, hw)]);
      from = Math.max(from, c1);
    }
    if (from < hw) keep.push([from, hw]);
    const pieces = keep.filter(([a, b]) => b - a >= MIN_PIECE_M);
    if (pieces.length === 0) {
      this.breakWall(w, host);
      return false;
    }
    const sx = -w.slideY;
    const sy = w.slideX;
    const total = w.widthM;
    const base = { x: w.x, y: w.y };
    const mk = (a: number, b: number, id: string): StoneWall => ({
      ...w,
      id,
      x: base.x + sx * ((a + b) / 2),
      y: base.y + sy * ((a + b) / 2),
      widthM: b - a,
      hp: (w.hp * (b - a)) / total,
      struck: new Set(w.struck),
    });
    host.solid?.(w.id, null);
    const first = pieces[0]!;
    const shaped = mk(first[0], first[1], w.id);
    w.x = shaped.x;
    w.y = shaped.y;
    w.widthM = shaped.widthM;
    w.hp = shaped.hp;
    for (const [a, b] of pieces.slice(1)) {
      const piece = mk(a, b, `${w.id}-${++this.seq}`);
      this.walls.push(piece);
      this.syncSolid(piece, host);
    }
    return true;
  }

  // ------------------------------------------------------------------ rocks

  private stepRock(r: StoneRock, dtS: number, host: AbilityHost): boolean {
    const d = r.spec;
    r.ageS += dtS;
    r.spin += r.spinRate * dtS;
    if (r.phase === 'burst') {
      r.burstS += dtS;
      return r.burstS >= ROCK_BURST_S;
    }
    const caster = host.fighters().find((f) => f.id === r.casterId);
    if (r.phase !== 'fly' && !caster?.hittable) {
      // Its caster fell: the unlaunched rocks drop and break where they hang.
      r.phase = 'burst';
      r.burstS = 0;
      return false;
    }
    if (r.phase === 'rise' || r.phase === 'orbit') {
      const at = host.position(r.casterId);
      // They turn slowly round him, rising out of the floor.
      r.ang += dtS * 0.9;
      r.x = at.x + Math.cos(r.ang) * d.ringM;
      r.y = at.y + Math.sin(r.ang) * d.ringM;
      const rise = Math.min(1, r.ageS / d.riseS);
      r.z = ROCK_HOVER_M * rise * (2 - rise) + (rise >= 1 ? Math.sin(r.ageS * 3 + r.index) * 0.06 : 0);
      if (r.phase === 'rise' && r.ageS >= d.riseS) r.phase = 'orbit';
      // One after another, each at where the nearest enemy stands as it goes.
      const launchAt = d.riseS + d.holdS + r.index * d.gapS;
      if (r.ageS >= launchAt) {
        const foe = this.nearest(r.casterId, { x: r.x, y: r.y }, d.rangeM + 4, host);
        const toward = foe
          ? norm({ x: foe.x - r.x, y: foe.y - r.y })
          : norm({ x: Math.cos(r.ang), y: Math.sin(r.ang) });
        r.vx = toward.x * d.speedMps;
        r.vy = toward.y * d.speedMps;
        r.phase = 'fly';
        r.travelledM = 0;
        host.emit({
          kind: 'release',
          ability: r.def.id,
          look: r.def.look,
          vfx: r.def.vfx,
          sfx: r.def.sfx.release,
          x: r.x,
          y: r.y,
          dirX: toward.x,
          dirY: toward.y,
        });
      }
      return false;
    }
    // In flight: straight at where it was thrown, sinking toward the floor as it goes.
    const from = { x: r.x, y: r.y };
    const to = { x: r.x + r.vx * dtS, y: r.y + r.vy * dtS };
    const step = Math.hypot(to.x - from.x, to.y - from.y);
    r.travelledM += step;
    r.z = Math.max(0.45, r.z - dtS * 0.7);
    const dir = norm({ x: r.vx, y: r.vy });
    let done = false;
    for (const f of this.enemies(r.casterId, host)) {
      if (segmentDistance(from, to, f) > d.radiusM + f.radiusM) continue;
      if (!this.strike(host, r.casterId, r.def, f, r.def.payload, dir)) continue; // dodged: it flies on
      done = true;
      break;
    }
    if (!done) {
      // A rock stops against a standing wall of anyone's (it wears an enemy wall down) or the first obstacle in its way.
      if (this.shotAt(r.casterId, from, to, d.radiusM, r.def.payload.damage * 0.6, host)) done = true;
      else if (host.blocked(from, to) !== null) done = true;
    }
    if (!done && r.travelledM >= d.rangeM) done = true;
    r.x = to.x;
    r.y = to.y;
    if (done) {
      r.phase = 'burst';
      r.burstS = 0;
      host.emit({
        kind: 'impact',
        ability: r.def.id,
        look: r.def.look,
        vfx: r.def.vfx,
        sfx: r.def.sfx.impact,
        x: r.x,
        y: r.y,
        radiusM: 1.1,
      });
    }
    return false;
  }

  // ------------------------------------------------------------------ the step line

  /** The ids of the physics solids a line's slabs stand for. */
  private slabSolidId(l: StoneLine, index: number): string {
    return `${l.id}:${index}`;
  }

  /** The ridge goes: every slab's solid leaves the physics world with it. */
  private dropLine(l: StoneLine, host: AbilityHost | null): void {
    if (!host) return;
    for (const s of l.slabs) host.solid?.(this.slabSolidId(l, s.index), null);
  }

  private stepLine(l: StoneLine, dtS: number, host: AbilityHost): boolean {
    const d = l.spec;
    l.ageS += dtS;
    for (const s of l.slabs) {
      s.ageS += dtS;
      // A slab that has sunk away is no longer in the way.
      if (s.ageS >= d.lingerS + PILLAR_SINK_S * 0.5) host.solid?.(this.slabSolidId(l, s.index), null);
    }
    // One stamp, then the next slab: they come one after another down the single straight line he aimed along.
    while (!l.stopped && l.slabs.length < d.steps && l.ageS >= l.slabs.length * d.stepS) {
      const i = l.slabs.length;
      const dist = d.startM + i * d.segM;
      const cx = l.originX + l.dirX * dist;
      const cy = l.originY + l.dirY * dist;
      if (dist + d.wallM * 0.5 > l.limitM) {
        l.stopped = true;
        break;
      }
      l.slabs.push({ x: cx, y: cy, ageS: 0, index: i });
      host.emit({
        kind: 'impact',
        ability: l.def.id,
        look: l.def.look,
        vfx: l.def.vfx,
        sfx: l.def.sfx.release,
        x: cx,
        y: cy,
        radiusM: d.widthM,
      });
      // Whoever stands where the rock rises is struck once and thrown out of it through the thin way (into the gap on the side they were on); a body that
      // dodges is still set down just outside the wall, so nobody is ever left inside the solid.
      const half = d.wallM * 0.5;
      for (const f of this.enemies(l.casterId, host)) {
        if (boxDistance(cx, cy, l.dirX, l.dirY, half, d.widthM * 0.5, f.x, f.y) >= f.radiusM) continue;
        const side = (f.x - cx) * l.dirX + (f.y - cy) * l.dirY >= 0 ? 1 : -1;
        const out = { x: l.dirX * side, y: l.dirY * side };
        if (!l.struck.has(f.id) && this.strike(host, l.casterId, l.def, f, l.def.payload, out)) l.struck.add(f.id);
        host.nudge?.(f.id, { x: out.x * 8, y: out.y * 8 });
      }
      // Furniture and doors where it rises are knocked about or broken by the same blow.
      host.hitEnvironment(
        l.casterId,
        { x: cx, y: cy },
        d.widthM * 0.5 + 0.2,
        l.def.payload,
        { x: l.dirX, y: l.dirY },
        false,
      );
      host.solid?.(this.slabSolidId(l, i), {
        x: cx,
        y: cy,
        halfD: half,
        halfW: d.widthM * 0.5,
        angleRad: Math.atan2(l.dirY, l.dirX),
      });
    }
    const done = this.lineDone(l) && l.ageS >= (l.slabs.length - 1) * d.stepS + d.lingerS + PILLAR_SINK_S;
    if (done) this.dropLine(l, host);
    return done;
  }

  // ------------------------------------------------------------------ fist

  private stepFist(f: StoneFist, dtS: number, host: AbilityHost): boolean {
    const d = f.spec;
    f.ageS += dtS;
    f.phaseS += dtS;
    if (f.phase === 'warn' && f.phaseS >= d.warnS) {
      f.phase = 'erupt';
      f.phaseS = 0;
      host.emit({
        kind: 'impact',
        ability: f.def.id,
        look: f.def.look,
        vfx: f.def.vfx,
        sfx: f.def.sfx.release,
        x: f.x,
        y: f.y,
        radiusM: d.radiusM,
      });
      for (const t of this.enemies(f.casterId, host)) {
        if (Math.hypot(t.x - f.x, t.y - f.y) > d.radiusM + t.radiusM * 0.5) continue;
        const dir = norm({ x: t.x - f.x, y: t.y - f.y });
        if (!this.strike(host, f.casterId, f.def, t, f.def.payload, dir)) continue;
        this.lift(f.casterId, f.def, dir, t, { liftS: d.liftS, liftM: d.liftM, fallDamage: d.fallDamage }, host);
      }
    } else if (f.phase === 'erupt' && f.phaseS >= PILLAR_STAND_S) {
      f.phase = 'sink';
      f.phaseS = 0;
    }
    return f.phase === 'sink' && f.phaseS >= PILLAR_SINK_S;
  }

  // ------------------------------------------------------------------ hands

  private stepHands(h: StoneHands, dtS: number, host: AbilityHost): boolean {
    const d = h.spec;
    h.ageS += dtS;
    h.phaseS += dtS;
    if (h.phase === 'warn' && h.phaseS >= d.warnS) {
      h.phase = 'close';
      h.phaseS = 0;
    } else if (h.phase === 'close' && h.phaseS >= d.closeS) {
      // They meet: whoever is inside the circle now is seized. Anyone outside is missed, and the hands do not go after them.
      let best: AbilityTarget | null = null;
      let bestDist = Number.POSITIVE_INFINITY;
      for (const t of this.enemies(h.casterId, host)) {
        const dist = Math.hypot(t.x - h.x, t.y - h.y);
        if (dist > d.radiusM + t.radiusM * 0.4 || dist >= bestDist) continue;
        if (this.airborne(t, host)) continue;
        best = t;
        bestDist = dist;
      }
      h.phaseS = 0;
      if (best) {
        h.phase = 'hold';
        h.targetId = best.id;
        h.tickS = d.tickS;
        host.hold?.(best.id, d.holdS + 0.1);
        host.emit({
          kind: 'impact',
          ability: h.def.id,
          look: h.def.look,
          vfx: h.def.vfx,
          sfx: h.def.sfx.release,
          x: h.x,
          y: h.y,
          radiusM: d.radiusM,
        });
      } else {
        h.phase = 'break';
        host.emit({
          kind: 'fizzle',
          ability: h.def.id,
          look: h.def.look,
          vfx: h.def.vfx,
          sfx: h.def.sfx.impact,
          x: h.x,
          y: h.y,
        });
      }
    } else if (h.phase === 'hold') {
      const t = host.fighters().find((f) => f.id === h.targetId);
      if (!t?.hittable || h.phaseS >= d.holdS) {
        if (t) host.hold?.(t.id, 0);
        h.phase = 'break';
        h.phaseS = 0;
        host.emit({
          kind: 'impact',
          ability: h.def.id,
          look: h.def.look,
          vfx: h.def.vfx,
          sfx: h.def.sfx.impact,
          x: h.x,
          y: h.y,
          radiusM: d.radiusM,
        });
      } else {
        host.hold?.(t.id, 0.2);
        h.tickS -= dtS;
        if (h.tickS <= 0) {
          h.tickS += d.tickS;
          this.strike(host, h.casterId, h.def, t, h.def.payload, norm({ x: t.x - h.x, y: t.y - h.y }));
        }
      }
    } else if (h.phase === 'break' && h.phaseS >= CRUMBLE_S) return true;
    return false;
  }

  /** A body well off the floor (leaping, thrown, flying) is not inside the hands. */
  private airborne(t: AbilityTarget, host: AbilityHost): boolean {
    const s = host.legTrapState?.(t.id);
    return !!s && s.heightM > 0.5;
  }

  // ------------------------------------------------------------------ cataclysm

  private stepQuake(q: Cataclysm, dtS: number, host: AbilityHost): boolean {
    const d = q.spec;
    q.ageS += dtS;
    let alive = false;
    for (const p of q.pillars) {
      if (p.phase === 'wait' && q.ageS >= p.atS) {
        p.phase = 'erupt';
        p.phaseS = 0;
        host.emit({
          kind: 'impact',
          ability: q.def.id,
          look: q.def.look,
          vfx: q.def.vfx,
          sfx: p.big ? q.def.sfx.release : q.def.sfx.impact,
          x: p.x,
          y: p.y,
          radiusM: p.radiusM,
        });
        const payload = p.big
          ? { ...q.def.payload, damage: q.def.payload.damage * d.finalDamageFactor, heavy: true }
          : q.def.payload;
        for (const t of this.enemies(q.casterId, host)) {
          if (Math.hypot(t.x - p.x, t.y - p.y) > p.radiusM + t.radiusM * 0.5) continue;
          const dir = norm({ x: t.x - p.x, y: t.y - p.y });
          if (!this.strike(host, q.casterId, q.def, t, payload, dir)) continue;
          this.lift(
            q.casterId,
            q.def,
            dir,
            t,
            { liftS: d.liftS, liftM: p.big ? d.liftM * 1.3 : d.liftM, fallDamage: d.fallDamage },
            host,
          );
        }
      }
      if (p.phase !== 'wait') p.phaseS += dtS;
      if (p.phase === 'erupt' && p.phaseS >= PILLAR_STAND_S) {
        p.phase = 'sink';
        p.phaseS = 0;
      }
      if (!(p.phase === 'sink' && p.phaseS >= PILLAR_SINK_S)) alive = true;
    }
    return !alive;
  }

  // ------------------------------------------------------------------ the world's step

  update(dtS: number, host: AbilityHost): void {
    this.host = host;
    for (let i = this.walls.length - 1; i >= 0; i--)
      if (this.stepWall(this.walls[i]!, dtS, host)) this.dropWall(i, host);
    for (let i = this.rocks.length - 1; i >= 0; i--)
      if (this.stepRock(this.rocks[i]!, dtS, host)) this.rocks.splice(i, 1);
    for (let i = this.lines.length - 1; i >= 0; i--)
      if (this.stepLine(this.lines[i]!, dtS, host)) this.lines.splice(i, 1);
    for (let i = this.fists.length - 1; i >= 0; i--)
      if (this.stepFist(this.fists[i]!, dtS, host)) this.fists.splice(i, 1);
    for (let i = this.hands.length - 1; i >= 0; i--)
      if (this.stepHands(this.hands[i]!, dtS, host)) this.hands.splice(i, 1);
    for (let i = this.quakes.length - 1; i >= 0; i--)
      if (this.stepQuake(this.quakes[i]!, dtS, host)) this.quakes.splice(i, 1);
  }

  /** The caster was knocked out or the battle reset: what he made ends with him (a held fighter is let go). */
  clearOf(casterId: string): void {
    const host = this.host;
    for (let i = this.walls.length - 1; i >= 0; i--) {
      const w = this.walls[i]!;
      if (w.casterId !== casterId) continue;
      if (host) this.dropWall(i, host);
      else this.walls.splice(i, 1);
    }
    for (let i = this.rocks.length - 1; i >= 0; i--) if (this.rocks[i]!.casterId === casterId) this.rocks.splice(i, 1);
    for (let i = this.lines.length - 1; i >= 0; i--)
      if (this.lines[i]!.casterId === casterId) {
        this.dropLine(this.lines[i]!, host);
        this.lines.splice(i, 1);
      }
    for (let i = this.fists.length - 1; i >= 0; i--) if (this.fists[i]!.casterId === casterId) this.fists.splice(i, 1);
    for (let i = this.hands.length - 1; i >= 0; i--) {
      const h = this.hands[i]!;
      if (h.casterId !== casterId) continue;
      if (h.phase === 'hold' && h.targetId) host?.hold?.(h.targetId, 0);
      this.hands.splice(i, 1);
    }
    for (let i = this.quakes.length - 1; i >= 0; i--)
      if (this.quakes[i]!.casterId === casterId) this.quakes.splice(i, 1);
  }
}

/** Shortest distance from a body at `p` to the segment `a`..`b`. */
function segmentDistance(a: Vec2, b: Vec2, p: Vec2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
}
