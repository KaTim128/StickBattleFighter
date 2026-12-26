import type {
  AbilityDef,
  AbilityPayload,
  CataclysmDelivery,
  GroundStepDelivery,
  GroundWallDelivery,
  RockCannonsDelivery,
  StoneHandsDelivery,
  StoneSpikesDelivery,
} from './ability-def';
import type { AbilityHost, AbilityTarget } from './ability-world';

type Vec2 = { x: number; y: number };

/**
 * Brock's stone (owner, 11/12/2026): the Ground Wall, the Ground Cannons, the Ground Step line, the Seismic Spikes, the Boulder Snare and the Tectonic
 * Cataclysm. Simulated here and drawn from this state by `src/vfx/stone-vfx.ts`; every hit goes through `AbilityHost.hitFighter`, so stone obeys the
 * shared combat rules. The wall is also a real solid in the physics world (`AbilityHost.solid`), so bodies cannot walk through it.
 */

/** How long a wall crumbles for once it is spent, and a burst rock or a sunk pillar lingers. */
export const CRUMBLE_S = 0.6;
/** Boulder Snare: each boulder is a slab this deep and wide (half extents); closed, their inner faces stand just clear of a body at the centre. */
export const SNARE_HALF_D_M = 0.5;
export const SNARE_HALF_W_M = 1.1;
export const SNARE_CLOSED_M = 1.05;
const SNARE_PULL_MPS = 12;
/** How fast loose furniture slides out of a Ground Snare's circle while the ground erupts. */
const SNARE_SWEEP_MPS = 2.6;
export const ROCK_BURST_S = 0.35;
/** How long a pillar or spike stays up before it sinks again. */
export const PILLAR_STAND_S = 0.7;
export const PILLAR_SINK_S = 0.4;
/** A standing pillar's solid is this share of its radius across (a square inside the round rock, so a body never snags on a corner it cannot see). */
const PILLAR_SOLID_K = 0.85;
/** Height the cannon rocks hang at, metres. */
export const ROCK_HOVER_M = 1.15;
/** How long unlaunched cannon rocks take to sink back into the floor when their caster is hit. */
export const ROCK_SINK_S = 0.3;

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
  phase: 'rise' | 'orbit' | 'fly' | 'burst' | 'sink';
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

export interface StoneSpike {
  readonly x: number;
  readonly y: number;
  /** Seconds since it broke the ground; negative while it is still to come. */
  ageS: number;
}

export interface StoneSpikes {
  readonly casterId: string;
  readonly def: AbilityDef;
  readonly spec: StoneSpikesDelivery;
  readonly x: number;
  readonly y: number;
  readonly spikes: StoneSpike[];
  ageS: number;
  /** Opponents one of them has thrown: each takes the blow once. */
  readonly struck: Set<string>;
}

export interface StoneHands {
  readonly casterId: string;
  readonly def: AbilityDef;
  readonly spec: StoneHandsDelivery;
  readonly x: number;
  readonly y: number;
  /** The line the two boulders close along (unit vector): one on each side of the centre. */
  readonly axisX: number;
  readonly axisY: number;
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
  /** Opponents a rock has struck: each is drawn to (x, y) until `leftS` runs out or it arrives (owner, 14/12/2026). */
  readonly pulls: { id: string; leftS: number }[];
  /** Opponents already struck by one of the ordinary pillars: each takes that blow once, however many pillars overlap its spot. */
  readonly struck: Set<string>;
}

/**
 * Where the pillars of a Cataclysm rise (owner, 15/12/2026: no safe spot inside the circle). They stand in two rings round the middle pillar, spaced
 * so that any point between the middle pillar's reach and the circle's rim lies within a pillar's reach, in an order and at a turn drawn from the cast's
 * own dice (so it still looks random, and is the same on every machine). The inner ring takes about two fifths of `pillars`.
 */
export function cataclysmLayout(d: CataclysmDelivery, dice: () => number): { x: number; y: number }[] {
  const inner = Math.max(1, Math.round(d.pillars * 0.42));
  const rings = [
    { n: inner, r: d.finalRadiusM + d.pillarRadiusM * 0.75 },
    { n: Math.max(1, d.pillars - inner), r: Math.max(0.1, d.radiusM - d.pillarRadiusM * 0.55) },
  ];
  const spots: { x: number; y: number }[] = [];
  for (const ring of rings) {
    const turn = dice() * Math.PI * 2;
    for (let i = 0; i < ring.n; i++) {
      const a = turn + (i / ring.n) * Math.PI * 2;
      spots.push({ x: Math.cos(a) * ring.r, y: Math.sin(a) * ring.r });
    }
  }
  // The order they erupt in is shuffled, so the wave never sweeps round in a predictable circle.
  for (let i = spots.length - 1; i > 0; i--) {
    const j = Math.floor(dice() * (i + 1));
    [spots[i], spots[j]] = [spots[j]!, spots[i]!];
  }
  return spots;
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

/** The pull toward the middle of the Cataclysm stops this close to it, and never exceeds this speed. */
const CATACLYSM_PULL_STOP_M = 0.3;
const CATACLYSM_PULL_MAX_MPS = 14;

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
  readonly spikes: StoneSpikes[] = [];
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
    for (const r of this.rocks)
      if (r.casterId === casterId && r.phase !== 'burst' && r.phase !== 'sink') ids.add(r.def.id);
    for (const l of this.lines) if (l.casterId === casterId && !this.lineDone(l)) ids.add(l.def.id);
    for (const f of this.spikes)
      if (f.casterId === casterId && f.spikes.some((k) => k.ageS < PILLAR_STAND_S)) ids.add(f.def.id);
    for (const h of this.hands) if (h.casterId === casterId && h.phase !== 'break') ids.add(h.def.id);
    for (const q of this.quakes) if (q.casterId === casterId) ids.add(q.def.id);
    return ids.size ? [...ids] : [];
  }

  private lineDone(l: StoneLine): boolean {
    return l.stopped || l.slabs.length >= l.spec.steps;
  }

  /** Start one of Brock's deliveries. Returns false if `def` is not one of them. */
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
      case 'stoneSpikes': {
        const spot = this.spotWithin(at, aim, d.rangeM);
        // Spread evenly round the spot, the first one beyond it; one that would rise outside the arena comes up nearer the middle.
        const turn = Math.atan2(dir.y, dir.x);
        const spikes = Array.from({ length: Math.max(1, Math.round(d.count)) }, (_, i): StoneSpike => {
          const a = turn + (i / d.count) * Math.PI * 2;
          const from = (k: number): Vec2 => ({
            x: spot.x + Math.cos(a) * d.spreadM * k,
            y: spot.y + Math.sin(a) * d.spreadM * k,
          });
          const k = [1, 0.5].find((share) => host.standable?.(from(share), false) ?? true) ?? 0;
          return { ...from(k), ageS: -d.warnS - i * d.gapS };
        });
        this.spikes.push({ casterId, def, spec: d, x: spot.x, y: spot.y, spikes, ageS: 0, struck: new Set() });
        host.emit({
          kind: 'telegraph',
          ability: def.id,
          look: def.look,
          vfx: def.vfx,
          sfx: def.sfx.cast,
          x: spot.x,
          y: spot.y,
          radiusM: d.spreadM + d.radiusM,
        });
        return true;
      }
      case 'stoneHands': {
        // Around the nearest enemy that stood in range when the hands were called: the spot is fixed now and never follows.
        const foe = this.nearest(casterId, at, d.rangeM, host);
        const spot = foe ? { x: foe.x, y: foe.y } : this.spotWithin(at, aim, d.rangeM);
        // The boulders flank the spot from either side of the line between caster and spot, so the foe stands between them as they come in.
        const axis = norm({ x: -(spot.y - at.y), y: spot.x - at.x });
        this.hands.push({
          casterId,
          def,
          spec: d,
          x: spot.x,
          y: spot.y,
          axisX: axis.x,
          axisY: axis.y,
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
        // The pillars' spots come from this cast's own numbers, never the fight's shared dice, so the server and every phone raise them in the same places.
        const dice = castDice(this.quakesStarted++);
        cataclysmLayout(d, dice).forEach((o, i) => {
          pillars.push({
            x: spot.x + o.x,
            y: spot.y + o.y,
            radiusM: d.pillarRadiusM,
            big: false,
            atS: d.crackS + i * d.gapS,
            phase: 'wait',
            phaseS: 0,
          });
        });
        pillars.push({
          x: spot.x,
          y: spot.y,
          radiusM: d.finalRadiusM,
          big: true,
          atS: d.crackS + (pillars.length - 1) * d.gapS + d.finalS,
          phase: 'wait',
          phaseS: 0,
        });
        this.quakes.push({
          casterId,
          def,
          spec: d,
          x: spot.x,
          y: spot.y,
          ageS: 0,
          pillars,
          pulls: [],
          struck: new Set(),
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
    const hw = w.widthM / 2;
    // Its own solid is lifted while it looks ahead, or the rays would start inside it and report it blocked at once.
    host.solid?.(w.id, null);
    // The launched slab shatters on the first thing it meets (owner, 14/12/2026): an opponent, a piece of furniture, a wall or the edge of the arena.
    const face = { x: w.x + w.slideX * hd, y: w.y + w.slideY * hd };
    for (const f of this.enemies(w.casterId, host)) {
      if (w.struck.has(f.id)) continue;
      const l = this.local(w, f.x, f.y);
      if (l.along < hd - 0.15 || l.along > hd + f.radiusM + 0.45 + step) continue;
      if (Math.abs(l.across) > hw + f.radiusM * 0.6) continue;
      w.struck.add(f.id);
      this.strike(host, w.casterId, w.def, f, w.def.payload, { x: w.slideX, y: w.slideY });
      this.shatter(w, { x: face.x + w.slideX * step, y: face.y + w.slideY * step }, host);
      return false;
    }
    let hit: Vec2 | null = null;
    for (const side of [-0.85, 0, 0.85]) {
      const from = { x: face.x - w.slideY * hw * side, y: face.y + w.slideX * hw * side };
      const to = { x: from.x + w.slideX * (step + 0.12), y: from.y + w.slideY * (step + 0.12) };
      const at = host.blocked(from, to, true);
      if (at !== null) {
        hit = { x: from.x + (to.x - from.x) * at, y: from.y + (to.y - from.y) * at };
        break;
      }
    }
    const ahead = { x: w.x + w.slideX * (hd + step), y: w.y + w.slideY * (hd + step) };
    if (hit === null && host.standable && !host.standable(ahead, false)) hit = ahead;
    if (hit !== null) {
      // Furniture takes the blow (a chair breaks, a cabinet is dented); a wall or the arena edge just stops it.
      host.hitEnvironment(w.casterId, hit, 0.6, w.def.payload, { x: w.slideX, y: w.slideY }, false);
      this.shatter(w, hit, host);
      return false;
    }
    w.x += w.slideX * step;
    w.y += w.slideY * step;
    w.pushedM += step;
    this.syncSolid(w, host);
    if (w.pushedM >= d.pushM) w.phase = 'stand';
    return false;
  }

  /** The launched wall meets something: it breaks apart where it struck and is gone. */
  private shatter(w: StoneWall, at: Vec2, host: AbilityHost): void {
    w.x = at.x - w.slideX * (w.spec.thicknessM / 2);
    w.y = at.y - w.slideY * (w.spec.thicknessM / 2);
    this.breakWall(w, host);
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
    if (r.phase === 'sink') {
      // Back into the ground: it settles to the floor where it hangs and is gone.
      r.burstS += dtS;
      r.z = Math.max(0, r.z - (ROCK_HOVER_M / ROCK_SINK_S) * dtS);
      return r.burstS >= ROCK_SINK_S;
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
      // One sweeping hit: the peaks overlap, so the ridge is a single unbroken box that advances. Whoever it reaches is struck once, thrown up and
      // shoved on along the line (never re-hit by the next peak, so no jitter); a body that cannot be struck (guarding, immune) is still set down
      // just ahead of the rock, so nobody is left inside the solid.
      const half = d.wallM * 0.5;
      const out = { x: l.dirX, y: l.dirY };
      for (const f of this.enemies(l.casterId, host)) {
        if (boxDistance(cx, cy, l.dirX, l.dirY, half, d.widthM * 0.5, f.x, f.y) >= f.radiusM) continue;
        if (l.struck.has(f.id)) continue;
        if (this.strike(host, l.casterId, l.def, f, l.def.payload, out)) {
          l.struck.add(f.id);
          this.lift(l.casterId, l.def, out, f, { liftS: d.liftS, liftM: d.liftM, fallDamage: d.fallDamage }, host);
          host.nudge?.(f.id, { x: out.x * d.shoveMps, y: out.y * d.shoveMps });
        } else host.nudge?.(f.id, { x: out.x * 8, y: out.y * 8 });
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

  private stepSpikes(s: StoneSpikes, dtS: number, host: AbilityHost): boolean {
    const d = s.spec;
    s.ageS += dtS;
    for (const k of s.spikes) {
      const waiting = k.ageS < 0;
      k.ageS += dtS;
      if (!waiting || k.ageS < 0) continue;
      host.emit({
        kind: 'impact',
        ability: s.def.id,
        look: s.def.look,
        vfx: s.def.vfx,
        sfx: s.def.sfx.release,
        x: k.x,
        y: k.y,
        radiusM: d.radiusM,
      });
      for (const t of this.enemies(s.casterId, host)) {
        if (s.struck.has(t.id) || Math.hypot(t.x - k.x, t.y - k.y) > d.radiusM + t.radiusM * 0.5) continue;
        s.struck.add(t.id);
        const dir = norm({ x: t.x - k.x, y: t.y - k.y });
        if (!this.strike(host, s.casterId, s.def, t, s.def.payload, dir)) continue;
        this.lift(s.casterId, s.def, dir, t, { liftS: d.liftS, liftM: d.liftM, fallDamage: d.fallDamage }, host);
      }
    }
    return s.spikes.every((k) => k.ageS >= PILLAR_STAND_S + PILLAR_SINK_S);
  }

  // ------------------------------------------------------------------ hands

  private stepHands(h: StoneHands, dtS: number, host: AbilityHost): boolean {
    const d = h.spec;
    h.ageS += dtS;
    h.phaseS += dtS;
    if (h.phase === 'warn' || h.phase === 'close') this.sweepFurniture(h, host);
    if ((h.phase === 'warn' && h.phaseS >= d.warnS * 0.5) || h.phase === 'close') this.crushUnderBoulders(h, host);
    if (h.phase === 'warn' && h.phaseS >= d.warnS) {
      h.phase = 'close';
      h.phaseS = 0;
      // Whoever is inside the circle as the boulders start in is caught: helpless, and drawn to the middle so the boulders meet round him.
      let best: AbilityTarget | null = null;
      let bestDist = Number.POSITIVE_INFINITY;
      for (const t of this.enemies(h.casterId, host)) {
        const dist = Math.hypot(t.x - h.x, t.y - h.y);
        if (dist > d.radiusM + t.radiusM * 0.4 || dist >= bestDist) continue;
        if (this.airborne(t, host)) continue;
        best = t;
        bestDist = dist;
      }
      if (best) {
        h.targetId = best.id;
        host.hold?.(best.id, d.closeS + d.holdS + 0.2);
      }
    } else if (h.phase === 'close') {
      const t = h.targetId ? host.fighters().find((f) => f.id === h.targetId) : undefined;
      if (t?.hittable && h.phaseS < d.closeS) {
        this.pullToCentre(h, t, Math.max(dtS, d.closeS - h.phaseS), host);
        host.hold?.(t.id, d.closeS - h.phaseS + d.holdS + 0.2);
      } else if (h.phaseS >= d.closeS) {
        h.phaseS = 0;
        if (t?.hittable && Math.hypot(t.x - h.x, t.y - h.y) <= SNARE_CLOSED_M) {
          h.phase = 'hold';
          h.tickS = d.tickS;
          this.syncSnareSolids(h, host);
          host.hold?.(t.id, d.holdS + 0.1);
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
          // Nobody was caught (or he was knocked clear): the boulders meet on empty ground.
          if (t) host.hold?.(t.id, 0);
          h.targetId = null;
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
      }
    } else if (h.phase === 'hold') {
      const t = host.fighters().find((f) => f.id === h.targetId);
      if (!t?.hittable || h.phaseS >= d.holdS) {
        if (t) {
          host.hold?.(t.id, 0);
          host.drive(t.id, null, 0);
        }
        this.dropSnareSolids(h, host);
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
        this.pullToCentre(h, t, 0.15, host); // pinned in the middle between the two boulders
        h.tickS -= dtS;
        if (h.tickS <= 0) {
          h.tickS += d.tickS;
          this.strike(host, h.casterId, h.def, t, h.def.payload, norm({ x: t.x - h.x, y: t.y - h.y }));
        }
      }
    } else if (h.phase === 'break' && h.phaseS >= CRUMBLE_S) return true;
    return false;
  }

  /**
   * Owner, 19/12/2026: as the ground erupts, loose furniture in the affected circle slides out to both sides, each piece away from the middle along the line the
   * boulders close on, so the earth seems to heave it aside. Heavy or fixed furniture stays (the host decides); fighters are not touched here.
   */
  private sweepFurniture(h: StoneHands, host: AbilityHost): void {
    const R = h.spec.radiusM;
    const angleRad = Math.atan2(h.axisY, h.axisX);
    for (const side of [-1, 1])
      host.shove?.(
        { x: h.x + h.axisX * side * R * 0.5, y: h.y + h.axisY * side * R * 0.5, halfD: R * 0.5, halfW: R, angleRad },
        { x: h.axisX * side, y: h.axisY * side },
        SNARE_SWEEP_MPS,
      );
  }

  /** Light furniture under either boulder, as it rises and closes, is broken (the stone is the heavier thing); heavy or fixed furniture stands. */
  private crushUnderBoulders(h: StoneHands, host: AbilityHost): void {
    const open = h.phase === 'close' ? 1 - Math.min(1, h.phaseS / h.spec.closeS) : 1;
    const reach = h.spec.radiusM * 0.95 * open + SNARE_CLOSED_M * (1 - open);
    const angleRad = Math.atan2(h.axisY, h.axisX);
    for (const side of [-1, 1])
      host.crushFurniture?.(
        {
          x: h.x + h.axisX * side * reach,
          y: h.y + h.axisY * side * reach,
          halfD: SNARE_HALF_D_M,
          halfW: SNARE_HALF_W_M,
          angleRad,
        },
        h.casterId,
      );
  }

  /** Carry a caught body to the centre between the boulders in `inS` seconds (at a capped speed). */
  private pullToCentre(h: StoneHands, t: AbilityTarget, inS: number, host: AbilityHost): void {
    const dx = h.x - t.x;
    const dy = h.y - t.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.04) {
      host.drive(t.id, null, 0);
      return;
    }
    const speed = Math.min(SNARE_PULL_MPS, dist / inS);
    host.drive(t.id, { x: (dx / dist) * speed, y: (dy / dist) * speed }, 0);
  }

  private snareSolidId(h: StoneHands, side: number): string {
    return `snare:${h.casterId}:${h.def.id}:${side}`;
  }

  /** The two boulders, closed, are real solids: the caught body cannot walk or be carried out through either. */
  private syncSnareSolids(h: StoneHands, host: AbilityHost): void {
    for (const side of [-1, 1])
      host.solid?.(this.snareSolidId(h, side), {
        x: h.x + h.axisX * side * SNARE_CLOSED_M,
        y: h.y + h.axisY * side * SNARE_CLOSED_M,
        halfD: SNARE_HALF_D_M,
        halfW: SNARE_HALF_W_M,
        angleRad: Math.atan2(h.axisY, h.axisX),
      });
  }

  private dropSnareSolids(h: StoneHands, host: AbilityHost): void {
    for (const side of [-1, 1]) host.solid?.(this.snareSolidId(h, side), null);
  }

  /** A body well off the floor (leaping, thrown, flying) is not inside the hands. */
  private airborne(t: AbilityTarget, host: AbilityHost): boolean {
    const s = host.legTrapState?.(t.id);
    return !!s && s.heightM > 0.5;
  }

  // ------------------------------------------------------------------ cataclysm

  /** The id of the solid a standing pillar holds in the physics world. */
  private pillarSolidId(q: Cataclysm, p: StonePillar): string {
    return `quake:${q.casterId}:${q.def.id}:${q.pillars.indexOf(p)}`;
  }

  /** A pillar stays a real obstacle from its eruption until it is half sunk (owner, 16/12/2026: nobody walks, or is carried, through a raised mountain). */
  private dropQuakeSolids(q: Cataclysm, host: AbilityHost): void {
    for (const p of q.pillars) host.solid?.(this.pillarSolidId(q, p), null);
  }

  private stepQuake(q: Cataclysm, dtS: number, host: AbilityHost): boolean {
    const d = q.spec;
    q.ageS += dtS;
    let alive = false;
    for (let i = q.pulls.length - 1; i >= 0; i--) {
      const u = q.pulls[i]!;
      u.leftS -= dtS;
      const t = host.fighters().find((f) => f.id === u.id);
      const dist = t ? Math.hypot(q.x - t.x, q.y - t.y) : 0;
      if (!t?.hittable || u.leftS <= 0 || dist < CATACLYSM_PULL_STOP_M) {
        q.pulls.splice(i, 1);
        continue;
      }
      const speed = Math.min(CATACLYSM_PULL_MAX_MPS, dist / Math.max(u.leftS, dtS));
      host.nudge?.(t.id, { x: ((q.x - t.x) / dist) * speed, y: ((q.y - t.y) / dist) * speed });
    }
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
          if (!p.big && q.struck.has(t.id)) continue; // overlapping pillars never double up on one body
          // The blow lands from the pillar, but the body is drawn to the exact centre of the radius, whichever side the rock was on.
          const dir = norm({ x: q.x - t.x, y: q.y - t.y });
          if (!this.strike(host, q.casterId, q.def, t, payload, norm({ x: t.x - p.x, y: t.y - p.y }))) continue;
          if (!p.big) q.struck.add(t.id);
          const old = q.pulls.find((u) => u.id === t.id);
          if (old) old.leftS = d.liftS;
          else q.pulls.push({ id: t.id, leftS: d.liftS });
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
      if (p.phase === 'erupt' && p.phaseS <= dtS) this.raisePillarSolid(q, p, host);
      if (p.phase === 'sink' && p.phaseS >= PILLAR_SINK_S * 0.5) host.solid?.(this.pillarSolidId(q, p), null);
      if (p.phase === 'erupt' && p.phaseS >= PILLAR_STAND_S) {
        p.phase = 'sink';
        p.phaseS = 0;
      }
      if (!(p.phase === 'sink' && p.phaseS >= PILLAR_SINK_S)) alive = true;
    }
    return !alive;
  }

  /**
   * The pillar becomes solid where it stands. A body it caught is already struck and thrown; one that was not (it guarded, or is immune) is set down just
   * outside the rock, so nobody is left inside the solid (as the Ground Step ridge does).
   */
  private raisePillarSolid(q: Cataclysm, p: StonePillar, host: AbilityHost): void {
    const half = p.radiusM * PILLAR_SOLID_K;
    for (const t of this.enemies(q.casterId, host)) {
      if (q.pulls.some((u) => u.id === t.id)) continue;
      const out = norm({ x: t.x - p.x, y: t.y - p.y });
      if (Math.hypot(t.x - p.x, t.y - p.y) < half + t.radiusM) host.nudge?.(t.id, { x: out.x * 8, y: out.y * 8 });
    }
    host.solid?.(this.pillarSolidId(q, p), { x: p.x, y: p.y, halfD: half, halfW: half, angleRad: 0 });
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
    for (let i = this.spikes.length - 1; i >= 0; i--)
      if (this.stepSpikes(this.spikes[i]!, dtS, host)) this.spikes.splice(i, 1);
    for (let i = this.hands.length - 1; i >= 0; i--)
      if (this.stepHands(this.hands[i]!, dtS, host)) this.hands.splice(i, 1);
    for (let i = this.quakes.length - 1; i >= 0; i--)
      if (this.stepQuake(this.quakes[i]!, dtS, host)) {
        this.dropQuakeSolids(this.quakes[i]!, host);
        this.quakes.splice(i, 1);
      }
  }

  /**
   * The caster was hit while his cannons were still launching (owner, 14/12/2026): every rock not yet fired sinks back into the ground at once
   * and the volley stops. Rocks already in flight carry on. Returns true if any rock was still waiting.
   */
  collapseRocks(casterId: string): boolean {
    let any = false;
    for (const r of this.rocks) {
      if (r.casterId !== casterId || (r.phase !== 'rise' && r.phase !== 'orbit')) continue;
      r.phase = 'sink';
      r.burstS = 0;
      any = true;
    }
    return any;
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
    for (let i = this.spikes.length - 1; i >= 0; i--)
      if (this.spikes[i]!.casterId === casterId) this.spikes.splice(i, 1);
    for (let i = this.hands.length - 1; i >= 0; i--) {
      const h = this.hands[i]!;
      if (h.casterId !== casterId) continue;
      if (h.targetId && h.phase !== 'break') {
        host?.hold?.(h.targetId, 0);
        host?.drive(h.targetId, null, 0);
      }
      if (host) this.dropSnareSolids(h, host);
      this.hands.splice(i, 1);
    }
    for (let i = this.quakes.length - 1; i >= 0; i--)
      if (this.quakes[i]!.casterId === casterId) {
        if (host) this.dropQuakeSolids(this.quakes[i]!, host);
        this.quakes.splice(i, 1);
      }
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
